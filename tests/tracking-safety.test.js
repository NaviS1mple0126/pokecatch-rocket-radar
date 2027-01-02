const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');

test('漏采章节末尾和新章前两格时，原生runs及循环证据仍可确认自然过章', () => {
  const ctx = load();
  const before = save({ wildN: 180, adv: { chapter: 0, unlocked: 3, node: 1, runs: 5,
    nodes: [{}, {}, {}, {}, {}], loops: [0, 1] } });
  const track = { scope: ctx.PCG_BERRIES.scope(before), lastBase: 180,
    origin: ctx.PCG_TRACKING_CONTROLLER.anchor(before) };
  const after = { ...before, wildN: 183, adv: { ...before.adv, chapter: 1, node: 3, runs: 6 } };
  assert.equal(ctx.PCG_TRACKING_CONTROLLER.source(track, after, 183), true);
  for (const adv of [{ ...after.adv, runs: 5 }, { ...after.adv, runs: 7 },
    { ...after.adv, chapter: 2 }, { ...after.adv, loops: [1] }, { ...after.adv, zone: {} }]) {
    assert.equal(ctx.PCG_TRACKING_CONTROLLER.source(track, { ...after, adv }, 183), false);
  }
  assert.equal(ctx.PCG_TRACKING_CONTROLLER.source(track, after, 179), false);
});

test('合法入图窗口保留空洞，相同物种优先较早的安全路线', () => {
  const ctx = load();
  const rows = ctx.PCG_ROUTING.build(save({ adv: { chapter: 0, unlocked: 0 } }), 90, 100, {
    nodes: () => Array.from({ length: 7 }, (_, j) => ({ j })),
    predict: n => ({ candidates: [{ id: [2, 3, 5, 6].includes(n.j) ? 25 : 1, probability: 1 }] })
  });
  const row = rows.find(r => r.id === 25);
  assert.deepEqual(Array.from(row.entries), [94, 95, 97, 98]);
  assert.equal(row.entryK, 94);
  assert.equal(row.safe, true);
  assert.equal(ctx.PCG_ROUTING.trackState({ ...row, K: 100, contextKey: 'a' }, 96, 'a'), 'pending');
  assert.equal(ctx.PCG_ROUTING.trackState({ ...row, K: 100, contextKey: 'a' }, 97, 'a'), 'ready');
});

test('野怪出现不等于捕获结算，未知战斗与奖励保持等待', () => {
  const ctx = load(), round = ctx.PCG_TRACKING_CONTROLLER.round, track = { K: 100 };
  for (const adv of [{ battle: { wk: 100 } }, { battle: {} }, { event: {} }, { reward: {} }]) {
    assert.equal(round(track, freeze(save({ wildN: 101, adv })), 101), 'settling');
  }
  assert.equal(round(track, save({ adv: { battle: { wk: 101 } } }), 102), 'ended');
  assert.equal(round(track, save({ adv: {} }), 101), 'ended');
  assert.equal(round(track, save({ adv: { capture: { on: true, target: 'new', shiny: true } } }), 101), 'ended');
});

function harness() {
  let current = freeze(save()), enabled = true, locked = false, resolvePrepare;
  const clicks = [], doc = { hidden: false, querySelector: () => null };
  let refreshes = 0;
  const ctx = load({ document: doc });
  let track = { id: 25, K: 110, chId: 0, j: 10, entryK: 100, entries: [100, 101], probability: 1, safe: true,
    scope: ctx.PCG_BERRIES.scope(current), lastBase: 100, tier: 0 };
  ctx.PCG_SAVE.read = () => current;
  ctx.PCG_MAP_ACTIONS.prepare = () => new Promise(resolve => { resolvePrepare = resolve; });
  ctx.PCG_MAP_ACTIONS.commit = (p, valid, confirm) => {
    if (!valid(current)) return { clicked: false };
    clicks.push(p.chId);
    current = freeze({ ...current, adv: { chapter: 0, unlocked: 101, node: 0 }, wildN: 101 });
    const plan = confirm(current); return { clicked: true, ok: !!plan, plan };
  };
  ctx.PCG_TRACKING.evaluate = () => ({ state: 'ready' });
  ctx.PCG_TRACKING.landing = (t, s, base) => t.entries.includes(base) ? { j: t.K - base, entryK: base } : null;
  ctx.PCG_TRACKING.landed = ctx.PCG_TRACKING.landing;
  const runner = ctx.PCG_TRACKING_RUNNER.create({ getTrack: () => track, enabled: () => enabled,
    busy: () => locked, lock: value => { locked = value; }, refresh: () => { refreshes++; } });
  return { ctx, runner, doc, clicks, track, set: s => { current = freeze(s); }, get: () => current,
    stop: () => { enabled = false; runner.cancel(); }, replace: () => { track = { ...track }; runner.cancel(); },
    refreshes: () => refreshes,
    ready: async () => { resolvePrepare({ chId: 0 }); await new Promise(resolve => setImmediate(resolve)); } };
}

test('导航期间推进到同物种另一合法落点，点击后只校准插件计划', async () => {
  const h = harness(); h.runner.pulse();
  h.set({ ...h.get(), wildN: 101 }); await h.ready(); h.runner.pulse();
  assert.deepEqual(h.clicks, [0]);
  assert.equal(h.track.restarted, true); assert.equal(h.track.j, 9);
  assert.equal(h.get().wildN, 101);
});

test('临界期导航前或提交前条件失效立即合并重算，不等下次界面定时器', async () => {
  for (const phase of ['before', 'commit']) {
    const h = harness();
    if (phase === 'commit') {
      h.ctx.PCG_MAP_ACTIONS.commit = () => ({ clicked: false, reason: '条件变化' });
      h.runner.pulse();
      h.ctx.PCG_TRACKING.evaluate = () => ({ state: 'paused', recoverable: true, reason: '天气变化' });
      await h.ready();
    } else {
      h.ctx.PCG_TRACKING.evaluate = () => ({ state: 'paused', recoverable: true, reason: '天气变化' });
      h.runner.pulse(); h.runner.pulse();
    }
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(h.refreshes(), 1, phase);
    assert.equal(h.runner.critical, false); assert.deepEqual(h.clicks, []);
  }
});

test('导航迟到、停止、换目标、后台、账号及外部章节变化都取消旧回调', async () => {
  for (const action of [h => h.set({ ...h.get(), wildN: 102 }), h => h.stop(), h => h.replace(),
    h => { h.doc.hidden = true; }, h => h.set({ ...h.get(), trainer: { id: 99, since: 1 } }),
    h => h.set({ ...h.get(), adv: { chapter: 1, unlocked: 101 } })]) {
    const h = harness(); h.runner.pulse(); action(h); await h.ready(); h.runner.pulse();
    assert.deepEqual(h.clicks, []);
  }
});

