// 神兽配队应用：把 WASM 推荐队伍写进游戏编队窗（移植自好女孩 zaPlaceTeam 流程）。
// 只点击游戏原生编队窗按钮，不写存档、不调游戏接口。
(function (root) {
  'use strict';
  if (root.__PCG_LEGEND_TEAM__) return;
  root.__PCG_LEGEND_TEAM__ = true;

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function visible(el) {
    if (!el || !el.isConnected) return false;
    if (el.closest('[inert]')) return false;
    const r = el.getBoundingClientRect?.();
    if (!r || r.width < 3 || r.height < 3) return false;
    const s = root.getComputedStyle?.(el);
    return !s || (s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0');
  }

  function pointer(el, type, x, y) {
    try { el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerdown' ? 1 : 0 })); } catch {}
  }
  function mouse(el, type, x, y, buttons) {
    try { el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, view: root, clientX: x, clientY: y, button: 0, buttons: buttons || 0 })); } catch {}
  }
  async function click(el, opts = {}) {
    if (!el || !el.isConnected) return false;
    try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch {}
    await sleep(60);
    const r = el.getBoundingClientRect();
    let x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (opts.point === 'left') { x = r.left + Math.min(48, Math.max(12, r.width * 0.22)); y = r.top + r.height / 2; }
    for (let i = 0; i < 2; i++) {
      mouse(el, 'mousemove', x + (Math.random() * 6 - 3), y + (Math.random() * 6 - 3), 0);
      pointer(el, 'pointermove', x, y);
      await sleep(40);
    }
    await sleep(opts.slow ? 140 : 70);
    pointer(el, 'pointerdown', x, y);
    mouse(el, 'mousedown', x, y, 1);
    await sleep(60);
    pointer(el, 'pointerup', x, y);
    mouse(el, 'mouseup', x, y, 0);
    mouse(el, 'click', x, y, 0);
    await sleep(130);
    return true;
  }

  async function waitFor(fn, ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = fn();
      if (v) return v;
      await sleep(150);
    }
    return fn();
  }

  const rowOf = id => root.document.querySelector('#map-root [data-ch="Z' + id + '"]');
  const regionCards = () => [...root.document.querySelectorAll('#map-root .rg.open[data-rg]')].filter(visible);

  async function scrollSweep(find) {
    const boxes = [root.document.scrollingElement, ...root.document.querySelectorAll('.mp-list,.mp-body,.pg-info,.pg-body,.pg-regions')].filter(Boolean);
    for (const b of boxes) { try { b.scrollTop = 0; } catch {} }
    for (let i = 0; i < 14; i++) {
      const hit = find(); if (hit) return hit;
      for (const b of boxes) { try { b.scrollTop += 320; } catch {} }
      await sleep(140);
    }
    return find();
  }

  async function navToMap() {
    if (root.document.querySelector('#screen-map.active')) return true;
    let tab = null;
    const btns = [...root.document.querySelectorAll('button[data-screen="map"]')];
    for (const b of btns) { if (visible(b)) { tab = b; break; } }
    if (!tab) {
      const groups = [];
      for (const b of btns) { const g = b.closest('.nav-grp'); if (g && !groups.includes(g)) groups.push(g); }
      for (const g of groups) {
        const head = g.querySelector('.nav-grp-h');
        if (!head || !visible(head)) continue;
        await click(head, { slow: true }); await sleep(200);
        for (const b of btns) { if (visible(b)) { tab = b; break; } }
        if (tab) break;
      }
    }
    if (!tab) return false;
    await click(tab, { slow: true });
    await sleep(320);
    return !!(await waitFor(() => root.document.querySelector('#screen-map.active'), 4000));
  }

  async function ensureZoneRow(id) {
    let row = rowOf(id); if (!visible(row)) row = null;
    if (!row) {
      if (!(await navToMap())) return null;
      row = await waitFor(() => { const n = rowOf(id); return visible(n) ? n : null; }, 3000);
      if (!row) {
        const keys = regionCards().map(r => r.getAttribute('data-rg'));
        for (const key of keys) {
          const rg = root.document.querySelector('#map-root .rg.open[data-rg="' + key + '"]');
          if (!rg || !visible(rg)) continue;
          await click(rg, { slow: true }); await sleep(200);
          row = await waitFor(() => { const n = rowOf(id); return visible(n) ? n : null; }, 1400);
          if (row) break;
        }
      }
    }
    if (!row) row = await scrollSweep(() => { const n = rowOf(id); return visible(n) ? n : null; });
    if (!row) return null;
    if (!row.classList.contains('sel')) { await click(row, { slow: true, point: 'left' }); await sleep(180); }
    return row;
  }

  async function openEditor(zoneId, opts) {
    const row = await ensureZoneRow(zoneId);
    if (!row) return false;
    const view = root.document.querySelector('#map-root [data-lz-view="zone"]');
    if (view && !view.classList.contains('on') && visible(view)) { await click(view); await sleep(300); }
    const tierSel = opts?.chroma ? '[data-lz-chroma="1"]' : ':not([data-lz-tier])';
    const btnSel = 'button.lz-mons[data-lz-team="' + zoneId + '"]' + tierSel;
    let opener = await waitFor(() => { const b = root.document.querySelector(btnSel); return visible(b) ? b : null; }, 3000);
    if (!opener) {
      await click(row, { slow: true, point: 'left' }); await sleep(400);
      opener = await waitFor(() => { const b = root.document.querySelector(btnSel); return visible(b) ? b : null; }, 3000);
    }
    if (!opener) return false;
    await click(opener);
    return !!(await waitFor(() => root.document.querySelector('#evt-pick.open'), 3000));
  }

  function teamState() {
    const filled = [...root.document.querySelectorAll('#evt-team .slot.filled')];
    const uids = filled.map(s => s.getAttribute('data-uid')).filter(Boolean);
    return { uids, count: uids.length };
  }
  function slotCount() { return teamState().count; }
  function setSearch(value) {
    const inp = root.document.querySelector('#evt-pick #evt-search, #evt-search');
    if (!inp) return false;
    try {
      const desc = Object.getOwnPropertyDescriptor(root.HTMLInputElement.prototype, 'value');
      if (desc && desc.set) desc.set.call(inp, value); else inp.value = value;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    } catch { inp.value = value; }
    return true;
  }
  function pcCells() {
    return [...root.document.querySelectorAll('#evt-pc .pc-cell')].filter(c => { const r = c.getBoundingClientRect(); return r && r.width > 0; });
  }
  async function searchCell(name, dexNum, uid, timeout) {
    const tries = [];
    if (name) tries.push(String(name));
    if (dexNum != null && String(dexNum) !== '' && !tries.includes(String(dexNum))) tries.push(String(dexNum));
    for (const t of tries) {
      if (!setSearch(t)) return null;
      const hit = await waitFor(() => {
        const list = pcCells();
        if (!list.length) return null;
        if (uid != null) {
          const mine = list.filter(c => c.getAttribute('data-uid') === String(uid));
          if (mine.length) return mine[0];
        }
        return list[0];
      }, timeout || 3000);
      if (hit) return hit;
    }
    setSearch('');
    return null;
  }

  async function placeTeam(teamNames, wantUids) {
    const want = (wantUids || []).filter(Boolean).slice(0, 6);
    if (!want.length) return { ok: false, final: [], missing: [] };
    const metaOf = uid => { for (const m of (teamNames || [])) if (String(m.uid) === String(uid)) return m; return {}; };
    const st0 = teamState();
    if (st0.uids.length === want.length && want.every((u, i) => String(st0.uids[i]) === String(u))) {
      return { ok: true, final: st0.uids.slice(), missing: [] };
    }
    for (let g = 0; g < 8 && slotCount() > 0; g++) {
      const slot = root.document.querySelector('#evt-team .slot.filled');
      if (!slot) break;
      await click(slot); await sleep(120);
    }
    const missing = [];
    for (let i = 0; i < want.length; i++) {
      const m = metaOf(want[i]);
      const dex = m.id != null ? (Number(m.id) >= 10000 ? Math.floor(Number(m.id) / 100) : Number(m.id)) : null;
      const cell = await searchCell(m.name, dex, want[i], 2500);
      if (!cell) { missing.push(m.name || want[i]); continue; }
      const before = slotCount();
      await click(cell);
      const added = await waitFor(() => slotCount() > before, 1500);
      if (!added) missing.push(m.name || want[i]);
      await sleep(120);
    }
    setSearch('');
    const fin = teamState();
    return { ok: fin.count === want.length && missing.length === 0, final: fin.uids.slice(), missing };
  }

  async function closePicker() {
    const pick = root.document.querySelector('#evt-pick.open');
    if (!pick) return true;
    const x = pick.querySelector('[data-evt-close], [data-close], .evt-close');
    if (x) await click(x);
    await waitFor(() => !root.document.querySelector('#evt-pick.open'), 2000);
    await sleep(200);
    return !root.document.querySelector('#evt-pick.open');
  }

  // 配队并出发：teamNames=[{uid,name,id}]，wantUids=[uid]，zoneId 神兽区域 id
  async function applyAndEnter(zoneId, teamNames, wantUids, opts) {
    if (!(await openEditor(zoneId, opts))) return { ok: false, reason: '打不开编队窗' };
    const placed = await placeTeam(teamNames, wantUids);
    if (!placed.ok) {
      await closePicker();
      return { ok: false, reason: '配队不全：' + (placed.missing.join('、') || '未知') };
    }
    await closePicker();
    await sleep(300);
    // 点出发按钮
    const go = await waitFor(() => {
      const b = root.document.querySelector('#map-root .mp-go[data-zone="' + zoneId + '"]:not([disabled])');
      return visible(b) ? b : null;
    }, 2500);
    if (!go) return { ok: false, reason: '找不到出发按钮' };
    await click(go, { slow: true });
    await sleep(600);
    const s = JSON.parse(root.localStorage.getItem('gachamon-save-v1') || 'null');
    const inZone = s && s.adv && s.adv.zone && Number(s.adv.zone.id) === Number(zoneId);
    return { ok: inZone, reason: inZone ? '' : '未确认进入捕获战' };
  }

  root.PCG_LEGEND_TEAM_API = { applyAndEnter, placeTeam, openEditor, closePicker, get teamState() { return teamState(); } };
})(typeof window !== 'undefined' ? window : globalThis);
