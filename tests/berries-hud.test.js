const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { load, save, freeze, root } = require('./helpers.cjs');

test('目标吃果采用实时进图窗口，确认前不进图，换目标取消迟到消费', async () => {
  for (const cancel of [false, true]) {
    const nodes = new Map(), timers = [], attempts = [];
    let current = save({ wildN: 180, items: { 'enigma-berry': 2 }, adv: { chapter: 0, unlocked: 0, node: 0 } });
    let finish, clicks = 0;
    const element = id => {
      const el = { id, style: {}, dataset: {}, rows: [], scrollTop: 0,
        classList: { contains: () => false, toggle() {} }, setAttribute() {}, querySelectorAll: () => el.rows,
        get innerHTML() { return el.html || ''; }, set innerHTML(html) {
          el.html = html;
          if (id === 'pc-list') el.rows = [...html.matchAll(/<button[^>]*?data-id="(\d+)" aria-pressed="(true|false)"[^>]*>/g)]
            .map(m => ({ dataset: { id: m[1], ...(/data-fruit-plan="1"/.test(m[0])?{fruitPlan:'1'}:{}) }, active: m[2] === 'true', disabled:/\sdisabled(?:\s|=)/.test(m[0]) }));
          else for (const m of html.matchAll(/id="([^"]+)"/g)) if (!nodes.has(m[1])) nodes.set(m[1], element(m[1]));
        } };
      return el;
    };
    const doc = { getElementById: id => nodes.get(id), createElement: () => element('host'),
      body: { appendChild: el => nodes.set(el.id, el) } };
    const ctx = load({ document: doc, setInterval: fn => timers.push(fn), addEventListener() {} });
    const prefs={},bindPrefs=ctx.PCG_ROAD_PREFERENCES.bind;ctx.PCG_ROAD_PREFERENCES.bind=options=>bindPrefs({...options,storage:{get:async key=>({[key]:prefs[key]}),set:async values=>Object.assign(prefs,structuredClone(values))}});
    ctx.PCG_SAVE.read = () => ({ ...current, wildN: 100 });
    ctx.PCG_NATIVE_NAVIGATION.read = () => current;
    ctx.PCG_ROAD_SHINY.scan = s => ({ ready: true, base: s.wildN, merged: [{ gap: 200 - s.wildN, tier: 0 }] });
    ctx.PCG_ROAD_SHINY.wildRoll = () => 0;
    ctx.PCG_CAPTURE_OUTCOME.evaluate = () => ({ state: 'catch', weight: 1, label: '预计投球通过' });
    ctx.PCG_ROUTING.build = () => [{ id: 10, name: '绿毛虫', rate: 255, chId: 0, j: 15,
      probability: 1, entryK: 185, routes: [185, 186].map(entryK => ({ id: 10, chId: 0, probability: 1, j: 200 - entryK, entryK })) }];
    const original = ctx.PCG_ENCOUNTERS.create;
    ctx.PCG_ENCOUNTERS.create = s => ({ ...original(s), nodes: () => Array.from({ length: 21 }, () => ({})),
      predict: () => ({ candidates: [{ id: 10, probability: s.buffs?.dex?.key === 'enigma-berry' ? 1 : 0.5 }] }) });
    ctx.PCG_MAP_ACTIONS.prepare = async () => ({ chId: 0 });
    ctx.PCG_MAP_ACTIONS.commit = () => { clicks++; return { clicked: false }; };
    ctx.PCG_BERRY_ACTIONS.eat = (key, valid) => new Promise(resolve => {
      attempts.push(key);
      finish = () => {
        const allowed = valid();
        if (allowed) current = { ...current, items: { 'enigma-berry': 1 },
          buffs: { dex: { key, until: Date.now() + 3600000 } } };
        resolve({ ok: allowed, clicked: allowed, reason: allowed ? '' : '目标已取消' });
      };
    });
    vm.runInContext(fs.readFileSync(path.join(root, 'content.js'), 'utf8'), ctx);
    await new Promise(resolve => setImmediate(resolve));
    timers[0]();
    nodes.get('pc-road-auto-recommend').onclick(); // Existing automatic route task, explicitly enabled.
    const auto = nodes.get('pc-track-berry');
    auto.onclick();
    // The freshly authorized route may already be preparing navigation; wait for that harmless preparation to release its lock.
    await new Promise(resolve => setImmediate(resolve)); timers[0]();
    assert.deepEqual(attempts, ['enigma-berry'], nodes.get('pc-target-berry-status').textContent + '；' + nodes.get('pc-status').innerText);
    timers[0](); timers[1]();
    assert.equal(clicks, 0, '吃果确认期间不进图');
    if (cancel) nodes.get('pc-track-berry').onclick();
    finish();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(!!current.buffs.dex, !cancel);
    timers[0]();
    assert.equal(attempts.length, 1, '同类生效或取消后不重复消费');
    if (!cancel) assert.match(nodes.get('pc-target-berry-status').textContent, /已生效/);
  }
});