test('当前战斗未结束时不提交，点击后落点不符不反复补点', async () => {
  const h = harness(); h.runner.pulse();
  h.set({ ...h.get(), adv: { ...h.get().adv, battle: { wk: 99 } } });
  await h.ready(); h.runner.pulse();
  assert.match(h.runner.message, /战斗/);
  assert.deepEqual(h.clicks, []);
  h.set({ ...h.get(), adv: { ...h.get().adv, battle: null } });
  h.ctx.PCG_MAP_ACTIONS.commit = () => { h.clicks.push(0); return { clicked: true, ok: false }; };
  h.runner.pulse(); h.runner.pulse();
  assert.deepEqual(h.clicks, [0]); assert.match(h.track.failure, /落点未通过/);
});

test('同步提交读取原按钮实际回收后的序号，弹窗和遮挡时不点击', () => {
  let snapshot = freeze(save({ wildN: 100, adv: { chapter: 0, unlocked: 3, node: 8 } })), modal = false;
  const clicks = [], button = { click() { clicks.push(0); snapshot = freeze({ ...snapshot, wildN: 99, adv: { ...snapshot.adv, node: 0 } }); } };
  const doc = { hidden: false, querySelector: selector => {
    if (selector === '#modal-root.open') return modal ? {} : null;
    if (selector === '#screen-map.active') return {};
    if (selector === '.mp-row[data-ch="0"]') return { classList: { contains: c => c === 'sel' } };
    if (selector === '#screen-map .mp-restart[data-restart="0"]') return button;
    return null;
  } };
  const ctx = load({ document: doc }); ctx.PCG_SAVE.read = () => snapshot;
  const result = ctx.PCG_MAP_ACTIONS.commit({ chId: 0 }, s => s.wildN === 100, s => ({ entryK: s.wildN, j: 110 - s.wildN }));
  assert.equal(result.ok, true); assert.equal(result.plan.entryK, 99); assert.equal(result.plan.j, 11);
  modal = true; assert.equal(ctx.PCG_MAP_ACTIONS.commit({ chId: 0 }, () => true, () => true).clicked, false);
  modal = false; button.getBoundingClientRect = () => ({ left: 0, top: 0, width: 40, height: 20 });
  doc.elementFromPoint = () => ({}); button.contains = () => false;
  assert.equal(ctx.PCG_MAP_ACTIONS.commit({ chId: 0 }, () => true, () => true).clicked, false);
  assert.deepEqual(clicks, [0]);
});

test('临界期延后经验果，闪率果优先，退出临界期后再续非关键果', async () => {
  const ctx = load(), catalog = ctx.PCG_BERRIES.catalog;
  const xp = Object.keys(catalog).find(k => catalog[k].family === 'xp' && catalog[k].automatic);
  const shiny = Object.keys(catalog).find(k => catalog[k].family === 'shiny' && catalog[k].automatic);
  const snapshot = freeze(save({ items: { [xp]: 2, [shiny]: 2 } }));
  let critical = true; const used = [];
  const auto = ctx.PCG_BERRY_AUTO.create({ read: () => snapshot, clock: () => 1000,
    allowKey: key => !critical || catalog[key].family !== 'xp', use: async key => { used.push(key); return { ok: true }; } });
  await auto.sync(snapshot); auto.select(xp, true); auto.select(shiny, true);
  await auto.tick(); assert.deepEqual(used, [shiny]);
  assert.equal(auto.shouldHold(snapshot), false);
  critical = false; await auto.tick(); assert.deepEqual(used, [shiny, xp]);
});

test('后台取消迟到导航，回前台仅在剩余合法点重新准备并提交一次', async () => {
  for (const scene of ['恢复', '换章', '跳过', '回退']) {
    const h = harness();
    h.runner.pulse();
    h.doc.hidden = true; h.runner.pulse(); await h.ready();
    assert.deepEqual(h.clicks, []);
    assert.equal(h.track.failure, undefined);
    h.doc.hidden = false;
    h.set({ ...h.get(), wildN: scene === '回退' ? 99 : scene === '跳过' ? 102 : 101,
      adv: { ...h.get().adv, chapter: scene === '换章' ? 1 : h.get().adv.chapter } });
    h.runner.pulse();
    if (scene === '恢复') {
      await h.ready();
      assert.deepEqual(h.clicks, [0]);
      h.runner.pulse();
      assert.deepEqual(h.clicks, [0]);
    } else {
      assert.deepEqual(h.clicks, []);
      if (scene === '跳过') assert.equal(h.track.failure, undefined);
      else assert.match(h.track.failure, /重新选择/);
    }
  }
});

test('战斗覆盖首个入图点，第二个入图点结束战斗后才提交', async () => {
  const h = harness();
  h.set({ ...h.get(), adv: { ...h.get().adv, battle: { wk: 99 } } });
  h.runner.pulse(); await h.ready();
  assert.deepEqual(h.clicks, []);
  h.set({ ...h.get(), wildN: 101, adv: { ...h.get().adv, battle: null } });
  h.runner.pulse(); h.runner.pulse();
  assert.deepEqual(h.clicks, [0]);
});

test('只收起自身遮挡面板，遮挡仍存在或奖励待领时禁止点击', () => {
  let layer = 'panel', collapsed = 0, clicks = 0, current = freeze(save({ adv: { chapter: 0, unlocked: 5, node: 0 } }));
  const button = { click: () => { clicks++; }, contains: () => false,
    getBoundingClientRect: () => ({ width: 50, height: 25, top: 20, left: 10 }) };
  const ctx = load({ document: {
    querySelector: s => s === '#screen-map.active' ? {} : s.includes('.mp-row') ?
      { classList: { contains: value => value === 'sel' } } : s.includes('.mp-restart') ? button : null,
    elementFromPoint: () => layer === 'clear' ? button : { closest: selector => layer === 'panel' && selector === '#pc-hud #pc-panel' }
  } });
  ctx.PCG_SAVE.read = () => current;
  const commit = () => ctx.PCG_MAP_ACTIONS.commit({ chId: 0 }, () => true, () => true, () => { collapsed++; layer = 'other'; });
  assert.match(commit().reason, /遮挡/);
  assert.equal(commit().clicked, false);
  assert.equal(collapsed, 1);
  assert.equal(clicks, 0);
  layer = 'clear';
  const before = current;
  current = freeze({ ...before, adv: { ...before.adv, reward: {} } });
  assert.equal(commit().clicked, false);
  current = before;
  assert.equal(commit().ok, true);
  assert.equal(clicks, 1);
});

