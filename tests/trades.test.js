const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');
const upstream = require('./fixtures/trade-oracle.cjs');
const basis = require('./fixtures/trade-basis.json');
const ctx = load(), api = ctx.PCG_TRADES, data = ctx.PC_TRADE_DATA;
const now = Date.parse('2026-12-19T04:00:00Z');
const allRegions = data.regions.map(r => r.key);
const snapshot = extra => save({ worldReset1912: 1, mons: [], money: 20000000, team: [], travel: { to: allRegions }, ...extra });
const offer = extra => ({ id: 'world-123', world: true, mon: { uid: 'given', id: 10, shiny: true, level: 50 }, want: 13,
  ready: now + 1200000, expires: now + 10800000, ...extra });
function oracle() {
  const a = { CONFIG: { WORLD_TRADE: data.world }, EVOLUTIONS: data.evolutions, HABITATS: basis.habitats,
    FORMS: { baseOf: n => data.species[n]?.base ?? n }, Game: { DEX: Object.fromEntries(Object.entries(data.species).map(([id, row]) => [id, { ...row, stats: basis.stats[id] }])) } };
  return upstream.createScore(a);
}

const golden = Date.parse('2026-12-19T15:00:00Z');
test('整点热度对照公开规则，黄金活动按 UTC 日期限定，三格也有 95% 上限', () => {
  for (const [hour, level] of upstream.moods.entries()) {
    const at = Date.UTC(2026, 11, 19, hour);
    assert.equal(api.market(at).level, level);
    assert.equal(api.market(at + 3599999).level, level);
  }
  assert.equal(api.market(golden + 86400000).golden, false);
  assert.equal(api.market(golden).golden, true);
  assert.deepEqual(Array.from(api.market(golden).rates, p => Math.round(100 * p)), [0, 45, 95, 95]);
  assert.deepEqual(Array.from(api.market(golden + 3600000).rates, p => Math.round(1000 * p)), [0, 45, 120, 210]);
});
test('形态仍计入已收录，图鉴覆盖率不改变同一闪光挂单的接取率', () => {
  assert.ok(api.shinyGot(snapshot({ dex: { 55001: { shiny: true } } }), 550));
  const s = snapshot({ mons: [{ id: 10, shiny: true, uid: 'a', level: 50 }], dex: { 13: { n: 1 } } });
  const r = api.plan(s, golden).rows.find(x => x.want === 13);
  const changed = api.plan({ ...s, dex: { ...s.dex, 25: { shiny: true } } }, golden);
  assert.equal(changed.rows.find(x => x.want === 13).probability, r.probability);
});

test('需求、IV与等待保持上游分值公式，按基础等待划分需求格并计算发布速度', () => {
  const ref = oracle();
  for (const give of [10, 12, 25, 130, 374, 55001]) for (const want of [13, 17, 26, 131, 612]) for (const level of [1, 50, 100]) {
    const mon = { id: give, level, shiny: true, ivs: { hp: 20, atk: 31 } }, result = api.timing(mon, want, golden), base = ref.delayMin(mon, want);
    assert.ok(Math.abs(api.monScore(mon) - ref.monScore(mon)) < 1e-12);
    if (base == null) assert.equal(result.possible, false);
    else { assert.equal(result.possible, true); assert.ok(Math.abs(result.minutes - Math.max(3, base * 3) / 2.5) < 1e-10); }
  }
  assert.equal(api.timing({ id: 10, level: 50, shiny: true }, 10, golden).minutes, 9.6);
});

test('无接取挂单忽略ready，一直等到expires才退回且不计次', () => {
  const o = offer({ no: true }), s = snapshot({ worldOuts: [o] });
  for (const at of [now, o.ready - 1, o.ready, o.ready + 1, o.expires - 1, o.expires, o.expires + 1]) {
    const row = api.inspectOffer(s, o, at), due = at >= o.expires;
    assert.equal(row.state, due ? 'expired' : 'returning'); assert.equal(row.verdict, 'unmatched');
    assert.equal(row.withdrawUntil, o.expires); assert.equal(row.withdrawWindowOpen, !due);
    assert.equal(row.action, due ? 'settle' : 'return');
    assert.equal(upstream.outcome(o, at), due ? 'return' : 'wait');
    assert.match(row.result, /不计次/); assert.equal(api.quota(s, at)[0].used, 0);
  }
});

