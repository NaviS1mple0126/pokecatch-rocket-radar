'use strict';
// 原生真实遭遇与四次投球口径：完整异色图鉴的合成账号，无网络或真实玩家资料。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs');
const {fixture}=require('./verify-historical-road-runtime.cjs');
const modules=['data.js','catch-data.js','prevoLevel.js','habitats.js','encounter-data.js','save-store.js','road-shiny.js','encounters.js','routing.js','berries.js','actual-odds.js','shiny-bonus.js','shiny-inventory.js','capture-outcome.js','tracking-controller.js','tracking-recovery.js','tracking.js','map-actions.js','hud-ui.js','wishlist.js','road-display-plan.js'];
function trial(){
 const G=T.Game,N=PCG_NATIVE_NAVIGATION,R=PCG_ROUTING,M=PCG_ROAD_DISPLAY_PLAN,C=PCG_CAPTURE_OUTCOME,U=PCG_HUD_UI;
 const must=(ok,msg)=>{if(!ok)throw Error(msg)};
 const cases=[];
 for(const chapter of [0,1,2,3]){
  runtime.restore(save);const clean=G.S;clean.dex=Object.fromEntries(Object.keys(G.DEX).map(id=>[id,{shiny:true,regs:{kanto:true}}]));
  must(T.Adventure.setChapter(chapter),'不能生成真实普通章节');
  const native=JSON.parse(JSON.stringify(G.S)),index=native.adv.nodes.findIndex(n=>n.type==='wild'&&!n.phenom&&!n.special&&!n.veil);
  must(index>=0,'没有普通草');
  let picked=null;
  const scan=PCG_ROAD_SHINY.scan(N.read(true),1000);must(scan.ready,'原生闪率尚未就绪');
  for(const hit of scan.merged.filter(h=>h.tier===0)){
   const K=hit.k,model=JSON.parse(JSON.stringify(native));model.wildN=K;model.adv.node=index;runtime.restore(JSON.stringify(model));
   const projection=N.read(true),engine=PCG_ENCOUNTERS.create(projection,G.now()),odds=PCG_ACTUAL_ODDS.create(projection,G.now()),inv=PCG_SHINY_INVENTORY.create(projection);
   const n=R.natural(projection,K,K,engine,ch=>odds.eligible(ch,0));if(!n||n.candidates.length<2)continue;
   const root=PCG_WISHLIST.familyRoot(projection,n.candidates[0].id);if(!root||!n.candidates.every(x=>PCG_WISHLIST.familyRoot(projection,x.id)===root))continue;
   const rows=M.buildRouting(new Map(),projection,K,K,engine,odds,0).species.flatMap(r=>{
     const routes=r.routes.filter(x=>x.natural&&x.chId===chapter);return routes.length?[{...r,...routes[0],routes}]:[];
   });
   const row=M.wishedRow(rows,K,K,projection,odds,{},inv,[{mode:'fam',id:root,name:'覆盖家族'}]);if(!row?.familyMembers?.length)continue;
   picked={K,row,before:C.snapshot(projection,{...row,K}),odds};break;
  }
  if(!picked)continue;
  const {K,row,before,odds}=picked;must(row.probability===1&&row.captureOutcome.withoutBerry,'兜底错误接受不确定条件');
  const ev=T.Adventure.step(),battle=G.S.adv.battle,enemy=battle?.enemies?.find(x=>x.shiny);
  must(battle?.wk===K&&row.familyMembers.some(m=>m.id===enemy?.id)&&G.S.wildN===K+1,'实际原生遭遇不一致');
  const rate=T.Adventure.catchProb(T.Adventure.catchCtx(enemy)),forecast=C.evaluate(N.read(true),{...row,...row.familyMembers.find(m=>m.id===enemy.id),familyMembers:null},K,odds);
  must(Math.abs(rate-forecast.probability)<1e-12&&[0,1,2,3].every(i=>G.fixedRoll('wildcatch',K,i)<Math.pow(rate,.25)),'实际原生投球条件不一致');
  const trace=[...ev];for(let i=0;i<100&&G.S.adv.battle;i++)trace.push(...T.Adventure.step());
  const caught=C.confirmed(before,N.read(true),N.evidence({...row,id:enemy.id,K,scope:before.scope})),event=trace.find(e=>e.type==='capture'&&e.enemy?.id===enemy.id);
  must(event?.success===true&&caught?.id===enemy.id&&caught.wk===K,'实际原生捕获无回执 '+JSON.stringify({chapter,K,id:row.id,event,tail:trace.slice(-4).map(x=>x.type),battle:!!G.S.adv.battle}));
  G.save();const disk=runtime.savedCopy();must(disk.mons.some(m=>m.uid===caught.uid&&m.id===enemy.id&&m.wk===K),'原生落盘少兜底捕获');
  cases.push({chapter,K,id:row.id,family:row.familyMembers,actualId:enemy.id,nativeProb:rate,fourRollsPassed:true,actualCaught:true,persisted:true,extraFruit:0});
 }
 if(!cases.length)throw Error('未找到隔离原包的自然同族混合阶段');return cases;
}
for(const file of process.argv.slice(2).filter(f=>f!=='--numbers')){
 const variant=process.argv.includes('--numbers')?'berry-native-numbers':null,f=fixture(),raw=fs.readFileSync(file),bytes=variant?require('./berry-source-fixtures.cjs').fixtureBytes(raw,variant):raw,lab=openHistoricalGame(file,f,{originalBusiness:true,fullModules:true,clockFixture:true,berrySourceFixture:variant});
 const bridge=attach(lab,bytes,{holdout:false,modules,probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION;return {...n.roadRuleStatus(true),rate:n.read(true)?.adv?.roadRate,habitat:n.read(true)?.adv?.habitatStamp}})()',ready:r=>r?.verified&&r?.quiet&&r?.rate?.base&&r?.habitat?.verified});
 console.log(JSON.stringify({sha:lab.sha,reference:lab.referenceSha,variant,bridge,cases:lab.runJSON('('+trial.toString()+')()')}));
}
