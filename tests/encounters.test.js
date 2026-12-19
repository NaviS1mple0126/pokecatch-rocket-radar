const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze, oracle } = require('./helpers.cjs');
const ctx = load();
const d = ctx.PC_ENCOUNTER_DATA;
const noon = new Date(2026, 11, 18, 12).getTime();
const clean = rows => JSON.parse(JSON.stringify(rows.filter(r => r.w > 0).map(({ id, min, max, w }) => ({ id, min, max, w }))));

test('336 条路线跨昼夜、季节和每日轮换，与线上纯函数逐项比对', () => {
  assert.equal(d.chapters.length, 102);
  assert.equal(d.chapters.reduce((n, c) => n + c.routes.length, 0), 336);
  let checked = 0;
  for (const day of [16, 18, 21, 24]) for (const hour of [7, 8, 10, 20]) {
    const now = new Date(2026, 11, day, hour).getTime(), snapshot = freeze(save());
    const engine = ctx.PCG_ENCOUNTERS.create(snapshot, now), reference = oracle(ctx, snapshot, now);
    for (let ch = 0; ch < d.chapters.length; ch++) for (const route of d.chapters[ch].routes) {
      const node = { ...route, ch };
      assert.equal(engine.weather(node, ch), reference.a.WEATHER.current(node), `天气 ${day}/${hour}/${ch}/${route.name}`);
      assert.deepEqual(clean(engine.pool(node, ch)), clean(reference.pool(node, ch)), `遭遇 ${day}/${hour}/${ch}/${route.name}`);
      checked++;
    }
  }
  assert.equal(checked, 5376);
});

test('洞穴野蛮鲈鱼依然白天蓝条纹、夜晚红条纹，普通夜雨限定不出现在室内', () => {
  const habitat = { base: { 41: 30 }, night: { 42: 20, 550: 12 }, day: { 55001: 12 }, rain: { 60: 12 } };
  const node = { name: '测试洞穴', areas: [], indoor: true, bg: 'cave', lv: [40, 40] };
  for (const hour of [9, 12, 23]) {
    const engine = ctx.PCG_ENCOUNTERS.create(save(), new Date(2026, 11, 18, hour).getTime());
    const ids = engine.habitatPool(habitat, node, 101).map(p => p.id);
    assert.ok(ids.includes(hour === 23 ? 550 : 55001));
    assert.ok(!ids.includes(hour === 23 ? 55001 : 550));
    assert.ok(!ids.includes(42));
    assert.ok(!ids.includes(60));
  }
});

test('室内仍保留季节形态限制，不把所有特殊形态当作普通天气条件', () => {
  const h = { base: { 41: 10 }, spring: { 585: 12 }, summer: { 58501: 12 }, autumn: { 58502: 12 }, winter: { 58503: 12 } };
  const e = ctx.PCG_ENCOUNTERS.create(save(), noon);
  const rows = e.habitatPool(h, { indoor: true, areas: [], lv: [10, 10] }, 101);
  assert.equal(rows.filter(p => ctx.PCG_ENCOUNTERS.baseOf(p.id) === 585).length, 1);
});

test('形态、别名、species 专用池、任务与低等级进化回退可用', () => {
  const e = ctx.PCG_ENCOUNTERS.create(save(), noon);
  const h = e.habitat({ name: '别名', habitat: Object.keys(ctx.PC_CATCH.habitats)[0], areas: [] });
  assert.ok(h?.base);
  assert.deepEqual(clean(e.pool({ name: '固定物种', species: [25], lv: [5, 5], areas: [], indoor: true }, 0)), [{ id: 25, min: 5, max: 5, w: 1 }]);
  const rows = e.habitatPool({ base: { 3: 10, 4: 10 }, 'quest:locked': { 4: 1 } }, { areas: [], lv: [5, 5], indoor: true }, 0);
  assert.deepEqual(Array.from(rows, r => r.id), [1]);
});