test('新版ready为空时按原生动态重试参数预测匹配，不误判到期退回', () => {
  const o = offer({ ready: 0, no: undefined, at: now, tx: 8, t0: 3, tp: 1, tf: 1,
    tr: 0.82, tt: 90, ta: 0.25, sure: false, dem: 2 });
  const row = api.inspectOffer(snapshot(), o, now);
  assert.equal(row.state, 'accepted');
  assert.equal(row.dynamicRetry, true);
  assert.ok(row.ready > now && row.ready < o.expires);
  assert.equal(row.withdrawUntil, row.ready);
  assert.match(row.result, /动态重试预计可匹配/);
  assert.match(row.detail, /最终结果仍以游戏结算为准/);
});

test('新版sure参数在目标时刻触发确定匹配，零阈值的重试序列到期退回', () => {
  const base = { ready: 0, no: undefined, at: now, tx: 20, t0: 1, tp: 0, tf: 0,
    tr: 0.82, tt: 30, ta: 0.25, dem: 1 };
  const certain = api.inspectOffer(snapshot(), offer({ ...base, sure: true }), now);
  assert.equal(certain.state, 'accepted');
  assert.equal(certain.ready, now + 30 * 60000);
  const unmatched = api.inspectOffer(snapshot(), offer({ ...base, sure: false, tt: 0 }), now);
  assert.equal(unmatched.state, 'returning');
  assert.match(unmatched.detail, /动态重试参数/);
});

test('动态字段缺失时显示待核对，不把空ready断言成退回', () => {
  const row = api.inspectOffer(snapshot(), offer({ ready: 0, no: undefined, tx: 8 }), now);
  assert.equal(row.action, 'review');
  assert.match(row.detail, /动态重试参数不完整/);
});

test('结果监视器仅对本次观察中的挂单播报成功、到期退回和撤回', () => {
  const monitor = api.createOutcomeMonitor(), o = offer({ id: 'world-watch', mon: { uid: 'posted', id: 10, shiny: true } });
  const initial = snapshot({ worldOuts: [o] });
  assert.equal(monitor.observe(initial, now).length, 0);
  const success = freeze({ ...initial, worldOuts: [], mons: [{ uid: 'received', id: 13, shiny: true }] });
  assert.equal(monitor.observe(success, o.ready)[0].outcome, 'success');
  assert.equal(monitor.observe(success, o.ready + 1).length, 0);

  const returnedMonitor = api.createOutcomeMonitor();
  returnedMonitor.observe(initial, now);
  const returned = freeze({ ...initial, worldOuts: [], mons: [{ uid: 'posted', id: 10, shiny: true }] });
  assert.equal(returnedMonitor.observe(returned, o.expires)[0].outcome, 'restored');

  const withdrawnMonitor = api.createOutcomeMonitor();
  withdrawnMonitor.observe(initial, now);
  assert.equal(withdrawnMonitor.observe({ ...returned, mons: [{ uid: 'posted', id: 10, shiny: true }] }, now + 60000)[0].outcome, 'restored');
});

test('结算监视器等待完整快照，不将挂单消失或错误异色目标当作成功', () => {
  const monitor = api.createOutcomeMonitor(), o = offer();
  monitor.observe(freeze(snapshot({ worldOuts: [o] })), now);
  assert.equal(monitor.observe(freeze(snapshot({ worldOuts: [] })), o.ready).length, 0);
  assert.equal(monitor.observe(freeze(snapshot({ mons: [{ uid: 'normal', id: 13, shiny: false }] })), o.ready + 1000).length, 0);
  const received = freeze(snapshot({ mons: [{ uid: 'received', id: 13, shiny: true }] }));
  const before = JSON.stringify(received);
  assert.equal(monitor.observe(received, o.ready + 2000)[0].outcome, 'success');
  assert.equal(JSON.stringify(received), before);
});

