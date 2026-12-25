const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { load, save, freeze, root } = require('./helpers.cjs');

function harness({ capture = true, clock = false } = {}) {
  let now = Date.now();
  const Clock = clock ? class extends Date { static now() { return now; } } : Date;
  const listeners = new Map(), timers = [], frames = [], requests = [], replies = [], calls = [];
  let current = save({ adv: { chapter: 1, node: 8, runs: 2, unlocked: 2, nodes: [] } });
  const persisted = freeze(JSON.parse(JSON.stringify(current)));
  let modal = false, lost = false, enter = () => {
    current = { ...current, adv: { ...current.adv, chapter: 0, node: 0 } };
  };
  class Event { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } }
  const document = {
    hidden: false, currentScript: { src: 'https://pokecatch-online.app/bundle/app.123abc.js' },
    querySelector: () => modal ? {} : null,
    addEventListener(name, fn) { if (!listeners.has(name)) listeners.set(name, []); listeners.get(name).push(fn); },
    dispatchEvent(event) {
      if (event.type.includes('request')) requests.push(JSON.parse(event.detail));
      if (event.type.includes('reply')) replies.push(JSON.parse(event.detail));
      for (const fn of listeners.get(event.type) || []) fn(event);
      return true;
    }
  };
  const deny = () => { throw new Error('禁止回写存储、保存或请求网络'); };
  const native = { document, URL, Date: Clock, CustomEvent: Event, location: { origin: 'https://pokecatch-online.app' },
    addEventListener() {}, setTimeout: fn => timers.push(fn), localStorage: { setItem: deny, removeItem: deny },
    sessionStorage: { setItem: deny, removeItem: deny }, fetch: deny };
  native.window = native; native.top = native;
  vm.createContext(native);
  vm.runInContext(fs.readFileSync(path.join(root, 'navigation-main.js'), 'utf8'), native);
  const game = { get S() { return current; }, save: deny };
  const namespace = { Game: game, TabLock: { get lost() { return lost; } },
    STORY: { CHAPTERS: [{}, {}, {}], regionOf: () => ({ open: true }) },
    Screens: { adventure: {
      goChapter(ch) { calls.push(['go', ch]); enter(ch); },
      restartChapter(ch) { calls.push(['restart', ch]); enter(ch); }
    } }
  };
  if (capture) {
    native.namespaceFixture = namespace;
    vm.runInContext('new Proxy(Object.create(null), { get: (_, key) => namespaceFixture[key], set: () => true, has: () => true, deleteProperty: () => true })', native);
  }
  const isolated = load({ document, Date: Clock, CustomEvent: Event, requestAnimationFrame: fn => frames.push(fn) });
  isolated.PCG_SAVE.read = () => persisted;
  const bridge = isolated.PCG_NATIVE_NAVIGATION;
  return { native, isolated, bridge, document, frames, timers, calls, requests, replies, persisted, namespace,
    get: () => current, set: value => { current = value; }, advance: ms => { now += ms; }, modal: value => { modal = value; },
    lost: value => { lost = value; }, enter: fn => { enter = fn; } };
}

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
  const h = harness(), initial = h.bridge.read();
  const snapshots = h.requests.filter(r => r.command === 'snapshot').length;
  for (let i = 0; i < 20; i++) assert.equal(h.bridge.read(), initial);
  assert.equal(h.requests.filter(r => r.command === 'snapshot').length, snapshots);
  h.set({ ...h.get(), wildN: 101, adv: { ...h.get().adv, battle: { kind: 'wild', wk: 100 } } });
  assert.equal(h.bridge.read().wildN, 101);
  assert.equal(h.bridge.read().adv.battle.wk, 100);
  assert.equal(h.persisted.wildN, 100);
});

test('交接后快照暂缺不能降级旧存档误报回退；通道恢复后继续检查真实来源', () => {
  const h = harness(), ctx = h.isolated, dispatch = h.document.dispatchEvent.bind(h.document);
  let drop = false;
  const dropped = new Set();
  h.document.dispatchEvent = event => {
    if (event.type.includes('request')) {
      const request = JSON.parse(event.detail);
      if (drop && request.command === 'snapshot') dropped.add(request.id);
    }
    if (event.type.includes('reply') && dropped.has(JSON.parse(event.detail).id)) return true;
    return dispatch(event);
  };
  h.set({ ...h.get(), wildN: 280, adv: { ...h.get().adv, node: 1 } });
  const state = h.bridge.read(true), track = { K: 300, safe: true, deferred: true, paddingHandedOff: true,
    scope: ctx.PCG_BERRIES.scope(state), lastBase: 280, origin: ctx.PCG_TRACKING_CONTROLLER.anchor(state) };
  const runner = ctx.PCG_TRACKING_RUNNER.create({ getTrack: () => track, enabled: () => true,
    busy: () => false, lock() {} });
  drop = true;
  h.set({ ...h.get(), wildN: 281, adv: { ...h.get().adv, node: 2 } });
  runner.pulse();
  assert.equal(track.failure, undefined, '不能把旧落盘K当成真实回退而永久暂停');
  assert.equal(h.bridge.read(), null, '实时探针已推进，旧存档不能作为来源证据');
  assert.equal(track.lastBase, 280);
  const waiting = h.bridge.commit(0, () => true, () => ({}));
  assert.equal(waiting.clicked, false);
  assert.equal(waiting.unavailable, undefined, '已经使用实时来源时不降级旧保存按钮通道');
  drop = false;
  runner.pulse();
  assert.equal(track.lastBase, 281);
  assert.equal(track.origin.node, 2);
  h.set({ ...h.get(), wildN: 279 });
  runner.pulse();
  assert.match(track.failure, /回退/);
  assert.equal(h.calls.length, 0);
});

