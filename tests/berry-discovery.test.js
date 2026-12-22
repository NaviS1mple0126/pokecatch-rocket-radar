const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');
const plain = x => JSON.parse(JSON.stringify(x));
const now = Date.now();
function setup() {
  const c = load(), original = c.PCG_ENCOUNTERS.create;
  c.PCG_CAPTURE_OUTCOME.evaluate = (s, row) => ({ state: row.id === 10 || row.id === 132 ? 'catch' : 'flee' });
  c.PCG_ENCOUNTERS.create = (s, at) => ({ ...original(s, at), nodes: () => Array(8).fill({}),
    predict: () => ({ candidates: [{ id: s.buffs?.rare?.key === 'nanab-berry' ? 132 : 16, probability: 1 }] }) });
  c.PCG_ROUTING.build = s => {
    const id = s.buffs?.rare?.key === 'nanab-berry' ? 132 : 16;
    const routes = [197, 198].map(entryK => ({ id, chId: 0, probability: 1, entryK, j: 200 - entryK }));
    return [{ ...routes[0], routes, rate: 255, name: id === 132 ? '百变怪' : '波波' }];
  };
  const s = freeze(save({ wildN: 190, items: { 'nanab-berry': 2, 'enigma-berry': 2, 'bluk-berry': 2 },
    dex: { 16: { shiny: true }, 17: { shiny: true }, 18: { shiny: true } }, adv: { chapter: 0, unlocked: 1 } }));
  const scan = { ready: true, base: 190, merged: [{ gap: 10, tier: 0 }] };
  return { c, s, scan };
}
test('当前列表无可捕获补图鉴目标，蕉香果试算可拓展百变怪且不改真实列表', () => {
  const { c, s, scan } = setup(), before = JSON.stringify(s);
  const p = c.PCG_TARGET_BERRIES.discover(s, scan, { now });
  assert.equal(p.track.id, 132); assert.deepEqual(plain(p.keys), ['nanab-berry']);
  assert.equal(c.PCG_ROUTING.build(s)[0].id, 16);
  assert.equal(JSON.stringify(s), before);
  const plan = c.PCG_TARGET_BERRIES.opportunityPlan(p, s, { now });
  assert.equal(plan.ready, true); assert.equal(plan.key, 'nanab-berry');
  assert.match(plan.reason, /生效前不作为真实候选/);
  const after = c.PCG_TARGET_BERRIES.project(s, ['nanab-berry'], now);
  assert.equal(c.PCG_TARGET_BERRIES.opportunityPlan(p, after, { now }).confirmed, true);
});
test('拓展尊重果子管理同类选择与有效果，缺货不借另一背包，变更授权取消旧方案', () => {
  const { c, s, scan } = setup();
  assert.equal(c.PCG_TARGET_BERRIES.discover(s, scan, { now, selected: ['bluk-berry'] }), null);
  const p = c.PCG_TARGET_BERRIES.discover(s, scan, { now, selected: ['nanab-berry'] });
  assert.equal(p.track.id, 132);
  assert.equal(c.PCG_TARGET_BERRIES.opportunityPlan(p, s, { now, selected: ['bluk-berry'] }).ready, false);
  const active = { ...s, buffs: { rare: { key: 'bluk-berry', until: now + 300000 } } };
  assert.equal(c.PCG_TARGET_BERRIES.discover(active, scan, { now }), null);
  const noStock = { ...s, items: {}, link: { from: 'kanto', to: 'johto', side: 'from', stash: { items: { 'nanab-berry': 99 } } } };
  assert.equal(c.PCG_TARGET_BERRIES.discover(noStock, scan, { now }), null);
  assert.equal(c.PCG_TARGET_BERRIES.opportunityPlan(p, { ...s, wildN: 189 }, { now }).ready, false);
  assert.equal(c.PCG_TARGET_BERRIES.opportunityPlan(p, { ...s, wildN: 201 }, { now }).ready, false);
});
test('拓展扫描有界、远期没有测速不抢吃；果子效果不改善时不找伪目标', () => {
  const { c, s, scan } = setup();
  let calls = 0;
  const build = c.PCG_ROUTING.build;
  c.PCG_ROUTING.build = (...args) => { calls++; return build(...args); };
  const far = { ...scan, merged: Array.from({ length: 20 }, (_, i) => ({ gap: 1000 + i * 100, tier: 0 })) };
  c.PCG_TARGET_BERRIES.discover(s, far, { now });
  assert.ok(calls <= 21);
  const p = c.PCG_TARGET_BERRIES.discover(s, scan, { now });
  assert.equal(c.PCG_TARGET_BERRIES.opportunityPlan({ ...p, track: { ...p.track, K: 1000, entries: [997, 998] } }, s, { now }).ready, false);
  assert.equal(c.PCG_TARGET_BERRIES.opportunityPlan(p, s, { now, etaFor: () => [3000000, 3100000] }).ready, false);
  assert.equal(c.PCG_TARGET_BERRIES.discover({ ...s, items: { 'enigma-berry': 5 } }, scan, { now }), null);
});
