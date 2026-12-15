/* ============================================================
   inline-edit.js — 编辑模式 + 页面文字所见即所得编辑
   ------------------------------------------------------------
   默认（非编辑模式）：不注册文字编辑、不拦截点击、不写 data-tx 标记，
   页面行为与外观和「没有编辑功能」时完全一致 —— 点文字照旧跳转 / 勾选。
   进入编辑模式后：单击任意文字即可修改，失焦或 Enter 自动保存。

   · 进入：右下角 ✎ 按钮 / Ctrl（⌘）+ E / 直接访问 ?edit=1
   · 编辑模式跨页保持（sessionStorage），工具条可「退出编辑」「重置本页」
   · 编辑单元互不嵌套，保存 innerHTML，内联标签与样式都能保留
   · 编辑模式内所有链接、按钮、勾选一律停用：不跳转、不执行、不误触
     （含 Ctrl/⌘ + 单击、中键 auxclick；工具条自身的按钮仍可用）
   · Ctrl/⌘ + S 或 ?export=1：导出全部改动 JSON（可写回 HTML 源文件）
   · ?reset=1 清空本页改动；?reset=all 清空全站改动
   · Esc 取消本次编辑
   · 待办 / BINGO 清单的增删由 checklist.js 负责；新增的项会自动纳入编辑
   注意：改动只存在当前浏览器。用 scripts/serve.sh 起本地服务时
   各页面共享存储；file:// 双击预览时部分浏览器会按文件隔离。
   ============================================================ */
