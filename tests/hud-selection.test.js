const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze, root } = require('./helpers.cjs');
const { legacyBoot:boot } = require('./hud-selection-fixture.cjs');
test('临近进图漏采章末仍自动接续自然来源章节，无需手动重选列表', async () => {
  const h = boot({ empty: true });
  h.setSave({ ...h.snapshot(), wildN: 180, adv: { chapter: 0, unlocked: 3, node: 1, runs: 5,
    nodes: [{}, {}, {}, {}, {}], loops: [0, 1] } });
  h.ready(); h.tick();
  h.setSave({ ...h.snapshot(), wildN: 190, adv: { ...h.snapshot().adv, chapter: 1, node: 3, runs: 6 } });
  h.tick();
  assert.doesNotMatch(h.elements.get('pc-track').innerHTML, /已切换来源章节|追踪已暂停/);
  assert.deepEqual(h.selected(), ['10']);
  h.setSave({ ...h.snapshot(), wildN: 196 }); h.tick();
  await new Promise(resolve => setImmediate(resolve));
  h.setSave({ ...h.snapshot(), wildN: 197 }); h.tick();
  await new Promise(resolve => setImmediate(resolve)); h.tick();
  assert.deepEqual(h.actions, [0]);
  assert.match(h.elements.get('pc-track').innerHTML, /已进图|已确认重新开始/);
});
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
  assert.match(h.elements.get('pc-track').innerHTML, /目标暂存|已暂停|暂不可遇见/);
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
  h.setSave({ ...h.snapshot(), mons:[{id:10,uid:'new-round',shiny:true,wk:200}],adv: { ...h.snapshot().adv, battle: null } }); h.tick();
  assert.deepEqual(h.selected(), ['1']);
  assert.doesNotMatch(h.elements.get('pc-track').innerHTML, /等待.*结算/);
  assert.deepEqual(h.actions, []);
});

test('关闭自动追踪后，下一轮不会被定时器重新授权', () => {
  const h = boot();
  h.elements.get('pc-auto-track').onchange({ target: { checked: false } });
  h.setSave({ ...h.snapshot(), wildN: 201 }); h.tick(); h.tick();
  assert.deepEqual(h.selected(), ['10']); assert.deepEqual(h.actions, []);
  assert.match(h.elements.get('pc-track').innerHTML, /结果待确认/);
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
  h.setSave({ ...h.snapshot(),mons:[{id:10,uid:'new-round',shiny:true,wk:200}], adv: { ...h.snapshot().adv, battle: null } });
  h.tick();
  assert.deepEqual(h.selected(), ['1']);
  assert.deepEqual(h.actions, []);
});

test('手选目标的原章节失效后先换同物种路线，否则追踪可补图鉴的安全候选', async () => {
  for (const mode of ['备用', '单点', '其他精灵', '阶段概率降低', '账户变化']) {
    const h = boot(), c = h.ctx;
    h.elements.get('pc-list').rows.find(r => r.dataset.id === '1').onclick();
    const id = mode === '其他精灵' ? 25 : 1, probability = mode === '阶段概率降低' ? 0.3 : 1;
    const base = 196;
    const routes = (mode === '单点' ? [base] : [base, base + 1]).map(entryK =>
      ({ id, probability, chId: 1, j: 200 - entryK, entryK }));
    c.PCG_ROUTING.build = () => [{ ...routes[0], name: '备用', rate: 45, routes }];
    c.PCG_ENCOUNTERS.create = () => ({ cacheKey: () => 'rain', nodes: () => Array(5).fill({}),
      predict: (node, ch) => ({ candidates: [{ id: ch === 1 ? id : 99, probability }] }) });
    const before = h.snapshot();
    h.setSave({ ...before, wildN: base, trainer: mode === '账户变化' ? { id: 7, since: 1 } : before.trainer });
    h.tick();
    await new Promise(resolve => setImmediate(resolve));
    h.tick();
    assert.deepEqual(h.actions, ['备用', '单点', '其他精灵', '阶段概率降低'].includes(mode) ? [1] : [], mode);
    assert.deepEqual(h.selected(), [mode === '其他精灵' ? '25' : '1']);
    if (mode === '其他精灵') assert.match(h.elements.get('pc-track').innerHTML, /补图鉴收益自动改追/);
  }
});

test('连续草丛覆盖原窗口后走同物种后续窗口，战斗中不重开', async () => {
  const h = boot(), c = h.ctx, s = h.snapshot();
  const routes = [193, 194].map(entryK => ({ id: 10, probability: 1, chId: 0, j: 200 - entryK, entryK }));
  c.PCG_ROUTING.build = () => [{ ...routes[0], name: '绿毛虫', rate: 255, routes }];
  const original = c.PCG_ENCOUNTERS.create;
  c.PCG_ENCOUNTERS.create = snapshot => ({ ...original(snapshot), nodes: () => Array(8).fill({}) });
  h.setSave({ ...s, wildN: 190 });
  h.tick();
  h.elements.get('pc-list').rows.find(r => r.dataset.id === '10').onclick();
  for (const wildN of [193, 194, 195]) {
    h.setSave({ ...s, wildN, adv: { ...s.adv, battle: { kind: 'wild', wk: wildN - 1 } } });
    if (wildN === 195) {
      const later = [195, 196].map(entryK => ({ id: 10, probability: 1, chId: 1, j: 200 - entryK, entryK }));
      c.PCG_ROUTING.build = () => [{ ...later[0], name: '绿毛虫', rate: 255, routes: later }];
    }
    h.pulse(); await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(h.actions, []);
  }
  h.setSave({ ...s, wildN: 196 });
  h.pulse(); await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(h.actions, [1]);
  assert.deepEqual(h.selected(), ['10']);
});

function replaceCandidates(h, specs) {
  h.ctx.PCG_ROUTING.build = () => specs.map(({ id, chId, probability = 1, entries = [196, 197] }) => {
    const routes = entries.map(entryK => ({ id, chId, probability, j: 200 - entryK, entryK }));
    return { ...routes[0], name: h.ctx.PC_DATA[id].n, rate: h.ctx.PC_DATA[id].r, routes };
  });
  h.ctx.PCG_ENCOUNTERS.create = () => ({ cacheKey: () => 'changed', nodes: () => Array(8).fill({}),
    predict: (node, ch) => ({ candidates: specs.filter(s => s.chId === ch).map(s => ({ id: s.id, probability: s.probability ?? 1 })) }) });
}

test('临近暂存目标消失时不等到错过K，自动改追补图鉴收益最高的安全候选', async () => {
  const h = boot();
  h.elements.get('pc-list').rows.find(r => r.dataset.id === '1').onclick();
  replaceCandidates(h, [{ id: 25, chId: 1 }, { id: 10, chId: 2 }]);
  const before = h.snapshot(); h.setSave({ ...before, wildN: 196 });
  h.tick(); await new Promise(resolve => setImmediate(resolve)); h.tick();
  assert.deepEqual(h.selected(), ['10']); assert.deepEqual(h.actions, [2]);
  assert.match(h.elements.get('pc-track').innerHTML, /妙蛙种子暂无可执行路线.*改追绿毛虫/);
});

test('同一精灵有安全路线时优先保留，列表按实际选中路线显示阶段概率和地图', async () => {
  const h = boot();
  h.elements.get('pc-list').rows.find(r => r.dataset.id === '1').onclick();
  replaceCandidates(h, [{ id: 1, chId: 1, probability: 0.3 }, { id: 10, chId: 2 }]);
  h.setSave({ ...h.snapshot(), wildN: 196, adv: { ...h.snapshot().adv, battle: { wk: 195 } } });
  h.tick(); await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(h.selected(), ['1']); assert.deepEqual(h.actions, []);
  assert.match(h.elements.get('pc-list').innerHTML, /候选 30.0%/);
  assert.match(h.elements.get('pc-track').innerHTML, /重新规划妙蛙种子.*可用路线/);
  h.setSave({ ...h.snapshot(), adv: { ...h.snapshot().adv, battle: null } });
  h.pulse(); await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(h.actions, [1]);
});

