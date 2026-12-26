const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');
const plain = x => JSON.parse(JSON.stringify(x));
const now = Date.now();
function setup() {
  const c = load(), original = c.PCG_ENCOUNTERS.create;
  c.PCG_ROAD_SHINY.wildRoll = () => 0; // synthetic K=200 has fixture tier 0
  c.PCG_CAPTURE_OUTCOME.evaluate = (s, row) => ({ state: row.id === 10 || row.id === 132 ? 'catch' : 'flee' });
  c.PCG_ENCOUNTERS.create = (s, at) => ({ ...original(s, at), nodes: () => Array(8).fill({}),
    predict: () => ({ candidates: [{ id: s.buffs?.rare?.key === 'nanab-berry' ? 132 : 16, probability: 1 }] }) });
  c.PCG_ROUTING.build = s => {
    const id = s.buffs?.rare?.key === 'nanab-berry' ? 132 : 16;
    const routes = [197, 198].map(entryK => ({ id, chId: 0, probability: 1, entryK, j: 200 - entryK }));
    return [{ ...routes[0], routes, rate: 255, name: id === 132 ? '百变怪' : '波波' }];
  };
  const s = freeze(save({ wildN: 190, items: { 'nanab-berry': 2, 'enigma-berry': 2, 'bluk-berry': 2 },
    dex: { 16: { shiny: true }, 17: { shiny: true }, 18: { shiny: true } }, adv: { chapter: 0, unlocked: 1 } }));
  const scan = { ready: true, base: 190, merged: [{ gap: 10, tier: 0 }] };
  return { c, s, scan };
}
test('当前列表无可捕获补图鉴目标，蕉香果试算可拓展百变怪且不改真实列表', () => {
  const { c, s, scan } = setup(), before = JSON.stringify(s);
  const p = c.PCG_TARGET_BERRIES.discover(s, scan, { now });
  assert.equal(p.track.id, 132); assert.deepEqual(plain(p.keys), ['nanab-berry']);
  assert.equal(c.PCG_ROUTING.build(s)[0].id, 16);
  assert.equal(JSON.stringify(s), before);
  const plan = c.PCG_TARGET_BERRIES.opportunityPlan(p, s, { now });
  assert.equal(plan.ready, true); assert.equal(plan.key, 'nanab-berry');
  assert.match(plan.reason, /生效前不作为真实候选/);
  const after = c.PCG_TARGET_BERRIES.project(s, ['nanab-berry'], now);
  assert.equal(c.PCG_TARGET_BERRIES.opportunityPlan(p, after, { now }).confirmed, true);
});
test('拓展尊重果子管理同类选择与有效果，缺货不借另一背包，变更授权取消旧方案', () => {
  const { c, s, scan } = setup();
  assert.equal(c.PCG_TARGET_BERRIES.discover(s, scan, { now, selected: ['bluk-berry'] }), null);
  const p = c.PCG_TARGET_BERRIES.discover(s, scan, { now, selected: ['nanab-berry'] });
  assert.equal(p.track.id, 132);
  assert.equal(c.PCG_TARGET_BERRIES.opportunityPlan(p, s, { now, selected: ['bluk-berry'] }).ready, false);
  const active = { ...s, buffs: { rare: { key: 'bluk-berry', until: now + 300000 } } };
  assert.equal(c.PCG_TARGET_BERRIES.discover(active, scan, { now }), null);
  const noStock = { ...s, items: {}, link: { from: 'kanto', to: 'johto', side: 'from', stash: { items: { 'nanab-berry': 99 } } } };
  assert.equal(c.PCG_TARGET_BERRIES.discover(noStock, scan, { now }), null);
  assert.equal(c.PCG_TARGET_BERRIES.opportunityPlan(p, { ...s, wildN: 189 }, { now }).ready, false);
  assert.equal(c.PCG_TARGET_BERRIES.opportunityPlan(p, { ...s, wildN: 201 }, { now }).ready, false);
});
test('拓展扫描有界、远期没有测速不抢吃；果子效果不改善时不找伪目标', () => {
  const { c, s, scan } = setup();
  let calls = 0;
  const build = c.PCG_ROUTING.build;
  c.PCG_ROUTING.build = (...args) => { calls++; return build(...args); };
  const far = { ...scan, merged: Array.from({ length: 20 }, (_, i) => ({ gap: 1000 + i * 100, tier: 0 })) };
  c.PCG_TARGET_BERRIES.discover(s, far, { now });
  assert.ok(calls <= 21);
  const p = c.PCG_TARGET_BERRIES.discover(s, scan, { now });
  assert.equal(c.PCG_TARGET_BERRIES.opportunityPlan({ ...p, track: { ...p.track, K: 1000, entries: [997, 998] } }, s, { now }).ready, false);
  assert.equal(c.PCG_TARGET_BERRIES.opportunityPlan(p, s, { now, etaFor: () => [3000000, 3100000] }).ready, false);
  assert.equal(c.PCG_TARGET_BERRIES.discover({ ...s, items: { 'enigma-berry': 5 } }, scan, { now }), null);
});

