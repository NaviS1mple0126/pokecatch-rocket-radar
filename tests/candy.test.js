'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const P=require('../candy-planner.js'),S=require('../candy-session.js'),{nurseryHarness}=require('./native-navigation-harness.cjs');
const stocks=(over={})=>({...Object.fromEntries(P.ITEMS.map(k=>[k,0])),...over});
const opts=(target,over={})=>({target,reserve:stocks(),policy:'saveRare',...over});
const sample=()=>({scope:'account',region:'kanto',mon:{uid:'y',id:4,shiny:true,location:'pc',rank:2,level:10,cap:16,xp:10},stock:stocks({'exp-candy-s':20,'exp-candy-m':2,'rare-candy':3}),values:{'exp-candy-big':2000,'exp-candy-xl':500,'exp-candy-m':100,'exp-candy-s':10},costs:Array.from({length:17},(_,i)=>i>=10&&i<16?100:0),observedAt:1000,safe:true,sourceReady:true});
test('当前等级上限及部分经验按原生数值，最小神奇消耗，经验糖分组尽量低溢出；目标不超限',()=>{
 const s=sample(),q=P.plan(s,opts(12));assert.equal(q.end,12);assert.equal(q.use[P.RARE],0);assert.equal(q.amount,190);assert.equal(q.use['exp-candy-m'],1);assert.equal(q.use['exp-candy-s'],9);
 assert.equal(P.plan(s,opts(17)),null);const save=P.plan(s,opts(16,{reserve:stocks({[P.RARE]:2})}));assert.equal(save.use[P.RARE],1);assert.equal(save.end,15);assert.equal(save.gap,1);
 const noRare=P.plan(s,opts(16,{policy:'expOnly'}));assert.equal(noRare.use[P.RARE],0);assert.equal(noRare.end,14);
 const large={...s,stock:stocks({'exp-candy-big':1,[P.RARE]:1})};const custom=P.plan(large,opts(12));assert.equal(custom.use['exp-candy-big'],0);assert.equal(custom.end,11);assert.equal(custom.use[P.RARE],1);assert.equal(custom.gapXp,100);
 assert.equal(P.plan(large,opts(16)).end,16);
});
// Same public native hook bodies as verified 9cd34683c1. Writes are simulated
// counters only; no actual localStorage or game account is accessed.
function mockNativeSave(h,g,build,renamed=false){
 if(renamed){
  const Date=h.native.Date,ns={TabLock:h.namespace.TabLock},saveState=h.get(),cfg={SAVE_KEY:'synthetic'},cleanup=/^mock/;
  let held=false,stopped=false,sandboxed=false,failed=false,stampAt=Date.now()-1000,compressed=false,saves=0,refreshes=0,failAt=0,delay=0;
  const localStorage={setItem(){saves++;if(delay)h.advance(delay);if(failAt===saves)throw Error('模拟保存失败');},removeItem(){}};
  const money=()=>0,coins=()=>0,items=()=>0;const stamper=()=>{saveState.earnSince&&(saveState.stats.moneySeen=money()),saveState.coinSince&&(saveState.stats.coinSeen=coins()),saveState.itemSince&&(saveState.stats.itemSeen=items()),saveState.under?.geoSince&&(saveState.stats.geoSeen=[0,1,2,3,4].map(x=>(+saveState.under.geodes?.[x]||0)+(+saveState.under.opened?.[x]||0)))};
  function writer(data){const store=raw=>{try{return localStorage.setItem(cfg.SAVE_KEY,raw),!0}catch(err){return console.warn("Save not written",err?.name||err),!1}};if(!compressed&&store(JSON.stringify(data)))return!0;const packed=JSON.stringify(ns.SaveWire?ns.SaveWire.pack(data):data);if(store(packed))return compressed=!0;try{Object.keys(localStorage).filter(raw=>cleanup.test(raw)).forEach(raw=>localStorage.removeItem(raw))}catch{}return store(packed)&&(compressed=!0)}
  const holder=arg=>{held=arg};function saver(opts){held||stopped||sandboxed||ns.TabLock?.mine()===!1||(stamper(),ns.FriendLend?.keep(),ns.Cloud?.touch(opts?.idle===!0),failed=!writer(saveState),failed||(stampAt=Date.now()))}
  Object.assign(g,{holdSave:holder,save:saver,writeSave:writer,stampMoney:stamper,moneyHeld:money,coinsHeld:coins,itemsHeld:items});Object.defineProperties(g,Object.getOwnPropertyDescriptors({get S(){return saveState},get savedAt(){return stampAt},get saveFailed(){return failed}}));
  h.namespace.App.refresh=()=>{refreshes++;};return {held:()=>held,saves:()=>saves,refreshes:()=>refreshes,failOn:n=>{failAt=n;},delayBy:n=>{delay=n;},setStamp:n=>{stampAt=n;}};
 }
 if(build==='60316f0bbb'){
  const Date=h.native.Date,t={TabLock:h.namespace.TabLock},l=h.get();let De=false,N=false,ue=false,$t=false,st=Date.now()-1000,saves=0,refreshes=0,failAt=0,delay=0;
  const ge=h=>{De=h};function Ue(){}function Pt(){saves++;if(delay)h.advance(delay);return saves!==failAt;}
  function ze(h){De||N||ue||t.TabLock?.mine()===!1||(Ue(),t.FriendLend?.keep(),t.Cloud?.touch(h?.idle===!0),$t=!Pt(l),$t||(st=Date.now()))}
  g.holdSave=ge;g.save=ze;Object.defineProperties(g,{savedAt:{get:()=>st},saveFailed:{get:()=>$t,set:v=>{$t=v;}}});h.namespace.App.refresh=()=>{refreshes++;};
  return {held:()=>De,saves:()=>saves,refreshes:()=>refreshes,failOn:n=>{failAt=n;},delayBy:n=>{delay=n;},setStamp:n=>{st=n;}};
 }
 if(build==='cd5ebdd3b7'){
  const Date=h.native.Date,t={TabLock:h.namespace.TabLock},l=h.get();let Ne=false,N=false,pe=false,$t=false,at=Date.now()-1000,saves=0,refreshes=0,failAt=0,delay=0;
  const me=h=>{Ne=h};function Ue(){}function Ot(){saves++;if(delay)h.advance(delay);return saves!==failAt;}
  function ze(h){Ne||N||pe||t.TabLock?.mine()===!1||(Ue(),t.FriendLend?.keep(),t.Cloud?.touch(h?.idle===!0),$t=!Ot(l),$t||(at=Date.now()))}
  g.holdSave=me;g.save=ze;Object.defineProperties(g,{savedAt:{get:()=>at},saveFailed:{get:()=>$t,set:v=>{$t=v;}}});h.namespace.App.refresh=()=>{refreshes++;};
  return {held:()=>Ne,saves:()=>saves,refreshes:()=>refreshes,failOn:n=>{failAt=n;},delayBy:n=>{delay=n;},setStamp:n=>{at=n;}};
 }
 const Date=h.native.Date,t={TabLock:h.namespace.TabLock},p=h.get();let ct=false,Me=false,T=false,et=false,It=Date.now()-1000,saves=0,refreshes=0,failAt=0,delay=0;
 const He=m=>{ct=m};
 function me(){}
 function Le(){saves++;if(delay)h.advance(delay);return saves!==failAt;}
 function Oe(m){ct||Me||T||t.TabLock?.mine()===!1||(me(),t.FriendLend?.keep(),t.Cloud?.touch(m?.idle===!0),et=!Le(p),et||(It=Date.now()))}
 g.holdSave=He;g.save=Oe;Object.defineProperties(g,{savedAt:{get:()=>It},saveFailed:{get:()=>et,set:v=>{et=v;}}});
 h.namespace.App.refresh=()=>{refreshes++;};
 return {held:()=>ct,saves:()=>saves,refreshes:()=>refreshes,failOn:n=>{failAt=n;},delayBy:n=>{delay=n;},setStamp:n=>{It=n;}};
}
function fixture(build='9cd34683c1',renamed=false){
 const h=nurseryHarness({build}),g=h.namespace.Game,s=h.get();
 for(const f of ['nature-forecast.js','nature-native.js','candy-planner.js','native-execution-compat.js','candy-native.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+f),'utf8'),h.native);
 const view=sample(),m=g.getMon('y');Object.assign(m,{id:4,rank:2,xp:10,shiny:true,level:10});Object.assign(g.getMon('t'),{xp:0,rank:0,shiny:false});
 s.items={...view.stock};h.namespace.CONFIG.EXP_CANDIES=Object.fromEntries(P.EXP.map(k=>[k,{xp:view.values[k]}]));
 g.DEX={4:{},6:{},25:{},1:{}};g.rankOf=m=>m.rank??0;g.capFor=()=>16;g.capped=m=>m.level>=g.capFor(m);g.bagOk=()=>null;g.currentRegion=()=>({key:'kanto'});
 g.xpForNext=()=>100;g.expCandyXp=k=>view.values[k];g.itemCount=k=>h.get().items[k]??0;
 g.useItem=(id,key)=>{const mon=g.getMon(id);h.calls.push(['candy',id,key]);const raw={...view,mon:{...view.mon,id:mon.id,rank:mon.rank,level:mon.level,xp:mon.xp,cap:g.capFor(mon)},stock:{...h.get().items}};
   const next=P.next(raw,key);if(!next)return null;Object.assign(mon,next);h.get().items[key]--;g.save();if(!saveControl.held())h.advance(1);return {levels:next.level-raw.mon.level};};
 const saveControl=mockNativeSave(h,g,build,renamed),scope=h.bridge.liveScope(),read=()=>h.bridge.candyStatus({scope,uid:'y'}),authorize=(target=12,options=opts(target))=>{const snapshot=read(),use=P.plan(snapshot,options).use;return {snapshot,use,grant:h.bridge.candyArm({scope,uid:'y',snapshot,options,use})};};
 return {...h,g,s,scope,read,authorize,saveControl};
}
test('正式 MAIN bridge：仅自有确切UID，分页不泄漏原始对象，rank/cap/XP/全库存，单次原生喂食结果核实',()=>{
 const h=fixture(),inventory=h.bridge.candyInventory({scope:h.scope,offset:0,limit:100});
 assert.deepEqual(Array.from(inventory.rows,m=>m.uid),['y']);assert.equal(h.bridge.candyStatus({scope:h.scope,uid:'x'}),null);
 const {snapshot,grant,use}=h.authorize();assert.equal(grant.ok,true,JSON.stringify(grant));assert.equal(use['exp-candy-m'],1);
 const result=h.bridge.candyAct({scope:h.scope,uid:'y',key:'exp-candy-m',before:snapshot},grant.grant);assert.equal(result.ok,true,JSON.stringify(result));
 assert.equal(result.after.mon.level,11);assert.equal(result.after.mon.xp,10);assert.equal(result.after.stock['exp-candy-m'],1);assert.deepEqual(h.calls,[['candy','y','exp-candy-m']]);
 assert.equal(h.bridge.candyAct({scope:h.scope,uid:'y',key:'exp-candy-m',before:snapshot},grant.grant).called,false);
 assert.equal(h.calls.length,1);
});
test('原生锁内变更、库存被改、跨账号、借用、背包不符、错道具、未授权一律拒绝，无副作用',()=>{
 for(const change of [h=>{h.s.items[P.RARE]++;},h=>{h.g.getMon('y').xp++;},h=>{h.g.getMon('y').rank++;},h=>{h.g.capFor=()=>15;},h=>{h.g.getMon('y').lent=true;},h=>h.g.bagOk=()=> 'region',h=>{h.s.trainer.id++;},h=>h.setModal(true),h=>h.lost(true)]){
  const h=fixture(),{snapshot,grant}=h.authorize();assert.equal(grant.ok,true);change(h);
  assert.notEqual(h.bridge.candyAct({scope:h.scope,uid:'y',key:'exp-candy-m',before:snapshot},grant.grant)?.called,true);assert.equal(h.calls.length,0);
 }
 const h=fixture(),{snapshot,grant}=h.authorize();
 assert.equal(h.bridge.candyAct({scope:h.scope,uid:'t',key:'exp-candy-m',before:snapshot},grant.grant).called,false);
 assert.equal(h.bridge.candyAct({scope:h.scope,uid:'y',key:'rare-candy',before:snapshot},grant.grant).called,false);
 assert.equal(h.calls.length,0);
});
function sessionFixture(h,memory={},over={}){
 const status=[],storage={get:async key=>({[key]:structuredClone(memory[key])}),set:async row=>Object.assign(memory,structuredClone(row))};let held=false,safe=true;
 const session=S.create({planner:P,storage,read:h.bridge.candyStatus,arm:h.bridge.candyArm,act:h.bridge.candyAct,disarm:h.bridge.candyDisarm,
   guard:own=>safe&&(own?held:!held),lock:()=>{if(held)return false;return held=true;},unlock:()=>{held=false;},clock:()=>h.native.Date.now(),status:s=>status.push(s),...over});
 return {session,status,memory,setSafe:b=>safe=b,async step(n=1){for(let i=0;i<n;i++){h.advance(150);await session.pulse();}}};
}
test('真实原生桥+本地安全会话：临近路闪等待，实际到目标停止，暂停不重启，持久记录已清理',async()=>{
 const h=fixture(),f=sessionFixture(h),snapshot=h.read(),o=opts(11),q=P.plan(snapshot,o);
 assert.ok(await f.session.start(snapshot,o,q.use));f.setSafe(false);await f.step(8);assert.equal(h.calls.length,0);
 f.setSafe(true);await f.step(20);assert.equal(h.g.getMon('y').level,11);assert.equal(h.calls.length,9);assert.equal(f.session.state().phase,'done');assert.equal(Object.values(f.memory)[0],null);
 const before=h.calls.length;await f.step(5);assert.equal(h.calls.length,before);
});
test('原生不明确结果跨刷新层保护，核对前不可继续；已确认进化提示暂停',async()=>{
 const h=fixture(),f=sessionFixture(h),s=h.read(),o=opts(11),q=P.plan(s,o);
 assert.ok(await f.session.start(s,o,q.use));h.g.useItem=(uid,k)=>{h.calls.push(['unknown',uid,k]);return null;};
 await f.step(2);assert.equal(f.session.state().phase,'stopped');assert.ok(f.session.state().blocked);assert.equal(h.calls.length,1);
 const newer=sessionFixture(h,f.memory);assert.ok(await newer.session.review(h.scope));assert.equal(await newer.session.start(h.read(),o,q.use),false);await newer.step(5);assert.equal(h.calls.length,1);
 assert.equal(await newer.session.clear(h.scope,false),false);assert.equal(await newer.session.clear(h.scope,true),true);
 const n=fixture(),f2=sessionFixture(n),before=n.read(),q2=P.plan(before,o),base=n.g.useItem;n.g.useItem=(...args)=>({...base(...args),evolve:{uid:'y',from:4,to:5}});
 assert.ok(await f2.session.start(before,o,q2.use));await f2.step(20);assert.equal(n.calls.length,1);assert.equal(f2.session.state().phase,'paused');
});

test('真实内容入口：养成基地糖果培养，选择精准UID，按确认目标喂食并停止',async()=>{
 const {boot}=require('./hud-selection-fixture.cjs'),native=fixture(),storageData={},storage={get:async k=>typeof k==='string'?{[k]:structuredClone(storageData[k])}:structuredClone(storageData),set:async m=>Object.assign(storageData,structuredClone(m))};
 const h=boot({clock:true,storage,setup(ctx){for(const method of ['liveScope','candyInventory','candyStatus','candyArm','candyAct','candyDisarm','candyUi'])ctx.PCG_NATIVE_NAVIGATION[method]=native.bridge[method];}});
 native.advance(h.ctx.Date.now()-native.native.Date.now());
 const el=k=>h.elements.get('pc-'+k),flush=()=>new Promise(r=>setImmediate(r)),step=async(ms=600)=>{h.advance(ms);native.advance(ms);h.tick();await flush();await flush();},fast=async()=>{h.advance(150);native.advance(150);h.pulse();await flush();await flush();};
 el('auto-track').onchange({target:{checked:false}});await step();el('launcher').onclick();el('tab-growth').onclick();el('growth-candy').onclick();await step();await step();
 assert.match(el('candy-list').innerHTML,/小火龙|#4/);
 el('candy-list').onclick({target:{closest:()=>({dataset:{uid:'y'}})}});
 assert.equal(el('candy-detail').hidden,false);assert.equal(el('candy-target').value,'16');el('candy-policy').value='saveRare';el('candy-value').value='400';for(const k of P.ITEMS)el('candy-reserve-'+k).value='0';el('candy-target').value='11';el('candy-target').oninput();
 assert.match(el('candy-budget').innerHTML,/Lv.10 → Lv.11/);assert.equal(el('candy-start').disabled,false);
 await el('candy-start').onclick({isTrusted:false});await flush();assert.equal(native.calls.length,0);
 el('candy-reserve-rare-candy').value='';el('candy-reserve-rare-candy').oninput();assert.equal(el('candy-start').disabled,true);
 el('candy-reserve-rare-candy').value='0';el('candy-reserve-rare-candy').oninput();el('candy-start').onpointerdown({button:0,isTrusted:true});
 el('candy-target').value='12';el('candy-target').oninput();await el('candy-start').onclick();assert.match(el('candy-status').textContent,/方案已变化/);assert.equal(native.calls.length,0);
 el('candy-target').value='11';el('candy-target').oninput();await el('candy-start').onclick();await flush();
 for(let i=0;i<30;i++){await fast();if(native.g.getMon('y').level===11)break;}
 assert.equal(native.g.getMon('y').level,11,el('candy-status').textContent);assert.equal(native.calls.length,9);assert.ok(native.calls.every(c=>c[0]==='candy'&&c[1]==='y'));
 for(let i=0;i<5;i++)await fast();assert.equal(native.calls.length,9);
});

test('原生临时等级上限/离线模拟不可授权，若使用后出现未证实上限变化保持待核实，不重复',async()=>{
 const h=fixture();const original=h.g.capped;h.g.capped=()=>true;assert.equal(h.read(),null);h.g.capped=original;
 h.namespace.CatchUp.held=true;assert.equal(h.read(),null);h.namespace.CatchUp.held=false;
 const f=sessionFixture(h),s=h.read(),o=opts(11),q=P.plan(s,o);assert.ok(await f.session.start(s,o,q.use));
 const old=h.g.useItem;h.g.useItem=(...args)=>{const value=old(...args);h.g.capped=()=>true;return value;};
 await f.step(10);assert.equal(h.calls.length,1);assert.equal(f.session.state().phase,'stopped');assert.ok(f.session.state().blocked);
});
test('有界组合在小库存精确匹配穷举最少溢出、同溢出最少颗数',()=>{
 for(let required=1;required<=50;required++){
   const values=Object.fromEntries(P.EXP.map((k,i)=>[k,[13,7,4,2][i]])),limits=Object.fromEntries(P.EXP.map((k,i)=>[k,[2,3,2,4][i]])),max=required+5;
   let best=null;
   for(let a=0;a<=2;a++)for(let b=0;b<=3;b++)for(let c=0;c<=2;c++)for(let d=0;d<=4;d++){
     let amount=a*13+b*7+c*4+d*2,count=a+b+c+d;if(amount<required||amount>max)continue;
     if(!best||amount<best.amount||amount===best.amount&&count<best.count)best={amount,count};
   }
   const cover=P.cover(required,max,limits,values);if(!best)assert.equal(cover,null);else{assert.equal(cover.amount,best.amount);assert.equal(Object.values(cover.use).reduce((a,b)=>a+b,0),best.count);assert.equal(cover.exact,true);}
 }
});

test('未知构建连读取方法也未核实时，不调用原生帮助函数来凑预算或授权',()=>{
 const h=fixture('123abc'),touched=[];
 for(const k of ['capFor','bagOk','expCandyXp','xpForNext','rankOf','itemCount','useItem'])h.g[k]=()=>{touched.push(k);throw Error('未核实');};
 assert.equal(h.read(),null);assert.equal(h.bridge.candyInventory({scope:h.scope,offset:0}),null);
 assert.equal(h.bridge.candyArm({scope:h.scope,uid:'y',options:opts(11)}).ok,false);assert.deepEqual(touched,[]);assert.equal(h.calls.length,0);
});

test('大电脑首屏：1375只满级旧成员在前，已升阶异色候选仍在一次读取后可见，不对已满级执行原生查询',()=>{
 const h=fixture();const candidate=h.g.getMon('y');h.s.mons=[...Array.from({length:1375},(_,i)=>({uid:'max-'+i,id:4,level:100,rank:5,shiny:true,xp:0})),candidate];
 let caps=0;const cap=h.g.capFor;h.g.capFor=m=>{caps++;return cap(m);};
 const result=h.bridge.candyInventory({scope:h.scope,offset:0,limit:100});
 assert.equal(result.checked,1376);assert.equal(result.total,1376);assert.equal(result.nextOffset,100);
 assert.equal(result.rows[0].uid,'y');assert.ok(result.rows.slice(1).every(m=>m.unavailable==='已满级'&&!m.eligible));assert.equal(caps,2);assert.equal(h.calls.length,0);
});
test('冻结只读候选快照：实际捕获与外出导致数量/顺序变化，第二页仍稳定，无全库重读；旧UID执行前仍重新核实',()=>{
 const h=fixture(),target=h.g.getMon('y');h.s.mons=[...Array.from({length:200},(_,i)=>({uid:'candidate-'+i,id:4,level:10,rank:0,shiny:false,xp:0})),target];
 let caps=0;const cap=h.g.capFor;h.g.capFor=m=>{caps++;return cap(m);};
 const first=h.bridge.candyInventory({scope:h.scope,offset:0,limit:100});assert.equal(first.total,201);assert.equal(first.rows[0].uid,'y');assert.equal(caps,402);
 h.s.mons=h.s.mons.filter(m=>m.uid!=='candidate-199').reverse();h.s.mons.push({uid:'newly-caught',id:4,level:11,xp:0,rank:3,shiny:true});
 const second=h.bridge.candyInventory({scope:h.scope,offset:first.nextOffset,limit:100,scanId:first.scanId});
 const third=h.bridge.candyInventory({scope:h.scope,offset:second.nextOffset,limit:100,scanId:first.scanId});
 assert.equal(second.total,201);assert.equal(third.nextOffset,null);assert.equal(caps,402);
 const ids=[...first.rows,...second.rows,...third.rows].map(m=>m.uid);assert.equal(new Set(ids).size,201);assert.ok(ids.includes('candidate-199'));assert.ok(!ids.includes('newly-caught'));
 assert.equal(h.bridge.candyStatus({scope:h.scope,uid:'candidate-199'}),null);
 const refreshed=h.bridge.candyInventory({scope:h.scope,offset:0,limit:100});assert.notEqual(refreshed.scanId,first.scanId);assert.equal(refreshed.rows[0].uid,'newly-caught');assert.equal(h.calls.length,0);
});
test('单条个体数据异常不清空其余候选，名单本身异常明确显示不可核实、糖果库存仍独立可读',()=>{
 const h=fixture();h.s.mons.push({uid:'bad-row',id:4,level:10,xp:0,rank:2,shiny:true});
 const cap=h.g.capFor;h.g.capFor=m=>{if(m.uid==='bad-row')throw Error('原生无效成员');return cap(m);};
 const inventory=h.bridge.candyInventory({scope:h.scope,offset:0,limit:100});assert.ok(inventory.unreadable>=1);assert.ok(inventory.rows.some(m=>m.uid==='y'));
 h.s.under={slots:'invalid'};const blocked=h.bridge.candyInventory({scope:h.scope,offset:0,limit:100});
 assert.equal(blocked.complete,false);assert.match(blocked.reason,/成员记录暂不可核实/);assert.equal(blocked.stock[P.RARE],3);assert.equal(h.calls.length,0);
});
test('真实内容入口：千只满级在前仍立即命中尾部升阶异色，列表完整后不再重复扫描',async()=>{
 const {boot}=require('./hud-selection-fixture.cjs'),native=fixture(),target=native.g.getMon('y'),storageData={},storage={get:async k=>typeof k==='string'?{[k]:structuredClone(storageData[k])}:structuredClone(storageData),set:async m=>Object.assign(storageData,structuredClone(m))};
 native.s.mons=[...Array.from({length:1375},(_,i)=>({uid:'max-'+i,id:4,level:100,rank:5,shiny:true,xp:0})),target];
 const h=boot({clock:true,storage,setup(ctx){for(const method of ['liveScope','candyInventory','candyStatus','candyArm','candyAct','candyDisarm'])ctx.PCG_NATIVE_NAVIGATION[method]=native.bridge[method];}});
 native.advance(h.ctx.Date.now()-native.native.Date.now());
 const el=k=>h.elements.get('pc-'+k),flush=()=>new Promise(r=>setImmediate(r)),step=async(ms=600)=>{h.advance(ms);native.advance(ms);h.tick();await flush();await flush();};
 el('auto-track').onchange({target:{checked:false}});await step();el('launcher').onclick();el('tab-growth').onclick();el('growth-candy').onclick();el('candy-ranked').checked=true;el('candy-shiny').checked=true;
 await step();await step();assert.match(el('candy-list').innerHTML,/data-uid="y"/);assert.match(el('candy-page').textContent,/读取名单/);for(let i=0;i<20;i++)await step();assert.equal(el('candy-page-wrap').hidden,true);assert.match(el('candy-roster-proof').textContent,/已核实 1376 条/);assert.doesNotMatch(el('candy-list').innerHTML,/已满级/);el('candy-ranked').checked=false;el('candy-ranked').onchange();assert.match(el('candy-list').innerHTML,/已满级 1375只/);
 const reads=native.requests.filter(r=>r.command==='candyInventory').length,writes=el('candy-list').writes;
 for(let i=0;i<18;i++)await step();assert.equal(native.requests.filter(r=>r.command==='candyInventory').length,reads);assert.equal(el('candy-list').writes,writes);
 assert.equal(native.calls.length,0);
});

const battle=h=>{if(!h.s.team.includes('y'))h.s.team.push('y');h.s.adv={...h.s.adv,node:0,nodes:[{type:'wild'}],battle:{kind:'wild',allies:['y'],enemies:[{id:25,shiny:false}]}};};
const safeGap=h=>{h.s.adv.battle=null;};
test('旧构建队伍普通战斗仍登记45秒等待，轻量门槛看到真实间隙再arm/act',async()=>{
 const h=fixture('c66a5bfb29'),f=sessionFixture(h);battle(h);const s=h.read(),o=opts(11),q=P.plan(s,o);
 assert.equal(s.safe,false);assert.equal(s.waitable,true);
 assert.ok(await f.session.start(s,o,q.use));assert.equal(f.session.state().phase,'waiting');assert.equal(h.requests.filter(r=>r.command==='candyArm').length,0);
 const fullBefore=h.requests.filter(r=>r.command==='candyStatus'&&!r.gateOnly).length;
 await f.step(6);assert.equal(h.calls.length,0);assert.equal(h.requests.filter(r=>r.command==='candyStatus'&&!r.gateOnly).length,fullBefore);
 safeGap(h);await f.step();assert.equal(h.requests.filter(r=>r.command==='candyArm').length,1);assert.equal(h.calls.length,1);
 battle(h);await f.step(4);assert.equal(h.calls.length,1,'间隙消失后不得喂食');
 safeGap(h);await f.step(15);assert.equal(h.g.getMon('y').level,11);assert.equal(h.calls.length,9);assert.equal(f.session.state().phase,'done');
});
test('等待中原报价变化、账号切换、明确暂停、超时均取消且不拿原生授权，特殊战斗不可排队',async()=>{
 for(const change of [h=>{h.g.getMon('y').xp--;},h=>{h.s.items[P.RARE]++;},h=>{h.g.getMon('y').rank++;},h=>{h.s.trainer.id++;}]){
  const h=fixture('c66a5bfb29'),f=sessionFixture(h);battle(h);const s=h.read(),o=opts(11),q=P.plan(s,o);assert.ok(await f.session.start(s,o,q.use));change(h);safeGap(h);await f.step(8);
  assert.equal(h.calls.length,0);assert.equal(h.requests.filter(r=>r.command==='candyArm').length,0);assert.equal(f.session.state().phase,'stopped');
 }
 for(const cancel of ['stop','timeout']){
  const h=fixture('c66a5bfb29'),f=sessionFixture(h);battle(h);const s=h.read(),o=opts(11),q=P.plan(s,o);assert.ok(await f.session.start(s,o,q.use));
  if(cancel==='stop')f.session.stop();else h.advance(45001);safeGap(h);await f.step(10);assert.equal(f.session.state().phase,'paused');assert.equal(h.calls.length,0);
 }
 const h=fixture(),f=sessionFixture(h);battle(h);h.s.adv.pending={id:25};const s=h.read(),o=opts(11),q=P.plan(s,o);assert.equal(s.waitable,false);assert.equal(await f.session.start(s,o,q.use),false);
});
test('真实内容入口：当前队伍战斗状态快速变化，确认按钮不灰、同报价不重复重绘；离开糖果页取消',async()=>{
 const {boot}=require('./hud-selection-fixture.cjs'),native=fixture('c66a5bfb29'),store={},storage={get:async k=>typeof k==='string'?{[k]:structuredClone(store[k])}:structuredClone(store),set:async m=>Object.assign(store,structuredClone(m))};
 battle(native);
 const h=boot({clock:true,storage,setup(ctx){for(const k of ['liveScope','candyInventory','candyStatus','candyArm','candyAct','candyDisarm'])ctx.PCG_NATIVE_NAVIGATION[k]=native.bridge[k];}});
 native.advance(h.ctx.Date.now()-native.native.Date.now());
 const el=k=>h.elements.get('pc-'+k),flush=()=>new Promise(r=>setImmediate(r)),step=async(ms=800)=>{h.advance(ms);native.advance(ms);h.tick();await flush();await flush();};
 el('auto-track').onchange({target:{checked:false}});await step();el('launcher').onclick();el('tab-growth').onclick();el('growth-candy').onclick();await step();await step();
 el('candy-list').onclick({target:{closest:()=>({dataset:{uid:'y'}})}});el('candy-policy').value='saveRare';el('candy-value').value='400';for(const k of P.ITEMS)el('candy-reserve-'+k).value='0';el('candy-target').value='11';el('candy-target').oninput();
 assert.equal(el('candy-start').disabled,false);assert.match(el('candy-start').textContent,/等待战斗间隙/);
 const writes=el('candy-budget').writes;
 for(let i=0;i<4;i++){if(i%2===0)safeGap(native);else battle(native);await step();assert.equal(el('candy-start').disabled,false);}
 assert.equal(el('candy-budget').writes,writes);
 await el('candy-start').onclick({isTrusted:false});await step();assert.equal(native.requests.filter(r=>r.command==='candyArm').length,0);
 await el('candy-start').onclick();await step();assert.equal(el('candy-stop').hidden,false);assert.equal(el('candy-stop').textContent,'取消等待');assert.equal(native.calls.length,0);
 el('growth-nursery').onclick();await step();safeGap(native);await step();assert.equal(native.calls.length,0);assert.equal(native.requests.filter(r=>r.command==='candyArm').length,0);
});

test('尚未arm的普通战斗自然经验单调增加时，只能在每种糖的原确认上限内重新预算',async()=>{
 const h=fixture('c66a5bfb29'),f=sessionFixture(h);battle(h);const s=h.read(),o=opts(11),q=P.plan(s,o);
 assert.equal(q.use['exp-candy-s'],9);assert.ok(await f.session.start(s,o,q.use));h.g.getMon('y').xp=30;safeGap(h);await f.step(30);
 assert.equal(h.calls.length,7);assert.ok(h.calls.every(c=>c[2]==='exp-candy-s'));assert.equal(h.g.getMon('y').level,11);assert.equal(f.session.state().phase,'done');
 const done=fixture('c66a5bfb29'),df=sessionFixture(done);battle(done);const a=done.read();assert.ok(await df.session.start(a,o,P.plan(a,o).use));Object.assign(done.g.getMon('y'),{level:11,xp:0});safeGap(done);await df.step(10);assert.equal(df.session.state().phase,'done');assert.equal(done.calls.length,0);assert.equal(done.requests.filter(r=>r.command==='candyArm').length,0);
 const switchType=fixture('c66a5bfb29'),sf=sessionFixture(switchType);battle(switchType);switchType.g.getMon('y').xp=0;const b=switchType.read(),recipe=P.plan(b,o).use;
 assert.equal(recipe['exp-candy-m'],1);assert.equal(recipe['exp-candy-s'],0);assert.ok(await sf.session.start(b,o,recipe));switchType.g.getMon('y').xp=20;safeGap(switchType);await sf.step(15);
 assert.equal(sf.session.state().phase,'stopped');assert.equal(switchType.calls.length,0);assert.equal(switchType.requests.filter(r=>r.command==='candyArm').length,0);
 const armed=fixture(),af=sessionFixture(armed),z=armed.read();assert.ok(await af.session.start(z,o,P.plan(z,o).use));armed.g.getMon('y').xp+=10;await af.step(10);
 assert.equal(af.session.state().phase,'stopped');assert.equal(armed.calls.length,0,'已原生arm后的外部XP变化不得继续');
});

test('只确认部分可达等级是硬上限：自然经验等待重算也不能把确认Lv11悄悄扩到申请Lv16',async()=>{
 const h=fixture('c66a5bfb29');h.s.items=stocks({'exp-candy-s':9});const f=sessionFixture(h);battle(h);const o=opts(16),s=h.read(),q=P.plan(s,o);assert.equal(q.end,11);
 assert.ok(await f.session.start(s,o,q.use));h.g.getMon('y').xp=40;safeGap(h);await f.step(20);
 assert.equal(h.g.getMon('y').level,11);assert.equal(h.calls.length,6);const state=f.session.state();assert.equal(state.target,11);assert.equal(state.requested,16);assert.equal(state.phase,'done');
 const n=fixture('c66a5bfb29');n.s.items=stocks({'exp-candy-s':9});const nf=sessionFixture(n);battle(n);const before=n.read();assert.ok(await nf.session.start(before,o,P.plan(before,o).use));
 Object.assign(n.g.getMon('y'),{level:12,xp:0});safeGap(n);await nf.step(6);assert.equal(n.calls.length,0);assert.equal(nf.session.state().phase,'done');
});
test('原生finished提前返回时即使本步骤已核实也不能显示完成，保留实际用量及等级',async()=>{
 const h=fixture(),f=sessionFixture(h,{}, {act:(i,g)=>({...h.bridge.candyAct(i,g),finished:true})}),s=h.read(),o=opts(11),q=P.plan(s,o);
 assert.ok(await f.session.start(s,o,q.use));await f.step(8);assert.equal(h.calls.length,1);assert.equal(f.session.state().phase,'paused');assert.equal(f.session.state().spent['exp-candy-s'],1);assert.equal(f.session.state().before.mon.level,10);
});
async function uiFixture(native,store={},beforeRead=()=>{}){
 const {boot}=require('./hud-selection-fixture.cjs'),storage={get:async k=>{beforeRead(k);return typeof k==='string'?{[k]:structuredClone(store[k])}:structuredClone(store);},set:async m=>Object.assign(store,structuredClone(m))};
 const h=boot({clock:true,storage,setup(ctx){for(const method of ['liveScope','candyInventory','candyStatus','candyArm','candyAct','candyDisarm'])ctx.PCG_NATIVE_NAVIGATION[method]=native.bridge[method];}});
 native.advance(h.ctx.Date.now()-native.native.Date.now());
 const el=k=>h.elements.get('pc-'+k),flush=()=>new Promise(r=>setImmediate(r)),step=async(ms=600)=>{h.advance(ms);native.advance(ms);h.tick();await flush();await flush();},fast=async()=>{h.advance(150);native.advance(150);h.pulse();await flush();await flush();};
 el('auto-track').onchange({target:{checked:false}});await step();el('launcher').onclick();el('tab-growth').onclick();el('growth-candy').onclick();for(let i=0;i<3;i++)await step();
 return {h,el,step,fast,flush,store,pick:uid=>el('candy-list').onclick({target:{closest:()=>({dataset:{uid}})}})};
}
test('统一名单入口：不按队伍分类，按唯一UID；保留限制和同配方比较，明确只升可达级，完成后回原名单',async()=>{
 const native=fixture(),target=native.g.getMon('y'),peer={uid:'peer-00000001',id:4,rank:2,level:12,xp:0,shiny:true};
 native.s.team=['y'];native.s.mons=[target,peer,{uid:'full-00000001',id:4,rank:5,level:100,xp:0,shiny:true}];
 const key='pcg.candy.settings.v1:'+encodeURIComponent(native.scope),recentKey='pcg.candy.recent.v1:'+encodeURIComponent(native.scope);
 const f=await uiFixture(native,{[key]:{policy:'saveRare',rareValue:4000000,reserve:stocks()},[recentKey]:[peer.uid]}),{el}=f;
 assert.equal(el('candy-list-team'),undefined);assert.equal(el('candy-sort'),undefined);assert.match(el('candy-list').innerHTML,/data-uid="y"/);assert.match(el('candy-list').innerHTML,/data-uid="peer/);assert.ok(el('candy-list').innerHTML.indexOf('data-uid="'+peer.uid+'"')<el('candy-list').innerHTML.indexOf('data-uid="y"'));
 assert.match(el('candy-list').innerHTML,/已满级 1只/);assert.doesNotMatch(el('candy-list').innerHTML,/data-uid="full/);
 el('candy-list').onclick({target:{closest:()=>({dataset:{listAction:'toggle-full'}})}});assert.match(el('candy-list').innerHTML,/data-uid="full-00000001"[^>]* disabled.*已满级/);
 el('candy-search').value=peer.uid;el('candy-search').oninput();assert.match(el('candy-list').innerHTML,/data-uid="peer-00000001"/);assert.doesNotMatch(el('candy-list').innerHTML,/data-uid="y"/);
 el('candy-list').scrollTop=42;f.pick(peer.uid);assert.equal(el('candy-member').title,'个体编号 '+peer.uid);assert.equal(el('candy-target').value,'16');assert.equal(el('candy-stock').hidden,true);
 el('candy-reserve-rare-candy').value='3';el('candy-reserve-exp-candy-s').value='20';el('candy-reserve-exp-candy-m').value='1';el('candy-reserve-exp-candy-m').oninput();
 assert.match(el('candy-budget').innerHTML,/目标 Lv.16 · 最多 Lv.13/);assert.match(el('candy-start').textContent,/确认只升到 Lv.13/);assert.equal(el('candy-reserve-impact').hidden,false);
 assert.doesNotMatch(el('candy-budget').innerHTML,/pc-candy-table/);assert.match(el('candy-breakdown-body').innerHTML,/pc-candy-table/);
 el('candy-reserve-impact').onclick();assert.equal(el('candy-settings-view').hidden,false);assert.equal(el('candy-decision').hidden,true);assert.equal(el('candy-start').disabled,true);assert.match(el('candy-settings-member').textContent,/电脑|队伍|尾号|编号|个体|槽位/);el('candy-settings-back').onclick();assert.equal(el('candy-settings-view').hidden,true);assert.equal(el('candy-member').title,'个体编号 '+peer.uid);assert.equal(el('candy-target').value,'16');
 el('candy-policy-open').onclick();assert.match(el('candy-policy-main').innerHTML,/省神奇糖果.*智能均衡.*不用神奇糖果/);assert.match(el('candy-policy-main').innerHTML,/配方相同/);assert.match(el('candy-policy-extra').innerHTML,/省经验糖果/);
 el('candy-policy-main').onclick({target:{closest:()=>({dataset:{policy:'balanced'}})}});assert.equal(el('candy-policy').value,'balanced');assert.equal(el('candy-value-row').hidden,false);
 el('candy-default-policy').value='balanced';el('candy-default-policy').onchange();el('candy-value').value='123.5';el('candy-value').oninput();el('candy-value').onchange();await f.flush();assert.equal(f.store[key].rareValue,1235000);
 await el('candy-start').onclick();await f.flush();for(let i=0;i<15;i++)await f.fast();
 assert.equal(native.g.getMon(peer.uid).level,13);assert.equal(target.level,10);assert.deepEqual(native.calls,[['candy',peer.uid,'exp-candy-m']]);
 assert.match(el('candy-receipt').innerHTML,/已核实完成.*Lv.13.*经验糖 1 颗/);assert.equal(el('candy-next-mon').hidden,false);
 el('candy-next-mon').onclick();assert.equal(el('candy-search').value,'peer-00000001');assert.match(el('candy-list').innerHTML,/pc-candy-selected[^>]+data-uid="peer-00000001".*Lv.13/);assert.equal(el('candy-list').scrollTop,42);
 el('candy-search').value='';el('candy-search').oninput();f.pick('y');assert.equal(el('candy-policy').value,'balanced');el('candy-settings').onclick();el('candy-reset-settings').onclick();el('candy-settings-back').onclick();await f.flush();assert.equal(f.store[key].policy,'saveRare');assert.equal(f.store[key].reserve[P.RARE],0);assert.equal(f.store[key].rareValue,4000000);
 assert.equal(native.calls.length,1);
});
test('真实入口已消费一步后未知结果：收据仅列已核实一颗，待核实保护可见且不会自动重试',async()=>{
 const native=fixture(),f=await uiFixture(native),{el}=f;f.pick('y');el('candy-target').value='11';el('candy-target').oninput();
 const original=native.g.useItem;let n=0;native.g.useItem=(...args)=>{if(++n===1)return original(...args);native.calls.push(['unknown',...args]);return null;};
 await el('candy-start').onclick();await f.flush();for(let i=0;i<20;i++)await f.fast();
 assert.equal(native.calls.length,2);assert.match(el('candy-receipt').innerHTML,/已核实的实际消耗.*经验糖 1 颗/);assert.equal(el('candy-recovery').hidden,false);assert.equal(el('candy-start').disabled,true);
 for(let i=0;i<8;i++)await f.fast();assert.equal(native.calls.length,2);
});

test('同为满达目标但保留改变配方亦标出，近似组合在确认前可见；独立设置返回同一UID及滚动',async()=>{
 const native=fixture(),f=await uiFixture(native),{el}=f;f.pick('y');
 el('candy-target').value='12';el('candy-target').oninput();
 assert.equal(el('candy-reserve-impact').hidden,true);
 el('candy-reserve-exp-candy-m').value='2';el('candy-reserve-exp-candy-m').oninput();
 assert.match(el('candy-budget').innerHTML,/Lv.10 → Lv.12/);
 assert.equal(el('candy-reserve-impact').hidden,false);
 el('candy-reserve-impact').onclick();assert.equal(el('candy-settings-view').hidden,false);assert.equal(el('candy-start').disabled,true);
 await el('candy-start').onclick();assert.equal(native.calls.length,0);
 el('candy-settings-back').onclick();assert.equal(el('candy-settings-view').hidden,true);assert.equal(el('candy-member').title,'个体编号 y');assert.equal(el('candy-target').value,'12');
 el('candy-target').value='16';el('candy-target').oninput();
 assert.match(el('candy-budget').innerHTML,/组合估算/);assert.match(el('candy-budget').innerHTML,/不能保证最省糖/);
});
test('真实内容入口：等待取消后，同一报价需重新明确点击才能再次登记等待',async()=>{
 const native=fixture('c66a5bfb29');battle(native);const f=await uiFixture(native),{el}=f;f.pick('y');
 const start=el('candy-start'),stop=el('candy-stop');el('candy-target').value='11';el('candy-target').oninput();
 const click=async()=>{start.onpointerdown({button:0,isTrusted:true});await start.onclick({isTrusted:true});};
 const assertWaiting=()=>{assert.equal(stop.hidden,false,JSON.stringify({status:el('candy-status').textContent,runStatus:el('candy-run-status').textContent,startHidden:start.hidden,startDisabled:start.disabled,budget:el('candy-budget').innerHTML}));assert.equal(native.calls.length,0);assert.equal(native.requests.filter(r=>r.command==='candyArm').length,0);};
 await click();await f.step();assertWaiting();stop.onclick({isTrusted:true});await f.fast();
 assert.equal(stop.hidden,true);assert.equal(start.hidden,false);assert.equal(start.disabled,false);assert.equal(native.calls.length,0);
 await click();await f.step();assertWaiting();
 safeGap(native);for(let i=0;i<35;i++)await f.fast();assert.equal(native.g.getMon('y').level,11);assert.equal(native.requests.filter(r=>r.command==='candyArm').length,1);
});
test('统一名单默认按阶级等级，不区分队伍；碰撞身份与精确UID搜索，库存按需展开',async()=>{
 const native=fixture(),original=native.g.getMon('y'),mon=(uid,id=4,level=10,rank=0,shiny=false)=>({uid,id,level,rank,shiny,xp:0});
 const peers=[mon('abcdefgh-P1-tail1234'),mon('abcdefgh-P2-tail1234'),mon('abcdefgh-P3-tail1234')];
 const others=[mon('team-1'),mon('team-2'),mon('team-3'),mon('team-4'),mon('team-5'),mon('team-6',4,100,5,true)];
 native.s.mons=[original,...peers,...others];native.s.team=['team-4','team-1','team-3','team-5','team-2','team-6'];
 const f=await uiFixture(native),{el}=f;const list=()=>el('candy-list').innerHTML;
 assert.equal(el('candy-list-team'),undefined);assert.equal(el('candy-list-all'),undefined);assert.equal(el('candy-sort'),undefined);assert.equal(el('candy-filter-open'),undefined);
 for(const k of ['ranked','shiny','legend'])assert.equal(el('candy-'+k).checked,false);
 assert.equal(el('candy-page-wrap').hidden,true);assert.equal(el('candy-inventory-panel').hidden,true);assert.match(el('candy-stock-summary').textContent,/经验糖.*神奇/);
 const ids=[...list().matchAll(/data-uid="([^"]+)"/g)].map(x=>x[1]);assert.equal(ids[0],original.uid);assert.equal(ids.length,9);assert.ok(peers.every(m=>ids.includes(m.uid)));assert.ok(others.slice(0,5).every(m=>ids.includes(m.uid)));assert.match(list(),/队伍槽位 1/);assert.match(list(),/已满级 1只/);assert.doesNotMatch(list(),/data-uid="team-6"/);
 el('candy-inventory-open').onclick();assert.equal(el('candy-inventory-panel').hidden,false);el('candy-inventory-open').onclick();assert.equal(el('candy-inventory-panel').hidden,true);
 el('candy-search').value='UID:'+peers[1].uid;el('candy-search').oninput();assert.match(list(),/data-uid="abcdefgh-P2-tail1234"/);assert.doesNotMatch(list(),/data-uid="abcdefgh-P1/);
 el('candy-search').value='1234';el('candy-search').oninput();assert.doesNotMatch(list(),/data-uid="abcdefgh/);el('candy-search').value='';el('candy-search').oninput();
 assert.match(list(),/个体 1 · tail1234/);assert.match(list(),/个体 2 · tail1234/);assert.match(list(),/个体 3 · tail1234/);
 assert.doesNotMatch(list(),/title="个体编号|#4| ID /);
 f.pick(peers[1].uid);assert.equal(el('candy-member-uid').textContent,peers[1].uid);assert.match(el('candy-member').innerHTML,/个体 2 · tail1234/);el('candy-target').value='11';el('candy-target').oninput();
 await el('candy-start').onclick();for(let i=0;i<25;i++)await f.fast();
 assert.ok(native.calls.length>0);assert.ok(native.calls.every(c=>c[1]===peers[1].uid));assert.equal(peers[0].level,10);assert.equal(peers[2].level,10);
 el('candy-next-mon').onclick();assert.match(list(),/pc-candy-selected[^>]+data-uid="abcdefgh-P2-tail1234".*Lv.11/);assert.equal(el('candy-sort'),undefined);
 assert.equal(f.store['pcg.candy.recent.v1:'+encodeURIComponent(native.scope)][0],peers[1].uid);
});
test('筛选仅记明确选择并按账号隔离；旧策略/估值/保留和近期UID保持',async()=>{
 const native=fixture(),old=native.scope,key='pcg.candy.filters.v1:'+encodeURIComponent(old),pref='pcg.candy.settings.v1:'+encodeURIComponent(old),recent='pcg.candy.recent.v1:'+encodeURIComponent(old);
 const f=await uiFixture(native,{[key]:{ranked:true,shiny:false,legend:true},[pref]:{policy:'balanced',rareValue:3210000,reserve:stocks({[P.RARE]:1})},[recent]:['y']}),{el}=f;
 assert.equal(el('candy-ranked').checked,true);assert.equal(el('candy-shiny').checked,false);assert.equal(el('candy-legend').checked,true);
 el('candy-filter-clear').onclick();await f.flush();assert.deepEqual(f.store[key],{ranked:false,shiny:false,legend:false});assert.equal(f.store[pref].rareValue,3210000);assert.deepEqual(f.store[recent],['y']);
 el('candy-shiny').checked=true;el('candy-shiny').onchange();await f.flush();assert.equal(f.store[key].shiny,true);
 native.s.trainer.id++;for(let i=0;i<5;i++)await f.step();assert.equal(el('candy-shiny').checked,false);assert.equal(el('candy-sort'),undefined);assert.equal(f.store[key].shiny,true);
});

test('糖果快速筛选按当前上限判断，可叠加异色、传说并重置',async()=>{
 const n=fixture(),m=n.g.getMon('y');n.g.DEX[6].legendary=true;
 n.s.mons=[m,{...m,uid:'limited',level:16},{...m,uid:'basic',rank:0},{...m,uid:'legend',id:6},{...m,uid:'normal',id:6,shiny:false}];
 n.s.team=['y'];const {el}=await uiFixture(n);
 const ids=()=>[...el('candy-list').innerHTML.matchAll(/data-uid="([^"]+)"/g)].map(x=>x[1]);
 assert.ok(ids().includes('legend')&&ids().includes('y'));
 for(const key of ['ranked','shiny','legend']){
  const box=el('candy-'+key);box.checked=true;box.onchange();
  assert.ok(!ids().includes('basic')&&!ids().includes('limited'));
 }
 assert.deepEqual(ids(),['legend']);el('candy-filter-clear').onclick();assert.equal(ids().length,4);
 assert.deepEqual(n.calls,[]);
});

test('数字只按完整图鉴号查询；默认所有个体，幻之按传说口径筛选',async()=>{
 const n=fixture(),m=n.g.getMon('y');n.g.DEX[6].mythical=true;n.g.DEX[25].legendary=true;n.g.DEX[22]={};
 const row=(uid,id,shiny,rank=2)=>({...m,uid,id,shiny,rank});
 n.s.mons=[row('dual',6,true),row('white',25,false),row('shiny',4,true),row('normal',22,false),row('myth',6,false)];
 n.s.team=['normal'];const f=await uiFixture(n),{el}=f,ids=()=>[...el('candy-list').innerHTML.matchAll(/data-uid="([^"]+)"/g)].map(x=>x[1]);
 assert.deepEqual(ids(),['shiny','dual','myth','normal','white']);
 el('candy-legend').checked=true;el('candy-legend').onchange();assert.deepEqual(new Set(ids()),new Set(['dual','white','myth']));
 el('candy-filter-clear').onclick();
 // A localized species name containing a digit must not make a bare number a fuzzy ID lookup.
 f.h.ctx.PCG_MON_VISUALS.name=()=> '测试2型';
 const search=s=>{el('candy-search').value=s;el('candy-search').oninput();return ids();};
 assert.deepEqual(search('#2'),[]);assert.deepEqual(search('#22'),['normal']);assert.deepEqual(search('测试2型').sort(),['dual','myth','normal','shiny','white']);
 assert.equal(n.calls.length,0);assert.equal(n.requests.filter(r=>r.command==='candyArm').length,0);
});
test('选中同名个体后若报价回错 UID，不显示旧成员、不用糖；恢复后仍须明确确认',async()=>{
 const n=fixture(),y=n.g.getMon('y');n.s.mons=[y,{...y,uid:'peer'}];n.s.team=['y','peer'];
 let wrong=true;const read=n.bridge.candyStatus;n.bridge.candyStatus=q=>read(wrong&&q.uid==='peer'?{...q,uid:'y'}:q);
 const f=await uiFixture(n),{el}=f;f.pick('y');assert.equal(el('candy-member-uid').textContent,'y');el('candy-target').value='11';el('candy-target').oninput();el('candy-back').onclick();f.pick('peer');
 assert.equal(el('candy-start').disabled,true);assert.equal(el('candy-member-uid').textContent,'peer');assert.match(el('candy-member').textContent,/待核实/);
 await el('candy-start').onclick();await f.step();assert.deepEqual(n.calls,[]);assert.equal(n.requests.filter(r=>r.command==='candyArm').length,0);
 wrong=false;el('candy-reload').onclick();assert.equal(el('candy-member-uid').textContent,'peer');assert.equal(el('candy-target').value,'16');assert.equal(el('candy-start').disabled,false);
 assert.equal(n.requests.filter(r=>r.command==='candyArm').length,0);
});

test('批量同种糖按确认上限和实际原生差额核实，一次桥接完成9颗，禁止数量超配方',async()=>{
 const h=fixture(),o=opts(11),s=h.read(),q=P.plan(s,o),f=sessionFixture(h,{}, {batchSize:16});
 assert.equal(q.use['exp-candy-s'],9);assert.ok(await f.session.start(s,o,q.use));await f.step();
 assert.equal(h.calls.length,9);assert.equal(h.requests.filter(r=>r.command==='candyAct').length,1);assert.ok(h.calls.every(r=>r[1]==='y'&&r[2]==='exp-candy-s'));assert.equal(f.session.state().spent['exp-candy-s'],9);assert.equal(f.session.state().phase,'done');
 const n=fixture(),quote=n.authorize(11);assert.equal(n.bridge.candyAct({scope:n.scope,uid:'y',key:'exp-candy-s',count:10,before:quote.snapshot},quote.grant.grant).called,false);assert.equal(n.calls.length,0);
});
test('批次第4颗结果不明即停，持久记录保留完整批额，已核实前三颗单独入账且拒绝自动重试',async()=>{
 const h=fixture(),s=h.read(),o=opts(11),f=sessionFixture(h,{}, {batchSize:16}),use=h.g.useItem;let i=0;
 h.g.useItem=(...args)=>{if(++i===4){h.calls.push(['unknown',...args]);return null;}return use(...args);};
 assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(10);
 assert.equal(h.calls.length,4);assert.equal(f.session.state().phase,'stopped');assert.equal(f.session.state().spent['exp-candy-s'],3);assert.equal(Object.values(f.memory)[0].count,9);assert.ok(f.session.state().blocked);
 const resumed=sessionFixture(h,f.memory,{batchSize:16});assert.ok(await resumed.session.review(h.scope));await resumed.step(20);assert.equal(h.calls.length,4);
});
test('批次遇进化只记录已核实的粒数；普通战斗安全窗消失后不会继续余下糖果',async()=>{
 const h=fixture(),o=opts(11),s=h.read(),f=sessionFixture(h,{}, {batchSize:16}),real=h.g.useItem;let i=0;
 h.g.useItem=(...args)=>{const r=real(...args);return ++i===2?{...r,evolve:{uid:'y'}}:r;};
 assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(10);assert.equal(h.calls.length,2);assert.equal(f.session.state().spent['exp-candy-s'],2);assert.equal(f.session.state().phase,'paused');
 const n=fixture('c66a5bfb29');battle(n);const nf=sessionFixture(n,{}, {batchSize:16}),before=n.read();assert.ok(await nf.session.start(before,o,P.plan(before,o).use));await nf.step(10);assert.equal(n.calls.length,0);safeGap(n);await nf.step();assert.equal(n.calls.length,9);
});
test('多批次有界执行：99颗同种糖仅7次桥接，不超过16颗/批或保留量',async()=>{
 const h=fixture();h.g.xpForNext=()=>1000;h.s.items=stocks({'exp-candy-s':100});h.g.useItem=(uid,key)=>{const before=h.read(),next=P.next(before,key);if(!next)return null;const m=h.g.getMon(uid);h.calls.push(['candy',uid,key]);Object.assign(m,next);h.s.items[key]--;h.g.save();h.advance(1);return {levels:next.level-before.mon.level};};
 const f=sessionFixture(h,{}, {batchSize:16}),s=h.read(),o=opts(11,{reserve:stocks({'exp-candy-s':1})}),q=P.plan(s,o);assert.equal(q.use['exp-candy-s'],99);
 assert.ok(await f.session.start(s,o,q.use));await f.step(10);assert.equal(h.calls.length,99);assert.equal(h.s.items['exp-candy-s'],1);assert.equal(f.session.state().phase,'done');assert.equal(f.session.state().spent['exp-candy-s'],99);
 const requests=h.requests.filter(r=>r.command==='candyAct');assert.equal(requests.length,7);assert.deepEqual(requests.map(r=>r.intent.count),[16,16,16,16,16,16,3]);
});
test('批次完整差额核验拒绝超量、错人、库存异常以及伪造的成功状态',()=>{
 const h=fixture(),o=opts(11),quote=h.authorize(11),{snapshot,grant}=quote;
 const r=h.bridge.candyAct({scope:h.scope,uid:'y',key:'exp-candy-s',count:9,before:snapshot},grant.grant);assert.equal(r.ok,true);assert.equal(r.verifiedCount,9);
 assert.equal(P.verifiedBatch(snapshot,r.after,'exp-candy-s',9),true);
 assert.equal(P.verifiedBatch(snapshot,r.after,'exp-candy-s',8),false);
 assert.equal(P.verifiedBatch(snapshot,{...r.after,mon:{...r.after.mon,uid:'different'}},'exp-candy-s',9),false);
 assert.equal(P.verifiedBatch(snapshot,{...r.after,stock:{...r.after.stock,'rare-candy':0}},'exp-candy-s',9),false);
 assert.equal(P.verifiedBatch(snapshot,r.after,'exp-candy-s',17),false);
});
test('已核实当前原生普通野怪/训练家/馆主: 战斗一直存在仍一次授权批量养成，不等待间隙',async()=>{
 for(const kind of ['wild','trainer','gym']){
  const h=fixture();battle(h);h.s.adv.battle.kind=kind;h.s.adv.nodes[0].type=kind;
  const s=h.read(),o=opts(11),f=sessionFixture(h,{}, {batchSize:16});assert.equal(s.safe,true,kind+':'+s.reason);assert.equal(s.waitable,false);
  assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step();assert.equal(h.s.adv.battle.kind,kind);assert.equal(h.calls.length,9);assert.equal(f.session.state().phase,'done');
  assert.equal(h.requests.filter(r=>r.command==='candyAct').length,1);
 }
});
test('当前原生特殊战斗直接允许糖果，未知身份、离线、弹窗、捕获结算不执行',async()=>{
 for(const change of [h=>{h.s.adv.battle.enemies[0].shiny=true;},h=>{h.g.DEX[25].legendary=true;},h=>{h.s.adv.battle.boss=true;},h=>{h.s.adv.battle.elite=1;},h=>{h.s.adv.nodes[0].phenom=true;},h=>{h.s.adv.zone={id:25};},h=>{h.s.adv.battle.kind=h.s.adv.nodes[0].type='static';}]){
  const h=fixture();battle(h);change(h);const s=h.read(),o=opts(11),f=sessionFixture(h,{}, {batchSize:16}),proof=JSON.stringify(h.s.adv);
  assert.equal(s.safe,true,s.reason);assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step();assert.equal(h.calls.length,9);assert.equal(JSON.stringify(h.s.adv),proof);
 }
 const variants=[h=>{h.s.adv.battle.enemies[0].id=999;},h=>{h.s.adv.battle.allies=['ghost'];},h=>{h.s.adv.battle.kind='unknown';},h=>{h.s.adv.nodes[0].type='static';},h=>{h.s.adv.pending={id:25};},h=>{h.s.adv.reward={};},h=>{h.s.adv.tower={};},h=>{h.setModal(true);},h=>{h.namespace.Adventure.simulating=true;}];
 for(const change of variants){
  const h=fixture();battle(h);change(h);const s=h.read(),o=opts(11);assert.ok(!s?.safe&&!s?.waitable,JSON.stringify({battle:h.s.adv.battle,reason:s?.reason}));
  const f=sessionFixture(h,{}, {batchSize:16});assert.equal(await f.session.start(s,o,s?P.plan(s,o)?.use:null),false);assert.equal(h.calls.length,0);
 }
 const h=fixture();battle(h);const s=h.read(),f=sessionFixture(h,{}, {batchSize:16}),o=opts(11);assert.ok(await f.session.start(s,o,P.plan(s,o).use));h.s.adv.pending={id:25};await f.step(10);assert.equal(h.calls.length,0);
});
test('普通战斗批次后自然经验可减少原配方，重新授权也不扩大每种糖上限',async()=>{
 const h=fixture();h.g.xpForNext=()=>1000;h.s.items=stocks({'exp-candy-s':100});
 h.g.useItem=(uid,key)=>{const before=h.read(),next=P.next(before,key);if(!next)return null;h.calls.push(['candy',uid,key]);Object.assign(h.g.getMon(uid),next);h.s.items[key]--;h.g.save();h.advance(1);return {levels:next.level-before.mon.level};};
 battle(h);const s=h.read(),o=opts(11),f=sessionFixture(h,{}, {batchSize:16});assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step();
 assert.equal(h.calls.length,16);h.g.getMon('y').xp+=20;await f.step(12);assert.equal(h.calls.length,97);assert.equal(f.session.state().phase,'done');assert.equal(f.session.state().spent['exp-candy-s'],97);assert.equal(h.requests.filter(r=>r.command==='candyArm').length,2);assert.equal(h.s.items['exp-candy-s'],3);
});
test('真实原生批次超过60ms即在已核实步后主动让出，不当作未知或重复扣糖',async()=>{
 const h=fixture(),use=h.g.useItem,s=h.read(),o=opts(11),f=sessionFixture(h,{}, {batchSize:16});
 h.g.useItem=(...args)=>{const r=use(...args);h.advance(35);return r;};
 assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step();assert.equal(h.calls.length,2);assert.equal(f.session.state().phase,'running');
 await f.step(10);assert.equal(h.calls.length,9);assert.equal(f.session.state().phase,'done');assert.equal(f.session.state().spent['exp-candy-s'],9);
});
test('真实内容入口：已核实普通战斗无需等待标签，可信确认直接批量培养，未改变战斗或队伍',async()=>{
 const n=fixture();battle(n);const f=await uiFixture(n),{el}=f;f.pick('y');el('candy-target').value='11';el('candy-target').oninput();
 assert.equal(el('candy-start').disabled,false);assert.doesNotMatch(el('candy-start').textContent,/等待战斗间隙/);
 el('candy-start').onpointerdown({button:0,isTrusted:true});await el('candy-start').onclick({isTrusted:true});
 for(let i=0;i<12;i++)await f.fast();assert.equal(n.g.getMon('y').level,11);assert.equal(n.s.adv.battle.kind,'wild');assert.ok(n.s.team.includes('y'));assert.equal(n.calls.length,9);assert.equal(n.requests.filter(r=>r.command==='candyAct').length,1);
});
test('批次自然经验变化若需要未授权规格立即停止；自然已到目标则不多吃；库存改变不得再授权',async()=>{
 const init=()=>{const h=fixture();h.g.xpForNext=()=>1000;h.g.getMon('y').xp=0;h.s.items=stocks({'exp-candy-s':50,'exp-candy-m':20});h.g.useItem=(uid,key)=>{const before=h.read(),next=P.next(before,key);if(!next)return null;h.calls.push(['candy',uid,key]);Object.assign(h.g.getMon(uid),next);h.s.items[key]--;h.g.save();h.advance(1);return {levels:next.level-before.mon.level};};battle(h);return h;};
 for(const mode of ['newKind','target','stock']){
  const h=init(),s=h.read(),o=opts(12),q=P.plan(s,o),f=sessionFixture(h,{}, {batchSize:16});assert.equal(q.use['exp-candy-m'],20);assert.equal(q.use['exp-candy-s'],0);
  assert.ok(await f.session.start(s,o,q.use));await f.step();assert.equal(h.calls.length,16);
  if(mode==='newKind')h.g.getMon('y').xp+=10;
  else if(mode==='target')Object.assign(h.g.getMon('y'),{level:12,xp:0});
  else h.s.items['rare-candy']++;
  await f.step(10);assert.equal(h.calls.length,16,mode);assert.equal(f.session.state().spent['exp-candy-m'],16);assert.equal(h.requests.filter(r=>r.command==='candyArm').length,1,mode);
  assert.equal(f.session.state().phase,mode==='target'?'done':'stopped',mode);
 }
});
test('批次意图持久化到原生调用之间自然XP变动：清除旧意图后才按原上限重授权；库存竞态/清除失败均不重试',async()=>{
 for(const mode of ['xp','stock','clearFailure']){
  const h=fixture();h.g.xpForNext=()=>1000;h.s.items=stocks({'exp-candy-s':100});h.g.useItem=(uid,key)=>{const before=h.read(),next=P.next(before,key);if(!next)return null;h.calls.push(['candy',uid,key]);Object.assign(h.g.getMon(uid),next);h.s.items[key]--;h.g.save();h.advance(1);return {levels:next.level-before.mon.level};};
  battle(h);const s=h.read(),o=opts(11),memory={};let changed=false;
  const storage={get:async k=>({[k]:structuredClone(memory[k])}),set:async row=>{
    const record=Object.values(row)[0];
    if(mode==='clearFailure'&&changed&&record===null)throw Error('无法核实清除意图');
    Object.assign(memory,structuredClone(row));
    if(record&&h.calls.length===16&&!changed){changed=true;if(mode==='stock')h.s.items['rare-candy']++;else h.g.getMon('y').xp+=20;}
  }};
  const f=sessionFixture(h,memory,{batchSize:16,storage});
  assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step();assert.equal(h.calls.length,16);await f.step();
  assert.equal(h.calls.length,16);assert.equal(h.requests.filter(r=>r.command==='candyArm').length,1);
  if(mode==='xp'){assert.equal(f.session.state().phase,'waiting');assert.equal(Object.values(memory)[0],null);await f.step(12);assert.equal(h.calls.length,97);assert.equal(f.session.state().phase,'done');assert.equal(h.requests.filter(r=>r.command==='candyArm').length,2);}
  else{await f.step(10);assert.equal(h.calls.length,16);assert.equal(f.session.state().phase,'stopped');assert.equal(h.requests.filter(r=>r.command==='candyArm').length,1);assert.equal(!!f.session.state().blocked,mode==='clearFailure');}
 }
});

function maxRecipeFixture(delay=0,rosterSize=1,build='9cd34683c1',renamed=false){
 const h=fixture(build,renamed),m=h.g.getMon('y');Object.assign(m,{id:4,level:55,xp:0,rank:5});
 h.s.mons=[m,...Array.from({length:rosterSize-1},(_,i)=>({uid:'max-recipe-filler-'+i,id:4,level:100,rank:5,xp:0,shiny:true}))];h.s.team=['y'];
 h.g.capFor=()=>100;h.g.expCandyXp=k=>({'exp-candy-big':2000,'exp-candy-xl':500,'exp-candy-m':100,'exp-candy-s':80})[k];h.s.items=stocks({'exp-candy-s':19,'rare-candy':30});
 const g=h.g;g.useItem=(uid,key)=>{
  const live=g.getMon(uid);if(!live||h.s.items[key]<=0||live.level>=100)return null;
  h.calls.push(['candy',uid,key]);const from=live.level;
  if(key==='rare-candy'){live.level++;live.xp=0;}else{live.xp+=g.expCandyXp(key);while(live.level<100&&live.xp>=g.xpForNext(live.level,live)){live.xp-=g.xpForNext(live.level,live);live.level++;}}
  if(live.level===100)live.xp=0;h.s.items[key]--;if(delay)h.advance(delay);g.save();
  return {levels:live.level-from};
 };
 // 测试夹具实际初页是培育屋；独立记录页眉刷新，完整原生保存计数不变。
 let headers=0;h.namespace.App.refreshHeader=()=>headers++;return {...h,headers:()=>headers};
}
test('Max式混合配方：当前版49颗（19经验+30神奇）按实际耗时让出主线程，每批预检与提交各一次',async()=>{
 const h=maxRecipeFixture(2,1376),s=h.read(),o=opts(100),q=P.plan(s,o),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});
 assert.equal(q.use['exp-candy-s'],19);assert.equal(q.use['rare-candy'],30);assert.ok(await f.session.start(s,o,q.use));await f.step(4);
 assert.equal(h.calls.length,49);assert.equal(h.requests.filter(r=>r.command==='candyAct').length,4);assert.equal(f.session.state().phase,'done');
 assert.equal(h.g.getMon('y').level,100);assert.deepEqual(f.session.state().spent,q.use);assert.ok(h.calls.every(c=>c[1]==='y'));assert.equal(Object.values(f.memory)[0],null);assert.equal(h.saveControl.saves(),8);assert.equal(h.saveControl.refreshes(),0);assert.equal(h.headers(),4);assert.equal(h.saveControl.held(),false);
});
test('Max式整配方32ms耗时预算: 正常有界让出，下一批继续，只记录真实混合前缀',async()=>{
 const h=maxRecipeFixture(5),s=h.read(),o=opts(100),q=P.plan(s,o),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});assert.ok(await f.session.start(s,o,q.use));
 await f.step();assert.equal(h.calls.length,7);assert.equal(f.session.state().phase,'running');assert.equal(f.session.state().spent['exp-candy-s'],7);assert.equal(f.session.state().spent['rare-candy'],0);
 await f.step(6);assert.equal(f.session.state().phase,'done');assert.equal(h.calls.length,49);assert.deepEqual(f.session.state().spent,q.use);assert.equal(h.requests.filter(r=>r.command==='candyAct').length,7);
});
test('Max混合配方中途不明、库存变动、进化及原生保存失败均停止，前缀证据与原意图保留',async()=>{
 for(const mode of ['unknown','stock','evolve','saveFailed','away']){
  const h=maxRecipeFixture(),s=h.read(),o=opts(100),q=P.plan(s,o),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16}),native=h.g.useItem;let i=0;
  h.g.useItem=(...args)=>{i++;if(i===22&&mode==='unknown'){h.calls.push(['unknown',...args]);return null;}const r=native(...args);if(i===22&&mode==='stock')h.s.items['exp-candy-m']++;if(i===22&&mode==='evolve')r.evolve={uid:'y',to:6};if(i===22&&mode==='saveFailed')h.g.saveFailed=true;if(i===22&&mode==='away')h.s.pension.mons.push({mon:h.g.getMon('y')});return r;};
  assert.ok(await f.session.start(s,o,q.use));await f.step(10);assert.equal(h.calls.length,22,mode);assert.equal(f.session.state().spent['exp-candy-s'],19);
  assert.equal(f.session.state().spent['rare-candy'],mode==='evolve'?3:2);assert.equal(f.session.state().phase,mode==='evolve'?'paused':'stopped');
  if(mode==='evolve')assert.equal(Object.values(f.memory)[0],null);else{assert.ok(f.session.state().blocked);assert.deepEqual(Object.values(f.memory)[0].recipe,q.use);}
 }
});
test('Max整配方只接受原授权连续前缀，不允许换UID、改规格或多拿糖',()=>{
 const h=maxRecipeFixture(),s=h.read(),o=opts(100),q=P.plan(s,o),arm=()=>h.bridge.candyArm({scope:h.scope,uid:'y',snapshot:s,options:o,use:q.use,wholeRecipe:true});
 for(const modify of [x=>({...x,uid:'other'}),x=>({...x,recipe:{...x.recipe,'rare-candy':31}}),x=>({...x,recipe:stocks({'rare-candy':9})})]){
  const g=arm();assert.equal(g.maxRecipe,P.RECIPE_LIMIT);const r=h.bridge.candyAct(modify({scope:h.scope,uid:'y',recipe:q.use,before:s}),g.grant);assert.equal(r.called,false);assert.equal(h.calls.length,0);
 }
});
test('真实内容入口：可信点击一次即喂完55→100的19经验+30神奇，不等待下一轮UI定时器',async()=>{
 const n=maxRecipeFixture(0,1376);battle(n);const f=await uiFixture(n),{el}=f;f.pick('y');
 assert.equal(el('candy-target').value,'100');assert.equal(el('candy-start').disabled,false);
 el('candy-start').onpointerdown({button:0,isTrusted:true});await el('candy-start').onclick({isTrusted:true});
 assert.equal(n.g.getMon('y').level,100);assert.equal(n.calls.length,49);assert.equal(n.requests.filter(r=>r.command==='candyAct').length,1);
 assert.equal(n.s.adv.battle.kind,'wild');assert.match(el('candy-receipt').innerHTML,/经验糖 19 颗.*神奇糖果 30 颗/);
 assert.match(el('candy-member').innerHTML,/Lv.100 \/ 100/);assert.equal(el('candy-stock-summary').textContent,'经验糖 0 · 神奇 0');assert.equal(n.saveControl.refreshes(),0);assert.equal(n.headers(),1);assert.equal(n.saveControl.saves(),2);
 el('candy-next-mon').onclick();assert.equal(el('candy-stock-summary').textContent,'经验糖 0 · 神奇 0');assert.match(el('candy-list').innerHTML,/data-uid="y"[^>]* disabled.*Lv.100/);
});

test('已有第三方保存hold时预检no-op，绝不解除他人hold、不喂糖或刷新；替换钩子亦拒绝',async()=>{
 for(const mode of ['held','patched']){
  const h=maxRecipeFixture(),s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});
  assert.ok(await f.session.start(s,o,P.plan(s,o).use));if(mode==='held')h.g.holdSave(true);else h.g.holdSave=()=>{throw Error('第三方钩子');};
  await f.step(10);assert.equal(h.calls.length,0);assert.equal(f.session.state().phase,'stopped');assert.equal(h.saveControl.held(),mode==='held');assert.equal(h.saveControl.saves(),0);assert.equal(h.saveControl.refreshes(),0);assert.equal(Object.values(f.memory)[0],null);
 }
});
test('同一毫秒原生保存不能确证未持有，本次不碰hold且仅在下次安全核实后执行',async()=>{
 const h=maxRecipeFixture(),s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});assert.ok(await f.session.start(s,o,P.plan(s,o).use));
 h.saveControl.setStamp(h.native.Date.now());await f.session.pulse();assert.equal(h.calls.length,0);assert.equal(h.saveControl.saves(),0);assert.equal(h.saveControl.held(),false);assert.equal(Object.values(f.memory)[0],null);
 await f.step(5);assert.equal(h.calls.length,49);assert.equal(h.saveControl.saves(),2);assert.equal(h.saveControl.refreshes(),0);assert.equal(h.headers(),1);assert.equal(f.session.state().phase,'done');
});
test('批量原生useItem抛错、最终原生保存失败都必须finally解除自己的hold，持久待核实记录拒绝重试，不刷新未保存结果',async()=>{
 for(const mode of ['throw','saveFail']){
  const h=maxRecipeFixture(),s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16}),native=h.g.useItem;let i=0;
  h.g.useItem=(...args)=>{assert.equal(h.saveControl.held(),true);if(++i===22&&mode==='throw'){h.calls.push(['unknown',...args]);throw Error('原生动作异常');}return native(...args);};
  if(mode==='saveFail')h.saveControl.failOn(2);
  assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(10);assert.equal(h.calls.length,mode==='throw'?22:49);assert.equal(h.saveControl.held(),false);assert.equal(h.saveControl.saves(),2);assert.equal(h.saveControl.refreshes(),0);
  assert.equal(f.session.state().phase,'stopped');assert.ok(f.session.state().blocked);assert.deepEqual(Object.values(f.memory)[0].recipe,P.plan(s,o).use);
  await f.step(10);assert.equal(h.calls.length,mode==='throw'?22:49);
 }
});
test('预检原生保存失败不获取hold、不消耗糖，原生刷新失败只提示已保存不重复喂糖',async()=>{
 for(const mode of ['preflightFail','refreshFail']){
  const h=maxRecipeFixture(),s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});
  if(mode==='preflightFail')h.saveControl.failOn(1);else h.namespace.App.refreshHeader=()=>{throw Error('界面刷新异常');};
  assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(10);assert.equal(h.saveControl.held(),false);assert.equal(h.saveControl.saves(),mode==='preflightFail'?1:2);assert.equal(h.calls.length,mode==='preflightFail'?0:49);
  assert.equal(f.session.state().phase,mode==='preflightFail'?'stopped':'done');assert.equal(Object.values(f.memory)[0],null);
  if(mode==='refreshFail')assert.ok(f.status.some(s=>s.text.includes('游戏画面暂未刷新')));
 }
});

