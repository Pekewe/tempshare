const config = require('../config');

function getAdminPassword() {
  try {
    const sysConfigModel = require('../models/sysConfig');
    const dbPassword = sysConfigModel.get('admin_password', null);
    if (dbPassword) return dbPassword;
  } catch (_) {}
  return config.admin.password;
}

function verifyAdmin(username, password) {
  if (username !== config.admin.username) return false;

  const adminPassword = getAdminPassword();
  return password === adminPassword;
}

function adminAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Basic ')) {
    res.setHeader('WWW-Authenticate', 'Basic realm="Admin Area"');
    return res.status(401).json({ success: false, message: '需要管理员认证' });
  }

  const base64Credentials = authHeader.split(' ')[1];
  const credentials = Buffer.from(base64Credentials, 'base64').toString('utf-8');
  const [username, password] = credentials.split(':');

  if (verifyAdmin(username, password)) {
    req.isAdmin = true;
    return next();
  }

  res.setHeader('WWW-Authenticate', 'Basic realm="Admin Area"');
  return res.status(401).json({ success: false, message: '认证失败' });
}

function adminPageAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Basic ')) {
    res.setHeader('WWW-Authenticate', 'Basic realm="Admin Area"');
    return res.status(401).send('需要管理员认证');
  }

  const base64Credentials = authHeader.split(' ')[1];
  const credentials = Buffer.from(base64Credentials, 'base64').toString('utf-8');
  const [username, password] = credentials.split(':');

  if (verifyAdmin(username, password)) {
    req.isAdmin = true;
    return next();
  }

  res.setHeader('WWW-Authenticate', 'Basic realm="Admin Area"');
  return res.status(401).send('认证失败');
}

module.exports = { adminAuth, adminPageAuth, getAdminPassword, verifyAdmin };