test('自动追踪关闭、离线准备、外部换章、回退或换号时不自动换目标', async () => {
  for (const mode of ['off', 'offline', 'chapter', 'rollback', 'account']) {
    const h = boot();
    h.elements.get('pc-list').rows.find(r => r.dataset.id === '1').onclick();
    if (mode === 'off') h.elements.get('pc-auto-track').onchange({ target: { checked: false } });
    if (mode === 'offline') {
      h.ctx.PCG_OFFLINE_LAUNCHER.open = () => true;
      h.elements.get('pc-offline-open').onclick();
    }
    // 先在临近范围形成来源计划，再改变外部条件，避免把初始地点当作外部换章。
    if (mode === 'chapter') {
      h.ctx.PCG_MAP_ACTIONS.prepare = () => new Promise(() => {});
      h.setSave({ ...h.snapshot(), wildN: 195 }); h.tick();
    }
    replaceCandidates(h, [{ id: 10, chId: 2 }]);
    h.setSave({ ...h.snapshot(), wildN: mode === 'rollback' ? 99 : 196,
      adv: { ...h.snapshot().adv, chapter: mode === 'chapter' ? 2 : h.snapshot().adv.chapter },
      trainer: mode === 'account' ? { id: 99, since: 1 } : h.snapshot().trainer });
    h.tick(); await new Promise(resolve => setImmediate(resolve)); h.tick();
    assert.deepEqual(h.selected(), ['1'], mode); assert.deepEqual(h.actions, [], mode);
  }
});

test('目标切换取消旧地图准备，旧Promise迟到不点击，新目标只提交一次', async () => {
  const h = boot(), preparing = [];
  h.elements.get('pc-list').rows.find(r => r.dataset.id === '1').onclick();
  h.ctx.PCG_MAP_ACTIONS.prepare = ch => new Promise(resolve => preparing.push({ ch, resolve }));
  h.setSave({ ...h.snapshot(), wildN: 195 }); h.tick();
  assert.equal(preparing[0].ch, 0);
  replaceCandidates(h, [{ id: 10, chId: 2 }]);
  h.setSave({ ...h.snapshot(), wildN: 196 }); h.tick();
  assert.deepEqual(h.selected(), ['10']); assert.equal(preparing[1].ch, 2);
  preparing[0].resolve({ chId: 0 }); await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(h.actions, []);
  preparing[1].resolve({ chId: 2 }); await new Promise(resolve => setImmediate(resolve));
  h.tick(); assert.deepEqual(h.actions, [2]);
});

test('没有可执行候选时保留目标等待，后续出现安全候选才切换', async () => {
  const h = boot();
  h.elements.get('pc-list').rows.find(r => r.dataset.id === '1').onclick();
  replaceCandidates(h, [{ id: 25, chId: 1, entries: [194] }]);
  h.setSave({ ...h.snapshot(), wildN: 195 }); h.tick();
  assert.deepEqual(h.selected(), ['1']); assert.deepEqual(h.actions, []);
  replaceCandidates(h, [{ id: 10, chId: 2 }]);
  h.setSave({ ...h.snapshot(), wildN: 196 }); h.tick();
  await new Promise(resolve => setImmediate(resolve)); h.tick();
  assert.deepEqual(h.selected(), ['10']); assert.deepEqual(h.actions, [2]);
});

test('真实K捕获失败时不默认追踪失败候选，实际加成变化后重新选可捕获项', () => {
  const h = boot({ realCapture: true });
  assert.deepEqual(h.selected(), []);
  assert.match(h.elements.get('pc-track').innerHTML, /均会脱球/);
  h.setSave({ ...h.snapshot(), buffs: { capture: { key: 'golden-razz-berry', until: Date.now() + 3600000 } } });
  h.tick();
  const id = Number(h.selected()[0]); assert.ok(id);
  assert.equal(h.ctx.PCG_CAPTURE_OUTCOME.evaluate(h.snapshot(), { id, rate: h.ctx.PC_DATA[id].r }, 200).state, 'catch');
  assert.doesNotMatch(h.elements.get('pc-list').innerHTML, /<small>%<\/small>/);
});

test('快速垫步开关独立默认关闭，关闭自动追踪后不执行垫步', async () => {
  const h = boot();
  assert.equal(h.elements.get('pc-padding-mode').value, 'off');
  h.elements.get('pc-auto-track').onchange({ target: { checked: false } });
  h.elements.get('pc-padding-mode').onchange({ target: { value: 'speed' } });
  h.tick(); await new Promise(resolve => setImmediate(resolve)); assert.deepEqual(h.actions, []);
});

test('巨人洞窟未解锁保持当前图，策略改变和定时刷新不修改游戏快照', () => {
  const h = boot({paddingVerified:true});
  h.setSave({ ...h.snapshot(), adv: { ...h.snapshot().adv, unlocked: 2, node: 0, nodes: [{ type: 'wild' }] } });
  const before = JSON.stringify(h.snapshot());
  assert.equal(h.elements.get('pc-padding-mode').value, 'off');
  h.elements.get('pc-padding-mode').onchange({ target: { value: 'giant' } }); h.tick();
  assert.deepEqual(h.actions, []); assert.equal(JSON.stringify(h.snapshot()), before);
  assert.match(h.elements.get('pc-padding-status').textContent, /巨人洞窟暂不可用/);
  h.elements.get('pc-padding-mode').onchange({ target: { value: 'custom' } }); h.tick();
  assert.equal(h.elements.get('pc-padding-chapter-field').hidden, false);
  assert.deepEqual(h.actions, []); assert.equal(JSON.stringify(h.snapshot()), before);
});

test('界面中途切换速度策略后按新策略执行，显示真实等待和运行状态', async () => {
  const h = boot({clock:true,paddingVerified:true});
  h.setSave({ ...h.snapshot(), adv: { ...h.snapshot().adv, chapter: 1, node: 1,
    nodes: [{ type: 'wild' }, { type: 'wild' }, { type: 'gym' }], battle: { kind: 'wild', wk: 99 } } });
  h.elements.get('pc-list').rows.find(r => r.pressed).onclick();
  h.elements.get('pc-padding-mode').onchange({ target: { value: 'speed' } });
  assert.equal(h.elements.get('pc-padding-cutoff').value, 'opening');
  assert.equal(h.elements.get('pc-padding-fields').hidden, false);
  assert.match(h.elements.get('pc-padding-measure').textContent, /速度优先策略已切换.*等待当前战斗/);
  assert.deepEqual(h.actions, []);
  h.setSave({ ...h.snapshot(), adv: { ...h.snapshot().adv, battle: null } }); h.tick();
  await new Promise(resolve => setImmediate(resolve)); h.tick();
  assert.deepEqual(h.actions, [2]);
  assert.match(h.elements.get('pc-padding-measure').textContent, /速度优先已生效/);
  assert.equal(h.snapshot().wildN, 100);
  h.elements.get('pc-auto-track').onchange({ target: { checked: false } });
  assert.match(h.elements.get('pc-padding-measure').textContent, /自动追踪已关闭/);
});

test('垫步运行详情显示实时节点与全部草边界，仅更新只读文本', () => {
  const h = boot({paddingVerified:true});
  h.setSave({ ...h.snapshot(), adv: { ...h.snapshot().adv, chapter: 1, node: 1,
    nodes: [{ type: 'wild' }, { type: 'gym' }, { type: 'wild' }, { type: 'boss' }], battle: { kind: 'gym' } } });
  h.elements.get('pc-list').rows.find(r => r.pressed).onclick();
  h.elements.get('pc-padding-mode').onchange({ target: { value: 'giant' } });
  h.elements.get('pc-padding-cutoff').onchange({ target: { value: 'grass' } });
  const before = JSON.stringify(h.snapshot());
  h.tick();
  const text = h.elements.get('pc-padding-diagnostic').textContent;
  assert.match(text, /巨人优先.*章节索引 1.*全部草/);
  assert.match(text, /当前节点索引 1.*馆主.*草段起止索引 0–2；刷法截点索引 2/);
  assert.match(text, /当前馆主\/Boss：是，路线：已检测.*等待当前战斗及捕获结算/);
  assert.deepEqual(h.actions, []); assert.equal(JSON.stringify(h.snapshot()), before);
});

test('手动关闭垫步后自动交接，节点正常推进不误暂停，外部换章仍停止', async () => {
  const h = boot({paddingVerified:true});
  h.setSave({ ...h.snapshot(), adv: { ...h.snapshot().adv, node: 1,
    nodes: [{ type: 'wild' }, { type: 'wild' }, { type: 'gym' }] } });
  h.elements.get('pc-padding-mode').onchange({ target: { value: 'speed' } });
  h.elements.get('pc-padding-mode').onchange({ target: { value: 'off' } });
  await new Promise(resolve => setImmediate(resolve)); h.tick();
  h.setSave({ ...h.snapshot(), wildN: 110, adv: { ...h.snapshot().adv, node: 2 } }); h.tick();
  assert.doesNotMatch(h.elements.get('pc-track').innerHTML, /已暂停|来源.*变化|进度回退/);
  h.setSave({ ...h.snapshot(), adv: { ...h.snapshot().adv, chapter: 2 } }); h.tick();
  assert.match(h.elements.get('pc-track').innerHTML, /已暂停|来源.*变化|已切换来源章节/);
  assert.deepEqual(h.actions, []);
});

