// Read-only projection. Never inspect eggs, pending battles, offers, borrow lists or predictions as acquisitions.
(function(root){
  'use strict';
  const natural=n=>Number.isSafeInteger(n)&&n>=0;
  const pos=n=>natural(n)&&n>0;
  const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  const validUid=u=>typeof u==='string'&&/^[\w:-]{1,128}$/.test(u)&&!/^(?:f|c|t):/.test(u);
  const WINDOW=120000, MAX_MON=20000, MAX_RECENT=256, MAX_DEX=4096;
  function source(m,legendUids){
    // c66a5bfb29: received trades and purchases share orig+ot; original owner's catch method is not our source.
    // putInMon transfers a positive shiny rid to the new, restamped individual only on traded && !bought.
    if(m.orig&&m.ot&&pos(m.rid))return 'trade';
    if(m.ot||m.orig)return 'unknown';
    if(m.egg===true)return 'nursery';
    if(m.how==='npc')return 'trade';
    if(typeof m.where==='string'&&m.where.startsWith('Raid · '))return 'raid';
    if(legendUids?.has(m.uid))return 'legend';
    if(natural(m.wk))return 'road';
    return 'unknown';
  }
  function read(ns,save,scope,observedAt=Date.now()){
    const g=ns?.Game;
    if(!object(save)||g?.S!==save||ns.TabLock?.lost!==false||ns.Clock?.sure!==true||g.saveFailed===true||
        (typeof g.inSandbox==='function'&&g.inSandbox()!==false)||typeof g.time!=='function'||typeof scope!=='string'||scope.length>200||!pos(observedAt))return null;
    const gameTime=g.time();
    if(!pos(gameTime)||Math.abs(gameTime-observedAt)>300000||!Array.isArray(save.mons)||!object(save.dex))return null;
    const recent=new Map(),away=new Set(),legendUids=new Map();let count=0;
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
          m.caughtAt<=observedAt-WINDOW||m.caughtAt>observedAt)return;
      if(m.shiny!==true&&m.shiny!==1)return;
      const kind=source(m,legendUids),settledAt=legendUids.get(m.uid);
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
    return {scope,observedAt,gameTime,recent:[...recent.values()],dexIds};
  }
  const api={read,source};root.PCG_TODAY_HARVEST_NATIVE=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
