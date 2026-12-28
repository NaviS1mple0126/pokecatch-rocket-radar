const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');
const plain = value => JSON.parse(JSON.stringify(value));
const now = new Date(2026, 11, 19, 12).getTime();

test('实际捕获概率仅随已生效捕获果变化，库存、已选续吃和异色收录不提供虚构加成', () => {
  const c = load(), rules = c.PCG_ACTUAL_ODDS;
  const s = freeze(save({ items: { 'golden-razz-berry': 99 }, dex: { 25: { shiny: true } } }));
  let odds = rules.create(s, now).at(0);
  assert.equal(odds.captureMult, 1);
  assert.equal(c.PCG_ROAD_SHINY.captureChance(255, odds.captureMult), 0.6);
  for (const [key, mult, chance] of [['razz-berry', 1.25, 0.75], ['golden-razz-berry', 1.5, 0.9]]) {
    const active = { ...s, buffs: { capture: { key, until: now + 1 } } };
    odds = rules.create(active, now).at(0);
    assert.equal(odds.captureMult, mult);
    assert.ok(Math.abs(c.PCG_ROAD_SHINY.captureChance(255, odds.captureMult) - chance) < 1e-12);
    assert.equal(rules.create(active, now + 1).at(0).captureMult, 1);
  }
});
test('传说和幻兽使用上游3/255基础捕获率，形态继承且真实捕获果照常相乘', () => {
  const c = load();
  for (const mult of [1, 1.25, 1.5]) {
    const key = mult === 1.25 ? 'razz-berry' : 'golden-razz-berry';
    const buffs = mult === 1 ? {} : { capture: { key, until: now + 1000 } };
    const odds = c.PCG_ACTUAL_ODDS.create(save({ buffs }), now);
    for (const id of [144, 150, 151, 251]) {
      assert.ok(Math.abs(odds.captureChance(id, c.PC_DATA[id].r) - 3 / 255 * mult) < 1e-12);
    }
    const form = c.PC_ENCOUNTER_DATA.forms.find(f => c.PC_CATCH.leg.includes(f.base));
    assert.ok(form);
    assert.ok(Math.abs(odds.captureChance(form.id, 45) - 3 / 255 * mult) < 1e-12);
    assert.ok(Math.abs(odds.captureChance(25, 190) - 190 * 0.6 / 255 * mult) < 1e-12);
  }
});

test('闪率仅使用实际星桃果和对应地区集齐状态，无加成路线不能混入双加成候选', () => {
  const c = load(), rules = c.PCG_ACTUAL_ODDS;
  const dex = Object.fromEntries(Array.from({ length: 151 }, (_, i) => [i + 1, {}]));
  const s = freeze(save({ dex, buffs: { shiny: { key: 'starf-berry', until: now + 1000 } } }));
  const kanto = c.PC_ENCOUNTER_DATA.chapters.findIndex(ch => ch.region === 'kanto');
  const johto = c.PC_ENCOUNTER_DATA.chapters.findIndex(ch => ch.region === 'johto');
  const odds = rules.create(s, now);
  assert.equal(odds.at(kanto).denominator, 512);
  assert.equal(odds.at(johto).denominator, 1024);
  assert.equal(odds.eligible(johto, 2), false);
  assert.equal(odds.eligible(kanto, 2), true);
  assert.equal(rules.create(s, now + 1000).at(johto).denominator, 2048);
  assert.equal(odds.at(kanto).captureMult, 1);
  const hits = { merged: [{ gap: 10, tier: 2 }, { gap: 20, tier: 1 }, { gap: 30, tier: 0 }] };
  assert.equal(rules.create(save(), now).next(hits).gap, 30);
  assert.equal(rules.create(save({ buffs: s.buffs }), now).next(hits).gap, 20);
  assert.equal(odds.next(hits).gap, 10);
});

test('跨地区背包不生效的树果不计入概率，未知生效数据保守处理', () => {
  const c = load(), s = save({ link: { from: 'kanto', to: 'johto', side: 'to' },
    buffs: { capture: { key: 'golden-razz-berry', until: now + 1000, side: 'from' },
      shiny: { key: 'starf-berry', until: now + 1000, side: 'from' } } });
  const odds = c.PCG_ACTUAL_ODDS.create(s, now).at(0);
  assert.equal(odds.captureMult, 1); assert.equal(odds.shinyMult, 1);
});