test('垫步已接通实时来源后短暂断流保持目标；来源恢复则继续，真实节点重置仍停', async () => {
  const h = harness(), ctx = h.isolated, dispatch = h.document.dispatchEvent.bind(h.document);
  h.set({ ...h.get(), adv: { ...h.get().adv, node: 0, nodes: [{ type: 'wild' }, { type: 'gym' }] } });
  const state = h.bridge.read(true), target = { K: 300, j: 6, entryK: 294, entries: [294, 295], safe: true,
    scope: ctx.PCG_BERRIES.scope(state), lastBase: state.wildN };
  const pad = ctx.PCG_TRACKING_PADDING.create({ getTrack: () => target, enabled: () => true,
    settings: () => ({ mode: 'income' }), busy: () => false, lock() {} });
  pad.pulse();
  h.document.dispatchEvent = event => event.type.includes('request') &&
    JSON.parse(event.detail).command === 'probe' ? true : dispatch(event);
  h.set({ ...h.get(), wildN: 101, adv: { ...h.get().adv, node: 1 } });
  pad.pulse(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(target.failure, undefined);
  assert.equal(target.lastBase, 100);
  assert.equal(h.calls.length, 0);
  h.document.dispatchEvent = dispatch;
  pad.pulse();
  assert.equal(target.lastBase, 101);
  assert.equal(target.origin.node, 1);
  h.set({ ...h.get(), adv: { ...h.get().adv, node: 0 } });
  pad.pulse();
  assert.match(target.failure, /节点重置/);
  assert.equal(h.calls.length, 0);
});

test('已接通的实时探针暂缺或失去活动权时等待，不回用旧存档或缓存', () => {
  for (const broken of ['probe', 'lost']) {
    const h = harness(), dispatch = h.document.dispatchEvent.bind(h.document);
    const before = h.bridge.read(true);
    if (broken === 'lost') h.lost(true);
    else h.document.dispatchEvent = event => event.type.includes('request') &&
      JSON.parse(event.detail).command === 'probe' ? true : dispatch(event);
    assert.equal(h.bridge.read(), null, broken);
    h.document.dispatchEvent = dispatch; h.lost(false);
    assert.equal(h.bridge.read().wildN, before.wildN);
  }
});

test('垫步路线投影只包含节点类型和特殊标记，不暴露真实节点引用或附带字段', () => {
  const h = harness();
  const node = { type: 'wild', phenom: 'rustle', enemies: [{ uid: 'private-enemy' }], token: 'node-private' };
  h.set({ ...h.get(), adv: { ...h.get().adv, nodes: [node] } });
  const projected = h.bridge.read(true).adv.nodes[0];
  assert.equal(projected.type, 'wild'); assert.equal(projected.phenom, true);
  assert.equal(projected.token, undefined); assert.equal(projected.enemies, undefined);
  projected.type = 'gym'; assert.equal(node.type, 'wild');
  assert.ok(h.replies.every(row => !JSON.stringify(row).includes('node-private')));
});

test('倍速和数字循环章只读投影，不携带队伍或循环对象内的私有信息', () => {
  const h = harness();
  h.set({ ...h.get(), team: ['private-team'], adv: { ...h.get().adv, speed: 3, loops: [1, 2, { token: 'private-loop' }] } });
  const s = h.bridge.read(true);
  assert.equal(s.adv.speed, 3); assert.deepEqual(Array.from(s.adv.loops), [1, 2]);
  s.adv.loops.push(0); assert.equal(h.get().adv.loops.length, 3);
  assert.ok(h.replies.every(row => !JSON.stringify(row).includes('private-')));
});

test('同步复核通过后只调用一次原生进章，目标同章使用重开入口', () => {
  for (const sameChapter of [false, true]) {
    const h = harness();
    if (sameChapter) h.set({ ...h.get(), adv: { ...h.get().adv, chapter: 0 } });
    const team = ['member'];
    h.set({ ...h.get(), team, teamSets: { on: 1, list: [team] }, token: 'secret', email: 'private', mons: [] });
    const result = h.bridge.commit(0, s => s.wildN === 100, s => ({ entryK: s.wildN }));
    assert.equal(result.ok, true);
    assert.deepEqual(h.calls, [[sameChapter ? 'restart' : 'go', 0]]);
    assert.equal(h.get().team, team);
    assert.equal(h.get().teamSets.on, 1);
    assert.ok(h.replies.every(row => !JSON.stringify(row).includes('secret') && !JSON.stringify(row).includes('private')));
  }
});

test('调用前战斗、后台、弹窗、解锁、标签锁或路线条件变化均拒绝', () => {
  const cases = [h => h.set({ ...h.get(), adv: { ...h.get().adv, battle: {} } }),
    h => { h.document.hidden = true; }, h => h.modal(true), h => h.lost(true),
    h => { h.namespace.STORY.regionOf = () => ({ open: false }); },
    h => { h.namespace.STORY.CHAPTERS[0].league = true; }];
  for (const change of cases) {
    const h = harness(); change(h);
    assert.equal(h.bridge.commit(0, () => true, () => true).clicked, false);
    assert.equal(h.calls.length, 0);
  }
  const h = harness();
  assert.equal(h.bridge.commit(0, () => {
    h.set({ ...h.get(), buffs: { shiny: { key: 'starf-berry', until: Date.now() + 60000 } } });
    return true;
  }, () => true).clicked, false);
  assert.equal(h.calls.length, 0);
});

test('提交请求重复、过期、账号或入口序号改变不能调用原生函数', () => {
  for (const scenario of ['重复', '过期', '账号', '入口']) {
    const h = harness();
    h.bridge.commit(0, () => true, () => true);
    const request = { ...h.requests.find(r => r.command === 'enter') };
    if (scenario === '过期') { request.action += 1; request.deadline = Date.now() - 1; }
    if (scenario === '账号') { request.action += 1; request.scope = 'other'; }
    if (scenario === '入口') { request.action += 1; request.entryK = 99; }
    h.document.dispatchEvent(new h.native.CustomEvent('pcg-native-navigation-request-v1', { detail: JSON.stringify(request) }));
    assert.equal(h.calls.length, 1);
  }
});

test('原生调用报错或落点错误不回退按钮再次进章，首格野怪按真实序号核验', () => {
  for (const scenario of ['报错', '错误落点', '普通首格', '训练家首格']) {
    const h = harness();
    h.enter(() => {
      if (scenario === '报错') throw new Error('模拟原生失败');
      h.set({ ...h.get(), wildN: 101, adv: { ...h.get().adv, chapter: 0,
        node: scenario === '错误落点' ? 3 : 0,
        battle: { kind: scenario === '训练家首格' ? 'trainer' : 'wild', wk: 100 } } });
    });
    const result = h.bridge.commit(0, () => true, (s, wk) => ({ entryK: wk ?? s.wildN }));
    assert.equal(result.clicked, true);
    assert.equal(result.ok, scenario === '普通首格');
    assert.equal(h.calls.length, 1);
  }
});

test('未识别原生接口时无副作用回退现有存档与按钮准备流程', async () => {
  const h = harness({ capture: false });
  assert.equal(h.bridge.available(), false);
  assert.equal(h.bridge.read(), h.persisted);
  assert.equal(h.bridge.commit(0, () => true, () => true).unavailable, true);
  assert.equal(h.calls.length, 0);
});

test('追踪器使用实时序号与逐帧观察完成进章，存档未更新也不漏掉合法窗口', async () => {
  const h = harness();
  h.set({ ...h.get(), wildN: 98 });
  const s = h.bridge.read();
  const track = { id: 25, K: 110, chId: 0, tier: 0, lastBase: 98, entryK: 100,
    entries: [100, 101], probability: 1, safe: true, scope: h.isolated.PCG_BERRIES.scope(s) };
  h.isolated.PCG_TRACKING.evaluate = (t, state, base) => ({ state: t.entries.includes(base) ? 'ready' : 'pending' });
  h.isolated.PCG_TRACKING.landing = (t, state, base) => ({ entryK: base, j: t.K - base });
  const runner = h.isolated.PCG_TRACKING_RUNNER.create({ getTrack: () => track, enabled: () => true, busy: () => false, lock() {} });
  runner.pulse();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.calls.length, 0);
  assert.equal(h.frames.length, 1);
  h.set({ ...h.get(), wildN: 100, adv: { ...h.get().adv, battle: { kind: 'wild', wk: 99 } } });
  h.frames.shift()();
  assert.equal(h.calls.length, 0);
  h.set({ ...h.get(), adv: { ...h.get().adv, battle: null } });
  h.frames.shift()();
  assert.equal(h.calls.length, 1);
  assert.equal(track.restarted, true);
  assert.equal(track.entryK, 100);
  assert.equal(h.persisted.wildN, 100);
});

