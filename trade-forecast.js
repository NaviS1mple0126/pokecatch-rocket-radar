// Read-only forecast for the game's recorded NPC offer, never a receipt or an
// authorization to withdraw/repost. Verified against game 0.6.332 (c66a5bfb29).
(function(root){
  'use strict';
  const builds=new Set(['c66a5bfb29','9cd34683c1','cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417']);
  const finite=n=>typeof n==='number'&&Number.isFinite(n), positive=n=>finite(n)&&n>0, nat=n=>finite(n)&&n>=0;
  const recorded=o=>{if(typeof o?.id!=='string'||!/^world-\d{1,16}$/.test(o.id)||!(Number.isSafeInteger(o.want)&&o.want>0||o.want===0&&Number.isSafeInteger(o.anyId)&&o.anyId>0))return false;
    const start=Number(o.id.slice(6));return Number.isSafeInteger(start)&&start>0&&positive(o.expires)&&o.expires>start&&o.expires-start<=7*86400000&&(o.at==null||o.at===start);};
  const result=(outcome,at)=>({outcome,at:Math.round(at)});
  // The game fixes the per-offer draw by its actual ID and tick index.
  function roll(id,index){
    let h=2166136261;
    for(const c of id+':'+index)h=Math.imul(h^c.charCodeAt(0),16777619);
    h^=h>>>15;h=Math.imul(h,2246822507);h^=h>>>13;
    return (h>>>0)/4294967296;
  }
  function estimate(o,market,build){
    if(!builds.has(build)||o?.world!==true||o.myst||o.sending||o.no!=null||!recorded(o))return null;
    const posted=Number(o.id.slice(6));
    // Older native offers may already contain a fixed ask/roll and a ready time.
    if(o.ask!=null&&positive(o.ready)&&o.ready<=o.expires){
      if(!nat(o.ask)||!nat(o.roll)||o.roll>=1||typeof market?.mood!=='function')return null;
      try{const mood=market.mood(o.ready);if(!nat(mood))return null;
        return o.roll<Math.min(.95,o.ask*mood)?result('match',o.ready):result('return',o.expires);
      }catch{return null;}
    }
    // New shiny offers advance a deterministic tick schedule. Use the native,
    // read-only market speed at each tick, not a fixed current-hour speed.
    if(o.mon?.shiny!==true||typeof o.sure!=='boolean'||o.ready||o.at!==posted||!positive(o.tx)||!nat(o.tp)||
      o.tf!=null&&!nat(o.tf)||o.tr!=null&&!nat(o.tr)||o.t0!=null&&!nat(o.t0)||
      o.tt!=null&&!nat(o.tt)||o.ta!=null&&!nat(o.ta)||typeof market?.speed!=='function')return null;
    const cutoff=o.expires-5*60000;
    if(cutoff<posted)return null;
    const target=o.tt?posted+o.tt*60000:Infinity;
    let stamp=posted;
    try{
      for(let i=0;i<1000;i++){
        const speed=market.speed(stamp);
        if(!positive(speed))return null;
        const next=stamp+((i===0&&o.t0)||o.tx)*60000/speed;
        if(!finite(next)||next<=stamp)return null;
        stamp=next;
        if(o.sure&&stamp>Math.min(target,cutoff))return result('match',Math.min(target,cutoff));
        if(stamp>cutoff)return result('return',o.expires);
        const probability=Math.max(o.tp,(o.tf??o.tp)*(o.tr??0)**i)*(stamp>target?(o.ta??1):1);
        if(!nat(probability))return null;
        if(roll(o.id,i)<probability)return result('match',stamp);
      }
    }catch{return null;}
    // Native iteration cap reached without a decision: do not invent a verdict.
    return null;
  }
  // Paid withdrawal is a separate opt-in action. Only this verified native
  // profile's own low/mid-demand COMMON or UNCOMMON shiny world order is eligible, and never
  // a guaranteed/matched offer or one close to a free return.
  const speedyRemaining=30*60000, speedLoss=150000;
  function speedyReturn(o,market,build,at,tier){
    if(!builds.has(build)||![0,1].includes(tier)||o?.world!==true||!recorded(o)||!Number.isSafeInteger(o.want)||o.want<=0||o.myst||o.no!=null&&typeof o.no!=='boolean'||o.mon?.shiny!==true||o.sending||
      ![1,2].includes(o.dem)||o.sure!==false||o.no===false||o.no==null&&positive(o.ready)||
      !positive(o.expires)||!positive(at)||o.expires-at<speedyRemaining)return false;
    if(o.no===true)return true;
    const f=estimate(o,market,build);
    return f?.outcome==='return'&&f.at===Math.round(o.expires);
  }
  const knownBuild=build=>builds.has(build);
  // Native log.at and monster.caughtAt use Date.now in BOTH versions. Order IDs,
  // matching, daily quotas and countdowns use steady() in the newer mechanics only.
  function marketTime(ns,wall,profile){
    if(!Number.isSafeInteger(wall)||wall<=0||ns?.Clock?.sure!==true)return null;
    if(profile==='c66a5bfb29')return wall;
    try{if(typeof ns.Clock.steady!=='function')return builds.has(profile)?null:wall;
      const t=ns.Clock.steady();return Number.isSafeInteger(t)&&t>0?t:null;}catch{return null;}
  }
  function usedCounts(save,day,modern){const d=save.worldDay?.d;
    return !save.worldReset1912||!d||day>d||!modern&&day!==d?[0,0,0]:save.worldDay.ns;
  }
  // 同一批挂单共享预测核验结果，不持有提交或撤单能力。
  function projectOffers(ns,now,profile,reason){
    const marketNow=marketTime(ns,now,profile);
    return o=>{
      const expires=Number.isSafeInteger(o.expires)&&o.expires>0?o.expires:null;
      const ready=Number.isFinite(o.ready)&&o.ready>0&&expires!=null&&o.ready<=expires?o.ready:null;
      const verdict=o.sending?'sending':o.no===true?'returning':ready&&(o.ask==null||o.no===false)?'accepted':'waiting';
      const row={id:o.id,verdict,ready,expires,marketNow,mystery:o.myst===true};
      if(verdict==='waiting'){
        const forecast=profile&&estimate(o,ns.WorldTrade,profile);
        if(forecast)row.forecast=forecast;
        else if(!profile&&!row.mystery&&reason)row.forecastReason=reason;
      }
      return row;
    };
  }
  root.PCG_TRADE_FORECAST={estimate,speedyReturn,knownBuild,marketTime,usedCounts,speedyRemaining,speedLoss,projectOffers};
  if(typeof module==='object'&&module.exports)module.exports={estimate,speedyReturn,knownBuild,marketTime,usedCounts,speedyRemaining,speedLoss};
})(typeof window==='undefined'?globalThis:window);
