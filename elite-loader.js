// 蛛插件（Ranni 配队站）WASM 引擎加载器：动态 import ES module，初始化 wasm + game_data，
// 提供 legend_capture 配队胜率接口。移植自蛛插件 elite-site.js。
(function (root) {
  'use strict';
  if (root.__PCG_WASM_ENGINE__) return;
  root.__PCG_WASM_ENGINE__ = true;

  const site = new URL(chrome.runtime.getURL('elite-engine/'));
  let assets = null;
  let loading = false;

  async function load() {
    const module = file => import(new URL('js/' + file, site).href);
    async function json(file) {
      const res = await fetch(new URL('data/' + file, site));
      if (!res.ok) throw Error('引擎数据加载失败 ' + res.status);
      return res.json();
    }
    const [utils, modes, box, engine, worker, raw, reach] = await Promise.all([
      module('utils.js'), module('modes.js'), module('custom_box.js'), module('custom_engine.js'), module('worker_pool.js'),
      json('game_data.json'), json('reachability_battles.json')
    ]);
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
      const cfgSnapshot = { ...baseCfg, legendKey: key(fight) };
      const modeCtx = modes.resolveModeContext('legend_capture', cfgSnapshot, gameData, reach);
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

  root.PCG_WASM_ENGINE = { call, get ready() { return !!assets; } };
})(typeof window !== 'undefined' ? window : globalThis);
