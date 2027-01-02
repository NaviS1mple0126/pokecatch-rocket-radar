const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');
function fixture() {
  const ctx = load(), snapshot = freeze(save({ wildN: 196, adv: { chapter: 0, unlocked: 10, node: 5, runs: 2 } }));
  const track = { id: 572, name: '泡沫栗鼠', K: 200, chId: 0, j: 3, entryK: 197,
    entries: [197, 198], entryPool: [197, 198], probability: 1, safe: true, deferred: true,
    scope: ctx.PCG_BERRIES.scope(snapshot), lastBase: 190, tier: 0,
    origin: { chapter: 0, node: 4, runs: 2, base: 190 } };
  const pools = new Map(), odds = ctx.PCG_ACTUAL_ODDS.create(snapshot);
  function row(id, chId, { probability = 1, gain = 1, capture = 0.6, entries = [196, 197] } = {}) {
    const routes = entries.map(entryK => ({ id, chId, entryK, j: 200 - entryK, probability }));
    pools.set(chId, { id, probability });
    return { ...routes[0], name: ctx.PC_DATA[id]?.n || '#' + id, routes,
      shinyGain: gain, shinyBonusGain: gain, collection: { registered: gain === 0, gain }, captureOutcome: { state: 'catch', weight: capture }, captureChance: capture, shinyPriority: gain * capture * probability };
  }
  const engine = { cacheKey: () => 'fresh', nodes: () => Array.from({ length: 10 }, (_, j) => ({ j })),
    predict: (node, ch) => ({ candidates: pools.has(ch) ? [pools.get(ch)] : [] }) };
  const args = { track, checked: { state: 'deferred' }, rows: [], save: snapshot, base: 196, K: 200, tier: 0, engine, odds, lead: 5 };
  return { ctx, args, pools, row, choose: () => ctx.PCG_TRACKING_RECOVERY.choose(args) };
}

test('泡沫栗鼠临近复核优先换到同物种有效地图，允许如实显示更低阶段概率', () => {
  const h = fixture();
  h.args.rows = [h.row(10, 2, { gain: 3 }), h.row(572, 1, { probability: 0.3 })];
  const before = JSON.stringify(h.args);
  freeze(h.args.track); freeze(h.args.rows);
  const result = h.choose();
  assert.equal(result.kind, 'route'); assert.equal(result.track.id, 572); assert.equal(result.track.chId, 1);
  assert.equal(result.track.probability, 0.3); assert.equal(result.track.deferred, false);
  assert.equal(result.track.lastBase, 196); assert.notEqual(result.track.origin, h.args.track.origin);
  assert.equal(JSON.stringify(h.args), before);
});

test('无同物种安全路线时选择实际补图鉴期望收益最高的可执行候选', () => {
  const h = fixture();
  h.args.rows = [h.row(572, 1, { entries: [194] }), h.row(10, 2, { gain: 3, capture: 0.2 }),
    h.row(25, 3, { gain: 2, capture: 0.5 }), h.row(1, 4, { gain: 3, capture: 0.6, entries: [197] }),
    h.row(13, 5, { gain: 0, capture: 1 })];
  const result = h.choose();
  assert.equal(result.kind, 'target'); assert.equal(result.track.id, 25); assert.equal(result.track.shinyPriority, 1);
  assert.deepEqual(Array.from(result.track.entries), [196, 197]);
});

test('阶段概率按最终安全路线重算收益，不用物种行的旧最高概率排序', () => {
  const h = fixture(), row = h.row(10, 1, { gain: 3, probability: 0.2 });
  row.probability = 1; row.shinyPriority = 100;
  h.args.rows = [row, h.row(25, 2, { gain: 1, probability: 1 })];
  assert.equal(h.choose().track.id, 25);
});

test('远期目标暂时不可遇见仍保留，临近原准备窗口才允许换目标', () => {
  const h = fixture(); h.args.rows = [h.row(25, 2)]; h.args.base = 100;
  h.args.track.lastBase = 100; h.args.track.origin = undefined;
  assert.equal(h.choose(), null);
  h.args.base = 192; assert.equal(h.choose().track.id, 25);
});

test('没有补图鉴收益或只有过期窗口时保留旧目标；单点与非连续点可精准入图', () => {
  for (const options of [{ gain: 0 }, { entries: [194, 195] }]) {
    const h = fixture(); h.args.rows = [h.row(25, 1, options)];
    assert.equal(h.choose(), null, JSON.stringify(options));
  }
  for(const entries of [[196],[196,198],[198,199]]){const h=fixture();h.args.rows=[h.row(25,1,{entries})];assert.equal(h.choose().track.id,25);assert.deepEqual(Array.from(h.choose().track.entries),entries);}
});

