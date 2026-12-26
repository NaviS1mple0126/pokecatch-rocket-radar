// 合成浏览器计时：真实 content 入口和同步原生桥；不访问线上账号/DOM渲染。
// 用法：node scripts/benchmark-hud-idle.cjs [被测 checkout 根目录]
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const repo = path.resolve(process.argv[2] || path.join(__dirname,'..'));
const { boot } = require(path.join(repo,'tests/hud-selection-fixture.cjs'));
const { harness, nurseryHarness } = require(path.join(repo,'tests/native-navigation-harness.cjs'));
async function sample(empty) {
  const counts={nativeRead:0,diagnostic:0,candidateDOM:0,nurseryCycle:0,natureScope:0},callbacks={};
  const native=harness({clock:true});
  const save={...native.get(),wildN:100,dex:Object.fromEntries(Array.from({length:721},(_,i)=>[i+1,{n:1,shiny:false,regs:{kanto:true}}])),
    adv:{chapter:65,unlocked:101,node:0,runs:0,nodes:[{},{}],gifts:{},badges:[]},items:{},buffs:{}};
  native.set(save);
  const h=boot({empty,clock:true,setup(ctx,els,doc){
    const interval=ctx.setInterval;
    ctx.setInterval=(fn,ms)=>{callbacks[ms]??=fn;return interval(fn,ms);};
    ctx.PCG_NATIVE_NAVIGATION.read=()=>{counts.nativeRead++;return native.bridge.read();};
    ctx.PCG_NATIVE_NAVIGATION.nurseryCycle=()=>{counts.nurseryCycle++;return null;};
    ctx.PCG_NATIVE_NAVIGATION.liveScope=()=>{counts.natureScope++;return '';};
    for(const [obj,key,count] of [[ctx.PCG_ROAD_DIAGNOSTIC,'update','diagnostic'],[ctx.PCG_HUD_UI,'renderCandidateGroups','candidateDOM']]){
      const original=obj[key];obj[key]=function(...args){counts[count]++;return original(...args);};
    }
    doc.hidden=false;
  }});
  await new Promise(setImmediate);
  native.requests.length=0;
  for(const k of Object.keys(counts))counts[k]=0;
  const cpu=process.cpuUsage(),started=performance.now();
  for(let i=1;i<=133;i++){
    h.advance(75);native.advance(75);callbacks[75]();
    if(i%13===0)callbacks[1000]();
  }
  const elapsed=performance.now()-started,used=process.cpuUsage(cpu);
  return {scenario:empty?'无可执行路闪目标，面板收起':'已有可执行目标，面板收起',counts,
    probe:native.requests.filter(r=>r.command==='probe').length,snapshot:native.requests.filter(r=>r.command==='snapshot').length,
    elapsedMs:Math.round(elapsed),cpuMs:Math.round((used.user+used.system)/1000)};
}
async function sampleNursery(){
  const native=nurseryHarness(),callbacks={};let full=0,scope=0;
  const initial=native.get();native.set({...initial,mons:[...initial.mons,...Array.from({length:1200},(_,i)=>({uid:'bench-'+i,id:25,level:100,shiny:false}))]});
  const storage={get:async()=>({}),set:async()=>{},remove:async()=>{}};
  const h=boot({empty:true,clock:true,storage,setup(ctx,els,doc){
    const interval=ctx.setInterval;ctx.setInterval=(fn,ms)=>{callbacks[ms]??=fn;return interval(fn,ms);};
    for(const key of ['nurseryCycle','liveScope'])ctx.PCG_NATIVE_NAVIGATION[key]=(...args)=>{if(key==='nurseryCycle')full++;else scope++;return native.bridge[key](...args);};
    ctx.PCG_NATIVE_NAVIGATION.read=()=>ctx.PCG_SAVE.read();doc.hidden=false;
  }});
  for(let i=0;i<4;i++){await new Promise(setImmediate);h.advance(1000);native.advance(1000);callbacks[1000]();}
  full=scope=0;const cpu=process.cpuUsage(),started=performance.now();
  for(let i=1;i<=133;i++){h.advance(75);native.advance(75);callbacks[75]();if(i%13===0)callbacks[1000]();}
  const used=process.cpuUsage(cpu);
  return {scenario:'培育屋隐藏且未托管，合成1200+库存',fullNurseryCycle:full,lightScope:scope,
    elapsedMs:Math.round(performance.now()-started),cpuMs:Math.round((used.user+used.system)/1000)};
}
(async()=>console.log(JSON.stringify([await sample(true),await sample(false),await sampleNursery()],null,2)))().catch(e=>{console.error(e);process.exitCode=1;});
