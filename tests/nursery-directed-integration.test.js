'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {nurseryHarness}=require('./native-navigation-harness.cjs');
const T=require('../nursery-targets'),C=require('../nursery-cycle'),F=require('../nursery-feed'),R=require('../nursery-resume'),E=require('../nursery-executor');
const flush=()=>new Promise(r=>setImmediate(r)),GOAL=14400000;
async function setup({mode='auto',first=40,build='c66a5bfb29',onlyShiny=false,readProof=false}={}){
 const h=nurseryHarness({build,...(readProof?{beforeCapture(native){native.PCG_GAME_COMPAT={bind:()=>cap=>cap==='eggRead'?'native-read-v1':null};}}:['cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417'].includes(build)?{beforeCapture(native){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','nursery-target-prediction.js'),'utf8'),native);
 }}:{})}),g=h.namespace.Game,ns=h.namespace;
 // Fixtures simulate the local game's documented formulas, not any player's save.
 for(const file of ['native-prediction-contract.js','nursery-target-prediction.js','nursery-targets.js','nursery-feed.js','nursery-cycle.js'])
   vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),h.native);
 const mon=(uid,id,shiny=false)=>({uid,id,level:40,shiny,reg:'kanto'}),d=mon('d',132),a=mon('ordinary',2),b=mon('shiny',5,true),t=mon('trainee',7);
 const orig=h.get(),all=()=>[...h.get().mons,...h.get().pension.mons.map(r=>r.mon)];
 h.set({...orig,team:[],mons:[a,b,t,d],items:{'belue-berry':3,'berry-oran':2},pension:{...orig.pension,mons:[],eggs:[],laid:first,bx:0,egg:GOAL-300000,wait:[]}});
 ns.CONFIG={...ns.CONFIG,SOLO:true,PENSION:{...ns.CONFIG.PENSION,LAYS:{2:1,5:4},...(readProof||['9cd34683c1','cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417'].includes(build)?{SHINY_LOCK:[490]}:{}),ONE_ONLY:[],OFFLINE_MS:28800000,SHINY_BERRY:'belue-berry',SHINY_BERRY_MAX:4,SHINY_BERRY_MULT:2,BERRIES:Object.fromEntries(F.keys.map(k=>[k,{minutes:F.durations[k]/60000}]))}};
 ns.FORMS={...ns.FORMS,LIST:[],eggOf:()=>null,regionOf:()=>null,hatchForm:x=>x};
 ns.Cloud={...ns.Cloud,eggServer:false};ns.SPECIALS={noShiny:()=>false};
 const eggId=m=>ns.CONFIG.PENSION.LAYS[m.id]??m.id,head=id=>({2:1,3:1,5:4,6:4})[id]??id;
 Object.assign(g,{pensionTick:()=>{throw Error('read only fixture');},hatchEgg:()=>{throw Error('read only fixture');},DEX:Object.fromEntries([1,2,3,4,5,6,7,132].map(id=>[id,{}])),regOf:m=>m.reg,groupOf:()=> 'all',homeKey:x=>x,famHead:head,famRoot:head,
 famPlaces:id=>head(id)===1?[1,2,3]:head(id)===4?[4,5,6]:[id],
 famPool:(home,shiny)=>all().filter(m=>m.shiny===shiny),
 famFree:(id,pool)=>Math.max(0,4-pool.filter(m=>head(m.id)===head(id)).length),
 unplaced:(id,pool)=>Math.max(0,pool.length-4),isDup:(m,home)=>g.famFree(m.id,g.famPool(home,true))===0,
 fixedRoll:(kind,serial,i)=>i===0?(serial===40?.001:serial===41?.08:.9):0,
 eggRate:e=>(e.sp===2?1/16:1/512)*(e.bx?2:1),
 pensionDitto:()=>h.get().pension.mons.find(r=>r.mon.id===132)?.mon,
 pensionLayers:()=>h.get().pension.mons.filter(r=>g.canLay(r.mon)),pensionEggGoal:()=>GOAL,
 itemCount:k=>h.get().items[k]??0,myrteWaiting:()=>h.get().pension.bx,save:()=>h.calls.push(['save'])});
 g.feedDittoBerry=()=>{const live=h.get();h.calls.push(['feed','belue-berry']);h.set({...live,items:{...live.items,'belue-berry':live.items['belue-berry']-1},pension:{...live.pension,bx:live.pension.bx+1}});return true;};
 let nextMismatch=false;
 g.usePensionBerry=k=>{
   const s=h.get(),p=s.pension,remaining=GOAL-p.egg-(g.time()-p.tick),gained=Math.min(F.durations[k],remaining),creates=gained===remaining;
   h.calls.push(['feed',k]);let eggs=[],bx=p.bx;
   if(creates){const parent=g.pensionLayers()[0].mon,egg={uid:'egg'+p.laid,id:eggId(parent),reg:parent.reg,k:p.laid,pa:{uid:parent.uid},...(parent.shiny?{sp:2}:{}),...(bx?{bx:1}:{}),laidAt:g.time(),hatchAt:g.time()+GOAL};
      if(nextMismatch)egg.so=0;eggs=[egg];bx=Math.max(0,bx-1);}
   h.set({...s,items:{...s.items,[k]:s.items[k]-1},pension:{...p,tick:g.time(),egg:creates?0:p.egg+(g.time()-p.tick)+gained,laid:p.laid+eggs.length,bx,eggs:[...p.eggs,...eggs]}});
   return {key:k,gained,eggs,ditto:true,full:h.get().pension.eggs.length>=2};
 };
 const feed=F.normalize({enabled:true,fruits:{'berry-oran':0},fullOnly:true,shinyPolicy:'smart',shinyReserve:1,breeding:{trainingParents:!onlyShiny,targets:[...(!onlyShiny?[{id:1,quantity:1,parents:['ordinary'],allowNormal:false}]:[]),{id:4,quantity:1,parents:['shiny'],allowNormal:false}]}});
 const ids=['trainee','d','ordinary','shiny'],parents=[{uid:'d',manualDitto:true},...(!onlyShiny?[{uid:'ordinary'}]:[]),{uid:'shiny'}],queue=[{uid:'trainee',target:80}],scope=h.bridge.nurseryCycle(ids).scope;
 const memory={},storage={get:async k=>({[k]:structuredClone(memory[k])}),set:async v=>Object.assign(memory,structuredClone(v))},ledger=T.createLedger(storage,s=>'targets.'+s);
 let seq=0,held=false;const statuses=[],journal=R.create(storage,s=>'auth.'+s,()=>String(++seq));
 const read=(uids=ids,collect=false,feeding=true)=>{
   const s=JSON.parse(JSON.stringify(h.bridge.nurseryCycle(uids,collect,feeding,{preview:true,watchUids:ledger.watch(scope)})));
   if(s?.breeding)s.breeding.progress=ledger.observe(scope,feed.breeding,s.breeding);
   return s;
 };
 const executor=E.create({doc:{addEventListener(){},removeEventListener(){}},read,journal,guard:own=>({operationIdle:own?held:!held,trackingIdle:true,offlineIdle:true}),lock:()=>{if(held)return false;return held=true;},unlock:()=>{held=false;},clock:()=>h.native.Date.now(),
   arm:(...args)=>h.bridge.nurseryArm(...args),disarm:g=>h.bridge.nurseryDisarm(g),addResident:(...args)=>h.bridge.nurseryAdd(...args),returnResident:(...args)=>h.bridge.nurseryReturn(...args),feedAction:(...args)=>h.bridge.nurseryFeed(...args),status:s=>statuses.push(s.text)});
 const pulse=async(n=16)=>{for(let i=0;i<n;i++){h.advance(1100);executor.pulse();await flush();}};
 const cfg={enabled:true,scope,queue,parents,mode,feed};
 const plan=()=>{const s=read();return C.plan(cfg,{...s,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true},s.observedAt);};
 const ready=async()=>{for(let i=0;i<4;i++){read();await flush();}};
 const enable=async()=>{await ready();assert.equal(executor.edit(scope,queue,parents,mode,feed),true);const permit=await journal.enable(scope,queue,false,parents,mode,feed);assert.equal(executor.enable(scope,false,permit),true);};
 const near=()=>{const s=h.get();h.set({...s,pension:{...s.pension,egg:GOAL-300000,tick:g.time()}});};
 return {h,g,ns,feed,scope,ledger,memory,executor,journal,read,pulse,plan,ready,enable,cfg,statuses,near,mismatch:()=>{nextMismatch=true;}};
}
test('真实预测→授权链路：自然闪目标先排，再用一次靛莓果和催蛋果，满蛋回训练，实际取得只计一次',async()=>{
 const a=await setup();await a.enable();let s=a.read();
 assert.equal(s.breeding.known,true);assert.deepEqual(s.breeding.opportunities.filter(o=>['ordinary','shiny'].includes(o.uid)).map(o=>o.classification),['natural','natural']);
 await a.pulse(15);
 assert.equal(a.h.get().pension.eggs.length,1,a.statuses.join(';'));assert.equal(a.h.get().pension.eggs[0].pa.uid,'ordinary');assert.equal(a.h.get().items['belue-berry'],3);
 a.near();await a.pulse(30);
 assert.deepEqual(a.h.get().pension.eggs.map(e=>[e.id,e.pa.uid,e.bx??0]),[[1,'ordinary',0],[4,'shiny',1]],a.statuses.join(';'));
 assert.deepEqual(a.h.calls.filter(c=>c[0]==='feed'),[['feed','berry-oran'],['feed','belue-berry'],['feed','berry-oran']]);
 await a.pulse(15);assert.deepEqual(a.h.get().pension.mons.map(r=>r.mon.uid),['trainee'],a.statuses.join(';'));
 assert.equal(a.executor.state().phase,'armed');assert.equal((await a.journal.read(a.scope)).pending,null);
 await a.ready();s=a.read();assert.deepEqual(s.breeding.progress.map(p=>[p.obtained,p.reserved]),[[0,1],[0,1]]);
 // Simulated native/manual hatch: require actual matching UID on subsequent reads.
 const live=a.h.get(),e=live.pension.eggs[0];a.h.set({...live,mons:[...live.mons,{uid:e.uid,id:e.id,shiny:true,reg:e.reg,level:5}],stats:{...live.stats,hatched:live.stats.hatched+1},pension:{...live.pension,eggs:live.pension.eggs.slice(1)}});
 await a.ready();assert.deepEqual(a.read().breeding.progress.map(p=>[p.obtained,p.reserved]),[[1,0],[0,1]]);
 await a.ready();assert.equal(a.read().breeding.progress[0].obtained,1);
});
test('跨蛋序变更拒绝旧计划；服务端未知判定与实际预测失配均不消耗靛莓果',async()=>{
 const a=await setup({first:41});await a.ready();const arm=a.h.bridge.nurseryArm(a.scope,a.cfg.queue,false,a.cfg.parents,a.cfg.mode,a.feed);
 const intent=a.plan();assert.equal(intent.uid,'shiny');assert.equal(intent.eggIndex,41);
 const live=a.h.get();a.h.set({...live,pension:{...live.pension,laid:42}});
 assert.equal(a.h.bridge.nurseryAdd(intent,arm.grant).called,false);assert.deepEqual(a.h.calls,[]);
 a.ns.Cloud.eggServer=true;await a.enable();await a.pulse();assert.equal(a.h.get().items['belue-berry'],3);assert.ok(a.h.calls.every(c=>c[0]!=='feed'));
 const b=await setup({first:41});b.mismatch();await b.enable();await b.pulse(26);await b.ready();
 const s=b.read();assert.equal(s.breeding.progress.find(p=>p.id===4).mismatch,true,b.statuses.join(';'));
 const count=b.h.calls.filter(c=>c[0]==='feed').length;
 await b.pulse(16);assert.equal(b.h.calls.filter(c=>c[0]==='feed').length,count);
});
test('旧靛莓果计划不能在人工更换实际亲代后消费：当前有效亲代由原生重新判定',async()=>{
 const a=await setup({first:41});const live=a.h.get(),m=live.mons.find(x=>x.uid==='shiny'),d=live.mons.find(x=>x.uid==='d'),other=live.mons.find(x=>x.uid==='ordinary');
 a.h.set({...live,mons:live.mons.filter(x=>x.uid!==m.uid&&x.uid!==d.uid),pension:{...live.pension,mons:[{mon:d,candy:0},{mon:m,candy:0}]}});
 await a.ready();const grant=a.h.bridge.nurseryArm(a.scope,a.cfg.queue,false,a.cfg.parents,a.cfg.mode,a.feed),intent=a.plan();
 assert.equal(intent.kind,'feed');assert.equal(intent.berry,'belue-berry');assert.equal(a.read().breeding.actualParentUid,m.uid);
 const now=a.h.get();a.h.set({...now,mons:[...now.mons.filter(x=>x.uid!==other.uid),m],pension:{...now.pension,mons:[{mon:d,candy:0},{mon:other,candy:0}]}});
 const reply=a.h.bridge.nurseryFeed(intent,grant.grant);
 assert.equal(reply.called,false);assert.equal(a.h.get().items['belue-berry'],3);assert.deepEqual(a.h.calls,[]);
});

