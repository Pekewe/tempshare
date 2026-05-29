const { prepareAndRun, prepareAndGet, prepareAndAll, exec } = require('./db');

function createTable() {
  exec(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      ip TEXT NOT NULL,
      detail TEXT,
      success INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
    )
  `);
  exec(`CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action)`);
  exec(`CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at)`);
}

function log(entry) {
  return prepareAndRun(`
    INSERT INTO audit_logs (action, target_type, target_id, ip, detail, success)
    VALUES (?, ?, ?, ?, ?, ?)
  `, [entry.action, entry.target_type, entry.target_id || null, entry.ip, entry.detail || null, entry.success]);
}

function findAll(limit = 200, offset = 0) {
  return prepareAndAll('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ? OFFSET ?', [limit, offset]);
}

function countAll() {
  const row = prepareAndGet('SELECT COUNT(*) as count FROM audit_logs');
  return row ? row.count : 0;
}

function deleteOlderThan(timestamp) {
  return prepareAndRun('DELETE FROM audit_logs WHERE created_at < ?', [timestamp]);
}

module.exports = { createTable, log, findAll, countAll, deleteOlderThan };
