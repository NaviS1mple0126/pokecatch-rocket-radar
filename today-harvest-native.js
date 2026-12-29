// Read-only projection. Never inspect eggs, pending battles, offers, borrow lists or predictions as acquisitions.
(function(root){
  'use strict';
  const natural=n=>Number.isSafeInteger(n)&&n>=0;
  const pos=n=>natural(n)&&n>0;
  const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  const validUid=u=>typeof u==='string'&&/^[\w:-]{1,128}$/.test(u)&&!/^(?:f|c|t):/.test(u);
  const WINDOW=120000, MAX_MON=20000, MAX_RECENT=256, MAX_DEX=4096;
  const paris=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
  const bj=n=>Math.floor((n+28800000)/86400000);
  const frames=new WeakMap();
  // Both reviewed native builds restamp an acquired UID. NPCs usually generate their shiny without rid;
  // purchases also set orig+ot but *always* increment mktDay.shiny. Never inspect or generate a market board.
  function market(s,day){
    const d=s.mktDay;if(d==null)return 0;
    if(!object(d)||typeof d.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.day)||d.day>day||
      !natural(d.shiny)||!natural(d.n)||d.shiny>d.n)return null;
    return d.day===day?d.shiny:0;
  }
  const transfer=m=>object(m.orig)&&typeof m.orig.ot==='string'&&!!m.orig.ot&&typeof m.ot==='string'&&!!m.ot;
  function verifyTrades(ns,s,scope,obs,now,mons,away){
    const day=paris.format(now),buy=market(s,day),old=frames.get(s),delta=now-obs;
    // Board expiry is steady-clock time in the latest build and wall time in the old one.
    // Never compare those deadlines against Game.time() (it can carry a different offset).
    let drift=0;if(typeof ns.Clock?.steady==='function'){try{drift=ns.Clock.steady()-obs;
      if(!Number.isSafeInteger(drift)||Math.abs(drift)>60000)drift=null;}catch{drift=null;}}
    const live=old?.scope===scope&&old.day===day&&obs>old.obs&&obs-old.obs<=90000&&now>=old.now&&
      Math.abs((obs-old.obs)-(now-old.now))<=2000&&natural(old.buy)&&buy===old.buy;
    const rows=Array.isArray(s.worldTaken)&&s.worldTaken.length<=128?s.worldTaken:[];
    const tails=new Map();if(Array.isArray(s.tradeLog)&&s.tradeLog.length<=8)
      for(const l of s.tradeLog)if(typeof l?.tid==='string')tails.set(l.tid,l);
    const validBoard=/^world-(?:(?:from|to)-)?(?:(\d{1,10})-(\d{1,5}|x\d{1,5}|w\d{1,8}s?)|s(\d{1,10})-(\d{1,7})-\d{1,7})$/;
    const taken=rows.filter(r=>typeof r?.id==='string'&&validBoard.test(r.id)&&pos(r.until));
    const quota=s.worldDay?.d===day&&Array.isArray(s.worldDay.ns)&&s.worldDay.ns.length===3&&s.worldDay.ns.every(natural)?s.worldDay.ns.slice():null;
    const trades=natural(s.stats?.trades)?s.stats.trades:null;
    const open=new Set([s.tradeOut,...s.worldOuts||[]].map(o=>o?.id));
    const outgoing=new Set([...tails.values()].filter(l=>l?.step==='world-done').map(l=>l.uid));
    const held=m=>{if(m?.uid)outgoing.delete(m.uid);};
    // A returned outgoing UID invalidates the pre-deposit world-done log.
    if(mons.length&&outgoing.size){for(const m of s.mons)held(m);for(const e of s.pension?.mons||[])held(e?.mon);
      for(const slot of s.under?.slots||[])for(const m of slot?.mons||[])held(m);}
    const pairs=new Map(),claims=new Map(),names=new Map();
    const owner=(seed,id)=>{const k=seed+'|'+id;if(!names.has(k)){if(names.size>=256)return null;
      try{names.set(k,ns.WorldTrade?.trainerFor?.(seed,id)?.name||null);}catch{names.set(k,null);}}
      return names.get(k);};
    const link=(m,k)=>{if(!pairs.has(m.uid))pairs.set(m.uid,new Set());pairs.get(m.uid).add(k);
      if(!claims.has(k))claims.set(k,new Set());claims.get(k).add(m.uid);};
    // Mystery board offers hide the target, and link-cable arrivals may already have evolved.
    // Correlate only a SINGLE new settled NPC order, ONE actual shiny daily use, one native trade,
    // no shiny purchases, and one freshly restamped incoming UID over the exact same interval.
    const newTaken=live?taken.filter(r=>!old.taken.has(r.id)):[];
    const fresh=live?mons.filter(m=>m.caughtAt>old.obs&&!old.held.has(m.uid)):[];
    const ds=quota&&old?.quota?quota.map((n,i)=>n-old.quota[i]):null;
    const one=live&&natural(trades)&&natural(old.trades)&&trades-old.trades===1&&
      ds&&ds.every(n=>n===0||n===1)&&ds.reduce((a,b)=>a+b,0)===1&&newTaken.length===1&&fresh.length===1&&
      ns.CONFIG?.WORLD_TRADE?.ON===true&&typeof ns.WorldTrade?.trainerFor==='function';
    for(const m of mons){
      // The no-purchase proof must cover the receipt, not just today's device date. An earlier purchase on the
      // same day is OK only with two uninterrupted frames proving the purchase counter didn't change.
      if(buy==null||paris.format(m.caughtAt+delta)!==day||buy!==0&&!(live&&m.caughtAt>old.obs))continue;
      for(const [tid,l] of tails){
        const stamp=/^world-(\d{1,16})$/.exec(tid)?.[1];
        if(!stamp||open.has(tid)||l.step!=='world-done'||l.shiny!==true||!validUid(l.uid)||l.uid===m.uid||
          away.has(l.uid)||!outgoing.has(l.uid)||!pos(l.id)||!natural(l.level)||l.level!==m.level||
          !pos(l.at)||l.at>m.caughtAt||m.caughtAt-l.at>5000)continue;
        if(owner(l.uid+':'+m.id+':'+stamp,m.id)===m.ot||owner(l.uid+':0:'+stamp,m.id)===m.ot)link(m,tid);
      }
      for(const r of taken){
        const [,minute,slot,sure,id]=validBoard.exec(r.id);
        if(drift==null||r.until<=m.caughtAt+drift||minute&&+minute*60000>m.caughtAt+drift||sure&&+id!==m.id)continue;
        if(one&&m===fresh[0]&&r===newTaken[0])link(m,r.id);
        if(owner(sure?'sure:'+sure+':'+id:minute+':'+slot+':'+m.id,m.id)===m.ot)link(m,r.id);
      }
    }
    frames.set(s,{scope,day,buy,obs,now,trades,quota,taken:new Set(taken.map(r=>r.id)),held:new Set(mons.map(m=>m.uid))});
    return new Set([...pairs].filter(([,ks])=>ks.size===1&&claims.get([...ks][0]).size===1).map(([u])=>u));
  }
  // Tower.claimEgg: makeMon(shiny:true), where=Tower.PLACE, tw=week:floor, receive; duplicate has no acquired UID.
  function towerReceipt(m){
    const stamp=typeof m.tw==='string'&&/^(\d{4}-\d{2}-\d{2}):([1-9]\d{0,5})$/.exec(m.tw);
    if(m.where!=='Tour de Combat'||!stamp)return false;
    const week=new Date(stamp[1]+'T00:00:00Z');
    return Number.isFinite(+week)&&week.toISOString().slice(0,10)===stamp[1]&&week.getUTCDay()===1&&pos(m.caughtAt)&&+week<=m.caughtAt+300000;
  }
  function source(m,legendUids){
    // c66a5bfb29: received trades and purchases share orig+ot; original owner's catch method is not our source.
    // putInMon transfers a positive shiny rid to the new, restamped individual only on traded && !bought.
    if(m.orig&&m.ot&&pos(m.rid))return 'trade';
    if(m.ot||m.orig)return 'unknown';
    if(towerReceipt(m))return 'tower';
    if(m.egg===true)return 'nursery';
    if(m.how==='npc')return 'trade';
    if(typeof m.where==='string'&&m.where.startsWith('Raid · '))return 'raid';
    if(legendUids?.has(m.uid))return 'legend';
    if(natural(m.wk))return 'road';
    return 'unknown';
  }
  function read(ns,save,scope,observedAt=Date.now()){
    const result=project(ns,save,scope,observedAt);if(!result&&object(save))frames.delete(save);return result;
  }
  function project(ns,save,scope,observedAt){
    const g=ns?.Game;
    if(!object(save)||g?.S!==save||ns.TabLock?.lost!==false||ns.Clock?.sure!==true||g.saveFailed===true||
        (typeof g.inSandbox==='function'&&g.inSandbox()!==false)||typeof g.time!=='function'||typeof scope!=='string'||scope.length>200||!pos(observedAt))return null;
    const gameTime=g.time();
    if(!pos(gameTime)||Math.abs(gameTime-observedAt)>300000||!Array.isArray(save.mons)||!object(save.dex))return null;
    const recent=new Map(),candidates=[],towerRepairs=new Map(),away=new Set(),legendUids=new Map();let count=0;
    // Native LegendZones records the successful capture UID in elite.cx / cxf[form] / mc.
    // Neither winning an elite fight, a zone label, nor the species' rarity proves a capture source.
    const remember=r=>{if(pos(r?.caught)&&validUid(r.uid))legendUids.set(r.uid,r.caught);};
    if(object(save.elite)){
      let visited=0;
      for(const key in save.elite)if(Object.hasOwn(save.elite,key)){
        if(++visited>512)return null;
        const z=save.elite[key];remember(z?.cx);remember(z?.mc);
        if(object(z?.cxf))for(const form in z.cxf)if(Object.hasOwn(z.cxf,form)){
          if(++visited>512)return null;remember(z.cxf[form]);
        }
      }
    }
    for(const key of ['worldOuts','mktOut'])if(save[key]!=null&&(!Array.isArray(save[key])||save[key].length>100))return null;
    for(const o of [save.tradeOut,save.tradeIn,...save.worldOuts||[],...save.mktOut||[]])if(o?.mon?.uid)away.add(o.mon.uid);
    const add=m=>{
      if(!m?.shiny||m.lent||!validUid(m.uid)||away.has(m.uid)||!pos(m.id)||!pos(m.caughtAt)||
          m.caughtAt>observedAt)return;
      if(m.shiny!==true&&m.shiny!==1)return;
      const fresh=m.caughtAt>observedAt-WINDOW;
      if(!fresh&&bj(m.caughtAt+gameTime-observedAt)!==bj(gameTime))return;
      if(transfer(m)&&candidates.length<=MAX_RECENT)candidates.push(m);
      const kind=source(m,legendUids),settledAt=legendUids.get(m.uid);
      if(!fresh){
        if(kind==='tower'){
          const old=towerRepairs.get(m.uid);
          if(old&&(old.speciesId!==m.id||old.caughtAt!==m.caughtAt))return false;
          towerRepairs.set(m.uid,{uid:m.uid,speciesId:m.id,caughtAt:m.caughtAt,source:'tower'});
          if(towerRepairs.size>MAX_RECENT)return false;
        }
        return;
      }
      const row={uid:m.uid,speciesId:m.id,caughtAt:m.caughtAt,source:kind},old=recent.get(m.uid);
      if(kind==='legend'&&pos(settledAt)&&settledAt<=gameTime&&Math.abs(settledAt-(m.caughtAt+gameTime-observedAt))<=5000)row.settledAt=settledAt;
      if(old&&(old.speciesId!==row.speciesId||old.caughtAt!==row.caughtAt))return false;
      recent.set(m.uid,row);
    };
    const scan=(arr,residents=false)=>{
      if(!Array.isArray(arr)||(count+=arr.length)>MAX_MON)return false;
      for(const entry of arr)if(add(residents?entry?.mon:entry)===false||recent.size>MAX_RECENT)return false;
      return true;
    };
    if(!scan(save.mons)||save.pension?.mons!=null&&!scan(save.pension.mons,true))return null;
    if(save.under?.slots!=null){
      if(!Array.isArray(save.under.slots)||save.under.slots.length>32)return null;
      for(const slot of save.under.slots)if(slot?.mons!=null&&!scan(slot.mons))return null;
    }
    const dexIds=[];let keys=0;
    for(const id in save.dex)if(Object.hasOwn(save.dex,id)){
      if(++keys>MAX_DEX)return null;
      const item=save.dex[id];
      if(!/^\d+$/.test(id)||!pos(+id)||!object(item)||item.shiny!=null&&![true,false,0,1].includes(item.shiny))return null;
      if(item.shiny)dexIds.push(+id);
    }
    const repairs=[];
    if(candidates.length<=MAX_RECENT){
      const confirmed=verifyTrades(ns,save,scope,observedAt,gameTime,candidates,away);
      for(const m of candidates){
        if(!confirmed.has(m.uid)&&source(m)!=='trade')continue;
        const row=recent.get(m.uid);if(row){if(row.source==='unknown')row.source='trade';}
        else if(repairs.length<32)repairs.push({uid:m.uid,speciesId:m.id,caughtAt:m.caughtAt});
      }
    }else frames.delete(save);
    // Older same-day direct receipts may repair source or confirm a new acquisition after the last verified watermark.
    // Overflow is left unverified rather than silently selecting some competing records.
    if(towerRepairs.size<=32-repairs.length)repairs.push(...towerRepairs.values());
    return {scope,observedAt,gameTime,recent:[...recent.values()],dexIds,...repairs.length?{repairs}:{}};
  }
  const api={read,source};root.PCG_TODAY_HARVEST_NATIVE=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
