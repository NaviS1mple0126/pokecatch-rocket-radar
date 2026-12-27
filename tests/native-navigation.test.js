const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { load, save, freeze, root } = require('./helpers.cjs');
const { harness, nurseryHarness, advancedEggHarness, nurseryFeedHarness } = require('./native-navigation-harness.cjs');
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
  h.isolated.PCG_TRACKING.landed = h.isolated.PCG_TRACKING.landing = (t, state, base) => ({ entryK: base, j: t.K - base });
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
    h.isolated.PCG_TRACKING.landed = h.isolated.PCG_TRACKING.landing = (t, s, base) => ({ entryK: base });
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
    h.isolated.PCG_TRACKING.landed = h.isolated.PCG_TRACKING.landing = (target, s, base) => ({ entryK: base });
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


test('培育原生只读投影不含蛋种、异色蛋、随机字段、队伍私密成员或无关PC数据',()=>{
 const h=nurseryHarness(),s=h.bridge.nurseryStatus();
 assert.equal(s.complete,true);assert.equal(s.slots,4);assert.equal(s.incubator,2);assert.equal(s.residents[0].candyMs,60000);
 assert.deepEqual(Object.keys(s.eggs[0]).sort(),['hatchAt','laidAt','uid']);
 const cycle=h.bridge.nurseryCycle(['y']);
 assert.equal(cycle.snapshotComplete,true);assert.deepEqual(Array.from(cycle.candidates,m=>m.uid),['y']);assert.equal(cycle.residents[0].uid,'x');
 assert.equal(cycle.eggs[0].ready,true);assert.deepEqual(Object.keys(cycle.eggs[0]).sort(),['ready','uid']);
 assert.ok(h.replies.every(row=>!JSON.stringify(row).includes('private-')));
 h.setScreen(false);assert.equal(h.bridge.nurseryCycle(['y']).snapshotComplete,true);assert.equal(h.bridge.nurseryCycle(['y']).nurseryScreen,false);
 assert.equal(h.bridge.nurseryStatus().complete,true,'监测和自动执行权限分开');
 h.lost(true);assert.equal(h.bridge.nurseryStatus().complete,false);
 assert.equal(h.calls.length,0);
});

