const express = require('express');
const http = require('http');
const path = require('path');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');
const config = require('./config');
const { initDb, closeDb } = require('./models/db');
const uploadFileModel = require('./models/uploadFile');
const roomModel = require('./models/room');
const chatModel = require('./models/chat');
const auditLogModel = require('./models/auditLog');
const sysConfigModel = require('./models/sysConfig');
const { setupSocket } = require('./socket/chatHandler');
const { startCleanupJob } = require('./services/cleanupService');
const transferRoutes = require('./routes/transfer');
const roomRoutes = require('./routes/room');
const adminRoutes = require('./routes/admin');

function initDatabase() {
  const fs = require('fs');
  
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

  uploadFileModel.createTable();
  roomModel.createTable();
  chatModel.createTable();
  auditLogModel.createTable();
  sysConfigModel.createTable();
  sysConfigModel.initDefaults();
}

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.set('trust proxy', 1);

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: '请求过于频繁，请稍后再试' },
});

app.use('/upload', rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { success: false, message: '上传请求过于频繁，请稍后再试' },
}));

app.use(generalLimiter);

app.use('/', transferRoutes);
app.use('/room', roomRoutes);
app.use('/admin', adminRoutes);

app.use((err, req, res, _next) => {
  console.error('[Error]', err.message);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ success: false, message: '文件大小超过限制' });
  }
  if (err.message && err.message.includes('不支持的文件类型')) {
    return res.status(400).json({ success: false, message: err.message });
  }
  res.status(500).json({ success: false, message: '服务器内部错误' });
});

async function start() {
  await initDb();
  initDatabase();
  setupSocket(io);
  startCleanupJob();

  server.listen(config.port, config.host, () => {
    console.log(`TempShare 服务已启动: http://${config.host}:${config.port}`);
    console.log(`后台管理: http://${config.host}:${config.port}/admin`);
    if (config.cos.SecretId) {
      console.log('COS 存储已配置');
    } else {
      console.log('COS 未配置，文件将存储于本地临时目录');
    }
  });
}

start().catch((err) => {
  console.error('启动失败:', err);
  process.exit(1);
});

process.on('SIGINT', () => {
  closeDb();
  process.exit(0);
});

process.on('SIGTERM', () => {
  closeDb();
  process.exit(0);
});