function factoryPc(kind='candy',screen='adventure',build='9cd34683c1'){
 const h=maxRecipeFixture(0,1,build),m=h.g.getMon('y'),prefix=kind==='candy'?'c:':'t:';
 Object.assign(m,{id:716,level:5,xp:0});h.g.DEX[716]={legendary:true};h.g.expCandyXp=k=>({'exp-candy-big':2000,'exp-candy-xl':500,'exp-candy-m':100,'exp-candy-s':81})[k];
 h.s.items=stocks({'exp-candy-s':114,'rare-candy':3});h.s.mons.push({uid:'t',id:25,rank:5,level:100,xp:0,shiny:false});h.s.team=['t'];h.s.road=['t'];
 h.s[kind]={run:{floor:7,mons:[{uid:prefix+'t',src:'t',id:25,rank:5,level:100,xp:0,shiny:false}]}};
 h.s.adv={...h.s.adv,node:0,nodes:[{type:'trainer',tower:7,...(kind==='candy'?{candy:true}:{})}],tower:{kind,back:1},battle:{kind:'trainer',tower:7,trainer:'训练家',allies:[prefix+'t'],enemies:[{id:25,shiny:false}]}};
 const get=h.g.getMon;h.g.getMon=id=>id.startsWith(prefix)?h.s[kind].run.mons.find(m=>m.uid===id):get(id);
 h.namespace.App.current=screen;let headers=0;h.namespace.App.refreshHeader=()=>{headers++;};return {...h,headers:()=>headers};
}
test('糖果工厂当前战斗中无关电脑哲尔尼亚斯可直接喂114经验+3神奇，活动副本不变，仅刷新头部',async()=>{
 const n=factoryPc(),proof=JSON.stringify([n.s.adv,n.s.candy,n.s.team,n.s.road]),f=await uiFixture(n),{el}=f;f.pick('y');
 assert.equal(n.read().safe,true,n.read().reason);assert.equal(el('candy-target').value,'100');assert.equal(el('candy-start').disabled,false);
 el('candy-start').onpointerdown({button:0,isTrusted:true});await el('candy-start').onclick({isTrusted:true});for(let i=0;i<12&&n.g.getMon('y').level<100;i++)await f.fast();
 assert.equal(n.g.getMon('y').level,100);assert.equal(n.calls.length,117);assert.equal(JSON.stringify([n.s.adv,n.s.candy,n.s.team,n.s.road]),proof);assert.match(el('candy-receipt').innerHTML,/经验糖 114 颗.*神奇糖果 3 颗/);
 assert.equal(n.saveControl.refreshes(),0);assert.ok(n.headers()>0);assert.equal(el('candy-stock-summary').textContent,'经验糖 0 · 神奇 0');
});
test('工厂与对战塔原体可喂，其他浏览屏没有误阻；伪副本/楼层、结算仍保护',async()=>{
 for(const [kind,screen] of [['candy','candy'],['tower','tower'],['candy','team']]){
  const h=factoryPc(kind,screen),s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});
  assert.equal(s.safe,true,kind+' '+screen+':'+s.reason);assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(12);assert.equal(h.g.getMon('y').level,100);assert.equal(h.calls.length,117);assert.ok(h.saveControl.refreshes()>0);
 }
 for(const change of [h=>{h.s.candy.run.mons[0].uid='wrong';},h=>{h.s.adv.battle.allies=['c:ghost'];},h=>{h.s.adv.battle.tower=8;},h=>{h.s.adv.pending={id:25};},h=>{h.s.adv.reward={};},h=>{h.setModal(true);},h=>{h.namespace.Cloud.checking=true;}]){
  const h=factoryPc();change(h);const s=h.read();assert.ok(!s?.safe&&!s?.waitable,JSON.stringify({reason:s?.reason,battle:h.s.adv.battle}));assert.equal(h.calls.length,0);
 }
});
test('方块工厂已结算播放动画时原体可以培养且不重建动画',async()=>{
 const h=maxRecipeFixture();h.s.team=['t'];h.s.road=['t'];h.s.bloc={last:{team:['t']}};
 h.namespace.App.current='bloc';h.namespace.Screens.bloc={playing:()=>true};let headers=0;h.namespace.App.refreshHeader=()=>{headers++;};
 const s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});assert.equal(s.safe,true,s.reason);
 assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(8);assert.equal(h.g.getMon('y').level,100);assert.equal(h.saveControl.refreshes(),0);assert.ok(headers>0);assert.equal(h.namespace.Screens.bloc.playing(),true);
 const n=fixture();n.namespace.App.current='bloc';n.namespace.Screens.bloc={playing:()=>true};n.s.bloc={last:{team:['y']}};n.s.team.push('y');assert.equal(n.read().safe,true);
});
test('已核实原生浏览 candy/bloc/fete/megaRaid/noel 不误阻，未知页面及未知动画保持只读',()=>{
 for(const screen of ['candy','bloc','fete','megaRaid','noel','trade','market','casino','tower','team','pokedex','pension','map','shop','achievements','gems','underground','event','raid','friends','adventure']){
  const h=fixture();h.namespace.App.current=screen;if(screen==='bloc')h.namespace.Screens.bloc={playing:()=>false};assert.equal(h.read().safe,true,screen+':'+h.read().reason);
 }
 for(const screen of ['admin','unknown','bloc']){
  const h=fixture();h.namespace.App.current=screen;assert.equal(h.read().safe,false,screen);
 }
});

