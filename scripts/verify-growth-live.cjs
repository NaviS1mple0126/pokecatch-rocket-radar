// 真实原包 + 隔离合成账号：模拟加载器读取不到缓存，走 HUD 使用的 MAIN 桥；不连接外网或玩家存档。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {openHistoricalGame}=require('./historical-game-harness.cjs'),{attach,settle}=require('./historical-bridge-harness.cjs');
const {fixture}=require('./verify-historical-nursery.cjs'),{localScenario}=require('./verify-history-nature-local.cjs');
const variant=process.argv.includes('--changed-app');
for(const file of process.argv.slice(2).filter(k=>!k.startsWith('--'))){
 const f=fixture();f.travel={to:['unova'],at:f.lastTick};f.adv.unlocked=67;f.mons[1].td=0;f.mons[1].taste=null;f.items['mystery-candy']=2;
 for(const color of ['spicy','dry','sour','sweet','bitter'])f.items['taste-'+color]=40;
 f.tower={bp:200,eggs:[]};
 const lab=openHistoricalGame(file,f,{candySourceFixture:variant?'candy-alpha':null,fullModules:true,originalBusiness:true,clockFixture:true,modules:['nature-planner.js','nature-forecast.js','nature-native.js']});
 assert.equal(lab.runJSON('(()=>{T.Game.save();try{T.App.show("adventure")}catch{}return T.Game.tastesOpen()})()'),true);
 const bytes=fs.readFileSync(file);const bridge=attach(lab,variant?require('./candy-source-fixtures.cjs').fixtureBytes(bytes,'candy-alpha'):bytes,{holdout:false,cacheMode:'miss',modules:['cloud-account-epoch.js'],
  probeExpression:'PCG_NATIVE_NAVIGATION.natureStatus({uid:"bulb",horizon:10})',ready:r=>r?.safe&&r.mon?.eligible&&r.forecast.length===10});
 const normal=lab.runJSON('('+localScenario.toString()+')(false)'),faults=lab.runJSON('('+localScenario.toString()+')(true)');
 const offline=lab.runJSON(`(()=>{navigator.onLine=false;const b=PCG_NATIVE_NAVIGATION,scope=b.liveScope(),r=b.natureStatus({scope,uid:"bulb",horizon:20});
  const list=b.natureInventory({scope,ids:[1],filter:"search"});return {forecast:r.forecast.length,canWrite:r.safe,complete:list.complete};})()`);
 assert.deepEqual(offline,{forecast:20,canWrite:false,complete:true});
 let changedCandy=null;
 if(variant){
  const raw=require('./candy-source-fixtures.cjs').fixtureBytes(bytes,'candy-alpha');
  const gate=settle(lab,raw,{probeExpression:"PCG_NATIVE_EXECUTION_COMPAT.growthLive(T,'candy')||'denied'",ready:r=>r==='denied'});
  changedCandy={reviewNeeded:true,digests:gate.digestCount};
 }
 const revoked=lab.runJSON(`(()=>{navigator.onLine=true;const b=PCG_NATIVE_NAVIGATION,g=T.Game,P=PCG_NATURE_PLANNER,uid="bulb";
  const m=g.getMon(uid),item=P.ITEM.atk;m.taste={h:"def",up:{atk:24},sw:{},n:0};m.td=7;g.S.items[item]=2;g.save();
  const snapshot=b.natureStatus({uid,horizon:10}),cfg={enabled:true,scope:snapshot.scope,uid,target:{up:"atk",dn:"def",td:7,boost:.2},
   allowRainbow:false,allowFlavor:true,maxRainbow:0,maxFlavor:1,reserveRainbow:0,reserveFlavor:0,spentRainbow:0,spentFlavor:0};
  const plan=P.plan(cfg,snapshot,{now:snapshot.observedAt}),a=b.natureArm(cfg),before=JSON.stringify(g.S),original=g.feedTaste;
  if(!snapshot.safe||!a.ok||plan.kind!=="flavor")throw Error("真实撤销测试未获得原始授权");
  let calls=0;g.feedTaste=(...args)=>{calls++;return original(...args);};
  const rejected=b.natureAct(plan.intent,a.grant),status=b.compatStatus().capabilities.find(x=>x.capability==="nature");
  g.feedTaste=original;const restore=b.natureStatus({uid,horizon:10});
  return {called:rejected.called,paused:status.state==="paused",restoredStillDenied:restore.safe===false,unchanged:JSON.stringify(g.S)===before,calls};})()`);
 assert.deepEqual(revoked,{called:false,paused:true,restoredStillDenied:true,unchanged:true,calls:0});
 console.log(JSON.stringify({build:lab.sha.slice(0,10),bridge,normal,faults,offline,changedCandy,revoked}));
}
