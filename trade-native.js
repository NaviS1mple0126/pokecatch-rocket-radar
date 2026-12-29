// 原生交换页只读提示与今日额度。
(function(root){
  'use strict';
  const positive=n=>Number.isSafeInteger(n)&&n>0, nonnegative=n=>Number.isSafeInteger(n)&&n>=0;
  function shinyPostSlots(config,outs){
    if(!positive(config?.OFFERS)||!Array.isArray(outs))return null;
    const shiny=config.SHINY_OFFERS;if(shiny&&!positive(shiny))return null;
    return Math.max(0,Math.min(config.OFFERS-outs.length,shiny?shiny-outs.filter(o=>o?.mon?.shiny).length:Infinity));
  }

  // Native NPC successful putInMon writes the exact recipient, or, for a
  // duplicate converted to XP, increments dex[recipient].caught before saving.
  const stockOf=s=>[...(s?.mons||[]),...(s?.pension?.mons||[]).map(x=>x.mon),...(s?.under?.slots||[]).flatMap(x=>x?.mons||[])].filter(Boolean);
  const dexCount=(s,id)=>s?.dex&&s.dex[id]==null?0:nonnegative(s?.dex?.[id]?.caught)?s.dex[id].caught:null;
  function postReceived(ns,s,w,log,{allowDex=true}={}){
    if(ns?.Game?.saveFailed===true||!w||!positive(w.want)||!log||log.step!=='world-done')return false;
    const targets=new Set([w.want,w.receive].filter(positive));
    for(const id of [...targets])for(const evo of ns?.EVOLUTIONS?.[id]||[])if(evo.item==='link-cable'&&positive(evo.to))targets.add(evo.to);
    let npc=w.npc;
    if(!npc&&/^world-\d{1,16}$/.test(log.id))try{npc=ns?.WorldTrade?.trainerFor?.(w.uid+':'+w.want+':'+log.id.slice(6),w.want)?.name;}catch{}
    const prior=new Set(w.beforeOwned||[]),raw=stockOf(s);
    if(raw.some(m=>m.uid===w.uid))return false;
    if(npc&&raw.filter(m=>!prior.has(m.uid)&&m.id&&targets.has(m.id)&&m.ot===npc&&!!m.shiny===!!w.shiny&&m.level===w.level&&m.caughtAt>=log.at&&m.caughtAt<=log.at+5000).length===1)return true;
    // No individual survives a duplicate. Require an actual increment of this
    // target's native catch ledger; unrelated trades or money are not proof.
    return allowDex&&nonnegative(w.beforeTrades)&&nonnegative(s?.stats?.trades)&&s.stats.trades===w.beforeTrades+1&&
      [...targets].some(id=>nonnegative(w.beforeDex?.[id])&&nonnegative(dexCount(s,id))&&dexCount(s,id)>w.beforeDex[id]);
  }
  function targetCounts(ns,s,w){
    const ids=new Set([w.want,w.receive].filter(positive));
    for(const id of [...ids])for(const evo of ns?.EVOLUTIONS?.[id]||[])if(evo.item==='link-cable'&&positive(evo.to))ids.add(evo.to);
    return Object.fromEntries([...ids].map(id=>[id,dexCount(s,id)]));
  }

  root.PCG_TRADE_NATIVE={shinyPostSlots,stockOf,targetCounts,postReceived};
})(typeof window==='undefined'?globalThis:window);
