// 侧边入口只记忆插件位置；收起面板不停止已授权的追踪和续吃。
(function (root) {
  'use strict';
  const STORAGE_KEY = 'pcg.dock.v1';
  const LOCK_KEY = 'pcg.panelLock.v1';
  function bind(host) {
    const doc = root.document, launcher = doc.getElementById('pc-launcher'), panel = doc.getElementById('pc-panel');
    const close = doc.getElementById('pc-close'), storage = root.chrome?.storage?.local;
    const lock = doc.getElementById('pc-panel-lock');
    const guide = doc.getElementById('pc-offline-guide'), guideOpen = doc.getElementById('pc-offline-guide-open');
    const guideClose = doc.getElementById('pc-offline-guide-close'), guideDone = doc.getElementById('pc-offline-guide-done');
    const background = ['pc-header', 'pc-nav', 'pc-body'].map(id => doc.getElementById(id)).filter(Boolean);
    let guideFocus = null, previousInert = [];
    function closeGuide(restoreFocus = true) {
      if (!guide || guide.hidden) return;
      guide.hidden = true;
      guideOpen?.setAttribute('aria-expanded', 'false');
      background.forEach((element, i) => { element.inert = previousInert[i]; });
      if (restoreFocus && !panel.hidden) (guideFocus || guideOpen)?.focus?.({ preventScroll: true });
    }
    if (guideOpen && guide) {
      guideOpen.onclick = () => {
        if (!guide.hidden || panel.hidden) return;
        guideFocus = doc.activeElement || guideOpen;
        previousInert = background.map(element => !!element.inert);
        background.forEach(element => { element.inert = true; });
        guide.hidden = false;
        guideOpen.setAttribute('aria-expanded', 'true');
        const scroll = doc.getElementById('pc-offline-guide-scroll');
        if (scroll) scroll.scrollTop = 0;
        guideClose?.focus?.({ preventScroll: true });
      };
      if (guideClose) guideClose.onclick = () => closeGuide();
      if (guideDone) guideDone.onclick = () => closeGuide();
      guide.onclick = event => { if (event.target === guide) closeGuide(); };
    }
    let position = { edge: 'right', y: 0.38 }, drag = null, suppressClick = false, moved = false;
    let locked = true, lockChanged = false;
    function setLocked(value) {
      locked = value;
      lock?.setAttribute('aria-pressed', String(locked));
      if (lock) lock.title = locked ? '已锁定：点击外部保持展开，点击解锁' : '已解锁：点击外部自动收起，点击锁定';
    }
    if (lock) lock.onclick = () => {
      lockChanged = true;
      setLocked(!locked);
      try { storage?.set?.({ [LOCK_KEY]: locked })?.catch?.(() => {}); } catch {}
    };
    const rect = el => el.getBoundingClientRect?.() || { left: 0, top: 0, width: 56, height: 56 };
    const clamp = (n, min, max) => Math.max(min, Math.min(Math.max(min, max), n));
    function placePanel() {
      if (panel.hidden) return;
      const a = rect(host), b = rect(panel), v = root.PCG_HUD_VIEWPORT.read();
      const x = position.edge === 'right' ? a.left - b.width - 12 : a.left + a.width + 12;
      panel.style.left = clamp(x, v.left + 12, v.right - b.width - 12) + 'px';
      panel.style.top = clamp(a.top - 56, v.top + 12, v.bottom - b.height - 12) + 'px';
    }
    function place() {
      const v = root.PCG_HUD_VIEWPORT.read();
      host.style.left = (position.edge === 'right' ? Math.max(v.left + 8, v.right - 64) : v.left + 8) + 'px';
      host.style.top = clamp(v.top + position.y * v.height, v.top + 8, v.bottom - 64) + 'px';
      placePanel();
    }
    function toggle(open) {
      if (!open) closeGuide(false);
      panel.hidden = !open;
      launcher.setAttribute('aria-expanded', String(open));
      launcher.setAttribute('aria-label', (open ? '收起' : '打开') + '火箭队');
      if (open) { placePanel(); close.focus?.({ preventScroll: true }); }
      else launcher.focus?.({ preventScroll: true });
    }
    launcher.onclick = () => {
      if (suppressClick) { suppressClick = false; return; }
      toggle(panel.hidden);
    };
    close.onclick = () => toggle(false);
    launcher.onpointerdown = e => {
      if (e.button != null && e.button !== 0) return;
      const r = rect(host);
      drag = { x: e.clientX, y: e.clientY, left: r.left, top: r.top, changed: false };
      suppressClick = false; launcher.setPointerCapture?.(e.pointerId);
    };
    root.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.changed && Math.hypot(dx, dy) < 5) return;
      drag.changed = true;
      const v = root.PCG_HUD_VIEWPORT.read();
      host.style.left = clamp(drag.left + dx, v.left + 8, v.right - 64) + 'px';
      host.style.top = clamp(drag.top + dy, v.top + 8, v.bottom - 64) + 'px';
      placePanel();
    });
    function finish() {
      if (!drag) return;
      if (drag.changed) {
        const r = rect(host), v = root.PCG_HUD_VIEWPORT.read();
        position = { edge: r.left + r.width / 2 < v.left + v.width / 2 ? 'left' : 'right', y: clamp((r.top - v.top) / v.height, 0, 1) };
        moved = true; suppressClick = true;
        try { storage?.set?.({ [STORAGE_KEY]: position })?.catch?.(() => {}); } catch {}
        place();
      }
      drag = null;
    }
    root.addEventListener('pointerup', finish);
    root.addEventListener('pointercancel', finish);
    root.PCG_HUD_VIEWPORT.bind(host, place);
    doc.addEventListener?.('keydown', e => {
      if (panel.hidden) return;
      if (guide && !guide.hidden) {
        if (e.key === 'Escape') { e.preventDefault?.(); e.stopImmediatePropagation?.(); closeGuide(); }
        if (e.key === 'Tab') {
          const buttons = Array.from(guide.querySelectorAll('button, summary')).filter(element => !element.disabled);
          const first = buttons[0], last = buttons[buttons.length - 1];
          if (first && (e.shiftKey ? doc.activeElement === first || !guide.contains(doc.activeElement)
            : doc.activeElement === last || !guide.contains(doc.activeElement))) {
            e.preventDefault?.(); (e.shiftKey ? last : first).focus?.();
          }
        }
        return;
      }
      if (e.key === 'Escape' && !host.querySelector?.('#pc-release:not([hidden])')) toggle(false);
    });
    doc.addEventListener?.('pointerdown', e => { if (!locked && !panel.hidden && !host.contains?.(e.target)) toggle(false); });
    if (root.ResizeObserver) new root.ResizeObserver(placePanel).observe(panel);
    panel.hidden = true; setLocked(true); place();
    Promise.resolve().then(() => storage?.get?.([STORAGE_KEY, LOCK_KEY])).then(data => {
      if (!lockChanged && typeof data?.[LOCK_KEY] === 'boolean') setLocked(data[LOCK_KEY]);
      const saved = data?.[STORAGE_KEY];
      if (moved || !saved || !['left', 'right'].includes(saved.edge) || !Number.isFinite(saved.y)) return;
      position = { edge: saved.edge, y: clamp(saved.y, 0, 1) }; place();
    }).catch(() => {});
    return { placePanel, toggle, get locked() { return locked; } };
  }
  root.PCG_HUD_SHELL = { bind, STORAGE_KEY, LOCK_KEY };
})(typeof window !== 'undefined' ? window : globalThis);
