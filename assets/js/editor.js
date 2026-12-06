/* ============================================================
   editor.js — 轻量页面编辑器（纯前端，无后端）
   每一页都能：修改标题文字、删除图片、插入图片
   内容保存在浏览器 localStorage，按页面隔离

   进入编辑模式：URL 加 ?edit=1，或按 Ctrl / Cmd + E
   平时页面不显示任何编辑控件（首页严格保持原图一模一样）
   ============================================================ */
(function () {
  'use strict';

  var EDIT = new URLSearchParams(location.search).get('edit') === '1';
  var PAGE = document.body.dataset.page || 'page';
  var KEY = 'proj2026:content:' + PAGE;

  var store = {
    read: function () {
      try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; }
      catch (e) { return {}; }
    },
    write: function (d) {
      try { localStorage.setItem(KEY, JSON.stringify(d)); return true; }
      catch (e) {
        window.alert('保存失败：本地存储空间约 5MB，图片可能过大。建议改用「图片 URL」方式插入，或换一张小图。');
        return false;
      }
    },
    clear: function () { try { localStorage.removeItem(KEY); } catch (e) {} }
  };

  var data = store.read();
  data.titles = data.titles || {};
  data.images = data.images || [];
  data.removed = data.removed || {};

  var slots = Array.prototype.slice.call(document.querySelectorAll('[data-title-slot]'));
  var editables = Array.prototype.slice.call(document.querySelectorAll('[data-editable-title]'));
  var baseImgs = Array.prototype.slice.call(document.querySelectorAll('[data-image-id]'));
  var zone = document.querySelector('[data-extra-images]');
  var renderImgList = null;

  function key(el) { return el.getAttribute('data-title-key') || 'title'; }
  function def(el) { return el.getAttribute('data-default') || el.textContent.trim(); }
  function label(el) { return el.getAttribute('data-title-label') || key(el); }

  /* ---------------- 标题文字 ---------------- */
  function applyTitles() {
    slots.forEach(function (el) {
      var k = key(el), val = data.titles[k];
      if (EDIT) {
        el.hidden = false;
        el.textContent = val || def(el);
        el.contentEditable = 'true';
        el.classList.add('editor-outline');
      } else {
        el.contentEditable = 'false';
        el.classList.remove('editor-outline');
        if (val) { el.textContent = val; el.hidden = false; }
        else { el.hidden = true; }
      }
    });
    editables.forEach(function (el) {
      var k = key(el), val = data.titles[k];
      el.textContent = val || def(el);
      if (EDIT) { el.contentEditable = 'true'; el.classList.add('editor-outline'); }
      else { el.contentEditable = 'false'; el.classList.remove('editor-outline'); }
    });
  }

  function saveTitle(el) {
    var k = key(el), val = el.textContent.trim();
    if (val && val !== def(el)) data.titles[k] = val;
    else delete data.titles[k];
    store.write(data);
  }

  document.addEventListener('focusout', function (e) {
    var el = e.target;
    if (el && el.getAttribute && (el.hasAttribute('data-title-slot') || el.hasAttribute('data-editable-title'))) {
      saveTitle(el);
    }
  });

  /* ---------------- 图片：删除 / 恢复 / 插入 ---------------- */
  function applyRemoved() {
    baseImgs.forEach(function (el) {
      var id = el.getAttribute('data-image-id');
      el.style.display = data.removed[id] ? 'none' : '';
    });
  }

  function renderExtra() {
    if (!zone) return;
    zone.innerHTML = '';
    data.images.forEach(function (item) {
      var fig = document.createElement('figure');
      fig.className = 'extra-img';
      fig.setAttribute('data-image-id', item.id);
      var img = document.createElement('img');
      img.src = item.src;
      img.alt = item.name || '插入的图片';
      fig.appendChild(img);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'editor-img-btn';
      btn.textContent = '✕ 删除';
      btn.setAttribute('data-del-extra', item.id);
      fig.appendChild(btn);
      zone.appendChild(fig);
    });
  }

  function addImage(src, name) {
    var item = { id: 'extra-' + Date.now(), src: src, name: name || '插入的图片' };
    data.images.push(item);
    if (!store.write(data)) { data.images.pop(); return; }
    renderExtra();
    if (renderImgList) renderImgList();
  }

  function compress(file, cb) {
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, 1200 / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        cb(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = function () { window.alert('无法读取该图片文件'); };
      img.src = reader.result;
    };
    reader.onerror = function () { window.alert('无法读取该文件'); };
    reader.readAsDataURL(file);
  }

  document.addEventListener('click', function (e) {
    var el = e.target, id;
    if (!el || !el.getAttribute) return;
    if ((id = el.getAttribute('data-toggle-base'))) {
      if (data.removed[id]) delete data.removed[id]; else data.removed[id] = true;
      store.write(data); applyRemoved(); if (renderImgList) renderImgList();
    } else if ((id = el.getAttribute('data-del-base'))) {
      data.removed[id] = true;
      store.write(data); applyRemoved(); if (renderImgList) renderImgList();
    } else if ((id = el.getAttribute('data-del-extra'))) {
      data.images = data.images.filter(function (x) { return x.id !== id; });
      store.write(data); renderExtra(); if (renderImgList) renderImgList();
    }
  });

  /* ---------------- 编辑工具条 ---------------- */
  function buildBar() {
    var bar = document.createElement('div');
    bar.className = 'editor-bar';
    bar.innerHTML =
      '<h3>✎ 页面编辑 <small>' + PAGE + '</small></h3>' +
      '<p class="editor-note">按 Ctrl / ⌘ + E 切换编辑模式。修改自动保存在本机浏览器，刷新后仍有效；带虚线框的文字可直接点击修改。</p>' +
      '<section><h4>标题文字</h4><div class="ed-titles"></div></section>' +
      '<section><h4>插入图片</h4>' +
      '<input type="file" accept="image/*" class="ed-file">' +
      '<div class="editor-bar__row"><input type="url" class="ed-url" placeholder="或粘贴图片 URL"><button class="ed-url-add">添加</button></div>' +
      '</section>' +
      '<section><h4>图片管理</h4><div class="ed-imglist"></div></section>' +
      '<section class="editor-bar__row"><button class="ed-reset">重置本页</button><button class="ed-exit">退出编辑</button></section>';
    document.body.appendChild(bar);
    document.body.classList.add('is-editing');

    // 每张默认图右上角放一个删除按钮
    baseImgs.forEach(function (el) {
      var host = el.parentElement;
      if (!host) return;
      if (window.getComputedStyle(host).position === 'static') host.style.position = 'relative';
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'editor-img-btn';
      b.textContent = '✕ 删除';
      b.setAttribute('data-del-base', el.getAttribute('data-image-id'));
      host.appendChild(b);
    });

    // 标题输入框（与页面上的可编辑文字双向同步）
    var box = bar.querySelector('.ed-titles');
    slots.concat(editables).forEach(function (el) {
      var k = key(el), d = def(el);
      var row = document.createElement('label');
      row.className = 'ed-title-row';
      var cap = document.createElement('span');
      cap.textContent = label(el);
      row.appendChild(cap);
      var input = document.createElement('input');
      input.type = 'text';
      input.value = data.titles[k] || d;
      input.addEventListener('input', function () {
        var v = input.value.trim();
        if (v && v !== d) data.titles[k] = v; else delete data.titles[k];
        store.write(data);
        applyTitles();
      });
      row.appendChild(input);
      box.appendChild(row);
    });

    renderImgList = function () {
      var list = bar.querySelector('.ed-imglist');
      list.innerHTML = '';
      baseImgs.forEach(function (el) {
        var id = el.getAttribute('data-image-id');
        var row = document.createElement('div');
        row.className = 'ed-img-row';
        var s = document.createElement('span');
        s.textContent = id + '（默认图' + (data.removed[id] ? ' · 已隐藏' : '') + '）';
        var b = document.createElement('button');
        b.textContent = data.removed[id] ? '恢复' : '删除';
        b.setAttribute('data-toggle-base', id);
        row.appendChild(s); row.appendChild(b); list.appendChild(row);
      });
      data.images.forEach(function (item) {
        var row = document.createElement('div');
        row.className = 'ed-img-row';
        var s = document.createElement('span');
        s.textContent = item.name || '插入的图片';
        var b = document.createElement('button');
        b.textContent = '删除';
        b.setAttribute('data-del-extra', item.id);
        row.appendChild(s); row.appendChild(b); list.appendChild(row);
      });
    };
    renderImgList();

    bar.querySelector('.ed-file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) compress(f, function (src) { addImage(src, f.name); });
      e.target.value = '';
    });
    bar.querySelector('.ed-url-add').addEventListener('click', function () {
      var u = bar.querySelector('.ed-url').value.trim();
      if (!u) return;
      addImage(u, 'URL 图片');
      bar.querySelector('.ed-url').value = '';
    });
    bar.querySelector('.ed-reset').addEventListener('click', function () {
      if (!window.confirm('重置本页的所有标题与图片改动？')) return;
      store.clear();
      location.reload();
    });
    bar.querySelector('.ed-exit').addEventListener('click', function () {
      var u = new URL(location.href);
      u.searchParams.delete('edit');
      location.href = u.toString();
    });
  }

  /* ---------------- 模式切换快捷键 ---------------- */
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'e' || e.key === 'E')) {
      e.preventDefault();
      var u = new URL(location.href);
      if (u.searchParams.get('edit') === '1') u.searchParams.delete('edit');
      else u.searchParams.set('edit', '1');
      location.href = u.toString();
    }
  });

  /* ---------------- 初始化 ---------------- */
  function setUnit() {
    var poster = document.querySelector('.poster');
    if (poster) poster.style.setProperty('--u', (poster.clientWidth / 736) + 'px');
  }
  window.addEventListener('resize', setUnit);
  setUnit();

  applyTitles();
  applyRemoved();
  renderExtra();
  if (EDIT) buildBar();
})();
