// Read-only adapter for the verified native breeder. No game state, roll inputs or receipts
// are persisted. Never call tick/lay/open/hatch; server outcomes stay unknown until confirmed.
(function(root){
'use strict';
const builds=new Set(['c66a5bfb29']), nn=n=>Number.isSafeInteger(n)&&n>=0, id=n=>nn(n)&&n>0,
 uid=s=>typeof s==='string'&&s.length>0&&s.length<=128, prob=n=>Number.isFinite(n)&&n>=0&&n<=1,
 bad=(reason,eggId=null)=>({known:false,eggId,familyKey:null,owned:null,cap:null,remaining:null,reason}),
 unknown=(reason,base={})=>({known:false,reason,source:'unknown',eggIndex:null,actualParentKnown:false,actualParentUid:null,boostQueued:null,berryStock:null,opportunities:[],eggs:[],watchedUids:[],ownedMatches:[],ownedMatchesKnown:false,...base});
function common(c){return !!c&&builds.has(c.expectedBuild)&&c.game?.S===c.save&&Array.isArray(c.save?.mons)&&Array.isArray(c.save.pension?.mons)&&Array.isArray(c.save.pension.eggs)&&c.save.pension.mons.length<=4&&c.save.pension.eggs.length<=4;}
// canLay may bootstrap mega inventory for Audino. Never let a read initialize that ledger.
function canInspect(c,m){
 const base=c.forms?.baseOf?.(m.id)??m.id;
 return base!==531||!!(c.save.mega?.g&&c.save.mega?.s);
}
function species(c,m){const cfg=c.config.PENSION;if(!cfg.LAYS||!id(m?.id))return null;
 const e=cfg.LAYS[m.id]??c.forms.eggOf(m.id)??c.game.famHead(m.id);return id(e)&&c.game.DEX?.[e]?e:null;}
function spiky(c,m,e){const rule=c.config.PENSION.SPIKY_PICHU;return rule&&rule.egg===e&&rule.parents?.includes(m.id)&&rule.rate>0?rule:null;}
function stable(c,e){return Array.isArray(c.forms.LIST)&&!c.forms.LIST.some(f=>f?.base===e&&(f.female||f.weather?.length));}
// Full native regional shiny pool includes held and escrow Pokémon. Count legal identical
// offspring by appending to a detached pool, not by mutating ownedMons or merely counting dex slots.
function family(c,m,exactEggId){
 try{
 if(!common(c)||!uid(m?.uid)||m.lent||!id(m.id)||m.id===c.game.DITTO)return bad('原生亲代不可用');
 const g=c.game,usual=species(c,m);if(!usual||!canInspect(c,m)||g.canLay(m)!==true)return bad('亲代当前不可产蛋',usual);
 const alt=spiky(c,m,usual),e=exactEggId??usual;
 if(!id(e)||e!==usual&&e!==alt?.form||exactEggId==null&&alt)return bad('实际蛋种待确认',usual);
 if(!stable(c,e)||!g.DEX[e]||c.specials?.noShiny?.(e)!==false||g.DEX[e].unique||g.DEX[e].legendary||g.DEX[e].mythical)return bad('孵化形态或异色资格待确认',e);
 const orig=g.homeKey(g.regOf(m)),home=g.homeKey(c.forms.regionOf(e)||orig);
 if(!uid(orig)||!uid(home)||!uid(g.groupOf(home))||g.groupOf(orig)!==g.groupOf(home))return bad('地区归属待确认',e);
 const raw=g.famPool(home,true),head=g.famRoot(e);
 if(!Array.isArray(raw)||!id(head))return bad('家族库存不可读',e);
 const pool=raw.filter(x=>g.famRoot(x.id)===head);
 if(pool.some(x=>x.shiny!==true||!uid(x.uid))||new Set(pool.map(x=>x.uid)).size!==pool.length)return bad('家族个体身份不完整',e);
 const each={id:e,reg:home,shiny:true},origCount=pool.length,places=g.famPlaces(e),free=g.famFree(e,pool);
 if(!Array.isArray(places)||!places.every(id)||!nn(free)||free>places.length+1||places.length>128)return bad('家族容量未核实',e);
 const cfg=c.config.PENSION;
 if(cfg.ONE_ONLY!=null&&!Array.isArray(cfg.ONE_ONLY))return bad('特殊家族容量待确认',e);
 const special=Object.values(cfg.LAYS).includes(e)||cfg.ONE_ONLY?.includes(e)===true;
 const shadow=pool.slice();let remaining=0;
 for(let i=0;i<=places.length+2;i++){
  const same=shadow.some(x=>x.id===e),before=g.unplaced(e,shadow),after=g.unplaced(e,[...shadow,each]);
  if(!nn(before)||!nn(after)||after<before)return bad('家族名额判断异常',e);
  const duplicate=same&&(special||after!==before);
  if(i===0&&(g.isDup(each,home)!==duplicate||g.isDup(each,orig)!==duplicate))return bad('原生重复判断不一致',e);
  if(duplicate)return {known:true,eggId:e,familyKey:JSON.stringify([g.groupOf(home),head]),owned:origCount,cap:origCount+remaining,remaining,reason:null};
  shadow.push(each);remaining++;
 }
 return bad('未能验证家族上限',e);
 }catch{return bad('家族容量暂不可读');}
}
function eggRow(c,e,local,time){
 if(!uid(e?.uid)||!id(e.id)||!c.game.DEX?.[e.id]||!nn(e.laidAt)||!nn(e.hatchAt)||e.hatchAt<e.laidAt)return null;
 const ready=nn(time)&&time>=e.hatchAt,exactForm=stable(c,e.id);let state='unknown';
 if(e.so===0||e.so===1)state=e.so?'shiny':'ordinary';
 else if(!('so' in e)&&typeof e.shiny==='boolean')state=e.shiny?'shiny':'ordinary';
 else if(local&&!('so' in e)&&!('shiny' in e)&&nn(e.k)){
  const roll=c.game.fixedRoll('egg',e.k,0),rate=c.game.eggRate(e);
  if(prob(roll)&&roll<1&&prob(rate))state=roll<rate?'predicted-shiny':'predicted-ordinary';
 }
 if(['shiny','predicted-shiny'].includes(state)&&(!exactForm||c.specials?.noShiny?.(e.id)!==false))state='unknown';
 let familyKey=null;
 if(exactForm){try{
  // Missing region of a gift may depend on a story chapter: do not assign today's region.
  const region=c.forms.regionOf(e.id)||e.reg,head=c.game.famRoot(e.id);
  if(uid(region)&&id(head)){const home=c.game.homeKey(region),side=uid(home)&&c.game.groupOf(home);if(uid(side))familyKey=JSON.stringify([side,head]);}
 }catch{/* missing native region or family evidence */}}
 return {uid:e.uid,familyKey,confirmed:state==='shiny'||state==='ordinary',deterministic:state.startsWith('predicted-'),id:e.id,parentUid:uid(e.pa?.uid)?e.pa.uid:null,eggIndex:nn(e.k)?e.k:null,shinyState:state,exactForm,ready};
}
function ownedWatch(save,watch=[]){
 if(!Array.isArray(watch)||watch.length>128||watch.some(u=>!uid(u))||new Set(watch).size!==watch.length)return {ownedMatches:[],ownedMatchesKnown:false};
 if(!watch.length)return {watchedUids:[],ownedMatches:[],ownedMatchesKnown:true};
 const away=new Set(),slots=save.under?.slots??[];
 if(!Array.isArray(slots)||slots.some(s=>s?.mons!=null&&!Array.isArray(s.mons))||['mktOut','worldOuts'].some(k=>save[k]!=null&&!Array.isArray(save[k])))return {ownedMatches:[],ownedMatchesKnown:false};
 for(const x of [save.tradeOut,save.tradeIn,...save.mktOut||[],...save.worldOuts||[]])if(uid(x?.mon?.uid))away.add(x.mon.uid);
 const wanted=new Set(watch),seen=new Map();for(const m of [...save.mons,...save.pension.mons.map(x=>x.mon),...slots.flatMap(s=>s?.mons||[])]){
  const u=typeof m==='string'?m:m?.uid;if(wanted.has(u)){if(seen.has(u))seen.set(u,null);else seen.set(u,m);}
 }
 const ownedMatches=[];let exact=!watch.some(u=>away.has(u));
 for(const [u,m] of seen){
  if(!id(m?.id)||m.lent||typeof m.shiny!=='boolean'||/^(?:t|c|f):/.test(u)||away.has(u)){exact=false;continue;}
  if(m.shiny===true)ownedMatches.push({uid:u,id:m.id,shiny:true});
 }
 // An ambiguous watched identity is not evidence of absence or duplicate-to-XP.
 return {ownedMatches,ownedMatchesKnown:exact,watchedUids:exact?watch.slice():[]};
}
function berryStock(c){
 try{const n=c.game.itemCount('belue-berry'),raw=c.save.items?.['belue-berry']??0;
 return c.save.items&&nn(raw)&&nn(n)&&n===raw?n:null;}catch{return null;}
}
function project(c){
 try{
 if(!common(c)||!uid(c.scope))return unknown('当前游戏版本或培育屋状态未核实');
 const {save,game:g}=c,p=save.pension,local=c.config?.SOLO===true&&c.cloud?.eggServer===false,
 next=nn(p.laid)?p.laid:null,queue=p.bx??0,gifts=p.wait??[],parents=c.parentUids;
 const time=c.clockSure===true?g.time():null,eggs=p.eggs.map(e=>eggRow(c,e,local,time));
 if(eggs.some(e=>!e)||new Set(eggs.map(e=>e.uid)).size!==eggs.length)return unknown('蛋位记录不完整');
 const base={...ownedWatch(save,c.watchUids),eggIndex:next,boostQueued:nn(queue)&&queue<=4?queue:null,berryStock:berryStock(c),eggs,opportunities:[],source:local?'native-local':'native-unconfirmed'};
 if(!Array.isArray(parents)||parents.length>128||parents.some(x=>!uid(x))||new Set(parents).size!==parents.length)return unknown('繁育名单身份冲突',base);
 const seated=new Set(p.mons.map(x=>x?.mon?.uid)),roster=new Map(),selected=new Set(parents);
 for(const m of [...save.mons,...p.mons.map(x=>x?.mon)])if(selected.has(m?.uid))roster.set(m.uid,roster.has(m.uid)?null:m);
 const capacities=new Map(),capacityFor=(m,e)=>{
  // Memo exists for one frozen reading only; never reuse across native save changes.
  const key=JSON.stringify([m.id,m.shiny===true,g.regOf(m),e]);
  if(!capacities.has(key))capacities.set(key,family(c,m,e));return {...capacities.get(key)};
 };
 let draw,kindDraw;
 
 let reason=!local?'异色由游戏确认，暂不能预判':next==null?'等待真实产蛋序号':!Array.isArray(gifts)||gifts.length?'前方有待入槽的赠礼蛋':base.boostQueued==null?'已喂靛莓果队列不明':null;
 if(!reason&&(save.trainer?.id==null||save.trainer?.since==null))reason='账号身份未核实';
 if(!reason&&eggs.some(e=>e.eggIndex!=null&&e.eggIndex>=next))reason='蛋序号与现有蛋不一致';
 // Counterfactual parent outcomes do not imply that the current roster will select that parent.
 // Prerequisite helpers run only when the pension already exists; order is exactly native layer order.
 base.actualParentKnown=false;base.actualParentUid=null;
 if(!reason&&p.mons.every(x=>uid(x?.mon?.uid)&&canInspect(c,x.mon))&&typeof g.pensionLayers==='function'&&typeof g.pensionDitto==='function'){
  const ditto=g.pensionDitto(),layers=g.pensionLayers();
  if(ditto&&ditto.id===g.DITTO&&p.mons.some(x=>x.mon===ditto)&&Array.isArray(layers)&&layers.length>0&&layers.length<4&&layers.every(x=>p.mons.includes(x))&&new Set(layers.map(x=>x.mon.uid)).size===layers.length&&layers.every(x=>x.mon!==ditto)){
   const r=g.fixedRoll('egg',next,1);
   if(prob(r)&&r<1){base.actualParentKnown=true;base.actualParentUid=layers[Math.floor(r*layers.length)].mon.uid;}
  }
 }
 const cfg=c.config.PENSION;
 if(!reason&&(cfg.SHINY_BERRY!=='belue-berry'||cfg.SHINY_BERRY_MULT!==2||cfg.SHINY_BERRY_MAX!==4))reason='游戏喂果规则已变化';
 for(const u of parents){
  const row={uid:u,eggId:null,shiny:null,withBerry:null,classification:'unknown',deterministic:false,seated:seated.has(u),selectedNow:base.actualParentKnown?base.actualParentUid===u:null,capacity:bad('亲代不在可用库存'),reason};
  base.opportunities.push(row);
  try{
   const m=roster.get(u);
   if(!id(m?.id)||m.lent||m.id===g.DITTO||!canInspect(c,m)||g.canLay(m)!==true){row.reason='亲代当前不可产蛋';continue;}
   const regular=species(c,m),alt=spiky(c,m,regular);
   row.eggId=regular;row.capacity=capacityFor(m);
   if(reason)continue;
   if(!regular){row.reason='无原生蛋种';continue;}
   if(alt){const r=kindDraw??=g.fixedRoll('egg',next,2);if(!prob(r)||r===1||!prob(alt.rate)){row.reason='特殊蛋种待确认';continue;}row.eggId=r<alt.rate?alt.form:regular;row.capacity=capacityFor(m,row.eggId);}
   if(!row.capacity.known){row.reason=row.capacity.reason;continue;}
   const spec={id:row.eggId,reg:g.regOf(m),...(m.shiny?{sp:2}:{})},
   a=g.eggRate(spec),b=g.eggRate({...spec,bx:1}),r=draw??=g.fixedRoll('egg',next,0);
   if(!prob(a)||!prob(b)||!prob(r)||r===1||b<a){row.reason='异色规则暂不可读';continue;}
   const natural=r<a,boosted=r<b;Object.assign(row,{shiny:queue?boosted:natural,withBerry:boosted,deterministic:true,
    classification:natural?'natural':boosted?(queue?'preloaded':'berry-only'):'ordinary',reason:null});
  }catch{row.reason='亲代或原生规则不可读';}
 }
 return {...base,known:!reason,reason};
 }catch{return unknown('培育状态暂不可读');}
}
// Folded table only. Every row assumes one ordinary production event, the same
// available parents and no newly queued fruit/gift. Nothing here participates in routing.
function future(c,horizon=12){
 const failure=(reason,observed={})=>({known:false,reason,source:observed.source??'unknown',
  eggIndex:observed.eggIndex??null,boostQueued:observed.boostQueued??null,horizon:nn(horizon)&&horizon<=12?horizon:0,conditional:true,rows:[]});
 if(!nn(horizon)||horizon<1||horizon>12)return failure('预览最多 12 枚蛋');
 try{
  const current=project({...c,watchUids:[]});
  if(current.known!==true||current.source!=='native-local'||!nn(current.eggIndex)||!nn(current.boostQueued)||
     !nn(current.eggIndex+(horizon-1)))return failure(current.reason||'原生未来预测待确认',current);
  const {game:g,save}=c,selected=new Set(c.parentUids),roster=new Map();
  for(const m of [...save.mons,...save.pension.mons.map(x=>x?.mon)])if(selected.has(m?.uid))roster.set(m.uid,roster.has(m.uid)?null:m);
  const prepared=new Map(),forms=new Map();
  for(const row of current.opportunities){
   const m=roster.get(row.uid);if(!m||!id(m.id)||m.lent){prepared.set(row.uid,null);continue;}
   try{
    if(!canInspect(c,m)||m.id===g.DITTO||g.canLay(m)!==true)continue;
    const usual=species(c,m),alt=spiky(c,m,usual),reg=g.regOf(m);
    if(!id(usual)||!uid(reg)||alt&&(!id(alt.form)||!prob(alt.rate)))continue;
    const variants=new Map();
    for(const e of new Set(alt?[usual,alt.form]:[usual])){
     const key=JSON.stringify([m.id,m.shiny===true,reg,e]);
     if(!forms.has(key)){
      const cap=row.eggId===e&&row.capacity.known?row.capacity:family(c,m,e);
      let normal=null,boosted=null;
      if(cap.known){
       const spec={id:e,reg,...(m.shiny?{sp:2}:{})},a=g.eggRate(spec),b=g.eggRate({...spec,bx:1});
       if(prob(a)&&prob(b)&&b>=a){normal=a;boosted=b;}
      }
      forms.set(key,{normal,boosted,reason:cap.known?'异色规则暂不可读':cap.reason});
     }
     variants.set(e,forms.get(key));
    }
    prepared.set(row.uid,{usual,alt:alt?{form:alt.form,rate:alt.rate}:null,variants});
   }catch{/* missing read remains unknown */}
  }
  const compact=({uid,eggId,shiny,withBerry,classification,deterministic,reason})=>({uid,eggId,shiny,withBerry,classification,deterministic,reason});
  const rows=[{eggIndex:current.eggIndex,offset:0,boostQueued:current.boostQueued,opportunities:current.opportunities.map(compact)}];
  const hasAlternate=[...prepared.values()].some(p=>p?.alt),hasParent=[...prepared.values()].some(Boolean);
  for(let offset=1;offset<horizon;offset++){
   const index=current.eggIndex+offset,queued=Math.max(0,current.boostQueued-offset),
     roll=hasParent?g.fixedRoll('egg',index,0):null,kindRoll=hasAlternate?g.fixedRoll('egg',index,2):null;
   const opportunities=current.opportunities.map(o=>{
    const row={uid:o.uid,eggId:o.eggId??null,shiny:null,withBerry:null,classification:'unknown',deterministic:false,reason:o.reason||'亲代当前不可预判'};
    const p=prepared.get(o.uid);if(!p)return row;
    if(p.alt&&(!prob(kindRoll)||kindRoll===1))return {...row,reason:'特殊蛋种待确认'};
    row.eggId=p.alt&&kindRoll<p.alt.rate?p.alt.form:p.usual;
    const v=p.variants.get(row.eggId);
    if(v?.normal==null||v.boosted==null||!prob(roll)||roll===1)return {...row,reason:v?.reason||'异色规则暂不可读'};
    const natural=roll<v.normal,boosted=roll<v.boosted;
    return {...row,shiny:queued?boosted:natural,withBerry:boosted,classification:natural?'natural':boosted?(queued?'preloaded':'berry-only'):'ordinary',deterministic:true,reason:null};
   });
   rows.push({eggIndex:index,offset,boostQueued:queued,opportunities});
  }
  return {known:true,reason:null,source:current.source,eggIndex:current.eggIndex,boostQueued:current.boostQueued,horizon,conditional:true,rows};
 }catch{return failure('未来蛋预览暂不可读');}
}
const api=Object.freeze({project,family,future});root.PCG_NURSERY_TARGET_PREDICTION=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis==='undefined'?this:globalThis);
