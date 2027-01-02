// 只从本次新鲜候选生成替代计划，不修改真实进度或绕过进图复核。
(function (root) {
  'use strict';
  function sourceFailure(track, save, base) {
    return track && !track.restarted && Number.isSafeInteger(base) &&
      root.PCG_BERRIES.scope(save) === track.scope && base >= track.lastBase &&
      base >= (track.origin?.base ?? track.lastBase) &&
      (!Number.isSafeInteger(track.origin?.accountRevision) || !Number.isSafeInteger(save.accountRevision) ||
        track.origin.accountRevision === save.accountRevision) &&
      (!Number.isInteger(track.origin?.runs) || !Number.isInteger(save.adv?.runs) ||
        save.adv.runs >= track.origin.runs) ? 'source-reset' : 'source-unsafe';
  }
  // 仅未提交的来源异常可以自动核实，已明确失败的执行/捕获绝不重放。
  const sourceRecoverable=t=>!!t&&!t.restarted&&!t.landingRecoveryUsed&&(!t.failure||t.failureCode==='source-reset'&&t.sourceFailureBeforeSubmit===true);
  function resumeSource(track,readFresh){
    if(!sourceRecoverable(track))return {kind:'unsafe'};
    const result=root.PCG_TRACKING_CONTROLLER.recheck(track.failure?{...track,failure:null}:track,readFresh);
    return track.failure&&result.kind==='continue'?{kind:'replan',save:result.save}:result;
  }
  function clearSourceFailure(track){
    if(!sourceRecoverable(track))return false;
    delete track.failure;delete track.failureCode;delete track.sourceFailureBeforeSubmit;return true;
  }
  function createReselect(clock = Date.now) {
    let current = null, since = null, previous = null, stableAt = 0, unsafe = false, highest = null;
    function reset() { current = null; since = null; previous = null; unsafe = false; highest = null; }
    function pause() { since = null; previous = null; }
    function observe({ enabled, track, save, base, checked, blocked, settling = false, seconds = 30 }) {
      if (!enabled || !track || track.landingRecoveryUsed || track.sourceReplanPending) { reset(); return { ready: false, message: '' }; }
      if (current !== track) { reset(); current = track; }
      if (!save || !Number.isSafeInteger(base)) { pause(); return { ready: false, message: '等待实时进度' }; }
      const now = clock();
      if (sourceFailure(track, save, base) !== 'source-reset' || highest !== null && base < highest) unsafe = true;
      highest = Math.max(highest ?? base, base);
      const code = track.failure ? track.failureCode : checked?.failureCode;
      const interrupted = code === 'source-reset' || !track.failure &&
        (checked?.state === 'missed' || track.riskPaused || track.handoffPending && !track.deferred);
      if (unsafe || track.restarted || track.failure && code !== 'source-reset' || !interrupted) {
        since = null; previous = null; return { ready: false, message: '' };
      }
      const adv = save?.adv;
      if (blocked || !adv || adv.event || adv.zone || adv.league || adv.tower ||
        !Number.isInteger(adv.chapter) || !Number.isInteger(adv.node) || !Array.isArray(adv.nodes) ||
        adv.node < 0 || adv.node >= adv.nodes.length) {
        since = null; previous = null; return { ready: false, message: '中断重选等待游戏就绪' };
      }
      since ??= now;
      if (!previous || !root.PCG_TRACKING_CONTROLLER.source({ ...track,
        lastBase: previous.base, origin: previous.anchor }, save, base)) stableAt = now;
      previous = { base, anchor: root.PCG_TRACKING_CONTROLLER.anchor(save, base) };
      const wait = Math.max(0, Math.max(since + Math.max(5, Math.min(300, seconds || 30)) * 1000, stableAt + 1000) - now);
      return { ready: wait === 0 && !settling, message: wait ? `中断重选：${Math.ceil(wait / 1000)} 秒后重新探测`
        : settling ? '中断重选等待当前战斗及奖励结算'
          : '正在重新探测；无符合当前筛选的安全候选时继续等待' };
    }
    return { observe, reset, pause };
  }
  function releaseHandoff(track, checked, base, lead = 5) {
    if (!track?.handoffPending || track.sourceReplanPending || track.failure || track.restarted || !Number.isFinite(base)) return false;
    const entries = track.entryPool || track.entries || [track.entryK];
    const next = entries.find(k => Number.isFinite(k) && k >= base);
    const inNavigationWindow = Number.isFinite(next) && next - base <= Math.max(0, lead);
    const ready = ['pending', 'ready'].includes(checked?.state) || checked?.state === 'deferred' && inNavigationWindow;
    if (!ready) return false;
    track.handoffPending = false;
    if (checked.state === 'deferred' && inNavigationWindow) track.deferred = false;
    return true;
  }
  function choose({ track, checked, rows, includeNonBonusForms, save, base, K, tier, engine, odds, lead = 5 }) {
    if (!track || track.landingRecoveryUsed || (!track.safe && !track.riskPaused) || track.failure || track.restarted || !Number.isInteger(K) ||
      track.scope !== root.PCG_BERRIES.scope(save) || base < track.lastBase || base > track.K || track.fixedTarget && K !== track.K) return null;
    const origin = track.origin, adv = save.adv || {};
    if (origin && !root.PCG_TRACKING_CONTROLLER.source(track, save, base)) return null;
    const near = base + lead >= Math.min(...(track.entryPool || track.entries || [track.entryK]));
    const handoff = track.handoffPending && ['deferred', 'pending', 'ready'].includes(checked.state);
    const recoverable = checked.state === 'missed' || checked.state === 'paused' && checked.recoverable;
    if (!handoff && !(checked.state === 'deferred' && near) && !recoverable) return null;
    const nodes = new Map(), contextKey = engine.cacheKey();
    function planFor(row) {
      const routes = (row.routes || [row]).filter(route => {
        if (route.id !== row.id || (track.automaticFallback||track.fixedTarget&&!track.allowRandom)&&route.probability!==1 || route.entryK < base || route.j < 0 || route.entryK + route.j !== K ||
          route.chId > (adv.unlocked ?? adv.chapter ?? 0) || !odds.eligible(route.chId, tier)) return false;
        if(route.natural){const n=root.PCG_ROUTING.natural(save,base,K,engine,ch=>odds.eligible(ch,tier));return n?.chId===route.chId&&(root.PCG_TRACKING.candidateOf(route,n.candidates)?.probability||0)+1e-9>=route.probability;}
        if (!nodes.has(route.chId)) nodes.set(route.chId, engine.nodes(route.chId));
        const node = nodes.get(route.chId)[route.j];
        if (!node) return false;
        const prediction = engine.predict(node, route.chId, K);
        const candidates = prediction?.candidates || (prediction ? [{ id: prediction.id, probability: 1 }] : []);
        return (root.PCG_TRACKING.candidateOf(route,candidates)?.probability||0)+1e-9>=route.probability;
      });
      const route = root.PCG_ROUTING.selectRoute({ ...row, routes }, base, true);
      if (!route) return null;
      return { ...row, ...route, K, tier, entries: route.entries, entryPool: route.entries, contextKey,
        scope: track.scope, returnChapter: track.returnChapter, lastBase: base, origin: track.origin && { ...track.origin }, restarted: false,
        manual: row.id === track.id && !!track.manual, automaticFallback:row.id===track.id&&track.automaticFallback===true,wishlistTarget:row.id===track.id&&track.wishlistTarget===true, fixedTarget:track.fixedTarget===true,allowRandom:track.allowRandom===true, queueTarget: !!track.queueTarget,
        captureBefore: row.id === track.id ? track.captureBefore : root.PCG_CAPTURE_OUTCOME.snapshot(save, { id: row.id, K }),
        riskPaused: false, sourceReplanPending:false,
        handoffPending: false,
        // 已核实新来源并产生同目标新路线后，交由垫步控制器按新路线距离重新判断。
        // 普通临近目标交接仍保留，不能借重新择路强行赶路。
        paddingHandedOff: !!track.paddingHandedOff&&!track.sourceReplanPending,
        deferred: !route.natural&&route.entryK - base > lead,
        shinyPriority: row.shinyGain * (row.captureOutcome ? row.captureOutcome.weight : row.captureChance) * route.probability };
    }
    // 同物种优先，即使新鲜候选的随机进化阶段概率比旧计划低，也按真实值展示。
    const same = rows.find(row => row.id === track.id);
    const inventory=root.PCG_SHINY_INVENTORY.create(save);
    const eligibleSame=track.manual||track.fixedTarget||track.sourceReplanPending?same:root.PCG_ROAD_DISPLAY_PLAN.autoRows(same?[same]:[],base,inventory)[0];
    const kept = eligibleSame && same.captureOutcome?.state !== 'flee' && (!track.automaticFallback||save.adv?.capture?.on===true&&save.adv?.capture?.shiny===true&&same.captureOutcome?.state==='catch'&&same.captureOutcome?.withoutBerry===true&&same.captureOutcome?.dependency===false) && planFor(eligibleSame);
    if (kept) return { track: kept, kind: 'route', previousName: track.name };
    if(track.fixedTarget||track.sourceReplanPending||track.familyMembers?.length)return null;
    const plans = root.PCG_ROAD_DISPLAY_PLAN.autoRows(rows.filter(row => row.id !== track.id && root.PCG_HUD_UI.displayDexPass(row, includeNonBonusForms) && row.captureOutcome?.state === 'catch'),base,inventory).map(planFor).filter(Boolean);
    plans.sort((a, b) => Number(a.familyOwned>0)-Number(b.familyOwned>0)||Number(!!b.natural)-Number(!!a.natural)||Number(!!b.normal)-Number(!!a.normal)||b.shinyPriority - a.shinyPriority || b.shinyGain - a.shinyGain ||
      b.captureChance - a.captureChance || a.entryK - b.entryK || a.id - b.id);
    return plans[0] ? { track: plans[0], kind: 'target', previousName: track.name } : null;
  }
  root.PCG_TRACKING_RECOVERY = { choose, releaseHandoff, sourceFailure, sourceRecoverable, resumeSource, clearSourceFailure, createReselect };
})(typeof window !== 'undefined' ? window : globalThis);
