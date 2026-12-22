const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { load, save, freeze, root } = require('./helpers.cjs');
const turn = () => new Promise(r => setImmediate(r));
function shared() {
  let data = {}, holder = null;
  return { storage: { get: async key => ({ [key]: data[key] }), set: async values => { data = { ...data, ...JSON.parse(JSON.stringify(values)) }; } },
    locks: { request: (key, opts, callback) => {
      if (holder === key) return Promise.resolve(callback(null));
      holder = key; return Promise.resolve(callback({ name: key })).finally(() => { holder = null; });
    } }, data: () => data };
}
function boot(sharedState, initial) {
  const nodes = new Map(), timers = [], events = {}, actions = [];
  let current = initial || save({ mons: [], wildN: 190, adv: { chapter: 0, unlocked: 2, node: 1, nodes: [{}, {}, {}, {}], runs: 5, loops: [0] } });
  const element = id => {
    const e = { id, style: {}, dataset: {}, rows: [], scrollTop: 0, open: false,
      classList: { contains: () => false, toggle() {} }, setAttribute() {}, addEventListener() {}, querySelectorAll: () => e.rows,
      get innerHTML() { return e.html || ''; }, set innerHTML(html) {
        e.html = html;
        if (id === 'pc-list') e.rows = [...html.matchAll(/data-id="(\d+)" aria-pressed="(true|false)"/g)].map(m => ({ dataset: { id: m[1] }, active: m[2] === 'true' }));
        else for (const m of html.matchAll(/id="([^"]+)"/g)) if (!nodes.has(m[1])) nodes.set(m[1], element(m[1]));
      } };
    return e;
  };
  const document = { getElementById: id => nodes.get(id), createElement: () => element('host'),
    body: { appendChild: e => nodes.set(e.id, e) } };
  const c = load({ document, setInterval: fn => timers.push(fn), addEventListener: (name, fn) => { const previous = events[name]; events[name] = (...args) => { previous?.(...args); fn(...args); }; },
    navigator: { locks: sharedState.locks }, chrome: { storage: { local: sharedState.storage } } });
  c.PCG_SAVE.read = c.PCG_NATIVE_NAVIGATION.read = () => current;
  c.PCG_CAPTURE_OUTCOME.evaluate = () => ({ state: 'catch', label: '预计投球通过', weight: 1 });
  c.PCG_ROAD_SHINY.scan = s => ({ ready: true, base: s.wildN, merged: [200, 400, 600, 800, 1000].filter(K => K >= s.wildN).map(K => ({ gap: K - s.wildN, tier: 0 })) });
  const create = c.PCG_ENCOUNTERS.create;
  c.PCG_ENCOUNTERS.create = (s, at) => ({ ...create(s, at), nodes: () => Array(8).fill({}),
    predict: () => ({ candidates: [10, 25, 133].map(id => ({ id, probability: 1 })) }) });
  c.PCG_ROUTING.build = (s, base, K) => [10, 25, 133].map(id => {
    const routes = [K - 3, K - 2].map(entryK => ({ id, chId: 0, probability: 1, entryK, j: K - entryK }));
    return { ...routes[0], routes, rate: 255, name: c.PC_DATA[id].n };
  });
  c.PCG_MAP_ACTIONS.prepare = async ch => ({ chId: ch });
  c.PCG_MAP_ACTIONS.commit = (p, valid, confirm) => {
    if (!valid(current)) return { clicked: false };
    actions.push(current.wildN); current = { ...current, adv: { ...current.adv, chapter: p.chId, node: 0 } };
    const plan = confirm(current); return { clicked: true, ok: !!plan, plan };
  };
  vm.runInContext(fs.readFileSync(path.join(root, 'content.js'), 'utf8'), c);
  return { c, nodes, events, actions, save: () => current, set: s => { current = freeze(s); },
    tick: () => { timers[0](); timers[1](); }, select: () => nodes.get('pc-list').rows.find(r => r.active)?.dataset.id,
    add: (id, amount) => { nodes.get('pc-queue-species').value = String(id); nodes.get('pc-queue-amount').value = amount; nodes.get('pc-queue-add').onclick(); },
    start: () => nodes.get('pc-queue-on').onchange({ target: { checked: true } }),
    stop: () => nodes.get('pc-auto-track').onchange({ target: { checked: false } }),
    restore: () => nodes.get('pc-resume-road').onchange({ target: { checked: true } }) };
}
async function ready(h) { for (let i = 0; i < 4; i++) { await turn(); h.tick(); } }
test('指定队列优先于补图鉴列表，新入包才推进数量，失败继续，全部完成停止', async () => {
  const state = shared(), h = boot(state); await ready(h);
  h.add(133, 2); h.add(25, 1); h.start(); await ready(h);
  assert.equal(h.select(), '133');
  h.set({ ...h.save(), wildN: 197 }); await ready(h); assert.deepEqual(h.actions, [197]);
  h.set({ ...h.save(), wildN: 201, mons: [{ uid: 'a', id: 133, shiny: true, wk: 200 }] }); await ready(h);
  const key = Object.keys(state.data()).find(k => k.startsWith('pcg.roadQueue'));
  assert.equal(state.data()[key].rows[0].done, 1);
  h.set({ ...h.save(), wildN: 397 }); await ready(h);
  h.set({ ...h.save(), wildN: 401 }); await ready(h);
  assert.equal(state.data()[key].rows[0].done, 1, '没有新入包不能扣数量');
  h.set({ ...h.save(), wildN: 597 }); await ready(h);
  h.set({ ...h.save(), wildN: 601, mons: [...h.save().mons, { uid: 'b', id: 133, shiny: true, wk: 600 }] }); await ready(h);
  assert.equal(h.select(), '25');
  h.set({ ...h.save(), wildN: 797 }); await ready(h);
  h.set({ ...h.save(), wildN: 801, mons: [...h.save().mons, { uid: 'c', id: 25, shiny: true, wk: 800 }] }); await ready(h);
  assert.deepEqual(state.data()[key].rows.map(r => r.done), [2, 1]);
  assert.equal(state.data()[key].enabled, false);
  assert.equal(h.nodes.get('pc-auto-track').checked, false, '队列全部完成后停止自动操作');
  h.stop(); await turn(); h.events.pagehide?.();
});
test('未授权刷新恢复时仅保留队列，不会默默切回普通自动抓取', async () => {
  const state = shared(), h = boot(state); await ready(h);
  h.add(133, 1); h.start(); await ready(h); h.events.pagehide?.(); await turn();
  const next = boot(state, h.save()); await ready(next);
  next.set({ ...next.save(), wildN: 197 }); await ready(next);
  assert.equal(next.actions.length, 0);
  assert.match(next.nodes.get('pc-collection-status').textContent, /队列已保存/);
  next.stop(); next.events.pagehide?.();
});

test('刷新只恢复授权目标，不重新打开吃果或垫步；另一标签不得并发，停止后不复活', async () => {
  const state = shared(), h = boot(state); await ready(h);
  h.add(133, 1); h.start(); h.restore(); await ready(h);
  const snapshot = h.save();
  const other = boot(state, snapshot); await ready(other);
  other.set({ ...snapshot, wildN: 197 }); await ready(other); assert.equal(other.actions.length, 0);
  h.events.pagehide?.(); await turn(); await ready(other);
  assert.equal(other.select(), '133', JSON.stringify({stored:state.data(),status:other.nodes.get('pc-collection-status').textContent,track:other.nodes.get('pc-track').innerHTML}));
  assert.notEqual(other.nodes.get('pc-fast-padding').checked, true);
  assert.notEqual(other.nodes.get('pc-track-berry').checked, true);
  other.stop(); await ready(other); other.events.pagehide?.(); await turn();
  const stopped = boot(state, other.save()); await ready(stopped);
  assert.equal(stopped.actions.length, 0);
  stopped.events.pagehide?.();
});
