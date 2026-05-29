const { prepareAndRun, prepareAndGet, prepareAndAll, exec } = require('./db');

function createTable() {
  exec(`
    CREATE TABLE IF NOT EXISTS upload_files (
      id TEXT PRIMARY KEY,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      password TEXT NOT NULL,
      expire_at INTEGER NOT NULL,
      uploader_ip TEXT NOT NULL,
      cos_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      download_count INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
    )
  `);
  exec(`CREATE INDEX IF NOT EXISTS idx_upload_files_status ON upload_files(status)`);
  exec(`CREATE INDEX IF NOT EXISTS idx_upload_files_expire_at ON upload_files(expire_at)`);
}

function create(file) {
  return prepareAndRun(`
    INSERT INTO upload_files (id, original_name, stored_name, file_size, mime_type, password, expire_at, uploader_ip, cos_key)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [file.id, file.original_name, file.stored_name, file.file_size, file.mime_type, file.password, file.expire_at, file.uploader_ip, file.cos_key]);
}

function findById(id) {
  return prepareAndGet('SELECT * FROM upload_files WHERE id = ?', [id]);
}

function findByStatus(status) {
  return prepareAndAll('SELECT * FROM upload_files WHERE status = ? ORDER BY created_at DESC', [status]);
}

function findAll(limit = 100, offset = 0) {
  return prepareAndAll('SELECT * FROM upload_files ORDER BY created_at DESC LIMIT ? OFFSET ?', [limit, offset]);
}

function countAll() {
  const row = prepareAndGet('SELECT COUNT(*) as count FROM upload_files');
  return row ? row.count : 0;
}

function extendExpiry(id, newExpireAt) {
  return prepareAndRun("UPDATE upload_files SET expire_at = ?, updated_at = strftime('%s', 'now') WHERE id = ?", [newExpireAt, id]);
}

function softDelete(id) {
  return prepareAndRun("UPDATE upload_files SET status = 'deleted', updated_at = strftime('%s', 'now') WHERE id = ?", [id]);
}

function incrementDownload(id) {
  return prepareAndRun('UPDATE upload_files SET download_count = download_count + 1 WHERE id = ?', [id]);
}

function findExpired() {
  const now = Math.floor(Date.now() / 1000);
  return prepareAndAll("SELECT * FROM upload_files WHERE status = 'active' AND expire_at < ?", [now]);
}

function countActiveByIp(ip, sinceTimestamp) {
  const row = prepareAndGet('SELECT COUNT(*) as count, COALESCE(SUM(file_size), 0) as total_size FROM upload_files WHERE uploader_ip = ? AND created_at >= ?', [ip, sinceTimestamp]);
  return row || { count: 0, total_size: 0 };
}

module.exports = { createTable, create, findById, findByStatus, findAll, countAll, extendExpiry, softDelete, incrementDownload, findExpired, countActiveByIp };
