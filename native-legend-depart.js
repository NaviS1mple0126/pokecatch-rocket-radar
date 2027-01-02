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
 '95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336','b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9',
 '5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e','f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47','6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e'
]);
const src=f=>Function.prototype.toString.call(f),padProofs=new WeakMap(),rotomProofs=new WeakMap(),targetProofs=new WeakMap(),targetSources=new WeakMap(),targetSourcesBySha=new Map();
const modernPad=new Set(['279cf4daccc126b521cc522d9eab0b46a28fc6f61db3fe986e8ccc383f02138b','95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336','b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9','5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e','f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47','6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e']);
function padProof(source,sha){
 if(!modernPad.has(sha))return null;
 const ex=[...source.matchAll(/leaveEvent:([\w$]+),startZone:/g)];if(ex.length!==1)return null;
 const at=source.lastIndexOf('function '+ex[0][1]+'(',ex[0].index),end=source.indexOf('}const ',at);
 if(at<0||end<at||end-at>260)return null;
 const leave=source.slice(at,end+1);
 // 本次只核实原生离开每日团战入口：清除团战、原生恢复地图、治愈队伍并保存。
 const shape=/^function [\w$]+\(\)\{const ([\w$]+)=[\w$]+\(\);if\(!\1\.event\)return;const ([\w$]+)=\1\.event\.back,([\w$]+)=\1\.event\.raid;\1\.event=null,\3&&[\w$]+\.Raids\.clear\(\),[\w$]+\(\2\),([\w$]+)\.healTeam\(\),\4\.save\(\)\}$/;
 if(!shape.test(leave))return null;
 const startEx=[...source.matchAll(/startRaid:([\w$]+),startFete15:/g)];
 if(startEx.length!==1)return {leave};
 const st=source.lastIndexOf('function '+startEx[0][1]+'(',startEx[0].index),endSt=source.indexOf('}function ',st);
 if(st<0||endSt<st||endSt-st>700)return {leave};
 const start=source.slice(st,endSt+1);
 const startShape=/^function [\w$]+\(([\w$]+)\)\{const ([\w$]+)=[\w$]+\(\);if\(\2\.event\?\.raid&&\2\.event\.reg===\1&&\2\.event\.date===[\w$]+\.Raids\.dateKey\(\)\)return!0;const ([\w$]+)=[\w$]+\.Raids\.prepare\(\1\);if\(!\3\)return!1;[\w$]+\(\);const ([\w$]+)=\2\.league\?\.back\?\?\2\.zone\?\.back\?\?\2\.event\?\.back\?\?\2\.chapter;return \2\.zone=null,\2\.tower=null,\2\.league=null,\2\.event=\{\.\.\.\3,back:\4,loops:[\w$]+\.Raids\.tried\(\3\.reg,\3\.date\)\},[\w$]+\(\),([\w$]+)\.healTeam\(\),\5\.save\(\),!0\}$/;
 return {leave,...(startShape.test(start)?{start}:{})};
}
// 同一已核实原包中的原生章节入口，保留正常游戏界面、进章与保存流程。
function rotomProof(source,sha){
 if(!modernPad.has(sha))return null;
 const ex=[...source.matchAll(/setChapter:([\w$]+),simulate:/g)];if(ex.length!==1)return null;
 const start=source.lastIndexOf('function '+ex[0][1]+'(',ex[0].index),end=source.indexOf('}function ',start);
 if(start<0||end<start||end-start>400)return null;
 const set=source.slice(start,end+1),screen=source.match(/goChapter\(([\w$]+)\)\{[^{}]{1,240}\},restartChapter\(([\w$]+)\)\{[^{}]{1,160}\}/g);
 if(!screen||screen.length!==1||!set.includes('.unlocked')||!set.includes('.healTeam()')||!set.includes('.save()')||!screen[0].includes('.setChapter(')||!screen[0].includes('.App.show("adventure")'))return null;
 const split=screen[0].indexOf('},restartChapter(');
 return {set,go:screen[0].slice(0,split+1),restart:screen[0].slice(split+2)};
}
function rotomRefs(ns){return [ns.Game,ns.Game?.save,ns.Game?.enterRegion,ns.Adventure,ns.Adventure?.setChapter,ns.Screens?.adventure,ns.Screens?.adventure?.goChapter,ns.Screens?.adventure?.restartChapter,ns.STORY,ns.DAYTIME,ns.DAYTIME?.phase,ns.WEATHER,ns.WEATHER?.current,ns.App,ns.App?.show,ns.TabLock,ns.TabLock?.mine,ns.SaveWire,ns.SaveWire?.unpack];}
function rotomReady(ns){try{const p=rotomProofs.get(ns);return !!p&&rotomRefs(ns).every((v,i)=>v!=null&&v===p.refs[i])&&src(ns.Adventure.setChapter)===p.set&&src(ns.Screens.adventure.goChapter)===p.go&&src(ns.Screens.adventure.restartChapter)===p.restart;}catch{return false;}}
function padRefs(ns){return [ns.Adventure,ns.Adventure?.leaveEvent,ns.Adventure?.startRaid,ns.Raids,ns.Raids?.clear,ns.Raids?.prepare,ns.Raids?.block,ns.Raids?.ready,ns.Raids?.picked,ns.Raids?.dateKey,ns.Raids?.bossOn,ns.Raids?.done,ns.Game,ns.Game?.save,ns.TabLock,ns.TabLock?.mine,ns.SaveWire,ns.SaveWire?.unpack];}
function padReady(ns){try{const p=padProofs.get(ns),refs=padRefs(ns);return !!p&&refs.every((v,i)=>v!=null&&v===p.refs[i])&&src(ns.Adventure.leaveEvent)===p.leave&&(!p.start||src(ns.Adventure.startRaid)===p.start);}catch{return false;}}

