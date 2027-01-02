'use strict';
// 原生真实遭遇与四次投球口径：完整异色图鉴的合成账号，无网络或真实玩家资料。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs');
const {fixture}=require('./verify-historical-road-runtime.cjs');
const modules=['data.js','catch-data.js','prevoLevel.js','habitats.js','encounter-data.js','save-store.js','road-shiny.js','encounters.js','routing.js','berries.js','actual-odds.js','shiny-bonus.js','shiny-inventory.js','capture-outcome.js','tracking-controller.js','tracking-recovery.js','tracking.js','map-actions.js','hud-ui.js','wishlist.js','road-display-plan.js'];
function trial(){
 const G=T.Game,N=PCG_NATIVE_NAVIGATION;
 const ids=Object.keys(PC_DATA).map(Number).filter(id=>PCG_ENCOUNTERS.hasRoadSource(id)).sort((a,b)=>a-b);
 const before=JSON.stringify(G.S),catalog=N.roadWishCatalog(ids);
 if(!catalog||!Array.isArray(catalog.hot)||catalog.hot.length!==30)throw Error('热门目录缺失 '+JSON.stringify({size:catalog?.hot?.length}));
 const open=new Set(T.STORY.REGIONS.filter(r=>r.open).map(r=>r.key)),scores=[];
 for(const id of ids){
   const d=G.DEX[id];if(!d)continue;
   const reg=G.regionOfDex(T.FORMS.baseOf(id)??id),fam=G.famRoot(id);
   if(catalog.meta[id].reg!==reg||catalog.meta[id].fam!==fam||JSON.stringify(catalog.meta[id].types)!==JSON.stringify(d.types))throw Error('物种元数据不匹配 '+id);
   if(open.has(reg)&&!T.FORMS.isForm(id)&&!G.isLegend(id)&&id!==G.DITTO){const score=T.WorldTrade.shinyScore(id);if(Number.isFinite(score)&&score>0)scores.push({fam,score});}
 }
 const expected=[...new Set(scores.sort((a,b)=>b.score-a.score).map(x=>x.fam))].slice(0,30);
 if(JSON.stringify(expected)!==JSON.stringify(catalog.hot)||before!==JSON.stringify(G.S))throw Error('原生权重不一致或改变存档');
 return {ids:ids.length,metas:Object.keys(catalog.meta).length,hot:catalog.hot,identical:true,saveUnchanged:true};
}

for(const file of process.argv.slice(2).filter(f=>f!=='--numbers')){
 const variant=process.argv.includes('--numbers')?'berry-native-numbers':null,f=fixture(),raw=fs.readFileSync(file),bytes=variant?require('./berry-source-fixtures.cjs').fixtureBytes(raw,variant):raw,lab=openHistoricalGame(file,f,{originalBusiness:true,fullModules:true,clockFixture:true,berrySourceFixture:variant});
 const bridge=attach(lab,bytes,{holdout:false,modules,probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION;return {...n.roadRuleStatus(true),rate:n.read(true)?.adv?.roadRate,habitat:n.read(true)?.adv?.habitatStamp}})()',ready:r=>r?.verified&&r?.quiet&&r?.rate?.base&&r?.habitat?.verified});
 console.log(JSON.stringify({sha:lab.sha,reference:lab.referenceSha,variant,bridge,cases:lab.runJSON('('+trial.toString()+')()')}));
}
