const { prepareAndRun, prepareAndGet, prepareAndAll, exec } = require('./db');

function createTable() {
  exec(`
    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      password TEXT NOT NULL DEFAULT '',
      room_type TEXT NOT NULL DEFAULT 'chat',
      creator_ip TEXT NOT NULL,
      last_active_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      status TEXT NOT NULL DEFAULT 'active',
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
    )
  `);
  exec(`CREATE INDEX IF NOT EXISTS idx_rooms_status ON rooms(status)`);
  exec(`CREATE INDEX IF NOT EXISTS idx_rooms_last_active ON rooms(last_active_at)`);

  exec(`
    CREATE TABLE IF NOT EXISTS room_files (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      uploader_ip TEXT NOT NULL,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      cos_key TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    )
  `);
  exec(`CREATE INDEX IF NOT EXISTS idx_room_files_room_id ON room_files(room_id)`);
}

function create(room) {
  return prepareAndRun(`
    INSERT INTO rooms (id, name, password, room_type, creator_ip)
    VALUES (?, ?, ?, ?, ?)
  `, [room.id, room.name, room.password, room.room_type, room.creator_ip]);
}

function findById(id) {
  return prepareAndGet('SELECT * FROM rooms WHERE id = ?', [id]);
}

function findActive() {
  return prepareAndAll("SELECT * FROM rooms WHERE status = 'active' ORDER BY created_at DESC");
}

function countActive() {
  const row = prepareAndGet("SELECT COUNT(*) as count FROM rooms WHERE status = 'active'");
  return row ? row.count : 0;
}

function touchActivity(id) {
  return prepareAndRun("UPDATE rooms SET last_active_at = strftime('%s', 'now') WHERE id = ?", [id]);
}

function softDelete(id) {
  return prepareAndRun("UPDATE rooms SET status = 'deleted' WHERE id = ?", [id]);
}

function findExpired(ttlSeconds) {
  const cutoff = Math.floor(Date.now() / 1000) - ttlSeconds;
  return prepareAndAll("SELECT * FROM rooms WHERE status = 'active' AND last_active_at < ?", [cutoff]);
}

function addFile(file) {
  return prepareAndRun(`
    INSERT INTO room_files (id, room_id, uploader_ip, original_name, stored_name, file_size, mime_type, cos_key)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `, [file.id, file.room_id, file.uploader_ip, file.original_name, file.stored_name, file.file_size, file.mime_type, file.cos_key]);
}

function getFiles(roomId) {
  return prepareAndAll('SELECT * FROM room_files WHERE room_id = ? ORDER BY created_at DESC', [roomId]);
}

function getFileById(fileId) {
  return prepareAndGet('SELECT * FROM room_files WHERE id = ?', [fileId]);
}

function deleteFile(fileId) {
  return prepareAndRun('DELETE FROM room_files WHERE id = ?', [fileId]);
}

function getFilesByRoomIds(roomIds) {
  if (!roomIds || roomIds.length === 0) return [];
  const placeholders = roomIds.map(() => '?').join(',');
  return prepareAndAll(`SELECT * FROM room_files WHERE room_id IN (${placeholders})`, roomIds);
}

module.exports = {
  createTable, create, findById, findActive, countActive,
  touchActivity, softDelete, findExpired,
  addFile, getFiles, getFileById, deleteFile, getFilesByRoomIds,
};