test('培育原生取回仅一次、精确白名单、原等级/居民列表复核，真实原生返回才算确认',()=>{
 const h=nurseryHarness(),s=h.bridge.nurseryCycle(['x']),a=h.bridge.nurseryArm(s.scope,[{uid:'x',target:70}],false);
 assert.equal(a.ok,true);
 const intent={scope:s.scope,uid:'x',residentUids:s.residents.map(m=>m.uid),eggUids:s.eggs.map(e=>e.uid),hatched:s.hatched};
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
  (h)=>{h.namespace.CatchUp.held=true;},
  (h)=>{h.namespace.Adventure.simulating=true;},
  (h)=>{h.native.navigator.onLine=false;},
  (h)=>h.lost(true),(h)=>h.setModal(true),(h)=>{h.namespace.Cloud.checking=true;},(h)=>{h.namespace.CatchUp.pending=true;},
  (h)=>{h.namespace.App.current='trade';},(h)=>h.setFull(true),(h)=>h.advance(8*3600000+1),
  (h)=>h.set({...h.get(),trainer:{...h.get().trainer,id:99}}),
  (h)=>h.set({...h.get(),adv:{...h.get().adv,battle:{}}}),
  (h)=>{h.namespace.Clock.sure=false;},
  (h)=>h.set({...h.get(),pension:{...h.get().pension,mons:h.get().pension.mons.map(x=>({...x,mon:{...x.mon,level:1}}))}}),
  (h)=>h.set({...h.get(),pension:{...h.get().pension,mons:h.get().pension.mons.map((x,i)=>i===1?({...x,mon:{...x.mon,id:132}}):x)}})
 ];
 for(const change of changes){
   const h=nurseryHarness(),s=h.bridge.nurseryCycle(['x']),grant=h.bridge.nurseryArm(s.scope,[{uid:'x',target:70}],false);
   assert.equal(grant.ok,true);change(h);
   assert.equal(h.bridge.nurseryReturn({scope:s.scope,uid:'x',residentUids:s.residents.map(m=>m.uid),eggUids:s.eggs.map(e=>e.uid),hatched:s.hatched},70,grant.grant).called,false);
   assert.equal(h.calls.length,0);
 }
 for(const mode of ['wrong-uid','wrong-target','wrong-proof','disarm']){
   const h=nurseryHarness(),s=h.bridge.nurseryCycle(['x']),a=h.bridge.nurseryArm(s.scope,[{uid:'x',target:70}],false);
   if(mode==='disarm')h.bridge.nurseryDisarm(a.grant);
   const i={scope:s.scope,uid:mode==='wrong-uid'?'z':'x',residentUids:mode==='wrong-proof'?['x']:['x','z'],eggUids:s.eggs.map(e=>e.uid),hatched:s.hatched};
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
 const after=h.bridge.nurseryCycle([],true);assert.equal(after.eggs[0].disposition,'unknown');assert.equal(after.eggs[0].resolution,'unperformed');
 assert.equal(h.bridge.nurseryEggAction(h.intent(after,'resolve'),g.grant).called,false);assert.deepEqual(h.calls,[['resolve','egg']]);
 h.advance(15001);h.setServer(true);const retry=h.bridge.nurseryCycle([],true);assert.equal(retry.eggs[0].disposition,'resolve');
 assert.equal(h.bridge.nurseryEggAction(h.intent(retry,'resolve'),g.grant).ok,true);await new Promise(r=>setImmediate(r));assert.equal(h.bridge.nurseryCycle([],true).eggs[0].resolution,'confirmed');assert.deepEqual(h.calls,[['resolve','egg'],['resolve','egg']]);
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
 const h=advancedEggHarness({resolved:false,shiny:true,duplicate:true,build:'c66a5bfb29'}),game=h.namespace.Game,s=h.bridge.nurseryCycle([],true);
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

test('培育完整只读名单可在任意页面分页，四名居民不限制候选，筛除借用外出与重复 UID',()=>{
 const h=nurseryHarness(),save=h.get();h.setScreen(false);
 const m=(uid,id,extra={})=>({uid,id,level:10,shiny:true,token:'private-inventory-credential',...extra});
 h.set({...save,mons:[...save.mons,m('offscreen',7),m('ditto',132),m('away',9),m('lent',8,{lent:{from:'private-lender'}}),
    m('trade',9),m('duplicate',10),m('duplicate',11),m('f:nope',9)],under:{slots:[{mons:[{uid:'away'}]}]},tradeOut:{mon:{uid:'trade'}},
    pension:{...save.pension,mons:[...save.pension.mons,{mon:m('r3',3),candy:0},{mon:m('r4',5),candy:0}]}});
 const before=JSON.stringify(h.get()),first=h.bridge.nurseryInventory({offset:0,limit:2});
 assert.equal(first.complete,true);assert.equal(first.unlocked,true);assert.equal(first.total,8);assert.equal(first.nextOffset,2);
 const rows=[];for(let offset=0;offset!==null;){const p=h.bridge.nurseryInventory({offset,limit:2});rows.push(...Array.from(p.rows));offset=p.nextOffset;}
 assert.equal(rows.length,8);assert.equal(new Set(rows.map(x=>x.uid)).size,8);
 assert.equal(rows.find(x=>x.uid==='t').location,'team');assert.equal(rows.find(x=>x.uid==='t').eligible,false);
 assert.equal(rows.find(x=>x.uid==='r3').location,'nursery');assert.equal(rows.find(x=>x.uid==='ditto').ditto,true);
 assert.equal(rows.find(x=>x.uid==='offscreen').breedingEligible,true);
 assert.deepEqual(Array.from(h.bridge.nurseryInventory({ids:[7],uids:['ditto']}).rows,m=>m.uid),['offscreen','ditto']);
 assert.ok(h.replies.every(row=>!JSON.stringify(row).includes('private-')));
 assert.equal(JSON.stringify(h.get()),before);assert.deepEqual(h.calls,[]);assert.equal(h.bridge.nurseryInventory({limit:101}).complete,false);
 h.lost(true);assert.equal(h.bridge.nurseryInventory().complete,false);assert.deepEqual(Array.from(h.bridge.nurseryInventory().rows),[]);
});
test('未解锁且培育屋未初始化，读取库存不触发初始化或原生繁育计算',()=>{
 const h=nurseryHarness(),save=h.get();h.set({...save,pension:undefined});h.setScreen(false);
 const g=h.namespace.Game;g.pensionUnlocked=()=>false;g.canLay=()=>{throw Error('should not be called');};
 const result=h.bridge.nurseryInventory();assert.equal(result.complete,true);assert.equal(result.unlocked,false);assert.equal(result.rows[0].breedingEligible,null);
 assert.equal(h.get().pension,undefined);assert.equal(h.calls.length,0);
});
test('培育有百变怪与原生合格亲代才展示繁育生产状态',()=>{
 const h=nurseryHarness(),save=h.get();assert.equal(h.bridge.nurseryStatus().breedingActive,false);
 h.set({...save,pension:{...save.pension,mons:save.pension.mons.map((x,i)=>i===0?{...x,mon:{...x.mon,id:132}}:x)}});
 assert.equal(h.bridge.nurseryStatus().breedingActive,true);h.namespace.Game.canLay=()=>false;assert.equal(h.bridge.nurseryStatus().breedingActive,false);
 delete h.namespace.Game.canLay;assert.equal(h.bridge.nurseryStatus().breedingActive,null);
});
function nurseryAddHarness(){
 const h=nurseryHarness(),save=h.get();h.set({...save,mons:[...save.mons,{uid:'offscreen',id:7,level:10}]});
 const s=h.bridge.nurseryCycle(['offscreen']),grant=h.bridge.nurseryArm(s.scope,[{uid:'offscreen',target:90}],false);
 return {h,s,grant,intent:{scope:s.scope,uid:'offscreen',mode:'train',reason:'fill',residentUids:Array.from(s.residents,m=>m.uid),eggUids:Array.from(s.eggs,e=>e.uid),hatched:s.hatched}};
}
test('已授权的离屏 PC 个体直接原生入驻，准确验证剩余全部居民及 PC，拒绝重放',()=>{
 const {h,s,grant,intent}=nurseryAddHarness();assert.equal(s.candidates[0].canAdd,true);assert.equal(s.candidates[0].uid,'offscreen');
 assert.ok(!h.pc.some(x=>x.dataset.uid==='offscreen'));const r=h.bridge.nurseryAdd(intent,grant.grant);
 assert.equal(r.ok,true);assert.deepEqual(h.calls,[['add','offscreen']]);
 assert.deepEqual(h.get().pension.mons.map(m=>m.mon.uid),['x','z','offscreen']);assert.deepEqual(h.get().mons.map(m=>m.uid),['y','t']);
 const replay=h.requests.find(q=>q.command==='nurseryAdd');h.document.dispatchEvent(new h.native.CustomEvent('pcg-native-navigation-request-v1',{detail:JSON.stringify(replay)}));
 assert.equal(h.calls.length,1);
});
test('原生离屏入驻禁止满员、隐式同组换人、名单外、选错模式、待结算、账号变化及前台离开',()=>{
 for(const mutate of [
  ({h})=>{h.namespace.App.current='trade';},({h})=>{h.namespace.CatchUp.busy=true;},({h})=>h.setModal(true),({h})=>h.lost(true),
  ({h})=>h.set({...h.get(),trainer:{...h.get().trainer,id:99}}),
  ({h})=>h.set({...h.get(),team:[...h.get().team,'offscreen']}),
  ({h})=>h.set({...h.get(),mons:h.get().mons.map(x=>x.uid==='offscreen'?{...x,lent:true}:x)}),
  ({h})=>h.set({...h.get(),under:{slots:[{mons:[{uid:'offscreen'}]}]}}),
  ({h})=>h.set({...h.get(),pension:{...h.get().pension,open:{slots:2,eggs:2}}}),
  ({h})=>{h.namespace.FORMS.single=id=>id===7||id===25?7:null;},
  ({h})=>h.set({...h.get(),pension:{...h.get().pension,mons:h.get().pension.mons.map(x=>({...x,candy:299999}))}}),
  ({intent})=>{intent.uid='y';},({intent})=>{intent.eggUids=[];},({intent})=>{intent.mode='breed';},({intent})=>{intent.residentUids=[];}
 ]){
  const a=nurseryAddHarness();mutate(a);assert.equal(a.h.bridge.nurseryAdd(a.intent,a.grant.grant).called,false);assert.deepEqual(a.h.calls,[]);
 }
});
test('原生入驻异常结果不重试',()=>{
 const a=nurseryAddHarness();const orig=a.h.namespace.Game.toPension;
 a.h.namespace.Game.toPension=u=>{const r=orig(u);return {...r,out:{uid:'x'}};};
 assert.equal(a.h.bridge.nurseryAdd(a.intent,a.grant.grant).ok,false);
 assert.equal(a.h.bridge.nurseryAdd(a.intent,a.grant.grant).called,false);assert.equal(a.h.calls.length,1);
});

test('原生按真实规则百变怪自动排到首位，按UID集合准确结算',()=>{
 const h=nurseryHarness(),old=h.get(),ditto={uid:'ditto',id:132,level:10},parent={uid:'parent',id:7,level:20};
 h.set({...old,mons:[...old.mons,ditto],pension:{...old.pension,mons:[{mon:parent,candy:0}]}});
 const s=h.bridge.nurseryCycle(['ditto','parent']),grant=h.bridge.nurseryArm(s.scope,[],false,[{uid:'ditto'},{uid:'parent'}],'breed');
 const intent={scope:s.scope,uid:'ditto',mode:'breed',reason:'fill',residentUids:Array.from(s.residents,m=>m.uid),eggUids:Array.from(s.eggs,e=>e.uid),hatched:s.hatched};
 assert.equal(h.bridge.nurseryAdd(intent,grant.grant).ok,true);
 assert.deepEqual(h.get().pension.mons.map(x=>x.mon.uid),['ditto','parent']);
});
test('原生路闪最后站立个体仍不可自动入驻',()=>{
 const a=nurseryAddHarness();a.h.get().road=['offscreen'];a.h.namespace.Game.roadLast=()=>{throw Error('读取不得调用会修改路线的原生 helper');};
 const before=JSON.stringify(a.h.get().road);assert.equal(a.h.bridge.nurseryCycle(['offscreen']).candidates[0].canAdd,false);assert.equal(JSON.stringify(a.h.get().road),before);
 assert.equal(a.h.bridge.nurseryAdd(a.intent,a.grant.grant).called,false);assert.deepEqual(a.h.calls,[]);
});

test('非培育页、非前台但实时锁有效时直接原生取回、入驻、收蛋，不切换页面',async()=>{
 const r=nurseryHarness();r.setScreen(false);r.document.hidden=true;r.document.hasFocus=()=>false;
 const s=r.bridge.nurseryCycle(['x']);assert.equal(s.snapshotComplete,true);assert.equal(s.foreground,false);assert.equal(s.nurseryScreen,false);assert.equal(s.nativeActionIdle,true);
 r.namespace.App.refresh=()=>{throw Error('后台不刷新当前页面');};r.namespace.App.show=()=>{throw Error('不得切换游戏页面');};
 const g=r.bridge.nurseryArm(s.scope,[{uid:'x',target:70}],false);
 assert.equal(g.ok,true);assert.equal(r.bridge.nurseryReturn({scope:s.scope,uid:'x',residentUids:s.residents.map(m=>m.uid),eggUids:s.eggs.map(e=>e.uid),hatched:s.hatched},70,g.grant).ok,true);
 assert.equal(r.namespace.App.current,'pokedex');
 const a=nurseryAddHarness();a.h.setScreen(false);a.h.document.hidden=true;
 assert.equal(a.h.bridge.nurseryAdd(a.intent,a.grant.grant).ok,true);assert.equal(a.h.namespace.App.current,'pokedex');
 const e=advancedEggHarness();e.setScreen(false);e.setEgg(false);e.document.hidden=true;e.document.hasFocus=()=>false;
 const state=e.bridge.nurseryCycle([],true),grant=e.bridge.nurseryArm(state.scope,[],true);
 assert.equal(e.bridge.nurseryEggAction(e.intent(state,'resolve'),grant.grant).ok,true);await new Promise(r=>setImmediate(r));
 const next=e.bridge.nurseryCycle([],true);assert.equal(e.bridge.nurseryEggAction(e.intent(next,'collect'),grant.grant).ok,true);
 assert.equal(e.namespace.App.current,'pokedex');assert.deepEqual(e.calls,[['resolve','egg'],['collect','egg']]);
});
test('后台等待原生加载、模拟、结算、鼠标按住或不明确交易屏幕；不执行任何原生动作',()=>{
 for(const mutate of [
  h=>{h.namespace.Cloud.checking=true;},h=>{h.namespace.CatchUp.launching=true;},h=>{h.namespace.Adventure.simulating=true;},
  h=>{h.namespace.TabLock.mine=()=>false;},h=>{h.native.navigator.onLine=false;},h=>{h.namespace.App.current='casino';},
  h=>{h.document.prerendering=true;},h=>{h.document.dispatchEvent({type:'pointerdown',isTrusted:true,pointerId:1});},
  h=>{h.set({...h.get(),adv:{...h.get().adv,pending:{}}});}
 ]){
  const a=nurseryAddHarness();a.h.setScreen(false);a.h.document.hidden=true;mutate(a.h);
  assert.equal(a.h.bridge.nurseryAdd(a.intent,a.grant.grant).called,false);assert.deepEqual(a.h.calls,[]);
 }
});

test('原生催蛋可用库存、具体分钟、精确亲代白名单及一次调用原生保存；不读取未来蛋种',()=>{
 const h=nurseryFeedHarness(),s=h.snapshot(),grant=h.arm(),i=h.intent();
 assert.equal(grant.ok,true);assert.equal(s.feed.known,true);assert.equal(i.kind,'feed');assert.equal(i.berry,'berry-pecha');
 assert.equal(h.bridge.nurseryFeed(i,grant.grant).ok,true);assert.deepEqual(h.calls,[['feed','berry-pecha'],['save']]);
 assert.equal(h.get().items['berry-pecha'],1);assert.equal(h.get().pension.eggs.length,1);assert.equal(h.get().stats.hatched,3);
 const replay=h.requests.find(q=>q.command==='nurseryFeed');h.document.dispatchEvent(new h.native.CustomEvent('pcg-native-navigation-request-v1',{detail:JSON.stringify(replay)}));
 assert.equal(h.calls.length,2);assert.equal(h.bridge.nurseryFeed(i,grant.grant).called,false);
 const next=h.intent();assert.equal(next.berry,'berry-oran');assert.equal(h.bridge.nurseryFeed(next,grant.grant).ok,true);
 assert.equal(h.get().pension.eggs.length,2);assert.equal(h.get().stats.hatched,3);assert.equal(h.get().items['berry-oran'],5);
 assert.ok(h.replies.every(row=>!JSON.stringify(row).includes('private-')));
});
test('原生催蛋拒绝无授权、库存变动、来源变化、现有就绪蛋、操作暂停与计划重放，不消费',()=>{
 const scenarios=[
  (h,i)=>{i.berry='belue-berry';},(h,i)=>{i.reserve=999;},(h)=>h.set({...h.get(),items:{...h.get().items,'berry-pecha':9}}),
  h=>h.lost(true),h=>h.namespace.Adventure.simulating=true,h=>h.namespace.TabLock.mine=()=>false,
  h=>{const s=h.get();h.set({...s,pension:{...s.pension,eggs:s.pension.eggs.map(e=>({...e,hatchAt:600001}))}});},
  h=>{const s=h.get();h.set({...s,pension:{...s.pension,mons:s.pension.mons.map((r,i)=>i===1?{...r,mon:{...r.mon,uid:'other'}}:r)}});}
 ];
 for(const change of scenarios){
   const h=nurseryFeedHarness(),grant=h.arm(),i=h.intent();change(h,i);
   assert.equal(h.bridge.nurseryFeed(i,grant.grant).called,false);assert.deepEqual(h.calls,[]);
 }
 const h=nurseryFeedHarness(),i=h.intent(),grant=h.bridge.nurseryArm(h.cfg.scope,[],false,h.cfg.parents,'breed');
 assert.equal(h.bridge.nurseryFeed(i,grant.grant).called,false);assert.deepEqual(h.calls,[]);
});
test('催蛋库存预览即便亲代还未入驻也可读，执行状态保持 unknown',()=>{
 const h=nurseryFeedHarness(),s=h.get();h.set({...s,pension:{...s.pension,mons:[]}});
 const p=h.snapshot();assert.equal(p.feed.known,false);assert.equal(p.feed.stock['berry-oran'],6);assert.deepEqual(h.calls,[]);
});

test('后台催蛋允许明确原生异色重复跳过的旧蛋、填最后空位不丢核实；仍不动未知结果蛋',()=>{
 const h=nurseryFeedHarness(),g=h.namespace.Game,s=h.get();
 h.set({...s,pension:{...s.pension,open:{slots:4,eggs:2},egg:14400000-240001,
   eggs:s.pension.eggs.map(e=>({...e,hatchAt:600001,so:1,reg:'kanto'}))}});
 h.namespace.FORMS={...h.namespace.FORMS,LIST:[],hatchForm:x=>x,femaleHere:x=>x,regionOf:()=>null};
 h.namespace.SPECIALS={noShiny:()=>false};g.homeHere=()=> 'kanto';g.homeKey=x=>x;g.DEX={25:{}};g.isDup=()=>true;
 g.eggRate=()=>{throw Error('不预测未来蛋')};g.fixedRoll=g.eggRate;
 h.cfg.collectEggs=true;h.setScreen(false);h.document.hidden=true;
 const before=h.snapshot();assert.equal(before.eggs[0].disposition,'skip');
 const grant=h.arm(),i=h.intent();assert.equal(grant.ok,true);assert.equal(i.berry,'berry-oran');
 const native=g.usePensionBerry;g.usePensionBerry=key=>({...native(key),full:true});
 assert.equal(h.bridge.nurseryFeed(i,grant.grant).ok,true);
 assert.deepEqual(h.get().pension.eggs.map(e=>e.uid),['egg','new']);assert.equal(h.get().stats.hatched,3);
 assert.equal(h.snapshot().feed.known,true,'满槽后仍可读，确保本次催蛋可验证');
 assert.equal(h.intent().kind,'wait');
});
test('原生返回缺少精确进度时暂停本次授权，原动作不重复执行',()=>{
 const h=nurseryFeedHarness(),g=h.namespace.Game,grant=h.arm(),i=h.intent();
 const native=g.usePensionBerry;g.usePensionBerry=key=>({...native(key),gained:1});
 const result=h.bridge.nurseryFeed(i,grant.grant);assert.equal(result.called,true);assert.equal(result.ok,false);
 const next=h.intent();assert.equal(h.bridge.nurseryFeed(next,grant.grant).called,false);assert.deepEqual(h.calls,[['feed','berry-pecha'],['save']]);
});

test('自己的地下通道完整个体为可配置待返回名单，满屋也可查询；租借、交易、重复与未知身份排除',()=>{
 const h=nurseryHarness(),s=h.get(),g=h.namespace.Game;
 const mon=(uid,id,extra={})=>({uid,id,level:25,shiny:true,private:'private-underground-field',...extra});
 g.DEX={7:{},8:{},132:{},25:{}};g.canLay=m=>m.id!==8;
 h.set({...s,mons:[...s.mons,mon('mirror',7),mon('oldref',7)],tradeOut:{mon:{uid:'trade-ug'}},
  pension:{...s.pension,mons:[...s.pension.mons,{mon:mon('r3',7),candy:0},{mon:mon('r4',8),candy:0}]},
  under:{slots:[{mons:[mon('ug-parent',7),mon('ug-ditto',132),mon('ug-nolay',8),mon('lent-ug',7,{lent:{from:'private-lender'}}),
   mon('f:borrowed',7),mon('mirror',7),mon('trade-ug',7),{uid:'only-ref'},'oldref',mon('bad-species',999999),mon('dupe-ug',7)]},
   {mons:[mon('dupe-ug',7)]}]}});
 const before=JSON.stringify(h.get()),q=h.bridge.nurseryInventory({uids:['ug-parent','ug-ditto','ug-nolay','lent-ug','f:borrowed','mirror','trade-ug','only-ref','oldref','bad-species','dupe-ug']});
 assert.equal(q.complete,true);assert.equal(q.total,3);
 assert.deepEqual(Array.from(q.rows,m=>[m.uid,m.location,m.eligible,m.breedingEligible,m.ditto]),[
   ['ug-parent','underground',false,true,false],['ug-nolay','underground',false,false,false],['ug-ditto','underground',false,null,true]]);
 assert.ok(h.replies.every(row=>!JSON.stringify(row).includes('private-')));
 assert.deepEqual(h.calls,[]);assert.equal(JSON.stringify(h.get()),before);h.lost(true);
 assert.equal(h.bridge.nurseryInventory().complete,false);
});
test('地下通道蛋亲代先等自然返回，同账号原授权按同 UID 进入可用 PC 后才能原生入驻',()=>{
 const h=nurseryHarness(),s=h.get(),g=h.namespace.Game,ditto={uid:'d',id:132,level:10},parent={uid:'ug-parent',id:7,level:20};
 g.DEX={7:{},132:{}};h.set({...s,pension:{...s.pension,mons:[{mon:ditto,candy:0}]},under:{slots:[{mons:[parent]}]}});
 const ids=['d','ug-parent'],parents=ids.map(uid=>({uid})),snap=h.bridge.nurseryCycle(ids);
 const grant=h.bridge.nurseryArm(snap.scope,[],false,parents,'breed');
 assert.equal(grant.ok,true);assert.deepEqual(Array.from(snap.candidates),[]);
 assert.equal(h.bridge.nurseryInventory({uids:[parent.uid]}).rows[0].location,'underground');assert.deepEqual(h.calls,[]);
 const C=require('../nursery-cycle'),flags={operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true},cfg={scope:snap.scope,enabled:true,queue:[],parents,mode:'breed'};
 assert.equal(C.plan(cfg,{...snap,...flags},snap.observedAt).kind,'wait');
 // Mock the user's original game return, not a plugin recall. The original selected UID and grant remain valid.
 const a=h.get();h.set({...a,mons:[...a.mons,parent],under:{slots:[]}});
 const fresh=h.bridge.nurseryCycle(ids),intent=C.plan(cfg,{...fresh,...flags},fresh.observedAt);
 assert.equal(intent.kind,'remove');assert.equal(intent.reason,'isolate');assert.equal(h.bridge.nurseryInventory({uids:[parent.uid]}).rows[0].location,'pc');
 assert.equal(h.bridge.nurseryReturn(intent,null,grant.grant).ok,true);
 for(let i=0;i<2;i++){const next=h.bridge.nurseryCycle(ids),step=C.plan(cfg,{...next,...flags},next.observedAt);assert.equal(step.kind,'add');assert.equal(step.uid,i===0?parent.uid:'d');assert.equal(h.bridge.nurseryAdd(step,grant.grant).ok,true);}
 assert.deepEqual(h.get().pension.mons.map(x=>x.mon.uid),['d',parent.uid]);
});
test('地下通道实际仍外出、仅 UID 引用、结构不明或换账号时原生入驻均不调用',()=>{
 for(const variant of ['owned','ref','invalid','account']){
  const a=nurseryAddHarness(),s=a.h.get(),m=s.mons.find(x=>x.uid==='offscreen');
  if(variant==='owned')a.h.set({...s,mons:s.mons.filter(x=>x.uid!==m.uid),under:{slots:[{mons:[m]}]}});
  if(variant==='ref')a.h.set({...s,under:{slots:[{mons:[m.uid]}]}});
  if(variant==='invalid')a.h.set({...s,under:{slots:[{mons:{bad:true}}]}});
  if(variant==='account')a.h.set({...s,trainer:{...s.trainer,id:99}});
  assert.equal(a.h.bridge.nurseryAdd(a.intent,a.grant.grant).called,false);assert.deepEqual(a.h.calls,[]);
 }
});

test('原生市场价值按真实蛋亲的常规后代蛋种计算，而不是亲代种族值/等级；不读任何蛋或预测',()=>{
 const h=nurseryHarness(),s=h.get(),g=h.namespace.Game,ns=h.namespace,seen=[];
 const mon=(uid,id,extra={})=>({uid,id,level:80,shiny:true,token:'private-market-parent',...extra});
 const mods=[mon('ordinary',26),mon('regional',10026),mon('specific',490),mon('ditto-market',132),mon('noegg',137),mon('quest',479),mon('mega-child',9001)];
 h.set({...s,mons:[...s.mons,...mods],under:{slots:[{mons:[mon('undermarket',26)]}]}});
 g.DEX=Object.fromEntries([1,4,6,25,26,10026,172,490,489,132,137,479,9001,9002].map(id=>[id,{}]));
 g.DEX[9002].mega=true;g.canLay=m=>m.id!==137;
 Object.assign(ns.CONFIG,{WORLD_TRADE:{ON:true},PENSION:{...ns.CONFIG.PENSION,LAYS:{490:489}}});
 ns.FORMS.eggOf=id=>{seen.push(['form',id]);return id===10026?172:null;};
 ns.FORMS.hatchForm=()=>{throw Error('不得预测天气形态');};ns.FORMS.femaleHere=()=>{throw Error('不得预测性别形态');};
 g.fixedRoll=()=>{throw Error('不得读随机数');};g.hatchEgg=()=>{throw Error('不得孵蛋');};
 g.famHead=id=>{seen.push(['family',id]);return id===26?172:id===9001?9002:id;};
 g.tierOf=id=>({key:id===172?'common':id===489?'rare':'uncommon'});g.tierIndex=id=>id===172?0:id===489?2:1;
 g.reached=()=>true;g.questTrade=(id,shiny)=>{assert.equal(shiny,true);return id!==479;};g.shinyTradeOk=id=>id!==489;
 ns.WorldTrade={score:id=>{seen.push(['score',id]);return id===172?3.5:99;},board:()=>{throw Error('不得生成交易列表');}};
 ns.Cloud.trades={wants:()=>{throw Error('不得请求交易接口');}};ns.Cloud.market={list:()=>{throw Error('不得请求市场接口');}};
 const before=JSON.stringify(h.get()),q=h.bridge.nurseryInventory({uids:[...mods.map(m=>m.uid),'undermarket']});
 const get=uid=>q.rows.find(x=>x.uid===uid);
 assert.deepEqual([get('ordinary').eggSpecies,get('ordinary').eggRarity,get('ordinary').marketValue,get('ordinary').eggReference],[172,'common',3.5,'usual-species']);
 assert.equal(get('ordinary').rarity,'uncommon','亲代稀有度与蛋种稀有度不得混淆');
 assert.equal(get('regional').eggSpecies,172);assert.equal(get('regional').marketValue,3.5);
 assert.equal(get('undermarket').marketValue,3.5);assert.equal(get('undermarket').eligible,false);
 assert.equal(get('specific').marketValue,null);assert.equal(get('quest').marketValue,null);assert.equal(get('mega-child').marketValue,null);
 assert.equal(get('ditto-market').marketValue,null);assert.equal(get('noegg').marketValue,null);
 assert.ok(!seen.some(([type,id])=>type==='family'&&(id===490||id===10026)||type==='form'&&id===490),'严格按 native LAYS → form → family 的优先级短路');
 assert.deepEqual(seen.filter(([type])=>type==='score').map(x=>x[1]),[172,172,172]);
 assert.equal(JSON.stringify(h.get()),before);assert.deepEqual(h.calls,[]);assert.ok(h.replies.every(row=>!JSON.stringify(row).includes('private-')));
 g.shinyTradeOk=()=>true;const special=h.bridge.nurseryInventory({uids:['specific']}).rows[0];
 assert.deepEqual([special.eggSpecies,special.eggRarity,special.marketValue],[489,'rare',99]);
});

test('原生市场权重、蛋映射、交易资格或开放性缺证时保守留空，不以亲代/名称推测',()=>{
 const h=nurseryHarness(),g=h.namespace.Game,ns=h.namespace;
 g.DEX={4:{}};g.canLay=()=>true;g.famHead=id=>id;g.tierOf=()=>({key:'common'});g.tierIndex=()=>0;
 g.reached=()=>true;g.questTrade=()=>true;g.shinyTradeOk=()=>true;
 ns.CONFIG.WORLD_TRADE={ON:true};ns.CONFIG.PENSION.LAYS={};ns.FORMS.eggOf=()=>null;
 ns.WorldTrade={score:()=>5};
 const row=()=>h.bridge.nurseryInventory({uids:['y']}).rows[0];
 assert.equal(row().marketValue,5);
 ns.WorldTrade.score=()=>NaN;assert.equal(row().marketValue,null);
 ns.WorldTrade.score=()=>-1;assert.equal(row().marketValue,null);
 ns.WorldTrade.score=()=>5;g.reached=()=>false;assert.equal(row().marketValue,null);
 g.reached=()=>true;ns.CONFIG.WORLD_TRADE.ON=false;assert.equal(row().marketValue,null);
 ns.CONFIG.WORLD_TRADE.ON=true;delete ns.FORMS.eggOf;assert.equal(row().marketValue,null);
 ns.FORMS.eggOf=()=>null;g.questTrade=()=>undefined;assert.equal(row().marketValue,null);
 g.questTrade=()=>true;delete g.famHead;assert.equal(row().marketValue,null);
 assert.deepEqual(h.calls,[]);
});


function nurseryOrdinaryBattle(h){
 const s=h.get(),game=h.namespace.Game,team=Array.from({length:6},(_,i)=>({uid:'battle-team-'+i,id:16,level:20,shiny:false}));
 h.namespace.CONFIG.TEAM_SIZE=6;game.DEX={...game.DEX,16:{legendary:false,mythical:false}};
 h.namespace.App.current='adventure';
 h.set({...s,mons:[...s.mons,...team],team:team.map(m=>m.uid),adv:{...s.adv,node:0,nodes:[{type:'wild'}],battle:{kind:'wild',wk:s.wildN-1,enemies:[{id:16,shiny:false}]}}});
}
test('已确认普通野怪战斗无需等待清图即可收蛋与取回训练成员，保留队伍及K',async()=>{
 const h=advancedEggHarness({resolved:false,shiny:false});nurseryOrdinaryBattle(h);
 const s=h.bridge.nurseryCycle([],true),g=h.bridge.nurseryArm(s.scope,[],true),before=JSON.stringify([h.get().adv,h.get().wildN,h.get().team]);
 assert.equal(s.settlementIdle,true);assert.equal(s.nativeActionIdle,true);assert.equal(s.eggSettlementIdle,true);assert.equal(s.eggActionIdle,true);
 assert.equal(h.bridge.nurseryEggAction(h.intent(s,'resolve'),g.grant).ok,true);await new Promise(r=>setImmediate(r));
 const after=h.bridge.nurseryCycle([],true);assert.equal(after.eggs[0].disposition,'collect');
 assert.equal(h.bridge.nurseryEggAction(h.intent(after,'collect'),g.grant).ok,true);
 assert.equal(JSON.stringify([h.get().adv,h.get().wildN,h.get().team]),before);assert.deepEqual(h.calls,[['resolve','egg'],['collect','egg']]);
 const r=nurseryHarness();nurseryOrdinaryBattle(r);const t=r.bridge.nurseryCycle(['x']),grant=r.bridge.nurseryArm(t.scope,[{uid:'x',target:70}],true);
 const route=JSON.stringify([r.get().adv,r.get().team,r.get().wildN]);assert.equal(r.bridge.nurseryReturn({scope:t.scope,uid:'x',residentUids:t.residents.map(m=>m.uid),eggUids:t.eggs.map(e=>e.uid),hatched:t.hatched},70,grant.grant).ok,true);assert.deepEqual(r.calls,[['remove','x']]);assert.equal(JSON.stringify([r.get().adv,r.get().team,r.get().wildN]),route);
});
test('普通收蛋放宽仅限满队、当前K真实普通野怪，特殊/闪光/未知/操作抢占只拒绝不调用',()=>{
 for(const mutate of [
  s=>{s.team.pop();},s=>{s.adv.battle.enemies[0].shiny=true;},s=>{delete s.adv.battle.enemies[0].shiny;},s=>{s.adv.battle.enemies[0].id=999999;},
  s=>{s.adv.battle.roam=1;},s=>{s.adv.battle.megaRaid=1;},s=>{s.adv.battle.wk--;},s=>{s.adv.nodes[0].phenom=true;},
  s=>{s.adv.reward={};},s=>{s.adv.pending={};},s=>{s.adv.event={};},s=>{s.adv.battle.kind='trainer';}
 ]){
  const h=advancedEggHarness({resolved:true,shiny:false});nurseryOrdinaryBattle(h);const s=h.bridge.nurseryCycle([],true),g=h.bridge.nurseryArm(s.scope,[],true);
  mutate(h.get());const t=h.bridge.nurseryCycle([],true);assert.equal(t.eggSettlementIdle,false);assert.equal(t.eggActionIdle,false);
  const r=h.bridge.nurseryEggAction(h.intent(s,'collect'),g.grant);assert.equal(r.called,false);assert.equal(r.retryable,true);assert.deepEqual(h.calls,[]);
 }
 const h=advancedEggHarness({resolved:true,shiny:false});nurseryOrdinaryBattle(h);const s=h.bridge.nurseryCycle([],true),g=h.bridge.nurseryArm(s.scope,[],true);
 h.setModal(true);let r=h.bridge.nurseryEggAction(h.intent(s,'collect'),g.grant);assert.equal(r.retryable,true);assert.equal(r.called,false);h.setModal(false);
 h.set({...h.get(),trainer:{...h.get().trainer,id:99}});r=h.bridge.nurseryEggAction(h.intent(s,'collect'),g.grant);assert.equal(r.called,false);assert.equal(r.retryable,undefined);assert.deepEqual(h.calls,[]);
});
test('普通战斗中真实收蛋若意外改动队伍或战斗则不宣称成功、撤销授权且不重试',()=>{
 const h=advancedEggHarness({resolved:true,shiny:false});nurseryOrdinaryBattle(h);const game=h.namespace.Game,s=h.bridge.nurseryCycle([],true),g=h.bridge.nurseryArm(s.scope,[],true),original=game.hatchEgg;
 game.hatchEgg=uid=>{const out=original(uid);h.get().team.pop();return out;};
 const r=h.bridge.nurseryEggAction(h.intent(s,'collect'),g.grant);assert.equal(r.called,true);assert.equal(r.ok,false);
 assert.equal(h.bridge.nurseryEggAction(h.intent(s,'collect'),g.grant).called,false);assert.equal(h.calls.length,1);
});

test('完整托管链路：普通非闪野怪满队，持久日志授权后依次确认和收蛋，保持路闪、队伍、未就绪蛋不变',async()=>{
 const h=advancedEggHarness({resolved:false,shiny:false});nurseryOrdinaryBattle(h);vm.runInContext(fs.readFileSync(path.join(root,'nursery-feed.js'),'utf8'),h.native);
 const E=require('../nursery-executor.js'),R=require('../nursery-resume.js'),s=h.bridge.nurseryCycle([],true),memory={};
 const wait=()=>new Promise(r=>setImmediate(r));let seq=0,held=false;
 const journal=R.create({get:async k=>structuredClone({[k]:memory[k]}),set:async v=>Object.assign(memory,structuredClone(v))},k=>'actual-chain.'+k,()=>String(++seq));
 const before=JSON.stringify([h.get().adv,h.get().wildN,h.get().team]);
 const executor=E.create({doc:{addEventListener(){},removeEventListener(){}},journal,read:(ids,collect,feed)=>h.bridge.nurseryCycle(ids,collect,feed),
  guard:own=>({operationIdle:own?held:!held,trackingIdle:true,offlineIdle:true}),lock:()=>{if(held)return false;held=true;return true;},unlock:()=>{held=false;},
  arm:(scope,q,collect,parents,mode,feed)=>h.bridge.nurseryArm(scope,q,collect,parents,mode,feed),disarm:g=>h.bridge.nurseryDisarm(g),clock:()=>h.native.Date.now(),
  eggAction:(intent,g)=>h.bridge.nurseryEggAction(intent,g),dismissResult:(intent,g)=>h.bridge.nurseryDismiss(intent,g)});
 assert.equal(executor.edit(s.scope,[],[],'auto'),true);
 const record=await journal.enable(s.scope,[],true,[],'auto');assert.equal(executor.enable(s.scope,true,record),true);
 for(let i=0;i<12;i++){h.advance(1100);executor.pulse();await wait();}
 assert.deepEqual(h.calls,[['resolve','egg'],['collect','egg']]);assert.equal(h.get().stats.hatched,4);assert.equal(h.get().pension.eggs[0].uid,'future');
 assert.equal(JSON.stringify([h.get().adv,h.get().wildN,h.get().team]),before);assert.equal((await journal.read(s.scope)).pending,null);assert.equal(executor.state().phase,'armed');
});

test('未满战斗队收蛋暂缓，但已授权的训练成员可从电脑入驻，亲代可按保底催蛋，不变更战斗',()=>{
 for(const type of ['add','feed']){
  const a=type==='add'?nurseryAddHarness():nurseryFeedHarness(),h=type==='add'?a.h:a;
  nurseryOrdinaryBattle(h);h.get().team.pop();const before=JSON.stringify([h.get().adv,h.get().team,h.get().wildN]);
  const view=h.bridge.nurseryCycle([],true);assert.equal(view.eggActionIdle,false);assert.equal(view.nativeActionIdle,true);
  if(type==='add'){assert.equal(h.bridge.nurseryAdd(a.intent,a.grant.grant).ok,true);assert.deepEqual(h.calls,[['add','offscreen']]);}
  else{const p=a.intent();assert.equal(p.kind,'feed');assert.equal(h.bridge.nurseryFeed(p,a.arm().grant).ok,true);assert.deepEqual(h.calls,[['feed','berry-pecha'],['save']]);}
  assert.equal(JSON.stringify([h.get().adv,h.get().team,h.get().wildN]),before);
 }
});
test('战斗时不移动路线成员；新出现异色或奖励时不换人、不用果子',()=>{
 for(const change of [h=>{h.get().road=['offscreen'];},h=>{h.get().adv.battle.enemies[0].shiny=true;},h=>{h.get().adv.reward={};}]){
  const a=nurseryAddHarness(),h=a.h;nurseryOrdinaryBattle(h);change(h);
  assert.equal(h.bridge.nurseryAdd(a.intent,a.grant.grant).called,false);assert.deepEqual(h.calls,[]);
 }
 const a=nurseryFeedHarness();nurseryOrdinaryBattle(a);const i=a.intent(),grant=a.arm();a.get().adv.event={};
 assert.equal(a.bridge.nurseryFeed(i,grant.grant).called,false);assert.deepEqual(a.calls,[]);
});

test('原生入驻、取回和催蛋遇短暂安全门变化，明确未调用且保留同一授权继续',()=>{
 const a=nurseryAddHarness();a.h.setModal(true);let r=a.h.bridge.nurseryAdd(a.intent,a.grant.grant);assert.equal(r.retryable,true);assert.equal(r.called,false);a.h.setModal(false);assert.equal(a.h.bridge.nurseryAdd(a.intent,a.grant.grant).ok,true);
 const b=nurseryHarness(),s=b.bridge.nurseryCycle(['x']),g=b.bridge.nurseryArm(s.scope,[{uid:'x',target:70}],false),intent={scope:s.scope,uid:'x',residentUids:s.residents.map(m=>m.uid),eggUids:s.eggs.map(e=>e.uid),hatched:s.hatched};
 b.setModal(true);r=b.bridge.nurseryReturn(intent,70,g.grant);assert.equal(r.retryable,true);assert.equal(r.called,false);b.setModal(false);assert.equal(b.bridge.nurseryReturn(intent,70,g.grant).ok,true);
 const f=nurseryFeedHarness(),p=f.intent(),grant=f.arm();f.setModal(true);r=f.bridge.nurseryFeed(p,grant.grant);assert.equal(r.retryable,true);assert.equal(r.called,false);f.setModal(false);assert.equal(f.bridge.nurseryFeed(p,grant.grant).ok,true);
});

test('原生开蛋明确网络等待不消耗、不暂停授权；后台重试后真实孵化，未知的已确认异色判重不误暂停',async()=>{
 for(const mixed of [false,true]){
  const h=advancedEggHarness({resolved:false,shiny:mixed});nurseryOrdinaryBattle(h);vm.runInContext(fs.readFileSync(path.join(root,'nursery-feed.js'),'utf8'),h.native);
  if(mixed){h.namespace.FORMS.LIST=[{base:25,id:25001,weather:['rain']}];h.namespace.Game.DEX[25001]={};h.namespace.Game.isDup=m=>m.id===25;}
  else h.setServer(false);
  const E=require('../nursery-executor.js'),R=require('../nursery-resume.js'),s=h.bridge.nurseryCycle([],true),memory={};
  const wait=()=>new Promise(r=>setImmediate(r));let seq=0,held=false;
  const journal=R.create({get:async k=>structuredClone({[k]:memory[k]}),set:async v=>Object.assign(memory,structuredClone(v))},k=>'resolve-retry.'+k,()=>String(++seq));
  const executor=E.create({doc:{addEventListener(){},removeEventListener(){}},journal,read:(ids,collect,feed)=>h.bridge.nurseryCycle(ids,collect,feed),
    guard:own=>({operationIdle:own?held:!held,trackingIdle:true,offlineIdle:true}),lock:()=>{if(held)return false;held=true;return true;},unlock:()=>{held=false;},
    arm:(scope,q,collect,parents,mode,feed)=>h.bridge.nurseryArm(scope,q,collect,parents,mode,feed),disarm:g=>h.bridge.nurseryDisarm(g),clock:()=>h.native.Date.now(),
    eggAction:(intent,g)=>h.bridge.nurseryEggAction(intent,g)});
  assert.equal(executor.edit(s.scope,[],[],'auto'),true);const record=await journal.enable(s.scope,[],true,[],'auto');assert.equal(executor.enable(s.scope,true,record),true);
  for(let i=0;i<5;i++){h.advance(1100);executor.pulse();await wait();}
  assert.deepEqual(h.calls,[['resolve','egg']]);let rec=await journal.read(s.scope);assert.equal(rec.pending,null);assert.equal(rec.active,true);assert.equal(executor.state().phase,'armed');assert.equal(h.get().stats.hatched,3);
  if(mixed){const next=h.bridge.nurseryCycle([],true);assert.equal(next.eggs[0].resolution,'confirmed');assert.equal(next.eggs[0].disposition,'unknown');}
  else {h.setServer(true);for(let i=0;i<25;i++){h.advance(1100);executor.pulse();await wait();}assert.deepEqual(h.calls,[['resolve','egg'],['resolve','egg'],['collect','egg']]);assert.equal(h.get().stats.hatched,4);assert.equal((await journal.read(s.scope)).pending,null);assert.equal(executor.state().phase,'armed');}
 }
});

// Current public game app.c66a5bfb29.js: ordinary trainer/gym is the same
// native node.type, explicit false enemy.shiny and no battle.wk.
function nurseryOrdinaryTrainer(h,kind='trainer'){
 nurseryOrdinaryBattle(h);const s=h.get(),node={type:kind},battle={kind,trainer:'test-trainer',enemies:[{id:16,shiny:false}]};
 if(kind==='gym')node.gym=battle.gym={leader:battle.trainer,badge:'test-badge'};
 s.adv.nodes=[node];s.adv.battle=battle;
}
test('原生普通训练家及馆主匹配节点，不消耗K可取回、确认及收蛋且队伍保持原样',async()=>{
 for(const kind of ['trainer','gym']){
  const h=advancedEggHarness({resolved:false,shiny:false});nurseryOrdinaryTrainer(h,kind);
  const before=JSON.stringify([h.get().adv,h.get().team,h.get().wildN]),s=h.bridge.nurseryCycle([],true),g=h.bridge.nurseryArm(s.scope,[],true);
  assert.equal(s.nativeActionIdle,true,kind);assert.equal(s.eggActionIdle,true,kind);
  assert.equal(h.bridge.nurseryEggAction(h.intent(s,'resolve'),g.grant).ok,true,kind);await new Promise(r=>setImmediate(r));
  const after=h.bridge.nurseryCycle([],true);assert.equal(h.bridge.nurseryEggAction(h.intent(after,'collect'),g.grant).ok,true,kind);
  assert.equal(JSON.stringify([h.get().adv,h.get().team,h.get().wildN]),before,kind);assert.deepEqual(h.calls,[['resolve','egg'],['collect','egg']],kind);
  const r=nurseryHarness();nurseryOrdinaryTrainer(r,kind);const t=r.bridge.nurseryCycle(['x']),grant=r.bridge.nurseryArm(t.scope,[{uid:'x',target:70}],true),route=JSON.stringify([r.get().adv,r.get().wildN,r.get().team]);
  assert.equal(r.bridge.nurseryReturn({scope:t.scope,uid:'x',residentUids:t.residents.map(m=>m.uid),eggUids:t.eggs.map(e=>e.uid),hatched:t.hatched},70,grant.grant).ok,true,kind);
  assert.deepEqual(r.calls,[['remove','x']],kind);assert.equal(JSON.stringify([r.get().adv,r.get().wildN,r.get().team]),route,kind);
 }
});
test('原生战斗类型及节点、馆主身份、赛事/联盟/精英、未知DEX及异色防线仍阻断原生培养',()=>{
 const mutations=[h=>{h.get().adv.nodes[0].type='leader';},h=>{h.get().adv.battle.wk=h.get().wildN-1;},h=>{h.get().adv.battle.trainer='changed';},
  h=>{h.get().adv.nodes[0].leagueElite=2;},h=>{h.get().adv.battle.league=true;},h=>{h.get().adv.battle.elite=5;},
  h=>{h.namespace.STORY.CHAPTERS[h.get().adv.chapter]={league:true};},h=>{h.get().adv.reward={};},h=>{h.get().adv.pending={};},
  h=>{h.get().adv.event={};},h=>{h.get().adv.battle.enemies[0].shiny=true;},h=>{delete h.get().adv.battle.enemies[0].shiny;},
  h=>{h.namespace.Game.DEX[16]={id:16,types:['normal'],legendary:true,mythical:false};},
  h=>{h.namespace.Game.DEX[16]={id:16,types:['normal']};},h=>{delete h.namespace.Game.DEX[16];}];
 for(const mutate of mutations){
  const h=advancedEggHarness({resolved:true,shiny:false});nurseryOrdinaryTrainer(h,'gym');const s=h.bridge.nurseryCycle([],true),g=h.bridge.nurseryArm(s.scope,[],true);
  mutate(h);const view=h.bridge.nurseryCycle([],true);assert.equal(view.eggActionIdle,false);assert.equal(view.nativeActionIdle,false);assert.equal(h.bridge.nurseryEggAction(h.intent(s,'collect'),g.grant).called,false);assert.deepEqual(h.calls,[]);
 }
});
test('稀疏形态图鉴只有原生 isLegend 明确判为非传说时才允许，未知布尔及真实传说仍停止',()=>{
 for(const [flag,proof,ok] of [[undefined,true,true],[undefined,false,false],[true,true,false],[null,true,false]]){
  const h=advancedEggHarness({resolved:true,shiny:false});nurseryOrdinaryBattle(h);
  const game=h.namespace.Game;game.DEX[16]={id:16,types:['normal','flying'],legendary:flag,mythical:false};
  if(proof)game.isLegend=id=>!!(game.DEX[id]?.legendary||game.DEX[id]?.mythical);
  const s=h.bridge.nurseryCycle([],true);assert.equal(s.nativeActionIdle,ok);assert.equal(s.eggActionIdle,ok);
 }
});

test('已核实独立塔收蛋可由原生追加同一新成员至未满原始队伍，错误名单或副本变化不报成功',()=>{
 for(const kind of ['candy','tower'])for(const outcome of ['append','append-road','wrong-uid','reorder','clone-change','full-team']){
  const h=advancedEggHarness({resolved:true,shiny:false});nurseryOrdinaryBattle(h);
  const s=h.get(),floor=7,prefix=kind==='candy'?'c:':'t:';
  if(outcome!=='full-team')s.team.pop();
  s.road=[...s.team];
  s[kind]={run:{floor,mons:[{uid:prefix+s.team[0],src:s.team[0],id:16}]}};
  Object.assign(s.adv,{tower:{kind},node:0,nodes:[{type:'trainer',tower:floor,candy:kind==='candy'}],battle:{kind:'trainer',tower:floor,enemies:[{id:16,shiny:false}]}});
  const state=h.bridge.nurseryCycle([],true);assert.equal(state.eggActionIdle,true);
  const grant=h.bridge.nurseryArm(state.scope,[],true),game=h.namespace.Game,original=game.hatchEgg;
  game.hatchEgg=uid=>{
   const result=original(uid),v=h.get();v.team.push(outcome==='wrong-uid'?'other':result.mon.uid);
   if(outcome==='append-road')v.road.push(result.mon.uid);
   if(outcome==='reorder')v.team.reverse();
   if(outcome==='clone-change')v[kind].run.floor++;
   return result;
  };
  const r=h.bridge.nurseryEggAction(h.intent(state,'collect'),grant.grant);
  assert.equal(r.called,true,kind+' '+outcome);assert.equal(r.ok,['append','append-road'].includes(outcome),kind+' '+outcome);
  assert.deepEqual(h.calls,[['collect','egg']]);
  assert.equal(h.bridge.nurseryEggAction(h.intent(state,'collect'),grant.grant).called,false);
 }
});
