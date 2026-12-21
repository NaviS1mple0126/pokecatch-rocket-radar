// 火箭队·配队引擎宿主：运行在扩展自身页面 elite-engine.html 中，
// 在自己的 chrome-extension:// 源内加载蛛插件 WASM 引擎并创建 Worker，
// 避免从游戏页跨源创建 Worker 被浏览器拦截（SecurityError）。
// 通过 postMessage 与注入游戏页的 elite-loader.js（客户端）通信。
(function () {
  'use strict';

  const site = new URL(chrome.runtime.getURL('sandbox/'));
  let assets = null;
  let loading = false;

  async function load() {
    const module = file => import(new URL(file, site).href);
    const [utils, modes, box, engine, worker, rawMod, reachMod] = await Promise.all([
      module('elite-utils.js'), module('elite-modes.js'), module('elite-custom-box.js'), module('elite-custom-engine.js'), module('elite-worker-pool.js'),
      module('elite-data.js'), module('elite-reach.js')
    ]);
    const raw = rawMod.default;
    const reach = reachMod.default;
    const gameData = utils.indexGameData(raw);
    const legendFights = (reach.legend_fights || []).filter(f => f.elite_template || (f.zone_id >= 64901 && f.zone_id <= 64904));
    const workerPool = new worker.EngineWorkerPool(1, { gameDataBytes: worker.buildSlimEngineDataBytes(raw) });
    return { modes, box, engine, gameData, legendFights, reach, workerPool };
  }

  async function call(op, options, onProgress) {
    if (loading) throw Error('引擎正在加载');
    if (!assets) {
      loading = true;
      try { assets = await load(); } finally { loading = false; }
    }
    const { modes, box, engine, gameData, legendFights, reach, workerPool } = assets;
    const progress = msg => { if (typeof onProgress === 'function' && typeof msg === 'string') onProgress(msg); };
    const key = f => f.zone_id + ':' + f.foe_id;

    if (op === 'list') {
      return legendFights.map(f => ({
        key: key(f), zoneId: f.zone_id, foeId: f.foe_id, name: f.desc, region: f.region,
        isRoam: !!f.is_roam, hasChroma: !!f.has_chroma, when: f.when, moon: f.moon
      }));
    }

    if (op === 'run') {
      const mode = options?.mode || 'legend_capture';
      const baseCfg = modes.getDefaultModeConfig(gameData);
      const runs = Number(options?.runs) || 300;
      const fight = legendFights.find(f => key(f) === options?.boss);
      if (!fight) throw Error('找不到目标传说首领数据');
      const bossKey = key(fight);
      // 异色(传说精英)模式需要 elite_template；无模板的（如盖诺赛克特卡带）回退普通捕获
      const ctxMode = mode === 'legend_elite' && !fight.elite_template ? 'legend_capture' : mode;
      const cfgSnapshot = {
        ...baseCfg,
        legendKey: bossKey,
        legendEliteKey: bossKey,
        legendEliteTier: Number(options?.legendEliteTier) || 6
      };
      const modeCtx = modes.resolveModeContext(ctxMode, cfgSnapshot, gameData, reach);
      const importedBox = (options?.mons || []).map((mon, index) => ({
        id: mon.id, uid: 'box-' + index, level: mon.level, rank: mon.rank, shiny: mon.shiny, taste: mon.taste
      }));
      const customState = box.normalizeCustomState({
        importedBox, allyShinyBonus: 0, allyShinyBonusByRegion: options?.bonus,
        simRuns: runs, explicitEmpty: true, autoTeamAllowUnequipMega: false
      }, gameData);
      if (!customState.importedBox.length) throw Error('引擎没有识别到仓库中的宝可梦');

      const search = await engine.autoBuildTeamFromBox({
        customState, modeCtx, cfgSnapshot, gameData, workerPool, onProgress: progress
      });
      let sim = search.bundle?.sim || null;
      progress('已找到推荐阵容，正在复测结果…');
      const result = await engine.runCustomSimulation({
        customState: { ...customState, roster: search.roster }, modeCtx, cfgSnapshot, gameData, workerPool, skipBanCheck: true
      });
      sim = result.sim || sim;
      if (!sim) throw Error('模拟引擎没有返回有效结果');
      if (typeof sim.win_rate !== 'number' || sim.win_rate < 0 || sim.win_rate > 1) throw Error('模拟引擎没有返回有效胜率');

      return {
        mode, winRate: sim.win_rate, avgSurvivors: sim.avg_survivors, avgRounds: sim.avg_rounds,
        team: (search.roster || []).map(m => ({
          boxIndex: /^box-\d+$/.test(m.boxUid) ? Number(m.boxUid.slice(4)) : null,
          id: m.id, name: gameData.pokemonById.get(m.id)?.name_zh || ('#' + m.id),
          ban: Array.isArray(m.ban) ? m.ban.map(mv => gameData.moves?.[mv]?.name_zh || mv) : []
        })),
        title: modeCtx.title
      };
    }

    throw Error('暂不支持的操作：' + op);
  }

  function post(msg) {
    try { window.parent.postMessage(msg, '*'); } catch { /* 忽略父页面不可达 */ }
  }

  window.addEventListener('message', async (ev) => {
    if (ev.source !== window.parent) return;
    const msg = ev.data;
    if (!msg || msg.__pcg_engine !== true) return;
    const id = msg.id;
    if (msg.type !== 'call') return;
    try {
      const result = await call(msg.op, msg.options || {}, (progress) => {
        post({ __pcg_engine: true, id, type: 'progress', progress });
      });
      post({ __pcg_engine: true, id, type: 'result', result });
    } catch (err) {
      post({ __pcg_engine: true, id, type: 'error', error: String(err?.message || err) });
    }
  });

  post({ __pcg_engine: true, type: 'ready' });
})();
