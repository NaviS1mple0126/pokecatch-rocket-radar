'use strict';
// 真实原包：独立护士借还、25次自然孵化、石头回执与无权限拒绝。仅合成账号。
const fs=require('node:fs'),assert=require('node:assert/strict'),{attach}=require('./historical-bridge-harness.cjs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const file=process.argv[2],raw=fs.readFileSync(file),now=Date.parse('2026-12-31T01:00:00Z'),m=fixture(),shiny=process.argv.includes('--shiny'),full=process.argv.includes('--full'),locked=process.argv.includes('--locked');
const mon=(id,uid,shine=false)=>({id,uid,level:100,rank:5,shiny:shine,reg:'kanto',xp:0});
m.lastTick=now;m.adv.unlocked=locked?3:1000;m.adv.badges=locked?[]:['Maître'];if(!locked)m.travel={to:['johto','hoenn','sinnoh','unova','kalos'],at:now-86400000};m.items['belue-berry']=4;
m.pension={pts:50000,tick:now,laid:0,bx:0,egg:0,eggGoal:240*60000,mons:[{mon:mon(4,'home'),candy:0},...(full?[{mon:mon(150,'train1'),candy:0},{mon:mon(144,'train2'),candy:0},{mon:mon(145,'train3'),candy:0}]:[]),{mon:mon(132,'ditto',true),sup:1,at:1,candy:0}],eggs:[]};
m.mons.push(mon(531,'nurse',shiny),mon(531,'other',!shiny));
const lab=openHistoricalGame(file,m,{originalBusiness:true,fullModules:true,clockFixture:true});
attach(lab,raw,{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','cloud-account-epoch.js','nursery-strategy-session.js','native-nursery-strategy.js','nursery-targets.js','nursery-feed.js','nursery-cycle.js','nursery-resume.js'],probeExpression:'({v:PCG_NATIVE_NAVIGATION.nurseryCycle(["nurse"]),proof:PCG_NATIVE_NURSERY_STRATEGY.runtimeProof(T)})',ready:x=>x?.v?.guestReady===true&&x.proof===true});
const out=lab.runJSON(`(()=>{
 const g=T.Game,M=T.Mega,N=PCG_NATIVE_NAVIGATION,C=PCG_NURSERY_CYCLE,F=PCG_NURSERY_FEED,scope=N.liveScope(),parents=[{uid:'home'},{uid:'ditto',manualDitto:true}],queue=${JSON.stringify(full?[{uid:'train1',target:100},{uid:'train2',target:100},{uid:'train3',target:100}]:[])},ids=['home','ditto','nurse',...queue.map(x=>x.uid)];
 let feed=F.normalize({nurse:{enabled:true,uid:'nurse',shiny:${shiny}}});
 const cfg={scope,enabled:true,queue,parents,mode:'breed',collectEggs:true,feed};
 try{T.App.show('pokedex')}catch{}
 const read=()=>({...N.nurseryCycle(ids,true,false),operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true}),plan=()=>{const v=read();return {v,i:C.plan(cfg,v,v.observedAt)}},arm=()=>{const a=N.nurseryArm(scope,queue,true,parents,'breed',feed);if(!a.ok)throw Error('授权失败');return a.grant;};let grant=arm(),a=plan();
 if(${locked}){if(a.v.nurse?.opened!==false||a.i.nurseChange)throw Error('未完成卡洛斯却安排护士');return {locked:true,opened:a.v.nurse?.opened,reason:a.i.reason};}
 if(!a.v.nurse?.opened||!a.i.nurseChange?.loan)throw Error('未产生护士原槽 '+JSON.stringify({n:a.v.nurse,layer:a.v.layerUids,i:a.i}));
 const before=g.penGuests().map(x=>x.mon.uid),k=g.S.pension.laid,loan=a.i.nurseChange.loan;
 const fail=N.nurseryAdd({...a.i,kind:loan.home?'parentSwap':'add',uid:'nurse',reason:'nurse-in',replacement:loan.home},grant);if(fail.called!==false)throw Error('未保存授权');
 const saved=p=>{N.nurseryDisarm(grant);feed=F.normalize({...feed,nurse:p});cfg.feed=feed;grant=arm();};
 saved(a.i.nurseChange);a=plan();if(a.i.reason!=='nurse-in')throw Error('未安排护士 '+JSON.stringify(a.i));const r=N.nurseryAdd(a.i,grant),replay=N.nurseryAdd(a.i,grant);if(!r.ok||replay.called!==false)throw Error('原生入驻失败 '+JSON.stringify({r,replay,a:a.i}));
 N.nurseryDisarm(grant);grant=arm();a=plan();if(a.i.nurseChange?.loan.phase!=='borrowed')throw Error('刷新未识别借用');saved(a.i.nurseChange);
 let count=0;
 while(count<25){
  let egg=g.S.pension.eggs[0];if(!egg){runtime.clock.raidTime=g.time()+240*60000;g.pensionTick(runtime.clock.raidTime);g.save();egg=g.S.pension.eggs[0];}
  if(!egg)throw Error('实际产蛋缺失 '+JSON.stringify({p:g.S.pension,layer:g.pensionLayers().map(x=>x.mon.uid)}));
  runtime.clock.raidTime=Math.max(g.time(),egg.hatchAt+1000);g.pensionTick(runtime.clock.raidTime);g.save();a=plan();
  if(a.i.kind!=='collect')throw Error('已授权孵化未执行 '+JSON.stringify({i:a.i,egg:a.v.eggs,n:a.v.nurse}));
  const q=N.nurseryEggAction(a.i,grant);if(!q.ok)throw Error('原生孵化回执失败 '+JSON.stringify(q));
  count++;if(M.nurseCount(${shiny}).n!==count||M.nurseCount(!${shiny}).n!==0)throw Error('原生计数错误 '+JSON.stringify([count,M.nurseCount(${shiny}),M.nurseCount(!${shiny})]));
  if(count<25&&M.found('audinite',${shiny}))throw Error('提前授予');
 }
 if(!M.found('audinite',${shiny})||M.found('audinite',!${shiny}))throw Error('Mega石奖励错误');
 // 无额外孵化：回执若下颗已就绪属于原收蛋权，先取消收蛋授权后只做归还。
 N.nurseryDisarm(grant);cfg.collectEggs=false;const backArm=N.nurseryArm(scope,queue,false,parents,'breed',feed);grant=backArm.grant;
 a=plan();if(a.i.reason!=='nurse-return')throw Error('奖励后没有归还 '+JSON.stringify({i:a.i,n:a.v.nurse,layer:a.v.layerUids,window:a.v.eggWindowMs}));
 const back=a.i.kind==='remove'?N.nurseryReturn(a.i,null,grant):N.nurseryAdd(a.i,grant);if(!back.ok||JSON.stringify(g.penGuests().map(x=>x.mon.uid))!==JSON.stringify(before)||g.itemCount('belue-berry')!==4||T.App.current!=='pokedex')throw Error('归还失败 '+JSON.stringify(back));
 a=plan();if(!a.i.nurseChange||a.i.nurseChange.loan!==undefined)throw Error('归还记录未清理');return {count,shiny:${shiny},native:M.nurseCount(${shiny}),other:M.nurseCount(!${shiny}),stone:M.found('audinite',${shiny}),before,after:g.penGuests().map(x=>x.mon.uid),k,finalK:g.S.pension.laid,fruit:g.itemCount('belue-berry'),page:T.App.current,borrow:r.ok,return:back.ok,denied:fail.called,replay:replay.called};
})()`);
assert.ok(out.locked||out.count===25);console.log(JSON.stringify({sha:lab.sha,out}));
