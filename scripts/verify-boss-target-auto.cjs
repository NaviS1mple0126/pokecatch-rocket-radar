'use strict';
// 真实原包隔离账号；正常原生战斗投球，不直接调用 tryCapture。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs'),{attach}=require('./historical-bridge-harness.cjs');
const file=process.argv[2],raw=fs.readFileSync(file);
function model(){
 const s=fixture();s.lastTick=Date.parse('2026-12-31T12:00:00Z');s.bossN=0;s.adv.unlocked=100;s.stats={battles:0,throws:0,caught:0};
 s.mons=[248,635,445,461,625,6].map((id,i)=>({id,uid:'hunt'+i,level:100,rank:5,xp:0,shiny:true,reg:'kanto'}));s.team=s.mons.map(x=>x.uid);s.road=s.team.slice();s.eventTeams={'zone:150':s.team.slice()};s.dex={};s.buffs={};return s;
}
const lab=openHistoricalGame(file,model(),{originalBusiness:true,fullModules:true,clockFixture:true});
const init=lab.runJSON(`(()=>{const g=T.Game,s=g.S;T.STORY.REGIONS.forEach(r=>r.open=true);T.Adventure.setChapter(0);s.adv.speed=Math.max(...T.CONFIG.SPEEDS);try{T.App.show('pension')}catch{};const z=T.LegendZones.get(150),copy=JSON.parse(JSON.stringify(s));copy.adv={...copy.adv,zone:{id:150,foe:150,level:z.level},battle:null,event:null,league:null,tower:null};copy.buffs={};const prob=g.sandbox(copy,()=>T.Adventure.catchProb(T.Adventure.catchCtx({id:150,level:z.level,shiny:false})));let K=1;while(![0,1,2,3].every(i=>g.fixedRoll('bosscatch',K,i)<Math.pow(prob,.25)))K++;s.bossN=K-1;g.save();return {K,prob,zone:T.LegendZones.state(z),team:s.eventTeams['zone:150'].slice(),room:g.hasRoom(),dup:g.isDup({id:150,level:z.level,shiny:false},z.region),over:g.overRoom({id:150,level:z.level,shiny:false},z.region),page:T.App.current};})()`);
console.log('INIT',JSON.stringify(init));
const bridge=attach(lab,raw,{holdout:false,modules:['native-legend-depart.js','cloud-account-epoch.js','save-store.js'],probeExpression:"PCG_NATIVE_NAVIGATION.bossPad('bossPadCheck')",ready:r=>r?.verified===true&&r?.target===true});
console.log('PROOF',JSON.stringify(bridge));
const summary=lab.runJSON(`(()=>{
 const old=document.getElementById;let checked=false;document.getElementById=k=>k==='pc-boss-k-auto-target'?{get checked(){return checked;}}:old?.call(document,k)||null;
 const n=PCG_NATIVE_NAVIGATION,v=n.bossState(),g=T.Game,s=g.S,req={scope:v.scope,revision:v.revision,targetK:${init.K},source:{id:150,foe:150,key:'zone:150:150:0'},consent:true};
 const beforeDenials=JSON.stringify([s.eventTeams,s.items,s.teamAway,s.mons,s.bossN,s.stats.throws]);const noCheck=n.bossPad('bossPadTargetArm',req);checked=true;
 const denied=n.bossPad('bossPadTargetArm',{...req,consent:false}),wrong=n.bossPad('bossPadTargetArm',{...req,targetK:req.targetK+1});
 const team=s.eventTeams['zone:150'];delete s.eventTeams['zone:150'];g.save();const noTeam=n.bossPad('bossPadTargetArm',req);s.eventTeams['zone:150']=team;
 const bad=[1,2,3,4,5].find(K=>![0,1,2,3].every(i=>g.fixedRoll('bosscatch',K,i)<Math.pow(${init.prob},.25)));
 s.bossN=bad-1;g.save();const nonHit=n.bossPad('bossPadTargetArm',{...req,targetK:bad});s.bossN=req.targetK-1;g.save();
 const unchanged=beforeDenials===JSON.stringify([s.eventTeams,s.items,s.teamAway,s.mons,s.bossN,s.stats.throws]);const before={zone:s.adv.zone||null,K:s.bossN,throws:s.stats.throws};const start=n.bossPad('bossPadTargetArm',req);
 return {noCheck,denied,wrong,noTeam,nonHit,unchanged,before,start,zone:s.adv.zone,page:T.App.current,team:s.eventTeams['zone:150'],disk:runtime.savedCopy().adv.zone};
})()`);
console.log('ARM',JSON.stringify(summary));
for(const name of ['noCheck','denied','wrong','noTeam','nonHit'])assert.equal(summary[name].phase,'idle',name);assert.equal(summary.unchanged,true,'拒绝路径不得修改既有队伍、资源、个体或K');assert.deepEqual(summary.team,init.team);assert.deepEqual(summary.before,{zone:null,K:init.K-1,throws:0});assert.equal(summary.wrong.phase,'idle');assert.equal(summary.start.phase,'target-armed');assert.equal(summary.page,'pension');assert.equal(summary.disk.id,150);
if(process.argv.includes('--no-poll')){
 const delayed=lab.runJSON(`(()=>{const g=T.Game,s=g.S,n=PCG_NATIVE_NAVIGATION,span=3600000;runtime.clock.raidTime=s.lastTick+span;const sim=T.Adventure.offline(span);let steps=0,liveSteps=0;
  for(;steps<20000&&!sim.done&&!sim.failed&&s.adv.zone;steps++)sim.run(0);
  // 若离线结算在珍稀捕获处结束，继续原生前台步进，检验游戏自身的 zoneDone。
  for(;liveSteps<1000&&s.adv.zone;liveSteps++)T.Adventure.step();
  const beforePoll={K:s.bossN,throws:s.stats.throws,zone:s.adv.zone||null,owned:g.owns(150),nativeState:T.LegendZones.state(T.LegendZones.get(150)),disk:runtime.savedCopy().bossN};
  return {beforePoll,steps,liveSteps,summary:sim.sum,receipt:n.bossPad('bossPadTargetPoll')};})()`);
 console.log('DELAYED_NATIVE_NO_POLL',JSON.stringify(delayed));
 assert.equal(delayed.beforePoll.K,init.K);assert.equal(delayed.beforePoll.throws,1);assert.equal(delayed.beforePoll.owned,true);assert.equal(delayed.beforePoll.nativeState,'done');assert.equal(delayed.beforePoll.zone,null);assert.equal(delayed.beforePoll.disk,init.K);assert.equal(delayed.receipt.phase,'target-caught');process.exit(0);
}
const result=lab.runJSON(`(()=>{const n=PCG_NATIVE_NAVIGATION,g=T.Game,s=g.S,span=3600000;runtime.clock.raidTime=s.lastTick+span;const sim=T.Adventure.offline(span);let r=n.bossPad('bossPadTargetPoll'),step=0;for(;step<20000&&r.phase==='target-armed'&&!sim.done&&!sim.failed;step++){sim.run(0);r=n.bossPad('bossPadTargetPoll');}const disk=runtime.savedCopy();return {r,step,failed:sim.failed,K:s.bossN,diskK:disk.bossN,throws:s.stats.throws,diskThrows:disk.stats.throws,owned:g.owns(150),ownedDisk:disk.mons.some(x=>x.id===150),zone:s.adv.zone||null,diskZone:disk.adv.zone||null,page:T.App.current,again:n.bossPad('bossPadTargetPoll')};})()`);
console.log('BOSS_TARGET_AUTO',JSON.stringify(result));
assert.equal(result.r.phase,'target-caught');assert.equal(result.K,init.K);assert.equal(result.diskK,init.K);assert.equal(result.throws,1);assert.equal(result.diskThrows,1);assert.equal(result.owned,true);assert.equal(result.ownedDisk,true);assert.equal(result.zone,null);assert.equal(result.diskZone,null);assert.equal(result.page,'pension');assert.equal(result.again.phase,'target-caught');
