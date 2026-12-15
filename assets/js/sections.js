/* ============================================================
   sections.js — 编辑模式下的内容模块增删
   ------------------------------------------------------------
   默认（非编辑模式）：模块外观与交互完全不变，只给每个 .plan-section
   加不可见的 data-section-id，不生成任何按钮。

   进入编辑模式后：
     · 模块区末尾出现「＋ 新增模块」
     · 每个模块右上角出现「×」删除按钮（小方块）
     · 新增 / 删除只改当前页面，刷新、跨浏览器保持（经 cloud-store 上云）
     · 模块使用稳定 data-section-id，删除中间模块后其余模块的
       文字改动、清单勾选都不会错位（inline-edit 的 cssPath 在此截断）

   存储：localStorage['proj2026:sections:<page>']
        { q1: { ids: ["s0","s1","nABC"], added: { "nABC": "<section>...</section>" } } }
   注意：脚本顺序 app.js → sections.js → checklist.js → inline-edit.js → quarter-names.js
   ============================================================ */
(function () {
  'use strict';

  var PREFIX = 'proj2026:sections:';
  var page = (document.body.className.match(/\btheme-([\w-]+)/) || [])[1] || 'page';
  var KEY = PREFIX + page;
  var isEdit = /[?&]edit=1\b/.test(location.search) ||
    (function () { try { return sessionStorage.getItem('proj2026:editMode') === '1'; }
                   catch (e) { return false; } })();

  var storeOK = true;
  try {
    localStorage.setItem(PREFIX + '__probe', '1');
    localStorage.removeItem(PREFIX + '__probe');
  } catch (e) { storeOK = false; }

  var memory = null;

  function read() {
    if (!storeOK) return memory || {};
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function write(obj) {
    memory = obj;
    if (storeOK) { try { localStorage.setItem(KEY, JSON.stringify(obj)); } catch (e) {} }
  }

  /* ---------- 模块容器与当前模块 ---------- */
  var first = document.querySelector('.plan-section');
  if (!first) {
    window.Proj2026Sections = { key: KEY, page: page, modules: [], all: read, add: noop, remove: noop, clear: noop };
    return;
  }
  function noop() {}

  var container = first.parentNode;
  var initial = Array.prototype.slice.call(
    container.querySelectorAll(':scope > .plan-section')
  );

  initial.forEach(function (node, i) {
    if (!node.getAttribute('data-section-id')) {
      node.setAttribute('data-section-id', 's' + i);
    }
  });
  var byId = {};
  initial.forEach(function (node) { byId[node.getAttribute('data-section-id')] = node; });

  /* 内置模块（如扫雷）：老用户在功能上线前已存过 ids，当时没有这个模块。
     这里把缺失的内置模块补进 ids 并插回原位，保证升级后能看到；
     但如果用户主动删过它（记录在 removedBuiltins），就不再补回。 */
  var BUILTIN = 'data-builtin-game';
  function builtinId(node) {
    return node && node.getAttribute ? node.getAttribute(BUILTIN) : null;
  }
  function ensureBuiltins(ids, st) {
    var removed = (st && Array.isArray(st.removedBuiltins)) ? st.removedBuiltins : [];
    initial.forEach(function (node) {
      var bid = builtinId(node);
      var sid = node.getAttribute('data-section-id');
      if (!bid || !sid || removed.indexOf(bid) !== -1 || ids.indexOf(sid) !== -1) return;
      /* 找到源 HTML 中紧随其后、且老用户已记录的模块，插到它前面；
         找不到就放在末尾。这样游戏模块回到原来的位置。 */
      var pos = initial.indexOf(node);
      var anchor = null;
      for (var j = pos + 1; j < initial.length; j++) {
        var following = initial[j].getAttribute('data-section-id');
        if (following && ids.indexOf(following) !== -1) { anchor = following; break; }
      }
      if (anchor) ids.splice(ids.indexOf(anchor), 0, sid);
      else ids.push(sid);
    });
    return removed;
  }

  function canonicalHTML(node) {
    var clone = node.cloneNode(true);
    Array.prototype.slice.call(clone.querySelectorAll('[data-section-remove]'))
      .forEach(function (b) { b.remove(); });
    var all = [clone].concat(Array.prototype.slice.call(clone.querySelectorAll('*')));
    all.forEach(function (n) {
      n.removeAttribute('contenteditable');
      n.removeAttribute('spellcheck');
      n.removeAttribute('data-tx');
    });
    return clone.outerHTML;
  }

  function parseNode(html) {
    var tpl = document.createElement('template');
    tpl.innerHTML = html.trim();
    return tpl.content.firstElementChild;
  }

  function newModuleHTML(id) {
    return '<section class="plan-section" data-section-id="' + id + '">' +
      '<h2 class="section-title">新模块</h2>' +
      '<p>点击这段文字即可编辑，也可以继续新增更多模块。</p>' +
      '</section>';
  }

  function inlineEdit() {
    return window.Proj2026InlineEdit || null;
  }

  /* ---------- 应用已保存的模块结构 ---------- */
  var saved = read();
  var st = saved[page];

  if (!st || !Array.isArray(st.ids)) {
    /* 首次运行：记录初始顺序，原模块 HTML 已在源文件里，不必存 added */
    saved[page] = {
      ids: initial.map(function (n) { return n.getAttribute('data-section-id'); }),
      added: {},
      removedBuiltins: []
    };
  } else {
    var ids = st.ids.slice();
    var added = st.added || {};
    var removedBuiltins = ensureBuiltins(ids, st);
    var live = Array.prototype.slice.call(container.querySelectorAll(':scope > .plan-section'));
    var liveIds = live.map(function (n) { return n.getAttribute('data-section-id'); });

    /* 补回后来新增、但源 HTML 里没有的模块 */
    Object.keys(added).forEach(function (sid) {
      var full = sid;
      if (ids.indexOf(full) === -1 || liveIds.indexOf(full) !== -1) return;
      var node = parseNode(added[sid]);
      if (!node) return;
      node.setAttribute('data-section-id', full);
      container.appendChild(node);
    });

    /* 按保存顺序重排 */
    ids.forEach(function (sid) {
      var node = container.querySelector(':scope > .plan-section[data-section-id="' + sid + '"]');
      if (node) container.appendChild(node);
    });

    /* 删除被移除的模块 */
    Array.prototype.slice.call(container.querySelectorAll(':scope > .plan-section')).forEach(function (node) {
      var sid = node.getAttribute('data-section-id');
      if (sid && ids.indexOf(sid) === -1) {
        var ie = inlineEdit();
        if (ie && ie.unregister) ie.unregister(node);
        node.parentNode.removeChild(node);
      }
    });

    st.ids = ids;
    st.added = added;
    st.removedBuiltins = removedBuiltins;
    saved[page] = st;
  }
  write(saved);

  /* ---------- 编辑模式控件 ---------- */
  var controls = null;

  function decorate(node) {
    if (node.querySelector(':scope > [data-section-remove]')) return;
    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'section-remove';
    del.textContent = '×';
    del.title = '删除这个模块';
    del.setAttribute('aria-label', '删除这个模块');
    del.setAttribute('data-edit-ui', '1');
    del.setAttribute('data-section-remove', node.getAttribute('data-section-id'));
    node.appendChild(del);
  }

  function addControls() {
    controls = document.createElement('div');
    controls.className = 'section-controls';
    controls.setAttribute('data-edit-ui', '1');

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'section-add';
    btn.textContent = '＋ 新增模块';
    btn.setAttribute('data-section-add', '1');
    btn.setAttribute('data-edit-ui', '1');
    controls.appendChild(btn);

    var hint = document.createElement('span');
    hint.className = 'section-controls__hint';
    hint.textContent = '点模块右侧 × 可删除 · 新增后标题与正文都能直接点击修改';
    controls.appendChild(hint);

    container.appendChild(controls);
    Array.prototype.slice.call(container.querySelectorAll(':scope > .plan-section')).forEach(decorate);
  }
  if (isEdit) addControls();

  /* ---------- 新增 / 删除 ---------- */
  function currentIds() {
    return Array.prototype.slice.call(container.querySelectorAll(':scope > .plan-section'))
      .map(function (n) { return n.getAttribute('data-section-id'); }).filter(Boolean);
  }

  function persist() {
    var s = read();
    s[page] = {
      ids: currentIds(),
      added: (s[page] && s[page].added) || {},
      removedBuiltins: (s[page] && Array.isArray(s[page].removedBuiltins)) ? s[page].removedBuiltins : []
    };
    write(s);
    return s[page];
  }

  function addModule() {
    var id = 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    var node = parseNode(newModuleHTML(id));
    if (!node) return;
    node.setAttribute('data-section-id', id);
    container.insertBefore(node, controls);
    if (isEdit) decorate(node);

    var s = read();
    if (!s[page]) s[page] = { ids: [], added: {}, removedBuiltins: [] };
    s[page].ids = currentIds();
    s[page].added = s[page].added || {};
    s[page].added[id] = canonicalHTML(node);
    write(s);

    var ie = inlineEdit();
    if (ie && ie.refresh) ie.refresh();

    /* 直接把新模块标题变成可编辑状态，少一次点击 */
    var title = node.querySelector('.section-title');
    if (title && title.dispatchEvent) {
      title.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    }
  }

  function removeModule(btn) {
    var node = btn.parentNode && btn.parentNode.classList && btn.parentNode.classList.contains('plan-section')
      ? btn.parentNode : null;
    if (!node) return;
    var sid = node.getAttribute('data-section-id');
    var label = (node.querySelector('.section-title') || node).textContent.replace(/\s+/g, ' ').trim().slice(0, 24) || '这个模块';
    if (!window.confirm('确定删除模块「' + label + '」吗？')) return;

    var s = read();
    var ie = inlineEdit();
    if (ie && ie.unregister) ie.unregister(node);
    node.parentNode.removeChild(node);

    s[page] = s[page] || { ids: [], added: {}, removedBuiltins: [] };
    s[page].ids = currentIds();
    s[page].added = s[page].added || {};
    s[page].removedBuiltins = Array.isArray(s[page].removedBuiltins) ? s[page].removedBuiltins : [];
    var bid = builtinId(node);
    if (bid && s[page].removedBuiltins.indexOf(bid) === -1) s[page].removedBuiltins.push(bid);
    delete s[page].added[sid];
    write(s);
  }

  document.addEventListener('click', function (e) {
    var add = e.target.closest && e.target.closest('[data-section-add]');
    if (add) {
      e.preventDefault();
      e.stopPropagation();
      addModule();
      return;
    }
    var del = e.target.closest && e.target.closest('[data-section-remove]');
    if (del) {
      e.preventDefault();
      e.stopPropagation();
      removeModule(del);
    }
  }, true);

  window.Proj2026Sections = {
    key: KEY,
    page: page,
    all: read,
    add: addModule,
    remove: removeModule,
    clear: function () {
      if (storeOK) { try { localStorage.removeItem(KEY); } catch (e) {} }
      memory = null;
    }
  };
})();
