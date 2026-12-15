/* ============================================================
   cloud-store.js — 云端共享存储（在所有页面脚本之前加载）
   ------------------------------------------------------------
   把原先只存在浏览器 localStorage 的数据同步到服务端，
   使不同浏览器 / 不同电脑打开都能看到同一份内容。

   工作流程：
     1) 页面加载 → GET /api/state 拉取云端快照，写入 localStorage
     2) 快照就绪后才依次加载 app / checklist / inline-edit / quarter-names，
        保证这些模块初始化时读到的已是云端数据
     3) 劫持 localStorage 的 setItem/removeItem/clear：
        白名单键发生变更 → 防抖 350ms 后 POST /api/state 逐键合并上传
     4) 页面关闭时用 sendBeacon 立即发送未上传的变更（保证 reset 生效）

   设计取舍：
     · 云端是唯一真相源；每次打开/刷新以云端为准（用户选择的同步策略）
     · 云端为空且本地有数据时，首次自动把本地数据迁移上云，不丢历史编辑
     · 逐键合并（ops），两人同时改不同键互不覆盖；同一个键后写覆盖前写
     · 只同步白名单键，本地技术标记（sig-migrated 等）与会话状态不上传
     · 后端不可用时自动降级为纯 localStorage，页面功能不受影响
   ============================================================ */
