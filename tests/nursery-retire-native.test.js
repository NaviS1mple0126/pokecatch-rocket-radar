const test=require('node:test'),assert=require('node:assert/strict'),{nurseryHarness,advancedEggHarness}=require('./native-navigation-harness.cjs');
function setup(retire=true){
 const h=nurseryHarness(),s=h.bridge.nurseryCycle(['x']),g=h.bridge.nurseryArm(s.scope,[{uid:'x',target:99,...(retire?{retireOnly:true}:{})}],false,[],'train');
 const intent={scope:s.scope,uid:'x',mode:'train',reason:'retire',residentUids:Array.from(s.residents,m=>m.uid),eggUids:Array.from(s.eggs,e=>e.uid),hatched:s.hatched};return {h,g,intent};
}
test('原生明确退回授权允许未达标取回，严格保留名单外成员，不允许旧权限再次入驻',()=>{
 const {h,g,intent}=setup();assert.equal(g.ok,true);assert.equal(h.bridge.nurseryReturn(intent,99,g.grant).ok,true);assert.deepEqual(h.calls,[['remove','x']]);
 const s=h.bridge.nurseryCycle(['x']);assert.ok(s.residents.some(m=>m.uid==='z'));assert.ok(s.candidates.some(m=>m.uid==='x'));
 assert.equal(h.bridge.nurseryAdd({...intent,reason:'fill',residentUids:s.residents.map(m=>m.uid),eggUids:s.eggs.map(e=>e.uid),hatched:s.hatched},g.grant).called,false);assert.deepEqual(h.calls,[['remove','x']]);
});
test('没有明确移除标记不允许用退回理由取回未达标成员',()=>{const {h,g,intent}=setup(false);assert.equal(h.bridge.nurseryReturn(intent,99,g.grant).called,false);assert.deepEqual(h.calls,[]);});

test('原生独立验证自动模式、蛋位满、训练列表空，才能取回精确当前成员',()=>{
 for(const [mode,queue,full,wanted,allowed] of [
  ['auto',[],true,'x',true],['auto',[],true,'z',false],['auto',[],false,'x',false],
  ['train',[],true,'x',false],['breed',[],true,'x',false],['auto',[{uid:'y',target:100}],true,'x',false]
 ]){
   const h=nurseryHarness();if(full){const s=h.get();h.set({...s,pension:{...s.pension,eggs:[...s.pension.eggs,{uid:'b',laidAt:0,hatchAt:999999,id:4}]}});}
   const s=h.bridge.nurseryCycle(['y']);assert.equal(s.eggCap,2);
   const g=h.bridge.nurseryArm(s.scope,queue,false,[{uid:'y'}],mode);assert.equal(g.ok,true);
   const intent={scope:s.scope,uid:wanted,mode:'train',reason:'idle-clear',residentUids:Array.from(s.residents,m=>m.uid),eggUids:Array.from(s.eggs,e=>e.uid),hatched:s.hatched};
   assert.equal(h.bridge.nurseryReturn(intent,null,g.grant).called,allowed,JSON.stringify({mode,queue,full,wanted}));
   assert.deepEqual(h.calls,allowed?[['remove','x']]:[]);
 }
});

test('库存升阶筛选读取游戏真实rankOf，未知值不伪造0且不阻止其他库存浏览',()=>{
 const h=nurseryHarness(),g=h.namespace.Game;h.namespace.CONFIG.UNDERGROUND={RANK_MAX:5};
 g.rankOf=m=>m.uid==='x'?3:m.uid==='y'?0:99;
 const rows=h.bridge.nurseryInventory().rows;
 assert.equal(rows.find(m=>m.uid==='x').rank,3);assert.equal(rows.find(m=>m.uid==='y').rank,0);assert.equal(rows.find(m=>m.uid==='z').rank,null);
 delete g.rankOf;assert.equal(h.bridge.nurseryInventory().rows.find(m=>m.uid==='x').rank,null);
 assert.deepEqual(h.calls,[]);
});

function enterTower(h,kind){
 const save=h.get(),candy=kind==='candy',floor=7;
 h.namespace.App.current='adventure';
 h.set({...save,[kind]:{run:{floor,mons:[{uid:(candy?'c:':'t:')+'x',src:'x',id:25}]}},
   adv:{...save.adv,tower:candy?{kind,back:1}:{back:1},nodes:[{type:'trainer',tower:floor,candy}],node:0,
     battle:{kind:'trainer',tower:floor,enemies:[{id:5}]}}});
}

