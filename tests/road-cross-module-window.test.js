'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {boot}=require('./hud-selection-fixture.cjs');
const yieldOnce=()=>new Promise(setImmediate);
async function fixture({fixed=true}={}){
 const g={};
 const h=boot({setup(c){
  const nursery=c.PCG_NURSERY_TASK_UI.bind,candy=c.PCG_CANDY_UI.mount,nature=c.PCG_NATURE_UI.mount,today=c.PCG_TODAY_RUNTIME.bind;
  c.PCG_TODAY_RUNTIME.bind=(...args)=>{g.today=args[2];return today(...args)};
  c.PCG_NURSERY_TASK_UI.bind=(...args)=>{g.nursery=args[1];return nursery(...args)};
  c.PCG_CANDY_UI.mount=(...args)=>{g.candy=args[1];return candy(...args)};
  c.PCG_NATURE_UI.mount=(...args)=>{g.nature=args[1];return nature(...args)};
 }});
 const get=id=>h.elements.get('pc-'+id);
 const settle=async()=>{h.tick();await yieldOnce();h.tick();};
 await settle();
 if(fixed){get('road-search').value='25';get('road-search').oninput({target:get('road-search')});get('road-find').onclick();h.tick();const row=get('road-target-results').rows.find(x=>x.dataset.id==='25');assert.ok(row&&!row.disabled);row.onclick();}
 else get('road-auto-recommend').onclick();
 await settle();get('tab-growth').onclick();await settle();
 assert.equal(get('auto-track').checked,true);
 const setK=k=>{h.setSave({...h.snapshot(),wildN:k});h.tick();};
 const state=()=>({candy:g.candy.guard(false),nature:g.nature.guard(false),boss:h.ctx.PCG_OFFLINE_TRANSITION_ALLOWED(),nursery:g.nursery.guard(false).trackingIdle});
 return {h,get,g,settle,setK,state,scope:h.ctx.PCG_BERRIES.scope(h.snapshot())};
}
test('真实HUD已锁定K200：远距可并行培养和垫刀，K170手动养成允许、自动托管让路闪，K190实际准备串行',async()=>{
 for(const fixed of [true,false]){
  const {h,get,g,setK,state,settle}=await fixture({fixed});
  assert.deepEqual(state(),{candy:true,nature:true,boss:true,nursery:true});
  setK(170);assert.deepEqual(state(),{candy:true,nature:true,boss:false,nursery:false});assert.equal(g.today.beforeNative('evolution'),true);
  const manual=g.candy.lock(h.ctx.PCG_BERRIES.scope(h.snapshot()));assert.ok(manual);assert.equal(g.nature.guard(false),false);g.candy.unlock(manual);
  setK(190);assert.deepEqual(state(),{candy:false,nature:false,boss:false,nursery:false});
  get('road-task-pause').onclick();await settle();assert.equal(get('auto-track').checked,false);
  assert.deepEqual(state(),{candy:true,nature:true,boss:true,nursery:true});assert.deepEqual(h.actions,[]);
 }
});
test('远距已取得的糖果/性格凭证跨进临近窗口仍能完成当前回执；其他凭证及新任务被拒绝，不抢提交',async()=>{
 for(const kind of ['candy','nature']){
  const {h,g,setK,state,settle,scope}=await fixture(),owner=g[kind],lease=owner.lock(scope);assert.ok(lease);
  for(const k of [170,190]){
   setK(k);assert.equal(owner.guard(true,lease),true);assert.equal(owner.guard(true,{}),false);
   assert.deepEqual(state(),{candy:false,nature:false,boss:false,nursery:false});assert.deepEqual(h.actions,[]);
  }
  // 保留已获原生操作凭证直到真实回执核对结束，释放后才允许路闪进图。
  owner.unlock(lease);await settle();assert.equal(owner.guard(true,lease),false);assert.equal(owner.guard(false),false);
  assert.deepEqual(h.actions,[]);
 }
});
test('旧账号临近目标不阻塞切换后新账号，旧任务不会自动向新账户执行；远距神兽hold交接不提交路闪',async()=>{
 const a=await fixture();a.h.lifecycle('pcg-boss-pad-hold',{detail:true});a.setK(190);await a.settle();
 assert.deepEqual(a.h.actions,[]);assert.equal(a.g.candy.guard(false),false);
 a.h.lifecycle('pcg-boss-pad-hold',{detail:false});a.get('road-task-pause').onclick();await a.settle();
 assert.equal(a.g.candy.guard(false),true);assert.equal(a.h.ctx.PCG_OFFLINE_TRANSITION_ALLOWED(),true);
 const b=await fixture();b.setK(170);assert.equal(b.state().boss,false);
 b.h.setSave({...b.h.snapshot(),trainer:{...b.h.snapshot().trainer,id:99999}});await b.settle();await b.settle();
 assert.equal(b.get('auto-track').checked,false);assert.equal(b.state().candy,true);assert.equal(b.state().boss,true);
 assert.deepEqual(b.h.actions,[]);
});
test('实际已提交K的原生捕获结算期间阻止新任务；未知回执不续发，释放后自动允许其他功能',async()=>{
 const {h,get,g,scope,state,setK,settle}=await fixture();
 setK(197);await settle();await settle();assert.deepEqual(h.actions,[0]);
 assert.equal(state().candy,false);assert.equal(state().nature,false);assert.equal(g.today.beforeNative('evolution'),false);assert.equal(state().boss,false);assert.equal(state().nursery,false);
 const live=h.snapshot();h.setSave({...live,wildN:201,adv:{...live.adv,battle:{kind:'wild',wk:200,enemies:[{id:25,wk:200,shiny:true}]}}});await settle();
 assert.equal(state().candy,false);assert.equal(state().boss,false);assert.equal(state().nursery,false);assert.equal(state().nature,false);assert.equal(g.today.beforeNative('evolution'),false);
 assert.equal(g.nursery.lock(scope),false);
 h.setSave({...h.snapshot(),adv:{...h.snapshot().adv,battle:null},mons:[]});await settle();await settle();
 assert.equal(get('auto-track').checked,false);assert.deepEqual(h.actions,[0]);assert.equal(state().candy,true);assert.equal(state().boss,true);assert.equal(state().nursery,true);
});

test('远距既有护士凭证遇到自然实际异色，仍保留原操作凭证核对；结束后才允许新锁',async()=>{
 const {h,g,get,scope,settle,state}=await fixture(),lease=g.nursery.lock(scope);assert.ok(lease);
 const old=h.snapshot();h.setSave({...old,wildN:201,adv:{...old.adv,battle:{kind:'wild',wk:200,enemies:[{id:25,wk:200,shiny:true}]}}});await settle();
 assert.equal(g.nursery.guard(true,lease).operationIdle,true);assert.equal(g.nursery.guard(true,{}).operationIdle,false);
 assert.equal(g.nursery.lock(scope),false);assert.equal(state().boss,false);assert.deepEqual(h.actions,[]);
 g.nursery.unlock(lease);await settle();assert.equal(state().boss,false);assert.equal(g.nursery.lock(scope),false);
 get('road-task-pause').onclick();await settle();const resumed=g.nursery.lock(scope);assert.ok(resumed);g.nursery.unlock(resumed);assert.deepEqual(h.actions,[]);
});
