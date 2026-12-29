const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { harness } = require('./native-navigation-harness.cjs');
test('原生命名空间捕获后立即恢复 Proxy，不依赖蛛，也不暴露游戏对象', () => {
  const h = harness();
  assert.equal(vm.runInContext('Proxy === globalThis.Proxy && typeof Proxy.revocable === "function"', h.native), true);
  assert.equal(vm.runInContext('Proxy.toString()', h.native), 'function Proxy() { [native code] }');
  assert.equal(h.native.__SPIDER_ROAD_GAME__, undefined);
  assert.equal(h.bridge.available(), true);
  const snapshot = h.bridge.read(true);
  assert.equal(snapshot.wildN, 100);
  snapshot.trainer.id = -1;
  assert.equal(h.get().trainer.id, 42);
});
test('实时场次与战斗状态不依赖存档落盘，每帧只请求轻量探针', () => {
  const h = harness({ clock: true }), initial = h.bridge.read();
  const count = () => h.requests.filter(r => r.command === 'snapshot').length, snapshots = count();
  for (let i = 0; i < 20; i++) assert.equal(h.bridge.read(), initial);
  assert.equal(count(), snapshots);
  h.advance(1000);
  assert.notEqual(h.bridge.read(), initial);
  assert.equal(count(), snapshots + 1);
  h.set({ ...h.get(), wildN: 101, adv: { ...h.get().adv, battle: { kind: 'wild', wk: 100 } } });
  assert.equal(h.bridge.read().wildN, 101);
  assert.equal(h.bridge.read().adv.battle.wk, 100);
  assert.equal(h.persisted.wildN, 100);
});
