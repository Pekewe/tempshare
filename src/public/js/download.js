(function () {
  var verifyBtn = document.getElementById('verifyBtn');
  var passwordInput = document.getElementById('password');
  var errorMsg = document.getElementById('errorMsg');
  var downloadCard = document.getElementById('downloadCard');
  var downloadBtn = document.getElementById('downloadBtn');

  if (!verifyBtn || !fileId) return;

  verifyBtn.addEventListener('click', function () {
    var password = passwordInput.value.trim();
    if (!password) {
      showError('请输入提取密码');
      return;
    }

    errorMsg.style.display = 'none';
    verifyBtn.disabled = true;
    verifyBtn.textContent = '验证中...';

    var xhr = new XMLHttpRequest();
    xhr.addEventListener('load', function () {
      verifyBtn.disabled = false;
      verifyBtn.textContent = '验证密码';
      try {
        var resp = JSON.parse(xhr.responseText);
        if (resp.success) {
          downloadCard.style.display = 'block';
          if (resp.data.downloadUrl) {
            downloadBtn.href = resp.data.downloadUrl;
            downloadBtn.style.display = 'inline-block';
            downloadBtn.textContent = '下载 ' + resp.data.name;
          }
        } else {
          showError(resp.message || '密码错误');
        }
      } catch (e) {
        showError('服务器返回异常');
      }
    });
    xhr.addEventListener('error', function () {
      verifyBtn.disabled = false;
      verifyBtn.textContent = '验证密码';
      showError('网络错误，请重试');
    });
    xhr.open('POST', '/download/' + fileId + '/verify');
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.send(JSON.stringify({ password: password }));
  });

  passwordInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') verifyBtn.click();
  });

  function showError(msg) {
    errorMsg.textContent = msg;
    errorMsg.style.display = 'block';
  }
})();
