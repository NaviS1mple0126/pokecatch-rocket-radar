const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { load, save, freeze, oracle, root } = require('./helpers.cjs');
const noon = new Date(2026, 11, 18, 12).getTime();

test('物种、等级及进化概率与上游随机数消费顺序一致，包含稀有果和图鉴果', () => {
  const ctx = load(), d = ctx.PC_ENCOUNTER_DATA;
  for (const berry of [null, 'cheri-berry', 'nanab-berry', 'enigma-berry']) {
    const buffs = berry ? { [d.buffBerries[berry].family]: { key: berry, until: noon + 100000 } } : {};
    const s = freeze(save({ buffs, dex: { 1: { regs: { kanto: 1 } } } }));
    const e = ctx.PCG_ENCOUNTERS.create(s, noon);
    for (let ch = 0; ch < d.chapters.length; ch++) {
      const ref = oracle(ctx, s, noon, ch);
      for (const route of d.chapters[ch].routes) for (const k of [100, 900]) {
        const node = { ...route, ch }, prediction = e.predict(node, ch, k);
        let sub = 0;
        const roll = () => ctx.PCG_ROAD_SHINY.speciesRoll(s, k, sub++);
        if (d.regions.find(r => r.key === d.chapters[ch].region).mythical && roll() < d.mythicalChance) continue;
        const pool = ref.pool(node, ch);
        if (!pool.length) { assert.equal(prediction, null); continue; }
        const selected = ref.pick(ref.weighted(pool, ch), roll);
        assert.equal(prediction.level, selected.level, `${berry}/${ch}/${route.name}/${k}`);
        const odds = ref.odds(ref.chain(selected.id, selected.level, ch));
        assert.equal(prediction.candidates.length, odds.filter(o => o.p > 0).length);
        for (let i = 0; i < prediction.candidates.length; i++) {
          const actual = prediction.candidates[i], expected = odds.filter(o => o.p > 0)[i];
          assert.equal(ctx.PCG_ENCOUNTERS.baseOf(actual.id), ctx.PCG_ENCOUNTERS.baseOf(expected.id));
          assert.ok(Math.abs(actual.probability - expected.p) < 1e-12);
        }
      }
    }
  }
});

test('全部特殊形态有名称、捕获率，形态进化可参与补图鉴收益', () => {
  const ctx = load();
  for (const f of ctx.PC_ENCOUNTER_DATA.forms) {
    assert.ok(ctx.PC_DATA[f.id]?.n, `缺少形态 ${f.id}`);
    assert.ok(ctx.PC_DATA[f.id].r > 0);
    assert.equal(ctx.PC_DATA[f.id].b, f.base, `形态 ${f.id} 的基础物种 ID 错误`);
    assert.equal(ctx.PC_FORM_DATA[f.id]?.base, f.base, `形态 ${f.id} 的展示映射错误`);
  }
  assert.equal(ctx.PC_DATA[720].n, '胡帕');
  assert.equal(ctx.PC_DATA[721].n, '波尔凯尼恩');
  assert.equal(ctx.PC_DATA[72001].n, '胡帕（解放形态）');
  assert.equal(ctx.PCG_ROAD_SHINY.shinyDexGain(59201, new Set()), 2);
  assert.equal(ctx.PC_DATA[66603].n, '彩粉蝶（高雅花纹）');
});

test('地区图鉴加成使用已加载地区数据，并认可已收录的其他形态', () => {
  const ctx = load(), dex = Object.fromEntries(Array.from({ length: 151 }, (_, i) => [i + 1, {}]));
  assert.equal(ctx.PCG_ROAD_SHINY.regionBonus(save({ dex }), 'kanto').mult, 2);
  delete dex[25];
  assert.equal(ctx.PCG_ROAD_SHINY.regionBonus(save({ dex }), 'kanto').mult, 1);
  const johto = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [i + 152, {}]));
  delete johto[201]; johto[20101] = {};
  assert.equal(ctx.PCG_ROAD_SHINY.regionBonus(save({ dex: johto }), 'johto').mult, 2);
});

test('未解锁章节不计算，已错过节点仅供查看，任务遮蔽不可捕获', () => {
  const ctx = load(), snapshot = save({ adv: { chapter: 0, unlocked: 0, gifts: {} } });
  const engine = ctx.PCG_ENCOUNTERS.create(snapshot, noon), rows = ctx.PCG_ROUTING.build(snapshot, 100, 100, engine);
  assert.ok(rows.length > 0);
  assert.ok(rows.every(r => r.chId === 0));
  const reachable=rows.map(r=>ctx.PCG_ROUTING.selectRoute(r,100,true)).filter(Boolean);
  assert.ok(reachable.length>0);assert.ok(reachable.every(r=>r.j===0&&r.entryK===100));
  const unavailable=rows.filter(r=>!ctx.PCG_ROUTING.selectRoute(r,100,true));
  assert.ok(unavailable.every(r=>r.routes.every(q=>q.entryK<100)));
  const result = engine.predict({ species: [25], areas: [], indoor: true, lv: [5, 5], veil: { after: 'unlock', ids: [25] } }, 0, 100);
  assert.equal(result.candidates[0].veiled, true);
});