function tracking() {
  const c = load(), s = freeze(save({ adv: { chapter: 0, unlocked: 101 } }));
  const t = { id: 25, chId: 0, j: 2, K: 200, entryK: 198, lastBase: 100,
    tier: 0, contextKey: 'old', scope: c.PCG_BERRIES.scope(s), restarted: false };
  let id = 25, checks = 0;
  const engine = { cacheKey: () => 'new', nodes: () => [{}, {}, {}],
    predict: () => { checks++; return { candidates: [{ id, probability: 0.5 }] }; } };
  const odds = { eligible: () => true };
  return { c, s, t, engine, odds, evaluate: (track = t, snapshot = s, base = 101) => c.PCG_TRACKING.evaluate(track, snapshot, base, engine, odds),
    change: next => { id = next; }, checks: () => checks };
}

test('无关缓存变化重查单一路线，保留精灵、章节与入图序号', () => {
  const h = tracking(), before = JSON.stringify(h.t);
  const result = h.evaluate();
  assert.equal(result.state, 'pending');
  assert.equal(result.contextKey, 'new');
  assert.equal(h.checks(), 1);
  assert.equal(JSON.stringify(h.t), before);
  assert.equal(h.evaluate(h.t, { ...h.s, dex: { 7: { n: 1 } }, money: 99999 }).state, 'pending');
});

test('真实物种或闪率条件变化暂停并说明原因，原目标不清空、不换成其他精灵', () => {
  const h = tracking();
  h.change(10);
  let result = h.evaluate();
  assert.equal(result.state, 'paused'); assert.match(result.reason, /遭遇条件已变化/);
  assert.equal(h.t.id, 25);
  result = h.c.PCG_TRACKING.evaluate(h.t, h.s, 198, h.engine, { eligible: () => false });
  assert.equal(result.state, 'paused'); assert.match(result.reason, /加成不足/);
  h.change(25); assert.equal(h.evaluate().state, 'pending');
});

test('追踪校验覆盖账号、解锁、回退、错过、已进图与完成，只有恰好到点可进图', () => {
  const h = tracking();
  assert.equal(h.evaluate(h.t, h.s, 198).state, 'ready');
  assert.equal(h.evaluate(h.t, h.s, 199).state, 'missed');
  assert.equal(h.evaluate(h.t, h.s, 201).state, 'completed');
  assert.match(h.evaluate(h.t, h.s, 99).reason, /回退/);
  assert.match(h.evaluate(h.t, { ...h.s, trainer: { id: 99 } }).reason, /账号/);
  assert.match(h.evaluate({ ...h.t, chId: 5 }, { ...h.s, adv: { unlocked: 4 } }).reason, /尚未解锁/);
  assert.equal(h.evaluate({ ...h.t, restarted: true }, h.s, 199).state, 'waiting');
  assert.match(h.evaluate({ ...h.t, restarted: true }, { ...h.s, adv: { ...h.s.adv, chapter: 1 } }, 199).reason, /离开目标/);
});

