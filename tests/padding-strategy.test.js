const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');

function harness() {
  const ctx = load(); let now = 0;
  const meter = ctx.PCG_PADDING_STRATEGY.create(() => now);
  const base = save({ money: 1000, team: ['one'], mons: [{ uid: 'one', id: 10, level: 20, xp: 10 }],
    adv: { chapter: 1, unlocked: 100, node: 0, runs: 0, speed: 3, capture: { shiny: true } } });
  function row(ch = 1, overrides = {}) { return freeze({ ...base, adv: { ...base.adv, chapter: ch }, ...overrides }); }
  function cycle(ch, elapsed, count = 10, policy = 'grass', overrides = {}) {
    meter.begin(row(ch), policy); now += elapsed;
    return meter.finish(row(ch, { wildN: 100 + count, money: 1100,
      mons: [{ ...base.mons[0], xp: 210 }], ...overrides }), policy);
  }
  return { ctx, meter, base, row, cycle, time: n => { now = n; }, now: () => now };
}

test('默认速度策略，非法配置收敛，候选限三张已解锁同侧普通图并避开Mega', () => {
  const h = harness(), strategy = h.ctx.PCG_PADDING_STRATEGY;
  assert.equal(strategy.normalize().mode, 'speed');
  assert.equal(strategy.normalize({ mode: 'bad', cutoff: 'bad' }).cutoff, 'opening');
  const engine = { nodes: () => [{ type: 'wild' }] };
  const choices = Array.from(strategy.candidates(h.row(), engine, new Set()));
  assert.equal(choices.length, 3); assert.equal(new Set(choices).size, 3); assert.equal(choices[0], 1);
  for (const ch of choices) assert.equal(strategy.available(h.row(), engine, ch), true);
  assert.equal(strategy.available(h.row(), engine, 0), false);
  assert.equal(strategy.available(h.row(), engine, 101), false);
  assert.equal(strategy.available(h.row(), h.ctx.PCG_ENCOUNTERS.create(h.row()), 1), true);
  assert.equal(strategy.available(h.row(), { nodes: () => [{ type: 'trainer' }] }, 1), false);
  assert.equal(strategy.available(h.row(), { nodes: () => [{ type: 'wild', megaRaid: true }] }, 1), false);
  const linked = h.row(1, { link: { from: 'kanto', to: 'hoenn', side: 'to' } });
  assert.equal(strategy.available(linked, engine, 1), false);
  assert.equal(strategy.available(linked, engine, 31), true);
});

test('完整循环按真实计数和墙钟采样，两轮才可比较，净钱与经验不能冒充预设值', () => {
  const h = harness();
  assert.equal(h.meter.stats(1).perMinute, null);
  assert.equal(h.cycle(1, 60000), true); assert.equal(h.meter.stats(1).ready, false);
  h.cycle(1, 60000);
  const s = h.meter.stats(1);
  assert.equal(s.ready, true); assert.equal(s.perMinute, 10); assert.equal(s.money, 100); assert.equal(s.xp, 200);
  assert.match(h.meter.describe(1, 'grass'), /2轮实测（可比较） 10.0/);
  assert.equal(h.meter.stats(1, 'items').rounds, 0);
  h.time(h.now() + 600001); assert.equal(h.meter.stats(1).rounds, 0);
});

test('首格未结算使用wk作起点，未完成战斗、回退、短循环和特殊结算不得采样', () => {
  const h = harness();
  h.meter.begin(h.row(1, { wildN: 101, adv: { ...h.base.adv, battle: { kind: 'wild', wk: 100 } } }), 'grass');
  h.time(60000); h.meter.finish(h.row(1, { wildN: 110 }), 'grass');
  assert.equal(h.meter.stats(1).perMinute, 10);
  for (const adv of [{ battle: { kind: 'wild', wk: 109 } }, { pending: {} }, { reward: {} }]) {
    assert.equal(h.cycle(1, 60000, 10, 'grass', { adv: { ...h.base.adv, ...adv } }), false);
  }
  assert.equal(h.cycle(1, 500), false); assert.equal(h.cycle(1, 60000, -1), false);
  assert.equal(h.cycle(1, 600001), false);
});

