// 用独立预测投影比较目标固定K，不把假设效果写入真实快照。
(function (root) {
  'use strict';
  const RARE = ['cheri-berry', 'bluk-berry', 'nanab-berry'];
  const EPS = 1e-9;
  function project(save, keys, now) {
    const buffs = { ...save.buffs };
    for (const key of keys) buffs[root.PCG_BERRIES.catalog[key].family] = { key, until: now + 3600000 };
    return { ...save, buffs };
  }
  function evaluate(track, save, now) {
    const engine = root.PCG_ENCOUNTERS.create(save, now), odds = root.PCG_ACTUAL_ODDS.create(save, now);
    if (!odds.eligible(track.chId, track.tier)) return { score: 0, probability: 0, catchable: false };
    const nodes = engine.nodes(track.chId), base = root.PCG_ROAD_SHINY.wildBase(save).base;
    const entries = track.restarted ? [track.entryK] : (track.entryPool || track.entries || [track.entryK]).filter(k => k >= base);
    const dex = root.PCG_SAVE.shinyDexIds(save), gain = Math.max(1, root.PCG_SHINY_INVENTORY ? root.PCG_SHINY_INVENTORY.create(save).gain(track.id) : root.PCG_ROAD_SHINY.shinyDexGain(track.id, dex));
    let best = { score: 0, probability: 0, catchable: false };
    for (const entry of entries.slice(0, 24)) {
      const node = nodes[track.K - entry];
      if (!node) continue;
      const prediction = engine.predict(node, track.chId, track.K);
      const candidate = (prediction?.candidates || (prediction ? [{ id: prediction.id, probability: 1 }] : []))
        .find(c => c.id === track.id && !c.veiled && c.probability > 0);
      if (!candidate) continue;
      const capture = root.PCG_CAPTURE_OUTCOME.evaluate(save, { ...track, probability: candidate.probability }, track.K, odds);
      const catchable = capture.state === 'catch', score = catchable ? gain * candidate.probability : 0;
      if (score > best.score || !best.probability && candidate.probability > 0)
        best = { score, probability: candidate.probability, catchable };
    }
    return best;
  }
  function choose(track, save, options = {}) {
    const now = options.now ?? Date.now(), rules = root.PCG_BERRIES;
    const group = (family, keys, allowed = true) => {
      // 目标吃果不覆盖已有同类效果，避免与独立续吃选项反复互换。
      if (!allowed || rules.active(save, family, now)) return [[]];
      const managed = (options.selected || []).find(k => rules.catalog[k]?.family === family);
      return [[], ...keys.filter(k => (!managed || k === managed) && rules.count(save, k) > 0).map(k => [k])];
    };
    const groups = [group('rare', RARE), group('dex', ['enigma-berry']),
      group('capture', ['razz-berry', 'golden-razz-berry'], !!options.allowCapture),
      group('shiny', ['starf-berry'], !!options.allowShiny)];
    let combinations = [[]];
    for (const g of groups) combinations = combinations.flatMap(a => g.map(b => [...a, ...b]));
    const at = now + Math.max(0, options.eta?.[1] || 0);
    const current = evaluate(track, save, at);
    const preferred = rules.targetKey(track, save, options.mode);
    let best = { keys: [], ...current };
    for (const keys of combinations) {
      if (!keys.length) continue;
      const candidate = evaluate(track, project(save, keys, now), at);
      if (candidate.score <= current.score + EPS) continue;
      const tie = Math.abs(candidate.score - best.score) < EPS;
      if (candidate.score > best.score + EPS || tie && (keys.length < best.keys.length ||
        keys.length === best.keys.length && keys.includes(preferred) && !best.keys.includes(preferred)))
        best = { keys, ...candidate };
    }
    const keys = [...best.keys].sort((a, b) => {
      const priority = { shiny: 0, capture: 1, rare: 2, dex: 3 };
      return priority[rules.catalog[a].family] - priority[rules.catalog[b].family];
    });
    const activeRare = rules.active(save, 'rare', now), activeDex = rules.active(save, 'dex', now);
    let reason = keys.length ? '固定K复核后，使用' + keys.map(k => rules.catalog[k].name).join('＋') +
      '可改善目标方案；逐颗确认后重算' : current.catchable ? '当前方案已可执行，新增树果没有更高收益，不消耗'
        : '当前固定K暂无可改善的授权树果方案，等待路线或条件变化';
    // 仅给出反事实比较说明，不自动清除或覆盖已有效果。
    if (!keys.length && (activeRare || activeDex)) {
      const plain = { ...save, buffs: { ...save.buffs, rare: null, dex: null } };
      const without = evaluate(track, plain, at);
      if (without.score > current.score + EPS) reason = '当前遭遇果效影响目标方案，等待效果结束或改选路线；不覆盖同类效果';
      else reason = '目标相关果效已生效，' + reason;
    }
    return { keys, key: keys[0] || null, current, score: best.score, probability: best.probability, reason };
  }
  // 按快照身份及目标要素缓存；只在临近时调用，不能每75ms扫描组合。
  function create() {
    let key = '', result = null, at = 0;
    return { choose(track, save, options) {
      const now = options.now ?? Date.now();
      const signature = [track.id, track.K, track.chId, track.entryK, track.restarted, track.tier,
        track.entries?.join(','), save.wildN, JSON.stringify(save.buffs),
        JSON.stringify(save.items), JSON.stringify(save.link), options.selected?.join(','), options.mode, options.allowCapture, options.allowShiny,
        Math.floor((options.eta?.[1] || 0) / 1000)].join('|');
      if (signature !== key || now - at >= 1000 || now < at) {
        key = signature; at = now; result = choose(track, save, options);
      }
      return result;
    } };
  }
  function discover(save, scan, options = {}) {
    const now = options.now ?? Date.now(), rules = root.PCG_BERRIES, scope = rules.scope(save);
    if (!scope || !scan?.ready || save.adv?.event || save.adv?.zone || save.adv?.league || save.adv?.tower) return null;
    const available = (family, choices) => {
      if (rules.active(save, family, now)) return [[]];
      const managed = (options.selected || []).find(k => rules.catalog[k]?.family === family);
      return [[], ...choices.filter(k => (!managed || k === managed) && rules.count(save, k) > 0).map(k => [k])];
    };
    const combos = available('rare', RARE).flatMap(a => available('dex', ['enigma-berry']).map(b => [...a, ...b])).filter(a => a.length);
    if (!combos.length) return null;
    const base = scan.base, dex = root.PCG_SAVE.shinyDexIds(save), actualOdds = root.PCG_ACTUAL_ODDS.create(save, now);
    const hits = (scan.merged || []).filter(h => h.gap > 0 && actualOdds.next({ merged: [h] })).slice(0, 3);
    for (const hit of hits) {
      const K = base + hit.gap, eta = options.etaFor?.(hit.gap);
      if (eta?.[1] > 50 * 60000) continue;
      // 捕获投球与遭遇果无关，全部会脱球的K无需再展开地图。
      if (root.PCG_CAPTURE_OUTCOME.evaluate(save, { id: 10, rate: 255 }, K, actualOdds).state !== 'catch') continue;
      let best = null;
      for (const keys of combos) {
        const projected = project(save, keys, now), engine = root.PCG_ENCOUNTERS.create(projected, now);
        const rows = root.PCG_ROUTING.build(projected, base, K, engine, ch => actualOdds.eligible(ch, hit.tier));
        for (const row of rows) {
          const gain = root.PCG_SHINY_INVENTORY.create(save).gain(row.id);
          if (!(gain > 0)) continue;
          const route = root.PCG_ROUTING.selectRoute(row, base, true);
          if (!route) continue;
          const track = { ...row, ...route, K, tier: hit.tier, scope, lastBase: base, probability: route.probability,
            origin: root.PCG_TRACKING_CONTROLLER.anchor(save, base) };
          const after = evaluate(track, projected, now);
          if (!after.catchable || after.score <= 0) continue;
          // 只有当前同K确实不具有该目标可执行方案，才为拓展列表消耗树果。
          const before = evaluate(track, save, now);
          if (before.catchable && before.probability > 0) continue;
          if (!best || after.score > best.score + EPS || Math.abs(after.score - best.score) < EPS && keys.length < best.keys.length)
            best = { track, keys, score: after.score, scope, base, contextKey: root.PCG_ENCOUNTERS.create(save, now).cacheKey() };
        }
      }
      if (best) return best;
    }
    return null;
  }
  function opportunityPlan(proposal, save, options = {}) {
    const rules = root.PCG_BERRIES, now = options.now ?? Date.now();
    const wait = reason => ({ ready: false, reason });
    if (!proposal || !save || proposal.scope !== rules.scope(save)) return wait('等待遭遇果拓展方案');
    const base = root.PCG_ROAD_SHINY.wildBase(save).base, track = proposal.track;
    if (base < proposal.base || base >= track.K || !root.PCG_TRACKING_CONTROLLER.source(track, save, base))
      return wait('拓展方案来源或进度已变化，等待重新规划');
    const pending = proposal.keys.filter(key => rules.active(save, rules.catalog[key].family, now)?.key !== key);
    for (const key of pending) {
      const family = rules.catalog[key].family, managed = (options.selected || []).find(k => rules.catalog[k]?.family === family);
      if (rules.active(save, family, now) || managed && managed !== key || rules.count(save, key) <= 0)
        return wait('果子管理选择、库存或当前效果已变化，取消旧拓展方案');
    }
    const projected = project(save, pending, now), result = evaluate(track, projected, now);
    if (!result.catchable || result.score <= 0) return wait('拓展方案已失效，等待重新扫描');
    if (!pending.length) return { ready: false, confirmed: true, reason: '遭遇果已确认生效，重新读取真实候选' };
    const entry = (track.entries || [track.entryK]).find(k => k >= base);
    const eta = options.etaFor?.(track.K - base);
    if (eta?.[1] > 50 * 60000) return wait('拓展目标较远，暂缓消耗遭遇果');
    if (!eta && (!Number.isFinite(entry) || entry - base > Math.max(10, options.lead || 5)))
      return wait('已找到可补图鉴拓展目标' + track.name + '，等待测速或临近入图再吃果');
    const key = pending[0];
    if ((options.retryAt?.[key] || 0) > now) return wait('拓展方案等待树果操作冷却');
    return { ready: true, key, keys: pending, reason: '当前无可执行补图鉴目标，使用' + rules.catalog[key].name +
      '后可尝试追踪' + track.name + '；生效前不作为真实候选' };
  }
  root.PCG_TARGET_BERRIES = { project, evaluate, choose, create, discover, opportunityPlan };
})(typeof window !== 'undefined' ? window : globalThis);
