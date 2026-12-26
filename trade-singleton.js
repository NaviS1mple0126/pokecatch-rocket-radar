// Shared conservative ceiling for the last shiny of an otherwise low-value common species.
(function(root){
 'use strict';
 const D=root.PCG_TRADE_SINGLETON_DATA;
 const positive=n=>Number.isSafeInteger(n)&&n>0;
 const registered=(s,id)=>!!s?.dex?.[id]?.shiny;
 const protectedUse=(s,m)=>!!(m?.fav||m?.lent||m?.rank>0||m?.td>0||m?.taste?.h||m?.item||m?.ban?.length||Object.values(m?.taste?.up||{}).some(n=>n>0)||
   s?.buddy?.uid===m?.uid||[s?.team,s?.road,...Object.values(s?.eventTeams||{})].some(a=>Array.isArray(a)&&a.includes(m?.uid)));
 const rawStock=s=>{const away=new Set([s?.tradeIn,s?.tradeOut,...(s?.worldOuts||[]),...(s?.mktOut||[])].map(x=>x?.mon?.uid));return [...(s?.mons||[]),...(s?.pension?.mons||[]).map(x=>x?.mon),...(s?.under?.slots||[]).flatMap(x=>x?.mons||[])].filter(m=>m?.shiny&&!m.lent&&typeof m.uid==='string'&&!/^(?:f|c|t):/.test(m.uid)&&!away.has(m.uid));};
 const copies=(s,id)=>rawStock(s).filter(m=>m.id===id).length;
 const lowFamily=id=>D?.allowed?.[id]||null;
 let cache;
 function nativeSpecies(ns,id,fresh=false){
   const family=lowFamily(id),g=ns?.Game,e=ns?.EVOLUTIONS,move=ns?.MOVES,status=ns?.STATUS?.MOVES,config=ns?.CONFIG;
   if(!family||!g?.DEX||!e||!move||!status||!Array.isArray(config?.MOVE_BLACKLIST)||config.MAX_LEVEL!==100||
      typeof g.movePower!=='function'||typeof g.moveAcc!=='function'||!Array.isArray(ns.FORMS?.LIST))return false;
   if(fresh||!cache||cache.dex!==g.DEX||cache.evo!==e||cache.moves!==move||cache.status!==status||cache.forms!==ns.FORMS.LIST){
     const links=new Map();for(const [from,rows] of Object.entries(e))if(Array.isArray(rows))for(const x of rows){
       const a=+from,b=x?.to;if(!positive(a)||!positive(b))continue;
       for(const [u,v] of [[a,b],[b,a]]){if(!links.has(u))links.set(u,new Set());links.get(u).add(v);}
     }
     cache={dex:g.DEX,evo:e,moves:move,status,forms:ns.FORMS.LIST,links,results:new Map()};
   }
   if(!fresh&&cache.results.has(id))return cache.results.get(id);
   let ok=true;
   try{
     const seen=new Set(),walk=n=>{if(seen.has(n))return;seen.add(n);for(const c of cache.links.get(n)||[])walk(c);};walk(id);
     if(seen.size!==family.length||!family.every(n=>seen.has(n))||ns.FORMS.LIST.some(f=>seen.has(f.base)&&f.id!==f.base)||
        family.some(n=>config.PENSION?.ONE_ONLY?.includes(n)||config.PENSION?.QUEST_EGG?.includes(n)))ok=false;
     for(const n of family){
       if(!ok)break;
       const d=g.DEX[n],expected=D.metadata[n],learn=d?.learnAll;
       if(!d||!expected||d.unique||d.legendary||d.mythical||d.mega||!Array.isArray(learn)||!learn.length||learn.length>500||
          !Array.isArray(d.types)||!d.types.length||!['hp','atk','def','spa','spd'].every((k,i)=>d.stats?.[k]===expected[0][i])){ok=false;break;}
       const best={},neutral={id:n,level:100};let damaging=false;
       for(const row of learn){
         if(!Array.isArray(row)||!Number.isFinite(row[0])||typeof row[1]!=='string'){ok=false;break;}
         const [lv,k]=row;if(lv>100||config.MOVE_BLACKLIST.includes(k))continue;
         const m=move[k];if(!m||!['phys','spec','status'].includes(m.cat)){ok=false;break;}
         const eff=status[k],type=eff?.[0],chance=eff?.[1];
         // Native effects, not all status moves: dependable sleep/paralysis/burn,
         // strong poison and confusion. Ordinary low-rate poison, growl etc are not unique utility.
         if(eff&&(!['sleep','paralysis','burn','poison','confusion','freeze','tri'].includes(type)||!Number.isFinite(chance)||
           type==='sleep'&&chance>=55||type==='paralysis'&&chance>=75||type==='burn'&&chance>=80||type==='poison'&&chance>=90||type==='confusion'&&chance>=100)){ok=false;break;}
         if(m.cat==='status'){if(['recover','wish','heal-pulse','healing-wish','lunar-blessing','leech-seed','sketch','transform'].includes(k)){ok=false;break;}continue;}
         if(!d.types.includes(m.type))continue;
         const p=g.movePower(k,neutral),a=g.moveAcc(k,neutral),key=m.type+':'+m.cat;
         if(!Number.isFinite(p)||!Number.isFinite(a)||p<0||a<0||a>100){ok=false;break;}
         if(p>0&&a>0){damaging=true;best[key]=Math.max(best[key]||0,p*a);}
       }
       // Game data change: a new stronger attack or unknown type invalidates the reviewed weak-family ceiling.
       if(!damaging||Object.keys(best).some(k=>best[k]>(expected[1][k]||0)+1e-6))ok=false;
     }
   }catch{ok=false;}
   cache.results.set(id,ok);return ok;
 }
 function nativeEligible(ns,s,mon,{fresh=false}={}){
   const g=ns?.Game;if(!mon||!registered(s,mon.id)||protectedUse(s,mon)||g?.tierIndex?.(mon.id)!==0||g.reached?.(mon.id)!==true||g.questTrade?.(mon.id,true)!==true||g.shinyTradeOk?.(mon.id)!==true||s.link&&(g.onSideWild?.(mon.id,s.link.side)!==true||g.groupOf?.(g.regOf?.(mon))!==s.link.side)||!nativeSpecies(ns,mon.id,fresh))return false;
   // Native stock coverage mirrors the isolated family's downstream-first
   // allocation: one existing shiny can cover only one real evolution path.
   const family=lowFamily(mon.id),children=id=>(ns.EVOLUTIONS[id]||[]).map(e=>e.to),covered=new Set(family.filter(id=>registered(s,id)));
   const descendants=new Set(),walk=n=>{if(descendants.has(n))return;descendants.add(n);for(const child of children(n))walk(child);};walk(mon.id);
   if([...descendants].every(n=>covered.has(n)))return true;
   const held=new Map();for(const m of rawStock(s))if(m.uid!==mon.uid&&family.includes(m.id))held.set(m.id,(held.get(m.id)||0)+1);
   const roots=family.filter(n=>!family.some(p=>children(p).includes(n))),depth=new Map();
   function grade(n,d){if(depth.has(n))return;depth.set(n,d);for(const c of children(n))grade(c,d+1);}roots.forEach(n=>grade(n,0));
   function bestPath(n,seen=new Set()){if(seen.has(n))return [];const visit=new Set(seen);visit.add(n);let best=[];const score=p=>p.reduce((v,id)=>v+Number(!covered.has(id)),0);for(const c of children(n)){const path=bestPath(c,visit);if(score(path)>score(best))best=path;}return [n,...best];}
   for(const n of [...family].sort((a,b)=>(depth.get(b)||0)-(depth.get(a)||0)||a-b))for(let i=0;i<Math.min(held.get(n)||0,family.length);i++)for(const v of bestPath(n))covered.add(v);
   return [...descendants].every(n=>covered.has(n));
 }
 root.PCG_TRADE_SINGLETON={lowFamily,registered,protectedUse,rawStock,copies,nativeSpecies,nativeEligible};
})(typeof window==='undefined'?globalThis:window);