test('精准单点目标环境变化后出现同物种普通路线，自动恢复，不要求重新点列表', async () => {
  const h = boot();
  replaceCandidates(h, [{ id: 1, chId: 1, entries: [196] }]);
  h.setSave({ ...h.snapshot(), wildN: 190 }); h.tick();
  h.elements.get('pc-list').rows.find(r => r.dataset.id === '1').onclick();
  assert.deepEqual(h.actions, []);
  replaceCandidates(h, [{ id: 1, chId: 2, probability: 0.3 }]);
  const e=h.ctx.PCG_ENCOUNTERS.create;h.ctx.PCG_ENCOUNTERS.create=s=>({...e(s),cacheKey:()=> 'new-condition'});
  h.setSave({ ...h.snapshot(), wildN: 196 }); h.tick();
  await new Promise(resolve => setImmediate(resolve)); h.tick();
  assert.deepEqual(h.selected(), ['1']);
  assert.deepEqual(h.actions, [2]);
  assert.match(h.elements.get('pc-track').innerHTML, /已进图|已确认重新开始/);
});

test('关闭垫步在重新规划之前完成来源交接，后续自动进图且不重新开启垫步', async () => {
  const h = boot({paddingVerified:true});
  h.setSave({ ...h.snapshot(), adv: { ...h.snapshot().adv, node: 1,
    nodes: [{ type: 'wild' }, { type: 'wild' }, { type: 'gym' }] } });
  h.elements.get('pc-padding-mode').onchange({ target: { value: 'custom' } });
  h.elements.get('pc-padding-chapter').onchange({ target: { value: '1' } });
  await new Promise(resolve => setImmediate(resolve));
  replaceCandidates(h, [{ id: 10, chId: 2, probability: 0.3 }]);
  h.setSave({ ...h.snapshot(), wildN: 180, adv: { ...h.snapshot().adv, node: 1 } });
  h.elements.get('pc-padding-mode').onchange({ target: { value: 'off' } });
  assert.match(h.elements.get('pc-track').innerHTML, /重新规划绿毛虫/);
  assert.doesNotMatch(h.elements.get('pc-track').innerHTML, /已暂停/);
  h.setSave({ ...h.snapshot(), wildN: 196 }); h.tick();
  await new Promise(resolve => setImmediate(resolve)); h.tick();
  assert.deepEqual(h.actions, [1, 2]);
});

test('最近K全部脱球时规划后续可捕获K，持续刷新仍绑定该K而不是旧闪点', () => {
  const h = boot({ realCapture: true }), ctx = h.ctx;
  let good = 240;
  while (ctx.PCG_CAPTURE_OUTCOME.evaluate(h.snapshot(), { id: 10, rate: 255 }, good).state !== 'catch') good++;
  ctx.PCG_ROAD_SHINY.scan = () => ({ ready: true, base: h.snapshot().wildN,
    merged: [200, good].map(k => ({ gap: k - h.snapshot().wildN, k, tier: 0 })) });
  ctx.PCG_ROUTING.build = (s, base, K) => [{ id: 10, name: '绿毛虫', rate: 255, probability: 1,
    chId: 0, entryK: K - 3, j: 3, routes: [K - 3, K - 2].map(entryK => ({ id: 10, chId: 0, probability: 1, entryK, j: K - entryK })) }];
  h.tick(); assert.deepEqual(h.selected(), ['10']);
  assert.match(h.elements.get('pc-status-details').innerHTML, new RegExp('目标 k <b>' + good));
  h.setSave({ ...h.snapshot(), wildN: 198 }); h.tick();
  assert.match(h.elements.get('pc-status-details').innerHTML, new RegExp('目标 k <b>' + good));
  assert.deepEqual(h.actions, []);
});

test('顶部当前图最近闪点与远期候选目标分别展示，不能把2000场目标冒充下次闪光', () => {
  const h = boot(), ctx = h.ctx;
  ctx.PCG_ROAD_SHINY.scan = () => ({ ready: true, base: h.snapshot().wildN,
    merged: [{ gap: 5, tier: 0 }, { gap: 2100, tier: 0 }] });
  ctx.PCG_CAPTURE_OUTCOME.evaluate = (snapshot, row, K) => ({ state: K === 105 ? 'flee' : 'catch',
    label: K === 105 ? '会脱球' : '可捕获', weight: K === 105 ? 0 : 1 });
  ctx.PCG_ROUTING.build = (snapshot, base, K) => {
    const routes = [K - 3, K - 2].map(entryK => ({ id: 10, chId: 0, probability: 1, entryK, j: K - entryK }));
    return [{ ...routes[0], name: '绿毛虫', rate: 255, routes }];
  };
  h.tick();
  const status = h.elements.get('pc-status').innerHTML;
  assert.match(status, /最近闪点<\/span><strong>\+5<\/strong>/);
  assert.match(h.elements.get('pc-status-details').innerHTML, /候选目标 k <b>2,200<\/b>（\+2,100 场）/);
  assert.equal(h.snapshot().wildN, 100);
  assert.deepEqual(h.actions, []);
});

