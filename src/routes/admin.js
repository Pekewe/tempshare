const express = require('express');
const uploadFileModel = require('../models/uploadFile');
const roomModel = require('../models/room');
const chatModel = require('../models/chat');
const auditLogModel = require('../models/auditLog');
const sysConfigModel = require('../models/sysConfig');
const cosService = require('../services/cosService');
const { destroyRoom } = require('../services/cleanupService');
const { adminAuth, adminPageAuth } = require('../middleware/adminAuth');
const { formatFileSize, formatTime } = require('../services/utils');

const router = express.Router();

router.use('/api', adminAuth);
router.use('/', adminPageAuth);

router.get('/', (req, res) => {
  res.render('admin', {
    formatFileSize,
    formatTime,
  });
});

router.get('/api/stats', (req, res) => {
  const fileCount = uploadFileModel.countAll();
  const roomCount = roomModel.countActive();
  const logCount = auditLogModel.countAll();

  res.json({
    success: true,
    data: {
      fileCount,
      roomCount,
      logCount,
    },
  });
});

router.get('/api/files', (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 50;
  const offset = (page - 1) * limit;

  const files = uploadFileModel.findAll(limit, offset);
  const total = uploadFileModel.countAll();

  res.json({
    success: true,
    data: {
      files: files.map(f => ({
        ...f,
        sizeDisplay: formatFileSize(f.file_size),
        createdDisplay: formatTime(f.created_at),
        expireDisplay: formatTime(f.expire_at),
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  });
});

router.post('/api/files/:id/extend', (req, res) => {
  const { expire_minutes } = req.body;
  const file = uploadFileModel.findById(req.params.id);

  if (!file) {
    return res.status(404).json({ success: false, message: '文件不存在' });
  }

  const newExpireAt = Math.floor(Date.now() / 1000) + parseInt(expire_minutes, 10) * 60;
  uploadFileModel.extendExpiry(req.params.id, newExpireAt);

  res.json({ success: true, message: '有效期已延长', data: { new_expire_at: newExpireAt } });
});

router.post('/api/files/:id/delete', async (req, res) => {
  const file = uploadFileModel.findById(req.params.id);

  if (!file) {
    return res.status(404).json({ success: false, message: '文件不存在' });
  }

  if (cosService.isConfigured() && file.cos_key) {
    try { await cosService.deleteFile(file.cos_key); } catch (_) {}
  }

  uploadFileModel.softDelete(req.params.id);

  res.json({ success: true, message: '文件已删除' });
});

router.get('/api/rooms', (req, res) => {
  const rooms = roomModel.findActive();

  res.json({
    success: true,
    data: rooms.map(r => ({
      ...r,
      createdDisplay: formatTime(r.created_at),
      lastActiveDisplay: formatTime(r.last_active_at),
    })),
  });
});

router.post('/api/rooms/:id/dismiss', async (req, res) => {
  const room = roomModel.findById(req.params.id);

  if (!room) {
    return res.status(404).json({ success: false, message: '房间不存在' });
  }

  try {
    await destroyRoom(req.params.id);
    res.json({ success: true, message: '房间已解散' });
  } catch (err) {
    res.status(500).json({ success: false, message: '解散失败: ' + err.message });
  }
});

router.get('/api/rooms/:id/messages', (req, res) => {
  const room = roomModel.findById(req.params.id);

  if (!room) {
    return res.status(404).json({ success: false, message: '房间不存在' });
  }

  const messages = chatModel.findByRoom(room.id, 500, 0);

  res.json({
    success: true,
    data: messages.map(m => ({
      ...m,
      timeDisplay: formatTime(m.created_at),
    })),
  });
});

router.get('/api/logs', (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 100;
  const offset = (page - 1) * limit;

  const logs = auditLogModel.findAll(limit, offset);
  const total = auditLogModel.countAll();

  res.json({
    success: true,
    data: {
      logs: logs.map(l => ({
        ...l,
        timeDisplay: formatTime(l.created_at),
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  });
});

router.get('/api/config', (req, res) => {
  const configs = sysConfigModel.getAll();
  res.json({ success: true, data: configs });
});

router.post('/api/config', (req, res) => {
  const { key, value, description } = req.body;

  if (!key) {
    return res.status(400).json({ success: false, message: '缺少配置键' });
  }

  sysConfigModel.set(key, value || '', description || '');
  res.json({ success: true, message: '配置已更新' });
});

router.post('/api/config/batch', (req, res) => {
  const { configs } = req.body;

  if (!Array.isArray(configs) || configs.length === 0) {
    return res.status(400).json({ success: false, message: '请提供配置数组' });
  }

  for (const cfg of configs) {
    if (cfg.key) {
      sysConfigModel.set(cfg.key, cfg.value || '', cfg.description || '');
    }
  }

  res.json({ success: true, message: `已保存 ${configs.length} 条配置` });
});

router.get('/api/storage', (req, res) => {
  const storageMode = sysConfigModel.get('storage_mode', 'local');
  const hasCosSecret = !!(process.env.COS_SECRET_ID && process.env.COS_SECRET_KEY);

  res.json({
    success: true,
    data: {
      storage_mode: storageMode,
      has_cos_secret: hasCosSecret,
      local_storage_path: sysConfigModel.get('local_storage_path', 'data/uploads'),
      local_room_storage_path: sysConfigModel.get('local_room_storage_path', 'data/room-files'),
      cos_bucket: sysConfigModel.get('cos_bucket', ''),
      cos_region: sysConfigModel.get('cos_region', 'ap-guangzhou'),
    },
  });
});

router.post('/api/storage', (req, res) => {
  const { storage_mode, local_storage_path, local_room_storage_path, cos_bucket, cos_region } = req.body;

  if (storage_mode) sysConfigModel.set('storage_mode', storage_mode);
  if (local_storage_path !== undefined) sysConfigModel.set('local_storage_path', local_storage_path);
  if (local_room_storage_path !== undefined) sysConfigModel.set('local_room_storage_path', local_room_storage_path);
  if (cos_bucket !== undefined) sysConfigModel.set('cos_bucket', cos_bucket);
  if (cos_region !== undefined) sysConfigModel.set('cos_region', cos_region);

  cosService.reloadCos();

  res.json({ success: true, message: '存储设置已保存' });
});

router.post('/api/storage/test-cos', (req, res) => {
  const { cos_bucket, cos_region } = req.body;

  if (cos_bucket) sysConfigModel.set('cos_bucket', cos_bucket);
  if (cos_region) sysConfigModel.set('cos_region', cos_region);

  cosService.reloadCos();

  cosService.testConnection()
    .then(() => {
      res.json({ success: true, message: '连接成功！Bucket 可正常访问' });
    })
    .catch((err) => {
      res.json({ success: false, message: err.message || '连接失败' });
    });
});

router.post('/api/password', (req, res) => {
  const { current_password, new_password, confirm_password } = req.body;

  if (!current_password || !new_password || !confirm_password) {
    return res.status(400).json({ success: false, message: '请填写所有密码字段' });
  }

  if (new_password !== confirm_password) {
    return res.status(400).json({ success: false, message: '两次输入的新密码不一致' });
  }

  if (new_password.length < 4 || new_password.length > 32) {
    return res.status(400).json({ success: false, message: '新密码长度需在4-32位之间' });
  }

  const { getAdminPassword } = require('../middleware/adminAuth');

  if (current_password !== getAdminPassword()) {
    return res.status(400).json({ success: false, message: '当前密码错误' });
  }

  sysConfigModel.set('admin_password', new_password, '管理员登录密码');

  res.json({ success: true, message: '密码修改成功，下次认证时将使用新密码' });
});

module.exports = router;
