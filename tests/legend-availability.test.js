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

function sweepHarness() {
  const data = {};
  const context = { console, setTimeout, Date, crypto: require('node:crypto').webcrypto,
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
  const result = await h.PCG_LEGEND_SWEEP_API.sweep(null, 75, 1000, async () => false);
  assert.equal(result.skipped, 1);
  assert.equal(simulated, 0);
  assert.equal((await h.PCG_LEGEND_SWEEP_API.sweep()).skipped, 1);
});

test('扫荡集成：配队期间窗口关闭时再次复核，不能执行旧进图计划', async () => {
  const h = sweepHarness();
  let checks = 0;
  h.PCG_WASM_ENGINE = { call: async () => ({ winRate: 1, team: [] }) };
  const result = await h.PCG_LEGEND_SWEEP_API.sweep(null, 75, 1000, async () => ++checks === 1);
  assert.equal(checks, 2);
  assert.equal(result.skipped, 1);
});