test('新图鉴筛选不改变已选追踪，开启后显示全部未登记并优先属性收益', () => {
  const h = boot({ empty: true }), ctx = h.ctx;
  const ids = [10, 25, 442, 479, 1];
  ctx.PCG_ROUTING.build = (save, base, K) => ids.map(id => ({ id, name: ctx.PC_DATA[id].n, rate: ctx.PC_DATA[id].r,
    probability: 1, chId: 0, j: 2, entryK: K - 2, routes: [K - 3, K - 2].map(entryK => ({ id, chId: 0, probability: 1, entryK, j: K - entryK })) }));
  const original = ctx.PCG_SHINY_INVENTORY.create;
  ctx.PCG_SHINY_INVENTORY.create = save => { const model = original(save); return { ...model, bonusGain: id => id === 479 ? null : id === 442 ? 0 : model.bonusGain(id) }; };
  h.setSave({ ...h.snapshot(), dex: { 10: { shiny: true }, 11: { shiny: true }, 12: { shiny: true }, 25: { caught: true } } });
  h.ready(); h.tick();
  const target = h.selected()[0], visible = () => h.elements.get('pc-list').rows.map(r => Number(r.dataset.id));
  assert.ok(visible().includes(25)); assert.ok(!visible().includes(10));
  assert.ok(!visible().includes(442) && !visible().includes(479)); assert.ok(target);
  assert.equal(h.elements.get('pc-road-scope').value, 'bonus');
  const before = JSON.stringify(h.snapshot());
  h.elements.get('pc-road-scope').onchange({ target: { value: 'missing' } });
  h.tick();
  assert.ok(visible().includes(442) && visible().includes(479)); assert.ok(!visible().includes(10));
  assert.ok(visible().indexOf(25) < visible().indexOf(442) && visible().indexOf(25) < visible().indexOf(479));
  assert.match(h.elements.get('pc-list').innerHTML, /属性加成进度待核实/);
  assert.deepEqual(h.selected(), [target]); assert.equal(JSON.stringify(h.snapshot()), before);
  h.elements.get('pc-road-scope').onchange({ target: { value: 'bonus' } }); h.tick();
  assert.deepEqual(h.selected(), [target]); assert.deepEqual(h.actions, []);
});
test('基础图鉴默认合并真实形态，优先安全捕获、筛选先于分组、展开及手选保持真实ID', () => {
  const h = boot({ empty: true, clock: true }), ctx = h.ctx;
  const ids = [20101, 20102, 20103, 20104, 25];
  const create = ctx.PCG_ENCOUNTERS.create;
  ctx.PCG_ENCOUNTERS.create = save => ({ ...create(save), predict: () => ({ candidates: ids.map(id => ({ id, probability: 1 })) }) });
  ctx.PCG_ROUTING.build = (save, base, K) => ids.map(id => {
    const routes = (id === 20101 ? [K - 1] : [K - 3, K - 2]).map(entryK => ({ id, chId: 0,
      probability: 1, entryK, j: K - entryK }));
    return { ...routes[0], name: ctx.PC_DATA[id].n, rate: ctx.PC_DATA[id].r, routes };
  });
  ctx.PCG_CAPTURE_OUTCOME.evaluate = (save, row) => ({ state: row.id === 20103 ? 'flee' : 'catch',
    label: row.id === 20103 ? '预计会脱球' : '预计投球通过', weight: row.id === 20103 ? 0 : 1 });
  const list = h.elements.get('pc-list'), count = h.elements.get('pc-count'), visible = () => list.rows.map(r => Number(r.dataset.id));
  h.ready(); h.setSave({ ...h.snapshot(), wildN: 101 }); h.tick();
  assert.deepEqual(h.selected(), ['25'], '原自动推荐不因显示分组改选');
  assert.match(count.innerText, /2 \/ 2/); assert.match(count.title, /可追踪形态 4 \/ 4/);
  assert.equal(list.groups.length, 1); assert.equal(list.groups[0].dataset.formGroup, '201');
  assert.match(list.innerHTML, /data-id="20102"[\s\S]*data-form-group="201"[\s\S]*data-id="20101"/, '安全可捕获实际形态为主卡');
  assert.ok(!visible().includes(201) && !visible().includes(20103), '未凭空生成基础形态或绕过捕获筛选');
  assert.match(h.elements.get('pc-nearest-details').innerHTML, /2 个基础图鉴组（4 个实际形态）/);
  list.groups[0].open = true;
  list.groups[0].querySelector('summary').focus();
  assert.match(list.innerHTML, /data-form-group="201" open=""/);
  const writes = list.writes;
  h.tick(); h.tick();
  assert.equal(list.writes, writes, '仅展开及相同数据的心跳不能因浏览器属性序列化重复销毁列表');
  list.groups[0].open = false; h.tick();
  assert.equal(list.groups[0].open, false, '用户折叠后也不会被心跳打开');
  assert.equal(list.writes, writes);
  list.groups[0].open = true;
  h.setSave({ ...h.snapshot(), wildN: 102 }); h.tick();
  assert.ok(list.groups[0].open, '正常心跳更新保持分组展开');
  assert.equal(h.document.activeElement, list.groups[0].querySelector('summary'), '实际内容更新时恢复同组 summary 焦点');
  const before = JSON.stringify(h.snapshot());
  list.rows.find(row => row.dataset.id === '20104').onclick(); h.tick();
  assert.deepEqual(h.selected(), ['20104'], '展开内真实形态仍走原手选及路线逻辑');
  assert.match(list.innerHTML, /data-id="20104" aria-pressed="true"[\s\S]*data-form-group="201"/);
  h.elements.get('pc-show-all').onchange({ target: { checked: true } }); h.tick();
  assert.ok(visible().includes(20103), '显示全部捕获判定可看其它实际形态');
  h.elements.get('pc-road-browse-search').oninput({ target: { value: '（D）' } }); h.tick();
  assert.equal(list.groups.length, 0, '筛选后只剩一个实际形态，不强制显示其它组员');
  assert.ok(visible().includes(20103)); assert.ok(!visible().includes(20102));
  assert.match(count.innerText, /0 \/ 2/);
  h.elements.get('pc-road-rarity').onchange({ target: { value: 'rare' } }); h.tick();
  assert.equal(list.groups.length, 0); assert.ok(!visible().includes(20103));
  assert.match(count.innerText, /0 \/ 2/, '稀有度过滤先于基础编号合并');
  h.elements.get('pc-road-browse-clear').onclick(); h.tick();
  assert.ok(list.groups[0].open, '暂时消失的分组恢复时保持展开');
  h.elements.get('pc-road-scope').onchange({ target: { value: 'missing' } }); h.tick();
  assert.equal(list.groups.length, 0); assert.match(count.innerText, /4 \/ 4/);
  assert.ok(ids.every(id => visible().includes(id))); assert.deepEqual(h.selected(), ['20104']);
  assert.equal(JSON.stringify(h.snapshot()), before); assert.deepEqual(h.actions, []);
});
test('未知图腾首次未登记可增加实际属性进度，各真实形态合一组；登记后默认排除、开启列未登记者', () => {
  const h = boot({ empty: true }), ctx = h.ctx;
  ctx.PCG_ROUTING.build = (save, base, K) => [20101, 20102, 20103, 25].map(id => ({ id, name: ctx.PC_DATA[id].n, rate: ctx.PC_DATA[id].r,
    probability: 1, chId: 0, j: 2, entryK: K-2, routes: [K-3,K-2].map(entryK => ({ id, chId: 0, probability: 1, entryK, j: K-entryK })) }));
  const list = h.elements.get('pc-list');
  h.ready(); h.setSave({ ...h.snapshot(), wildN: 101 }); h.tick();
  assert.equal(list.groups.length, 1);
  h.setSave({ ...h.snapshot(), dex: { 20101: { shiny: true } } }); h.tick();
  assert.equal(list.groups.length, 0);
  assert.ok(!list.rows.some(r => Number(r.dataset.id) >= 20101));
  h.elements.get('pc-road-scope').onchange({ target: { value: 'missing' } }); h.tick();
  assert.ok(list.rows.some(r => r.dataset.id === '20102') && list.rows.some(r => r.dataset.id === '20103'));
  assert.ok(!list.rows.some(r => r.dataset.id === '20101')); assert.equal(list.groups.length, 0);
});
test('新增显示开关默认关闭、迁移旧值、同账号恢复及切换账号隔离', async () => {
  const data = {}, storage = { get: async () => data, set: async changes => Object.assign(data, changes) };
  const a = boot({ storage });
  await new Promise(resolve => setImmediate(resolve));
  const key = 'pcg.roadPreferences.v1.' + a.ctx.PCG_BERRIES.scope(a.snapshot());
  data[key] = { filterDex: true };
  const b = boot({ storage });
  await new Promise(resolve => setImmediate(resolve));
  const control = b.elements.get('pc-road-scope');
  assert.equal(control.value, 'bonus');
  control.value = 'missing'; control.onchange({ target: control });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(data[key].includeNonBonusForms, true);
  assert.equal(data[key].filterDex, true);
  const c = boot({ storage });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(c.elements.get('pc-road-scope').value, 'missing');
  c.setSave({ ...c.snapshot(), trainer: { id: 888, since: 1 } }); c.tick();
  assert.equal(c.elements.get('pc-road-scope').value, 'bonus');
});
test('最近闪点诊断独立复用当前地区K，区分脱球、未知、路线和过滤，不改变锁定目标', () => {
  const h = boot(), ctx = h.ctx;
  const row = (id, K, safe) => {
    const routes = (safe ? [K - 3, K - 2] : [K - 20]).map(entryK => ({ id, chId: 0, probability: 1, entryK, j: K - entryK }));
    return { ...routes[0], name: ctx.PC_DATA[id].n, rate: ctx.PC_DATA[id].r, routes };
  };
  let outcome = 'flee', safe = true, noRows = false;
  ctx.PCG_ROAD_SHINY.scan = () => ({ ready: true, base: 100, merged: [{ gap: 10, tier: 0 }, { gap: 100, tier: 0 }] });
  ctx.PCG_CAPTURE_OUTCOME.evaluate = (snapshot, row, K) => ({ state: K === 110 ? outcome : 'catch',
    label: K === 110 ? outcome === 'flee' ? '预计会脱球' : outcome === 'unknown' ? '待核对' : '预计投球通过' : '预计投球通过', weight: 1 });
  ctx.PCG_ROUTING.build = (snapshot, base, K) => K === 110 ? (noRows ? [] : [row(25, K, safe)]) : [row(10, K, true)];
  const text = () => h.elements.get('pc-nearest-summary').textContent;
  const details = () => h.elements.get('pc-nearest-details').innerHTML;
  const refresh = () => { h.elements.get('pc-road-browse-search').oninput({ target: { value: '' } }); h.tick(); };
  // 改 K 之前已锁定的目标仍归原追踪；用基准 tick 刷新候选。
  h.tick(); assert.match(text(), /全部预计脱球/); assert.match(details(), /最近闪点 \+10 场/);
  assert.match(details(), /会脱球 1 种/); assert.deepEqual(h.selected(), ['10']);
  outcome = 'unknown'; h.tick(); assert.match(text(), /待核对/); assert.match(details(), /待核对 1 种/);
  outcome = 'catch'; safe = false; h.setSave({ ...h.snapshot(), wildN: 101 });
  ctx.PCG_ROAD_SHINY.scan = () => ({ ready: true, base: 101, merged: [{ gap: 9, tier: 0 }, { gap: 99, tier: 0 }] });
  refresh(); assert.match(text(), /无安全路线/);
  safe = true; noRows = true; h.setSave({ ...h.snapshot(), wildN: 102 });
  ctx.PCG_ROAD_SHINY.scan = () => ({ ready: true, base: 102, merged: [{ gap: 8, tier: 0 }, { gap: 98, tier: 0 }] });
  refresh(); assert.match(text(), /无预测物种/);
  noRows = false; h.setSave({ ...h.snapshot(), wildN: 103 });
  ctx.PCG_ROAD_SHINY.scan = () => ({ ready: true, base: 103, merged: [{ gap: 7, tier: 0 }, { gap: 97, tier: 0 }] });
  refresh(); assert.match(text(), /当前目标锁定/);
  assert.deepEqual(h.selected(), ['10']); assert.deepEqual(h.actions, []);
  h.setSave({ ...h.snapshot(), wildN: 103, adv: { ...h.snapshot().adv, zone: 1 } }); h.tick();
  assert.match(text(), /暂不可用/); assert.doesNotMatch(details(), /皮卡丘/);
});
test('更早闪点可捕获但无补图鉴收益时推荐后续目标，顶部仍显示更早闪点', () => {
  const h = boot(), ctx = h.ctx;
  h.setSave({ ...h.snapshot(), dex: { 191: { shiny: true }, 192: { shiny: true } } });
  ctx.PCG_ROAD_SHINY.scan = () => ({ ready: true, base: 100,
    merged: [{ gap: 5, tier: 0 }, { gap: 2100, tier: 0 }] });
  ctx.PCG_ROUTING.build = (snapshot, base, K) => {
    const id = K === 105 ? 191 : 682;
    const routes = [K - 3, K - 2].map(entryK => ({ id, chId: 0, probability: 1, entryK, j: K - entryK }));
    return [{ ...routes[0], name: ctx.PC_DATA[id].n, rate: ctx.PC_DATA[id].r, routes }];
  };
  h.elements.get('pc-list').rows.find(r => r.pressed).onclick();
  h.tick();
  const status = h.elements.get('pc-status').innerHTML;
  assert.match(status, /最近闪点<\/span><strong>\+5<\/strong>/);
  assert.match(h.elements.get('pc-status-details').innerHTML, /候选目标 k <b>2,200/);
  assert.match(h.elements.get('pc-nearest-summary').textContent, /图鉴筛选排除/);
  assert.equal(ctx.PCG_CAPTURE_OUTCOME.evaluate(h.snapshot(), { id: 191 }, 105).state, 'catch');
  assert.equal(h.snapshot().wildN, 100);
  assert.deepEqual(h.actions, []);
});

