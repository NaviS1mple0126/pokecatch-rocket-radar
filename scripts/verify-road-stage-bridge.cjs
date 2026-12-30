'use strict';
// 已变更构建与计算律突变，经过实际本机缓存核验和 MAIN→隔离世界通道；测试命名空间不做游戏操作。
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {createHash,webcrypto}=require('node:crypto'),{harness}=require('../tests/native-navigation-harness.cjs');
async function run(body,weights,expected,replaced=false){
 const sha=createHash('sha256').update(body).digest('hex'),build=sha.slice(0,10);let reads=0;
 const h=harness({build,beforeCapture:n=>{
  const url=n.document.currentScript.src;
  Object.assign(n,{crypto:webcrypto,TextEncoder,TextDecoder,fetch:async(req,o)=>{
   assert.equal(req,url);assert.equal(o.cache,'only-if-cached');reads++;
   return {status:200,ok:true,url,body:new Blob([body]).stream()};
  }});vm.runInContext(fs.readFileSync(require.resolve('../native-prediction-contract.js'),'utf8'),n);
  vm.runInContext(fs.readFileSync(require.resolve('../nursery-target-prediction.js'),'utf8'),n);
 }});
 const P=require('../native-prediction-contract.js'),p=P.stageSource(body,true)||P.stageSource(source,true);
 h.namespace.CONFIG={STAGE_ODDS:weights};h.namespace.Adventure=vm.runInNewContext('(()=>{const '+p.step+'='+p.stepBody+','+p.tick+'='+p.tickBody+';return {step:'+p.step+',tick:'+p.tick+'}})()');
 if(replaced)h.namespace.Adventure.step=()=>false;
 let snap=h.bridge.read(true);assert.equal(snap.adv.stageOdds,weights[0]===70&&!replaced?'baseline':null);
 for(let i=0;i<1500&&(expected?!Array.isArray(snap.adv.stageOdds):snap.adv.stageOdds!==null||i<20);i++){await new Promise(r=>setTimeout(r,8));snap=h.bridge.read(true);}
 assert.deepEqual(snap.adv.stageOdds&&Array.from(snap.adv.stageOdds),expected);assert.ok(reads===1);assert.equal(h.calls.length,0);
 if(expected){const fresh=[60,35,5];h.namespace.CONFIG.STAGE_ODDS=fresh;assert.deepEqual(Array.from(h.bridge.read(true).adv.stageOdds),fresh);h.namespace.Adventure.step=()=>false;assert.equal(h.bridge.read(true).adv.stageOdds,null);}
 console.log(JSON.stringify({sha,build,expected,replacedBeforeFirstRead:replaced,cacheReads:reads,nativeActionCalls:h.calls.length}));
}
const source=fs.readFileSync(path.join(process.argv[2],'app.ce02d6d06a.js'),'utf8');
(async()=>{await run(source,[70,25,5],[70,25,5]);await run(source.replace('STAGE_ODDS:[70,25,5]','STAGE_ODDS:[15,80,5]'),[15,80,5],[15,80,5]);await run(source.replace('.STAGE_ODDS.slice(0,','.STAGE_ODDS.slice(1,'),[70,25,5],null);await run(source,[70,25,5],null,true);})().catch(e=>{console.error(e);process.exitCode=1;});