test('战斗间隙短于常规定时器时逐帧复核，旧回调不能抢点', async () => {
  for (const stop of [false, true]) {
    const h = harness(), frames = [];
    h.ctx.requestAnimationFrame = fn => frames.push(fn);
    h.set({ ...h.get(), adv: { ...h.get().adv, battle: { kind: 'wild', wk: 99 } } });
    h.runner.pulse(); await h.ready(); h.runner.pulse();
    assert.equal(frames.length, 1);
    assert.deepEqual(h.clicks, []);
    if (stop) h.stop();
    h.set({ ...h.get(), adv: { ...h.get().adv, battle: null } });
    frames.shift()();
    assert.deepEqual(h.clicks, stop ? [] : [0]);
  }
});

test('远期追踪只暂存目标，进入准备窗口后才启动地图导航', async () => {
  const h = harness();
  h.track.deferred = true;
  h.runner.pulse();
  assert.equal(h.runner.critical, false);
  assert.equal(h.runner.message, '');
  h.track.deferred = false;
  h.runner.pulse();
  assert.equal(h.runner.critical, true);
  await h.ready();
});

test('已绑定路线但尚未导航时持续记录来源末尾，正常自然跨章不误停', () => {
  const h = harness();
  Object.assign(h.track, { K: 180, entryK: 170, entries: [170, 171], deferred: false });
  h.set({ ...h.get(), adv: { chapter: 0, unlocked: 3, node: 1, runs: 0,
    nodes: [{ type: 'wild' }, { type: 'wild' }, { type: 'gym' }], loops: [0, 1] } });
  h.track.origin = h.ctx.PCG_TRACKING_CONTROLLER.anchor(h.get());
  h.runner.pulse();
  h.set({ ...h.get(), wildN: 101, adv: { ...h.get().adv, node: 2 } }); h.runner.pulse();
  assert.equal(h.track.origin.node, 2);
  assert.equal(h.track.lastBase, 101);
  h.set({ ...h.get(), adv: { ...h.get().adv, chapter: 1, node: 0, runs: 1 } }); h.runner.pulse();
  assert.equal(h.track.failure, undefined);
  assert.equal(h.track.origin.chapter, 1);
  assert.deepEqual(h.clicks, []);
});

test('交接暂无候选和窄窗口等待仍观察来源，正常跨章后等待，不执行旧入口', () => {
  for (const flags of [{ handoffPending: true }, { safe: false, riskPaused: true }]) {
    const h = harness(); Object.assign(h.track, flags);
    h.set({ ...h.get(), adv: { chapter: 0, unlocked: 3, node: 1, runs: 0,
      nodes: [{ type: 'wild' }, { type: 'wild' }, { type: 'gym' }], loops: [0, 1] } });
    h.track.origin = h.ctx.PCG_TRACKING_CONTROLLER.anchor(h.get());
    h.runner.pulse();
    h.set({ ...h.get(), wildN: 101, adv: { ...h.get().adv, node: 2 } }); h.runner.pulse();
    h.set({ ...h.get(), adv: { ...h.get().adv, chapter: 1, node: 0, runs: 1 } }); h.runner.pulse();
    assert.equal(h.track.failure, undefined);
    assert.equal(h.track.origin.chapter, 1);
    assert.equal(h.runner.critical, false);
    assert.deepEqual(h.clicks, []);
    h.set({ ...h.get(), wildN: 99 }); h.runner.pulse();
    assert.match(h.track.failure, /回退/);
  }
});

test('同章跑完一圈时节点可归零，场次没增加或真实回退仍停止', async () => {
  for (const [runs, wildN, ok] of [[6, 101, true], [5, 101, false], [6, 99, false]]) {
    const h = harness();
    h.set({ ...h.get(), adv: { ...h.get().adv, node: 12, runs: 5, battle: { wk: 99 } } });
    h.runner.pulse(); await h.ready();
    h.set({ ...h.get(), wildN, adv: { ...h.get().adv, node: 0, runs, battle: null } });
    h.runner.pulse();
    assert.deepEqual(h.clicks, ok ? [0] : []);
    if (!ok) assert.match(h.track.failure, /进度/);
  }
});

test('环境变化后逐点核对剩余窗口，不用已失效的点，也不漏掉稍后的合法点', () => {
  const ctx = load(), s = freeze(save()), track = freeze({ id: 25, chId: 0, K: 110, j: 10, entryK: 100,
    entries: [100, 101, 103], scope: ctx.PCG_BERRIES.scope(s), safe: true, lastBase: 99, contextKey: 'old', probability: 1, tier: 0 });
  const engine = { cacheKey: () => 'new', nodes: () => Array.from({ length: 11 }, (_, j) => j + 1),
    predict: n => ({ candidates: [{ id: n === 10 ? 25 : 1, probability: 1 }] }) };
  const result = ctx.PCG_TRACKING.evaluate(track, s, 100, engine);
  assert.equal(result.state, 'pending');
  assert.deepEqual(Array.from(result.plan.entries), [101]);
  assert.equal(result.plan.j, 9);
  assert.equal(ctx.PCG_TRACKING.evaluate(track, s, 101, engine).state, 'ready');
  assert.equal(ctx.PCG_TRACKING.evaluate(track, s, 102, engine).state, 'paused');
  assert.equal(ctx.PCG_TRACKING.evaluate(track, s, 104, engine).state, 'missed');
});

test('远期 K 暂存精灵，重算到导航窗口且命中已核验点才绑定路线', () => {
  const ctx = load(), saveData = freeze(save()), scope = ctx.PCG_BERRIES.scope(saveData);
  const track = { id: 25, name: '皮卡丘', K: 800, chId: 0, entryK: 790, entries: [790, 791],
    entryPool: [790, 791], probability: 0.5, safe: true, deferred: true, tier: 0,
    contextKey: 'old', scope, lastBase: 100 };
  let predictions = 0;
  const engine = { cacheKey: () => 'new', nodes: () => [{}], predict: () => { predictions++; return null; } };
  const pending = ctx.PCG_TRACKING.evaluate(track, saveData, 100, engine);
  assert.equal(pending.state, 'deferred');
  assert.equal(predictions, 0);
  const row = { id: 25, probability: 0.5, routes: [
    { id: 25, probability: 0.5, chId: 1, j: 10, entryK: 790 },
    { id: 25, probability: 0.5, chId: 1, j: 9, entryK: 791 }
  ] };
  assert.equal(ctx.PCG_TRACKING.resolveDeferred(track, null, 786, 5, 'new'), null);
  assert.equal(ctx.PCG_TRACKING.resolveDeferred(track, row, 786, 3, 'new'), null);
  const resolved = ctx.PCG_TRACKING.resolveDeferred(track, row, 786, 5, 'new');
  assert.equal(resolved.deferred, false);
  assert.equal(resolved.chId, 1);
  assert.deepEqual(Array.from(resolved.entries), [790, 791]);
});

