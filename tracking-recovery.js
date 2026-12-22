// 只从本次新鲜候选生成替代计划，不修改真实进度或绕过进图复核。
(function (root) {
  'use strict';
  function releaseHandoff(track, checked, base, lead = 5) {
    if (!track?.handoffPending || track.failure || track.restarted || !Number.isFinite(base)) return false;
    const entries = track.entryPool || track.entries || [track.entryK];
    const next = entries.find(k => Number.isFinite(k) && k >= base);
    const inNavigationWindow = Number.isFinite(next) && next - base <= Math.max(0, lead);
    const ready = ['pending', 'ready'].includes(checked?.state) || checked?.state === 'deferred' && inNavigationWindow;
    if (!ready) return false;
    track.handoffPending = false;
    if (checked.state === 'deferred' && inNavigationWindow) track.deferred = false;
    return true;
  }
  function choose({ track, checked, rows, save, base, K, tier, engine, odds, lead = 5 }) {
    if (!track || (!track.safe && !track.riskPaused) || track.failure || track.restarted || !Number.isInteger(K) ||
      track.scope !== root.PCG_BERRIES.scope(save) || base < track.lastBase || base > track.K) return null;
    const origin = track.origin, adv = save.adv || {};
    if (origin && !root.PCG_TRACKING_CONTROLLER.source(track, save, base)) return null;
    const near = base + lead >= Math.min(...(track.entryPool || track.entries || [track.entryK]));
    const handoff = track.handoffPending && ['deferred', 'pending', 'ready'].includes(checked.state);
    const recoverable = checked.state === 'missed' || checked.state === 'paused' && checked.recoverable;
    if (!handoff && !(checked.state === 'deferred' && near) && !recoverable) return null;
    const nodes = new Map(), contextKey = engine.cacheKey();
    function planFor(row) {
      const routes = (row.routes || [row]).filter(route => {
        if (route.id !== row.id || route.entryK < base || route.j < 2 || route.entryK + route.j !== K ||
          route.chId > (adv.unlocked ?? adv.chapter ?? 0) || !odds.eligible(route.chId, tier)) return false;
        if (!nodes.has(route.chId)) nodes.set(route.chId, engine.nodes(route.chId));
        const node = nodes.get(route.chId)[route.j];
        if (!node) return false;
        const prediction = engine.predict(node, route.chId, K);
        const candidates = prediction?.candidates || (prediction ? [{ id: prediction.id, probability: 1 }] : []);
        return candidates.some(c => c.id === row.id && !c.veiled && c.probability > 0 && c.probability >= route.probability);
      });
      const route = root.PCG_ROUTING.selectRoute({ ...row, routes }, base, true);
      if (!route) return null;
      return { ...row, ...route, K, tier, entries: route.entries, entryPool: route.entries, contextKey,
        scope: track.scope, lastBase: base, origin: track.origin && { ...track.origin }, restarted: false,
        manual: row.id === track.id && !!track.manual, queueTarget: !!track.queueTarget,
        captureBefore: row.id === track.id ? track.captureBefore : root.PCG_CAPTURE_OUTCOME.snapshot(save, { id: row.id, K }),
        riskPaused: false,
        handoffPending: false,
        paddingHandedOff: !!track.paddingHandedOff,
        deferred: route.entryK - base > lead,
        shinyPriority: row.shinyGain * (row.captureOutcome ? row.captureOutcome.weight : row.captureChance) * route.probability };
    }
    // 同物种优先，即使新鲜候选的随机进化阶段概率比旧计划低，也按真实值展示。
    const same = rows.find(row => row.id === track.id);
    const kept = same && same.captureOutcome?.state !== 'flee' && planFor(same);
    if (kept) return { track: kept, kind: 'route', previousName: track.name };
    const plans = rows.filter(row => row.id !== track.id && row.shinyGain > 0 && row.captureOutcome?.state !== 'flee').map(planFor).filter(Boolean);
    plans.sort((a, b) => b.shinyPriority - a.shinyPriority || b.shinyGain - a.shinyGain ||
      b.captureChance - a.captureChance || a.entryK - b.entryK || a.id - b.id);
    return plans[0] ? { track: plans[0], kind: 'target', previousName: track.name } : null;
  }
  root.PCG_TRACKING_RECOVERY = { choose, releaseHandoff };
})(typeof window !== 'undefined' ? window : globalThis);