(function () {
  'use strict';

  var API = (window.PROJ2026_API_BASE || '/api/state');
  var MODULES = ['app.js', 'sections.js', 'checklist.js', 'inline-edit.js', 'quarter-names.js', 'minesweeper.js'];
  var VERSION = '0.10.1';

  var ALLOW_PREFIX = [
    'proj2026:text:', 'proj2026:items:', 'proj2026:sections:', 'proj2026:ms:',
    'proj2026:q1:', 'proj2026:q2:', 'proj2026:q3:', 'proj2026:q4:'
  ];
  var ALLOW_EXACT = { 'proj2026:qnames': 1, 'proj2026:qnames-history': 1 };

  function syncable(k) {
    k = String(k);
    if (ALLOW_EXACT[k]) return true;
    if (ALLOW_PREFIX.some(function (p) { return k.indexOf(p) === 0; })) {
      return k.indexOf('sig-migrated') < 0;
    }
    return false;
  }

  /* 保存原生方法，避免拦截逻辑自己触发上传 */
  var rawSet = Storage.prototype.setItem;
  var rawGet = Storage.prototype.getItem;
  var rawRemove = Storage.prototype.removeItem;
  var rawClear = Storage.prototype.clear;

  /* document.currentScript 只在同步执行阶段有效，必须在这里捕获，
     否则异步回调里会变成 null，导致业务脚本路径拼错。 */
  var BASE_DIR = scriptBase();

  var remoteSnapshot = {};   // 云端最近一次已知的值，用于跳过「写回相同值」
  var pending = {};          // 待上传变更： key -> 值 或 null(删除)
  var timer = null;
  var hydrated = false;      // 首次快照是否已应用
  var offline = false;
  var modulesLoaded = false;
  var retryDelay = 800;

  function scriptBase() {
    var me = document.currentScript;
    var src = me && me.src ? me.src : '';
    return src.replace(/cloud-store\.js(?:[?"#].*)?$/, '');
  }

  function queue(k, v) {
    k = String(k);
    var has = Object.prototype.hasOwnProperty.call(remoteSnapshot, k);
    var base = has ? remoteSnapshot[k] : null;
    if (v === base) { delete pending[k]; return; }  // 与云端一致，无需上传
    pending[k] = v;
    schedule();
  }

  function schedule() {
    if (timer) return;
    timer = setTimeout(flush, offline ? retryDelay : 350);
  }

  function flush() {
    timer = null;
    var ops = pending;
    if (!Object.keys(ops).length) return;
    pending = {};
    requester(ops, function (ok) {
      if (ok) {
        Object.keys(ops).forEach(function (k) {
          if (ops[k] === null) delete remoteSnapshot[k];
          else remoteSnapshot[k] = ops[k];
        });
        return;
      }
      /* 失败：把变更放回队列，稍后重试（不覆盖期间产生的新变更） */
      Object.keys(ops).forEach(function (k) {
        if (!Object.prototype.hasOwnProperty.call(pending, k)) pending[k] = ops[k];
      });
      retryDelay = Math.min(retryDelay * 2, 8000);
      offline = true;
      schedule();
    });
  }

  function requester(ops, cb) {
    try {
      fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ops: ops }),
        cache: 'no-store'
      }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { cb(!!(j && j.ok)); })
        .catch(function () { cb(false); });
    } catch (e) { cb(false); }
  }

  /* 页面卸载时尽量把残余变更发出去（reset=1/all 会立即跳转，依赖这里） */
  function beaconFlush() {
    if (timer) { clearTimeout(timer); timer = null; }
    var ops = pending;
    if (!Object.keys(ops).length) return;
    pending = {};
    try {
      var blob = new Blob([JSON.stringify({ ops: ops })], { type: 'application/json' });
      navigator.sendBeacon(API, blob);
    } catch (e) { /* 浏览器不支持则放弃，localStorage 仍保留本地副本 */ }
  }
  window.addEventListener('pagehide', beaconFlush);
  window.addEventListener('beforeunload', beaconFlush);

  /* ---------- 劫持 localStorage，仅对白名单键上报 ---------- */
  Storage.prototype.setItem = function (k, v) {
    if (hydrated && this === window.localStorage && syncable(k)) queue(k, String(v));
    return rawSet.apply(this, arguments);
  };
  Storage.prototype.removeItem = function (k) {
    if (hydrated && this === window.localStorage && syncable(k)) queue(k, null);
    return rawRemove.apply(this, arguments);
  };
  Storage.prototype.clear = function () {
    if (hydrated && this === window.localStorage) {
      var doomed = [];
      for (var i = 0; i < window.localStorage.length; i++) {
        var k = window.localStorage.key(i);
        if (syncable(k)) doomed.push(k);
      }
      doomed.forEach(function (k) { queue(k, null); });
    }
    return rawClear.apply(this, arguments);
  };

  /* ---------- 按顺序加载业务脚本 ---------- */
  function loadModules() {
    if (modulesLoaded) return;
    modulesLoaded = true;
    var base = BASE_DIR;
    MODULES.forEach(function (name) {
      var s = document.createElement('script');
      s.src = base + name + '?v=' + VERSION;
      s.async = false;              // 动态脚本保持声明顺序：app → checklist → inline-edit → quarter-names
      (document.head || document.body).appendChild(s);
    });
  }

  function localSyncKeys() {
    var keys = [];
    for (var i = 0; i < window.localStorage.length; i++) {
      var k = window.localStorage.key(i);
      if (syncable(k)) keys.push(k);
    }
    return keys;
  }

  function applySnapshot(data) {
    remoteSnapshot = {};
    /* 云端为准：删除本地多出来的同步键 */
    localSyncKeys().forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(data, k)) rawRemove.call(window.localStorage, k);
    });
    /* 写入云端快照 */
    Object.keys(data).forEach(function (k) {
      if (syncable(k) && typeof data[k] === 'string') {
        rawSet.call(window.localStorage, k, data[k]);
        remoteSnapshot[k] = data[k];
      }
    });
  }

  function migrateLocalToCloud() {
    var ops = {};
    localSyncKeys().forEach(function (k) { ops[k] = rawGet.call(window.localStorage, k); });
    if (!Object.keys(ops).length) return Promise.resolve(true);
    offline = false;
    return new Promise(function (resolve) {
      requester(ops, function (ok) {
        if (ok) remoteSnapshot = Object.assign({}, ops);
        resolve(ok);
      });
    });
  }

  function start() {
    var url = API + (API.indexOf('?') >= 0 ? '&' : '?') + 't=' + Date.now();
    fetch(url, { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (j) {
        if (!j || !j.ok) throw new Error('bad payload');
        offline = false;
        var data = (j.data && typeof j.data === 'object') ? j.data : {};
        var hasRemote = Object.keys(data).some(syncable);
        var localKeys = localSyncKeys();
        var job = hasRemote
          ? Promise.resolve(applySnapshot(data))
          : migrateLocalToCloud();     // 云端空 + 本地有编辑 → 首次迁移，不丢数据
        return job.catch(function () {}).then(function () {
          hydrated = true;
          loadModules();
        });
      })
      .catch(function () {
        offline = true;                // 后端不可用：降级为纯本地模式
        hydrated = true;
        loadModules();
      });
  }

  /* 暴露给自测与调试 */
  window.Proj2026Cloud = {
    api: API,
    status: function () {
      return {
        hydrated: hydrated, offline: offline,
        pending: Object.keys(pending), remoteKeys: Object.keys(remoteSnapshot)
      };
    },
    flush: flush,
    isSyncable: syncable
  };

  start();
})();
