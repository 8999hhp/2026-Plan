/* ============================================================
   app.js — 勾选进度保存与进度条渲染
   无依赖、无后端。状态存于浏览器 localStorage。
   注意：用 file:// 双击预览时，部分浏览器会隔离各页面的 localStorage，
   跨页进度可能不同步；用 scripts/serve.sh 起本地服务可完全正常。
   ============================================================ */
(function () {
  'use strict';

  var PREFIX = 'proj2026:';
  var memory = {};                 // localStorage 不可用时的内存兜底
  var storageOK = true;

  try {
    localStorage.setItem(PREFIX + '__test', '1');
    localStorage.removeItem(PREFIX + '__test');
  } catch (e) {
    storageOK = false;
  }

  function key(group, index) { return PREFIX + group + ':' + index; }

  function read(k) {
    if (storageOK) { try { return localStorage.getItem(k) === '1'; } catch (e) { /* noop */ } }
    return memory[k] === '1';
  }

  function write(k, on) {
    var v = on ? '1' : '0';
    if (storageOK) { try { localStorage.setItem(k, v); return; } catch (e) { /* noop */ } }
    memory[k] = v;
  }

  function clearGroup(group) {
    if (storageOK) {
      try {
        var doomed = [];
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k && k.indexOf(PREFIX + group + ':') === 0) doomed.push(k);
        }
        doomed.forEach(function (k) { localStorage.removeItem(k); });
      } catch (e) { /* noop */ }
    }
    Object.keys(memory).forEach(function (k) {
      if (k.indexOf(PREFIX + group + ':') === 0) delete memory[k];
    });
  }

  function doneIn(group) {
    var n = 0;
    if (storageOK) {
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k && k.indexOf(PREFIX + group + ':') === 0 && localStorage.getItem(k) === '1') n++;
        }
        return n;
      } catch (e) { /* 落到内存统计 */ }
    }
    Object.keys(memory).forEach(function (k) {
      if (k.indexOf(PREFIX + group + ':') === 0 && memory[k] === '1') n++;
    });
    return n;
  }

  var boxes = Array.prototype.slice.call(
    document.querySelectorAll('input[type="checkbox"][data-group][data-index]')
  );

  /* 每次都从 DOM / 结构存储里取实时项数，编辑模式增删后会立刻反映到进度条 */
  function boxesIn(group) {
    return Array.prototype.slice.call(
      document.querySelectorAll('input[type="checkbox"][data-group][data-index]')
    ).filter(function (b) { return b.dataset.group === group; });
  }
  function storedTotal(group) {
    try {
      var raw = JSON.parse(localStorage.getItem(PREFIX + 'items:' + group) || '{}');
      var st = raw[group];
      if (st && Array.isArray(st.ids)) return st.ids.length;
    } catch (e) {}
    return null;
  }
  function totalFor(group, el) {
    var stored = storedTotal(group);
    if (stored !== null) return stored;
    if (el.dataset.total) return parseInt(el.dataset.total, 10);
    return boxesIn(group).length;
  }

  function renderProgress() {
    Array.prototype.slice.call(document.querySelectorAll('[data-progress-for]')).forEach(function (el) {
      var group = el.dataset.progressFor;
      var total = totalFor(group, el);
      var done = Math.min(doneIn(group), total || 0);
      var pct = total ? Math.round(done / total * 100) : 0;
      var bar = el.querySelector('.progress__bar');
      var text = el.querySelector('.progress__text');
      if (bar) bar.style.width = pct + '%';
      if (text) text.textContent = done + ' / ' + total + '  ·  ' + pct + '%';
      el.setAttribute('aria-label', '完成度 ' + done + ' / ' + total);
    });
  }

  // 恢复勾选状态并绑定事件（checklist.js 新增的项也会调用 bind）
  function bindBox(cb) {
    if (!cb || cb.__bound) return;
    cb.__bound = true;
    var k = key(cb.dataset.group, cb.dataset.index);
    cb.checked = read(k);
    cb.addEventListener('change', function () {
      write(k, cb.checked);
      renderProgress();
    });
  }
  boxes.forEach(bindBox);

  function clearIndex(group, index) {
    var k = key(group, index);
    if (storageOK) { try { localStorage.removeItem(k); } catch (e) {} }
    delete memory[k];
  }

  /* 供 checklist.js 在编辑模式增删清单项后调用 */
  window.Proj2026Progress = {
    bind: bindBox,
    render: renderProgress,
    clearIndex: clearIndex,
    clearGroup: clearGroup
  };

  // 「重置本季度进度」按钮
  Array.prototype.slice.call(document.querySelectorAll('[data-reset-group]')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      var group = btn.dataset.resetGroup;
      if (!window.confirm('确定清空 ' + group.toUpperCase() + ' 的勾选进度吗？')) return;
      clearGroup(group);
      boxesIn(group).forEach(function (cb) { cb.checked = false; });
      renderProgress();
    });
  });

  renderProgress();
})();
