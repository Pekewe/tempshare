const schedule = require('node-schedule');
const path = require('path');
const fs = require('fs');
const uploadFileModel = require('../models/uploadFile');
const roomModel = require('../models/room');
const chatModel = require('../models/chat');
const auditLogModel = require('../models/auditLog');
const sysConfigModel = require('../models/sysConfig');
const cosService = require('./cosService');
const config = require('../config');

function startCleanupJob() {
  schedule.scheduleJob(config.cleanup.cronInterval, async () => {
    try {
      console.log('[Cleanup] 开始清理过期数据...');
      await cleanExpiredFiles();
      await cleanExpiredRooms();
      await cleanOldLogs();
      console.log('[Cleanup] 清理完成');
    } catch (err) {
      console.error('[Cleanup] 清理出错:', err.message);
    }
  });
  console.log('[Cleanup] 定时清理任务已启动');
}

async function cleanExpiredFiles() {
  const expiredFiles = uploadFileModel.findExpired();
  for (const file of expiredFiles) {
    try {
      if (cosService.isConfigured()) {
        await cosService.deleteFile(file.cos_key);
      } else {
        const storagePath = sysConfigModel.get('local_storage_path', config.upload.storageDir);
        const baseDir = path.isAbsolute(storagePath)
          ? storagePath
          : path.join(__dirname, '..', '..', storagePath);
        const localPath = path.join(baseDir, file.stored_name);
        try { fs.unlinkSync(localPath); } catch (_) {}
      }
      uploadFileModel.softDelete(file.id);
      console.log(`[Cleanup] 已清理过期文件: ${file.id} (${file.original_name})`);
    } catch (err) {
      console.error(`[Cleanup] 清理文件 ${file.id} 失败:`, err.message);
    }
  }
}

async function destroyRoom(roomId) {
  const room = roomModel.findById(roomId);
  if (!room || room.status !== 'active') return false;

  const roomFiles = roomModel.getFiles(roomId);
  for (const file of roomFiles) {
    if (cosService.isConfigured()) {
      await cosService.deleteFile(file.cos_key).catch(() => {});
    } else {
      const storagePath = sysConfigModel.get('local_room_storage_path', config.upload.roomStorageDir);
      const baseDir = path.isAbsolute(storagePath)
        ? storagePath
        : path.join(__dirname, '..', '..', storagePath);
      const localPath = path.join(baseDir, file.stored_name);
      try { fs.unlinkSync(localPath); } catch (_) {}
    }
  }
  roomModel.softDelete(roomId);
  chatModel.deleteByRoom(roomId);
  console.log(`[Cleanup] 已销毁空房间: ${roomId} (${room.name})`);
  return true;
}

async function cleanExpiredRooms() {
  const ttlMinutes = sysConfigModel.getInt('room_default_ttl_minutes', config.room.defaultTTLMinutes);
  const ttlSeconds = ttlMinutes * 60;
  const expiredRooms = roomModel.findExpired(ttlSeconds);

  for (const room of expiredRooms) {
    try {
      await destroyRoom(room.id);
    } catch (err) {
      console.error(`[Cleanup] 清理房间 ${room.id} 失败:`, err.message);
    }
  }
}

async function cleanOldLogs() {
  const retentionDays = sysConfigModel.getInt('log_retention_days', config.cleanup.logRetentionDays);
  const cutoff = Math.floor(Date.now() / 1000) - retentionDays * 86400;
  auditLogModel.deleteOlderThan(cutoff);
  chatModel.deleteOlderThan(cutoff);
}

module.exports = { startCleanupJob, cleanExpiredFiles, cleanExpiredRooms, cleanOldLogs, destroyRoom };
