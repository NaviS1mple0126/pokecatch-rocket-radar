'use strict';
// 真实原包 + MAIN / 隔离桥，模拟浏览器缓存不可读；只读候选，不改存档。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const modules=['data.js','catch-data.js','prevoLevel.js','habitats.js','encounter-data.js','save-store.js','road-shiny.js','encounters.js','routing.js','berries.js','actual-odds.js','shiny-bonus.js','shiny-inventory.js','capture-outcome.js','hud-ui.js','road-display-plan.js','road-diagnostic.js'];
function exercise(){
 const g=T.Game,N=PCG_NATIVE_NAVIGATION,M=PCG_ROAD_DISPLAY_PLAN,C=PCG_CAPTURE_OUTCOME;
 const must=(v,msg)=>{if(!v)throw Error(msg);};
 must(T.Adventure.setChapter(0),'普通章节无法进入');
 const before=JSON.stringify(g.S),v=N.read(true),odds=PCG_ACTUAL_ODDS.create(v,g.now()),scan=PCG_ROAD_SHINY.scan(v,100),engine=PCG_ENCOUNTERS.create(v,g.now()),inv=PCG_SHINY_INVENTORY.create(v),base=v.wildN;
 const routingFor=hit=>M.buildRouting(new Map(),v,base,base+hit.gap,engine,odds,hit.tier);
 let counts={predicted:0,catch:0,flee:0,unknown:0,visible:0},sample=null;
 if(!scan.ready){must(!v.adv.roadRate?.capture&&before===JSON.stringify(g.S),'未核实构建不能产生捕获权限');return {rate:v.adv.roadRate,counts,scanReady:false};}
 for(const hit of scan.merged.filter(h=>h.tier===0).slice(0,8)){
  const K=base+hit.gap,diag=PCG_ROAD_DIAGNOSTIC.inspect({nearest:hit,base,save:v,odds,inventory:inv,routingFor,targetK:K,includeNonBonusForms:'all',name:'',tier:'all',showAll:false});
  counts.predicted+=diag.items.length;counts.catch+=diag.catches;counts.flee+=diag.flee;counts.unknown+=diag.unknown;counts.visible+=diag.visible;
  for(const row of routingFor(hit).species.filter(r=>odds.eligible(r.chId,hit.tier))){
   const out=C.evaluate(v,row,K,odds);if(out.state==='unknown')continue;
   const native=T.Adventure.catchProb(T.Adventure.catchCtx({id:row.id,level:5,shiny:true}));
   must(Math.abs(native-out.probability)<1e-12,'原生投球概率不一致');
   must((out.state==='catch')===[0,1,2,3].every(i=>g.fixedRoll('wildcatch',K,i)<Math.pow(native,.25)),'四次原生投球结果不一致');
   sample??={K,id:row.id,native,outcome:out.state};
  }
 }
 must(before===JSON.stringify(g.S),'候选读取修改了存档');
 // 原生投球入口失配必须再次关闭候选，不因已审核构建而授予盲目执行。
 const old=T.Adventure.tryCapture;T.Adventure.tryCapture=()=>null;
 const invalid=N.read(true),invalidOdds=PCG_ACTUAL_ODDS.create(invalid,g.now());
 must(routingFor(scan.merged.find(h=>h.tier===0)).species.every(row=>C.evaluate(invalid,row,base+scan.merged.find(h=>h.tier===0).gap,invalidOdds).state==='unknown'),'投球入口替换后仍有可执行候选');
 T.Adventure.tryCapture=old;
 must(before===JSON.stringify(g.S),'原生入口检查改动了存档');
 return {mutationRejected:true,rate:v.adv.roadRate,stage:v.adv.stageOdds,habitat:v.adv.habitatStamp,counts,sample};
}
const file=process.argv[2],raw=fs.readFileSync(file);
let baselineCounts;
for(const cacheMode of ['miss','worker-miss','hit']){
 const lab=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,clockFixture:true});
 attach(lab,raw,{holdout:false,cacheMode,modules,probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION;return {phase:n.compatStatus()?.phase,rate:n.read(true)?.adv?.roadRate}})()',ready:r=>cacheMode==='hit'?!!r?.rate?.capture:r?.phase==='cache'});
 const result=lab.runJSON('('+exercise.toString()+')()');console.log(JSON.stringify({cacheMode,...result}));
 assert.ok(result.rate?.capture,cacheMode+' 捕获合同应恢复');assert.ok(result.counts.visible>0,cacheMode+' 候选应恢复');
 if(baselineCounts)assert.deepEqual(result.counts,baselineCounts,cacheMode+' 与真实缓存路径不同');else baselineCounts=result.counts;
}

// 同一原包仅改变配置与构建摘要，若没有源码缓存不可继承已审查的原生投球路径。
const variant='berry-native-numbers',bytes=require('./berry-source-fixtures.cjs').fixtureBytes(raw,variant),unknown=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,clockFixture:true,berrySourceFixture:variant});
attach(unknown,bytes,{holdout:false,cacheMode:'miss',modules,probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION;return {phase:n.compatStatus()?.phase,rate:n.read(true)?.adv?.roadRate}})()',ready:r=>r?.phase==='cache'});
const unknownResult=unknown.runJSON('('+exercise.toString()+')()');assert.equal(unknownResult.counts.visible,0);assert.equal(unknownResult.counts.catch,0);
console.log(JSON.stringify({cacheMode:'unknown-miss',sha:unknown.sha,...unknownResult}));