test('原生逐帧回调遇停止、换目标、后台、换号、果子互斥或越过窗口不进章', async () => {
  for (const scene of ['停止', '改选', '后台', '换号', '续果', '越窗']) {
    const h = harness();
    h.set({ ...h.get(), wildN: 98 });
    let enabled = true, busy = false;
    let track = { id: 25, K: 110, chId: 0, tier: 0, lastBase: 98, entryK: 100,
      entries: [100, 101], probability: 1, safe: true, scope: h.isolated.PCG_BERRIES.scope(h.bridge.read()) };
    h.isolated.PCG_TRACKING.evaluate = () => ({ state: 'ready' });
    h.isolated.PCG_TRACKING.landing = (t, s, base) => ({ entryK: base });
    const runner = h.isolated.PCG_TRACKING_RUNNER.create({ getTrack: () => track,
      enabled: () => enabled, busy: () => busy, lock() {} });
    runner.pulse(); await new Promise(resolve => setImmediate(resolve));
    h.set({ ...h.get(), wildN: 100 });
    if (scene === '停止') { enabled = false; runner.cancel(); }
    if (scene === '改选') { track = { ...track }; runner.cancel(); }
    if (scene === '后台') h.document.hidden = true;
    if (scene === '换号') h.set({ ...h.get(), trainer: { since: 2, id: 88 } });
    if (scene === '续果') busy = true;
    if (scene === '越窗') h.set({ ...h.get(), wildN: 102 });
    h.frames.shift()();
    assert.equal(h.calls.length, 0, scene);
  }
});

test('原生进章仅阻塞可见模态框，隐藏的第三方对话框与非模态 dialog 不误拦截', () => {
  for (const scene of ['hidden', 'display-none', 'offscreen', 'zero-size', 'nonmodal', 'visible']) {
    const h = harness();
    const element = { hidden: scene === 'hidden',
      getClientRects: () => scene === 'display-none' ? [] : [{}],
      getBoundingClientRect: () => ({ left: scene === 'offscreen' ? -100 : 0,
        top: 0, right: scene === 'offscreen' ? -50 : 100, bottom: 100, width: scene === 'zero-size' ? 0 : 100, height: 100 }) };
    h.native.innerWidth = 1280; h.native.innerHeight = 800;
    h.native.getComputedStyle = () => ({ display: scene === 'display-none' ? 'none' : 'block', visibility: 'visible', opacity: '1' });
    h.document.querySelector = () => element;
    h.document.querySelectorAll = selector => scene === 'nonmodal' && !selector.includes('dialog[open]') ? [] : [element];
    const result = h.bridge.commit(0, () => true, () => ({ entryK: 100 }));
    assert.equal(result.clicked, scene !== 'visible', scene);
    assert.equal(h.calls.length, scene === 'visible' ? 0 : 1, scene);
  }
});

test('双世界快照通道故障回退真实地图适配层，进章回复丢失则停止且不补点', async () => {
  for (const broken of ['snapshot', 'enter']) {
    const h = harness(), dispatch = h.document.dispatchEvent.bind(h.document), dropped = new Set();
    let clicks = 0;
    h.isolated.PCG_SAVE.read = h.get;
    h.document.dispatchEvent = event => {
      if (event.type.includes('request')) {
        const request = JSON.parse(event.detail);
        if (request.command === broken) dropped.add(request.id);
      }
      if (event.type.includes('reply') && dropped.has(JSON.parse(event.detail).id)) return true;
      return dispatch(event);
    };
    const button = { click() { clicks++; h.set({ ...h.get(), adv: { ...h.get().adv, chapter: 0, node: 0 } }); } };
    const row = { classList: { contains: value => value === 'sel' } };
    h.document.querySelectorAll = () => [];
    h.document.querySelector = selector => selector === '#screen-map.active' ? {} :
      selector.includes('.mp-row') ? row : selector.includes('.mp-go') ? button : null;
    const track = { id: 25, K: 110, chId: 0, tier: 0, lastBase: 100, entryK: 100,
      entries: [100, 101], probability: 1, safe: true, scope: h.isolated.PCG_BERRIES.scope(h.get()) };
    h.isolated.PCG_TRACKING.evaluate = () => ({ state: 'ready' });
    h.isolated.PCG_TRACKING.landing = (target, s, base) => ({ entryK: base });
    const runner = h.isolated.PCG_TRACKING_RUNNER.create({ getTrack: () => track,
      enabled: () => true, busy: () => false, lock() {} });
    runner.pulse(); await new Promise(resolve => setImmediate(resolve));
    runner.pulse(); await new Promise(resolve => setImmediate(resolve));
    runner.pulse();
    assert.equal(clicks, broken === 'snapshot' ? 1 : 0, broken);
    assert.equal(h.calls.length, broken === 'enter' ? 1 : 0, broken);
    assert.equal(!!track.restarted, broken === 'snapshot', broken);
    if (broken === 'enter') assert.match(track.failure, /落点未通过/);
  }
});

test('助战只读已加载且已接受好友的出借字段，不调用会更新存档的 offers', () => {
  const h = harness(), save = h.get();
  const friend = { uid: 'friend', name: '隐私字段', status: 'accepted', lend: [{ u: 'a', id: 409, level: 100, rank: 5, secret: '隐私字段' }] };
  h.namespace.Cloud = { user: {}, friends: { loaded: true, list: [friend, { ...friend, status: 'pending' }] } };
  h.namespace.FriendLend = { offers() { throw Error('不能触发真实存档修改'); } };
  const list = h.bridge.friendOffers(save);
  assert.equal(list.length, 1);
  assert.equal(list[0].uid, 'f:friend:a');
  assert.equal(JSON.stringify(list).includes('隐私字段'), false);
  assert.equal(h.bridge.friendOffers({ ...save, trainer: { id: 999, since: 11 } }), null);
  h.namespace.Cloud.friends.loaded = false;
  assert.equal(h.bridge.friendOffers(save), null);
});

