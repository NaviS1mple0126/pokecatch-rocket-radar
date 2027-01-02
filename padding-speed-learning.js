// 隔离世界：先持久保存原生偏好，再提交本页一次学习；恢复未核实时保留记录，不重放设置。
(function(root){
'use strict';
const valid=x=>x&&typeof x.token==='string'&&typeof x.scope==='string'&&x.before&&Number.isSafeInteger(x.created);
const sameRecord=(a,b)=>valid(a)&&valid(b)&&a.token===b.token&&a.scope===b.scope&&a.created===b.created&&Object.keys(a.before).length===Object.keys(b.before).length&&Object.keys(b.before).every(k=>a.before[k]===b.before[k]);
function create({bridge,storage=root.chrome?.storage?.local,origin=root.location?.origin,clock=Date.now,token=()=>root.crypto.randomUUID(),enabled=()=>false,exclusive,interrupt=()=>{}}={}){
 const key='pcg.paddingSpeedRestore.v1:'+origin,lockName='pcg-padding-speed-preservation-v1';
 const exclusiveRecord=exclusive||(root.navigator?.locks?.request?fn=>root.navigator.locks.request(lockName,{mode:'exclusive'},fn):null);
 let loaded=false,record=null,live=false,busy=false,latest=null,revision=0,retryAt=0,lastScope=null,message='未开启速度学习';
 // 原生偏好被玩家接管时，仅暂停原账号；不把禁止状态带给后来切入的账户。
 const manualScopes=new Set();
 const sameWindow=(a,b)=>a&&b&&a.scope===b.scope&&a.K===b.K;
 const call=(command,fields={})=>bridge?.paddingSpeed?.(command,fields)||null;
 async function clear(r){
  if(!r)return;
  try{
   await exclusiveRecord(async()=>{const current=(await storage.get(key))?.[key];
    if(current?.token===r.token)await storage.remove(key);});
   if(record?.token===r.token)record=null;
  }catch{message='原生偏好已核对，恢复记录清理待核实';}
 }
 let loading=null,loadRetryAt=0;
 function readRecovery(){
  if(loaded||loading||clock()<loadRetryAt)return loading;
  if(!storage?.get||!storage?.set||!storage?.remove||!exclusiveRecord){message='浏览器无法可靠保存原动画偏好，速度学习不可用';return;}
  loading=Promise.resolve().then(async()=>{
   try{const r=(await storage.get(key))?.[key];record=valid(r)?r:null;loaded=true;}
   catch{loadRetryAt=clock()+5000;message='原动画偏好暂时读不到，稍后自动核对';}
  }).finally(()=>{loading=null;});
  return loading;
 }
 const ready=Promise.resolve(readRecovery());
 function status(result,scope){
  if(!result)return;
  message=result.reason||message;if(result.manualInput===true||result.override===true)interrupt('manual');if(result.override===true&&scope)manualScopes.add(scope);
  if(result.review===true&&record&&!record.review){
   const r={...record,review:true,...(result.before?{before:result.before}:{})};record=r;
   void exclusiveRecord(async()=>{const current=(await storage.get(key))?.[key];if(current?.token===r.token)await storage.set({[key]:r});}).catch(()=>{message='原生偏好待手动核对，恢复记录更新未确认';});
  }
  if(result.observedStepMs!=null)message+=' · 实测观察约 '+result.observedStepMs+' ms/步'+(result.stepsPerMinute?' · '+result.stepsPerMinute+' 步/分':'');
 }
 async function begin(window){
  busy=true;const generation=revision;
  try{
   const id=token(),prepared=call('paddingSpeedPrepare',{...window,token:id});
   status(prepared,window.scope);if(!prepared?.prepared||prepared.token!==id||!prepared.before){retryAt=clock()+500;return;}
   // 只锁扩展自己的恢复记录，跨同源标签比较/保存/读回串行；不占用游戏任务或原生战斗锁。
   const r=await exclusiveRecord(async()=>{
    const previous=(await storage.get(key))?.[key];if(previous){record=previous;message='等待旧动画恢复记录核对';return null;}
    if(generation!==revision||!enabled()||!sameWindow(window,latest)||latest.allow!==true)return null;
    // 等待跨标签记录锁之后再次确认实际原生 TabLock/当前偏好；未确认不写记录。
    const fresh=call('paddingSpeedPrepare',{...latest,token:id});status(fresh,window.scope);
    if(!fresh?.prepared||fresh.token!==id||!fresh.before)return null;
    const next={token:id,scope:latest.scope,created:clock(),before:fresh.before};
    await storage.set({[key]:next});
    if(!sameRecord((await storage.get(key))?.[key],next)){message='动画恢复记录未可靠落盘，不启动';return null;}
    record=next;return next;
   });
   if(!r){retryAt=clock()+500;return;}
   if(generation!==revision||!enabled()||!sameWindow(window,latest)||latest.allow!==true){await clear(r);retryAt=clock()+200;return;}
   const result=call('paddingSpeedBegin',{...latest,token:id,before:r.before});
   status(result,r.scope);
   live=result?.active===true&&result.token===id;
   // 返回不明可能已经关过动画；先核对恢复记录，禁止直接重试。
   if(!live&&result?.done===true&&result.token===id)await clear(r);
   if(!live)retryAt=clock()+1000;
  }catch{message='动画偏好未得到持久确认，暂不学习';}
  finally{busy=false;}
 }
 async function recover(){
  if(busy||!record)return;busy=true;const r=record;
  try{
   const result=await exclusiveRecord(async()=>{
    const current=(await storage.get(key))?.[key];if(current?.token!==r.token){if(record?.token===r.token)record=current||null;return null;}
    return call('paddingSpeedRecover',{record:current});
   });status(result,r.scope);
   if(result?.done===true&&(!result.token||result.token===r.token))await clear(r);
  }catch{message='原动画偏好待核对，不开始新的学习';}
  finally{busy=false;retryAt=clock()+1000;}
 }
 function stop(){
  revision++;latest=null;
  if(!live||!record)return;
  live=false;const result=call('paddingSpeedStop',{token:record.token});status(result,record.scope);
  if(result?.done===true&&result.token===record.token)void clear(record);
  retryAt=clock()+1000;
 }
 function pulse(window,waitReason){
  latest=enabled()?window:null;
  if(latest?.scope)lastScope=latest.scope;
  if(!loaded){void readRecovery();return;}
  if(live){
   if(!latest||!sameWindow(latest,{scope:record.scope,K:liveK})){stop();return;}
   const result=call('paddingSpeedPulse',{...latest,token:record.token});status(result,record.scope);
   if(!result||result.active!==true){live=false;if(result?.done===true&&result.token===record.token)void clear(record);retryAt=clock()+1000;}
   return;
  }
  if(busy||clock()<retryAt)return;
  if(record){void recover();return;}
  if(latest?.scope&&manualScopes.has(latest.scope)){if(enabled())message='玩家已更改原生性能偏好；重新开关后才再次学习';return;}
  if(latest?.allow===true){retryAt=clock()+1000;liveK=latest.K;void begin(latest);}
  else if(enabled()&&!record)message=waitReason||'等待真实普通垫步且远离目标后学习';
  else message='未开启速度学习';
 }
 let liveK=null;
 return {pulse,stop,ready,settingChanged(scope=lastScope){if(scope)manualScopes.delete(scope);retryAt=0;},get message(){return message;},get active(){return live;},get pendingRestore(){return !!record&&!live;}};
}
root.PCG_PADDING_SPEED_LEARNING=Object.freeze({create});
if(typeof module==='object'&&module.exports)module.exports=root.PCG_PADDING_SPEED_LEARNING;
})(globalThis);