test('大颚蚁路线展示真实家族阶段，低等级不能提示尚不可能出现的进化', () => {
  const ctx = load(), snapshot = freeze(save()), before = JSON.stringify(snapshot);
  const engine = ctx.PCG_ENCOUNTERS.create(snapshot, noon);
  const chapter = ctx.PC_ENCOUNTER_DATA.chapters.findIndex(c => c.region === 'hoenn');
  for (const [level, ids] of [[20, [328]], [37, [328, 329]], [50, [328, 329, 330]]]) {
    const result = engine.predict({ species: [328], lv: [level, level], indoor: true, areas: [] }, chapter, 100);
    assert.deepEqual(Array.from(result.candidates, p => p.id), ids);
    const row = { id: 328, name: '大颚蚁', probability: result.candidates[0].probability, stageCandidates: result.candidates };
    const html = ctx.PCG_HUD_UI.candidate(row, { chapter: '测试沙漠', need: 5 });
    assert.equal(html.includes('家族候选'), level >= 35);
    assert.equal(html.includes('超音波幼虫'), level >= 35);
    assert.equal(html.includes('沙漠蜻蜓'), level >= 45);
    if (level === 37) assert.match(html, /超音波幼虫 26.3%/);
  }
  assert.equal(JSON.stringify(snapshot), before);
});

test('自动追踪只有在入图序号恰好相等时就绪，条件变化立即失效', () => {
  const { trackState } = load().PCG_ROUTING;
  const t = { K: 110, entryK: 105, contextKey: 'a', restarted: false };
  assert.equal(trackState(t, 104, 'a'), 'pending');
  assert.equal(trackState(t, 105, 'a'), 'ready');
  assert.equal(trackState(t, 106, 'a'), 'missed');
  assert.equal(trackState(t, 105, 'b'), 'invalid');
  assert.equal(trackState({ ...t, restarted: true }, 106, 'a'), 'waiting');
});

test('自动进图仅点击目标章节按钮，遇到 Mega 面板先切回章节并验证成功', async () => {
  const clicked = [], snapshot = save({ adv: { chapter: 0, unlocked: 5, node: 8 } });
  let chapterView = false;
  const button = (name, action) => ({ classList: { contains: c => c === 'sel' }, click() { clicked.push(name); action?.(); } });
  const map = {
    '#screen-map.active': {},
    '.mp-row[data-ch="1"]': button('row'),
    '#screen-map [data-ch-tab="chapter"]': { classList: { contains: () => false }, click() { clicked.push('chapter'); chapterView = true; } }
  };
  const doc = { querySelector: selector => selector === '#screen-map .mp-go[data-go="1"]:not([disabled])'
    ? chapterView ? button('go', () => { snapshot.adv = { ...snapshot.adv, chapter: 1, node: 0, battle: null }; }) : null
    : map[selector] || null };
  const ctx = load({ document: doc, setTimeout: fn => { fn(); } });
  ctx.PCG_SAVE.read = () => snapshot;
  assert.equal(await ctx.PCG_MAP_ACTIONS.restart(1), true);
  assert.deepEqual(clicked, ['chapter', 'go']);
  clicked.length = 0;
  assert.equal(await ctx.PCG_MAP_ACTIONS.restart(1, () => false), false);
  assert.equal(clicked.length, 0);
  map['#modal-root.open'] = {};
  assert.equal(await ctx.PCG_MAP_ACTIONS.restart(1), false);
  assert.equal(clicked.length, 0);
});

test('按钮无效或操作未完成时不误报已重开，条件在等待期间变化也会停止', async () => {
  const snapshot = save(), clicked = [];
  const doc = { querySelector: selector => ({
    '#screen-map.active': {}, '.mp-row[data-ch="1"]': { classList: { contains: c => c === 'sel' } },
    '#screen-map .mp-go[data-go="1"]:not([disabled])': { click: () => clicked.push('go') }
  })[selector] || null };
  const ctx = load({ document: doc, setTimeout: fn => fn() });
  ctx.PCG_SAVE.read = () => snapshot;
  assert.equal(await ctx.PCG_MAP_ACTIONS.restart(1), false);
  assert.deepEqual(clicked, ['go']);
  const timers = [];
  const delayedDoc = { querySelector: selector => selector === '#screen-map.active' ? null
    : selector === '#side [data-screen="map"]' ? { click() {} } : doc.querySelector(selector) };
  const delayed = load({ document: delayedDoc, setTimeout: fn => timers.push(fn) });
  delayed.PCG_SAVE.read = () => snapshot;
  let valid = true;
  const task = delayed.PCG_MAP_ACTIONS.prepare(1, () => valid);
  valid = false; timers.shift()();
  assert.equal(await task, null);
});

