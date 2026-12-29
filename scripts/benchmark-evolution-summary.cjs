// 固定 ce02 合成存档的读取性能前后交替对照；不是浏览器帧率或真实账号性能。
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
require('../native-evolution-proof-data.js');const C=require('../native-execution-compat.js');
const [file,beforeDir]=process.argv.slice(2),afterDir=path.resolve(__dirname,'..');
assert(file&&beforeDir,'使用：node scripts/benchmark-evolution-summary.cjs <ce02 原包> <优化前独立工作树>');
const fixture=()=>({trainer:{id:42,since:1700000000},lastTick:1798000000000,money:10000,items:{},dex:{},seen:{},buffs:{},stats:{},
 pension:{mons:[],eggs:[]},mons:[{id:258,uid:'fixtureA',level:5,xp:0,rank:0,shiny:true}],team:['fixtureA'],
 adv:{unlocked:102,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}});
const read='PCG_TODAY_EVOLUTION_NATIVE.read(T,T.Game.S,"1700000000:42|all","evolution-simple-v1",1798000000000)';
const stat=values=>{const a=[...values].sort((x,y)=>x-y),f=n=>+n.toFixed(2);return {medianMs:f(a[Math.floor(a.length/2)]),p95Ms:f(a[Math.ceil(a.length*.95)-1]),rangeMs:[f(a[0]),f(a.at(-1))]}};
(async()=>{
 const p=await C.evolutionModules(fs.readFileSync(file,'utf8'));assert(p?.story);
 const labs=[path.resolve(beforeDir),afterDir].map(dir=>{
  const {openHistoricalGame}=require(path.join(dir,'scripts/historical-game-harness.cjs')),
   lab=openHistoricalGame(file,fixture(),{fullModules:true,originalBusiness:true,officialEvolutionFreeze:true,
    modules:['native-execution-compat.js','native-prediction-contract.js','today-evolution-native.js']});
  assert.ok(lab.sha.startsWith('ce02d6d06a'));
  assert.ok(lab.runJSON(`(()=>{Object.defineProperty(T.Clock,'sure',{configurable:true,get:()=>true});for(const r of T.STORY.REGIONS)if(r.dex)r.open=true;T.App.__historyFreeze();return PCG_NATIVE_EXECUTION_COMPAT.evolutionRuntime(T,${JSON.stringify(p)})})()`));return lab;
 });
 for(const count of [1,150,1200]){
  if(count>1)for(const lab of labs)assert.equal(lab.runJSON(`(()=>{const s=T.Game.S;const ids=Object.entries(T.EVOLUTIONS).filter(([id,rs])=>rs.length===1&&rs[0].level>5&&!T.CONFIG.TIME_EVOLUTIONS[rs[0].to]).slice(0,150);s.mons=Array.from({length:${count}},(_,i)=>({id:+ids[i%ids.length][0],uid:'perf'+i,level:5,xp:0,rank:0,shiny:true}));return s.mons.length;})()`),count);
  const expected=labs[0].runJSON(read);assert(expected?.trainingCount>0);assert.deepEqual(labs[1].runJSON(read),expected);
  for(let i=0;i<5;i++)for(const lab of labs)assert.deepEqual(lab.runJSON(read),expected);
  const timing=[[],[]];for(let i=0;i<24;i++)for(const j of i%2?[1,0]:[0,1]){
   const start=performance.now(),actual=labs[j].runJSON(read);timing[j].push(performance.now()-start);assert.deepEqual(actual,expected);
  }
  console.log(JSON.stringify({stock:count,trainingCount:expected.trainingCount,identical:true,before:stat(timing[0]),after:stat(timing[1]),samplesEach:24}));
 }
})().catch(e=>{console.error(e);process.exitCode=1});