test('设置、账号、倍速、队伍或有效加成变化清样本，升级仍可测速度但经验待核对', () => {
  for (const change of [{ trainer: { id: 99, since: 1 } }, { adv: { chapter: 1, speed: 2 } },
    { team: ['two'] }, { buffs: { xp: { key: 'lucky', until: 999999 } } }]) {
    const h = harness(); h.cycle(1, 60000); h.meter.sync(h.row(1, change));
    assert.equal(h.meter.stats(1).rounds, 0);
  }
  const h = harness();
  h.cycle(1, 60000, 10, 'grass', { money: 900, mons: [{ ...h.base.mons[0], level: 21, xp: 5 }] });
  assert.equal(h.meter.stats(1).xp, null); assert.equal(h.meter.stats(1).money, null);
  assert.equal(h.meter.stats(1).perMinute, 10);
  h.meter.begin(h.row(), 'grass'); h.meter.reset(); h.time(h.now() + 60000);
  assert.equal(h.meter.finish(h.row(1, { wildN: 120 }), 'grass'), false);
});

test('速度策略需距离充足才测图，候选池固定，实测明显提速且省十秒才切', () => {
  const h = harness(), engine = { nodes: () => [{ type: 'wild' }, { type: 'wild' }, { type: 'wild' }] };
  assert.equal(h.meter.choose(h.row(), engine, new Set(), 30, 20), 1);
  h.cycle(1, 60000); h.cycle(1, 60000);
  assert.equal(h.meter.choose(h.row(), engine, new Set(), 500, 20), 31);
  h.cycle(31, 30000); h.cycle(31, 30000); h.cycle(48, 60000); h.cycle(48, 60000);
  assert.equal(h.meter.choose(h.row(), engine, new Set(), 100, 20), 31);
  assert.equal(h.meter.choose(h.row(), engine, new Set(), 2, 20), 1);
  const comparison = h.meter.comparison(1, 100, 'grass').find(s => s.chapter === 31);
  assert.equal(comparison.savedSeconds, 300);
  assert.equal(h.meter.choose(h.row(14), engine, new Set(), 500, 20), 31);
});

test('自然结束跨章需runs加一、有效节点、未变循环及同地区证据，不依赖命中章末', () => {
  const h = harness(), controller = h.ctx.PCG_TRACKING_CONTROLLER;
  const old = h.row(1, { adv: { ...h.base.adv, chapter: 1, node: 3, nodes: [{}, {}, {}, {}], loops: [1, 2] } });
  const track = { scope: h.ctx.PCG_BERRIES.scope(old), lastBase: 100, origin: controller.anchor(old) };
  const next = h.row(2, { wildN: 110, adv: { ...h.base.adv, chapter: 2, node: 0, runs: 1,
    nodes: [{}, {}, {}, {}], loops: [1, 2] } });
  assert.equal(controller.source(track, next, 110), true);
  for (const change of [{ node: 4 }, { runs: 0 }, { runs: 2 }, { chapter: 3 }, { zone: {} }, { loops: [2] }]) {
    assert.equal(controller.source(track, { ...next, adv: { ...next.adv, ...change } }, 110), false);
  }
  track.origin.node = 1; assert.equal(controller.source(track, next, 110), true);
  assert.equal(controller.source(track, next, 99), false);
});

test('快图完整循环不足15秒也累计，达到两轮和足够观测时长才能比较', () => {
  const h = harness();
  assert.equal(h.cycle(1, 8000), true);
  assert.equal(h.meter.stats(1).ready, false);
  assert.equal(h.cycle(1, 8000), true);
  assert.equal(h.meter.stats(1).ready, true);
  assert.equal(h.meter.stats(1).perMinute, 75);
  const fast = harness();
  for (let i = 0; i < 5; i++) fast.cycle(1, 3000);
  assert.equal(fast.meter.stats(1).ready, true);
});