test('远期目标条件暂时消失时保留目标，候选恢复后允许重新确认', () => {
  const ctx = load(), saveData = freeze(save()), scope = ctx.PCG_BERRIES.scope(saveData);
  const track = { id: 25, K: 800, entryK: 790, entries: [790, 791], entryPool: [790, 791],
    probability: 0.5, safe: true, deferred: true, tier: 0, contextKey: 'a', scope, lastBase: 100 };
  assert.equal(ctx.PCG_TRACKING.evaluate(track, saveData, 500, { cacheKey: () => 'b' }).state, 'deferred');
  assert.equal(track.id, 25);
});

test('远期目标进入窗口时选择当前可用路线，不被更远的高概率路线占用', () => {
  const ctx = load(), s = freeze(save()), track = { id: 25, K: 800, entryK: 790,
    entries: [790, 791], entryPool: [790, 791], probability: 0.5, safe: true,
    deferred: true, scope: ctx.PCG_BERRIES.scope(s) };
  const row = { id: 25, routes: [
    { id: 25, probability: 0.9, chId: 2, j: 40, entryK: 760 },
    { id: 25, probability: 0.6, chId: 1, j: 10, entryK: 790 },
    { id: 25, probability: 0.6, chId: 1, j: 9, entryK: 791 }
  ] };
  const result = ctx.PCG_TRACKING.resolveDeferred(track, row, 786, 5, 'fresh');
  assert.equal(result.chId, 1);
  assert.equal(result.entryK, 790);
});

test('点击后首格已经遇敌时据实校准，只接受与提交序号吻合的首场普通野怪', async () => {
  for (const scene of ['普通', '序号不同', '计数不同', '训练师', '奖励', '节点不同']) {
    const clicks = [];
    let current = freeze(save({ adv: { chapter: 1, node: 8, unlocked: 2 } }));
    const button = { click() {
      clicks.push(0);
      const battle = { kind: scene === '训练师' ? 'trainer' : 'wild', wk: scene === '序号不同' ? 99 : 100 };
      current = freeze({ ...current, wildN: scene === '计数不同' ? 102 : 101,
        adv: { ...current.adv, chapter: 0, node: scene === '节点不同' ? 1 : 0, battle, reward: scene === '奖励' } });
    } };
    const ctx = load({ document: { querySelector: sel => sel === '#screen-map.active' ? {} :
      sel.includes('.mp-row') ? { classList: { contains: c => c === 'sel' } } : sel.includes('.mp-go') ? button : null } });
    ctx.PCG_SAVE.read = () => current;
    ctx.PCG_ENCOUNTERS.create = () => ({ cacheKey: () => 'clear', nodes: () => Array(11).fill({}),
      predict: () => ({ candidates: [{ id: 25, probability: 1 }] }) });
    const track = { id: 25, K: 110, j: 10, chId: 0, tier: 0, entries: [100, 101], entryK: 100, safe: true,
      lastBase: 100, scope: ctx.PCG_BERRIES.scope(current), probability: 1, contextKey: 'clear' };
    const runner = ctx.PCG_TRACKING_RUNNER.create({ getTrack: () => track, enabled: () => true, busy: () => false, lock() {} });
    runner.pulse();
    await new Promise(resolve => setImmediate(resolve));
    runner.pulse();
    assert.deepEqual(clicks, [0]);
    if (scene === '普通') {
      assert.equal(track.restarted, true);
      assert.equal(track.entryK, 100);
      assert.equal(track.j, 10);
    } else assert.match(track.failure, /落点未通过/);
  }
});

test('真弹窗关闭后，远离窗口时也清除等待提示，不提前导航', () => {
  const h = harness();
  let open = true;
  h.doc.querySelector = s => open && s === '#modal-root.open' ? {} : null;
  Object.assign(h.track, { K: 220, entries: [210, 211], entryK: 210 });
  h.runner.pulse();
  open = false;
  h.runner.pulse();
  assert.equal(h.runner.message, '');
  assert.equal(h.runner.critical, false);
  assert.deepEqual(h.clicks, []);
});

test('普通浮窗不阻塞地图，原生弹窗在首点阻塞，关闭后只在剩余合法点提交', async () => {
  const h = harness(), container = {}, floating = {};
  let open = true;
  h.doc.getElementById = id => id === 'modal-root' ? container : null;
  h.doc.querySelectorAll = selector => [
    ...(open && selector.includes('#modal-root.open') ? [container] : []),
    ...(selector.split(',').some(part => part.trim() === '.modal') ? [floating] : [])
  ];
  h.runner.pulse();
  assert.match(h.runner.message, /弹窗/);
  assert.equal(h.runner.critical, false);
  open = false;
  h.set({ ...h.get(), wildN: 101 });
  h.runner.pulse();
  assert.equal(h.runner.critical, true);
  await h.ready(); h.runner.pulse();
  assert.deepEqual(h.clicks, [0]);
  assert.equal(h.track.entryK, 101);
});

test('取消未完成的地图准备立即释放动作锁，旧回调不能解除新任务的锁或点击', async () => {
  const h = harness(), pending = [];
  h.ctx.PCG_MAP_ACTIONS.prepare = (id, valid) => new Promise(resolve => pending.push({ resolve, valid }));
  h.runner.pulse();
  assert.equal(h.runner.busy, true);
  h.runner.cancel();
  assert.equal(h.runner.busy, false);
  assert.equal(pending[0].valid(), false);
  h.runner.pulse();
  assert.equal(pending.length, 2);
  pending[0].resolve({ chId: 0 });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.runner.busy, true);
  assert.deepEqual(h.clicks, []);
  pending[1].resolve({ chId: 0 });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.runner.busy, false);
  assert.deepEqual(h.clicks, [0]);
});