test('已核实联赛训练战/精英馆主以及普通活动战允许原体，未知节点和结算仍阻断',async()=>{
 function setup(kind){
  const h=factoryPc(),a=h.s.adv;delete a.tower;delete h.s.candy;
  const gym=kind==='elite',event=kind==='event';a.nodes=[{type:gym?'gym':'trainer',...(event?{event:true}:gym?{leagueElite:1}:{league:true})}];
  a.battle={kind:gym?'gym':'trainer',allies:['t'],enemies:[{id:25,shiny:false}],...(gym?{elite:1}:event?{}:{league:true})};
  if(event)a.event={id:1};else a.league={reg:'kanto',team:['t']};
  return h;
 }
 for(const kind of ['league','elite','event']){
  const h=setup(kind),s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16}),proof=JSON.stringify([h.s.adv,h.s.team,h.s.road]);
  assert.equal(s.safe,true,kind+': '+s.reason);assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(12);assert.equal(h.g.getMon('y').level,100);assert.equal(JSON.stringify([h.s.adv,h.s.team,h.s.road]),proof);
  for(const change of [x=>{x.s.adv.battle.allies=['ghost'];}, x=>{x.s.adv.nodes[0]={type:'wild'};}, x=>{x.s.adv.pending={};}]){
   const n=setup(kind);change(n);assert.equal(n.read().safe,false,kind);assert.deepEqual(n.calls,[]);
  }
 }
});