function dock(options = {}) {
  const events = {}, docEvents = {}, nodes = new Map(), writes = [];
  let focused = null;
  function el(id) {
    const attrs = {};
    const e = { id, hidden: false, style: {}, dataset: {}, focus() { focused = e; }, contains: target => target === e,
      setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: k => attrs[k],
      getBoundingClientRect: () => ({ left: parseFloat(e.style.left) || 0, top: parseFloat(e.style.top) || 0,
        width: id === 'pc-panel' ? (parseFloat(e.style.width) || Math.min(460, c.innerWidth - 24)) : 56, height: id === 'pc-panel' ? (parseFloat(e.style.height) || Math.min(780, c.innerHeight - 24)) : 56 }) };
    nodes.set(id, e); return e;
  }
  const host = el('pc-hud'), launcher = el('pc-launcher'), panel = el('pc-panel'), close = el('pc-close'), lock = el('pc-panel-lock');
  const move = el('pc-panel-move'), scale = el('pc-panel-scale'), value = el('pc-scale-value');
  const guide = el('pc-offline-guide'), guideOpen = el('pc-offline-guide-open');
  const guideClose = el('pc-offline-guide-close'), guideDone = el('pc-offline-guide-done');
  const header = el('pc-header'), nav = el('pc-nav'), body = el('pc-body'), scroll = el('pc-offline-guide-scroll');
  const roadTop = el('pc-road-top');
  guide.hidden = true;
  guide.querySelectorAll = () => [guideClose, guideDone];
  guide.contains = target => [guide, guideClose, guideDone, scroll].includes(target);
  host.contains = target => nodes.has(target?.id);
  const c = load({ innerWidth: 1200, innerHeight: 900,
    document: { get activeElement() { return focused; }, getElementById: id => nodes.get(id), addEventListener: (name, fn) => { docEvents[name] = fn; } },
    addEventListener: (name, fn) => { events[name] = fn; },
    chrome: { storage: { local: { get: options.get || (async () => ({})),
      set: async value => { writes.push(plain(value)); } } } } });
  const shell = c.PCG_HUD_SHELL.bind(host);
  return { c, host, launcher, panel, close, lock, move, scale, value, guide, guideOpen, guideClose, guideDone,
    header, nav, body, scroll, roadTop, events, docEvents, writes, shell };
}

test('离线手册按需打开，限制背景焦点并还原原状态，不写存储或打开预测窗', () => {
  const h = dock();
  assert.equal(h.guide.hidden, true);
  h.launcher.onclick(); h.guideOpen.focus();
  h.nav.inert = true;
  h.scroll.scrollTop = 200;
  h.guideOpen.onclick();
  assert.equal(h.guide.hidden, false);
  assert.equal(h.guideOpen.getAttribute('aria-expanded'), 'true');
  assert.equal(h.c.document.activeElement, h.guideClose);
  assert.equal(h.scroll.scrollTop, 0);
  assert.ok(h.header.inert && h.nav.inert && h.body.inert);
  h.guide.onclick({ target: h.scroll });
  assert.equal(h.guide.hidden, false);
  h.guide.onclick({ target: h.guide });
  assert.equal(h.guide.hidden, true);
  assert.equal(h.guideOpen.getAttribute('aria-expanded'), 'false');
  assert.equal(h.c.document.activeElement, h.guideOpen);
  assert.equal(h.header.inert, false); assert.equal(h.nav.inert, true); assert.equal(h.body.inert, false);
  assert.deepEqual(h.writes, []);
});

test('手册优先响应Escape，Tab与Shift+Tab在弹窗内循环', () => {
  const h = dock(); h.launcher.onclick(); h.guideOpen.onclick();
  let prevented = 0, stopped = 0;
  h.docEvents.keydown({ key: 'Tab', shiftKey: true, preventDefault: () => { prevented++; } });
  assert.equal(h.c.document.activeElement, h.guideDone);
  h.docEvents.keydown({ key: 'Tab', preventDefault: () => { prevented++; } });
  assert.equal(h.c.document.activeElement, h.guideClose);
  assert.equal(prevented, 2);
  h.docEvents.keydown({ key: 'Escape', stopImmediatePropagation: () => { stopped++; } });
  assert.equal(stopped, 1);
  assert.equal(h.guide.hidden, true);
  assert.equal(h.panel.hidden, false);
  h.docEvents.keydown({ key: 'Escape' });
  assert.equal(h.panel.hidden, true);
});

test('手册关闭按钮、知道了和面板主动收起都清理弹窗及背景限制', () => {
  const h = dock();
  for (const dismiss of [() => h.guideClose.onclick(), () => h.guideDone.onclick(), () => h.shell.toggle(false)]) {
    h.shell.toggle(true); h.guideOpen.onclick(); dismiss();
    assert.equal(h.guide.hidden, true);
    assert.equal(h.header.inert, false); assert.equal(h.nav.inert, false); assert.equal(h.body.inert, false);
  }
});

