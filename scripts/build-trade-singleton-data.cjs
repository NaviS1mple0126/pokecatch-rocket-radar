// Derive the small cross-world eligibility ceiling from the audited ranking/evolution catalogue.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {load,root}=require('../tests/helpers.cjs');
function generate(){
 const c=load(),api=c.PCG_TRADE_PLAN;const graph=c.PCG_SHINY_INVENTORY.graph(),D=c.PCG_RANKING_DATA;
 const stats=new Map(D.mons.map(row=>[row[0],row])),forms=new Set(Object.values(c.PC_FORM_DATA).map(f=>f.base));
 const family=id=>{while(graph.parent.has(id))id=graph.parent.get(id);const out=new Set(),walk=n=>{if(out.has(n))return;out.add(n);for(const v of graph.children.get(n)||[])walk(v);};walk(id);return [...out].sort((a,b)=>a-b);};
 const allowed={},metadata={},special=new Set([132,201,235,213,292,351,352,479,493,676,718]);
 for(const [id] of stats){
  if(id>721||c.PC_ENCOUNTER_DATA.tiers[id]!=='common')continue;
  const ids=family(id),v=api.speciesValue(ids.find(n=>!graph.parent.has(n))??id,graph);
  if(!v?.known||v.high||v.power>=65||v.combined>=50||ids.some(n=>n>721||special.has(n)||forms.has(n)))continue;
  if(D.mons.some(r=>r[0]>70000&&ids.includes(Math.floor((r[0]-70000)/10))))continue;
  allowed[id]=ids;
  for(const n of ids){const r=stats.get(n),best={};for(const i of r[8]){const m=D.moves[i],key=m[2]+':'+m[3];best[key]=Math.max(best[key]||0,m[4]*m[5]);}metadata[n]=[r.slice(3,8),best];}
 }
 return '// Generated from audited ranking-data and evolution graph; regenerate with scripts/build-trade-singleton-data.cjs.\n(function(root){root.PCG_TRADE_SINGLETON_DATA='+JSON.stringify({allowed,metadata,rankingBuild:D.build})+';})(typeof window!=="undefined"?window:globalThis);\n';
}
if(require.main===module){const p=path.join(root,'trade-singleton-data.js'),s=generate();if(process.argv.includes('--check')){if(fs.readFileSync(p,'utf8')!==s)throw Error('Low-value singleton catalogue out of sync');}else fs.writeFileSync(p,s);}
module.exports={generate};
