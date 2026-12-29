// 使用五版完整原生 Game 和真实生产预测/收蛋回执，跨时间推进合成存档，不读取玩家信息。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const {openHistoricalGame}=require('./historical-game-harness.cjs');
const builds=['443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417','ce02d6d06a'],t=1700000000000;
function fixture(){
 const mon=(id,uid,shiny=false)=>({id,uid,level:40,xp:0,rank:0,reg:'kanto',shiny,caughtAt:t-86400000});
 return {v:2,trainer:{id:42,since:1700000000,name:'synthetic-history'},lastTick:t,wildN:100,stats:{hatched:0},mons:[mon(10,'starter'),mon(1,'bulb'),mon(7,'squirt',true),mon(132,'ditto')],team:['starter'],road:['starter'],items:{'belue-berry':4,'berry-oran':9},money:100000,dex:{},seen:{},
 pension:{laid:18,open:{slots:4,eggs:2},tick:t,egg:240*60000-300000,eggGoal:240*60000,eggs:[],mons:[]},adv:{chapter:0,unlocked:1,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}};
}
function scenario(){
 const must=(ok,detail)=>{if(!ok)throw Error(build+': '+detail);};
 const g=T.Game,P=PCG_NURSERY_TARGET_PREDICTION,E=PCG_NATIVE_PREDICTION_CONTRACT,C=PCG_NURSERY_CYCLE;
 const read=!!E.egg(raw),outproof=E.eggOutcome(raw);must(read&&outproof&&E.eggOutcomeRuntime(T,outproof),'历史原生闭包没有通过');
 // 原生只读最小能力：显式传入时间，排除默认时钟取值。严格跨越边界；不把读证明当执行授权。
 const probeEgg=Object.freeze({hatchAt:1700000000100}),preReady=JSON.stringify(g.S);
 const readyBoundary=[-1,0,1].map(delta=>g.eggReady(probeEgg,probeEgg.hatchAt+delta));
 must(JSON.stringify(readyBoundary)==='[false,true,true]'&&preReady===JSON.stringify(g.S),'真实就绪边界或只读性不符');
 const rows=[];
 for(const serial of [6,18])for(const reverse of [false,true])for(const queued of [false,true]){
  const fixture=JSON.parse(save);fixture.pension.laid=serial;runtime.restore(JSON.stringify(fixture));const s=g.S,p=s.pension,keys=reverse?['squirt','bulb']:['bulb','squirt'];
  const ctx={save:s,game:g,config:T.CONFIG,cloud:T.Cloud,forms:T.FORMS,specials:T.SPECIALS,scope:'synthetic-history',expectedBuild:null,readPrediction:read,readFamily:E.family(T,s),clockSure:T.Clock?.sure===true,parentUids:[...keys].reverse()};
  const empty=P.project(ctx);must(!empty.actualParentKnown&&p.eggs.length===0,'空培育位');
  const noParent=g.itemCount('berry-oran');must(g.usePensionBerry('berry-oran')===null&&g.itemCount('berry-oran')===noParent,'无亲代扣果');
  for(const who of ['ditto',...keys]){const m=g.getMon(who),r=g.toPension(who);must(r?.mon===m&&!s.mons.includes(m)&&p.mons.filter(x=>x.mon===m).length===1,'入驻回读 '+who);}
  const stock=g.itemCount('belue-berry');if(queued)must(g.feedDittoBerry()===true&&g.itemCount('belue-berry')===stock-1&&p.bx===1,'原生靛莓入队');
  const before=JSON.stringify(s),first=P.project(ctx),forecast=globalThis.PCG_NATIVE_NAVIGATION?PCG_NATIVE_NAVIGATION.nurseryFuture(ctx.parentUids,2):P.future(ctx,2);must(first.known&&first.actualParentKnown&&forecast.known&&!first.executionVerified&&before===JSON.stringify(s),'预测未证/写入/误授权');
  const result=g.usePensionBerry('berry-oran'),one=result?.eggs?.[0];
  must(one&&p.eggs[0]===one&&one.pa.uid===first.actualParentUid&&one.k===first.eggIndex&&g.itemCount('berry-oran')===noParent-1&&!p.bx,'首枚/选亲/消费不符');
  must((one.bx===1)===queued&&g.hatchEgg(one.uid)===null&&p.eggs.includes(one),'过早收蛋');
  const second=P.project(ctx);
  runtime.clock.raidTime=one.hatchAt;g.pensionTick();const two=p.eggs[1];
  must(two&&p.eggs.length===2&&two.k===one.k+1&&two.pa.uid===second.actualParentUid,'满槽/第二枚不同');
  const pre=g.itemCount('berry-oran');must(g.usePensionBerry('berry-oran')===null&&g.itemCount('berry-oran')===pre&&p.eggs.length===2,'满槽扣果');
  const actual=g.pensionLayers().map(x=>x.mon.uid);must(JSON.stringify(actual)===JSON.stringify(keys),'顺序不符');
  const results=[];
  for(const [i,egg] of [one,two].entries()){
   runtime.clock.raidTime=egg.hatchAt;const old=s.mons.map(m=>m.uid),n=s.stats.hatched,r=g.hatchEgg(egg.uid),f=forecast.rows[i].opportunities.find(o=>o.uid===egg.pa.uid);
   must(r?.mon&&C.hatchReceipt(old,s,egg,r)&&!p.eggs.some(x=>x.uid===egg.uid)&&s.stats.hatched===n+1,'确切入包或重复去向未证');
   must(f?.eggId===r.mon.id&&f.shiny===r.mon.shiny&&forecast.rows[i].eggIndex===egg.k,'预测和真实孵化不符');
   must(g.hatchEgg(egg.uid)===null&&s.stats.hatched===n+1,'同一 UID 再调用不应重发');
   results.push({parent:egg.pa.uid,eggId:r.mon.id,serial:egg.k,shiny:r.mon.shiny,duplicate:r.duplicate===true});
  }
  const retired=g.fromPension(keys[0]);must(retired?.mon?.uid===keys[0]&&s.mons.includes(retired.mon)&&!p.mons.some(x=>x.mon.uid===keys[0]),'取回库存未确认');
  rows.push({reverse,queued,slots:2,fullRefused:true,earlyRefused:true,repeatRefused:true,retired:true,results});
 }
 must(rows.some(r=>r.results.some(e=>e.shiny)),'未覆盖真实异色结果');
 runtime.restore(save);const s=g.S,p=s.pension,context={save:s,game:g,config:T.CONFIG,cloud:T.Cloud,forms:T.FORMS,specials:T.SPECIALS,scope:'synthetic-history',expectedBuild:null,readPrediction:read,readFamily:E.family(T,s),clockSure:T.Clock?.sure===true,parentUids:[]};
 const a=g.giftEgg(490),b=g.giftEgg(490,g.time(),null,false,true);must(a&&b&&a.uid!==b.uid,'真实原生锁闪赠礼未得');
 const states=P.project(context).eggs.map(x=>x.shinyState),pending=g.giftEgg(490,g.time(),null,true);
 must(states[0]==='ordinary'&&states[1]==='shiny'&&pending?.waiting&&P.future(context,2).known===false,'锁闪、显式赠礼、待入槽须分开');
 const gifts=[];for(const egg of [a,b]){runtime.clock.raidTime=egg.hatchAt;const old=s.mons.map(m=>m.uid),r=g.hatchEgg(egg.uid);
  must(r?.mon&&C.hatchReceipt(old,s,egg,r)&&r.mon.shiny===(egg===b)&&p.eggs.every(x=>x.uid!==egg.uid),'原生锁闪赠礼真实孵化不同');
  gifts.push(r.mon.shiny);}
 // 独立的 12 行原生连续跨槽回放：未来表只读，随后逐次用真实产蛋/孵化作为结果 oracle。
 runtime.restore(save);const deep=g.S,pen=deep.pension,bridge=globalThis.PCG_NATIVE_NAVIGATION;
 for(const u of ['ditto','squirt','bulb'])must(g.toPension(u)?.mon?.uid===u,'长序列入驻');
 const ids=['bulb','squirt'],longCtx={...context,save:deep,parentUids:ids,readFamily:E.family(T,deep)};
 const table=bridge?bridge.nurseryFuture(ids,12):P.future(longCtx,12);must(table?.known&&table.rows.length===12,'未来表12行不可读');
 must(g.usePensionBerry('berry-oran')?.eggs.length===1,'长序列首枚');
 const series=[];
 for(let i=0;i<12;i++){
  if(!pen.eggs.length){runtime.clock.raidTime+=T.CONFIG.PENSION.EGG_MIN*60000;g.pensionTick();}
  const egg=pen.eggs[0];must(!!egg,'缺少长序列原生蛋');const r=table.rows[i],q=r.opportunities.find(x=>x.uid===egg.pa.uid);
  runtime.clock.raidTime=egg.hatchAt;const old=deep.mons.map(m=>m.uid),result=g.hatchEgg(egg.uid);
  must(q?.deterministic&&r.eggIndex===egg.k&&q.eggId===result?.mon?.id&&q.shiny===result.mon.shiny,'12枚预报与真实孵化不符');
  const guarded=result.duplicate===true&&result.mon.shiny;
  must(C.hatchReceipt(old,deep,egg,result)===!guarded,'完整长序列回执不符');
  series.push({serial:egg.k,id:egg.id,parent:egg.pa.uid,shiny:result.mon.shiny,duplicate:result.duplicate===true});
 }
 let grant=null;
 if(bridge){
  const report=bridge.compatStatus()?.capabilities?.find(cap=>cap.capability==='nurseryExecute');
  must(bridge.nurseryFuture([],2)?.known===true,'空名单读取失败');
  must(bridge.nurseryFuture([],2)?.rows.every(r=>!r.opportunities.length),'空名单虚构亲代');
  must(!!report&&report.state!=='verified','留出版本不能因只读预测获得执行授权');
  const scope=table.scope,arm=bridge.nurseryArm(scope,[],true,[],'auto');must(arm?.ok===true&&arm.readOnly===true,'实际持久级执行用入口意外给出写授权');
  const live=pen.eggs[0];must(!!live,'需留一个真实蛋位');runtime.clock.raidTime=live.hatchAt;
  const old=JSON.stringify(deep),deny=bridge.nurseryEggAction({kind:'collect',uid:live.uid,scope,residentUids:pen.mons.map(x=>x.mon.uid),eggUids:pen.eggs.map(x=>x.uid),hatched:deep.stats.hatched},arm.grant);
  must(deny?.called===false&&JSON.stringify(deep)===old,'未知版不应调用真实原生写入');bridge.nurseryDisarm(arm.grant);
  grant={readOnly:arm.readOnly,called:deny.called,state:report.state};
 }
 return {sha:build,rows,gifts,readyBoundary,originalDocument:true,throughBridge:!!bridge,series,grant};
}
function knownScenario(packed=false,localProof=false){
 const must=(v,m)=>{if(!v)throw Error(build+': '+m);},b=PCG_NATIVE_NAVIGATION,g=T.Game,c=PCG_NURSERY_CYCLE;
 const fixture=JSON.parse(save);fixture.pension.open.slots=1;runtime.restore(JSON.stringify(fixture));const s=g.S,p=s.pension;
 must(T.Clock.sure&&T.TabLock.mine()&&T.App.current==='adventure','未得到真实场景、原生时钟与页锁');
 const egg=g.giftEgg(490);must(egg&&runtime.savedCopy().pension.eggs.some(x=>x.uid===egg.uid),'原生赠蛋保存');
 const dt=egg.hatchAt-g.time();runtime.clock.raidTime+=dt;runtime.clock.time+=dt;
 const queue=[{uid:'bulb',target:100},{uid:'squirt',target:100}],ids=queue.map(x=>x.uid),state=()=>b.nurseryCycle(ids,true);
 const at=state(),scope=at.scope,grant=b.nurseryArm(scope,queue,true,[],'train');
 must(grant.ok===true&&grant.readOnly===false,'没有实际写凭证 '+JSON.stringify(grant));
 const records=[];
 let cfg={scope,queue,parents:[],mode:'train',collectEggs:true,enabled:true,feed:PCG_NURSERY_FEED.normalize()};
 const intent=()=>{const v=state();return c.plan(cfg,{...v,operationIdle:true,userIdle:true,trackingIdle:true,offlineIdle:true},v.observedAt);};
 const collect=intent();must(collect.kind==='collect'&&collect.uid===egg.uid,'真实桥未计划收取 '+JSON.stringify(collect));
 if(packed)runtime.clock.saveFailuresLeft=1;
 const old=s.stats.hatched,oldSavedAt=g.savedAt,got=b.nurseryEggAction(collect,grant.grant),st=runtime.savedCopy();
 if(packed)must(runtime.clock.saveFailuresLeft===0&&JSON.parse(runtime.getSaveRaw(T.CONFIG.SAVE_KEY)).fmt===2&&g.saveFailed===false,'原生压缩落盘回退未实际触发');
 must(got?.called&&got.ok&&got.uid===egg.uid&&st.stats.hatched===old+1&&!st.pension.eggs.some(x=>x.uid===egg.uid)&&st.mons.filter(x=>x.uid===egg.uid&&x.id===490).length===1,'收蛋或原生存储回读失败 '+JSON.stringify(got));
 must(b.nurseryEggAction(collect,grant.grant)?.called===false&&s.stats.hatched===old+1,'重复收取进入原生');
 records.push('collect','saved','replay-refused');
 const collectSavedAtSameMs=oldSavedAt===g.savedAt;
 const add=intent();must(add.kind==='add'&&add.uid==='bulb','未计划首个入驻 '+JSON.stringify({add,v:state().candidates}));
 const gotA=b.nurseryAdd(add,grant.grant),savedA=runtime.savedCopy();must(gotA?.called&&gotA.ok&&p.mons[0].mon.uid===add.uid&&savedA.pension.mons[0].mon.uid===add.uid&&!savedA.mons.some(m=>m.uid===add.uid),'首个入驻回读失败 '+JSON.stringify(gotA));
 records.push('add','saved');
 const q2=[{uid:'bulb',target:35},{uid:'squirt',target:100}];cfg={...cfg,queue:q2};
 const next=b.nurseryArm(scope,q2,true,[],'train');must(next.ok&&!next.readOnly&&next.grant!==grant.grant,'重设目标后凭证不对');
 const remove=intent();must(remove.kind==='remove'&&remove.uid==='bulb','未计划到级取回 '+JSON.stringify(remove));
 const back=b.nurseryReturn(remove,35,next.grant),savedB=runtime.savedCopy();must(back?.called&&back.ok&&!savedB.pension.mons.some(x=>x.mon.uid==='bulb')&&savedB.mons.filter(m=>m.uid==='bulb').length===1,'真实取回失败 '+JSON.stringify(back));
 const swap=intent();must(swap.kind==='add'&&swap.uid==='squirt','应轮候补 '+JSON.stringify(swap));
 const ongoing=b.nurseryAdd(swap,next.grant),savedC=runtime.savedCopy();must(ongoing?.called&&ongoing.ok&&savedC.pension.mons[0].mon.uid==='squirt'&&!savedC.mons.some(m=>m.uid==='squirt'),'轮换候补保存失败 '+JSON.stringify(ongoing));
 records.push('return','saved','replacement','saved');
 b.nurseryDisarm(next.grant);runtime.restore(JSON.stringify(savedC));
 must(g.S.pension.mons[0].mon.uid==='squirt'&&!g.S.mons.some(m=>m.uid==='squirt'),'持久化后重新载入库存不同');
 const fresh=JSON.parse(save);fresh.pension.open.slots=2;runtime.restore(JSON.stringify(fresh));const pen=g.S.pension;
 const parents=[{uid:'ditto'},{uid:'squirt'}],parentIds=parents.map(x=>x.uid);
 const feed=PCG_NURSERY_FEED.normalize({enabled:true,fruits:{'berry-oran':8}});
 const breedCfg={scope,mode:'breed',enabled:true,queue:[],parents,feed,collectEggs:true};
 const arm=b.nurseryArm(scope,[],true,parents,'breed',feed);must(arm?.ok&&!arm.readOnly,'亲代写授权失败 '+JSON.stringify(arm));
 const nestPlan=()=>{const x=b.nurseryCycle(parentIds,true,true);return c.plan(breedCfg,{...x,userIdle:true,operationIdle:true,trackingIdle:true,offlineIdle:true},x.observedAt);};
 for(const uid of ['squirt','ditto']){const i=nestPlan();must(i.kind==='add'&&i.uid===uid,'真实入驻亲代顺序不符 '+JSON.stringify(i));
  const r=b.nurseryAdd(i,arm.grant),saved=runtime.savedCopy();must(r?.ok&&r.called&&saved.pension.mons.filter(m=>m.mon.uid===uid).length===1&&!saved.mons.some(m=>m.uid===uid),'原生亲代未入驻 '+JSON.stringify(r));}
 const before=pen.laid,i=nestPlan();must(i.kind==='feed'&&i.berry==='berry-oran','真实喂果未计划 '+JSON.stringify(i));
 const r=b.nurseryFeed(i,arm.grant),last=runtime.savedCopy(),newEgg=pen.eggs[0];
 must(r?.called&&r.ok&&newEgg?.pa?.uid==='squirt'&&last.pension.eggs[0]?.uid===newEgg.uid&&last.pension.laid===before+1&&last.items['berry-oran']===8,'真实催蛋及保存失败 '+JSON.stringify(r));
 must(nestPlan().kind==='wait','达到保留库存仍未停止');
 b.nurseryDisarm(arm.grant);runtime.restore(JSON.stringify(last));must(g.S.pension.eggs[0].uid===newEgg.uid&&g.itemCount('berry-oran')===8,'重载后蛋/库存不符');
 records.push('save-reloaded','parent-seated','ditto-seated','feed','egg-saved','reserve-held','egg-reloaded');
 if(localProof){
  runtime.restore(save);const q=[{uid:'bulb',target:100}],scope2=b.nurseryCycle(['bulb']).scope;
  const req=()=>{const s=b.nurseryCycle(['bulb']);return c.plan({scope:scope2,queue:q,parents:[],enabled:true,mode:'train',collectEggs:false,feed:PCG_NURSERY_FEED.normalize()},{...s,userIdle:true,operationIdle:true,trackingIdle:true,offlineIdle:true},s.observedAt)};
  const plan=req(),permission=b.nurseryArm(scope2,q,false,[],'train');must(plan.kind==='add'&&permission.ok&&!permission.readOnly,'准备原生 sandbox 负例');
  const projection=()=>JSON.stringify([g.S.trainer.id,g.S.mons,g.S.pension,g.S.items,g.S.stats.hatched]),original=g.S,before=projection(),diskBefore=runtime.getSaveRaw(T.CONFIG.SAVE_KEY);
  const shadow=JSON.parse(JSON.stringify(g.S)),sandbox=g.sandbox(shadow,()=>({actual:g.inSandbox(),called:b.nurseryAdd(plan,permission.grant)?.called,
   receipt:PCG_NATIVE_EXECUTION_COMPAT.localReceipt(T,g.S,s=>String(s.trainer.id),s=>s.pension)}));
  must(sandbox.actual===true&&sandbox.called===false&&sandbox.receipt===false&&g.S===original&&projection()===before&&runtime.getSaveRaw(T.CONFIG.SAVE_KEY)===diskBefore,'真实原生模拟存档跨入写入口 '+JSON.stringify(sandbox));
  const nextPlan=req(),rearmed=b.nurseryArm(scope2,q,false,[],'train');must(rearmed.ok&&!rearmed.readOnly&&nextPlan.kind==='add','退出正常原生模拟后未恢复独立授权');
  let called=0;const actual=g.toPension;let sealed=false;try{g.toPension=()=>{called++;return null;};
   if(g.toPension===actual){const d=Object.getOwnPropertyDescriptor(g,'toPension');must(!d.writable&&!d.configurable,'同名赋值未成功但原生方法并未封存');sealed=true;}
   else must(b.nurseryAdd(nextPlan,rearmed.grant)?.called===false&&called===0&&g.S===original&&projection()===before&&runtime.getSaveRaw(T.CONFIG.SAVE_KEY)===diskBefore,'实际同名换方法仍可消费');
  }finally{if(g.toPension!==actual)g.toPension=actual;}
  b.nurseryDisarm(rearmed.grant);
  records.push('real-sandbox-refused','sandbox-receipt-refused',sealed?'official-native-method-sealed':'real-method-replacement-refused');
 }

 return {grant:'生产 nurseryArm 颁发',nativeClock:T.Clock.sure,receipt:true,packed,collectSavedAtSameMs,records};
}
function persistenceFault(nativeOnly=false){
 const must=(v,m)=>{if(!v)throw Error(build+': '+m);},b=PCG_NATIVE_NAVIGATION,g=T.Game,c=PCG_NURSERY_CYCLE;
 const rows=[];
 for(const kind of ['collect','add','remove','feed'])for(const failure of ['quota','held']){
  const initial=JSON.parse(save);initial.pension.open.slots=2;runtime.clock.saveDenied=false;g.holdSave(false);runtime.restore(JSON.stringify(initial));g.save();
  let queue=[{uid:'bulb',target:100}],parents=[],mode='train',egg=null,feed=PCG_NURSERY_FEED.normalize();
  if(kind==='collect'){egg=g.giftEgg(490);const dt=egg.hatchAt-g.time();runtime.clock.raidTime+=dt;runtime.clock.time+=dt;}
  if(kind==='remove'){must(g.toPension('bulb'),'准备取回');queue=[{uid:'bulb',target:35}];}
  if(kind==='feed'){must(g.toPension('squirt')&&g.toPension('ditto'),'准备催果');queue=[];parents=[{uid:'squirt'},{uid:'ditto'}];mode='breed';feed=PCG_NURSERY_FEED.normalize({enabled:true,fruits:{'berry-oran':8}});}
  must(T.Clock.sure&&T.TabLock.mine()&&g.saveFailed===false,'夹具未处于原生可写状态');
  const state=()=>b.nurseryCycle([...queue,...parents].map(x=>x.uid),true,true),base=state(),scope=base.scope;
  const arm=b.nurseryArm(scope,queue,true,parents,mode,feed);must(arm?.ok&&arm.readOnly===nativeOnly,'实际原生授权模式不符');
  const cfg={scope,queue,parents,mode,collectEggs:true,enabled:true,feed},i=nativeOnly?{kind,uid:kind==='collect'?egg.uid:kind==='feed'?'ditto':'bulb',scope,berry:kind==='feed'?'berry-oran':undefined}:c.plan(cfg,{...base,userIdle:true,operationIdle:true,trackingIdle:true,offlineIdle:true},base.observedAt);
  must(i.kind===kind,JSON.stringify(i));const old=JSON.stringify(runtime.savedCopy()),liveBefore=JSON.stringify(g.S);
  if(failure==='quota')runtime.clock.saveDenied=true;else g.holdSave(true);
  const call=()=>kind==='collect'?b.nurseryEggAction(i,arm.grant):kind==='add'?b.nurseryAdd(i,arm.grant):kind==='remove'?b.nurseryReturn(i,35,arm.grant):b.nurseryFeed(i,arm.grant);
  let result;
  if(nativeOnly){
   // 独立原生 oracle 仅运行内存合成档；不能给正式插件颁发或替换写凭证。
   must(call()?.called===false,'未登记原生写入意外获授权');
   if(kind==='collect')result=g.hatchEgg(i.uid);
   if(kind==='add')result=g.toPension(i.uid);
   if(kind==='remove')result=g.fromPension(i.uid);
   if(kind==='feed'){result=g.usePensionBerry(i.berry);g.save();}
  }else result=call();
  const same=JSON.stringify(runtime.savedCopy())===old;
  must(same&&JSON.stringify(g.S)!==liveBefore,'未成功构造原生落盘故障 '+kind+'/'+failure);
  if(failure==='quota')must(g.saveFailed===true,'原生未报告本地配额故障');
  if(failure==='held')must(g.saveFailed===false,'持有保存与失败混淆');
  if(nativeOnly)must(result&&!PCG_NATIVE_EXECUTION_COMPAT.localReceipt(T,g.S,s=>String(s.trainer.id),s=>s.pension),'未持久化的实际原生结果通过本地回执');
  else must(result?.called&&result.ok===false,'实际未落盘但声明成功 '+kind+'/'+failure+' '+JSON.stringify(result));
  must(call()?.called===false,'不能以旧凭证触发重复执行');
  rows.push({kind,failure,called:!nativeOnly,ok:false,oracleOnly:nativeOnly,saveFailed:g.saveFailed,unchangedLocal:true});
  runtime.clock.saveDenied=false;g.holdSave(false);runtime.restore(old);
 }
 return {rows};
}
function wireRead(){
 const g=T.Game,wire=T.SaveWire,key=T.CONFIG.SAVE_KEY,live=JSON.stringify(g.S);
 const raw=runtime.getSaveRaw(key),sample=JSON.parse(live),packed=wire.pack(sample),decoded=wire.unpack(JSON.parse(JSON.stringify(packed)));
 if(packed.fmt!==2||!decoded?.trainer||decoded.trainer.id!==g.S.trainer.id||decoded.trainer.since!==g.S.trainer.since||
    JSON.stringify(decoded.mons.map(m=>[m.uid,m.id,m.level,m.xp]))!==JSON.stringify(g.S.mons.map(m=>[m.uid,m.id,m.level,m.xp]))||
    JSON.stringify(g.S)!==live||runtime.getSaveRaw(key)!==raw)throw Error(build+': SaveWire 本地独立解包改变存档或身份');
 return {readOnly:true,packed:true,liveUnchanged:true,storageUnchanged:true};
}
function run(dir,bridge=false,only=null,knownWrites=false,settled=false,fault=false,packed=false,nativeOnly=false,wireOnly=false,localWrites=false){
 assert(dir,'需传入公开历史原包目录');if(nativeOnly||localWrites)assert.equal(only,'ce02d6d06a','独立指定未登记 ce02');
 if(only)assert(builds.includes(only));for(const b of only?[only]:builds){
  if(knownWrites&&!nativeOnly&&!localWrites&&b==='ce02d6d06a'){if(only)throw Error('ce02 未登记，不可测试为已审核写权限');continue;}
  const file=path.join(dir,'app.'+b+'.js'),lab=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,clockFixture:knownWrites||wireOnly,officialEvolutionFreeze:localWrites,modules:knownWrites?['nursery-targets.js','nursery-feed.js']:bridge?[]:['native-prediction-contract.js','nursery-target-prediction.js','nursery-cycle.js']});
  if(localWrites)assert.equal(lab.runJSON('(()=>{T.App.__historyFreeze();return Object.isFrozen(T.CONFIG.PENSION)&&Object.isFrozen(T.Game.DEX)})()'),true,'官方原生冻结未实际生效');
  const transport=bridge||knownWrites?require('./historical-bridge-harness.cjs').attach(lab,fs.readFileSync(file),{holdout:!knownWrites,...(localWrites?{modules:['native-evolution-proof-data.js'],probeExpression:'(PCG_NATIVE_NAVIGATION.nurseryCycle([],true),PCG_NATIVE_NAVIGATION.compatStatus())',ready:r=>r?.capabilities?.some(c=>c.capability==="nurseryExecute"&&c.state==="verified")||r?.phase==='complete'}:{}),...(settled?{probeExpression:'(PCG_NATIVE_NAVIGATION.nurseryFuture([],2), PCG_NATIVE_NAVIGATION.compatStatus())',ready:r=>r?.phase==='complete'}:{})}):undefined;
  if(bridge&&!knownWrites&&!settled)assert.equal(transport.digestCount,1,'未来蛋不应等待无关执行链完成');
  const result=lab.runJSON('('+(wireOnly?wireRead:fault?persistenceFault:knownWrites?knownScenario:scenario).toString()+')('+JSON.stringify(nativeOnly||packed)+','+JSON.stringify(localWrites)+')');if(settled)assert.equal(result.grant?.state,'paused','整包合同完成后仍不可写');console.log(JSON.stringify({sha256:lab.sha,transport,...result}));
 }
}
// 只静态修改两份公开组件的隔离文本来检验合同拒绝，不运行任何变更后的游戏。
async function localMutants(dir){
 require('../native-evolution-proof-data.js');
 const C=require('../native-execution-compat.js'),fs=require('node:fs'),crypto=require('node:crypto');
 const file=path.join(dir,'app.ce02d6d06a.js'),bytes=fs.readFileSync(file);
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),'ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171');
 const source=bytes.toString('utf8');
 // 数据需早于兼容器加载；这里使用同进程缓存中已按生产顺序加载的模块。
 const read=async code=>{let p;await C.evolutionModules(code,{yielding:false,onNursery:proof=>p=proof});return p;};
 const proof=await read(source);assert(proof,'真实基线未匹配');
 const target=proof.game.toPension,changed=target.replace(/if\((\w+)\.team\.includes\((\w+)\)\)/,'if(!$1.team.includes($2))');
 assert(changed!==target&&source.split(target).length===2);
 assert.equal(await read(source.replace(target,changed)),undefined,'反转原生队伍限制仍可通过合同');
 const cloud=source.indexOf('.Cloud=function(){'),end=source.indexOf('return Gi}()',cloud);
 assert(cloud>0&&end>cloud);
 const body=source.slice(cloud,end),newBody=body.replace('Me.error?.message!=="moved"','Me.error?.message!=="moved-test"');
 assert.notEqual(newBody,body);
 assert(await read(source.slice(0,cloud)+newBody+source.slice(end)),'无关云恢复分支变化不应冻结本地同步培育合同');
 console.log(JSON.stringify({actualBaseline:true,changedNativeRosterDenied:true,unrelatedCloudRecoveryAllowedForLocalProof:true,modifiedSourcesExecuted:false}));
}
if(require.main===module)if(process.argv.includes('--local-mutants'))localMutants(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});else run(process.argv[2],(process.argv.includes('--bridge')||process.argv.includes('--settled')),process.argv.find(x=>x.startsWith('--build='))?.slice(8),(process.argv.includes('--known-writes')||process.argv.includes('--fault')||process.argv.includes('--native-fault')||process.argv.includes('--local-writes')),process.argv.includes('--settled'),(process.argv.includes('--fault')||process.argv.includes('--native-fault')),process.argv.includes('--packed'),process.argv.includes('--native-fault'),process.argv.includes('--wire-read'),process.argv.includes('--local-writes'));module.exports={fixture,scenario,run};