test('侧边入口默认收起且锁定，外部点击保持展开，手动关闭与Escape仍可收起', () => {
  const h = dock();
  assert.equal(h.panel.hidden, true);
  h.launcher.onclick(); assert.equal(h.panel.hidden, false);
  assert.equal(h.launcher.getAttribute('aria-expanded'), 'true');
  assert.ok(parseFloat(h.panel.style.left) >= 0);
  assert.ok(parseFloat(h.panel.style.top) + 780 <= 900);
  h.docEvents.keydown({ key: 'Escape' }); assert.equal(h.panel.hidden, true);
  h.launcher.onclick(); h.docEvents.pointerdown({ target: {} }); assert.equal(h.panel.hidden, false);
  assert.equal(h.lock.getAttribute('aria-pressed'), 'true');
  h.close.onclick(); assert.equal(h.panel.hidden, true);
  assert.deepEqual(h.writes, []);
});

test('解锁后点击外部自动收起，内部点击不收起，重新锁定恢复固定面板', () => {
  const h = dock();
  h.launcher.onclick(); h.lock.onclick();
  assert.equal(h.lock.getAttribute('aria-pressed'), 'false');
  assert.equal(h.shell.locked, false);
  h.docEvents.pointerdown({ target: h.lock }); assert.equal(h.panel.hidden, false);
  h.docEvents.pointerdown({ target: {} }); assert.equal(h.panel.hidden, true);
  h.launcher.onclick(); h.lock.onclick();
  h.docEvents.pointerdown({ target: {} }); assert.equal(h.panel.hidden, false);
  assert.deepEqual(h.writes, [{ 'pcg.panelLock.v1': false }, { 'pcg.panelLock.v1': true }]);
});

test('锁定偏好可以恢复，迟到的存储读取不能覆盖手动切换', async () => {
  const saved = dock({ get: async () => ({ 'pcg.panelLock.v1': false }) });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(saved.shell.locked, false);
  saved.launcher.onclick(); saved.docEvents.pointerdown({ target: {} });
  assert.equal(saved.panel.hidden, true);
  let finish;
  const h = dock({ get: () => new Promise(resolve => { finish = resolve; }) });
  await new Promise(resolve => setImmediate(resolve));
  h.lock.onclick(); h.lock.onclick();
  finish({ 'pcg.panelLock.v1': false });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.shell.locked, true);
  assert.equal(h.lock.getAttribute('aria-pressed'), 'true');
});

test('拖动入口吸附左侧且仅写插件存储；迟到的位置读取不覆盖本次拖动', async () => {
  let finish;
  const h = dock({ get: () => new Promise(resolve => { finish = resolve; }) });
  await new Promise(resolve => setImmediate(resolve));
  h.launcher.onpointerdown({ button: 0, clientX: 1150, clientY: 350, pointerId: 1 });
  h.events.pointermove({ clientX: 24, clientY: 230 });
  h.events.pointerup();
  assert.equal(h.host.style.left, '8px');
  assert.equal(h.writes.length, 1);
  assert.equal(h.writes[0]['pcg.dock.v1'].edge, 'left');
  finish({ 'pcg.dock.v1': { edge: 'right', y: 0.9 } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.host.style.left, '8px');
  h.launcher.onclick(); assert.equal(h.panel.hidden, true);
  h.launcher.onclick(); assert.equal(h.panel.hidden, false);
  h.c.innerWidth = 360; h.c.innerHeight = 600; h.events.resize();
  assert.ok(parseFloat(h.host.style.left) >= 0 && parseFloat(h.host.style.top) < 600);
});

test('插件位置可恢复，选项存储不可用不影响展开面板', async () => {
  const h = dock({ get: async () => ({ 'pcg.dock.v1': { edge: 'left', y: 0.2 } }) });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.host.style.left, '8px'); assert.equal(h.host.style.top, '180px');
  const failed = dock({ get: async () => { throw new Error('不可用'); } });
  await new Promise(resolve => setImmediate(resolve));
  failed.launcher.onclick(); assert.equal(failed.panel.hidden, false);
});
test('先排除实际加成不足的章节再择优，保留其他地区同精灵的可用路线', () => {
  const c = load(), s = save({ adv: { chapter: 0, unlocked: 1 } });
  const engine = { nodes: () => [{}], predict: () => ({ level: 10, candidates: [{ id: 25, probability: 1 }] }) };
  assert.equal(c.PCG_ROUTING.build(s, 100, 200, engine)[0].chId, 0);
  assert.equal(c.PCG_ROUTING.build(s, 100, 200, engine, ch => ch === 1)[0].chId, 1);
});
test('安装信息使用火箭队品牌与规范版本，四种R图标资源尺寸正确', () => {
  const fs = require('node:fs'), path = require('node:path'), { root } = require('./helpers.cjs');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.doesNotThrow(() => require('../update-policy.js').parts(manifest.version));
  assert.equal(manifest.name, '火箭队'); assert.equal(manifest.author, '清明上河笑');
  for (const [size, file] of Object.entries(manifest.icons)) {
    const bytes = fs.readFileSync(path.join(root, file));
    assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
    assert.equal(bytes.readUInt32BE(16), +size); assert.equal(bytes.readUInt32BE(20), +size);
  }
});