test('实时战斗仅携带投球必要敌方字段，捕获证明按账号物种K核对且不读旧落盘', () => {
  const h = harness();
  h.set({ ...h.get(), wildN: 124123, mons: [{ uid: 'live-caught', id: 636, shiny: true, wk: 124122, secret: '不应返回' }],
    adv: { ...h.get().adv, battle: { kind: 'wild', wk: 124122, rate: 3, enemies: [{ id: 636, wk: 124122, shiny: true, hp: 321, uid: 'enemy-secret' }] } } });
  const live = h.bridge.read(true);
  assert.equal(live.adv.battle.enemies[0].id, 636);
  assert.equal(live.adv.battle.rate, 3);
  assert.equal(live.adv.battle.enemies[0].uid, undefined);
  assert.equal(live.adv.battle.enemies[0].hp, undefined);
  const t = { id: 636, K: 124122, scope: h.isolated.PCG_BERRIES.scope(live) };
  const proof = h.bridge.evidence(t);
  assert.ok(proof, JSON.stringify(h.replies.slice(-3))); assert.equal(proof.caught[0].uid, 'live-caught'); assert.equal(proof.caught[0].secret, undefined);
  assert.equal(h.bridge.evidence({ ...t, scope: 'other' }), null);
  assert.equal(h.bridge.evidence({ ...t, K: 124121 }).caught.length, 0);
  assert.equal(h.bridge.evidence({ ...t, id: 637 }).caught.length, 0);
  assert.equal(h.get().mons.length, 1);
});

test('真实导航桥即使K未变也按秒重新读取手动果效、堆叠和到期，不被旧落盘数据覆盖', () => {
  const h = harness({ clock: true }), c = h.isolated;
  const odds = () => c.PCG_ACTUAL_ODDS.create(h.bridge.read()).at(1).shinyMult;
  assert.equal(odds(), 1);
  const first = c.Date.now() + 3600000;
  h.set({ ...h.get(), buffs: { shiny: { key: 'starf-berry', until: first } } });
  h.advance(1001); assert.equal(odds(), 2);
  assert.equal(h.bridge.read().wildN, 100); assert.deepEqual(h.persisted.buffs, {});
  h.set({ ...h.get(), buffs: { shiny: { key: 'starf-berry', until: first + 3600000 } } });
  h.advance(1001); assert.equal(odds(), 2);
  assert.equal(h.bridge.read().buffs.shiny.until, first + 3600000);
  h.advance(7200001); assert.equal(odds(), 1);
  assert.equal(h.bridge.read().wildN, 100); assert.deepEqual(h.calls, []);
});

test('每日待办独立桥仅投影已加载的白名单统计，不触发原生迁移、网络或动作', () => {
  const h = harness({ clock: true }), now = Date.now();
  const ctx = h.isolated;
  vm.runInContext(fs.readFileSync(path.join(root, 'today-tasks.js'), 'utf8'), ctx);
  const day = ctx.PCG_TODAY_TASKS.dayKey(now);
  const never = () => { throw Error('禁止调用会初始化原生存档或联网的方法'); };
  Object.assign(h.namespace.Game, { time: () => now, regionDone: () => true, tierIndex: () => 1 });
  h.namespace.Clock = { sure: true };
  h.namespace.CONFIG = { CANDY_RUN: { UNLOCK: 'Maître Hoenn', MORE: ['kalos'] }, BLOC_BOSS: { MORE: ['kalos'] },
    UNDERGROUND: { OPEN_BADGE: 'Forêt', PER_DAY: 8, PER_BOUGHT: [1, 1, 0], SLOT_BUY: [150, 500, 1000] },
    RAID: { UNLOCK: 'Maître' }, WORLD_TRADE: { ON: true } };
  h.namespace.STORY.REGIONS = [{ key: 'kanto', open: true, dex: [1, 151] }];
  h.namespace.CandyRun = { state: never, today: never }; h.namespace.BlocBoss = { state: never, loadDay: never };
  h.namespace.Underground = { today: never, left: never }; h.namespace.Raids = { sync: never, drawn: never, get state() { return never(); } };
  h.namespace.WorldTrade = { day: never }; h.namespace.Cloud = { raids: { days: never } };
  h.namespace.DayFile = { get: never, file: { v: 1, day, seed: 'secret-seed',
    candy: { day, type: 'normal' }, bloc: { day, boss: 143, taste: 'atk' },
    raids: { drawFrom: day, days: { [day]: { kanto: 1 } }, seed: 'secret-seed' } } };
  h.set(freeze({ ...h.get(), adv: { ...h.get().adv, badges: ['Maître Hoenn', 'Maître', 'Forêt', 'Maître Johto'],
    event: { raid: true, reg: 'kanto', date: day, id: 1, secret: 'private-event' } },
    stats: { shinyMet: 10, shinyGot: 9, unrelated: 'private-stat' }, dayDraw: { day, reg: 'kanto', seed: 'private-draw' },
    candy: { played: day, runs: 1, run: { day, floor: 5, mons: [{ uid: 'private-candy' }] } },
    bloc: { played: day, runs: 1 }, under: { day, extra: 2, sent: 5, slots: [{ start: now - 1000, end: now + 1000, mons: ['private-team'] }] },
    raids: { done: {}, doneBoss: {}, team: ['private-team'] },
    worldReset1912: 1, worldDay: { d: day, ns: [1, 0, 0] },
    worldOuts: [{ mon: { id: 4, uid: 'private-mono', shiny: true }, secret: 'private-trade' }] }));
  const before = JSON.stringify(h.get());
  const state = h.bridge.dailyStatus();
  const result = ctx.PCG_TODAY_TASKS.compute(state, Date.now());
  assert.equal(state.gameTime, now); assert.equal(state.clockSure, true);
  assert.equal(state.stats.shinyMet, 10); assert.equal(state.stats.shinyGot, 9);
  assert.deepEqual(Array.from(state.trade.caps), [3, 2, 1]);
  assert.equal(result.tasks.find(t => t.id === 'trade').breakdown[1].reserved, 1);
  assert.equal(result.tasks.find(t => t.id === 'candy').state, 'in-progress');
  assert.equal(result.tasks.find(t => t.id === 'raid').state, 'in-progress');
  assert.ok(!JSON.stringify(state).includes('private-')); assert.ok(!JSON.stringify(state).includes('secret-seed'));
  assert.equal(JSON.stringify(h.get()), before); assert.deepEqual(h.calls, []);
  assert.deepEqual(h.requests.map(r => r.command), ['dailyStatus']);
  h.lost(true);
  const lost = h.bridge.dailyStatus();
  assert.equal(lost.scope, state.scope); assert.equal(lost.lost, true); assert.equal(lost.stats, null);
  assert.equal(lost.candy, undefined);
  assert.equal(ctx.PCG_TODAY_TASKS.compute(lost).tasks[0].state, 'unknown');
  h.lost(false);
  const dispatch = h.document.dispatchEvent.bind(h.document);
  h.document.dispatchEvent = event => event.type.includes('request') ? true : dispatch(event);
  assert.equal(h.bridge.dailyStatus(), null, '断流不可回退旧存档');
  assert.equal(ctx.PCG_TODAY_TASKS.read().tasks[0].state, 'unknown');
});

