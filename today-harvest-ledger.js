// Rolling seven Beijing natural days. Receives only per-install salted keys and minimal native evidence.
(function(root){
  'use strict';
  const DAY=86400000,OFFSET=8*3600000, GAP=90000, LIMIT=384, SOURCES=['road','raid','legend','nursery','trade','tower','unknown'];
  const natural=n=>Number.isSafeInteger(n)&&n>=0, pos=n=>natural(n)&&n>0, hash=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
  const validTime=x=>pos(x)&&x<=253402271999999; // ISO calendar through 9999; no local timezone dependence.
  const day=x=>validTime(x)?new Date(x+OFFSET).toISOString().slice(0,10):null;
  const counts=()=>Object.fromEntries(SOURCES.map(k=>[k,0]));
  const empty=()=>({version:1,accounts:{}});
  const blank=d=>({day:d,recorded:false,partial:true,total:null,dexKnown:false,dexNew:null,bySource:counts(),recent:[],entries:[],history:[]});
  function summary(state,account,now){
    const d=day(now),out=blank(d),a=hash(account)&&state?.accounts?.[account];
    if(!d||!a)return out;
    const describe=(key,v)=>{
      const bySource=counts();for(const e of v.rows)bySource[e.source]++;
      return {day:key,partial:!!v.partial,total:v.rows.length,dexKnown:v.dexKnown===true,dexNew:v.dexKnown?v.dex.length:null,bySource};
    };
    out.history=Object.keys(a.days).filter(k=>k>=day(now-6*DAY)&&k<=d&&a.days[k].verified===true).sort().reverse().map(k=>describe(k,a.days[k]));
    if(!a.days[d]?.verified)return out;
    const v=a.days[d],entries=v.rows.map(e=>({speciesId:e.speciesId,at:e.at,source:e.source,newDex:typeof e.newDex==='boolean'?e.newDex:null})).sort((x,y)=>y.at-x.at);
    return {...out,...describe(d,v),recorded:true,entries,recent:entries.slice(0,5)};
  }
  function valid(s){
    return s&&hash(s.account)&&hash(s.scope)&&natural(s.tab)&&validTime(s.gameTime)&&validTime(s.observedAt)&&
      Math.abs(s.gameTime-s.observedAt)<=300000&&Array.isArray(s.recent)&&s.recent.length<=256&&
      s.recent.every(x=>x&&hash(x.key)&&pos(x.speciesId)&&x.speciesId<=1000000&&validTime(x.caughtAt)&&
        x.caughtAt<=s.observedAt&&x.caughtAt>s.observedAt-120000&&SOURCES.includes(x.source)&&
        (x.settledAt==null||x.source==='legend'&&validTime(x.settledAt)&&x.settledAt<=s.gameTime&&Math.abs(x.settledAt-(x.caughtAt+s.gameTime-s.observedAt))<=5000))&&
      (s.repairs==null||Array.isArray(s.repairs)&&s.repairs.length<=32&&s.repairs.every(x=>x&&hash(x.key)&&
        pos(x.speciesId)&&x.speciesId<=1000000&&['trade','tower'].includes(x.source)&&validTime(x.caughtAt)&&x.caughtAt<=s.observedAt-120000&&
        day(x.caughtAt+s.gameTime-s.observedAt)===day(s.gameTime)))&&
      Array.isArray(s.dexIds)&&s.dexIds.length<=4096&&s.dexIds.every(id=>pos(id)&&id<=1000000)&&new Set(s.dexIds).size===s.dexIds.length;
  }
  function apply(prior,s){
    const prev=prior?.version===1?prior:empty();
    if(!valid(s))return {state:prev,harvest:blank(null),changed:false};
    const {account,scope,tab,observedAt:obs,gameTime:now}=s, d=day(now),a=prev.accounts[account],w=a?.water;
    const ignore=()=>({state:prev,harvest:summary(prev,account,now),changed:false});
    if(w&&(obs<=w.observedAt||now<w.gameTime||tab!==w.tab&&!w.broken&&obs-w.observedAt<35000))return ignore();
    const earliest=day(now-6*DAY),days={};
    for(const [k,v] of Object.entries(a?.days||{}))if(k>=earliest&&k<=d)days[k]={...v,rows:v.rows.slice(),dex:v.dex.slice()};
    const ensure=(key,partial=true)=>days[key]||(days[key]={partial,verified:false,rows:[],dex:[],dexKnown:false});
    const delta=w?now-w.gameTime:0;
    const continuous=!!w&&!w.broken&&scope===w.scope&&tab===w.tab&&obs-w.observedAt<=GAP&&Math.abs((obs-w.observedAt)-delta)<=2000;
    const newDay=w&&day(w.gameTime)!==d, v=ensure(d,!(continuous&&newDay));
    if(continuous){v.verified=true;const prevDay=days[day(w.gameTime)];if(prevDay)prevDay.verified=true;}
    if(!continuous){v.partial=true;if(w&&days[day(w.gameTime)])days[day(w.gameTime)].partial=true;}
    const ids=new Set(a?.dexIds||[]),added=s.dexIds.filter(id=>!ids.has(id));
    const currentDex=new Set(s.dexIds);
    const compatible=w&&(w.lastDex||[]).every(id=>currentDex.has(id));
    const dexProof=continuous&&compatible;
    if(dexProof&&!newDay){
      v.dexKnown=true;
      for(const id of added)if(!v.dex.includes(id))v.dex.push(id);
    }else if(dexProof&&newDay&&!added.length)v.dexKnown=true;
    else if(w&&(!dexProof||added.length))v.partial=true;
    // Never assign an untimestamped dex unlock to a side of midnight or to a particular individual if ambiguous.
    if(newDay&&added.length&&days[day(w.gameTime)])days[day(w.gameTime)].partial=true;
    const seen=new Set(Object.values(days).flatMap(x=>x.rows.map(e=>e.key)));
    const blocked=new Set((a?.recentKeys||[]).filter(row=>row[1]>obs-120000).map(row=>row[0]));
    const unique=new Map(),ambiguous=new Set();
    for(const x of s.recent){
      const before=unique.get(x.key);
      if(before&&(before.speciesId!==x.speciesId||before.caughtAt!==x.caughtAt||before.source!==x.source))ambiguous.add(x.key);
      else unique.set(x.key,x);
    }
    const gains=[];
    // A later native receipt can confirm an already recorded source. Never create another row or override a known source.
    const repairOnly=new Map();if(w?.scope===scope)for(const x of s.repairs||[]){
      if(repairOnly.has(x.key)||unique.has(x.key))ambiguous.add(x.key);else repairOnly.set(x.key,x);
    }
    for(const v of Object.values(days))for(let i=0;i<v.rows.length;i++){
      const r=v.rows[i],x=unique.get(r.key)||(days[d]===v?repairOnly.get(r.key):null);
      if(r.source==='unknown'&&(!r.scope||r.scope===scope)&&w?.scope===scope&&x&&x.source!=='unknown'&&!ambiguous.has(x.key)&&r.speciesId===x.speciesId&&
          Math.abs(x.caughtAt+(now-obs)-r.at)<=2000)v.rows[i]={...r,source:x.source};
    }
    for(const x of [...unique.values(),...Array.from(repairOnly.values()).filter(r=>r.source==='tower')]){
      if(!w||ambiguous.has(x.key)||seen.has(x.key)||blocked.has(x.key)||x.caughtAt<=w.observedAt)continue;
      // After a break, only direct native legendary settlements or proven tower-egg acquisitions after the same-scope watermark may count.
      const legendReceipt=x.source==='legend'&&validTime(x.settledAt)&&scope===w.scope&&x.settledAt>w.gameTime&&x.settledAt<=now;
      const towerReceipt=x.source==='tower'&&scope===w.scope&&day(x.caughtAt+(now-obs))===d;
      const receipt=legendReceipt||towerReceipt;
      if(!continuous&&!receipt)continue;
      // Native caughtAt is the device time at receipt. Translate using the trusted game clock, rejecting ambiguous midnight drift.
      const at=legendReceipt?x.settledAt:x.caughtAt+(now-obs),before=x.caughtAt+(w.gameTime-w.observedAt),key=day(at);
      if(at<w.gameTime||at>now||!key||key!==day(before)){v.partial=true;continue;}
      const target=ensure(key);target.verified=true;if(!continuous)target.partial=true;if(target.rows.length>=LIMIT){target.partial=true;continue;}
      const row={scope,key:x.key,speciesId:x.speciesId,at,source:x.source,newDex:dexProof&&ids.has(x.speciesId)?false:null};
      target.rows.push(row);gains.push(row);seen.add(x.key);
    }
    // New dex entries count independently from acquisition (e.g. evolution), never duplicate an unlock badge.
    if(dexProof&&!newDay)for(const id of added){
      const matched=gains.filter(e=>e.speciesId===id);if(matched.length===1)matched[0].newDex=true;
    }
    for(const id of s.dexIds)ids.add(id);
    if(ids.size>4096)return ignore();
    const recentKeys=new Map((a?.recentKeys||[]).filter(row=>row[1]>obs-120000));
    for(const x of s.recent)recentKeys.set(x.key,x.caughtAt);
    const next={...prev.accounts,[account]:{days,water:{tab,scope,observedAt:obs,gameTime:now,lastDex:s.dexIds.slice()},dexIds:[...ids],recentKeys:[...recentKeys]}};
    for(const k of Object.keys(next).filter(k=>k!==account))if(next[k].water.gameTime<now-7*DAY)delete next[k];
    for(const k of Object.keys(next).sort((l,r)=>next[r].water.observedAt-next[l].water.observedAt).slice(8))delete next[k];
    const state={version:1,accounts:next};
    return {state,harvest:summary(state,account,now),changed:true};
  }
  function interrupt(state,tab,except=null,at=Infinity){
    if(!state?.accounts||!natural(tab))return state;
    let next=state;
    for(const [key,a] of Object.entries(state.accounts))if(key!==except&&a.water?.tab===tab&&!a.water.broken&&at>=a.water.observedAt){
      if(next===state)next={...state,accounts:{...state.accounts}};
      next.accounts[key]={...a,water:{...a.water,broken:true}};
    }
    return next;
  }
  const api={empty,blank,day,apply,summary,interrupt,SOURCES};root.PCG_TODAY_HARVEST_LEDGER=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
