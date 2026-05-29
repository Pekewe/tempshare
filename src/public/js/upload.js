(function () {
  const uploadArea = document.getElementById('uploadArea');
  const fileInput = document.getElementById('fileInput');
  const fileInfo = document.getElementById('fileInfo');
  const fileName = document.getElementById('fileName');
  const fileSize = document.getElementById('fileSize');
  const uploadBtn = document.getElementById('uploadBtn');
  const expireMinutes = document.getElementById('expireMinutes');
  const progressBar = document.getElementById('progressBar');
  const progressFill = document.getElementById('progressFill');
  const progressText = document.getElementById('progressText');
  const resultCard = document.getElementById('resultCard');
  const resultUrl = document.getElementById('resultUrl');
  const resultPassword = document.getElementById('resultPassword');
  const resultExpire = document.getElementById('resultExpire');
  const copyBtn = document.getElementById('copyBtn');
  const uploadAgainBtn = document.getElementById('uploadAgainBtn');

  let selectedFile = null;

  uploadArea.addEventListener('click', function () {
    fileInput.click();
  });

  uploadArea.addEventListener('dragover', function (e) {
    e.preventDefault();
    uploadArea.classList.add('drag-over');
  });

  uploadArea.addEventListener('dragleave', function () {
    uploadArea.classList.remove('drag-over');
  });

  uploadArea.addEventListener('drop', function (e) {
    e.preventDefault();
    uploadArea.classList.remove('drag-over');
    if (e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
    }
  });

  fileInput.addEventListener('change', function () {
    if (fileInput.files.length > 0) {
      handleFile(fileInput.files[0]);
    }
  });

  function handleFile(file) {
    selectedFile = file;
    fileName.textContent = file.name;
    fileSize.textContent = formatSize(file.size);
    fileInfo.style.display = 'block';
    uploadBtn.disabled = false;
  }

  uploadBtn.addEventListener('click', function () {
    if (!selectedFile) return;
    startUpload();
  });

  function startUpload() {
    uploadBtn.disabled = true;
    progressBar.style.display = 'block';
    progressText.style.display = 'block';
    progressFill.style.width = '0%';
    progressText.textContent = '准备上传...';
    resultCard.style.display = 'none';

    var formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('expire_minutes', expireMinutes.value);

    var xhr = new XMLHttpRequest();

    xhr.upload.addEventListener('progress', function (e) {
      if (e.lengthComputable) {
        var pct = Math.round((e.loaded / e.total) * 100);
        progressFill.style.width = pct + '%';
        progressText.textContent = '上传中 ' + pct + '% (' + formatSize(e.loaded) + ' / ' + formatSize(e.total) + ')';
      }
    });

    xhr.addEventListener('load', function () {
      try {
        var resp = JSON.parse(xhr.responseText);
        if (resp.success) {
          progressText.textContent = '上传完成！';
          showResult(resp.data);
        } else {
          progressText.textContent = '上传失败: ' + (resp.message || '未知错误');
          uploadBtn.disabled = false;
        }
      } catch (e) {
        progressText.textContent = '上传失败: 服务器返回异常';
        uploadBtn.disabled = false;
      }
    });

    xhr.addEventListener('error', function () {
      progressText.textContent = '上传失败: 网络错误';
      uploadBtn.disabled = false;
    });

    xhr.open('POST', '/upload');
    xhr.send(formData);
  }

  function showResult(data) {
    var fullUrl = window.location.origin + data.url;
    resultUrl.textContent = fullUrl;
    resultPassword.textContent = data.password;
    var expireDate = new Date(data.expire_at * 1000);
    resultExpire.textContent = expireDate.toLocaleString('zh-CN');
    resultCard.style.display = 'block';
    resultCard.scrollIntoView({ behavior: 'smooth' });
  }

  copyBtn.addEventListener('click', function () {
    var url = window.location.origin + resultUrl.textContent.replace(window.location.origin, '');
    var pwd = resultPassword.textContent;
    var text = '下载链接: ' + url + '\n提取密码: ' + pwd;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(function () {
        showToast('已复制到剪贴板');
      });
    } else {
      var ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast('已复制到剪贴板');
    }
  });

  uploadAgainBtn.addEventListener('click', function () {
    resultCard.style.display = 'none';
    progressBar.style.display = 'none';
    progressText.style.display = 'none';
    fileInfo.style.display = 'none';
    selectedFile = null;
    fileInput.value = '';
    uploadBtn.disabled = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  function formatSize(bytes) {
    if (bytes === 0) return '0 B';
    var units = ['B', 'KB', 'MB', 'GB', 'TB'];
    var i = Math.floor(Math.log(bytes) / Math.log(1024));
    return (bytes / Math.pow(1024, i)).toFixed(2) + ' ' + units[i];
  }

  function showToast(msg) {
    var toast = document.createElement('div');
    toast.className = 'toast success';
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(function () { document.body.removeChild(toast); }, 2500);
  }
})();