test('每日桥只投影当前原生 trainer.sprite 安全名，不访问外部账号或触发头像动作', () => {
  const h = harness({ clock: true });
  h.namespace.Game.time = () => Date.now();
  h.namespace.Clock = { sure: false };
  h.namespace.Cloud = { profile() { throw Error('不可读取外部账号头像'); } };
  h.namespace.TrainerCard = { refreshTrigger() { throw Error('不可触发原生头像动作'); } };
  for (const sprite of ['red', 'rocketgrunt-hgss', 'custom_12', '../no', 'https://outside', null, undefined]) {
    const trainer = { ...h.get().trainer, sprite, privateAvatar: 'secret-value' };
    h.set(freeze({ ...h.get(), trainer }));
    const result = h.bridge.dailyStatus();
    const valid = typeof sprite === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(sprite);
    assert.equal(result.avatarSprite, valid ? sprite : null);
    assert.equal(result.clockSure, false);
    assert.doesNotMatch(JSON.stringify(result), /secret-value/);
    assert.deepEqual(h.calls, []);
  }
  h.lost(true);
  assert.equal(h.bridge.dailyStatus().avatarSprite, null);
});

function nurseryHarness(){
  const h=harness({clock:true}),n=h.native,doc=h.document,g=h.namespace.Game;
  const mon=(uid,id,level=20)=>({uid,id,level,candy:99999,token:'private-mon-token'}),x=mon('x',25,80),z=mon('z',1,10),y=mon('y',4,10),t=mon('t',6,30);
  h.set({...h.get(),team:['t'],mons:[y,t],pension:{mons:[{mon:x,candy:60000},{mon:z,candy:0}],open:{slots:4,eggs:2},
    egg:7200000,eggGoal:14400000,tick:600000,eggs:[{uid:'egg',laidAt:0,hatchAt:600000,id:25,shiny:true,seed:'private-egg-seed'}]},stats:{hatched:3}});
  const element=(dataset,classes=[])=>{const el={dataset,isConnected:true,hidden:false,disabled:false,classList:{contains:k=>classes.includes(k)},closest:()=>null,hasAttribute:()=>false,matches:()=>false,getClientRects:()=>[{}],getBoundingClientRect:()=>({left:5,top:5,right:35,bottom:35,width:30,height:30}),contains:v=>v===el};return el;};
  let pick=null,modal=false,screenActive=true,resident=true,egg=false,overlap=false,full=false;
  const pc=[element({uid:'y'}),element({uid:'t'})],res=[element({uid:'x'}),element({uid:'z'})],eggs=[element({egg:'egg'})],container=element({});
  const choose=a=>{pick=a[0]||null;return a;};
  // All elements are placed at distinct visual coordinates; elementFromPoint uses those coordinates.
  const all=[...pc,...res,...eggs,container];all.forEach((el,i)=>{el.getBoundingClientRect=()=>({left:i*40+5,top:5,right:i*40+35,bottom:35,width:30,height:30});});
  doc.elementFromPoint=(x,y)=>overlap?{}:all.find(el=>{const r=el.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;})||pick;
  const screen={querySelectorAll(sel){if(sel.includes('pen-grid'))return choose(pc);if(sel.includes('pen-res'))return choose(res);return choose(eggs);},
    querySelector(sel){if(sel.includes('picked'))return null;if(sel.includes('"res"'))return resident?container:null;if(sel.includes('"egg"'))return egg?container:null;return container;}};
  doc.querySelector=sel=>sel==='#screen-pension.active'?(screenActive?screen:null):null;
  doc.querySelectorAll=()=>modal?[element({})]:[];
  doc.hasFocus=()=>true;n.innerWidth=1000;n.innerHeight=700;n.navigator={onLine:true};
  h.namespace.Clock={sure:true};h.namespace.CONFIG={MAX_LEVEL:100,PENSION:{SLOTS:4,INCUBATOR:4,CANDY_MIN:5,EGG_MIN:240,HATCH_MIN:240}};
  h.namespace.FORMS={single:()=>null};g.DITTO=132;g.time=()=>600001;
  g.pensionUnlocked=()=>true;g.storageFull=()=>full;h.namespace.App={refresh(){}};
  g.fromPension=uid=>{h.calls.push(['remove',uid]);const s=h.get(),entry=s.pension.mons.find(m=>m.mon.uid===uid);
    h.set({...s,mons:[...s.mons,entry.mon],pension:{...s.pension,mons:s.pension.mons.filter(m=>m.mon.uid!==uid)}});return {mon:entry.mon};};
  return {...h,pc,res,eggs,setScreen:v=>screenActive=v,setResident:v=>resident=v,setEgg:v=>egg=v,setModal:v=>modal=v,setOverlap:v=>overlap=v,setFull:v=>full=v};
}

test('培育原生只读投影不含蛋种、异色蛋、随机字段、队伍私密成员或无关PC数据',()=>{
 const h=nurseryHarness(),s=h.bridge.nurseryStatus();
 assert.equal(s.complete,true);assert.equal(s.slots,4);assert.equal(s.incubator,2);assert.equal(s.residents[0].candyMs,60000);
 assert.deepEqual(Object.keys(s.eggs[0]).sort(),['hatchAt','laidAt','uid']);
 const cycle=h.bridge.nurseryCycle(['y']);
 assert.equal(cycle.snapshotComplete,true);assert.deepEqual(Array.from(cycle.candidates,m=>m.uid),['y']);assert.equal(cycle.residents[0].uid,'x');
 assert.equal(cycle.eggs[0].ready,true);assert.deepEqual(Object.keys(cycle.eggs[0]).sort(),['ready','uid']);
 assert.ok(h.replies.every(row=>!JSON.stringify(row).includes('private-')));
 h.setScreen(false);assert.equal(h.bridge.nurseryCycle(['y']).snapshotComplete,false);
 assert.equal(h.bridge.nurseryStatus().complete,true,'监测和自动执行权限分开');
 h.lost(true);assert.equal(h.bridge.nurseryStatus().complete,false);
 assert.equal(h.calls.length,0);
});

