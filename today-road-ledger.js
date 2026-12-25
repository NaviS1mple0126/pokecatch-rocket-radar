// 普通路闪真实累计值的本地日账本。输入仅限匿名账号、背包、北京时间与两个计数器。
(function (root) {
  'use strict';
  const RETENTION = 7, MAX_ACCOUNTS = 8, MAX_GAPS = 16, CONTINUITY = 5000, OWNER_LEASE = 10000;
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  function dateKey(at) {
    if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime())) return null;
    const p = Object.fromEntries(formatter.formatToParts(at).map(({ type, value }) => [type, value]));
    return p.year + '-' + p.month + '-' + p.day;
  }
  function earliestDay(day) {
    return new Date(Date.parse(day + 'T00:00:00Z') - (RETENTION - 1) * 86400000).toISOString().slice(0, 10);
  }
  // 从实际时刻反向查找北京时间当日零点，与设备所在时区无关。
  function dayStart(at) {
    const key = dateKey(at);
    let lo = at - 26 * 3600000, hi = at;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (dateKey(mid) === key) hi = mid; else lo = mid;
    }
    return hi;
  }
  function nextDayStart(at) {
    const key = dateKey(at);
    let lo = at, hi = at + 26 * 3600000;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (dateKey(mid) === key) lo = mid; else hi = mid;
    }
    return hi;
  }
  function empty() { return { version: 2, accounts: {} }; }
  function unknown(day = null) {
    return { dayKey: day, encounters: null, caught: null, coverageStart: null, coverageEnd: null,
      gaps: [], confidence: 'unknown', missedTargets: null };
  }
  function summary(day, d) {
    return !d ? unknown(day) : { dayKey: day, encounters: d.encounters, caught: d.caught,
      coverageStart: d.coverageStart, coverageEnd: d.coverageEnd, gaps: d.gaps.map(x => ({ ...x })),
      confidence: d.gaps.length ? 'partial' : 'observed', missedTargets: null };
  }
  function newDay(at) {
    return { encounters: 0, caught: 0, coverageStart: at, coverageEnd: at, gaps: [] };
  }
  function gap(d, reason, from, to, excluded) {
    if (!d) return;
    const previous = d.gaps.at(-1);
    if (previous && previous.reason === reason && previous.excluded === excluded && previous.to >= from) {
      previous.to = Math.max(previous.to, to); return;
    }
    if (d.gaps.length >= MAX_GAPS) {
      const last = d.gaps[MAX_GAPS - 1];
      d.gaps[MAX_GAPS - 1] = { reason: 'more-gaps', from: Math.min(last.from, from),
        to: Math.max(last.to, to), excluded: last.excluded || excluded };
      return;
    }
    d.gaps.push({ reason, from, to, excluded });
  }
  function copyAccount(a) {
    return a ? { water: a.water && { ...a.water }, touchedAt: a.touchedAt,
      days: Object.fromEntries(Object.entries(a.days).map(([k, d]) => [k, { ...d, gaps: d.gaps.map(x => ({ ...x })) }])) }
      : { water: null, touchedAt: 0, days: {} };
  }
  function cloneState(state) { return { version: 2, accounts: { ...state?.accounts } }; }
  // v1 按巴黎日汇总，无法从总数反推每次发生时刻。仅迁移观察区间完整落在同一北京日的总数；
  // 跨北京零点的旧汇总只保留缺口，不把其数值错误分配到任何一天。保留匿名账号及累计水位。
  function migrate(prior) {
    if (prior?.version === 2) return prior;
    const state = empty();
    if (prior?.version !== 1) return state;
    for (const [key, old] of Object.entries(prior.accounts || {})) {
      const a = { water: old.water && { ...old.water }, touchedAt: old.touchedAt, days: {} };
      const slice = (from, to, each) => {
        if (!natural(from) || !natural(to) || to < from || !dateKey(from) || !dateKey(to) ||
          to - from > 3 * 86400000) return;
        for (let at = from; at <= to;) {
          const k = dateKey(at), end = Math.min(to, nextDayStart(at) - 1);
          each(k, at, end);
          at = end + 1;
        }
      };
      const ensure = (k, from, to) => {
        const d = a.days[k] || (a.days[k] = newDay(from));
        d.coverageStart = Math.min(d.coverageStart, from);
        d.coverageEnd = Math.max(d.coverageEnd, to);
        return d;
      };
      for (const oldDay of Object.values(old.days || {})) {
        const from = oldDay.coverageStart, to = oldDay.coverageEnd;
        const exact = natural(oldDay.encounters) && natural(oldDay.caught) && dateKey(from) === dateKey(to);
        slice(from, to, (k, start, end) => {
          const d = ensure(k, start, end);
          if (exact && Number.isSafeInteger(d.encounters + oldDay.encounters) && Number.isSafeInteger(d.caught + oldDay.caught)) {
            d.encounters += oldDay.encounters;
            d.caught += oldDay.caught;
          } else gap(d, 'timezone-changed', start, end, true);
        });
        for (const g of oldDay.gaps || []) {
          slice(g.from, g.to, (k, start, end) => gap(ensure(k, start, end), g.reason, start, end, g.excluded));
        }
      }
      const last = dateKey(a.water?.gameTime);
      if (last) {
        const earliest = earliestDay(last);
        for (const k of Object.keys(a.days)) if (k < earliest || k > last) delete a.days[k];
      }
      if (a.water || Object.keys(a.days).length) state.accounts[key] = a;
    }
    return state;
  }
  function breakAccount(state, key, reason, tab) {
    const a = state.accounts[key];
    if (!a?.water || a.water.tab !== tab || a.water.broken && (a.water.broken !== 'unavailable' || reason === 'unavailable')) return false;
    const copy = copyAccount(a);
    copy.water.broken = reason;
    state.accounts[key] = copy;
    return true;
  }
  // 只有已通过真实同账号连续性、TabLock 和时区验证的样本才走累计路径。
  // 同账号全背包共用原生计数；切换背包不新增一套累计值。
  function observe(prior, sample) {
    const state = cloneState(prior), s = sample || {}, tab = s.tab;
    if (!natural(tab) || !Number.isFinite(s.observedAt)) return { state: prior, road: unknown(), changed: false };
    let changed = false;
    // 同标签切离账号、桥未就绪等不能继续旧账号的有效水位。
    for (const [key, a] of Object.entries(state.accounts)) {
      if (a.water?.tab === tab && key !== s.account && s.observedAt >= a.water.observedAt) {
        changed = breakAccount(state, key, s.account ? 'account-changed' : 'unavailable', tab) || changed;
      }
    }
    const old = s.account ? state.accounts[s.account] : null;
    const w = old?.water;
    if (w && s.observedAt < w.observedAt) return { state, road: unknown(), changed };
    if (!s.account || !s.scope || s.lost || !s.clockSure || !natural(s.gameTime) || !natural(s.met) || !natural(s.got)) {
      if (old) changed = breakAccount(state, s.account, s.lost ? 'tab-lost' : 'unavailable', tab) || changed;
      return { state, road: unknown(s.clockSure ? dateKey(s.gameTime) : null), changed };
    }
    const day = dateKey(s.gameTime);
    if (!day) return { state, road: unknown(), changed };
    if (w && w.tab !== tab && !w.broken && s.observedAt - w.observedAt < OWNER_LEASE) {
      // 第二个标签只读当前摘要。不争夺水位，也不把重叠数据叠加。
      return { state, road: unknown(day), changed };
    }
    const a = copyAccount(old), now = s.gameTime, since = w?.gameTime;
    const priorDay = w && dateKey(since);
    const rollback = w && (now < since || s.met < w.met || s.got < w.got);
    const reason = !w ? null : w.broken && w.broken !== 'unavailable' ? w.broken
      : w.tab !== tab ? 'owner-changed' : w.scope !== s.scope ? 'backpack-changed' : rollback ? 'watermark-rollback' : null;
    // 不把设备时间逆跳的记录归入更早的一天；先断开水位，恢复后再重建基线。
    if (w && now < since && day !== priorDay) {
      changed = breakAccount(state, s.account, 'watermark-rollback', tab) || changed;
      return { state, road: unknown(day), changed };
    }
    const d = a.days[day] || (a.days[day] = newDay(now));
    const next = { tab, scope: s.scope, gameTime: now, observedAt: s.observedAt, met: s.met, got: s.got,
      highMet: Math.max(w?.highMet ?? 0, s.met), highGot: Math.max(w?.highGot ?? 0, s.got), broken: null };
    if (w && day !== priorDay) {
      const midnight = dayStart(now);
      if (reason || w.broken || s.met !== w.met || s.got !== w.got || now - since > CONTINUITY) {
        if (a.days[priorDay]) gap(a.days[priorDay], 'day-boundary', since,
          Math.min(now, nextDayStart(since)), true);
        gap(d, 'day-boundary', midnight, now, true);
      } else {
        // 原生计数未变且真正连续跨零点，没有跨日归属歧义。
        d.coverageStart = Math.min(d.coverageStart, midnight);
      }
      changed = true;
    } else if (w && reason) {
      gap(d, reason, Math.min(since, now), Math.max(since, now), true);
      changed = true;
    } else if (w) {
      const met = s.met - Math.max(w.highMet ?? w.met, w.met), got = s.got - Math.max(w.highGot ?? w.got, w.got);
      // 回滚或换页后仍低于此前看到的高水位，无法判断“新遇见”还是重放，保守不累加。
      if (met < 0 || got < 0) { gap(d, 'below-watermark', since, now, true); changed = true; }
      const em = Math.max(0, met), cg = Math.max(0, got);
      if (Number.isSafeInteger(d.encounters + em) && Number.isSafeInteger(d.caught + cg)) {
        d.encounters += em; d.caught += cg;
      } else { gap(d, 'counter-overflow', since, now, true); changed = true; }
      if (w.broken === 'unavailable' || now - since > CONTINUITY) { gap(d, 'observation-gap', since, now, false); changed = true; }
      if (em || cg) changed = true;
    } else changed = true;
    d.coverageEnd = Math.max(d.coverageEnd, now);
    a.water = next; a.touchedAt = s.observedAt;
    const earliest = earliestDay(day);
    for (const k of Object.keys(a.days)) if (k < earliest) delete a.days[k];
    state.accounts[s.account] = a;
    // 当前可信游戏日用于统一裁剪其他账号，避免长期不用的账号过期明细仍留在物理存储。
    for (const [key, other] of Object.entries(state.accounts)) {
      if (key === s.account || !Object.keys(other.days).some(k => k < earliest)) continue;
      const clean = copyAccount(other);
      for (const k of Object.keys(clean.days)) if (k < earliest) delete clean.days[k];
      if (Object.keys(clean.days).length) state.accounts[key] = clean;
      else delete state.accounts[key];
      changed = true;
    }
    // 只保留有限账号的近7个自然日；从不持久化原始账号标识、昵称、个体 UID。
    const keys = Object.keys(state.accounts).sort((x, y) => state.accounts[y].touchedAt - state.accounts[x].touchedAt);
    for (const key of keys.slice(MAX_ACCOUNTS)) delete state.accounts[key];
    return { state, road: summary(day, d), changed };
  }
  function history(state, account, gameTime) {
    const day = dateKey(gameTime);
    if (!account || !day) return [];
    const days = state?.accounts?.[account]?.days || {}, earliest = earliestDay(day);
    return Object.keys(days).filter(k => k >= earliest && k <= day).sort().reverse().map(k => summary(k, days[k]));
  }
  function clear(state, sample) {
    const next = cloneState(state), key = sample?.account;
    if (!key || sample.lost || !sample.clockSure || !natural(sample.gameTime) || !natural(sample.met) || !natural(sample.got)) {
      return { state, road: unknown(), changed: false };
    }
    const w = next.accounts[key]?.water;
    if (w && (sample.observedAt < w.observedAt || sample.gameTime < w.gameTime)) return { state, road: unknown(), changed: false };
    if (w && w.tab !== sample.tab && !w.broken && sample.observedAt - w.observedAt < OWNER_LEASE) return { state, road: unknown(), changed: false };
    delete next.accounts[key];
    return observe(next, sample);
  }
  const api = { empty, migrate, dateKey, dayStart, unknown, observe, history, clear, RETENTION };
  root.PCG_TODAY_ROAD_LEDGER = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
