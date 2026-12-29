// 实际原生自然昼夜：固定历史原包、真实 Clock 校时业务、合成 HEAD/时间/内存存档；不联网、不替换 Clock/Game/DAYTIME。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');require('../native-evolution-proof-data.js');
const C=require('../native-execution-compat.js'),{openHistoricalGame}=require('./historical-game-harness.cjs');
const fixture=()=>({trainer:{id:42,since:1700000000,name:'synthetic-clock-evolution'},lastTick:new Date(2026,11,29,7,0,0).getTime(),wildN:100,money:10000,items:{},dex:{},seen:{},buffs:{},stats:{},
 pension:{mons:[],eggs:[]},mons:[{id:674,uid:'night-mon',level:32,xp:0,rank:0,shiny:true,reg:'kalos'},{id:696,uid:'day-mon',level:39,xp:0,rank:0,shiny:true,reg:'kalos'}],team:[],road:[],adv:{unlocked:102,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:true,loops:[],runs:0,kept:{},layout:6}});
const modules=['native-execution-compat.js','native-prediction-contract.js','today-evolution-native.js'];
function normal(p){
 const check=(v,why)=>{if(!v)throw Error(why)},g=T.Game,s=g.S,scope=s.trainer.since+':'+s.trainer.id+'|all';
 T.App.__historyFreeze();for(const r of T.STORY.REGIONS)if(r.dex)r.open=true;check(PCG_NATIVE_EXECUTION_COMPAT.evolutionRuntime(T,p)&&T.Clock.sure===true&&T.Adventure.simulating===false,'真实原生校时与运行接口');
 const read=()=>PCG_TODAY_EVOLUTION_NATIVE.read(T,s,scope,'evolution-simple-v1',1798000000000),count=()=>({heads:runtime.clock.clockHeads||0,clockWrites:runtime.clock.clockWrites||0,saveWrites:runtime.clock.saveWrites||0}),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const change=(at)=>{const delta=at-runtime.clock.raidTime;check(delta>=0,'合成正常时间不能倒退');runtime.clock.raidTime+=delta;runtime.clock.time+=delta;},date=(h,m=0,sec=0,ms=0,d=29)=>new Date(2026,11,d,h,m,sec,ms).getTime();
 const actual=()=>[g.levelEvolution(g.getMon('night-mon'))?.to??null,g.levelEvolution(g.getMon('day-mon'))?.to??null].filter(x=>x!=null).sort((a,b)=>a-b);
 const hint=()=>{const b=JSON.stringify(s),c=count(),r=read();check(r?.partial===true&&JSON.stringify(s)===b&&eq(count(),c),'普通自然昼夜读取改变存档或触发新校时 '+JSON.stringify({before:c,after:count(),r}));return r.entries.filter(x=>x.ready).map(x=>x.to).sort((a,b)=>a-b);};
 const normal=[];for(const [h,m,ss,ms,d] of [[7,59,59,999],[8],[9,59,59,999],[10],[12],[19,59,59,999],[20],[23,59,59,999],[0,0,0,0,30],[8,0,0,0,30]]){
  change(date(h,m,ss,ms,d));const result=hint(),expected=actual();check(expected.length===1&&eq(result,expected),'真实自然时段差分 '+JSON.stringify({h,m,ss,ms,d,result,expected,phase:T.DAYTIME.phase().key,time:g.now(),steady:T.Clock.steady()}));
  normal.push({h,m:m??0,ss:ss??0,ms:ms??0,d:d??29,phase:T.DAYTIME.phase().key,actual:expected,hint:result});
 }
 // 真实 Game.setClock 私有 slot 只用于独立负例，插件从不调用；200 ms同相位允许，251 ms或跨相位拒绝。
 change(date(12,0,0,0,30));g.setClock(runtime.clock.raidTime+200);const near=hint();check(eq(near,actual())&&near.length===1,'250ms阈值误伤正常同相位');
 g.setClock(runtime.clock.raidTime+251);check(hint().length===0,'超阈值临时原生时间误提示');g.setClock(runtime.clock.raidTime-12*3600000);check(hint().length===0,'明显旧临时时间误提示');g.setClock(null);
 change(date(19,59,59,950,30));g.setClock(runtime.clock.raidTime+100);check(T.DAYTIME.phase().key==='night'&&hint().length===0,'同次有效时钟跨边界仍误提示');g.setClock(null);
 check(hint().length===1&&eq(hint(),actual()),'实际恢复原生时间未恢复提示');
 // 对应真实原生 30s 以上墙钟变化：普通读触发游戏自身必要校时，但该次时段结果必须拒绝。
 const driftBefore=count();runtime.clock.raidTime+=40000;const saved=JSON.stringify(s),drift=read(),driftAfter=count();check(drift?.entries?.length===0&&JSON.stringify(s)===saved&&driftAfter.heads===driftBefore.heads+1&&driftAfter.saveWrites===driftBefore.saveWrites,'真实时钟漂移未隔离或游戏存档被写 '+JSON.stringify({drift,driftBefore,driftAfter}));
 const whilePending=read();check(T.Clock.ready()===T.Clock.ready()&&whilePending?.entries?.length===0&&count().heads===driftAfter.heads,'真实校时已在途时仍查询或展示自然昼夜');
 return {normal,normalNoExtraHeadOrWrites:true,pendingCalibrationRejected:true,nearTemporaryMs:200,overTemporaryMs:251,staleTemporaryRejected:true,crossBoundaryRejected:true,driftRejected:true,driftNativeHeadDelta:1,clockStats:count(),grants:[]};
}
function boot(file,nativeClock=true){return openHistoricalGame(file,fixture(),{fullModules:true,originalBusiness:true,officialEvolutionFreeze:true,clockFixture:true,nativeClock,modules});}
(async()=>{
 const args=process.argv.slice(2),componentOnly=args[0]==='--component-holdout',files=componentOnly?args.slice(1):args;assert(files.length>=1);
 if(componentOnly){
  const expected=['60316f0bbbfb54a4055c3838bc220d561f2c3987e4f12ed3c17f07c5f5166fc9','cd5ebdd3b78b6384e06f3e8f38a896509d54ea5cdfa9539d42524a17f7c6ebba'];assert.equal(files.length,2);
  for(const [i,file] of files.entries()){const bytes=fs.readFileSync(file),sha=crypto.createHash('sha256').update(bytes).digest('hex');assert.equal(sha,expected[i]);const raw=bytes.toString('utf8'),f=C.evolutionFragments(raw),profile=global.PCG_NATIVE_EVOLUTION_DATA.clock[0],canonical=f?.clock&&await C.evolutionLexical(f.clock.text,profile,{yielding:false});
   const equal=!!canonical&&crypto.createHash('sha256').update(canonical).digest('hex')===profile.digest,whole=!!await C.evolutionModules(raw,{yielding:false});assert(equal&&!whole,'独立Clock组件与完整原生约束不能混淆');console.log(JSON.stringify({sha,clockComponentMatched:equal,wholeEvolutionMatched:whole,grants:[],basis:'两个旧历史原包未参与Clock训练；仅组件源码比对，不执行、不授权整版'}));}
  return;
 }
 for(const file of files){const raw=fs.readFileSync(file,'utf8'),p=await C.evolutionModules(raw,{yielding:false});assert.ok(p?.clock&&p.timeGame&&p.day?.indexAt,'真实 Clock/时段组件未核实');
  const lab=boot(file),normalResult=lab.runJSON('('+normal.toString()+')('+JSON.stringify(p)+')');
  const settled=lab.runJSON(`(()=>{const s=T.Game.S,scope=s.trainer.since+':'+s.trainer.id+'|all',heads=runtime.clock.clockHeads,writes=runtime.clock.clockWrites||0,view=PCG_TODAY_EVOLUTION_NATIVE.read(T,s,scope,'evolution-simple-v1',1798000000000);return {sure:T.Clock.sure,heads,writes,after:runtime.clock.clockHeads,afterWrites:runtime.clock.clockWrites||0,count:view?.count}})()`);
  assert.equal(settled.sure,true);assert.equal(settled.heads,settled.after);assert.equal(settled.writes,settled.afterWrites);assert.equal(settled.count,1);
  const offline=boot(file,'offline').runJSON(`(()=>{T.App.__historyFreeze();const s=T.Game.S,scope=s.trainer.since+':'+s.trainer.id+'|all';for(const r of T.STORY.REGIONS)if(r.dex)r.open=true;if(!PCG_NATIVE_EXECUTION_COMPAT.evolutionRuntime(T,${JSON.stringify(p)}))throw Error('实际未校时源合同');const heads=runtime.clock.clockHeads,b=JSON.stringify(s),v=PCG_TODAY_EVOLUTION_NATIVE.read(T,s,scope,'evolution-simple-v1',1798000000000);return {sure:T.Clock.sure,headDelta:(runtime.clock.clockHeads||0)-heads,result:v,unchanged:JSON.stringify(s)===b}})()`);
  assert.deepEqual(offline,{sure:false,headDelta:0,result:null,unchanged:true});
  const mutations=[];if(lab.sha.startsWith('ce02d6d06a')){
   const changed=raw.replace(p.clock.now,p.clock.now.replace('Math.abs','Math.floor'));assert.notEqual(changed,raw);const x=await C.evolutionModules(changed,{yielding:false});assert.ok(x?.day&&x.story&&!x.clock);mutations.push('clock-only-change-disables-natural');
  }
  console.log(JSON.stringify({sha:lab.sha,...normalResult,settled,offline,mutations,basis:'真实原生 Clock/Game/DAYTIME、合成服务日期校时和同一虚拟墙钟/steady；不使用本地设备时间估算，不调用真实网络或修改游戏时钟/存档'}));
 }
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
