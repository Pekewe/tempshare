const { prepareAndRun, prepareAndGet, prepareAndAll, exec } = require('./db');

function createTable() {
  exec(`
    CREATE TABLE IF NOT EXISTS sys_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      description TEXT DEFAULT '',
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
    )
  `);
}

function get(key, defaultValue = null) {
  const row = prepareAndGet('SELECT value FROM sys_config WHERE key = ?', [key]);
  return row ? row.value : defaultValue;
}

function getInt(key, defaultValue = 0) {
  const val = get(key, String(defaultValue));
  return parseInt(val, 10);
}

function set(key, value, description = '') {
  return prepareAndRun(`
    INSERT OR REPLACE INTO sys_config (key, value, description, updated_at)
    VALUES (?, ?, ?, strftime('%s', 'now'))
  `, [key, String(value), description]);
}

function getAll() {
  return prepareAndAll('SELECT * FROM sys_config ORDER BY key');
}

function initDefaults() {
  const existing = prepareAndGet('SELECT key FROM sys_config WHERE key = ?', ['upload_max_file_size']);
  if (existing) return;

  set('upload_max_file_size', '104857600', '最大上传文件大小(字节)');
  set('upload_default_expire_minutes', '60', '默认过期时间(分钟)');
  set('upload_max_expire_minutes', '10080', '最大过期时间(分钟)');
  set('ip_upload_limit_count', '20', 'IP上传次数限制');
  set('ip_upload_limit_bytes', '524288000', 'IP上传总大小限制(字节)');
  set('ip_upload_limit_window_minutes', '60', 'IP限制时间窗口(分钟)');
  set('room_max_count', '50', '最大房间数量');
  set('room_default_ttl_minutes', '30', '房间默认TTL(分钟)');
  set('chat_max_message_length', '2000', '聊天消息最大长度');
  set('log_retention_days', '7', '日志保留天数');
  set('captcha_enabled', 'false', '是否启用验证码');
  set('allowed_file_types', '', '允许的文件MIME类型(逗号分隔,空则使用默认)');
  set('allowed_extensions', '', '允许的文件扩展名(逗号分隔,空则使用默认)');

  set('storage_mode', 'local', '存储模式: local 或 cos');
  set('local_storage_path', 'data/uploads', '本地文件存储路径');
  set('local_room_storage_path', 'data/room-files', '本地房间文件存储路径');
  set('cos_bucket', '', 'COS Bucket名称');
  set('cos_region', 'ap-guangzhou', 'COS 区域');
}

module.exports = { createTable, get, getInt, set, getAll, initDefaults };