test('遭遇果拓展从无目标到百变怪，管理冲突或人工停止取消，生效后才选目标', async () => {
  for (const mode of ['normal', 'stop', 'managed', 'preview', 'manual', 'failed']) {
    const nodes = new Map(), timers = [], attempts = [];
    let current = save({ wildN: 190, items: { 'nanab-berry': 2, 'bluk-berry': 2 },
      dex: { 16: { shiny: true }, 17: { shiny: true }, 18: { shiny: true } },
      adv: { chapter: 0, unlocked: 0, node: 0 } });
    const el = id => {
      const e = { id, style: {}, dataset: {}, rows: [], scrollTop: 0,
        classList: { contains: () => false, toggle() {} }, setAttribute() {}, querySelectorAll: () => e.rows,
        get innerHTML() { return e.html || ''; }, set innerHTML(html) {
          e.html = html;
          if (id === 'pc-preview') e.rows = [...html.matchAll(/data-preview="(\d+)"/g)].map(m => ({ dataset: { preview: m[1] } }));
          else if (id === 'pc-list') e.rows = [...html.matchAll(/<button[^>]*?data-id="(\d+)" aria-pressed="(true|false)"[^>]*>/g)].map(m => ({ dataset: { id: m[1], ...(/data-fruit-plan="1"/.test(m[0])?{fruitPlan:'1'}:{}) }, active: m[2] === 'true', disabled:/\sdisabled(?:\s|=)/.test(m[0]) }));
          else for (const m of html.matchAll(/id="([^"]+)"/g)) if (!nodes.has(m[1])) nodes.set(m[1], el(m[1]));
        } };
      return e;
    };
    const doc = { getElementById: id => nodes.get(id), createElement: () => el('host'), body: { appendChild: e => nodes.set(e.id, e) } };
    const ctx = load({ document: doc, setInterval: fn => timers.push(fn), addEventListener() {},
      chrome: { storage: { local: { get: async () => ({}), set: async () => {} } } } });
    ctx.PCG_SAVE.read = ctx.PCG_NATIVE_NAVIGATION.read = () => current;
    ctx.PCG_ROAD_SHINY.scan = s => ({ ready: true, base: s.wildN, merged: [{ gap: 200 - s.wildN, tier: 0 }] });
    ctx.PCG_ROAD_SHINY.wildRoll = () => 0;
    ctx.PCG_CAPTURE_OUTCOME.evaluate = (s, row) => ({ state: row.id === 10 || row.id === 132 ? 'catch' : 'flee', weight: 1 });
    ctx.PCG_ROUTING.build = s => {
      const id = s.buffs?.rare?.key === 'nanab-berry' ? 132 : 16;
      const routes = [197, 198].map(entryK => ({ id, chId: 0, probability: 1, j: 200 - entryK, entryK }));
      return [{ ...routes[0], routes, rate: 255, name: id === 132 ? '百变怪' : '波波' }];
    };
    const create = ctx.PCG_ENCOUNTERS.create;
    ctx.PCG_ENCOUNTERS.create = (s, at) => ({ ...create(s, at), nodes: () => Array(8).fill({}),
      predict: () => ({ candidates: [{ id: s.buffs?.rare?.key === 'nanab-berry' ? 132 : 16, probability: 1 }] }) });
    let finish;
    ctx.PCG_BERRY_ACTIONS.eat = (key, valid) => new Promise(resolve => {
      attempts.push(key);
      finish = () => {
        if (mode === 'failed') return resolve({ ok: false, reason: '未确认库存减少' });
        const ok = valid();
        if (ok) current = { ...current, items: { ...current.items, [key]: 1 }, buffs: { rare: { key, until: Date.now() + 3600000 } } };
        resolve({ ok, clicked: ok });
      };
    });
    ctx.PCG_MAP_ACTIONS.prepare = async () => null;
    vm.runInContext(fs.readFileSync(path.join(root, 'content.js'), 'utf8'), ctx);
    await new Promise(resolve => setImmediate(resolve)); timers[0]();
    nodes.get('pc-panel').hidden=false;nodes.get('pc-tab-road').onclick();nodes.get('pc-road-auto-recommend').onclick();
    assert.match(nodes.get('pc-list').innerHTML, /百变怪/);
    assert.match(nodes.get('pc-list').innerHTML, /仅预演/);
    assert.match(nodes.get('pc-list').innerHTML, /蕉香果/);
    timers[0](); assert.deepEqual(attempts, []);
    if (mode === 'preview') continue;
    if (mode === 'managed') nodes.get('pc-berry-list').onchange({ target: { dataset: { berry: 'bluk-berry' }, checked: true } });
    nodes.get('pc-track-berry').onclick();
    assert.ok(!nodes.get('pc-list').rows.some(row => row.dataset.id === '132'&&!row.dataset.fruitPlan));
    if (mode === 'manual' || mode === 'failed') {
      nodes.get('pc-panel').hidden = false;
      nodes.get('pc-preview').querySelector = sel => sel === 'details[open]' ? { open: true } : null;
      timers[0](); assert.deepEqual(attempts, []);
      const row=nodes.get('pc-list').rows.find(r=>r.dataset.fruitPlan==='1'&&!r.disabled);assert.ok(row);row.onclick();row.onclick();
      assert.equal(attempts.length,1);
    }
    timers[0]();
    if (mode === 'managed') {
      assert.ok(!attempts.includes('nanab-berry'));
      if (finish) finish();
    } else {
      assert.deepEqual(attempts, ['nanab-berry']);
      if (mode === 'stop') nodes.get('pc-track-berry').onclick();
      finish(); await new Promise(resolve => setImmediate(resolve)); timers[0]();
      if (mode === 'failed') {
        assert.match(nodes.get('pc-target-berry-status').textContent, /未确认库存减少/);
        assert.equal(current.items['nanab-berry'], 2);
        assert.equal(attempts.length, 1);
      }
      if (mode === 'manual') assert.match(nodes.get('pc-target-berry-status').textContent, /已切换追踪百变怪/);
      assert.equal(nodes.get('pc-list').rows.some(row => row.dataset.id === '132' && row.active), mode === 'normal' || mode === 'manual');
    }
  }
});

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
        if (id === 'pc-list') el.rows = Array.from(html.matchAll(/<button[^>]*?data-id="(\d+)" aria-pressed="(true|false)"[^>]*>/g), m => ({ dataset: { id: m[1], ...(/data-fruit-plan="1"/.test(m[0])?{fruitPlan:'1'}:{}) }, active: m[2] === 'true', disabled:/\sdisabled(?:\s|=)/.test(m[0]) }));
        else for (const m of html.matchAll(/id="([^"]+)"/g)) if (!nodes.has(m[1])) nodes.set(m[1], element(m[1]));
      }
    };
    return el;
  }
  const document = { getElementById: id => nodes.get(id), createElement: () => element('host'), body: { appendChild: el => nodes.set(el.id, el) } };
  snapshot = freeze(save({ wildN: 100, items: { 'starf-berry': 2 }, buffs: { shiny: { key: 'starf-berry', until: time + 10 } } }));
  const blocked = () => { throw new Error('不得直接写游戏存档'); };
  const settings={};
  ctx = load({ document, Date: Clock, addEventListener() {}, setInterval: cb => timers.push(cb), localStorage: { setItem: blocked }, sessionStorage: { setItem: blocked },
    chrome: { storage: { local: { get: async () => ({ 'pcg.autoBerries.v1': { [ctx.PCG_BERRIES.scope(snapshot)]: ['starf-berry'] },...settings }), set: async values => Object.assign(settings,structuredClone(values)) } } } });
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
  await new Promise(resolve => setImmediate(resolve)); timers[0]();nodes.get('pc-road-auto-recommend').onclick();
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
