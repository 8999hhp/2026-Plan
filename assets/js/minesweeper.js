/* ============================================================
   minesweeper.js — Q1~Q4 扫雷小游戏
   ------------------------------------------------------------
   · 左键翻格、右键插旗、手机长按插旗；第一次点击保证安全
   · 三档难度：初级 9×9/10 雷、中级 12×12/24 雷、高级 16×16/40 雷
   · 棋盘与最佳成绩存 localStorage["proj2026:ms:<page>"]，
     该前缀已在 cloud-store.js 白名单里，因此跨浏览器 / 跨设备共享
   · 编辑模式（body.is-editing）下所有游戏操作停用，与站点其它按钮一致
   · 脚本在 inline-edit.js 之后加载；动态格子是 button，天然不会被
     注册成可编辑文字，也不受文字签名影响
   ============================================================ */
(function () {
  'use strict';

  var root = document.querySelector('[data-minesweeper]');
  if (!root) return;

  var page = (document.body.className.match(/\btheme-([\w-]+)/) || [])[1] || 'page';
  var KEY = 'proj2026:ms:' + page;

  var LEVELS = {
    beginner:     { rows: 9,  cols: 9,  mines: 10, label: '初级 9×9' },
    intermediate: { rows: 12, cols: 12, mines: 24, label: '中级 12×12' },
    expert:       { rows: 16, cols: 16, mines: 40, label: '高级 16×16' }
  };

  var gridEl = root.querySelector('[data-ms-grid]');
  var minesEl = root.querySelector('[data-ms-mines]');
  var timeEl = root.querySelector('[data-ms-time]');
  var bestEl = root.querySelector('[data-ms-best]');
  var statusEl = root.querySelector('[data-ms-status]');
  var restartEl = root.querySelector('[data-ms-restart]');
  var levelBtns = Array.prototype.slice.call(root.querySelectorAll('[data-ms-level]'));

  if (!gridEl) return;

  var state = load();
  if (!state) state = blank('beginner');

  var timer = null;
  var longPress = null;
  var suppressClick = false;
  var message = '';

  /* ---------- 存储 ---------- */
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && s.v === 1 && LEVELS[s.level] &&
          Array.isArray(s.mines) && Array.isArray(s.revealed) &&
          Array.isArray(s.flags) && s.best && typeof s.best === 'object') return s;
    } catch (e) { /* localStorage 不可用则用内存态 */ }
    return null;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  function blank(level, best) {
    return {
      v: 1,
      level: LEVELS[level] ? level : 'beginner',
      mines: [],
      revealed: [],
      flags: [],
      status: 'ready',
      elapsed: 0,
      best: best || {},
      boom: -1
    };
  }

  /* ---------- 棋盘辅助 ---------- */
  function cfg() { return LEVELS[state.level] || LEVELS.beginner; }
  function total() { var c = cfg(); return c.rows * c.cols; }

  function neighbors(i) {
    var c = cfg(), r = Math.floor(i / c.cols), col = i % c.cols, out = [];
    for (var dr = -1; dr <= 1; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        var nr = r + dr, nc = col + dc;
        if (nr >= 0 && nr < c.rows && nc >= 0 && nc < c.cols) out.push(nr * c.cols + nc);
      }
    }
    return out;
  }

  function adjCount(i) {
    var n = 0, ns = neighbors(i);
    for (var k = 0; k < ns.length; k++) {
      if (state.mines.indexOf(ns[k]) !== -1) n++;
    }
    return n;
  }

  function placeMines(safe) {
    var c = cfg(), banned = {};
    banned[safe] = 1;
    neighbors(safe).forEach(function (i) { banned[i] = 1; });
    var pool = [];
    for (var i = 0; i < total(); i++) if (!banned[i]) pool.push(i);
    for (var j = pool.length - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1));
      var t = pool[j]; pool[j] = pool[k]; pool[k] = t;
    }
    state.mines = pool.slice(0, Math.min(c.mines, pool.length));
  }

  /* ---------- 计时 ---------- */
  function startTimer() {
    if (timer) return;
    timer = setInterval(function () {
      state.elapsed++;
      timeEl.textContent = state.elapsed;
      /* 每 10 秒落一次盘，避免每秒都往云端 POST */
      if (state.elapsed % 10 === 0) save();
    }, 1000);
  }

  function stopTimer() {
    if (timer) { clearInterval(timer); timer = null; }
  }

  /* ---------- 操作 ---------- */
  function reveal(i) {
    if (state.status === 'won' || state.status === 'lost') return;
    if (state.revealed.indexOf(i) !== -1 || state.flags.indexOf(i) !== -1) return;

    if (!state.mines.length) {
      placeMines(i);
      state.status = 'playing';
      message = '';
      startTimer();
    }
    if (state.mines.indexOf(i) !== -1) { lose(i); save(); render(); return; }

    var stack = [i];
    while (stack.length) {
      var cur = stack.pop();
      if (state.revealed.indexOf(cur) !== -1 || state.flags.indexOf(cur) !== -1) continue;
      if (state.mines.indexOf(cur) !== -1) continue;
      state.revealed.push(cur);
      if (adjCount(cur) === 0) {
        neighbors(cur).forEach(function (n) {
          if (state.revealed.indexOf(n) === -1 && state.flags.indexOf(n) === -1 &&
              state.mines.indexOf(n) === -1 && stack.indexOf(n) === -1) stack.push(n);
        });
      }
    }
    if (state.revealed.length >= total() - state.mines.length) win();
    save();
    render();
  }

  function toggleFlag(i) {
    if (state.status === 'won' || state.status === 'lost') return;
    if (state.revealed.indexOf(i) !== -1) return;
    var p = state.flags.indexOf(i);
    if (p === -1) {
      if (state.flags.length >= cfg().mines) { setStatus('旗子已经用完啦'); return; }
      state.flags.push(i);
    } else {
      state.flags.splice(p, 1);
    }
    message = '';
    save();
    render();
  }

  function win() {
    stopTimer();
    state.status = 'won';
    state.flags = state.mines.slice();
    var b = state.best[state.level];
    if (!b || state.elapsed < b) state.best[state.level] = state.elapsed;
    save();   // 立即落盘，确保最佳成绩不会因为页面提前关闭而丢失
    setStatus('排雷成功！用时 ' + state.elapsed + ' 秒');
  }

  function lose(boom) {
    stopTimer();
    state.status = 'lost';
    state.boom = boom;
    setStatus('踩到雷了 · 点击「重开」再来一局');
  }

  function reset(level) {
    stopTimer();
    var best = state.best;
    state = blank(level || state.level, best);
    message = '';
    save();
    render();
  }

  function setStatus(t) {
    message = t;
    if (statusEl) statusEl.textContent = t;
  }

  function defaultStatus() {
    if (state.status === 'won') return '排雷成功！用时 ' + state.elapsed + ' 秒';
    if (state.status === 'lost') return '踩到雷了 · 点击「重开」再来一局';
    if (state.status === 'playing') return '进行中 · 还剩 ' + Math.max(0, cfg().mines - state.flags.length) + ' 面旗';
    return '点击任意格子开始 · 右键 / 长按插旗';
  }

  /* ---------- 渲染 ---------- */
  function makeCell(i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'ms-cell';
    b.setAttribute('data-i', i);

    var revealed = state.revealed.indexOf(i) !== -1;
    var flagged = state.flags.indexOf(i) !== -1;
    var isMine = state.mines.indexOf(i) !== -1;
    var showMine = state.status === 'lost' && isMine;

    if (revealed || showMine) {
      b.classList.add('ms-cell--open');
      if (isMine) {
        b.classList.add('ms-cell--mine');
        b.textContent = '✹';
        if (i === state.boom) b.classList.add('ms-cell--boom');
        b.setAttribute('aria-label', '地雷');
      } else {
        var n = adjCount(i);
        if (n) {
          b.textContent = n;
          b.setAttribute('data-adj', n);
          b.setAttribute('aria-label', '周围 ' + n + ' 颗雷');
        } else {
          b.setAttribute('aria-label', '空白格');
        }
      }
    } else if (flagged) {
      b.classList.add('ms-cell--flag');
      b.textContent = '⚑';
      b.setAttribute('aria-label', '已插旗');
      if (state.status === 'lost' && !isMine) {
        b.classList.add('ms-cell--wrong');
        b.textContent = '×';
        b.setAttribute('aria-label', '插错旗');
      }
    } else {
      b.setAttribute('aria-label', '未翻开的格子');
    }
    return b;
  }

  function render() {
    var c = cfg();
    gridEl.style.setProperty('--ms-cols', c.cols);
    var frag = document.createDocumentFragment();
    for (var i = 0; i < total(); i++) frag.appendChild(makeCell(i));
    gridEl.innerHTML = '';
    gridEl.appendChild(frag);

    if (minesEl) minesEl.textContent = Math.max(0, c.mines - state.flags.length);
    if (timeEl) timeEl.textContent = state.elapsed;
    if (bestEl) bestEl.textContent = state.best[state.level] ? state.best[state.level] + 's' : '—';
    if (statusEl) statusEl.textContent = message || defaultStatus();

    levelBtns.forEach(function (btn) {
      var on = btn.getAttribute('data-ms-level') === state.level;
      btn.classList.toggle('ms__level--on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  /* ---------- 事件 ---------- */
  function isEditing() { return document.body.classList.contains('is-editing'); }
  function cellFrom(e) { return e.target && e.target.closest ? e.target.closest('.ms-cell') : null; }

  gridEl.addEventListener('click', function (e) {
    if (isEditing()) return;
    var cell = cellFrom(e);
    if (!cell) return;
    if (suppressClick) { suppressClick = false; return; }
    reveal(parseInt(cell.getAttribute('data-i'), 10));
  });

  gridEl.addEventListener('contextmenu', function (e) {
    if (isEditing()) return;
    var cell = cellFrom(e);
    if (!cell) return;
    e.preventDefault();
    toggleFlag(parseInt(cell.getAttribute('data-i'), 10));
  });

  gridEl.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'touch' || isEditing()) return;
    var cell = cellFrom(e);
    if (!cell) return;
    var i = parseInt(cell.getAttribute('data-i'), 10);
    clearTimeout(longPress);
    longPress = setTimeout(function () {
      suppressClick = true;
      toggleFlag(i);
    }, 480);
  });

  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) {
    gridEl.addEventListener(t, function () { clearTimeout(longPress); });
  });

  levelBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (isEditing()) return;
      var lv = btn.getAttribute('data-ms-level');
      if (!LEVELS[lv] || lv === state.level) return;
      reset(lv);
    });
  });

  if (restartEl) {
    restartEl.addEventListener('click', function () {
      if (isEditing()) return;
      reset();
    });
  }

  /* 页面隐藏时把当前状态落盘（与云同步的 sendBeacon 配合） */
  window.addEventListener('pagehide', save);

  render();

  /* 供自测使用 */
  window.Proj2026Minesweeper = {
    key: KEY,
    state: function () { return state; },
    reset: reset,
    reveal: reveal,
    flag: toggleFlag
  };
})();
