// 神兽配队应用：把 WASM 推荐队伍写进游戏编队窗（移植自原 zaPlaceTeam 流程）。
// 只点击游戏原生编队窗按钮，不写存档、不调游戏接口。
(function (root) {
  'use strict';
  if (root.__PCG_LEGEND_TEAM__) return;
  root.__PCG_LEGEND_TEAM__ = true;

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const strict = () => root.PCG_PAGE_POLICY?.strict?.() === true;
  const waitPage = () => Object.assign(Error('保持当前页面：神兽出发需要原生地图，请手动处理或切换兼容模式'), {code:'PAGE_WAIT'});
  function assertPage(){if(strict()) throw waitPage();}
  function conflict() {
    return [...root.document.querySelectorAll('.cl-modal')].some(visible) || root.PCG_NATIVE_NAVIGATION?.captureStatus?.()?.lost === true;
  }
  function assertNoConflict() {
    assertPage();
    if (conflict()) throw Error('存档冲突，已暂停原生编队操作，请手动处理');
  }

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
    assertNoConflict();
    if (!el || !el.isConnected||opts.valid?.()===false) return false;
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
    assertNoConflict();
    if (!visible(el)||opts.valid?.()===false) return false;
    pointer(el, 'pointerdown', x, y);
    mouse(el, 'mousedown', x, y, 1);
    await sleep(60);
    assertNoConflict();if(opts.valid?.()===false||!visible(el))return false;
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
    assertPage();
    const boxes = [root.document.scrollingElement, ...root.document.querySelectorAll('.mp-list,.mp-body,.pg-info,.pg-body,.pg-regions')].filter(Boolean);
    for (const b of boxes) { try { b.scrollTop = 0; } catch {} }
    for (let i = 0; i < 14; i++) {
      const hit = find(); if (hit) return hit;
      assertPage();
      for (const b of boxes) { try { b.scrollTop += 320; } catch {} }
      await sleep(140);
    }
    return find();
  }

  async function navTo(screen) {
    const active = '#screen-' + screen + '.active';
    if (root.document.querySelector(active)) return true;
    let tab = null;
    const btns = [...root.document.querySelectorAll('button[data-screen="' + screen + '"]')];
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
    return !!(await waitFor(() => root.document.querySelector(active), 4000));
  }

  async function ensureZoneRow(id) {
    let row = rowOf(id); if (!visible(row)) row = null;
    if (!row) {
      if (!(await navTo('map'))) return null;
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
    if (opts?.megaZone) {
      if (!await navTo('raid')) return false;
      const selector = '[data-mr-team="' + zoneId + '"][data-mr-tier="' + (opts.chroma ? 6 : 7) + '"]';
      const opener = () => [...root.document.querySelectorAll(selector)].find(visible);
      if (!opener()) {
        const drawer = [...root.document.querySelectorAll('[data-raid-drawer="mega"]')].find(visible);
        if (drawer) await click(drawer);
        const raid = await waitFor(() => root.document.querySelector('[data-mr-view="raid"]'), 1200);
        if (visible(raid) && !raid.classList.contains('on')) await click(raid);
      }
      const button = await waitFor(opener, 2500);
      if (!button || !await click(button)) return false;
      return !!(await waitFor(() => root.document.querySelector('#evt-pick.open'), 3000));
    }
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
  function setSearch(value, selector = '#evt-pick #evt-search, #evt-search') {
    assertNoConflict();
    const inp = root.document.querySelector(selector);
    if (!inp) return false;
    try {
      const desc = Object.getOwnPropertyDescriptor(root.HTMLInputElement.prototype, 'value');
      if (desc && desc.set) desc.set.call(inp, value); else inp.value = value;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    } catch { inp.value = value; }
    return true;
  }
  async function selectSource(borrowed) {
    const tab = root.document.querySelector('#evt-seg [data-tab="' + (borrowed ? 'lend' : 'pc') + '"]');
    if (!visible(tab)) return !borrowed;
    if (!tab.classList.contains('on')) await click(tab);
    return true;
  }
  async function searchCell(mon) {
    const selector = (mon.borrowed ? '#evt-lend' : '#evt-pc') + ' .pc-cell';
    const find = () => [...root.document.querySelectorAll(selector)].find(cell =>
      cell.getAttribute('data-uid') === String(mon.uid) && !cell.classList.contains('evt-lock') && visible(cell));
    setSearch('');
    if (!await selectSource(mon.borrowed)) return null;
    if (mon.borrowed) return waitFor(find, 1200);
    const hit = find();
    if (hit) return hit;
    for (const query of [mon.name, String(mon.id)]) {
      if (!query || !setSearch(query)) continue;
      const cell = await waitFor(find, 800);
      if (cell) return cell;
    }
    return null;
  }

  async function placeTeam(teamNames, wantUids, valid = () => true) {
    const want = wantUids.map(String);
    const matches = uids => want.length === uids.length && want.every((uid, i) => uid === uids[i]);
    const failed = reason => ({ ok: false, reason, final: teamState().uids });
    if (!want.length || want.length > 6 || new Set(want).size !== want.length ||
        teamNames.filter(t => t.borrowed).length > 1 || teamNames.length !== want.length ||
        teamNames.some((m, i) => String(m.uid) !== want[i] || !!m.borrowed !== want[i].startsWith('f:'))) {
      return failed('推荐队伍身份不匹配');
    }
    const current = teamState().uids;
    if (matches(current)) return { ok: true, final: current };
    const friend = teamNames.find(m => m.borrowed);
    if (friend && !current.includes(String(friend.uid)) && !await searchCell(friend)) return failed('好友助战已不可用');
    // 保留已匹配的前缀，只通过原生槽位调整其余队员。
    let keep = 0;
    while (keep < current.length && current[keep] === want[keep]) keep++;
    for (let n = current.length; n > keep; n--) {
      const slots = root.document.querySelectorAll('#evt-team .slot.filled');
      if (!valid() || slots.length !== n || !visible(slots[n - 1])) return failed('编队状态已变化');
      if(!await click(slots[n - 1],{valid}))return failed('编队授权已变化');
      if (slotCount() !== n - 1) return failed('无法调整队伍');
    }
    for (let i = keep; i < want.length; i++) {
      if (!valid()) return failed('扫荡已停止或页面已变化');
      const cell = await searchCell(teamNames[i]);
      if (!cell || !valid()) return failed('找不到可上阵的' + teamNames[i].name);
      if(!await click(cell,{valid}))return failed('编队授权已变化');
      if (!await waitFor(() => teamState().uids[i] === want[i], 1200)) return failed('上阵身份核对失败');
    }
    setSearch('');
    const final = teamState().uids;
    return matches(final) ? { ok: true, final } : failed('实际阵容与推荐队伍不一致');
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

  // 通过自有精灵详情的招式按钮切换，逐次比对落盘结果。恢复时仅撤销本轮新增的禁招。
  async function syncMoves(changes, restore, valid) {
    const find = selector => root.document.querySelector(selector);
    const read = entry => {
      if (!valid()) throw Error('账号或操作状态变化，暂缓调整招式');
      const mon = root.PCG_SAVE.read(true)?.mons?.find(m => m.uid === entry.uid);
      if (!mon || mon.id !== entry.id || mon.lent || String(mon.uid).startsWith('f:')) throw Error('禁招队员身份变化');
      return mon.ban || [];
    };
    const pending = changes.filter(entry => entry.keys.some(key => read(entry).includes(key) === restore));
    if (!pending.length) return;
    if (find('#modal-root.open, .mvd-root:not(.out), #evt-pick.open') || !await navTo('team')) throw Error('无法进入队伍页调整招式');
    const search = find('#pc-search');
    const previous = search?.value || '';
    try {
      for (const entry of pending) {
        const cell = () => [...root.document.querySelectorAll('#team-slots .slot.filled, #team-mini .slot.filled, #pc-grid .pc-cell')]
          .find(el => visible(el) && el.getAttribute('data-uid') === String(entry.uid));
        if (!cell()) setSearch(entry.name, '#pc-search');
        const tile = await waitFor(cell, 1200);
        if (!tile || !valid() || find('#modal-root.open')) throw Error('未找到禁招队员 ' + entry.name);
        assertNoConflict();
        tile.click();
        const moves = await waitFor(() => find('#modal-root.open .dc-move.tap'), 1200);
        if (!moves) throw Error('无法查看 ' + entry.name + ' 的招式');
        const detail = moves.closest('.modal');
        let drawer;
        try {
          assertNoConflict();
          if (!valid()) throw Error('账号或操作状态变化，暂缓调整招式');
          moves.click();
          drawer = await waitFor(() => find('.mvd-root:not(.out) .mvd.own'), 900);
          if (!drawer) throw Error('招式面板未就绪');
          for (const key of entry.keys) {
            const before = read(entry);
            if (before.includes(key) !== restore) continue;
            const row = [...drawer.querySelectorAll('.mvd-row.done.fx')].find(r => r.dataset.k === key);
            if (!row || row.classList.contains('ban') !== restore) throw Error('变化技状态不一致');
            assertNoConflict();
            row.querySelector('.mvd-mv').click();
            if (!await waitFor(() => read(entry).includes(key) !== restore, 1400)) throw Error('未确认招式变更');
          }
        } finally {
          if (!strict() && valid() && !conflict()) {
            drawer?.querySelector('.dc-x')?.click();
            detail?.querySelector('.dc-x')?.click();
          }
          await sleep(240);
        }
      }
    } finally {
      if (!strict() && valid() && !conflict() && search && search.value !== previous) setSearch(previous, '#pc-search');
    }
  }

  // 配队并出发：teamNames=[{uid,name,id}]，wantUids=[uid]，zoneId 神兽区域 id
  async function applyAndEnter(zoneId, teamNames, wantUids, opts) {
    const valid = opts?.valid || (() => true);
    if (!valid()) return { ok: false, reason: '扫荡已停止或页面已变化' };
    assertPage();
    // 仅普通捕获场：保存队伍完全相同，才尝试原生直达，未调用时才允许既有界面路径。
    const exact = snapshot => {
      const saved = snapshot?.eventTeams?.['zone:' + zoneId];
      if (!Array.isArray(saved) || !wantUids.length || wantUids.length > 6 ||
          new Set(wantUids).size !== wantUids.length || saved.length !== wantUids.length ||
          teamNames.length !== wantUids.length) return false;
      return teamNames.every((m,i) => {
        if (!m || m.uid !== wantUids[i] || saved[i] !== m.uid || m.borrowed ||
            String(m.uid).startsWith('f:') || !Array.isArray(m.ban) || !Number.isInteger(m.level)) return false;
        const members = snapshot.mons?.filter(x => x?.uid === m.uid);
        const mon = members?.length === 1 && members[0];
        return mon && !mon.lent && mon.id === m.id && mon.level === m.level &&
          (mon.rank || 0) === m.rank && !!mon.shiny === m.shiny &&
          JSON.stringify(mon.ban || []) === JSON.stringify(m.ban);
      });
    };
    const matching = !opts?.chroma && !opts?.megaZone && exact(root.PCG_SAVE.read(true));
    const direct = matching &&
      !!root.document.querySelector('#screen-map.active') &&
      [...root.document.querySelectorAll('#map-root .mp-go[data-zone="' + zoneId + '"]:not([data-tier]):not([disabled])')].some(visible);
    if(matching&&!direct&&typeof root.PCG_NATIVE_NAVIGATION?.legendDepart==='function'){
      const r=root.PCG_NATIVE_NAVIGATION.legendDepart(zoneId,opts?.foe||zoneId,teamNames,valid);
      if(r?.called===true){if(r.ok)return {ok:true,native:true};throw Error(r.reason||'原生出发结果待核实，暂停扫荡以免重复进入');}
      if(r?.wait===true)return {ok:false,waiting:true,reason:r.reason};
    }
    if (!direct) {
      if (!(await openEditor(zoneId, opts))) return { ok: false, reason: '打不开编队窗' };
      const placed = await placeTeam(teamNames, wantUids, valid);
      if (!await closePicker()) return { ok: false, reason: '编队窗未关闭' };
      if (!placed.ok) return placed;
      await sleep(300);
    }
    // 点出发按钮
    const selector = opts?.megaZone
      ? '.mp-go[data-mr-go="' + zoneId + '"][data-mr-tier="' + (opts.chroma ? 6 : 7) + '"]'
      : '#map-root .mp-go[data-zone="' + zoneId + '"]' + (opts?.chroma ? '[data-tier="6"]' : ':not([data-tier])');
    const ready = () => {
      const snapshot = root.PCG_SAVE.read(true);
      const team = snapshot?.eventTeams?.['zone:' + zoneId];
      return Array.isArray(team) && team.length === wantUids.length && team.every((uid, i) => uid === wantUids[i]) && snapshot;
    };
    const saved = await waitFor(ready, 2200);
    const loan = teamNames.find(m => m.borrowed);
    if (!valid() || !saved) return { ok: false, reason: '编队尚未保存或已变化' };
    // 模拟存档会优先命中同 UID 队员，借用副本和来源必须一致。
    const loanMatches = snapshot => {
      if (!loan) return true;
      const copy = snapshot?.fl?.copies?.[loan.uid];
      const same = m => m?.uid === loan.uid && m.id === loan.id && m.lent?.from && m.lent.u &&
        'f:' + m.lent.from + ':' + m.lent.u === loan.uid;
      return same(copy) && Array.isArray(snapshot.mons) && !snapshot.mons.some(m => m?.uid === loan.uid);
    };
    if (!loanMatches(saved)) return { ok: false, reason: '助战副本未保存或身份冲突，无法离线使用' };
    for (const member of teamNames) {
      const mon = member.borrowed ? saved.fl.copies[member.uid] : saved.mons.find(m => m.uid === member.uid);
      if (!mon || mon.id !== member.id || (member.level != null && (mon.level !== member.level ||
          (mon.rank || 0) !== member.rank || !!mon.shiny !== member.shiny ||
          JSON.stringify(mon.ban || []) !== JSON.stringify(member.ban)))) {
        return { ok: false, reason: '出发前队员或招式已变化' };
      }
    }
    // 关窗后游戏会重绘按钮；只在尚未点击时重新定位，出发后只观察落盘。
    const go = await waitFor(() => [...root.document.querySelectorAll(selector + ':not([disabled])')].find(visible), 2500);
    if (!go) return { ok: false, reason: '找不到对应捕获阶段的出发按钮' };
    const finalSave = ready();
    if (!valid() || !finalSave || !loanMatches(finalSave) || (direct && !exact(finalSave)) || !visible(go) || go.disabled) return { ok: false, reason: '扫荡已停止或出发条件已变化' };
    assertNoConflict();
    go.click();
    const zone = await waitFor(() => {
      const receipt = root.PCG_SAVE.read(true);
      const z = receipt?.adv?.zone;
      if (+z?.id !== +zoneId || +(z.foe || z.id) !== +(opts?.foe || zoneId)) return null;
      const capture = opts?.chroma ? +z.chroma === 2 : opts?.megaZone ? z.mcap : !z.elite && !z.chroma && !z.riddle;
      return capture && (!direct || exact(receipt)) && z;
    }, 3500);
    if (!zone) throw Error('已点击出发，未确认对应形态和捕获阶段，暂停扫荡以免重复进图');
    return { ok: true };
  }

  root.PCG_LEGEND_TEAM_API = { applyAndEnter, placeTeam, syncMoves, openEditor, closePicker, get teamState() { return teamState(); } };
})(typeof window !== 'undefined' ? window : globalThis);
