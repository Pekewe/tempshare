(function () {
  var socket = io();
  var roomData = window.roomData;
  var userList = document.getElementById('userList');
  var fileList = document.getElementById('fileList');
  var chatMessages = document.getElementById('chatMessages');
  var chatInput = document.getElementById('chatInput');
  var sendBtn = document.getElementById('sendBtn');
  var roomUploadBtn = document.getElementById('roomUploadBtn');
  var roomFileInput = document.getElementById('roomFileInput');
  var leaveBtn = document.getElementById('leaveBtn');
  var joinOverlay = document.getElementById('joinOverlay');
  var joinRoomBtn = document.getElementById('joinRoomBtn');
  var cancelJoinBtn = document.getElementById('cancelJoinBtn');
  var joinError = document.getElementById('joinError');
  var localUsers = [];

  joinOverlay.style.display = 'flex';

  cancelJoinBtn.addEventListener('click', function () {
    window.location.href = '/';
  });

  joinRoomBtn.addEventListener('click', function () {
    var username = document.getElementById('username').value.trim();
    if (!username) {
      joinError.textContent = '请输入昵称';
      joinError.style.display = 'block';
      return;
    }

    var password = document.getElementById('joinPassword').value.trim();
    var xhr = new XMLHttpRequest();
    xhr.addEventListener('load', function () {
      try {
        var resp = JSON.parse(xhr.responseText);
        if (resp.success) {
          joinOverlay.style.display = 'none';
          socket.emit('join-room', { roomId: roomData.id, username: username });
        } else {
          joinError.textContent = resp.message || '密码错误';
          joinError.style.display = 'block';
        }
      } catch (e) {
        joinError.textContent = '服务器异常';
        joinError.style.display = 'block';
      }
    });
    xhr.open('POST', '/room/api/join');
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.send(JSON.stringify({ roomId: roomData.id, password: password }));
  });

  var joinPasswordInput = document.getElementById('joinPassword');
  var usernameInput = document.getElementById('username');
  if (joinPasswordInput) {
    joinPasswordInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') joinRoomBtn.click();
    });
  }
  if (usernameInput) {
    usernameInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') joinRoomBtn.click();
    });
  }

  socket.on('joined', function (data) {
    addUser(data.userId, data.username, true);
  });

  socket.on('chat-history', function (messages) {
    messages.forEach(function (m) {
      appendMessage(m.userId, m.username, m.content, false);
    });
    scrollChat();
  });

  socket.on('user-joined', function (data) {
    addUser(data.userId, data.username, false);
    appendSystemMessage(data.username + ' 加入了房间');
  });

  socket.on('user-left', function (data) {
    removeUser(data.userId);
    appendSystemMessage(data.username + ' 离开了房间');
  });

  socket.on('chat-message', function (data) {
    appendMessage(data.userId, data.username, data.content, false);
    scrollChat();
  });

  socket.on('file-list-update', function () {
    loadRoomFiles();
  });

  socket.on('error', function (data) {
    alert(data.message || '发生错误');
  });

  socket.on('room-destroyed', function (data) {
    alert(data.message || '房间已关闭');
    window.location.href = '/';
  });

  function addUser(userId, username, isMe) {
    if (localUsers.find(function (u) { return u.userId === userId; })) return;
    localUsers.push({ userId: userId, username: username, isMe: isMe });
    renderUsers();
  }

  function removeUser(userId) {
    localUsers = localUsers.filter(function (u) { return u.userId !== userId; });
    renderUsers();
  }

  function renderUsers() {
    userList.innerHTML = '';
    localUsers.forEach(function (u) {
      var li = document.createElement('li');
      li.textContent = u.username + (u.isMe ? ' (我)' : '');
      userList.appendChild(li);
    });
  }

  function appendSystemMessage(text) {
    var div = document.createElement('div');
    div.className = 'chat-message system';
    div.innerHTML = '<div class="msg-content">' + escapeHtml(text) + '</div>';
    chatMessages.appendChild(div);
    scrollChat();
  }

  function appendMessage(userId, username, content, isMine) {
    var div = document.createElement('div');
    div.className = 'chat-message';
    div.innerHTML =
      '<div class="msg-meta">' +
      '<span class="msg-user">' + escapeHtml(username) + '</span>' +
      '</div>' +
      '<div class="msg-content">' + escapeHtml(content) + '</div>';
    chatMessages.appendChild(div);
  }

  function scrollChat() {
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function sendMessage() {
    var content = chatInput.value.trim();
    if (!content) return;

    socket.emit('chat-message', { content: content });
    chatInput.value = '';
    chatInput.focus();
  }

  sendBtn.addEventListener('click', sendMessage);
  chatInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') sendMessage();
  });

  roomUploadBtn.addEventListener('click', function () {
    roomFileInput.click();
  });

  roomFileInput.addEventListener('change', function () {
    if (!roomFileInput.files.length) return;

    var file = roomFileInput.files[0];
    var formData = new FormData();
    formData.append('file', file);

    var xhr = new XMLHttpRequest();
    xhr.addEventListener('load', function () {
      roomFileInput.value = '';
      try {
        var resp = JSON.parse(xhr.responseText);
        if (resp.success) {
          socket.emit('file-uploaded', resp.data);
          loadRoomFiles();
        } else {
          alert(resp.message || '上传失败');
        }
      } catch (e) {
        alert('上传失败');
      }
    });
    xhr.addEventListener('error', function () {
      alert('网络错误');
      roomFileInput.value = '';
    });

    xhr.open('POST', '/room/api/' + roomData.id + '/upload');
    xhr.send(formData);
  });

  function loadRoomFiles() {
    var xhr = new XMLHttpRequest();
    xhr.addEventListener('load', function () {
      try {
        var resp = JSON.parse(xhr.responseText);
        if (resp.success) {
          renderFiles(resp.data);
        }
      } catch (e) {}
    });
    xhr.open('GET', '/room/api/' + roomData.id + '/files');
    xhr.send();
  }

  function renderFiles(files) {
    fileList.innerHTML = '';
    files.forEach(function (f) {
      var li = document.createElement('li');
      li.innerHTML =
        '<span>' + escapeHtml(f.original_name) + ' (' + formatSize(f.file_size) + ')</span>' +
        '<a href="/room/api/' + roomData.id + '/files/' + f.id + '/download" target="_blank">下载</a>';
      fileList.appendChild(li);
    });
  }

  leaveBtn.addEventListener('click', function () {
    if (confirm('确定要离开房间吗？')) {
      window.location.href = '/room/create';
    }
  });

  loadRoomFiles();

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function formatSize(bytes) {
    if (bytes === 0) return '0 B';
    var units = ['B', 'KB', 'MB', 'GB'];
    var i = Math.floor(Math.log(bytes) / Math.log(1024));
    return (bytes / Math.pow(1024, i)).toFixed(1) + ' ' + units[i];
  }
})();
