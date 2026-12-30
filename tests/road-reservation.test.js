const test = require('node:test');
const assert = require('node:assert/strict');
const { legacyBoot:boot } = require('./hud-selection-fixture.cjs');
const wait = () => new Promise(resolve => setImmediate(resolve));
const K = 143340, OTHER = 145500;
function scenario(data, base, buffs = {}, id = 42, nextId=669) {
  const clone = value => JSON.parse(JSON.stringify(value));
  const storage = { get: async () => clone(data), set: async changes => Object.assign(data, clone(changes)) };
  let preview, attempts = [];
  const h = boot({ storage, setup(ctx) {
    const engine = ctx.PCG_ENCOUNTERS.create, makePace = ctx.PCG_TRACKING_PACE.create, render = ctx.PCG_HUD_UI.renderPreview;
    ctx.PCG_TRACKING_PACE.create = () => { const p = makePace(); return { ...p, state: gap => ({ ...p.state(gap),
      eta: gap > 100 ? [3100000,3400000] : [10000,15000] }) }; };
    ctx.PCG_ROAD_SHINY.wildRoll = () => 0;
    ctx.PCG_ROAD_SHINY.scan = save => ({ ready: true, base: save.wildN, merged: [K, OTHER].filter(k => k >= save.wildN).map(k => ({ gap: k-save.wildN, tier: 0 })) });
    const ids = (save,k) => k===OTHER?[nextId]:(save.buffs?.dex?.key === 'enigma-berry' || save.buffs?.rare?.key === 'nanab-berry') && k === K ? [669,446] : [669];
    ctx.PCG_ROUTING.build = (save,base,k) => ids(save,k).map(id => ({
      id, name: ctx.PC_DATA[id]?.n, rate: 255, chId: 0, j: 2, entryK: k-2, probability: 1,
      routes: [k-3,k-2].map(entryK => ({ id, chId: 0, probability: 1, j: k-entryK, entryK }))
    }));
    ctx.PCG_ENCOUNTERS.create = (save,now) => ({ ...engine(save,now), nodes: () => Array(8).fill({}),
      predict: (_node,_chapter,k) => ({ candidates: ids(save,k).map(id => ({ id, probability: 1 })) }) });
    ctx.PCG_HUD_UI.renderPreview = (box, proposals, enabled, choose) => { preview = { proposals, enabled, choose }; render(box, proposals, enabled, choose); };
    ctx.PCG_BERRY_ACTIONS.eat = async key => { attempts.push(key); return { ok: false, reason: '合成环境不点击果子' }; };
  } });
  h.setSave({ ...h.snapshot(), trainer: { ...h.snapshot().trainer, id }, wildN: base, items: { 'enigma-berry': 3 }, buffs });
  return { h, preview: () => preview, attempts };
}
const card = h => h.elements.get('pc-track').innerHTML;
const prefs = (data,id=42) => Object.values(data).find(x => x?.reservation?.scope && x.reservation.id === 446);
async function start(a) {
  await wait(); a.h.tick();
  a.h.elements.get('pc-panel').hidden = false; a.h.elements.get('pc-tab-road').onclick();
  a.h.elements.get('pc-preview').querySelector = selector => selector === 'details[open]' ? { open: true } : null;
  a.h.elements.get('pc-track-berry').onclick(); a.h.tick();
}
test('远期小卡比兽预约与浏览K分离：刷新后仍锁原K，手动果效仅在实际安全时确认，无重复消耗', async () => {
  const data = {}, a = scenario(data,K-599); await start(a);
  const proposal = a.preview().proposals.find(p=>p.track.id===446);
  assert.equal(proposal.track.K,K);
  a.preview().choose(proposal); a.h.tick();await wait();
  assert.match(card(a.h), /小卡比兽.*143,340/);
  assert.match(card(a.h), /预约目标较远/);
  const writes=a.h.elements.get('pc-track').writes;for(let i=0;i<4;i++)a.h.tick();
  assert.equal(a.h.elements.get('pc-track').writes,writes,'锁定预约卡不经过中间空闲卡再重绘');
  a.h.elements.get('pc-road-next').onclick();
  assert.match(a.h.elements.get('pc-road-browse-status').textContent,/K 145500/);
  assert.doesNotMatch(a.h.elements.get('pc-preview').innerHTML,/小卡比兽/);
  assert.equal(prefs(data).reservation.K,K);
  assert.ok(!('routes' in prefs(data).reservation) && !('track' in prefs(data).reservation));
  await wait();
  const b = scenario(data,K-594); await wait(); b.h.tick();
  assert.match(card(b.h),/小卡比兽.*594.*143,340/);
  assert.doesNotMatch(card(b.h),/花蓓蓓/);
  assert.match(b.h.elements.get('pc-road-browse-status').textContent,/K 145500/);
  const active = {dex:{key:'enigma-berry',until:Date.now()+3600000}};
  b.h.setSave({...b.h.snapshot(),buffs:active});b.h.tick();
  assert.match(card(b.h),/小卡比兽/);assert.deepEqual(b.attempts,[]);
  const afterFruit = scenario(data,K-589,active);await wait();afterFruit.h.tick();
  assert.match(card(afterFruit.h),/小卡比兽.*589.*143,340/);assert.deepEqual(afterFruit.h.actions,[]);assert.deepEqual(afterFruit.attempts,[]);
  b.h.setSave({...b.h.snapshot(),wildN:K-80,buffs:active});b.h.tick();
  assert.match(card(b.h),/小卡比兽.*143,340/);
  assert.match(b.h.elements.get('pc-road-browse-status').textContent,/K 143340/);
  b.h.tick(); assert.deepEqual(b.h.selected(),['446']); assert.deepEqual(b.attempts,[]);
  assert.equal(prefs(data).reservation.id,446);
  b.h.elements.get('pc-list').rows.find(row=>row.dataset.id==='446').onclick();b.h.tick();
  assert.deepEqual(Array.from(prefs(data).reservation.keys),['enigma-berry']);
  const c = scenario(data,K-75,{dex:{key:'enigma-berry',until:Date.now()+3600000}});await wait();c.h.tick();
  assert.match(card(c.h),/小卡比兽/);assert.deepEqual(c.h.selected(),['446']);assert.deepEqual(c.attempts,[]);
  const other = scenario(data,K-75,{},777);await wait();other.h.tick();assert.doesNotMatch(card(other.h),/小卡比兽/);
  c.h.setSave({...c.h.snapshot(),wildN:K+1});c.h.tick();
  assert.match(card(c.h),/小卡比兽.*已过期/);assert.deepEqual(c.h.actions,[]);
  c.h.elements.get('pc-reservation-cancel').onclick();c.h.tick();assert.equal(c.h.elements.get('pc-reservation-actions').hidden,true);
});
test('恢复已准备或进图但结果未知的预约，只显示锁定，不重入地图', async () => {
  const data = {}, a = scenario(data,K-599); await start(a);
  a.preview().choose(a.preview().proposals.find(p=>p.track.id===446));a.h.tick();await wait();
  prefs(data).reservation.armed = true;
  const b = scenario(data,K-80,{dex:{key:'enigma-berry',until:Date.now()+3600000}});await wait();b.h.tick();
  assert.match(card(b.h),/刷新后无法确认落点/);assert.deepEqual(b.h.actions,[]);assert.deepEqual(b.attempts,[]);
});

