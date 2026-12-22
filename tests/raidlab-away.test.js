const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function engine() {
  const tick = Date.parse('2026-12-22T22:58:00Z');
  const clock = {};
  const state = { lastTick: tick, stats: {}, elite: {}, adv: { zone: { id: 73801, chroma: 2, elite: 5 } } };
  const context = { self: {}, Intl, Date, T: {
    Game: { S: state }, Clock: { skew: 0 }, DayFile: { on: () => true },
    CONFIG: { ELITE: { CHROMA: { CATCH: 0.1 } } },
    MegaRaid: { today: () => true, boss: () => 73801, weekEnds: () => tick + 120000, loadWeek: async () => {} },
    LegendZones: { MEGA_ZONES: [{ id: 73801 }], chromaStage: () => 2 },
    Adventure: { offline: span => {
      assert.ok(span <= 119000, '模拟不能越过已缓存的巴黎日期');
      assert.equal(clock.raidTime, tick + span);
      return { run() {}, sum: {}, progress: 1, done: true };
    } }
  }, boot: () => ({ clock, restore() {} }) };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../sandbox/raidlab-engine.js'), 'utf8'), context);
  return { context, clock, tick };
}

test('超级异色捕获窗口止于已缓存日界，副本时钟在结束后复原', async () => {
  const h = engine();
  await vm.runInContext('dispatch({name:"init",source:"",save:"{}",dayfile:"cached"})', h.context);
  const result = await vm.runInContext('dispatch({name:"away",args:{target:{kind:"zone",id:73801,chroma:true}}})', h.context);
  assert.equal(result.ms, null);
  assert.equal(result.span, 119000);
  assert.equal(h.clock.raidTime, null);
});

test('每周首领规则缺失时明确停止，不能进入离线战斗', async () => {
  const h = engine();
  h.context.T.MegaRaid.boss = () => null;
  await vm.runInContext('dispatch({name:"init",source:"",save:"{}"})', h.context);
  await assert.rejects(vm.runInContext('dispatch({name:"away",args:{target:{kind:"zone",id:73801,chroma:true}}})', h.context), /规则缺失或目标已轮换/);
});

test('巴黎日界采用当地日期，覆盖冬令时和夏令时切换', () => {
  const h = engine();
  for (const [start, end] of [
    ['2026-12-22T10:00:00Z', '2026-12-22T23:00:00Z'],
    ['2026-03-29T00:00:00Z', '2026-03-29T22:00:00Z'],
    ['2026-10-25T00:00:00Z', '2026-10-25T23:00:00Z']
  ]) {
    h.context.tick = Date.parse(start);
    assert.equal(vm.runInContext('nextParisDay(tick)', h.context), Date.parse(end));
  }
});
