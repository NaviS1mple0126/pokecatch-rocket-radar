'use strict';
// 真实原包按当前训练/辅助布局连续原生产蛋，验证独立序号、孪生及靛莓果逐颗消耗。
const {openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const m=fixture(),anchor=Date.parse('2026-12-31T01:00:00Z');
m.mons.push({id:133,uid:'candidate',level:100,rank:5,shiny:true,xp:0,reg:'kanto'});m.lastTick=anchor;m.adv.unlocked=100;m.adv.badges=['Maître'];m.pension={pts:50000,tick:anchor,laid:0,bx:4,egg:0,eggGoal:240*60000,mons:[1,4,7,132,113].map((id,i)=>({mon:{id,uid:'pen'+i,level:100,rank:5,shiny:true,xp:0,reg:'kanto'},...(i>=3?{sup:1,at:anchor}:{}),candy:0})),eggs:[]};
const l=openHistoricalGame(process.argv[2],m,{originalBusiness:true,fullModules:true,clockFixture:true,modules:['nursery-eta.js','native-prediction-contract.js','native-nursery-guest.js','nursery-target-prediction.js']});
const result=l.runJSON(`(()=>{const g=T.Game,s=g.S,ctx=()=>({game:g,config:T.CONFIG,forms:T.FORMS,specials:T.SPECIALS,cloud:{eggServer:false},save:g.S,scope:'synthetic',parentUids:['pen0','pen1','pen2','candidate'],watchUids:[],readEggOutcome:true,modernVerified:true,readFamily:true,clockSure:true}),P=PCG_NURSERY_TARGET_PREDICTION,before=JSON.stringify(s);
 const forecast=P.future(ctx(),40);if(!forecast.known||forecast.rows.length!==40)throw Error('新版未来蛋预览待核实 '+JSON.stringify(forecast));
 if(JSON.stringify(g.S)!==before)throw Error('只读预测改动存档');
 const next=P.project(ctx());if(!next.known||next.executionVerified!==false||next.opportunities.length!==4||next.opportunities.some(o=>!o.deterministic))throw Error('候选亲代试算或执行隔离不符 '+JSON.stringify(next));
 const hypotheses=[];for(const row of next.opportunities.filter(o=>o.conditional)){
  const native=g.sandbox(JSON.parse(before),()=>{const copy=g.S,p=copy.pension,mon=copy.mons.find(x=>x.uid===row.uid)||p.mons.find(x=>x.mon.uid===row.uid)?.mon;
   p.mons=[{mon,candy:0},...p.mons.filter(x=>x.sup)];copy.mons=copy.mons.filter(x=>x.uid!==mon.uid);runtime.clock.raidTime=p.tick+240*60000;g.pensionTick(runtime.clock.raidTime);const e=p.eggs[0];return {id:e.id,uid:e.pa?.uid,k:e.k,shiny:g.fixedRoll('egg',e.k,0)<g.eggRate(e)};});
  if(row.uid!==native.uid||row.eggId!==native.id||row.shiny!==native.shiny||next.eggIndex!==native.k)throw Error('候选亲代试算与真实原生产蛋不同 '+JSON.stringify({row,native}));hypotheses.push(native);
 }
 runtime.clock.raidTime=s.pension.tick;if(JSON.stringify(g.S)!==before)throw Error('候选试算改变外层存档');
 const actual=g.sandbox(JSON.parse(before),()=>{const rows=[];let now=g.time();for(let i=0;rows.length<40&&i<40;i++){
   now+=240*60000;runtime.clock.raidTime=now;g.pensionTick(now);
   const e=g.S.pension.eggs[0];if(!e)throw Error('未得到原生产蛋');
   const emit=(v,twin)=>rows.push({k:v.k,id:v.id,uid:v.pa?.uid,bx:v.bx??0,sd:v.sd??1,twin,shiny:g.fixedRoll('egg',v.k,0)<g.eggRate(v)});
   emit(e,false);if(e.two){const {two,bx,so,sg,sig,...rest}=e;emit({...rest,...two},true);}
   // 仅合成副本腾出下一轮蛋位，不执行真实玩家收蛋。原生产蛋序号、亲代和果效原样保留。
   g.S.pension.eggs=[];
 }return rows.slice(0,40);});
 for(let i=0;i<40;i++){const p=forecast.rows[i],a=actual[i],x=p.opportunities[0];if(!a||p.eggIndex!==a.k||p.twin!==a.twin||x.uid!==a.uid||x.eggId!==a.id||x.shiny!==a.shiny||(p.boostQueued>0)!==(a.bx===1))throw Error('未来蛋序/靛莓果/双胞胎不一致 '+JSON.stringify({p,a}));}
 const helpers=[];
 for(const row of forecast.rows){
   const op=row.opportunities[0],hint=op.helper;if(!hint)continue;
   const replay=(rank,berry)=>g.sandbox(JSON.parse(before),()=>{const p=g.S.pension,parent=p.mons.find(x=>x.mon.uid===op.uid),ditto=p.mons.find(x=>x.mon.id===132);
     ditto.mon.shiny=true;ditto.mon.rank=Math.min(rank,5);p.mons=[parent,ditto];
     if(rank===6)p.mons.push({mon:{id:494,uid:'victini',level:100,rank:5,shiny:true,reg:'kanto'},sup:1,at:p.tick,candy:0});
     p.laid=row.eggIndex;p.bx=berry?1:0;p.egg=0;p.eggs=[];runtime.clock.raidTime=p.tick+240*60000;g.pensionTick(runtime.clock.raidTime);
     const e=p.eggs[0];if(!e||e.k!==row.eggIndex||e.id!==op.eggId||e.pa?.uid!==op.uid||g.supportRank(ditto.mon)!==rank)throw Error('辅助门槛原生对照不同源');
     return g.fixedRoll('egg',e.k,0)<g.eggRate(e);
   });
   if(!replay(hint.rank,hint.berry)||(hint.rank>0&&replay(hint.rank-1,hint.berry))||(hint.berry&&replay(hint.rank,false)))throw Error('辅助门槛与原生产蛋不符');
   helpers.push({eggIndex:row.eggIndex,...hint});
 }
 if(!helpers.length)throw Error('缺少可核对的辅助门槛样本');
 if(JSON.stringify(s)!==before)throw Error('隔离原生产蛋改动外层存档');return{forecast,actual,hypotheses,helpers};
})()`);
console.log(JSON.stringify({sha:l.sha,cases:result.actual.length,twins:result.actual.filter(x=>x.twin).length,forecast:result.forecast,actual:result.actual,hypotheses:result.hypotheses,helpers:result.helpers}));

// 使用真实 MAIN 入口，而非直接传入已核实标记。诊断必须与新版实际未来蛋能力一致。
const {attach}=require('./historical-bridge-harness.cjs'),fs=require('node:fs'),assert=require('node:assert/strict');
const live=openHistoricalGame(process.argv[2],m,{originalBusiness:true,fullModules:true,clockFixture:true,modules:['nursery-eta.js','native-nursery-guest.js']});
const probe='(()=>{const N=PCG_NATIVE_NAVIGATION;return {future:N.nurseryFuture(["pen0","pen1","pen2","candidate"],40),compat:N.compatStatus()}})()';
const bridge=attach(live,fs.readFileSync(process.argv[2]),{holdout:false,cacheMode:'public-worker-miss',modules:['nursery-eta.js','native-nursery-guest.js'],probeExpression:probe,ready:x=>x?.future?.known===true});
const view=live.runJSON(probe);assert.equal(view.compat.capabilities.find(x=>x.capability==='eggRead').state,'verified');assert.equal(view.future.rows.length,40);
assert.equal(live.runJSON('publicSourceFetchCount'),1);console.log(JSON.stringify({bridge,modernEggRead:true,rows:view.future.rows.length}));