test('新候选重新核对物种、任务遮蔽、节点、阶段概率、解锁与闪率资格', () => {
  for (const mode of ['species', 'veiled', 'node', 'probability', 'locked', 'odds', 'K', 'identity']) {
    const h = fixture(); h.args.rows = [h.row(25, 1)];
    if (mode === 'species') h.pools.set(1, { id: 99, probability: 1 });
    if (mode === 'veiled') h.pools.set(1, { id: 25, probability: 1, veiled: true });
    if (mode === 'node') h.args.engine.nodes = () => [];
    if (mode === 'probability') h.pools.set(1, { id: 25, probability: 0.3 });
    if (mode === 'locked') h.args.rows = [h.row(25, 11)];
    if (mode === 'odds') h.args.odds = { eligible: () => false };
    if (mode === 'K') h.args.K = 201;
    if (mode === 'identity') h.args.rows[0].routes.forEach(r => { r.id = 1; });
    assert.equal(h.choose(), null, mode);
  }
});

test('账号变化、回退、外部换章、已进图与结算不会被替代方案掩盖', () => {
  for (const mode of ['scope', 'rollback', 'chapter', 'node', 'failure', 'restarted', 'settling', 'completed', 'hard-pause', 'passed', 'risk']) {
    const h = fixture(); h.args.rows = [h.row(25, 1)];
    if (mode === 'scope') h.args.track.scope = 'other';
    if (mode === 'rollback') h.args.track.lastBase = 197;
    if (mode === 'chapter') h.args.track.origin.chapter = 3;
    if (mode === 'node') h.args.track.origin.node = 6;
    if (mode === 'failure') h.args.track.failure = '落点未通过';
    if (mode === 'restarted') h.args.track.restarted = true;
    if (mode === 'settling' || mode === 'completed') h.args.checked.state = mode;
    if (mode === 'hard-pause') h.args.checked = { state: 'paused', recoverable: false };
    if (mode === 'passed') h.args.base = 201;
    if (mode === 'risk') h.args.track.safe = false;
    assert.equal(h.choose(), null, mode);
  }
});

test('原窗口错过或条件暂停均可恢复，同章正常循环不误判回退', () => {
  for (const checked of [{ state: 'missed' }, { state: 'paused', recoverable: true }]) {
    const h = fixture(); h.args.rows = [h.row(25, 1)]; h.args.checked = checked;
    h.args.track.origin.node = 12; h.args.track.origin.runs = 1;
    assert.equal(h.choose().track.id, 25);
  }
});

test('状态标记只允许环境/路线/实际加成失败恢复，硬停止在暂存前校验来源', () => {
  const h = fixture(), track = { ...h.args.track, deferred: false, contextKey: 'old' };
  const evaluate = (t = track, odds = h.args.odds) => h.ctx.PCG_TRACKING.evaluate(t, h.args.save, 196, h.args.engine, odds);
  assert.equal(evaluate().recoverable, true);
  assert.equal(evaluate(track, { eligible: () => false }).recoverable, true);
  assert.equal(evaluate({ ...track, deferred: true, origin: { ...track.origin, chapter: 2 } }).recoverable, false);
  assert.equal(evaluate({ ...track, failure: '落点未通过' }).recoverable, false);
});

test('垫步交接在提前退出范围重规划，硬暂停和外部来源异常不能由交接覆盖', () => {
  for (const state of ['deferred', 'pending', 'ready']) {
    const h = fixture(); h.args.base = 180; h.args.track.lastBase = 180; h.args.track.origin.base = 180;
    h.args.track.handoffPending = true; h.args.checked = { state };
    h.args.rows = [h.row(572, 1, { probability: 0.3 })];
    const result = h.choose();
    assert.equal(result.track.id, 572); assert.equal(result.track.probability, 0.3);
    assert.equal(result.track.handoffPending, false); assert.equal(result.track.deferred, true);
    h.args.checked = { state: 'paused', recoverable: false }; assert.equal(h.choose(), null);
    h.args.checked = { state }; h.args.track.origin.chapter = 2; assert.equal(h.choose(), null);
  }
});

