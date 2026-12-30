'use strict';
// 五个真实原包、合成账号、真实原生重开及双世界桥。惰性 DOM，不是玩家 Chrome。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const modules=['data.js','catch-data.js','prevoLevel.js','habitats.js','encounter-data.js','save-store.js','road-shiny.js','encounters.js','routing.js','berries.js','actual-odds.js','shiny-bonus.js','shiny-inventory.js','capture-outcome.js','tracking-controller.js','tracking-recovery.js','tracking.js','map-actions.js','hud-ui.js','road-display-plan.js','cloud-account-epoch.js'];
function exercise(){
 const g=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_TRACKING_CONTROLLER,R=PCG_ROUTING,P=PCG_CAPTURE_OUTCOME;
 const must=(ok,msg)=>{if(!ok)throw Error(msg);};must(T.Adventure.setChapter(1),'无法进入普通章');
 const initial=JSON.parse(JSON.stringify(g.S));initial.adv.runs=5164;initial.adv.node=7;initial.adv.battle=null;initial.adv.pending=null;initial.adv.loops=[1];
 const hits=PCG_ROAD_SHINY.scan(N.read(true),100).merged.filter(x=>x.tier===0);let picked;
 for(const h of hits){
  const model=structuredClone(initial);model.wildN=h.k-20;runtime.restore(JSON.stringify(model));g.save();
  const s=N.read(true),base=s.wildN,e=PCG_ENCOUNTERS.create(s),o=PCG_ACTUAL_ODDS.create(s),rows=R.build(s,base,h.k,e,ch=>o.eligible(ch,h.tier,h.k)).species||R.build(s,base,h.k,e,ch=>o.eligible(ch,h.tier,h.k));
  for(const row of rows){
   const route=R.selectRoute(row,base,true);if(!route||route.probability!==1)continue;
   const capture=P.evaluate(s,{...row,...route,K:h.k},h.k,o);
   if(capture.state==='catch'){picked={...row,...route,K:h.k,tier:h.tier,safe:true,fixedTarget:true,captureOutcome:capture,scope:PCG_BERRIES.scope(s),lastBase:base,origin:C.anchor(s),contextKey:e.cacheKey()};break;}
  }
  if(picked)break;
 }
 must(picked,'未找到原生安全目标');const before=N.read(true);must(before.adv.node===7&&before.adv.runs===5164&&picked.K-before.wildN===20,'模拟截图前置未满足');
 // 真实原生重开不是回档；不用写节点来伪造重开结果。
 must(T.Adventure.setChapter(1),'原生普通重开失败');const after=N.read(true),disk=runtime.savedCopy();
 must(after.adv.node===0&&after.adv.runs===5164&&after.wildN===before.wildN&&disk.adv.node===0&&disk.wildN===after.wildN,'原生重开/持久K口径异常');
 must(!C.source(picked,after,after.wildN),'旧来源规则未复现暂停');
 let reads=0;const verify=C.recheck(picked,()=>{reads++;return N.read(true)});
 must(verify.kind==='replan'&&reads===2,'新复核未成功 '+JSON.stringify({kind:verify.kind,reads,revision:[before.accountRevision,after.accountRevision],padding:after.adv.paddingRuleVerified}));
 const pre=JSON.stringify(g.S);C.replan(picked,verify.save);
 const engine=PCG_ENCOUNTERS.create(verify.save),odds=PCG_ACTUAL_ODDS.create(verify.save),base=verify.save.wildN,K=picked.K;
 const result=R.build(verify.save,base,K,engine,ch=>odds.eligible(ch,picked.tier,K)),rows=(result.species||result).map(row=>({...row,captureOutcome:P.evaluate(verify.save,row,K,odds)}));
 const recovered=PCG_TRACKING_RECOVERY.choose({track:picked,checked:PCG_TRACKING.evaluate(picked,verify.save,base,engine,odds),rows,save:verify.save,base,K,tier:picked.tier,engine,odds,lead:5});
 must(recovered?.track.id===picked.id&&recovered.track.K===K&&!recovered.track.sourceReplanPending&&JSON.stringify(g.S)===pre,'同一目标的新路线未恢复或复核写入游戏');
 return {round:5164,beforeNode:before.adv.node,afterNode:after.adv.node,remaining:K-base,oldSourceFailed:true,K,id:picked.id,actualBase:[before.wildN,after.wildN,disk.wildN],readCount:reads,replanned:true,newEntries:recovered.track.entries,sameTarget:true,actualRouteSaved:true,noWritesDuringReplan:true};
}
for(const file of process.argv.slice(2)){
 const raw=fs.readFileSync(file),lab=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,clockFixture:true}),bridge=attach(lab,raw,{holdout:false,modules,probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION,s=n.read(true);return {rule:n.roadRuleStatus(true),padding:s?.adv?.paddingRuleVerified,rate:s?.adv?.roadRate,habitat:s?.adv?.habitatStamp}})()',ready:r=>r.rule?.quiet&&r.rule.verified&&r.padding===true&&r.rate?.base&&r.habitat?.verified});
 console.log(JSON.stringify({sha:lab.sha,bridge,syntheticDom:true,syntheticInitialProgress:true,...lab.runJSON('('+exercise.toString()+')()')}));
}