test('长期缺证据只提示待确认，多笔同目标不共用一个入包证据', () => {
  const monitor = api.createOutcomeMonitor(), o = offer();
  const another = offer({ id: 'world-456', mon: { uid: 'other', id: 10, shiny: true } });
  monitor.observe(freeze(snapshot({ worldOuts: [o, another] })), now);
  const received = freeze(snapshot({ mons: [{ uid: 'received', id: 13, shiny: true }] }));
  assert.equal(monitor.observe(received, o.ready).length, 0);
  assert.deepEqual(Array.from(monitor.observe(received, o.ready + 15000), row => row.outcome), ['unknown', 'unknown']);
  assert.equal(monitor.observe(received, o.ready + 15001).length, 0);
});

test('可匹配判定不等于成交，正常与未知目标分别处理', () => {
  const s = snapshot(), o = offer();
  assert.equal(api.inspectOffer(s, o, now).state, 'accepted');
  assert.equal(api.inspectOffer(s, o, o.ready).phase, 'due');
  assert.match(api.inspectOffer(s, o, o.ready).result, /尚未成交/);
  assert.equal(api.inspectOffer(s, offer({ want: 0, anyId: 13 }), now).want, 13);
  for (const changes of [{ world: false }, { want: 0 }, { want: 999999 }, { id: '' }, { expires: Infinity }, { mon: null }]) {
    const row = api.inspectOffer(s, offer(changes), now);
    assert.equal(row.action, 'review'); assert.notEqual(row.state, 'accepted');
  }
});

test('无有效匹配时间等到期，发送中的报价不提前给结论', () => {
  for (const ready of [0, now + 10800000, now + 12000000]) {
    const o = offer({ ready }), row = api.inspectOffer(snapshot(), o, now);
    assert.equal(row.state, 'returning'); assert.equal(row.withdrawUntil, o.expires);
  }
  const row = api.inspectOffer(snapshot(), offer({ sending: true, no: true }), now);
  assert.equal(row.phase, 'sending'); assert.equal(row.withdrawWindowOpen, false); assert.equal(row.action, 'review');
});

test('未成交挂单仍按发布日预留，手动撤回只释放占位不改已用次数', () => {
  const s = snapshot({ worldDay: { d: api.dayKey(now), ns: [1, 0, 0] }, worldOuts: [offer({ no: true, day: api.dayKey(now) })] });
  const q = api.quota(s, now)[0], next = api.quota({ ...s, worldOuts: [] }, now)[0];
  assert.equal(q.used, 1); assert.equal(q.reserved, 1); assert.equal(q.available, 0);
  assert.equal(next.used, 1); assert.equal(next.reserved, 0); assert.equal(next.available, 1);
  assert.equal(api.inspectOffer(s, s.worldOuts[0], now).state, 'returning');
});

test('跨午夜成交归发布日，昨日挂单不占今日额度且不受今日用完阻塞', () => {
  for (const [midnight, prior] of [[Date.parse('2026-12-19T23:00:00Z'), '2026-12-19'], [Date.parse('2026-07-19T22:00:00Z'), '2026-07-19']]) {
    const o = offer({ day: prior, ready: midnight + 60000, expires: midnight + 120000 });
    const s = snapshot({ worldDay: { d: api.dayKey(midnight), ns: [2, 2, 1] }, worldOuts: [o] });
    assert.equal(api.dayKey(midnight - 1), prior); assert.equal(api.quota(s, midnight)[0].reserved, 0);
    const row = api.inspectOffer(s, o, midnight);
    assert.equal(row.currentDay, false); assert.equal(row.quotaRisk, false); assert.equal(row.state, 'accepted');
    assert.equal(upstream.postedToday(o, api.dayKey(midnight)), false);
    assert.match(row.detail, /不占今天额度/);
    assert.equal(api.quota({ ...s, worldDay: { d: prior, ns: [2, 2, 1] } }, midnight)[0].used, 0);
  }
});