test('来源暂缺不写推算进度；回退持久暂停，已关闭自动追踪不消费，果族冲突不覆盖', async () => {
  const data = {}, a = scenario(data,K-599); await start(a);
  a.preview().choose(a.preview().proposals.find(p=>p.track.id===446));a.h.tick();await wait();
  const initial=prefs(data).reservation.lastBase, wildBase=a.h.ctx.PCG_ROAD_SHINY.wildBase;
  a.h.ctx.PCG_ROAD_SHINY.wildBase=save=>({...wildBase(save),live:false});
  a.h.setSave({...a.h.snapshot(),wildN:K-590});a.h.tick();
  assert.equal(prefs(data).reservation.lastBase,initial);
  assert.match(card(a.h),/等待有效实时遇敌计数/);
  a.h.ctx.PCG_ROAD_SHINY.wildBase=wildBase;
  a.h.setSave({...a.h.snapshot(),wildN:K-600});a.h.tick();
  assert.match(card(a.h),/进度回退/);
  a.h.setSave({...a.h.snapshot(),wildN:K-595});a.h.tick();
  assert.match(card(a.h),/进度回退/);
  assert.deepEqual(a.attempts,[]);assert.deepEqual(a.h.actions,[]);
  await wait();
  const paused = scenario(data,K-80,{dex:{key:'enigma-berry',until:Date.now()+3600000}});
  await wait();paused.h.elements.get('pc-auto-track').onchange({target:{checked:false}});paused.h.tick();
  assert.match(card(paused.h),/已暂停.*进度回退/);assert.deepEqual(paused.attempts,[]);assert.deepEqual(paused.h.actions,[]);
  const saved=prefs(data);saved.reservation.paused='';saved.reservation.keys=['nanab-berry'];saved.autoTrack=true;saved.roadMode='automatic';
  const conflict=scenario(data,K-80,{rare:{key:'bluk-berry',until:Date.now()+3600000}});
  conflict.h.setSave({...conflict.h.snapshot(),items:{'nanab-berry':3}});await wait();conflict.h.tick();
  assert.match(card(conflict.h),/同族其他果效/);assert.deepEqual(conflict.attempts,[]);assert.deepEqual(conflict.h.actions,[]);
});

