// 只给原生报价条追加火箭队说明，不点击或替换游戏已有节点。
(function (root) {
  'use strict';
  const own = '.pcg-trade-notice, .pcg-trade-history';
  function remember(recent, event, now) {
    if (!event?.id) return;
    const id = String(event.id);
    recent.delete(id);
    // 已退回/撤回不是仍待关注的交换记录；仅保留原有短暂浮层提示。
    if (event.outcome !== 'restored') recent.set(id, { ...event, at: now });
  }
  function create() {
    const doc = root.document;
    let screen = null, observer = null, scheduled = false, scope = '', rows = new Map(), legacyId = '';
    const recent = new Map();
    const text = (element, value) => { if (element.textContent !== value) element.textContent = value; };
    function fill(element, message) {
      element.dataset.result = message.kind;
      if (!element.firstElementChild) {
        element.append(doc.createElement('strong'), doc.createElement('span'));
        element.setAttribute('role', 'note');
      }
      text(element.firstElementChild, message.title);
      text(element.lastElementChild, message.detail || '');
    }
    function schedule() {
      if (scheduled) return;
      scheduled = true;
      const run = () => { scheduled = false; render(); };
      if (root.requestAnimationFrame) root.requestAnimationFrame(run);
      else Promise.resolve().then(run);
    }
    function attach() {
      const next = doc?.getElementById?.('screen-trade');
      if (screen === next) return;
      observer?.disconnect();
      screen = next;
      if (screen && root.MutationObserver) {
        observer = new root.MutationObserver(records => {
          if (records.some(record => !record.target.closest?.(own))) schedule();
        });
        observer.observe(screen, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-wd', 'id'] });
      }
    }
    function render() {
      attach();
      if (!screen?.querySelectorAll) return;
      const live = new Set(), targets = new Map();
      // data-wd 精确对应挂单 ID；旧单槽仅允许绑定 save.tradeOut，不能按卡片顺序猜测。
      for (const button of screen.querySelectorAll('.ot-link [data-wd], .ot-link #ot-withdraw')) {
        const id = button.id === 'ot-withdraw' ? legacyId : String(button.dataset.wd || '');
        const card = button.closest('.ot-link');
        if (!card || !rows.has(id)) continue;
        if (!targets.has(card)) targets.set(card, []);
        targets.get(card).push(id);
      }
      for (const [card, ids] of targets) {
        // 同一卡片存在多个身份标记时不贴错报价。
        if (new Set(ids).size !== 1) continue;
        const id = ids[0];
        let note = card.nextElementSibling;
        // 原生 mini 卡在窄屏使用 nowrap；独立相邻节点保证说明始终位于整条报价下方。
        if (!note?.classList.contains('pcg-trade-notice')) {
          note = doc.createElement('div'); note.className = 'pcg-trade-notice'; card.after(note);
        }
        note.dataset.offer = id;
        fill(note, root.PCG_TRADE_UI.notice(rows.get(id)));
        live.add(note);
      }
      for (const node of screen.querySelectorAll('.pcg-trade-notice')) {
        if (!live.has(node) && !node.closest('.pcg-trade-history')) node.remove();
      }
      const box = screen.querySelector('.ot-linkbox');
      let history = screen.querySelector('.pcg-trade-history');
      if (!box || !recent.size) { history?.remove(); return; }
      if (!history) {
        history = doc.createElement('section'); history.className = 'pcg-trade-history';
        history.setAttribute('aria-label', '火箭队最近交换结果');
        box.after(history);
      } else if (box.nextElementSibling !== history) box.after(history);
      const used = new Set();
      let index = 0;
      for (const [id, item] of [...recent].reverse()) {
        let node = Array.from(history.children).find(child => child.dataset.offer === id);
        if (!node) { node = doc.createElement('div'); node.className = 'pcg-trade-notice'; node.dataset.offer = id; history.append(node); }
        fill(node, root.PCG_TRADE_UI.outcomeNotice(item));
        if (history.children[index] !== node) history.insertBefore(node, history.children[index] || null);
        index++;
        used.add(node); live.add(node);
      }
      for (const node of Array.from(history.children)) if (!used.has(node)) node.remove();
    }
    function update(save, events = [], now = Date.now()) {
      const nextScope = root.PCG_BERRIES.scope(save);
      if (scope !== nextScope || !nextScope) { recent.clear(); scope = nextScope; }
      rows = new Map(); legacyId = '';
      if (nextScope) {
        const quotas = root.PCG_TRADES.quota(save, now);
        for (const offer of root.PCG_TRADES.offers(save)) {
          if (!offer.world || !offer.id) continue;
          const id = String(offer.id);
          if (rows.has(id)) { rows.set(id, null); continue; }
          rows.set(id, root.PCG_TRADES.inspectOffer(save, offer, now, quotas));
        }
        for (const [id, row] of rows) if (!row) rows.delete(id);
        if (save.tradeOut?.world && save.tradeOut.id) legacyId = String(save.tradeOut.id);
        for (const event of events) {
          remember(recent, event, now);
        }
      }
      for (const [id, event] of recent) if (now - event.at > 600000) recent.delete(id);
      while (recent.size > 3) recent.delete(recent.keys().next().value);
      render();
    }
    return { update };
  }
  root.PCG_TRADE_PAGE = { create, remember };
})(typeof window !== 'undefined' ? window : globalThis);