test('同一闪点已有鸭宝宝，蕉香果预演仍列出新增壶壶，不消耗同稀有度低收益方案', () => {
  const c = load(), time = new Date(2026, 11, 23, 12).getTime();
  const s = freeze(save({ trainer: { id: 98, since: 1700000000 }, items: { 'nanab-berry': 3 },
    adv: { chapter: 0, unlocked: 101, gifts: {}, badges: [], capture: { on: true } } }));
  const rows = c.PCG_ROUTING.build(s, 100, 141, c.PCG_ENCOUNTERS.create(s, time));
  assert.ok(rows.some(r => r.name === '鸭宝宝'));
  const preview = c.PCG_TARGET_BERRIES.createPreview(), hit = { gap: 41, tier: 0 };
  const options = { base: 100, now: time, mode: 'rarity', tier: 'rare' };
  const result = preview(s, hit, rows, options);
  const p = result.proposals.find(x => x.track.name === '壶壶');
  assert.ok(p); assert.deepEqual(plain(p.keys), ['nanab-berry']);
  assert.equal(result.best, null);
  assert.ok(!result.proposals.some(x => x.track.name === '鸭宝宝'));
  assert.equal(preview(s, hit, rows, { ...options, name: '鸭宝宝' }).proposals.length, 0);
  assert.equal(preview(s, hit, rows, { ...options, selected: ['bluk-berry'] }).proposals.length, 0);
  assert.equal(s.items['nanab-berry'], 3);
});

test('稀有优先允许提升稀有度，补图鉴模式不替换更高收益，缓存前进时重验安全窗口', () => {
  const { c, s, scan } = setup();
  const live = { ...s, dex: {} };
  c.PC_ENCOUNTER_DATA.tiers = { ...c.PC_ENCOUNTER_DATA.tiers, 16: 'common', 132: 'rare' };
  c.PCG_CAPTURE_OUTCOME.evaluate = () => ({ state: 'catch', weight: 1 });
  const preview = c.PCG_TARGET_BERRIES.createPreview(), rows = c.PCG_ROUTING.build(live);
  const run = (mode, base = 190) => preview(live, { ...scan.merged[0], gap: 200 - base }, rows, { now, mode, base });
  assert.equal(run('dex').best, null);
  const best = run('rarity').best;
  assert.equal(best.track.id, 132);
  assert.deepEqual(plain(best.keys), ['nanab-berry']);
  assert.equal(run('rarity', 198).proposals.length, 0);
  assert.equal(c.PCG_TARGET_BERRIES.opportunityPlan(best, { ...live, wildN: 198 }, { now }).ready, false);
  assert.match(c.PCG_TARGET_BERRIES.opportunityPlan(best, { ...live, wildN: 198 }, { now }).reason,/精准入图余量不足/);
  const fed=c.PCG_TARGET_BERRIES.project({...live,wildN:198},best.keys,now);
  assert.equal(c.PCG_TARGET_BERRIES.opportunityPlan(best,fed,{now}).confirmed,true,'已经生效的精准单点无需额外消费即可确认');
  assert.equal(c.PCG_TARGET_BERRIES.opportunityPlan(best, { ...live, adv: { ...live.adv, zone: 1 } }, { now }).ready, false);
});

test('双果预演逐颗核实，第二颗未生效时不能当成真实候选', () => {
  const { c, s, scan } = setup(), api = c.PCG_TARGET_BERRIES;
  const build = c.PCG_ROUTING.build, create = c.PCG_ENCOUNTERS.create;
  const projected = x => x.buffs?.dex ? x : { ...x, buffs: {} };
  c.PCG_ROUTING.build = x => build(projected(x));
  c.PCG_ENCOUNTERS.create = (x, at) => create(projected(x), at);
  const p = api.createPreview()(s, scan.merged[0], build(s), { now, base: 190 }).best;
  assert.deepEqual(plain(p.keys), ['nanab-berry', 'enigma-berry']);
  const first = api.project(s, [p.keys[0]], now);
  assert.equal(api.opportunityPlan(p, first, { now }).key, 'enigma-berry');
  assert.equal(api.confirmedRow(p, first), null);
  const both = api.project(first, [p.keys[1]], now);
  assert.equal(api.opportunityPlan(p, both, { now }).confirmed, true);
  assert.equal(api.confirmedRow(p, both).row.id, 132);
});