test('培育原生取回仅一次、精确白名单、原等级/居民列表复核，真实原生返回才算确认',()=>{
 const h=nurseryHarness(),s=h.bridge.nurseryCycle(['x']),a=h.bridge.nurseryArm(s.scope,[{uid:'x',target:70}],false);
 assert.equal(a.ok,true);
 const intent={scope:s.scope,uid:'x',residentUids:s.residents.map(m=>m.uid)};
 const r=h.bridge.nurseryReturn(intent,70,a.grant);
 assert.equal(r.called,true);assert.equal(r.ok,true);assert.equal(r.uid,'x');
 assert.deepEqual(h.calls,[['remove','x']]);assert.deepEqual(h.get().pension.mons.map(x=>x.mon.uid),['z']);
 const replay=h.requests.find(req=>req.command==='nurseryReturn');
 h.document.dispatchEvent(new h.native.CustomEvent('pcg-native-navigation-request-v1',{detail:JSON.stringify(replay)}));
 assert.equal(h.calls.length,1);
 assert.equal(h.bridge.nurseryReturn(intent,70,a.grant).called,false);
 assert.equal(h.calls.length,1);
});

test('培育原生取回拒绝后台、换号、落单、数据或者目标变化、过期、遮挡、PC满及繁育组合',()=>{
 const changes=[
  (h)=>{h.document.hidden=true;},
  (h)=>{h.document.hasFocus=()=>false;},
  (h)=>{h.native.navigator.onLine=false;},
  (h)=>h.lost(true),(h)=>h.setModal(true),(h)=>h.setScreen(false),(h)=>h.setResident(false),
  (h)=>h.setOverlap(true),(h)=>h.setFull(true),(h)=>h.advance(8*3600000+1),
  (h)=>h.set({...h.get(),trainer:{...h.get().trainer,id:99}}),
  (h)=>h.set({...h.get(),adv:{...h.get().adv,battle:{}}}),
  (h)=>{h.namespace.Clock.sure=false;},
  (h)=>h.set({...h.get(),pension:{...h.get().pension,mons:h.get().pension.mons.map(x=>({...x,mon:{...x.mon,level:1}}))}}),
  (h)=>h.set({...h.get(),pension:{...h.get().pension,mons:h.get().pension.mons.map((x,i)=>i===1?({...x,mon:{...x.mon,id:132}}):x)}})
 ];
 for(const change of changes){
   const h=nurseryHarness(),s=h.bridge.nurseryCycle(['x']),grant=h.bridge.nurseryArm(s.scope,[{uid:'x',target:70}],false);
   assert.equal(grant.ok,true);change(h);
   assert.equal(h.bridge.nurseryReturn({scope:s.scope,uid:'x',residentUids:s.residents.map(m=>m.uid)},70,grant.grant).called,false);
   assert.equal(h.calls.length,0);
 }
 for(const mode of ['wrong-uid','wrong-target','wrong-proof','disarm']){
   const h=nurseryHarness(),s=h.bridge.nurseryCycle(['x']),a=h.bridge.nurseryArm(s.scope,[{uid:'x',target:70}],false);
   if(mode==='disarm')h.bridge.nurseryDisarm(a.grant);
   const i={scope:s.scope,uid:mode==='wrong-uid'?'z':'x',residentUids:mode==='wrong-proof'?['x']:['x','z']};
   assert.equal(h.bridge.nurseryReturn(i,mode==='wrong-target'?1:70,a.grant).called,false);
   assert.equal(h.calls.length,0);
 }
});


function dexMonHarness(){
 const h=harness({clock:true}),g=h.namespace.Game;let screen='adventure';
 h.document.hasFocus=()=>true;h.native.navigator={onLine:true};
 const mon={uid:'pc-y',id:366,shiny:true,level:30};
 h.set({...h.get(),mons:[mon],team:[]});
 g.getMon=uid=>h.get().mons.find(m=>m.uid===uid);
 h.namespace.App={get current(){return screen;},show(name){h.calls.push(['show',name]);screen=name;}};
 h.namespace.UI={monDetail(uid){h.calls.push(['detail',uid]);}};
 return {h,mon,target:()=>({scope:h.isolated.PCG_BERRIES.scope(h.bridge.read(true)),uid:'pc-y',id:366,shiny:true})};
}
test('去进化只打开原生队伍电脑和精确异色前置个体详情，不执行进化或修改存档',()=>{
 const {h,target}=dexMonHarness(),before=JSON.stringify(h.get());
 const r=h.bridge.openDexMon(target());assert.equal(r.ok,true);
 assert.deepEqual(h.calls,[['show','team'],['detail','pc-y']]);assert.equal(JSON.stringify(h.get()),before);
 const replay=h.requests.find(q=>q.command==='openDexMon');
 h.document.dispatchEvent(new h.native.CustomEvent('pcg-native-navigation-request-v1',{detail:JSON.stringify(replay)}));assert.equal(h.calls.length,2);
});
test('去进化拒绝账号切换、个体状态变化、非前台、原生弹窗及离队个体',()=>{
 for(const mutate of [
   (h,t)=>{t.shiny=false;},(h,t)=>{t.id=367;},(h,t)=>{t.uid='unknown';},(h,t)=>{t.scope='other';},
   (h,t)=>h.lost(true),(h,t)=>h.modal(true),(h,t)=>{h.document.hidden=true;},
   (h,t)=>h.set({...h.get(),under:{slots:[{mons:[{uid:'pc-y'}]}]}}),
   (h,t)=>h.set({...h.get(),mons:[{...h.get().mons[0],lent:true}]})
 ]){
  const {h,target}=dexMonHarness(),t=target();mutate(h,t);
  assert.equal(h.bridge.openDexMon(t).ok,false);assert.deepEqual(h.calls,[]);
 }
});

function advancedEggHarness({resolved=false,shiny=true,duplicate=false}={}){
 const h=nurseryHarness(),g=h.namespace.Game,egg=h.get().pension.eggs[0],raw={...egg,k:17,reg:'kanto'};
 delete raw.shiny;if(resolved)raw.so=shiny?1:0;
 h.set({...h.get(),pension:{...h.get().pension,eggs:[raw,{uid:'future',id:4,laidAt:0,hatchAt:999999,k:987,seed:'private-future'}]}});
 h.setEgg(true);h.namespace.Cloud={eggServer:true};h.namespace.FORMS={...h.namespace.FORMS,LIST:[],hatchForm:x=>x,femaleHere:x=>x,regionOf:()=>null};
 h.namespace.SPECIALS={noShiny:()=>false};g.DEX={25:{},4:{}};g.homeHere=()=> 'kanto';g.homeKey=x=>x;
 let dup=duplicate,serverOk=true,rolls=0,queries=0;
 g.isDup=(m,region)=>{queries++;assert.equal(m.id,25);assert.equal(m.shiny,true);assert.equal(region,'kanto');return dup;};
 g.eggRate=()=>.5;g.fixedRoll=()=>{rolls++;throw Error('禁止未得到服务器实际结果的预测');};
 g.openEgg=async uid=>{
   h.calls.push(['resolve',uid]);assert.equal(uid,'egg');
   if(!serverOk)return {ok:false,wait:'net'};
   const s=h.get();h.set({...s,pension:{...s.pension,eggs:s.pension.eggs.map(e=>e.uid===uid?{...e,so:shiny?1:0}:e)}});return {ok:true};
 };
 g.hatchEgg=uid=>{
   h.calls.push(['collect',uid]);const s=h.get(),mon={uid,id:25,level:5,shiny};
   h.set({...s,mons:[...s.mons,mon],pension:{...s.pension,eggs:s.pension.eggs.filter(e=>e.uid!==uid)},stats:{...s.stats,hatched:s.stats.hatched+1}});
   return {mon,isNew:true};
 };
 const intent=(s,kind,uid='egg')=>({kind,scope:s.scope,uid,residentUids:Array.from(s.residents,m=>m.uid),eggUids:Array.from(s.eggs,e=>e.uid),hatched:s.hatched});
 return {...h,intent,rolls:()=>rolls,queries:()=>queries,setDup:v=>dup=v,setServer:v=>serverOk=v};
}

