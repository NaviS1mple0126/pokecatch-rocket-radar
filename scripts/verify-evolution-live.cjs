// 从「今日行动」同一只读入口核对：不打开个体、不执行进化、不触碰真实玩家。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-nursery.cjs');
for(const file of process.argv.slice(2)){
 const f=fixture();f.mons=[{id:1,uid:'plant',level:32,xp:0,rank:0,shiny:true,reg:'kanto'}];f.team=['plant'];f.dex={};f.adv.unlocked=16;
 const lab=openHistoricalGame(file,f,{originalBusiness:true,fullModules:true,clockFixture:true,modules:['today-evolution-native.js']});
 const bridge=attach(lab,fs.readFileSync(file),{holdout:false,cacheMode:'miss',modules:['cloud-account-epoch.js'],probeExpression:'PCG_NATIVE_NAVIGATION.evolutionSummary()',ready:r=>r?.count>0});
 const result=lab.runJSON(`(()=>{const n=PCG_NATIVE_NAVIGATION,g=T.Game,s=g.S,before=JSON.stringify(s),old=T.App.current,first=n.evolutionSummary(),match=g.levelEvolution(g.getMon('plant'));
  if(match?.to!==2||!first.entries.some(x=>x.uid==='plant'&&x.to===2&&x.ready)||before!==JSON.stringify(s)||old!==T.App.current)throw Error('当前原生进化状态不符');
  s.dex[2]={shiny:true};const refreshed=n.evolutionSummary();return {target:match.to,first:first.count,afterDex:refreshed.count,pageUnchanged:old===T.App.current};})()`);
 assert.equal(result.afterDex,0);console.log(JSON.stringify({build:lab.sha.slice(0,10),bridge,result}));
}