(function () {
  'use strict';

  var PREFIX = 'proj2026:text:';
  var EDIT_SESSION = 'proj2026:editMode';
  var page = (document.body.className.match(/\btheme-([\w-]+)/) || [])[1] || 'page';
  var KEY = PREFIX + page;

  /* 编辑模式自身的 UI（放行，保证「退出编辑」「重置本页」仍可点击） */
  var EDIT_UI = '.edit-toolbar, .edit-launcher, [data-edit-ui]';
  /* 编辑模式下需要停用的所有交互元素 */
  var INTERACTIVE = 'a, area, button, input, label, select, textarea, summary, form, ' +
                    '[role="button"], [role="link"], [onclick], [data-reset-group]';

  var storeOK = true, memory = {};
  try {
    localStorage.setItem(PREFIX + '__probe', '1');
    localStorage.removeItem(PREFIX + '__probe');
  } catch (e) {
    storeOK = false;
  }

  function sessionGet() {
    try { return sessionStorage.getItem(EDIT_SESSION); } catch (e) { return null; }
  }
  function sessionSet(v) {
    try {
      if (v === null) sessionStorage.removeItem(EDIT_SESSION);
      else sessionStorage.setItem(EDIT_SESSION, v);
    } catch (e) { /* 隐私模式下忽略 */ }
  }

  var hasEditParam = /[?&]edit=1\b/.test(location.search);
  if (hasEditParam) sessionSet('1');
  var isEditing = hasEditParam || sessionGet() === '1';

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

  /* 旧版路径算法：只在升级时用来把历史改动迁移到稳定签名 */
  function legacyCssPath(el) {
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

  /* sectionMode=false 是 v0.7.0~v0.8.0 的旧算法（不识别 data-section-id），
     仅用于把历史签名一次性迁移到新算法。 */
  function cssPath(el, sectionMode) {
    if (sectionMode === undefined) sectionMode = true;
    var parts = [];
    while (el && el.nodeType === 1 && el !== document.body) {
      var seg = el.tagName.toLowerCase();
      if (el.id) { parts.unshift('#' + el.id); break; }
      /* 清单项带稳定 data-item-id：从这里截断，前后增删项都不会改变路径 */
      var iid = el.getAttribute && el.getAttribute('data-item-id');
      if (iid) {
        parts.unshift(seg + '[data-item-id="' + iid.replace(/"/g, '') + '"]');
        break;
      }
      /* 模块带稳定 data-section-id：从这里截断，增删模块不会改变其余模块路径 */
      if (sectionMode) {
        var sid = el.getAttribute && el.getAttribute('data-section-id');
        if (sid) {
          parts.unshift(seg + '[data-section-id="' + sid.replace(/"/g, '') + '"]');
          break;
        }
      }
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

  function hasTargetAncestor(el) {
    var p = el.parentElement;
    while (p && p !== document.body) {
      if (p.__txTarget) return true;
      p = p.parentElement;
    }
    return false;
  }

  function sanitize(html) {
    return html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript\s*:/gi, '');
  }

  /* ---------- 收集编辑单元（两种模式结果一致，便于导出定位） ---------- */
  var targets = [], bySig = {}, byOldSig = {};
  var SKIP_SEL = 'svg, button, [data-reset-group], .progress, script, style, [data-edit-ui], .ms';

  function registerTarget(el) {
    if (!el || el.nodeType !== 1 || el.__txTarget) return null;
    if (SKIP[el.tagName]) return null;
    if (el.closest && el.closest(SKIP_SEL)) return null;
    if (hasTargetAncestor(el)) return null;          // 只取最外层，避免嵌套
    if (!ownText(el)) return null;

    var path = cssPath(el);
    var base = hash(path), sig = base, n = 2;
    while (bySig[sig]) { sig = base + '-' + n; n++; } // DOM 内同路径元素的稳定序号
    /* 旧算法签名（不识别 data-section-id），用于一次性迁移历史改动 */
    var oldPath = cssPath(el, false);
    var ob = hash(oldPath), oldSig = ob, on = 2;
    while (byOldSig[oldSig]) { oldSig = ob + '-' + on; on++; }
    byOldSig[oldSig] = 1;
    var qn = el.getAttribute && el.getAttribute('data-qname');
    var qnEl = qn ? el : null;
    /* 编辑单元是外层容器、名字在内层 span 时（如 q2 的 h1「BINGO 2026」），
       把内层 [data-qname] 关联上来，否则改动永远不会触发季度名联动。 */
    if (!qnEl && el.querySelector) {
      var qchild = el.querySelector('[data-qname]');
      if (qchild) {
        qn = qchild.getAttribute('data-qname');
        if (qn) qnEl = qchild;
      }
    }
    var t = { el: el, sig: sig, oldSig: oldSig, def: el.innerHTML, path: path,
              qname: qn || null, qnameEl: qnEl || null };
    el.__txSig = sig;
    el.__txTarget = true;
    targets.push(t);
    bySig[sig] = t;
    if (isEditing) el.setAttribute('data-tx', sig);  // 非编辑模式完全不碰 DOM 属性
    return t;
  }

  /* 新增清单项后，从点击位置向上找最近的可用编辑单元并即时登记 */
  function editableAt(node) {
    var el = node;
    while (el && el.nodeType === 1 && el !== document.body) {
      var t = registerTarget(el);
      if (t) return t;
      el = el.parentElement;
    }
    return null;
  }

  var nodes = document.querySelectorAll('body *');
  for (var i = 0; i < nodes.length; i++) registerTarget(nodes[i]);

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
        if (kk && (kk.indexOf(PREFIX) === 0 || kk.indexOf('proj2026:items:') === 0 ||
                   kk.indexOf('proj2026:sections:') === 0 ||
                   kk.indexOf('proj2026:sig-migrated:') === 0 ||
                   kk.indexOf('proj2026:sig-section-migrated:') === 0)) doomed.push(kk);
      }
      doomed.forEach(function (k) { localStorage.removeItem(k); });
      try {
        localStorage.removeItem('proj2026:qnames');
        localStorage.removeItem('proj2026:qnames-history');
      } catch (e) {}
    }
    memory = {};
    location.replace(location.pathname + (isEditing ? '?edit=1' : ''));
    return;
  }

  if (/[?&]reset=1\b/.test(qs)) {
    if (storeOK) {
      try {
        localStorage.removeItem(KEY);
        localStorage.removeItem('proj2026:items:' + page);
        localStorage.removeItem('proj2026:sections:' + page);
        localStorage.removeItem('proj2026:sig-migrated:' + page);
        localStorage.removeItem(SEC_MIG_FLAG);
      } catch (e) {}
    }
    delete memory[KEY];
    location.replace(location.pathname + (isEditing ? '?edit=1' : ''));
    return;
  }

  /* ---------- 历史签名 → 稳定签名（仅升级后迁移一次） ----------
     v0.7.0 前签名含全局 DOM 序号，增删清单项会让后面的项错位。
     这里按当前 DOM 顺序重建旧签名，把已保存的文字搬到新签名下。 */
  var MIG_FLAG = 'proj2026:sig-migrated:' + page;
  (function migrateLegacyKeys() {
    if (!storeOK) return;
    try { if (localStorage.getItem(MIG_FLAG) === '1') return; } catch (e) { return; }
    var raw = {};
    try { raw = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    if (!Object.keys(raw).length) {
      try { localStorage.setItem(MIG_FLAG, '1'); } catch (e) {}
      return;
    }
    var next = {}, all = document.querySelectorAll('body *');
    for (var m = 0; m < all.length; m++) {
      var node = all[m];
      if (!node.__txSig) continue;
      var oldSig = hash(legacyCssPath(node)) + '-' + m;
      if (Object.prototype.hasOwnProperty.call(raw, oldSig) && typeof raw[oldSig] === 'string') {
        next[node.__txSig] = raw[oldSig];
      }
    }
    targets.forEach(function (t) {
      if (Object.prototype.hasOwnProperty.call(raw, t.sig)) next[t.sig] = raw[t.sig];
    });
    Object.keys(raw).forEach(function (k) { if (!next[k]) next[k] = raw[k]; });
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      localStorage.setItem(MIG_FLAG, '1');
    } catch (e) {}
  })();

  /* ---------- 稳定模块签名迁移（v0.9.0 一次） ----------
     v0.9.0 前签名不含 data-section-id，增删模块会让后续签名错位。
     这里按当前 DOM 把历史改动搬到含模块 ID 的新签名下。 */
  var SEC_MIG_FLAG = 'proj2026:sig-section-migrated:' + page;
  (function migrateSectionKeys() {
    if (!storeOK) return;
    try { if (localStorage.getItem(SEC_MIG_FLAG) === '1') return; } catch (e) { return; }
    var raw = {};
    try { raw = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    var next = {};
    targets.forEach(function (t) {
      if (Object.prototype.hasOwnProperty.call(raw, t.sig)) next[t.sig] = raw[t.sig];
      else if (t.oldSig && t.oldSig !== t.sig &&
               Object.prototype.hasOwnProperty.call(raw, t.oldSig)) next[t.sig] = raw[t.oldSig];
    });
    /* 已经“孤立”的历史键（对应模块/清单项已删）也保留，避免丢数据 */
    Object.keys(raw).forEach(function (k) { if (!next[k]) next[k] = raw[k]; });
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      localStorage.setItem(SEC_MIG_FLAG, '1');
    } catch (e) {}
  })();

  /* 已保存的改动在两种模式下都显示（那是用户自己改的内容） */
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
    /* 季度名是跨页共享的，单独导出，写回 HTML 时才能全站一致 */
    try { out.qnames = JSON.parse(localStorage.getItem('proj2026:qnames') || '{}'); }
    catch (e) { out.qnames = {}; }
    try { out.qnamesHistory = JSON.parse(localStorage.getItem('proj2026:qnames-history') || '{}'); }
    catch (e) { out.qnamesHistory = {}; }
    /* 待办 / BINGO 清单的新增与删除，写回 HTML 时按 ids + added 重建 */
    out.items = {};
    if (storeOK) {
      try {
        for (var q = 0; q < localStorage.length; q++) {
          var ik = localStorage.key(q);
          if (ik && ik.indexOf('proj2026:items:') === 0) {
            out.items[ik.slice('proj2026:items:'.length)] =
              JSON.parse(localStorage.getItem(ik) || '{}');
          }
        }
      } catch (e) {}
    }
    /* 内容模块的增删：写回 HTML 时按 ids + added 重建 */
    out.sections = {};
    if (storeOK) {
      try {
        for (var s = 0; s < localStorage.length; s++) {
          var sk = localStorage.key(s);
          if (sk && sk.indexOf('proj2026:sections:') === 0) {
            out.sections[sk.slice('proj2026:sections:'.length)] =
              JSON.parse(localStorage.getItem(sk) || '{}');
          }
        }
      } catch (e) {}
    }
    targets.forEach(function (t) {
      out.paths[t.sig] = { page: page, selector: t.path, defaultHTML: t.def,
                           qname: t.qname || undefined };
    });

    var blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'proj2026-text-edits.json';
    a.setAttribute('data-edit-ui', '1');   // 编辑模式下守卫放行，保证下载不被拦截
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  if (/[?&]export=1\b/.test(qs)) {
    exportEdits();
    try {
      var u0 = new URL(location.href);
      u0.searchParams.delete('export');
      history.replaceState(null, '', u0.toString());
    } catch (e) { /* file:// 下忽略 */ }
  }

  /* ---------- 模式切换 ---------- */
  var active = null;

  function go(edit) {
    var u = new URL(location.href);
    if (edit) u.searchParams.set('edit', '1');
    else u.searchParams.delete('edit');
    sessionSet(edit ? '1' : null);
    location.href = u.toString();
  }

  function enterEdit() { if (!isEditing) go(true); }
  function exitEdit() {
    if (!isEditing) return;
    if (active) commit(false);                 // 退出前把正在编辑的内容存好
    go(false);
  }

  function button(cls, text, title, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = text;
    if (title) { b.title = title; b.setAttribute('aria-label', title); }
    b.addEventListener('click', onClick);
    return b;
  }

  /* ---------- 编辑交互（仅编辑模式注册） ---------- */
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
    var changedName = null;
    targets.forEach(function (x) {
      if (x.el.innerHTML !== x.def) out[x.sig] = x.el.innerHTML;
    });
    saved = out;
    writeStore(out);
    /* 季度名只认「本次实际编辑的那个单元」。绝不能从遍历里挑：
       联动改过的其它同名位置与 def 不同，会把新值覆盖成上一次的旧值，
       导致标题只能改一次（第二次被回滚）。 */
    if (!cancel && t && t.qname) {
      var nameEl = t.qnameEl;
      if (nameEl && !el.contains(nameEl)) {
        nameEl = el.querySelector('[data-qname="' + t.qname + '"]') || null;
      }
      var nameValue = ((nameEl || el).textContent || '').trim();
      if (nameValue) changedName = { quarter: t.qname, value: nameValue };
    }
    /* 季度名改动 → 通知联动脚本同步全站所有同名位置 */
    if (changedName && changedName.value) {
      try {
        document.dispatchEvent(new CustomEvent('proj2026:namechange', {
          detail: changedName
        }));
      } catch (e) { /* 老浏览器忽略 */ }
    }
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

  function isEditUI(node) {
    return !!(node && node.closest && node.closest(EDIT_UI));
  }
  function inInteractive(node) {
    return !!(node && node.closest && node.closest(INTERACTIVE));
  }

  if (isEditing) {
    document.body.classList.add('is-editing');

    /* ---------- 结构性禁用：让「不能跳转」不依赖事件拦截 ----------
       移除所有 a 的 href、禁用所有勾选框；退出编辑模式会重新加载页面，
       这些属性由原始 HTML 自动恢复，不写入任何存储或导出内容。 */
    Array.prototype.slice.call(document.querySelectorAll('a[href]')).forEach(function (a) {
      a.setAttribute('data-edit-href', a.getAttribute('href'));
      a.removeAttribute('href');
    });
    Array.prototype.slice.call(
      document.querySelectorAll('input[type="checkbox"], input[type="radio"]')
    ).forEach(function (inp) { inp.disabled = true; });

    /* 编辑模式内：任何点击都不触发跳转、按钮或勾选（工具条自身除外） */
    document.addEventListener('click', function (e) {
      if (isEditUI(e.target)) return;        // 「退出编辑」「重置本页」保持可用
      if (inInteractive(e.target)) {
        e.preventDefault();                  // 阻止链接跳转 / label 转发 / 表单提交
        e.stopPropagation();                 // 挡住 app.js 绑在元素上的 click / change
      }

      var hit = closestTx(e.target);
      if (!hit && isEditing) {
        var t = editableAt(e.target);   // 新增的清单项：即时登记为编辑单元
        hit = t ? t.el : null;
      }
      var el = hit;
      if (!el) { if (active) commit(false); return; }
      if (active === el) return;
      activate(el);                          // 文字照常进入编辑（含链接内文字）
    }, true);

    /* 中键等辅助键触发的 auxclick 同样拦住，避免新标签打开链接 */
    document.addEventListener('auxclick', function (e) {
      if (isEditUI(e.target)) return;
      if (inInteractive(e.target)) { e.preventDefault(); e.stopPropagation(); }
    }, true);

    document.addEventListener('focusout', function (e) {
      if (!active) return;
      if (e.target === active || (active.contains && active.contains(e.target))) commit(false);
    }, true);

    /* 编辑模式工具条 */
    var bar = document.createElement('div');
    bar.className = 'edit-toolbar';
    var tip = document.createElement('span');
    tip.className = 'edit-toolbar__tip';
    tip.textContent = '编辑模式 · 点文字修改；所有链接、按钮、勾选已停用（不会跳转）';
    tip.title = 'Enter 或点别处保存，Esc 取消。要恢复跳转与勾选，请点「✓ 退出编辑」。';
    bar.appendChild(tip);
    bar.appendChild(button('edit-toolbar__btn', '↺ 重置本页', '清空本页文字改动', function () {
      if (!window.confirm('确定清空本页的文字改动吗？')) return;
      if (active) commit(false);
      if (storeOK) {
        try {
          localStorage.removeItem(KEY);
          localStorage.removeItem('proj2026:items:' + page);
          localStorage.removeItem('proj2026:sections:' + page);
          localStorage.removeItem(MIG_FLAG);
          localStorage.removeItem(SEC_MIG_FLAG);
        } catch (e) {}
      }
      delete memory[KEY];
      location.reload();
    }));
    bar.appendChild(button('edit-toolbar__btn edit-toolbar__btn--primary', '✓ 退出编辑', '退出编辑模式（Ctrl / ⌘ + E）', exitEdit));
    document.body.appendChild(bar);
  } else {
    /* 非编辑模式：唯一新增的可见元素 —— 右下角入口 */
    var launcher = button('edit-launcher', '✎', '进入编辑模式（Ctrl / ⌘ + E）', enterEdit);
    document.body.appendChild(launcher);
  }

  /* ---------- 快捷键（两种模式都可用） ---------- */
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'e' || e.key === 'E')) {
      e.preventDefault();
      isEditing ? exitEdit() : enterEdit();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      exportEdits();
      return;
    }
    /* 编辑模式下，键盘聚焦到链接 / 按钮 / 勾选框时也不允许触发跳转或勾选 */
    if (isEditing && !active) {
      var ae = document.activeElement;
      if (ae && ae !== document.body && !isEditUI(ae) &&
          ae.matches && ae.matches(INTERACTIVE) &&
          (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }
    if (!isEditing || !active) return;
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

  /* 供 checklist.js 新增清单项后登记新的可编辑文字 */
  window.Proj2026InlineEdit = {
    refresh: function () {
      var all = document.querySelectorAll('body *');
      for (var r = 0; r < all.length; r++) registerTarget(all[r]);
    },
    /* 删除模块/清单项时移除其编辑单元，避免残留签名占用 bySig 序号 */
    unregister: function (root) {
      if (!root) return;
      var affected = targets.filter(function (t) { return root === t.el || root.contains(t.el); });
      affected.forEach(function (t) {
        delete bySig[t.sig];
        if (t.el.__txTarget) t.el.__txTarget = false;
      });
      var keep = targets.filter(function (t) { return affected.indexOf(t) === -1; });
      targets.length = 0;
      Array.prototype.push.apply(targets, keep);
      if (active && (root === active || root.contains(active))) active = null;
    },
    targets: targets
  };
})();
