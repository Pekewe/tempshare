const uploadFileModel = require('../models/uploadFile');
const sysConfigModel = require('../models/sysConfig');
const config = require('../config');

function ipUploadQuota(req, res, next) {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const windowMinutes = sysConfigModel.getInt('ip_upload_limit_window_minutes', 60);
  const maxCount = sysConfigModel.getInt('ip_upload_limit_count', config.rateLimit.maxUploads);
  const maxBytes = sysConfigModel.getInt('ip_upload_limit_bytes', config.rateLimit.maxUploadBytes);
  const sinceTimestamp = Math.floor(Date.now() / 1000) - windowMinutes * 60;

  const stats = uploadFileModel.countActiveByIp(clientIp, sinceTimestamp);

  if (stats.count >= maxCount) {
    return res.status(429).json({
      success: false,
      message: `上传次数已达上限（${windowMinutes}分钟内最多${maxCount}次）`,
    });
  }

  if (stats.total_size >= maxBytes) {
    return res.status(429).json({
      success: false,
      message: `上传总大小已达上限（${windowMinutes}分钟内最多${(maxBytes / 1024 / 1024).toFixed(0)}MB）`,
    });
  }

  req.ipQuotaStats = stats;
  next();
}

module.exports = { ipUploadQuota };
