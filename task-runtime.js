// 页面任务只绑定一次。往返缓存恢复时先重新读取进度，不补跑挂起期间的动作。
(function (root) {
  'use strict';
  // 每次获取都是独立凭证。模块名、账号或拷贝的对象均不能释放后来取得的锁。
  function actionGate() {
    let owner = null;
    return {
      get busy() { return owner !== null; },
      owns(lease) { return owner !== null && owner === lease; },
      acquire(name, scope) {
        if (owner !== null || typeof name !== 'string' || !name || typeof scope !== 'string' || !scope) return false;
        owner = Object.freeze({ name, scope });
        return owner;
      },
      release(lease) {
        if (owner === null || owner !== lease) return false;
        owner = null;
        return true;
      }
    };
  }
  function start({ refresh, fast, road, flush, suspend, resume, sweep }) {
    const doc = root.document;
    let parked = false, busy = false;
    function runFast() {
      if (parked || busy) return;
      busy = true;
      try { fast(); } finally { busy = false; }
    }
    function checkRoad() {
      if (!parked && !doc.hidden) road();
    }
    function checkSweep() {
      if (!parked) return sweep();
    }
    root.setInterval(() => {
      if (parked) return;
      try { refresh(true); } finally { checkSweep(); }
    }, 1000);
    // 高频通道只推进已有任务，不做全量扫描或界面刷新。
    root.setInterval(runFast, 75);
    root.setInterval(() => { if (!parked) flush(); }, 2000);
    const modal = doc.getElementById('modal-root');
    if (modal && root.MutationObserver) {
      new root.MutationObserver(checkRoad).observe(modal, { attributes: true, attributeFilter: ['class'] });
    }
    doc.addEventListener?.('visibilitychange', () => {
      if (parked) return;
      if (doc.hidden) suspend(true);
      else { checkRoad(); refresh(false); }
    });
    root.addEventListener?.('focus', () => { if (!parked && !doc.hidden) { try { refresh(false); } finally { checkRoad(); } } });
    root.addEventListener?.('pagehide', () => {
      parked = true;
      suspend(false);
      flush();
    });
    root.addEventListener?.('pageshow', event => {
      if (!event.persisted || !parked) return;
      resume();
      parked = false;
      refresh(false);
    });
    root.addEventListener?.('pcg-offline-capture-settled', checkSweep);
  }
  root.PCG_TASK_RUNTIME = { start, actionGate };
})(typeof window !== 'undefined' ? window : globalThis);
