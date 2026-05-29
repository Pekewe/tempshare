const path = require('path');
const fs = require('fs');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
  console.log('[Init] 创建数据目录:', dataDir);
}

const tempUploadsDir = path.join(__dirname, '..', 'temp_uploads');
if (!fs.existsSync(tempUploadsDir)) {
  fs.mkdirSync(tempUploadsDir, { recursive: true });
  console.log('[Init] 创建临时上传目录:', tempUploadsDir);
}

async function main() {
  const { initDb, closeDb } = require('../src/models/db');
  const uploadFileModel = require('../src/models/uploadFile');
  const roomModel = require('../src/models/room');
  const chatModel = require('../src/models/chat');
  const auditLogModel = require('../src/models/auditLog');
  const sysConfigModel = require('../src/models/sysConfig');

  console.log('正在初始化数据库...');
  await initDb();

  uploadFileModel.createTable();
  console.log('  upload_files 表');
  roomModel.createTable();
  console.log('  rooms / room_files 表');
  chatModel.createTable();
  console.log('  chat_messages 表');
  auditLogModel.createTable();
  console.log('  audit_logs 表');
  sysConfigModel.createTable();
  console.log('  sys_config 表');
  sysConfigModel.initDefaults();
  console.log('  默认配置已写入');

  console.log('数据库初始化完成！');
  console.log('数据库路径:', path.join(dataDir, 'tempshare.db'));

  closeDb();
}

main().catch((err) => {
  console.error('初始化失败:', err);
  process.exit(1);
});
