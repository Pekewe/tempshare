const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');

function generatePassword(length = 6) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.randomBytes(length);
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars[bytes[i] % chars.length];
  }
  return result;
}

function generateFileId() {
  return uuidv4().replace(/-/g, '').substring(0, 12);
}

function generateRoomId() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.randomBytes(4);
  let result = '';
  for (let i = 0; i < 4; i++) {
    result += chars[bytes[i] % chars.length];
  }
  return result;
}

function generateRoomFileId() {
  return uuidv4().replace(/-/g, '');
}

function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatFileSize(bytes) {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return (bytes / Math.pow(1024, i)).toFixed(2) + ' ' + units[i];
}

function formatTime(timestamp) {
  if (!timestamp) return '-';
  return new Date(timestamp * 1000).toLocaleString('zh-CN');
}

module.exports = { generatePassword, generateFileId, generateRoomId, generateRoomFileId, escapeHtml, formatFileSize, formatTime };