test('实际内容编排的受控垫步换章不丢目标，临近后准确交回精准追踪', async () => {
  const h = boot({paddingVerified:true});
  h.setSave({ ...h.snapshot(), adv: { ...h.snapshot().adv, node: 1,
    nodes: [{ type: 'wild' }, { type: 'wild' }, { type: 'gym' }] } });
  h.elements.get('pc-padding-mode').onchange({ target: { value: 'custom' } });
  h.elements.get('pc-padding-chapter').onchange({ target: { value: '1' } });
  await new Promise(resolve => setImmediate(resolve)); h.tick();
  assert.deepEqual(h.actions, [1]); assert.equal(h.snapshot().wildN, 100);
  assert.deepEqual(h.selected(), ['10']);
  assert.doesNotMatch(h.elements.get('pc-track').innerHTML, /来源已变化|进度回退/);
  h.setSave({ ...h.snapshot(), wildN: 196 }); h.tick();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(h.actions, [1]);
  h.setSave({ ...h.snapshot(), wildN: 197 }); h.tick();
  await new Promise(resolve => setImmediate(resolve)); h.tick();
  assert.deepEqual(h.actions, [1, 0]);
  assert.match(h.elements.get('pc-track').innerHTML, /已进图|已确认重新开始/);
});

test('自动目标捕获果失效后转向后续可捕获K，手动选择的目标不因捕获排序被抢回', () => {
  for (const manual of [false, true]) {
    const h = boot({ realCapture: true }), ctx = h.ctx;
    h.setSave({ ...h.snapshot(), buffs: { capture: { key: 'golden-razz-berry', until: Date.now() + 3600000 } } });
    h.tick();
    if (manual) h.elements.get('pc-list').rows.find(row => row.pressed).onclick();
    let good = 240;
    while (ctx.PCG_CAPTURE_OUTCOME.evaluate(save(), { id: 10, rate: 255 }, good).state !== 'catch') good++;
    ctx.PCG_ROAD_SHINY.scan = () => ({ ready: true, base: h.snapshot().wildN,
      merged: [200, good].map(k => ({ gap: k - h.snapshot().wildN, k, tier: 0 })) });
    ctx.PCG_ROUTING.build = (s, base, K) => [{ id: 10, name: '绿毛虫', rate: 255, probability: 1,
      chId: 0, entryK: K - 3, j: 3, routes: [K - 3, K - 2].map(entryK => ({ id: 10, chId: 0, probability: 1, entryK, j: K - entryK })) }];
    h.setSave({ ...h.snapshot(), buffs: {} }); h.tick();
    assert.match(h.elements.get('pc-status-details').innerHTML, new RegExp('目标 k <b>' + (manual ? 200 : good)));
    assert.deepEqual(h.actions, []);
  }
});

test('名称及稀有度仅筛列表，隐藏的已选目标固定保留，重置恢复且不写游戏', () => {
  const h = boot(), before = JSON.stringify(h.snapshot());
  const input = h.elements.get('pc-road-browse-search'), tier = h.elements.get('pc-road-rarity');
  input.oninput({ target: { value: '皮卡' } });
  assert.deepEqual(h.selected(), ['10']);
  assert.deepEqual(h.elements.get('pc-list').rows.map(row => row.dataset.id), ['10', '25']);
  tier.onchange({ target: { value: 'rare' } });
  assert.deepEqual(h.elements.get('pc-list').rows.map(row => row.dataset.id), ['10']);
  assert.match(h.elements.get('pc-count').innerText, /0 \/ 3/);
  h.tick(); assert.deepEqual(h.selected(), ['10']);
  h.elements.get('pc-road-browse-clear').onclick();
  assert.equal(input.value, ''); assert.equal(tier.value, 'all');
  assert.equal(h.elements.get('pc-list').rows.length, 3);
  assert.equal(JSON.stringify(h.snapshot()), before); assert.deepEqual(h.actions, []);
});

test('垫步提前交接重查较低概率同物种路线，不需手动重选也能到点进图', async () => {
  const h = boot({paddingVerified:true});
  h.elements.get('pc-list').rows.find(r => r.dataset.id === '1').onclick();
  h.setSave({ ...h.snapshot(), adv: { ...h.snapshot().adv, node: 1,
    nodes: [{ type: 'wild' }, { type: 'wild' }, { type: 'gym' }] } });
  h.elements.get('pc-padding-mode').onchange({ target: { value: 'custom' } });
  h.elements.get('pc-padding-chapter').onchange({ target: { value: '1' } });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(h.actions, [1]);
  replaceCandidates(h, [{ id: 1, chId: 2, probability: 0.3 }, { id: 10, chId: 1 }]);
  h.setSave({ ...h.snapshot(), wildN: 180 }); h.tick();
  await new Promise(resolve => setImmediate(resolve)); h.tick();
  assert.deepEqual(h.selected(), ['1']); assert.match(h.elements.get('pc-list').innerHTML, /候选 30.0%/);
  assert.doesNotMatch(h.elements.get('pc-track').innerHTML, /追踪已暂停|已暂停|来源已变化/);
  h.setSave({ ...h.snapshot(), wildN: 196 }); h.tick();
  await new Promise(resolve => setImmediate(resolve)); h.tick();
  assert.deepEqual(h.actions, [1, 2]);
  assert.match(h.elements.get('pc-track').innerHTML, /已进图|已确认重新开始/);
});

test('补图鉴候选全脱球时等待，不回退到已有图鉴', () => {
  const h = boot({ empty: true });
  h.ctx.PCG_CAPTURE_OUTCOME.evaluate = (save, row) => ({ state: row.id === 10 ? 'catch' : 'flee', label: row.id === 10 ? '可捕获' : '会脱球', reason: 'test', weight: row.id === 10 ? 1 : 0 });
  h.ready();
  h.setSave({ ...h.snapshot(), dex: { 10: { shiny: true }, 11: { shiny: true }, 12: { shiny: true } } });
  h.tick();
  assert.deepEqual(h.selected(), []);
  assert.deepEqual(h.actions, []);
});

test('排序方式切换：补图鉴收益优先与高稀有度可捕获优先', () => {
  const h = boot();
  const rows = [
    { id: 1, shinyPriority: 3, shinyGain: 3, captureChance: 0.106, entryK: 198, captureOutcome: { state: 'catch', weight: 1 } },
    { id: 10, shinyPriority: 3, shinyGain: 3, captureChance: 0.6, entryK: 198, captureOutcome: { state: 'catch', weight: 1 } },
    { id: 25, shinyPriority: 2, shinyGain: 2, captureChance: 0.447, entryK: 198, captureOutcome: { state: 'catch', weight: 1 } }
  ];
  const ids = arr => Array.from(arr, r => r.id);
  assert.deepEqual(ids(h.ctx.PCG_HUD_UI.sortCandidates(rows, 'dex')), [10, 1, 25]);
  assert.deepEqual(ids(h.ctx.PCG_HUD_UI.sortCandidates(rows, 'rarity')), [1, 25, 10]);
});

