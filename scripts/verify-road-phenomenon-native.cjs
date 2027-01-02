'use strict';
// 原生真实遭遇与四次投球口径：完整异色图鉴的合成账号，无网络或真实玩家资料。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs');
const {fixture}=require('./verify-historical-road-runtime.cjs');
const modules=['data.js','catch-data.js','prevoLevel.js','habitats.js','encounter-data.js','save-store.js','road-shiny.js','encounters.js','routing.js','berries.js','actual-odds.js','shiny-bonus.js','shiny-inventory.js','capture-outcome.js','tracking-controller.js','tracking-recovery.js','tracking.js','map-actions.js','hud-ui.js','wishlist.js','road-display-plan.js'];
function trial(wantedKind){
 const G=T.Game,N=PCG_NATIVE_NAVIGATION,opened=()=>{for(const r of T.STORY.REGIONS)if(r.dex&&!r.wip)r.open=true;};
 const must=(condition,message)=>{if(!condition)throw Error(message);};
 runtime.restore(save);opened();G.S.adv.unlocked=T.STORY.CHAPTERS.length-1;
 const chapters=T.STORY.CHAPTERS.map((r,i)=>({r,i})).filter(({r,i})=>!r.league&&T.STORY.regionOf(i)?.key==='unova');
 let found=null;
 for(const {i} of chapters){for(let tries=0;tries<1;tries++){
   if(!T.Adventure.setChapter(i))continue;
   const indexes=G.S.adv.nodes.map((n,i)=>n.type==='wild'&&n.phenom&&(!wantedKind||n.phenom===wantedKind)?i:-1).filter(i=>i>=0);
   for(const index of indexes){
     G.S.wildN=100;G.S.adv.node=index;
     const projection=N.read(true),engine=PCG_ENCOUNTERS.create(projection,G.now());
     if(PCG_ROUTING.natural(projection,100,100,engine,()=>true)?.phenomenon){found={i,index,kind:G.S.adv.nodes[index].phenom,snapshot:JSON.stringify(G.S)};break;}
   }
   if(found)break;
 }if(found)break;}
 if(!found)return {count:0,withheld:'当前隔离原包没有可安全验证的已生成现象格',kind:wantedKind};
 const cases=[],unstepped=[],coverage={};
 for(let k=100;k<2000&&cases.length<24;k++){
   const branchPool=T.CONFIG.PHENOMENA.KINDS[found.kind].pool;
   let r=G.fixedRoll('wildsp',k,2)*Object.values(branchPool).reduce((n,w)=>n+w,0),branch=Object.keys(branchPool).find(id=>(r-=branchPool[id])<=0);
   if((coverage[branch]||0)>=8)continue;
   runtime.restore(found.snapshot);opened();G.S.wildN=k;G.S.adv.node=found.index;
   const projection=N.read(true),engine=PCG_ENCOUNTERS.create(projection,G.now()),odds=PCG_ACTUAL_ODDS.create(projection,G.now());
   const before=JSON.stringify(G.S),n=PCG_ROUTING.natural(projection,k,k,engine,()=>true);
   const proof=projection?.adv?.nodes?.[found.index]?.phenomenon;
   must(JSON.stringify(G.S)===before,'只读预测改写存档');
   if(!n?.phenomenon){if(k===100)throw Error('现象自然计划缺失 '+JSON.stringify({proof,chapter:found.i,node:projection?.adv?.nodes?.[found.index],roadRate:projection?.adv?.roadRate,habitat:projection?.adv?.habitatStamp}));continue;}
   const actual=T.Adventure.step(),battle=G.S.adv.battle,enemy=battle?.enemies?.[0];
   if(!enemy&&G.S.wildN===k&&!actual?.length){unstepped.push(k);continue;}
   must(enemy&&G.S.wildN===k+1&&n.candidates.some(c=>c.id===enemy.id),'现象实际遭遇不一致 '+JSON.stringify({k,n,battle,actual:actual?.map(x=>x.type)}));
   const base=PCG_ROUTING.build(projection,k,k,engine,()=>true),withLive=PCG_ROUTING.withNatural({species:base},projection,k,k,engine,()=>true);
   must(withLive.species.find(x=>x.id===enemy.id)?.routes.some(r=>r.natural&&r.phenomenon),'未进入自然候选');
   must(!base.some(r=>r.routes?.some(x=>x.phenomenon)),'重新进图预测非法保留随机现象');
   coverage[branch]=(coverage[branch]||0)+1;cases.push({k,branch,chapter:found.i,node:found.index,kind:proof.kind,candidates:n.candidates,actual:enemy.id,saveUnchanged:true});
 }
 must(cases.length>=1,'实际现象对照样本不足 '+wantedKind+' '+cases.length);
 return {count:cases.length,coverage,unstepped,kinds:[...new Set(cases.map(c=>c.kind))],cases};
}

for(const file of process.argv.slice(2).filter(f=>f!=='--numbers')){
 const variant=null,raw=fs.readFileSync(file),batches={};let sha,reference;
 for(const kind of ['grass','dust','shadow','ripple',null]){
  const lab=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,clockFixture:true});
  const bridge=attach(lab,raw,{holdout:false,modules,probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION;return {...n.roadRuleStatus(true),rate:n.read(true)?.adv?.roadRate,habitat:n.read(true)?.adv?.habitatStamp}})()',ready:r=>r?.verified&&r?.quiet&&r?.rate?.base&&r?.habitat?.verified});
  sha=lab.sha;reference=lab.referenceSha;
  batches[kind]=lab.runJSON('('+trial.toString()+')('+JSON.stringify(kind)+')');
 }
 const count=Object.values(batches).reduce((n,x)=>n+x.count,0);assert.ok(count>=20,'原生现象有效样本不足');console.log(JSON.stringify({sha,reference,variant,batches,count}));
}
