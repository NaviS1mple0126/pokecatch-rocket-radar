// 已登记真实历史 Game / 生产糖果交易入口。本地内存保存故障注入，无真实账号/网络。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs');
function fixture(){return {trainer:{id:42,since:1700000000,name:'synthetic-candy-receipt'},lastTick:1798000000000,money:100000,items:{'rare-candy':4},dex:{},seen:{},buffs:{},stats:{},pension:{mons:[],eggs:[]},mons:[{id:258,uid:'fixtureA',level:20,xp:3,rank:0,shiny:true}],team:['fixtureA'],
 adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}}}
function probe(){
 const check=(v,m)=>{if(!v)throw Error(m)},prior=memoryStorage,key=T.CONFIG.SAVE_KEY;
 let watch=false,attempts=0,successful=0,failAfter=Infinity,rt;
 memoryStorage=data=>{const store=prior(data);if(data.has(key)){const native=store.setItem;
  store.setItem=(k,v)=>{if(watch&&k===key){attempts++;if(successful>=failAfter)throw Error('synthetic quota');successful++;rt.clock.raidTime++;}return native(k,v)}}return store};
 try{rt=boot(PCG_OFFLINE_COMPAT.sourceWithoutStartup(raw),save);rt.restore(save)}finally{memoryStorage=prior}
 const g=T.Game,P=PCG_CANDY_PLANNER,uid='fixtureA',scope='fixture',capture=()=>({save:g.S,adv:g.S.adv}),addr='https://pokecatch-online.netlify.app/bundle/app.'+build+'.js';
 const O=URL;globalThis.URL=class extends O{constructor(v){super(v);if(v===addr)this.pathname='/bundle/app.'+build+'.js'}};globalThis.location={origin:'https://pokecatch-online.netlify.app'};
 globalThis.document={hidden:false,querySelectorAll:()=>[],querySelector:()=>null};
 const resolve=PCG_GAME_COMPAT.bind(addr,T),cap=k=>resolve(k,T,true);
 check(cap('candyUse')===build,'真实已登记执行资格不符');
 let advanceNow=true;const api=PCG_CANDY_NATIVE.create({getNamespace:()=>T,getBuild:()=>cap('candy'),getUseBuild:()=>cap('candyUse'),getGrowthBuild:()=>cap('growth'),context:capture,scopeOf:()=>scope,sourceReady:()=>true,idleReason:()=>null,now:()=>advanceNow?++rt.clock.raidTime:rt.clock.raidTime});
 const local=()=>({level:g.getMon(uid).level,stock:g.itemCount('rare-candy'),saveFailed:g.saveFailed,savedAt:g.savedAt});
 const read=()=>api.status({scope,uid},capture()),req=(n,x)=>({arm:n,action:n,deadline:rt.clock.raidTime+400,...x});
 let seq=0;const results={};
 for(const [scenario,threshold] of [['success',Infinity],['firstFailure',0],['prefixFailure',1],['held',Infinity]]){
  watch=false;rt.restore(save);g.save();rt.clock.raidTime=Math.max(rt.clock.raidTime,g.savedAt)+3;
  check(!g.saveFailed,'夹具预先保存失败');const snap=read(),options={target:22,reserve:Object.fromEntries(P.ITEMS.map(k=>[k,0])),policy:'saveRare'},use=P.plan(snap,options)?.use;
  check(use['rare-candy']===2,'真实报价非两颗糖');const arm=api.arm(req(++seq,{config:{scope,uid,snapshot:snap,options,use}}),capture());check(arm.ok,'真实授权未创建 '+JSON.stringify(arm)+' '+JSON.stringify(snap?.reason));
  if(scenario==='held')g.holdSave(true);
  const before=local();attempts=successful=0;failAfter=threshold;watch=true;
  const intent={scope,uid,before:snap,key:'rare-candy',count:2};
  const answer=api.act(req(++seq,{grant:arm.grant,intent}),capture()),live=local();
  const replay=api.act(req(++seq,{grant:arm.grant,intent}),capture());
  watch=false;if(scenario==='held')g.holdSave(false);
  g.load();const saved=local();
  results[scenario]={before,live,saved,attempts,successful,answer:{called:answer.called,ok:answer.ok,unknown:answer.unknown??false,verifiedCount:answer.verifiedCount??0,reason:answer.reason},replayCalled:replay.called};
 }
 check(results.success.answer.ok&&results.success.answer.verifiedCount===2&&results.success.saved.level===22,'正常本地入账');
 check(!results.firstFailure.answer.ok&&results.firstFailure.answer.unknown&&results.firstFailure.answer.verifiedCount===0&&results.firstFailure.live.level===21&&results.firstFailure.saved.level===20&&results.firstFailure.saved.stock===4,'首颗失败不应继续消费或确认');
 check(!results.prefixFailure.answer.ok&&results.prefixFailure.answer.unknown&&results.prefixFailure.answer.verifiedCount===1&&results.prefixFailure.saved.level===21&&results.prefixFailure.saved.stock===3,'失败前缀未保留');
 check(!results.held.answer.ok&&results.held.answer.unknown&&results.held.answer.verifiedCount===0&&results.held.attempts===0&&results.held.saved.level===20,'第三方持有保存不应确认');
 check(Object.values(results).every(r=>!r.replayCalled),'失败或完成旧意图重放');
 // 真实成功与旧 savedAt 同毫秒没有调用；随着原生时钟推进，新动作可以正常完成。
 watch=false;rt.restore(save);g.save();advanceNow=false;rt.clock.raidTime=g.savedAt;
 const s=read(),o={target:22,reserve:Object.fromEntries(P.ITEMS.map(k=>[k,0])),policy:'saveRare'},u=P.plan(s,o).use;
 const grant=api.arm(req(++seq,{config:{scope,uid,snapshot:s,options:o,use:u}}),capture());check(grant.ok,'同毫秒授权未创建');
 const t={scope,uid,before:s,key:'rare-candy',count:2};attempts=successful=0;failAfter=Infinity;watch=true;
 const initialWait=api.act(req(++seq,{grant:grant.grant,intent:t}),capture());check(initialWait.called===false&&initialWait.retryable===true&&!attempts,'相同戳先等待');
 rt.clock.raidTime+=1;const first=api.act(req(++seq,{grant:grant.grant,intent:t}),capture());check(first.ok&&first.verifiedCount===1&&first.yielded&&successful===1,'真实成功一颗后同毫秒应让出');
 const secondIntent={scope,uid,before:first.after,key:'rare-candy',count:1},again=api.act(req(++seq,{grant:grant.grant,intent:secondIntent}),capture());check(!again.called&&again.retryable===true&&successful===1,'同毫秒旧戳须拒绝第二次');
 rt.clock.raidTime+=1;const final=api.act(req(++seq,{grant:grant.grant,intent:secondIntent}),capture());check(final.ok&&final.finished&&final.verifiedCount===1&&successful===2,'时钟推进后剩余授权仍可执行');
 watch=false;g.load();check(g.getMon(uid).level===22&&g.itemCount('rare-candy')===2,'同毫秒等待后重载核账');
 results.sameMillisecond={retryable:initialWait.retryable,firstPrefix:first.verifiedCount,secondWait:again.retryable,completed:final.finished,saved:local()};
 return {build,results,basis:'真实已登记 Game 与生产糖果 bridge 后端；合成存档存储写入失败。非整配方；只核实本地入账'};
}
function run(file){const lab=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,modules:['nature-forecast.js','nature-native.js','native-execution-compat.js','native-capabilities.js','nursery-target-prediction.js','candy-planner.js','candy-native.js']});console.log(JSON.stringify({sha:lab.sha,...lab.runJSON('('+probe.toString()+')()')}));}
if(require.main===module){for(const p of process.argv.slice(2))run(p)}
