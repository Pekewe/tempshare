const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const roomModel = require('../models/room');
const chatModel = require('../models/chat');
const sysConfigModel = require('../models/sysConfig');
const cosService = require('../services/cosService');
const { generateRoomId, generateRoomFileId, escapeHtml } = require('../services/utils');
const config = require('../config');

const router = express.Router();

const tempDir = config.upload.tempDir;
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, tempDir),
  filename: (req, file, cb) => {
    const safeName = Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname);
    cb(null, safeName);
  },
});

const roomUpload = multer({
  storage,
  limits: { fileSize: config.upload.maxFileSize },
  fileFilter: (req, file, cb) => {
    const allowedExts = config.allowedExtensions;
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`不支持的文件类型: ${ext}`));
    }
  },
});

router.get('/create', (req, res) => {
  res.render('room-create');
});

router.post('/api/create', (req, res) => {
  const { roomName, password } = req.body;

  if (!roomName || !roomName.trim()) {
    return res.status(400).json({ success: false, message: '请输入房间名称' });
  }

  if (!password || !password.trim()) {
    return res.status(400).json({ success: false, message: '请输入房间密码' });
  }
  if (password.trim().length > 8) {
    return res.status(400).json({ success: false, message: '密码最多8位' });
  }

  const maxRooms = sysConfigModel.getInt('room_max_count', config.room.maxRooms);
  const activeCount = roomModel.countActive();
  if (activeCount >= maxRooms) {
    return res.status(429).json({ success: false, message: `当前活跃房间已达上限（${maxRooms}个），请稍后再试` });
  }

  const roomId = generateRoomId();
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

  roomModel.create({
    id: roomId,
    name: escapeHtml(roomName.trim()),
    password: escapeHtml(password.trim()),
    room_type: 'chat',
    creator_ip: clientIp,
  });

  res.json({ success: true, data: { roomId, name: escapeHtml(roomName.trim()) } });
});

router.get('/:roomId', (req, res) => {
  const room = roomModel.findById(req.params.roomId);
  if (!room || room.status !== 'active') {
    return res.status(404).send('房间不存在或已关闭');
  }
  res.render('room', { room });
});

router.post('/api/join', (req, res) => {
  const { roomId, password } = req.body;
  const room = roomModel.findById(roomId);

  if (!room || room.status !== 'active') {
    return res.status(404).json({ success: false, message: '房间不存在或已关闭' });
  }

  const ttlMinutes = sysConfigModel.getInt('room_default_ttl_minutes', config.room.defaultTTLMinutes);
  const ttlSeconds = ttlMinutes * 60;
  if (room.last_active_at + ttlSeconds < Math.floor(Date.now() / 1000)) {
    return res.status(410).json({ success: false, message: '房间已过期' });
  }

  if (room.password && room.password !== password) {
    return res.status(403).json({ success: false, message: '房间密码错误' });
  }

  res.json({ success: true, data: { roomId: room.id, name: room.name, room_type: room.room_type } });
});

router.post('/api/:roomId/upload', roomUpload.single('file'), async (req, res) => {
  try {
    const room = roomModel.findById(req.params.roomId);
    if (!room || room.status !== 'active') {
      return res.status(404).json({ success: false, message: '房间不存在或已关闭' });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: '请选择文件' });
    }

    const fileId = generateRoomFileId();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const cosKey = `room-files/${room.id}/${fileId}/${req.file.originalname}`;

    if (cosService.isConfigured()) {
      await cosService.uploadFile(cosKey, req.file.path);
      try { fs.unlinkSync(req.file.path); } catch (_) {}
    } else {
      const storagePath = sysConfigModel.get('local_room_storage_path', config.upload.roomStorageDir);
      const baseDir = path.isAbsolute(storagePath)
        ? storagePath
        : path.join(__dirname, '..', '..', storagePath);
      if (!fs.existsSync(baseDir)) fs.mkdirSync(baseDir, { recursive: true });
      const localPath = path.join(baseDir, req.file.filename);
      fs.renameSync(req.file.path, localPath);
    }

    roomModel.addFile({
      id: fileId,
      room_id: room.id,
      uploader_ip: clientIp,
      original_name: req.file.originalname,
      stored_name: req.file.filename,
      file_size: req.file.size,
      mime_type: req.file.mimetype || 'application/octet-stream',
      cos_key: cosKey,
    });

    roomModel.touchActivity(room.id);

    res.json({
      success: true,
      data: {
        id: fileId,
        name: req.file.originalname,
        size: req.file.size,
      },
    });
  } catch (err) {
    if (req.file) { try { fs.unlinkSync(req.file.path); } catch (_) {} }
    res.status(500).json({ success: false, message: err.message || '上传失败' });
  }
});

router.get('/api/:roomId/files', (req, res) => {
  const room = roomModel.findById(req.params.roomId);
  if (!room || room.status !== 'active') {
    return res.status(404).json({ success: false, message: '房间不存在' });
  }

  const files = roomModel.getFiles(room.id);
  res.json({ success: true, data: files });
});

router.get('/api/:roomId/files/:fileId/download', async (req, res) => {
  const file = roomModel.getFileById(req.params.fileId);
  if (!file) {
    return res.status(404).json({ success: false, message: '文件不存在' });
  }

  if (cosService.isConfigured()) {
    try {
      const url = await cosService.getDownloadUrl(file.cos_key);
      return res.json({ success: true, data: { downloadUrl: url, name: file.original_name } });
    } catch (err) {
      return res.status(500).json({ success: false, message: '获取下载链接失败' });
    }
  }

  const storagePath = sysConfigModel.get('local_room_storage_path', config.upload.roomStorageDir);
  const filePath = path.isAbsolute(storagePath)
    ? path.join(storagePath, file.stored_name)
    : path.join(__dirname, '..', '..', storagePath, file.stored_name);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ success: false, message: '文件不存在于服务器' });
  }

  res.download(filePath, file.original_name);
});

module.exports = router;