test('预约固定物种和绝对 K，远期等待、临近后可吃果、手动生效直接确认', () => {
  const {c,s,scan}=setup(), api=c.PCG_TARGET_BERRIES, p=api.discover(s,scan,{now});
  const record={id:p.track.id,K:p.track.K,tier:p.track.tier,scope:p.scope,base:p.base,keys:p.keys};
  const far=api.rebuildReservation(record,s,{now,etaFor:()=>[3000000,3100000]});
  assert.equal(far.state,'waiting'); assert.equal(far.track.id,132); assert.equal(far.track.K,200);
  assert.equal(api.rebuildReservation(record,s,{now}).ready,true);
  const after=api.project(s,['nanab-berry'],now);
  const manual=api.rebuildReservation(record,after,{now,etaFor:()=>[1000,3000]});
  assert.equal(manual.confirmed,true); assert.equal(manual.row.id,132);
  assert.equal(api.rebuildReservation(record,after,{now,etaFor:()=>[3000000,3100000]}).confirmed,false);
  const nearExpire={...after,buffs:{rare:{key:'nanab-berry',until:now+1000}}};
  const insufficient=api.rebuildReservation(record,nearExpire,{now,etaFor:()=>[1000,3000]});
  assert.equal(insufficient.ready,false);assert.equal(insufficient.confirmed,false);assert.match(insufficient.reason,/剩余时间不足/);
  const later={...record,K:201};
  assert.equal(api.rebuildReservation(later,s,{now}).track.K,201);
});
test('预约不会擅自扩大果子授权或越过账号、回退、过期、同族和库存限制', () => {
  const {c,s,scan}=setup(), api=c.PCG_TARGET_BERRIES,p=api.discover(s,scan,{now});
  const r={id:p.track.id,K:p.track.K,tier:p.track.tier,scope:p.scope,base:p.base,keys:p.keys};
  assert.equal(api.rebuildReservation({...r,keys:[]},s,{now}).ready,false);
  assert.equal(api.rebuildReservation(r,{...s,wildN:189},{now}).state,'invalid');
  assert.equal(api.rebuildReservation(r,{...s,wildN:200},{now}).state,'expired');
  assert.equal(api.rebuildReservation(r,{...s,trainer:{since:1,id:2}},{now}).state,'invalid');
  assert.equal(api.rebuildReservation(r,null,{now}).state,'waiting');
  assert.equal(api.rebuildReservation({...r,tier:1},s,{now}).state,'invalid');
  assert.equal(api.rebuildReservation(r,{...s,wildN:null,stats:{battles:190}},{now}).state,'waiting');
  assert.equal(api.rebuildReservation(r,{...s,items:{}},{now}).state,'blocked');
  assert.equal(api.rebuildReservation(r,s,{now,canSpend:()=>false}).state,'blocked');
  const conflict={...s,buffs:{rare:{key:'bluk-berry',until:now+3600000}}};
  assert.match(api.rebuildReservation(r,conflict,{now}).reason,/同族/);
  const after=api.project(s,['nanab-berry'],now);
  assert.equal(api.rebuildReservation({...r,keys:[]},after,{now}).confirmed,true);
});
test('旧环境变化时重新规划固定 K；缓存同秒复用，手动果效变化立即失效', () => {
  const {c,s,scan}=setup(), api=c.PCG_TARGET_BERRIES,p=api.discover(s,scan,{now});
  const record={id:p.track.id,K:p.track.K,tier:p.track.tier,scope:p.scope,base:p.base,keys:p.keys,manual:true,contextKey:'旧天气'};
  let calls=0;const build=c.PCG_ROUTING.build;c.PCG_ROUTING.build=(...args)=>{calls++;return build(...args)};
  const plan=api.createReservationPlanner();
  assert.equal(plan(record,s,{now}).ready,true); const previous=calls;
  assert.equal(plan(record,s,{now}).ready,true);assert.equal(calls,previous);
  const after=api.project(s,['nanab-berry'],now);
  assert.equal(plan(record,after,{now}).confirmed,true);assert.ok(calls>previous);
  assert.equal(api.opportunityPlan({...p,manual:true,contextKey:'旧天气'},s,{now}).ready,true);
});

test('环境变化后可选原授权组合的最少必要果，不浪费也不扩大授权',()=>{
  const {c,s,scan}=setup(),api=c.PCG_TARGET_BERRIES,p=api.discover(s,scan,{now});
  const record={id:p.track.id,K:p.track.K,tier:p.track.tier,scope:p.scope,base:p.base,keys:['nanab-berry','enigma-berry']};
  const plan=api.rebuildReservation(record,s,{now});
  assert.equal(plan.ready,true);assert.deepEqual(plain(plan.keys),['nanab-berry']);
});

test('无属性收益的未登记形态不可被自动果子拓展或旧预演消费，开启开关才可选', () => {
  const {c,s,scan}=setup(), api=c.PCG_TARGET_BERRIES, original=c.PCG_SHINY_INVENTORY.create;
  c.PCG_SHINY_INVENTORY.create=save=>{const model=original(save);return {...model,bonusGain:id=>id===132?0:model.bonusGain(id)};};
  const rows=c.PCG_ROUTING.build(s), preview=api.createPreview();
  const opts={now,base:scan.base,selected:['nanab-berry']};
  assert.equal(api.discover(s,scan,opts),null);
  assert.equal(preview(s,scan.merged[0],rows,opts).proposals.length,0);
  const enabled={...opts,includeNonBonusForms:true}, proposal=api.discover(s,scan,enabled);
  assert.equal(proposal.track.id,132);
  assert.equal(preview(s,scan.merged[0],rows,enabled).best.track.id,132);
  assert.equal(api.opportunityPlan(proposal,s,enabled).ready,true);
  const stale=api.opportunityPlan(proposal,s,opts);
  assert.equal(stale.ready,false); assert.match(stale.reason,/图鉴收益或筛选已变化/);
});