test('真实养成入口：糖果工厂/对战塔原始队伍成员也是当前战斗副本来源，原体117颗培养不改变副本',async()=>{
 for(const kind of ['candy','tower']){
  const n=factoryPc(kind),prefix=kind==='candy'?'c:':'t:';n.s.team=['y'];n.s.road=['y'];n.s[kind].run.mons=[{uid:prefix+'y',src:'y',id:716,level:5,xp:0,shiny:true}];n.s.adv.battle.allies=[null,prefix+'y'];
  const proof=JSON.stringify([n.s.adv,n.s[kind],n.s.team,n.s.road]),f=await uiFixture(n),{el}=f;f.pick('y');
  assert.equal(n.read().safe,true,n.read().reason);assert.equal(el('candy-start').disabled,false);assert.equal(n.bridge.candyStatus({scope:n.scope,uid:prefix+'y'}),null);
  el('candy-start').onpointerdown({button:0,isTrusted:true});await el('candy-start').onclick({isTrusted:true});for(let i=0;i<12&&n.g.getMon('y').level<100;i++)await f.fast();
  assert.equal(n.g.getMon('y').level,100);assert.equal(n.calls.length,117);assert.equal(JSON.stringify([n.s.adv,n.s[kind],n.s.team,n.s.road]),proof);assert.equal(n.saveControl.refreshes(),0);assert.ok(n.headers()>0);
 }
});

