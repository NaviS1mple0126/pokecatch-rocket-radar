// 面板布局与侧边入口分别记忆；收起面板不停止已授权的追踪和续吃。
(function (root) {
  'use strict';
  const STORAGE_KEY = 'pcg.dock.v1';
  const PANEL_KEY = 'pcg.panelLayout.v1';
  const LOCK_KEY = 'pcg.panelLock.v1';
  // 设置/运行详情共享面板内的固定位置；只控制界面展开，不干预垫步或追踪状态。
  function bindRoadPanels(doc, panel) {
    const settings = doc.getElementById('pc-road-settings'), run = doc.getElementById('pc-padding-options');
    if (!settings?.querySelector || !run?.querySelector) return { closeAll() {}, escape() { return false; }, measure() {}, containFocus() {} };
    const help = settings.querySelector('.pc-help'), journal = settings.querySelector('#pc-road-journal');
    const runBody = run.querySelector('.pc-run-info');
    const summary = el => el.querySelector('summary');
    function closeOne(el, restoreFocus = false) {
      if (!el.open) return;
      if (el === settings) { help.open = false; journal.open = false; }
      if (el === run) { const diagnostic = run.querySelector('.pc-run-diagnostic'); if (diagnostic) diagnostic.open = false; }
      el.open = false;
      if (restoreFocus && !panel.hidden && !el.hidden) summary(el)?.focus?.({ preventScroll: true });
    }
    function closeAll() { closeOne(settings); closeOne(run); }
    // 常规桌面自然高度足够；长诊断或矮屏放回正文滚动。保留缓冲，避免临界高度反复切换。
    function measure() {
      if (!run.open || run.hidden || panel.hidden || !runBody || !panel.clientHeight) return;
      const inline = panel.dataset.runInline === 'true', room = panel.clientHeight - 134;
      const next = runBody.offsetHeight > room - (inline ? 24 : 2);
      if (next !== inline) panel.dataset.runInline = String(next);
    }
    settings.addEventListener('toggle', () => {
      if (settings.open) {
        closeOne(run);
        if (doc.activeElement === summary(settings)) doc.getElementById('pc-road-settings-close')?.focus?.({ preventScroll: true });
      } else { help.open = false; journal.open = false; }
    });
    run.addEventListener('toggle', () => {
      if (run.open && !run.hidden) {
        closeOne(settings); measure();
        if (doc.activeElement === summary(run)) doc.getElementById('pc-road-run-close')?.focus?.({ preventScroll: true });
        // Inline fallback: make the two speed actions reachable without first scrolling through copy.
        root.requestAnimationFrame?.(() => {
          if (!run.open || run.hidden || panel.hidden) return;
          const tools = doc.getElementById('pc-speed-tools'), body = doc.getElementById('pc-body');
          if (!tools || tools.hidden || !body || root.getComputedStyle?.(runBody).position !== 'static') return;
          const b = body.getBoundingClientRect(), t = tools.getBoundingClientRect();
          if (b.height > 0 && t.height > 0) {
            const delta = t.bottom > b.bottom ? t.bottom - b.bottom + 8 : t.top < b.top ? t.top - b.top - 8 : 0;
            if (delta) body.scrollTop += delta * body.clientHeight / b.height;
          }
        });
      } else {
        const diagnostic = run.querySelector('.pc-run-diagnostic');
        if (diagnostic) diagnostic.open = false;
        panel.dataset.runInline = 'false';
      }
    });
    // 立即互斥，不等待原生 details 的异步 toggle；保留原生键盘启用和 journal 的 toggle。
    for (const [el, other] of [[settings, run], [run, settings], [help, journal], [journal, help]]) {
      summary(el).addEventListener('click', () => { if (!el.open) closeOne(other); });
    }
    for (const el of [help, journal]) {
      el.addEventListener('toggle', () => { if (el.open) closeOne(el === help ? journal : help); });
    }
    for (const [id, el] of [['pc-road-settings-close', settings], ['pc-road-run-close', run]]) {
      const button = doc.getElementById(id);
      if (button) button.onclick = () => closeOne(el, true);
      // 仅关闭点在背景遮罩，正文内部点击不触发。
      el.addEventListener('click', e => { if (e.target === el && el.open) closeOne(el, true); });
    }
    if (root.ResizeObserver && runBody) new root.ResizeObserver(measure).observe(runBody);
    function escape() {
      if (settings.open) {
        const sub = [help, journal].find(el => el.open);
        if (sub) closeOne(sub, true); else closeOne(settings, true);
        return true;
      }
      if (run.open && !run.hidden) {
        const diagnostic = run.querySelector('.pc-run-diagnostic');
        if (diagnostic?.open) closeOne(diagnostic, true); else closeOne(run, true);
        return true;
      }
      return false;
    }
    function containFocus(event) {
      if (event.key !== 'Tab') return;
      const el = settings.open ? settings : run.open && !run.hidden ? run : null;
      if (!el || !el.contains(doc.activeElement)) return;
      const card = el.querySelector(el === settings ? '.pc-settings-body' : '.pc-run-info');
      const items = [...card.querySelectorAll('button, input, select, summary')].filter(node =>
        !node.disabled && node.getClientRects().length && !node.closest('[hidden]'));
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1], active = doc.activeElement;
      if (event.shiftKey ? active === first || !card.contains(active) : active === last || !card.contains(active)) {
        event.preventDefault?.(); (event.shiftKey ? last : first).focus?.();
      }
    }
    return { closeAll, escape, measure, containFocus };
  }
  function bind(host) {
    const doc = root.document, launcher = doc.getElementById('pc-launcher'), panel = doc.getElementById('pc-panel');
    const close = doc.getElementById('pc-close'), storage = root.chrome?.storage?.local;
    const roadPanels = bindRoadPanels(doc, panel);
    const roadTop = doc.getElementById('pc-road-top'), body = doc.getElementById('pc-body');
    if (roadTop && body) roadTop.onclick = () => { body.scrollTop = 0; };
    const move = doc.getElementById('pc-panel-move'), scale = doc.getElementById('pc-panel-scale');
    const value = doc.getElementById('pc-scale-value');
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
        const scroll = doc.getElementById('pc-offline-guide-scroll'), card = guide.querySelector?.('.pc-guide-card');
        if (scroll) scroll.scrollTop = 0;
        if (card) card.scrollTop = 0;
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
    let anchor = null, zoom = 1, actualZoom = 1, gesture = null, edited = false;
    function placePanel() {
      if (panel.hidden) return;
      const v = root.PCG_HUD_VIEWPORT.read(), a = rect(host);
      actualZoom = clamp(zoom, 0.6, Math.min(1.5, Math.max(1, (v.width - 24) / 560)));
      const fit = Math.floor((v.height - 24) / Math.max(1, actualZoom));
      panel.style.setProperty?.('--pc-fit-height', fit + 'px');
      panel.style.transform = actualZoom === 1 ? '' : 'scale(' + actualZoom + ')';
      panel.dataset.compact = String(fit < 700);
      panel.dataset.roadPanelsInline = String(fit < 520);
      roadPanels.measure();
      const b = rect(panel);
      const x = anchor ? v.left + anchor.right * v.width - b.width
        : position.edge === 'right' ? a.left - b.width - 12 : a.left + a.width + 12;
      const y = anchor ? v.top + anchor.top * v.height : a.top - 56;
      panel.style.left = clamp(x, v.left + 12, v.right - b.width - 12) + 'px';
      panel.style.top = clamp(y, v.top + 12, v.bottom - b.height - 12) + 'px';
      if (value) value.textContent = Math.round(actualZoom * 100) + '%';
    }
    function savePanel() {
      edited = true;
      try { storage?.set?.({ [PANEL_KEY]: { anchor, zoom } })?.catch?.(() => {}); } catch {}
    }
    function start(control, e) {
      const b = rect(panel);
      return { control, id: e.pointerId, x: e.clientX, y: e.clientY, right: b.left + b.width,
        top: b.top, width: b.width, height: b.height, initial: actualZoom, anchor, zoom };
    }
    function adjust(g, dx, dy, step) {
      const v = root.PCG_HUD_VIEWPORT.read();
      if (g.control === scale) {
        // 按左下角的对角线位移缩放，右上角保持不动。
        const delta = step ?? g.initial * (dy * g.height - dx * g.width) / (g.width ** 2 + g.height ** 2);
        zoom = clamp(Math.round((g.initial + delta) * 100) / 100, 0.6, 1.5);
        dx = dy = 0;
      }
      anchor = { right: (g.right + dx - v.left) / v.width, top: (g.top + dy - v.top) / v.height };
      placePanel();
      const b = rect(panel);
      anchor = { right: (b.left + b.width - v.left) / v.width, top: (b.top - v.top) / v.height };
      zoom = actualZoom;
    }
    function endGesture(cancel) {
      if (!gesture) return;
      const g = gesture;
      gesture = null;
      if (value) value.hidden = true;
      if (cancel) { anchor = g.anchor; zoom = g.zoom; placePanel(); }
      else if (g.changed) savePanel();
    }
    for (const control of [move, scale].filter(Boolean)) {
      control.onpointerdown = e => {
        if (e.button !== 0 || gesture || drag || panel.hidden) return;
        gesture = start(control, e);
        control.setPointerCapture?.(e.pointerId);
        if (control === scale && value) value.hidden = false;
      };
      control.onpointermove = e => {
        if (!gesture || e.pointerId !== gesture.id) return;
        const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
        if (!gesture.changed && Math.hypot(dx, dy) < 3) return;
        gesture.changed = true;
        adjust(gesture, dx, dy);
      };
      control.onpointerup = e => { if (gesture?.id === e.pointerId) endGesture(false); };
      control.onpointercancel = control.onlostpointercapture = e => { if (gesture?.id === e.pointerId) endGesture(true); };
      control.ondblclick = () => {
        if (control === move) anchor = null;
        else zoom = 1;
        placePanel(); savePanel();
      };
      control.onkeydown = e => {
        const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!dir && e.key !== 'Home') return;
        e.preventDefault(); e.stopPropagation();
        if (!dir) { control.ondblclick(); return; }
        const [x, y] = dir;
        adjust(start(control, e), x * 12, y * 12, (x - y) * 0.05);
        savePanel();
      };
    }
    function place() {
      const v = root.PCG_HUD_VIEWPORT.read();
      host.style.left = (position.edge === 'right' ? Math.max(v.left + 8, v.right - 64) : v.left + 8) + 'px';
      host.style.top = clamp(v.top + position.y * v.height, v.top + 8, v.bottom - 64) + 'px';
      placePanel();
    }
    function toggle(open) {
      if (!open) { endGesture(true); closeGuide(false); roadPanels.closeAll(); }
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
      if (gesture || (e.button != null && e.button !== 0)) return;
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
      if (!host.querySelector?.('#pc-release:not([hidden])')) roadPanels.containFocus(e);
      if (e.key === 'Escape' && !host.querySelector?.('#pc-release:not([hidden])')) {
        if (roadPanels.escape()) { e.preventDefault?.(); e.stopImmediatePropagation?.(); return; }
        toggle(false);
      }
    });
    doc.addEventListener?.('pointerdown', e => { if (!locked && !panel.hidden && !host.contains?.(e.target)) toggle(false); });
    if (root.ResizeObserver) new root.ResizeObserver(placePanel).observe(panel);
    panel.hidden = true; setLocked(true); place();
    Promise.resolve().then(() => storage?.get?.([STORAGE_KEY, LOCK_KEY, PANEL_KEY])).then(data => {
      if (!lockChanged && typeof data?.[LOCK_KEY] === 'boolean') setLocked(data[LOCK_KEY]);
      const layout = data?.[PANEL_KEY];
      if (!edited && !gesture && Number.isFinite(layout?.zoom)) {
        zoom = clamp(layout.zoom, 0.6, 1.5);
        const p = layout.anchor;
        if (Number.isFinite(p?.right) && Number.isFinite(p?.top)) anchor = { right: clamp(p.right, 0, 1), top: clamp(p.top, 0, 1) };
        placePanel();
      }
      const saved = data?.[STORAGE_KEY];
      if (moved || !saved || !['left', 'right'].includes(saved.edge) || !Number.isFinite(saved.y)) return;
      position = { edge: saved.edge, y: clamp(saved.y, 0, 1) }; place();
    }).catch(() => {});
    return { placePanel, toggle, closeRoadPanels: roadPanels.closeAll, get locked() { return locked; } };
  }
  root.PCG_HUD_SHELL = { bind, bindRoadPanels, STORAGE_KEY, LOCK_KEY, PANEL_KEY };
})(typeof window !== 'undefined' ? window : globalThis);
