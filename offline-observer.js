// 本脚本拥有预测窗自己的生命周期；关闭游戏标签后仍可只读同源快照。
(function () {
  'use strict';
  if (window.top !== window || (location.href !== 'about:blank' && location.protocol !== 'blob:')) return;
  if (!window.name.startsWith('pcg_offline_rocket_')) return;
  let origin = '';
  try { origin = window.opener.location.origin; } catch { /* 无法确认来源时关闭，不回退到其他存档。 */ }
  if (!window.PCG_SAVE || !window.PCG_OFFLINE_STATE?.ORIGINS.includes(origin) ||
    (location.protocol === 'blob:' && location.origin !== origin)) return;
  // 内容脚本使用运行时地址。备用页只接受本地观察脚本自身的扩展来源。
  const src = window.chrome?.runtime?.getURL?.('offline-observer.js') || document.currentScript?.src;
  const match = /^(chrome-extension:\/\/[a-p]{32})\/offline-observer\.js$/.exec(src);
  if (!match) return;
  const target = match[1], url = target + '/offline.html';
  let build = null;
  function mount() {
    if (!document.body) { setTimeout(mount, 50); return; }
    if (document.getElementById('pcg-offline-frame')) return;
    document.title = '火箭队 · 离线神兽预测';
    document.body.replaceChildren();
    document.body.style.cssText = 'margin:0;background:#111116;color-scheme:dark;height:100vh;overflow:hidden';
    const frame = document.createElement('iframe');
    frame.id = 'pcg-offline-frame';
    frame.hidden = true;
    const status = document.createElement('p');
    status.style.cssText = 'padding:24px;color:#f8f8fc;font:17px/1.7 system-ui';
    status.textContent = '正在加载预测界面，请保留游戏标签…';
    document.body.appendChild(status);
    const timer = setTimeout(() => {
      status.textContent = '界面未能加载。请关闭此窗，重新加载火箭队扩展并刷新游戏后再试。';
    }, 10000);
    function ready(event) {
      if (event.origin !== target || event.source !== frame.contentWindow || event.data?.type !== 'pcg-offline-mounted') return;
      clearTimeout(timer);
      window.removeEventListener('message', ready);
      status.remove();
      frame.hidden = false;
      poll();
    }
    window.addEventListener('message', ready);
    frame.src = url;
    frame.title = '离线神兽预测';
    frame.style.cssText = 'width:100%;height:100%;border:0';
    document.body.appendChild(frame);
    function poll() {
      const open = !!window.opener && !window.opener.closed;
      if (open) build = window.PCG_OFFLINE_STATE.sourceBuild?.(window.opener, origin) || null;
      frame.contentWindow?.postMessage({ type: 'pcg-offline-snapshot', origin, build,
        raw: window.PCG_SAVE.raw(true), dayRaw: window.PCG_SAVE.publicDayRaw(), open }, target);
    }
    frame.addEventListener('load', poll);
    setInterval(poll, 1000);
  }
  mount();
})();