test('高稀有度可捕获优先时首次自动选中稀有候选', () => {
  const h = boot({ empty: true });
  h.elements.get('pc-road-sort').onchange({ target: { value: 'rarity' } });
  h.ready();
  h.setSave({ ...h.snapshot(), wildN: 101 });
  h.tick();
  assert.deepEqual(h.selected(), ['1']);
  assert.equal(h.elements.get('pc-list').rows[0].dataset.id, '1');
});

test('追踪目标因天气或时段离开候选且无补图鉴安全替代时，保留原目标等待', () => {
  const h = boot();
  assert.deepEqual(h.selected(), ['10']);
  // 先推进到临近入口，解除初始远期暂存，模拟“接近闪”的在线追踪状态
  h.setSave({ ...h.snapshot(), wildN: 196 });
  h.tick();
  const baseCreate = h.ctx.PCG_ENCOUNTERS.create;
  h.ctx.PCG_ENCOUNTERS.create = snapshot => {
    const engine = baseCreate(snapshot);
    return { ...engine, cacheKey: () => 'gone-' + (snapshot.wildN || 0), predict: () => ({ candidates: [1, 25].map(id => ({ id, probability: 1 })) }) };
  };
  h.ctx.PCG_ROUTING.build = () => [1, 25].map(id => ({ id, name: h.ctx.PC_DATA[id].n, rate: h.ctx.PC_DATA[id].r, probability: 1, chId: 0, j: 2, entryK: 198,
    routes: [197, 198].map(entryK => ({ id, probability: 1, chId: 0, j: 200 - entryK, entryK })) }));
  h.setSave({ ...h.snapshot(), wildN: 196, dex: { 1: { shiny: true }, 2: { shiny: true }, 3: { shiny: true }, 25: { shiny: true }, 26: { shiny: true } } });
  h.tick();
  assert.deepEqual(h.selected(), ['10']);
  assert.match(h.elements.get('pc-track').innerHTML, /绿毛虫/);
  assert.doesNotMatch(h.elements.get('pc-track').innerHTML, /自动改追/);
});

test('默认隐藏未知和脱球，开启后折叠只读，失效手选目标仍固定', () => {
  const h = boot(), ctx = h.ctx;
  h.elements.get('pc-auto-track').onchange({ target: { checked: false } });
  h.elements.get('pc-list').rows.find(r => r.dataset.id === '1').onclick();
  ctx.PCG_CAPTURE_OUTCOME.evaluate = (s, row) => ({ state: row.id === 1 ? 'flee' : row.id === 25 ? 'unknown' : 'catch', label: row.id === 1 ? '会脱球' : row.id === 25 ? '待核对' : '可捕获', weight: row.id === 10 ? 1 : 0 });
  h.tick();
  assert.deepEqual(h.selected(), ['1']);
  assert.deepEqual(h.elements.get('pc-list').rows.map(r => r.dataset.id).sort(), ['1', '10']);
  h.elements.get('pc-show-all').onchange({ target: { checked: true } });
  assert.deepEqual(h.elements.get('pc-list').rows.map(r => r.dataset.id).sort(), ['1', '10', '25']);assert.ok(h.elements.get('pc-list').rows.find(r=>r.dataset.id==='25').disabled);assert.match(h.elements.get('pc-list').innerHTML,/暂不可追踪（1）/);
  assert.deepEqual(h.selected(), ['1']);
  assert.deepEqual(h.actions, []);
});

function allLit(h) {
  return Object.fromEntries(Object.keys(h.ctx.PC_DATA).map(id => [id, { shiny: true }]));
}
test('首次补图鉴为空等待，不选择已有图鉴目标', () => {
  const h = boot({ empty: true });
  h.setSave({ ...h.snapshot(), wildN: 101, dex: allLit(h) });
  h.elements.get('pc-road-browse-search').oninput({ target: { value: '不存在的名字' } });
  h.ready(); h.setSave({ ...h.snapshot(), wildN: 102 }); h.tick();
  assert.deepEqual(h.selected(), []);
  assert.deepEqual(h.actions, []);
});
test('已登记且无法新增进化图鉴的已选目标始终在候选列表之外保留，不计候选数且不触发进图', () => {
  const h = boot();
  const target = h.selected()[0];
  assert.ok(target); h.elements.get('pc-list').rows.find(r=>r.dataset.id===target).onclick();
  h.setSave({ ...h.snapshot(), dex: allLit(h) }); h.tick();
  assert.deepEqual(h.selected(), [target]);
  assert.equal(h.elements.get('pc-list').rows.some(r => r.dataset.id === target), false);
  assert.equal(h.elements.get('pc-pinned-target').rows[0].dataset.id, target);
  assert.equal(h.elements.get('pc-outside-filter-target').hidden, false);
  assert.match(h.elements.get('pc-pinned-target').innerHTML, /已选目标保留/);
  assert.equal(typeof h.elements.get('pc-pinned-target').rows[0].onclick, 'function');
  h.elements.get('pc-pinned-target').rows[0].onclick(); h.tick();
  assert.deepEqual(h.selected(), [target]);
  h.elements.get('pc-road-scope').onchange({ target: { value: 'missing' } }); h.tick();
  assert.deepEqual(h.selected(), [target]);
  assert.equal(h.elements.get('pc-list').rows.some(r => r.dataset.id === target), false);
  assert.equal(h.elements.get('pc-pinned-target').rows[0].dataset.id, target);
  assert.deepEqual(h.actions, []);
});
test('未登记但无新增属性收益的已选目标关闭开关时独立保留，开启后回到普通候选', () => {
  const h = boot(), target = h.selected()[0], ctx = h.ctx;
  h.elements.get('pc-list').rows.find(r=>r.dataset.id===target).onclick();
  const original = ctx.PCG_SHINY_INVENTORY.create;
  ctx.PCG_SHINY_INVENTORY.create = save => { const model = original(save); return { ...model,
    bonusGain: id => String(id) === target ? 0 : model.bonusGain(id) }; };
  h.tick();
  assert.deepEqual(h.selected(), [target]);
  assert.ok(!h.elements.get('pc-list').rows.some(r => r.dataset.id === target));
  assert.equal(h.elements.get('pc-pinned-target').rows[0].dataset.id, target);
  h.elements.get('pc-road-scope').onchange({ target: { value: 'missing' } }); h.tick();
  assert.deepEqual(h.selected(), [target]);
  assert.ok(h.elements.get('pc-list').rows.some(r => r.dataset.id === target));
  assert.equal(h.elements.get('pc-outside-filter-target').hidden, true);
  assert.deepEqual(h.actions, []);
});
test('上轮结束后补图鉴全空不再续选，全部脱球或未知不乱选', () => {
  const h = boot();
  h.setSave({ ...h.snapshot(), wildN: 201,mons:[{id:10,uid:'new-round',shiny:true,wk:200}], dex: allLit(h) }); h.tick();
  assert.deepEqual(h.selected(), []);
  const empty = boot({ empty: true });
  empty.setSave({ ...empty.snapshot(), dex: allLit(empty) });
  empty.ctx.PCG_CAPTURE_OUTCOME.evaluate = (s, r) => ({ state: r.id === 25 ? 'unknown' : 'flee', label: '不可捕获', weight: 0 });
  empty.ready(); empty.tick();
  assert.deepEqual(empty.selected(), []); assert.deepEqual(empty.actions, []);
});

test('进图后重复点当前或其他候选不能清掉已进图状态，原目标结算后才续追', async () => {
  const h = boot();
  h.setSave({ ...h.snapshot(), wildN: 197 }); h.tick();
  await new Promise(r => setImmediate(r)); h.tick();
  assert.deepEqual(h.actions, [0]);
  for (const id of ['10', '1', '10']) {
    h.elements.get('pc-list').rows.find(r => r.dataset.id === id)?.onclick();
    await new Promise(r => setImmediate(r)); h.tick();
  }
  assert.deepEqual(h.actions, [0]); assert.deepEqual(h.selected(), ['10']);
  h.setSave({ ...h.snapshot(), wildN: 201, adv: { ...h.snapshot().adv, battle: { kind: 'wild', wk: 200 } } });
  h.tick(); h.elements.get('pc-list').rows.find(r => r.dataset.id === '1')?.onclick(); h.tick();
  assert.deepEqual(h.actions, [0]); assert.deepEqual(h.selected(), ['10']);
  h.setSave({ ...h.snapshot(),mons:[{id:10,uid:'new-round',shiny:true,wk:200}], adv: { ...h.snapshot().adv, battle: null } }); h.tick();
  assert.match(h.elements.get('pc-track').innerHTML, /目标暂存|追踪中|等待安全图鉴候选/);
});

