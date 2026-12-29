// 火箭队·配队引擎宿主：运行在扩展自身页面 elite-engine.html 中，
// 在自己的 chrome-extension:// 源内加载 WASM 配队引擎并创建 Worker，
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
    // 四种卡带从普通战直接进入异色捕获，用各自形态构造精英模板。
    // 丢弃普通战倍率，让引擎按第六阶结算并限制传说队员。
    const legends = reachMod.default.legend_fights.map(f => {
      if (f.elite_template || !f.has_chroma || !f.battle?.enemies?.length) return f;
      const { power, hp_power, ...battle } = f.battle;
      const enemies = battle.enemies.map(enemy => ({ ...enemy, level: 100, rank: 1, elite: 1 }));
      return { ...f, elite_template: { ...battle, enemies, level_cap: 100, elite: 1 } };
    });
    const reach = { ...reachMod.default, legend_fights: legends };
    const gameData = utils.indexGameData(raw);
    const legendFights = [...legends.filter(f => f.elite_template), ...reach.mega_zone_fights];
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
        isRoam: !!f.is_roam, hasChroma: modes.isLegendChromaCapable(gameData, f), megaZone: !!f.mega, when: f.when, moon: f.moon
      }));
    }

    if (op === 'run') {
      const mode = options?.mode || 'legend_capture';
      const baseCfg = modes.getDefaultModeConfig(gameData);
      const runs = Number(options?.runs) || 300;
      const fight = legendFights.find(f => key(f) === options?.boss);
      if (!fight) throw Error('找不到目标传说首领数据');
      const bossKey = key(fight);
      const ctxMode = fight.mega ? 'mega_raid' : mode;
      const tier = mode === 'legend_elite' ? 6 : 1;
      const cfgSnapshot = {
        ...baseCfg,
        legendKey: bossKey,
        legendEliteKey: bossKey,
        legendEliteTier: tier,
        megaSubMode: 'mega_zone', megaZoneKey: bossKey, megaZoneTier: tier
      };
      const modeCtx = modes.resolveModeContext(ctxMode, cfgSnapshot, gameData, reach);
      if (modeCtx.zoneId !== fight.zone_id || modeCtx.foeId !== fight.foe_id ||
          ((fight.mega || mode === 'legend_elite') && modeCtx.eliteTier !== tier)) throw Error('配队目标或战斗阶段不匹配');
      if (tier === 6) modes.applyChromaFoeBonus(modeCtx, fight.foe_id, options.enemyShinyBonus);
      const importedBox = (options?.mons || []).map((mon, index) => ({
        id: mon.id, uid: 'box-' + index, level: mon.level, rank: mon.rank, shiny: mon.shiny, taste: mon.taste
      }));
      const customState = box.normalizeCustomState({
        importedBox, allyShinyBonus: 0, allyShinyBonusByRegion: options?.bonus,
        simRuns: runs, explicitEmpty: true, autoTeamAllowUnequipMega: false
      }, gameData);
      // 每轮至多追加一只助战，其闪光属性由游戏副本独立计算。
      if (Number.isFinite(options?.friendBonus)) {
        customState.loan = { uid: 'box-' + (importedBox.length - 1), bonus: options.friendBonus };
      }
      if (!customState.importedBox.length) throw Error('引擎没有识别到仓库中的宝可梦');

      const search = await engine.autoBuildTeamFromBox({
        customState, modeCtx, cfgSnapshot, gameData, workerPool, onProgress: progress
      });
      const indexOf = m => /^box-\d+$/.test(m.boxUid) ? Number(m.boxUid.slice(4)) : null;
      const baseline = search.roster.map(m => {
        const src = options.mons[indexOf(m)];
        if (!src || src.id !== m.id) throw Error('推荐队员与输入不一致');
        return { ...m, ban: [...(src.ban || [])] };
      });
      const proposed = baseline.map((m, i) => {
        const recommended = search.roster[i].ban;
        if (!options.autoBan || customState.loan?.uid === m.boxUid || !recommended?.length) return m;
        const species = gameData.pokemonById.get(m.id);
        const status = box.getLearnableStatusMoves(species, m.level, gameData);
        const extra = status.map(move => move.key).filter(key => recommended.includes(key) && !m.ban.includes(key));
        const ban = [...m.ban, ...extra];
        return extra.length && box.hasEffectiveDamagingMove(species, m.level, ban, gameData) ? { ...m, ban } : m;
      });
      const retest = async roster => {
        const { sim } = await engine.runCustomSimulation({
          customState: { ...customState, roster }, modeCtx, cfgSnapshot, gameData, workerPool, skipBanCheck: true
        });
        if (!Number.isFinite(sim?.win_rate) || sim.win_rate < 0 || sim.win_rate > 1) throw Error('模拟引擎没有返回有效胜率');
        return sim;
      };
      progress('按现有招式复测 ' + runs + ' 场');
      const base = await retest(baseline);
      let sim = base, roster = baseline;
      if (proposed.some((m, i) => m !== baseline[i])) {
        progress('对比临时禁用变化技后的胜率');
        const trial = await retest(proposed);
        if (trial.win_rate > base.win_rate) { sim = trial; roster = proposed; }
      }

      return {
        mode, winRate: sim.win_rate, avgSurvivors: sim.avg_survivors, avgRounds: sim.avg_rounds,
        baseRate: base.win_rate,
        team: roster.map((m, i) => ({
          boxIndex: indexOf(m),
          id: m.id, name: gameData.pokemonById.get(m.id)?.name_zh || ('#' + m.id),
          extraBan: m.ban.filter(key => !baseline[i].ban.includes(key))
        })),
        title: modeCtx.title
      };
    }

    throw Error('暂不支持的操作：' + op);
  }

  function post(msg) {
    try { window.parent.postMessage(msg, location.origin); } catch { /* 忽略父页面不可达 */ }
  }

  window.addEventListener('message', async (ev) => {
    if (ev.source !== window.parent || ev.origin !== location.origin) return;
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
