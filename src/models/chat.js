const { prepareAndRun, prepareAndGet, prepareAndAll, exec } = require('./db');

function createTable() {
  exec(`
    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    )
  `);
  exec(`CREATE INDEX IF NOT EXISTS idx_chat_messages_room_id ON chat_messages(room_id)`);
  exec(`CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at ON chat_messages(created_at)`);
}

function create(msg) {
  return prepareAndRun(`
    INSERT INTO chat_messages (room_id, user_id, username, content)
    VALUES (?, ?, ?, ?)
  `, [msg.room_id, msg.user_id, msg.username, msg.content]);
}

function findByRoom(roomId, limit = 100, offset = 0) {
  return prepareAndAll('SELECT * FROM chat_messages WHERE room_id = ? ORDER BY created_at ASC LIMIT ? OFFSET ?', [roomId, limit, offset]);
}

function findByRooms(roomIds, limit = 50) {
  if (!roomIds || roomIds.length === 0) return [];
  const placeholders = roomIds.map(() => '?').join(',');
  const params = [...roomIds, limit];
  return prepareAndAll(`SELECT * FROM chat_messages WHERE room_id IN (${placeholders}) ORDER BY created_at ASC LIMIT ?`, params);
}

function deleteOlderThan(timestamp) {
  return prepareAndRun('DELETE FROM chat_messages WHERE created_at < ?', [timestamp]);
}

function deleteByRoom(roomId) {
  return prepareAndRun('DELETE FROM chat_messages WHERE room_id = ?', [roomId]);
}

module.exports = { createTable, create, findByRoom, findByRooms, deleteOlderThan, deleteByRoom };
