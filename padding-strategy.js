// 策略与测速只消费只读快照，有效速度保存在扩展本地，不试进图或恢复游戏存档。
(function (root) {
  'use strict';
  const defaults = Object.freeze({ mode: 'speed', chapter: -1, cutoff: 'opening' });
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
  let widestRoute;function maxRouteWild(){return widestRoute??=Math.max(0,...root.PC_ENCOUNTER_DATA.chapters.map(c=>(c.routes||[]).reduce((n,r)=>n+(r.wild||0),0)));}
  function normalize(value = {}) {
    const mode = ['income', 'speed', 'custom', 'giant'].includes(value.mode) ? value.mode : 'speed';
    return { mode,
      chapter: mode === 'giant' ? 83 : Number.isInteger(value.chapter) ? value.chapter : -1,
      cutoff: ['opening', 'grass', 'items'].includes(value.cutoff) ? value.cutoff : mode === 'custom' ? 'grass' : 'opening' };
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
  // 静态路线只提供估算；已生成的实际节点优先用于判断草段。
  function ranked(save, engine, excluded, policy, layouts = new Map()) {
    const rows = [];
    for (let ch = 0; ch <= Math.min(save.adv.unlocked ?? save.adv.chapter, root.PC_ENCOUNTER_DATA.chapters.length - 1); ch++) {
      if (!available(save, engine, ch, excluded)) continue;
      const route = engine.nodes(ch), nodes = layouts.get(ch)?.nodes || route.map(n => n.type ? n : { ...n, type: 'wild' });
      const part = segment(nodes, policy);
      if (!part.count) continue;
      const level = route.reduce((n, r) => n + (r.lv?.[0] || 0), 0) / route.length;
      const score = part.count / (part.end + 2 + level / 100);
      rows.push({ ch, score });
    }
    return rows.sort((a, b) => b.score - a.score || Number(b.ch === save.adv.chapter) - Number(a.ch === save.adv.chapter) || a.ch - b.ch).map(r => r.ch);
  }
  function candidates(save, engine, excluded) { return ranked(save, engine, excluded, 'opening').slice(0, 3); }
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
    const storage = root.chrome?.storage?.local;
    let history = {}, revision = 0, testing = false, ranking = null, rankKey = '';
    function restore() {
      const id = ++revision, name = 'pcg.speed.' + key;
      history = {};
      Promise.resolve().then(() => storage?.get?.(name)).then(data => {
        if (id === revision) history = { ...data?.[name], ...history };
      }).catch(() => {});
    }
    function persist() {
      try { storage?.set?.({ ['pcg.speed.' + key]: history })?.catch?.(() => {}); } catch {}
    }
    function clear() { revision++; history = {}; samples.clear(); cycle = null; testing = false; persist(); }
    function fastest(save, engine, excluded, remaining, margin, policy) {
      const id = [save.adv.unlocked, save.adv.chapter, policy, ...excluded.keys()].join('|');
      if (!ranking || rankKey !== id) { ranking = ranked(save, engine, excluded, policy, layouts); rankKey = id; }
      const live = ranking.filter(ch => !excluded.has(ch));
      const rate = ch => Number(history[ch + ':' + policy]) || 0;
      const best = live.slice().sort((a, b) => rate(b) - rate(a))[0];
      const close = remaining <= margin + 30;
      if (testing && !close) {
        pool ||= live.slice(0, 3);
        const next = pool.find(ch => live.includes(ch) && !stats(ch, policy).ready);
        if (next != null) return { chapter: next, policy, measuring: true };
      }
      testing = false;
      return { chapter: close && live.includes(save.adv.chapter) ? save.adv.chapter : best ?? null, policy,
        reason: close ? 'distance' : rate(best) ? 'history' : 'estimate' };
    }
    function sync(save) {
      const tick = Math.floor(clock() / 1000);
      if (save === synced && tick === second) return;
      synced = save; second = tick;
      const next = context(save, clock());
      if (next !== key) { key = next; cycle = null; pool = null; samples.clear(); layouts.clear(); ranking = null; testing = false; restore(); }
    }
    function begin(save, policy, startedAt = clock()) {
      sync(save);
      const battle = save.adv.battle;
      const base = battle?.kind === 'wild' && Number.isInteger(battle.wk) ? Math.min(save.wildN, battle.wk) : save.wildN;
      cycle = { chapter: save.adv.chapter, base, at: startedAt, money: save.money,
        xp: xp(save), levels: (save.team || []).map(uid => save.mons?.find(m => m.uid === uid)?.level).join(','),
        policy, runs: save.adv.runs };
    }
    function finish(save, policy, chapter = save.adv?.chapter, expected) {
      sync(save);
      const current = cycle; cycle = null;
      if (!current || current.chapter !== chapter || current.policy !== policy ||
        save.adv?.battle || root.PCG_MAP_ACTIONS.settling(save.adv) || clock() - current.at < 1000 ||
        save.wildN - current.base < 1 || Number.isSafeInteger(expected)&&save.wildN-current.base!==expected || clock() - current.at > 600000) return false;
      const elapsed = clock() - current.at;
      const count = save.wildN - current.base, experience = xp(save);
      const levels = (save.team || []).map(uid => save.mons?.find(m => m.uid === uid)?.level).join(',');
      const row = { at: clock(), elapsed, count,
        money: Number.isFinite(save.money) && Number.isFinite(current.money) && save.money >= current.money ? save.money - current.money : null,
        xp: levels === current.levels && experience != null && current.xp != null && experience >= current.xp ? experience - current.xp : null };
      const id = current.chapter + ':' + policy;
      samples.set(id, [...(samples.get(id) || []), row].slice(-20));
      const result = stats(chapter, policy);
      if (result.ready) { history[id] = +result.perMinute.toFixed(2); persist(); }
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
    return { sync, begin, finish, stats, describe, comparison, fastest, clear, discardCycle:()=>{cycle=null;},
      get testing() { return testing; },
      toggleTest() { testing = !testing; pool = null; if (testing) samples.clear(); },
      records(policy) { return Object.entries(history).filter(([k]) => k.endsWith(':' + policy))
        .map(([k, speed]) => ({ chapter: Number(k.split(':')[0]), speed })).sort((a, b) => b.speed - a.speed); },
      observeLayout(ch, nodes) {
        if (layouts.get(ch)?.nodes === nodes) return;
        ranking = null;
        layouts.set(ch, { nodes, opening: segment(nodes), grass: segment(nodes, 'grass') });
        if (layouts.size > 24) layouts.delete(layouts.keys().next().value);
      },
      reset: (preserveTest=false) => { cycle = null; pool = null; ranking = null; if(!preserveTest)testing = false; },
      get cycling() { return !!cycle; } };
  }
  root.PCG_PADDING_STRATEGY = { defaults, maxRouteWild, normalize, available, candidates, ordinary, segment, create };
})(typeof window !== 'undefined' ? window : globalThis);
