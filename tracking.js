// 追踪仅重校验选中的路线；全局缓存刷新不能直接丢弃用户的选择。
(function (root) {
  'use strict';
  function evaluate(track, save, base, engine, odds = root.PCG_ACTUAL_ODDS.create(save)) {
    const paused = reason => ({ state: 'paused', reason });
    if (!track) return { state: 'idle' };
    if (track.scope !== root.PCG_BERRIES.scope(save)) return paused('账号或地区背包已切换，请重新选择目标');
    if (base < track.lastBase) return paused('存档进度回退，请重新选择目标');
    if (track.failure) return paused(track.failure);
    if (base > track.K) return root.PCG_TRACKING_CONTROLLER.round(track, save, base) === 'settling'
      ? { state: 'settling', reason: '目标序号已出现，等待战斗与捕获奖励结算；暂不换图' }
      : { state: 'completed', reason: '本轮已结束，按最新图鉴与实际加成选择下一轮' };
    if (track.restarted && save.adv?.chapter !== track.chId) return paused('已离开目标章节，本次自动进图已停止');
    const entries = track.entryPool || track.entries || [track.entryK];
    if (!track.restarted && base > Math.max(...entries)) return { state: 'missed' };
    if (track.chId > (save.adv?.unlocked ?? save.adv?.chapter ?? 0)) return paused('目标章节尚未解锁');
    if (!odds.eligible(track.chId, track.tier)) return paused('当前闪率加成不足，等待果子生效或重新选择目标');
    const key = engine.cacheKey();
    let probability = track.probability;
    if (key !== track.contextKey) {
      // 天气、时段或图鉴变化后，逐点复核原窗口。已经过去的节点不能代表后续节点。
      if (track.safe && !track.restarted) {
        const nodes = engine.nodes(track.chId);
        const valid = entries.filter(k => k >= base && candidateAt(track, k, engine, nodes));
        if (!valid.length) return paused('遭遇条件已变化，剩余入图点暂不可用，等待重算');
        const plan = { entries: valid, entryPool: entries, entryK: valid[0], j: track.K - valid[0] };
        return { state: valid[0] === base ? 'ready' : 'pending', plan, contextKey: key, probability };
      }
      const j = !track.restarted && entries.includes(base) ? track.K - base : track.j;
      const node = engine.nodes(track.chId)[j];
      if (!node) return paused('所选路线节点已变化，请重新选择目标');
      const candidate = candidateFor(track, engine, node);
      if (!candidate) {
        return paused('天气、时段或遭遇条件已变化，原目标暂不可遇见');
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
  function landing(track, save, base, engine = root.PCG_ENCOUNTERS.create(save)) {
    if (!(track.entries || [track.entryK]).includes(base)) return null;
    const candidate = candidateAt(track, base, engine);
    if (!candidate || !root.PCG_ACTUAL_ODDS.create(save).eligible(track.chId, track.tier)) return null;
    return { j: track.K - base, entryK: base, probability: candidate.probability, contextKey: engine.cacheKey() };
  }
  root.PCG_TRACKING = { evaluate, landing };
})(typeof window !== 'undefined' ? window : globalThis);