test('已核实原生交易市场赌场浏览页可喂原体，真实弹窗仍阻止，完成仅刷新头部',async()=>{
 for(const screen of ['trade','market','casino']){
  const h=maxRecipeFixture();h.namespace.App.current=screen;let header=0;h.namespace.App.refreshHeader=()=>{header++;};
  h.setModal(true);assert.equal(h.read().safe,false);h.setModal(false);const s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});
  assert.equal(s.safe,true,s.reason);assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(8);assert.equal(h.g.getMon('y').level,100);assert.equal(h.saveControl.refreshes(),0);assert.ok(header>0);
 }
});

test('原生已确定礼物/谜题待选择且无模态：喂糖不跳过选择、不重建页面；未知待确认仍阻断',async()=>{
 for(const type of ['gift','riddle']){
  const h=maxRecipeFixture(),a=h.s.adv,field=type==='gift'?{key:'gift1',items:['poke-ball','great-ball']}:{key:'riddle1'};Object.assign(a,{battle:null,node:0,nodes:[{type,[type]:field}],pending:{type,node:0,[type]:field}});h.namespace.App.current='adventure';let header=0;h.namespace.App.refreshHeader=()=>header++;
  const pending=JSON.stringify(a.pending),s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});assert.equal(s.safe,true,s.reason);assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(8);assert.equal(h.g.getMon('y').level,100);assert.equal(JSON.stringify(a.pending),pending);assert.equal(h.saveControl.refreshes(),0);assert.ok(header>0);
 }
});

