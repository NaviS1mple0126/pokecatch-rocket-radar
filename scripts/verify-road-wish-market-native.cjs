'use strict';
// 原生真实遭遇与四次投球口径：完整异色图鉴的合成账号，无网络或真实玩家资料。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs');
const {fixture}=require('./verify-historical-road-runtime.cjs');
const modules=['data.js','catch-data.js','prevoLevel.js','habitats.js','encounter-data.js','save-store.js','road-shiny.js','encounters.js','routing.js','berries.js','actual-odds.js','shiny-bonus.js','shiny-inventory.js','capture-outcome.js','tracking-controller.js','tracking-recovery.js','tracking.js','map-actions.js','hud-ui.js','wishlist.js','road-display-plan.js'];
function trial(allOpen=false){
 if(allOpen)for(const region of T.STORY.REGIONS)if(region.dex&&!region.wip)region.open=true;
 const G=T.Game,N=PCG_NATIVE_NAVIGATION;
 const ids=Object.keys(PC_DATA).map(Number).filter(id=>PCG_ENCOUNTERS.hasRoadSource(id)).sort((a,b)=>a-b);
 const before=JSON.stringify(G.S),catalog=N.roadWishCatalog(ids);
 if(!catalog||!Array.isArray(catalog.hot)||catalog.hot.length!==30)throw Error('热门目录缺失 '+JSON.stringify({size:catalog?.hot?.length}));
 const open=new Set(T.STORY.REGIONS.filter(r=>r.open).map(r=>r.key)),scores=[];
 // 原包独立枚举：不是使用插件返回的来源标签来证明自身。章节、现象、每日点和家族均按真实对象读取。
 const seen=new Set(),put=x=>{const id=+x;if(G.DEX[id]&&!G.isLegend(id)&&!T.FORMS.isMega(id))seen.add(id);},table=p=>Object.keys(p||{}).forEach(put);
 for(const habitat of Object.values(T.HABITATS))for(const [k,p] of Object.entries(habitat||{}))if(k!=='lv'&&p&&typeof p==='object')table(p);
 for(const chapter of T.STORY.CHAPTERS.filter(c=>!c.league))for(const route of chapter.steps.filter(x=>x.kind==='route'&&x.wild>0)){
   (route.species||[]).forEach(put);(route.pool||[]).forEach(r=>put(r.id));Object.values(route.phenom||{}).forEach(table);
 }
 Object.values(T.CONFIG.PHENOMENA?.KINDS||{}).forEach(r=>table(r.pool));
 for(const r of [...(T.CONFIG.DAILY_SPOTS||[]),...Object.values(T.CONFIG.ZONE_EXTRAS||{})]){put(r.id);table(r.pool);Object.values(r.when||{}).forEach(table);}
 for(const id of [...seen])if(!T.FORMS.isForm(id))for(const member of G.familyOf(id))put(member);
 const road=[...seen].filter(id=>open.has(G.regionOfDex(T.FORMS.baseOf(id)??id))).sort((a,b)=>a-b);
 const metaIds=Object.keys(catalog.meta).map(Number).sort((a,b)=>a-b),actualRoad=metaIds.filter(id=>catalog.meta[id].sources?.length);
 if(JSON.stringify(road)!==JSON.stringify(actualRoad))throw Error('原生目录覆盖不一致 '+JSON.stringify({road:road.length,actual:actualRoad.length,missing:road.filter(i=>!actualRoad.includes(i)),extra:actualRoad.filter(i=>!road.includes(i))}));
 for(const id of metaIds){
   const d=G.DEX[id];if(!d)throw Error('非法物种'+id);
   const reg=G.regionOfDex(T.FORMS.baseOf(id)??id),fam=G.famRoot(id);
   if(catalog.meta[id].reg!==reg||catalog.meta[id].fam!==fam||JSON.stringify(catalog.meta[id].types)!==JSON.stringify(d.types))throw Error('物种元数据不匹配 '+id);
   if(road.includes(id)&&!T.FORMS.isForm(id)&&!G.isLegend(id)&&id!==G.DITTO){const score=T.WorldTrade.shinyScore(id);if(Number.isFinite(score)&&score>0)scores.push({fam,score});}
 }

 const expected=[...new Set(scores.sort((a,b)=>b.score-a.score).map(x=>x.fam))].slice(0,30);
 if(JSON.stringify(expected)!==JSON.stringify(catalog.hot)||before!==JSON.stringify(G.S))throw Error('原生权重不一致或改变存档');
 return {ids:ids.length,metas:metaIds.length,road:road.length,nativeOnly:road.filter(i=>!ids.includes(i)),phenomena:road.filter(i=>catalog.meta[i].sources.includes("phenomenon")).length,daily:road.filter(i=>catalog.meta[i].sources.includes("daily")).length,hot:catalog.hot,identical:true,saveUnchanged:true};
}

for(const file of process.argv.slice(2).filter(f=>f!=='--numbers')){
 const variant=process.argv.includes('--numbers')?'berry-native-numbers':null,f=fixture(),raw=fs.readFileSync(file),bytes=variant?require('./berry-source-fixtures.cjs').fixtureBytes(raw,variant):raw,lab=openHistoricalGame(file,f,{originalBusiness:true,fullModules:true,clockFixture:true,berrySourceFixture:variant});
 const bridge=attach(lab,bytes,{holdout:false,modules,probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION;return {...n.roadRuleStatus(true),rate:n.read(true)?.adv?.roadRate,habitat:n.read(true)?.adv?.habitatStamp}})()',ready:r=>r?.verified&&r?.quiet&&r?.rate?.base&&r?.habitat?.verified});
 console.log(JSON.stringify({sha:lab.sha,reference:lab.referenceSha,variant,bridge,cases:{original:lab.runJSON('('+trial.toString()+')()'),allRegions:lab.runJSON('('+trial.toString()+')(true)')}}));
}