test('开头连续草段按真实节点截断，补给前缀可经过，训练家与特殊节点不能跨越', () => {
  const { ctx } = harness(), segment = ctx.PCG_PADDING_STRATEGY.segment;
  const nodes = [{ type: 'heal' }, { type: 'item' }, { type: 'wild' }, { type: 'wild' },
    { type: 'trainer' }, { type: 'wild' }, { type: 'item' }, { type: 'gym' }];
  assert.deepEqual(JSON.parse(JSON.stringify(segment(nodes))), { end: 3, count: 2 });
  assert.deepEqual(JSON.parse(JSON.stringify(segment(nodes, 'grass'))), { end: 5, count: 3 });
  assert.deepEqual(JSON.parse(JSON.stringify(segment(nodes, 'items'))), { end: 6, count: 3 });
  for (const barrier of ['trainer', 'gym', 'gift', 'static', 'unknown']) {
    assert.equal(segment([{ type: barrier }, { type: 'wild' }]).count, 0);
  }
  for (const marker of ['phenom', 'event', 'way', 'special', 'megaRaid', 'static', 'roam']) {
    assert.equal(segment([{ type: 'wild', [marker]: true }, { type: 'wild' }]).count, 0);
  }
  assert.equal(segment([{ type: 'wild' }, { type: 'item' }, { type: 'wild' }]).count, 1);
  assert.equal(ctx.PCG_PADDING_STRATEGY.normalize({ mode: 'speed' }).cutoff, 'opening');
  assert.equal(ctx.PCG_PADDING_STRATEGY.normalize({ mode: 'speed', cutoff: 'compare' }).cutoff, 'compare');
});

test('单草循环也记录真实K推进，不把重开次数当遭遇数，累计够六次和15秒再比较', () => {
  const h = harness();
  for (let i = 0; i < 6; i++) {
    assert.equal(h.cycle(1, 2500, 1, 'opening'), true);
    assert.equal(h.meter.stats(1, 'opening').ready, i === 5);
  }
  assert.equal(h.meter.stats(1, 'opening').perMinute, 24);
  assert.equal(h.cycle(1, 2500, 0, 'opening'), false);
});

test('比较模式先测开头再测完整草段，同图不同策略分别比较且按实测节省选择', () => {
  const h = harness(), engine = { nodes: () => [{ type: 'wild' }] }, excluded = new Set([31, 48]);
  h.ctx.PC_ENCOUNTER_DATA.chapters.forEach((_, ch) => { if (ch !== 1) excluded.add(ch); });
  const decide = () => h.meter.decide(h.row(), engine, excluded, 300, 20, 'compare', 'opening');
  assert.equal(decide().policy, 'opening');
  h.cycle(1, 60000, 10, 'opening'); h.cycle(1, 60000, 10, 'opening');
  assert.equal(decide().policy, 'grass'); assert.equal(decide().measuring, true);
  h.cycle(1, 30000, 10, 'grass'); h.cycle(1, 30000, 10, 'grass');
  const selected = decide();
  assert.equal(selected.chapter, 1); assert.equal(selected.policy, 'grass'); assert.equal(selected.reason, 'faster');
  const rows = h.meter.comparison(1, 100, 'opening', true);
  assert.equal(rows.length, 1); assert.equal(rows[0].policy, 'grass'); assert.equal(rows[0].savedSeconds, 300);
});

test('实际路线开头为训练家时跳过该图，不反复重开零收益路线', () => {
  const h = harness(), engine = { nodes: () => [{ type: 'wild' }] };
  h.meter.sync(h.row());
  h.meter.observeLayout(1, [{ type: 'trainer' }, { type: 'wild' }]);
  const decision = h.meter.decide(h.row(), engine, new Set(), 300, 20, 'opening');
  assert.equal(decision.chapter, 31);
  assert.equal(h.meter.stats(1, 'opening').rounds, 0);
});
