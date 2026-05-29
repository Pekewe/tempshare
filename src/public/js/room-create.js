(function () {
  var createBtn = document.getElementById('createBtn');
  var roomNameInput = document.getElementById('roomName');
  var roomPasswordInput = document.getElementById('roomPassword');
  var errorMsg = document.getElementById('errorMsg');
  var joinBtn = document.getElementById('joinBtn');
  var joinRoomId = document.getElementById('joinRoomId');
  var joinRoomPassword = document.getElementById('joinRoomPassword');

  createBtn.addEventListener('click', function () {
    var name = roomNameInput.value.trim();
    if (!name) {
      errorMsg.textContent = '请输入房间名称';
      errorMsg.style.display = 'block';
      return;
    }

    var password = roomPasswordInput.value.trim();
    if (!password) {
      errorMsg.textContent = '请输入房间密码';
      errorMsg.style.display = 'block';
      return;
    }
    if (password.length > 8) {
      errorMsg.textContent = '密码最多8位';
      errorMsg.style.display = 'block';
      return;
    }

    errorMsg.style.display = 'none';
    createBtn.disabled = true;
    createBtn.textContent = '创建中...';

    var xhr = new XMLHttpRequest();
    xhr.addEventListener('load', function () {
      createBtn.disabled = false;
      createBtn.textContent = '创建房间';
      try {
        var resp = JSON.parse(xhr.responseText);
        if (resp.success) {
          window.location.href = '/room/' + resp.data.roomId;
        } else {
          errorMsg.textContent = resp.message || '创建失败';
          errorMsg.style.display = 'block';
        }
      } catch (e) {
        errorMsg.textContent = '服务器返回异常';
        errorMsg.style.display = 'block';
      }
    });
    xhr.addEventListener('error', function () {
      createBtn.disabled = false;
      createBtn.textContent = '创建房间';
      errorMsg.textContent = '网络错误';
      errorMsg.style.display = 'block';
    });

    xhr.open('POST', '/room/api/create');
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.send(JSON.stringify({ roomName: name, password: password }));
  });

  joinBtn.addEventListener('click', function () {
    var roomId = joinRoomId.value.trim();
    if (!roomId) {
      alert('请输入房间号');
      return;
    }
    window.location.href = '/room/' + roomId;
  });

  roomNameInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') createBtn.click();
  });

  joinRoomId.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') joinBtn.click();
  });
})();
