const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');
const oracle = require('./fixtures/capture-oracle.cjs');

test('投球预判标明捕获果依赖、捕获开关与远期复核，不把结论当入包', () => {
  const ctx = load(), current = save({ buffs: { capture: { key: 'golden-razz-berry', until: Date.now() + 60000 } } });
  const row = { id: 572, rate: 255, probability: 1 };
  const result = ctx.PCG_CAPTURE_OUTCOME.evaluate(current, row, 2);
  assert.equal(result.label, '预计投球通过');
  assert.equal(result.dependency, true);
  assert.match(result.note, /依赖/);
  const html = ctx.PCG_HUD_UI.candidate({ ...row, captureOutcome: result }, { pinned: true, state: 'deferred', need: 520 });
  assert.match(html, /pc-capture-result mid/);
  assert.match(html, /按当前加成/);
  assert.match(html, /临近复核/);
  current.adv.capture = { on: false };
  assert.equal(ctx.PCG_CAPTURE_OUTCOME.evaluate(current, row, 2).state, 'unknown');
  const before = ctx.PCG_CAPTURE_OUTCOME.snapshot({ mons: [] }, { id: 572, K: 2 });
  assert.match(ctx.PCG_CAPTURE_OUTCOME.settlement(before, { mons: [] }), /待确认/);
  assert.equal(ctx.PCG_CAPTURE_OUTCOME.settlement(before, { mons: [{ id: 572, wk: 2, uid: 'new', shiny: true }] }), '已核实异色入包');
});

test('单次结果对照原生四次摇球规则，90%失败判定重复仍失败，果子改变结果立即重算', () => {
  const ctx = load(), snapshot = freeze(save());
  for (const [id, rate, legendary] of [[572, 255, false], [573, 60, false], [150, 3, true]]) {
    for (const [key, mult] of [[null, 1], ['razz-berry', 1.25], ['golden-razz-berry', 1.5]]) {
      const current = freeze({ ...snapshot, buffs: key ? { capture: { key, until: Date.now() + 600000 } } : {} });
      for (let K = 0; K < 300; K++) {
        const result = ctx.PCG_CAPTURE_OUTCOME.evaluate(current, { id, rate, probability: 1 }, K);
        assert.equal(result.state === 'catch', oracle.capture(current.trainer, K, rate, mult, legendary));
      }
    }
  }
  const gold = freeze({ ...snapshot, buffs: { capture: { key: 'golden-razz-berry', until: Date.now() + 600000 } } });
  for (let i = 0; i < 20; i++) assert.equal(ctx.PCG_CAPTURE_OUTCOME.evaluate(gold, { id: 572, rate: 255 }, 4).state, 'flee');
  assert.equal(ctx.PCG_CAPTURE_OUTCOME.evaluate(snapshot, { id: 572, rate: 255 }, 2).state, 'flee');
  assert.equal(ctx.PCG_CAPTURE_OUTCOME.evaluate(gold, { id: 572, rate: 255 }, 2).state, 'catch');
});

test('未知条件和特殊捕获不冒充确定结果，阶段概率只条件性展示，不修改冻结存档', () => {
  const ctx = load(), snapshot = freeze(save()), before = JSON.stringify(snapshot);
  for (const row of [{ id: 572, rate: 255, roam: true }, { id: 572, rate: 255, override: true },
    { id: 572, rate: 255, special: true }, { id: 572 }, { id: 572, rate: 255, veiled: true }]) {
    assert.equal(ctx.PCG_CAPTURE_OUTCOME.evaluate(snapshot, row, 0).state, 'unknown');
  }
  for (const K of [-1, NaN, 0.1]) assert.equal(ctx.PCG_CAPTURE_OUTCOME.evaluate(snapshot, { id: 572, rate: 255 }, K).state, 'unknown');
  assert.match(ctx.PCG_CAPTURE_OUTCOME.evaluate(snapshot, { id: 572, rate: 255, probability: 0.3 }, 0).reason, /仅在刷出本阶段/);
  assert.equal(JSON.stringify(snapshot), before);
});

test('列表以结论替代捕获率，保持预计、阶段与条件说明，未知文案转义', () => {
  const ctx = load();
  for (const state of ['catch', 'flee', 'unknown']) {
    const label = { catch: '可捕获', flee: '会脱球', unknown: '待核对' }[state];
    const html = ctx.PCG_HUD_UI.candidate({ id: 572, name: '泡沫栗鼠', probability: 0.3, captureChance: 0.9,
      captureOutcome: { state, label, reason: '先战胜<script>' } }, { chapter: '测试', need: 1 });
    assert.match(html, new RegExp(label)); assert.match(html, /本次预计/); assert.match(html, /遇到本形态 30.0%/);
    assert.doesNotMatch(html, /90|捕获率|<script>/); assert.match(html, /&lt;script&gt;/);
  }
});

test('实测速度只计K推进，估算时间区间；停滞、暂停、回退和长间隔重置', () => {
  const ctx = load(); let now = 0;
  const pace = ctx.PCG_TRACKING_PACE.create(() => now);
  const sample = (base, time, active = true) => { now = time; pace.observe(save({ wildN: base }), active); };
  sample(100, 0); sample(101, 1000); sample(102, 2000); sample(103, 3000);
  assert.equal(pace.state(60).perMinute, 60); assert.deepEqual(Array.from(pace.state(60).eta), [48000, 84000]);
  assert.match(pace.describe(60), /实测 60.0 遭遇/);
  sample(103, 14000); sample(103, 24000); assert.equal(pace.state().stalled, true);
  assert.match(pace.describe(10), /没有遭遇推进/);
  sample(104, 25000, false); assert.equal(pace.state().ready, false);
  sample(100, 26000); sample(101, 27000); sample(99, 28000); assert.equal(pace.state().ready, false);
  sample(130, 29000); assert.equal(pace.state().ready, false);
  sample(131, 60000); assert.equal(pace.state().ready, false);
});

