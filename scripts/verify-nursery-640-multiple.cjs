'use strict';
// 真实 0.6.40 原包的多亲代与特殊辅助边界；合成存档，绝不接入真实玩家账号。
const fs=require('node:fs'),{attach}=require('./historical-bridge-harness.cjs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const file=process.argv[2],raw=fs.readFileSync(file),now=Date.parse('2026-12-31T01:00:00Z');
function model(support=null){
 const m=fixture();m.lastTick=now;m.adv.unlocked=100;m.adv.badges=['Maître'];
 m.pension={pts:50000,tick:now,laid:0,bx:0,egg:0,eggGoal:240*60000,mons:[4,7,25,132,...(support?[support]:[])].map((id,i)=>({mon:{id,uid:'pen'+i,level:100,rank:5,shiny:true,xp:0,reg:'kanto'},...(i>=3?{sup:1,at:now}:{}),candy:0})),eggs:[]};
 m.items['belue-berry']=4;m.items['berry-oran']=8;return m;
}
if(!process.argv.includes("--executor-only")&&!process.argv.includes("--training-only")){
const l=openHistoricalGame(file,model(),{originalBusiness:true,fullModules:true,clockFixture:true});
const transport=attach(l,raw,{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','nursery-targets.js'],probeExpression:'PCG_NATIVE_NAVIGATION.nurseryCycle(["pen0","pen1","pen3"])',ready:x=>x?.guestReady===true});
const multi=l.runJSON(`(()=>{const g=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_NURSERY_CYCLE,TARGET=PCG_NURSERY_TARGETS,s=g.S,scope=N.liveScope(),p='pen0',q='pen1',unlisted='pen2',d='pen3',parents=[{uid:d,manualDitto:true},{uid:p},{uid:q}],feed=PCG_NURSERY_FEED.normalize({breeding:{trainingParents:false,targets:[{id:4,quantity:1,parents:[p],allowNormal:false},{id:7,quantity:2,parents:[q],allowNormal:false}]}}),cfg={scope,enabled:true,queue:[],parents,mode:'breed',collectEggs:false,feed};
 const spec={id:4,reg:'kanto',sp:2,sd:g.supportFor(132,g.supportRank(g.pensionDitto()))},layers=g.pensionLayers();let k=0;
 while(k<5000&&(layers[Math.floor(g.fixedRoll('egg',k,1)*layers.length)].mon.uid!==p||g.fixedRoll('egg',k,0)>=g.eggRate(spec)))k++;
 if(k===5000)throw Error('找不到合成已授权自然闪蛋序');
 s.pension.laid=k;s.pension.tick=g.time();s.pension.egg=0;g.save();try{T.App.show('pokedex')}catch{}
 const a=N.nurseryArm(scope,[],false,parents,'breed',feed);if(!a.ok)throw Error('授权失败 '+JSON.stringify(a));
 const read=()=>{const v=N.nurseryCycle(parents.map(x=>x.uid),false,false,{preview:true}),b=v.breeding,rec=TARGET.reconcile(TARGET.state(scope),feed.breeding,b);b.progress=TARGET.progress(rec,feed.breeding,b);return {...v,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true}};
 runtime.clock.raidTime=g.time()+240*60000;g.pensionTick(runtime.clock.raidTime);g.save();
 const egg=s.pension.eggs[0];if(egg?.k!==k||egg?.pa?.uid!==p||g.fixedRoll('egg',k,0)>=g.eggRate(egg))throw Error('原生产蛋不符');
 const before=read(),intent=C.plan(cfg,before,before.observedAt);
 if(intent.kind!=='remove'||intent.uid!==p||intent.reason!=='done')throw Error('三亲代中目标已达标，计划未准确取回 '+JSON.stringify({intent,progress:before.breeding.progress,layers:before.layerUids}));
 const wrong=N.nurseryReturn({...intent,uid:unlisted},null,a.grant);if(wrong.called!==false)throw Error('误取回未授权亲代');
 const result=N.nurseryReturn(intent,null,a.grant),after=read();after.observedAt=Math.max(before.observedAt+1,after.observedAt);
 const disk=runtime.savedCopy();if(!result.ok||C.verify(intent,before,after,after.observedAt).kind!=='verified'||disk.pension.mons.map(x=>x.mon.uid).join(',')!==[q,unlisted,d].join(',')||!disk.mons.some(x=>x.uid===p)||disk.pension.eggs[0]?.uid!==egg.uid||disk.pension.laid!==k+1||T.App.current!=='pokedex')throw Error('多亲代独立落盘失败 '+JSON.stringify({result,after}));
 const replay=N.nurseryReturn(intent,null,a.grant);if(replay.called!==false)throw Error('旧亲代回执后重复执行');
 return {k,egg:{id:egg.id,parent:egg.pa.uid,shiny:true},before:before.layerUids,after:after.layerUids,wrong:wrong.called,replay:replay.called,result:result.ok,page:T.App.current};
})()`);
console.log(JSON.stringify({sha:l.sha,transport,multi}));
for(const support of [113,494,531,151,385,492,49201]){
 const lab=openHistoricalGame(file,model(support),{originalBusiness:true,fullModules:true,clockFixture:true,modules:['nursery-eta.js','native-prediction-contract.js','native-nursery-guest.js','nursery-target-prediction.js']});
 const row=lab.runJSON(`(()=>{const g=T.Game,s=g.S,ctx=()=>({game:g,config:T.CONFIG,forms:T.FORMS,specials:T.SPECIALS,cloud:{eggServer:false},save:g.S,scope:'synthetic',parentUids:['pen0','pen1','pen2'],watchUids:[],readEggOutcome:true,modernVerified:true,readFamily:true,clockSure:true}),P=PCG_NURSERY_TARGET_PREDICTION;if(g.supportKey(${support})==='hatch'){const rank=g.supportRank(s.pension.mons[4].mon),chance=T.CONFIG.PENSION.SUPPORTS.hatch.two[rank];while(g.fixedRoll('two',s.pension.laid,0)*100>=chance&&s.pension.laid<5000)s.pension.laid++;}const before=JSON.stringify(s);
 const forecast=P.future(ctx(),6),key=g.supportKey(${support}),rank=g.supportRank(s.pension.mons[4].mon),dittoRank=g.supportRank(g.pensionDitto());
 if(JSON.stringify(s)!==before)throw Error('只读特殊辅助预测改动存档');
 if(key==='spare'){
  const actual=g.sandbox(JSON.parse(before),()=>{const initial=g.itemCount('belue-berry');runtime.clock.raidTime=g.time()+240*60000;g.pensionTick(runtime.clock.raidTime);return{initial,after:g.itemCount('belue-berry'),eggs:g.S.pension.eggs.map(e=>({k:e.k,bx:e.bx??0}))}});
  if(forecast.known||actual.after>=actual.initial||!actual.eggs.some(e=>e.bx===1))throw Error('谢米原生催果边界未被识别 '+JSON.stringify({forecast,actual}));
  return {key,rank,known:forecast.known,reason:forecast.reason,actual};
 }
 if(!forecast.known)throw Error('正常辅助预测失败 '+JSON.stringify({key,forecast}));
 const actual=g.sandbox(JSON.parse(before),()=>{const rows=[];let time=g.time();while(rows.length<6){time+=240*60000;runtime.clock.raidTime=time;g.pensionTick(time);const e=g.S.pension.eggs[0];if(!e)throw Error('未产蛋');const emit=(v,twin)=>rows.push({k:v.k,id:v.id,uid:v.pa?.uid,sd:v.sd??1,twin,shiny:g.fixedRoll('egg',v.k,0)<g.eggRate(v)});emit(e,false);if(e.two){const {two,bx,so,sg,sig,...rest}=e;emit({...rest,...two},true);}g.S.pension.eggs=[];}return rows.slice(0,6)});
 for(let i=0;i<6;i++){const f=forecast.rows[i],a=actual[i],o=f.opportunities[0];if(f.eggIndex!==a.k||f.twin!==a.twin||o.uid!==a.uid||o.eggId!==a.id||o.shiny!==a.shiny||forecast.sd!==a.sd)throw Error('特殊辅助原生预测不符 '+JSON.stringify({key,f,a}));}
 if(JSON.stringify(s)!==before||key==='hatch'&&!actual.some(e=>e.twin))throw Error('原生隔离预测改动外层存档或未覆盖双胞胎');
 return {key,rank,dittoRank,cases:actual.length,twins:actual.filter(e=>e.twin).length,sd:forecast.sd};
 })()`);
 console.log(JSON.stringify({sha:lab.sha,support,...row}));
}

const sky=openHistoricalGame(file,model(49201),{originalBusiness:true,fullModules:true,clockFixture:true});
attach(sky,raw,{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','nursery-targets.js'],probeExpression:'PCG_NATIVE_NAVIGATION.nurseryCycle(["pen0","pen1","pen3"],false,true,{preview:true})',ready:x=>x?.guestReady===true});
const skyResult=sky.runJSON(`(()=>{const n=PCG_NATIVE_NAVIGATION,g=T.Game,before=JSON.stringify(g.S),v=n.nurseryCycle(['pen0','pen1','pen3'],false,true,{preview:true});if(!v.guestReady||v.switchSafe||v.breeding?.known||JSON.stringify(g.S)!==before)throw Error('天空形态谢米不应授予可变果效的直接喂果或换位 '+JSON.stringify(v));return {switchSafe:v.switchSafe,known:v.breeding.known,reason:v.breeding.reason};})()`);
console.log(JSON.stringify({sha:sky.sha,skyResult}));
}
// 完整生产执行器脉冲 + 持久授权账本 + MAIN 原生桥，而非直接调用纯计划器。
if(!process.argv.includes("--training-only")){
const tm=model();tm.mons.push({id:6,uid:'growth-next',level:20,rank:0,shiny:false,xp:0,reg:'kanto'});
const tl=openHistoricalGame(file,tm,{originalBusiness:true,fullModules:true,clockFixture:true});
attach(tl,raw,{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','nursery-targets.js','nursery-feed.js','nursery-cycle.js','nursery-resume.js','nursery-executor.js'],probeExpression:'PCG_NATIVE_NAVIGATION.nurseryCycle(["pen0","growth-next"])',ready:x=>x?.guestReady===true});
tl.startAsync(`(async()=>{const N=PCG_NATIVE_NAVIGATION,g=T.Game,scope=N.liveScope(),q=[{uid:'pen0',target:100},{uid:'growth-next',target:100}],memory={},actions=[],notices=[];
 let stamp=Date.now(),locked=false;Date.now=()=>stamp;
 const storage={get:async k=>({[k]:memory[k]===undefined?undefined:JSON.parse(JSON.stringify(memory[k]))}),set:async values=>Object.assign(memory,JSON.parse(JSON.stringify(values)))};
 let sequence=0;const journal=PCG_NURSERY_RESUME.create(storage,k=>'fixture.'+k,()=>String(++sequence));
 g.S.pension.tick=g.time();g.save();try{T.App.show('pokedex')}catch{}
 const exec=PCG_NURSERY_EXECUTOR.create({doc:document,journal,clock:()=>stamp,read:(...args)=>N.nurseryCycle(...args),guard:own=>({operationIdle:own?locked:!locked,trackingIdle:true,offlineIdle:true}),lock:()=>{if(locked)return false;locked=true;return true},unlock:()=>{locked=false},arm:(...args)=>N.nurseryArm(...args),disarm:id=>N.nurseryDisarm(id),returnResident:(intent,target,grant)=>{actions.push(['remove',intent.uid]);return N.nurseryReturn(intent,target,grant)},addResident:(intent,grant)=>{actions.push(['add',intent.uid]);return N.nurseryAdd(intent,grant)},status:x=>notices.push(x.text)});
 if(!exec.edit(scope,q))throw Error('执行器编辑失败');
 const consent=await journal.enable(scope,q,false);if(!exec.enable(scope,false,consent))throw Error('真实 MAIN 托管授权失败');
 for(let i=0;i<24;i++){stamp+=1001;exec.pulse();for(let n=0;n<120;n++)await Promise.resolve();if(exec.phase==='stopped')throw Error('真实托管脉冲停止 '+JSON.stringify({actions,notices}));if(actions.length===2&&!exec.pending)break;}
 const disk=runtime.savedCopy();if(JSON.stringify(actions)!==JSON.stringify([['remove','pen0'],['add','growth-next']])||exec.pending||locked||!disk.mons.some(x=>x.uid==='pen0')||!disk.pension.mons.some(x=>x.mon.uid==='growth-next')||!disk.pension.mons.some(x=>x.mon.uid==='pen3'&&x.sup)||T.App.current!=='pokedex')throw Error('真实托管循环未闭环 '+JSON.stringify({actions,notices,phase:exec.phase,locked}));
 await exec.disable();return {actions,page:T.App.current,phase:exec.phase,paused:!(await journal.read(scope)).active};
})()`);
const actualExecutor=tl.finishAsync();console.log(JSON.stringify({sha:tl.sha,actualExecutor}));
}
const training=model();training.pension.mons=training.pension.mons.filter(x=>x.sup);training.mons.push({id:6,uid:'training-parent',level:20,rank:0,shiny:true,xp:0,reg:'kanto'});
const pt=openHistoricalGame(file,training,{originalBusiness:true,fullModules:true,clockFixture:true});
attach(pt,raw,{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','nursery-targets.js'],probeExpression:'PCG_NATIVE_NAVIGATION.nurseryCycle(["training-parent","pen3"])',ready:x=>x?.guestReady===true});
const trainingResult=pt.runJSON(`(()=>{const N=PCG_NATIVE_NAVIGATION,g=T.Game,C=PCG_NURSERY_CYCLE,scope=N.liveScope(),p='training-parent',d='pen3',q=[{uid:p,target:100}],parents=[{uid:d,manualDitto:true}],feed=PCG_NURSERY_FEED.normalize({breeding:{trainingParents:true,targets:[]}}),cfg={scope,enabled:true,queue:q,parents,feed,mode:'auto',collectEggs:false};
 g.S.pension.tick=g.time();g.save();try{T.App.show('pokedex')}catch{}
 const consent=N.nurseryArm(scope,q,false,parents,'auto',feed),read=()=>({...N.nurseryCycle([p,d],false,false,{preview:true}),operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true});
 const before=read(),intent=C.plan(cfg,before,before.observedAt);if(!consent.ok||intent.kind!=='add'||intent.uid!==p||intent.role!=='parent')throw Error('兼任繁育计划不符 '+JSON.stringify({intent,b:before.breeding}));
 const added=N.nurseryAdd(intent,consent.grant),after=read();after.observedAt=Math.max(before.observedAt+1,after.observedAt);
 if(!added.ok||C.verify(intent,before,after,after.observedAt).kind!=='verified'||!runtime.savedCopy().pension.mons.some(x=>x.mon.uid===p&&!x.sup))throw Error('原生兼任入驻未证 '+JSON.stringify(added));
 const initial=JSON.stringify(g.S),egg=g.sandbox(JSON.parse(initial),()=>{runtime.clock.raidTime=g.time()+240*60000;g.pensionTick(runtime.clock.raidTime);return g.S.pension.eggs[0]});
 if(egg?.pa?.uid!==p||JSON.stringify(g.S)!==initial||T.App.current!=='pokedex')throw Error('原生兼任产蛋不符');return {added:added.ok,eggId:egg.id,actualParent:egg.pa.uid,page:T.App.current};
})()`);console.log(JSON.stringify({sha:pt.sha,trainingResult}));
