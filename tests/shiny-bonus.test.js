const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const bonus = require('../shiny-bonus.js');
const saved = (...ids) => ({ dex: Object.fromEntries(ids.map(id => [id, { caught: true, shiny: 1 }])) });

test('闪光属性进度与仓库原生导出地区及形态表一致', () => {
  const source = fs.readFileSync(path.join(__dirname, '../sandbox/elite-data.js'), 'utf8');
  const raw = JSON.parse(zlib.gunzipSync(Buffer.from(source.match(/unpackJson\('([^']+)'\)/)[1], 'base64')));
  const native = Object.fromEntries(Object.entries(raw.side_modes.shiny_dex).map(([key, row]) => [key, row.ids]));
  const ids = new Set(Object.values(native).flat());
  for (let id = 1; id <= 721; id++) assert.equal(bonus.contribution(id), ids.has(id) ? id : null, String(id));
  for (const { id, base } of raw.forms.list) assert.equal(bonus.contribution(id), ids.has(base) ? base : null, String(id));
  for (const id of raw.forms.unown_ids) assert.equal(bonus.contribution(id), 201, String(id));
  assert.deepEqual(Object.fromEntries(Object.entries(bonus.create(saved()).progress()).map(([k, row]) => [k, row.all])),
    { kanto: 146, johto: 94, hoenn: 125, sinnoh: 91, unova: 138, kalos: 66 });
});
test('普通登记不增加闪光属性进度，未过10%阈值仍然有进度收益', () => {
  const ordinary = bonus.create({ dex: { 1: { caught: true } } });
  assert.equal(ordinary.registered(1), false);
  assert.equal(ordinary.gain([1]), 1);
  assert.equal(ordinary.progress().kanto.n, 0);
  const first14 = Array.from({length: 14}, (_, i) => i + 1);
  const near = bonus.create(saved(...first14));
  assert.deepEqual(near.progress().kanto, {n: 14, all: 146, step: 0, steps: 10, bonus: 0, need: 1});
  assert.deepEqual(bonus.create(saved(...first14, 15)).progress().kanto, {n: 15, all: 146, step: 1, steps: 10, bonus: 0.02, need: 15});
});
test('不同形态直接登记独立但属性加成只按基础编号记一次', () => {
  assert.equal(bonus.create(saved()).gain([55001]), 1);
  assert.equal(bonus.create(saved(550)).registered(55001), false);
  assert.equal(bonus.create(saved(550)).gain([55001]), 0);
  assert.equal(bonus.create(saved(55001)).gain([550]), 0);
  assert.equal(bonus.create(saved()).gain([550, 55001]), 1);
  assert.equal(bonus.create(saved(20101)).gain([201, 20102]), 0);
  assert.equal(bonus.create(saved(70031)).gain([3]), 0);
  assert.equal(bonus.create(saved(144,442,479,47901,610,636,637)).gain([144,442,479,47901,610,636,637]), 0);
});
test('祖形已登记仍可补进化; 库存将来可补不能算已登记也不能重算捕获边际收益', () => {
  const inventory = bonus.create(saved(1));
  assert.equal(inventory.registered(1), true);
  assert.equal(inventory.registered(2), false);
  assert.equal(inventory.gain([1, 2, 3]), 2);
  assert.equal(inventory.gain([1, 2, 3], [2]), 1);
  assert.equal(inventory.gain([2, 3], [1, 2, 70031]), 0);
  assert.equal(inventory.progress().kanto.n, 1);
});
test('未知的新增形态返回待核验，不把未知误判无收益', () => {
  assert.deepEqual(bonus.create(saved()).evaluate([1, 91001]),
    {gain: null, knownGain: 1, ids: [1], regions: {kanto: 1}, unknown: [91001]});
  assert.equal(bonus.create(saved(91001)).gain([1]), null);
});
test('属性最优库存规划不能沿用旧图鉴最多分支，也不能把一个库存的两条分支都算进去', () => {
  const model = bonus.create(saved(1));
  // 1 已登记。2 是加成分支，442/479 是两个不增加属性的登记。
  const options = [[1, 2], [1, 442, 479]];
  assert.deepEqual(model.stockPlan([options]).marginal(options), {gain: 0, before: 1, after: 1});
  // 新抓一只才能同时补 2 和 3。
  const realBranches = [[1, 2], [1, 3]];
  assert.deepEqual(model.stockPlan([realBranches]).marginal(realBranches), {gain: 1, before: 1, after: 2});
  assert.deepEqual(model.stockPlan([[[55001]]]).marginal([[550]]), {gain: 0, before: 1, after: 1});
});
test('候选未知不能污染后续已知候选; 重复库存与跨形态分配仍正确', () => {
  const b = bonus.create(saved());
  const p = b.stockPlan([]);
  assert.equal(p.marginal([[91001]]).gain, null);
  assert.equal(p.marginal([[1]]).gain, 1);
  const paths = [[1, 2], [1, 3]];
  const repeated = b.stockPlan(Array.from({length: 100}, () => paths));
  assert.equal(repeated.marginal(paths).gain, 0);
  assert.equal(repeated.marginal([[55001]]).gain, 1);
});
test('库存模块单独暴露属性边际收益，不改变原进化图鉴收益', () => {
  const vm = require('node:vm');
  const ctx = vm.createContext({
    PC_CATCH: {prevo: {2: 1, 442: 1, 479: 442}},
    PC_FORM_DATA: {},
    PCG_SHINY_BONUS: bonus,
    PCG_SAVE: {shinyDexIds: save => new Set(Object.keys(save.dex).filter(k => save.dex[k].shiny).map(Number))}
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../shiny-inventory.js'), 'utf8'), ctx);
  const s = {...saved(1), mons: [{uid: 'old', id: 1, shiny: true}]};
  const before = ctx.PCG_SHINY_INVENTORY.create(s);
  // 旧库存优先补 442、479 两项非加成图鉴，新抓一只可补2，但属性目标单独优化时库存本身可补2。
  assert.equal(before.gain(1), 1);
  assert.equal(before.bonusGain(1), 0);
  assert.equal(ctx.PCG_SHINY_INVENTORY.create({...s, wildN: 101}).bonusGain(1), 0);
  assert.equal(ctx.PCG_SHINY_INVENTORY.create({...s, mons: []}).bonusGain(1), 1);
  ctx.PCG_SHINY_BONUS = { create() { throw Error('新版属性数据不兼容'); } };
  const degraded = ctx.PCG_SHINY_INVENTORY.create(s);
  assert.equal(degraded.bonusGain(1), null);
  assert.equal(degraded.gain(1), 1, '显示属性模型故障不能影响原追踪收益');
});