test('来源章节变化暂停后明确点选同一安全候选可重新复核，保留原预约果子，不误报等待', async () => {
  const data={}, a=scenario(data,K-599);await start(a);
  a.preview().choose(a.preview().proposals.find(p=>p.track.id===446));a.h.tick();await wait();
  const active={dex:{key:'enigma-berry',until:Date.now()+3600000}};
  prefs(data).reservation.paused='已切换来源章节，请重新选择目标';
  const b=scenario(data,K-80,active);await wait();b.h.tick();
  assert.match(card(b.h),/已切换来源章节/);
  const candidate=b.h.elements.get('pc-list').rows.find(r=>r.dataset.id==='446');
  assert.ok(candidate);candidate.onclick();b.h.tick();
  assert.doesNotMatch(card(b.h),/已切换来源章节/);
  assert.deepEqual(Array.from(prefs(data).reservation.keys),['enigma-berry']);
  assert.equal(prefs(data).reservation.K,K);
  assert.equal(b.h.elements.get('pc-selection-note').textContent,'');
  assert.deepEqual(b.attempts,[]);assert.deepEqual(b.h.actions,[]);
  prefs(data).reservation.paused='进度回退，取消后重新预约';
  const c=scenario(data,K-70,active);await wait();c.h.tick();
  c.h.elements.get('pc-list').rows.find(r=>r.dataset.id==='446').onclick();c.h.tick();
  assert.match(card(c.h),/进度回退/);assert.deepEqual(c.h.actions,[]);assert.deepEqual(c.attempts,[]);
});

