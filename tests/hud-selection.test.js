const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { load, save, freeze, root } = require('./helpers.cjs');

function boot({ empty = false } = {}) {
  const elements = new Map(), timers = [], actions = [];
  let current = freeze(save()), ready = !empty, targetPresent = true;
  function element(id) {
    const el = { id, style: {}, dataset: {}, scrollTop: 0, rows: [], classList: { contains: () => false, toggle() {} },
      setAttribute() {}, querySelectorAll: () => el.rows,
      get innerHTML() { return el.html || ''; },
      set innerHTML(html) {
        el.html = html;
        if (id === 'pc-list') el.rows = Array.from(html.matchAll(/data-id="(\d+)" aria-pressed="(true|false)"/g), m => ({ dataset: { id: m[1] }, pressed: m[2] === 'true' }));
        else for (const m of html.matchAll(/id="([^"]+)"/g)) if (!elements.has(m[1])) elements.set(m[1], element(m[1]));
      }
    };
    return el;
  }
  const document = { getElementById: id => elements.get(id), createElement: () => element('host'), body: { appendChild: el => elements.set(el.id, el) } };
  const blocked = () => { throw new Error('禁止写游戏数据'); };
  const ctx = load({ document, addEventListener() {}, setInterval: fn => timers.push(fn), localStorage: { setItem: blocked }, sessionStorage: { setItem: blocked } });
  ctx.PCG_SAVE.read = () => current;
  const nextK = () => current.wildN > 200 ? 400 : 200;
  ctx.PCG_ROAD_SHINY.scan = () => ({ ready: true, base: current.wildN, merged: [{ gap: nextK() - current.wildN, k: nextK(), tier: 0 }] });
  ctx.PCG_ROUTING.build = () => ready ? [1, 10, 25].map(id => ({ id, name: ctx.PC_DATA[id].n, rate: ctx.PC_DATA[id].r, probability: 1, chId: 0, j: 2, entryK: nextK() - 2,
    routes: [nextK() - 3, nextK() - 2].map(entryK => ({ id, probability: 1, chId: 0, j: nextK() - entryK, entryK })) })) : [];
  const engineCreate = ctx.PCG_ENCOUNTERS.create;
  ctx.PCG_ENCOUNTERS.create = snapshot => ({ ...engineCreate(snapshot), nodes: () => [{}, {}, {}, {}],
    predict: () => ({ candidates: (targetPresent ? [1, 10, 25] : [99]).map(id => ({ id, probability: 1 })) }) });
  ctx.PCG_MAP_ACTIONS.prepare = async ch => ({ chId: ch });
  ctx.PCG_MAP_ACTIONS.commit = (prepared, valid, confirm) => {
    if (!valid(current)) return { clicked: false };
    actions.push(prepared.chId); current = freeze({ ...current, adv: { ...current.adv, chapter: prepared.chId, node: 0 } });
    const plan = confirm(current); return { clicked: true, ok: !!plan, plan };
  };
  vm.runInContext(fs.readFileSync(path.join(root, 'content.js'), 'utf8'), ctx, { filename: 'content.js' });
  return { document, elements, actions, snapshot: () => current, tick: () => { timers[0](); timers[1](); },
    ready: () => { ready = true; }, unavailable: () => { targetPresent = false; }, setSave: s => { current = freeze(s); },
    selected: () => elements.get('pc-list').rows.filter(r => r.pressed).map(r => r.dataset.id) };
}

test('首次打开自动选中按收益排序的第一候选，而不是数据原始第一项', () => {
  const h = boot();
  assert.equal(h.elements.get('pc-list').rows[0].dataset.id, '10');
  assert.deepEqual(h.selected(), ['10']);
  assert.match(h.elements.get('pc-track').innerHTML, /绿毛虫/);
  assert.deepEqual(h.actions, []);
});

test('用户手动改选后，定时刷新与实际捕获果变化均不抢回第一名', () => {
  const h = boot();
  const before = JSON.stringify(h.snapshot());
  h.elements.get('pc-list').rows.find(r => r.dataset.id === '1').onclick();
  h.tick();
  h.setSave({ ...h.snapshot(), buffs: { capture: { key: 'golden-razz-berry', until: Date.now() + 3600000 } } });
  h.tick();
  assert.deepEqual(h.selected(), ['1']);
  assert.equal(JSON.stringify({ ...h.snapshot(), buffs: {} }), before);
});