function sourceProof(source,sha,allowTarget=true){
 if(!reviewed.has(sha)||typeof source!=='string')return null;
 const marker=/goZone\([\w$]+,[\w$]+=0\)\{/g,rows=[...source.matchAll(marker)],exp=[...source.matchAll(/startZone:([\w$]+),leaveZone:/g)];
 if(rows.length!==1||exp.length!==1)return null;
 const start=rows[0].index,end=source.indexOf('},goEvent(',start),begin=source.lastIndexOf('function '+exp[0][1]+'(',exp[0].index);
 const stop=source.indexOf('}const ',begin);
 if(begin<0||stop<begin||stop>exp[0].index||end<start||end-start>2000||stop-begin>2000)return null;
 const go=source.slice(start,end+1),zone=source.slice(begin,stop+1);
 const pad=padProof(source,sha),rotom=rotomProof(source,sha);
 if(!go.includes('.startZone(')||!go.includes('.App.show("adventure")')||!zone.includes('.healTeam()')||!zone.includes('.save()'))return null;
 const proof={go,zone,...(pad?{padLeave:pad.leave,padStart:pad.start??null}:{}),...(rotom?{rotom}:{})};
 // 一次性自动抓只允许完整已审查构建。原包证明不进入公开兼容对象，避免投影外观等价比较和日志携带整包。
 if(allowTarget&&['f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47','6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e'].includes(sha)){targetSources.set(proof,source);targetSourcesBySha.set(sha,source);}
 return proof;
}
// 仅投影图鉴描述、公告文本和图标版本。所有玩法、依赖、区服/存档/世界首领代码仍须逐字节相符。
// 仅在当前完整构建未审查时运行，命中后仍逐项核实已加载的原生函数和玩家现场。
const projectionRefs=new Map([
 ['0e83558e2cec3a6abf8bdeab1f4a0aa544ef86b2ee1c3cf435d58d9926692726','5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e'],
 ['fac8f1d9128afb6317868879d36b7c3dee38e6814c72c5c9ac745595bb995d1e','f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47'],
 ['5cad0b393a25083e0571b85c13bb5ebc1eedc45a7c760e851f5dcc414174d005','6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e']
]);
async function adaptiveProof(source,hash){
 if(typeof source!=='string'||source.length>12000000||typeof hash!=='function')return null;
 const icon=/\.ICON_REV="\?i=\d{1,12}"/g,log=/\.CHANGELOG=\[\{date:"\d{4}-\d\d-\d\d",title:"[^"\\<>\x00-\x1f]{1,200}"\}\](?=,[\w$]+\.TabLock=)/g;
 const start=source.indexOf('.POKEDEX=[{id:'),end=source.indexOf('.EVOLUTIONS={',start);
 if(start<0||source.indexOf('.POKEDEX=[{id:',start+1)>=0||end<=start||end-start>1200000||[...source.matchAll(icon)].length!==1||[...source.matchAll(log)].length!==1)return null;
 const texts=/(,genus:)"[^"\\<>\x00-\x1f]{1,150}"(,flavor:)"[^"\\<>\x00-\x1f]{1,1600}"(,learn:\[)/g;
 const projected=(source.slice(0,start)+source.slice(start,end).replace(texts,'$1~$2~$3')+source.slice(end)).replace(icon,'.ICON_REV="~"').replace(log,'.CHANGELOG=[~]');
 const reference=projectionRefs.get(await hash(new TextEncoder().encode(projected)));
 return reference?sourceProof(source,reference,false):null;
}
// 这些只是可保持打开的原生游戏页，不含登入、弹窗与队伍编辑等状态；实际占用另由 MAIN 核实。
const padPage=page=>['adventure','map','pokedex','pension','achievements'].includes(page);
function refs(ns){
 const g=ns.Game,z=ns.LegendZones,a=ns.Adventure,sc=ns.Screens?.adventure;
 return [g,z,a,sc,ns.App,ns.STORY,ns.CONFIG,ns.TabLock,ns.SaveWire,sc?.goZone,a?.startZone,g?.save,g?.getMon,g?.owns,g?.can,g?.healTeam,g?.enterRegion,g?.eventTeam,g?.zoneTeam,z?.get,z?.state,z?.foe,ns.App?.show,ns.TabLock?.mine,ns.SaveWire?.unpack];
}
// 任一类别原生函数发生变化只撤销该类别；共用投球/存档函数变化则撤销所有写权限。
const targetGroups=ns=>({
 common:[ns.Game?.fixedRoll,ns.Game?.buffMult,ns.Game?.sandbox,ns.Game?.hasRoom,ns.Game?.getMon,ns.Game?.can,ns.Game?.owns,ns.Game?.isDup,ns.Game?.overRoom,ns.Game?.save,ns.TabLock?.mine,ns.SaveWire?.unpack],
 loans:ns.FriendLend?.sweep?[ns.FriendLend.sweep,ns.FriendLend.isCopy,ns.FriendLend.mon,ns.FriendLend.taken,ns.FriendLend.offers,ns.FriendLend.keep]:[],
 zone:[ns.Adventure?.startZone,ns.Adventure?.leaveZone,ns.Adventure?.tryCapture,ns.Adventure?.catchProb,ns.Adventure?.catchCtx,ns.STORY?.regionUnlocked,ns.Game?.enterRegion,ns.Game?.zoneTeam,ns.Game?.plannedTeam,ns.LegendZones?.state,ns.LegendZones?.foe],
 elite:[ns.LegendZones?.eliteOpen,ns.LegendZones?.chromaStage,ns.LegendZones?.chromaFoe,ns.LegendZones?.eliteFoe],
 mega:[ns.MegaRaid?.today,ns.MegaRaid?.weekKey,ns.MegaRaid?.bosses,ns.MegaRaid?.open,ns.MegaRaid?.nextStep,ns.MegaRaid?.capDone,ns.MegaRaid?.odds,ns.MegaRaid?.chosen,ns.MegaRaid?.picked],
 world:[ns.WorldBoss?.state,ns.WorldBoss?.catchable,ns.WorldBoss?.shinyId,ns.WorldBoss?.newTry,ns.WorldBoss?.markCaught],
 raid:[ns.Adventure?.startRaid,ns.Adventure?.leaveEvent,ns.Adventure?.tryCapture,ns.Raids?.formOf,ns.Raids?.pityReady,ns.Raids?.lentOf],
 park:[ns.Adventure?.buildChapter,ns.DAYTIME?.indoorNode]
});
const needs={normal:['zone'],elite:['zone','elite'],mega:['zone','elite','mega'],world:['zone','elite','world'],raid:['raid'],park:['park'],loans:[]};
const kindOf=(o)=>o?.raid||o?.key?.startsWith('raid:')?'raid':o?.world||o?.id===493?'world':o?.mega||o?.megaZone?'mega':o?.chroma?'elite':'normal';
function targetReady(ns,kind='normal'){try{const p=targetProofs.get(ns),groups=targetGroups(ns);return !!p&&['common','loans',...(needs[kind]||[])].every(key=>!!p[key]&&p[key].length===groups[key].length&&groups[key].every((f,i)=>f===p[key][i]));}catch{return false;}}
function runtime(ns,p,verifiedSha){
 try{const ok=!!p&&src(ns.Screens.adventure.goZone)===p.go&&src(ns.Adventure.startZone)===p.zone&&refs(ns).every(x=>x!=null);
 if(ok&&p.padLeave&&!padProofs.has(ns)&&src(ns.Adventure.leaveEvent)===p.padLeave&&padRefs(ns).every(x=>x!=null))padProofs.set(ns,{leave:p.padLeave,start:p.padStart,refs:padRefs(ns)});
 if(ok&&p.rotom&&!rotomProofs.has(ns)&&rotomRefs(ns).every(x=>x!=null)&&src(ns.Adventure.setChapter)===p.rotom.set&&src(ns.Screens.adventure.goChapter)===p.rotom.go&&src(ns.Screens.adventure.restartChapter)===p.rotom.restart)rotomProofs.set(ns,{...p.rotom,refs:rotomRefs(ns)});
 const targetSource=verifiedSha===undefined?targetSources.get(p):targetSourcesBySha.get(verifiedSha);if(!targetSource)targetProofs.delete(ns);if(ok&&targetSource&&!targetProofs.has(ns)){const groups=targetGroups(ns);targetProofs.set(ns,Object.fromEntries(Object.entries(groups).filter(([,refs])=>refs.every(f=>typeof f==='function'&&targetSource.includes(src(f))))));}
 return ok;}catch{return false;}
}
// 新版原生进图及保存会清理已用/失效的好友助战。仅在隔离副本核对可能涉及的已保存队伍，不主动清理。
function noLoanCleanup(ns,s){
 const f=ns.FriendLend;if(!f?.sweep)return true;
 const g=ns.Game;if(g?.S!==s)return false;
 try{const rows=Object.entries(s.eventTeams||{}).flatMap(([key,team])=>(team||[]).filter(u=>f.isCopy(u)).map(u=>[key,u]));
  const road=(s.road||[]).filter(u=>f.isCopy(u));if(!rows.length&&!road.length)return true;
  if(!targetReady(ns,'loans'))return false;
  const copy=JSON.parse(JSON.stringify(s));return g.sandbox(copy,()=>{
   const offers=ns.Cloud?.friends?.loaded?new Set(f.offers().map(m=>m.uid)):null;
   return rows.every(([key,u])=>{const m=f.mon(u);return key!=='zone:493'&&!!m?.lent&&!f.taken(m)&&(!offers||offers.has(u));})&&road.every(u=>!offers||offers.has(u));
  })===true&&g.S===s;
 }catch{return false;}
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
  if(!noLoanCleanup(ns,s))return wait('原生会整理已借用队伍，请先核对好友助战');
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
// 到目标前一 K 后，如原生返回章节已生成可能占用首领球的节点，只停靠同区已解锁的纯室内安全章节。
// 不接管玩家主动选择的遭遇，不写 paused、K 或存档，不伪造隐藏状态。
function parkBossK(env,ns,g,k,throws){
 const s=g.S,a=s?.adv,page=ns.App.current,unsafe=n=>n?.type==='static'||!!n?.roamer;
 if(!Array.isArray(a?.nodes)||!a.nodes.slice(a.node).some(unsafe))return {ok:true,reason:''};
 if(!env.verified()||!targetReady(ns,'park')||!noLoanCleanup(ns,s)||!rotomReady(ns)||!env.ready()||env.busy()||!padPage(page)||a.battle||a.pending||a.reward||a.event||a.zone||a.tower||a.league)return {ok:true,reason:'；返回章节含定点/游走遭遇，请手动离开以保留下一球'};
 const region=ns.STORY.regionOf(a.chapter)?.key;
 const roamingPossible=(ns.CONFIG.ROAMING?.GROUPS||[]).some(x=>x.regions?.includes(region)&&x.ids?.some(id=>!s.roam?.caught?.includes(id)));
 const candidate=ns.STORY.chaptersOf(region).filter(ch=>ch!==a.chapter&&ch<=a.unlocked&&ns.STORY.regionOf(ch)?.open===true&&!ns.STORY.CHAPTERS[ch]?.league).find(ch=>{
  const steps=ns.STORY.CHAPTERS[ch]?.steps||[];
  return steps.some(x=>x.kind==='route')&&steps.every(x=>x.kind==='route'?x.wild<=0||!roamingPossible||ns.DAYTIME.indoorNode({...x,ch})===true:['heal','trainer','gym'].includes(x.kind));
 });
 if(!Number.isSafeInteger(candidate))return {ok:true,reason:'；当前地区没有已核实的安全停靠点，请手动离开定点/游走遭遇'};
 try{
  try{if(page==='adventure')ns.Screens.adventure.goChapter(candidate);else if(ns.Adventure.setChapter(candidate)!==true)return {ok:false,reason:'；原生安全停靠未确认，不重复进入'};}catch{/* 原生可能已保存；只验回执，不重发。 */}
  const project=q=>q?.adv?.chapter===candidate&&(q.bossN??0)===k&&q.stats?.throws===throws&&!q.adv.event&&!q.adv.zone&&!q.adv.battle&&Array.isArray(q.adv.nodes)&&!q.adv.nodes.some(unsafe)?[candidate,k,throws,q.adv.nodes.map(n=>[n.type,n.id??null,n.roamer??null])]:null;
  if(g.S!==s||ns.App.current!==page||!project(g.S)||!root.PCG_NATIVE_EXECUTION_COMPAT.localReceipt(ns,g.S,env.scope,project))return {ok:false,reason:'；原生安全停靠回执未知，不重复进入'};
  return {ok:true,reason:'；已原地停靠同区当前无定点/游走章节，请勿再进入其他首领遭遇'};
 }catch{return {ok:false,reason:'；原生安全停靠异常，不重复进入'};}
}
// 洛托姆及其固定形态只在原生时段、天气、前置图鉴和一次性遭遇条件满足时使用。每次重进前核对真实静态节点及首领投球回执。
function createRotomPad(env){
 let grant=null;
 const int=n=>Number.isSafeInteger(n)&&n>=0,forms={479:'rotom-tv',47901:'rotom-heat',47902:'rotom-wash',47903:'rotom-frost',47904:'rotom-fan',47905:'rotom-mow'},names={479:'洛托姆',47901:'加热洛托姆',47902:'清洗洛托姆',47903:'结冰洛托姆',47904:'旋转洛托姆',47905:'切割洛托姆'},rotom=n=>n?.type==='static'&&forms[n.id]===n.once&&!!forms[n.id];
 const chosen=(v,ch,key)=>v.ns.STORY.CHAPTERS[ch]?.steps?.find(x=>x.kind==='static'&&forms[x.id]===x.once&&!!forms[x.id]&&(key==='rotom'?x.id===479:key==='rotom:'+x.once));
 function eligible(v,ch,x){
  if(!x||v.a.gifts?.[x.once]||x.needs||x.after||x.caught&&!x.caught.every(id=>v.s.dex?.[id]))return false;
  const phase=v.ns.DAYTIME.phase().key;if(x.night&&phase!=='night'||x.day&&phase==='night')return false;
  if(x.skies){const weather=v.ns.WEATHER?.current?.({name:x.name,bg:x.bg,fallback:x.fallback,scene:x.scene,indoor:x.indoor,climate:x.climate,habitat:x.habitat,loot:x.loot,ch});if(!x.skies.includes(weather))return false;}
  return true;
 }
 const state=c=>{const ns=env.namespace(),g=ns?.Game,s=c?.save,a=c?.adv;
  return g?.S===s&&ns.Adventure?.state===a&&int(s?.bossN??0)&&int(s?.stats?.throws)?{ns,g,s,a,k:s.bossN??0,throws:s.stats.throws}:null;};
 const verified=v=>v&&env.verified()&&rotomReady(v.ns)&&env.ready()&&v.ns.TabLock.mine()===true&&v.ns.TabLock.lost===false&&v.g.inSandbox()===false&&v.g.saveFailed===false;
 const plain=v=>!v.a.event&&!v.a.zone&&!v.a.tower&&!v.a.league;
 const open=(v,ch)=>int(ch)&&ch<=v.a.unlocked&&v.ns.STORY.regionOf(ch)?.open===true&&!v.ns.STORY.CHAPTERS[ch]?.league;
 const safeChapter=(v,ch)=>open(v,ch)&&v.ns.STORY.CHAPTERS[ch]?.steps?.every(x=>x.kind!=='static');
 const used=(v,p)=>!!v.a.gifts?.[p.actual.once];
 const finished=(v,p)=>v.a.node>p.actual.index;
 const otherBoss=(v,p=null)=>{const b=v.a.battle;return !!(b&&(b.kind==='static'?b.enemies?.length!==1||!forms[b.enemies[0]?.id]||forms[b.enemies[0]?.id]!==b.once||p&&(p.actual.id!==b.enemies[0].id||p.actual.once!==b.once):!['wild','trainer','gym'].includes(b.kind)||b.roam||b.megaRaid||b.event||b.raid||b.kind==='wild'&&b.enemies?.some(x=>v.g.isLegend?.(x.id))));};
 const protectedWild=v=>v.a.battle?.kind==='wild'&&v.a.battle.enemies?.some(x=>x.shiny||x.nocatch||x.spirit);
 const dangerous=v=>otherBoss(v)||protectedWild(v);
 const receipt=(v,ch,k,throws,expectRotom)=>root.PCG_NATIVE_EXECUTION_COMPAT.localReceipt(v.ns,v.g.S,env.scope,q=>{
  const a=q.adv;if(!a||a.chapter!==ch||a.event||a.zone||a.tower||a.league||(q.bossN??0)!==k||q.stats?.throws!==throws)return null;
  const statics=a.nodes?.filter(n=>n.type==='static').map(n=>[n.id,n.once??null]);if(!statics||expectRotom===true&&(!statics.length||statics.some(([id,once])=>!forms[id]||forms[id]!==once))||expectRotom===false&&statics.length!==0)return null;
  return [ch,a.node,k,throws,Object.keys(forms).map(id=>!!a.gifts?.[forms[id]]),statics];});
 const result=(phase,reason,K,target)=>({available:true,phase,reason,K,target});
 const stop=(phase,reason,v)=>{const target=grant?.target;grant=null;return result(phase,reason,v?.k??null,target);};
 function enter(v,ch,expectRotom,preferred=null){
  const {ns,g,s,k,throws}=v,page=ns.App.current;if(!padPage(page)||!noLoanCleanup(ns,s))return null;
  // 原生章节函数会重新生成地图、治疗并保存；仅冒险画面需要额外重置屏幕提示。
  try{if(page==='adventure'){const screen=ns.Screens.adventure;if(v.a.chapter===ch)screen.restartChapter(ch);else screen.goChapter(ch);}
   else if(ns.Adventure.setChapter(ch)!==true)return null;}catch{/* 原生可能已落盘，只核对回执，不重发。 */}
  const next=state({save:g.S,adv:g.S?.adv});
  if(!next||next.s!==s||next.k!==k||next.throws!==throws||next.ns.App.current!==page||!receipt(next,ch,k,throws,expectRotom===true?null:expectRotom))return null;
  if(expectRotom===true){
   const ns=next.a.nodes,first=ns.findIndex(rotom);
   next.invalid=ns.some(n=>n.type==='static'&&!rotom(n));
   next.absent=first<0||!ns.some(n=>rotom(n)&&n.id===preferred.id&&n.once===preferred.once);
   if(first>=0)next.actual={id:ns[first].id,once:ns[first].once,index:first};
  }
  return next;
 }
 function current(v,ch,preferred){
  if(v.a.chapter!==ch||!Array.isArray(v.a.nodes)||!int(v.a.node)||v.a.nodes.some(n=>n.type==='static'&&!rotom(n)))return null;
  const index=v.a.nodes.findIndex((n,i)=>i>=v.a.node&&rotom(n));
  if(index<0||!v.a.nodes.some((n,i)=>i>=v.a.node&&rotom(n)&&n.id===preferred.id&&n.once===preferred.once)||!receipt(v,ch,v.k,v.throws,null))return null;
  const n=v.a.nodes[index];return {...v,actual:{id:n.id,once:n.once,index}};
 }
 function find(v,ch,preferred,reuse=false){
  if(reuse){const existing=current(v,ch,preferred);if(existing)return existing;}
  let next=v;const attempts=preferred.chance&&preferred.chance<1?4:1;
  for(let i=0;i<attempts;i++){next=enter(next,ch,true,preferred);if(!next||next.invalid||!next.absent||!eligible(next,ch,preferred))return next;}
  return next;
 }
 function arm(r,c){
  const v=state(c),ch=r.source?.chapter;
  if(!verified(v)||v.s.link||!plain(v)||env.hidden()||env.busy()||!padPage(v.ns.App.current)||v.a.paused||v.a.pending||v.a.reward||dangerous(v)||
   r.scope!==env.scope(v.s)||r.revision!==env.revision()||!int(r.targetK)||r.targetK<=v.k||r.targetK-v.k>3000)
   return result('idle','等待原生游戏就绪及页面操作结束，洛托姆未出发',v?.k??null,r.targetK);
  const preferred=chosen(v,ch,r.source.key);
  if(!open(v,ch)||!eligible(v,ch,preferred))return result('unusable','洛托姆章节、时段、天气、前置图鉴或固定遭遇条件不满足',v.k,r.targetK);
  const back=safeChapter(v,v.a.chapter)?v.a.chapter:v.ns.STORY.CHAPTERS.findIndex((_,i)=>v.ns.STORY.regionOf(i)?.key===v.ns.STORY.regionOf(ch)?.key&&safeChapter(v,i)&&v.ns.STORY.CHAPTERS[i].steps.every(x=>!['gift','egg','unlock','trade','find'].includes(x.kind)));
  if(!safeChapter(v,back))return result('idle','未核实洛托姆垫刀结束后的安全返回章节',v.k,r.targetK);
  const next=find(v,ch,preferred,true);if(!next)return result('uncertain','原生洛托姆出发回执待核实，不重复进入',v.k,r.targetK);
  if(next.invalid||next.absent){const returned=enter(next,back,false);return result(returned?'unusable':'uncertain',returned?'洛托姆固定遭遇未生成或存在其他首领，已原生返回，可改用其他来源':'洛托姆固定遭遇未核实，返回待核实',v.k,r.targetK);}
  grant={save:v.s,scope:r.scope,revision:r.revision,ch,back,preferred,actual:next.actual,target:r.targetK,start:v.k,k:v.k,throws:v.throws,nodes:next.a.nodes,stopping:false};
  return result('armed','正在寻找'+names[next.actual.id]+'，失败后原生重进',next.k,r.targetK);
 }
 function poll(r,c){
  const p=grant,v=state(c);if(!p)return null;
  if(!verified(v)||v.s!==p.save||env.scope(v.s)!==p.scope||env.revision()!==p.revision||!plain(v)||v.a.chapter!==p.ch||v.a.nodes!==p.nodes||
   v.k<p.k||v.k-p.k>1||v.throws-p.throws<v.k-p.k)
   return stop('uncertain','洛托姆章节、账号、固定序号或原生状态变化，停止授权',v);
  if(r.command==='bossPadCancel'||env.hidden())p.stopping=true;
  if(!padPage(v.ns.App.current))return stop('uncertain','玩家已离开支持垫刀的页面，未代为切图；请核对当前章节和 K',v);
  // 不能切断玩家的闪光、游走神兽或其他特殊遭遇；不得把未知投球归入洛托姆。
  if(otherBoss(v,p))return stop('uncertain','发现其他首领遭遇，停止自动垫刀，请核对',v);
  if(v.k>p.k&&!finished(v,p))return stop('uncertain','首领投球来源待核实，未重复进章',v);
  const at=v.k>=p.target-1,done=used(v,p),day=!eligible(v,p.ch,p.preferred)&&!done;
  if(p.stopping||at||done||day){
   if(v.a.pending||v.a.reward||env.busy()||protectedWild(v)||!p.stopping&&v.a.battle?.kind==='static'&&!finished(v,p))return result('armed','等待当前洛托姆原生结算，不重复执行',v.k,p.target);
   if(!safeChapter(v,p.back))return stop('uncertain','安全返回章节已变化，请手动核对',v);
   const next=enter(v,p.back,false);if(!next)return stop('uncertain','洛托姆退出回执待核实，不重复返回',v);
   if(!p.stopping&&v.k===p.target-1){const parked=parkBossK(env,next.ns,next.g,next.k,next.throws);return stop(parked.ok?'reached':'uncertain','已到目标前一 K，原生返回'+parked.reason,next);}
   return stop(p.stopping?'stopped':v.k>=p.target?'missed':at?'reached':done?'ended':v.k>p.start?'ended':'unusable',
    p.stopping?'已停止洛托姆垫刀':v.k>=p.target?'已错过指定 K，停止垫刀':at?'已到目标前一 K，原生返回':done?'洛托姆已捕获，核对下一处垫刀来源':'洛托姆出现条件已变化，已返回普通章节',next);
  }
  if(v.k===p.k+1&&finished(v,p)){
   if(v.a.pending||v.a.reward||env.busy()||v.a.battle)return result('armed','等待洛托姆投球结算',v.k,p.target);
   const next=find(v,p.ch,p.preferred);if(!next)return stop('uncertain','洛托姆重进回执待核实，不重复重进',v);
   if(next.invalid||next.absent){const returned=enter(next,p.back,false);return stop(returned?'ended':'uncertain',returned?'洛托姆章生成其他静态遭遇，已返回，核对下一处':'洛托姆章存在其他静态遭遇，返回待核实',returned||v);}
   Object.assign(p,{k:next.k,throws:next.throws,nodes:next.a.nodes,actual:next.actual});
   return result('armed','洛托姆未捕获，已原生重进',next.k,p.target);
  }
  if(finished(v,p)&&v.k===p.k)return stop('uncertain','洛托姆已走过但未确认首领投球，暂停核对',v);
  return result('armed','正在寻找'+names[p.actual.id]+'，失败后原生重进',v.k,p.target);
 }
 return {active:()=>!!grant,arm,poll,reset:()=>{grant=null;}};
}
// 一次性普通神兽原生捕获：仅对确证的构建、现有队伍、固定 K 和不依赖捕获果的命中开绿灯。
function createTargetCapture(env){
 let grant=null,status={available:true,phase:'idle',reason:'未启动指定神兽'};
 const int=n=>Number.isSafeInteger(n)&&n>=0;
 const state=c=>{const ns=env.namespace(),g=ns?.Game,s=c?.save,a=c?.adv,k=s?.bossN??0,throws=s?.stats?.throws;return g?.S===s&&ns.Adventure?.state===a&&int(k)&&int(throws)?{ns,g,s,a,k,throws}:null;};
 const verified=(v,kind)=>!!v&&env.verified()&&targetReady(v.ns,kind)&&env.ready()&&v.ns.TabLock.mine()===true&&v.ns.TabLock.lost===false&&v.g.inSandbox()===false&&v.g.saveFailed===false;
 const out=(phase,reason,v,target=grant?.target)=>status={available:true,phase,reason,K:v?.k??null,target};
 const end=(phase,reason,v)=>{const target=grant?.target;grant=null;return out(phase,reason,v,target);};
 const sameZone=(v,p)=>p.raid?v.a.event?.raid===true&&!v.a.event.fete&&v.a.event.reg===p.raid.region&&v.a.event.date===p.raid.date&&v.a.event.id===p.id:v.a.zone?.id===p.id&&v.a.zone.foe===p.foe&&(p.chroma?v.a.zone.elite===5&&v.a.zone.chroma===2&&!v.a.zone.mcap:p.mega?v.a.zone.elite===1&&v.a.zone.mcap===true&&!v.a.zone.chroma:!v.a.zone.elite&&!v.a.zone.chroma&&!v.a.zone.mcap)&&!v.a.zone.riddle;
 const uidSet=(s,foe,chroma)=>s.mons?.filter(m=>m.id===foe&&!!m.shiny===!!chroma).map(m=>m.uid).sort()||[];
 const projection=(s,foe,chroma,mega)=>[(s.bossN??0),s.stats?.throws,s.adv?.chapter,s.adv?.zone??null,uidSet(s,foe,chroma),chroma?s.elite?.[foe]?.cx??null:mega?s.elite?.[foe]?.mc??null:null,mega?s.megaRaid:null,s.eventTeams,s.items,s.team,s.road,(foe===493||s.adv?.zone?.id===493)?s.wb:null];
 const persisted=(v,foe,chroma,mega,raid)=>root.PCG_NATIVE_EXECUTION_COMPAT.localReceipt(v.ns,v.s,env.scope,s=>raid?[projection(s,foe,chroma,mega),s.adv?.event??null,s.raids?.done,s.raids?.doneBoss,s.raids?.pity]:projection(s,foe,chroma,mega));
 function armRaid(r,c){
  const v=state(c),from=r.source;
  if(!verified(v,'raid')||!padReady(v.ns)||r.consent!==true||root.document?.getElementById('pc-boss-k-auto-target')?.checked!==true||env.hidden()||env.busy()||!padPage(v.ns.App.current)||v.s.link||v.a.paused||v.a.pending||v.a.reward||v.a.event||v.a.zone||v.a.tower||v.a.league||
    r.scope!==env.scope(v.s)||r.revision!==env.revision()||!int(r.targetK)||r.targetK!==v.k+1)return out('idle','团闪目标或原生状态未核实',v,r.targetK);
  const {ns,g,s,a}=v,R=ns.Raids,region=from.region,date=from.date,id=from.id,foe=from.foe,team=s.eventTeams?.['raid:'+region],b=a.battle;
  if(typeof region!=='string'||!int(id)||!int(foe)||from.key!=='raid:'+region+':'+date+':'+id||!Array.isArray(team)||!team.length||new Set(team).size!==team.length||team.length>6||s.teamAway?.['raid:'+region]?.length||s.raids?.pick?.[region]?.length||!team.every(u=>typeof u==='string'&&!/^[fct]:/.test(u)&&s.mons.some(m=>m.uid===u&&!m.lent))||!g.hasRoom()||!a.capture?.on||g.isDup({id:foe,shiny:true,level:ns.CONFIG.MAX_LEVEL},region)||g.overRoom({id:foe,shiny:true,level:ns.CONFIG.MAX_LEVEL},region)||b&&(!['wild','trainer'].includes(b.kind)||b.roam||b.megaRaid||b.event||b.raid||b.horde||b.enemies?.some(x=>x.shiny||x.nocatch||x.spirit||g.isLegend(x.id))))return out('idle','团闪目标、背包空间或已保存自有队伍未核实',v,r.targetK);
  try{
   const snapshot=()=>JSON.stringify([s.eventTeams,s.teamAway,s.items,s.mons,s.raids,s.bossN,s.stats.throws]);
   if(!noLoanCleanup(ns,s))return out('idle','原生会整理已借用队伍，请先核对好友助战',v,r.targetK);
   const initial=snapshot(),copy=JSON.parse(JSON.stringify(s));
   const proof=g.sandbox(copy,()=>date===R.dateKey()&&R.ready()===true&&R.bossOn(region,date)===id&&R.formOf(id,region,date)===foe&&!R.done(region,date,id)&&R.block(region)==null&&Array.isArray(R.lentOf(region))&&R.lentOf(region).length===0&&(R.picked(region)||[]).every(x=>typeof x.key==='string'&&!/^f[-:]/.test(x.key))?{prob:R.pityReady(region,date)===true?1:ns.CONFIG.RAID.CATCH}:null);
   if(!proof||snapshot()!==initial||g.S!==s||JSON.stringify(copy.eventTeams)!==JSON.stringify(s.eventTeams)||!Number.isFinite(proof.prob)||proof.prob<=0||proof.prob>1||![0,1,2,3].every(i=>g.fixedRoll('bosscatch',r.targetK,i)<Math.pow(proof.prob,.25)))return out('idle','团闪原生条件、固定 K 或助战权限未通过核验',v,r.targetK);
   const page=ns.App.current,p={id,foe,chroma:true,mega:false,raid:{region,date},scope:r.scope,revision:r.revision,target:r.targetK,start:v.k,throws:v.throws,save:s,back:a.chapter,before:uidSet(s,foe,true),team:JSON.stringify(team),groups:JSON.stringify(s.eventTeams),items:JSON.stringify(s.items),away:JSON.stringify(s.teamAway??null),normalTeam:JSON.stringify(s.team),expires:Date.now()+10*60000};
   const started=ns.Adventure.startRaid(region),next=state({save:g.S,adv:g.S?.adv});
   if(started!==true||!next||next.s!==s||next.k!==p.start||next.throws!==p.throws||JSON.stringify(next.s.eventTeams)!==p.groups||JSON.stringify(next.s.items)!==p.items||JSON.stringify(next.s.teamAway??null)!==p.away||JSON.stringify(next.s.team)!==p.normalTeam||!sameZone(next,p)||!Array.isArray(next.s.raids?.allyFrom)||next.s.raids.allyFrom.some(x=>typeof x.key!=='string'||/^f[-:]/.test(x.key))||ns.App.current!==page||!persisted(next,foe,true,false,p.raid))return out('uncertain','原生团闪出发回执待核实，不重复出发',next||v,r.targetK);
   grant=p;return out('target-armed','已原地进入指定每日团闪，等待一次原生投球',next);
  }catch{return out('uncertain','原生团闪出发异常，不重复出发',v,r.targetK);}
 }
 function padOdds(v,src,z,enemy){
  const {ns,g,s}=v,chroma=src.chroma===true,mega=src.megaZone===true,world=src.id===493,C=ns.CONFIG;
  let p,tries=0,from=0,growth=0,cap=1;
  if(mega){p=ns.MegaRaid.odds(src.id,chroma);tries=(chroma?s.elite?.[src.id]?.cx?.tries:s.elite?.[src.id]?.mc?.tries)||0;from=C.MEGA_RAID?.PITY?.FROM??0;growth=C.MEGA_RAID?.PITY?.STEP??0;}
  else if(chroma)p=C.ELITE.CHROMA.CATCH;else if(world)p=C.WORLDBOSS.CATCH;else{
   const copy=JSON.parse(JSON.stringify(s));copy.adv={...copy.adv,zone:{id:src.id,foe:src.foe,level:z.level},battle:null,event:null,league:null,tower:null};
   p=g.sandbox(copy,()=>ns.Adventure.catchProb(ns.Adventure.catchCtx(enemy)));const buff=g.buffMult('capture');cap=Math.min(1,C.CAPTURE_MAX*buff);
   if(g.DEX[src.foe]?.legendary||g.DEX[src.foe]?.mythical){tries=s.legTries?.[src.foe]||0;from=C.LEGEND_PITY?.FROM??0;growth=(C.LEGEND_PITY?.STEP??0)*buff;}
  }
  if(g.S!==s||!Number.isFinite(p)||p<=0||!int(tries)||!int(from)||!Number.isFinite(growth)||growth<0||!Number.isFinite(cap)||cap<=0||p>cap+1e-9&&p<=1)return null;
  return offset=>Math.min(1,cap,p+(Math.max(0,tries+offset-from+1)-Math.max(0,tries-from+1))*growth);
 }
 const miss=(g,K,p)=>{const draws=[0,1,2,3].map(i=>g.fixedRoll('bosscatch',K,i));return Number.isFinite(p)&&p>0&&draws.every(x=>Number.isFinite(x)&&x>=0&&x<1)&&draws.some(x=>x>=Math.pow(p,.25));};
 function optionalConsent(key){const d=root.document;return d?.getElementById('pc-boss-k-optional-run')?.checked===true&&d?.getElementById('pc-boss-k-optional-source-'+key)?.checked===true;}
 function arm(r,c){
  const v=state(c),src=r.source,chroma=src?.chroma===true,mega=src?.megaZone===true,world=src?.id===493,padding=r.optional===true;
  if(grant)return status;
  if(typeof src?.key==='string'&&src.key.startsWith('raid:'))return padding?out('idle','额外来源仅选择确定神兽',v,r.targetK):armRaid(r,c);
  if(!verified(v,kindOf(src))||r.consent!==true||(padding?!optionalConsent(src?.key):root.document?.getElementById('pc-boss-k-auto-target')?.checked!==true)||env.hidden()||env.busy()||!padPage(v.ns.App.current)||v.s.link||v.a.paused||v.a.pending||v.a.reward||v.a.event||v.a.zone||v.a.tower||v.a.league||
   r.scope!==env.scope(v.s)||r.revision!==env.revision()||!int(r.targetK)||(padding?(r.startK!==v.k||r.startThrows!==v.throws||!int(r.stopK)||r.stopK<=v.k||r.stopK>=r.targetK||r.targetK-v.k>3000||r.targetKey===src?.key||r.protectedFoe===src?.foe):r.targetK!==v.k+1)||!int(src?.id)||!int(src?.foe)||src.key!==(world?'world:'+src.edition+(chroma?':shiny:'+src.foe:''):'zone:'+src.id+':'+src.foe+':'+Number(chroma)))return out('idle','当前指定目标或原生环境尚未核实，不自动出发',v,r.targetK);
  const {ns,g,s,a}=v,z=ns.LegendZones.get(src.id),b=a.battle,w=world?ns.WorldBoss.state():null,enemy={id:src.foe,level:chroma||mega?ns.CONFIG.MAX_LEVEL:z?.level,shiny:chroma};
  if(!z||z.id!==src.id||!!z.wb!==world||!!z.mega!==mega||z.mch||z.roam&&!chroma||z.forms||z.cond?.kind==='riddle'||z.region!==ns.STORY.regionOf(a.chapter)?.key&&ns.STORY.regionUnlocked(z.region,a)!==true||z.chromaOf||(world?(!w||w.n!==src.edition||w.phase!=='capture'||!Number.isFinite(w.captureEnd)||w.captureEnd<=g.time()||mega||(chroma?!w.second?.fallAt||ns.WorldBoss.shinyId(w)!==src.foe||ns.LegendZones.eliteOpen(z)!==true||ns.LegendZones.chromaStage(src.id,src.foe)!==2:ns.WorldBoss.catchable(w)!==true||src.foe!==493||ns.LegendZones.state(z)!=='open')):mega?(ns.MegaRaid.today()!==true||!ns.MegaRaid.bosses().includes(src.id)||ns.MegaRaid.open(src.id)!==true||ns.MegaRaid.nextStep(src.id)!==(chroma?6:7)||ns.MegaRaid.capDone(src.id)!==chroma||ns.MegaRaid.chosen()!==src.id||stable(s.megaRaid?.pick)!==stable({w:ns.MegaRaid.weekKey(),id:src.id})||ns.LegendZones.eliteFoe(z)!==src.foe||chroma&&ns.LegendZones.chromaStage(src.id,src.foe)!==2):chroma?ns.LegendZones.eliteOpen(z)!==true||ns.LegendZones.chromaStage(src.id,src.foe)!==2||ns.LegendZones.chromaFoe(z)!==src.foe:ns.LegendZones.state(z)!=='open'||ns.LegendZones.foe(z)!==src.foe||g.owns(src.foe)!==false)||!g.hasRoom()||!a.capture?.on||g.isDup(enemy,z.region)||g.overRoom(enemy,z.region)||
   b&&(!['wild','trainer'].includes(b.kind)||b.roam||b.megaRaid||b.event||b.raid||b.horde||b.enemies?.some(x=>x.shiny||x.nocatch||x.spirit||g.isLegend(x.id))))return out('idle','目标形态、原生捕获空间或当前遭遇不满足，未自动出发',v,r.targetK);
  const team=s.eventTeams?.['zone:'+src.id];
  if(!Array.isArray(team)||!team.length||team.length>6||new Set(team).size!==team.length||s.teamAway?.['zone:'+src.id]?.length||!team.every(uid=>typeof uid==='string'&&!/^[fct]:/.test(uid)&&s.mons.some(m=>m.uid===uid&&!m.lent&&g.getMon(uid)===m&&g.can(m,'zone',src.id)===null)))return out('idle','没有已核实的原生自有队伍，不代编队或借队',v,r.targetK);
  try{
   // 原生临时行进队与玩家保存队分离；在隔离副本中预测原生入场及返回队伍。
   if(!noLoanCleanup(ns,s))return out('idle','原生会整理已借用队伍，请先核对好友助战',v,r.targetK);
   const beforeTeams=JSON.stringify([s.team,s.eventTeams,s.teamAway??null,s.road,s.items]),roster=JSON.parse(JSON.stringify(s)),normalRoad=g.sandbox(roster,()=>g.plannedTeam().slice());
   const copy=JSON.parse(JSON.stringify(s));copy.adv={...copy.adv,zone:{id:src.id,foe:src.foe,level:z.level,...(chroma?{elite:5,chroma:2}:mega?{elite:1,mcap:true}:{})},battle:null,event:null,league:null,tower:null};
   const targetRoad=g.sandbox(copy,()=>g.plannedTeam().slice()),roadValid=road=>Array.isArray(road)&&road.length>0&&road.length<=6&&new Set(road).size===road.length&&road.every(u=>s.mons.some(m=>m.uid===u&&!m.lent));
   if(g.S!==s||JSON.stringify([s.team,s.eventTeams,s.teamAway??null,s.road,s.items])!==beforeTeams||[roster,copy].some(q=>JSON.stringify([q.team,q.eventTeams,q.teamAway??null,q.road,q.items])!==beforeTeams)||!roadValid(normalRoad)||!roadValid(targetRoad)||targetRoad.some(u=>!team.includes(u)))return out('idle','原生活动队伍与返回队伍未核实，未自动出发',v,r.targetK);
   copy.buffs={};if(copy.legTries)delete copy.legTries[src.foe];
   const prob=chroma||mega?ns.CONFIG.ELITE.CHROMA.CATCH:world?ns.CONFIG.WORLDBOSS.CATCH:g.sandbox(copy,()=>ns.Adventure.catchProb(ns.Adventure.catchCtx(enemy)));
   const draws=[0,1,2,3].map(i=>g.fixedRoll('bosscatch',r.targetK,i));
   if(padding){const odds=padOdds(v,src,z,enemy);if(!odds||!Array.from({length:r.stopK-v.k},(_,i)=>miss(g,v.k+i+1,odds(i))).every(Boolean))return out('unusable','原生概率/保底表明本来源区间可能命中，未出发',v,r.targetK);}else if(g.S!==s||!Number.isFinite(prob)||prob<=0||prob>1||!draws.every(x=>Number.isFinite(x)&&x>=0&&x<Math.pow(prob,.25)))return out('idle','当前固定 K 不能在无捕获果条件下保证命中，请手动挑战',v,r.targetK);
   const shield=s=>{const {tryEd,fight,...rest}=s.wb||{};return stable(rest);};
   const page=ns.App.current,p={id:src.id,foe:src.foe,chroma,mega,padding,source:src,stopK:padding?r.stopK:null,lastK:v.k,lastBattles:s.stats.battles||0,world:world?{edition:src.edition,shield:shield(s)}:null,scope:r.scope,revision:r.revision,target:r.targetK,start:v.k,throws:v.throws,save:s,back:a.chapter,before:uidSet(s,src.foe,chroma),team:JSON.stringify(team),groups:JSON.stringify(s.eventTeams),items:JSON.stringify(s.items),away:JSON.stringify(s.teamAway??null),roster:JSON.stringify([s.team,normalRoad]),targetRoster:JSON.stringify([s.team,targetRoad]),megaBefore:stable(s.megaRaid??null),attempts:a.zone?.tries||0,expires:Date.now()+10*60000};
   const started=ns.Adventure.startZone(src.id,chroma?6:mega?7:undefined),next=state({save:g.S,adv:g.S?.adv});
   if(started!==true||!next||next.s!==s||next.k!==p.start||next.throws!==p.throws||JSON.stringify(next.s.eventTeams)!==p.groups||JSON.stringify(next.s.items)!==p.items||JSON.stringify(next.s.teamAway??null)!==p.away||JSON.stringify([next.s.team,next.s.road])!==p.targetRoster||stable(next.s.megaRaid??null)!==p.megaBefore||p.world&&shield(next.s)!==p.world.shield||!sameZone(next,p)||ns.App.current!==page||!persisted(next,p.foe,p.chroma,p.mega,p.raid)||next.a.nodes?.filter(n=>n.type==='static'&&n.zone===p.id&&n.id===p.foe&&(p.chroma?n.shiny===true&&n.elite===5&&n.chroma===2:!n.shiny&&!n.chroma&&(p.mega?n.elite===1:!n.elite))).length!==1||next.a.nodes?.some(n=>n.type==='static'?(n.zone!==p.id||n.id!==p.foe):n.type!=='wild'||n.way!==true||n.roamer||n.megaRaid||n.event))return out('uncertain','原生目标出发回执待核实，不重复出发',next||v,r.targetK);
   grant=p;return padding?out('armed','已进入明确授权的额外垫刀源；真实前台监测至 K='+p.stopK+'，失联可能继续投球',next):out('target-armed','已原地进入指定神兽，等待一次原生投球',next);
  }catch{return out('uncertain','原生目标出发异常，不重复出发',v,r.targetK);}
 }
 function pollPadding(r,v,p,caught){
  const {ns,g,s,a}=v,key=p.source.key;
  if(!sameZone(v,p)){const clean=!a.zone&&!a.event&&a.chapter===p.back&&persisted(v,p.foe,p.chroma,p.mega)&&JSON.stringify([s.team,s.road])===p.roster&&JSON.stringify(s.eventTeams)===p.groups;return end(clean&&!caught?'stopped':'uncertain',caught?'额外来源意外捕获，已停止，不再使用任何来源':'原生来源已离开或回执变化，不重复出发',v);}
  const progressed=v.k!==p.lastK;if(progressed){p.lastK=v.k;p.lastBattles=s.stats.battles||0;p.attempts=a.zone?.tries||0;p.oddsKey=null;}
  const z=ns.LegendZones.get(p.id),w=p.world?ns.WorldBoss.state():null,expired=p.world?(w?.n!==p.world.edition||w?.phase!=='capture'||!Number.isFinite(w.captureEnd)||w.captureEnd<=g.time()):p.mega&&(ns.MegaRaid.today()!==true||ns.MegaRaid.chosen()!==p.id||stable(s.megaRaid??null)!==p.megaBefore);
  const fingerprint=JSON.stringify([v.k,s.buffs?.capture,s.legTries?.[p.foe],s.elite?.[p.id]?.cx?.tries,s.elite?.[p.id]?.mc?.tries]);
  if(p.oddsKey!==fingerprint){p.oddsKey=fingerprint;try{const enemy={id:p.foe,level:p.chroma||p.mega?ns.CONFIG.MAX_LEVEL:z.level,shiny:p.chroma},odds=padOdds(v,p.source,z,enemy);p.nextMiss=!!odds&&miss(g,v.k+1,odds(0));}catch{p.nextMiss=false;}}
  const stopped=r.command==='bossPadCancel'||r.command==='bossPadTargetCancel'||env.hidden()||Date.now()>p.expires||!optionalConsent(key),changed=expired||JSON.stringify([s.team,s.road])!==p.targetRoster||!g.hasRoom()||!a.capture?.on||JSON.stringify(s.eventTeams?.['zone:'+p.id])!==p.team||v.throws-p.throws!==v.k-p.start,weak=(s.stats.battles||0)-p.lastBattles>12||(p.chroma||p.mega)&&(a.zone?.tries||0)>p.attempts+3,over=v.k>p.stopK||v.k>=p.target;
  if(!(stopped||changed||weak||caught||over||v.k>=p.stopK||!p.nextMiss))return out('armed','前台监测额外来源，预计安全至 K='+p.stopK+'；失联可能继续投球',v);
  if(a.pending||a.reward||env.busy())return out('armed','已触发停止；等待原生结算空档，请立即核对当前页面',v);
  try{const k=v.k,throws=v.throws;ns.Adventure.leaveZone();const next=state({save:g.S,adv:g.S?.adv});
   if(!next||next.a.zone||next.a.event||next.k!==k||next.throws!==throws||next.a.chapter!==p.back||JSON.stringify([next.s.team,next.s.road])!==p.roster||!persisted(next,p.foe,p.chroma,p.mega))return end('uncertain','额外来源退出回执未知，不重复执行',next||v);
   if(over||caught||changed)return end('uncertain',caught?'额外来源意外捕获，已停止，不再自动换源':over?'已越过预计安全 K，停止所有垫刀':'来源规则、资源或投球回执变化，已原生退出',next);
   if(stopped)return end('stopped','已原生退出额外来源；失联前后的 K 请核对',next);
   if(k===p.target-1){const parked=parkBossK(env,next.ns,next.g,k,throws);return end(parked.ok?'reached':'uncertain','已经到达目标前一 K，原生退出'+parked.reason,next);}
   return end(k===p.start?'unusable':'optional-ended',weak?'本来源未稳定获胜，已退出，核对其他已授权来源':'预计下一球可能命中或本来源安全区间结束，已原生退出，不代捕获',next);
  }catch{return end('uncertain','额外来源原生退出异常，不重复提交',v);}
 }
 function poll(r,c){
  const v=state(c),p=grant;if(!p)return status;
  if(!verified(v,kindOf(p))||v.s!==p.save||env.scope(v.s)!==p.scope||env.revision()!==p.revision||v.k<p.start||v.throws-p.throws<v.k-p.start||v.a.battle?.roam||v.a.battle?.megaRaid||v.a.battle?.event&&!p.raid)return end('uncertain','指定目标账号、K 或投球依据变化，不重复出发',v);
  const caught=uidSet(v.s,p.foe,p.chroma).some(uid=>!p.before.includes(uid))&&(!p.raid||v.ns.Raids.done(p.raid.region,p.raid.date,p.id)===true)&&(!p.world||(p.chroma?v.s.elite?.[p.foe]?.cx?.ed===p.world.edition:v.s.wb?.caught===p.world.edition));
  if(p.padding)return pollPadding(r,v,p,caught);
  if(!sameZone(v,p)){const ok=v.k===p.target&&caught&&v.a.chapter===p.back&&(!p.roster||JSON.stringify([v.s.team,v.s.road])===p.roster)&&(!p.normalTeam||JSON.stringify(v.s.team)===p.normalTeam)&&persisted(v,p.foe,p.chroma,p.mega,p.raid);return end(ok?'target-caught':'uncertain',ok?'指定神兽入包已核实':'原生目标区域变化或入包回执未核实，不重发',v);}
  if(v.k>=p.target||(r.command==='bossPadTargetCancel'||r.command==='bossPadCancel')||env.hidden()||Date.now()>p.expires||(p.chroma||p.mega)&&(v.a.zone?.tries||0)>p.attempts+3||!v.g.hasRoom()||!v.a.capture?.on||JSON.stringify(v.s.eventTeams?.[p.raid?'raid:'+p.raid.region:'zone:'+p.id])!==p.team){
   if(v.a.pending||v.a.reward||env.busy())return out('target-armed','等待原生结算，暂不执行额外动作',v);
   try{const k=v.k,throws=v.throws;if(p.raid)v.ns.Adventure.leaveEvent();else v.ns.Adventure.leaveZone();const next=state({save:v.g.S,adv:v.g.S?.adv});
    if(!next||next.a.zone||next.a.event||next.k!==k||next.throws!==throws||next.a.chapter!==p.back||p.roster&&JSON.stringify([next.s.team,next.s.road])!==p.roster||p.normalTeam&&JSON.stringify(next.s.team)!==p.normalTeam||!persisted(next,p.foe,p.chroma,p.mega,p.raid))return end('uncertain','原生退出回执未核实，不重复退出',next||v);
    return end(k===p.target&&caught?'target-caught':k>=p.target?'target-missed':'stopped',k===p.target&&caught?'指定神兽入包已核实，原生退出':'已停止本次指定目标，不重复投球',next);
   }catch{return end('uncertain','原生退出异常，不重复退出',v);}
  }
  return out('target-armed','等待指定神兽第一次原生投球',v);
 }
 return {active:()=>!!grant,arm,poll,reset:()=>{grant=null;}};
}
// 每日团闪垫刀只使用已经在打的原生团战。玩家明确授权后才监控停止，绝不改计数、概率或存档。
function createPadStop(env){
 const rotomPad=createRotomPad(env),targetCapture=createTargetCapture(env);let grant=null,status={phase:'idle',reason:'未开启每日团闪自动停'};
 const int=n=>Number.isSafeInteger(n)&&n>=0,reply=()=>({...status,available:true});
 const end=(phase,reason,K=null)=>{grant=null;status={phase,reason,K,target:status.target??null};return reply();};
 const source=c=>{const ns=env.namespace(),g=ns?.Game,s=c?.save,a=c?.adv,k=s?.bossN??0,throws=s?.stats?.throws,e=a?.event;
  return ns&&g?.S===s&&ns.Adventure?.state===a&&int(k)&&int(throws)&&e?.raid===true&&!e.fete&&typeof e.reg==='string'&&typeof e.date==='string'&&int(e.id)&&e.id>0?{ns,g,s,a,e,k,throws}:null;};
 const verified=v=>env.verified()&&padReady(v.ns)&&env.ready()&&v.ns.TabLock.mine()===true&&v.ns.TabLock.lost===false&&v.g.inSandbox()===false&&v.g.saveFailed===false;
 const same=(v,p)=>v.s===p.save&&v.e===p.event&&env.scope(v.s)===p.scope&&env.revision()===p.revision&&v.e.reg===p.reg&&v.e.date===p.date&&v.e.id===p.id;
 const snapshot=(s,k,throws,back)=>s?.adv&&s.adv.event==null&&s.adv.zone==null&&s.adv.chapter===back&&(s.bossN??0)===k&&s.stats?.throws===throws?[s.bossN??0,s.stats.throws,s.adv.chapter]:null;
 function stop(v,phase,reason){
  if(!grant||!verified(v)||!same(v,grant)||v.a.pending||v.a.reward)return end('uncertain','原生状态变化，未重复离开；请手动核对',v?.k??null);
  const p=grant,back=v.e.back,k=v.k,throws=v.throws;grant=null;
  if(!int(back))return end('uncertain','原生返回地图待核实，未执行',k);
  try{
   v.ns.Adventure.leaveEvent();
   const ok=!!snapshot(v.g.S,k,throws,back)&&root.PCG_NATIVE_EXECUTION_COMPAT.localReceipt(v.ns,v.g.S,env.scope,s=>snapshot(s,k,throws,back));
   if(!ok)return end('uncertain','原生离开回执待核实，不重复提交',k);
   if(phase==='reached'){const parked=parkBossK(env,v.ns,v.g,k,throws);return end(parked.ok?phase:'uncertain',reason+parked.reason,k);}
   return end(phase,reason,k);
  }catch{return end('uncertain','原生离开异常，不重复提交',k);}
 }
 function startRaid(r,c){
  const ns=env.namespace(),g=ns?.Game,s=c?.save,a=c?.adv,k=s?.bossN??0,throws=s?.stats?.throws,from=r.source,b=a?.battle;
  const proofReady=env.verified(),p=padProofs.get(ns);
  if(!from||!proofReady||!p?.start||!g||g.S!==s||!int(k)||!int(throws)||!verified({ns,g})||env.hidden()||env.busy()||
    r.scope!==env.scope(s)||r.revision!==env.revision()||!int(r.targetK)||r.targetK<=k+1||r.targetK-k>3000||
    !padPage(ns.App?.current)||s.link||a.paused||a.pending||a.reward||a.event||a.zone||a.tower||a.league||
    b&&(!['wild','trainer'].includes(b.kind)||b.roam||b.megaRaid||b.event||b.raid||b.horde||b.enemies?.some(x=>x.shiny||x.nocatch||x.spirit||ns.Game.isLegend?.(x.id))))return end('idle','等待特殊遭遇或当前操作结束，再原地开始每日团闪',k);
  const R=ns.Raids,reg=from.region,date=from.date,id=from.id,team=s.eventTeams?.['raid:'+reg];
  if(typeof reg==='string'&&int(id)&&id>0&&date===R.dateKey()&&R.ready()===true&&R.bossOn(reg,date)===id&&R.done(reg,date,id))return end('unusable','本来源已完成，未发起团闪，可重新核对其他来源',k);
  if(typeof reg!=='string'||!int(id)||id<1||date!==R.dateKey()||R.ready()!==true||R.bossOn(reg,date)!==id||R.block(reg)!=null||
    !Array.isArray(team)||!team.length||team.length>6||!team.every(u=>typeof u==='string'&&!/^[fct]:/.test(u)&&s.mons.some(m=>m.uid===u&&!m.lent))||
    (R.picked(reg)||[]).some(x=>typeof x.key!=='string'||/^f[-:]/.test(x.key)))return end('idle','团闪日程、已保存自有队伍或助战条件待核实，不代选队伍',k);
  try{
   if(!noLoanCleanup(ns,s))return end('idle','原生会整理已借用队伍，请先核对好友助战',k);
   const page=ns.App.current,started=ns.Adventure.startRaid(reg),after=source({save:g.S,adv:g.S.adv});
   const project=q=>q?.adv?.event?.raid&&q.adv.event.reg===reg&&q.adv.event.date===date&&q.adv.event.id===id&&(q.bossN??0)===k&&q.stats?.throws===throws?[k,throws,reg,date,id]:null;
   if(started!==true||ns.App.current!==page||!after||!project(g.S)||!root.PCG_NATIVE_EXECUTION_COMPAT.localReceipt(ns,g.S,env.scope,project))return end('uncertain','原生团闪出发回执待核实，不重发',k);
   return handle({...r,source:null},{save:g.S,adv:g.S.adv});
  }catch{return end('uncertain','原生团闪出发异常，不重发',k);}
 }
 // 额外来源不能自动开始；玩家主动进入原生战斗后，可显式请求在安全空档退出。
 function optionalExit(r,c){
  const ns=env.namespace(),g=ns?.Game,s=c?.save,a=c?.adv,z=a?.zone,from=r.source,k=s?.bossN??0,throws=s?.stats?.throws,button=root.document?.getElementById('pc-boss-k-optional-exit');
  const reply=(phase,reason)=>({available:true,phase,reason,K:k});
  if(grant||rotomPad.active()||targetCapture.active()||!button||button.hidden||button.dataset?.source!==from?.key||r.consent!==true||!g||g.S!==s||ns.Adventure?.state!==a||!int(k)||!int(throws)||r.K!==k||r.throws!==throws||r.scope!==env.scope(s)||r.revision!==env.revision()||!env.verified()||!targetReady(ns,kindOf(from))||!env.ready()||env.hidden()||env.busy()||ns.TabLock.mine()!==true||ns.TabLock.lost!==false||g.inSandbox()!==false||g.saveFailed!==false||!padPage(ns.App.current)||s.link)return reply('idle','当前账号、投球回执或原生退出条件待核实');
  const world=from?.id===493,chroma=from?.chroma===true,mega=from?.megaZone===true;
  if(!z||z.id!==from.id||z.foe!==from.foe||z.riddle||from.key!==(world?'world:'+from.edition+(chroma?':shiny:'+from.foe:''):'zone:'+from.id+':'+from.foe+':'+Number(chroma))||world&&ns.WorldBoss.state()?.n!==from.edition||(chroma?z.elite!==5||z.chroma!==2||z.mcap:mega?z.elite!==1||z.mcap!==true||z.chroma:z.elite||z.chroma||z.mcap))return reply('idle','当前原生捕获场与所选垫刀来源不一致');
  if(a.pending||a.reward||a.battle||ns.Adventure.simulating)return reply('idle','等待原生战斗/结算安全空档；不会代取消战斗或自动重试');
  const projectBefore=q=>q?.adv?.zone?.id===z.id&&q.adv.zone.foe===z.foe&&q.adv.zone.back===z.back&&q.adv.zone.elite===z.elite&&q.adv.zone.chroma===z.chroma&&q.adv.zone.mcap===z.mcap&&(q.bossN??0)===k&&q.stats?.throws===throws?[k,throws,z.id,z.foe,q.adv.zone.back]:null;
  if(!root.PCG_NATIVE_EXECUTION_COMPAT.localReceipt(ns,s,env.scope,projectBefore))return reply('uncertain','投球保存回执未知，不执行退出');
  try{const back=z.back,team=JSON.stringify(s.team),groups=JSON.stringify(s.eventTeams),items=JSON.stringify(s.items),page=ns.App.current;ns.Adventure.leaveZone();
   const project=q=>q?.adv?.zone==null&&q?.adv?.event==null&&q.adv.chapter===back&&(q.bossN??0)===k&&q.stats?.throws===throws&&JSON.stringify(q.team)===team&&JSON.stringify(q.eventTeams)===groups&&JSON.stringify(q.items)===items?[k,throws,back,team,groups,items]:null;
   return g.S===s&&ns.App.current===page&&project(g.S)&&root.PCG_NATIVE_EXECUTION_COMPAT.localReceipt(ns,s,env.scope,project)?reply('optional-left','已原生退出手动来源，投球序号、队伍和库存回执一致'):reply('uncertain','原生退出回执未知，不重复提交');
  }catch{return reply('uncertain','原生退出异常，不重复提交');}
 }
 function handle(r,c){
  if(r.command==='bossPadOptionalExit')return optionalExit(r,c);
  if(r.command==='bossPadCheck'){const ns=env.namespace(),verified=!!env.verified();return {available:true,verified,rotom:verified&&rotomReady(ns),raid:verified&&padReady(ns),target:verified&&['normal','elite','mega','raid','world'].some(k=>targetReady(ns,k)),targetNormal:verified&&targetReady(ns,'normal'),targetElite:verified&&targetReady(ns,'elite'),targetMega:verified&&targetReady(ns,'mega'),targetRaid:verified&&targetReady(ns,'raid')&&padReady(ns),targetWorld:verified&&targetReady(ns,'world'),optionalPad:verified&&['normal','elite','mega','world'].some(k=>targetReady(ns,k))};}
  if(r.command==='bossPadTargetArm'||r.command==='bossPadOptionalArm'){if((r.command==='bossPadOptionalArm')!==(r.optional===true))return {available:true,phase:'idle',reason:'来源授权类型不匹配'};return grant||rotomPad.active()?reply():targetCapture.arm(r,c);}
  if(r.command==='bossPadTargetPoll'||r.command==='bossPadTargetCancel'||targetCapture.active())return targetCapture.poll(r,c);
  if(rotomPad.active()){if(r.command==='bossPadArm')return reply();status=rotomPad.poll(r,c);return status;}
  if(r.command==='bossPadArm'&&(r.source?.key==='rotom'||r.source?.key?.startsWith('rotom:'))&&!grant){status=rotomPad.arm(r,c);return status;}
  const v=source(c);if(r.command==='bossPadArm'&&!v&&r.source&&!grant)return startRaid(r,c);
  if(r.command==='bossPadArm'){
   if(grant)return reply();
   if(v&&r.source&&(r.source.region!==v.e.reg||r.source.date!==v.e.date||r.source.id!==v.e.id))return end('idle','当前团闪不是所选垫刀来源，请先退出',v.k);
   if(!v||!verified(v)||env.hidden()||env.busy()||r.scope!==env.scope(v.s)||r.revision!==env.revision()||!int(r.targetK)||r.targetK<=v.k||r.targetK-v.k>3000||v.ns.Raids.dateKey()!==v.e.date||v.ns.Raids.bossOn(v.e.reg,v.e.date)!==v.e.id||v.ns.Raids.done(v.e.reg,v.e.date,v.e.id))return end('idle','先进入已核实的每日团闪捕获战，保持页面可见',v?.k??null);
   grant={save:v.s,event:v.e,scope:r.scope,revision:r.revision,reg:v.e.reg,date:v.e.date,id:v.e.id,start:v.k,throws:v.throws,target:r.targetK};
   status={phase:'armed',reason:'监测当前每日团闪，目标前一 K 原生离开',K:v.k,target:r.targetK};
  }
  if(!grant)return reply();
  const p=grant;
  if(!v||!same(v,p))return end('uncertain','当前团战或账号已变化，自动停已解除',v?.k??null);
  if(!verified(v)||v.k<p.start||v.throws-p.throws!==v.k-p.start||v.ns.Raids.dateKey()!==p.date||v.ns.Raids.bossOn(p.reg,p.date)!==p.id)return end('uncertain','固定首领序号或活动依据变化，停止授权',v.k);
  if(r.command==='bossPadCancel'||env.hidden())return stop(v,'stopped','已按请求原生退出垫刀团战');
  if(v.k>=p.target)return stop(v,'missed','已超过指定 K，停止垫刀并重新预测');
  if(v.k===p.target-1)return stop(v,'reached','已核实目标前一 K，原生退出，等待指定神兽');
  if(v.ns.Raids.done(p.reg,p.date,p.id))return stop(v,'ended','垫刀团闪提前捕获，已核实原生退出');
  status={...status,K:v.k};return reply();
 }
 return {handle,reset:()=>{rotomPad.reset();targetCapture.reset();return end('idle','监测已解除');}};
}
root.PCG_NATIVE_LEGEND_DEPART=Object.freeze({sourceProof,adaptiveProof,targetProofAvailable:p=>targetSources.has(p),refs,runtime,create,worldChromaPhase,padReady,createPadStop});
})(typeof window!=='undefined'?window:globalThis);