test('取消预约保留原闪点，等待明确选择，跨点搜索不遗漏原先卡比兽', async () => {
  const data={}, a=scenario(data,K-599);await start(a);
  a.preview().choose(a.preview().proposals.find(p=>p.track.id===446));a.h.tick();await wait();
  a.h.elements.get('pc-road-next').onclick();
  assert.match(a.h.elements.get('pc-road-browse-status').textContent,/查看 K 145500/);
  const active={dex:{key:'enigma-berry',until:Date.now()+3600000}};
  a.h.setSave({...a.h.snapshot(),buffs:active,wildN:K-400});a.h.tick();
  a.h.elements.get('pc-reservation-cancel').onclick();a.h.tick();
  assert.equal(a.h.elements.get('pc-reservation-actions').hidden,true);
  assert.match(a.h.elements.get('pc-road-browse-status').textContent,/查看 K 143340/);
  assert.match(card(a.h),/保留原闪点/);assert.deepEqual(a.h.selected(),[]);
  a.h.elements.get('pc-road-next').onclick();assert.match(a.h.elements.get('pc-road-browse-status').textContent,/查看 K 145500/);
  a.h.elements.get('pc-road-browse-search').oninput({target:{value:'小卡比兽'}});
  a.h.elements.get('pc-road-browse-find').onclick();assert.match(a.h.elements.get('pc-road-browse-status').textContent,/K 143340.*已找到/);
  const target=a.h.elements.get('pc-list').rows.find(row=>row.dataset.id==='446');assert.ok(target&&!target.pressed);
  target.onclick();a.h.tick();assert.deepEqual(a.h.selected(),['446']);assert.deepEqual(a.attempts,[]);assert.deepEqual(a.h.actions,[]);
});

test('自然捕获预约目标且本轮结算完成：即使未自动进图或曾暂停，也立即清除预约按钮与原闪点',async()=>{
  const data={},a=scenario(data,K-599);await start(a);
  a.preview().choose(a.preview().proposals.find(p=>p.track.id===446));a.h.tick();await wait();
  assert.equal(a.h.elements.get('pc-reservation-actions').hidden,false);
  const captured={uid:'native-catch',id:446,shiny:true,wk:K};
  a.h.setSave({...a.h.snapshot(),wildN:K+1,mons:[captured],adv:{...a.h.snapshot().adv,battle:{kind:'wild',wk:K},reward:true}});
  a.h.tick();assert.equal(a.h.elements.get('pc-reservation-actions').hidden,false,'奖励尚未结算不能抢先清除');
  a.h.setSave({...a.h.snapshot(),adv:{...a.h.snapshot().adv,battle:null,reward:null}});a.h.tick();
  assert.equal(a.h.elements.get('pc-reservation-actions').hidden,true);await wait();assert.equal(prefs(data),undefined);
  assert.match(a.h.elements.get('pc-capture-last').textContent,/小卡比兽.*已核实异色入包/);
  assert.doesNotMatch(a.h.elements.get('pc-road-browse-status').textContent,/查看 K 143340/);
  assert.deepEqual(a.attempts,[]);assert.deepEqual(a.h.actions,[]);
});
test('刷新后的未知进图有确切原生捕获证据才能完成预约，不匹配或未结算均保留',async()=>{
  const data={},a=scenario(data,K-599);await start(a);
  a.preview().choose(a.preview().proposals.find(p=>p.track.id===446));a.h.tick();await wait();
  prefs(data).reservation.entered=true;prefs(data).reservation.paused='已切换来源章节，请重新选择目标';
  const b=scenario(data,K+1);
  let returned={uid:'capture-proof',id:446,shiny:true,wk:K-1};
  b.h.ctx.PCG_NATIVE_NAVIGATION.evidence=t=>({scope:t.scope,id:t.id,K:t.K,caught:[returned]});
  await wait();b.h.tick();assert.equal(b.h.elements.get('pc-reservation-actions').hidden,false);
  returned={...returned,wk:K,id:669};b.h.tick();assert.equal(b.h.elements.get('pc-reservation-actions').hidden,false);
  returned={...returned,id:446,shiny:false};b.h.tick();assert.equal(b.h.elements.get('pc-reservation-actions').hidden,false);
  returned={...returned,shiny:true};b.h.setSave({...b.h.snapshot(),adv:{...b.h.snapshot().adv,pending:true}});b.h.tick();assert.equal(b.h.elements.get('pc-reservation-actions').hidden,false);
  b.h.setSave({...b.h.snapshot(),adv:{...b.h.snapshot().adv,pending:null}});b.h.tick();await wait();
  assert.equal(b.h.elements.get('pc-reservation-actions').hidden,true);assert.equal(prefs(data),undefined);
  assert.match(b.h.elements.get('pc-capture-last').textContent,/小卡比兽.*已核实异色入包/);assert.deepEqual(b.attempts,[]);assert.deepEqual(b.h.actions,[]);
});
test('捕获预约完成时保留用户正在浏览的其他闪点，不将浏览误当预约',async()=>{
  const data={},a=scenario(data,K-599);await start(a);
  a.preview().choose(a.preview().proposals.find(p=>p.track.id===446));a.h.tick();await wait();
  a.h.elements.get('pc-road-next').onclick();assert.match(a.h.elements.get('pc-road-browse-status').textContent,/查看 K 145500/);
  a.h.setSave({...a.h.snapshot(),wildN:K+1,mons:[{uid:'new',id:446,shiny:true,wk:K}]});a.h.tick();
  assert.equal(a.h.elements.get('pc-reservation-actions').hidden,true);assert.match(a.h.elements.get('pc-road-browse-status').textContent,/查看 K 145500/);
});