test('进图后环境键变化不再按新图重算已发生落点，果效变化提示但不重开', async () => {
  const h = boot();
  h.setSave({ ...h.snapshot(), wildN: 197 }); h.tick(); await new Promise(r => setImmediate(r)); h.tick();
  const original = h.ctx.PCG_ENCOUNTERS.create;
  h.ctx.PCG_ENCOUNTERS.create = s => ({ ...original(s), cacheKey: () => 'new-environment', nodes: () => [], predict: () => null });
  h.setSave({ ...h.snapshot(), wildN: 198 }); h.tick();
  assert.match(h.elements.get('pc-track').innerHTML, /已进图|已确认进图/);
  h.ctx.PCG_CAPTURE_OUTCOME.evaluate = () => ({ state: 'flee', label: '预计会脱球', note: '按当前加成', weight: 0 });
  h.tick(); assert.match(h.elements.get('pc-track').innerHTML, /预计会脱球/);
  assert.deepEqual(h.actions, [0]);
});

function interruptedBoot({ enable = true } = {}) {
  const h = boot({ clock: true });
  h.setSave({ ...h.snapshot(), wildN: 110, adv: { chapter: 0, unlocked: 2, node: 36, runs: 5889, nodes: Array(40).fill({}), capture: { on: true } } });
  h.tick(); h.elements.get('pc-list').rows.find(r => r.dataset.id === '1').onclick(); h.tick();
  if (enable) h.elements.get('pc-auto-reselect').onchange({ target: { checked: true } });
  h.elements.get('pc-road-auto-name').oninput({ target: { value: '皮卡丘' } });h.elements.get('pc-road-browse-search').oninput({ target: { value: '皮卡丘' } });
  h.setSave({ ...h.snapshot(), wildN: 120, adv: { ...h.snapshot().adv, node: 5 } }); h.tick();
  return h;
}

test('中断自动重选默认关闭；开启后按当前筛选首个安全候选重建来源，不直接进图', () => {
  const off = interruptedBoot({ enable: false }); off.advance(60000); off.tick();
  assert.deepEqual(off.selected(), ['1']); assert.match(off.elements.get('pc-track').innerHTML, /已暂停/);
  const h = interruptedBoot(); const before = JSON.stringify(h.snapshot());
  h.advance(29000); h.tick(); assert.deepEqual(h.selected(), ['1']);
  h.advance(1000); h.tick(); assert.deepEqual(h.selected(), ['25']);
  assert.match(h.elements.get('pc-track').innerHTML, /中断后已重新探测/);
  assert.equal(JSON.stringify(h.snapshot()), before); assert.deepEqual(h.actions, []);
});

test('中断重选忽略旧手选K并重新扫描，最近50场与旧目标80场分别重新计算', () => {
  const h = interruptedBoot(); let builds = [];
  h.ctx.PCG_ROAD_SHINY.scan = () => ({ ready: true, base: 120, merged: [{ gap: 50, tier: 0 }, { gap: 80, tier: 0 }] });
  h.ctx.PCG_ROUTING.build = (save, base, K) => { builds.push(K); return [25].map(id => ({ id, name: '皮卡丘', rate: 190, probability: 1, chId: 0,
    j: 2, entryK: K - 2, routes: [K - 3, K - 2].map(entryK => ({ id, chId: 0, probability: 1, entryK, j: K - entryK })) })); };
  h.advance(30000); h.tick(); assert.deepEqual(h.selected(), ['25']);
  assert.match(h.elements.get('pc-track').innerHTML, /目标 K 170/);
  assert.ok(builds.includes(170)); assert.deepEqual(h.actions, []);
});

test('无符合筛选的目标保持停止，关闭自动追踪或重选开关取消倒计时', () => {
  const h = interruptedBoot(); h.elements.get('pc-road-auto-name').oninput({ target: { value: '不存在' } });
  h.advance(60000); h.tick(); assert.deepEqual(h.selected(), ['1']); assert.deepEqual(h.actions, []);
  h.elements.get('pc-auto-track').onchange({ target: { checked: false } });
  h.elements.get('pc-road-auto-name').oninput({target:{value:''}});h.elements.get('pc-road-browse-clear').onclick(); h.advance(60000); h.tick(); assert.deepEqual(h.selected(), ['1']);
  h.elements.get('pc-auto-track').onchange({ target: { checked: true } });
  h.elements.get('pc-auto-reselect').onchange({ target: { checked: false } });
  h.advance(60000); h.tick(); assert.deepEqual(h.selected(), ['1']);
});

test('暂停后手选以实时进度重算，存档延迟和场次前进不吞点击，旧倒计时失效', () => {
  const h = interruptedBoot();h.setSave({...h.snapshot(),mons:[]}); const saved = h.snapshot();
  h.advance(5000);
  const live = { ...saved, wildN: 124 };
  h.ctx.PCG_ROAD_SHINY.scan = save => ({ ready: true, base: save.wildN, merged: [{ gap: 200 - save.wildN, tier: 0 }] });
  h.ctx.PCG_NATIVE_NAVIGATION = { read: () => live };
  h.tick();
  live.wildN = 125;
  h.elements.get('pc-list').rows.find(r => r.dataset.id === '25').onclick();
  assert.deepEqual(h.selected(), ['25']);
  assert.doesNotMatch(h.elements.get('pc-track').innerHTML, /已暂停|中断重选/);
  h.elements.get('pc-road-browse-search').oninput({ target: { value: '妙蛙' } });
  h.advance(35000); h.tick();
  assert.deepEqual(h.selected(), ['25']); assert.deepEqual(h.actions, []);
});

test('手选时实时通道失联或进度回退，保留目标并提示原因', () => {
  const h = interruptedBoot();
  let live = null;
  h.ctx.PCG_ROAD_SHINY.scan = save => ({ ready: true, base: save.wildN, merged: [{ gap: 200 - save.wildN, tier: 0 }] });
  h.ctx.PCG_NATIVE_NAVIGATION = { read: () => live };
  const click = () => h.elements.get('pc-list').rows.find(r => r.dataset.id === '25').onclick();
  click(); assert.deepEqual(h.selected(), ['1']);
  assert.match(h.elements.get('pc-selection-note').textContent, /实时/);
  live = { ...h.snapshot(), wildN: 119 };
  click(); assert.deepEqual(h.selected(), ['1']);
  assert.match(h.elements.get('pc-selection-note').textContent, /回退/);
});

test('重选开关与秒数按账号背包恢复，换目标保留，切号默认关闭', async () => {
  const data = {}, storage = { get: async () => data, set: async changes => Object.assign(data, changes) };
  const h = boot({ storage });
  h.elements.get('pc-auto-reselect').onchange({ target: { checked: true } });
  const seconds = h.elements.get('pc-reselect-seconds');
  seconds.value = '45'; seconds.onchange({ target: seconds });
  await new Promise(resolve => setImmediate(resolve));
  const b = boot({ storage });
  await new Promise(resolve => setImmediate(resolve));
  b.elements.get('pc-list').rows.find(r => !r.pressed).onclick();
  assert.equal(b.elements.get('pc-auto-reselect').checked, true);
  assert.equal(b.elements.get('pc-reselect-seconds').value, '45');
  b.setSave({ ...b.snapshot(), trainer: { id: 888, since: 1 } }); b.tick();
  assert.equal(b.elements.get('pc-auto-reselect').checked, false);
});

