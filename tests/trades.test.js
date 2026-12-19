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
function oracle(s) {
  const a = { CONFIG: { WORLD_TRADE: { ...data.world, SHINY_ASK: [0.6, 0.25] } }, EVOLUTIONS: data.evolutions, HABITATS: basis.habitats,
    FORMS: { baseOf: n => data.species[n]?.base ?? n }, Game: { DEX: Object.fromEntries(Object.entries(data.species).map(([id, row]) => [id, { ...row, stats: basis.stats[id] }])) } };
  const accept = Function('a', 'ha', 'E', 'D', 'R', 'ie', 'l', 'return (' + upstream.acceptance.toString() + ')')(
    a, a.CONFIG, { DEX: a.Game.DEX, tierIndex: api.tier, shinyGot: n => api.shinyGot(s, n) }, () => Array.from(api.openRegions(s)),
    n => data.species[n].region, n => data.species[n].legend, n => !api.questAllowed(s, n) || data.species[n].mega || data.species[n].unique);
  return { ...upstream.createScore(a), accept };
}

test('接取概率对照上游覆盖率公式，端点60%与25%，中点42.5%', () => {
  for (const fraction of [0, 0.25, 0.5, 1]) {
    const ids = Object.keys(data.species).map(Number).filter(id => id < 10000 && data.species[id].base === id);
    const dex = Object.fromEntries(ids.slice(0, Math.floor(ids.length * fraction)).map(id => [id, { shiny: true, n: 1 }]));
    const s = snapshot({ dex }), ref = oracle(s);
    for (const id of [10, 12, 1, 25, 374, 55001, 59201]) assert.ok(Math.abs(api.acceptance(s, id).probability - ref.accept({ id, shiny: true })) < 1e-12);
    const odds = api.acceptance(s, 10);
    assert.ok(Math.abs(odds.probability - (0.6 - 0.35 * odds.coverage)) < 1e-12);
    if (!fraction) assert.equal(odds.probability, 0.6);
    if (fraction === 1) assert.equal(odds.probability, 0.25);
  }
  assert.equal(0.6 - 0.35 * 0.5, 0.425);
});

test('形态闪图、任务和地区资格影响覆盖率分母', () => {
  assert.equal(api.acceptance(snapshot({ dex: { 55001: { shiny: true } } }), 550).have, api.acceptance(snapshot(), 550).have + 1);
  assert.ok(api.acceptance(snapshot({ travel: { to: [] }, adv: { chapter: 0, unlocked: 0, gifts: {} } }), 1).total < api.acceptance(snapshot(), 1).total);
  assert.ok(api.acceptance(snapshot({ adv: { gifts: { spiritomb: 1, 'axew-nest': 1 } } }), 1).total > api.acceptance(snapshot(), 1).total);
});

test('需求、IV与等待保持上游分值公式，闪光乘三且至少20分钟', () => {
  const ref = oracle(snapshot());
  for (const give of [10, 12, 25, 130, 374, 55001]) for (const want of [13, 17, 26, 131, 612]) for (const level of [1, 50, 100]) {
    const mon = { id: give, level, shiny: true, ivs: { hp: 20, atk: 31 } }, result = api.timing(mon, want), base = ref.delayMin(mon, want);
    assert.ok(Math.abs(api.monScore(mon) - ref.monScore(mon)) < 1e-12);
    if (base == null) assert.equal(result.possible, false);
    else { assert.equal(result.possible, true); assert.ok(Math.abs(result.minutes - Math.max(20, base * 3)) < 1e-10); }
  }
  assert.equal(api.timing({ id: 10, level: 50, shiny: true }, 10).minutes, 24);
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
  assert.ok(r); assert.equal(r.onlyCopy, false); assert.ok(r.probability <= 0.6);
  assert.equal(r.expectedGain, r.gain * r.probability); assert.equal(r.averagePosts, 1 / r.probability);
  assert.equal(r.averageFee, r.fee / r.probability); assert.equal(r.maxPaidPosts, Math.floor(s.money / r.fee));
  assert.ok(r.maxPaidPosts > api.quota(s, now)[r.tier].available);
  assert.equal(api.plan({ ...s, money: 0 }, now).rows.find(r => r.want === 13).affordable, false);
  assert.equal(api.giveCandidates({ ...s, mons: [{ ...mons[0], fav: true }] }).length, 0);
  assert.equal(api.giveCandidates({ ...s, mons: [mons[0]], team: ['a'] }).length, 0);
  assert.equal(api.tradableSpecies(s, 132), false); assert.equal(api.tradableSpecies(s, 150), false);
  assert.equal(api.dexGain(137, new Set()), 1); assert.equal(api.dexGain(1, new Set()), 3);
  assert.equal(api.tradableSpecies(s, 17201), false);
});

test('等待抖动过期仍降低成交概率，结算时刻不受30秒缓存影响', () => {
  assert.ok(Object.keys(data.species).some(id => { const r = api.timing({ id: 10, shiny: true, level: 50 }, Number(id)); return r?.possible && r.landingProbability < 1; }));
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