function paddingHarness(config = { mode: 'speed' }, timing = {}) {
  const ctx = load({ document: { hidden: false } });
  let now = 1000, enabled = true, locked = false, externalBusy = false, blocked = false;
  let current = freeze(save({ wildN: 100, adv: { chapter: 0, unlocked: 2, node: 1, runs: 0,
    nodes: [{ type: 'wild' }, { type: 'wild' }, { type: 'trainer' }, { type: 'gym' }] } }));
  let target = { id: 572, K: 300, chId: 2, j: 6, entryK: 294, entries: [294, 295], safe: true,
    deferred: true, scope: ctx.PCG_BERRIES.scope(current), lastBase: 100 };
  const actions = [], pending = [];
  let delayed = false, fail = false, immediate = false, updates = 0, handoffs = 0, unavailable = null, pageSwitches = 0;
  ctx.PCG_ENCOUNTERS.create = () => ({ nodes: () => [{}, {}] });
  ctx.PCG_MAP_ACTIONS.isBlocked = () => blocked;
  ctx.PCG_MAP_ACTIONS.prepare = (chId, valid) => delayed ? new Promise(resolve => pending.push({ resolve, valid, chId })) : Promise.resolve({ chId });
  ctx.PCG_MAP_ACTIONS.commit = (prepared, valid, confirm) => {
    if (!valid(current)) return { clicked: false };
    if (unavailable === prepared.chId) return { clicked: false, reason: '目标章节未开放' };
    actions.push(prepared.chId);
    const base = current.wildN;
    current = freeze({ ...current, wildN: immediate ? base + 1 : base, adv: { ...current.adv, chapter: prepared.chId,
      node: fail ? 3 : 0, battle: immediate ? { kind: 'wild', wk: base } : null } });
    if (fail) return { clicked: true, ok: false };
    const plan = confirm(current, immediate ? base : undefined);
    if(timing.advanceAfterReceipt)current=freeze({...current,wildN:current.wildN+1,adv:{...current.adv,node:1,battle:null}});
    return { clicked: true, ok: !!plan, plan };
  };
  const runner = ctx.PCG_TRACKING_PADDING.create({ getTrack: () => target, enabled: () => enabled,
    settings: () => config,
    read: () => current, busy: () => locked || externalBusy, lock: on => { locked = on; },
    clock: () => now, lead: () => 5, ...timing, changed: () => { updates++; },
    handoff: () => { handoffs++; }, progressPage: () => { pageSwitches++; return true; } });
  return { ctx, runner, actions, pending, get: () => current, track: () => target,
    settings: next => { config = next; runner.resetSettings(); },
    set: change => { current = freeze({ ...current, ...change }); }, now: value => { now = value; },
    delayed: () => { delayed = true; }, fail: () => { fail = true; }, immediate: () => { immediate = true; },
    busy: on => { externalBusy = on; }, block: on => { blocked = on; }, lock: () => locked,
    stop: () => { enabled = false; runner.cancel(); }, replace: () => { target = { ...target }; runner.cancel(); },
    updates: () => updates, handoffs: () => handoffs, pageSwitches: () => pageSwitches,
    unavailable: ch => { unavailable = ch; } };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test('垫步只走正常地图提交，同章刷完草段后重开；计数不因重开而人为增长', async () => {
  const h = paddingHarness(), before = JSON.stringify(h.get());
  h.runner.pulse(); await tick();
  assert.deepEqual(h.actions, [1]); assert.equal(h.get().wildN, 100); assert.equal(h.track().restarted, undefined);
  assert.equal(h.track().origin.chapter, 1); assert.equal(h.updates(), 1);
  h.now(1700); h.runner.pulse(); await tick(); assert.equal(h.actions.length, 1);
  h.set({ wildN: 102, adv: { ...h.get().adv, node: 2 } });
  h.runner.pulse(); await tick(); assert.deepEqual(h.actions, [1, 1]); assert.equal(h.get().wildN, 102);
  assert.equal(JSON.parse(before).wildN, 100);
});

test('当前战斗、奖励、弹窗、树果互斥或后台不重开，解除后复核', async () => {
  for (const mode of ['battle', 'pending', 'zone', 'reward', 'blocked', 'berry']) {
    const h = paddingHarness();
    if (['battle', 'pending', 'zone', 'reward'].includes(mode)) h.set({ adv: { ...h.get().adv, [mode]: {} } });
    if (mode === 'blocked') h.block(true);
    if (mode === 'berry') h.busy(true);
    h.runner.pulse(); await tick(); assert.deepEqual(h.actions, [], mode);
    h.set({ adv: { ...h.get().adv, battle: null, pending: null, zone: null, reward: null } }); h.block(false); h.busy(false);
    h.runner.pulse(); await tick(); assert.deepEqual(h.actions, [1], mode);
  }
});

test('临近目标提前退出，已进图与失败目标不垫步，首格战斗按原K确认', async () => {
  const h = paddingHarness();
  h.set({ wildN: 280 }); assert.equal(h.runner.pulse(), false); await tick(); assert.deepEqual(h.actions, []);
  const first = paddingHarness(); first.immediate(); first.runner.pulse(); await tick();
  assert.deepEqual(first.actions, [1]); assert.equal(first.get().wildN, 101); assert.equal(first.track().origin.base, 101);
  first.track().restarted = true; assert.equal(first.runner.pulse(), false);
});

test('指定地图末草已刷完但进入交接范围时不再重开，迟到准备不能抢精准进图', async () => {
  for (const delayed of [false, true]) {
    const h = paddingHarness({ mode: 'custom', chapter: 1, cutoff: 'grass' });
    h.set({ adv: { ...h.get().adv, chapter: 1, node: 2 } });
    if (delayed) { h.delayed(); h.runner.pulse(); assert.equal(h.lock(), true); }
    h.set({ wildN: 280 });
    assert.equal(h.runner.pulse(), false);
    if (delayed) h.pending[0].resolve({ chId: 1, native: true });
    await tick();
    assert.deepEqual(h.actions, []);
    assert.equal(h.lock(), false);
    assert.equal(h.track().failure, undefined);
    if (delayed) assert.equal(h.track().paddingHandedOff, true);
    for (let i = 0; i < 20; i++) h.runner.pulse();
    assert.deepEqual(h.actions, []);
  }
});

test('垫步停止、改选、来源变化、账号变化或回退取消旧准备，不接受迟到回调', async () => {
  for (const mode of ['stop', 'replace', 'chapter', 'account', 'rollback', 'approach']) {
    const h = paddingHarness(); h.delayed(); h.runner.pulse(); assert.equal(h.lock(), true);
    if (mode === 'stop') h.stop();
    if (mode === 'replace') h.replace();
    if (mode === 'chapter') h.set({ adv: { ...h.get().adv, chapter: 2 } });
    if (mode === 'account') h.set({ trainer: { id: 99, since: 1 } });
    if (mode === 'rollback') h.set({ wildN: 99 });
    if (mode === 'approach') h.set({ wildN: 280 });
    h.runner.pulse(); h.pending[0].resolve({ chId: 1 }); await tick();
    assert.deepEqual(h.actions, [], mode); assert.equal(h.lock(), mode === 'replace', mode);
    h.stop();
  }
});

test('垫步落点未知后硬停止不补点，准备超时释放锁', async () => {
  const h = paddingHarness(); h.fail(); h.runner.pulse(); await tick(); h.runner.pulse();
  assert.deepEqual(h.actions, [1]); assert.match(h.track().failure, /落点未通过/);
  const slow = paddingHarness(); slow.delayed(); slow.runner.pulse(); slow.now(7001); slow.runner.pulse();
  assert.equal(slow.lock(), false); slow.pending[0].resolve({ chId: 1 }); await tick(); assert.deepEqual(slow.actions, []);
});

test('垫步临近交接只通知一次，正常战斗不误清来源，外部换章仍停止', async () => {
  const h = paddingHarness(); h.runner.pulse(); await tick();
  h.set({ wildN: 280, adv: { ...h.get().adv, node: 1, battle: { wk: 279 } } });
  assert.equal(h.runner.pulse(), false); assert.equal(h.handoffs(), 1);
  h.runner.pulse(); assert.equal(h.handoffs(), 1); assert.equal(h.track().failure, undefined);
  assert.deepEqual(h.actions, [1]);
  h.set({ adv: { ...h.get().adv, chapter: 2 } }); h.runner.pulse();
  assert.equal(h.track().failure, undefined); assert.equal(h.handoffs(), 1);
  assert.equal(h.ctx.PCG_TRACKING_CONTROLLER.source(h.track(), h.get(), h.get().wildN), false);
});

test('Mega 临时入口章节不作为垫步首选，未调用时入口拒绝可换备用草图', async () => {
  const h = paddingHarness(); h.unavailable(1);
  assert.equal(h.ctx.PCG_PADDING_STRATEGY.candidates(h.get(), { nodes: () => [{}] }, new Set())[0], 1);
  h.runner.pulse(); await tick(); assert.deepEqual(h.actions, []);
  assert.match(h.runner.message, /改选/);
  h.now(1500); h.runner.pulse(); await tick(); assert.deepEqual(h.actions, [2]);
  assert.equal(h.get().wildN, 100); assert.equal(h.track().failure, undefined);
  const noRoute = new Set([1, 2]);
  assert.equal(h.ctx.PCG_PADDING_STRATEGY.candidates(h.get(), { nodes: () => [{}] }, noRoute).length, 0);
});

test('收益优先默认保留当前图，战斗期间只切展示页，临近交接不再持有来源', async () => {
  const h = paddingHarness({ mode: 'income' });
  h.runner.pulse(); await tick(); assert.deepEqual(h.actions, []);
  assert.match(h.runner.message, /保持当前收益图/);
  h.set({ wildN: 280 }); h.runner.pulse();
  assert.equal(h.handoffs(), 1); assert.equal(h.track().paddingHandedOff, true);
  const anchor = JSON.stringify(h.track().origin);
  h.set({ adv: { ...h.get().adv, chapter: 2, node: 0 } });
  h.runner.pulse(); assert.equal(JSON.stringify(h.track().origin), anchor);
  assert.equal(h.track().failure, undefined); assert.equal(h.runner.active, false);
});

test('指定地图可保留道具房，草段模式提前重开；不因为等待而打断战斗', async () => {
  for (const cutoff of ['grass', 'items']) {
    const h = paddingHarness({ mode: 'custom', chapter: 1, cutoff });
    const nodes = [{ type: 'wild' }, { type: 'wild' }, { type: 'item' }, { type: 'gym' }];
    h.set({ adv: { ...h.get().adv, chapter: 1, node: 2, nodes } });
    h.runner.pulse(); await tick();
    assert.deepEqual(h.actions, cutoff === 'grass' ? [1] : []);
    if (cutoff === 'items') {
      h.set({ adv: { ...h.get().adv, node: 3 } }); h.runner.pulse(); await tick();
      assert.deepEqual(h.actions, [1]);
    }
  }
});

test('自然循环末尾进入下一章后收益模式可正常返回原图，真实外部换图仍停', async () => {
  const h = paddingHarness({ mode: 'income' });
  h.set({ adv: { ...h.get().adv, chapter: 1, node: 3, loops: [1, 2] } });
  h.runner.pulse();
  h.set({ wildN: 110, adv: { ...h.get().adv, chapter: 2, node: 0, runs: 1 } });
  h.runner.pulse(); await tick();
  assert.deepEqual(h.actions, [1]); assert.equal(h.track().failure, undefined);
  h.set({ adv: { ...h.get().adv, chapter: 2, node: 0 } });
  h.runner.pulse(); assert.match(h.track().failure, /章节变化/);
});

test('交接生成新目标后可重新启用垫步，设置重置不清除真实失败', async () => {
  const h = paddingHarness({ mode: 'income' });
  h.runner.pulse(); h.set({ wildN: 280 }); h.runner.pulse();
  assert.equal(h.track().paddingHandedOff, true);
  h.replace(); h.runner.resetSettings();
  assert.equal(h.track().paddingHandedOff, true);
  Object.assign(h.track(), { K: 600, entryK: 594, entries: [594, 595] });
  h.runner.resetSettings();
  assert.equal(h.track().paddingHandedOff, false);
  assert.equal(h.runner.pulse(), true);
  h.track().failure = '外部换图'; h.runner.resetSettings();
  assert.equal(h.track().failure, '外部换图');
});

test('收益模式中途切速度模式，在当前战斗结算后立即从头开始完整采样', async () => {
  const h = paddingHarness({ mode: 'income' });
  h.set({ adv: { ...h.get().adv, chapter: 1, node: 1, battle: { kind: 'wild', wk: 99 } } });
  h.runner.pulse();
  h.settings({ mode: 'speed' }); h.runner.pulse(); await tick();
  assert.deepEqual(h.actions, []);
  assert.match(h.runner.describe(), /策略已切换|等待.*结算/);
  h.set({ adv: { ...h.get().adv, battle: null } });
  h.runner.pulse(); await tick();
  assert.deepEqual(h.actions, [1]);
  assert.equal(h.get().wildN, 100); assert.equal(h.runner.meter.cycling, true);
});

test('已有地图准备时改策略，迟到的旧准备不得执行，只提交最新地图', async () => {
  const h = paddingHarness({ mode: 'custom', chapter: 1 });
  h.delayed(); h.runner.pulse(); assert.equal(h.pending.length, 1);
  h.settings({ mode: 'custom', chapter: 2 }); h.runner.pulse();
  assert.equal(h.pending.length, 2);
  h.pending[0].resolve({ chId: 1 }); await tick(); assert.deepEqual(h.actions, []);
  assert.equal(h.lock(), true);
  h.pending[1].resolve({ chId: 2 }); await tick(); assert.deepEqual(h.actions, [2]);
  assert.equal(h.lock(), false);
});

test('切速度策略但剩余不足测图时不强制重开，明确说明原因', async () => {
  const h = paddingHarness({ mode: 'income' });
  h.set({ wildN: 265, adv: { ...h.get().adv, chapter: 1, node: 1 } });
  h.runner.pulse(); h.settings({ mode: 'speed' }); h.runner.pulse(); await tick();
  assert.deepEqual(h.actions, []); assert.match(h.runner.describe(), /剩余距离不足以测图/);
});

test('开头两草结算后立即重开，不等训练家后面的野怪，不强制切进度页', async () => {
  const h = paddingHarness({ mode: 'speed' });
  const nodes = [{ type: 'wild' }, { type: 'wild' }, { type: 'trainer' }, { type: 'wild' }, { type: 'gym' }];
  h.set({ adv: { ...h.get().adv, chapter: 1, node: 0, nodes } }); h.runner.pulse(); await tick();
  assert.deepEqual(h.actions, []);
  h.now(7000);
  h.set({ wildN: 102, adv: { ...h.get().adv, node: 1, battle: { kind: 'wild', wk: 101 } } });
  h.runner.pulse(); await tick(); assert.deepEqual(h.actions, []);
  h.set({ adv: { ...h.get().adv, node: 2, battle: null } }); h.runner.pulse(); await tick();
  assert.deepEqual(h.actions, [1]); assert.equal(h.get().wildN, 102);
  assert.equal(h.runner.meter.stats(1, 'opening').rounds, 1);
  assert.equal(h.runner.meter.stats(1, 'grass').rounds, 0);
  assert.equal(h.pageSwitches(), 0);
});

test('指定完整草段仍可经过中段训练家；开头训练家图不会原地反复重开', async () => {
  const h = paddingHarness({ mode: 'custom', chapter: 1, cutoff: 'grass' });
  const nodes = [{ type: 'wild' }, { type: 'wild' }, { type: 'trainer' }, { type: 'wild' }, { type: 'gym' }];
  h.set({ adv: { ...h.get().adv, chapter: 1, node: 2, nodes } }); h.runner.pulse(); await tick();
  assert.deepEqual(h.actions, []);
  h.set({ adv: { ...h.get().adv, node: 4 } }); h.runner.pulse(); await tick();
  assert.deepEqual(h.actions, [1]);
  const blocked = paddingHarness({ mode: 'speed' });
  blocked.set({ adv: { ...blocked.get().adv, chapter: 1, node: 0,
    nodes: [{ type: 'trainer' }, { type: 'wild' }], battle: { kind: 'trainer' } } });
  blocked.runner.pulse(); await tick(); assert.deepEqual(blocked.actions, []);
  blocked.set({ adv: { ...blocked.get().adv, battle: null } }); blocked.runner.pulse(); await tick();
  assert.deepEqual(blocked.actions, [2]); assert.equal(blocked.get().wildN, 100);
});

test('巨人优先的全部草观察最后一次野怪结算，在下一次心跳前跳过尾馆主', async () => {
  const h = paddingHarness({ mode: 'giant', cutoff: 'grass' }), frames = [];
  h.ctx.requestAnimationFrame = fn => frames.push(fn);
  // 合成巨人洞窟尾段：两场野怪，随后是馆主。模拟安全间隙短于 75ms 心跳。
  const nodes = [{ type: 'wild' }, { type: 'wild' }, { type: 'gym' }];
  const battle = { kind: 'wild', wk: 101 };
  h.set({ wildN: 102, adv: { ...h.get().adv, chapter: 83, unlocked: 83, nodes, node: 1, battle } });
  h.now(7000); h.runner.pulse(); await tick();
  assert.deepEqual(h.actions, []);
  h.now(7016); frames.shift()?.(); await tick();
  assert.deepEqual(h.actions, []); // 仍在战斗，不抢跑。
  h.set({ adv: { ...h.get().adv, node: 2, battle: null } });
  h.now(7032); frames.shift()?.(); await tick();
  assert.deepEqual(h.actions, [83]);
  assert.equal(h.get().wildN, 102);
  assert.equal(h.track().failure, undefined);
  assert.equal(h.pageSwitches(), 0);
});

test('全部草不过早跳过中段馆主，不打断已开始的战斗或奖励，临近目标只交接', async () => {
  for (const barrier of ['middle', 'battle', 'reward', 'handoff']) {
    const h = paddingHarness({ mode: 'giant', cutoff: 'grass' }), frames = [];
    h.ctx.requestAnimationFrame = fn => frames.push(fn);
    const nodes = [{ type: 'wild' }, { type: 'gym' }];
    if (barrier === 'middle') nodes.push({ type: 'wild' });
    h.set({ adv: { ...h.get().adv, chapter: 83, unlocked: 83, nodes, node: 0,
      battle: { kind: 'wild', wk: 99 } } });
    h.runner.pulse();
    assert.equal(frames.length, barrier === 'middle' ? 0 : 1, barrier);
    const adv = { ...h.get().adv, node: 1, battle: barrier === 'battle' ? { kind: 'gym' } : null,
      reward: barrier === 'reward' ? {} : null };
    h.set({ wildN: barrier === 'handoff' ? 295 : 100, adv });
    if (frames.length) frames.shift()();
    else h.runner.pulse();
    await tick();
    assert.deepEqual(h.actions, [], barrier);
    assert.equal(h.handoffs(), barrier === 'handoff' ? 1 : 0, barrier);
  }
});

test('垫步运行详情按当前只读快照展示章节、节点、实际截点及重开状态', async () => {
  const h = paddingHarness({ mode: 'giant', cutoff: 'grass' });
  const nodes = [{ type: 'heal' }, { type: 'wild' }, { type: 'gym' }, { type: 'wild' }, { type: 'boss' }];
  h.set({ adv: { ...h.get().adv, chapter: 83, unlocked: 83, nodes, node: 2, battle: { kind: 'gym' } } });
  const raw = JSON.stringify(h.get());
  h.runner.pulse();
  let d = h.runner.diagnostic(h.get());
  assert.equal(d.mode, '巨人优先'); assert.match(d.chapter, /83/);
  assert.equal(d.cutoff, '全部草'); assert.equal(d.node, 2); assert.match(d.type, /馆主/);
  assert.equal(d.start, 1); assert.equal(d.lastGrass, 3); assert.equal(d.end, 3); assert.equal(d.leaderHere, '是'); assert.equal(d.leaderInRoute, '已检测');
  assert.match(d.preparation, /未准备/); assert.match(d.reason, /战斗及捕获/);
  assert.equal(JSON.stringify(h.get()), raw);
  assert.deepEqual(h.actions, []);

  h.set({ adv: { ...h.get().adv, node: 4, battle: null } });
  h.delayed(); h.runner.pulse();
  d = h.runner.diagnostic(h.get());
  assert.match(d.type, /Boss/); assert.match(d.preparation, /正在准备.*Cyclopéenne/);
  assert.deepEqual(h.actions, []);
  h.set({ adv: { ...h.get().adv, reward: {} } });
  d = h.runner.diagnostic(h.get()); assert.match(d.reason, /事件结算/);
  h.stop(); h.pending[0].resolve({ chId: 83 }); await tick();
  d = h.runner.diagnostic(null);
  assert.equal(d.node, null); assert.equal(d.type, '未知');
  assert.equal(d.leaderHere, '未知'); assert.equal(d.leaderInRoute, '未知');
  assert.match(d.reason, /未启用/);
  assert.deepEqual(h.actions, []);
});

test('最后一草的逐帧观察遇停止、后台或来源回退不能重开或补点', async () => {
  for (const mode of ['stop', 'hidden', 'rollback']) {
    const h = paddingHarness({ mode: 'speed' }), frames = [];
    h.ctx.requestAnimationFrame = fn => frames.push(fn);
    h.set({ adv: { ...h.get().adv, chapter: 1, node: 0,
      nodes: [{ type: 'wild' }, { type: 'trainer' }, { type: 'wild' }], battle: { kind: 'wild', wk: 99 } } });
    h.runner.pulse(); assert.equal(frames.length, 1);
    if (mode === 'stop') h.stop();
    if (mode === 'hidden') h.ctx.document.hidden = true;
    h.set({ wildN: mode === 'rollback' ? 99 : 100, adv: { ...h.get().adv, node: 1, battle: null } });
    frames.shift()(); await tick(); assert.deepEqual(h.actions, [], mode);
    if (mode === 'rollback') assert.match(h.track().failure, /回退/);
  }
});

test('临近目标交接后，已排入的末草观察帧不能再次重开', async () => {
  const h = paddingHarness({ mode: 'speed' }), frames = [];
  h.ctx.requestAnimationFrame = fn => frames.push(fn);
  h.set({ wildN: 200, adv: { ...h.get().adv, chapter: 1, node: 1,
    nodes: [{ type: 'wild' }, { type: 'wild' }, { type: 'trainer' }], battle: { kind: 'wild', wk: 199 } } });
  h.runner.pulse();
  assert.equal(frames.length, 1);
  h.set({ wildN: 296, adv: { ...h.get().adv, node: 2, battle: null } });
  h.runner.pulse();
  assert.equal(h.track().paddingHandedOff, true);
  assert.equal(h.handoffs(), 1);
  frames.shift()();
  await tick();
  assert.deepEqual(h.actions, []);
});

test('交接后修改垫步策略不会在临近目标时恢复自动重开', async () => {
  const h = paddingHarness({ mode: 'speed' });
  h.set({ wildN: 296 });
  assert.equal(h.runner.pulse(), false);
  assert.equal(h.track().paddingHandedOff, true);
  h.settings({ mode: 'income' });
  assert.equal(h.track().paddingHandedOff, true);
  h.runner.pulse();
  assert.deepEqual(h.actions, []);
});

test('燃烧虫按当前构建投球规则对照，果效失效和同目标实际战斗rate重算', () => {
  const ctx = load(), row = { id: 636, rate: 45, probability: 1, chId: 0 };
  const plain = save(), gold = { ...plain, buffs: { capture: { key: 'golden-razz-berry', until: Date.now() + 600000 } } };
  let depends = null;
  for (let K = 124000; K < 125000; K++) {
    const a = ctx.PCG_CAPTURE_OUTCOME.evaluate(plain, row, K), b = ctx.PCG_CAPTURE_OUTCOME.evaluate(gold, row, K);
    assert.equal(a.state === 'catch', oracle.capture(plain.trainer, K, 45, 1));
    assert.equal(b.state === 'catch', oracle.capture(gold.trainer, K, 45, 1.5));
    if (b.state === 'catch' && a.state === 'flee') depends = K;
  }
  assert.ok(depends);
  const expired = { ...gold, buffs: { capture: { key: 'golden-razz-berry', until: Date.now() - 1 } } };
  assert.equal(ctx.PCG_CAPTURE_OUTCOME.evaluate(expired, row, depends).state, 'flee');
  const actual = { ...gold, adv: { ...gold.adv, battle: { kind: 'wild', wk: depends, rate: 0, enemies: [{ id: 636, shiny: true }] } } };
  assert.equal(ctx.PCG_CAPTURE_OUTCOME.evaluate(actual, row, depends).state, 'flee');
  assert.equal(ctx.PCG_CAPTURE_OUTCOME.evaluate(actual, row, depends + 1).liveRate, null);
});
test('实时同账号目标捕获证明可弥补落盘延迟，旧UID、错K、错物种及错账号不算入包', () => {
  const ctx = load(), s = save({ mons: [{ uid: 'old', id: 636, wk: 124122, shiny: true }] });
  const before = ctx.PCG_CAPTURE_OUTCOME.snapshot(s, { id: 636, K: 124122 });
  const good = { scope: ctx.PCG_BERRIES.scope(s), id: 636, K: 124122, caught: [{ uid: 'new', id: 636, wk: 124122, shiny: true }] };
  assert.equal(ctx.PCG_CAPTURE_OUTCOME.settlement(before, s, good), '已核实异色入包');
  for (const bad of [{ ...good, scope: 'other' }, { ...good, K: 124121 }, { ...good, id: 637 },
    { ...good, caught: [{ ...good.caught[0], uid: 'old' }] }, { ...good, caught: [{ ...good.caught[0], shiny: false }] }])
    assert.match(ctx.PCG_CAPTURE_OUTCOME.settlement(before, s, bad), /待确认/);
});

test('巨人优先只去巨人洞窟，未解锁不改去其他章节', async () => {
  const h = paddingHarness({ mode: 'giant', cutoff: 'opening' });
  h.runner.pulse(); await tick();
  assert.deepEqual(h.actions, []);
  h.set({ adv: { ...h.get().adv, unlocked: 83 } });
  h.runner.pulse(); await tick();
  assert.deepEqual(h.actions, [83]);
});

test('巨人全部草末次奖励尚未结算只逐帧观察，安全间隙出现才重开，不启动馆主战', async()=>{
  const h=paddingHarness({mode:'giant',cutoff:'grass'}),frames=[];
  h.ctx.requestAnimationFrame=fn=>frames.push(fn);
  // 最新公开构建巨人洞窟章节结构：末段洞窟先随机普通野战/训练家及掉落，最后是 Goyah 馆主。
  const nodes=[{type:'heal'},{type:'trainer'},{type:'wild'},{type:'wild'},{type:'item'},{type:'gym'}];
  h.set({wildN:102,adv:{...h.get().adv,chapter:83,unlocked:83,node:4,nodes,reward:{},battle:null}});
  h.now(7000);h.runner.pulse();
  assert.deepEqual(h.actions,[]);assert.match(h.runner.diagnostic(h.get()).boundary,/尾部馆主/);
  assert.equal(frames.length,1);
  h.set({adv:{...h.get().adv,reward:null}});h.now(7016);frames.shift()();await tick();
  assert.deepEqual(h.actions,[83]);assert.equal(h.get().wildN,102);
});

// Fixed-K, normal two-point window with a trusted live context. This isolates
// padding ownership and navigation timing; the real encounter oracle is
// covered by the route/capture tests above.
function adaptiveHarness(changes = {}) {
  let state = { ready:true, stalled:false, interval:60000/13.4 }, nav=3500, reservation=false;
  const h=paddingHarness({mode:'custom',chapter:1,cutoff:'opening'},{
    pace:{state:()=>state},navigationMs:()=>nav,reservationPending:()=>reservation
  });
  const target=h.track(),ctx=h.ctx;
  Object.assign(target,{normal:true,precise:false,contextKey:'stable',probability:1,tier:0,...changes});
  let weather=null, context='stable', boundary=[], dependency=false, matching=true, special=false;
  ctx.PCG_ENCOUNTERS.create=()=>({
    nodes:()=>Array.from({length:26},()=>({type:'wild',...(special?{special:true}:{})})),
    cacheKey:()=>context,weather:()=>weather,
    predict:()=>({candidates:matching?[{id:target.id,probability:1}]:[]})
  });
  ctx.PCG_ACTUAL_ODDS.create=()=>({eligible:()=>true});
  ctx.PCG_ARRIVAL_RISK.boundaries=()=>boundary;
  ctx.PCG_CAPTURE_OUTCOME.evaluate=()=>({state:'catch',dependency});
  h.set({wildN:280,adv:{...h.get().adv,chapter:1,node:2}});
  return Object.assign(h,{change(x){
    if('state'in x)state=x.state;if('nav'in x)nav=x.nav;if('reservation'in x)reservation=x.reservation;
    if('weather'in x)weather=x.weather;if('context'in x)context=x.context;if('boundary'in x)boundary=x.boundary;
    if('dependency'in x)dependency=x.dependency;if('matching'in x)matching=x.matching;if('special'in x)special=x.special;
  }});
}
test('实测13.4每分钟，已核实普通连续窗口按实际最早入图点交接，不按距闪点20场强制退出',async()=>{
  const h=adaptiveHarness();
  assert.equal(h.runner.pulse(),true); await tick();assert.deepEqual(h.actions,[1]);assert.equal(h.handoffs(),0);
  h.now(1800);h.set({wildN:286,adv:{...h.get().adv,node:1}}); assert.equal(h.runner.pulse(),true);
  // Entry is 294; measured fast pace and native lead reserve 7 encounters.
  h.set({wildN:287});assert.equal(h.runner.pulse(),false);assert.equal(h.handoffs(),1);
  assert.equal(h.track().paddingHandedOff,true);assert.deepEqual(h.actions,[1]);assert.equal(h.get().wildN,287);
});
test('较早入口已过但后续连续真实入口仍可垫步，绝不把窗口空洞当合法点',async()=>{
  const h=adaptiveHarness({entryK:275,j:25,entries:[275,294,295]});
  assert.equal(h.runner.pulse(),true);await tick();assert.deepEqual(h.actions,[1]);
  const hole=adaptiveHarness({entries:[294,296]});assert.equal(hole.runner.pulse(),false);await tick();assert.deepEqual(hole.actions,[]);
});
test('速度未知或不可证、条件变化、特殊草格、树果预约均保留原保守交接阈值',async()=>{
  for(const condition of [
    {state:{ready:false,interval:null}},{state:{ready:true,stalled:true,interval:4500}},{nav:6000},
    {weather:'rain'},{context:'changed'},{boundary:[2000]},{dependency:true},{matching:false},{special:true},{reservation:true}
  ]){
    const h=adaptiveHarness();h.change(condition);assert.equal(h.runner.pulse(),false,JSON.stringify(condition));
    await tick();assert.deepEqual(h.actions,[]);assert.equal(h.handoffs(),1);
  }
  for(const plan of [{normal:false,precise:true,entries:[294]},{queueTarget:true},{entries:[294,295],entryPool:[292,294,295]}]){
    const h=adaptiveHarness(plan);assert.equal(h.runner.pulse(),false,JSON.stringify(plan));assert.deepEqual(h.actions,[]);
  }
});
test('缩短的安全窗口内，旧准备动作遇到入图临界或环境变化即取消，迟到提交不能抢目标',async()=>{
  for(const mode of ['entry','weather','reservation','battle']){
    const h=adaptiveHarness();h.delayed();assert.equal(h.runner.pulse(),true);assert.equal(h.lock(),true);
    if(mode==='entry')h.set({wildN:287});
    if(mode==='weather')h.change({weather:'rain'});
    if(mode==='reservation')h.change({reservation:true});
    if(mode==='battle')h.set({adv:{...h.get().adv,battle:{kind:'gym'}}});
    // The same guard is called by native prepare and by final commit.
    assert.equal(h.pending[0].valid(),false,mode);
    assert.equal(h.runner.pulse(),false);h.pending[0].resolve({chId:1,native:true});
    await tick();assert.equal(h.lock(),false);assert.deepEqual(h.actions,[],mode);
    assert.equal(h.handoffs(),1);
  }
});
test('已自然对齐目标的普通路线直接交回精确追踪，不额外重开垫步图',async()=>{
  const h=adaptiveHarness();h.set({wildN:298,adv:{...h.get().adv,node:0}});
  h.ctx.PCG_ROUTING.natural=()=>({chId:h.get().adv.chapter,candidates:[{id:h.track().id,probability:1}]});
  assert.equal(h.runner.pulse(),false);await tick();
  assert.deepEqual(h.actions,[]);assert.equal(h.handoffs(),1);assert.equal(h.track().handoffPending,true);
});

test('截图型远期暂存：K157932、距30场、20场目标章节偏移，当前合法窗口不再提前退出',async()=>{
  const h=adaptiveHarness({K:157932,entryK:157912,j:20,entries:[157912,157913],deferred:true});
  h.set({wildN:157902});
  assert.equal(h.runner.pulse(),true);await tick();assert.deepEqual(h.actions,[1]);assert.equal(h.handoffs(),0);
  h.now(1800);h.set({wildN:157904,adv:{...h.get().adv,node:1}});assert.equal(h.runner.pulse(),true);
  h.set({wildN:157905});assert.equal(h.runner.pulse(),false);assert.equal(h.handoffs(),1);
  assert.equal(h.track().K,157932);assert.equal(h.track().entryK,157912);assert.equal(h.track().deferred,true);
});

test('实遇袋龙而非热带龙时据实际敌人结算，不能冒充热带龙成功或继续垫步',()=>{
 const c=load(),K=159492,base=save({wildN:K,mons:[]}),scope=c.PCG_BERRIES.scope(base),t={id:357,K,scope,captureBefore:c.PCG_CAPTURE_OUTCOME.snapshot(base,{id:357,K})};
 const live={...base,wildN:K+1,adv:{...base.adv,battle:{kind:'wild',wk:K,enemies:[{id:115,shiny:true}]}}};
 c.PCG_CAPTURE_OUTCOME.observeEncounter(t,live);
 const final={...live,adv:{...live.adv,battle:null}};
 assert.equal(c.PCG_CAPTURE_OUTCOME.roundResult(t,final).stop,true);assert.match(c.PCG_CAPTURE_OUTCOME.roundResult(t,final).text,/袋[兽龙].*待核实/);
 const caught={...final,mons:[{id:115,shiny:true,wk:K,uid:'new'}]};
 assert.match(c.PCG_CAPTURE_OUTCOME.roundResult(t,caught).text,/袋[兽龙].*已核实异色入包/);assert.equal(c.PCG_CAPTURE_OUTCOME.roundResult(t,caught).stop,true);
 assert.equal(c.PCG_CAPTURE_OUTCOME.roundResult(t,{...caught,mons:[...caught.mons,{id:357,shiny:true,wk:K,uid:'target'}]}).stop,false);
});

test('截图远期功夫鼬463场、巨人洞窟前段草、旧交接标记仍在时测速与正常垫步可恢复',async()=>{
 const h=paddingHarness({mode:'speed',cutoff:'opening'}),c=h.ctx,base=100;
 const nodes=[{type:'heal'},{type:'wild'},{type:'wild'},{type:'trainer'},{type:'wild'},{type:'gym'}];
 h.set({wildN:base,adv:{...h.get().adv,chapter:83,unlocked:83,node:3,nodes}});
 c.PCG_ENCOUNTERS.create=()=>({nodes:ch=>ch===83?Array(8).fill({type:'wild'}):[]});
 Object.assign(h.track(),{id:619,K:base+463,chId:83,j:9,entryK:base+454,entries:[base+454,base+455],deferred:true,paddingHandedOff:true,handoffPending:true,origin:c.PCG_TRACKING_CONTROLLER.anchor(h.get())});
 h.runner.benchmark(false);assert.equal(h.runner.meter.testing,true);
 assert.equal(h.runner.pulse(),true);await tick();assert.deepEqual(h.actions,[83]);assert.equal(h.track().K,base+463);assert.equal(h.track().paddingHandedOff,false);assert.equal(h.runner.meter.testing,true,'after first restart '+h.runner.describe());
 h.now(7000);h.set({wildN:base+2,adv:{...h.get().adv,node:2,battle:{kind:'wild',wk:base+1}}});h.runner.pulse();await tick();assert.deepEqual(h.actions,[83]);assert.equal(h.runner.meter.testing,true,'after battle '+h.runner.describe());
 h.now(9000);h.set({adv:{...h.get().adv,node:3,battle:null,pending:true}});h.runner.pulse();assert.equal(h.runner.meter.testing,true);
 h.now(10000);h.set({adv:{...h.get().adv,pending:null}});h.runner.pulse();await tick();assert.deepEqual(h.actions,[83,83]);
 assert.equal(h.runner.meter.stats(83,'opening').rounds,1);assert.ok(h.runner.meter.stats(83,'opening').elapsed>=8000);
 h.runner.benchmark(false);assert.equal(h.runner.meter.testing,false);
 h.now(16000);h.set({wildN:base+4,adv:{...h.get().adv,node:3}});h.runner.pulse();await tick();assert.deepEqual(h.actions,[83,83,83]);
});
test('远端只赶路目标不具备安全捕获资格也能垫步；近点、未知结算及单次重试锁不解除',async()=>{
 const h=paddingHarness({mode:'custom',chapter:1,cutoff:'opening'});
 Object.assign(h.track(),{safe:false,queueTarget:true,routeUnknown:true});
 h.runner.pulse();await tick();assert.deepEqual(h.actions,[1]);assert.match(h.runner.describe(),/暂仅垫步赶路、不进目标图/);
 h.set({wildN:280});h.runner.pulse();await tick();assert.deepEqual(h.actions,[1]);
 Object.assign(h.track(),{K:600,entryK:594,entries:[594,595],landingRecoveryUsed:true,paddingHandedOff:true});
 h.runner.resetSettings();h.runner.pulse();await tick();assert.equal(h.track().paddingHandedOff,true);assert.deepEqual(h.actions,[1]);
});

test('明确前段草在原生允许的截点外普通战斗中立即重开；保留中段训练家/捕获/奖励和近点',async()=>{
 for(const mode of ['trainer','gym','middle','wild','reward','near','unknown']){
  const h=paddingHarness({mode:'giant',cutoff:mode==='middle'?'grass':'opening'}),kind=mode==='gym'?'gym':mode==='wild'?'wild':'trainer';
  h.ctx.PCG_MAP_ACTIONS.prepare=chId=>Promise.resolve({chId,native:true});
  const nodes=[{type:'wild'},{type:'wild'},{type:kind}];if(mode==='middle')nodes.push({type:'wild'});
  h.set({adv:{...h.get().adv,chapter:83,unlocked:83,node:0,nodes,paddingBattleCut:mode!=='unknown'}});
  h.runner.pulse();await tick();assert.deepEqual(h.actions,[]);
  h.now(7000);const adv={...h.get().adv,node:2,battle:{kind}};
  if(mode==='reward')adv.reward={};if(mode==='wild')adv.battle.wk=101;
  h.set({wildN:mode==='near'?295:102,adv});h.runner.pulse();await tick();
  if(['trainer','gym'].includes(mode)){assert.deepEqual(h.actions,[83]);assert.equal(h.get().wildN,102);assert.equal(h.runner.meter.stats(83,'opening').rounds,1);}
  else assert.deepEqual(h.actions,[],mode);
 }
});

test('加速能力未核验时仅交回原普通追踪，不重开、不改目标；复核通过且仍授权才恢复', async () => {
  let verified=false;
  const h=paddingHarness({mode:'speed'},{compatible:()=>verified});
  const old=h.track(),id=old.id,K=old.K;
  assert.equal(h.runner.pulse(),false);
  await tick();assert.deepEqual(h.actions,[]);assert.equal(h.handoffs(),1);
  assert.equal(old.paddingHandedOff,true);assert.equal(h.runner.active,false);
  assert.match(h.runner.diagnostic(h.get()).reason,/加速赶路待核验/);
  h.runner.pulse();await tick();assert.equal(h.handoffs(),1);assert.deepEqual(h.actions,[]);
  verified=true;
  h.runner.pulse();await tick();
  assert.equal(h.track(),old);assert.equal(old.id,id);assert.equal(old.K,K);
  assert.deepEqual(h.actions,[1]);
  verified=false;h.runner.pulse();await tick();h.stop();verified=true;
  h.runner.pulse();await tick();assert.deepEqual(h.actions,[1]);assert.equal(old.failure,undefined);
});

test('加速准备期间撤销核验证据并且旧准备迟到时绝不提交', async () => {
  let verified=true;
  const h=paddingHarness({mode:'speed'},{compatible:()=>verified});
  h.delayed();h.runner.pulse();assert.equal(h.pending.length,1);
  verified=false;assert.equal(h.runner.pulse(),false);
  h.pending[0].resolve({chId:h.pending[0].chId});await tick();
  assert.deepEqual(h.actions,[]);assert.equal(h.lock(),false);assert.equal(h.handoffs(),1);
  assert.equal(h.track().K,300);assert.equal(h.track().failure,undefined);
});

test('独立原生进图与加速重开隔离：未知规则拒绝加速但普通入口仍按原规则复核', () => {
  const { harness }=require('./native-navigation-harness.cjs');
  const h=harness();
  assert.equal(h.bridge.read(true).adv.paddingRuleVerified,false);
  const invalid=h.bridge.commit(0,()=>true,()=>({}),'opening');
  assert.equal(invalid.clicked,false);assert.match(invalid.reason,/加速赶路规则待核验/);
  assert.equal(h.calls.length,0);
  const normal=h.bridge.commit(0,s=>s.wildN===100,s=>({entryK:s.wildN}));
  assert.equal(normal.ok,true);assert.deepEqual(h.calls,[['go',0]]);
  const good=harness({build:'a1d85fb417'});
  assert.equal(good.bridge.read(true).adv.paddingRuleVerified,true);
  const pad=good.bridge.commit(0,s=>s.wildN===100,s=>({entryK:s.wildN}),'opening');
  assert.equal(pad.ok,true);assert.deepEqual(good.calls,[['go',0]]);
});

test('巨人前段草首草变体：等待特殊草或道具结算，过截点只重开一次，保留目标',async()=>{
 for(const type of ['wild','item']){
  const h=paddingHarness({mode:'giant',cutoff:'opening'}),nodes=[{type:'heal'},{type,phenom:true},{type:'trainer'},{type:'wild'}];
  h.ctx.PCG_MAP_ACTIONS.prepare=chId=>Promise.resolve({chId,native:true});
  const step=async(node,battle,pending=null)=>{h.set({adv:{...h.get().adv,chapter:83,unlocked:83,node,nodes,battle,pending,paddingBattleCut:true}});h.runner.pulse();await tick();};
  await step(0,null);await step(1,type==='wild'?{kind:'wild',wk:99}:null);await step(2,null,true);
  assert.deepEqual(h.actions,[]);h.now(7000);
  await step(2,{kind:'trainer'});assert.deepEqual(h.actions,[83]);assert.equal(h.track().K,300);
  const sample=h.runner.meter.stats(83,'opening');
  assert.equal(sample.rounds,type==='item'?1:0);if(type==='item'){assert.equal(sample.zeroItemRounds,1);assert.equal(sample.encounters,0);assert.equal(sample.perMinute,0);}
  await step(0,null);assert.deepEqual(h.actions,[83]);
 }
});

test('巨人优先含道具实际资格：前后普通草都有学习窗口，未核对道具奖励只等待，近点保留目标',async()=>{
 const h=paddingHarness({mode:'giant',cutoff:'items',speedLearning:true}),nodes=[{type:'heal'},{type:'wild'},{type:'trainer'},{type:'item',phenom:true},{type:'wild'},{type:'item'}];
 Object.assign(h.track(),{K:2000,entryK:1994,entries:[1994,1995]});
 const step=async(node,change={})=>{h.set({adv:{...h.get().adv,chapter:83,unlocked:83,node,nodes,...change}});h.runner.pulse();await tick();return h.runner.speedWindow(h.get());};
 let w=await step(0);assert.equal(w.allow,true);assert.equal(w.K,2000);
 h.set({wildN:101});w=await step(1,{battle:{kind:'wild',wk:100}});assert.equal(w.allow,true);assert.equal(w.chapter,83);
 w=await step(3,{battle:null,pending:{}});assert.equal(w.allow,false);
 h.set({wildN:102});w=await step(4,{pending:null,battle:{kind:'wild',wk:101}});assert.equal(w.allow,true);assert.equal(w.base,102);
 h.set({wildN:1999});w=await step(5,{battle:null});assert.equal(w,null);assert.equal(h.track().K,2000);
});

test('原生捕获参数按试算快照和有效期取果效，新物种捕获值不回落旧规则',()=>{
 const c=load(),s=save(),t=1700000000000,r={id:572,rate:15,probability:1},K=2;
 s.adv.roadRate={base:1/2048,regions:{kanto:1/2048},capture:{bonus:.6,maximum:.6,legend:3,mult:1,berryRates:{'golden-razz-berry':1.5}}};
 s.nativeEncounterData={rates:{572:255}};
 const view=(v,now)=>c.PCG_CAPTURE_OUTCOME.evaluate(v,r,K,c.PCG_ACTUAL_ODDS.create(v,now));
 assert.equal(view(s,t).state,'flee');
 const p={...s,buffs:{capture:{key:'golden-razz-berry',until:t+100}}};
 assert.equal(view(p,t).state,'catch');assert.equal(view(p,t+100).state,'flee');assert.equal(view(s,t).state,'flee');
 p.adv.roadRate.capture.mult=1.5;assert.equal(view(p,t+100).state,'flee');
 const overs={...p,buffs:{capture:{key:'future-berry',until:t+100}}};assert.equal(view(overs,t).state,'unknown');
 delete s.nativeEncounterData.rates[572];assert.equal(view(s,t).state,'unknown');
 s.adv.roadRate.capture=false;assert.equal(view(s,t).state,'unknown');
});

test('重开回执已核对且随后自然前进一格，不把晚读节点当重置',async()=>{
  const h=paddingHarness({mode:'speed'},{advanceAfterReceipt:true});
  h.runner.pulse();await tick();
  assert.deepEqual(h.actions,[1]);assert.equal(h.track().failure,undefined);
  assert.equal(h.track().origin.node,0);assert.equal(h.get().adv.node,1);
  h.now(1700);h.runner.pulse();await tick();
  assert.equal(h.track().origin.node,1);assert.equal(h.track().failure,undefined);
});

test('在最后前草提前取得原生准备但绝不提交野战，下一馆主已开始时用现有凭证重开',async()=>{
 const h=paddingHarness({mode:'giant',cutoff:'opening'}),frames=[];
 h.ctx.PCG_NATIVE_NAVIGATION={available:()=>true};h.ctx.requestAnimationFrame=fn=>frames.push(fn);
 h.ctx.PCG_MAP_ACTIONS.prepare=ch=>Promise.resolve({chId:ch,native:true});
 const nodes=[{type:'heal'},{type:'wild'},{type:'trainer'},{type:'wild'},{type:'gym'}];
 h.set({adv:{...h.get().adv,chapter:83,unlocked:83,node:0,nodes,paddingBattleCut:true}});h.runner.pulse();await tick();
 h.set({wildN:101,adv:{...h.get().adv,node:1,battle:{kind:'wild',wk:100}}});h.now(7000);h.runner.pulse();await tick();
 assert.equal(h.runner.busy,true,'提前准备');assert.deepEqual(h.actions,[],'实际野战不得重开');
 h.set({adv:{...h.get().adv,node:2,battle:{kind:'trainer'}}});h.now(7075);h.runner.pulse();await tick();
 assert.deepEqual(h.actions,[83]);assert.equal(h.get().wildN,101);assert.equal(h.track().K,300);
});

test('原生截点外第一次明确未调用暂时拒绝，短退避后同一普通训练家继续重开',async()=>{
 const h=paddingHarness({mode:'giant',cutoff:'opening'});h.ctx.PCG_MAP_ACTIONS.prepare=ch=>Promise.resolve({chId:ch,native:true});
 const commit=h.ctx.PCG_MAP_ACTIONS.commit;let rejects=1;h.ctx.PCG_MAP_ACTIONS.commit=(...args)=>rejects-- >0?{clicked:false,reason:'路线快照已变化，等待重新核对'}:commit(...args);
 const nodes=[{type:'wild'},{type:'trainer'},{type:'wild'}];
 h.set({wildN:101,adv:{...h.get().adv,chapter:83,unlocked:83,node:1,nodes,battle:{kind:'trainer'},paddingBattleCut:true}});
 h.runner.pulse();await tick();assert.deepEqual(h.actions,[]);
 h.now(1300);h.runner.pulse();await tick();assert.deepEqual(h.actions,[83]);assert.equal(h.get().wildN,101);
});
