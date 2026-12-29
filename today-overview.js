// 当前首页只读摘要适配。高频任务不经过这里；不扫描背包或触发任何游戏操作。
(function(root){
  'use strict';
  const integer=x=>Number.isSafeInteger(x)&&x>=0,text=x=>typeof x==='string'?x.slice(0,120):'';
  function account(save){
    if(!save?.trainer||save.trainer.since==null||save.trainer.id==null)return null;
    const link=save.link;
    return save.trainer.since+':'+save.trainer.id+'|'+(link?link.from+'>'+link.to+':'+link.side:'all');
  }
  function project({snapshot,save,base,target,auto,near,eta,berry,house,nursery,offline,sweep}={}){
    const B=root.PCG_BERRIES;if(!snapshot?.scope||!save||account(save)!==snapshot.scope||!B)return null;
    const now=Date.now(),region=B.scope(save),knownTarget=target&&target.scope===region&&base?.live===true&&integer(base.base)&&integer(target.K)&&target.K>=base.base;
    const road=knownTarget?{id:target.id,name:text(target.name),remaining:target.K-base.base,auto:auto===true,near:auto===true&&near===true,
      eta:Array.isArray(eta)&&eta.length===2&&eta.every(x=>Number.isFinite(x)&&x>=0)?eta.slice():null,
      needsReview:auto===true&&typeof target.failure==='string'&&!!target.failure,reason:text(target.failure)||(target.riskPaused?'等待安全路线':'')}:null;
    const rows=berry?.loaded===true&&berry.scope===region&&Array.isArray(berry.rows)?berry.rows.filter(r=>r?.selected===true).map(r=>{
      const actual=typeof r.family==='string'&&r.family?B.active(save,r.family,now):null;
      const amount=integer(r.amount)&&save.items&&typeof save.items==='object'&&!Array.isArray(save.items)&&integer(save.items[r.key]??0)&&r.amount===(save.items[r.key]??0)?r.amount:null;
      const shortage=amount!==null&&integer(r.config?.reserve)&&amount<=r.config.reserve&&!r.blocked&&(!actual||actual.key===r.key&&integer(r.remaining)&&r.remaining<=300000);
      return {key:r.key,name:text(r.name),selected:true,blocked:r.blocked===true,amount,config:{reserve:r.config?.reserve},remaining:r.remaining,until:r.until,shortage};
    }):null;
    const berryStatus=rows?{enabled:berry.enabled,active:berry.rows.filter(r=>r.remaining>0).length,rows}:null;
    const houseStatus=house?.kind==='ready'?{residents:house.residents.length,capacity:house.slots,eggUsed:house.eggs.length,eggCap:house.incubator,readyEggs:house.clock?house.eggs.filter(x=>x.ready===true).length:undefined}:null;
    const nurseryStatus=nursery?.scope===snapshot.scope?{...houseStatus,...nursery}:houseStatus;
    const offlineStatus=sweep?{...offline,...sweep,needsReview:sweep.needsReview===true||offline?.needsReview===true,reason:sweep.reason||offline?.reason||''}:offline||null;
    return {scope:snapshot.scope,road,berry:berryStatus,nursery:nurseryStatus,offline:offlineStatus};
  }
  root.PCG_TODAY_OVERVIEW={account,project};
  if(typeof module==='object'&&module.exports)module.exports={project};
})(typeof window==='undefined'?globalThis:window);
