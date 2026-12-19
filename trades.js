// NPC 挂单只读分析：无接取到期退回不计次，额度归发布日，不预测真实玩家行为。
(function (root) {
  'use strict';
  const data = root.PC_TRADE_DATA, config = data.world;
  const species = data.species;
  const formsByBase = new Map();
  for (const [id, row] of Object.entries(species)) if (Number(id) !== row.base) {
    if (!formsByBase.has(row.base)) formsByBase.set(row.base, []);
    formsByBase.get(row.base).push(Number(id));
  }
  const base = id => species[id]?.base ?? Number(id);
  const tier = id => species[id]?.tier;
  const name = id => root.PC_DATA[id]?.n || root.PC_DATA[base(id)]?.n || '#' + id;
  const paris = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
  function dayKey(now) {
    const parts = Object.fromEntries(paris.formatToParts(now).map(p => [p.type, p.value]));
    return parts.year + '-' + parts.month + '-' + parts.day;
  }
  function nextDay(now) {
    const day = dayKey(now);
    let lo = now, hi = now + 26 * 3600000;
    while (hi - lo > 1000) {
      const mid = Math.floor((hi + lo) / 2);
      if (dayKey(mid) === day) lo = mid; else hi = mid;
    }
    return hi;
  }
  function offers(save) {
    const rows = [...(Array.isArray(save.worldOuts) ? save.worldOuts : []), save.tradeOut].filter(Boolean);
    const seen = new Set();
    return rows.filter(o => {
      const key = o.id || o.mon?.uid || o;
      if (seen.has(key)) return false;
      seen.add(key); return true;
    });
  }
  function openRegions(save) {
    const open = new Set(data.regions.filter(r => r.open).map(r => r.key));
    for (const key of save.travel?.to || []) open.add(key === 'kanto2' ? 'johto' : key);
    if (save.link) { open.add(save.link.from); open.add(save.link.to); }
    // 兼容旧存档：已到达的章节证明该地区已经开放。
    const reached = Math.max(0, Number(save.adv?.unlocked ?? save.adv?.chapter ?? 0));
    for (const c of data.chapters.slice(0, reached + 1)) open.add(c.region);
    return open;
  }
  function familyRoot(id) {
    const seen = new Set();
    while (data.prevo[id] && !data.prevo[id].family && !seen.has(id)) {
      seen.add(id); id = data.prevo[id].from;
    }
    return id;
  }
  function questAllowed(save, id, shiny = true) {
    const c = data.online;
    if (shiny && c.NO_SHINY.includes(Number(id))) return false;
    if (!c.QUEST.includes(Number(id))) return true;
    if (data.solo && save.dex?.[id]?.n === 1 && !data.oneOnly.includes(Number(id))) return true;
    const key = data.quests[id] ?? data.quests[familyRoot(Number(id))];
    return !!(shiny && c.QUEST_SHINY && key && save.adv?.gifts?.[key]);
  }
  function tradableSpecies(save, id, shiny = true) {
    const row = species[id];
    return !!row && row.tier <= 2 && !row.legend && !row.unique && !row.mega && questAllowed(save, id, shiny);
  }
  function shinyGot(save, id) {
    return !!save.dex?.[id]?.shiny || (formsByBase.get(Number(id)) || []).some(form => save.dex?.[form]?.shiny);
  }
  const normalCaught = (save, id) => [Number(id), base(id)].some(n => save.dex?.[n]?.n === 1);
  const HOUR = 3600000;
  const moods = ['冷清', '平稳', '活跃', '火爆'];
  const hourly = new Map();
  // 全服按 UTC 整点确定市场。活动只覆盖配置中列出的具体日期和小时。
  function market(at) {
    const hour = Math.floor(at / HOUR);
    if (hourly.has(hour)) return hourly.get(hour);
    const start = hour * HOUR;
    const golden = config.SHINY_GOLDEN.includes(new Date(start).toISOString().slice(0, 13));
    let level = 3;
    if (!golden) {
      let seed = 2166136261;
      for (const ch of 'mood:' + hour) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
      seed = (seed + 1831565813) | 0;
      let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      let sample = ((x ^ (x >>> 14)) >>> 0) / 4294967296;
      level = config.SHINY_MOOD.findIndex(([weight]) => {
        if (sample < weight) return true;
        sample -= weight;
        return false;
      });
      if (level < 0) level = 1;
    }
    const [, multiplier, speed] = config.SHINY_MOOD[level];
    const rates = config.SHINY_ASK_DEMAND.map(ask => Math.min(0.95, ask * multiplier));
    const result = { start, end: start + HOUR, level, label: moods[level], golden, multiplier, speed, rates };
    if (hourly.size >= 72) hourly.clear();
    hourly.set(hour, result);
    return result;
  }
  // 等待在发布时确定，接取按 ready 所在小时判定。超出上限的抖动全部落在第 175 分钟。
  function estimate(raw, bars, at) {
    const minutes = Math.max(config.SHINY_MIN, raw * config.SHINY_SLOW) / market(at).speed;
    const low = minutes * (1 - config.JITTER), high = minutes * (1 + config.JITTER);
    const cap = config.SHINY_LIFE - 5;
    const minMinutes = Math.min(low, cap), maxMinutes = Math.min(high, cap);
    let weighted = 0;
    for (let from = low; from < maxMinutes;) {
      const slot = market(at + from * 60000);
      const to = Math.min(maxMinutes, (slot.end - at) / 60000);
      weighted += slot.rates[bars] * (to - from);
      from = to;
    }
    if (high > cap) weighted += market(at + cap * 60000).rates[bars] * (high - Math.max(low, cap));
    return { minutes, minMinutes, maxMinutes, expiryMinutes: config.SHINY_LIFE,
      probability: Math.min(0.95, weighted / (high - low)) };
  }
  function recommendation(wait, now, resetAt) {
    // 排序可短暂缓存，卡片与建议则使用同一秒的等待分布。
    const current = estimate(wait.raw, wait.bars, now).probability;
    let best = { at: now, probability: current };
    // 比较本发布日接下来六小时的十分钟整点，避免把明日额度算进来。
    const limit = Math.min(now + 6 * HOUR, resetAt - 1);
    for (let at = (Math.floor(now / 600000) + 1) * 600000; at <= limit; at += 600000) {
      const { probability } = estimate(wait.raw, wait.bars, at);
      if (probability > best.probability + 0.0005) best = { at, probability };
    }
    return { ...best, current };
  }
  function monScore(mon) {
    const values = Object.values(mon.ivs || {});
    const iv = values.length ? values.reduce((s, n) => s + n, 0) / (31 * values.length) : 0.5;
    return (species[mon.id]?.score ?? NaN) * (0.9 + 0.2 * Math.min(100, mon.level || 1) / 100) * (0.9 + 0.2 * iv);
  }
  function timing(mon, want, now = Date.now()) {
    if (!species[mon?.id] || !species[want]) return null;
    const raw = Math.max(config.MIN, config.BASE * (monScore({ id: want, level: mon.level, ivs: null }) / monScore(mon)) ** config.K);
    if (raw > config.MAX) return { possible: false, bars: 0, raw, probability: 0 };
    const bars = raw <= 5 ? 3 : raw <= 20 ? 2 : 1;
    if (mon.shiny) return { possible: true, raw, bars, ...estimate(raw, bars, now) };
    const minMinutes = raw * (1 - config.JITTER), maxMinutes = raw * (1 + config.JITTER);
    return { possible: true, raw, bars, minutes: raw, minMinutes, maxMinutes, expiryMinutes: config.MAX,
      probability: Math.min(1, (config.MAX - minMinutes) / (maxMinutes - minMinutes)) };
  }
  function quota(save, now) {
    const badges = save.adv?.badges || [];
    const caps = [2 + ['Maître Johto', 'Maître Sinnoh', 'Maître Kalos'].filter(b => badges.includes(b)).length, 2, 1];
    const day = dayKey(now), counts = save.worldDay?.d === day && Array.isArray(save.worldDay.ns) ? save.worldDay.ns : [];
    const pending = offers(save).filter(o => o.world && o.mon?.shiny && postingDay(o, now) === day);
    const resetPending = !save.worldReset1912;
    return caps.map((cap, t) => {
      const used = Math.max(0, Number(counts[t]) || 0), reserved = pending.filter(o => tier(o.mon.id) === t).length;
      return { tier: t, cap, used, reserved, resetPending, remaining: Math.max(0, cap - used),
        available: resetPending ? 0 : Math.max(0, cap - used - reserved) };
    });
  }
  // 缺失 day 的旧报价按原生当前日兼容，不从 ready 或本地时间推断发布日。
  function postingDay(offer, now) {
    if (!offer.day) return dayKey(now);
    if (typeof offer.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(offer.day) || offer.day > dayKey(now)) return null;
    const stamp = Date.parse(offer.day + 'T12:00:00Z');
    return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === offer.day ? offer.day : null;
  }
  function offerGuidance(row) {
    if (row.phase === 'sending') return { ...row, action: 'review', guidance: '发布尚未完成，等待游戏保存后再核对。' };
    if (row.phase === 'due') return { ...row, action: 'settle', guidance: row.state === 'expired'
      ? '已到退回时间，请在游戏中确认宝可梦归还；到期未成交不计次，游戏会退回已记录的发布费。'
      : '已到预计匹配时间，请在游戏中确认结算；当前记录尚不能作为已成交凭证。' };
    if (!row.withdrawWindowOpen) return { ...row, action: 'review', guidance: '请在游戏中确认报价状态，等待数据完整后再判断。' };
    if (row.state === 'returning') {
      return { ...row, action: 'return', guidance: '建议等待到期退回，不扣次数并退还已记录的发布费。手动撤回可腾出挂单槽，但不退费。' };
    }
    if (row.state === 'accepted') return { ...row, action: 'wait', guidance: '建议保留并等待匹配；预计能被接取，实际成交以游戏结算为准。' };
    return { ...row, action: 'review', guidance: row.state === 'quota'
      ? '请核对发布日的实际额度；撤回只释放占位，不返还已结算次数。'
      : '目标尚未确认，请先在游戏中核对。' };
  }
  function inspectOffer(save, offer, now, quotas = quota(save, now)) {
    const t = tier(offer.mon?.id), q = quotas[t];
    const timestamp = value => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0;
    const row = { id: offer.id || offer.mon?.uid || '', give: offer.mon?.id, want: offer.want === 0 ? offer.anyId : offer.want,
      mystery: offer.want === 0, shiny: !!offer.mon?.shiny, ready: timestamp(offer.ready), expires: timestamp(offer.expires),
      state: 'unknown', verdict: 'unknown', phase: 'unknown', result: '无法判断',
      detail: '仅支持 NPC 本地报价，玩家交换由对方决定。', quotaRisk: false,
      postedDay: postingDay(offer, now), legacyDay: !offer.day, currentDay: postingDay(offer, now) === dayKey(now),
      withdrawUntil: 0, withdrawWindowOpen: false, urgent: false };
    if (!offer.world) return offerGuidance(row);
    if (!species[row.give] || !row.expires || !offer.id) {
      return offerGuidance({ ...row, detail: '报价字段不完整，等待游戏保存后再读取。' });
    }
    // 已保存的 no 优先。新版挂单在匹配时才比较发布时保存的随机值和该小时阈值。
    const timed = row.ready > 0 && row.ready < row.expires && row.ready <= 8640000000000000;
    let unmatched = !!offer.no;
    if (row.shiny && timed && !offer.sending && (offer.ask != null || offer.roll != null || offer.dem != null)) {
      const validAsk = Number.isFinite(offer.ask) && offer.ask >= 0 && offer.ask <= 1;
      if (validAsk) {
        row.market = market(row.ready);
        row.threshold = Math.min(0.95, offer.ask * row.market.multiplier);
      }
      if (offer.no == null) {
        if (!validAsk || !Number.isFinite(offer.roll) || offer.roll < 0 || offer.roll >= 1) {
          return offerGuidance({ ...row, detail: '接取判定数据不完整，等待游戏保存后核对。' });
        }
        unmatched = offer.roll >= row.threshold;
      }
    }
    const canMatch = !unmatched && timed;
    row.withdrawUntil = canMatch ? row.ready : row.expires;
    row.phase = offer.sending ? 'sending' : now >= row.withdrawUntil ? 'due' : 'pending';
    row.withdrawWindowOpen = row.phase === 'pending';
    row.urgent = row.withdrawWindowOpen && row.withdrawUntil - now <= 60000;
    if (offer.sending) return offerGuidance({ ...row, result: '发布处理中', detail: '报价正在发布，当前判定暂不作为撤回依据。' });
    if (unmatched) row.verdict = 'unmatched';
    else if (row.want && species[row.want] && canMatch) row.verdict = 'accepted';
    if (!canMatch) return offerGuidance({ ...row, state: row.phase === 'due' ? 'expired' : 'returning', result: '预计到期退回，不计次',
      detail: unmatched ? '按本笔挂单记录预计无人接取，跨整点后仍按原匹配时刻计算。'
        : '未保存到期前的有效匹配时间，预计等待到期退回；未成交不计次。' });
    if (row.verdict === 'unknown') return offerGuidance({ ...row, detail: '目标物种无法确认，以游戏结算为准。' });
    if (row.shiny && !row.postedDay) return offerGuidance({ ...row, result: '发布日待核对', detail: '报价日期字段异常，无法核对每日额度；请以游戏状态为准。' });
    if (row.shiny && q?.resetPending) return offerGuidance({ ...row, result: '等待游戏完成补偿重置',
      detail: '尚未读到本次补偿迁移标记，请先打开游戏交换页并等待保存；插件不会修改或归零次数。' });
    row.quotaRisk = !!(row.shiny && row.currentDay && q && q.reserved > q.remaining);
    if (row.shiny && row.currentDay && q?.remaining === 0) return offerGuidance({ ...row, state: 'quota', result: '发布日次数已用完',
      detail: '该挂单属于当前巴黎日期，实际成交仍需发布日剩余额度；不会因无人接取而扣次。' });
    return offerGuidance({ ...row, state: 'accepted', result: '预计可匹配，尚未成交',
      detail: row.quotaRisk ? '同档待结算数超过剩余次数，实际结算顺序可能导致次数不足退回。'
        : row.shiny && !row.currentDay ? '属于此前发布日的挂单，不占今天额度；仍需在游戏中确认实际成交。'
          : '预计通过本地接取判定，仍需满足发布日额度与存档同步条件。' });
  }
  function onCurrentSide(save, mon) {
    if (!save.link) return true;
    const group = region => region === save.link.to ? 'to' : 'from';
    const native = species[mon.id]?.region;
    return group(mon.reg || native || 'kanto') === save.link.side && group(native) === save.link.side;
  }
  function dexGain(id, known, visited = new Set()) {
    if (visited.has(id)) return 0;
    visited.add(id);
    let best = 0;
    for (const evo of data.evolutions[id] || []) best = Math.max(best, dexGain(evo.to, known, visited));
    visited.delete(id);
    return (known.has(id) ? 0 : 1) + best;
  }
  function giveCandidates(save) {
    const busy = new Set(offers(save).map(o => o.mon?.uid));
    const rows = [...(save.mons || []), ...(save.pension?.mons || []).map(r => r.mon)].filter(Boolean);
    const copies = new Map();
    for (const mon of rows) if (mon.shiny) copies.set(mon.id, (copies.get(mon.id) || 0) + 1);
    const seen = new Set();
    return rows.filter(mon => {
      if (!mon.uid || seen.has(mon.uid)) return false;
      seen.add(mon.uid);
      if (!mon.shiny || mon.fav || busy.has(mon.uid) || !tradableSpecies(save, mon.id) || !onCurrentSide(save, mon)) return false;
      if (save.team?.length === 1 && save.team[0] === mon.uid) return false;
      return true;
    }).map(mon => ({ mon, onlyCopy: copies.get(mon.id) === 1, teamMember: !!save.team?.includes(mon.uid) }));
  }
  function plan(save, now) {
    const qs = quota(save, now), regions = openRegions(save), known = root.PCG_SAVE.shinyDexIds(save), resetAt = nextDay(now);
    const current = market(now);
    const forecast = Array.from({ length: 6 }, (_, i) => market(current.end + i * HOUR));
    const targets = Object.keys(species).map(Number).filter(id => tradableSpecies(save, id) && regions.has(species[id].region) && normalCaught(save, id) && !shinyGot(save, id));
    const best = new Map(), giveaways = giveCandidates(save);
    const wallet = Number.isFinite(Number(save.money)) ? Math.max(0, Number(save.money)) : 0;
    const seenPairs = new Set();
    for (const { mon, onlyCopy, teamMember } of giveaways) {
      const t = tier(mon.id), q = qs[t];
      if (!q?.available) continue;
      for (const want of targets) {
        if (tier(want) !== t || mon.id === want || !onCurrentSide(save, { id: want, reg: mon.reg })) continue;
        const wait = timing(mon, want, now);
        if (!wait?.possible) continue;
        const probability = wait.probability;
        const gain = dexGain(want, known);
        const fee = Math.round(Math.round(data.online.FEE[t] * data.online.SHINY_FEE) / 2);
        const row = { give: mon.id, uid: mon.uid, want, tier: t, onlyCopy, teamMember, rank: mon.rank || 0,
          probability, wait, gain, expectedGain: gain * probability, fee,
          maxPaidPosts: fee > 0 ? Math.floor(wallet / fee) : 0,
          crossesReset: now + wait.maxMinutes * 60000 >= resetAt, affordable: wallet >= fee };
        const previous = best.get(want);
        // 同一目标先保护唯一、已培养和队伍精灵，再按当前发布的接取率和等待时间比较。
        const cost = Number(onlyCopy) * 1000000 + row.rank * 10000 + Number(teamMember) * 1000 + (1 - probability) * 500 + wait.maxMinutes / 1000;
        if (!previous || cost < previous.cost) best.set(want, { ...row, cost });
        seenPairs.add(mon.id + ':' + want);
      }
    }
    const rows = [...best.values()].sort((a, b) => Number(b.affordable) - Number(a.affordable) || b.expectedGain - a.expectedGain || Number(a.onlyCopy) - Number(b.onlyCopy) || a.rank - b.rank || a.wait.minutes - b.wait.minutes || a.want - b.want);
    return { rows, quotas: qs, current, forecast, giveCount: giveaways.length, targetCount: targets.length, pairs: seenPairs.size,
      slots: Math.max(0, config.OFFERS - offers(save).length), resetAt, day: dayKey(now) };
  }
  let cached = null;
  function state(save, now = Date.now()) {
    if (!save || typeof save !== 'object') return { ready: false };
    const day = dayKey(now);
    const bucket = Math.floor(now / 30000);
    if (!cached || cached.save !== save || cached.day !== day || cached.bucket !== bucket) cached = { save, day, bucket, plan: plan(save, now) };
    return { ready: true, ...cached.plan, now, pending: offers(save).map(o => inspectOffer(save, o, now, cached.plan.quotas)) };
  }
  root.PCG_TRADES = { state, plan, market, recommendation, timing, monScore, quota, inspectOffer, offers, shinyGot, normalCaught,
    questAllowed, tradableSpecies, openRegions, giveCandidates, dexGain, dayKey, nextDay, postingDay, name, tier };
})(typeof window !== 'undefined' ? window : globalThis);
