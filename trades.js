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
  function acceptance(save, id) {
    const t = tier(id), regions = openRegions(save);
    if (t == null || t > 2) return null;
    const pool = Object.keys(species).map(Number).filter(n => n < 10000 && base(n) === n && tier(n) === t && regions.has(species[n].region) && tradableSpecies(save, n));
    const have = pool.filter(n => shinyGot(save, n)).length;
    const coverage = pool.length ? have / pool.length : 0;
    const [high, low] = config.SHINY_ASK;
    return { tier: t, probability: high + (low - high) * coverage, have, total: pool.length, coverage };
  }
  function monScore(mon) {
    const values = Object.values(mon.ivs || {});
    const iv = values.length ? values.reduce((s, n) => s + n, 0) / (31 * values.length) : 0.5;
    return (species[mon.id]?.score ?? NaN) * (0.9 + 0.2 * Math.min(100, mon.level || 1) / 100) * (0.9 + 0.2 * iv);
  }
  function timing(mon, want) {
    if (!species[mon?.id] || !species[want]) return null;
    const raw = Math.max(config.MIN, config.BASE * (monScore({ id: want, level: mon.level, ivs: null }) / monScore(mon)) ** config.K);
    if (raw > config.MAX) return { possible: false, bars: 0, raw, minutes: null, landingProbability: 0 };
    const slow = mon.shiny ? config.SHINY_SLOW : 1;
    const minutes = mon.shiny ? Math.max(config.SHINY_MIN, raw * slow) : raw;
    const expiryMinutes = config.MAX * slow;
    const minMinutes = minutes * (1 - config.JITTER), maxMinutes = minutes * (1 + config.JITTER);
    const landingProbability = Math.max(0, Math.min(1, (expiryMinutes - minMinutes) / (maxMinutes - minMinutes)));
    return { possible: true, raw, minutes, minMinutes, maxMinutes, expiryMinutes, landingProbability,
      bars: minutes <= 5 * slow ? 3 : minutes <= 20 * slow ? 2 : 1 };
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
      ? '已到退回时间，请在游戏中确认宝可梦归还；未成交退回不计次，发布手续费不退。'
      : '已到预计匹配时间，请在游戏中确认结算；当前记录尚不能作为已成交凭证。' };
    if (!row.withdrawWindowOpen) return { ...row, action: 'review', guidance: '请在游戏中确认报价状态，等待数据完整后再判断。' };
    if (row.state === 'returning') {
      return { ...row, action: 'return', guidance: '可以等待到期自动退回，不会因无人接取扣次数；若要释放挂单槽，可在游戏中手动撤回。发布手续费不退，重发再次收费。' };
    }
    if (row.state === 'accepted') return { ...row, action: 'wait', guidance: '建议保留并等待匹配；本地接取判定通过不代表已经交割。' };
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
    // 无接取标记忽略原 ready；原生只在 expires 退回，不再在 ready 拒绝扣次。
    const canMatch = !offer.no && row.ready > 0 && row.ready < row.expires;
    row.withdrawUntil = canMatch ? row.ready : row.expires;
    row.phase = offer.sending ? 'sending' : now >= row.withdrawUntil ? 'due' : 'pending';
    row.withdrawWindowOpen = row.phase === 'pending';
    row.urgent = row.withdrawWindowOpen && row.withdrawUntil - now <= 60000;
    if (offer.sending) return offerGuidance({ ...row, result: '发布处理中', detail: '报价正在发布，当前判定暂不作为撤回依据。' });
    if (offer.no) row.verdict = 'unmatched';
    else if (row.want && species[row.want] && canMatch) row.verdict = 'accepted';
    if (!canMatch) return offerGuidance({ ...row, state: row.phase === 'due' ? 'expired' : 'returning', result: '预计到期退回，不计次',
      detail: offer.no ? '本笔挂单未命中本地自动接取判定，会保留到期；等待期间不会重新抽取，退回不消耗每日交易次数。'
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
          : '本地接取判定通过；仍需满足匹配时间、发布日额度与存档同步条件。' });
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
    const odds = [0, 1, 2].map(t => {
      const id = Object.keys(species).find(n => tier(n) === t && Number(n) < 10000);
      return acceptance(save, id);
    });
    const targets = Object.keys(species).map(Number).filter(id => tradableSpecies(save, id) && regions.has(species[id].region) && normalCaught(save, id) && !shinyGot(save, id));
    const best = new Map(), giveaways = giveCandidates(save);
    const wallet = Number.isFinite(Number(save.money)) ? Math.max(0, Number(save.money)) : 0;
    const seenPairs = new Set();
    for (const { mon, onlyCopy, teamMember } of giveaways) {
      const t = tier(mon.id), q = qs[t];
      if (!q?.available) continue;
      for (const want of targets) {
        if (tier(want) !== t || mon.id === want || !onCurrentSide(save, { id: want, reg: mon.reg })) continue;
        const wait = timing(mon, want);
        if (!wait?.possible) continue;
        const probability = odds[t].probability * wait.landingProbability;
        const gain = dexGain(want, known);
        const fee = Math.round(Math.round(data.online.FEE[t] * data.online.SHINY_FEE) / 2);
        const row = { give: mon.id, uid: mon.uid, want, tier: t, onlyCopy, teamMember, rank: mon.rank || 0,
          probability, acceptance: odds[t].probability, wait, gain, expectedGain: gain * probability, fee,
          maxPaidPosts: fee > 0 ? Math.floor(wallet / fee) : 0,
          averagePosts: probability > 0 ? 1 / probability : null, averageFee: probability > 0 ? fee / probability : null,
          crossesReset: now + wait.maxMinutes * 60000 >= resetAt, affordable: wallet >= fee };
        const previous = best.get(want);
        // 同一目标优先用多余、未培养的精灵；再比较等待时间。
        const cost = Number(onlyCopy) * 1000000 + row.rank * 10000 + Number(teamMember) * 1000 + wait.minutes;
        if (!previous || cost < previous.cost) best.set(want, { ...row, cost });
        seenPairs.add(mon.id + ':' + want);
      }
    }
    const rows = [...best.values()].sort((a, b) => Number(b.affordable) - Number(a.affordable) || b.expectedGain - a.expectedGain || Number(a.onlyCopy) - Number(b.onlyCopy) || a.rank - b.rank || a.wait.minutes - b.wait.minutes || a.want - b.want);
    return { rows, quotas: qs, odds, giveCount: giveaways.length, targetCount: targets.length, pairs: seenPairs.size,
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
  root.PCG_TRADES = { state, plan, acceptance, timing, monScore, quota, inspectOffer, offers, shinyGot, normalCaught,
    questAllowed, tradableSpecies, openRegions, giveCandidates, dexGain, dayKey, nextDay, postingDay, name, tier };
})(typeof window !== 'undefined' ? window : globalThis);
