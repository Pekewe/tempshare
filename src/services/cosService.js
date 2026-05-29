const COS = require('cos-nodejs-sdk-v5');
const config = require('../config');

let cos = null;

function _loadCosConfig() {
  const sysConfigModel = require('../models/sysConfig');
  return {
    SecretId: config.cos.SecretId,
    SecretKey: config.cos.SecretKey,
    Bucket: sysConfigModel.get('cos_bucket') || config.cos.Bucket,
    Region: sysConfigModel.get('cos_region') || config.cos.Region,
  };
}

function getCos() {
  if (!cos) {
    const cfg = _loadCosConfig();
    if (cfg.SecretId && cfg.SecretKey) {
      cos = new COS({
        SecretId: cfg.SecretId,
        SecretKey: cfg.SecretKey,
      });
    }
  }
  return cos;
}

function reloadCos() {
  const oldClient = cos;
  cos = null;
  const cfg = _loadCosConfig();
  if (cfg.SecretId && cfg.SecretKey) {
    cos = new COS({
      SecretId: cfg.SecretId,
      SecretKey: cfg.SecretKey,
    });
  }
  if (oldClient && oldClient !== cos) {
    try { oldClient.clear(); } catch (_) {}
  }
  return cos;
}

function _cosConfig() {
  return _loadCosConfig();
}

function ensureBucket() {
  const client = getCos();
  const cfg = _cosConfig();
  if (!client) return Promise.reject(new Error('COS 未配置'));
  return new Promise((resolve, reject) => {
    client.headBucket({
      Bucket: cfg.Bucket,
      Region: cfg.Region,
    }, (err) => {
      if (err && err.statusCode === 404) {
        client.putBucket({
          Bucket: cfg.Bucket,
          Region: cfg.Region,
        }, (putErr) => {
          if (putErr) return reject(putErr);
          resolve();
        });
      } else if (err) {
        reject(err);
      } else {
        resolve();
      }
    });
  });
}

function uploadFile(key, filePath) {
  const client = getCos();
  const cfg = _cosConfig();
  if (!client) return Promise.reject(new Error('COS 未配置'));

  return new Promise((resolve, reject) => {
    client.putObject({
      Bucket: cfg.Bucket,
      Region: cfg.Region,
      Key: key,
      Body: require('fs').createReadStream(filePath),
    }, (err, data) => {
      if (err) return reject(err);
      resolve(data);
    });
  });
}

function uploadBuffer(key, buffer) {
  const client = getCos();
  const cfg = _cosConfig();
  if (!client) return Promise.reject(new Error('COS 未配置'));

  return new Promise((resolve, reject) => {
    client.putObject({
      Bucket: cfg.Bucket,
      Region: cfg.Region,
      Key: key,
      Body: buffer,
    }, (err, data) => {
      if (err) return reject(err);
      resolve(data);
    });
  });
}

function deleteFile(key) {
  const client = getCos();
  const cfg = _cosConfig();
  if (!client) return Promise.reject(new Error('COS 未配置'));

  return new Promise((resolve, reject) => {
    client.deleteObject({
      Bucket: cfg.Bucket,
      Region: cfg.Region,
      Key: key,
    }, (err, data) => {
      if (err) return reject(err);
      resolve(data);
    });
  });
}

function getDownloadUrl(key, expires = 3600) {
  const client = getCos();
  const cfg = _cosConfig();
  if (!client) return Promise.reject(new Error('COS 未配置'));

  return new Promise((resolve, reject) => {
    client.getObjectUrl({
      Bucket: cfg.Bucket,
      Region: cfg.Region,
      Key: key,
      Sign: true,
      Expires: expires,
    }, (err, data) => {
      if (err) return reject(err);
      resolve(data.Url);
    });
  });
}

function isConfigured() {
  const cfg = _cosConfig();
  return !!(cfg.SecretId && cfg.SecretKey && cfg.Bucket);
}

function testConnection() {
  const client = getCos();
  const cfg = _cosConfig();
  if (!client) return Promise.reject(new Error('COS SecretId/SecretKey 未在 .env 中配置'));
  if (!cfg.Bucket) return Promise.reject(new Error('Bucket 未填写'));

  return new Promise((resolve, reject) => {
    client.headBucket({
      Bucket: cfg.Bucket,
      Region: cfg.Region,
    }, (err, data) => {
      if (err) {
        if (err.statusCode === 404) {
          return reject(new Error('Bucket 不存在（状态码404），请检查 Bucket 名称和 Region'));
        }
        if (err.statusCode === 403) {
          return reject(new Error('无权访问（状态码403），请检查 SecretId/SecretKey'));
        }
        if (err.code === 'ENOTFOUND' || err.code === 'ETIMEOUT') {
          return reject(new Error('网络连接失败，请检查 Region 是否正确'));
        }
        return reject(new Error(err.message || '连接失败'));
      }
      resolve(data);
    });
  });
}

module.exports = { getCos, reloadCos, ensureBucket, uploadFile, uploadBuffer, deleteFile, getDownloadUrl, isConfigured, testConnection };