test('按 manifest 加载的界面显示单次捕获结论与阶段概率，开关不写存档、不自动吃果', () => {
  const elements = new Map(), callbacks = [];
  function element(id) {
    const el = { id, style: {}, innerText: '', dataset: {}, classList: { contains: () => false, toggle() {} }, rows: [], scrollTop: 0,
      setAttribute() {},
      querySelectorAll: () => el.rows,
      get innerHTML() { return el.html || ''; },
      set innerHTML(html) {
        el.html = html;
        if (id === 'pc-list') el.rows = Array.from(html.matchAll(/data-id="(\d+)"/g), m => ({ dataset: { id: m[1] } }));
        else for (const m of html.matchAll(/id="([^"]+)"/g)) if (!elements.has(m[1])) elements.set(m[1], element(m[1]));
      }
    };
    return el;
  }
  const document = { getElementById: id => elements.get(id), createElement: () => element('host'),
    body: { appendChild: el => elements.set(el.id, el) }, querySelector: () => null };
  const blocked = () => { throw new Error('界面不得写入游戏数据'); };
  const ctx = load({ document, addEventListener() {}, localStorage: { getItem: () => '', setItem: blocked },
    sessionStorage: { setItem: blocked }, setInterval: fn => callbacks.push(fn) });
  let snapshot = freeze(save());
  const before = JSON.stringify(snapshot);
  ctx.PCG_SAVE.read = () => snapshot;
  vm.runInContext(fs.readFileSync(path.join(root, 'content.js'), 'utf8'), ctx, { filename: 'content.js' });
  assert.equal(typeof elements.get('pc-auto-track').onchange, 'function');
  assert.equal(elements.get('pc-auto-track').checked, false, '新账号未选择前保持空闲');
  assert.equal(elements.get('pc-road-scope').value, 'bonus');
  assert.equal(elements.has('pc-golden-razz'), false);
  assert.equal(elements.get('pc-panel').hidden, true);
  elements.get('pc-launcher').onclick();
  assert.equal(elements.get('pc-panel').hidden, false);
  elements.get('pc-tab-road').onclick(); // 路闪隐藏不再重绘，验证实际显示页。
  elements.get('pc-road-auto-recommend').onclick();
  assert.equal(elements.get('pc-auto-track').checked, true);
  elements.get('pc-road-browse-all').onclick();
  assert.equal(elements.has('pc-debug-btn'), false);
  callbacks[0]();
  assert.ok(!elements.get('pc-status').innerText.includes('异常'), elements.get('pc-status').innerText);
  assert.match(elements.get('pc-list').innerHTML, /%/);
  assert.match(elements.get('pc-list').innerHTML, /本次预计/);
  assert.doesNotMatch(elements.get('pc-list').innerHTML, /<small>%<\/small>/);
  assert.match(elements.get('pc-list').innerHTML, /候选/);
  assert.match(elements.get('pc-list').innerHTML, /未使用捕获树果/);
  const original = elements.get('pc-list').innerHTML;
  elements.get('pc-list').scrollTop = 120;
  snapshot = freeze({ ...snapshot, buffs: { capture: { key: 'golden-razz-berry', until: Date.now() + 3600000 } } });
  callbacks[0]();
  assert.notEqual(elements.get('pc-list').innerHTML, original);
  assert.equal(elements.get('pc-list').scrollTop, 120);
  elements.get('pc-road-scope').onchange({ target: { value: 'missing' } });
  elements.get('pc-auto-track').onchange({ target: { checked: false } });
  elements.get('pc-list').rows[0].onclick(); callbacks[0]();
  assert.match(elements.get('pc-track').innerHTML, /已暂停，仍保留|目标暂存|手动|错过|剩/);
  assert.equal(JSON.stringify({ ...snapshot, buffs: {} }), before);
});

test('同步渲染的地图导航无需固定等待，面板挡住章节时自动收起再核对', async () => {
  let active = false, selected = false, overlay = true, timerCount = 0;
  const clicks = [];
  const map = { click() { clicks.push('地图'); active = true; } };
  const row = { click() { clicks.push('章节'); selected = true; }, classList: { contains: c => c === 'sel' && selected },
    getBoundingClientRect: () => ({ width: 60, height: 25, left: 10, top: 10 }), contains: () => false };
  const doc = { querySelector: s => s === '#screen-map.active' ? active : s.startsWith('#side ') ? map :
    s.startsWith('.mp-row') && active ? row : null,
    elementFromPoint: () => overlay ? { closest: s => s === '#pc-hud #pc-panel' } : row };
  const ctx = load({ document: doc, setTimeout(fn) { timerCount++; fn(); } });
  const prepared = await ctx.PCG_MAP_ACTIONS.prepare(1, () => true, () => { clicks.push('收起'); overlay = false; });
  assert.equal(prepared.chId, 1);
  assert.deepEqual(clicks, ['地图', '收起', '章节']);
  assert.equal(timerCount, 0);
});
