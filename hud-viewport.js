// 可视区域坐标统一供面板与拖动使用；旧浏览器回退布局视口。
(function (root) {
  'use strict';
  function read() {
    const v = root.visualViewport;
    const valid = v && Number.isFinite(v.width) && v.width > 0 && Number.isFinite(v.height) && v.height > 0;
    const left = valid && Number.isFinite(v.offsetLeft) ? Math.max(0, v.offsetLeft) : 0;
    const top = valid && Number.isFinite(v.offsetTop) ? Math.max(0, v.offsetTop) : 0;
    const width = valid ? v.width : root.innerWidth || 1024;
    const height = valid ? v.height : root.innerHeight || 768;
    return { left, top, width, height, right: left + width, bottom: top + height };
  }
  function bind(host, changed) {
    let frame = null;
    function paint() {
      frame = null;
      const v = read();
      for (const key of ['width', 'height', 'left', 'top']) {
        const name = '--pc-view-' + key, value = Math.round(v[key] * 100) / 100 + 'px';
        if (host.style.getPropertyValue?.(name) !== value) host.style.setProperty?.(name, value);
      }
      if (host.dataset) host.dataset.shortViewport = String(v.height < 540);
      changed(v);
    }
    function schedule() {
      if (!root.requestAnimationFrame) { paint(); return; }
      if (frame === null) frame = root.requestAnimationFrame(paint);
    }
    for (const event of ['resize', 'scroll']) root.visualViewport?.addEventListener?.(event, schedule, { passive: true });
    for (const event of ['resize', 'pageshow', 'orientationchange']) root.addEventListener?.(event, schedule, { passive: true });
    paint();
    return { read, refresh: schedule };
  }
  root.PCG_HUD_VIEWPORT = { read, bind };
})(typeof window !== 'undefined' ? window : globalThis);
