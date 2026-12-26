'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../nursery-cycle');
const mon=(uid,over={})=>({uid,id:25,level:20,ditto:false,groupKnown:true,singleGroup:null,eligible:true,canAdd:true,breedingEligible:true,familyState:'missing',...over});
const d=mon('d',{id:132,ditto:true,breedingEligible:false}),p=mon('p'),a=mon('a',{familyState:'full'}),b=mon('b'),stranger=mon('stranger');
const seat=(residents,candidates,eggs=[])=>({scope:'A',observedAt:100,online:true,activeTab:true,sourceReady:true,clockSure:true,operationIdle:true,trackingIdle:true,offlineIdle:true,modalIdle:true,userIdle:true,snapshotComplete:true,nativeActionIdle:true,settlementIdle:true,switchSafe:true,pcSpaceKnown:true,pcFree:5,cap:4,eggCap:2,eggs,hatched:2,residents,candidates});
const queue=(...uids)=>uids.map(uid=>({uid,target:80}));
const cfg=(over={})=>({enabled:true,scope:'A',mode:'auto',queue:queue('a','b'),parents:[{uid:'d'},{uid:'p'}],feed:{breeding:{trainingParents:true,targets:[]}},...over});
const full=[{uid:'e1',ready:false},{uid:'e2',ready:false}];
function scenario(t,decision=()=>({kind:'ordinary'})){
 const prior=globalThis.PCG_NURSERY_TARGETS;globalThis.PCG_NURSERY_TARGETS={choose:decision};
 t.after(()=>{if(prior===undefined)delete globalThis.PCG_NURSERY_TARGETS;else globalThis.PCG_NURSERY_TARGETS=prior;});
}
const step=(c,s)=>C.plan(c,s,100);
test('普通蛋：按训练顺序选未达标者，家族已满仍可兼任；连续蛋不重新安排，达标后才换',t=>{
 scenario(t);
 const c=cfg(),initial=seat([], [b,p,d,a]);
 assert.deepEqual([step(c,initial).kind,step(c,initial).uid],['add','a']);
 assert.deepEqual([step(c,seat([a],[p,d,b])).kind,step(c,seat([a],[p,d,b])).uid],['add','d']);
 for(const eggs of [[],[{uid:'e1',ready:false}]]){
   const stable=seat([a,d],[p,b],eggs);assert.equal(step(c,stable).kind,'wait');
   assert.deepEqual(C.roster(c,stable).target.map(x=>x.uid),['d','a']);
 }
 const atGoal=seat([{...a,level:80},d],[p,b]);
 assert.equal(step(c,atGoal).uid,'d');assert.equal(step(c,atGoal).reason,'isolate');
 assert.deepEqual(C.roster(c,atGoal).target.map(x=>x.uid),['d','b']);
});
test('蛋位满时保留在位未达标训练成员，以队列顺序补空位；仅繁育等待，关自动收蛋提示手动',t=>{
 scenario(t);
 const members=['1','2','3','4','5'].map(u=>mon(u)),c=cfg({queue:queue(...members.map(m=>m.uid))});
 const stable=seat(members.slice(1),[members[0],d,p],full);
 assert.deepEqual(C.roster(c,stable).target.map(x=>x.uid),['2','3','4','5']);
 assert.equal(step(c,stable).kind,'wait');assert.match(step(c,stable).reason,/手动收蛋/);
 assert.match(step({...c,mode:'breed'},stable).reason,/手动收蛋/);
 const mixed=seat([members[4],d],[p,...members.slice(0,4)],full);
 assert.deepEqual(C.roster(c,mixed).target.map(x=>x.uid),['5','1','2','3']);
 assert.equal(step(c,mixed).uid,'d');
});
test('兼任授权独立于常规；旧存档不扩权，移除双名单角色不误退或当作两个位置',t=>{
 scenario(t);const s=seat([a],[p,b,d]);
 assert.deepEqual(C.roster(cfg({feed:{}}),s).target.map(x=>x.uid),['d','p']);
 const dual=cfg({parents:[{uid:'d'},{uid:'b'},{uid:'p'}],queue:queue('b')});
 assert.deepEqual(C.roster(dual,seat([], [a,p,b,d])).target.map(x=>x.uid),['d','b']);
 assert.deepEqual(C.roster({...dual,queue:[]},s).target.map(x=>x.uid),[], '未经授权的其他可产蛋居民阻止配对');
 const seated=seat([b,d],[p,a]),kept={...dual,queue:[]};
 assert.equal(step(kept,seated).kind,'wait');assert.deepEqual(C.roster(kept,seated).target.map(x=>x.uid),['d','b']);
 assert.equal(step({...dual,queue:[{uid:'b',target:80,retireOnly:true}],parents:[{uid:'d'},{uid:'p'}]},seated).reason,'retire');
});
test('普通回退仅使用允许常规繁育的候选，跳过百变怪、资格未知、不可入驻和达标者',t=>{
 scenario(t);
 const unavailable=seat([], [d,{...a,level:80},{...b,breedingEligible:null},mon('no',{canAdd:false}),p,stranger]);
 const c=cfg({queue:queue('d','a','b','no')});assert.equal(step(c,unavailable).uid,'p');
 const targetOnly=cfg({queue:[],feed:{breeding:{trainingParents:true,targets:[{id:25,quantity:1,parents:['p'],allowNormal:false}]}}});
 assert.equal(step(targetOnly,unavailable).kind,'wait');
 const explicit={...targetOnly,feed:{breeding:{trainingParents:true,targets:[{id:25,quantity:1,parents:['p'],allowNormal:true}]}}};
 assert.equal(step(explicit,unavailable).uid,'p');
});
test('未知预测不能按普通蛋繁育；仍可独立进行训练、收蛋；仅训练不查预测',t=>{
 let reads=0;scenario(t,()=>{reads++;return {kind:'unknown'};});
 const c=cfg(),s=seat([], [d,p,a,b]);assert.equal(step(c,s).mode,'train');assert.equal(step(c,s).uid,'a');
 assert.match(step({...c,mode:'breed'},s).reason,/待核实/);
 assert.equal(step({...c,collectEggs:true},{...s,eggs:[{uid:'e',ready:true,disposition:'collect'}]}).kind,'collect');
 reads=0;assert.equal(step({...c,mode:'train'},s).uid,'a');assert.equal(reads,0);
});
test('新授权不清名单外成员；临界产蛋、路闪互斥时不添加兼任亲代',t=>{
 scenario(t);
 const c=cfg({queue:[]}),s=seat([stranger],[p,d],full);
 assert.equal(step(c,s).kind,'wait');
 const empty=seat([], [a,d,p]);assert.equal(step(cfg(),{...empty,switchSafe:false}).kind,'wait');
 assert.equal(step(cfg(),{...empty,trackingIdle:false}).kind,'stop');
});
test('多余位置的不可产蛋训练成员不妨碍唯一亲代，不取回来重置培养进度',t=>{
 scenario(t);
 const x=mon('x',{breedingEligible:false}),c=cfg({queue:queue('x','a')});
 assert.equal(step(c,seat([x],[a,d,p])).uid,'a');
 assert.equal(step(c,seat([x,a],[d,p])).uid,'d');
 assert.equal(step(c,seat([x,a,d],[p])).kind,'wait');
});
test('授权到原生完整链路：普通蛋优先训练亲代，孵化器满后只退出百变怪，不新开页、不中断成员培养',async t=>{
 const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),{nurseryHarness}=require('./native-navigation-harness.cjs');
 const E=require('../nursery-executor'),R=require('../nursery-resume'),F=require('../nursery-feed');
 const h=nurseryHarness(),game=h.get(),slot={uid:'target',id:25,level:20},ditto={uid:'ditto',id:132,level:40};
 h.set({...game,mons:[...game.mons,slot,ditto],pension:{...game.pension,eggs:[],mons:[]}});
 const targetPath=path.join(__dirname,'../nursery-targets.js');
 const T=require(targetPath);
 const prior=globalThis.PCG_NURSERY_TARGETS;globalThis.PCG_NURSERY_TARGETS={...T,choose:()=>({kind:'ordinary'})};
 t.after(()=>{globalThis.PCG_NURSERY_TARGETS=prior;});
 vm.runInContext(fs.readFileSync(targetPath,'utf8'),h.native);
 const original=h.native.PCG_NURSERY_TARGETS;
 h.native.PCG_NURSERY_TARGETS={...original,choose:()=>({kind:'ordinary'})};
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../nursery-feed.js'),'utf8'),h.native);
 const feed=F.normalize({breeding:{trainingParents:true,targets:[]}}),q=queue('target'),parents=[{uid:'ditto',manualDitto:true}];
 assert.equal(feed.breeding?.trainingParents,true);
 const snap=h.bridge.nurseryCycle(q.map(x=>x.uid)),memory={};let seq=0,held=false;const statuses=[];
 const journal=R.create({get:async k=>({[k]:structuredClone(memory[k])}),set:async v=>Object.assign(memory,structuredClone(v))},s=>'training-role.'+s,()=>String(++seq));
 const executor=E.create({doc:{addEventListener(){},removeEventListener(){}},journal,read:(...args)=>h.bridge.nurseryCycle(...args),
   guard:own=>({operationIdle:own?held:!held,trackingIdle:true,offlineIdle:true}),lock:()=>{if(held)return false;return held=true;},unlock:()=>{held=false;},
   arm:(...args)=>h.bridge.nurseryArm(...args),disarm:g=>h.bridge.nurseryDisarm(g),clock:()=>h.native.Date.now(),
   addResident:(...args)=>h.bridge.nurseryAdd(...args),returnResident:(...args)=>h.bridge.nurseryReturn(...args),status:x=>statuses.push(x.text)});
 const pulse=async (n=10)=>{for(let i=0;i<n;i++){h.advance(1100);executor.pulse();await new Promise(r=>setImmediate(r));}};
 assert.equal(executor.edit(snap.scope,q,parents,'auto',feed),true);
 const record=await journal.enable(snap.scope,q,false,parents,'auto',feed);assert.equal(executor.enable(snap.scope,false,record),true);
 await pulse();assert.deepEqual(h.calls,[['add','target'],['add','ditto']],statuses.join(';'));
 const raw=h.get();h.set({...raw,pension:{...raw.pension,eggs:[{uid:'e1',laidAt:100,hatchAt:999999},{uid:'e2',laidAt:100,hatchAt:999999}]}});
 await pulse();assert.deepEqual(h.calls,[['add','target'],['add','ditto'],['remove','ditto']],statuses.join(';'));
 assert.deepEqual(h.get().pension.mons.map(r=>r.mon.uid),['target']);
 assert.equal(executor.state().phase,'armed');assert.equal((await journal.read(snap.scope)).pending,null);
});
