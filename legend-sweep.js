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
  const readSave = () => { try { return JSON.parse(root.localStorage.getItem('gachamon-save-v1')); } catch { return null; } };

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

  async function sweep(onProgress, winRate = 0) {
    if (sweeping) return { ok: false, reason: '扫荡已在进行' };
    if (!sweepList.length) return { ok: false, reason: '请先刷新可抓列表' };
    sweeping = true;
    try {
      let done = 0, skipped = 0;
      for (let i = 0; i < sweepList.length; i++) {
        const item = sweepList[i];
        sweepIndex = i;
        const label = (item.chroma ? '异色' : '') + (root.PC_DATA?.[item.foe]?.n || ('#' + item.foe));
        // 普通神兽捕获战直接进图（队伍保持自身等级，离线预测），不做配队胜率模拟；
        // 异色团战才需要配队胜率（好女孩引擎只支持 tier 6 异色模拟）。
        if (item.chroma && winRate > 0) {
          onProgress?.({ index: i, total: sweepList.length, label, status: '异色模拟胜率中' });
          const raw0 = root.localStorage.getItem('gachamon-save-v1');
          if (!raw0) { onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：无存档' }); skipped++; continue; }
          let wr = 0;
          try {
            const [lane] = await root.PCG_RAID_POOL.pool(raw0, true);
            const sim = await lane.task('sweepSim', { zone: item.id, tier: 6, runs: 20 }, raw0);
            root.PCG_RAID_POOL.disposePool();
            wr = Math.round((sim.winRate || 0) * 100);
          } catch (e) {
            root.PCG_RAID_POOL && root.PCG_RAID_POOL.disposePool();
            onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：异色模拟失败 ' + (e && e.message || e) });
            skipped++;
            continue;
          }
          if (wr < winRate) {
            onProgress?.({ index: i, total: sweepList.length, label, status: '跳过：异色胜率 ' + wr + '% 低于阈值 ' + winRate + '%' });
            skipped++;
            continue;
          }
          onProgress?.({ index: i, total: sweepList.length, label, status: '异色胜率 ' + wr + '%，进图中' });
        } else {
          // 普通神兽：直接进图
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
        while (Date.now() - start < 10 * 60000) {
          await sleep(3000);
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
      return { ok: true, done, skipped, total: sweepList.length };
    } finally {
      sweeping = false;
      sweepIndex = 0;
    }
  }

  function setSweepList(list) { sweepList = Array.isArray(list) ? list : []; }

  root.PCG_LEGEND_SWEEP_API = { enterZone, sweep, setSweepList, get sweeping() { return sweeping; } };
})(typeof window !== 'undefined' ? window : globalThis);
