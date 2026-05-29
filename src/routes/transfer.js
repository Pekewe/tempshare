const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const uploadFileModel = require('../models/uploadFile');
const auditLogModel = require('../models/auditLog');
const sysConfigModel = require('../models/sysConfig');
const cosService = require('../services/cosService');
const { generatePassword, generateFileId, escapeHtml, formatFileSize, formatTime } = require('../services/utils');
const { ipUploadQuota } = require('../middleware/ipQuota');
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

const upload = multer({
  storage,
  limits: {
    fileSize: config.upload.maxFileSize,
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = config.allowedFileTypes;
    const allowedExts = config.allowedExtensions;
    const ext = path.extname(file.originalname).toLowerCase();

    const dbAllowedTypes = sysConfigModel.get('allowed_file_types', '');
    const dbAllowedExts = sysConfigModel.get('allowed_extensions', '');

    const finalTypes = dbAllowedTypes ? dbAllowedTypes.split(',').map(s => s.trim()) : allowedTypes;
    const finalExts = dbAllowedExts ? dbAllowedExts.split(',').map(s => s.trim().toLowerCase()) : allowedExts;

    if (finalTypes.includes(file.mimetype) || finalExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`不支持的文件类型: ${file.mimetype}`));
    }
  },
});

router.get('/', (req, res) => {
  res.render('upload');
});

router.post('/upload', ipUploadQuota, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: '请选择文件' });
    }

    const fileId = generateFileId();
    const password = generatePassword(6);

    const expireMinutes = parseInt(req.body.expire_minutes, 10) || config.upload.defaultExpireMinutes;
    const maxExpire = sysConfigModel.getInt('upload_max_expire_minutes', config.upload.maxExpireMinutes);
    const finalExpire = Math.min(expireMinutes, maxExpire);
    const expireAt = Math.floor(Date.now() / 1000) + finalExpire * 60;

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const cosKey = `uploads/${fileId}/${req.file.originalname}`;

    if (cosService.isConfigured()) {
      await cosService.uploadFile(cosKey, req.file.path);
      try { fs.unlinkSync(req.file.path); } catch (_) {}
    } else {
      const storagePath = sysConfigModel.get('local_storage_path', config.upload.storageDir);
      const baseDir = path.isAbsolute(storagePath)
        ? storagePath
        : path.join(__dirname, '..', '..', storagePath);
      if (!fs.existsSync(baseDir)) fs.mkdirSync(baseDir, { recursive: true });
      const localPath = path.join(baseDir, req.file.filename);
      fs.renameSync(req.file.path, localPath);
    }

    uploadFileModel.create({
      id: fileId,
      original_name: req.file.originalname,
      stored_name: req.file.filename,
      file_size: req.file.size,
      mime_type: req.file.mimetype || 'application/octet-stream',
      password,
      expire_at: expireAt,
      uploader_ip: clientIp,
      cos_key: cosKey,
    });

    auditLogModel.log({
      action: 'upload',
      target_type: 'file',
      target_id: fileId,
      ip: clientIp,
      detail: `上传文件: ${req.file.originalname} (${formatFileSize(req.file.size)})`,
      success: 1,
    });

    const downloadUrl = `/download/${fileId}`;

    res.json({
      success: true,
      data: {
        id: fileId,
        url: downloadUrl,
        password,
        name: req.file.originalname,
        size: req.file.size,
        expire_at: expireAt,
      },
    });
  } catch (err) {
    if (req.file) { try { fs.unlinkSync(req.file.path); } catch (_) {} }
    res.status(500).json({ success: false, message: err.message || '上传失败' });
  }
});

router.get('/download/:id', (req, res) => {
  const file = uploadFileModel.findById(req.params.id);
  if (!file) {
    return res.status(404).render('download', { file: null, error: '文件不存在或链接已失效' });
  }
  if (file.status !== 'active') {
    return res.status(410).render('download', { file: null, error: '文件已被删除' });
  }
  if (file.expire_at < Math.floor(Date.now() / 1000)) {
    return res.status(410).render('download', { file: null, error: '文件已过期' });
  }
  res.render('download', { file, error: null, formatFileSize, formatTime });
});

router.post('/download/:id/verify', (req, res) => {
  const { password } = req.body;
  const file = uploadFileModel.findById(req.params.id);

  if (!file || file.status !== 'active') {
    return res.status(404).json({ success: false, message: '文件不存在或已失效' });
  }
  if (file.expire_at < Math.floor(Date.now() / 1000)) {
    return res.status(410).json({ success: false, message: '文件已过期' });
  }
  if (file.password !== password) {
    return res.status(403).json({ success: false, message: '密码错误' });
  }

  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  uploadFileModel.incrementDownload(file.id);

  auditLogModel.log({
    action: 'download',
    target_type: 'file',
    target_id: file.id,
    ip: clientIp,
    detail: `下载文件: ${file.original_name}`,
    success: 1,
  });

  if (cosService.isConfigured()) {
    cosService.getDownloadUrl(file.cos_key).then(url => {
      res.json({ success: true, data: { downloadUrl: url, name: file.original_name, size: file.file_size, mime_type: file.mime_type } });
    }).catch(err => {
      res.status(500).json({ success: false, message: '获取下载链接失败: ' + err.message });
    });
  } else {
    res.json({
      success: true,
      data: {
        downloadUrl: `/download/${file.id}/file`,
        name: file.original_name,
        size: file.file_size,
        mime_type: file.mime_type,
      },
    });
  }
});

router.get('/download/:id/file', (req, res) => {
  const { password } = req.query;
  const file = uploadFileModel.findById(req.params.id);

  if (!file || file.status !== 'active' || file.expire_at < Math.floor(Date.now() / 1000)) {
    return res.status(404).send('文件不存在或已失效');
  }
  if (file.password !== password) {
    return res.status(403).send('密码错误');
  }

  if (cosService.isConfigured()) {
    return res.redirect(`/download/${file.id}`);
  }

  const storagePath = sysConfigModel.get('local_storage_path', config.upload.storageDir);
  const filePath = path.isAbsolute(storagePath)
    ? path.join(storagePath, file.stored_name)
    : path.join(__dirname, '..', '..', storagePath, file.stored_name);
  if (!fs.existsSync(filePath)) {
    return res.status(404).send('文件不存在于服务器，请联系管理员');
  }

  res.download(filePath, file.original_name);
});

module.exports = router;
