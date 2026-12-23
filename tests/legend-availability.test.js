const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('神兽列表资格遵循原生开放状态与异色入口，不能仅凭未捕获或阶段放行', () => {
  const zones = [
    { id: 1, state: 'open' }, { id: 2, state: 'closed' }, { id: 3, state: 'wait' },
    { id: 4, state: 'locked' }, { id: 5, state: 'sealed' },
    { id: 6, state: 'done', stage: 2, elite: true },
    { id: 7, state: 'done', stage: 2, elite: false },
    { id: 8, state: 'wait', stage: 2, elite: false },
    { id: 9, state: 'done', stage: 3, elite: true },
    { id: 10, state: 'done', stage: 2, chromaOf: 6 },
    { id: 11, state: 'locked', stage: 2, chromaOf: 6 },
    { id: 12, state: null }, { id: 386, state: 'open', foe: 38602 }
  ];
  const context = { self: {}, T: { Game: { S: { dex: {} } }, LegendZones: {
    ZONES: zones, state: z => z.state, foe: z => z.foe || z.id,
    chromaStage: id => zones.find(z => z.id === id).stage || 0, eliteOpen: z => !!z.elite
  } }, raidZones: lz => lz.ZONES };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../sandbox/raidlab-engine.js'), 'utf8'), context);
  const rows = vm.runInContext('catchableList()', context);
  assert.deepEqual(Array.from(rows.filter(r => r.normal || r.chroma), r => r.id), [1, 6, 10, 386]);
  assert.equal(rows.find(r => r.id === 386).foe, 38602);
});

test('凤王第六阶按当前游戏副本的地区加成、实际等阶与上阵资格计算，助战使用独立加成', () => {
  const target = { id: 250, foe: 250, chroma: true };
  const mon = uid => ({ uid, id: 409, rank: 7, level: 100, shiny: true, ban: ['sleep-powder'] });
  const game = {
    S: { mons: ['own', 'mine', 'candy', 'other', 'own'].map(mon), under: { slots: [{ mons: [mon('mine')] }] },
      candy: { run: { mons: [{ src: 'candy' }] } } },
    DEX: { 409: {}, 250: {} }, can: (m, mode, id) => m.uid === 'other' || mode !== 'zone' || id !== 250,
    rankOf: m => Math.min(5, m.rank), shinyDex: key => ({ bonus: key === 'sinnoh' ? 0.18 : 0.02 }),
    shinyStat: m => m.lent ? 0.1 : 0.18, isLegend: id => id === 250
  };
  const zone = { id: 250, region: 'johto' };
  const T = { Game: game, CONFIG: { MAX_LEVEL: 100 }, LegendZones: { get: () => zone, eliteOpen: () => true, chromaStage: () => 2 },
    FriendLend: { hereLock: () => null, lock: m => m.lent.from === 'used' } };
  const context = { self: {}, T, raidZones: () => [zone] };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../sandbox/raidlab-engine.js'), 'utf8'), context);
  const offers = [mon('f:ok:a'), mon('f:used:b'), { ...mon('f:ok:c'), id: 250 }];
  const box = context.sweepBox({ target, offers });
  assert.deepEqual(Array.from(box.mons, m => m.uid), ['own']);
  assert.equal(box.mons[0].rank, 5);
  assert.equal(box.bonus.sinnoh, 0.18);
  assert.equal(box.friends.length, 1);
  assert.equal(box.friends[0].shinyBonus, 0.1);
  T.FriendLend.hereLock = () => '未通关';
  assert.equal(context.sweepBox({ target, offers }).friends.length, 0);
  assert.equal(context.sweepBox({ target: { ...target, foe: 249 }, offers }), null);
});

