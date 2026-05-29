const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const config = {
  port: parseInt(process.env.PORT, 10) || 3000,
  host: process.env.HOST || '0.0.0.0',

  cos: {
    SecretId: process.env.COS_SECRET_ID || '',
    SecretKey: process.env.COS_SECRET_KEY || '',
    Bucket: process.env.COS_BUCKET || '',
    Region: process.env.COS_REGION || 'ap-guangzhou',
  },

  admin: {
    username: process.env.ADMIN_USERNAME || 'admin',
    password: process.env.ADMIN_PASSWORD || 'admin123',
  },

  session: {
    secret: process.env.SESSION_SECRET || 'tempshare-session-secret-change-me',
  },

  upload: {
    tempDir: path.join(__dirname, '..', '..', 'temp_uploads'),
    storageDir: path.join(__dirname, '..', '..', 'data', 'uploads'),
    roomStorageDir: path.join(__dirname, '..', '..', 'data', 'room-files'),
    maxFileSize: 100 * 1024 * 1024,
    defaultExpireMinutes: 60,
    maxExpireMinutes: 10080,
  },

  room: {
    maxRooms: 50,
    defaultTTLMinutes: 30,
    maxMessageLength: 2000,
  },

  rateLimit: {
    windowMs: 60 * 60 * 1000,
    maxUploads: 20,
    maxUploadBytes: 500 * 1024 * 1024,
  },

  cleanup: {
    cronInterval: '*/5 * * * *',
    logRetentionDays: 7,
  },

  allowedFileTypes: [
    'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml',
    'application/pdf',
    'application/zip', 'application/x-rar-compressed', 'application/x-7z-compressed',
    'application/x-tar', 'application/gzip',
    'text/plain', 'text/csv', 'text/html', 'text/css', 'text/javascript',
    'application/json', 'application/xml',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'video/mp4', 'video/webm',
    'audio/mpeg', 'audio/wav', 'audio/ogg',
  ],

  allowedExtensions: [
    '.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg',
    '.pdf',
    '.zip', '.rar', '.7z', '.tar', '.gz',
    '.txt', '.csv', '.html', '.css', '.js',
    '.json', '.xml',
    '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
    '.mp4', '.webm',
    '.mp3', '.wav', '.ogg',
  ],
};

module.exports = config;