test('地图准备不返回时有超时与重试，迟到准备不可点击或阻塞后续动作', async () => {
  const h = harness(), pending = [], locks = [];
  let now = 0;
  h.ctx.PCG_MAP_ACTIONS.prepare = (id, valid) => new Promise(resolve => pending.push({ resolve, valid }));
  const runner = h.ctx.PCG_TRACKING_RUNNER.create({ getTrack: () => h.track, enabled: () => true,
    busy: () => locks.at(-1), lock: value => locks.push(value), clock: () => now });
  runner.pulse();
  now = 6000; runner.pulse();
  assert.equal(runner.busy, false);
  assert.equal(locks.at(-1), false);
  assert.match(runner.message, /超时/);
  assert.equal(pending[0].valid(), false);
  now = 7500; runner.pulse();
  assert.equal(pending.length, 2);
  pending[0].resolve({ chId: 0 });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(runner.busy, true);
  assert.deepEqual(h.clicks, []);
  runner.cancel();
  pending[1].resolve({ chId: 0 });
  await new Promise(resolve => setImmediate(resolve));
});

test('原生探针仍在线但快照不可用时只在尚未调用的前提下回退地图按钮', async () => {
  const h = harness(), modes = [];
  h.ctx.PCG_NATIVE_NAVIGATION.available = () => true;
  h.ctx.PCG_MAP_ACTIONS.prepare = async (id, valid, collapse, report, useNative) => {
    modes.push(useNative); return { chId: id, native: useNative };
  };
  const originalCommit = h.ctx.PCG_MAP_ACTIONS.commit;
  h.ctx.PCG_MAP_ACTIONS.commit = (prepared, ...args) => prepared.native
    ? { clicked: false, unavailable: true, reason: '原生快照不可用' } : originalCommit(prepared, ...args);
  h.runner.pulse();
  await new Promise(resolve => setImmediate(resolve));
  h.runner.pulse();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(modes, [true, false]);
  assert.deepEqual(h.clicks, [0]);
  assert.equal(h.track.restarted, true);
});

