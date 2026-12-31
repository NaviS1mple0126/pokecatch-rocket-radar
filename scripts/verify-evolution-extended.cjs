// 五版真实原生 + 正式 MAIN：验证未知普通培养及原生强制时段只读分支。
// 建立独立合成账号，保留原版冻结及 native capFor/levelEvolution；禁止真实存档、联网、消费。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
require('../native-evolution-proof-data.js');
const C=require('../native-execution-compat.js'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs');
const fixture=()=>({trainer:{id:42,since:1700000000,name:'evolution-growth'},lastTick:1798000000000,wildN:0,money:10000,items:{},dex:{},seen:{},buffs:{},stats:{},
 pension:{mons:[],eggs:[]},mons:[{id:258,uid:'fixtureA',level:20,xp:3,rank:0,shiny:true}],team:['fixtureA'],
 adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}});
function compareExtended(){
 const check=(v,msg)=>{if(!v)throw Error(msg)},g=T.Game,s=g.S,m=g.getMon('fixtureA'),read=()=>PCG_NATIVE_NAVIGATION.evolutionSummary();
 const special=new Set([201,666,...T.FORMS.LIST.flatMap(f=>[f.id,f.base]),...T.POKEDEX.filter(d=>d.num).flatMap(d=>[d.id,d.num])]);
 const regions=T.STORY.REGIONS.filter(r=>r.dex),baseRules=Object.entries(T.EVOLUTIONS).filter(([id,rs])=>{
  const e=rs[0];return rs.length===1&&Object.keys(e).sort().join(',')==='level,to'&&!special.has(+id)&&!special.has(e.to)&&!T.CONFIG.FLIP_EVOLUTIONS[e.to]&&e.level>1&&e.level<=100&&regions.some(r=>e.to>=r.dex[0]&&e.to<=r.dex[1]);
 }).map(([id,rs])=>({id:+id,...rs[0],region:regions.find(r=>rs[0].to>=r.dex[0]&&rs[0].to<=r.dex[1])}));
 const normal=baseRules.filter(e=>!T.CONFIG.TIME_EVOLUTIONS[e.to]),timed=baseRules.filter(e=>T.CONFIG.TIME_EVOLUTIONS[e.to]);
 let cases=0,positives=0,capBlocked=0,dayCases=0,dayReady=0,dayTrain=0;const caps=new Set(),negative=[];
 const nativeTrain=e=>m.level<e.level&&g.capFor(m)>=e.level&&g.reached(e.to)&&g.evoBlocked(m,e.to)===false&&g.shinyDexIds(e.region).includes(e.to)&&!g.shinyGot(e.to);
 const snapshot=()=>JSON.stringify(s);
 const observe=e=>{const before=snapshot(),r=read();check(r?.partial===true&&snapshot()===before,'读取写入存档');return r.entries.find(x=>x.to===e.to);};
 // 多地区/馆主边界：选择原生上限以下、恰好和以上的真实进化规则。独立上限运算必须与真实 Game.capFor 完全一致才提示。
 const badgeSet=T.STORY.CHAPTERS.flatMap(c=>c.steps.filter(x=>x.champion).map(x=>x.badge)).filter(x=>typeof x==='string');
 for(const layout of [[0],[0,1],[2],[3],[4],[5],[0,1,2,3,4,5]])for(const unlocked of [0,1,12,25,50,80,101,102])for(const fullBadges of [false,true]){
  regions.forEach((r,i)=>r.open=layout.includes(i));s.adv.unlocked=unlocked;s.adv.badges=fullBadges?badgeSet:[];
  const cap=g.capFor(m);caps.add(cap);
  const grouped=[normal.filter(e=>e.region.open&&e.level<cap),normal.filter(e=>e.region.open&&e.level===cap),normal.filter(e=>e.region.open&&e.level>cap)];
  for(const rows of grouped)for(const e of rows.filter((_,i)=>i===0||i===rows.length-1)){
   m.id=e.id;m.level=Math.max(1,e.level-1);
   const oracle=nativeTrain(e),row=observe(e),ok=!!row;
   check(ok===oracle&&(!row||row.kind==='training'&&row.bonus===true&&!row.ready&&row.level===m.level&&row.required===e.level&&row.when===null),'原生培养差分 '+JSON.stringify({layout,unlocked,fullBadges,cap,e,oracle,row}));
   cases++;if(oracle)positives++;else if(cap<e.level)capBlocked++;
  }
 }
 check(positives>0&&capBlocked>0&&caps.size>1,'未覆盖培养上限');
 regions.forEach(r=>r.open=true);s.adv.badges=badgeSet;s.adv.unlocked=102;s.adv.chapter=0;
 for(const force of ['morning','day','night'])for(const e of timed)for(const level of [e.level-1,e.level]){
  T.DAYTIME.force(force);m.id=e.id;m.level=level;
  const ready=g.levelEvolution(m)?.to===e.to,train=T.DAYTIME.matches(T.CONFIG.TIME_EVOLUTIONS[e.to])&&nativeTrain(e),row=observe(e);
  check(!!row===(ready||train)&&(!row||row.ready===ready&&row.kind===(ready?'level':'training')),'原生时段差分 '+JSON.stringify({force,e,level,ready,train,row}));
  dayCases++;if(ready)dayReady++;if(train)dayTrain++;
 }
 T.DAYTIME.force(null);s.adv.unlocked=0;s.adv.chapter=0;
 for(const e of timed){
  m.id=e.id;m.level=e.level;const ready=g.levelEvolution(m)?.to===e.to,row=observe(e);
  check(!!row===ready,'原生章节强制白天差分 '+JSON.stringify({e,ready,row}));dayCases++;if(ready)dayReady++;
 }
 s.adv.unlocked=102;s.adv.chapter=0;
 for(const e of timed){m.id=e.id;m.level=e.level;check(!observe(e),'非强制自然时钟应待核实');}
 negative.push('natural-clock-unknown');
 const e=normal.find(x=>x.id===258);m.id=e.id;m.level=5;
 check(observe(e)?.kind==='training','水跃鱼去培养提示缺失');
 const row={...observe(e),scope:read().scope};check(PCG_NATIVE_NAVIGATION.openEvolution(row).ok===true,'实际 MAIN 培养详情打开失败');
 const calls=__evoClicks.length;m.level=6;check(PCG_NATIVE_NAVIGATION.openEvolution(row).ok===false&&__evoClicks.length===calls,'旧等级提示仍打开');negative.push('stale-level');
 s.dex[e.to]={shiny:true};check(!observe(e),'已有目标仍提示培养');delete s.dex[e.to];negative.push('already-dex');
 s.mons.push({id:e.to,uid:'other',level:20,shiny:true});check(!observe(e),'已有同目标仍提示培养');s.mons.pop();negative.push('already-owned');
 const old=T.STORY.levelCap,write=Reflect.set(T.STORY,'levelCap',()=>100);
 if(write){check(!observe(e),'原生 cap 方法替换后仍提示培养');Reflect.set(T.STORY,'levelCap',old);negative.push('cap-runtime-replaced');}
 else negative.push('cap-runtime-native-frozen');
 // 原生派生缓存仍保留旧上限时，实时原始章节变化必须拒绝培养，不影响已达等级的基础读取。
 regions.forEach((r,i)=>r.open=i===0);s.adv.unlocked=1;s.adv.badges=[];const kanto=normal.find(x=>x.id===1);m.id=kanto.id;m.level=5;
 check(observe(kanto)?.kind==='training','旧上限缓存反例缺正向样本');
 const chapter=T.STORY.nextGymOf('kanto',s.adv),ch=T.STORY.CHAPTERS[chapter],desc=Object.getOwnPropertyDescriptor(ch,'capMargin'),oldCap=g.capFor(m);
 if(Reflect.set(ch,'capMargin',80)){
  const cached=g.capFor(m);if(cached===oldCap){check(!observe(kanto),'实时章节与旧上限缓存不一致仍提示训练');negative.push('stale-native-cap-cache');}
  if(desc)Object.defineProperty(ch,'capMargin',desc);else delete ch.capMargin;
 }
 return {cases,positives,capBlocked,caps:[...caps].sort((a,b)=>a-b),dayCases,dayReady,dayTrain,timedRules:timed.length,negative,write:false};
}
function clockGuard(file,p){
 const lab=openHistoricalGame(file,fixture(),{fullModules:true,originalBusiness:true,officialEvolutionFreeze:true,modules:['native-execution-compat.js','native-prediction-contract.js','today-evolution-native.js']});
 return lab.runJSON(`(()=>{const g=T.Game,s=g.S,m=g.getMon('fixtureA'),scope=s.trainer.since+':'+s.trainer.id+'|all';
  for(const r of T.STORY.REGIONS)if(r.dex)r.open=true;m.id=674;m.level=40;let hits=0;
  globalThis.CustomEvent=class{constructor(type,opts){this.type=type;Object.assign(this,opts)}};
  T.DAYTIME.force('night');const forbidden=()=>{hits++;throw Error('插件不得读取自然时钟')};if(!Reflect.set(g,'now',forbidden)||g.now!==forbidden)throw Error('自然时钟探针未安装');
  Object.defineProperty(T.Clock,'sure',{configurable:true,get:()=>true});T.App.__historyFreeze();
  if(!PCG_NATIVE_EXECUTION_COMPAT.evolutionRuntime(T,${JSON.stringify(p)}))throw Error('实际源合同未绑定');
  const read=()=>PCG_TODAY_EVOLUTION_NATIVE.read(T,s,scope,'evolution-simple-v1',1798000000000);
  if(read()?.entries?.[0]?.to!==675)throw Error('已明确夜间没有进化提示');
  T.DAYTIME.force('day');if(read()?.count!==0)throw Error('白天误提示夜间进化');
  s.adv.unlocked=0;s.adv.chapter=0;T.DAYTIME.force(null);if(read()?.count!==0)throw Error('章节强制白天误提示夜间');
  s.adv.unlocked=1;if(read()?.count!==0||hits!==0)throw Error('自然时钟不是可安全读取的已核实时段');
  return {clockCalls:hits,forcedNightPositive:true,chapterDayNegative:true,naturalPending:true};})()`);
}
async function sourceMutations(raw,p){
 const replace=(from,to)=>{assert.equal(raw.split(from).length,2,from);return raw.replace(from,to)};
 const alteredDay=replace(p.day.index,p.day.index.replace('?1:','?2:')),d=await C.evolutionModules(alteredDay);
 assert.ok(d&&!d.day&&d.story,'时段变化不能影响已核实基础/培养源合同');
 const alteredCap=replace(p.story.levelCap,p.story.levelCap.replace('Math.min','Math.max')),c=await C.evolutionModules(alteredCap);
 assert.ok(c&&!c.story&&c.day,'上限规则变化不能影响已核实的普通/时段合同');
 return ['time-closure-change-only-disables-time','cap-closure-change-only-disables-training'];
}
(async()=>{
 const args=process.argv.slice(2),single=args[0]==='--single',modern=args[0]==='--modern',files=single||modern?args.slice(1):args;assert.equal(files.length,single?1:modern?2:5,'默认提供五原包；--modern 两份0.6.40；--single 单份旧版');
 for(const file of files){
  const bytes=fs.readFileSync(file),raw=bytes.toString('utf8'),p=await C.evolutionModules(raw);assert.ok(p?.story&&p?.day&&p?.growthGame,'额外原生闭包未验证');
  const lab=openHistoricalGame(file,fixture(),{fullModules:true,originalBusiness:true,officialEvolutionFreeze:true});
  lab.runJSON('(()=>{Object.defineProperty(T.Clock,"sure",{configurable:true,get:()=>true});T.STORY.REGIONS.find(r=>r.key==="hoenn").open=true;globalThis.__evoClicks=[];let screen="adventure";Object.defineProperty(T.App,"current",{configurable:true,get:()=>screen});T.App.show=k=>{__evoClicks.push(["show",k]);screen=k;};T.UI.monDetail=uid=>__evoClicks.push(["detail",uid]);T.App.__historyFreeze();return Object.isFrozen(T.CONFIG)})()');
  const bridge=attach(lab,bytes,{holdout:!modern,modules:['today-evolution-native.js'],probeExpression:'PCG_NATIVE_NAVIGATION.evolutionSummary()',ready:v=>v?.partial===true&&v.readyCount===1});
  const result=lab.runJSON('('+compareExtended.toString()+')()'),mutations=lab.sha.startsWith('ce02d6d06a')?await sourceMutations(raw,p):[],
    clock=lab.sha.startsWith('ce02d6d06a')?clockGuard(file,p):null;
  console.log(JSON.stringify({sha:lab.sha,bridge,...result,mutations,clock,grants:[],basis:modern?'0.6.40 原包、合成存档、MAIN 独立读取；非真实 Chrome，无写操作':'原版真实 Game、合成存档、正式 MAIN 留出专用版本；非真实 Chrome，未授权任何写操作'}));
 }
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
