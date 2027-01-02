// 原生只读祈愿合同、篡改方法及未知奖品回归。只在固定原包合成存档中测试。
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{fixture}=require('./verify-historical-road-runtime.cjs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach,settle}=require('./historical-bridge-harness.cjs');
const file=process.argv[2],raw=fs.readFileSync(file),s=fixture(),now=Date.parse('2027-01-01T07:00:00Z');
s.lastTick=now;s.adv.unlocked=100;s.adv.badges=['Maître'];
s.pension={pts:50000,tick:now,eggs:[],mons:[],prep:{wishes:7}};
s.mons.push({id:385,uid:'jirachi',level:100,rank:5,shiny:true,reg:'kanto',xp:0,caughtAt:now-1e7});
const lab=openHistoricalGame(file,s,{fullModules:true,originalBusiness:true,clockFixture:true,modules:['sandbox/nursery-support.js']});
const probe='PCG_NATIVE_NAVIGATION.nurseryStatus({summary:true,supportQuery:true})?.nurseryRuleBuild??null';
attach(lab,raw,{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','cloud-account-epoch.js'],probeExpression:probe,ready:x=>x===lab.sha});
const result=lab.runJSON(`(()=>{
 const g=T.Game,original=g.wishGifts,src=JSON.stringify(g.S);
 if(typeof original!=='function')throw Error('祈愿奖池入口缺失');
 // 替换同名函数验证：原生接口读取失配，摘要与显式查询均不能保留已核实结果。
 g.wishGifts=function changedWish(){return [{key:'not-supported',w:1,n:1}]};
 if(g.wishGifts===original)throw Error('测试无法替换原生函数');
 const retired=PCG_NATIVE_NAVIGATION.nurseryStatus({summary:true})?.nurseryRuleBuild;
 const demanded=PCG_NATIVE_NAVIGATION.nurseryStatus({summary:true,supportQuery:true})?.nurseryRuleBuild;
 let blocked=false;try{nurserySupportPreview(T,{uid:'jirachi',horizon:100})}catch{blocked=true}
 if(!blocked||retired||demanded||JSON.stringify(g.S)!==src)throw Error('未知奖励或方法替换错误保留旧预测');
 g.wishGifts=function invalidGeode(){return [{key:'geode',t:5,w:1,n:1}]};
 let geodeBlocked=false;try{nurserySupportPreview(T,{uid:'jirachi',horizon:100})}catch{geodeBlocked=true}
 if(!geodeBlocked||JSON.stringify(g.S)!==src)throw Error('未知晶洞等级不能显示合法预测');
 g.wishGifts=original;
 return {blocked,geodeBlocked,disconnected:true,unchanged:true};
 })()`);
const resumed=settle(lab,raw,{holdout:false,probeExpression:probe,ready:x=>x===lab.sha});
assert.equal(result.blocked,true);console.log({sha:lab.sha,result,resumed});
