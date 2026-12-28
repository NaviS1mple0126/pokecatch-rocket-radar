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
test('基础每日项目纯读动态上限、计数含义、交易挂单并不算成交', () => {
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

const readCopy = s => rows(structuredClone(s));
test('工厂仅展示可信的原生当前层，显示还可新开几次；实际重置补跑不显示剩余零次', () => {
  for (const [floor, expected] of [[14, 14], [null, undefined], [-1, undefined], ['14', undefined]]) {
    const s = fixture(); s.candy.run = { day, floor };
    const r = readCopy(s).candy;
    assert.equal(r.state, 'in-progress'); assert.equal(r.details.floor, expected);
    assert.equal(r.nextStep, '进行中 · 剩余 1 次');
    assert.equal(r.hint.includes('当前第 14 层'), expected === 14);
  }
  const s=fixture();s.candy.runs=2;s.dayfile.candy.reset=now;
  assert.equal(readCopy(s).candy.nextStep,'可补跑');
  assert.equal(readCopy(s).bloc.nextStep,'剩余 1 次');
});
test('巴黎日跨日地下奖励合计一次；派满但待领优先，已全领不再提醒，未来召回不假报待领',()=>{
  const s=fixture();s.under.sent=10;
  s.under.slots=[{start:now-86400000,end:now},{start:now-20,end:now+100,recalled:now-1},{start:now-10,end:now+10}];
  let r=readCopy(s).under;assert.equal(r.priority,'claim');assert.equal(r.nextStep,'探索中 1 · 待领 2');
  assert.equal(r.details.previousRewards,1);assert.equal(r.details.waitingRewards,1);
  s.under.slots=s.under.slots.slice(2);r=readCopy(s).under;assert.equal(r.priority,'wait');assert.equal(r.nextStep,'探索中 1');
  s.under.slots=[];assert.equal(readCopy(s).under.priority,'done');
  s.under.slots=[{start:now-10,end:now+20,recalled:now+1}];assert.equal(readCopy(s).under.priority,'sync');
});
test('交换今日成交/占用/可用三组数分别来自实况；占最后额度不等于成交，其他稀有度仍可用',()=>{
  const s=fixture();s.trade.day.ns=[4,1,0];s.trade.outs=[{day,tier:0},{day,tier:1},{day,tier:2}];
  let r=readCopy(s).trade;assert.equal(r.priority,'wait');assert.equal(r.nextStep,'等待结算 · 挂单占用 3');
  assert.deepEqual(r.details,{confirmed:5,occupied:3,available:0});assert.equal(r.progress.value,5);assert.notEqual(r.state,'done');
  s.trade.outs.pop();r=readCopy(s).trade;assert.equal(r.priority,'start');assert.equal(r.nextStep,'剩余额度 1 次 · 挂单占用 2');
  s.trade.day.ns=[5,2,1];s.trade.outs=[];r=readCopy(s).trade;assert.equal(r.state,'done');assert.equal(r.nextStep,'已完成');
});
test('好友礼物保持第六项，可信待收/可送/已清与未同步分开；六项可用状态均需可信快照',()=>{
  const s=fixture();s.gifts={state:'ready',incoming:2,sendable:0};
  assert.equal(Object.keys(readCopy(s)).length,6);assert.equal(readCopy(s).gifts.priority,'claim');assert.match(readCopy(s).gifts.nextStep,/待收 2/);
  s.gifts={state:'ready',incoming:0,sendable:1};assert.equal(readCopy(s).gifts.priority,'start');
  s.gifts.sendable=0;assert.equal(readCopy(s).gifts.priority,'done');
  s.gifts={state:'sync'};assert.equal(readCopy(s).gifts.priority,'sync');
  s.lost=true;assert.ok(Object.values(readCopy(s)).every(x=>x.priority==='sync'&&x.nextStep==='待同步'&&x.resetAt===null));
});