test('v0.6.35：新原生保存签名、塔/工厂队伍原体117颗确认并保护副本，第三方持有或替换保存仍拒绝',async()=>{
 for(const build of ['cd5ebdd3b7','60316f0bbb'])for(const kind of ['candy','tower']){
  const n=factoryPc(kind,'adventure',build),prefix=kind==='candy'?'c:':'t:';n.s.team=['y'];n.s.road=['y'];n.s[kind].run.mons=[{uid:prefix+'y',src:'y',id:716,level:5,xp:0,shiny:true}];n.s.adv.battle.allies=[null,prefix+'y'];
  const proof=JSON.stringify([n.s.adv,n.s[kind],n.s.team,n.s.road]),f=await uiFixture(n),{el}=f;f.pick('y');assert.equal(n.read().build,build);assert.equal(n.read().safe,true,n.read().reason);
  el('candy-start').onpointerdown({button:0,isTrusted:true});await el('candy-start').onclick({isTrusted:true});for(let i=0;i<12&&n.g.getMon('y').level<100;i++)await f.fast();assert.equal(n.g.getMon('y').level,100);assert.equal(n.calls.length,117);assert.equal(JSON.stringify([n.s.adv,n.s[kind],n.s.team,n.s.road]),proof);assert.ok(n.headers()>0);assert.equal(n.saveControl.refreshes(),0);assert.equal(n.saveControl.held(),false);
 }
 for(const build of ['cd5ebdd3b7','60316f0bbb']){const h=maxRecipeFixture(0,1,build),s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});h.g.holdSave(true);assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(8);assert.deepEqual(h.calls,[]);assert.equal(h.saveControl.held(),true);assert.equal(h.saveControl.saves(),0);}
});

