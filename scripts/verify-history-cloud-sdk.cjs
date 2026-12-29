// 固定 ce02 的真实 SDK 认证通知与原生 Cloud 迁移回执。仅合成账号及内存传输；无真实登录。
'use strict';
const assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs');
const {fixture}=require('./verify-historical-nursery.cjs');
async function scenario(){
 const check=(v,m)=>{if(!v)throw Error(m)},g=T.Game,h=T.Cloud.__migrationFixture,p=sdkProbe;
 const flush=async(pred,label)=>{for(let i=0;i<300&&!pred();i++)await Promise.resolve();check(pred(),'未观察到 '+label)};
 let initError=null;try{T.Cloud.init()}catch(e){initError=String(e?.stack||e)}
 check(!initError,'真实 Cloud.init 未完成 '+initError);
 const sdkIn=async(which,id)=>{const r=await p.signin(which,id);check(!r.error,'SDK 认证夹具错误');await flush(()=>T.Cloud.user?.id===id,'真实 Cloud auth 回调: '+id)};
 const sdkOut=async(which)=>{const r=await p.signout(which);check(!r.error,'SDK 登出夹具错误');await flush(()=>!T.Cloud.user,'真实 Cloud 登出回调')};
 const state=()=>({owner:T.Cloud.user?.id??null,binding:h.binding(),pushedAt:T.Cloud.pushedAt,saveState:T.Cloud.saveState,active:h.active()});
 // 插件可用的最小观察信号：Cloud.on、原生 Cloud.user 对象身份、trainer 归属和标签锁。
 // 仅测试内存世代，不接管 SDK/网络，不把 saveState 或 pushedAt 当作指定请求确认。
 const observe=()=>{const initial=T.Cloud.user;let prev=initial,id=initial?.id??null,epoch=0,saveRef=g.S,saveEpoch=0;
  const update=()=>{const u=T.Cloud.user,next=u?.id??null;if(id!==next||prev!==u){epoch++;id=next;prev=u}};
  const stop=T.Cloud.on(update),sample=()=>{update();if(saveRef!==g.S){saveEpoch++;saveRef=g.S;}return {epoch,id,saveEpoch,trainer:g.S.trainer.id,since:g.S.trainer.since,own:T.TabLock.mine()===true,inSandbox:typeof g.inSandbox==='function'?g.inSandbox():null}};
  return {sample,stop};};
 const monitor=observe();await sdkIn(1,'synthetic-A');h.readySDK();
 // 模拟已经完成初始云检查后的稳定本地游戏，保留真实 Game/Cloud.save。
 Object.defineProperty(T.Clock,'sure',{configurable:true,get:()=>true});
 g.S.items['rare-candy']=2;const m=g.getMon('starter');m.level=4;
 check(g.useItem('starter','rare-candy')&&!g.saveFailed,'原生本地消费未成功');
 g.load();const afterLocal={trainer:g.S.trainer.id,level:g.getMon('starter').level,stock:g.itemCount('rare-candy')};
 const retained=()=>check(g.S.trainer.id===afterLocal.trainer&&g.getMon('starter').level===afterLocal.level&&g.itemCount('rare-candy')===afterLocal.stock,'认证切换/回执不应重复本地消费');
 async function start(){
  p.reset();h.readySDK();runtime.clock.raidTime+=1000;p.pauseBlob();const current=state(),sub=h.submit(true,true,{why:'synthetic-sdk'});
  let done=false,out;Promise.resolve(sub).then(v=>{done=true;out=v},e=>{done=true;out=String(e?.stack||e)});await flush(()=>p.inBlob()||done,'原生 blob 送出');check(p.inBlob(),'原生无 blob: '+JSON.stringify({done,out,current,after:state(),wire:p.writes}));return {sub,current,scope:monitor.sample(),moduleEpoch:obs.sync()};
 }
 async function release(s){p.releaseBlob();let result,error;try{result=await s.sub}catch(e){error=String(e?.message||e)}retained();const end=state();
  const scope=monitor.sample(),same=JSON.stringify(scope)===JSON.stringify(s.scope);
  return {result:result===true,error:error||null,before:s.current,after:end,wire:p.writes.slice(),changed:end.pushedAt>s.current.pushedAt,observedEpochChanged:scope.epoch!==s.scope.epoch,observedSaveChanged:scope.saveEpoch!==s.scope.saveEpoch,
   observerAllowsCurrentAccount:same,moduleEpochChanged:obs.sync()!==s.moduleEpoch,localAuthoritative:false,cloudConfirmed:false}} 
 const epochSignals=[],obs=PCG_CLOUD_ACCOUNT_EPOCH.create({getNamespace:()=>T,onChange:r=>epochSignals.push(r)});
 obs.sync();const begin=obs.epoch;
 const ordinary=()=>{const n=obs.epoch;T.Cloud.touch(true);T.Cloud.touch(true);obs.sync();return obs.epoch===n};
 check(ordinary(),'普通原生 Cloud.touch 不应改变授权世代');
 const refresh=await p.refresh();check(!refresh.error,'真实 SDK token refresh 失败');
 await flush(()=>p.events.some(x=>x.e==='TOKEN_REFRESHED'),'真实 TOKEN_REFRESHED 通知');
 obs.sync();const tokenRefresh={signals:epochSignals.slice(),sameId:T.Cloud.user?.id==='synthetic-A',epochDelta:obs.epoch-begin,ordinaryStable:ordinary()};
 check(tokenRefresh.sameId&&tokenRefresh.ordinaryStable&&tokenRefresh.signals.length===1&&!tokenRefresh.signals[0].ownerChanged&&tokenRefresh.signals[0].sessionRefChanged,'真实刷新应只分类引用变化');
 const rows={};let s=await start();rows.sameAccount=await release(s);
 check(ordinary(),'云回执普通状态通知不重复撤授权');
 check(rows.sameAccount.result&&rows.sameAccount.wire.length===2,'同账号基线未成功');
 s=await start();await sdkIn(1,'synthetic-B');rows.sameTabSwitch=await release(s);
 // 真正 SDK 登出事件和迟到原生回执。分别单测本地切号、跨标签广播、原生登出超时。
 await sdkIn(1,'synthetic-A');s=await start();await sdkIn(2,'synthetic-B');rows.crossTabSwitch=await release(s);
 await sdkIn(1,'synthetic-A');s=await start();await sdkOut(2);rows.crossTabLogout=await release(s);
 await sdkIn(1,'synthetic-A');s=await start();const timer=p.timerCursor();let signoutEnded=false;const q=T.Cloud.signOut().then(()=>{signoutEnded=true});
 await Promise.resolve();check(!signoutEnded&&T.Cloud.user?.id==='synthetic-A','原生登出没有等待在途提交');
 p.fireDelay(timer,5000);await q;await flush(()=>!T.Cloud.user,'5秒真实登出');
 rows.timeoutLogout=await release(s);
 await sdkIn(1,'synthetic-A');s=await start();const timer2=p.timerCursor(),q2=T.Cloud.signOut();p.fireDelay(timer2,5000);await q2;
 await sdkIn(2,'synthetic-B');rows.timeoutReauth=await release(s);
 await sdkIn(1,'synthetic-A');s=await start();await sdkOut(2);await sdkIn(2,'synthetic-A');rows.sameAccountRoundTrip=await release(s);
 s=await start();g.load();rows.sameAccountReload=await release(s);
 check(rows.sameAccountReload.result&&!rows.sameAccountReload.observedEpochChanged&&rows.sameAccountReload.observedSaveChanged&&rows.sameAccountReload.moduleEpochChanged&&!rows.sameAccountReload.observerAllowsCurrentAccount,'本地存档重新载入必须重新取得身份');
 check(rows.sameAccount.result&&rows.sameAccount.observerAllowsCurrentAccount&&!rows.sameAccount.cloudConfirmed&&!rows.sameAccount.moduleEpochChanged,'最小观察合同不可把全局成功当作指定回执');
 for(const key of ['sameTabSwitch','crossTabSwitch','timeoutReauth','sameAccountRoundTrip']){
  const r=rows[key];check(r.result&&r.after.owner===r.after.binding.baseOwner&&r.wire[0].owner==='synthetic-A'&&r.changed&&r.observedEpochChanged&&r.moduleEpochChanged&&!r.observerAllowsCurrentAccount,'旧回执错配/世代拒绝负例未复现 '+key);
 }
 for(const key of ['crossTabLogout','timeoutLogout']){const r=rows[key];check(!r.result&&r.error&&r.after.owner===null&&!r.changed&&r.observedEpochChanged&&r.moduleEpochChanged&&!r.observerAllowsCurrentAccount,'登出迟到回执负例未复现 '+key);}
 for(const r of Object.values(rows))check(r.wire.length===2&&r.wire[0].id===r.wire[1].id,'原生迁移重发/改变 pushId');
 check(p.broadcastCount()>0&&p.events.some(x=>x.e==='SIGNED_OUT')&&p.otherEvents.some(x=>x.e==='SIGNED_IN'),'实际跨标签 SDK 事件未覆盖');
 monitor.stop();obs.dispose();
 return {tokenRefresh,rows,sdkEvents:p.events,otherEvents:p.otherEvents,authRequests:p.authCalls,broadcasts:p.broadcastCount(),local:afterLocal,network:false,scope:'真实原生 Cloud.init 注册真实 SDK 回调；认证/云响应及浏览器计时和跨标签传输为合成，初始稳定云状态用测试探针输入，不执行后续云拉取；不作生产授权'};
}
function run(app,vendor){
 const lab=openHistoricalGame(app,fixture(),{originalBusiness:true,fullModules:true,cloudMigration:true,sdkLifecycle:vendor,modules:['scripts/historical-cloud-sdk-fixture.js','cloud-account-epoch.js']});
 lab.startAsync('('+scenario.toString()+')()');console.log(JSON.stringify({sha:lab.sha,...lab.finishAsync()}));
}
if(require.main===module){assert.equal(process.argv.length,4);run(process.argv[2],process.argv[3])}
