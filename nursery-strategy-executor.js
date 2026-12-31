// 一次性名单安排：后台账号租约、本地操作租约和逐步已发日志。未知回执不重发。
(function(root){
'use strict';
const S=root.PCG_NURSERY_STRATEGY_SESSION||(typeof require==='function'?require('./nursery-strategy-session.js'):null);
const copy=x=>JSON.parse(JSON.stringify(x));
function create({native=root.PCG_NATIVE_NAVIGATION,coordinate=root.PCG_OPERATION_CLIENT?.create(undefined,{module:'nurseryStrategy'}),guard,lock,unlock,taskIdle,taskContext=null,storage=root.chrome?.storage?.local,clock=Date.now,id=()=>root.crypto.randomUUID()}={}){
 let busy=false;
 const failed=(reason,completed=[],unknown=false)=>({ok:false,unknown,reason,completed});
 const taskOK=p=>{
  if(taskIdle?.(p.scope)!==true)return false;
  if(!taskContext)return true;
  const c=taskContext(p.scope);
  return c?.ready===true&&c.idle===true&&S.setEq((c.trainingTargets||[]).map(x=>x.uid),p.training)&&S.setEq(c.parentUids||[],p.parents);
 };
 const guarded=(own,lease)=>guard?.(own,lease)===true;
 async function inspect(scope){
  if(!S.scope(scope)||busy||!coordinate)return {ok:false,unknown:true,reason:'当前操作正在核对'};
  const project=record=>record==null?{ok:true,pending:false}:S.validRecord(record,scope)?{ok:true,pending:true,record}:{ok:false,unknown:true,pending:true,reason:'辅助安排记录损坏，停止操作'};
  // 只用于显示；托管开启时亦可查看预测。不据此许可执行，实际事务始终在后台租约内重读。
  if(storage?.get)try{const k=S.key(scope);return project((await storage.get(k))?.[k]);}catch{return {ok:false,unknown:true,reason:'辅助安排记录暂不可读取'};}
  const r=await coordinate.run(scope,async()=>project(await coordinate.load(scope)));
  return r.acquired?r.value:{ok:false,unknown:true,reason:r.reason};
 }
 async function reconcile(scope,ack=false){
  if(!S.scope(scope)||busy||!coordinate)return {ok:false,unknown:true,reason:'当前操作正在核对'};
  busy=true;
  try{
   const run=await coordinate.run(scope,async()=>{
    const record=await coordinate.load(scope);
    if(record===null)return {ok:true,pending:false};
    if(!S.validRecord(record,scope))return {ok:false,unknown:true,pending:true,reason:'辅助安排记录待核实'};
    if(native?.liveScope?.()!==scope)return {ok:false,unknown:true,pending:true,reason:'切回原账号后核对'};
    const receipt=native.nurseryStrategyReceipt(record);if(!receipt?.ok||receipt.scope!==scope)return {ok:false,unknown:true,pending:true,reason:'原生与本地存档尚未一致'};
    if(!['before','after'].includes(receipt.kind)&&!(ack===true&&receipt.kind==='changed'))return {ok:false,unknown:true,pending:true,kind:receipt.kind,reason:'实际名单已变化。请确认当前原生名单，再解除未决记录（不会重发）'};
    if(!coordinate.alive(scope))return {ok:false,unknown:true,pending:true,reason:'后台凭证已失效'};
    await coordinate.save(scope,null);
    return {ok:true,pending:false,kind:receipt.kind,reason:'本次只核对名单，未再次执行；请重新预测和确认'};
   });
   return run.acquired?run.value:{ok:false,unknown:true,reason:run.reason};
  }catch{return {ok:false,unknown:true,pending:true,reason:'核对失败，保留未决记录'};}finally{busy=false;}
 }
 async function arrange(input){
  if(busy)return failed('当前安排正在核实');
  if(!S.validPlan(input))return failed('安排名单有误或超出已授权成员，请重新预测');
  const plan=copy(input),scope=plan.scope,completed=[];
  if(!coordinate||!native?.nurseryStrategyArm||!taskOK(plan)||native.liveScope?.()!==scope||!guarded(false,null))return failed('需暂停培育屋托管，并等待当前账号及其他任务就绪');
  busy=true;let lease=null,grant=null,pending=false;
  try{
   lease=lock?.(scope);if(!lease)return failed('等待当前任务结束');
   const r=await coordinate.run(scope,async()=>{
    if(!coordinate.alive(scope)||native.liveScope?.()!==scope||!taskOK(plan)||!guarded(true,lease))return failed('操作账号、名单或托管状态变化');
    const saved=await coordinate.load(scope);
    if(saved!==null)return failed('上次辅助安排尚未核实，请先核对名单，不重复执行',[],true);
    const arm=native.nurseryStrategyArm(plan);
    if(!arm?.ok||!Array.isArray(arm.steps)||arm.steps.length>6||!arm.steps.every(S.validStep)||!Number.isSafeInteger(arm.grant))return failed(arm?.reason||'原生安排入口待核实');
    grant=arm.grant;
    // 不能接受越过展示方案的原生步骤。MAIN 已再次独立验证权限和现场。
    let current={guests:plan.beforeGuests,supports:plan.beforeSupports};
    for(const step of arm.steps){
     if(!S.same(step.before.guests,current.guests)||!S.same(step.before.supports,current.supports))return failed('原生安排步骤不连贯');
     const out=step.kind==='remove'?step.uid:step.out,incoming=step.kind==='remove'?null:step.uid;
     const desired=step.role==='guest'?plan.guests:plan.supports;
     if(incoming&&!desired.includes(incoming)||out&&desired.includes(out)||out&&(step.role==='guest'?(!plan.training.includes(out)||plan.parents.includes(out)):!plan.replaceSupports.includes(out)))return failed('原生安排步骤超出确认名单');
     current=step.after;
    }
    if(!S.setEq(current.guests,plan.guests)||!S.setEq(current.supports,plan.supports))return failed('原生安排目标与已确认目标不符');
    for(let index=0;index<arm.steps.length;index++){
     const step=arm.steps[index];
     if(!coordinate.alive(scope)||native.liveScope?.()!==scope||!taskOK(plan)||!guarded(true,lease))return failed('当前任务、账号或名单已变化，剩余步骤未执行',completed);
     const record={v:1,scope,token:id(),at:clock(),step};
     if(!S.validRecord(record,scope))return failed('无法生成独立的本地核验记录',completed);
     // 已发日志须在原生调用前独立持久化；断连时不得继续发出新的调用。
     pending=true;await coordinate.save(scope,record);
     if(!coordinate.alive(scope)||native.liveScope?.()!==scope||!taskOK(plan)||!guarded(true,lease)){
      if(coordinate.alive(scope)){await coordinate.save(scope,null);pending=false;}
      return failed('执行前条件变化，未发送剩余步骤',completed);
     }
     let result;try{result=native.nurseryStrategyAct(grant,index,step);}catch{return failed('原生安排结果待核实，不重复调用',completed,true);}
     if(result?.called===false){
      if(coordinate.alive(scope)){await coordinate.save(scope,null);pending=false;}
      return failed(result.reason||'原生拒绝本次安排，未再次执行',completed);
     }
     if(result?.called!==true||result.ok!==true||JSON.stringify(result.step)!==JSON.stringify(step)||!coordinate.alive(scope)||native.liveScope?.()!==scope)return failed(result?.reason||'原生安排结果待核实，不重复调用',completed,true);
     completed.push(step);await coordinate.save(scope,null);pending=false;
    }
    return {ok:true,unknown:false,completed,reason:'名单安排已完成。请重新查询祈愿预测，许愿仍由你在原生游戏确认。'};
   });
   return r.acquired?r.value:failed(r.reason||'后台操作协调不可用，请重新核对',completed,pending);
  }catch{return failed(pending?'安排记录或回执待核实，不重复执行':'安排授权暂不可用，剩余步骤未执行',completed,pending);}
  finally{if(grant!==null)try{native.nurseryStrategyDisarm(grant);}catch{}if(lease)try{unlock?.(lease);}catch{}busy=false;}
 }
 return {arrange,inspect,reconcile,acknowledge:(scope,confirmed)=>confirmed===true?reconcile(scope,true):Promise.resolve({ok:false,pending:true,reason:'需确认实际名单'}),get busy(){return busy;}};
}
root.PCG_NURSERY_STRATEGY_EXECUTOR=Object.freeze({create});
if(typeof module==='object'&&module.exports)module.exports={create};
})(typeof window!=='undefined'?window:globalThis);