test('交接后已有合法窗口立即释放等待标记，进入精准 runner 导航范围时解除暂存', () => {
  const h = fixture();
  Object.assign(h.args.track, { handoffPending: true, deferred: false, entries: [196, 197], entryPool: [196, 197] });
  assert.equal(h.ctx.PCG_TRACKING_RECOVERY.releaseHandoff(h.args.track, { state: 'ready' }, 196, 5), true);
  assert.equal(h.args.track.handoffPending, false);

  const near = fixture();
  Object.assign(near.args.track, { handoffPending: true, deferred: true, entries: [200, 201], entryPool: [200, 201] });
  assert.equal(near.ctx.PCG_TRACKING_RECOVERY.releaseHandoff(near.args.track, { state: 'deferred' }, 196, 5), true);
  assert.equal(near.args.track.handoffPending, false);
  assert.equal(near.args.track.deferred, false);

  const far = fixture();
  Object.assign(far.args.track, { handoffPending: true, deferred: true, entries: [210, 211], entryPool: [210, 211] });
  assert.equal(far.ctx.PCG_TRACKING_RECOVERY.releaseHandoff(far.args.track, { state: 'deferred' }, 196, 5), false);
  assert.equal(far.args.track.handoffPending, true);
});

test('仅窄窗口的风险等待可转安全路线，真实失败不得借风险标记自动清除', () => {
  const h = fixture();
  Object.assign(h.args.track, { safe: false, riskPaused: true, deferred: false });
  h.args.checked = { state: 'paused', recoverable: true };
  h.args.rows = [h.row(572, 1, { probability: 0.3 })];
  const recovered = h.choose();
  assert.equal(recovered.track.safe, true);
  assert.equal(recovered.track.riskPaused, false);
  assert.equal(recovered.track.id, 572);
  for (const failure of ['进度回退', '落点未通过']) {
    h.args.track.failure = failure;
    assert.equal(h.choose(), null);
  }
});

function reselectFixture() {
  const ctx = load(); let now = 0;
  const snapshot = save({ wildN: 150, adv: { chapter: 0, unlocked: 2, node: 5, runs: 5889, nodes: Array(40).fill({}) } });
  const track = { id: 25, K: 200, lastBase: 140, scope: ctx.PCG_BERRIES.scope(snapshot),
    origin: { chapter: 0, node: 36, runs: 5889, base: 140 }, failure: '节点重置', failureCode: 'source-reset' };
  const args = { enabled: true, track, save: snapshot, base: 150, checked: { state: 'paused' }, blocked: false };
  const guard = ctx.PCG_TRACKING_RECOVERY.createReselect(() => now);
  return { ctx, args, guard, at: n => { now = n; return guard.observe(args); } };
}

test('同轮次36到5的节点重置需明确开启并等待30秒，输入存档不变', () => {
  const h = reselectFixture(), before = JSON.stringify(h.args);
  freeze(h.args.track); freeze(h.args.save);
  h.args.enabled = false; assert.equal(h.at(0).ready, false);
  h.args.enabled = true; assert.equal(h.at(0).ready, false);
  assert.equal(h.at(29999).ready, false); assert.equal(h.at(30000).ready, true);
  assert.equal(JSON.stringify(h.args), before);
});

test('来源刚变化须连续观察稳定，战斗/后台/离线阻塞重置等待，不累计后台时长', () => {
  const h = reselectFixture(); h.at(0);
  h.args.blocked = true; h.at(29000);
  h.args.blocked = false; assert.equal(h.at(60000).ready, false);
  assert.equal(h.at(90000).ready, true);
  h.args.save.adv.node = 1; assert.equal(h.at(91000).ready, false);
  assert.equal(h.at(92000).ready, true);
  h.args.enabled = false; h.at(93000); h.args.enabled = true;
  assert.equal(h.at(100000).ready, false);
});

test('观察到真实计数回退或换号后，即使计数追平与账号切回也不自动恢复', () => {
  for (const mode of ['rollback', 'account']) {
    const h = reselectFixture(); h.at(0);
    if (mode === 'rollback') h.args.base = 149;
    else h.args.save.trainer.id = 99;
    assert.equal(h.at(1000).ready, false);
    h.args.base = 151; h.args.save.trainer.id = 42;
    assert.equal(h.at(100000).ready, false, mode);
  }
});

test('已进图、未知落点和普通远期目标不得因超时被重选，实时暂缺必须重新等待', () => {
  for (const values of [{ restarted: true }, { failureCode: 'source-unsafe' }, { failure: undefined, deferred: true }]) {
    const h = reselectFixture(); Object.assign(h.args.track, values); h.at(0);
    assert.equal(h.at(100000).ready, false);
  }
  const h = reselectFixture(); h.at(0); h.guard.pause();
  assert.equal(h.at(100000).ready, false); assert.equal(h.at(130000).ready, true);
});