test('服务器实际结果确认与孵化分开，只处理已经就绪的同一 UID，绝不读取未来蛋随机值',async()=>{
 const h=advancedEggHarness(),s=h.bridge.nurseryCycle([],true);
 assert.equal(s.snapshotComplete,true);assert.equal(s.eggCap,2);assert.equal(s.eggs[0].disposition,'resolve');assert.equal(s.eggs[1].ready,false);
 assert.deepEqual(Object.keys(s.eggs[1]).sort(),['ready','uid']);
 assert.equal(h.rolls(),0);assert.equal(h.queries(),0);
 const grant=h.bridge.nurseryArm(s.scope,[],true,[],'auto');
 assert.equal(h.bridge.nurseryEggAction(h.intent(s,'collect'),grant.grant).called,false);
 const request=h.bridge.nurseryEggAction(h.intent(s,'resolve'),grant.grant);
 assert.equal(request.called,true);assert.equal(request.ok,true);
 await new Promise(r=>setImmediate(r));
 assert.equal(h.get().stats.hatched,3);assert.ok(h.get().pension.eggs.some(e=>e.uid==='egg'));
 const next=h.bridge.nurseryCycle([],true);
 assert.equal(next.eggs[0].disposition,'collect');assert.equal(h.rolls(),0);assert.ok(h.queries()>0);
 assert.equal(h.bridge.nurseryEggAction(h.intent(next,'collect'),grant.grant).ok,true);
 assert.equal(h.get().stats.hatched,4);assert.equal(h.get().pension.eggs[0].uid,'future');
 assert.deepEqual(h.calls,[['resolve','egg'],['collect','egg']]);assert.equal(h.rolls(),0);
 assert.ok(h.replies.every(row=>!JSON.stringify(row).includes('private-future')));
 assert.equal(h.bridge.nurseryDismiss(h.intent(next,'collect'),grant.grant).ok,false,'没有本次结果卡绝不点击任何弹窗');
});

test('原生家族判重为已满异色时跳过；普通重复可正常收蛋；临界重复变化复核拒绝',()=>{
 const dup=advancedEggHarness({resolved:true,shiny:true,duplicate:true}),s=dup.bridge.nurseryCycle([],true),grant=dup.bridge.nurseryArm(s.scope,[],true,[],'auto');
 assert.equal(s.eggs[0].disposition,'skip');assert.equal(dup.bridge.nurseryEggAction(dup.intent(s,'collect'),grant.grant).called,false);assert.deepEqual(dup.calls,[]);
 const safe=advancedEggHarness({resolved:true,shiny:true,duplicate:false}),a=safe.bridge.nurseryCycle([],true),g=safe.bridge.nurseryArm(a.scope,[],true);
 assert.equal(a.eggs[0].disposition,'collect');safe.setDup(true);
 assert.equal(safe.bridge.nurseryEggAction(safe.intent(a,'collect'),g.grant).called,false);assert.deepEqual(safe.calls,[]);
 const plain=advancedEggHarness({resolved:true,shiny:false,duplicate:true}),b=plain.bridge.nurseryCycle([],true),p=plain.bridge.nurseryArm(b.scope,[],true);
 assert.equal(b.eggs[0].disposition,'collect');assert.equal(plain.queries(),0);assert.equal(plain.bridge.nurseryEggAction(plain.intent(b,'collect'),p.grant).ok,true);
});

test('服务器确认网络不明确、未就绪、状态变化或收取授权未开启均不能重复操作',async()=>{
 const h=advancedEggHarness(),s=h.bridge.nurseryCycle([],true),g=h.bridge.nurseryArm(s.scope,[],true);
 assert.equal(h.bridge.nurseryEggAction(h.intent(s,'resolve','future'),g.grant).called,false);
 h.setServer(false);assert.equal(h.bridge.nurseryEggAction(h.intent(s,'resolve'),g.grant).ok,true);await new Promise(r=>setImmediate(r));
 const after=h.bridge.nurseryCycle([],true);assert.equal(after.eggs[0].disposition,'unknown');
 assert.equal(h.bridge.nurseryEggAction(h.intent(after,'resolve'),g.grant).called,false);assert.deepEqual(h.calls,[['resolve','egg']]);
 const no=advancedEggHarness({resolved:true,shiny:false}),a=no.bridge.nurseryCycle([],true),ng=no.bridge.nurseryArm(a.scope,[],false);
 assert.equal(no.bridge.nurseryEggAction(no.intent(a,'collect'),ng.grant).called,false);assert.deepEqual(no.calls,[]);
 const blocked=advancedEggHarness({resolved:true,shiny:false}),b=blocked.bridge.nurseryCycle([],true),bg=blocked.bridge.nurseryArm(b.scope,[],true);
 blocked.setModal(true);assert.equal(blocked.bridge.nurseryEggAction(blocked.intent(b,'collect'),bg.grant).called,false);
});

test('自动双队原生取回只允许已授权成员，孵化器状态与下一训练成员变化立即拒绝',()=>{
 function breed(){
   const h=nurseryHarness(),s=h.get();h.set({...s,pension:{...s.pension,open:{slots:4,eggs:1},mons:s.pension.mons.map((r,i)=>i===0?{...r,mon:{...r.mon,id:132}}:r)}});
   h.namespace.Game.canLay=m=>m.id!==132;
   const snapshot=h.bridge.nurseryCycle(['x','z','y']),grant=h.bridge.nurseryArm(snapshot.scope,[{uid:'y',target:90}],false,[{uid:'x'},{uid:'z'}],'auto');
   const intent={scope:snapshot.scope,uid:'x',mode:'train',reason:'switch',replacement:'y',residentUids:Array.from(snapshot.residents,m=>m.uid),eggUids:Array.from(snapshot.eggs,e=>e.uid),hatched:snapshot.hatched};
   return {h,grant,intent};
 }
 const {h,grant,intent}=breed();assert.equal(grant.ok,true);assert.equal(h.bridge.nurseryReturn(intent,null,grant.grant).ok,true);assert.deepEqual(h.calls,[['remove','x']]);
 for(const change of [({h})=>{const s=h.get();h.set({...s,pension:{...s.pension,eggs:[]}});},({intent})=>{intent.replacement='not-listed';},({intent})=>{intent.eggUids=[];},({h})=>{const x=h.get();h.set({...x,pension:{...x.pension,mons:x.pension.mons.map((r,i)=>i===1?{...r,candy:299999}:r)}});}]){
   const x=breed();change(x);assert.equal(x.h.bridge.nurseryReturn(x.intent,null,x.grant.grant).called,false);assert.deepEqual(x.h.calls,[]);
 }
});

