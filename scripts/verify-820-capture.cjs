'use strict';
// 只在固定摘要的历史原包与合成账号中演练真实 MAIN/隔离预测入口，不连玩家账号。
const fs=require('node:fs'),assert=require('node:assert/strict'),{fixture}=require('./verify-historical-road-runtime.cjs');
const {openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs');
const P=require('../native-prediction-contract.js'),modules=['data.js','catch-data.js','prevoLevel.js','habitats.js','encounter-data.js','save-store.js','road-shiny.js','encounters.js','berries.js','actual-odds.js','capture-outcome.js'];
function exercise(){
 const must=(ok,msg)=>{if(!ok)throw Error(msg);},N=PCG_NATIVE_NAVIGATION,g=T.Game,a=T.Adventure,k=g.S.wildN,
  row={id:1,rate:45,chId:0,probability:1},mon={id:1,level:5,shiny:true};
 const read=()=>N.read(true),out=()=>PCG_CAPTURE_OUTCOME.evaluate(read(),row,k);
 const before=JSON.stringify(g.S),cases=[];
 const compare=key=>{const v=read(),result=out(),expected=a.catchProb(a.catchCtx(mon));must(v.adv.roadRate?.capture&&v.nativeEncounterData?.rates[1]!=null,'未走原生捕获数据');must(Math.abs(result.probability-expected)<1e-12,key+' 预测不符');cases.push({case:key,native:expected,predicted:result.probability});};
 compare('原包');
 T.CONFIG.CAPTURE_BONUS=.47;T.CONFIG.CAPTURE_MAX=.41;compare('变更两个原生配置值');
 const oldDex=g.DEX;g.DEX={...oldDex,1:{...oldDex[1],captureRate:202}};compare('替换物种表捕获值');g.DEX[1].captureRate=110;compare('原地改变物种捕获值');
 const builtin=read();must(builtin.nativeEncounterData.chapters[0]&&builtin.nativeEncounterData.chapters[1],'基线普通章节结构不匹配');
 const old=T.STORY.CHAPTERS;T.STORY.CHAPTERS=old.map((c,i)=>i===1?{...c,steps:c.steps.map(r=>r.kind==='route'?{...r,futureWeatherGate:'fog'}:r)}:c);
 const v=read(),engine=PCG_ENCOUNTERS.create(v,g.now());must(engine.nodes(0).length>0&&engine.nodes(1).length===0&&!engine.predict(old[1].steps.find(x=>x.kind==='route'),1,k),'章节变化没有局部拒绝');cases.push({case:'未知出没条件',chapter0:engine.nodes(0).length,chapter1:0});
 T.STORY.CHAPTERS[1].steps=old[1].steps;must(PCG_ENCOUNTERS.create(read(),g.now()).nodes(1).length>0,'原地恢复章节未更新修订');
 const johto=T.STORY.REGIONS.find(r=>r.key==='johto'),j=T.STORY.CHAPTERS.findIndex(c=>c.reg==='johto');
 johto.open=false;const closed=read();must(closed.nativeEncounterData.chapters[j]&&!PCG_ACTUAL_ODDS.create(closed).eligible(j,0),'地区结构与未解锁不应混淆');
 johto.open=true;const opened=read();must(opened.nativeEncounterData.chapters[j]&&PCG_ACTUAL_ODDS.create(opened).eligible(j,0)&&opened.nativeEncounterData.chapters[0],'解锁不应废除章节规则');
 cases.push({case:'城都由关闭到开放，关都预测保留',chapter:j});
 const engineNow=()=>PCG_ENCOUNTERS.create(read(),g.now()),node=(e,ch,name)=>e.nodes(ch).find(n=>n.name===name);
 const e0=engineNow(),one=node(e0,0,'Route 1'),two=node(e0,0,'Route 2'),cave=node(e0,1,'Mont Sélénite');
 must(e0.pool(one,0).length&&e0.pool(two,0).length&&cave,'原生地区原始表未进入预测');
 const entry=T.ENCOUNTERS['kanto-route-1-area'][0],was=entry[0];entry[0]=987654;const changed=engineNow();
 must(changed.predict(one,0,k)===null&&changed.pool(two,0).length>0,'局部新物种不能冒充旧预测');entry[0]=was;
 const windowMs=T.CONFIG.WEATHER.SLOT_MS;T.CONFIG.WEATHER.SLOT_MS+=1;const wet=engineNow();must(wet.pool(one,0).length===0&&wet.pool(cave,1).length>0,'天气变化应保留室内');T.CONFIG.WEATHER.SLOT_MS=windowMs;
 const evo=T.EVOLUTIONS[1][0],level=evo.level,to=evo.to;evo.level=10;must(engineNow().evolveChain(1,12,0).includes(to),'已证阶段合同未读取新等级');evo.to=987654;
 must(engineNow().evolveChain(1,12,0).length===0,'新家族不能套旧前置');evo.level=level;evo.to=to;
 cases.push({case:'单区新物种/室外天气/家族变化',unknownArea:'拒绝',otherArea:'可读',indoor:'可读',newKnownLevel:10,newFamily:'拒绝'});
 const oldAct=a.tryCapture;a.tryCapture=()=>null;
 must(out().state==='unknown'&&read().adv.roadRate.base>0,'运行实例捕获入口替换应仅关闭投球预测');
 a.tryCapture=oldAct;must(out().state!=='unknown','原生函数恢复未复核');
 must(before===JSON.stringify(g.S),'只读动作修改存档');return {cases,methodReplaced:'只拒绝捕获预测',saveUnchanged:true};
}
for(const file of process.argv.slice(2).filter(f=>f!=='--unknown')){
 const original=fs.readFileSync(file),variant=process.argv.includes('--unknown')?'berry-native-numbers':null,raw=variant?require('./berry-source-fixtures.cjs').fixtureBytes(original,variant):original,s=raw.toString(),proof=P.roadRateSource(s);assert.ok(proof?.capture);
 const translated=proof.capture.act.replace('Le PC est plein !','Stock plein.');assert.ok(P.roadRateSource(s.replace(proof.capture.act,translated))?.capture,'仅翻译满仓提示不应阻断投球核对');
 for(const [from,to] of [['"wildcatch"','"wildcatch2"'],['<4&&','<3&&'],['Math.pow(','Math.ceil(']]){
  const altered=proof.capture.act.replace(from,to);assert.notEqual(altered,proof.capture.act);
  const both=P.roadRateSource(s.replace(proof.capture.act,altered));assert.ok(both?.rng&&!both.capture,'受控变异应只拒绝捕获预测');
 }
 const lab=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,clockFixture:true,berrySourceFixture:variant});
 attach(lab,raw,{holdout:false,modules,probeExpression:'(()=>{const v=PCG_NATIVE_NAVIGATION.read(true);return v?.adv?.roadRate?.capture?.bonus||null})()',ready:n=>n>0});
 console.log(JSON.stringify({sha:lab.sha,reference:lab.referenceSha,variant,environment:'原包隔离 VM，无真实玩家、网络或消费',negativeSource:3,...lab.runJSON('('+exercise.toString()+')()')}));
}