test('缺失day沿用游戏当前日兼容，异常day不擅自推断', () => {
  for (const day of [undefined, null, '']) {
    const o = offer({ day }), row = api.inspectOffer(snapshot(), o, now);
    assert.equal(row.legacyDay, true); assert.equal(row.postedDay, api.dayKey(now));
    assert.equal(upstream.postedToday(o, api.dayKey(now)), true);
    assert.equal(api.quota(snapshot({ worldOuts: [o] }), now)[0].reserved, 1);
  }
  for (const day of ['<script>', '2026-02-31', '2026-12-99', '2030-01-01']) {
    const row = api.inspectOffer(snapshot(), offer({ day }), now);
    assert.equal(row.state, 'unknown'); assert.match(row.result, /待核对/);
  }
});

test('补偿未保存时只读显示原计数，不模拟重置，原生保存后恢复方案', () => {
  const s = freeze(snapshot({ worldReset1912: undefined, worldDay: { d: api.dayKey(now), ns: [2, 1, 0] },
    mons: [{ uid: 'spare', id: 10, shiny: true, level: 50 }], dex: { 13: { n: 1 } } }));
  const before = JSON.stringify(s), result = api.state(s, now);
  assert.equal(result.quotas[0].used, 2); assert.equal(result.quotas[0].resetPending, true); assert.equal(result.rows.length, 0);
  assert.match(ctx.PCG_TRADE_UI.render(result), /等待游戏完成补偿重置/); assert.equal(JSON.stringify(s), before);
  const updated = api.state(freeze({ ...s, worldReset1912: 1, worldDay: { d: api.dayKey(now), ns: [0, 0, 0] } }), now);
  assert.equal(updated.quotas[0].used, 0); assert.ok(updated.rows.length > 0);
});

test('今日额度耗尽不把无人接取退回说成扣次，多个同日挂单提示顺序风险', () => {
  const s = snapshot({ worldDay: { d: api.dayKey(now), ns: [2, 2, 1] } });
  assert.equal(api.inspectOffer(s, offer({ no: true }), now).state, 'returning');
  assert.equal(api.inspectOffer(s, offer(), now).state, 'quota');
  assert.equal(api.inspectOffer(s, offer({ mon: { id: 10, shiny: false } }), now).state, 'accepted');
  const pair = snapshot({ worldDay: { d: api.dayKey(now), ns: [1, 0, 0] }, worldOuts: [offer(), offer({ id: 'world-2' })] });
  assert.equal(api.inspectOffer(pair, pair.worldOuts[0], now).quotaRisk, true);
  assert.equal(api.quota(snapshot({ adv: { badges: ['Maître Johto', 'Maître Sinnoh', 'Maître Kalos'] } }), now)[0].cap, 5);
});

test('方案按新概率计收益及费用，不把每天额度当成重复发布次数', () => {
  const mons = [{ id: 10, uid: 'a', level: 50, shiny: true }, { id: 10, uid: 'b', level: 50, shiny: true }];
  const s = snapshot({ money: 750017, mons, dex: { 10: { shiny: true, n: 1 }, 13: { n: 1 }, 25: { n: 1 }, 1: { n: 1 } } });
  const p = api.plan(s, now), r = p.rows.find(r => r.want === 13);
  assert.ok(r); assert.equal(r.onlyCopy, false); assert.ok(r.probability <= 0.95);
  assert.equal(r.expectedGain, r.gain * r.probability);
  assert.equal(r.maxPaidPosts, Math.floor(s.money / r.fee));
  assert.ok(r.maxPaidPosts > api.quota(s, now)[r.tier].available);
  assert.equal(api.plan({ ...s, money: 0 }, now).rows.find(r => r.want === 13).affordable, false);
  assert.equal(api.giveCandidates({ ...s, mons: [{ ...mons[0], fav: true }] }).length, 0);
  assert.equal(api.giveCandidates({ ...s, mons: [mons[0]], team: ['a'] }).length, 0);
  assert.equal(api.tradableSpecies(s, 132), false); assert.equal(api.tradableSpecies(s, 150), false);
  assert.equal(api.dexGain(137, new Set()), 1); assert.equal(api.dexGain(1, new Set()), 3);
  assert.equal(api.tradableSpecies(s, 17201), false);
});