test('点击已显示的树果预约前重读真实库存；旧方案不足时不能取代原目标', async()=>{
  const a=scenario({},K-599);await start(a);
  const old=a.preview().proposals.find(p=>p.track.id===446);
  assert.ok(old);
  const before=card(a.h);
  a.h.setSave({...a.h.snapshot(),items:{}});
  a.preview().choose(old);
  assert.equal(card(a.h),before);
  assert.match(a.h.elements.get('pc-target-berry-status').textContent,/库存不足|保留库存/);
  assert.deepEqual(a.attempts,[]);assert.deepEqual(a.h.actions,[]);
});

test('明确开始一次普通追踪：原先关闭，取消和实际捕获结算后恢复关闭；原先开启则保持推荐',async()=>{
 for(const prior of [false,true])for(const end of ['cancel','capture']){
  const data={},a=scenario(data,K-599,{},42,25),h=a.h,get=id=>h.elements.get('pc-'+id);await wait();h.tick();get('panel').hidden=false;get('tab-road').onclick();
  get('auto-track').onchange({target:{checked:prior}});h.tick();
  const r=get('list').rows.find(x=>x.dataset.id==='669'&&!x.disabled&&!x.dataset.fruitPlan);assert.ok(r);r.onclick();h.tick();
  assert.equal(get('auto-track').checked,true);assert.match(get('track').innerHTML,/花蓓蓓/);
  if(end==='cancel')get('reservation-cancel').onclick();
  else{h.setSave({...h.snapshot(),wildN:K+1,mons:[{uid:'single-caught',id:669,shiny:true,wk:K}]});h.tick();}
  assert.equal(get('auto-track').checked,prior);assert.equal(get('reservation-actions').hidden,true);
  if(end==='cancel')assert.match(get('road-browse-status').textContent,/查看 K 143340/);
  else if(prior)assert.match(get('track').innerHTML,/145,500/);else assert.equal(get('auto-track-label').textContent,'自动追踪');
  assert.deepEqual(a.attempts,[]);assert.deepEqual(h.actions,[]);
 }
});

