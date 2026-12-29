// Today read-only evolution opportunities. Native eligibility is authoritative; no item use or evolution action.
(function(root){
  'use strict';
  const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x),nat=x=>Number.isSafeInteger(x)&&x>=0,pos=x=>nat(x)&&x>0;
  const uidOK=x=>typeof x==='string'&&/^[\w:-]{1,128}$/.test(x)&&!/^(?:f|c|t):/.test(x);
  const builds=new Set(['9cd34683c1','cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417']); // reviewed Game.levelEvolution/itemEvolutions/evoScan implementations
  function ready(ns,s,build){
    const g=ns?.Game,config=ns?.CONFIG;
    // The actual evoBlocked implementation calls ownedMons -> pension(), which initializes missing pension.
    // Refuse that call if the native container is not already initialized.
    return builds.has(build)&&g?.S===s&&ns.TabLock?.lost===false&&ns.Clock?.sure===true&&g.saveFailed!==true&&
      typeof g.inSandbox==='function'&&g.inSandbox()===false&&Array.isArray(s?.mons)&&s.mons.length<=20000&&
      obj(s.dex)&&Array.isArray(s.pension?.mons)&&obj(s.items)&&obj(config?.TIME_EVOLUTIONS)&&obj(ns.EVOLUTIONS)&&
      Array.isArray(ns?.FORMS?.LIST)&&typeof ns.FORMS.baseOf==='function'&&typeof ns.DAYTIME?.matches==='function'&&
      Array.isArray(ns.STORY?.REGIONS)&&['getMon','rankOf','evoScan','levelEvolution','itemEvolutions','itemCount','bagOk','shinyDexIds','shinyGot'].every(k=>typeof g[k]==='function');
  }
  const dexMissing=(s,id)=>{
    const d=s.dex[id];return d==null||obj(d)&&(d.shiny==null||d.shiny===false||d.shiny===0);
  };
  function read(ns,s,scope,build,observedAt=Date.now(),only=null){
    if(typeof scope!=='string'||!scope||!pos(observedAt)||!ready(ns,s,build))return null;
    const g=ns.Game,config=ns.CONFIG,forms=ns.FORMS,away=new Set(),badUid=new Set(),seen=new Set();
    for(const key of ['worldOuts','mktOut'])if(s[key]!=null&&(!Array.isArray(s[key])||s[key].length>100))return null;
    if(s.under?.slots!=null&&(!Array.isArray(s.under.slots)||s.under.slots.length>32))return null;
    for(const x of [s.tradeOut,s.tradeIn,...s.worldOuts||[],...s.mktOut||[]])if(x?.mon?.uid)away.add(x.mon.uid);
    for(const slot of s.under?.slots||[]){if(slot==null)continue;if(!obj(slot))return null;if(slot.mons==null)continue;if(!Array.isArray(slot.mons)||slot.mons.length>32)return null;for(const m of slot.mons){const u=typeof m==='string'?m:m?.uid;if(u)away.add(u);}}
    for(const m of s.mons){if(seen.has(m?.uid))badUid.add(m.uid);seen.add(m?.uid);}
    for(const entry of s.pension.mons)if(entry?.mon?.uid)away.add(entry.mon.uid);
    const contributions=new Set(),variable=new Set([666,...forms.LIST.filter(x=>!!x?.female).map(x=>x.base)]);
    try{
      for(const r of ns.STORY.REGIONS)if(Array.isArray(r?.dex)){
        const ids=g.shinyDexIds(r);if(!Array.isArray(ids)||ids.length>1000||!ids.every(pos))return null;
        for(const id of ids)contributions.add(id);
      }
      const seenTargets=new Map(),candidates=[],shopCache=new Map();
      // The native shop hides region-locked stock; once-items cannot be bought until their initial
      // find/gift is actually recorded. Do not call UI.itemWhere, which can enter other gameplay helpers.
      function purchase(key){
        if(shopCache.has(key))return shopCache.get(key);
        let value=null;try{
          const rows=Array.isArray(config.SHOP)?config.SHOP.filter(x=>x?.id===key):[],offer=rows[0];
          if(rows.length===1&&offer.kind==='item'&&(!offer.once||s.adv?.gifts?.[offer.once]===true||s.adv?.gifts?.[offer.once]===1)&&
              (!offer.region||ns.STORY.regionUnlocked?.(offer.region,s.adv)===true)&&g.shopUnlocked?.(offer)===true){
            const price=g.shopPrice?.(offer);if(pos(price))value=price;
          }
        }catch{}
        shopCache.set(key,value);return value;
      }
      for(const m of s.mons){
        if(!m||(m.shiny!==true&&m.shiny!==1)||m.lent||!uidOK(m.uid)||away.has(m.uid)||badUid.has(m.uid)||!pos(m.id)||!pos(m.level)||m.level>100||
          only&&(m.uid!==only.uid||m.id!==only.id))continue;
        const rules=ns.EVOLUTIONS[m.id];if(!Array.isArray(rules)||!rules.length||rules.length>12)continue;
        // Avoid invoking native eligibility for any candidate with unknown/special branch or no potential gain.
        const possible=rules.filter(e=>obj(e)&&pos(e.to)&&!variable.has(e.to)&&forms.baseOf(e.to)===e.to&&g.DEX?.[e.to]&&dexMissing(s,e.to)&&
          (pos(e.level)||typeof e.item==='string'&&/^[\w-]{1,64}$/.test(e.item)&&nat(s.items[e.item]??0)));
        if(!possible.length)continue;candidates.push([m,rules,possible]);
      }
      // Bound the scan before entering game helpers. Very large uncertain inventories don't imply no missed candidates.
      if(candidates.length>512)return null;
      g.evoScan(()=>{
        for(const [m,rules,possible] of candidates){
          if(g.getMon(m.uid)!==m||g.rankOf(m)!==0)continue;
          const push=(e,kind,amount=null)=>{
            if(!e||!possible.some(p=>p.to===e.to&&(kind==='level'?p.level===e.level:p.item===e.item))||e.party||e.weather||
                config.FLIP_EVOLUTIONS?.[e.to]||variable.has(e.to)||!dexMissing(s,e.to))return;
            const when=config.TIME_EVOLUTIONS[e.to];if(when!=null&&!['day','night'].includes(when)||ns.DAYTIME.matches(when)!==true)return;
            if(only&&(only.id!==m.id||only.to!==e.to))return;
            const base=forms.baseOf(e.to),got=g.shinyGot(base);if(!pos(base)||typeof got!=='boolean')return;
            const row={uid:m.uid,id:m.id,to:e.to,bonus:contributions.has(base)&&!got,kind,ready:kind==='level'||pos(amount)};
            if(kind==='item'){
              row.item=e.item;
              if(!row.ready){const price=purchase(e.item);row.buyable=price!==null;if(row.buyable)row.price=price;}
            }
            const old=seenTargets.get(e.to);if(!old||row.ready&&!old.ready||old.kind==='training'||row.ready===old.ready&&m.uid<old.uid)seenTargets.set(e.to,row);
          };
          // Native levelEvolution can invoke Xo()/team normalization for party predicates. Do not call it
          // unless all possible level branches are simple (no party/weather/flip/variable-form effects).
          const simpleLevels=rules.every(e=>!e.level||(!e.party&&!e.weather&&!config.FLIP_EVOLUTIONS?.[e.to]&&!variable.has(e.to)));
          if(simpleLevels&&possible.some(e=>pos(e.level)&&m.level>=e.level))push(g.levelEvolution(m),'level');
          // 普通等级进化及当前已满足的时段限定进化：核实原始未升阶个体、地区/等级上限及
          // native family duplicate guard. Do not call levelEvolution on a fabricated higher level.
          if(simpleLevels&&typeof g.evoBlocked==='function'&&typeof g.reached==='function'&&typeof g.capFor==='function')for(const e of possible){
            const when=config.TIME_EVOLUTIONS[e.to],base=forms.baseOf(e.to);
            if(!pos(e.level)||m.level>=e.level||e.item||e.party||e.weather||(when!=null&&!['day','night'].includes(when))||ns.DAYTIME.matches(when)!==true||
              !contributions.has(base)||g.shinyGot(base)!==false||g.reached(e.to)!==true||g.evoBlocked(m,e.to)!==false||!pos(g.capFor(m))||g.capFor(m)<e.level||only&&only.to!==e.to)continue;
            const row={uid:m.uid,id:m.id,to:e.to,bonus:true,kind:'training',ready:false,level:m.level,required:e.level,when:when??null};
            const old=seenTargets.get(e.to);if(!old||old.kind==='training'&&(row.level>old.level||row.level===old.level&&m.uid<old.uid))seenTargets.set(e.to,row);
          }
          if(possible.some(e=>e.item)&&g.bagOk(m)===null){
            const available=g.itemEvolutions(m);if(Array.isArray(available))for(const e of available)
              if(typeof e?.item==='string'){const amount=g.itemCount(e.item);if(nat(amount)&&amount===(s.items[e.item]??0))push(e,'item',amount);}
          }
        }
      });
      const all=[...seenTargets.values()].sort((a,b)=>Number(b.ready)-Number(a.ready)||Number(b.kind==='training')-Number(a.kind==='training')||Number(b.bonus)-Number(a.bonus)||a.to-b.to||a.uid.localeCompare(b.uid));
      const entries=all.slice(0,3),training=all.find(x=>x.kind==='training');
      if(training&&!entries.some(x=>x.kind==='training'))entries[2]=training;
      return {scope,observedAt,count:all.length,readyCount:all.filter(x=>x.ready).length,trainingCount:all.filter(x=>x.kind==='training').length,entries};
    }catch{return null;}
  }
  root.PCG_TODAY_EVOLUTION_NATIVE={read};
  if(typeof module==='object'&&module.exports)module.exports={read};
})(globalThis);
