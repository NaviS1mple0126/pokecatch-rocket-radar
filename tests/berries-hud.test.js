const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { load, save, freeze, root } = require('./helpers.cjs');

test('星桃果到期续吃期间暂停进图，生效确认后保留追踪并恢复进图', async () => {
  let time = new Date(2026, 11, 19, 12).getTime(), snapshot, ctx, finish;
  const nodes = new Map(), timers = [], consumed = [], mapActions = [];
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [time])); }
    static now() { return time; }
  }
  function element(id) {
    const el = { id, style: {}, dataset: {}, rows: [], scrollTop: 0, classList: { contains: () => false, toggle() {} },
      setAttribute() {}, querySelectorAll: () => el.rows,
      get innerHTML() { return el.html || ''; },
      set innerHTML(html) {
        el.html = html;
        if (id === 'pc-list') el.rows = Array.from(html.matchAll(/data-id="(\d+)" aria-pressed="(true|false)"/g), m => ({ dataset: { id: m[1] }, active: m[2] === 'true' }));
        else for (const m of html.matchAll(/id="([^"]+)"/g)) if (!nodes.has(m[1])) nodes.set(m[1], element(m[1]));
      }
    };
    return el;
  }
  const document = { getElementById: id => nodes.get(id), createElement: () => element('host'), body: { appendChild: el => nodes.set(el.id, el) } };
  snapshot = freeze(save({ wildN: 100, items: { 'starf-berry': 2 }, buffs: { shiny: { key: 'starf-berry', until: time + 10 } } }));
  const blocked = () => { throw new Error('不得直接写游戏存档'); };
  ctx = load({ document, Date: Clock, addEventListener() {}, setInterval: cb => timers.push(cb), localStorage: { setItem: blocked }, sessionStorage: { setItem: blocked },
    chrome: { storage: { local: { get: async () => ({ 'pcg.autoBerries.v1': { [ctx.PCG_BERRIES.scope(snapshot)]: ['starf-berry'] } }), set: async () => {} } } } });
  ctx.PCG_SAVE.read = () => snapshot;
  ctx.PCG_CAPTURE_OUTCOME.evaluate = () => ({ state: 'catch', label: '可捕获', weight: 1 });
  ctx.PCG_ROAD_SHINY.scan = () => ({ ready: true, base: snapshot.wildN, merged: [{ gap: 200 - snapshot.wildN, tier: 1 }] });
  ctx.PCG_ROUTING.build = () => [{ id: 10, name: '绿毛虫', rate: 255, probability: 1, chId: 0, j: 2, entryK: 198,
    routes: [197, 198].map(entryK => ({ id: 10, probability: 1, chId: 0, j: 200 - entryK, entryK })) }];
  const createEngine = ctx.PCG_ENCOUNTERS.create;
  ctx.PCG_ENCOUNTERS.create = s => ({ ...createEngine(s), nodes: () => [{}, {}, {}, {}], predict: () => ({ candidates: [{ id: 10, probability: 1 }] }) });
  ctx.PCG_BERRY_ACTIONS.eat = (key, valid) => new Promise(resolve => {
    finish = () => {
      assert.equal(valid(), true);
      consumed.push(key);
      snapshot = freeze({ ...snapshot, items: { 'starf-berry': 1 }, buffs: { shiny: { key, until: time + 3600000 } } });
      resolve({ ok: true });
    };
  });
  ctx.PCG_MAP_ACTIONS.prepare = async () => ({ chId: 0 });
  ctx.PCG_MAP_ACTIONS.commit = (p, valid, confirm) => {
    if (!valid(snapshot)) return { clicked: false };
    mapActions.push('restart'); snapshot = freeze({ ...snapshot, adv: { ...snapshot.adv, chapter: 0, node: 0 } });
    const plan = confirm(snapshot); return { clicked: true, ok: !!plan, plan };
  };
  vm.runInContext(fs.readFileSync(path.join(root, 'content.js'), 'utf8'), ctx);
  await new Promise(resolve => setImmediate(resolve)); timers[0]();
  assert.equal(nodes.get('pc-list').rows.find(r => r.active).dataset.id, '10');
  time += 11; snapshot = freeze({ ...snapshot, wildN: 198 });
  timers[0](); await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof finish, 'function');
  timers[0](); assert.deepEqual(mapActions, []);
  finish(); await new Promise(resolve => setImmediate(resolve));
  timers[1]();
  assert.deepEqual(consumed, ['starf-berry']);
  assert.deepEqual(mapActions, ['restart']);
  assert.equal(nodes.get('pc-list').rows.find(r => r.active).dataset.id, '10');
});