for(const kind of ['candy','tower']){
 test(kind+' 独立战斗中从训练名单删除，核对取回、候补入驻和战斗不变',()=>{
   const {h,g,intent}=setup();enterTower(h,kind);
   const before=h.get(),proof=JSON.stringify([before.adv,before[kind],before.team,before.road]);
   const snapshot=h.bridge.nurseryCycle(['x']);
   assert.equal(snapshot.nativeActionIdle,true,snapshot.nativeActionReason);
   const C=require('../nursery-cycle');
   const plan=C.plan({scope:snapshot.scope,enabled:true,queue:[{uid:'x',target:99,retireOnly:true}]},
     {...snapshot,trackingIdle:true,offlineIdle:true,userIdle:true,operationIdle:true},snapshot.observedAt);
   assert.equal(plan.reason,'retire');assert.equal(plan.uid,'x');
   assert.equal(h.bridge.nurseryReturn(plan,99,g.grant).ok,true);
   const after=h.bridge.nurseryCycle(['x','y']);
   assert.ok(after.candidates.some(m=>m.uid==='x'));
   assert.ok(!after.residents.some(m=>m.uid==='x'));
   const next=h.bridge.nurseryArm(after.scope,[{uid:'y',target:99}],false,[],'train');
   const add={...intent,uid:'y',reason:'fill',residentUids:after.residents.map(m=>m.uid)};
   assert.equal(h.bridge.nurseryAdd(add,next.grant).ok,true);
   const current=h.get();
   assert.equal(JSON.stringify([current.adv,current[kind],current.team,current.road]),proof);
   assert.deepEqual(h.calls,[['remove','x'],['add','y']]);
 });
 test(kind+' 锁内重核楼层、结算、独立队伍和电脑容量，条件变化不取回',()=>{
   for(const change of [
     (s,h)=>h.setFull(true),(s,h)=>h.setModal(true),s=>{s.adv.pending={};},s=>{s.adv.reward={};},
     s=>{s.adv.tower.kind='unknown';},s=>{s.adv.battle.tower++;},s=>{s[kind].run.mons[0].uid='x';}
   ]){
     const {h,g,intent}=setup();enterTower(h,kind);
     assert.equal(h.bridge.nurseryCycle(['x']).nativeActionIdle,true);
     change(h.get(),h);
     assert.equal(h.bridge.nurseryReturn(intent,99,g.grant).called,false,String(change));
     assert.deepEqual(h.calls,[]);
   }
 });
}

test('塔页独立战斗已核实可进行培育屋 roster，楼层变化仍禁止',()=>{
 for(const kind of ['candy','tower']){
  const {h,g,intent}=setup();enterTower(h,kind);h.namespace.App.current='tower';
  const before=h.get(),proof=JSON.stringify([before.adv,before[kind],before.team,before.road]);
  const snapshot=h.bridge.nurseryCycle(['x']);assert.equal(snapshot.nativeActionIdle,true,snapshot.nativeActionReason);
  assert.equal(h.bridge.nurseryReturn(intent,99,g.grant).ok,true);
  assert.equal(JSON.stringify([h.get().adv,h.get()[kind],h.get().team,h.get().road]),proof);
  h.get().adv.battle.tower++;assert.equal(h.bridge.nurseryCycle(['x']).nativeActionIdle,false);
 }
});

test('独立塔战中旧冒险 road 及原塔队员源不再被当作现战队伍，真实队伍仍不能入驻',()=>{
 for(const kind of ['candy','tower']){
  const {h,g,intent}=setup();enterTower(h,kind);
  const s=h.get();s.road=['y'];s[kind].run.mons[0].uid=(kind==='candy'?'c:':'t:')+'y';s[kind].run.mons[0].src='y';
  const before=JSON.stringify([s.adv,s[kind],s.team,s.road]);assert.equal(h.bridge.nurseryReturn(intent,99,g.grant).ok,true);
  const snapshot=h.bridge.nurseryCycle(['y']);assert.ok(snapshot.candidates.some(m=>m.uid==='y'&&m.canAdd));
  const next=h.bridge.nurseryArm(snapshot.scope,[{uid:'y',target:99}],false,[],'train');
  const add={...intent,uid:'y',reason:'fill',residentUids:snapshot.residents.map(m=>m.uid)};
  assert.equal(h.bridge.nurseryAdd(add,next.grant).ok,true);assert.equal(JSON.stringify([s.adv,s[kind],s.team,s.road]),before);
  const q=setup();enterTower(q.h,kind);q.h.get().team=['y'];assert.ok(!q.h.bridge.nurseryCycle(['y']).candidates.some(m=>m.uid==='y'));
 }
});