function sweepHarness() {
  const data = {};
  const context = { console, setTimeout, Date, crypto: require('node:crypto').webcrypto,
    PCG_SAVE: { raw: () => '{}', read: () => ({ trainer: { id: 1, since: 2 } }) },
    PCG_RAID_POOL: { pool: async () => [{ task: async (_, args) => context.box?.(args) }], disposePool() {} },
    PCG_LEGEND_TEAM_API: { applyAndEnter: async () => { throw Error('禁止未核实的队伍进入地图'); } },
    location: { origin: 'https://pokecatch-online.app', pathname: '/' },
    navigator: { locks: { request: async (_, options, run) => run({}) } },
    chrome: { storage: { local: { get: async key => ({ [key]: data[key] }), set: async value => Object.assign(data, structuredClone(value)) } } },
    localStorage: { getItem: () => JSON.stringify({ mons: [{ id: 1 }] }) }, document: {
    querySelector: selector => { if (selector.startsWith('#map-root')) throw Error('未开放时禁止寻找或点击进图按钮'); return null; },
    querySelectorAll: () => []
  } };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../legend-sweep.js'), 'utf8'), context);
  context.PCG_LEGEND_SWEEP_API.setSweepList([{ id: 386, foe: 38602, chroma: true }]);
  return context;
}

test('扫荡集成：旧勾选已过期或无法确认开放时跳过，不配队不进图', async () => {
  const h = sweepHarness();
  let simulated = 0;
  h.PCG_WASM_ENGINE = { call: async () => { simulated++; } };
  const result = await h.PCG_LEGEND_SWEEP_API.sweep(null, 75, 1000);
  assert.equal(result.skipped, 1);
  assert.equal(simulated, 0);
  assert.equal((await h.PCG_LEGEND_SWEEP_API.sweep()).skipped, 1);
});

test('扫荡集成：配队期间窗口关闭时再次复核，不能执行旧进图计划', async () => {
  const h = sweepHarness();
  let checks = 0;
  h.box = () => ++checks === 1 ? { mons: [{ uid: 'own', id: 1 }], bonus: {}, friends: [] } : null;
  h.PCG_WASM_ENGINE = { call: async () => ({ winRate: 1, team: [{ id: 1, boxIndex: 0 }] }) };
  const result = await h.PCG_LEGEND_SWEEP_API.sweep(null, 75, 1000);
  assert.equal(checks, 2);
  assert.equal(result.skipped, 1);
});

test('自有队达到 75% 不借用，未取整的 74.67% 才逐只尝试，实际借用不超过一只', async () => {
  for (const mode of ['own', 'disabled', 'borrow', 'expired', 'low']) {
    const h = sweepHarness(), calls = [], entered = [], own = { uid: 'a', id: 6 };
    let reads = 0;
    h.PCG_NATIVE_NAVIGATION = { friendOffers() {
      reads++;
      return reads > 1 && mode === 'expired' ? [] : [1, 2].map(n => ({ uid: 'f:test:' + n, id: n, shinyBonus: 0.1 }));
    } };
    h.box = ({ offers }) => ({ mons: [own], friends: offers, bonus: { kanto: 0.18 } });
    h.PCG_WASM_ENGINE = { call: async (_, args) => {
      calls.push(args);
      const candidate = args.mons[1];
      const winRate = mode === 'own' ? 0.75 : !candidate ? 224 / 300 : candidate.id === 2 && mode !== 'low' ? 0.98 : 0.6;
      return { winRate, team: args.mons.map((m, boxIndex) => ({ id: m.id, boxIndex })) };
    } };
    h.PCG_LEGEND_TEAM_API.applyAndEnter = async (_, team) => { entered.push(team); return { ok: false, reason: '合成测试结束' }; };
    h.PCG_LEGEND_SWEEP_API.setSweepList([{ id: 250, foe: 250, chroma: true }]);
    await h.PCG_LEGEND_SWEEP_API.sweep(null, 75, 1000, { borrow: mode !== 'disabled' });
    assert.equal(calls[0].boss, '250:250');
    assert.equal(calls[0].legendEliteTier, 6);
    assert.equal(calls[0].runs, 300);
    assert.equal(calls[0].bonus.kanto, 0.18);
    assert.equal(calls.length, ['own', 'disabled'].includes(mode) ? 1 : 3);
    assert.ok(calls.every(c => c.mons.length <= 2 && !c.mons.some(m => m.uid)));
    assert.equal(entered.length, ['own', 'borrow'].includes(mode) ? 1 : 0, mode);
    if (mode === 'own' || mode === 'disabled') assert.equal(reads, 0);
    if (mode === 'borrow') {
      assert.equal(calls[2].friendBonus, 0.1);
      assert.equal(entered[0][1].uid, 'f:test:2');
      assert.ok(entered[0][1].borrowed);
    }
  }
});
