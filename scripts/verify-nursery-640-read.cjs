'use strict';
// 真实原包的只读蛋闪及独立孵化结果；合成账号与存档，严禁授权新版自动执行。
const fs=require('node:fs'),{attach}=require('./historical-bridge-harness.cjs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const file=process.argv[2],raw=fs.readFileSync(file,'utf8'),C=require('../native-prediction-contract.js'),proof=C.eggOutcome(raw);
if(!proof?.supportRate)throw Error('新版辅助闪率合同未核实');
const model=fixture(),now=Date.parse('2026-12-31T09:00:00Z');
model.lastTick=now;model.adv.unlocked=100;model.pension={tick:now,pts:50000,laid:1000,mons:[1,4,7,25,132,113].map((id,i)=>({mon:{id,uid:'pen'+i,level:100,rank:5,shiny:true,xp:0,reg:'kanto'},...(i>=4?{sup:true,at:now}:{}),candy:0})),eggs:[]};
const bm=JSON.parse(JSON.stringify(model));bm.pension.mons=[];bm.pension.eggs=[];bm.pension.egg=0;bm.pension.eggGoal=0;
bm.mons.push({id:132,uid:'ditto-authorized',level:100,rank:5,shiny:true,xp:0,reg:'kanto'},{id:4,uid:'parent-authorized',level:100,rank:5,shiny:true,xp:0,reg:'kanto'});
const dm=JSON.parse(JSON.stringify(bm));dm.pension.mons=[{mon:dm.mons.find(m=>m.uid==='ditto-authorized'),sup:1,at:dm.lastTick,candy:0}];dm.mons=dm.mons.filter(m=>m.uid!=='ditto-authorized');
const fm=JSON.parse(JSON.stringify(dm));fm.pension.mons.unshift({mon:fm.mons.find(m=>m.uid==='parent-authorized'),candy:0});fm.mons=fm.mons.filter(m=>m.uid!=='parent-authorized');fm.items['belue-berry']=4;
if(!process.argv.includes('--swap-only')&&!process.argv.includes('--bridge-only')&&!process.argv.includes('--support-only')){
const lab=openHistoricalGame(file,model,{originalBusiness:true,fullModules:true,clockFixture:true,modules:['native-prediction-contract.js','nursery-target-prediction.js','nursery-eta.js']});
const result=lab.runJSON(`(()=>{const g=T.Game,C=PCG_NATIVE_PREDICTION_CONTRACT,P=PCG_NURSERY_TARGET_PREDICTION,s=g.S,proof=${JSON.stringify(proof)};
 if(!C.eggOutcomeRuntime(T,proof))throw Error('新版真实运行函数或概率待核实');
 let checks=0,shiny=0;const picks=[];
 for(let k=0;k<512;k++)for(const sd of [undefined,1.03,1.3,1.6])for(const sp of [undefined,2])for(const bx of [undefined,1]){
  const egg={uid:'egg'+k,id:1,k,reg:'kanto',sd,sp,bx,laidAt:s.lastTick-270*60000,hatchAt:s.lastTick};
  const actual=g.fixedRoll('egg',k,0)<g.eggRate(egg),pred=C.eggOutcomeRead(s,T.CONFIG,egg);
  if(actual!==pred)throw Error('辅助概率误判 '+JSON.stringify(egg));checks++;shiny+=Number(actual);
  if(sd===1.3&&sp===2&&bx===1&&!picks.some(x=>x.actual===actual))picks.push({egg,actual});
 }
 s.pension.eggs=picks.map(x=>x.egg);const before=JSON.stringify(s);
 const model=P.project({game:g,config:T.CONFIG,forms:T.FORMS,specials:T.SPECIALS,cloud:{eggServer:false},save:s,scope:'synthetic',parentUids:[],watchUids:[],readEggOutcome:true,readFamily:false,readPrediction:false,clockSure:true});
 if(JSON.stringify(s)!==before||model.executionVerified!==false||model.eggs.length!==picks.length||model.eggs.some((e,i)=>e.shinyState!==(picks[i].actual?'predicted-shiny':'predicted-ordinary')))throw Error('六位新版只读投影不符 '+JSON.stringify(model));
 const hatch=picks.map(({egg,actual})=>{const copy=JSON.parse(JSON.stringify(s));copy.pension.eggs=[egg];const h=g.sandbox(copy,()=>g.hatchEgg(egg.uid));if(h?.mon?.shiny!==actual||g.S!==s)throw Error('新版真实孵化结果不一致 '+JSON.stringify(h));return {k:egg.k,sd:egg.sd,predicted:actual,native:h.mon.shiny}});
 if(before!==JSON.stringify(s))throw Error('隔离孵化改动真实外层合成存档');
 let layoutChecks=0;
 for(const pts of [0,59,60,799,800,2499,2500,6000,13000,25000,44000,50000])for(const count of [0,2,4]){
   const copy=JSON.parse(JSON.stringify(s));copy.pension.pts=pts;copy.pension.open={slots:1,eggs:2};copy.pension.mons=copy.pension.mons.slice(0,count);
   const expected=g.sandbox(copy,()=>['slots','eggs','support'].map(key=>g.penOpen(key)));
   const layout=PCG_NURSERY_ETA.supportLayout(copy.pension,T.CONFIG.PENSION);
   if(!layout||JSON.stringify([layout.slots,layout.incubator,layout.supportSlots])!==JSON.stringify(expected))throw Error('等级容量和历史购位不符 '+JSON.stringify({pts,count,layout,expected}));
   layoutChecks++;
 }
 const twin={...picks[0].egg,uid:'primary-egg',two:{uid:'twin-egg',k:picks[1].egg.k,bx:1}};
 const twinModel=g.sandbox({...JSON.parse(JSON.stringify(s)),pension:{...JSON.parse(JSON.stringify(s.pension)),eggs:[twin]}},()=>P.project({game:g,config:T.CONFIG,forms:T.FORMS,specials:T.SPECIALS,cloud:{eggServer:false},save:g.S,scope:'synthetic',parentUids:[],watchUids:[],readEggOutcome:true,readFamily:false,readPrediction:false,clockSure:true}));
 if(twinModel.eggs.length!==1||twinModel.eggs[0].twin?.uid!==twin.two.uid||twinModel.eggs[0].twin?.shinyState!=='predicted-shiny')throw Error('双胞胎只读预测未保留同一蛋位 '+JSON.stringify(twinModel));
 const sibling={...picks[0].egg,...twin.two},twinExpected=g.fixedRoll('egg',sibling.k,0)<g.eggRate(sibling);
 const copy=JSON.parse(JSON.stringify(s));copy.pension.eggs=[twin];const twinReceipt=g.sandbox(copy,()=>{
   const first=g.hatchEgg(twin.uid),left=g.S.pension.eggs;
   if(!first||left.length!==1||left[0].uid!==twin.two.uid||left[0].k!==twin.two.k||left[0].sd!==twin.sd)throw Error('双胞胎第一颗必须保持同一蛋槽');
   const second=g.hatchEgg(twin.two.uid);
   if(!second||g.S.pension.eggs.length!==0||second.mon?.shiny!==twinExpected)throw Error('双胞胎第二颗真实孵化不一致 '+JSON.stringify(second));
   return {first:first.mon?.uid,twin:first.twin,second:second.mon.uid,expected:twinExpected,actual:second.mon.shiny};
 });
 if(before!==JSON.stringify(s))throw Error('双胞胎回执改动真实外层合成存档');
 return {checks,layoutChecks,twinReceipt,shiny,supports:s.pension.mons.filter(x=>x.sup).length,guests:s.pension.mons.filter(x=>!x.sup).length,hatch,executionVerified:model.executionVerified};
})()`);
console.log(JSON.stringify({sha:lab.sha,...result}));

const bridge=attach(lab,fs.readFileSync(file),{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js'],probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION;const s=n.nurseryCycle([],false,false,{preview:true});return {status:n.nurseryStatus(),cycle:s,compat:n.compatStatus()}})()',ready:x=>x?.cycle?.executionReady===true&&x.cycle.breeding?.eggs?.some(e=>e.shinyState==='predicted-shiny')===true});
const observed=lab.runJSON('(()=>{const n=PCG_NATIVE_NAVIGATION,s=n.nurseryStatus(),c=n.nurseryCycle([],false,false,{preview:true}),i=n.nurseryInventory({limit:100});return {status:s,cycle:c,inventory:i}})()');
if(!observed.status?.complete||observed.status.residents.length!==4||observed.status.supportCount!==2||observed.cycle?.executionReady!==true||observed.cycle?.guestReady!==true||!observed.inventory?.complete||observed.inventory.rows.filter(x=>x.support&&x.eligible===false).length!==2)throw Error('新版MAIN/隔离桥只读状态未通过 '+JSON.stringify(observed));
console.log(JSON.stringify({bridge,status:{slots:observed.status.slots,supportCount:observed.status.supportCount,incubator:observed.status.incubator},cycle:{executionReady:observed.cycle.executionReady,switchSafe:observed.cycle.switchSafe,eggs:observed.cycle.breeding.eggs.map(e=>e.shinyState)},inventorySupports:observed.inventory.rows.filter(x=>x.support).length}));

const collected=lab.runJSON(`(()=>{const g=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_NURSERY_CYCLE,s=g.S,p=s.pension,first=p.eggs[0],second=p.eggs[1],scope=N.liveScope();
 if(!first||!second)throw Error('原生夹具蛋位丢失');
 p.eggs=[{...first,uid:'collect-primary',two:{uid:'collect-twin',k:second.k,bx:1}}];g.save();try{T.App.show('pokedex')}catch{}
 const cfg={scope,enabled:true,collectEggs:true,queue:[],parents:[],mode:'train'};
 const armed=N.nurseryArm(scope,[],true,[],'train');if(!armed?.ok||armed.readOnly)throw Error('新版收蛋授权未生效 '+JSON.stringify(armed));
 const read=()=>({...N.nurseryCycle([],true,false,{preview:true}),operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true});
 const before=read(),i=C.plan(cfg,before,before.observedAt);
 if(i.kind!=='collect'||i.twinUid!=='collect-twin'||i.supportUids?.length!==2)throw Error('第一颗原生动作待核实 '+JSON.stringify({i,before}));
 const wrong=N.nurseryEggAction({...i,twinUid:'wrong'},armed.grant);if(wrong.called!==false)throw Error('错误双胞胎授权被调用');
 const r=N.nurseryEggAction(i,armed.grant);if(!r.called||!r.ok)throw Error('真实第一颗未确认 '+JSON.stringify({r,live:p.eggs,failed:g.saveFailed,cycle:read()}));
 const after=read();after.observedAt=Math.max(before.observedAt+1,after.observedAt);
 if(C.verify(i,before,after,after.observedAt).kind!=='verified'||p.eggs[0]?.uid!=='collect-twin')throw Error('同槽替换复核失败');
 const replay=N.nurseryEggAction(i,armed.grant);if(replay.called!==false)throw Error('第一颗重复提交');
 const next=C.plan(cfg,after,after.observedAt);if(next.kind!=='collect'||next.uid!=='collect-twin'||next.twinUid!==null)throw Error('第二颗状态待核实 '+JSON.stringify({next,after}));
 const r2=N.nurseryEggAction(next,armed.grant);if(!r2.called||!r2.ok)throw Error('第二颗原生收取失败 '+JSON.stringify({r2,cycle:read()}));
 const final=read();final.observedAt=Math.max(after.observedAt+1,final.observedAt);
 if(C.verify(next,after,final,final.observedAt).kind!=='verified'||p.eggs.length!==0||runtime.savedCopy().pension.eggs.length!==0)throw Error('第二颗落盘回执不符');
 return {armed,first:r,wrong,replay,second:r2,incubator:p.eggs.length,hatched:final.hatched,supports:final.supportUids,page:T.App.current};
})()`);
console.log(JSON.stringify({collect:collected}));
// 保存失败、辅助成员变更和其他托管动作仍不授权；合成存档隔离回放。
const failed=lab.runJSON(`(()=>{const g=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_NURSERY_CYCLE,s=g.S,scope=N.liveScope(),p=s.pension;
 const k=Array.from({length:64},(_,i)=>i).find(i=>g.fixedRoll('egg',i,0)>=g.eggRate({id:7,reg:'kanto',k:i})),t=g.time();
 p.eggs=[{uid:'save-fault-egg',id:7,k,reg:'kanto',laidAt:t-270*60000,hatchAt:t}];g.save();
 const cfg={scope,enabled:true,collectEggs:true,queue:[],parents:[],mode:'train'};
 const armed=N.nurseryArm(scope,[],true,[],'train');
 const before={...N.nurseryCycle([],true,false,{preview:true}),operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true};
 const i=C.plan(cfg,before,before.observedAt);if(i.kind!=='collect')throw Error('保存故障前未获得收取计划 '+JSON.stringify(i));
 const wrong=N.nurseryEggAction({...i,supportUids:['wrong-support']},armed.grant);
 if(wrong.called!==false)throw Error('错误辅助成员被调用');
 runtime.clock.saveDenied=true;const r=N.nurseryEggAction(i,armed.grant),replay=N.nurseryEggAction(i,armed.grant),disk=runtime.savedCopy();
 runtime.clock.saveDenied=false;
 if(r.called!==true||r.ok!==false||replay.called!==false||!disk.pension.eggs.some(e=>e.uid===i.uid))throw Error('保存失败回执不严谨 '+JSON.stringify({r,replay,diskEggs:disk.pension.eggs}));
 return {wrong,r,replay,diskEggs:disk.pension.eggs.map(e=>e.uid),liveEggs:p.eggs.map(e=>e.uid),saveFailed:g.saveFailed};
})()`);
console.log(JSON.stringify({failed}));

// 新版训练位：辅助位满、训练位满，完成取回与替补原生入驻的完整回执；不触碰辅助位。
const gm=JSON.parse(JSON.stringify(model));gm.mons.push({id:25,uid:'train-candidate',level:30,rank:0,shiny:false,xp:0,reg:'kanto'});
const gl=openHistoricalGame(file,gm,{originalBusiness:true,fullModules:true,clockFixture:true});
const gp=attach(gl,fs.readFileSync(file),{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js'],probeExpression:'PCG_NATIVE_NAVIGATION.nurseryCycle(["pen0","train-candidate"])',ready:x=>x?.guestReady===true});
const guest=gl.runJSON(`(()=>{const g=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_NURSERY_CYCLE,s=g.S,scope=N.liveScope(),queue=[{uid:'pen0',target:100},{uid:'train-candidate',target:100}],cfg={scope,enabled:true,queue,parents:[],mode:'train',collectEggs:false};g.save();try{T.App.show('pokedex')}catch{}
 const a=N.nurseryArm(scope,queue,false,[],'train'),read=()=>({...N.nurseryCycle(queue.map(x=>x.uid)),operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true});
 const before=read(),remove=C.plan(cfg,before,before.observedAt);if(!a.ok||remove.kind!=='remove'||remove.uid!=='pen0')throw Error('原生训练取回计划不符 '+JSON.stringify({a,remove,before}));
 const invalid=N.nurseryReturn({...remove,supportUids:['wrong']},100,a.grant);if(invalid.called!==false)throw Error('错误辅助位被调用');
 const r=N.nurseryReturn(remove,100,a.grant);if(!r.called||!r.ok)throw Error('真实训练取回失败 '+JSON.stringify({r,after:read(),disk:runtime.savedCopy().pension}));
 const after=read();after.observedAt=Math.max(before.observedAt+1,after.observedAt);
 if(C.verify(remove,before,after,after.observedAt).kind!=='verified')throw Error('训练取回回执不符');
 const add=C.plan(cfg,after,after.observedAt);if(add.kind!=='add'||add.uid!=='train-candidate')throw Error('原生替补计划不符 '+JSON.stringify({add,after}));
 const r2=N.nurseryAdd(add,a.grant);if(!r2.called||!r2.ok)throw Error('真实训练入驻失败 '+JSON.stringify({r2,after:read()}));
 const done=read();done.observedAt=Math.max(after.observedAt+1,done.observedAt);
 const disk=runtime.savedCopy();if(C.verify(add,after,done,done.observedAt).kind!=='verified'||JSON.stringify(disk.pension.mons.filter(x=>x.sup).map(x=>x.mon.uid))!==JSON.stringify(before.supportUids)||!disk.pension.mons.some(x=>x.mon.uid==='train-candidate'&&!x.sup))throw Error('训练替补落盘回执不符');
 return {invalid,r,r2,guests:done.residents.map(x=>x.uid),supports:done.supportUids,page:T.App.current};
})()`);
console.log(JSON.stringify({guest,bridge:gp}));
// 新版繁育：用户授权百变怪入辅助位，明确普通亲代入训练位，真实原生自然产蛋。
const bl=openHistoricalGame(file,bm,{originalBusiness:true,fullModules:true,clockFixture:true});
const bp=attach(bl,fs.readFileSync(file),{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js'],probeExpression:'PCG_NATIVE_NAVIGATION.nurseryCycle(["ditto-authorized","parent-authorized"])',ready:x=>x?.guestReady===true});
const bred=bl.runJSON(`(()=>{const g=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_NURSERY_CYCLE,s=g.S,scope=N.liveScope(),parents=[{uid:'ditto-authorized',manualDitto:true},{uid:'parent-authorized'}],cfg={scope,enabled:true,queue:[],parents,mode:'breed',collectEggs:false};g.save();try{T.App.show('pokedex')}catch{}
 const a=N.nurseryArm(scope,[],false,parents,'breed'),read=()=>({...N.nurseryCycle(parents.map(x=>x.uid),false,false,{preview:true}),operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true});
 const before=read(),support=C.plan(cfg,before,before.observedAt);if(!a.ok||support.kind!=='add'||support.role!=='support'||support.uid!=='ditto-authorized')throw Error('新版百变怪计划不符 '+JSON.stringify({a,support,before}));
 const wrong=N.nurseryAdd({...support,role:'parent'},a.grant);if(wrong.called!==false)throw Error('错误槽位被调用');
 const r=N.nurseryAdd(support,a.grant);if(!r.called||!r.ok)throw Error('真实辅助百变怪入驻失败 '+JSON.stringify({r,after:read()}));
 const after=read();after.observedAt=Math.max(before.observedAt+1,after.observedAt);if(C.verify(support,before,after,after.observedAt).kind!=='verified')throw Error('辅助入驻回执不符');
 const parent=C.plan(cfg,after,after.observedAt);if(parent.kind!=='add'||parent.role!=='parent'||parent.uid!=='parent-authorized')throw Error('新亲代入驻计划不符 '+JSON.stringify({parent,after}));
 const r2=N.nurseryAdd(parent,a.grant);if(!r2.called||!r2.ok)throw Error('真实亲代入驻失败 '+JSON.stringify({r2,after:read()}));
 const done=read();done.observedAt=Math.max(after.observedAt+1,done.observedAt);if(C.verify(parent,after,done,done.observedAt).kind!=='verified')throw Error('训练位亲代落盘回执不符');
 const original=JSON.stringify(s),copy=JSON.parse(original);const egg=g.sandbox(copy,()=>{runtime.clock.raidTime=g.time()+240*60000;g.pensionTick(runtime.clock.raidTime);return g.S.pension.eggs[0]});if(!egg||egg.pa?.uid!=='parent-authorized')throw Error('新版辅助+亲代自然产蛋不符');if(JSON.stringify(s)!==original)throw Error('隔离产蛋影响外层存档');
 return {wrong,r,r2,guests:done.residents.map(x=>x.uid),supports:done.supportUids,egg:{id:egg.id,sd:egg.sd,parent:egg.pa.uid},page:T.App.current};
})()`);
console.log(JSON.stringify({bred,bridge:bp}));
// 定向：只有已授权且完整自然闪（含双胞胎数量）的候选可以进入空闲亲代位，核实蛋序和实际容量。
const dl=openHistoricalGame(file,dm,{originalBusiness:true,fullModules:true,clockFixture:true});
const dp=attach(dl,fs.readFileSync(file),{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','nursery-targets.js'],probeExpression:'PCG_NATIVE_NAVIGATION.nurseryCycle(["parent-authorized"])',ready:x=>x?.guestReady===true});
const directed=dl.runJSON(`(()=>{const g=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_NURSERY_CYCLE,TARGET=PCG_NURSERY_TARGETS,s=g.S,scope=N.liveScope(),parent='parent-authorized',parents=[{uid:'ditto-authorized',manualDitto:true},{uid:parent}],feed=PCG_NURSERY_FEED.normalize({breeding:{trainingParents:false,targets:[{id:4,quantity:1,parents:[parent],allowNormal:false}]}}),cfg={scope,enabled:true,queue:[],parents,mode:'breed',collectEggs:false,feed};
 const m=g.getMon(parent),ditto=g.pensionDitto(),sd=g.supportFor(ditto.id,g.supportRank(ditto)),spec={id:4,reg:g.regOf(m),sp:2,sd};let k=0;while(k<2000&&g.fixedRoll('egg',k,0)>=g.eggRate(spec))k++;if(k>=2000)throw Error('无自然闪合成蛋序');s.pension.laid=k;g.save();try{T.App.show('pokedex')}catch{}
 const a=N.nurseryArm(scope,[],false,parents,'breed',feed),read=()=>{const x=N.nurseryCycle(parents.map(x=>x.uid),false,false,{preview:true}),b=x.breeding,record=TARGET.reconcile(TARGET.state(scope),feed.breeding,b);b.progress=TARGET.progress(record,feed.breeding,b);return {...x,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true}};
 const before=read(),plan=C.plan(cfg,before,before.observedAt);if(!a.ok||plan.kind!=='add'||plan.uid!==parent||plan.eggIndex!==k)throw Error('新版定向亲代计划不符 '+JSON.stringify({a,plan,b:before.breeding}));
 const altered=N.nurseryAdd({...plan,eggIndex:k+1},a.grant);if(altered.called!==false)throw Error('错误蛋序调用原生');
 const denied=C.plan(cfg,{...before,breeding:{...before.breeding,progress:before.breeding.progress.map(x=>({...x,remaining:0}))}},before.observedAt);if(denied.kind==='add')throw Error('已完成目标被加入');
 const r=N.nurseryAdd(plan,a.grant);if(!r.called||!r.ok)throw Error('定向真实亲代入驻未证 '+JSON.stringify({r,after:read()}));
 const after=read(),disk=runtime.savedCopy();after.observedAt=Math.max(before.observedAt+1,after.observedAt);if(C.verify(plan,before,after,after.observedAt).kind!=='verified'||!disk.pension.mons.some(x=>x.mon.uid===parent&&!x.sup))throw Error('定向亲代落盘回执不符');
 const original=JSON.stringify(s),egg=g.sandbox(JSON.parse(original),()=>{runtime.clock.raidTime=g.time()+240*60000;g.pensionTick(runtime.clock.raidTime);return g.S.pension.eggs[0]});if(egg?.pa?.uid!==parent||egg.k!==k||g.fixedRoll('egg',k,0)>=g.eggRate(egg)||JSON.stringify(s)!==original)throw Error('真实定向原生蛋与计划不符');
 return {altered,r,k,egg:{id:egg.id,shiny:true,parent:egg.pa.uid},page:T.App.current};
})()`);
console.log(JSON.stringify({directed,bridge:dp}));
// 已就位亲代的智能靛莓果：固定下一蛋与果后结果、真实保存、旧回执与错误参数均不可重发。
const fl=openHistoricalGame(file,fm,{originalBusiness:true,fullModules:true,clockFixture:true});
const fp=attach(fl,fs.readFileSync(file),{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','nursery-targets.js'],probeExpression:'PCG_NATIVE_NAVIGATION.nurseryCycle(["parent-authorized"],false,true)',ready:x=>x?.guestReady===true});
const fruit=fl.runJSON(`(()=>{const g=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_NURSERY_CYCLE,TARGET=PCG_NURSERY_TARGETS,s=g.S,scope=N.liveScope(),parent='parent-authorized',parents=[{uid:'ditto-authorized',manualDitto:true},{uid:parent}],feed=PCG_NURSERY_FEED.normalize({shinyReserve:1,shinyPolicy:'smart',breeding:{trainingParents:false,targets:[{id:4,quantity:1,parents:[parent],allowNormal:false}]}}),cfg={scope,enabled:true,queue:[],parents,mode:'breed',collectEggs:false,feed};
 const m=g.getMon(parent),d=g.pensionDitto(),sd=g.supportFor(d.id,g.supportRank(d)),spec={id:4,reg:g.regOf(m),sp:2,sd};let k=0;while(k<2000){const u=g.fixedRoll('egg',k,0);if(u>=g.eggRate(spec)&&u<g.eggRate({...spec,bx:1}))break;k++;}if(k>=2000)throw Error('无用果后闪合成蛋序');s.pension.laid=k;s.pension.tick=g.time();s.pension.egg=0;s.pension.eggGoal=240*60000;s.pension.bx=0;g.save();try{T.App.show('pokedex')}catch{}
 const a=N.nurseryArm(scope,[],false,parents,'breed',feed),read=()=>{const x=N.nurseryCycle(parents.map(x=>x.uid),false,true,{preview:true}),b=x.breeding,rec=TARGET.reconcile(TARGET.state(scope),feed.breeding,b);b.progress=TARGET.progress(rec,feed.breeding,b);return {...x,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true}};
 const before=read(),plan=C.plan(cfg,before,before.observedAt);if(!a.ok||plan.kind!=='feed'||plan.berry!=='belue-berry')throw Error('新版靛莓计划不符 '+JSON.stringify({a,plan,feed:before.feed,b:before.breeding}));
 const altered=N.nurseryFeed({...plan,reserve:0},a.grant);if(altered.called!==false||g.itemCount('belue-berry')!==4)throw Error('篡改保留库存被消费');
 const r=N.nurseryFeed(plan,a.grant);if(!r.ok||!r.called)throw Error('新版靛莓实际回执未证 '+JSON.stringify({r,after:read()}));
 const after=read(),disk=runtime.savedCopy();after.observedAt=Math.max(before.observedAt+1,after.observedAt);if(C.verify(plan,before,after,after.observedAt).kind!=='verified'||disk.items['belue-berry']!==3||disk.pension.bx!==1||T.App.current!=='pokedex')throw Error('新版靛莓落盘回执不符');
 if(N.nurseryFeed(plan,a.grant).called!==false||g.itemCount('belue-berry')!==3)throw Error('重复消费靛莓');
 const original=JSON.stringify(s),egg=g.sandbox(JSON.parse(original),()=>{runtime.clock.raidTime=g.time()+240*60000;g.pensionTick(runtime.clock.raidTime);return g.S.pension.eggs[0]});if(egg?.bx!==1||egg?.k!==k||egg?.pa?.uid!==parent||g.fixedRoll('egg',k,0)>=g.eggRate(egg)||JSON.stringify(s)!==original)throw Error('加果后原生蛋预测不符');
 runtime.clock.raidTime=s.pension.tick;s.pension.bx=0;g.save();const retry=N.nurseryArm(scope,[],false,parents,'breed',feed),next=read(),intent=C.plan(cfg,next,next.observedAt);if(intent.kind!=='feed')throw Error('缺少单次保存失败用例 '+JSON.stringify(intent));
 runtime.clock.saveDenied=true;const faulty=N.nurseryFeed(intent,retry.grant),replay=N.nurseryFeed(intent,retry.grant);runtime.clock.saveDenied=false;const persisted=runtime.savedCopy();if(faulty.called!==true||faulty.ok!==false||replay.called!==false||persisted.items['belue-berry']!==3)throw Error('保存失败或重发保护不符 '+JSON.stringify({faulty,replay,persisted: persisted.items}));
 return {altered,r,k,egg:{id:egg.id,shiny:true,bx:egg.bx},persistedStock:disk.items['belue-berry'],page:T.App.current,faulty,replay,failedDiskStock:persisted.items['belue-berry']};
})()`);
console.log(JSON.stringify({fruit,bridge:fp}));
// 催产果的三种原生时长和跨双胞胎蛋位；实际原生用果后重新保存并核对未孵蛋、预存靛莓和精确身份。
const am=JSON.parse(JSON.stringify(fm));am.pension.mons.push({mon:{id:113,uid:'hatch-support',level:100,rank:5,shiny:true,xp:0,reg:'kanto'},sup:1,at:am.lastTick,candy:0});
const al=openHistoricalGame(file,am,{originalBusiness:true,fullModules:true,clockFixture:true});
const ap=attach(al,fs.readFileSync(file),{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','nursery-targets.js'],probeExpression:'PCG_NATIVE_NAVIGATION.nurseryCycle(["parent-authorized"],false,true)',ready:x=>x?.guestReady===true});
const accel=al.runJSON(`(()=>{const g=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_NURSERY_CYCLE,s=g.S,scope=N.liveScope(),parents=[{uid:'ditto-authorized',manualDitto:true},{uid:'parent-authorized'}],keys=['berry-oran','berry-pecha','berry-sitrus'],goal=240*60000,steps=[];try{T.App.show('pokedex')}catch{}
 const setup=(key,progress,queued)=>{for(const z of keys)s.items[z]=z===key?4:0;s.pension.egg=progress;s.pension.eggGoal=goal;s.pension.bx=queued;s.pension.tick=g.time();s.pension.eggs=[];g.save();};
 const run=(key,progress,queued,fault=false)=>{setup(key,progress,queued);const feed=PCG_NURSERY_FEED.normalize({enabled:true,fruits:{[key]:1}}),cfg={scope,enabled:true,queue:[],parents,mode:'breed',collectEggs:false,feed},a=N.nurseryArm(scope,[],false,parents,'breed',feed),read=()=>({...N.nurseryCycle(parents.map(x=>x.uid),false,true,{preview:true}),operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true});
  const before=read(),intent=C.plan(cfg,before,before.observedAt);if(!a.ok||intent.kind!=='feed'||intent.berry!==key)throw Error('原生催产果计划不符 '+JSON.stringify({intent,feed:before.feed,b:before.breeding}));
  runtime.clock.saveDenied=fault;const r=N.nurseryFeed(intent,a.grant);runtime.clock.saveDenied=false;const disk=runtime.savedCopy();
  if(fault){const replay=N.nurseryFeed(intent,a.grant);if(r.called!==true||r.ok!==false||replay.called!==false||disk.items[key]!==4)throw Error('催产保存失败不可重发 '+JSON.stringify({r,replay}));return {key,fault,r,replay,stock:disk.items[key]};}
  const after=read();after.observedAt=Math.max(before.observedAt+1,after.observedAt);if(!r.ok||!r.called||C.verify(intent,before,after,after.observedAt).kind!=='verified'||disk.items[key]!==3||T.App.current!=='pokedex')throw Error('催产果实际回执不符 '+JSON.stringify({r,intent,after,disk:disk.pension}));return {key,progress:disk.pension.egg,twins:disk.pension.eggs[0]?.two?2:0,queued:disk.pension.bx??0,stock:disk.items[key],page:T.App.current};};
 for(const key of keys)steps.push(run(key,0,0));
 let k=0;while(k<2000&&g.fixedRoll('two',k,0)*100>=20)k++;if(k>=2000)throw Error('无合成双胞胎序号');s.pension.laid=k;
 const twins=run('berry-oran',goal-120000,2);if(twins.twins!==2||twins.queued!==0)throw Error('实际双胞胎未完整扣果 '+JSON.stringify(twins));steps.push(twins);
 steps.push(run('berry-pecha',0,0,true));return steps;
})()`);
console.log(JSON.stringify({accel,bridge:ap}));
}
if(!process.argv.includes('--bridge-only')&&!process.argv.includes('--support-only')){
// 定向单亲代自动切换：原有普通亲代无本轮闪蛋，下一目标自然闪，取回后重读同一蛋序再入驻；达标后释放亲代位。
const sm=JSON.parse(JSON.stringify(fm));sm.pension.mons.find(x=>x.mon.uid==='parent-authorized').mon.shiny=false;sm.mons.push({id:7,uid:'other-parent',level:100,rank:5,shiny:true,xp:0,reg:'kanto'});
const sl=openHistoricalGame(file,sm,{originalBusiness:true,fullModules:true,clockFixture:true});
const sp=attach(sl,fs.readFileSync(file),{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','nursery-targets.js'],probeExpression:'PCG_NATIVE_NAVIGATION.nurseryCycle(["parent-authorized","other-parent"])',ready:x=>x?.guestReady===true});
const swapped=sl.runJSON(`(()=>{const g=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_NURSERY_CYCLE,TARGET=PCG_NURSERY_TARGETS,s=g.S,scope=N.liveScope(),p='parent-authorized',q='other-parent',parents=[{uid:'ditto-authorized',manualDitto:true},{uid:p},{uid:q}],feed=PCG_NURSERY_FEED.normalize({breeding:{trainingParents:false,targets:[{id:4,quantity:1,parents:[p],allowNormal:false},{id:7,quantity:1,parents:[q],allowNormal:false}]}}),cfg={scope,enabled:true,queue:[],parents,mode:'breed',collectEggs:false,feed};
 const d=g.pensionDitto(),sd=g.supportFor(d.id,g.supportRank(d)),aSpec={id:4,reg:'kanto',sd},qSpec={id:7,reg:'kanto',sp:2,sd};let k=0;while(k<2000){const x=g.fixedRoll('egg',k,0);if(x>=g.eggRate(aSpec)&&x<g.eggRate(qSpec))break;k++;}if(k>=2000)throw Error('无定向切换合成蛋序');s.pension.laid=k;s.pension.tick=g.time();s.pension.egg=0;s.pension.eggGoal=240*60000;g.save();try{T.App.show('pokedex')}catch{}
 const a=N.nurseryArm(scope,[],false,parents,'breed',feed),read=()=>{const x=N.nurseryCycle(parents.map(x=>x.uid),false,false,{preview:true}),b=x.breeding,record=TARGET.reconcile(TARGET.state(scope),feed.breeding,b);b.progress=TARGET.progress(record,feed.breeding,b);return {...x,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true}};
 let before=read(),intent=C.plan(cfg,before,before.observedAt);if(!a.ok||intent.kind!=='remove'||intent.uid!==p||intent.replacement!==q||intent.eggIndex!==k)throw Error('定向切换计划不符 '+JSON.stringify({intent,b:before.breeding}));
 const wrong=N.nurseryReturn({...intent,replacement:'wrong'},null,a.grant);if(wrong.called!==false)throw Error('错误替补执行');
 const remove=N.nurseryReturn(intent,null,a.grant);let after=read();after.observedAt=Math.max(before.observedAt+1,after.observedAt);if(!remove.ok||C.verify(intent,before,after,after.observedAt).kind!=='verified')throw Error('旧亲代取回回执未证 '+JSON.stringify({remove,after}));
 before=after;intent=C.plan(cfg,before,before.observedAt);if(intent.kind!=='add'||intent.uid!==q||intent.eggIndex!==k)throw Error('重读同一蛋序后定向入驻失败 '+JSON.stringify(intent));
 const add=N.nurseryAdd(intent,a.grant);after=read();after.observedAt=Math.max(before.observedAt+1,after.observedAt);if(!add.ok||C.verify(intent,before,after,after.observedAt).kind!=='verified')throw Error('新亲代入驻回执未证 '+JSON.stringify({add,after}));
 runtime.clock.raidTime=g.time()+240*60000;g.pensionTick(runtime.clock.raidTime);g.save();const egg=s.pension.eggs[0];if(egg?.k!==k||egg?.pa?.uid!==q||g.fixedRoll('egg',k,0)>=g.eggRate(egg))throw Error('实际定向切换闪蛋不符');
 before=read();intent=C.plan(cfg,before,before.observedAt);if(intent.kind!=='remove'||intent.uid!==q||intent.reason!=='done')throw Error('定向目标待孵达标取回计划不符 '+JSON.stringify({intent,b:before.breeding}));
 const done=N.nurseryReturn(intent,null,a.grant);after=read();after.observedAt=Math.max(before.observedAt+1,after.observedAt);const disk=runtime.savedCopy();if(!done.ok||C.verify(intent,before,after,after.observedAt).kind!=='verified'||disk.pension.eggs[0]?.uid!==egg.uid||disk.pension.mons.some(x=>x.mon.uid===q)||!disk.mons.some(m=>m.uid===q)||T.App.current!=='pokedex')throw Error('达标亲代取回未证');return {k,wrong,remove,add,done,egg:{id:egg.id,shiny:true,parent:q},page:T.App.current};
})()`);
console.log(JSON.stringify({swapped,bridge:sp}));
}
if(!process.argv.includes('--swap-only')&&!process.argv.includes('--support-only')){
// 两种下一步：用原生固定序号提前安排可用果闪亲代，或自动模式明确消费一个普通过渡蛋后到达自然闪。
for(const bridgeMode of [false,true]){
 const mm=JSON.parse(JSON.stringify(dm));mm.items['belue-berry']=4;mm.items['berry-oran']=6;const ml=openHistoricalGame(file,mm,{originalBusiness:true,fullModules:true,clockFixture:true});
 const mp=attach(ml,fs.readFileSync(file),{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','nursery-targets.js'],probeExpression:'PCG_NATIVE_NAVIGATION.nurseryCycle(["parent-authorized"])',ready:x=>x?.guestReady===true});
 const result=ml.runJSON(`(()=>{const bridgeMode=${bridgeMode},g=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_NURSERY_CYCLE,TARGET=PCG_NURSERY_TARGETS,s=g.S,scope=N.liveScope(),parent='parent-authorized',parents=[{uid:'ditto-authorized',manualDitto:true},{uid:parent}],feed=PCG_NURSERY_FEED.normalize(bridgeMode?{enabled:true,fruits:{'berry-oran':1},breeding:{trainingParents:false,targets:[{id:4,quantity:1,parents:[parent],allowNormal:false}]}}:{shinyReserve:1,shinyPolicy:'smart',breeding:{trainingParents:false,targets:[{id:4,quantity:1,parents:[parent],allowNormal:false}]}}),mode=bridgeMode?'auto':'breed',cfg={scope,enabled:true,queue:[],parents,mode,collectEggs:false,feed};
 const d=g.pensionDitto(),sd=g.supportFor(d.id,g.supportRank(d)),spec={id:4,reg:'kanto',sp:2,sd};let k=0;while(k<2000){const u=g.fixedRoll('egg',k,0);if(u>=g.eggRate(spec)&&(bridgeMode?g.fixedRoll('egg',k+1,0)<g.eggRate(spec):u<g.eggRate({...spec,bx:1})))break;k++;}if(k>=2000)throw Error('无合成蛋序');s.pension.laid=k;s.pension.tick=g.time();s.pension.egg=0;s.pension.eggGoal=0;s.pension.bx=0;g.save();try{T.App.show('pokedex')}catch{}
 const a=N.nurseryArm(scope,[],false,parents,mode,feed),read=()=>{const x=N.nurseryCycle(parents.map(x=>x.uid),false,true,{preview:true}),b=x.breeding,rec=TARGET.reconcile(TARGET.state(scope),feed.breeding,b);b.progress=TARGET.progress(rec,feed.breeding,b);return {...x,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true}};
 const initial=read(),start=C.plan(cfg,initial,initial.observedAt);if(!a.ok||start.kind!=='add'||start.uid!==parent)throw Error('新版候选计划不符 '+JSON.stringify({start,bridgeMode,window:initial.eggWindowMs,b:initial.breeding}));
 const added=N.nurseryAdd(start,a.grant);if(!added.ok)throw Error('当前候选亲代未实际入驻');
 if(!bridgeMode){const v=read(),intent=C.plan(cfg,v,v.observedAt);if(intent.kind!=='feed'||intent.berry!=='belue-berry')throw Error('果闪候选入驻后未计划一颗果 '+JSON.stringify({intent,b:v.breeding,feed:v.feed}));const r=N.nurseryFeed(intent,a.grant);if(!r.ok||runtime.savedCopy().pension.bx!==1||g.itemCount('belue-berry')!==3)throw Error('果闪亲代后未确切落盘 '+JSON.stringify(r));return {mode:'berry-candidate',k,added,r,stock:g.itemCount('belue-berry'),page:T.App.current};}
 const produce=()=>{s.pension.egg=240*60000-120000;s.pension.tick=g.time();g.save();const v=read(),i=C.plan(cfg,v,v.observedAt);if(i.kind!=='feed'||i.berry!=='berry-oran')throw Error('普通过渡或自然目标催产未证 '+JSON.stringify({i,b:v.breeding,feed:v.feed}));const r=N.nurseryFeed(i,a.grant);if(!r.ok)throw Error('原生过渡催产未确认 '+JSON.stringify({r,i,view:read()}));};
 produce();produce();const eggs=runtime.savedCopy().pension.eggs.map(e=>({uid:e.uid,k:e.k,parent:e.pa?.uid,shiny:g.fixedRoll('egg',e.k,0)<g.eggRate(e)}));if(eggs.length!==2||eggs[0].k!==k||eggs[0].shiny||eggs[1].k!==k+1||!eggs[1].shiny||eggs.some(e=>e.parent!==parent)||g.itemCount('belue-berry')!==4||g.itemCount('berry-oran')!==4)throw Error('普通桥接未准确抵达自然闪 '+JSON.stringify(eggs));return {mode:'ordinary-bridge',k,added,eggs,stock:g.itemCount('berry-oran'),page:T.App.current};
 })()`);console.log(JSON.stringify({result,bridge:mp}));
}
}
if(!process.argv.includes('--swap-only')&&!process.argv.includes('--bridge-only')){
// 原生辅助位留置期内不可提前取回；玩家明确选新百变怪并退回旧个体，原生持有期届满后独立两次回执。
const rm=JSON.parse(JSON.stringify(fm));rm.mons.push({id:132,uid:'replacement-ditto',level:100,rank:5,shiny:false,xp:0,reg:'kanto'});
const rl=openHistoricalGame(file,rm,{originalBusiness:true,fullModules:true,clockFixture:true});
const rp=attach(rl,fs.readFileSync(file),{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','nursery-targets.js'],probeExpression:'PCG_NATIVE_NAVIGATION.nurseryCycle(["parent-authorized","replacement-ditto"])',ready:x=>x?.guestReady===true});
const replaced=rl.runJSON(`(()=>{const g=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_NURSERY_CYCLE,TARGET=PCG_NURSERY_TARGETS,s=g.S,scope=N.liveScope(),old='ditto-authorized',next='replacement-ditto',parent='parent-authorized',parents=[{uid:next,manualDitto:true},{uid:old,retireOnly:true},{uid:parent}],feed=PCG_NURSERY_FEED.normalize({breeding:{trainingParents:false,targets:[{id:4,quantity:1,parents:[parent],allowNormal:false}]}}),cfg={scope,enabled:true,queue:[],parents,mode:'breed',collectEggs:false,feed};
 const support=s.pension.mons.find(x=>x.mon.uid===old);support.at=g.time();s.pension.tick=g.time();s.pension.egg=0;s.pension.eggGoal=240*60000;g.save();try{T.App.show('pokedex')}catch{}
 const a=N.nurseryArm(scope,[],false,parents,'breed',feed),read=()=>{const x=N.nurseryCycle(parents.map(x=>x.uid),false,false,{preview:true}),b=x.breeding,rec=TARGET.reconcile(TARGET.state(scope),feed.breeding,b);b.progress=TARGET.progress(rec,feed.breeding,b);return {...x,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true}};
 const held=read(),planHeld=C.plan(cfg,held,held.observedAt);if(!a.ok||planHeld.kind!=='wait'||held.candidates.find(x=>x.uid===next)?.canReplaceSupport)throw Error('辅助原生持有期不应提前授权 '+JSON.stringify(planHeld));
 support.at=g.time()-(T.CONFIG.PENSION.SUPPORT_HOLD_MS??T.CONFIG.PENSION.SUPPORTS.eggs.hold*3600000)-1000;g.save();let before=read(),plan=C.plan(cfg,before,before.observedAt);if(plan.kind!=='remove'||plan.uid!==old||plan.role!=='support'||plan.replacement!==next)throw Error('已届满辅助取回计划不符 '+JSON.stringify({plan,c:before.candidates}));
 const wrong=N.nurseryReturn({...plan,replacement:'wrong'},null,a.grant);if(wrong.called!==false)throw Error('辅助替补非法调用');
 const remove=N.nurseryReturn(plan,null,a.grant);let after=read();after.observedAt=Math.max(before.observedAt+1,after.observedAt);if(!remove.ok||C.verify(plan,before,after,after.observedAt).kind!=='verified')throw Error('辅助取回未确认 '+JSON.stringify({remove,after}));
 before=after;plan=C.plan(cfg,before,before.observedAt);if(plan.kind!=='add'||plan.uid!==next||plan.role!=='support')throw Error('原生新辅助入驻计划不符 '+JSON.stringify({plan,b:before.breeding}));
 const add=N.nurseryAdd(plan,a.grant);after=read();after.observedAt=Math.max(before.observedAt+1,after.observedAt);const disk=runtime.savedCopy();if(!add.ok||C.verify(plan,before,after,after.observedAt).kind!=='verified'||!disk.pension.mons.some(x=>x.sup&&x.mon.uid===next)||!disk.mons.some(x=>x.uid===old)||!disk.pension.mons.some(x=>!x.sup&&x.mon.uid===parent)||T.App.current!=='pokedex')throw Error('新辅助原生落盘未确认 '+JSON.stringify({add,after}));return {heldRefused:true,wrong,remove,add,page:T.App.current,parentRetained:true};
})()`);console.log(JSON.stringify({replaced,bridge:rp}));
}
