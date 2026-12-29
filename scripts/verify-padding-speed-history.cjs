// 五份完整真实原包：只在隔离 VM 执行原生 Game/Perf 和生产速度控制器。
// App.show 的真实 DOM、自然异步战斗循环与实际速度由 Chrome 单独验收，不能用此结果代替。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
require('../native-padding-speed-proof-data.js');require('../native-execution-compat.js');const P=require('../native-padding-contract.js');
const {openHistoricalGame}=require('./historical-game-harness.cjs');
const seed=()=>({trainer:{id:42,since:1700000000,name:'speed-fixture'},lastTick:1798000000000,wildN:100,money:10000,items:{},dex:{},stats:{},
 mons:[{id:10,uid:'starter',level:60,xp:0,rank:0,shiny:false}],team:['starter'],road:['starter'],pension:{mons:[],eggs:[]},
 adv:{chapter:0,node:0,unlocked:3,nodes:[],gifts:{starter:true},badges:[],speed:4,paused:false,loops:[],runs:0,kept:{},layout:6}});
function runNative(proof){
 const check=(x,m)=>{if(!x)throw Error(m)},g=T.Game,s=g.S,scope=s.trainer.since+':'+s.trainer.id+'|all';
 // 仅测试环境补足惯用 DOM Event 和 controller watchdog；原版 Perf setter 以及原版 Game 不被替换。
 globalThis.Event=class{constructor(type){this.type=type}};globalThis.setTimeout=()=>1;globalThis.clearTimeout=()=>{};
 T.App.__historyFreeze();check(PCG_NATIVE_PADDING_CONTRACT.speedRuntime(T,proof)&&PCG_NATIVE_PADDING_CONTRACT.speedManual(T),'实际运行源/原生手动Options绑定不匹配');
 check(T.Adventure.setChapter(1)===true,'合成普通章节未建立');
 const a=s.adv;a.node=a.nodes.findIndex(x=>x.type==='wild'&&!x.phenom&&!x.event&&!x.megaRaid&&!x.static&&!x.roam);a.battle=null;a.pending=null;a.paused=false;
 const exact=JSON.stringify(s),before=Object.fromEntries(T.Perf.ANIM.map(k=>[k,T.Perf.get(k)])),clock={t:0};
 const core=PCG_PADDING_SPEED_NATIVE.create({getNamespace:()=>T,context:()=>({save:s,adv:a}),scopeOf:()=>scope,verify:()=>!!PCG_NATIVE_PADDING_CONTRACT.speedRuntime(T,proof),
  sourceReady:()=>T.Clock.sure===true&&T.TabLock.lost===false,authorized:()=>true,hasModal:()=>false,canShow:()=>true,clock:()=>1798000000000+clock.t,mono:()=>clock.t,
  document:{hidden:false,hasFocus:()=>true},listen:false});
 const send=(command,extra={})=>core.handle({command:'paddingSpeed'+command,scope,K:500,base:s.wildN,chapter:a.chapter,runs:a.runs,margin:60,allow:true,token:'fixture-native-123',...extra},{save:s,adv:a});
 clock.t=5001;const p=send('Prepare');check(p.prepared===true,'实际原生准备失败 '+JSON.stringify({p,scope,save:{wildN:s.wildN,link:s.link,speed:a.speed,chapter:a.chapter,runs:a.runs,node:a.node,paused:a.paused,event:a.event,zone:a.zone,league:a.league,tower:a.tower,reward:a.reward,details:a.nodes[a.node]},page:T.App.current,max:Math.max(...T.CONFIG.SPEEDS),lost:T.TabLock.lost,mine:T.TabLock.mine(),sure:T.Clock.sure,sandbox:g.inSandbox(),saveFailed:g.saveFailed}));
 const started=send('Begin',{before:p.before});check(started.active===true,'实际原生偏好写未确认 '+JSON.stringify(started));
 const actual=Object.fromEntries(T.Perf.ANIM.map(k=>[k,T.Perf.get(k)]));check(['atk','capture','evo','intro','reward','alive','banner'].every(k=>actual[k]===false),'临时动画未关闭');
 check(['weather','glint','bg'].every(k=>actual[k]===before[k])&&JSON.stringify(s)===exact,'动画之外原生存档或设置变化');
 check(send('Stop').done===true&&T.Perf.ANIM.every(k=>T.Perf.get(k)===before[k])&&JSON.stringify(s)===exact,'实际原生偏好未原样恢复');
 // 实际 App.show 在惰性DOM中可能失败；只能证明异常停止/恢复，不能声称浏览器已切页。
 clock.t+=5001;const p2=send('Prepare'),second=send('Begin',{before:p2.before});check(second.active===true,'第二次偏好准备失败');
 const k=s.wildN,ch=a.chapter,runs=a.runs,page=T.App.current,pulse=send('Pulse');
 check(s.wildN===k&&a.chapter===ch&&a.runs===runs,'实际 App.show 改变原目标依据');
 const stopped=send('Stop');check(stopped.done===true&&T.Perf.ANIM.every(k=>T.Perf.get(k)===before[k]),'实际 App.show 回执后偏好未恢复');
 return {settingsActual:true,manualSourceActual:true,saveIntactDuringPerf:true,prefsRestored:true,untouched:['weather','glint','bg'],nativePageBefore:page,nativePageAfter:T.App.current,nativePageReply:pulse.reason,
  originalK:k,afterK:s.wildN,originalChapter:ch,afterChapter:a.chapter,forcedClock:false,unsafeWrites:0,
  dom:'惰性DOM环境；若原生切页异常，不重试并恢复偏好；不是真实Chrome速度证据'};
}
(async()=>{
 const files=process.argv.slice(2);assert.equal(files.length,5);
 for(const file of files){
  const raw=fs.readFileSync(file,'utf8'),proof=await P.speed(raw);assert.ok(proof,'未核实原生速度学习独立合同');
  const lab=openHistoricalGame(file,seed(),{fullModules:true,originalBusiness:true,clockFixture:true,officialEvolutionFreeze:true,
   modules:['native-padding-speed-proof-data.js','native-execution-compat.js','native-padding-contract.js','padding-speed-native.js']});
  lab.startAsync('T.Clock.ready().then(()=>T.Clock.sure)');assert.equal(lab.finishAsync(),true);
  const result=lab.runJSON('('+runNative.toString()+')('+JSON.stringify(proof)+')');
  let mutations=[];
  if(lab.sha.startsWith('ce02d6d06a')){
   const ema=raw.match(/([\w$]+)\+=\(([\w$]+)\*([\w$]+)\(\)-\1\)\*\.1(?=\)\}else)/g);assert.equal(ema?.length,1);
   assert.equal(await P.speed(raw.replace(ema[0],ema[0].replace('*.1','*.2'))),null);mutations.push('native-EMA-change');
   assert.equal(raw.split(proof.perf.set).length,2);assert.equal(await P.speed(raw.replace(proof.perf.set,proof.perf.set.replace('dispatchEvent(new Event("perf"))','dispatchEvent(new Event("other"))'))),null);mutations.push('native-Perf-closure-change');
  }
  console.log(JSON.stringify({sha:lab.sha,staticProof:true,mutations,...result,writeScope:'仅实际原生动画偏好，恢复后相同；没有发布或真实游戏操作'}));
 }
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
