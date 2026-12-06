/* ============================================================
   inline-edit.js — 页面文字所见即所得编辑
   ------------------------------------------------------------
   页面上任何文字，单击即可直接修改；失焦自动保存到 localStorage。
   · 平时不渲染任何按钮 / 工具条 / 编辑模式，页面外观完全不变
   · 编辑单元互不嵌套，保存 innerHTML，内联标签与样式都能保留
   · 链接内文字：单击编辑；Ctrl/⌘ + 单击 或点击链接空白区照常跳转
   · 待办标签内文字：单击编辑；点击方框 / 格子空白区照常勾选
   · Ctrl/⌘ + S 或 ?export=1：导出全部改动为 JSON（可写回 HTML 源文件）
   · ?reset=1 清空本页改动；?reset=all 清空全站改动
   · Esc 取消本次编辑，Enter 结束编辑并保存
   注意：改动只存在当前浏览器。用 scripts/serve.sh 起本地服务时
   各页面共享存储；file:// 双击预览时部分浏览器会按文件隔离。
   ============================================================ */
(function () {
  'use strict';

  var PREFIX = 'proj2026:text:';
  var page = (document.body.className.match(/\btheme-([\w-]+)/) || [])[1] || 'page';
  var KEY = PREFIX + page;

  var storeOK = true;
  var memory = {};
  try {
    localStorage.setItem(PREFIX + '__probe', '1');
    localStorage.removeItem(PREFIX + '__probe');
  } catch (e) {
    storeOK = false;
  }

  var SKIP = {
    SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, INPUT: 1,
    SELECT: 1, OPTION: 1, BUTTON: 1, SVG: 1, BR: 1, HR: 1,
    IMG: 1, CANVAS: 1, IFRAME: 1, VIDEO: 1, AUDIO: 1, OBJECT: 1
  };

  function hash(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  function cssPath(el) {
    var parts = [];
    while (el && el.nodeType === 1 && el !== document.body) {
      var seg = el.tagName.toLowerCase();
      if (el.id) { parts.unshift('#' + el.id); break; }
      if (typeof el.className === 'string' && el.className.trim()) {
        seg += '.' + el.className.trim().split(/\s+/).join('.');
      }
      var idx = 1, sib = el;
      while ((sib = sib.previousElementSibling)) if (sib.tagName === el.tagName) idx++;
      parts.unshift(seg + ':nth-of-type(' + idx + ')');
      el = el.parentElement;
    }
    return parts.join('>');
  }

  function ownText(el) {
    for (var i = 0; i < el.childNodes.length; i++) {
      var n = el.childNodes[i];
      if (n.nodeType === 3 && n.nodeValue.trim()) return true;
    }
    return false;
  }

  function sanitize(html) {
    return html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript\s*:/gi, '');
  }

  /* ---------- 收集编辑单元：只取最外层含文字的元素，避免嵌套 ---------- */
  var targets = [], bySig = {};
  var nodes = document.querySelectorAll('body *');
  for (var i = 0; i < nodes.length; i++) {
    var el = nodes[i];
    if (SKIP[el.tagName]) continue;
    if (el.closest('svg, button, [data-reset-group], .progress, script, style')) continue;
    if (el.closest('[data-tx]')) continue;           // 祖先已是编辑单元
    if (!ownText(el)) continue;

    var path = cssPath(el);
    var sig = hash(path) + '-' + i;
    el.setAttribute('data-tx', sig);
    var t = { el: el, sig: sig, def: el.innerHTML, path: path };
    targets.push(t);
    bySig[sig] = t;
  }

  /* ---------- 读写存储 ---------- */
  function readStore() {
    if (!storeOK) return memory[KEY] || {};
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }

  function writeStore(obj) {
    if (storeOK) {
      try { localStorage.setItem(KEY, JSON.stringify(obj)); return; }
      catch (e) { /* 配额不足时落到内存 */ }
    }
    memory[KEY] = obj;
  }

  var qs = location.search;

  if (/[?&]reset=all\b/.test(qs)) {
    if (storeOK) {
      var doomed = [];
      for (var j = 0; j < localStorage.length; j++) {
        var kk = localStorage.key(j);
        if (kk && kk.indexOf(PREFIX) === 0) doomed.push(kk);
      }
      doomed.forEach(function (k) { localStorage.removeItem(k); });
    }
    memory = {};
    location.replace(location.pathname);
    return;
  }

  if (/[?&]reset=1\b/.test(qs)) {
    if (storeOK) { try { localStorage.removeItem(KEY); } catch (e) {} }
    delete memory[KEY];
    location.replace(location.pathname);
    return;
  }

  var saved = readStore();
  targets.forEach(function (t) {
    if (Object.prototype.hasOwnProperty.call(saved, t.sig) && typeof saved[t.sig] === 'string') {
      t.el.innerHTML = sanitize(saved[t.sig]);
    }
  });

  /* ---------- 导出改动（让改动能写回 HTML 源文件并推送） ---------- */
  function exportEdits() {
    var out = {
      _note: '把此文件交给 WorkBuddy，即可把文字改动写回 HTML 源文件并推送 GitHub，让所有访客看到。',
      exportedAt: new Date().toISOString(),
      pages: {},
      paths: {}
    };
    if (storeOK) {
      for (var n = 0; n < localStorage.length; n++) {
        var k = localStorage.key(n);
        if (!k || k.indexOf(PREFIX) !== 0) continue;
        try { out.pages[k.slice(PREFIX.length)] = JSON.parse(localStorage.getItem(k) || '{}'); }
        catch (e) {}
      }
    }
    Object.keys(memory).forEach(function (k) {
      out.pages[k.slice(PREFIX.length)] = memory[k];
    });
    targets.forEach(function (t) {
      out.paths[t.sig] = { page: page, selector: t.path, defaultHTML: t.def };
    });

    var blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'proj2026-text-edits.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  if (/[?&]export=1\b/.test(qs)) exportEdits();

  /* ---------- 编辑交互 ---------- */
  var active = null;

  function flash(el) {
    if (!el || !el.classList) return;
    el.classList.remove('tx-saved');
    void el.offsetWidth;
    el.classList.add('tx-saved');
    setTimeout(function () { el.classList.remove('tx-saved'); }, 950);
  }

  function commit(cancel) {
    if (!active) return;
    var el = active;
    var sig = el.getAttribute('data-tx');
    var t = bySig[sig];
    active = null;

    if (cancel) {
      el.innerHTML = (saved && typeof saved[sig] === 'string')
        ? sanitize(saved[sig]) : (t ? t.def : '');
    } else {
      el.innerHTML = sanitize(el.innerHTML);
    }

    el.removeAttribute('contenteditable');
    el.removeAttribute('spellcheck');

    var out = {};
    targets.forEach(function (x) {
      if (x.el.innerHTML !== x.def) out[x.sig] = x.el.innerHTML;
    });
    saved = out;
    writeStore(out);
    flash(el);
  }

  function activate(el) {
    if (active && active !== el) commit(false);
    if (active === el) return;
    active = el;
    el.setAttribute('contenteditable', 'true');
    el.setAttribute('spellcheck', 'false');
    el.focus();
    try {
      var sel = window.getSelection();
      var r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
    } catch (e) { /* 老浏览器忽略光标定位 */ }
  }

  function closestTx(node) {
    return node && node.closest ? node.closest('[data-tx]') : null;
  }

  document.addEventListener('click', function (e) {
    var el = closestTx(e.target);
    if (!el) { if (active) commit(false); return; }
    /* 带修饰键时放行，让链接按浏览器原生行为打开 */
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.button !== 0) return;
    if (active === el) return;               // 已在编辑中，交给浏览器放置光标
    e.preventDefault();                      // 阻止链接跳转 / 标签勾选
    e.stopPropagation();
    activate(el);
  }, true);

  document.addEventListener('focusout', function (e) {
    if (!active) return;
    if (e.target === active || (active.contains && active.contains(e.target))) commit(false);
  }, true);

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      exportEdits();
      return;
    }
    if (!active) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      commit(true);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (active) active.blur();
    }
  }, true);
})();