test('截图型固定目标暂存463场且当前天气完全无法复现预约精灵：仅构建同账号同K赶路边界，禁用目标进图及消费',()=>{
 const {load,save}=require('./helpers.cjs'),c=load(),nodes=[{type:'heal'},{type:'wild'},{type:'wild'},{type:'trainer'}],state=save({wildN:100,adv:{chapter:83,unlocked:83,node:3,nodes,runs:0}});
 const scope=c.PCG_BERRIES.scope(state),K=563,record={id:619,scope,K,base:100,lastBase:100,tier:0,keys:[],fixedTarget:true,before:[]};
 const elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id);};
 let live=true,plan={state:'waiting',reason:'当前时段、天气或路线暂无法复现预约精灵，等待重新复核',ready:false,confirmed:false};
 c.PCG_ROAD_SHINY.wildBase=s=>({ready:true,live,base:s.wildN});c.PCG_TARGET_BERRIES.createReservationPlanner=()=>()=>plan;
 const r=c.PCG_ROAD_RESERVATION.create({get,remember(){},clearTrack(){},changed(){},view(){},current(){return {save:state,base:100};},canChange:()=>true});
 r.restore(record);r.evaluate(state,{},null);
 assert.equal(r.record.id,619);assert.equal(r.record.K,K);assert.equal(r.paddingTrack.scope,scope);assert.equal(r.paddingTrack.K,K);
 assert.equal(r.paddingTrack.routeUnknown,true);assert.equal(r.paddingTrack.safe,false);assert.equal(r.paddingTrack.queueTarget,true);
 assert.ok(r.paddingTrack.entryK<K&&r.paddingTrack.entryK>100);assert.equal(r.canRun(state,null),false);assert.equal(r.activate(state,100,()=>{throw Error('never authorize target entry');}),false);
 live=false;r.evaluate(state,{},null);assert.equal(r.plan.state,'blocked');assert.equal(r.canRun(state,null),false);
 live=true;r.evaluate({...state,wildN:K-1},{},null);assert.equal(r.paddingTrack,null);assert.equal(r.record.K,K);
 r.restore(record);plan={state:'blocked',reason:'授权树果库存不足'};r.evaluate(state,{},null);assert.equal(r.paddingTrack,null);
 r.restore(record);r.evaluate({...state,trainer:{id:999,since:1}},{},null);assert.equal(r.paddingTrack,null);
});

test('同一多丽米亚目标来源节点重置后明确重选可解除旧暂停，不丢K、目标数量或进度；已提交结果不明仍拒绝',()=>{
 const {load,save}=require('./helpers.cjs'),ctx=load();
 const s=save({wildN:100,accountRevision:1,mons:[],adv:{chapter:0,node:0,runs:5164,unlocked:2,nodes:Array(10).fill({type:'wild'}),paddingRuleVerified:true}});
 ctx.PCG_SAVE.read=()=>s;
 const scope=ctx.PCG_BERRIES.scope(s),old={id:676,K:120,scope,lastBase:99,origin:{chapter:0,node:7,runs:5164,base:99,accountRevision:1},failure:'进度回退或节点重置（节点 7→0，轮次 5164→5164），请重新选择目标',failureCode:'source-reset',sourceFailureBeforeSubmit:true};
 const fields={id:676,K:120,tier:0,keys:[],fixedTarget:true,goal:3,count:1,oneTimeTrack:true,scope,base:90,lastBase:99,before:[],paused:old.failure};
 const row={id:676,K:120,chId:0,j:2,entryK:118,probability:1,captureOutcome:{state:'catch'},routes:[117,118,119].map(entryK=>({id:676,chId:0,entryK,j:120-entryK,probability:1}))};
 function testCase(extra={},previous=old){
   const elements=new Map(),get=k=>{if(!elements.has(k))elements.set(k,{});return elements.get(k);};let chosen=0;
   const api=ctx.PCG_ROAD_RESERVATION.create({get,remember(){},changed(){},clearTrack(){},view(){},current:()=>({save:s,base:100}),canChange:()=>true});
   api.restore({...fields,...extra});const result=api.activateOrdinary(row,120,'new',0,s,100,()=>{chosen++;return true;},true,true,3,false,previous);
   return {api,result,chosen};
 }
 const oldReload=testCase({},null);assert.equal(oldReload.result,true);assert.equal(oldReload.api.record.paused,'');
 const ok=testCase();assert.equal(ok.result,true);assert.equal(ok.chosen,1);assert.equal(ok.api.record.paused,'');assert.equal(ok.api.record.K,120);assert.equal(ok.api.record.goal,3);assert.equal(ok.api.record.count,1);
 for(const [extra,prior] of [[{entered:true},old],[{armed:true},old],[{}, {...old,failureCode:'source-unsafe'}],[{paused:'进图结果待核实'},old]]){
   const no=testCase(extra,prior);assert.equal(no.result,false);assert.equal(no.chosen,0);assert.ok(no.api.record.paused);
 }
});
