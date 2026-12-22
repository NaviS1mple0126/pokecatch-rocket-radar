const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const queueKey = 'pcg.legendSweepQueue.v1';
const jobKey = 'pcg.offlineAutoJob.v2';
const cfgKey = 'pcg.offlineAutoCfg.v1';
const script = fs.readFileSync(path.join(__dirname, '../legend-sweep.js'), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
const items = [{ id: 380, foe: 380, normal: true }, { id: 381, foe: 381, chroma: true }];

function shared() {
  return { data: { [cfgKey]: { on: true } }, entered: [], lock: null,
    save: { trainer: { id: 42, since: 17 }, mons: [{ id: 1, uid: 'one' }], adv: {} } };
}
function page(shared) {
  const timers = new Map();
  let serial = 0, alive = true;
  const storage = {
    get: async key => structuredClone({ [key]: shared.data[key] }),
    set: async value => Object.assign(shared.data, structuredClone(value))
  };
  const context = { console: { log() {}, error() {} }, Date, crypto: webcrypto,
    setTimeout: fn => { timers.set(++serial, fn); return serial; }, clearTimeout: id => timers.delete(id),
    PointerEvent: class {}, location: { origin: 'https://pokecatch-online.app', pathname: '/' },
    localStorage: { getItem: () => JSON.stringify(shared.save) }, chrome: { storage: { local: storage } },
    PCG_OFFLINE_AUTO_V2_API: { busy: false, cfg: { on: true } },
    navigator: { locks: { request: async (name, options, run) => {
      if (shared.lock) return run(null);
      const lock = shared.lock = { name };
      try { return await run(lock); } finally { if (shared.lock === lock) shared.lock = null; }
    } } },
    document: { querySelectorAll: () => [], querySelector: selector => {
      const id = Number(/data-zone="(\d+)"/.exec(selector)?.[1]);
      if (!id) return null;
      return { disabled: false, getBoundingClientRect: () => ({ width: 50, height: 40, left: 0, top: 0 }),
        dispatchEvent() {}, click() { shared.entered.push(id); shared.save.adv.zone = { id }; } };
    } }
  };
  vm.createContext(context);
  vm.runInContext(script, context);
  const api = context.PCG_LEGEND_SWEEP_API;
  return { context, api, storage,
    close() { alive = false; timers.clear(); shared.lock = null; },
    async pumpUntil(check) {
      for (let i = 0; i < 100; i++) {
        await flush();
        if (check()) return;
        if (!alive) break;
        const timer = timers.entries().next().value;
        if (timer) { timers.delete(timer[0]); timer[1](); }
      }
      assert.ok(check(), '状态未按预期推进：' + JSON.stringify(shared.data[queueKey]));
    } };
}
function job(item, token) {
  return { id: item.id, foe: item.foe, target: { chroma: !!item.chroma }, sweepToken: token };
}
async function first(shared) {
  const p = page(shared);
  p.api.setSweepList(items);
  p.api.sweep(null, 75, 60000, async () => true).catch(() => {});
  await p.pumpUntil(() => shared.entered.length === 1);
  const firstJob = job(items[0]);
  firstJob.sweepToken = await p.api.bindJob(firstJob);
  assert.ok(firstJob.sweepToken);
  return { p, firstJob };
}

test('两个目标跨页面恢复：第一只核实后仅进入第二只，重复结算不能再次推进', async () => {
  const s = shared();
  const { p: old, firstJob } = await first(s);
  old.close();
  const next = page(s);
  let finished = null;
  const run = next.api.resume(null, async () => true).then(result => { finished = result; });
  await next.pumpUntil(() => next.api.sweeping);
  s.save.dex = { unrelated: { shiny: true } };
  await next.pumpUntil(() => s.data[queueKey].phase === 'waiting');
  assert.deepEqual(s.entered, [380], '普通图鉴变化不能视为第一只已捕获');
  assert.equal(await next.api.captured({ ...firstJob, foe: 999 }), false);
  assert.equal(await next.api.captured({ ...firstJob, sweepToken: 'other' }), false);
  assert.equal(await next.api.captured(firstJob), true);
  s.save.adv.zone = null;
  await next.pumpUntil(() => s.entered.length === 2);
  assert.deepEqual(s.entered, [380, 381]);
  assert.equal(await next.api.captured(firstJob), false, '旧目标重复结算不能跳过第二只');
  const secondJob = job(items[1]);
  secondJob.sweepToken = await next.api.bindJob(secondJob);
  assert.equal(await next.api.captured(secondJob), true);
  s.save.adv.zone = null;
  await next.pumpUntil(() => finished);
  await run;
  assert.equal(finished.done, 2);
  assert.equal(s.data[queueKey].phase, 'completed');
  assert.equal(await next.api.resume(null, async () => true), null);
  next.close();
});

test('重抽刷新只恢复当前目标，停止后刷新不再恢复旧队列', async () => {
  const s = shared();
  const { p: old } = await first(s);
  old.close();
  const retry = page(s);
  retry.api.resume(null, async () => true).catch(() => {});
  await retry.pumpUntil(() => retry.api.sweeping);
  assert.equal(s.data[queueKey].index, 0);
  assert.deepEqual(s.entered, [380]);
  await retry.api.stop();
  await retry.pumpUntil(() => !retry.api.sweeping);
  retry.close();
  const afterStop = page(s);
  assert.equal(await afterStop.api.resume(null, async () => true), null);
  assert.deepEqual(s.entered, [380]);
  afterStop.close();
});

test('账号切换或关闭自动抓取后，旧队列不能恢复', async () => {
  for (const mode of ['account', 'disabled']) {
    const s = shared();
    const { p } = await first(s);
    p.close();
    if (mode === 'account') s.save.trainer.id++;
    else s.data[cfgKey].on = false;
    const next = page(s);
    assert.equal(await next.api.resume(null, async () => true), null);
    assert.equal(s.data[queueKey].phase, 'stopped');
    assert.deepEqual(s.entered, [380]);
    next.close();
  }
});

test('同一队列多页面互斥，副页面不能另起一轮', async () => {
  const s = shared();
  const { p } = await first(s);
  const other = page(s);
  const result = await other.api.resume(null, async () => true);
  assert.equal(result.ok, false);
  assert.match(result.reason, /其他页面/);
  assert.deepEqual(s.entered, [380]);
  other.close();
  p.close();
});

test('自动版恢复结算阶段时，先交接队列再清单目标任务，失败时停止队列', async () => {
  for (const stage of [3, 0]) {
    const s = shared();
    const { p: old, firstJob } = await first(s);
    old.close();
    const p = page(s), calls = [];
    Object.assign(firstJob, { phase: 'settle', owner: JSON.stringify([42, 17]), tick: 1, name: '测试', limit: 5 });
    s.data[jobKey] = firstJob;
    s.save.lastTick = 2;
    s.save.adv.zone = null;
    const originalCaptured = p.api.captured;
    p.api.captured = async j => { calls.push('captured'); return originalCaptured(j); };
    const originalSet = p.storage.set;
    p.storage.set = async value => { if (value[jobKey] === null) calls.push('clear'); return originalSet(value); };
    const elements = new Map();
    p.context.document.createElement = () => ({ style: {}, isConnected: true, remove() {}, attachShadow: () => ({
      innerHTML: '', querySelector: id => {
        if (!elements.has(id)) elements.set(id, { hidden: true, textContent: '', innerHTML: '' });
        return elements.get(id);
      }
    }) });
    p.context.document.documentElement = { appendChild() {} };
    p.context.document.querySelector = selector => selector.includes('button[data-screen]') ? {} : null;
    p.context.PCG_RAID_POOL = { pool: async () => [{ task: async () => stage }], disposePool() {} };
    p.context.setInterval = () => {};
    p.context.CustomEvent = class {};
    p.context.dispatchEvent = () => {};
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../offline-auto-v2.js'), 'utf8'), p.context);
    let done = false;
    const run = p.context.PCG_OFFLINE_AUTO_V2_API.tick().then(() => { done = true; });
    await p.pumpUntil(() => done);
    await run;
    if (stage === 3) assert.equal(s.data[jobKey], null);
    else { assert.equal(s.data[jobKey].phase, 'failed'); assert.match(s.data[jobKey].error, /未确认捕获/); }
    if (stage === 3) {
      assert.deepEqual(calls.slice(0, 2), ['captured', 'clear']);
      assert.equal(s.data[queueKey].index, 1);
    } else {
      assert.equal(s.data[queueKey].phase, 'stopped');
      assert.equal(s.data[queueKey].index, 0);
    }
    p.close();
  }
});
