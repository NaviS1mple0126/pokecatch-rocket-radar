'use strict';
// 已明确授权的多个电脑亲代：生成配对、原槽单步交换、真实产蛋、先核实归还状态后回原槽。
const fs=require('node:fs'),assert=require('node:assert/strict'),{attach}=require('./historical-bridge-harness.cjs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const file=process.argv[2],raw=fs.readFileSync(file),now=Date.parse('2026-12-31T01:00:00Z'),m=fixture();
const mon=(id,uid,shiny=true)=>({id,uid,level:100,rank:5,shiny,reg:'kanto',xp:0});
m.lastTick=now;m.adv.unlocked=100;m.adv.badges=['Maître'];m.items['belue-berry']=4;
m.pension={pts:50000,tick:now,laid:0,bx:0,egg:0,eggGoal:240*60000,mons:[{mon:mon(137,'training'),candy:0},{mon:mon(4,'home',false),candy:0},{mon:mon(132,'ditto'),sup:1,at:1,candy:0}],eggs:[]};
m.mons.push(mon(7,'preferred'),mon(1,'third'),mon(25,'not-authorized'));
const lab=openHistoricalGame(file,m,{originalBusiness:true,fullModules:true,clockFixture:true});
attach(lab,raw,{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','cloud-account-epoch.js','nursery-strategy-session.js','native-nursery-strategy.js','nursery-targets.js','nursery-feed.js','nursery-cycle.js','nursery-resume.js'],probeExpression:'({v:PCG_NATIVE_NAVIGATION.nurseryCycle(["home","preferred","third","ditto"]),proof:PCG_NATIVE_NURsery_STRATEGY?.runtimeProof?.(T)})'.replace('NURsery','NURSERY'),ready:x=>x?.v?.guestReady===true&&x.proof===true});
const row=lab.runJSON(`(()=>{
 const g=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_NURSERY_CYCLE,A=PCG_NURSERY_TARGETS,F=PCG_NURSERY_FEED,scope=N.liveScope(),parents=[{uid:'ditto',manualDitto:true},{uid:'home'},{uid:'preferred'},{uid:'third'}],ids=['home','preferred','third','ditto','training'];
 let feed=F.normalize({breeding:{trainingParents:false,targets:[{id:4,quantity:2,parents:['home'],allowNormal:true},{id:7,quantity:2,parents:['preferred'],allowNormal:false},{id:1,quantity:2,parents:['third'],allowNormal:false}],wishAuto:true,wishOrder:[7,1,4],autoParents:true}});
 const cfg={scope,enabled:true,queue:[],parents,mode:'breed',collectEggs:false,feed};
 const rate=(id,fruit=false)=>g.eggRate({id,reg:'kanto',...(id!==4?{sp:2}:{}),...(fruit?{bx:1}:{}),sd:g.supportFor(132,g.supportRank(g.pensionDitto()))});
 let k=0;while(k<5000){const r=g.fixedRoll('egg',k,0);if(r>=rate(4,true)&&r<Math.min(rate(7),rate(1))&&g.fixedRoll('egg',k+1,0)>=Math.max(rate(4,true),rate(7,true),rate(1,true)))break;k++;}if(k>=5000)throw Error('无目标K');
 g.S.pension.laid=k;g.S.pension.tick=g.time();g.S.pension.egg=0;g.save();try{T.App.show('pokedex')}catch{}
 const read=()=>{const v=N.nurseryCycle(ids,false,true,{preview:true}),b=v.breeding;b.progress=A.progress(A.reconcile(A.state(scope),feed.breeding,b),feed.breeding,b);return {...v,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true}};
 const plan=()=>{const v=read();return {v,i:C.plan(cfg,v,v.observedAt)}},arm=()=>{const q=N.nurseryArm(scope,[],false,parents,'breed',feed);if(!q.ok)throw Error('授权失败');return q.grant;};
 let grant=arm(),a=plan();if(a.i.kind!=='wait'||a.i.parentPair?.borrow!=='preferred'||a.i.parentPair.homeIndex!==1)throw Error('未产生精确自动配对 '+JSON.stringify(a));
 const invalid=N.nurseryAdd({...a.i,kind:'parentSwap',uid:'not-authorized',replacement:'home'},grant);if(invalid.called!==false)throw Error('未授权动作');
 // 与正式 UI 相同：保存精确名单及K之后，原 grant 丢弃，重新授权。
 N.nurseryDisarm(grant);feed=F.normalize({...feed,breeding:{...feed.breeding,temporaryParents:a.i.parentPair}});cfg.feed=feed;grant=arm();a=plan();
 if(a.i.kind!=='parentSwap'||a.i.uid!=='preferred'||a.i.replacement!=='home')throw Error('不是已保存原槽交换 '+JSON.stringify(a));
 const first=N.nurseryAdd(a.i,grant),dup=N.nurseryAdd(a.i,grant);if(!first.ok||dup.called!==false||g.penGuests().map(x=>x.mon.uid).join(',')!=='training,preferred')throw Error('原生原槽错误 '+JSON.stringify({first,dup}));
 N.nurseryDisarm(grant);grant=arm();a=plan();if(a.i.parentPair?.phase!=='borrowed')throw Error('刷新后未核实已借用状态 '+JSON.stringify(a));
 N.nurseryDisarm(grant);feed=F.normalize({...feed,breeding:{...feed.breeding,temporaryParents:a.i.parentPair}});cfg.feed=feed;grant=arm();
 runtime.clock.raidTime=g.time()+240*60000;g.pensionTick(runtime.clock.raidTime);g.save();const egg=g.S.pension.eggs[0];if(egg?.k!==k||egg.id!==7||g.fixedRoll('egg',k,0)>=g.eggRate(egg))throw Error('真实闪蛋不符');
 a=plan();if(a.i.kind!=='parentSwap'||a.i.uid!=='home'||a.i.replacement!=='preferred')throw Error('原槽归还错误 '+JSON.stringify(a));
 const back=N.nurseryAdd(a.i,grant),again=N.nurseryAdd(a.i,grant);if(!back.ok||again.called!==false||g.penGuests().map(x=>x.mon.uid).join(',')!=='training,home'||g.itemCount('belue-berry')!==4||T.App.current!=='pokedex')throw Error('归还原槽、资源、重复回执不符 '+JSON.stringify({back,again}));
 N.nurseryDisarm(grant);grant=arm();a=plan();if(a.i.parentPair?.clear!==true||a.i.parentPair.k!==k)throw Error('归还完成未清除准确配对');
 return {k,derived:'preferred',index:1,actual:egg.id,shiny:true,rawSlot:g.penGuests().map(x=>x.mon.uid),fruit:g.itemCount('belue-berry'),borrow:first.ok,returned:back.ok,denied:invalid.called,replay:again.called,page:T.App.current,clear:a.i.parentPair.clear};
})()`);
assert.equal(row.actual,7);console.log(JSON.stringify({sha:lab.sha,row}));
