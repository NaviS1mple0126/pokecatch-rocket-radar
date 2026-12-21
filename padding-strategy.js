// 策略与测速只消费只读快照，样本保存在插件内存，不试进图或恢复游戏存档。
(function (root) {
  'use strict';
  const defaults = Object.freeze({ mode: 'income', chapter: -1, cutoff: 'grass' });
  const ordinary = node => node?.type === 'wild' && !node.phenom && !node.event && !node.way &&
    !node.special && !node.megaRaid && !node.static && !node.roam;
  function segment(nodes = [], policy = 'opening') {
    let end = -1, count = 0;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (ordinary(n)) { end = i; count++; }
      else if (policy === 'opening') {
        if (count || !['heal', 'item', 'loot', 'chest', 'berry', 'candy'].includes(n?.type)) break;
      } else if (policy === 'items' && ['item', 'loot', 'chest'].includes(n?.type)) end = i;
    }
    return { end, count };
  }
  function normalize(value = {}) {
    const mode = ['income', 'speed', 'custom'].includes(value.mode) ? value.mode : 'income';
    return { mode,
      chapter: Number.isInteger(value.chapter) ? value.chapter : -1,
      cutoff: mode === 'speed' ? value.cutoff === 'compare' ? 'compare' : 'opening'
        : value.cutoff === 'items' ? 'items' : 'grass' };
  }
  function available(save, engine, ch, excluded = new Set()) {
    const d = root.PC_ENCOUNTER_DATA, def = d.chapters[ch];
    if (!Number.isInteger(ch) || ch < 0 || !def || def.league || excluded.has(ch) ||
      ch > (save.adv?.unlocked ?? save.adv?.chapter ?? -1)) return false;
    if (save.link?.to && def.region !== (save.link.side === 'to' ? save.link.to : save.link.from)) return false;
    // 只在速度模式/指定重开时选稳定普通章节，收益模式可留在已经正常进入的图。
    if (d.megaRules.some(rule => rule.ch === ch)) return false;
    const nodes = engine.nodes(ch);
    return nodes.some(n => n.type === 'wild' || !n.type) &&
      !nodes.some(n => n.megaRaid || n.special || n.event || n.static || n.roam);
  }
  function candidates(save, engine, excluded) {
    return [...new Set([save.adv?.chapter, 31, 48, 14, 1, ...root.PC_ENCOUNTER_DATA.chapters.map((_, ch) => ch)])]
      .filter(ch => available(save, engine, ch, excluded)).slice(0, 3);
  }
  function context(save, now) {
    const team = Array.isArray(save.team) ? save.team : [];
    const mons = team.map(uid => {
      const mon = save.mons?.find(m => m.uid === uid);
      return mon ? [uid, mon.id, mon.iv, mon.moves, mon.item] : uid;
    });
    const buffs = Object.entries(save.buffs || {}).filter(([, b]) => b?.until > now)
      .map(([family, b]) => [family, b.key, b.side]).sort();
    return JSON.stringify([root.PCG_BERRIES.scope(save), save.adv?.speed ?? 1, save.adv?.capture,
      mons, save.road, buffs]);
  }
  function xp(save) {
    const mons = (save.team || []).map(uid => save.mons?.find(m => m.uid === uid));
    return mons.length && mons.every(m => m && Number.isFinite(m.xp)) ? mons.reduce((n, m) => n + m.xp, 0) : null;
  }
  function create(clock = Date.now) {
    let key = '', cycle = null, pool = null, synced = null, second = -1;
    const samples = new Map(), layouts = new Map();
    function sync(save) {
      const tick = Math.floor(clock() / 1000);
      if (save === synced && tick === second) return;
      synced = save; second = tick;
      const next = context(save, clock());
      if (next !== key) { key = next; cycle = null; pool = null; samples.clear(); layouts.clear(); }
    }
    function begin(save, policy, startedAt = clock()) {
      sync(save);
      const battle = save.adv.battle;
      const base = battle?.kind === 'wild' && Number.isInteger(battle.wk) ? Math.min(save.wildN, battle.wk) : save.wildN;
      cycle = { chapter: save.adv.chapter, base, at: startedAt, money: save.money,
        xp: xp(save), levels: (save.team || []).map(uid => save.mons?.find(m => m.uid === uid)?.level).join(','),
        policy, runs: save.adv.runs };
    }
    function finish(save, policy, chapter = save.adv?.chapter) {
      sync(save);
      const current = cycle; cycle = null;
      if (!current || current.chapter !== chapter || current.policy !== policy ||
        save.adv?.battle || root.PCG_MAP_ACTIONS.settling(save.adv) || clock() - current.at < 1000 ||
        save.wildN - current.base < 1 || clock() - current.at > 600000) return false;
      const elapsed = clock() - current.at;
      const count = save.wildN - current.base, experience = xp(save);
      const levels = (save.team || []).map(uid => save.mons?.find(m => m.uid === uid)?.level).join(',');
      const row = { at: clock(), elapsed, count,
        money: Number.isFinite(save.money) && Number.isFinite(current.money) && save.money >= current.money ? save.money - current.money : null,
        xp: levels === current.levels && experience != null && current.xp != null && experience >= current.xp ? experience - current.xp : null };
      const id = current.chapter + ':' + policy;
      samples.set(id, [...(samples.get(id) || []), row].slice(-20));
      if (samples.size > 24) samples.delete(samples.keys().next().value);
      return true;
    }
    function stats(ch, policy = 'grass') {
      const rows = (samples.get(ch + ':' + policy) || []).filter(s => clock() - s.at <= 600000);
      const elapsed = rows.reduce((n, s) => n + s.elapsed, 0), count = rows.reduce((n, s) => n + s.count, 0);
      const rate = metric => rows.length && rows.every(s => s[metric] != null)
        ? rows.reduce((n, s) => n + s[metric], 0) * 60000 / elapsed : null;
      return { chapter: ch, rounds: rows.length, elapsed, ready: rows.length >= 2 && count >= 6 && elapsed >= 15000,
        perMinute: elapsed > 0 ? count * 60000 / elapsed : null, money: rate('money'), xp: rate('xp') };
    }
    function decide(save, engine, excluded, remaining, margin, policy = 'grass', currentPolicy = policy === 'compare' ? 'opening' : policy) {
      pool ||= candidates(save, engine, excluded);
      const usable = ch => available(save, engine, ch, excluded) &&
        (!['opening', 'compare'].includes(policy) || layouts.get(ch)?.opening.count !== 0);
      let choices = pool.filter(usable);
      if (!choices.length) { pool = candidates(save, engine, excluded); choices = pool.filter(usable); }
      const current = save.adv.chapter;
      if (!choices.length) return { chapter: null, measuring: false, reason: 'unavailable' };
      const atBoundary = !save.adv.battle;
      const policies = policy === 'compare' ? ['opening', 'grass'] : [policy];
      const profiles = policies.flatMap(p => choices.map(ch => ({ chapter: ch, policy: p, ...stats(ch, p) })));
      const best = profiles.filter(s => s.ready).sort((a, b) => b.perMinute - a.perMinute)[0];
      const live = stats(current, currentPolicy);
      // 明确选择速度优先才正常进入候选图采样，距离不足不再探图。
      const canMeasure = remaining > margin + profiles.reduce((n, p) => n +
        Math.max(6, (layouts.get(p.chapter)?.[p.policy]?.count ?? engine.nodes(p.chapter).length) * 2), 0) + 20;
      const unmeasured = profiles.find(s => !s.ready);
      if (canMeasure && unmeasured && atBoundary) return { chapter: unmeasured.chapter, policy: unmeasured.policy, measuring: true, reason: 'measure' };
      if (!choices.includes(current)) return { chapter: best?.chapter ?? choices[0], policy: best?.policy ?? policies[0], measuring: false, reason: 'fallback' };
      if (best && live.ready && best.perMinute >= live.perMinute * 1.2 &&
        remaining * (1 / live.perMinute - 1 / best.perMinute) * 60000 > 10000) {
        return { chapter: best.chapter, policy: best.policy, measuring: false, reason: 'faster' };
      }
      return { chapter: current, policy: currentPolicy, measuring: false, reason: canMeasure ? 'keep' : 'distance' };
    }
    const choose = (...args) => decide(...args).chapter;
    function describe(ch, policy) {
      const s = stats(ch, policy);
      if (!s.rounds) return '完整循环测量中，暂无可比较样本';
      const fmt = n => n == null ? '待核对' : n.toFixed(1);
      const progress = s.ready ? '可比较' : `至少2轮、观测${Math.floor(s.elapsed / 1000)}/15秒`;
      return `${s.rounds}轮实测（${progress}） ${fmt(s.perMinute)} 遭遇/分钟 · 经验 ${fmt(s.xp)}/分钟 · 金钱净增 ${fmt(s.money)}/分钟`;
    }
    function comparison(ch, remaining, policy, comparePolicies = false) {
      const current = stats(ch, policy);
      return [...samples.keys()].map(id => { const [chapter, p] = id.split(':'); return { ...stats(Number(chapter), p), policy: p }; })
        .filter(s => s.ready && (comparePolicies ?
          ['opening', 'grass'].includes(s.policy) : s.policy === policy))
        .filter(s => s.chapter !== ch || s.policy !== policy).map(s => ({ ...s,
          savedSeconds: current.ready ? remaining * 60 * (1 / current.perMinute - 1 / s.perMinute) : null }));
    }
    return { sync, begin, finish, stats, decide, choose, describe, comparison,
      observeLayout(ch, nodes) {
        if (layouts.get(ch)?.nodes === nodes) return;
        layouts.set(ch, { nodes, opening: segment(nodes), grass: segment(nodes, 'grass') });
        if (layouts.size > 24) layouts.delete(layouts.keys().next().value);
      },
      reset: () => { cycle = null; pool = null; },
      get cycling() { return !!cycle; } };
  }
  root.PCG_PADDING_STRATEGY = { defaults, normalize, available, candidates, ordinary, segment, create };
})(typeof window !== 'undefined' ? window : globalThis);