test('进化是独立随机分支，三个阶段返回归一化候选概率', () => {
  const e = ctx.PCG_ENCOUNTERS.create(save(), noon);
  const result = e.predict({ species: [1], lv: [50, 50], areas: [], indoor: true }, 0, 100);
  assert.deepEqual(JSON.parse(JSON.stringify(result.candidates)), [
    { id: 1, probability: 0.7, veiled: false }, { id: 2, probability: 0.25, veiled: false }, { id: 3, probability: 0.05, veiled: false }
  ]);
});

test('稀有果、图鉴果及全零权重回退与线上阶段概率一致', () => {
  for (const berry of ['cheri-berry', 'bluk-berry', 'nanab-berry', 'enigma-berry']) {
    const family = d.buffBerries[berry].family;
    const snapshot = save({ buffs: { [family]: { key: berry, until: noon + 10000 } }, dex: { 1: { regs: { kanto: true } } } });
    const e = ctx.PCG_ENCOUNTERS.create(snapshot, noon), ref = oracle(ctx, snapshot, noon);
    const node = { species: [1], lv: [50, 50], areas: [], indoor: true };
    const result = e.predict(node, 0, 100), odds = ref.odds([1, 2, 3]);
    for (const candidate of result.candidates) assert.ok(Math.abs(candidate.probability - odds.find(p => p.id === candidate.id).p) < 1e-12);
  }
});

test('日历、buff 到期、天气、任务与图鉴变化均使预测缓存失效', () => {
  const snapshot = save({ buffs: { rare: { key: 'nanab-berry', until: noon + 5000 } } });
  const key = ctx.PCG_ENCOUNTERS.create(snapshot, noon).cacheKey();
  assert.notEqual(key, ctx.PCG_ENCOUNTERS.create(snapshot, noon + 5001).cacheKey());
  assert.notEqual(key, ctx.PCG_ENCOUNTERS.create(snapshot, noon + 86400000).cacheKey());
  assert.notEqual(key, ctx.PCG_ENCOUNTERS.create({ ...snapshot, dex: { 1: { shiny: true } } }, noon).cacheKey());
  assert.notEqual(key, ctx.PCG_ENCOUNTERS.create({ ...snapshot, adv: { ...snapshot.adv, gifts: { task: 1 } } }, noon).cacheKey());
});

test('重复捕获计数和无关章节切换不会让自动追踪反复失效', () => {
  const a = save({ dex: { 1: { caught: 1, regs: { kanto: 1 } } } });
  const b = save({ dex: { 1: { caught: 20, firstAt: 2000, regs: { kanto: 1 } } }, adv: { ...a.adv, chapter: 66 } });
  assert.equal(ctx.PCG_ENCOUNTERS.create(a, noon).cacheKey(), ctx.PCG_ENCOUNTERS.create(b, noon).cacheKey());
});

test('全部路线预测不修改冻结存档和静态数据，也不访问写入 API', () => {
  const blocked = () => { throw new Error('禁止写入游戏数据'); };
  const local = load({ localStorage: { setItem: blocked, removeItem: blocked, clear: blocked }, sessionStorage: { setItem: blocked } });
  const snapshot = freeze(save());
  freeze(local.PC_ENCOUNTER_DATA); freeze(local.PC_CATCH);
  const before = JSON.stringify(snapshot), e = local.PCG_ENCOUNTERS.create(snapshot, noon);
  for (let ch = 0; ch < d.chapters.length; ch++) for (const n of e.nodes(ch)) e.predict(n, ch, 100);
  const rows = local.PCG_ROUTING.build(snapshot, 100, 150, e);
  assert.ok(rows.length > 0);
  assert.ok(rows.every(r => r.chId <= snapshot.adv.unlocked && r.probability > 0 && r.probability <= 1));
  assert.equal(JSON.stringify(snapshot), before);
});