test('已核实完整增长能力下，全新局部命名的原生批量钩子可行；其他插件hold仍不能被解除',async()=>{
 for(const build of ['60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417'])for(const preheld of [false,true]){
  const h=maxRecipeFixture(0,1,build,true);if(preheld)h.g.holdSave(true);
  const s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(8);
  if(preheld){assert.equal(h.calls.length,0);assert.equal(h.saveControl.held(),true);assert.equal(h.saveControl.saves(),0);}
  else {assert.equal(h.g.getMon('y').level,100);assert.equal(h.calls.length,49);assert.equal(h.saveControl.saves(),2);assert.equal(h.saveControl.held(),false);assert.equal(h.saveControl.refreshes(),0);assert.equal(h.headers(),1);assert.equal(f.session.state().phase,'done');}
 }
});


test('443 原生提示弹窗出现后仍停止批量培养，原生授权不得越过模态',async()=>{
 const h=maxRecipeFixture(0,1,'443c0fff1a',true),s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});
 assert.equal(s.build,'443c0fff1a');assert.ok(await f.session.start(s,o,P.plan(s,o).use));
 h.setModal(true);await f.step(8);assert.equal(h.calls.length,0);assert.equal(h.saveControl.saves(),0);assert.equal(h.saveControl.held(),false);
});

test('糖果真实原生调用经过跨模块仲裁：交易占锁零消耗，释放后成功；后台断开保留意图不重试',async()=>{
 const h=fixture(),memory={},storage={async get(k){return {[k]:structuredClone(memory[k])};},async set(o){Object.assign(memory,structuredClone(o));}};
 const ports=require('./operation-port-fixture.cjs'),client=require('../operation-client.js').create,runtime=ports.runtime(storage);
 const candy=client(runtime,{module:'candy'}),trade=client(runtime);
 const f=sessionFixture(h,memory,{coordinate:candy}),snapshot=h.read(),o=opts(11),q=P.plan(snapshot,o);
 let release,entered;const ready=new Promise(r=>entered=r),hold=trade.run(h.scope,async()=>{entered();await new Promise(r=>release=r);});
 await ready;assert.ok(await f.session.start(snapshot,o,q.use));await f.step(3);assert.equal(h.calls.length,0);assert.equal(Object.keys(memory).length,0);
 release();await hold;await new Promise(setImmediate);await f.step(30);assert.equal(f.session.state().phase,'done');assert.equal(h.g.getMon('y').level,11);
 const h2=fixture(),mem2={},store2={async get(k){return {[k]:structuredClone(mem2[k])};},async set(o){Object.assign(mem2,structuredClone(o));if(Object.values(o).some(Boolean))void c2.cancel();}};
 const c2=client(ports.runtime(store2),{module:'candy'}),f2=sessionFixture(h2,mem2,{coordinate:c2}),s2=h2.read(),q2=P.plan(s2,o);
 assert.ok(await f2.session.start(s2,o,q2.use));await f2.step(2);assert.equal(h2.calls.length,0);assert.ok(f2.session.state().blocked);assert.ok(Object.values(mem2).some(Boolean));
 await f2.step(5);assert.equal(h2.calls.length,0);
});


test('召回后待领奖的地下通道空槽、借用队员或外出副本不清空糖果名单；仍精确核对自有UID',()=>{
 const h=fixture();h.s.under={slots:[null,{}, {start:1,end:2,recalled:3}, {start:1,recalled:3,mons:null}, {mons:['old', {uid:'f:away'}]}]};
 h.s.mons.push({uid:'f:guest',id:4,level:10,xp:0,rank:0,lent:true});h.s.team.push('f:guest');
 h.s.pension.mons.push({mon:{uid:'f:resident'}});
 const r=h.bridge.candyInventory({scope:h.scope,offset:0,limit:100});assert.equal(r.complete,true,r.reason);assert.ok(r.rows.some(m=>m.uid==='y'));
 assert.ok(!r.rows.some(m=>m.uid.startsWith('f:')));assert.equal(h.bridge.candyStatus({scope:h.scope,uid:'f:guest'}),null);assert.equal(h.calls.length,0);
 h.s.team=h.s.team.filter(u=>u!=='f:guest');const s=h.read();assert.ok(s?.safe);const {snapshot,grant}=h.authorize();assert.equal(grant.ok,true);
 h.s.under.slots.push({mons:['y']});assert.equal(h.read(),null);assert.equal(h.bridge.candyAct({scope:h.scope,uid:'y',key:'exp-candy-m',before:snapshot},grant.grant).called,false);assert.equal(h.calls.length,0);
 h.s.under.slots.pop();h.s.under.slots.push({mons:{uid:'unknown'}});const invalid=h.bridge.candyInventory({scope:h.scope,offset:0,limit:100});assert.equal(invalid.complete,false);assert.match(invalid.reason,/地下通道成员列表/);assert.equal(h.read(),null);
});