test('来源异常使用结构化类型，不把真实回退或已进图归入可恢复中断', () => {
  const h = reselectFixture(), classify = h.ctx.PCG_TRACKING_RECOVERY.sourceFailure;
  assert.equal(classify(h.args.track, h.args.save, 150), 'source-reset');
  assert.equal(classify(h.args.track, h.args.save, 139), 'source-unsafe');
  assert.equal(classify({ ...h.args.track, restarted: true }, h.args.save, 150), 'source-unsafe');
});

test('已经中断后等待战斗结束再重选，连续战斗不会反复重置中断计时', () => {
  const h = reselectFixture(); h.args.settling = true;
  h.at(0); assert.equal(h.at(30000).ready, false);
  h.args.settling = false; assert.equal(h.at(30001).ready, true);
});

test('恢复新目标遵循属性图鉴开关，不使用无加成或投球待核实形态，原同物种仍保持', () => {
  const h=fixture(), nonBonus=h.row(20101,1), good=h.row(25,2);
  nonBonus.shinyBonusGain=0; nonBonus.shinyPriority=50;
  h.args.rows=[nonBonus,good];
  assert.equal(h.choose().track.id,25);
  h.args.includeNonBonusForms=true;
  assert.ok(h.choose());
  good.captureOutcome.state='unknown';
  assert.equal(h.choose().track.id,20101);
  h.args.includeNonBonusForms=false;
  assert.equal(h.choose(),null);
  const same=h.row(572,3); same.shinyBonusGain=0; h.args.rows=[same];
  assert.equal(h.choose().track.id,572); assert.equal(h.choose().kind,'route');
});

test('定向目标即使另一个 K 有同一物种和安全节点，也不能借普通路线恢复跳写预约 K',()=>{
 const h=fixture();h.args.track.fixedTarget=true;const row=h.row(572,1);
 h.args.K=201;row.routes.forEach(r=>{r.j=201-r.entryK;});row.j=201-row.entryK;h.args.rows=[row];
 assert.equal(h.choose(),null);
 h.args.K=200;row.routes.forEach(r=>{r.j=200-r.entryK;});row.j=200-row.entryK;
 assert.equal(h.choose().track.K,200);
});

test('来源重算只选原物种与原K，未重算前不释放旧落点；其他可抓候选不得替换',()=>{
 const h=fixture();Object.assign(h.args.track,{sourceReplanPending:true,riskPaused:true,handoffPending:true,paddingHandedOff:true});
 h.args.checked={state:'paused',recoverable:true};
 h.args.rows=[h.row(25,1)];assert.equal(h.choose(),null);
 assert.equal(h.ctx.PCG_TRACKING_RECOVERY.releaseHandoff(h.args.track,{state:'ready'},196,5),false);
 h.args.rows.push(h.row(572,2));const result=h.choose();assert.equal(result.track.id,572);assert.equal(result.track.K,200);assert.equal(result.track.sourceReplanPending,false);assert.equal(result.track.riskPaused,false);assert.equal(result.track.paddingHandedOff,false);
});

test('暂停前已确认未提交的来源异常：两个新鲜快照自动恢复原K，临时特殊任务等待，真实回退仍拒绝',()=>{
 const c=load(),C=c.PCG_TRACKING_CONTROLLER,R=c.PCG_TRACKING_RECOVERY;
 const s=save({wildN:101,accountRevision:1,adv:{chapter:0,node:7,runs:10,unlocked:90,nodes:Array(10).fill({type:'wild'}),paddingRuleVerified:true}});
 const t={id:572,K:300,scope:c.PCG_BERRIES.scope(s),lastBase:101,origin:C.anchor(s),failure:'节点重置',failureCode:'source-reset',sourceFailureBeforeSubmit:true};
 const reset={...s,adv:{...s.adv,node:0}};let reads=0;
 const r=R.resumeSource(t,()=>{reads++;return reset});assert.equal(r.kind,'replan');assert.equal(reads,2);
 assert.equal(R.resumeSource({...t,sourceFailureBeforeSubmit:false},()=>reset).kind,'unsafe');
 assert.equal(R.resumeSource(t,()=>({...reset,wildN:100})).kind,'unsafe');
 assert.equal(R.resumeSource(t,()=>({...reset,adv:{...reset.adv,event:{id:1}}})).kind,'wait');
 const cross={...reset,adv:{...reset.adv,chapter:83,node:0}};assert.equal(R.resumeSource(t,()=>cross).kind,'replan');
 assert.equal(R.clearSourceFailure(t),true);C.replan(t,r.save);assert.equal(t.K,300);assert.equal(t.id,572);assert.equal(t.failure,undefined);assert.equal(t.sourceReplanPending,true);
});
