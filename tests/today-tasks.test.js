const test = require('node:test');
const assert = require('node:assert/strict');
const { freeze } = require('./helpers.cjs');
require('../today-tasks.js');
const { compute, dayKey, nextDay } = globalThis.PCG_TODAY_TASKS;
const day = '2026-12-24', now = Date.parse(day + 'T12:00:00Z');
function fixture() {
  return { scope: 'fixture|all', lost: false, observedAt: now, gameTime: now, clockSure: true,
    unlocked: { candy: true, bloc: true, under: true, raid: true }, limits: { candy: 2, bloc: 2, underBase: 8, underGains: [1, 1, 0] },
    candy: { played: day, runs: 1, run: null, last: { day, at: now - 10000 } },
    bloc: { played: day, runs: 1, last: { day } }, under: { day, extra: 2, sent: 9, slots: [] },
    raidEligible: ['kanto', 'johto'], dayDraw: { day, reg: 'kanto' },
    dayfile: { v: 1, day, candy: { day, type: 'normal' }, bloc: { day, boss: 143, taste: 'atk' },
      raids: { drawFrom: day, bossesToday: { kanto: 1, johto: 152 } } },
    raids: { doneTodayByRegion: { kanto: now - 1000 }, doneBossTodayByRegion: { kanto: 1 } }, raidEvent: null,
    trade: { on: true, caps: [5, 2, 1], reset1912: true, day: { d: day, ns: [2, 1, 1] }, outs: [{ day, tier: 0 }] }
  };
}
function rows(value, generatedAt = now) {
  const before = JSON.stringify(value);
  const result = compute(freeze(value), generatedAt);
  assert.equal(JSON.stringify(value), before);
  return Object.fromEntries(result.tasks.map(row => [row.id, row]));
}
test('五个每日项目纯读动态上限、计数含义、交易挂单并不算成交', () => {
  const result = rows(fixture());
  assert.deepEqual(result.candy.progress, { value: 1, limit: 2, meaning: 'used' });
  assert.deepEqual(result.bloc.progress, { value: 1, limit: 2, meaning: 'completed' });
  assert.deepEqual(result.under.progress, { value: 9, limit: 10, meaning: 'used' });
  assert.equal(result.raid.state, 'done');
  assert.deepEqual(result.raid.progress, { value: 1, limit: 1, meaning: 'completed' });
  assert.deepEqual(result.trade.progress, { value: 4, limit: 8, meaning: 'completed' });
  assert.deepEqual(result.trade.breakdown[0], { label: '常见', value: 2, limit: 5, reserved: 1, remaining: 2 });
  assert.equal(result.trade.state, 'in-progress');
  assert.equal(result.candy.sourceDay, day);
});
test('工厂和方块单次上限、旧 runs、日程尚未加载和糖果 reset 补跑', () => {
  const a = fixture(); a.limits.candy = a.limits.bloc = 1;
  delete a.candy.runs; delete a.bloc.runs;
  assert.equal(rows(a).candy.state, 'done');
  assert.equal(rows(a).bloc.state, 'done');
  const b = fixture(); b.candy.runs = 2; b.candy.run = { day, floor: 12 };
  assert.equal(rows(b).candy.state, 'in-progress');
  const c = fixture(); c.candy.runs = 2; c.dayfile.candy.reset = now;
  assert.equal(rows(c).candy.state, 'todo');
  assert.match(rows(c).candy.hint, /重置/);
  const d = fixture(); d.dayfile = null;
  assert.equal(rows(d).candy.state, 'await-page');
  assert.equal(rows(d).candy.progress.value, 1);
  const e = fixture(); e.unlocked.bloc = false;
  assert.equal(rows(e).bloc.state, 'locked');
});
test('地下额度跨日退回、当日和跨日槽位与待领取状态独立', () => {
  for (const [extra, limit] of [[0, 8], [1, 9], [2, 10], [3, 10]]) {
    const s = fixture(); s.under = { day: '2026-12-23', extra, sent: 8, slots: [] };
    assert.equal(rows(s).under.progress.limit, limit);
    assert.equal(rows(s).under.progress.value, 0);
  }
  const a = fixture(); a.under.sent = 10;
  a.under.slots = [{ start: now - 10000, end: now + 1000 }, { start: now - 10000, end: now - 1 },
    { start: now - 86400000, end: now + 1000 }, { start: now - 86400000, recalled: now - 1 }];
  const r = rows(a).under;
  assert.equal(r.state, 'in-progress');
  assert.deepEqual(r.details, { running: 1, waitingRewards: 1, previousRunning: 1, previousRewards: 1, unknownSlots: 0 });
  const refund = fixture(); refund.under.sent = 8;
  assert.equal(rows(refund).under.progress.value, 8, '允许原生无效派队退款导致真实次数下降');
  const malformed = fixture(); malformed.under.slots = [{ start: now }];
  assert.equal(rows(malformed).under.state, 'unknown');
});
test('异色团体战只认当日抽签地区和匹配首领；失败或旧式记录不标成功', () => {
  const a = fixture(); a.raids.doneBossTodayByRegion.kanto = 4;
  assert.equal(rows(a).raid.state, 'todo');
  const b = fixture(); b.dayDraw.reg = 'johto'; b.raidEvent = { raid: true, date: day, reg: 'johto', id: 152 };
  assert.equal(rows(b).raid.state, 'in-progress');
  assert.equal(rows(b).raid.progress.value, 0);
  const c = fixture(); c.raids.doneBossTodayByRegion = {};
  assert.equal(rows(c).raid.state, 'unknown');
  assert.equal(rows(c).raid.progress, null);
  const d = fixture(); d.dayDraw = null;
  assert.equal(rows(d).raid.state, 'await-page');
  const e = fixture(); e.dayfile.raids.drawFrom = null;
  assert.deepEqual(rows(e).raid.progress, { value: 1, limit: 2, meaning: 'completed' });
});
test('交易迁移和跨日按原生计数重置，旧日挂单不预留，缺省挂单日期属今日', () => {
  const a = fixture(); a.trade.reset1912 = false; a.trade.outs = [{ tier: 1 }, { day: '2026-12-23', tier: 2 }];
  const r = rows(a).trade;
  assert.equal(r.progress.value, 0);
  assert.equal(r.breakdown[1].reserved, 1); assert.equal(r.breakdown[2].reserved, 0);
  const b = fixture(); b.trade.day.d = '2026-12-23'; b.trade.outs = [];
  assert.equal(rows(b).trade.progress.value, 0);
  assert.equal(rows(b).trade.state, 'todo');
  const c = fixture(); c.trade.on = false;
  assert.equal(rows(c).trade.state, 'unknown');
  const d = fixture(); d.observedAt = now - 86400000;
  const mismatch = rows(d, d.observedAt).trade;
  assert.equal(mismatch.state, 'unknown');
});
test('巴黎日期跨夏令冬令切换；失联、时钟未知、过期、账户缺失不会显示零进度', () => {
  for (const [start, end] of [
    ['2026-12-24T14:00:00Z', '2026-12-24T23:00:00Z'],
    ['2026-06-24T14:00:00Z', '2026-06-24T22:00:00Z'],
    ['2026-03-29T00:00:00Z', '2026-03-29T22:00:00Z'],
    ['2026-10-25T00:00:00Z', '2026-10-25T23:00:00Z']]) {
    assert.equal(nextDay(Date.parse(start)), Date.parse(end));
    assert.notEqual(dayKey(Date.parse(end) - 1), dayKey(Date.parse(end)));
  }
  assert.equal(compute(fixture(), now).gameTime, now);
  for (const bad of [null, { ...fixture(), clockSure: false }, { ...fixture(), lost: true }, { ...fixture(), scope: null }, { ...fixture(), observedAt: now - 6000 }]) {
    assert.equal(compute(bad, now).gameTime, null);
    assert.ok(Object.values(rows(bad)).every(row => row.progress === null && row.state === 'unknown' && row.source === 'none'));
  }
});
