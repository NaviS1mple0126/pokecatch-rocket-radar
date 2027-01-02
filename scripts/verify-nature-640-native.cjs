// 新版已有库存彩虹和普通口味方块、真实原生持久回执；不授予商店购买。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-nursery.cjs'),{localScenario}=require('./verify-history-nature-local.cjs');
const file=process.argv[2],cacheMode=process.argv[3]||'hit',f=fixture();f.travel={to:['unova'],at:f.lastTick};f.adv.unlocked=67;f.mons[1].td=0;f.mons[1].taste=null;f.items['mystery-candy']=2;
for(const x of ['spicy','dry','sour','sweet','bitter'])f.items['taste-'+x]=40;f.tower={bp:200,eggs:[]};
const lab=openHistoricalGame(file,f,{fullModules:true,originalBusiness:true,clockFixture:true,modules:['nature-planner.js','nature-forecast.js','nature-native.js']});
assert.equal(lab.runJSON('(()=>{T.Game.save();try{T.App.show("adventure")}catch{}return T.Game.tastesOpen()})()'),true);
const bridge=attach(lab,fs.readFileSync(file),{holdout:false,cacheMode,modules:['cloud-account-epoch.js'],probeExpression:"PCG_NATIVE_NAVIGATION.natureStatus({uid:'bulb',horizon:10})",ready:r=>r?.safe===true&&r.mon?.eligible===true});
console.log(JSON.stringify({sha:lab.sha,cacheMode,sourceRequests:lab.runJSON('publicSourceFetchCount'),bridge,result:lab.runJSON('('+localScenario.toString()+')(false)')}));
console.log(JSON.stringify({sha:lab.sha,faults:lab.runJSON('('+localScenario.toString()+')(true)')}));