test('真实糖果培养界面：等待领奖的地下通道记录不使名单清零，点击精灵可正常预览',async()=>{
 const {boot}=require('./hud-selection-fixture.cjs'),native=fixture(),memory={},storage={get:async k=>({[k]:structuredClone(memory[k])}),set:async row=>Object.assign(memory,structuredClone(row))};
 native.s.under={slots:[{start:1,end:2,recalled:3},{mons:[]}]};
 const h=boot({clock:true,storage,setup(ctx){for(const method of ['liveScope','candyInventory','candyStatus','candyArm','candyAct','candyDisarm'])ctx.PCG_NATIVE_NAVIGATION[method]=native.bridge[method];}});
 native.advance(h.ctx.Date.now()-native.native.Date.now());const el=k=>h.elements.get('pc-'+k),step=async()=>{h.advance(700);native.advance(700);h.tick();await new Promise(r=>setImmediate(r));};
 el('auto-track').onchange({target:{checked:false}});await step();el('launcher').onclick();el('tab-growth').onclick();el('growth-candy').onclick();await step();await step();
 assert.match(el('candy-list').innerHTML,/data-uid="y"/);assert.equal(el('candy-page-wrap').hidden,true);assert.doesNotMatch(el('candy-status').textContent,/名单待核实|成员记录暂不可核实/);
 el('candy-list').onclick({target:{closest:()=>({dataset:{uid:'y'}})}});assert.equal(el('candy-detail').hidden,false);assert.match(el('candy-budget').innerHTML,/Lv\.10/);assert.equal(native.calls.length,0);
});

test('糖果保留设置短暂读取失败后恢复原值，核实完成前不扣糖',async()=>{
 const native=fixture(),key='pcg.candy.settings.v1:'+encodeURIComponent(native.scope);
 let unavailable=true,reads=0;
 const reserve={...stocks(),'rare-candy':3},f=await uiFixture(native,{[key]:{policy:'saveRare',rareValue:4000000,reserve}},k=>{if(k===key){reads++;if(unavailable)throw Error('暂时不可用');}});
 f.pick('y');assert.equal(f.el('candy-start').disabled,true);assert.equal(native.calls.length,0);
 unavailable=false;for(let i=0;i<5;i++)await f.step(600);
 assert.ok(reads>=2);assert.equal(String(f.el('candy-reserve-rare-candy').value),'3');assert.equal(native.calls.length,0);
});

test('逐颗喂糖：本地保存失败只保留已落盘前缀，待核实意图阻止刷新后重试',async()=>{
 const h=fixture(),s=h.read(),o=opts(11),f=sessionFixture(h,{}, {batchSize:16});
 h.saveControl.failOn(2);assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(10);
 assert.equal(h.calls.length,2);assert.equal(f.session.state().spent['exp-candy-s'],1);assert.ok(f.session.state().blocked);
 const again=sessionFixture(h,f.memory,{batchSize:16});assert.ok(await again.session.review(h.scope));await again.step(10);assert.equal(h.calls.length,2);
});
test('逐颗喂糖：当前毫秒与已保存戳相同只返回未调用等待，下一轮保留原授权且正常完成',async()=>{
 const h=fixture(),s=h.read(),o=opts(11);let first=true,waited=false;
 const f=sessionFixture(h,{}, {batchSize:16,act:(intent,id)=>{
  if(first){first=false;h.saveControl.setStamp(h.native.Date.now());const r=h.bridge.candyAct(intent,id);
   assert.equal(r.called,false);assert.equal(r.retryable,true);waited=true;return r;}
  return h.bridge.candyAct(intent,id);
 }});
 assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step();assert.equal(waited,true);assert.equal(h.calls.length,0);
 await f.step(10);assert.equal(h.calls.length,9);assert.equal(f.session.state().phase,'done');assert.equal(h.requests.filter(r=>r.command==='candyArm').length,1);
});

test('保持当前页：已核实整批 useItem 按原 UID 核销；不重绘队伍、页眉，不碰商店',async()=>{
 for(const page of ['team','market']){
  const h=maxRecipeFixture();h.native.PCG_PAGE_POLICY={strict:()=>true};h.namespace.App.current=page;
  let headers=0,jumps=0;h.namespace.App.refreshHeader=()=>headers++;h.namespace.App.show=()=>jumps++;
  const s=h.read(),o=opts(100),q=P.plan(s,o),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});assert.ok(await f.session.start(s,o,q.use));await f.step(8);
  assert.equal(f.session.state().phase,'done');assert.equal(h.calls.length,49);assert.equal(h.saveControl.saves(),2);assert.equal(h.saveControl.refreshes(),0);assert.equal(headers,0);assert.equal(jumps,0);assert.equal(h.namespace.App.current,page);
 }
});

test('糖果名单先检索、再库存；目标与用糖策略、用量、确认在同一决策区，明细仍可展开',()=>{
 const ctx=require('./helpers.cjs').load(),html=ctx.PCG_CANDY_UI.markup(),at=k=>html.indexOf('id="pc-candy-'+k+'"');
 assert.ok(at('search')<at('ranked')&&at('ranked')<at('inventory-open')&&at('inventory-open')<at('list'));
 assert.ok(at('member')<at('target')&&at('target')<at('policy-open')&&at('policy-open')<at('budget')&&at('budget')<at('start')&&at('start')<at('breakdown'));
 assert.match(html,/id="pc-candy-breakdown"><summary>各规格用量与剩余 · 升阶材料/);
 assert.match(html,/id="pc-candy-settings-view" hidden/);
});

// 双世界外交互夹具：记录每次原生导航/重绘，模拟全屏重绘会清空玩家正在填写的搜索。
test('地图、图鉴和培育屋：有焦点输入的原地整批喂糖不重绘、不切页，完整保存回执',async()=>{
 for(const page of ['map','pokedex','pension']){
  const h=maxRecipeFixture(),trace=[],focus={tagName:'INPUT',type:'search',value:'小火龙',selectionStart:1,selectionEnd:2,selectionDirection:'forward'};
  h.namespace.App.current=page;h.document.activeElement=focus;h.document.hasFocus=()=>true;
  h.namespace.App.show=p=>{trace.push(['show',p]);h.namespace.App.current=p;};
  h.namespace.App.refresh=()=>{trace.push(['refresh',page]);focus.value='';h.document.activeElement=null;};
  h.namespace.App.refreshHeader=()=>{trace.push(['header',page]);};
  const s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});
  assert.equal(s.safe,true,s.reason);assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(8);
  assert.equal(f.session.state().phase,'done');assert.equal(h.calls.length,49);assert.equal(h.saveControl.saves(),2);
  assert.deepEqual(trace,[],page);assert.equal(h.document.activeElement,focus);assert.equal(focus.value,'小火龙');assert.equal(focus.selectionStart,1);assert.equal(focus.selectionEnd,2);assert.equal(h.namespace.App.current,page);
 }
});

test('非编辑情形，地图/图鉴/培育屋只刷新页眉，不触碰玩家页面内容',async()=>{
 for(const page of ['map','pokedex','pension']){
  const h=maxRecipeFixture(),trace=[];h.namespace.App.current=page;
  h.namespace.App.show=p=>{trace.push(['show',p]);h.namespace.App.current=p;};h.namespace.App.refresh=()=>trace.push(['refresh',page]);h.namespace.App.refreshHeader=()=>trace.push(['header',page]);
  const s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(8);
  assert.equal(f.session.state().phase,'done');assert.deepEqual(trace,[['header',page]]);assert.equal(h.namespace.App.current,page);
 }
});

test('普通队伍页无编辑时仍保留原生刷新，存档成功后才调用一次',async()=>{
 const h=maxRecipeFixture(),trace=[];h.namespace.App.current='team';
 const refresh=h.namespace.App.refresh;h.namespace.App.refresh=()=>{trace.push('refresh');assert.equal(h.saveControl.saves(),2);refresh();};
 h.namespace.App.show=p=>{trace.push(p);h.namespace.App.current=p;};
 const s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(8);
 assert.equal(f.session.state().phase,'done');assert.deepEqual(trace,['refresh']);assert.equal(h.saveControl.refreshes(),1);assert.equal(h.headers(),0);
});

test('原生喂糖中页面或输入改变，已核实前缀保留，剩余授权撤销而非回落详情',async()=>{
 const h=maxRecipeFixture(),trace=[],focus={tagName:'INPUT',type:'search',value:'原文字',selectionStart:0,selectionEnd:1};h.namespace.App.current='map';h.document.activeElement=focus;
 const use=h.g.useItem;h.g.useItem=(...args)=>{const r=use(...args);h.document.activeElement=null;focus.value='变更';return r;};
 h.namespace.App.show=p=>{trace.push(p);h.namespace.App.current=p;};h.namespace.App.refresh=()=>trace.push('refresh');h.namespace.App.refreshHeader=()=>trace.push('header');
 const s=h.read(),o=opts(100),f=sessionFixture(h,{}, {wholeRecipe:true,batchSize:16});assert.ok(await f.session.start(s,o,P.plan(s,o).use));await f.step(8);
 assert.equal(f.session.state().phase,'paused');assert.equal(h.calls.length,1);assert.equal(P.totalUse(f.session.state().spent),1);assert.equal(h.saveControl.saves(),2);assert.deepEqual(trace,[]);
 await f.step(8);assert.equal(h.calls.length,1);
});

test('冷缓存名单标记旧详情候选，所选 UID 原地能力恢复后无需切页或重选，只确认新完整报价',async()=>{
 const h=fixture(),inventory=h.bridge.candyInventory,status=h.bridge.candyStatus;let ready=false,oldUiCalls=0;
 h.bridge.candyInventory=x=>{const r=inventory(x);if(ready)return r;return {...r,readOnly:true,rows:r.rows.map(m=>({...m,rank:null,cap:null,eligible:false,readOnly:true,nativeUi:true}))};};
 h.bridge.candyStatus=x=>ready?status(x):null;h.bridge.candyUi=()=>{oldUiCalls++;throw Error('已恢复原生直接用糖，不应借详情');};
 const f=await uiFixture(h),{el}=f;f.pick('y');assert.match(el('candy-start').textContent,/等待原生原地培养/);assert.equal(el('candy-start').disabled,true);await el('candy-start').onclick({isTrusted:true});assert.equal(oldUiCalls,0);
 ready=true;await f.step();await f.step();assert.match(el('candy-budget').innerHTML,/Lv.10/);assert.match(el('candy-start').textContent,/确认培养至|确认只升到/);assert.equal(h.calls.length,0);assert.equal(oldUiCalls,0);
 el('candy-target').value='11';el('candy-target').oninput?.();el('candy-target').onchange?.();
 await el('candy-start').onclick({isTrusted:true});for(let i=0;i<15&&h.g.getMon('y').level<11;i++)await f.fast();
 assert.equal(h.g.getMon('y').level,11);assert.equal(oldUiCalls,0);assert.ok(h.calls.length>0);
});
test('冷缓存未选择个体时只探测独立糖果能力，能力恢复后原地重读一次而非Ctrl+F5',async()=>{
 const h=fixture(),inventory=h.bridge.candyInventory,status=h.bridge.candyStatus;let ready=false,reads=0,gates=0;
 h.bridge.candyInventory=x=>{reads++;const r=inventory(x);return ready?r:{...r,readOnly:true,rows:r.rows.map(m=>({...m,rank:null,cap:null,eligible:false,readOnly:true,nativeUi:true}))};};
 h.bridge.candyStatus=x=>{if(x.gateOnly)gates++;return ready?status(x):null;};
 const f=await uiFixture(h),{el}=f;const first=reads;assert.match(el('candy-match-count').textContent,/原生培养候选|库存只读/);
 for(let i=0;i<5;i++)await f.step();assert.equal(reads,first,'只探测轻量gate，未反复扫全名单');assert.ok(gates>0);
 ready=true;for(let i=0;i<5;i++)await f.step();assert.equal(reads,first+1,'原生能力恢复后只重新读取一次');assert.match(el('candy-match-count').textContent,/可培养/);assert.equal(h.calls.length,0);
 f.pick('y');assert.match(el('candy-budget').innerHTML,/Lv.10/);
});
test('玩家确认后自动跨批次让出主线程，单次确认，不等全局定时器、不重复喂',async()=>{
 const n=maxRecipeFixture(5,1376);battle(n);const f=await uiFixture(n),{el}=f;f.pick('y');
 const original=n.g.useItem;n.g.useItem=(...args)=>{f.h.advance(5);return original(...args);};
 let turns=0;f.h.ctx.setTimeout=(fn)=>setImmediate(()=>{turns++;n.advance(1);f.h.advance(1);fn();});
 el('candy-start').onpointerdown({button:0,isTrusted:true});await el('candy-start').onclick({isTrusted:true});
 assert.equal(n.calls.length,49);assert.equal(n.g.getMon('y').level,100);assert.ok(turns>=6);
 assert.equal(n.requests.filter(r=>r.command==='candyAct').length,7);assert.equal(n.saveControl.refreshes(),0);
});