test('初始没有候选时等待，第一次出现有效候选再默认选择', () => {
  const h = boot({ empty: true });
  assert.deepEqual(h.selected(), []);
  h.ready();
  h.setSave({ ...h.snapshot(), wildN: 101 });
  h.tick();
  assert.deepEqual(h.selected(), ['10']);
});

test('无关章节解锁或图鉴变化只重查所选路线，不误清空选中目标', () => {
  const h = boot(), s = h.snapshot();
  h.setSave({ ...s, adv: { ...s.adv, unlocked: s.adv.unlocked - 1 } });
  h.tick();
  assert.deepEqual(h.selected(), ['10']);
  assert.deepEqual(h.actions, []);
});

test('所选路线真实变化时保留目标与暂停原因，不继续进图', () => {
  const h = boot(), s = h.snapshot();
  h.unavailable();
  h.setSave({ ...s, wildN: 198, dex: { 25: { n: 1 } } });
  h.tick();
  assert.deepEqual(h.selected(), ['10']);
  assert.match(h.elements.get('pc-track').innerHTML, /已暂停|暂不可遇见/);
  assert.deepEqual(h.actions, []);
});

test('默认选中目标后，到达入图序号会复用原有自动进图流程', async () => {
  const h = boot();
  h.setSave({ ...h.snapshot(), wildN: 198 });
  h.tick();
  await new Promise(resolve => setImmediate(resolve));
  h.tick();
  assert.deepEqual(h.actions, [0]);
});
test('已进图后原路线离开可进图候选列表，仍固定显示已选目标与等待状态', async () => {
  const h = boot();
  h.setSave({ ...h.snapshot(), wildN: 198 });
  h.tick(); await new Promise(resolve => setImmediate(resolve));
  h.tick();
  h.setSave({ ...h.snapshot(), wildN: 199 });
  h.tick();
  assert.deepEqual(h.selected(), ['10']);
  assert.match(h.elements.get('pc-track').innerHTML, /已进图|距目标还剩/);
  assert.match(h.elements.get('pc-list').innerHTML, /已进图等待/);
  assert.deepEqual(h.actions, [0]);
});

test('目标战斗未结算时保持本轮，结算后重读图鉴自动选择下一轮', () => {
  const h = boot();
  h.setSave({ ...h.snapshot(), wildN: 201, adv: { ...h.snapshot().adv, capture: { on: true, target: 'new', shiny: true }, battle: { kind: 'wild', wk: 200 } },
    dex: { 10: { shiny: true }, 11: { shiny: true }, 12: { shiny: true } } });
  h.tick();
  assert.deepEqual(h.selected(), ['10']);
  assert.match(h.elements.get('pc-track').innerHTML, /等待.*结算/);
  h.setSave({ ...h.snapshot(), adv: { ...h.snapshot().adv, battle: null } }); h.tick();
  assert.deepEqual(h.selected(), ['25']);
  assert.doesNotMatch(h.elements.get('pc-track').innerHTML, /等待.*结算/);
  assert.deepEqual(h.actions, []);
});

test('关闭自动追踪后，下一轮不会被定时器重新授权', () => {
  const h = boot();
  h.elements.get('pc-auto-track').onchange({ target: { checked: false } });
  h.setSave({ ...h.snapshot(), wildN: 201 }); h.tick(); h.tick();
  assert.deepEqual(h.selected(), ['10']); assert.deepEqual(h.actions, []);
  assert.match(h.elements.get('pc-track').innerHTML, /已结束/);
});

test('后台跨过整段入图窗口，前台不补点，目标结算后按新图鉴续追', async () => {
  const h = boot();
  h.setSave({ ...h.snapshot(), wildN: 196 });
  h.tick();
  h.document.hidden = true;
  h.tick();
  await new Promise(resolve => setImmediate(resolve));
  h.setSave({ ...h.snapshot(), wildN: 199 });
  h.document.hidden = false;
  h.tick();
  assert.match(h.elements.get('pc-track').innerHTML, /已错过全部入图点/);
  h.setSave({ ...h.snapshot(), wildN: 201, dex: { 10: { shiny: true }, 11: { shiny: true }, 12: { shiny: true } },
    adv: { ...h.snapshot().adv, battle: { wk: 200 } } });
  h.tick();
  assert.deepEqual(h.selected(), ['10']);
  h.setSave({ ...h.snapshot(), adv: { ...h.snapshot().adv, battle: null } });
  h.tick();
  assert.deepEqual(h.selected(), ['25']);
  assert.deepEqual(h.actions, []);
});