test('未来预测专用原生桥仅展示、响应绑定账号，最多12枚，不更改任何实际游戏数据',async()=>{
 const a=await setup({first:40}),before=JSON.stringify(a.h.get());const ids=['ordinary','shiny'];
 const r=a.h.bridge.nurseryFuture(ids,12);assert.equal(r.scope,a.scope);assert.equal(r.known,true);assert.equal(r.rows.length,12);
 assert.equal(r.rows[0].eggIndex,40);assert.equal(r.rows[1].eggIndex,41);assert.equal(r.rows[1].opportunities.find(x=>x.uid==='shiny').classification,'berry-only');
 assert.equal(a.h.bridge.nurseryFuture(ids,13).known,false);assert.equal(JSON.stringify(a.h.get()),before);assert.deepEqual(a.h.calls,[]);
 a.h.namespace.Clock.sure=false;assert.equal(a.h.bridge.nurseryFuture(ids,12).known,true);
 assert.equal(a.h.bridge.nurseryCycle(ids).sourceReady,false);assert.deepEqual(a.h.calls,[]);
 a.h.namespace.Cloud.checking=true;assert.equal(a.h.bridge.nurseryFuture(ids).known,false);a.h.namespace.Cloud.checking=false;
 a.h.lost(true);assert.equal(a.h.bridge.nurseryFuture(ids).known,false);
});