test('已核实独立塔收蛋可由原生追加同一新成员至未满原始队伍，错误名单或副本变化不报成功',()=>{
 for(const kind of ['candy','tower'])for(const outcome of ['append','append-road','wrong-uid','reorder','clone-change','full-team']){
  const h=advancedEggHarness({resolved:true,shiny:false}),base=h.get(),members=Array.from({length:6},(_,i)=>({uid:'battle-team-'+i,id:16,level:20,shiny:false}));
  h.namespace.CONFIG.TEAM_SIZE=6;h.namespace.Game.DEX={...h.namespace.Game.DEX,16:{legendary:false,mythical:false}};h.namespace.App.current='adventure';
  h.set({...base,mons:[...base.mons,...members],team:members.map(m=>m.uid)});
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

test('原生自动轮换独立复核满级名单外卡位、真实候补和电脑容量，拒绝未满级或名单内亲代',()=>{
 for(const [level,mode,parent,full,allowed] of [[100,'auto',false,false,true],[99,'auto',false,false,false],[100,'train',false,false,false],[100,'auto',true,false,false],[100,'auto',false,true,false]]){
  const h=nurseryHarness(),old=h.get();h.set({...old,pension:{...old.pension,open:{...old.pension.open,slots:2},mons:old.pension.mons.map(x=>x.mon.uid==='x'?{...x,mon:{...x.mon,level}}:x)}});h.setFull(full);
  const s=h.bridge.nurseryCycle(['y']),g=h.bridge.nurseryArm(s.scope,[{uid:'y',target:100}],false,parent?[{uid:'x'}]:[],mode);
  assert.equal(g.ok,true);
  const intent={scope:s.scope,uid:'x',mode:'train',reason:'completed-blocker',residentUids:Array.from(s.residents,m=>m.uid),eggUids:Array.from(s.eggs,e=>e.uid),hatched:s.hatched};
  assert.equal(h.bridge.nurseryReturn(intent,null,g.grant).called,allowed,JSON.stringify({level,mode,parent,full}));
  assert.deepEqual(h.calls,allowed?[['remove','x']]:[]);
 }
});

test('收蛋桥不能把消失蛋位和增加的计数当作入包，同一未决结果不重发',()=>{
 for(const mode of ['ok','drop','wrong-mon','replace-old','fake-dup','dup','shiny-dup']){
  const h=advancedEggHarness({resolved:true,shiny:mode==='shiny-dup'}),game=h.namespace.Game;
  const s=h.bridge.nurseryCycle([],true),grant=h.bridge.nurseryArm(s.scope,[],true);
  const native=game.hatchEgg;game.hatchEgg=uid=>{
   const r=native(uid),v=h.get();
   if(['drop','dup','shiny-dup'].includes(mode))v.mons=v.mons.filter(m=>m!==r.mon);
   if(mode==='wrong-mon')r.mon={...r.mon,uid:'other'};
   if(mode==='replace-old')v.mons.shift();
   if(['fake-dup','dup','shiny-dup'].includes(mode))return {mon:r.mon,id:r.mon.id,duplicate:true};
   return r;
  };
  const reply=h.bridge.nurseryEggAction(h.intent(s,'collect'),grant.grant);
  assert.equal(reply.called,true,mode);assert.equal(reply.ok,['ok','dup'].includes(mode),mode);
  assert.equal(h.bridge.nurseryEggAction(h.intent(s,'collect'),grant.grant).called,false,mode);
  assert.deepEqual(h.calls,[['collect','egg']]);
 }
});

test('原生收蛋有精确库存回执时，单纯页面刷新异常不应误报失败或再次执行',()=>{
 const h=advancedEggHarness({resolved:true,shiny:false}),s=h.bridge.nurseryCycle([],true),g=h.bridge.nurseryArm(s.scope,[],true);
 h.namespace.App.refresh=h.namespace.App.refreshHeader=()=>{throw Error('切页时旧视图已经卸载');};
 const r=h.bridge.nurseryEggAction(h.intent(s,'collect'),g.grant);assert.equal(r.called,true);assert.equal(r.ok,true);assert.equal(r.viewRefreshPending,true);
 assert.ok(h.get().mons.some(x=>x.uid==='egg'));assert.equal(h.get().stats.hatched,s.hatched+1);
 assert.equal(h.bridge.nurseryEggAction(h.intent(s,'collect'),g.grant).called,false);
 assert.deepEqual(h.calls,[['collect','egg']]);
});

test('本地原生保存回执独立于内存和刷新：旧存档不误报成功，不读取全量存档用于日常状态轮询',()=>{
 const h=advancedEggHarness({resolved:true,shiny:false}),old=JSON.stringify(h.get());let reads=0;
 h.native.localStorage.getItem=()=>{reads++;return old;};
 const s=h.bridge.nurseryCycle([],true),g=h.bridge.nurseryArm(s.scope,[],true);
 assert.equal(reads,0);
 const r=h.bridge.nurseryEggAction(h.intent(s,'collect'),g.grant);
 assert.equal(r.called,true);assert.equal(r.ok,false);assert.equal(reads,1);
 assert.ok(h.get().mons.some(x=>x.uid==='egg'));assert.equal(JSON.parse(old).mons.some(x=>x.uid==='egg'),false);
 assert.equal(h.bridge.nurseryEggAction(h.intent(s,'collect'),g.grant).called,false);assert.deepEqual(h.calls,[['collect','egg']]);
});

test('原生报告保存故障时明确不操作，恢复后同方案同 UID 可继续',()=>{
 const h=advancedEggHarness({resolved:true,shiny:false}),s=h.bridge.nurseryCycle([],true),g=h.bridge.nurseryArm(s.scope,[],true);
 h.namespace.Game.saveFailed=true;const r=h.bridge.nurseryEggAction(h.intent(s,'collect'),g.grant);
 assert.equal(r.called,false);assert.equal(r.retryable,true);assert.deepEqual(h.calls,[]);
 h.namespace.Game.saveFailed=false;
 const resumed=h.bridge.nurseryEggAction(h.intent(h.bridge.nurseryCycle([],true),'collect'),g.grant);
 assert.equal(resumed.called,true);assert.equal(resumed.ok,true);assert.deepEqual(h.calls,[['collect','egg']]);
});

test('独立本地培育执行证明不授予未确认服务器蛋请求，独立训练仍可继续',()=>{
 const h=advancedEggHarness({resolved:false,beforeCapture:n=>{n.PCG_GAME_COMPAT={bind:()=>cap=>cap==='nurseryExecute'?'nursery-local-v1':cap==='eggOutcome'?'egg-outcome-v1':null};}});
 const g=h.namespace.Game;h.namespace.Cloud.eggServer=true;g.openEgg=async uid=>{h.calls.push(['resolve',uid]);return {ok:true};};
 const s=h.bridge.nurseryCycle(['y'],true),arm=h.bridge.nurseryArm(s.scope,[{uid:'y',target:100}],true,[],'train');
 assert.equal(arm.ok,true);assert.equal(arm.readOnly,false);assert.equal(s.eggs[0].disposition,'unknown');
 assert.equal(h.bridge.nurseryEggAction(h.intent(s,'resolve'),arm.grant).called,false);assert.deepEqual(h.calls,[]);
 const fresh=h.bridge.nurseryCycle(['y'],true);
 const cfg={scope:s.scope,queue:[{uid:'y',target:100}],parents:[],mode:'train',enabled:true,collectEggs:true,feed:{enabled:false,fruits:{},fullOnly:false}};
 const plan=h.native.PCG_NURSERY_CYCLE.plan(cfg,{...fresh,userIdle:true,trackingIdle:true,operationIdle:true,offlineIdle:true},fresh.observedAt);
 assert.equal(plan.kind,'add');assert.equal(plan.uid,'y');assert.equal(h.bridge.nurseryAdd(plan,arm.grant).ok,true);assert.deepEqual(h.calls,[['add','y']]);
});
