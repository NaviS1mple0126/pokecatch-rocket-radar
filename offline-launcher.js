// 打开独立观察窗，不关闭游戏、不修改浏览器网络或游戏存档。
(function (root) {
  'use strict';
  let popup = null;
  const loading = '正在打开离线神兽预测，请保留游戏标签，等待“规则已准备”。';
  const failure = '预测窗启动失败。请关闭此窗，在扩展管理页重新加载火箭队，刷新游戏后再试。';
  function watch(win, name) {
    // 空白文档在部分 Edge 环境中不会触发内容脚本，改用一次独立的同源文档导航。
    function pending(url = 'about:blank') {
      return !win.closed && win.location.href === url && win.name === name &&
        !win.document.getElementById('pcg-offline-frame');
    }
    function notice(message) {
      const doc = win.document;
      if (!doc.body) return;
      doc.title = '火箭队 · 离线神兽预测';
      doc.body.style.cssText = 'margin:32px;background:#111116;color:#f8f8fc;color-scheme:dark;font:17px/1.7 system-ui';
      doc.body.textContent = message;
    }
    try { if (pending()) notice(loading); } catch { return; }
    root.setTimeout(() => {
      try {
        if (!pending()) return;
        // 备用页自行装载随插件发布的只读脚本，即使浏览器没有注入内容脚本也能独立运行。
        const scripts = ['save-store.js', 'offline-state.js', 'offline-observer.js']
          .map(file => '<script defer src="' + root.chrome.runtime.getURL(file) + '"></script>').join('');
        const html = '<!doctype html><meta charset="utf-8"><title>火箭队 · 离线神兽预测</title>' +
          '<body style="background:#111116;color:#f8f8fc;color-scheme:dark;margin:32px;font:17px/1.7 system-ui">' +
          loading + scripts;
        const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
        root.setTimeout(() => URL.revokeObjectURL(url), 30000);
        win.location.replace(url);
        root.setTimeout(() => {
          try {
            if (pending(url) || pending()) notice(failure);
          } catch { /* 用户已离开观察窗。 */ }
        }, 10000);
      } catch {
        try { if (pending()) notice(failure); } catch { /* 用户已离开观察窗。 */ }
      }
    }, 1500);
  }
  root.PCG_OFFLINE_LAUNCHER = {
    get closed() { return popup?.closed === true; },
    open() {
      if (popup && !popup.closed) { popup.focus(); return true; }
      const name = 'pcg_offline_rocket_' + (root.crypto?.randomUUID?.() || Date.now().toString(36));
      popup = root.open('about:blank', name, 'width=520,height=760');
      if (!popup) return false;
      try { root.chrome.runtime.sendMessage({type:'pcg-offline-window-starting'}).catch(()=>{}); } catch {}
      watch(popup, name);
      popup.focus(); return true;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
