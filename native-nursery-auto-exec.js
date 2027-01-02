// 自动辅助位执行只借用当前培育屋授权、账本与原生租约；不领取祈愿、不改变亲代或训练名单。
(function(root){
'use strict';
const keys=new Set(['xp','typexp','hatch','lift','copy','money','sweet','candy','seek','find','geode']);
const uid=u=>typeof u==='string'&&u.length>0&&u.length<=128;
const unique=a=>Array.isArray(a)&&a.every(uid)&&new Set(a).size===a.length;
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const same=(a,b)=>unique(a)&&unique(b)&&a.length===b.length&&a.every(u=>b.includes(u));
const ids=rows=>rows.map(r=>r.mon.uid);
const wait=reason=>({available:true,called:false,retryable:true,reason});
const uncertain=(env,reason)=>{env.revoke();return {available:true,called:true,ok:false,reason};};
function act(r,c,env,view,planned){
 let called=false;
 try{
  const n=env.ns,g=n.Game,s=c.save,p=s.pension,A=env.cfg().feed?.supportAuto,policy=env.cfg(),L=root.PCG_NURSERY_ETA?.supportLayout(p,n.CONFIG.PENSION),old=r.replacement??null;
  if(env.verifiedAuto?.()!==true||!env.authorized()||!env.idle()||!L||g.S!==s||g.saveFailed!==false||g.inSandbox?.()!==false||n.TabLock?.mine?.()!==true||n.TabLock.lost!==false||
    root.PCG_NATIVE_NURSERY_STRATEGY?.runtimeProof(n)!==true||A?.enabled!==true||!Array.isArray(A.locked)||!planned||planned.kind!=='supportAuto'||planned.uid!==r.uid||planned.mode!==r.mode||planned.reason!==r.reason||r.role!=='support'||(planned.replacement??null)!==old||!eq(planned.supportUids,r.supportProof)||!eq(planned.residentUids,r.proof)||!eq(planned.eggUids,r.eggUids)||planned.hatched!==r.hatched||(planned.eggIndex??null)!==(r.eggIndex??null)||!eq(planned.breedingProgress,r.breedingProgress)||!view.switchSafe)return wait('辅助自动授权、原生现场或当前计划已变化');
  const protectedUids=new Set([...A.locked,...policy.queue.map(x=>x.uid),...policy.parents.map(x=>x.uid)]);
  const oldGuests=ids(L.guests),oldSupports=ids(L.supports),oldPC=s.mons.map(m=>m.uid),oldEggs=p.eggs.map(e=>e.uid);
  if(!unique([...oldGuests,...oldSupports,...oldPC])||!unique(oldEggs)||!eq(oldGuests,r.proof)||!eq(oldSupports,r.supportProof)||!eq(oldEggs,r.eggUids)||s.stats.hatched!==r.hatched||L.supports.some(x=>g.supportKey(x.mon.id)==='wish'||g.supportKey(x.mon.id)==='spare'))return wait('既有祈愿/自动消耗组合或存档身份待核实');
  const incoming=s.mons.find(m=>m.uid===r.uid),replaced=old===null?null:L.supports.find(x=>x.mon.uid===old);
  if(!incoming||protectedUids.has(r.uid)||incoming.lent||s.team.includes(r.uid)||env.protected?.(r.uid)||g.godOut(incoming)||g.getMon(r.uid)!==incoming||!keys.has(g.supportKey(incoming.id)))return wait('目标辅助不在已授权原生库存或属于其它名单');
  if(old===null?L.supports.length>=L.supportSlots:!replaced||protectedUids.has(old)||replaced.mon.lent||s.team.includes(old)||env.protected?.(old)||!keys.has(g.supportKey(replaced.mon.id))||g.supportHeld(old)||g.supportLeft(old)!==0)return wait('辅助位已锁定、留置、或不允许自动替换');
  if(g.supportBlock(incoming,replaced)!=null)return wait('原生辅助组合不相容');
  const group=n.FORMS.single(incoming.id);
  if(group!==null&&(!Number.isSafeInteger(group)||[...L.guests,...L.supports].some(x=>x!==replaced&&n.FORMS.single(x.mon.id)===group)))return wait('原生同族替换会移动其他成员');
  const afterSupports=old===null?[...oldSupports,r.uid]:oldSupports.map(u=>u===old?r.uid:u),expectedPC=old===null?oldPC.filter(u=>u!==r.uid):[...oldPC.filter(u=>u!==r.uid),old];
  if(!eq(view.supportAuto?.after?.supports,afterSupports)||!eq(view.supportAuto?.after?.guests,oldGuests))return wait('辅助换位后的准确名单待核实');
  const tuple=root.PCG_NATIVE_NURSERY_STRATEGY?.receiptTuple,local=save=>root.PCG_NATIVE_EXECUTION_COMPAT?.localReceipt(n,save,env.scope,tuple)===true;
  if(typeof tuple!=='function'||!local(s))return wait('辅助原生本地存档尚未同步');
  const oldStock={...s.items},oldMoney=s.money,oldLaid=p.laid,oldBx=p.bx,oldWish=p.prep?.wishes??0,oldWishAt=p.prep?.wishAt??0,page=n.App?.current,eggProof=JSON.stringify(p.eggs),
    road=x=>JSON.stringify([x.wildN,x.adv?.chapter,x.adv?.node,x.adv?.battle,x.adv?.tower,x.team,x.road]),oldRoad=road(s),route=env.route();
  called=true;const result=old===null?g.toPension(r.uid,Infinity,true):g.swapPension(r.uid,old),current=g.S,after=root.PCG_NURSERY_ETA.supportLayout(current.pension,n.CONFIG.PENSION);
  if(!result||result.error||result.mon?.uid!==r.uid||(old===null?result.out!=null:result.out?.uid!==old)||!after||env.scope(current)!==r.scope||!eq(ids(after.guests),oldGuests)||!eq(ids(after.supports),afterSupports)||!same(current.mons.map(m=>m.uid),expectedPC)||
    current.stats.hatched!==r.hatched||JSON.stringify(current.pension.eggs)!==eggProof||current.pension.laid!==oldLaid||current.pension.bx!==oldBx||(current.pension.prep?.wishes??0)!==oldWish||(current.pension.prep?.wishAt??0)!==oldWishAt||
    Object.keys(oldStock).some(k=>(current.items?.[k]??0)<oldStock[k])||current.money<oldMoney||road(current)!==oldRoad||!env.routeIntact(route)||n.App?.current!==page||!env.receipt(current)||!local(current))return uncertain(env,'辅助自动换位结果待核实，不重复执行');
  env.refresh();return {available:true,called:true,ok:true,uid:r.uid};
 }catch{return called?uncertain(env,'辅助原生回执异常，不自动重发'):wait('执行前原生辅助条件待核实');}
}
// 定向余量来自本账号账本；必须重新绑定实际蛋序和全部成员证明。
let lastProbe=null;
function projection(ns,cfg,v,options,proof){
 let live=v;
 if(cfg.mode!=='train'&&cfg.feed?.breeding?.targets?.length&&v.breeding){
  const t=root.PCG_NURSERY_TARGETS,b=cfg.feed.breeding;
  if(proof?.scope===v.scope&&Number.isSafeInteger(proof.observedAt)&&proof.observedAt<=v.observedAt&&v.observedAt-proof.observedAt<=1500&&
    Number.isSafeInteger(proof.eggIndex)&&proof.eggIndex===v.breeding.eggIndex&&eq(proof.residentUids,v.residents.map(x=>x.uid))&&eq(proof.supportUids,v.supportUids)&&eq(proof.eggUids,v.eggs.map(x=>x.uid))&&
    t?.validProgress?.(proof.rows,b)&&proof.rows.every(x=>!x.unknown&&!x.mismatch))v.breeding.progress=proof.rows;
  else {live={...v,breeding:{...v.breeding}};delete live.breeding.progress;}
 }
 const key=JSON.stringify([cfg.id,cfg.scope,cfg.feed?.supportAuto]),prior=lastProbe?.key===key?lastProbe:null;
 const wait=reason=>({ok:true,kind:'wait',reason});
 if(!options.fresh&&(options.probe===false||cfg.feed?.supportAuto?.temporary?.enabled!==true&&prior&&v.observedAt>=prior.at&&v.observedAt-prior.at<1500))return wait(prior?.reason||'等待下一轮原生辅助评估');
 const primary=root.PCG_NURSERY_CYCLE?.primaryPlan?.(cfg,{...live,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true},v.observedAt);
 if(primary&&primary.kind!=='wait'&&!(cfg.feed?.supportAuto?.temporary?.enabled===true&&primary.kind==='add'&&primary.role==='parent'&&live.layerUids?.length===0)&&!root.PCG_NURSERY_CYCLE?.preferFreeEgg?.(cfg,live,primary))return {ok:true,kind:'wait',reason:'原培育屋训练、繁育或收蛋任务优先'};
 const result=root.PCG_NATIVE_NURSERY_SUPPORT_AUTO_PLAN?.plan(ns,cfg,live,{verified:options.verified?.()===true,protected:options.protected})??{ok:false,kind:'wait',reason:'辅助自动原生规则待核实'};
 lastProbe={key,at:v.observedAt,reason:result.reason};return result;
}
root.PCG_NATIVE_NURSERY_AUTO_EXEC=Object.freeze({act,projection});
})(typeof window!=='undefined'?window:globalThis);
