// 普通神兽原生直达：先核实原包与已保存队伍，只调用原生 Screen 出发。
// 保持当前页面模式无离线出发授权；无可信入口时保留旧流程，已发出的动作只核对回执。
(function(root){
'use strict';
const reviewed=new Set([
 '443c0fff1a1908f1772dc05aaa6326f829a222e74a880a937e21078b7fc48682',
 'a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4',
 'a8d6877e98abb0276c9a0520c0fdcd29f847709432fad74938eeda8596b06623',
 'a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f',
 'ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171',
 '279cf4daccc126b521cc522d9eab0b46a28fc6f61db3fe986e8ccc383f02138b',
 '95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336'
]);
const src=f=>Function.prototype.toString.call(f);
function sourceProof(source,sha){
 if(!reviewed.has(sha)||typeof source!=='string')return null;
 const marker=/goZone\([\w$]+,[\w$]+=0\)\{/g,rows=[...source.matchAll(marker)],exp=[...source.matchAll(/startZone:([\w$]+),leaveZone:/g)];
 if(rows.length!==1||exp.length!==1)return null;
 const start=rows[0].index,end=source.indexOf('},goEvent(',start),begin=source.lastIndexOf('function '+exp[0][1]+'(',exp[0].index);
 const stop=source.indexOf('}const ',begin);
 if(begin<0||stop<begin||stop>exp[0].index||end<start||end-start>2000||stop-begin>2000)return null;
 const go=source.slice(start,end+1),zone=source.slice(begin,stop+1);
 return go.includes('.startZone(')&&go.includes('.App.show("adventure")')&&zone.includes('.healTeam()')&&zone.includes('.save()')?{go,zone}:null;
}
function refs(ns){
 const g=ns.Game,z=ns.LegendZones,a=ns.Adventure,sc=ns.Screens?.adventure;
 return [g,z,a,sc,ns.App,ns.STORY,ns.CONFIG,ns.TabLock,ns.SaveWire,sc?.goZone,a?.startZone,g?.save,g?.getMon,g?.owns,g?.can,g?.healTeam,g?.enterRegion,g?.eventTeam,g?.zoneTeam,z?.get,z?.state,z?.foe,ns.App?.show,ns.TabLock?.mine,ns.SaveWire?.unpack];
}
function runtime(ns,p){
 try{return !!p&&src(ns.Screens.adventure.goZone)===p.go&&src(ns.Adventure.startZone)===p.zone&&refs(ns).every(x=>x!=null);}catch{return false;}
}
const norm=m=>m&&[m.uid,m.id,m.level,m.rank||0,!!m.shiny,m.ban||[],m.taste||null];
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
let serial=0;
function create(env){
 let pending=null;
 const wait=reason=>({available:true,called:false,wait:true,reason});
 const unavailable=()=>({available:false,called:false,reason:'原生神兽直达规则尚未核实'});
 function eligibility(r,c){
  const ns=env.namespace(),g=ns.Game,s=c.save,a=c.adv,z=ns.LegendZones;
  if(env.strict()||env.busy()||!env.ready()||ns.TabLock.mine()!==true||g.inSandbox()!==false||g.saveFailed!==false)return wait('等待玩家操作、原生同步或页面策略恢复');
  if(!r||r.scope!==env.scope(s)||r.revision!==env.revision()||g.S!==s||!Number.isSafeInteger(r.zone)||!Number.isSafeInteger(r.foe)||!Array.isArray(r.team)||r.team.length<1||r.team.length>6)return wait('神兽目标或账号已变化');
  const zone=z.get(r.zone),page=ns.App.current;
  // 普通同区、固定单形态已开放捕获。团战、Mega、解谜、跨地区等走既有原生界面。
  if(!zone||zone.id!==r.zone||zone.id===493||zone.wb||zone.mega||zone.mch||zone.roam||zone.forms||zone.megaZone||zone.cond?.kind==='riddle'||zone.region!==ns.STORY.regionOf(a.chapter)?.key||s.link)return unavailable();
  if(!['adventure','map','team','pokedex','pension','achievements','underground','shop'].includes(page))return unavailable();
  if(a.battle||a.pending||a.reward||a.zone||a.league||a.tower||a.event||ns.Adventure.state!==a)return wait('当前战斗或活动未结束，不打断原生任务');
  if(z.state(zone)!=='open'||z.foe(zone)!==r.foe||g.owns(r.foe)!==false)return wait('目标开放条件、形态或捕获状态已变化');
  const team=s.eventTeams?.['zone:'+r.zone];
  if(!Array.isArray(team)||team.length!==r.team.length||new Set(team).size!==team.length||s.teamAway?.['zone:'+r.zone]?.length)return wait('已保存神兽队伍已变化');
  for(let i=0;i<team.length;i++){
   const want=r.team[i],matches=s.mons?.filter(m=>m.uid===want?.uid),mon=matches?.length===1?matches[0]:null;
   if(!want||want.borrowed||!mon||typeof mon.uid!=='string'||/^[fct]:/.test(mon.uid)||mon.lent||team[i]!==mon.uid||g.getMon(mon.uid)!==mon||g.can(mon,'zone',r.zone)!==null||stable(norm(mon))!==stable(norm(want)))return wait('神兽队员、招式、口味或上阵资格已变化');
  }
  return {available:true,called:false,ok:true,page,chapter:a.chapter,k:s.wildN,team:stable(r.team.map(norm))};
 }
 const projection=s=>[s.wildN,s.adv?.chapter,s.adv?.node,s.adv?.zone,s.adv?.nodes,s.eventTeams,s.road,s.mons?.map(m=>[...norm(m),m.hp]),s.items,s.money];
 function handle(r,c){
  if(!c)return unavailable();
  if(r.command==='legendDepartCheck'){
   pending=null;if(!env.verified())return unavailable();
   try{const e=eligibility(r,c);if(!e.ok)return e;
    pending={id:++serial,r:stable([r.scope,r.revision,r.zone,r.foe,r.team]),save:c.save,proof:e,expires:Date.now()+1500};
    return {available:true,called:false,ok:true,grant:pending.id};
   }catch{return wait('神兽原生条件尚未核实');}
  }
  const p=pending;pending=null;
  if(!p||r.grant!==p.id||Date.now()>p.expires||p.save!==c.save||p.r!==stable([r.scope,r.revision,r.zone,r.foe,r.team])||!env.verified())return wait('神兽出发授权已变化');
  try{const e=eligibility(r,c);if(!e.ok)return wait(e.reason||'神兽出发条件已变化');if(stable(e)!==stable(p.proof))return wait('神兽出发前状态已变化');}catch{return wait('神兽出发前状态待核实');}
  // 不在异常后换用 DOM 或再次调用；即使原生 UI 抛错，也只读取已存在的保存回执。
  const ns=env.namespace(),g=ns.Game;
  try{ns.Screens.adventure.goZone(r.zone,0);}catch{}
  try{
   const s=g.S,a=s.adv,z=a.zone,team=s.eventTeams?.['zone:'+r.zone],receipt=s===p.save&&env.scope(s)===r.scope&&env.revision()===r.revision&&s.wildN===p.proof.k&&a.node===0&&z?.id===r.zone&&z.foe===r.foe&&z.back===p.proof.chapter&&!z.elite&&!z.chroma&&!z.riddle&&!z.mcap&&
     a.nodes.filter(n=>n.type==='static'&&n.zone===r.zone&&n.id===r.foe&&!n.shiny&&!n.elite&&!n.chroma).length===1&&stable(team)===stable(r.team.map(m=>m.uid))&&
     r.team.every(m=>stable(norm(g.getMon(m.uid)))===stable(norm(m)))&&ns.App.current==='adventure'&&root.PCG_NATIVE_EXECUTION_COMPAT.localReceipt(ns,s,env.scope,projection);
   return {available:true,called:true,ok:receipt===true,reason:receipt?'':'原生神兽出发结果待核实，不重复进入'};
  }catch{return {available:true,called:true,ok:false,reason:'原生神兽出发结果待核实，不重复进入'};}
 }
 return {handle};
}
// 阿尔宙斯后续场次只读取原生已在捕获的关卡、期号、属性和同一落盘记录。
function worldChromaPhase(ns,s){
 try{
  const g=ns.Game,z=s.adv?.zone,f=s.wb?.fight,foe=z?.foe,w=ns.WorldBoss?.state?.(),L=ns.LegendZones;
  if(g.S!==s||z?.id!==493||z.elite!==5||z.chroma!==2||z.won||L?.get?.(493)?.wb!==true||
    !Number.isSafeInteger(foe)||!Number.isSafeInteger(f?.n)||f.n<=0||!Number.isSafeInteger(f.s2)||f.s2<=0||
    w?.phase!=='capture'||w.n!==f.n||w.second?.fallAt!==f.s2||ns.WorldBoss.shinyId?.(w)!==foe||
    JSON.stringify(f.types??null)!==JSON.stringify(w.second.types??null)||L.chromaStage(493,foe)!==2||
    s.adv.nodes?.filter(n=>n?.type==='static'&&n.zone===493&&n.id===foe&&n.chroma===2&&n.elite===5&&n.shiny===true).length!==1)return null;
  const m=s.elite?.[foe]?.cx;
  if(m?.ed===f.n&&(m.uid!=null||m.caught!=null)||m?.ed!=null&&(!Number.isSafeInteger(m.ed)||m.ed<1||m.ed>f.n)||
    m?.tries!=null&&(!Number.isSafeInteger(m.tries)||m.tries<0)||m?.won!=null&&!Number.isSafeInteger(m.won))return null;
  return {id:493,foe,tick:s.lastTick,forms:false,worldChroma:true,edition:f.n,secondFall:f.s2,
    types:f.types??null,recordEdition:m?.ed??null,tries:m?.tries??0,won:m?.won??null};
 }catch{return null;}
}
root.PCG_NATIVE_LEGEND_DEPART=Object.freeze({sourceProof,refs,runtime,create,worldChromaPhase});
})(typeof window!=='undefined'?window:globalThis);
