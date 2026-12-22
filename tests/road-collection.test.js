const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');
const plain = x => JSON.parse(JSON.stringify(x));
function storage() {
  let data = {};
  return { get: async key => ({ [key]: data[key] }), set: async values => { data = { ...data, ...plain(values) }; }, data: () => data };
}
function t(c, s, id = 133, K = 200) {
  return { id, name: c.PC_DATA[id].n, rate: 255, K, tier: 0, chId: 0, j: 3, entryK: K - 3,
    entries: [K - 3, K - 2], probability: 1, safe: true, scope: c.PCG_BERRIES.scope(s), lastBase: s.wildN,
    origin: c.PCG_TRACKING_CONTROLLER.anchor(s), captureBefore: c.PCG_CAPTURE_OUTCOME.snapshot(s, { id, K }) };
}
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
test('队列数量只按新UID同物种同K异色入包扣减，重复观察不重复计数', async () => {
  const c = load(), st = storage(), q = c.PCG_ROAD_QUEUE.create({ storage: st }), s = save({ mons: [] });
  await q.sync(s); q.add(133, 2); q.toggle(true);
  const track = { ...t(c, s), queueTarget: true }; q.begin(track);
  assert.equal(q.settle({ ...s, wildN: 201 }, track), 0);
  for (const wrong of [{ uid: 'normal', id: 133, wk: 200, shiny: false }, { uid: 'other', id: 134, wk: 200, shiny: true },
    { uid: 'wrongK', id: 133, wk: 201, shiny: true }]) assert.equal(q.settle({ ...s, mons: [wrong] }, track), 0);
  const caught = { ...s, mons: [{ uid: 'new', id: 133, wk: 200, shiny: true }] };
  assert.equal(q.settle(caught, track), 1); assert.equal(q.settle(caught, track), 0);
  assert.equal(q.state().rows[0].done, 1);
  await q.saved(); const fresh = c.PCG_ROAD_QUEUE.create({ storage: st }); await fresh.sync(caught);
  assert.equal(fresh.settle(caught, track), 0); assert.equal(fresh.state().rows[0].done, 1);
});
test('旧UID、转糖或图鉴点亮不能代替队列本轮入包证据', async () => {
  const c = load(), s = save({ mons: [{ uid: 'old', id: 133, shiny: true, wk: 200 }] });
  const q = c.PCG_ROAD_QUEUE.create({ storage: storage() }); await q.sync(s); q.add(133, 1); q.toggle(true);
  const track = { ...t(c, s), queueTarget: true }; q.begin(track);
  assert.equal(q.settle(s, track), 0);
  assert.equal(q.settle({ ...s, dex: { 133: { shiny: true } }, mons: [] }, track), 0);
  assert.equal(q.state().rows[0].done, 0);
});
test('队列按可执行闪点先后选择，失败顺延不扣数，同点按添加顺序', async () => {
  const c = load(), s = save({ wildN: 100, mons: [] }), q = c.PCG_ROAD_QUEUE.create({ storage: storage() });
  await q.sync(s); q.add(133, 2); q.add(25, 1); q.toggle(true);
  const scan = { base: 100, merged: [{ gap: 100, tier: 0 }, { gap: 200, tier: 0 }] };
  const routing = h => ({ species: (h.gap === 100 ? [25] : [133, 25]).map(id => ({ ...t(c, s, id, 100 + h.gap),
    routes: [97 + h.gap, 98 + h.gap].map(entryK => ({ id, chId: 0, probability: 1, entryK, j: 100 + h.gap - entryK })) })) });
  const plan = q.plan(s, scan, routing, () => ({ state: 'catch' })); assert.equal(plan.row.id, 25);
  const attempted = { ...t(c, s, 25, 200), queueTarget: true }; q.begin(attempted);
  q.settle({ ...s, wildN: 201 }, attempted);
  const later = q.plan(s, scan, routing, () => ({ state: 'catch' }));
  assert.equal(later.row.id, 133); assert.equal(later.next.gap, 200); assert.equal(q.state().rows[1].done, 0);
});
test('队列账号隔离，迟到加载不会覆写新账号，移除与关停持久化', async () => {
  const c = load(), st = storage(), s = save(), other = { ...s, trainer: { id: 77, since: 77 } };
  const q = c.PCG_ROAD_QUEUE.create({ storage: st }); await q.sync(s); q.add(133, 2); q.toggle(true); await q.saved();
  await q.sync(other); assert.equal(q.state().rows.length, 0);
  q.add(25, 1); await q.saved(); await q.sync(s);
  assert.equal(q.state().rows[0].id, 133); q.remove(133); await q.saved(); assert.equal(q.state().enabled, false);
});
test('刷新恢复校验账号背包、真实回退、手动换章、过期、模态和特殊任务', () => {
  const c = load(), s = save({ wildN: 190, adv: { chapter: 0, unlocked: 2, node: 2, nodes: [{}, {}, {}], runs: 5, loops: [0, 1] } });
  const track = t(c, s), now = Date.now(), intent = { enabled: true, autoTrack: true, at: now, track };
  const check = snapshot => c.PCG_ROAD_RESUME.validate(intent, snapshot, now);
  assert.equal(check(s).action, 'restore'); assert.equal(check(null).action, 'wait');
  assert.equal(check({ ...s, wildN: 189 }).action, 'reject');
  assert.equal(check({ ...s, trainer: { id: 7, since: 7 } }).action, 'reject');
  assert.equal(check({ ...s, link: { from: 'kanto', to: 'johto', side: 'to' } }).action, 'reject');
  assert.equal(check({ ...s, adv: { ...s.adv, chapter: 1 } }).action, 'reject');
  assert.equal(check({ ...s, adv: { ...s.adv, zone: {} } }).action, 'wait');
  assert.equal(c.PCG_ROAD_RESUME.validate(intent, s, now + 12 * 3600000).action, 'reject');
  assert.equal(c.PCG_ROAD_RESUME.validate({ ...intent, track: { ...track, entries: [] } }, s, now).action, 'reject');
});
test('自然过章有runs证据可恢复，已经进图只能原章续等，已过K先处理结算', () => {
  const c = load(), s = save({ wildN: 190, adv: { chapter: 0, unlocked: 2, node: 2, nodes: [{}, {}, {}], runs: 5, loops: [0, 1] } });
  const now = Date.now(), track = t(c, s), intent = { enabled: true, autoTrack: true, at: now, track };
  assert.equal(c.PCG_ROAD_RESUME.validate(intent, { ...s, wildN: 192, adv: { ...s.adv, chapter: 1, node: 1, runs: 6 } }, now).action, 'restore');
  const entered = { ...intent, track: { ...track, restarted: true } };
  assert.equal(c.PCG_ROAD_RESUME.validate(entered, { ...s, adv: { ...s.adv, chapter: 1 } }, now).action, 'reject');
  assert.equal(c.PCG_ROAD_RESUME.validate(entered, { ...s, wildN: 201 }, now).action, 'ended');
});
test('恢复意图先消费再返回，人工关闭存为停止标记且异步读取不能复活', async () => {
  const c = load(), st = storage(), s = save(), track = t(c, s), now = Date.now();
  const first = c.PCG_ROAD_RESUME.create({ storage: st, clock: () => now }); await first.ready;
  first.configure(true); first.observe(track, s, { autoTrack: true, filterDex: true }); await first.saved();
  const next = c.PCG_ROAD_RESUME.create({ storage: st, clock: () => now }); await next.ready;
  assert.equal(next.take(s).action, 'restore'); assert.equal(next.take(s).action, 'none');
  next.stop(); await next.saved();
  const stopped = c.PCG_ROAD_RESUME.create({ storage: st, clock: () => now }); await stopped.ready;
  assert.equal(stopped.state().pending, false); assert.equal(stopped.state().blocked, true);
  let finish;
  const late = c.PCG_ROAD_RESUME.create({ storage: { get: () => new Promise(r => { finish = r; }), set: async () => {} } });
  await Promise.resolve(); late.stop(); finish({ [c.PCG_ROAD_RESUME.KEY]: { enabled: true, autoTrack: true, at: now, track } });
  await late.ready; assert.equal(late.state().pending, false);
});
