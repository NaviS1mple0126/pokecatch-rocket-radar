// 打开独立观察窗，不关闭游戏、不修改浏览器网络或游戏存档。
(function (root) {
  'use strict';
  let popup = null;
  root.PCG_OFFLINE_LAUNCHER = {
    get closed() { return popup?.closed === true; },
    open() {
      if (popup && !popup.closed) { popup.focus(); return true; }
      const name = 'pcg_offline_rocket_' + (root.crypto?.randomUUID?.() || Date.now().toString(36));
      popup = root.open('about:blank', name, 'width=520,height=760');
      if (!popup) return false;
      popup.focus(); return true;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