test('珍珠贝已登记但缺进化分支：候选和最近闪点诊断纳入，已有可进化库存或两分支已登记时排除', () => {
  const h=boot({empty:true}), ctx=h.ctx;
  ctx.PCG_ROUTING.build=(save,base,K)=>[366].map(id=>({id,name:ctx.PC_DATA[id].n,rate:ctx.PC_DATA[id].r,
    probability:1,chId:0,j:2,entryK:K-2,routes:[K-3,K-2].map(entryK=>({id,chId:0,probability:1,entryK,j:K-entryK}))}));
  const dex={366:{shiny:true},367:{shiny:true}};
  h.setSave({...h.snapshot(),dex,mons:[]});
  h.ready();h.tick();
  const inv=ctx.PCG_SHINY_INVENTORY.create(h.snapshot());
  assert.equal(inv.inspect(366).registered,true);
  assert.equal(inv.gain(366),1);
  assert.equal(inv.bonusGain(366),1);
  const list=h.elements.get('pc-list'), count=h.elements.get('pc-count');
  assert.ok(list.rows.some(r=>r.dataset.id==='366'));
  assert.match(list.innerHTML,/进化补图鉴 1 项/);
  assert.match(count.innerText,/1 \/ 1/);
  assert.equal(h.elements.get('pc-outside-filter-target').hidden,true);
  assert.match(h.elements.get('pc-nearest-summary').textContent,/存在可捕获候选/);
  assert.match(h.elements.get('pc-nearest-details').innerHTML,/已登记可进化补图鉴 1 种/);
  h.setSave({...h.snapshot(),mons:[{uid:'existing',id:366,shiny:true}]});h.tick();
  assert.equal(ctx.PCG_SHINY_INVENTORY.create(h.snapshot()).gain(366),0);
  assert.ok(!list.rows.some(r=>r.dataset.id==='366'));
  assert.match(count.innerText,/0 \/ 0/);
  h.elements.get('pc-road-scope').onchange({target:{value: 'missing'}});h.tick();
  assert.ok(!list.rows.some(r=>r.dataset.id==='366'));
  h.setSave({...h.snapshot(),dex:{...dex,368:{shiny:true}},mons:[]});h.tick();
  assert.ok(!list.rows.some(r=>r.dataset.id==='366'));
  assert.deepEqual(h.actions,[]);
});

test('刷新默认跳过已有属性编号的未知图腾形态，推荐下一安全属性图鉴闪点；开启开关可选该形态', () => {
  for (const includeNonBonusForms of [false,true]) {
    const h = boot({empty:true}), c=h.ctx;
    c.PCG_ROAD_SHINY.scan=()=>({ready:true,base:h.snapshot().wildN,merged:[180,220].map(k=>({gap:k-h.snapshot().wildN,k,tier:0}))});
    c.PCG_ROUTING.build=(_s,_base,K)=> {
      const id=K===180?20101:25;
      const routes=[K-3,K-2].map(entryK=>({id,probability:1,chId:0,j:K-entryK,entryK}));
      return [{...routes[0],name:K===180?'未知图腾（B）':'皮卡丘',rate:255,routes}];
    };
    h.setSave({...h.snapshot(),dex:{201:{shiny:true}},mons:[]});
    if(includeNonBonusForms) h.elements.get('pc-road-scope').onchange({target:{value: 'missing'}});
    h.ready(); h.tick();
    const target=includeNonBonusForms?'20101':'25';
    assert.deepEqual(h.selected(),[target]);
    assert.ok(h.elements.get('pc-list').rows.some(row=>row.dataset.id===target));
    assert.deepEqual(h.actions,[]);
  }
});

test('未执行的自动目标不再符合属性图鉴筛选时换回合格候选，旧目标不是已选保留例外', () => {
  const h=boot(), target=h.selected()[0], ctx=h.ctx, original=ctx.PCG_SHINY_INVENTORY.create;
  ctx.PCG_SHINY_INVENTORY.create=save=>{const inv=original(save);return {...inv,bonusGain:id=>String(id)===target?0:inv.bonusGain(id)};};
  h.tick();
  assert.notEqual(h.selected()[0],target);
  assert.ok(h.elements.get('pc-list').rows.some(r=>r.pressed));
  assert.deepEqual(h.actions,[]);
});

test('新版本风险未确认时暂停原有自动进图；确认后按原设置恢复而不是丢弃追踪',async()=>{
 let accepted=false;const h=boot({setup(ctx){ctx.PCG_UPDATE_UI.riskAccepted=()=>accepted;}});
 assert.deepEqual(h.selected(),['10']);
 h.setSave({...h.snapshot(),wildN:198});h.tick();await new Promise(resolve=>setImmediate(resolve));h.tick();
 assert.deepEqual(h.actions,[],'风险确认之前不得执行原生进图');
 accepted=true;h.tick();await new Promise(resolve=>setImmediate(resolve));h.tick();assert.deepEqual(h.actions,[0]);
});

function queuedBerrySelection() {
  let berryBusy = false;
  const h = boot({ setup(ctx) {
    const create = ctx.PCG_BERRY_AUTO.create;
    ctx.PCG_BERRY_AUTO.create = (...args) => new Proxy(create(...args), { get(obj, key) {
      return key === 'busy' ? berryBusy : Reflect.get(obj,key);
    } });
  } });
  return { h, busy: v => { berryBusy = v; }, click: id => h.elements.get('pc-list').rows.find(row => row.dataset.id === String(id)).onclick(),
    note: () => h.elements.get('pc-selection-note').textContent };
}
test('树果续吃时记住手选，续吃完成后按实时K与路线复核，无需再点一次', () => {
  const {h,busy,click,note}=queuedBerrySelection();
  assert.deepEqual(h.selected(),['10']);
  busy(true);click(1);
  assert.deepEqual(h.selected(),['10']);assert.match(note(),/已记下选择/);
  h.tick();assert.deepEqual(h.selected(),['10']);assert.deepEqual(h.actions,[]);
  busy(false);h.tick();assert.deepEqual(h.selected(),['1']);assert.equal(note(),'');assert.deepEqual(h.actions,[]);
});
test('树果操作期间手选意图只保留最近一项，旧选择不重放', () => {
  const {h,busy,click}=queuedBerrySelection();busy(true);click(1);click(25);busy(false);h.tick();
  assert.deepEqual(h.selected(),['25']);assert.deepEqual(h.actions,[]);
});
test('排队手选跨账号或原绝对K过期后不重放，即使随后恢复原账号', () => {
  for(const mode of ['account','expired']) {
    const {h,busy,click,note}=queuedBerrySelection();const initial=h.snapshot();busy(true);click(1);
    h.setSave(mode==='account'?{...initial,trainer:{...initial.trainer,id:'another'}}:{...initial,wildN:201});h.tick();
    assert.match(note(),/账号或实时闪点已变化/);
    if(mode==='account'){h.setSave(initial);h.tick();}
    busy(false);h.tick();assert.notDeepEqual(h.selected(),['1']);assert.deepEqual(h.actions,[]);
  }
});
test('排队手选候选路线变化后重新核验捕获与落点，不自动执行旧窗口', () => {
  const {h,busy,click,note}=queuedBerrySelection();busy(true);click(1);
  const original=h.ctx.PCG_ROUTING.build;
  h.ctx.PCG_ROUTING.build=(...args)=>original(...args).map(row=>row.id!==1?row:{...row,routes:[{...row.routes[0],entryK:99,j:101}]});
  busy(false);h.tick();assert.deepEqual(h.selected(),['10']);assert.match(note(),/暂不可追踪/);assert.deepEqual(h.actions,[]);
});

test('按名称明确开始追踪的目标即使默认推荐已开也不擅自换物种', async () => {
  const h = boot(), input = h.elements.get('pc-road-search');h.setSave({...h.snapshot(),mons:[]});
  input.value = '1'; input.oninput({ target: input });h.elements.get('pc-road-find').onclick();h.tick();
  const row = h.elements.get('pc-road-target-results').rows.find(r => r.dataset.id === '1'); assert.ok(row); row.onclick();h.tick();
  assert.deepEqual(h.selected(), ['1']);
  input.value = ''; input.oninput({ target: { value: '' } });
  replaceCandidates(h, [{ id: 25, chId: 1 }, { id: 10, chId: 2 }]);
  const before = h.snapshot(); h.setSave({ ...before, wildN: 196 });
  h.tick(); await new Promise(resolve => setImmediate(resolve)); h.tick();
  assert.match(h.elements.get('pc-track').innerHTML,/妙蛙种子/); assert.deepEqual(h.actions, []);
  assert.doesNotMatch(h.elements.get('pc-track').innerHTML, /自动改追/);
});


test('实际袋龙而非既定目标，结算未核实后自动追踪停止而不是立即开始下一轮',()=>{
 const h=boot();const s=h.snapshot();
 h.setSave({...s,wildN:201,adv:{...s.adv,battle:{kind:'wild',wk:200,rate:45,enemies:[{id:115,shiny:true}]}}});
 h.tick();h.pulse();assert.deepEqual(h.selected(),['10']);assert.deepEqual(h.actions,[]);
 h.setSave({...h.snapshot(),adv:{...h.snapshot().adv,battle:null}});
 h.tick();h.pulse();h.tick();assert.deepEqual(h.actions,[]);assert.deepEqual(h.selected(),['10']);assert.equal(h.elements.get('pc-auto-track').checked,false);
 assert.match(h.elements.get('pc-track').innerHTML,/袋[兽龙].*捕获结果待核实/);
});
