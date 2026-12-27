// 追踪仅重校验选中的路线；全局缓存刷新不能直接丢弃用户的选择。
(function (root) {
  'use strict';
  function evaluate(track, save, base, engine, odds = root.PCG_ACTUAL_ODDS.create(save)) {
    const paused = (reason, recoverable = false) => ({ state: 'paused', reason, recoverable });
    if (!track) return { state: 'idle' };
    if (track.scope !== root.PCG_BERRIES.scope(save)) return paused('账号或地区背包已切换，请重新选择目标');
    if (base < track.lastBase) return paused('存档进度回退，请重新选择目标');
    if (track.failure) return paused(track.failure);
    if (!track.restarted && track.captureOutcome) {
      const capture = root.PCG_CAPTURE_OUTCOME.evaluate(save, track, track.K, odds);
      if (capture.label === '捕获已关闭') return paused('游戏捕获开关已关闭，开启后重新复核', true);
      if (track.manual && capture.state === 'flee') return paused('当前加成下预计会脱球，手选目标保留，等待捕获条件恢复', true);
    }
    if (!track.restarted && track.origin) {
      const adv = save.adv || {}, origin = track.origin;
      if (!root.PCG_TRACKING_CONTROLLER.source(track, save, base)) return { ...paused(adv.chapter !== origin.chapter
        ? '已切换来源章节，请重新选择目标' : '进度回退或节点重置，请重新选择目标'),
        failureCode: root.PCG_TRACKING_RECOVERY.sourceFailure(track, save, base) };
    }
    if (base > track.K) return root.PCG_TRACKING_CONTROLLER.round(track, save, base) === 'settling'
      ? { state: 'settling', reason: '目标序号已出现，等待战斗与捕获奖励结算；暂不换图' }
      : { state: 'completed', reason: '本轮已结束，按最新图鉴与实际加成选择下一轮' };
    if (track.restarted) {
      if (save.adv?.chapter !== track.chId) return paused('已离开目标章节，本次自动进图已停止');
      const capture = root.PCG_CAPTURE_OUTCOME.evaluate(save, track, track.K, odds);
      return { state: 'waiting', reason: capture.state === 'flee'
        ? '已进图；当前实际捕获条件下预计会脱球，保留本轮等待结算，不重复重开'
        : capture.label === '捕获已关闭' ? '已进图，但游戏捕获开关已关闭，请核对游戏设置；不重复重开'
          : '已确认进图，距目标还剩 ' + (track.K - base) + ' 场；等待实际遭遇和投球结算' };
    }
    if (track.natural) {
      if(root.PCG_MAP_ACTIONS.settling(save.adv))return {state:'waiting',reason:'等待战斗或奖励结算后复核当前地图'};
      const n=root.PCG_ROUTING.natural(save,base,track.K,engine,ch=>odds.eligible(ch,track.tier)), c=n?.chId===track.chId&&n.candidates.find(c=>c.id===track.id&&c.probability>=track.probability);
      if(!c)return paused('当前地图落点变化，重新核对路线',true);
      if(root.PCG_CAPTURE_OUTCOME.evaluate(save,track,track.K,odds).state!=='catch')return paused('当前投球条件变化，等待复核',true);
      return {state:'waiting',reason:'当前地图可直接遇到目标，继续战斗，无需重开',contextKey:engine.cacheKey(),probability:c.probability};
    }
    if (track.riskPaused) return paused('当前路线暂不可追踪，等待重新规划', true);
    if (!track.restarted && !track.manual && track.captureOutcome &&
      root.PCG_CAPTURE_OUTCOME.evaluate(save, track, track.K, odds).state === 'flee') {
      return paused('当前实际加成下本 K 会脱球，重新选择可捕获路线', true);
    }
    if (track.deferred) {
      const future = (Array.isArray(track.entries) ? track.entries : [track.entryK]).filter(k => Number.isSafeInteger(k) && k >= base && k <= track.K);
      const distance = future.length ? Math.min(...future) - base : null;
      return { state: 'deferred', reason: '目标暂存，' + (distance == null ? '入图窗口待核实' : '最近已知入图点距 ' + distance + ' 场') + '；临近重新核对时段、天气和路线' };
    }
    const entries = track.entryPool || track.entries || [track.entryK];
    if (!track.restarted && base > Math.max(...entries)) return { state: 'missed' };
    if (track.chId > (save.adv?.unlocked ?? save.adv?.chapter ?? 0)) return paused('目标章节尚未解锁，等待可执行路线', true);
    if (!odds.eligible(track.chId, track.tier)) return paused('当前闪率加成不足，等待果子生效或重新选择目标', true);
    const key = engine.cacheKey();
    let probability = track.probability;
    if (key !== track.contextKey) {
      // 天气、时段或图鉴变化后，逐点复核原窗口。已经过去的节点不能代表后续节点。
      if (track.safe && !track.restarted) {
        const nodes = engine.nodes(track.chId);
        const valid = entries.filter(k => k >= base && candidateAt(track, k, engine, nodes));
        if (!valid.length) return paused('遭遇条件已变化，剩余入图点暂不可用，等待重算', true);
        const plan = { entries: valid, entryPool: entries, entryK: valid[0], j: track.K - valid[0] };
        return { state: valid[0] === base ? 'ready' : 'pending', plan, contextKey: key, probability };
      }
      const j = !track.restarted && entries.includes(base) ? track.K - base : track.j;
      const node = engine.nodes(track.chId)[j];
      if (!node) return paused('所选路线节点已变化，请重新选择目标', true);
      const candidate = candidateFor(track, engine, node);
      if (!candidate) {
        return paused('天气、时段或遭遇条件已变化，原目标暂不可遇见', true);
      }
      probability = candidate.probability;
    }
    return { state: root.PCG_ROUTING.trackState({ ...track, contextKey: key }, base, key), contextKey: key, probability };
  }
  function candidateFor(track, engine, node) {
    const p = engine.predict(node, track.chId, track.K);
    return (p?.candidates || (p ? [{ id: p.id, probability: 1 }] : []))
      .find(c => c.id === track.id && !c.veiled && c.probability > 0);
  }
  function candidateAt(track, base, engine, nodes = engine.nodes(track.chId)) {
    const node = nodes[track.K - base];
    if (!node) return null;
    const candidate = candidateFor(track, engine, node);
    return candidate && candidate.probability >= track.probability ? candidate : null;
  }
  function resolveDeferred(track, row, base, lead, contextKey) {
    if (!track?.deferred || !row || !Number.isFinite(base) || !Number.isFinite(lead)) return null;
    const horizon = base + lead + 1;
    const routes = (row.routes || [row]).filter(item => item.entryK >= base &&
      item.entryK <= horizon && item.probability >= track.probability);
    const current = { ...row, routes };
    const safeRoute = root.PCG_ROUTING.selectRoute(current, base, true);
    const route = safeRoute || root.PCG_ROUTING.selectRoute(current, base);
    if (!route || route.probability < track.probability || route.entryK - base > lead ||
      !route.entries?.includes(route.entryK)) return null;
    if (!safeRoute && !(track.entryPool || track.entries || []).includes(route.entryK)) return null;
    return { ...track, ...route, routes: row.routes, entries: route.entries,
      entryPool: route.entries, contextKey, safe: track.safe || route.safe, deferred: false };
  }
  function landing(track, save, base, engine = root.PCG_ENCOUNTERS.create(save)) {
    if (!(track.entries || [track.entryK]).includes(base)) return null;
    const candidate = candidateAt(track, base, engine);
    if (!candidate || !root.PCG_ACTUAL_ODDS.create(save).eligible(track.chId, track.tier)) return null;
    return { j: track.K - base, entryK: base, probability: candidate.probability, contextKey: engine.cacheKey() };
  }
  root.PCG_TRACKING = { evaluate, landing, resolveDeferred };
})(typeof window !== 'undefined' ? window : globalThis);
