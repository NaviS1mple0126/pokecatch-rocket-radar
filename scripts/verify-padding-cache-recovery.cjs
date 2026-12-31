'use strict';
// 两版真实游戏原包，缓存迟到后在同一页面自动复核。仅隔离测试存档，不连接真实账户。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach,settle}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-nursery.cjs');
const probeExpression='(()=>{const n=PCG_NATIVE_NAVIGATION,v=n.read(true);return {phase:n.compatStatus()?.phase,verified:v?.adv.paddingRuleVerified,rate:v?.adv.roadRate?.base}})()';
function beforeCache(){
 const N=PCG_NATIVE_NAVIGATION,G=T.Game;
 T.Adventure.setChapter(1);
 try{T.App.show("team")}catch(e){if(!(e instanceof TypeError)||!String(e).includes("null"))throw e;}
 if(T.App.current!=="team")throw Error("原生队伍页没有打开");
 const before=JSON.stringify(G.S),k=G.S.wildN,attempt=N.commit(1,()=>true,()=>true,'opening');
 if(attempt.clicked||JSON.stringify(G.S)!==before)throw Error('缓存缺失时垫步不应提交');
 const caps=N.compatStatus().capabilities,lookup=k=>caps.find(c=>c.capability===k)?.state;
 return {k,chapter:G.S.adv.chapter,missing:!N.read(true).adv.paddingRuleVerified,attempt:attempt.reason,speed:lookup('paddingSpeed')};
}
function afterCache(k){
 const N=PCG_NATIVE_NAVIGATION,G=T.Game;
 if(G.S.wildN!==k||!N.read(true).adv.paddingRuleVerified)throw Error('自动复查前后目标变化或垫步规则未恢复');
 const page=T.App.current,fix=N.commit(1,x=>x.wildN===k,x=>x.wildN===k,'opening');
 const disk=runtime.savedCopy();
 if(!fix.ok||G.S.wildN!==k||disk.wildN!==k||disk.adv.chapter!==1||disk.adv.node!==0||T.App.current!==page)throw Error('真实垫步回执不符 '+JSON.stringify({fix,k,diskK:disk.wildN,chapter:disk.adv.chapter,node:disk.adv.node,page,after:T.App.current,live:G.S.wildN}));
 return {k,chapter:disk.adv.chapter,node:disk.adv.node,page,confirmed:fix.ok,phase:N.compatStatus().phase};
}
for(const file of process.argv.slice(2))for(const cacheMode of ['miss','worker-miss']){
 const f=fixture(),raw=fs.readFileSync(file),lab=openHistoricalGame(file,f,{fullModules:true,originalBusiness:true,clockFixture:true});
 const transport=attach(lab,raw,{holdout:false,cacheMode,modules:['encounter-data.js','save-store.js','road-shiny.js','berries.js','map-actions.js','native-padding-speed-proof-data.js'],probeExpression,ready:r=>r?.phase==='cache'});
 const before=lab.runJSON('('+beforeCache.toString()+')()');assert.equal(before.missing,true);
 // 缺缓存时速度证据只核对实际函数摘要。替换函数或未知构建必须拒绝，不能授予垫步提交。
 lab.runJSON('(()=>{const P=PCG_NATIVE_PADDING_CONTRACT;P.cachedSpeedFallback(T,'+JSON.stringify(lab.sha.slice(0,10))+').then(async proof=>{const valid=!!P.speedRuntime(T,proof);const old=T.Perf.set;T.Perf.set=()=>{};const changed=!!P.speedRuntime(T,proof);T.Perf.set=old;const unknown=!!(await P.cachedSpeedFallback(T,"0123456789"));globalThis.cacheSpeedChecked={valid,changed,unknown};});return true})()');
 settle(lab,raw,{probeExpression:'globalThis.cacheSpeedChecked||null',ready:r=>!!r});
 const speedProof=lab.runJSON('cacheSpeedChecked');assert.deepEqual(speedProof,{valid:true,changed:false,unknown:false});
 // 只推进核验器退避时间；原始存档与实际原生战斗逻辑不变。
 lab.runJSON('(()=>{restoreHistoricalCache();const time=Date.now();Date.now=()=>time+6000;return true})()');
 const restored=settle(lab,raw,{probeExpression,ready:r=>r?.verified===true});
 const after=lab.runJSON('('+afterCache.toString()+')('+before.k+')');
 console.log(JSON.stringify({build:lab.sha,cacheMode,transport,restored,before,speedProof,after}));
}