test('跨整点按抖动区间分配概率，最迟第175分钟匹配', () => {
  const mon = { id: 10, shiny: true, level: 50 };
  const split = api.timing(mon, 10, golden + 3600000 - 9.6 * 60000);
  assert.equal(split.bars, 2);
  assert.ok(Math.abs(split.probability - (0.95 + 0.12) / 2) < 1e-10);
  const late = Object.keys(data.species).map(id => api.timing(mon, id, golden + 3600000))
    .find(r => r.possible && r.minMinutes === 175);
  assert.ok(late); assert.equal(late.maxMinutes, 175);
  assert.ok(Math.abs(late.probability - 0.3) < 1e-10);
  const at = golden - 3600000;
  const best = api.recommendation(api.timing(mon, 10, at), at, api.nextDay(at));
  assert.ok(best.at > at && best.at <= golden);
  const refreshed = api.recommendation(split, golden + 3600000 - 9 * 60000, api.nextDay(golden));
  assert.ok(refreshed.current < split.probability);
  assert.ok(Math.abs(best.probability - 0.95) < 1e-10);
});

test('发布后的随机值严格小于匹配时段的阈值才通过，已保存结果优先', () => {
  const s = snapshot(), start = golden - 60000;
  const inspect = fields => api.inspectOffer(s, freeze(offer({ ask: 0.4, roll: 0.94, dem: 2,
    ready: golden, expires: golden + 9000000, ...fields })), start);
  assert.equal(inspect({}).state, 'accepted');
  assert.equal(inspect({ roll: 0.95 }).state, 'returning');
  assert.equal(inspect({ ready: golden - 1 }).state, 'returning');
  assert.equal(inspect({ no: true }).state, 'returning');
  assert.equal(inspect({ no: false, roll: 0.99 }).state, 'accepted');
  assert.equal(inspect({ roll: undefined }).state, 'unknown');
  assert.equal(inspect({ world: false }).state, 'unknown');
});
test('结算时刻不受30秒缓存影响', () => {
  const o = offer({ no: true, ready: now + 500, expires: now + 1000 }), s = snapshot({ worldOuts: [o] });
  const a = api.state(s, now), b = api.state(s, now + 1000);
  assert.equal(a.rows, b.rows); assert.equal(a.pending[0].phase, 'pending'); assert.equal(b.pending[0].phase, 'due');
  const html = ctx.PCG_TRADE_UI.pending(a.pending[0], now + 1000);
  assert.match(html, /确认退回/); assert.doesNotMatch(html, /距到期退回/);
});

test('全部分析与展示对冻结存档只读，不随机、不发请求、不写游戏数据', () => {
  const deny = () => { throw new Error('禁止副作用'); };
  const local = load({ fetch: deny, localStorage: { setItem: deny, removeItem: deny }, sessionStorage: { setItem: deny },
    Math: Object.assign(Object.create(Math), { random: deny }) });
  const s = freeze(snapshot({ mons: [{ uid: 'a', id: 10, shiny: true, level: 50 }], dex: { 13: { n: 1 } }, worldOuts: [offer({ no: true })] }));
  freeze(local.PC_TRADE_DATA); const before = JSON.stringify(s);
  const html = local.PCG_TRADE_UI.render(local.PCG_TRADES.state(s, now));
  assert.match(html, /预计到期退回，不计次/); assert.doesNotMatch(html, /onclick|data-action|<button|已判定拒绝|成功、拒绝都计次/);
  assert.equal(JSON.stringify(s), before);
});

test('北京时间跨日时预报向前移动，匹配热度跟随 UTC 整点，巴黎额度不提前重置', () => {
  const midnight = Date.parse('2026-12-20T00:00:00+08:00'), s = freeze(snapshot());
  const before = api.state(s, midnight - 1), after = api.state(s, midnight);
  assert.equal(before.current.golden, true);
  assert.equal(before.forecast[0].start, midnight);
  assert.equal(after.current.level, 0);
  assert.equal(after.current.start, before.forecast[0].start);
  assert.equal(after.day, before.day);
  assert.deepEqual(Array.from(after.forecast, h => h.start), Array.from({ length: 6 }, (_, i) => midnight + (i + 1) * 3600000));
});