test('线上新版：从培育屋入口按实际亲代预览，当前/后续预测不消费果子',async()=>{
 const a=await setup({build:'9cd34683c1',first:41});await a.ready();
 const view=a.read().breeding;assert.equal(view.known,true);
 assert.ok(view.opportunities.some(x=>x.deterministic));assert.deepEqual(a.h.calls,[]);
});

test('未开启训练兼任及普通自由繁育时，确认未来闪蛋可经原生授权逐枚推进，普通蛋不耗靛莓果',async()=>{
 const a=await setup({first:42,onlyShiny:true});a.g.fixedRoll=(kind,serial,i)=>i===0?(serial===48?.01:.9):0;
 await a.enable();const s=a.read(),future=s.breeding.bridges.find(x=>x.uid==='shiny');
 assert.equal(future?.natural,6);assert.ok(s.breeding.progress[0].actualAvailable>0);
 const intent=a.plan();assert.equal(intent.uid,'shiny');assert.equal(intent.mode,'breed');assert.equal(intent.eggIndex,42);
 await a.pulse(22);
 assert.equal(a.h.get().pension.eggs.length,1,a.statuses.join(';'));assert.equal(a.h.get().pension.laid,43);
 assert.equal(a.h.get().pension.eggs[0].pa.uid,'shiny');assert.equal(a.h.get().items['belue-berry'],3);
 assert.ok(a.h.calls.some(c=>c[0]==='feed'&&c[1]==='berry-oran'));assert.ok(!a.h.calls.some(c=>c[0]==='feed'&&c[1]==='belue-berry'));
 await a.ready();assert.equal(a.read().breeding.progress[0].reserved,0);assert.equal(a.read().breeding.bridges.find(x=>x.uid==='shiny').natural,5);
});

