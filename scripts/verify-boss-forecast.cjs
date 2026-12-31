'use strict';
// 已审查的两版实际游戏原包，校验完整3000个固定K及独立目标赔率。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const file=process.argv[2],engine=fs.readFileSync('sandbox/raidlab-engine.js','utf8'),day='2026-12-31';
const m=fixture();m.lastTick=Date.parse(day+'T02:00:00Z');m.bossN=63;m.adv.unlocked=100;m.adv.badges=['Maître'];m.raids={pity:{kanto:{n:149,whole:true,date:day}},done:{}};m.items['master-ball']=1;m.dex={};m.legTries={150:300};
const l=openHistoricalGame(file,m,{originalBusiness:true});
l.runJSON('(()=>{'+engine+';globalThis.command=dispatch;return true})()');
l.startAsync(`(async()=>{const initial=save,dayfile=JSON.stringify({v:1,day:'${day}',raids:{from:'${day}',days:{['${day}']:{kanto:132}}}});await command({name:'init',source:raw,save:initial,dayfile});const forecast=await command({name:'bossForecast',args:{horizon:3000},save:initial});const g=T.Game;
 if(forecast.start!==63||forecast.next!==64||forecast.draws.length!==3000||g.S.bossN!==63)throw Error('首领序号/读取长度不匹配');
 const expected=Array.from({length:3000},(_,i)=>Math.max(...[0,1,2,3].map(j=>g.fixedRoll('bosscatch',64+i,j))));
 if(expected.some((x,i)=>x!==forecast.draws[i]))throw Error('真实原生固定序列不匹配');
 const counts=Object.fromEntries(forecast.options.filter(o=>o.base).map(o=>[o.key,expected.filter(x=>x<Math.pow(o.prob,.25)).length]));
 if(JSON.stringify(counts)!==JSON.stringify(forecast.counts)||forecast.masterBall!==(g.itemCount('master-ball')>0)||forecast.options.find(x=>x.key==='roam').masterBall!==forecast.masterBall)throw Error('捕获命中统计不匹配 '+JSON.stringify({counts,actual:forecast.counts,masterBall:forecast.masterBall,options:forecast.options.filter(o=>o.base)}));
 const daily=forecast.options.find(o=>o.key.startsWith('raid:kanto:'));if(!daily||daily.prob!==1||daily.pity!==149)throw Error('保底未使用原生当日状态 '+JSON.stringify(forecast.options));
 let rejected=false;try{await command({name:'bossForecast',args:{horizon:3001},save:initial})}catch{rejected=true;}if(!rejected)throw Error('越界请求没有拒绝');
 return {start:forecast.start,next:forecast.next,counts,daily,availableTargets:forecast.options.length,masterBall:forecast.masterBall,rejected,unchanged:g.S.bossN===63};
 })()`);
console.log(JSON.stringify({sha:l.sha,...l.finishAsync()}));
