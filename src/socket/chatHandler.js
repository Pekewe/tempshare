const chatModel = require('../models/chat');
const roomModel = require('../models/room');
const sysConfigModel = require('../models/sysConfig');
const { escapeHtml } = require('../services/utils');
const { destroyRoom } = require('../services/cleanupService');
const config = require('../config');

const ROOM_DESTROY_GRACE_MS = 10000;

function setupSocket(io) {
  const roomClients = new Map();
  const roomDestroyTimers = new Map();

  function countRoomClients(roomId) {
    const clients = roomClients.get(roomId);
    if (!clients) return 0;
    const ioRoom = io.sockets.adapter.rooms.get(roomId);
    if (!ioRoom) return 0;
    let count = 0;
    for (const sid of clients) {
      if (ioRoom.has(sid)) count++;
    }
    return count;
  }

  function addClient(roomId, socketId) {
    if (!roomClients.has(roomId)) {
      roomClients.set(roomId, new Set());
    }
    roomClients.get(roomId).add(socketId);

    if (roomDestroyTimers.has(roomId)) {
      clearTimeout(roomDestroyTimers.get(roomId));
      roomDestroyTimers.delete(roomId);
      console.log(`[Socket] 房间 ${roomId} 销毁定时器已取消（有用户重新加入）`);
    }
  }

  function removeClient(roomId, socketId) {
    const clients = roomClients.get(roomId);
    if (!clients) return;

    clients.delete(socketId);
    if (clients.size === 0) {
      roomClients.delete(roomId);
    }

    const remaining = countRoomClients(roomId);
    if (remaining <= 0 && !roomDestroyTimers.has(roomId)) {
      console.log(`[Socket] 房间 ${roomId} 无用户，${ROOM_DESTROY_GRACE_MS / 1000}秒后将自动销毁`);
      const timer = setTimeout(async () => {
        roomDestroyTimers.delete(roomId);
        const reCount = countRoomClients(roomId);
        if (reCount <= 0) {
          try {
            await destroyRoom(roomId);
            io.to(roomId).emit('room-destroyed', { message: '房间已关闭' });
            console.log(`[Socket] 房间 ${roomId} 已自动销毁`);
          } catch (err) {
            console.error(`[Socket] 销毁房间 ${roomId} 失败:`, err.message);
          }
        }
      }, ROOM_DESTROY_GRACE_MS);
      roomDestroyTimers.set(roomId, timer);
    }
  }

  io.on('connection', (socket) => {
    console.log(`[Socket] 新连接: ${socket.id}`);

    socket.on('join-room', (data) => {
      const { roomId, username } = data;

      if (!roomId) {
        socket.emit('error', { message: '缺少房间ID' });
        return;
      }

      const room = roomModel.findById(roomId);
      if (!room || room.status !== 'active') {
        socket.emit('error', { message: '房间不存在或已关闭' });
        return;
      }

      const safeUsername = escapeHtml(username || '匿名用户').substring(0, 20);

      socket.join(roomId);
      socket.roomId = roomId;
      socket.username = safeUsername;
      socket.userId = socket.id.substring(0, 8);

      addClient(roomId, socket.id);
      roomModel.touchActivity(roomId);

      const recentMessages = chatModel.findByRoom(roomId, 50, 0);
      socket.emit('chat-history', recentMessages.map(m => ({
        id: m.id,
        userId: m.user_id,
        username: m.username,
        content: m.content,
        time: m.created_at,
      })));

      socket.to(roomId).emit('user-joined', {
        userId: socket.userId,
        username: safeUsername,
      });

      socket.emit('joined', {
        roomId,
        userId: socket.userId,
        username: safeUsername,
      });

      console.log(`[Socket] ${safeUsername} 加入房间 ${roomId}（当前连接数: ${countRoomClients(roomId)}）`);
    });

    socket.on('chat-message', (data) => {
      const { content } = data;
      const roomId = socket.roomId;

      if (!roomId || !content || !content.trim()) return;

      const maxLength = sysConfigModel.getInt('chat_max_message_length', config.room.maxMessageLength);
      const safeContent = escapeHtml(content.trim()).substring(0, maxLength);
      const safeUsername = socket.username || '匿名用户';

      chatModel.create({
        room_id: roomId,
        user_id: socket.userId,
        username: safeUsername,
        content: safeContent,
      });

      roomModel.touchActivity(roomId);

      io.to(roomId).emit('chat-message', {
        userId: socket.userId,
        username: safeUsername,
        content: safeContent,
        time: Math.floor(Date.now() / 1000),
      });
    });

    socket.on('file-uploaded', (data) => {
      const roomId = socket.roomId;
      if (!roomId) return;

      socket.to(roomId).emit('file-list-update', {
        action: 'added',
        file: data,
      });
    });

    socket.on('disconnect', () => {
      if (socket.roomId) {
        removeClient(socket.roomId, socket.id);
        if (socket.username) {
          socket.to(socket.roomId).emit('user-left', {
            userId: socket.userId,
            username: socket.username,
          });
          console.log(`[Socket] ${socket.username} 离开房间 ${socket.roomId}`);
        }
      }
    });
  });
}

module.exports = { setupSocket };