for(const build of ['cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417'])test('原生构建 '+build+' 已审核培育屋：名单家族余量、即时预测、12 枚未来蛋与实际授权一致',async()=>{
 const a=await setup({build,first:41});await a.ready();
 const before=JSON.stringify(a.h.get()),inventory=a.h.bridge.nurseryInventory({uids:['ordinary','shiny']});
 assert.equal(inventory.complete,true);assert.deepEqual(Array.from(inventory.rows,m=>[m.uid,m.familyRemaining]),[['ordinary',1],['shiny',1]]);
 const r=a.read().breeding;assert.equal(r.known,true);assert.equal(r.opportunities.find(o=>o.uid==='shiny').classification,'berry-only');
 const future=a.h.bridge.nurseryFuture(['ordinary','shiny'],12);assert.equal(future.known,true);assert.equal(future.rows.length,12);
 assert.equal(JSON.stringify(a.h.get()),before);assert.deepEqual(a.h.calls,[]);
 await a.enable();await a.pulse(22);assert.ok(a.h.get().pension.eggs.some(e=>e.id===4));assert.equal(a.h.get().items['belue-berry'],2);
});

test('未知构建只读合同通过：家族列表、未来预测和现有进度显示，但定向繁育不自动喂果/换亲代',async()=>{
 const a=await setup({build:'2468abcde0',readProof:true,mode:'breed',first:41});await a.ready();
 const before=JSON.stringify(a.h.get()),inventory=a.h.bridge.nurseryInventory({uids:['ordinary','shiny']});
 assert.equal(inventory.complete,true);assert.deepEqual(Array.from(inventory.rows,m=>[m.uid,m.familyRemaining]),[['ordinary',1],['shiny',1]]);
 const live=a.read().breeding;assert.equal(live.known,true);assert.equal(live.executionVerified,false);
 assert.equal(a.h.bridge.nurseryFuture(['shiny'],12).known,true);assert.equal(JSON.stringify(a.h.get()),before);
 await a.enable();await a.pulse(8);
 assert.deepEqual(a.h.calls,[]);assert.equal(a.h.get().items['belue-berry'],3);
 assert.equal(a.plan().kind,'wait');assert.match(a.plan().reason,/自动繁育/);
});


test('真实双世界：授权名单首亲代已交换离开，另一目标仍能自动入驻、喂单颗靛莓果；原目标保留',async()=>{
 const a=await setup({first:41}),old=a.h.get();
 a.h.set({...old,mons:old.mons.filter(m=>m.uid!=='ordinary')});
 await a.enable();await a.ready();let s=a.read();
 assert.equal(s.breeding.progress.find(p=>p.id===1).unknown,true);
 assert.equal(s.breeding.progress.find(p=>p.id===4).unknown,false);
 assert.equal(a.plan().uid,'shiny');
 await a.pulse(30);await a.ready();s=a.read();
 assert.ok(a.h.calls.some(c=>c[0]==='feed'&&c[1]==='belue-berry'),a.statuses.join(';'));
 assert.equal(a.h.get().items['belue-berry'],2);
 assert.equal(s.breeding.progress.find(p=>p.id===1).unknown,true);
 assert.equal(s.breeding.progress.find(p=>p.id===4).reserved,1);
 assert.equal(a.executor.state().config.feed.breeding.targets.length,2);
 assert.ok(a.h.calls.every(c=>c[1]!=='ordinary'));
});
