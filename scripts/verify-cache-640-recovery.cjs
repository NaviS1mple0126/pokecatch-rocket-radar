'use strict';
// 两份真实原包，模拟浏览器缓存无响应和 Service Worker 缓存缺失；不联网，不调用真实账户。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-nursery.cjs');
const caps=['trade','roadQuiet','ownedRoster','xpRead','candy','candyUse','growth','eggOutcome','eggRead','nurseryGuest','nurseryExecute','egg','nature','naturePurchase','evolutionSimpleRead','evolution','roadRngRead','padding','paddingSpeed','legendDepart','berryRenew'];
const modules=['nursery-eta.js','native-nursery-guest.js','native-legend-depart.js','berry-native.js','native-padding-speed-proof-data.js','nature-planner.js','nature-forecast.js','nature-native.js','candy-planner.js','candy-native.js'];
for(const file of process.argv.slice(2)){
 const bytes=fs.readFileSync(file),rows=[];
 for(const cacheMode of ['hit','public-miss','public-worker-miss','public-stale','public-worker-stale','public-boot-stale']){
  const m=fixture();m.travel={to:['unova'],at:m.lastTick};m.adv.unlocked=100;m.adv.badges=['Maître Hoenn'];m.pension.pts=50000;m.tower={bp:200,eggs:[]};const lab=openHistoricalGame(file,m,{originalBusiness:true,fullModules:true,clockFixture:true,officialEvolutionFreeze:true,modules});
  const probeExpression=`(()=>{const f=globalThis.cacheVerifier||=PCG_GAME_COMPAT.bind(document.currentScript.src,T);for(const cap of ${JSON.stringify(caps)})f(cap,T);return f.snapshot()})()`;
  const transport=attach(lab,bytes,{holdout:false,cacheMode,modules,beforeProbeExpression:'(()=>{T.App.__historyFreeze();return Object.isFrozen(T.CONFIG)})()',probeExpression,ready:x=>x?.phase==='complete'});
  const snapshot=lab.runJSON(probeExpression),result=Object.fromEntries(snapshot.capabilities.filter(x=>caps.includes(x.capability)).map(x=>[x.capability,x.state]));
  const requests=lab.runJSON('publicSourceFetchCount');assert.equal(requests,cacheMode==='hit'?0:1);
  if(rows.length)assert.deepEqual(result,rows[0].result);
  for(const cap of ['eggOutcome','nurseryGuest','nurseryExecute','eggRead','nature','naturePurchase','evolutionSimpleRead','roadRngRead','padding','ownedRoster','xpRead','candy','candyUse'])assert.equal(result[cap],'verified',cap);
  if(['b24eef4629','5af94fde34','f69a4c4cb9'].includes(lab.sha.slice(0,10)))for(const cap of caps)assert.equal(result[cap],['egg','evolution'].includes(cap)?'paused':'verified',cap);
  rows.push({cacheMode,transport,requests,result});
 }
 console.log(JSON.stringify({file,rows}));
}
