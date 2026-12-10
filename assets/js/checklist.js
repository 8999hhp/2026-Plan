/* ============================================================
   checklist.js — 编辑模式下的待办清单增删
   ------------------------------------------------------------
   默认（非编辑模式）：清单外观和交互完全不变，只是给每个清单项加了
   不可见的 data-item-id，并隐藏增删按钮（display:none）。

   进入编辑模式后：
     · 每个清单后面出现「＋ 新增一项」
     · 每一项右侧出现「×」删除按钮
     · 新增 / 删除只改当前页面；刷新、跨页保持
     · 清单项使用稳定的 data-item-id，所以前面的项被删掉后，
       后面项已修改的文字、勾选状态都不会错位

   存储：localStorage['proj2026:items:<page>']
        { q1: { ids: ["0","1","nABC"], added: { "nABC": "<li>...</li>" } } }
   注意：脚本必须放在 app.js 之后、inline-edit.js 之前。
   ============================================================ */
(function () {
  'use strict';

  var PREFIX = 'proj2026:items:';
  var page = (document.body.className.match(/\btheme-([\w-]+)/) || [])[1] || 'page';
  var KEY = PREFIX + page;
  /* 与 inline-edit.js 使用同一套判定：非编辑模式连按钮都不生成 */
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
  function progress() { return window.Proj2026Progress || null; }

  /* ---------- 找到所有可勾选清单 ---------- */
  var lists = [];
  Array.prototype.slice.call(
    document.querySelectorAll('ul.task-list, .bingo-grid')
  ).forEach(function (ul) {
    var cb = ul.querySelector('input[type="checkbox"][data-group][data-index]');
    if (!cb) return;
    var group = cb.dataset.group;
    var kind = ul.classList.contains('bingo-grid') ? 'bingo' : 'task';
    var itemSel = kind === 'bingo' ? '.bingo-cell' : 'li';
    lists.push({ el: ul, group: group, kind: kind, itemSel: itemSel,
                 ids: [], added: {} });
  });

  function itemId(list, index) { return list.group + '-' + index; }

  function canonicalHTML(node) {
    var clone = node.cloneNode(true);
    Array.prototype.slice.call(clone.querySelectorAll('[data-checklist-remove]'))
      .forEach(function (b) { b.remove(); });
    /* 编辑态属性不能存进结构里，否则退出编辑模式还会残留 data-tx */
    var all = [clone].concat(Array.prototype.slice.call(clone.querySelectorAll('*')));
    all.forEach(function (n) {
      n.removeAttribute('contenteditable');
      n.removeAttribute('spellcheck');
      n.removeAttribute('data-tx');
    });
    return clone.outerHTML;
  }

  function newItemHTML(list, id) {
    var g = list.group;
    if (list.kind === 'bingo') {
      return '<label class="bingo-cell" data-item-id="' + g + '-' + id + '">' +
        '<input type="checkbox" data-group="' + g + '" data-index="' + id + '">' +
        '<span class="bingo-cell__no">NEW</span>' +
        '<span class="bingo-cell__pt">新项目</span>' +
        '<span class="bingo-cell__zh">点击文字可编辑</span>' +
        '</label>';
    }
    return '<li data-item-id="' + g + '-' + id + '"><label class="task">' +
      '<input type="checkbox" data-group="' + g + '" data-index="' + id + '">' +
      '<span class="task__box"></span>' +
      '<span class="task__text">新待办项<small>点击文字可编辑</small></span>' +
      '</label></li>';
  }

  function parseNode(html) {
    var tpl = document.createElement('template');
    tpl.innerHTML = html.trim();
    return tpl.content.firstElementChild;
  }

  function decorateItem(list, node) {
    var cb = node.querySelector('input[type="checkbox"][data-group][data-index]');
    if (!cb) return;
    if (!node.getAttribute('data-item-id')) {
      node.setAttribute('data-item-id', itemId(list, cb.dataset.index));
    }
    var p = progress();
    if (p) p.bind(cb);
    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'checklist-remove';
    del.textContent = '×';
    del.title = '删除这一项';
    del.setAttribute('aria-label', '删除这一项');
    del.setAttribute('data-edit-ui', '1');
    del.setAttribute('data-checklist-remove', list.group);
    node.appendChild(del);
  }

  /* ---------- 应用已保存的增删结构（必须在 app.js 之后运行） ---------- */
  var saved = read();
  lists.forEach(function (list) {
    list.el.setAttribute('data-checklist', list.group);
    list.el.setAttribute('data-checklist-kind', list.kind);

    var current = Array.prototype.slice.call(list.el.children);
    current.forEach(function (node) {
      var cb = node.querySelector('input[type="checkbox"][data-group][data-index]');
      if (cb && !node.getAttribute('data-item-id')) {
        node.setAttribute('data-item-id', itemId(list, cb.dataset.index));
      }
    });

    var st = saved[list.group];
    if (!st || !Array.isArray(st.ids)) {
      list.ids = current.map(function (n) { return n.getAttribute('data-item-id'); }).filter(Boolean);
      saved[list.group] = { ids: list.ids.slice(), added: {} };
      return;
    }

    list.ids = st.ids.slice();
    list.added = st.added || {};

    /* 补回后来新增的项（原 HTML 里没有） */
    Object.keys(list.added).forEach(function (id) {
      var full = itemId(list, id);
      if (list.ids.indexOf(full) === -1 || list.el.querySelector('[data-item-id="' + full + '"]')) return;
      var node = parseNode(list.added[id]);
      if (!node) return;
      node.setAttribute('data-item-id', full);
      list.el.appendChild(node);
    });

    /* 按保存的顺序排列，并删掉被移除的项 */
    list.ids.forEach(function (full) {
      var node = list.el.querySelector('[data-item-id="' + full + '"]');
      if (node) list.el.appendChild(node);       // appendChild 会移动已有节点
    });
    Array.prototype.slice.call(list.el.children).forEach(function (node) {
      var full = node.getAttribute('data-item-id');
      if (full && list.ids.indexOf(full) === -1) {
        var cb = node.querySelector('input[data-group][data-index]');
        if (cb) {
          var p = progress();
          if (p) p.clearIndex(list.group, cb.dataset.index);
        }
        node.parentNode.removeChild(node);
      }
    });
  });
  write(saved);

  /* ---------- 编辑模式控件（默认隐藏，body.is-editing 时显示） ---------- */
  function addControls(list) {
    var bar = document.createElement('div');
    bar.className = 'checklist-controls';
    bar.setAttribute('data-edit-ui', '1');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'checklist-add';
    btn.textContent = '＋ 新增一项';
    btn.setAttribute('data-checklist-add', list.group);
    btn.setAttribute('data-edit-ui', '1');
    bar.appendChild(btn);
    var hint = document.createElement('span');
    hint.className = 'checklist-controls__hint';
    hint.textContent = '点每项右侧 × 可删除 · 新项文字可直接点击修改';
    bar.appendChild(hint);
    list.el.parentNode.insertBefore(bar, list.el.nextSibling);

    Array.prototype.slice.call(list.el.children).forEach(function (node) {
      decorateItem(list, node);
    });
  }
  /* 非编辑模式：DOM 里根本不创建这些按钮，确保完全隐藏 */
  if (isEdit) lists.forEach(addControls);

  function refreshProgress() {
    var p = progress();
    if (p) p.render();
  }

  /* ---------- 新增 / 删除 ---------- */
  function findList(group, el) {
    for (var i = 0; i < lists.length; i++) {
      if (lists[i].group === group && (!el || lists[i].el.contains(el))) return lists[i];
    }
    return null;
  }

  function addItem(group) {
    var list = findList(group);
    if (!list) return;
    var id = 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    var full = itemId(list, id);
    var node = parseNode(newItemHTML(list, id));
    if (!node) return;
    node.setAttribute('data-item-id', full);
    list.el.appendChild(node);
    decorateItem(list, node);
    if (window.Proj2026InlineEdit) window.Proj2026InlineEdit.refresh();

    list.ids.push(full);
    list.added[id] = canonicalHTML(node);
    saved[list.group] = { ids: list.ids.slice(), added: list.added };
    write(saved);
    refreshProgress();

    /* 直接把新项文字变成可编辑状态，少一次点击 */
    var text = node.querySelector('.task__text, .bingo-cell__pt');
    if (text && text.dispatchEvent) {
      text.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    }
  }

  function removeItem(el) {
    var node = el.closest ? el.closest('[data-item-id]') : null;
    if (!node) return;
    var full = node.getAttribute('data-item-id');
    var group = el.getAttribute('data-checklist-remove');
    var list = findList(group, node);
    if (!list) return;
    var cb = node.querySelector('input[data-group][data-index]');
    var label = node.textContent.replace(/\s+/g, ' ').trim().slice(0, 24) || '这一项';
    if (!window.confirm('确定删除「' + label + '」吗？')) return;

    var idx = node.parentNode ? Array.prototype.indexOf.call(list.el.children, node) : -1;
    if (idx > -1) list.ids.splice(idx, 1);
    if (cb && cb.dataset.index) {
      var id = cb.dataset.index;
      delete list.added[id];
      var p = progress();
      if (p) p.clearIndex(list.group, id);
    }
    node.parentNode.removeChild(node);
    saved[list.group] = { ids: list.ids.slice(), added: list.added };
    write(saved);
    refreshProgress();
  }

  document.addEventListener('click', function (e) {
    var add = e.target.closest && e.target.closest('[data-checklist-add]');
    if (add) {
      e.preventDefault();
      e.stopPropagation();
      addItem(add.getAttribute('data-checklist-add'));
      return;
    }
    var del = e.target.closest && e.target.closest('[data-checklist-remove]');
    if (del) {
      e.preventDefault();
      e.stopPropagation();
      removeItem(del);
    }
  }, true);

  window.Proj2026Checklist = {
    key: KEY,
    page: page,
    lists: lists,
    all: read,
    add: function (g) { addItem(g); },
    remove: function (el) { removeItem(el); },
    clear: function () {
      if (storeOK) { try { localStorage.removeItem(KEY); } catch (e) {} }
      memory = null;
    }
  };
})();
