(function () {
  var tabs = document.querySelectorAll('.admin-sidebar nav a');
  var tabContents = document.querySelectorAll('.tab-content');

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function (e) {
      e.preventDefault();
      var targetId = 'tab-' + this.dataset.tab;

      tabs.forEach(function (t) { t.classList.remove('active'); });
      this.classList.add('active');

      tabContents.forEach(function (tc) { tc.classList.remove('active'); });
      var target = document.getElementById(targetId);
      if (target) {
        target.classList.add('active');
        loadTabData(this.dataset.tab);
      }
    });
  });

  function loadTabData(tab) {
    switch (tab) {
      case 'dashboard': loadDashboard(); break;
      case 'files': loadFiles(1); break;
      case 'rooms': loadRooms(); break;
      case 'logs': loadLogs(1); break;
      case 'storage': loadStorage(); break;
      case 'config': loadConfig(); break;
      case 'password': initPasswordTab(); break;
    }
  }

  function api(url, method, body) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.addEventListener('load', function () {
        try {
          resolve(JSON.parse(xhr.responseText));
        } catch (e) {
          reject(new Error('JSON parse error'));
        }
      });
      xhr.addEventListener('error', function () { reject(new Error('Network error')); });
      xhr.open(method || 'GET', url);
      xhr.setRequestHeader('Content-Type', 'application/json');
      if (body) {
        xhr.send(JSON.stringify(body));
      } else {
        xhr.send();
      }
    });
  }

  function loadDashboard() {
    api('/admin/api/stats').then(function (resp) {
      if (resp.success) {
        document.getElementById('statFiles').textContent = resp.data.fileCount;
        document.getElementById('statRooms').textContent = resp.data.roomCount;
        document.getElementById('statLogs').textContent = resp.data.logCount;
      }
    });
  }

  var currentFilePage = 1;

  function loadFiles(page) {
    currentFilePage = page;
    document.getElementById('filesLoading').style.display = 'block';
    api('/admin/api/files?page=' + page + '&limit=20').then(function (resp) {
      document.getElementById('filesLoading').style.display = 'none';
      if (resp.success) {
        renderFilesTable(resp.data.files);
        renderPagination('filesPagination', resp.data.page, resp.data.totalPages, loadFiles);
      }
    });
  }

  function renderFilesTable(files) {
    var tbody = document.getElementById('filesTableBody');
    tbody.innerHTML = '';
    if (files.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#999;">暂无数据</td></tr>';
      return;
    }
    files.forEach(function (f) {
      var badgeClass = f.status === 'active' ? 'badge-active' : (f.status === 'expired' ? 'badge-expired' : 'badge-deleted');
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td title="' + escapeHtml(f.original_name) + '">' + truncate(f.original_name, 30) + '</td>' +
        '<td>' + f.sizeDisplay + '</td>' +
        '<td>' + f.uploader_ip + '</td>' +
        '<td>' + f.download_count + '</td>' +
        '<td><span class="badge ' + badgeClass + '">' + f.status + '</span></td>' +
        '<td>' + f.expireDisplay + '</td>' +
        '<td>' +
        (f.status === 'active'
          ? '<button class="btn btn-small btn-primary" onclick="window._extendFile(\'' + f.id + '\')">延长</button> ' +
            '<button class="btn btn-small btn-danger" onclick="window._deleteFile(\'' + f.id + '\')">删除</button>'
          : '<span style="color:#999;">-</span>') +
        '</td>';
      tbody.appendChild(tr);
    });
  }

  window._extendFile = function (id) {
    var mins = prompt('延长多少分钟？', '60');
    if (!mins) return;
    api('/admin/api/files/' + id + '/extend', 'POST', { expire_minutes: parseInt(mins) }).then(function (resp) {
      if (resp.success) {
        showToast('已延长有效期', 'success');
        loadFiles(currentFilePage);
      } else {
        showToast(resp.message || '操作失败', 'error');
      }
    });
  };

  window._deleteFile = function (id) {
    if (!confirm('确定删除此文件？')) return;
    api('/admin/api/files/' + id + '/delete', 'POST').then(function (resp) {
      if (resp.success) {
        showToast('文件已删除', 'success');
        loadFiles(currentFilePage);
      } else {
        showToast(resp.message || '操作失败', 'error');
      }
    });
  };

  function loadRooms() {
    document.getElementById('roomsLoading').style.display = 'block';
    api('/admin/api/rooms').then(function (resp) {
      document.getElementById('roomsLoading').style.display = 'none';
      if (resp.success) {
        renderRoomsTable(resp.data);
      }
    });
  }

  function renderRoomsTable(rooms) {
    var tbody = document.getElementById('roomsTableBody');
    tbody.innerHTML = '';
    if (rooms.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#999;">暂无活跃房间</td></tr>';
      return;
    }
    rooms.forEach(function (r) {
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td><strong>' + r.id + '</strong></td>' +
        '<td>' + escapeHtml(r.name) + '</td>' +
        '<td>' + r.room_type + '</td>' +
        '<td>' + r.creator_ip + '</td>' +
        '<td>' + r.createdDisplay + '</td>' +
        '<td>' + r.lastActiveDisplay + '</td>' +
        '<td>' +
        '<button class="btn btn-small btn-secondary" onclick="window._viewChat(\'' + r.id + '\')">聊天记录</button> ' +
        '<button class="btn btn-small btn-danger" onclick="window._dismissRoom(\'' + r.id + '\')">解散</button>' +
        '</td>';
      tbody.appendChild(tr);
    });
  }

  window._viewChat = function (roomId) {
    api('/admin/api/rooms/' + roomId + '/messages').then(function (resp) {
      if (resp.success) {
        var chatLog = document.getElementById('chatLog');
        chatLog.innerHTML = '';
        if (resp.data.length === 0) {
          chatLog.innerHTML = '<p style="color:#999;text-align:center;">暂无聊天记录</p>';
        } else {
          resp.data.forEach(function (m) {
            var div = document.createElement('div');
            div.className = 'chat-entry';
            div.innerHTML =
              '<div class="chat-meta">' + m.timeDisplay + '</div>' +
              '<span class="chat-user">' + escapeHtml(m.username) + ':</span> ' +
              escapeHtml(m.content);
            chatLog.appendChild(div);
          });
        }
        document.getElementById('roomMessagesModal').style.display = 'flex';
      }
    });
  };

  window._dismissRoom = function (id) {
    if (!confirm('确定解散此房间？所有聊天记录和文件将被删除。')) return;
    api('/admin/api/rooms/' + id + '/dismiss', 'POST').then(function (resp) {
      if (resp.success) {
        showToast('房间已解散', 'success');
        loadRooms();
      } else {
        showToast(resp.message || '操作失败', 'error');
      }
    });
  };

  document.querySelector('.modal-close') && document.querySelector('.modal-close').addEventListener('click', function () {
    document.getElementById('roomMessagesModal').style.display = 'none';
  });

  var currentLogPage = 1;

  function loadLogs(page) {
    currentLogPage = page;
    document.getElementById('logsLoading').style.display = 'block';
    api('/admin/api/logs?page=' + page + '&limit=30').then(function (resp) {
      document.getElementById('logsLoading').style.display = 'none';
      if (resp.success) {
        renderLogsTable(resp.data.logs);
        renderPagination('logsPagination', resp.data.page, resp.data.totalPages, loadLogs);
      }
    });
  }

  function renderLogsTable(logs) {
    var tbody = document.getElementById('logsTableBody');
    tbody.innerHTML = '';
    if (logs.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#999;">暂无日志</td></tr>';
      return;
    }
    logs.forEach(function (l) {
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td>' + l.timeDisplay + '</td>' +
        '<td>' + l.action + '</td>' +
        '<td>' + l.target_type + '</td>' +
        '<td>' + (l.target_id || '-') + '</td>' +
        '<td>' + l.ip + '</td>' +
        '<td>' + escapeHtml(l.detail || '') + '</td>' +
        '<td>' + (l.success ? '<span style="color:#1e8e3e;">成功</span>' : '<span style="color:#ea4335;">失败</span>') + '</td>';
      tbody.appendChild(tr);
    });
  }

  function loadStorage() {
    api('/admin/api/storage').then(function (resp) {
      if (resp.success) {
        var d = resp.data;
        document.getElementById(d.storage_mode === 'cos' ? 'modeCos' : 'modeLocal').checked = true;
        document.getElementById('localStoragePath').value = d.local_storage_path || '';
        document.getElementById('localRoomStoragePath').value = d.local_room_storage_path || '';
        document.getElementById('cosBucket').value = d.cos_bucket || '';
        document.getElementById('cosRegion').value = d.cos_region || 'ap-guangzhou';
        toggleStoragePanels(d.storage_mode);
        if (!d.has_cos_secret && d.storage_mode === 'cos') {
          document.getElementById('modeLocal').checked = true;
          toggleStoragePanels('local');
          showToast('.env 中未配置 COS 密钥，已自动切换为本地存储', 'error');
        }
      }
    });

    document.getElementById('modeLocal').addEventListener('change', function () {
      if (this.checked) toggleStoragePanels('local');
    });
    document.getElementById('modeCos').addEventListener('change', function () {
      if (this.checked) toggleStoragePanels('cos');
    });

    var saveBtn = document.getElementById('saveStorageBtn');
    saveBtn.removeEventListener('click', saveStorage);
    saveBtn.addEventListener('click', saveStorage);

    var testBtn = document.getElementById('testCosBtn');
    testBtn.removeEventListener('click', testCos);
    testBtn.addEventListener('click', testCos);
  }

  function toggleStoragePanels(mode) {
    var localCard = document.getElementById('localStorageConfig');
    var cosCard = document.getElementById('cosStorageConfig');
    if (mode === 'cos') {
      localCard.style.display = 'none';
      cosCard.style.display = 'block';
    } else {
      localCard.style.display = 'block';
      cosCard.style.display = 'none';
    }
  }

  function saveStorage() {
    var storageMode = document.getElementById('modeCos').checked ? 'cos' : 'local';
    var body = { storage_mode: storageMode };

    if (storageMode === 'local') {
      body.local_storage_path = document.getElementById('localStoragePath').value.trim();
      body.local_room_storage_path = document.getElementById('localRoomStoragePath').value.trim();
    } else {
      body.cos_bucket = document.getElementById('cosBucket').value.trim();
      body.cos_region = document.getElementById('cosRegion').value;
    }

    if (storageMode === 'cos') {
      if (!body.cos_bucket) {
        showToast('请填写 COS Bucket 名称', 'error');
        return;
      }
    }

    api('/admin/api/storage', 'POST', body).then(function (resp) {
      if (resp.success) {
        showToast(resp.message || '存储设置已保存', 'success');
      } else {
        showToast(resp.message || '保存失败', 'error');
      }
    });
  }

  function testCos() {
    var bucket = document.getElementById('cosBucket').value.trim();
    var region = document.getElementById('cosRegion').value;
    var resultEl = document.getElementById('testCosResult');
    var btn = document.getElementById('testCosBtn');

    if (!bucket) {
      resultEl.className = 'storage-test-result error';
      resultEl.textContent = '请先填写 Bucket 名称';
      return;
    }

    btn.disabled = true;
    btn.textContent = '测试中...';
    resultEl.textContent = '';
    resultEl.className = 'storage-test-result';

    api('/admin/api/storage/test-cos', 'POST', { cos_bucket: bucket, cos_region: region }).then(function (resp) {
      btn.disabled = false;
      btn.textContent = '测试连接';
      if (resp.success) {
        resultEl.className = 'storage-test-result success';
        resultEl.textContent = resp.message;
      } else {
        resultEl.className = 'storage-test-result error';
        resultEl.textContent = resp.message || '连接失败';
      }
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = '测试连接';
      resultEl.className = 'storage-test-result error';
      resultEl.textContent = '网络错误';
    });
  }

  function loadConfig() {
    document.getElementById('configLoading').style.display = 'block';
    api('/admin/api/config').then(function (resp) {
      document.getElementById('configLoading').style.display = 'none';
      if (resp.success) {
        renderConfigTable(resp.data);
      }
    });

    var saveAllBtn = document.getElementById('saveAllConfigBtn');
    saveAllBtn.removeEventListener('click', saveAllConfig);
    saveAllBtn.addEventListener('click', saveAllConfig);

    var addBtn = document.getElementById('addConfigBtn');
    addBtn.removeEventListener('click', addConfigRow);
    addBtn.addEventListener('click', addConfigRow);
  }

  function collectConfigChanges() {
    var tbody = document.getElementById('configTableBody');
    var rows = tbody.querySelectorAll('tr[data-key]');
    var changes = [];
    rows.forEach(function (tr) {
      var keyInput = tr.querySelector('.config-key-input');
      var key = keyInput ? keyInput.value.trim() : tr.getAttribute('data-key');
      if (!key) return;
      var valueInput = tr.querySelector('.config-value');
      var descInput = tr.querySelector('.config-desc');
      if (valueInput) {
        changes.push({
          key: key,
          value: valueInput.value,
          description: descInput ? descInput.value : ''
        });
      }
    });
    return changes;
  }

  function saveAllConfig() {
    var changes = collectConfigChanges();
    if (changes.length === 0) return;

    api('/admin/api/config/batch', 'POST', { configs: changes }).then(function (resp) {
      if (resp.success) {
        showToast(resp.message || '配置已保存', 'success');
        loadConfig();
      } else {
        showToast(resp.message || '保存失败', 'error');
      }
    });
  }

  function addConfigRow() {
    var tbody = document.getElementById('configTableBody');
    var newKey = 'new_config_' + Date.now();
    var tr = document.createElement('tr');
    tr.setAttribute('data-key', newKey);
    tr.setAttribute('data-new', '1');
    tr.innerHTML =
      '<td><input type="text" class="config-key-input" value="" placeholder="配置键" style="width:180px;padding:4px 8px;border:1px solid #d0d5dd;border-radius:4px;font-family:monospace;font-size:0.8em;"></td>' +
      '<td><input type="text" class="config-value" value="" style="width:200px;padding:4px 8px;border:1px solid #d0d5dd;border-radius:4px;"></td>' +
      '<td><input type="text" class="config-desc" value="" placeholder="描述（可选）" style="width:95%;padding:4px 8px;border:1px solid #d0d5dd;border-radius:4px;"></td>';
    tbody.appendChild(tr);
    tr.querySelector('.config-key-input').focus();
  }

  function renderConfigTable(configs) {
    var tbody = document.getElementById('configTableBody');
    tbody.innerHTML = '';
    configs.forEach(function (c) {
      var tr = document.createElement('tr');
      tr.setAttribute('data-key', c.key);
      tr.innerHTML =
        '<td><code>' + escapeHtml(c.key) + '</code></td>' +
        '<td><input type="text" class="config-value" value="' + escapeHtml(c.value) + '" style="width:200px;padding:4px 8px;border:1px solid #d0d5dd;border-radius:4px;"></td>' +
        '<td>' + escapeHtml(c.description) + '</td>';
      tbody.appendChild(tr);
    });
  }

  function renderPagination(containerId, current, total, loadFn) {
    var container = document.getElementById(containerId);
    container.innerHTML = '';
    if (total <= 1) return;

    var prevBtn = document.createElement('button');
    prevBtn.textContent = '上一页';
    prevBtn.disabled = current <= 1;
    prevBtn.addEventListener('click', function () { loadFn(current - 1); });
    container.appendChild(prevBtn);

    for (var i = 1; i <= total; i++) {
      (function (p) {
        var btn = document.createElement('button');
        btn.textContent = p;
        if (p === current) btn.classList.add('active');
        btn.addEventListener('click', function () { loadFn(p); });
        container.appendChild(btn);
      })(i);
    }

    var nextBtn = document.createElement('button');
    nextBtn.textContent = '下一页';
    nextBtn.disabled = current >= total;
    nextBtn.addEventListener('click', function () { loadFn(current + 1); });
    container.appendChild(nextBtn);
  }

  function showToast(msg, type) {
    var toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.className = 'toast ' + (type || '');
    toast.style.display = 'block';
    setTimeout(function () { toast.style.display = 'none'; }, 3000);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function truncate(str, len) {
    if (!str) return '';
    return str.length > len ? str.substring(0, len) + '...' : str;
  }

  function initPasswordTab() {
    var btn = document.getElementById('changePasswordBtn');
    btn.removeEventListener('click', changePassword);
    btn.addEventListener('click', changePassword);
  }

  function changePassword() {
    var currentPassword = document.getElementById('currentPassword').value;
    var newPassword = document.getElementById('newPassword').value;
    var confirmPassword = document.getElementById('confirmPassword').value;

    if (!currentPassword || !newPassword || !confirmPassword) {
      showToast('请填写所有密码字段', 'error');
      return;
    }

    if (newPassword.length < 4 || newPassword.length > 32) {
      showToast('新密码长度需在4-32位之间', 'error');
      return;
    }

    if (newPassword !== confirmPassword) {
      showToast('两次输入的新密码不一致', 'error');
      return;
    }

    var btn = document.getElementById('changePasswordBtn');
    btn.disabled = true;
    btn.textContent = '修改中...';

    api('/admin/api/password', 'POST', {
      current_password: currentPassword,
      new_password: newPassword,
      confirm_password: confirmPassword,
    }).then(function (resp) {
      btn.disabled = false;
      btn.textContent = '修改密码';
      if (resp.success) {
        showToast(resp.message, 'success');
        document.getElementById('currentPassword').value = '';
        document.getElementById('newPassword').value = '';
        document.getElementById('confirmPassword').value = '';
      } else {
        showToast(resp.message || '修改失败', 'error');
      }
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = '修改密码';
      showToast('网络错误，请重试', 'error');
    });
  }

  loadDashboard();
})();