test('锁定时自由拖动面板，忽略第二指针，取消回滚，侧边入口保持原位', async () => {
  const h = dock(); h.launcher.onclick();
  const origin = h.host.style.left, pointer = { button: 0, pointerId: 3, clientX: 500, clientY: 100 };
  h.move.onpointerdown(pointer);
  h.move.onpointermove({ ...pointer, pointerId: 4, clientX: -500 });
  assert.notEqual(h.panel.style.left, '12px');
  h.move.onpointermove({ ...pointer, clientX: -500, clientY: -200 });
  assert.equal(h.panel.style.left, '12px'); assert.equal(h.panel.style.top, '12px');
  h.move.onpointerup(pointer);
  assert.equal(h.host.style.left, origin); assert.equal(h.shell.locked, true);
  const restored = dock({ get: async () => h.writes[0] });
  await new Promise(resolve => setImmediate(resolve));
  restored.launcher.onclick(); assert.equal(restored.panel.style.left, '12px');
  h.move.onpointerdown(pointer); h.move.onpointermove({ ...pointer, clientX: 710 });
  h.move.onpointercancel(pointer); assert.equal(h.panel.style.left, '12px');
  assert.equal(h.writes.length, 1);
  h.move.ondblclick(); assert.notEqual(h.panel.style.left, '12px');
});

test('左下角横竖独立拉伸，右上角固定，字号不缩放，迟到读取不覆盖自定义尺寸', async () => {
  let resolve;
  const h = dock({ get: () => new Promise(done => { resolve = done; }) });
  await new Promise(done => setImmediate(done)); h.launcher.onclick();
  const origin = h.panel.getBoundingClientRect(), pointer = { button: 0, pointerId: 4, clientX: 60, clientY: 650 };
  h.scale.onpointerdown(pointer); h.scale.onpointermove({ ...pointer, clientX: 160 });
  let r = h.panel.getBoundingClientRect();
  assert.equal(r.width, origin.width - 100); assert.equal(r.height, origin.height);
  assert.equal(r.left+r.width, origin.left+origin.width); assert.equal(r.top, origin.top);
  assert.equal(h.value.textContent, '360 × 780 px'); h.scale.onpointerup(pointer);
  assert.equal(h.value.hidden, true); assert.equal(h.panel.style.transform, '');
  resolve({ 'pcg.panelLayout.v1': { zoom: 1.3 } });
  await new Promise(done => setImmediate(done));
  assert.equal(h.panel.style.width, '360px');
  h.scale.onpointerdown(pointer); h.scale.onpointermove({ ...pointer, clientY: 450 }); h.scale.onpointerup(pointer);
  assert.equal(h.panel.style.width, '360px'); assert.equal(h.panel.style.height, '580px');
  assert.equal(h.panel.dataset.compact, 'true'); assert.equal(h.panel.dataset.panelNarrow, 'true');
  assert.equal(h.writes.at(-1)['pcg.panelLayout.v1'].width, 360);
  assert.equal(h.writes.at(-1)['pcg.panelLayout.v1'].height, 580);
  const snapshot=h.writes.at(-1), restored=dock({get:async()=>snapshot});
  await new Promise(done=>setImmediate(done));restored.launcher.onclick();
  assert.equal(restored.panel.style.width,'360px');assert.equal(restored.panel.style.height,'580px');
  // 暂时窄屏/矮屏只压显示尺寸，不丢失用户保存尺寸。
  restored.c.innerWidth=330; restored.c.innerHeight=440;restored.events.resize();
  assert.equal(restored.panel.style.width,'306px');assert.equal(restored.panel.style.height,'416px');
  restored.c.innerWidth=1200;restored.c.innerHeight=900;restored.events.resize();
  assert.equal(restored.panel.style.width,'360px');assert.equal(restored.panel.style.height,'580px');
  h.scale.ondblclick(); assert.equal(h.panel.style.width,''); assert.equal(h.panel.style.height,'');assert.equal(h.panel.style.transform,'');
  assert.equal(h.panel.dataset.customSize,'false');
});

