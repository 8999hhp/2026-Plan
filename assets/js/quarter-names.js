/* ============================================================
   quarter-names.js — 季度名称全站联动
   ------------------------------------------------------------
   同一个季度名（CLUBE P.A. / BINGO / SCINTILLA / CAPAS LIVROS）
   出现在首页卡片、季度页 h1、顶部标签、图片说明、页脚、上下季跳转、404 页等多处。
   本脚本让这些位置共用一个「名字值」：任意一处被 inline-edit 修改后，
   本页其它同名位置立刻同步，其它页面下次打开时自动同步。

   · 标记：可见名字元素加 data-qname="q1|q2|q3|q4"；配合 data-qname-part 可只取名字的一部分
   · 存储：localStorage  key = proj2026:qnames  → { q1: "...", q2: "...", ... }
   · 联动：监听 proj2026:namechange 事件（inline-edit 提交名字时派发）+ storage 事件（跨标签页）
   · 同步范围：页面内所有 [data-qname]、<title>、meta[description]、img[alt]
   ============================================================ */
(function () {
  'use strict';

  var KEY = 'proj2026:qnames';
  var HIST_KEY = 'proj2026:qnames-history';   // 每个季度出现过的所有名字，用于替换 title/description/alt
  var PREFIX = 'proj2026:text:';
  var EVENT = 'proj2026:namechange';

  /* 名字的初始默认值（HTML  derived（由 HTML 提取），便于导出/重置时对照） */
  var DEFAULTS = {
    q1: 'CLUBE P.A.',
    q2: 'BINGO',
    q3: 'SCINTILLA',
    q4: 'CAPAS LIVROS'
  };
  /* 各季度名在长文本里的「规范化写法」，用于替换 <title> / description / alt 中的片段。
     替换时长文本里的写法可能与可见标签略有差异（如 "Q1 CLUBE P.A."），
     这里按「出现即替换」处理，只要包含默认名或当前名就替换。 */
  var storeOK = true;
  try {
    localStorage.setItem('__qn_probe', '1');
    localStorage.removeItem('__qn_probe');
  } catch (e) { storeOK = false; }
  var memory = null;

  function readAll() {
    if (!storeOK) return memory || {};
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function writeAll(obj) {
    if (storeOK) {
      try { localStorage.setItem(KEY, JSON.stringify(obj)); return; }
      catch (e) { /* 落到内存 */ }
    }
    memory = obj;
  }
  function current(q) {
    var v = readAll()[q];
    return (typeof v === 'string' && v.trim()) ? v : DEFAULTS[q];
  }

  /* 历史值：改过两次以上时，title/description/alt 里可能残留更早的名字。
     只靠「默认值 + 当前值」不足以把它们全部替换掉，必须记住历史。 */
  function readHistory(q) {
    if (!storeOK) return [];
    try {
      var h = JSON.parse(localStorage.getItem(HIST_KEY) || '{}') || {};
      return Object.prototype.toString.call(h[q]) === '[object Array]' ? h[q] : [];
    } catch (e) { return []; }
  }
  function addHistory(q, value) {
    if (!storeOK || typeof value !== 'string' || !value.trim()) return;
    var v = value.trim();
    var h = {};
    try { h = JSON.parse(localStorage.getItem(HIST_KEY) || '{}') || {}; } catch (e) {}
    if (Object.prototype.toString.call(h[q]) !== '[object Array]') h[q] = [];
    if (h[q].indexOf(v) < 0) h[q].push(v);
    try { localStorage.setItem(HIST_KEY, JSON.stringify(h)); } catch (e) {}
  }

  /* 收集某个季度「任何已知写法」：默认值 + 当前值 + 全部历史值 + 新值。 */
  function knownNames(q, to) {
    var seen = {}, names = [];
    function add(v) {
      if (typeof v === 'string' && v && !seen[v]) { seen[v] = 1; names.push(v); }
    }
    add(DEFAULTS[q]);
    var all = readAll();
    Object.keys(all).forEach(function (k) { if (k === q) add(all[k]); });
    readHistory(q).forEach(add);
    add(to);
    names.sort(function (a, b) { return b.length - a.length; }); // 长的优先匹配
    return names;
  }

  /* 把 <title> / description / alt 中的旧名字一次扫描替换为新值。
     必须用单个正则一次性匹配：逐个 split/join 会产生级联，
     例如新值 "BINGO B" 里的 "BINGO" 又会被旧规则替换一次，得到 "BINGO B B"。 */
  function replaceInString(str, q, to) {
    if (typeof str !== 'string' || !str) return str;
    var names = knownNames(q, to);
    if (!names.length) return str;
    var pattern = names.map(function (n) {
      return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('|');
    try {
      return str.replace(new RegExp(pattern, 'g'), function () { return to; });
    } catch (e) { return str; }
  }

  function apply(q, value) {
    var v = (typeof value === 'string' && value.trim()) ? value.trim() : DEFAULTS[q];

    /* 1) 可见标记元素：只替换「名字部分」，保留 "01 "、"Q1 "、"<small>" 等外壳 */
    var nodes = document.querySelectorAll('[data-qname="' + q + '"]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var part = el.getAttribute('data-qname-part');
      if (part === '1') {
        /* 元素里混有编号/前后缀：只替换名字片段，外壳不动 */
        var html = el.innerHTML;
        var names = knownNames(q, v);
        if (names.length) {
          var pattern = names.map(function (n) {
            return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          }).join('|');
          try { html = html.replace(new RegExp(pattern, 'g'), function () { return v; }); }
          catch (e) {}
        }
        el.innerHTML = html;
      } else {
        /* 纯名字元素：整体替换 */
        el.textContent = v;
      }
    }

    /* 2) 文档标题 */
    if (document.title) document.title = replaceInString(document.title, q, v);
    var meta = document.querySelector('meta[name="description"]');
    if (meta) {
      var c = meta.getAttribute('content');
      if (c) meta.setAttribute('content', replaceInString(c, q, v));
    }

    /* 3) 图片 alt 描述里的季度名 */
    var imgs = document.querySelectorAll('img[alt]');
    for (var j = 0; j < imgs.length; j++) {
      var alt = imgs[j].getAttribute('alt');
      if (alt) imgs[j].setAttribute('alt', replaceInString(alt, q, v));
    }
  }

  function applyAll() {
    var all = readAll();
    Object.keys(DEFAULTS).forEach(function (q) {
      if (Object.prototype.hasOwnProperty.call(all, q)) apply(q, all[q]);
    });
  }

  /* 名字被 inline-edit 修改：写入共享 store，然后全站（当前页 + 其它标签页）同步 */
  function onNameChange(e) {
    var detail = e.detail || {};
    var q = detail.quarter;
    var v = detail.value;
    if (!DEFAULTS[q] || typeof v !== 'string' || !v.trim()) return;
    v = v.trim();
    var all = readAll();
    addHistory(q, all[q]);         // 记录被替换掉的旧值，供 title/description/alt 长文本清理
    addHistory(q, v);
    all[q] = v;
    writeAll(all);
    apply(q, v);
  }

  /* 跨标签页 / 同域其它页面：storage 事件同步（新值写入时触发） */
  function onStorage(e) {
    if (e.key !== KEY || !e.newValue) return;
    applyAll();
  }

  document.addEventListener(EVENT, onNameChange);
  window.addEventListener('storage', onStorage);

  /* 首屏即应用已保存的名字（两种模式都生效，改过的名字在任何模式下都显示） */
  applyAll();

  /* 供 inline-edit 导出 / 自测读取 */
  window.QuarterNames = {
    defaults: DEFAULTS,
    current: current,
    all: readAll,
    history: readHistory,
    apply: apply,
    storeKey: KEY,
    historyKey: HIST_KEY
  };
})();