test('自动模式训练达标无替补时原生仍可取回，但拒绝孵化槽已切换为可繁育',()=>{
 const h=nurseryHarness(),s=h.bridge.nurseryCycle(['x']),a=h.bridge.nurseryArm(s.scope,[{uid:'x',target:70}],false,[],'auto');
 const req={scope:s.scope,uid:'x',mode:'train',reason:'done',residentUids:Array.from(s.residents,m=>m.uid),eggUids:Array.from(s.eggs,e=>e.uid),hatched:s.hatched};
 assert.equal(h.bridge.nurseryReturn(req,70,a.grant).ok,true);
 const b=nurseryHarness(),t=b.bridge.nurseryCycle(['x']),g=b.bridge.nurseryArm(t.scope,[{uid:'x',target:70}],false,[],'auto');
 assert.equal(b.bridge.nurseryReturn({...req,eggUids:[]},70,g.grant).called,false);assert.equal(b.calls.length,0);
});

test('已就绪的服务器本地分支必须先实际确认，之后只对该 UID 使用原生本地确定结果',async()=>{
 const h=advancedEggHarness({resolved:false,shiny:true,duplicate:true}),game=h.namespace.Game,s=h.bridge.nurseryCycle([],true);
 game.openEgg=async uid=>{h.calls.push(['resolve',uid]);return {ok:true};};
 let rolls=0;game.fixedRoll=(family,k,part)=>{assert.equal(family,'egg');assert.equal(k,17);assert.equal(part,0);rolls++;return .1;};
 assert.equal(s.eggs[0].disposition,'resolve');assert.equal(rolls,0);
 const grant=h.bridge.nurseryArm(s.scope,[],true);
 assert.equal(h.bridge.nurseryEggAction(h.intent(s,'resolve'),grant.grant).ok,true);await new Promise(r=>setImmediate(r));
 const after=h.bridge.nurseryCycle([],true);assert.equal(after.eggs[0].disposition,'skip');assert.equal(rolls,1);
 assert.equal(h.bridge.nurseryEggAction(h.intent(after,'collect'),grant.grant).called,false);assert.deepEqual(h.calls,[['resolve','egg']]);
});

test('仅本次已核实收蛋后出现的固定本地化单按钮信息卡允许关闭，交易或确认弹窗不点击',()=>{
 function setup(resultOnly){
   const h=advancedEggHarness({resolved:true,shiny:false});let open=false,closed=0;
   h.namespace.I18n={t:k=>k==='Super !'?'太棒了！':k};
   const button={isConnected:true,hidden:false,disabled:false,textContent:'太棒了！',closest:()=>null,getClientRects:()=>[{}],
      getBoundingClientRect:()=>({left:500,top:500,right:540,bottom:530,width:40,height:30}),contains:x=>x===button,click(){closed++;open=false;}};
   const card={isConnected:true,hidden:false,getClientRects:()=>[{}],getBoundingClientRect:()=>({left:450,top:400,right:600,bottom:600,width:150,height:200}),
     querySelector:s=>s==='.dexcard.v2'?{}:s==='.modal-actions.solo > button.btn.gold'?button:!resultOnly&&s.includes('form')?{}:null,
     querySelectorAll:()=>resultOnly?[button]:[button,{}]};
   const oldQS=h.document.querySelector.bind(h.document),oldQSA=h.document.querySelectorAll.bind(h.document),oldHit=h.document.elementFromPoint.bind(h.document);
   h.document.querySelector=s=>s==='#modal-root.open .modal.dexcard-modal'?(open?card:null):oldQS(s);
   h.document.querySelectorAll=s=>open&&s.includes('#modal-root.open')?[card]:oldQSA(s);
   h.document.elementFromPoint=(x,y)=>x>=500&&x<=540&&y>=500&&y<=530?button:oldHit(x,y);
   h.namespace.App.refresh=()=>{open=true;};
   const s=h.bridge.nurseryCycle([],true),a=h.bridge.nurseryArm(s.scope,[],true);
   const intent=h.intent(s,'collect');assert.equal(h.bridge.nurseryEggAction(intent,a.grant).ok,true);
   return {h,a,intent,closed:()=>closed};
 }
 const a=setup(true);assert.equal(a.h.bridge.nurseryDismiss(a.intent,a.a.grant).ok,true);assert.equal(a.closed(),1);
 assert.equal(a.h.bridge.nurseryDismiss(a.intent,a.a.grant).ok,false);assert.equal(a.closed(),1);
 const b=setup(false);assert.equal(b.h.bridge.nurseryDismiss(b.intent,b.a.grant).ok,false);assert.equal(b.closed(),0);
});

test('就绪异色天气变体的家族判重混合则停止，全部明确安全才允许孵化',()=>{
 const h=advancedEggHarness({resolved:true,shiny:true}),g=h.namespace.Game;
 h.namespace.FORMS.LIST=[{base:25,id:2501,weather:['rain']}];g.DEX[2501]={};
 g.isDup=m=>m.id===2501;
 const s=h.bridge.nurseryCycle([],true);assert.equal(s.eggs[0].disposition,'unknown');
 const grant=h.bridge.nurseryArm(s.scope,[],true);assert.equal(h.bridge.nurseryEggAction(h.intent(s,'collect'),grant.grant).called,false);
 g.isDup=()=>false;const next=h.bridge.nurseryCycle([],true);assert.equal(next.eggs[0].disposition,'collect');assert.equal(h.calls.length,0);
});
test('原生孵化核实要求其他原有蛋全部仍在位，异常消失不得宣称成功',()=>{
 const h=advancedEggHarness({resolved:true,shiny:false}),s=h.bridge.nurseryCycle([],true),g=h.bridge.nurseryArm(s.scope,[],true);
 const native=h.namespace.Game.hatchEgg;
 h.namespace.Game.hatchEgg=uid=>{const r=native(uid),save=h.get();h.set({...save,pension:{...save.pension,eggs:[]}});return r;};
 const r=h.bridge.nurseryEggAction(h.intent(s,'collect'),g.grant);assert.equal(r.called,true);assert.equal(r.ok,false);
});
