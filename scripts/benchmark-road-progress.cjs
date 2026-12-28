// Replays the content entry point, local game-state and native-event fixtures only. No account access or real browser timing.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const repo=path.resolve(process.argv[2] || path.join(__dirname,'..'));
// 两版交替测试时跨过天气或时段边界会改变预测次数。只固定本脚本的合成时钟起点。
const startAt=Date.UTC(2026,11,24,12);
Date.now=()=>startAt;
const {legacyBoot:boot}=require(path.join(repo,'tests/hud-selection-fixture.cjs'));
const {harness}=require(path.join(repo,'tests/native-navigation-harness.cjs'));
const {save}=require(path.join(repo,'tests/helpers.cjs'));
async function sample(visible) {
  let calls={},native=harness({clock:true}),callbacks={},save0=save({dex:Object.fromEntries(Array.from({length:721},(_,i)=>[i+1,{n:1,regs:{kanto:true}}])),mons:Array.from({length:1375},(_,i)=>({uid:'p'+i,id:i%600+1,level:50,shiny:i%43===0})),adv:{chapter:65,unlocked:101,node:1,runs:0,nodes:[{},{},{}],gifts:{},badges:[]},items:{},buffs:{}});
  native.set(save0);native.isolated.PCG_SAVE.read=()=>save0;
  function wrap(obj,key,count){let f=obj[key];obj[key]=function(...a){calls[count]=(calls[count]||0)+1;const v=f.apply(this,a);if(key==="scan"){calls.firstBase??=v.base;calls.lastBase=v.base;}return v;};}
  const h=boot({clock:true,realCapture:true,setup(ctx,els,doc){
    doc.hidden=false;ctx.PCG_ROAD_SHINY.scan=native.isolated.PCG_ROAD_SHINY.scan;ctx.PCG_SAVE.read=()=>save0;
    for(const f of ['encounters.js','routing.js'])vm.runInContext(fs.readFileSync(path.join(repo,f),'utf8'),ctx,{filename:f});
    ctx.PCG_NATIVE_NAVIGATION.read=()=>native.bridge.read();
    const orig=ctx.PCG_ENCOUNTERS.create;ctx.PCG_ENCOUNTERS.create=(...a)=>{let engine=orig(...a);wrap(engine,'predict','predict');return engine;};
    for(const [mod,key,tag] of [['PCG_ROAD_DISPLAY_PLAN','buildRouting','routeLookups'],['PCG_ROAD_DISPLAY_PLAN','planNext','planning'],['PCG_ROUTING','build','allChapters'],['PCG_SHINY_INVENTORY','create','inventory'],['PCG_ROAD_SHINY','scan','scan'],['PCG_HUD_UI','renderCandidateGroups','candidateDOM']])wrap(ctx[mod],key,tag);
    let timer=ctx.setInterval;ctx.setInterval=(fn,ms)=>{callbacks[ms]??=fn;return timer(fn,ms);};
  }});
  await new Promise(setImmediate);if(visible){h.elements.get('pc-panel').hidden=false;h.elements.get('pc-tab-road').onclick();}
  calls={};native.requests.length=0;
  const cpu=process.cpuUsage(),start=performance.now();
  for(let i=1;i<=133;i++){
    h.advance(75);native.advance(75);
    if(i%13===0){save0={...save0,wildN:save0.wildN+1};native.set(save0);}
    callbacks[75]();if(i%13===0)callbacks[1000]();
  }
  const used=process.cpuUsage(cpu);
  if(calls.firstBase!==101||calls.lastBase!==110)throw Error('fixture did not advance the real road scan');
  return {startAt,roadVisible:visible,monCount:1375,encounters:10,elapsedMs:Math.round(performance.now()-start),cpuMs:Math.round((used.user+used.system)/1000),...calls,probe:native.requests.filter(r=>r.command==='probe').length,snapshot:native.requests.filter(r=>r.command==='snapshot').length,track:h.elements.get('pc-launcher').title,status:h.elements.get('pc-status').innerText};
}
(async()=>console.log(JSON.stringify([await sample(false),await sample(true)],null,2)))().catch(e=>{console.error(e);process.exitCode=1;});