test('左下角自由拉伸边界、取消回滚、方向键微调和旧布局迁移', async () => {
  const h=dock({get:async()=>({'pcg.panelLayout.v1':{zoom:0.8,anchor:{right:0.8,top:0.05}}})});
  await new Promise(done=>setImmediate(done));h.launcher.onclick();
  assert.equal(h.panel.style.width,'448px');assert.equal(h.panel.style.height,'688px');
  const p={button:0,pointerId:2,clientX:100,clientY:700};const r=h.panel.getBoundingClientRect();
  h.scale.onpointerdown(p);h.scale.onpointermove({...p,clientX:-5000,clientY:5000});
  const big=h.panel.getBoundingClientRect();
  assert.equal(big.left,12);assert.ok(big.top+big.height<=888);assert.equal(big.left+big.width,r.left+r.width);
  h.scale.onpointercancel(p);assert.deepEqual(h.panel.getBoundingClientRect(),r);
  h.scale.onpointerdown(p);h.scale.onpointermove({...p,clientX:5000,clientY:-5000});h.scale.onpointerup(p);
  assert.equal(h.panel.style.width,'320px');assert.equal(h.panel.style.height,'280px');
  assert.equal(h.panel.dataset.roadPanelsInline,'true');
  const key=k=>({key:k,preventDefault(){},stopPropagation(){}});
  h.scale.onkeydown(key('ArrowLeft'));assert.equal(h.panel.style.width,'332px');assert.equal(h.panel.style.height,'280px');
  h.scale.onkeydown(key('ArrowDown'));assert.equal(h.panel.style.width,'332px');assert.equal(h.panel.style.height,'292px');
  h.scale.onkeydown(key('Home'));assert.equal(h.panel.style.width,'');assert.equal(h.panel.style.height,'');
});

test('移动路闪回顶部只滚动面板正文，不改变展开、锁定或存储', () => {
  const h = dock(); h.shell.toggle(true);
  h.body.scrollTop = 750;
  h.roadTop.onclick();
  assert.equal(h.body.scrollTop, 0);
  assert.equal(h.panel.hidden, false);
  assert.equal(h.shell.locked, true);
  assert.deepEqual(h.writes, []);
});

test('实际空间不足才切换为单正文候选模式，拉高后自动恢复且无需修改窗口尺寸', () => {
  const c = load();
  let top = 510;
  const body = { clientHeight: 755, scrollTop: 0, getBoundingClientRect: () => ({ top: 100 }) };
  const road = { hidden: false };
  const list = { scrollTop: 110, getBoundingClientRect: () => ({ top }) };
  const doc = { getElementById: id => ({ 'pc-body': body, 'pc-road-panel': road, 'pc-list': list })[id] };
  const panel = { hidden: false, dataset: {}, style: { width: '560px', height: '850px' } };
  const measure = c.PCG_HUD_SHELL.bindCandidateSpace(doc,panel);
  measure(); assert.notEqual(panel.dataset.candidateInline, 'true');
  top = 655; measure(); assert.equal(panel.dataset.candidateInline, 'true');
  assert.equal(body.scrollTop, 110);
  list.scrollTop = 0;
  // 用户在正文滚动，列表的绝对位置变化而实际可用空间不变。
  body.scrollTop = 240; top -= 240; measure(); assert.equal(panel.dataset.candidateInline, 'true');
  body.clientHeight = 770; top = 425; measure(); assert.equal(panel.dataset.candidateInline, 'true');
  body.clientHeight = 850; measure(); assert.equal(panel.dataset.candidateInline, 'false');
  assert.equal(list.scrollTop, 240);
  assert.equal(body.scrollTop, 0);
  assert.deepEqual(panel.style, { width: '560px', height: '850px' });
});
