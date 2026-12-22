const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');
test('库存按UID跨容器去重，图鉴不等于持有，另一背包不抵扣', () => {
  const c = load(), mon = { uid: 'eevee', id: 133, shiny: true };
  const s = freeze(save({ mons: [mon], team: [mon], pension: { mons: [mon] }, under: { slots: [{ mons: [mon] }] },
    dex: { 133: { shiny: true }, 134: { shiny: true } }, link: { stash: { mons: [{ uid: 'other', id: 133, shiny: true }] } } }));
  const before = JSON.stringify(s), inv = c.PCG_SHINY_INVENTORY.create(s);
  assert.equal(inv.inspect(133).held, 1); assert.equal(inv.inspect(133).otherHeld, 1);
  assert.equal(inv.individuals().length, 1);
  assert.match(inv.inspect(134).label, /已点亮.*未持有/);
  assert.equal(JSON.stringify(s), before);
});
test('伊布分支扣除已有前置数量，足够进化时不再推荐重复补抓', () => {
  const c = load();
  c.PC_CATCH.prevo = { 134: 133, 135: 133, 136: 133 }; c.PC_FORM_DATA = {};
  const s = save({ dex: { 133: { shiny: true } }, mons: [{ uid: 'a', id: 133, shiny: true }] });
  const a = c.PCG_SHINY_INVENTORY.create(freeze(s));
  assert.equal(a.inspect(133).familyNeed, 2); assert.equal(a.gain(133), 1);
  const b = c.PCG_SHINY_INVENTORY.create(freeze({ ...s, mons: ['a', 'b', 'c'].map(uid => ({ uid, id: 133, shiny: true })) }));
  assert.equal(b.inspect(133).familyNeed, 0); assert.equal(b.gain(133), 0);
  assert.ok([134, 135, 136].every(id => b.inspect(id).coveredByStock));
});
test('已有下游只补它能到的分支，不反向补初阶；形态不折叠', () => {
  const c = load(); c.PC_CATCH.prevo = { 11: 10, 12: 11, 267: 266, 268: 265, 266: 265, 269: 268 };
  c.PC_FORM_DATA = { 10001: { evolvesTo: [10002] }, 10002: { evolvesTo: [] } };
  let inv = c.PCG_SHINY_INVENTORY.create(save({ mons: [{ uid: 'high', id: 12, shiny: true }], dex: { 12: { shiny: true } } }));
  assert.ok(inv.gain(10) > 0); assert.match(inv.inspect(10).label, /缺初阶/);
  inv = c.PCG_SHINY_INVENTORY.create(save({ mons: [{ uid: 'f', id: 10001, shiny: true }] }));
  assert.equal(inv.gain(10001), 0); assert.ok(inv.gain(10) > 0);
});
