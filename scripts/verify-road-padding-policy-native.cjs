'use strict';
// 当前原包 + 真实 MAIN/隔离桥与生产垫步控制器；惰性 DOM 和合成账号，不是玩家 Chrome。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const modules=['data.js','catch-data.js','prevoLevel.js','habitats.js','encounter-data.js','save-store.js','road-shiny.js','encounters.js','routing.js','berries.js','actual-odds.js','shiny-bonus.js','shiny-inventory.js','capture-outcome.js','tracking-controller.js','tracking-recovery.js','tracking.js','map-actions.js','hud-ui.js','road-display-plan.js','padding-strategy.js','tracking-padding.js','native-padding-speed-proof-data.js','padding-speed-native.js','padding-speed-learning.js'];
async function exercise(mode,policy){
 const G=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_TRACKING_CONTROLLER,P=PCG_CAPTURE_OUTCOME,S=PCG_PADDING_STRATEGY;
 const must=(v,msg)=>{if(!v)throw Error(msg)};
 T.STORY.REGIONS.forEach(r=>{if(r.key)r.open=true});G.S.adv.unlocked=83;G.S.adv.speed=Math.max(...T.CONFIG.SPEEDS);G.S.mons[0].id=150;G.S.mons[0].level=100;if(policy!=='opening'){G.S.mons[0].rank=5;G.S.mons[0].shiny=true;for(const [i,id] of [384,493,150,382,383].entries()){const mon={...G.S.mons[0],id,uid:'strong-'+i};G.S.mons.push(mon);G.S.team.push(mon.uid);G.S.road.push(mon.uid);}}
 must(T.Adventure.setChapter(83),'原生巨人章节无法建立');try{T.App.show('map')}catch{}
 const start=N.read(true),base=start.wildN,engine=PCG_ENCOUNTERS.create(start,G.now()),odds=PCG_ACTUAL_ODDS.create(start,G.now()),scan=PCG_ROAD_SHINY.scan(start,100);
 let target;for(const hit of scan.merged.filter(h=>h.gap>600&&h.tier===0).slice(0,20)){
  const K=base+hit.gap,rows=PCG_ROUTING.build(start,base,K,engine,ch=>odds.eligible(ch,hit.tier,K));
  for(const row of rows){const route=PCG_ROUTING.selectRoute(row,base,true);if(!route||route.probability!==1)continue;const capture=P.evaluate(start,{...row,...route,K},K,odds);if(capture.state==='catch'){target={...row,...route,K,tier:hit.tier,safe:true,fixedTarget:true,manual:true,captureOutcome:capture,scope:PCG_BERRIES.scope(start),lastBase:base,origin:C.anchor(start),contextKey:engine.cacheKey()};break;}}
  if(target)break;
 }
 must(target,'没有真实远期安全目标');
 let now=10000,lock=false,prearm=0,restarts=[],beforeEntry=null,cycleStart=base,stepCount=0;const originalCommit=PCG_MAP_ACTIONS.commit,originalPrepare=PCG_MAP_ACTIONS.prepare;
 PCG_MAP_ACTIONS.prepare=(...args)=>{const a=G.S.adv;if(a.battle?.kind==='wild')prearm++;return originalPrepare(...args)};
 PCG_MAP_ACTIONS.commit=(...args)=>{const a=G.S.adv,part=S.segment(a.nodes,policy),first=a.nodes[1];
  // 原生巨人首草可能被现象草或道具替换；现象野战仍可能消耗一个真实K。
  const replaced=policy==="opening"&&a.chapter===83&&a.nodes[0]?.type==='heal'&&a.nodes[2]?.type==='trainer'&&first?.phenom&&['wild','item'].includes(first.type)&&!first.event&&!first.special&&!first.way&&!first.megaRaid&&!first.static&&!first.roam;
  beforeEntry={ch:a.chapter,node:a.node,kind:a.battle?.kind||null,K:G.S.wildN,end:replaced?1:part.end,count:replaced?Number(first.type==='wild'):part.count,replaced:!!replaced,actualWild:a.nodes.slice(0,(replaced?1:part.end)+1).filter(n=>n.type==='wild'&&!n.roam&&!n.event).length};return originalCommit(...args)};
 const options={getTrack:()=>target,enabled:()=>true,settings:()=>({mode,cutoff:policy,chapter:83}),read:()=>N.read(),compatible:v=>v?.adv?.paddingRuleVerified===true,clock:()=>now,lead:()=>5,busy:()=>lock,lock:on=>{lock=on;return true;},changed:()=>{const a=G.S.adv,d=runtime.savedCopy();must(d.wildN===G.S.wildN&&d.adv.chapter===a.chapter&&d.adv.node===0,'原生进图回执不一致');must(target.K>G.S.wildN&&!target.failure,'目标状态异常');restarts.push({...beforeEntry,afterCh:a.chapter,afterNode:a.node,afterK:G.S.wildN,cycleWild:beforeEntry.K-cycleStart,scope:PCG_BERRIES.scope(N.read(true))});cycleStart=G.S.wildN;}};
 const controller=PCG_TRACKING_PADDING.create(options),drain=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
 // 每个原生步骤后推进控制器。野战结束与下一节点之间不人为添加长空闲。
 for(;stepCount<(mode==='income'?100:1200)&&restarts.length<8&&restarts.filter(r=>r.cycleWild>0).length<4;stepCount++){
  now+=500;controller.pulse();await drain();
  if(restarts.filter(r=>r.cycleWild>0).length>=4)break;
  runtime.clock.raidTime+=500;runtime.clock.time+=500;T.Adventure.step();now+=500;controller.pulse();await drain();
  must(!target.failure,'垫步暂停 '+JSON.stringify({failure:target.failure,message:controller.message,at:G.S.adv.node}));
 }
 if(mode==='income'){must(restarts.length===0&&G.S.wildN>base&&G.S.adv.chapter===83&&T.App.current==='map'&&!target.failure,'收益优先未保留当前地图');return {mode,policy,stepCount,initialK:base,finalK:G.S.wildN,chapter:G.S.adv.chapter,commits:restarts.length,targetK:target.K,keptPage:T.App.current};}
 must(restarts.filter(r=>r.cycleWild>0).length>=4,'未完成四轮有效草道具 '+JSON.stringify({mode,stepCount,restarts,message:controller.message,diagnostic:controller.diagnostic(N.read(true))}));
 for(const [i,r] of restarts.entries()){
  must(r.afterNode===0&&r.afterK===r.K,'重开修改真实K');must(r.scope===target.scope,'背包变化');
  if(i>0)must(r.cycleWild<=r.actualWild&&r.node<=r.end+1,'已选截点之后仍推进 '+JSON.stringify(r));
  must(r.kind!=='wild','截断实际野战');
 }
 must(T.App.current==='map','进度页被抢占');
 // 真实 MAIN/Perf + 隔离世界事务：可见窗口失焦，用户原生授权仍在，自动准备无需重拨。
 controller.cancel();let actual=G.S,adv=actual.adv;adv.paused=false;for(let i=0;i<20;i++){const n=G.S.adv.nodes[G.S.adv.node];if(!G.S.adv.battle&&!n?.phenom&&['wild','heal','item','loot','chest','berry','candy'].includes(n?.type))break;T.Adventure.step();}actual=G.S;adv=actual.adv;
 // 巨人用最低合法档、速度优先用最高档；不用再点原生调速或反复拨学习开关。
 const nativeSpeed=mode==='giant'?Math.min(...T.CONFIG.SPEEDS):Math.max(...T.CONFIG.SPEEDS);
 adv.speed=nativeSpeed;
 globalThis.Event=class{constructor(type){this.type=type}};
 let mono=0;globalThis.performance={now:()=>mono};document.hasFocus=()=>false;
 document.getElementById=id=>id==='pc-padding-speed-learning'?{checked:true}:id==='pc-padding-mode'?{value:mode}:null;
 document.querySelectorAll=selector=>selector.startsWith('#side [data-screen=')?[{isConnected:true,hidden:false,disabled:false,classList:{contains:()=>false}}]:[];
 const stored={},storage={get:async k=>stored[k]?{[k]:stored[k]}:{},set:async o=>Object.assign(stored,o),remove:async k=>delete stored[k]};
 const prefs=()=>Object.fromEntries(T.Perf.ANIM.map(k=>[k,T.Perf.get(k)])),before=prefs(),noWrite=JSON.stringify(G.S);
 const learning=PCG_PADDING_SPEED_LEARNING.create({bridge:N,storage,exclusive:fn=>fn(),origin:location.origin,enabled:()=>true,clock:()=>10000+mono,token:()=> 'native-speed-fixture-022'});
 await learning.ready;const w=()=>({scope:N.liveScope(),K:target.K,base:G.S.wildN,chapter:G.S.adv.chapter,runs:G.S.adv.runs,margin:60,allow:true});
 learning.pulse(w());await drain();mono+=6000;
 for(let i=0;i<6&&!learning.active;i++){learning.pulse(w());await drain();mono+=600;}
 must(learning.active,'失焦可见自动学习未启动 '+JSON.stringify({message:learning.message,phase:N.compatStatus(),page:T.App.current,node:adv.node,type:adv.nodes[adv.node]?.type}));
 must(['atk','capture','evo','intro','reward','alive','banner'].every(k=>prefs()[k]===false),'实际动画未临时关闭');
 learning.stop();await drain();must(JSON.stringify(prefs())===JSON.stringify(before)&&!Object.keys(stored).length&&JSON.stringify(G.S)===noWrite,'学习退出偏好或存档未原样恢复');
 // 同一原生账号，在未提交目标时玩家主动换到另一地区的普通地图；不沿用原路线。
 const beforeSwitch=N.read(true),beforeScope=PCG_BERRIES.scope(beforeSwitch),destination=beforeSwitch.adv.chapter===83?0:83;
 const sourceTrack={...target,origin:C.anchor(beforeSwitch),lastBase:beforeSwitch.wildN,restarted:false};
 must(Number.isSafeInteger(sourceTrack.origin.accountRevision),'实际原生账号版本未取得');
 must(T.Adventure.setChapter(destination),'实际原生换地图失败');
 const afterSwitch=N.read(true);
 must(beforeScope===PCG_BERRIES.scope(afterSwitch)&&beforeSwitch.wildN===afterSwitch.wildN,'换图改变真实K或背包');
 let reads=0;const recheck=C.recheck(sourceTrack,()=>{reads++;return N.read(true);});
 must(recheck.kind==='replan'&&reads===2,'原生同背包换地图不应硬暂停 '+JSON.stringify(recheck));
 C.replan(sourceTrack,recheck.save);
 must(sourceTrack.K===target.K&&sourceTrack.id===target.id&&sourceTrack.sourceReplanPending===true&&!sourceTrack.failure,'重规划改变原目标');
 return {mode,policy,prearm,restarts,stepCount,target:{id:target.id,K:target.K},page:T.App.current,visibleUnfocusedLearning:true,nativeSpeed,prefsRestored:true,sourceReplan:{from:beforeSwitch.adv.chapter,to:destination,K:sourceTrack.K,reads,noOldRouteCommit:true}};
}
const file=process.argv[2],raw=fs.readFileSync(file),randomSeed=Number(process.argv[5]||20270102);
for(const cacheMode of (process.argv[4]?[process.argv[4]]:['public-miss','hit']))for(const mode of (process.argv[3]?[process.argv[3]]:['giant','speed'])){
 const lab=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,clockFixture:true,randomSeed});
 const bridge=attach(lab,raw,{holdout:false,cacheMode,modules,probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION,v=n.read(true);return {phase:n.compatStatus()?.phase,rate:v?.adv?.roadRate,padding:v?.adv?.paddingRuleVerified}})()',ready:r=>r?.phase==='complete'&&r.rate?.capture&&r.padding===true});
 lab.startAsync('('+exercise.toString()+')('+JSON.stringify(mode)+','+JSON.stringify(process.argv[6]||"opening")+')');const result=lab.finishAsync();
 console.log(JSON.stringify({sha:lab.sha,cacheMode,randomSeed,bridge,...result}));
}
