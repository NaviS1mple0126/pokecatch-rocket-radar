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
  const QUEUE_KEY = 'pcg.legendSweepQueue.v1';
  const storage = root.chrome?.storage?.local;
  const scope = save => root.PCG_BERRIES?.scope(save) || JSON.stringify([save?.trainer?.id, save?.trainer?.since, save?.link?.side]);
  const page = () => root.location.origin + root.location.pathname;
  const blocked = () => root.document.hidden || [...root.document.querySelectorAll('.title-fx,.sleep-fx,.modal')]
    .some(el => el.getClientRects().length);
  let queue = null;
  let writes = Promise.resolve();
  function persist() {
    if (!storage?.set) return Promise.reject(Error('无法保存扫荡队列，未开始自动进图'));
    const snapshot = JSON.parse(JSON.stringify(queue));
    const result = writes.then(() => storage.set({ [QUEUE_KEY]: snapshot }));
    writes = result.catch(() => {});
    return result;
  }
  async function loadQueue() {
    if (!storage?.get) return null;
    const value = (await storage.get(QUEUE_KEY))[QUEUE_KEY];
    return value?.v === 1 && Array.isArray(value.list) && Number.isInteger(value.index) &&
      value.index >= 0 && value.index <= value.list.length && value.list.every(item => Number.isFinite(item.id) && Number.isFinite(item.foe)) ? value : null;
  }
  async function advance(caught) {
    if (stopRequested || queue.phase === 'stopped') return;
    if (caught) queue.done++; else queue.skipped++;
    queue.index++;
    queue.phase = 'ready';
    await persist();
  }
  async function entering() {
    if (stopRequested || scope(readSave()) !== queue.owner) throw Error('扫荡已停止或账号已变化');
    queue.phase = 'entering';
    await persist();
  }
  function matches(item, job) {
    return item && job && Number(item.id) === Number(job.id) && Number(item.foe) === Number(job.foe) &&
      !!item.chroma === !!job.target?.chroma;
  }
  async function bindJob(job) {
    const saved = queue || await loadQueue();
    if (!saved || !['entering', 'waiting'].includes(saved.phase) || saved.url !== page() ||
      saved.owner !== scope(readSave()) || !matches(saved.list[saved.index], job)) return null;
    queue = saved;
    queue.phase = 'waiting';
    await persist();
    return queue.token;
  }
  async function captured(job) {
    const saved = await loadQueue();
    if (!saved || saved.phase !== 'waiting' || saved.token !== job.sweepToken || saved.url !== page() ||
      saved.owner !== scope(readSave()) || !matches(saved.list[saved.index], job)) return false;
    queue = saved;
    await advance(true);
    return true;
  }
  async function waitCaptured(onProgress, item, index, label) {
    onProgress?.({ index, total: sweepList.length, label, status: '等待离线抓取结算，刷新后自动续接' });
    while (!stopRequested) {
      const saved = await loadQueue();
      if (!saved || saved.token !== queue.token || saved.phase === 'stopped') { stopRequested = true; break; }
      queue = saved;
      if (scope(readSave()) !== queue.owner) throw Error('账号或地区背包已切换，扫荡已停止');
      if (queue.index > index) return;
      const auto = root.PCG_OFFLINE_AUTO_V2_API;
      if (auto?.cfg?.on === false) throw Error('自动抓取已关闭，扫荡已停止');
      if (!blocked() && !auto?.busy) {
        const data = await storage.get('pcg.offlineAutoJob.v2');
        if (!data['pcg.offlineAutoJob.v2'] && !readSave()?.adv?.zone) throw Error('目标区域已退出但捕获未核实，扫荡已停止');
      }
      await sleep(1000);
    }
  }
  async function sweep(onProgress, winRate, cutMs, isAvailable, restored = null) {
    if (sweeping) return { ok: false, reason: '扫荡已在进行' };
    const run = () => runSweep(onProgress, winRate, cutMs, isAvailable, restored);
    if (!root.navigator?.locks?.request) throw Error('浏览器不支持任务互斥，未开始扫荡');
    return root.navigator.locks.request('pcg.legend.sweep', { ifAvailable: true }, lock =>
      lock ? run() : { ok: false, reason: '其他页面正在扫荡' });
  }
  async function resume(onProgress, isAvailable) {
    const saved = await loadQueue();
    if (!saved || !['ready', 'preparing', 'entering', 'waiting'].includes(saved.phase) || saved.url !== page()) return null;
    if (!readSave()?.trainer?.id) return null;
    if (saved.owner !== scope(readSave())) { queue = saved; await stop(); return null; }
    const config = (await storage.get('pcg.offlineAutoCfg.v1'))['pcg.offlineAutoCfg.v1'];
    if (!config?.on) { queue = saved; await stop(); return null; }
    if (blocked() || root.PCG_OFFLINE_AUTO_V2_API?.busy) return null;
    sweepList = saved.list;
    return sweep(onProgress, saved.winRate, saved.cutMs, isAvailable, saved);
  }

  async function runSweep(onProgress, winRate = 75, cutMs = 8 * 60000, isAvailable, restored = null) {
    if (sweeping) return { ok: false, reason: '扫荡已在进行' };
    if (!sweepList.length) return { ok: false, reason: '请先刷新可抓列表' };
    sweeping = true;
    stopRequested = false;
    queue = restored || { v: 1, token: root.crypto.randomUUID(), owner: scope(readSave()), url: page(),
      list: sweepList.map(item => ({ ...item })), index: 0, done: 0, skipped: 0, phase: 'ready', winRate, cutMs };
    try {
      await persist();
      let stopped = false;
      for (let i = queue.index; i < sweepList.length; i++) {
        while (!stopRequested && (root.PCG_OFFLINE_AUTO_V2_API?.busy || blocked())) await sleep(250);
        if (stopRequested) { stopped = true; break; }
        const item = sweepList[i];
        sweepIndex = i;
        if (scope(readSave()) !== queue.owner) throw Error('账号或地区背包已切换，扫荡已停止');
        const label = (item.chroma ? '异色' : '') + (item.name || root.PC_DATA?.[item.foe]?.n || ('#' + item.foe));
        if (queue.phase === 'waiting' || queue.phase === 'entering') {
          await waitCaptured(onProgress, item, i, label);
          continue;
        }
        queue.phase = 'preparing';
        await persist();
        onProgress?.({ index: i, total: sweepList.length, label, status: '核对当前目标与开放条件' });
        const available = async () => {
          const open = typeof isAvailable === 'function' && await isAvailable(item);
          if (!open) onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：当前未开放或捕获阶段已变化' });
          return open;
        };
        if (!await available()) { await advance(false); continue; }
        if (stopRequested) { stopped = true; break; }
        console.log('[sweep] 神兽', i, '/', sweepList.length, label);
        // 用 WASM 引擎算 legend_capture 配队胜率（普通+异色都支持）；阈值只用于跳过，阈值0也配队
        if (root.PCG_WASM_ENGINE) {
          onProgress?.({ index: i, total: sweepList.length, label, status: 'WASM 配队模拟中' });
          const save0 = readSave();
          if (stopRequested) { stopped = true; break; }
          if (!save0 || !(save0.mons || []).length) {
            onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：无存档或队伍' });
            await advance(false); continue;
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
            await advance(false); continue;
          }
          if (stopRequested) { stopped = true; break; }
          if (wr < winRate) {
            onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：胜率 ' + wr + '% 低于阈值 ' + winRate + '%' });
            await advance(false); continue;
          }
          if (!await available()) { await advance(false); continue; }
          if (stopRequested) { stopped = true; break; }
          // 配队 + 进图：把 WASM 推荐队伍映射到存档真实 uid，写进游戏编队窗
          onProgress?.({ index: i, total: sweepList.length, label, status: '胜率 ' + wr + '%，配队进图中' });
          console.log('[sweep] 开始配队进图');
          await entering();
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
                await advance(false); continue;
              }
              // 配队进图成功
            } else {
              const rr = await enterZone(item.id);
              if (!rr.ok) { onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：' + rr.reason }); await advance(false); continue; }
            }
          } else {
            const rr = await enterZone(item.id);
            if (!rr.ok) { onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：' + rr.reason }); await advance(false); continue; }
          }
          await waitCaptured(onProgress, item, i, label);
          continue;
        } else {
          onProgress?.({ index: i, total: sweepList.length, label, status: '进图中' });
        }
        await entering();
        const r = await enterZone(item.id);
        if (!r.ok) {
          onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：' + r.reason });
          await advance(false);
          continue;
        }
        await waitCaptured(onProgress, item, i, label);
      }
      if (stopRequested) stopped = true;
      const result = { ok: true, done: queue.done, skipped: queue.skipped, total: sweepList.length, stopped };
      queue.phase = stopped ? 'stopped' : 'completed';
      await persist();
      return result;
    } catch (error) {
      if (queue) { queue.phase = 'stopped'; await persist(); }
      throw error;
    } finally {
      sweeping = false;
      stopRequested = false;
      sweepIndex = 0;
    }
  }

  function setSweepList(list) { sweepList = Array.isArray(list) ? list : []; }
  async function stop() {
    stopRequested = true;
    const saved = queue || await loadQueue();
    if (saved && saved.url === page()) { queue = saved; queue.phase = 'stopped'; await persist(); }
  }

  root.PCG_LEGEND_SWEEP_API = { enterZone, sweep, resume, stop, setSweepList, bindJob, captured,
    get sweeping() { return sweeping; }, get preparing() { return sweeping && queue?.phase === 'preparing'; } };
})(typeof window !== 'undefined' ? window : globalThis);