test('前台地图准备后被游戏重绘切走，仍在合法窗口时重新准备而非一直等待', async () => {
  const h = harness();
  let count = 0;
  h.ctx.PCG_MAP_ACTIONS.prepare = async id => { count++; return { chId: id }; };
  const commit = h.ctx.PCG_MAP_ACTIONS.commit;
  h.ctx.PCG_MAP_ACTIONS.commit = (...args) => count === 1
    ? { clicked: false, reprepare: true, reason: '地图页已重绘' } : commit(...args);
  h.runner.pulse(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(count, 1);
  h.runner.pulse(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(count, 2);
  assert.deepEqual(h.clicks, [0]);
});

test('地图目标按钮在屏幕外时先滚动再命中检查，第三方遮挡仍不能点击', () => {
  for (const overlay of [false, true]) {
    let scrolled = false, clicks = 0;
    const current = freeze(save({ adv: { chapter: 0, unlocked: 3, node: 0 } }));
    const button = { disabled: false, contains: () => false, scrollIntoView() { scrolled = true; },
      getBoundingClientRect: () => ({ width: 80, height: 30, top: scrolled ? 100 : 1500, left: 10 }),
      click() { clicks++; } };
    const ctx = load({ innerWidth: 1280, innerHeight: 800, document: {
      querySelector: selector => selector === '#screen-map.active' ? {} : selector.includes('.mp-row')
        ? { classList: { contains: key => key === 'sel' } } : selector.includes('.mp-restart') ? button : null,
      elementFromPoint: () => scrolled && !overlay ? button : null
    } });
    ctx.PCG_SAVE.read = () => current;
    const result = ctx.PCG_MAP_ACTIONS.commit({ chId: 0 }, () => true, () => true);
    assert.equal(scrolled, true);
    assert.equal(result.clicked, !overlay);
    assert.equal(clicks, overlay ? 0 : 1);
  }
});

test('实际落点不同只允许下一不同入口一次同目标重试，当前入口不重复调用',async()=>{
 const h=harness(),c=h.ctx;
 h.track.entries=[100,101,102];h.track.entryPool=[100,101,102];
 c.PCG_ENCOUNTERS.create=()=>({cacheKey:()=> 'actual',nodes:()=>Array(12).fill({}),predict:()=>({id:25})});
 c.PCG_ACTUAL_ODDS.create=()=>({eligible:()=>true});
 c.PCG_CAPTURE_OUTCOME.evaluate=()=>({state:'catch'});
 c.PCG_TRACKING.landed=(_t,_s,b)=>({entryK:b,j:110-b,landingUnverified:true,landingIndex:9,landingSpecies:[115]});
 h.runner.pulse();await h.ready();h.runner.pulse();
 assert.deepEqual(h.actions||h.clicks,[0]);assert.equal(h.track.restarted,false);
 assert.equal(h.track.id,25);assert.equal(h.track.K,110);assert.equal(h.track.entryK,102);assert.equal(h.track.paddingHandedOff,true);assert.equal(h.track.landingRecoveryUsed,true);
 h.runner.pulse();assert.deepEqual(h.clicks,[0]);
 // Even if another plan later identifies a mismatch, the one-shot budget is not reset.
 assert.equal(c.PCG_TRACKING.landingRetry(h.track,{entryK:101,landingUnverified:true,landingIndex:9,landingSpecies:[115]},h.get()),null);
});

test('原生9cd/cd5：普通训练家/尾馆主在授权刷法截点外可直接重开，K不回退',()=>{
 const {harness}=require('./native-navigation-harness.cjs');
 for(const build of ['9cd34683c1','cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417'])for(const kind of ['trainer','gym']){
  const h=harness({build});h.native.navigator={onLine:true};Object.assign(h.namespace,{Cloud:{checking:false},Adventure:{simulating:false},CatchUp:{held:false,busy:false,pending:false,launching:false}});const state=h.get(),nodes=[{type:'wild'},{type:kind}];
  h.set({...state,adv:{...state.adv,chapter:1,node:1,nodes,battle:{kind,enemies:[{id:25,shiny:false}]}}});
  h.enter(()=>h.set({...h.get(),adv:{...h.get().adv,chapter:1,node:0,battle:null}}));
  const c=h.bridge.commit(1,()=>true,(s,wk)=>({entryK:wk??s.wildN}),'opening');
  assert.equal(c.ok,true,kind);assert.deepEqual(h.calls,[['restart',1]]);assert.equal(h.get().wildN,state.wildN);
 }
});
test('其他原生活动/野战/截点内/收益模式/未知构建及账号失权仍不得借垫步用途跳过',()=>{
 const {harness}=require('./native-navigation-harness.cjs');
 for(const mode of ['wild','middle','pending','event','reward','special','wk','unknown','income','none','lost','cloud','unknownSync']){
  const h=harness({build:mode==='unknown'?'123abc':'9cd34683c1'}),s=h.get(),kind=mode==='wild'?'wild':'trainer';h.native.navigator={onLine:true};Object.assign(h.namespace,{Cloud:{checking:false},Adventure:{simulating:false},CatchUp:{held:false,busy:false,pending:false,launching:false}});if(mode==='unknownSync')delete h.namespace.CatchUp.pending;
  const nodes=[{type:'wild'},{type:kind}];if(mode==='middle')nodes.push({type:'wild'});
  const a={...s.adv,chapter:1,node:1,nodes,battle:{kind}};
  if(['pending','event','reward'].includes(mode))a[mode]={};if(mode==='special')nodes[1].special=true;
  if(mode==='wk')a.battle.wk=s.wildN-1;
  if(mode==='lost')h.lost(true);if(mode==='cloud')h.namespace.Cloud={checking:true};
  h.set({...s,adv:a});
  const result=h.bridge.commit(1,()=>true,()=>true,mode==='income'?'income':mode==='none'?null:mode==='middle'?'grass':'opening');
  assert.equal(result.clicked,false,mode);assert.equal(h.calls.length,0,mode);
 }
});

test('垫步截点外重开服从原生能力核实，而非新构建文件名',()=>{
 const {harness}=require('./native-navigation-harness.cjs');
 for(const [build,profile,expected] of [['cd5ebdd3b7',null,false],['1234567890','cd5ebdd3b7',true],['1234567890',null,false]]){
  const h=harness({build,beforeCapture(n){n.PCG_GAME_COMPAT={bind:()=>cap=>cap==='padding'?profile:null};}}),s=h.get();
  h.native.navigator={onLine:true};Object.assign(h.namespace,{Cloud:{checking:false},Adventure:{simulating:false},CatchUp:{held:false,busy:false,pending:false,launching:false}});
  h.set({...s,adv:{...s.adv,chapter:1,node:1,nodes:[{type:'wild'},{type:'trainer'}],battle:{kind:'trainer'}}});
  h.enter(()=>h.set({...h.get(),adv:{...h.get().adv,node:0,battle:null}}));
  assert.equal(h.bridge.commit(1,()=>true,()=>true,'opening').clicked,expected);
  assert.equal(h.calls.length,expected?1:0);
 }
});

test('导航同模块旧准备回调到达时，实际公共凭证仍属于当前新准备',async()=>{
 const h=harness(),pending=[],gate=h.ctx.PCG_TASK_RUNTIME.actionGate(),leases=[];
 h.ctx.PCG_MAP_ACTIONS.prepare=(id,valid)=>new Promise(resolve=>pending.push({resolve,valid}));
 const runner=h.ctx.PCG_TRACKING_RUNNER.create({getTrack:()=>h.track,enabled:()=>true,busy:()=>gate.busy,
  lock:(on,value)=>{if(!on)return gate.release(value);const lease=gate.acquire('road',value);if(lease)leases.push(lease);return lease;}});
 runner.pulse();assert.equal(gate.owns(leases[0]),true);
 runner.cancel();assert.equal(gate.busy,false);
 runner.pulse();assert.equal(gate.owns(leases[1]),true);
 pending[0].resolve({chId:0});await new Promise(r=>setImmediate(r));
 assert.equal(gate.owns(leases[1]),true);assert.deepEqual(h.clicks,[]);
 runner.cancel();pending[1].resolve({chId:0});await new Promise(r=>setImmediate(r));
 assert.equal(gate.busy,false);assert.deepEqual(h.clicks,[]);
});

// Real map adapter entry: only the native game's response is simulated; production prepare/commit and port arbitration run unchanged.
function coordinatedMap(runtime,storage){
  let current=freeze(save({wildN:100,adv:{chapter:0,node:3,runs:0,unlocked:20}})),calls=[],mode='ok',now=1000,valid=true;
  const ctx=load({document:{hidden:false,querySelector:()=>null,querySelectorAll:()=>[]},setTimeout,clearTimeout});
  const scope='1700000000:42|all';
  ctx.PCG_SAVE.read=()=>current;
  ctx.PCG_NATIVE_NAVIGATION.read=()=>current;ctx.PCG_NATIVE_NAVIGATION.available=()=>true;ctx.PCG_NATIVE_NAVIGATION.liveScope=()=>scope;
  ctx.PCG_NATIVE_NAVIGATION.commit=(ch,v,c)=>{
    if(!v(current))return {clicked:false,reason:'落点变化'};
    calls.push(ch);
    if(mode==='unknown')return {clicked:true,ok:false};
    current=freeze({...current,adv:{...current.adv,chapter:ch,node:0,runs:current.adv.runs+1}});
    const plan=c(current);return {clicked:true,ok:!!plan,plan};
  };
  const client=require('../operation-client.js').create(runtime,{module:'road'}),coordinator=ctx.PCG_MAP_ACTIONS.createCoordinator({coordinate:client,storage,read:()=>current,nativeScope:()=>ctx.PCG_NATIVE_NAVIGATION.liveScope(),clock:()=>now});
  const track={K:110,scope:ctx.PCG_BERRIES.scope(current)};
  return {ctx,scope,client,coordinator,track,calls,setMode:v=>mode=v,change:()=>valid=false,advance:n=>now+=n,
    prepare:(kind='road')=>ctx.PCG_MAP_ACTIONS.prepare(1,()=>valid,undefined,()=>{},true,{coordinator,kind,track}),
    commit:p=>ctx.PCG_MAP_ACTIONS.commit(p,()=>valid,s=>({entryK:s.wildN})),current:()=>current,setSave:s=>{current=freeze(s);}};
}
function mapRuntime(){
 const mem={},storage={async get(k){return {[k]:structuredClone(mem[k])};},async set(v){Object.assign(mem,structuredClone(v));}};
 return {mem,storage,runtime:require('./operation-port-fixture.cjs').runtime(storage)};
}
test('路闪、垫步与返回共用写前保护，进图临界同步，无后台等待；同账号另一模块不能插入',async()=>{
 const h=mapRuntime(),a=coordinatedMap(h.runtime,h.storage),other=require('../operation-client.js').create(h.runtime,{module:'berry'});
 const blocker=await other.hold(a.scope);assert.equal(await a.prepare(),null);await blocker.release();
 for(const kind of ['road','padding','return']){
  const p=await a.prepare(kind);assert.ok(p?.operation?.alive());
  const k=a.ctx.PCG_MAP_ACTIONS.journalKey(a.scope);assert.equal(h.mem[k].kind,kind);
  assert.equal((await other.run(a.scope,()=>assert.fail('已有进图凭证'))).acquired,false);
  const result=a.commit(p);assert.equal(result.ok,true);assert.equal(a.calls.at(-1),1);
  await p.operation.close();assert.equal(h.mem[k],null);
 }
 assert.equal(a.calls.length,3);
});
test('临界条件变化和凭证过期不点击；未知结果阻止另标签重开，手动解除不自动重发',async()=>{
 const h=mapRuntime(),a=coordinatedMap(h.runtime,h.storage),b=coordinatedMap(h.runtime,h.storage),k=a.ctx.PCG_MAP_ACTIONS.journalKey(a.scope);
 const p=await a.prepare();a.change();assert.equal(a.commit(p).clicked,false);await p.operation.close();assert.equal(h.mem[k],null);
 const q=await b.prepare('padding');b.advance(12001);assert.equal(b.commit(q).clicked,false);await q.operation.close();assert.equal(h.mem[k],null);assert.equal(b.calls.length,0);
 const c=coordinatedMap(h.runtime,h.storage);c.setMode('unknown');const z=await c.prepare('return');assert.equal(c.commit(z).clicked,true);await z.operation.close();assert.ok(h.mem[k]);assert.equal(c.calls.length,1);
 assert.equal(await b.prepare(),null);assert.equal(b.calls.length,0);
 const rec=await b.coordinator.peek();assert.equal(rec.id,h.mem[k].id);assert.equal(await b.coordinator.reset({...rec,chId:2}),false);assert.equal(await b.coordinator.reset(rec),true);assert.equal(h.mem[k],null);assert.equal(b.calls.length,0);
});
test('准备后跨标签连接断开，旧凭证不进入地图、不清除另一标签记录',async()=>{
 const h=mapRuntime(),a=coordinatedMap(h.runtime,h.storage),b=coordinatedMap(h.runtime,h.storage),k=a.ctx.PCG_MAP_ACTIONS.journalKey(a.scope);
 const p=await a.prepare();const before=h.mem[k];await a.client.cancel();assert.equal(a.commit(p).clicked,false);await p.operation.close();assert.equal(a.calls.length,0);
 assert.equal(h.mem[k].id,before.id);assert.equal(await b.prepare(),null);assert.equal(b.calls.length,0);
 assert.equal(await b.coordinator.reset(before),true);
 const q=await b.prepare();await p.operation.close();assert.equal(q.operation.alive(),true);await q.operation.close();
});

test('仅原捕获后返回的确切晚到章节证据允许清理；首页解除保护需要可信操作且保持暂停',async()=>{
 const h=mapRuntime(),a=coordinatedMap(h.runtime,h.storage),k=a.ctx.PCG_MAP_ACTIONS.journalKey(a.scope);
 a.setMode('unknown');const p=await a.prepare('return');assert.equal(a.commit(p).clicked,true);await p.operation.close();
 const r=h.mem[k];assert.equal(await a.coordinator.reconcileReturn(r,101),false);
 a.setSave({...a.current(),wildN:101,adv:{...a.current().adv,chapter:1,node:0}});
 assert.equal(await a.coordinator.reconcileReturn({...r,id:'过期'},101),false);
 assert.equal(await a.coordinator.reconcileReturn(r,101),true);assert.equal(h.mem[k],null);
 const b=coordinatedMap(h.runtime,h.storage);b.setMode('unknown');const q=await b.prepare();b.commit(q);await q.operation.close();
 const fields=Object.fromEntries(['pc-road-execution-recovery','pc-road-execution-reason','pc-road-execution-reset'].map(k=>[k,{}]));let pauses=0,changes=0;
 const ui=b.ctx.PCG_ROAD_DIAGNOSTIC.bindExecutionRecovery(k=>fields[k],b.coordinator,{pause:()=>pauses++,notice:()=>{},changed:()=>changes++,clock:()=>2000});
 ui.sync(b.current());await new Promise(setImmediate);assert.equal(ui.blocked,true);assert.equal(fields['pc-road-execution-recovery'].hidden,false);
 await fields['pc-road-execution-reset'].onclick({isTrusted:false});assert.equal(pauses,0);assert.ok(h.mem[k]);
 await fields['pc-road-execution-reset'].onclick({isTrusted:true});assert.equal(pauses,1);assert.equal(changes,1);assert.equal(ui.blocked,false);assert.equal(h.mem[k],null);assert.equal(b.calls.length,1);
});

test('原生桥在巨人首草变体结算后允许前段草重开，保留全部草及特殊战斗',()=>{
 const {harness}=require('./native-navigation-harness.cjs');
 for(const [type,policy,event,ok] of [['wild','opening',false,true],['item','opening',false,true],['wild','grass',false,false],['wild','opening',true,false]]){
  const h=harness({build:'a1d85fb417'});h.native.navigator={onLine:true};
  Object.assign(h.namespace,{Cloud:{checking:false},Adventure:{simulating:false},CatchUp:{held:false,busy:false,pending:false,launching:false}});
  h.namespace.STORY.CHAPTERS[83]={};
  const state=h.get(),nodes=[{type:'heal'},{type,phenom:'grass'},{type:'trainer',event},{type:'wild'}];
  h.set({...state,adv:{...state.adv,chapter:83,unlocked:83,node:2,nodes,battle:{kind:'trainer',enemies:[{id:25,shiny:false}]}}});
  h.enter(()=>h.set({...h.get(),adv:{...h.get().adv,node:0,battle:null}}));
  const result=h.bridge.commit(83,()=>true,s=>({entryK:s.wildN}),policy);
  assert.equal(!!result.ok,ok,JSON.stringify(result));assert.equal(h.calls.length,Number(ok));assert.equal(h.get().wildN,state.wildN);
 }
});

test('巨人单章循环漏采多轮仍保持同一目标；真实轮次、K、账号回退不观察',()=>{
 const c=load(),a=save({wildN:179000,accountRevision:1,adv:{chapter:83,node:18,runs:8,unlocked:83,nodes:Array(30).fill({type:'wild'}),loops:[83]}});
 const track={K:179245,id:587,scope:c.PCG_BERRIES.scope(a),lastBase:a.wildN,origin:c.PCG_TRACKING_CONTROLLER.anchor(a)};
 const b={...a,wildN:179063,adv:{...a.adv,node:9,runs:11}};
 const ctl=c.PCG_TRACKING_CONTROLLER; assert.equal(ctl.observe(track,b,b.wildN),true);assert.equal(track.K,179245);assert.equal(track.id,587);assert.equal(track.origin.node,9);
 for(const v of [{...b,adv:{...b.adv,node:25,runs:10}},{...b,wildN:179062},{...b,accountRevision:2},{...b,adv:{...b.adv,node:0,runs:11}},{...b,wildN:179065,adv:{...b.adv,node:0,runs:14,loops:[]}}]){
  assert.equal(ctl.observe(track,v,v.wildN),false);assert.equal(track.lastBase,179063);
 }
 assert.equal(c.PCG_TRACKING_RECOVERY.sourceFailure(track,{...b,accountRevision:2},b.wildN),'source-unsafe');
 assert.equal(c.PCG_TRACKING_RECOVERY.sourceFailure(track,{...b,adv:{...b.adv,runs:10}},b.wildN),'source-unsafe');
 track.failure='结果待核对';assert.equal(ctl.observe(track,b,b.wildN),false);
});

test('多丽米亚截图：同轮5164节点7→0且K未退，强制双读后同K重规划，不使用旧入图窗口',()=>{
 const c=load(),C=c.PCG_TRACKING_CONTROLLER,origin=save({wildN:179225,accountRevision:2,adv:{chapter:83,unlocked:83,node:7,runs:5164,nodes:Array(20).fill({type:'wild'}),loops:[83],paddingRuleVerified:true}});
 const target={id:676,K:179245,lastBase:179225,scope:c.PCG_BERRIES.scope(origin),origin:C.anchor(origin),safe:true,entries:[179225],tier:0};
 const now={...origin,adv:{...origin.adv,node:0}};
 assert.equal(C.source(target,now,now.wildN),false,'旧逻辑确实会暂停');
 const old=JSON.stringify(now),decision=C.recheck(target,()=>now);assert.equal(decision.kind,'replan');
 C.replan(target,decision.save);assert.equal(target.K,179245);assert.equal(target.id,676);assert.equal(target.origin.node,0);assert.equal(target.origin.runs,5164);
 assert.equal(target.sourceReplanPending,true);assert.equal(target.handoffPending,true);assert.equal(target.riskPaused,true);assert.equal(target.failure,undefined);
 assert.equal(JSON.stringify(now),old);
});
test('来源重新核对：真实K/轮次/账号回退、跨背包、特殊玩法、旧提交未知，不重新规划',()=>{
 const c=load(),C=c.PCG_TRACKING_CONTROLLER,a=save({wildN:100,accountRevision:1,adv:{chapter:0,node:7,runs:5164,unlocked:83,nodes:Array(20).fill({type:'wild'}),loops:[0],paddingRuleVerified:true}});
 const track={id:676,K:120,lastBase:100,scope:c.PCG_BERRIES.scope(a),origin:C.anchor(a)};
 const base={...a,adv:{...a.adv,node:0}};
 for(const b of [{...base,wildN:99},{...base,accountRevision:2},{...base,trainer:{id:99,since:1}},{...base,adv:{...base.adv,runs:5163}},{...base,link:{from:'kanto',to:'unova',side:'to'}},{...base,adv:{...base.adv,chapter:83,unlocked:1}}]){
  assert.equal(C.recheck(track,()=>b).kind,'unsafe');
 }
 assert.equal(C.recheck(track,()=>({...base,adv:{...base.adv,event:{}}})).kind,'wait','特殊玩法仅等待，不能重新规划');
 for(const t of [{...track,failure:'结果待核实'},{...track,restarted:true},{...track,landingRecoveryUsed:true}])assert.equal(C.recheck(t,()=>base).kind,'unsafe');
 assert.equal(C.recheck(track,()=>null).kind,'wait');assert.equal(C.recheck(track,()=>({...base,adv:{...base.adv,paddingRuleVerified:false}})).kind,'wait');
 assert.equal(C.recheck(track,()=>a).kind,'continue');
 const crossed={...base,adv:{...base.adv,chapter:83}};
 assert.equal(C.recheck(track,()=>crossed).kind,'replan','同一背包地区换图应重算同K');
 const eventOrigin={...track,origin:{...track.origin,special:true}};
 assert.equal(C.recheck(eventOrigin,()=>base).kind,'replan','活动完成后重算同K');
 let n=0;assert.equal(C.recheck(track,()=>++n===1?{...base,wildN:101}:base).kind,'wait');
});
test('原生多章普通循环漏采两轮：实际环绕序列一致才接受，无证据的章节或K变化仍阻断',()=>{
 const c=load(),C=c.PCG_TRACKING_CONTROLLER,a=save({wildN:100,adv:{chapter:0,node:7,runs:5164,unlocked:5,nodes:Array(20).fill({type:'wild'}),loops:[0,1],loopKindsKnown:true}});
 const t={scope:c.PCG_BERRIES.scope(a),origin:C.anchor(a),lastBase:100};
 const b={...a,wildN:105,adv:{...a.adv,node:0,runs:5166}};assert.equal(C.source(t,b,105),true);
 for(const v of [{...b,adv:{...b.adv,chapter:1}},{...b,adv:{...b.adv,loopKindsKnown:false}},{...b,adv:{...b.adv,loops:[0,2]}},{...b,wildN:100}])assert.equal(C.source(t,v,v.wildN),false);
});

test('实际 runner 入口复现截图：节点7到0、轮次5164不变、距20场，自动交回同K重算且不点击旧地图',async()=>{
 const h=harness();Object.assign(h.track,{id:676,K:120,entries:[118,119],entryK:118,lastBase:100,origin:null,deferred:false});
 const a={...h.get(),accountRevision:2,adv:{chapter:0,node:7,runs:5164,unlocked:2,nodes:Array(20).fill({type:'wild'}),loops:[0],paddingRuleVerified:true}};
 h.track.origin=h.ctx.PCG_TRACKING_CONTROLLER.anchor(a);h.set({...a,adv:{...a.adv,node:0}});
 let force=0;h.ctx.PCG_NATIVE_NAVIGATION={read(fresh){if(fresh)force++;return h.get();}};
 h.runner.pulse();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(force,2);assert.equal(h.track.failure,undefined);assert.equal(h.track.sourceReplanPending,true);assert.equal(h.track.K,120);assert.equal(h.track.id,676);assert.equal(h.refreshes(),1);assert.deepEqual(h.clicks,[]);
});
