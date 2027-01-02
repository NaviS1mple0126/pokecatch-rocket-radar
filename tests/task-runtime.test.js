const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers.cjs');

test('原生操作凭证按实例区分：同模块旧回调、其他模块和账号不能释放新锁', () => {
  const gate = load().PCG_TASK_RUNTIME.actionGate();
  assert.equal(gate.acquire('trade', ''), false);
  assert.equal(gate.release(null), false);
  const first = gate.acquire('trade', 'A');
  assert.equal(first.name, 'trade');
  assert.equal(first.scope, 'A');
  assert.equal(gate.acquire('trade', 'A'), false);
  assert.equal(gate.acquire('candy', 'A'), false);
  assert.equal(gate.release('trade'), false);
  assert.equal(gate.release({...first}), false);
  assert.equal(gate.release(first), true);
  const second = gate.acquire('trade', 'A');
  assert.notEqual(second, first);
  assert.equal(gate.release(first), false);
  assert.equal(gate.owns(second), true);
  assert.equal(gate.owns(first), false);
  assert.equal(gate.release(second), true);
  const other = gate.acquire('trade', 'B');
  assert.equal(gate.release(second), false);
  assert.equal(gate.busy, true);
  assert.equal(gate.release(other), true);
  assert.equal(gate.busy, false);
});

test('页面挂起后静默，往返缓存恢复先复核一次，不重复绑定计时器或补交任务', () => {
  const events = {}, timers = new Map(), calls = [];
  const listen = (name, fn) => { events[name] = fn; };
  const document = { hidden: false, getElementById: () => null, addEventListener: listen };
  const ctx = load({ document, addEventListener: listen, setInterval(fn, ms) {
    assert.ok(!timers.has(ms)); timers.set(ms, fn);
  } });
  ctx.PCG_TASK_RUNTIME.start({
    fast() { calls.push('fast'); timers.get(75)(); },
    road: () => calls.push('road'), suspend: hidden => calls.push(hidden ? 'hidden' : 'park'),
    refresh: periodic => calls.push(periodic ? 'periodic' : 'refresh'),
    sweep: () => calls.push('sweep'), resume: () => calls.push('resume'), flush: () => calls.push('flush')
  });
  timers.get(75)(); timers.get(1000)(); timers.get(2000)();
  assert.deepEqual(calls.splice(0), ['fast', 'periodic', 'flush']);
  document.hidden = true; events.visibilitychange(); events.focus();
  document.hidden = false; events.visibilitychange();
  assert.deepEqual(calls.splice(0), ['hidden', 'refresh', 'road']);
  events.focus();assert.deepEqual(calls.splice(0),['refresh','road']);
  events.pagehide();
  for (const tick of timers.values()) tick();
  events.focus(); events.visibilitychange(); assert.equal(events['pcg-offline-capture-settled'],undefined);
  assert.deepEqual(calls.splice(0), ['park', 'flush']);
  events.pageshow({ persisted: true }); events.pageshow({ persisted: true });
  timers.get(75)(); assert.equal(events['pcg-offline-capture-settled'],undefined);
  assert.deepEqual(calls, ['resume', 'refresh', 'fast']);
});

test('路线先选自然落点，再比较连续窗口、概率、入图序号及窗口长度', () => {
  const { selectRoute } = load().PCG_ROUTING;
  const at = (chId, entryK, probability = 0.5) => ({ chId, entryK, probability, j: 40 - entryK });
  const routes = [at(1, 30, 1), at(2, 31), at(2, 32), at(3, 31), at(3, 32), at(3, 33)];
  const row = { K: 40, routes };
  assert.equal(selectRoute(row, 30).chId, 3);
  assert.equal(selectRoute(row, 33).precise, true);
  assert.equal(selectRoute(row, 34), null);
  routes.push({ ...at(4, 31, 0.1), natural: true });
  assert.equal(selectRoute(row, 30).chId, 4);
  assert.equal(selectRoute(row, 32).chId, 3);
  assert.equal(selectRoute({ ...row, K: 42 }, 30), null);
});
