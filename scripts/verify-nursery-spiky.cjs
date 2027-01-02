'use strict';
// 当前原包真实固定K：普通及异色刺耳，从已授权皮卡丘入驻到产蛋/取回/孵化，隔离合成账号。
const fs=require('node:fs'),assert=require('node:assert/strict'),{attach}=require('./historical-bridge-harness.cjs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const path=process.argv[2],raw=fs.readFileSync(path),now=Date.parse('2026-12-31T07:00:00Z'),model=fixture(),want=process.argv.includes('--shiny'),bridge=process.argv.includes('--bridge'),negative=process.argv.includes('--foreign-shiny'),locked=process.argv.includes('--locked-region');
const mon=(id,uid,shiny)=>({id,uid,level:100,rank:5,reg:'kanto',xp:0,shiny,caughtAt:now-86400000});
model.lastTick=now;if(!locked)model.travel={to:['johto'],at:now-86400000};model.adv.unlocked=100;model.adv.badges=['Maître'];model.items['belue-berry']=4;
model.pension={pts:50000,tick:now,laid:0,bx:0,egg:0,eggGoal:240*60000,eggs:[],mons:[{mon:mon(132,'ditto',true),sup:1,at:1,candy:0}]};
model.mons.push(mon(25,'pikachu',want));
const lab=openHistoricalGame(path,model,{originalBusiness:true,fullModules:true,clockFixture:true});
attach(lab,raw,{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','native-nursery-support-plan.js','native-nursery-auto-exec.js','nursery-targets.js','nursery-feed.js','nursery-cycle.js','nursery-resume.js'],probeExpression:'PCG_NATIVE_NAVIGATION.nurseryCycle(["ditto","pikachu"],true,false,{preview:true})',ready:x=>x?.guestReady===true});
const row=lab.runJSON(`(()=>{
 const g=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_NURSERY_CYCLE,F=PCG_NURSERY_FEED,scope=N.liveScope(),parents=[{uid:'ditto',manualDitto:true},{uid:'pikachu'}],shiny=${want},bridge=${bridge},negative=${negative},locked=${locked};
 const rule=T.CONFIG.PENSION.SPIKY_PICHU;if(!locked&&g.famHead(25)!==172)throw Error('城都尚未原生解锁，禁止预测刺耳');const rate=g.eggRate({id:rule.form,reg:'kanto',...(shiny?{sp:2}:{}),sd:g.supportFor(132,g.supportRank(g.pensionDitto()))});
 const regularRate=g.eggRate({id:172,reg:'kanto',...(shiny?{sp:2}:{}),sd:g.supportFor(132,g.supportRank(g.pensionDitto()))});
 let k=0;while(k<100000&&(g.fixedRoll('egg',k,2)>=rule.rate||(g.fixedRoll('egg',k,0)<rate)!==shiny||(bridge&&(k<1||g.fixedRoll('egg',k-1,2)<rule.rate||(g.fixedRoll('egg',k-1,0)<regularRate)!==negative))))k++;if(k>=100000)throw Error('没有实测特殊蛋K');
 g.S.pension.laid=k-Number(bridge);g.S.pension.tick=g.time();g.S.pension.egg=0;g.save();try{T.App.show('pokedex')}catch{}
 const feed=F.normalize({breeding:{trainingParents:false,targets:[],spiky:{enabled:true,uid:'pikachu',shiny,bridge}}}),cfg={scope,enabled:true,queue:[],parents,mode:'breed',collectEggs:false,feed};
 const grant=N.nurseryArm(scope,[],false,parents,'breed',feed);if(!grant.ok)throw Error('刺耳授权失败 '+JSON.stringify({grant,feed}));
 const read=()=>{const s=N.nurseryCycle(['ditto','pikachu'],true,false,{preview:true});s.breeding.progress=[];return {...s,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true};};
 const plan=()=>{const s=read();return {s,i:C.plan(cfg,s,s.observedAt)}};
 const coldAt=Date.now();let a=plan();const coldMs=Date.now()-coldAt,warmAt=Date.now();for(let i=0;i<5;i++)plan();const warmMs=(Date.now()-warmAt)/5;
 if(locked){if(a.i.kind==='add'||a.s.breeding.spiky.length)throw Error('未解锁地区却允许刺耳');return {locked:true,actualBase:g.famHead(25),reason:a.i.reason,coldMs,warmMs};}
 if(a.i.kind!=='add'||a.i.uid!=='pikachu')throw Error('刺耳亲代没有安排 '+JSON.stringify(a));
 const forecast=a.s.breeding.spiky[0];if(forecast.timeline[shiny?'shiny':'normal']!==k)throw Error('刺耳K预测不符 '+JSON.stringify(forecast));
 const add=N.nurseryAdd(a.i,grant.grant);if(!add.ok)throw Error('原生入驻失败 '+JSON.stringify(add));
 let bridgeEgg=null;
 if(bridge){runtime.clock.raidTime=g.time()+240*60000;g.pensionTick(runtime.clock.raidTime);g.save();bridgeEgg=g.S.pension.eggs[0];if(bridgeEgg?.k!==k-1||bridgeEgg.id!==172||(g.fixedRoll('egg',bridgeEgg.k,0)<g.eggRate(bridgeEgg))!==negative)throw Error('过渡蛋夹具异常 '+JSON.stringify(bridgeEgg));}
 runtime.clock.raidTime=g.time()+240*60000;g.pensionTick(runtime.clock.raidTime);g.save();
 const egg=g.S.pension.eggs.find(x=>x.id===17201),uid=egg?.uid;
 if(egg?.id!==17201||egg.k!==k||egg.two||(g.fixedRoll('egg',k,0)<g.eggRate(egg))!==shiny)throw Error('原生产蛋不符 '+JSON.stringify(egg));
 a=plan();if(a.i.kind!=='remove'||a.i.uid!=='pikachu'||a.i.reason!=='spiky-hold')throw Error('已有目标未保持下一K '+JSON.stringify(a));
 const take=N.nurseryReturn(a.i,null,grant.grant);if(!take.ok)throw Error('刺耳亲代取回失败 '+JSON.stringify(take));
 N.nurseryDisarm(grant.grant);
 const renewed=N.nurseryArm(scope,[],false,parents,'breed',feed);if(!renewed.ok)throw Error('刷新重新授权失败');
 let bridgeReceipt=null;
 if(bridge){
  runtime.clock.raidTime=bridgeEgg.hatchAt+1000;g.pensionTick(runtime.clock.raidTime);g.save();const mid=plan();
  if(negative){if(mid.i.kind==='collect'&&mid.i.uid===bridgeEgg.uid)throw Error('错误孵化非目标闪光');const denied=N.nurseryEggAction({kind:'collect',uid:bridgeEgg.uid,scope,observedAt:mid.s.observedAt,residentUids:mid.s.residents.map(x=>x.uid),eggUids:mid.s.eggs.map(x=>x.uid),supportUids:mid.s.supportUids,twinUid:null,hatched:mid.s.hatched,eggState:'collect'},renewed.grant);if(denied.called!==false)throw Error('非目标闪光越权处理');bridgeReceipt=denied.called;}
  else {if(mid.i.kind!=='collect'||mid.i.uid!==bridgeEgg.uid)throw Error('普通过渡蛋未自动收取 '+JSON.stringify(mid));const r=N.nurseryEggAction(mid.i,renewed.grant);if(!r.ok)throw Error('过渡蛋原生回执失败 '+JSON.stringify(r));bridgeReceipt=r.ok;}
 }
 runtime.clock.raidTime=egg.hatchAt+1000;g.pensionTick(runtime.clock.raidTime);g.save();
 a=plan();if(a.i.kind!=='collect'||a.i.uid!==uid)throw Error('明确只收刺耳目标失败 '+JSON.stringify(a));
 const denied=N.nurseryEggAction({...a.i,uid:'other'},renewed.grant);if(denied.called!==false)throw Error('越权收蛋');
 const receipt=N.nurseryEggAction(a.i,renewed.grant),again=N.nurseryEggAction(a.i,renewed.grant);
 const actual=g.S.mons.find(x=>x.uid===uid);if(!receipt.ok||again.called!==false||actual?.id!==17201||!!actual.shiny!==shiny||g.itemCount('belue-berry')!==4||T.App.current!=='pokedex')throw Error('刺耳真实孵化回执异常 '+JSON.stringify({receipt,again,actual}));
 const done=plan();if(!done.s.breeding.spiky[0]?.[shiny?'shinyOwned':'normalOwned']||done.i.kind==='add')throw Error('已完成仍安排亲代 '+JSON.stringify(done));
 return {k,shiny,forecast,uid,bridgeReceipt,otherShinyPreserved:negative?g.S.pension.eggs.some(x=>x.uid===bridgeEgg.uid):null,coldMs,warmMs,actual:{id:actual.id,shiny:!!actual.shiny},fruit:g.itemCount('belue-berry'),add:add.ok,take:take.ok,receipt:receipt.ok,replay:again.called,denied:denied.called,page:T.App.current,done:done.i.kind};
})()`);
if(!locked){assert.equal(row.actual.id,17201);assert.equal(row.shiny,want);}console.log(JSON.stringify({sha:lab.sha,row}));
