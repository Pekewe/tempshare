const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, '..', '..', 'data', 'tempshare.db');

let db = null;
let saveTimer = null;

function saveToDisk() {
  if (!db) return;
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

function debouncedSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(saveToDisk, 200);
}

async function initDb() {
  if (db) return db;

  const SQL = await initSqlJs();

  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run('PRAGMA foreign_keys = ON');

  const origRun = db.run.bind(db);
  db.run = function (sql, params) {
    const result = origRun(sql, params);
    debouncedSave();
    return result;
  };

  db.runSync = function (sql, params) {
    return origRun(sql, params);
  };

  return db;
}

function getDb() {
  if (!db) {
    throw new Error('数据库未初始化，请先调用 initDb()');
  }
  return db;
}

function closeDb() {
  if (saveTimer) clearTimeout(saveTimer);
  if (db) {
    saveToDisk();
    db.close();
    db = null;
  }
}

function prepareAndRun(sql, params) {
  const d = getDb();
  d.run(sql, params);
}

function prepareAndGet(sql, params) {
  const d = getDb();
  let result = null;
  try {
    const stmt = d.prepare(sql);
    if (params !== undefined) stmt.bind(params);
    if (stmt.step()) {
      result = stmt.getAsObject();
    }
    stmt.free();
  } catch (e) {
    throw e;
  }
  return result;
}

function prepareAndAll(sql, params) {
  const d = getDb();
  const results = [];
  try {
    const stmt = d.prepare(sql);
    if (params !== undefined) stmt.bind(params);
    while (stmt.step()) {
      results.push(stmt.getAsObject());
    }
    stmt.free();
  } catch (e) {
    throw e;
  }
  return results;
}

function exec(sql) {
  const d = getDb();
  d.run(sql);
  debouncedSave();
}

module.exports = { initDb, getDb, closeDb, saveToDisk, prepareAndRun, prepareAndGet, prepareAndAll, exec };
