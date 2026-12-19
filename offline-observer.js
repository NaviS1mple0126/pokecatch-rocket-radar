// 本脚本拥有预测窗自己的生命周期；关闭游戏标签后仍可只读同源快照。
(function () {
  'use strict';
  if (location.href !== 'about:blank' || !window.name.startsWith('pcg_offline_rocket_')) return;
  let origin = '';
  try { origin = window.opener.location.origin; } catch { /* 无法确认来源时关闭，不回退到其他存档。 */ }
  if (!window.PCG_OFFLINE_STATE.ORIGINS.includes(origin)) return;
  const url = chrome.runtime.getURL('offline.html'), target = 'chrome-extension://' + chrome.runtime.id;
  function mount() {
    if (!document.body) { setTimeout(mount, 50); return; }
    document.title = '火箭队 · 离线神兽预测';
    document.body.replaceChildren();
    document.body.style.cssText = 'margin:0;background:#100f13;height:100vh;overflow:hidden';
    const frame = document.createElement('iframe');
    frame.src = url;
    frame.title = '离线神兽预测';
    frame.style.cssText = 'width:100%;height:100%;border:0';
    document.body.appendChild(frame);
    function poll() {
      frame.contentWindow?.postMessage({ type: 'pcg-offline-snapshot', origin,
        raw: window.PCG_SAVE.raw(true), dayRaw: window.PCG_SAVE.publicDayRaw(), open: !!window.opener && !window.opener.closed }, target);
    }
    frame.addEventListener('load', poll);
    setInterval(poll, 1000);
  }
  mount();
})();
