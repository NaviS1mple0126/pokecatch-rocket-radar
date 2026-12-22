// 离线神兽一键扫荡：自动进图到神兽区域 + 触发捕获战，配合自动版 v2 离线抓取。
// 只点击游戏地图原生按钮，不写存档、不调游戏接口。
(function (root) {
  'use strict';
  if (root.__PCG_LEGEND_SWEEP__) return;
  root.__PCG_LEGEND_SWEEP__ = true;

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function visible(el) {
    if (!el || el.hidden || el.isConnected === false) return false;
    if (el.disabled) return false;
    const r = el.getBoundingClientRect?.();
    return !!r && r.width > 0 && r.height > 0;
  }

  async function waitFor(fn, timeout) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const v = fn();
      if (v) return v;
      await sleep(200);
    }
    return null;
  }

  async function click(el, opts = {}) {
    if (!el) return false;
    try {
      if (opts.slow) {
        const r = el.getBoundingClientRect();
        el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
        await sleep(120);
      }
      el.click();
      return true;
    } catch { return false; }
  }

  // 读取存档（只读）
  const readSave = () => { try { const raw = root.localStorage.getItem('gachamon-save-v1'); return root.PCG_SAVE ? root.PCG_SAVE.parse(raw) : JSON.parse(raw); } catch { return null; } };
  // 从存档提取 WASM 引擎需要的宝可梦列表
  const buildMons = save => (save?.mons || []).map(m => ({
    uid: m.uid, id: Number(m.id), level: Number(m.level) || 1, rank: Number(m.rank) || 0,
    shiny: !!m.shiny, taste: m.taste || null
  })).filter(m => Number.isFinite(m.id) && m.id > 0);

  // 进入指定神兽区域（普通神兽捕获战）
  async function enterZone(zoneId) {
    // 1. 切到神兽区域视图
    const view = root.document.querySelector('#map-root [data-lz-view="zone"]');
    if (view && !view.classList.contains('on') && visible(view)) {
      await click(view);
      await sleep(300);
    }
    // 2. 找出发按钮
    let go = await waitFor(() => {
      const b = root.document.querySelector('#map-root .mp-go[data-zone="' + zoneId + '"]:not([disabled])');
      return visible(b) ? b : null;
    }, 2500);
    if (!go) {
      // 点区域行展开详情
      const row = root.document.querySelector('#map-root .mp-row[data-ch="Z' + zoneId + '"]');
      if (row && visible(row)) {
        await click(row);
        await sleep(400);
        go = await waitFor(() => {
          const b = root.document.querySelector('#map-root .mp-go[data-zone="' + zoneId + '"]:not([disabled])');
          return visible(b) ? b : null;
        }, 2500);
      }
    }
    if (!go) return { ok: false, reason: '找不到出发按钮' };
    await click(go, { slow: true });
    await sleep(600);
    // 确认进入捕获战（存档 adv.zone.id 匹配）
    const s = readSave();
    const inZone = s && s.adv && s.adv.zone && Number(s.adv.zone.id) === Number(zoneId);
    return { ok: inZone, reason: inZone ? '' : '未确认进入捕获战' };
  }

  // 扫荡：遍历可抓神兽，逐个进图 + 等离线抓取完成
  let sweeping = false;
  let sweepList = [];
  let sweepIndex = 0;
  let stopRequested = false;

  async function sweep(onProgress, winRate = 75, cutMs = 8 * 60000, isAvailable) {
    if (sweeping) return { ok: false, reason: '扫荡已在进行' };
    if (!sweepList.length) return { ok: false, reason: '请先刷新可抓列表' };
    sweeping = true;
    stopRequested = false;
    try {
      let done = 0, skipped = 0, stopped = false;
      for (let i = 0; i < sweepList.length; i++) {
        if (stopRequested) { stopped = true; break; }
        const item = sweepList[i];
        sweepIndex = i;
        const label = (item.chroma ? '异色' : '') + (item.name || root.PC_DATA?.[item.foe]?.n || ('#' + item.foe));
        const available = async () => {
          const open = typeof isAvailable === 'function' && await isAvailable(item);
          if (!open) onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：当前未开放或捕获阶段已变化' });
          return open;
        };
        if (!await available()) { skipped++; continue; }
        if (stopRequested) { stopped = true; break; }
        console.log('[sweep] 神兽', i, '/', sweepList.length, label);
        // 用 WASM 引擎算 legend_capture 配队胜率（普通+异色都支持）；阈值只用于跳过，阈值0也配队
        if (root.PCG_WASM_ENGINE) {
          onProgress?.({ index: i, total: sweepList.length, label, status: 'WASM 配队模拟中' });
          const save0 = readSave();
          if (stopRequested) { stopped = true; break; }
          if (!save0 || !(save0.mons || []).length) {
            onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：无存档或队伍' });
            skipped++; continue;
          }
          let wr = 0;
          let wasmTeam = null;
          let mons = [];
          try {
            mons = buildMons(save0);
            const boss = item.id + ':' + item.foe;
            console.log('[sweep] WASM run 开始 boss=', boss, 'mons=', mons.length);
            const res = await root.PCG_WASM_ENGINE.call('run', {
              mode: item.chroma ? 'legend_elite' : 'legend_capture', legendEliteTier: 6, boss, mons, runs: 100, bonus: {}
            }, msg => onProgress?.({ index: i, total: sweepList.length, label, status: msg }));
            wr = Math.round((res.winRate || 0) * 100);
            wasmTeam = res.team || null;
            console.log('[sweep] WASM run 返回 winRate=', wr, 'team=', wasmTeam && wasmTeam.length);
          } catch (e) {
            console.error('[sweep] WASM run 报错:', e && e.message, e && e.stack && e.stack.substring(0, 300));
            onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：模拟失败 ' + (e && e.message || e) });
            skipped++; continue;
          }
          if (stopRequested) { stopped = true; break; }
          if (wr < winRate) {
            onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：胜率 ' + wr + '% 低于阈值 ' + winRate + '%' });
            skipped++; continue;
          }
          if (!await available()) { skipped++; continue; }
          if (stopRequested) { stopped = true; break; }
          // 配队 + 进图：把 WASM 推荐队伍映射到存档真实 uid，写进游戏编队窗
          onProgress?.({ index: i, total: sweepList.length, label, status: '胜率 ' + wr + '%，配队进图中' });
          console.log('[sweep] 开始配队进图');
          if (item.chroma && wasmTeam && wasmTeam.length && root.PCG_LEGEND_TEAM_API) {
            const teamNames = wasmTeam.map(t => {
              const src = t.boxIndex != null && Number.isInteger(t.boxIndex) ? mons[t.boxIndex] : null;
              return { uid: src?.uid, name: t.name || (root.PC_DATA?.[t.id]?.n || ('#' + t.id)), id: t.id };
            }).filter(t => t.uid);
            const wantUids = teamNames.map(t => t.uid);
            if (wantUids.length) {
              const rr = await root.PCG_LEGEND_TEAM_API.applyAndEnter(item.id, teamNames, wantUids, { chroma: !!item.chroma });
              if (!rr.ok) {
                onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：' + rr.reason });
                skipped++; continue;
              }
              // 配队进图成功
            } else {
              const rr = await enterZone(item.id);
              if (!rr.ok) { onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：' + rr.reason }); skipped++; continue; }
            }
          } else {
            const rr = await enterZone(item.id);
            if (!rr.ok) { onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：' + rr.reason }); skipped++; continue; }
          }
          // 已进图（配队版已进图，直接进入等待离线抓取阶段）
          onProgress?.({ index: i, total: sweepList.length, label, status: '已进图，等待离线抓取' });
          console.log('[sweep] 已进图，等待离线抓取');
          const start = Date.now();
          const beforeDex = JSON.stringify(readSave()?.dex || {});
          while (Date.now() - start < cutMs + 2 * 60000 && !stopRequested) {
            await sleep(3000);
            if (stopRequested) break;
            const s = readSave();
            const nowDex = JSON.stringify(s?.dex || {});
            if (nowDex !== beforeDex) {
              onProgress?.({ index: i, total: sweepList.length, label, status: '已捕获' });
              done++;
              break;
            }
            if (s && !(s.adv && s.adv.zone)) {
              onProgress?.({ index: i, total: sweepList.length, label, status: '已离开区域' });
              break;
            }
          }
          continue;
        } else {
          onProgress?.({ index: i, total: sweepList.length, label, status: '进图中' });
        }
        const r = await enterZone(item.id);
        if (!r.ok) {
          onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：' + r.reason });
          skipped++;
          continue;
        }
        // 3. 进图成功，等自动版 v2 离线抓取
        onProgress?.({ index: i, total: sweepList.length, label, status: '已进图，等待离线抓取' });
        const start = Date.now();
        const beforeDex = JSON.stringify(readSave()?.dex || {});
        while (Date.now() - start < 10 * 60000 && !stopRequested) {
          await sleep(3000);
          if (stopRequested) break;
          const s = readSave();
          const nowDex = JSON.stringify(s?.dex || {});
          if (nowDex !== beforeDex) {
            onProgress?.({ index: i, total: sweepList.length, label, status: '已捕获' });
            done++;
            break;
          }
          if (s && !(s.adv && s.adv.zone)) {
            onProgress?.({ index: i, total: sweepList.length, label, status: '已离开区域' });
            break;
          }
        }
      }
      if (stopRequested) stopped = true;
      return { ok: true, done, skipped, total: sweepList.length, stopped };
    } finally {
      sweeping = false;
      stopRequested = false;
      sweepIndex = 0;
    }
  }

  function setSweepList(list) { sweepList = Array.isArray(list) ? list : []; }
  function stop() { stopRequested = true; }

  root.PCG_LEGEND_SWEEP_API = { enterZone, sweep, stop, setSweepList, get sweeping() { return sweeping; } };
})(typeof window !== 'undefined' ? window : globalThis);
