'use strict';
// 新版培养估时：在同一真实原包的合成账户中比较未来每次实际原生 tick；不触碰真实账户。
const {openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const m=fixture(),at=Date.parse('2026-12-31T01:00:00Z');
m.lastTick=at;m.adv.unlocked=100;m.adv.badges=['Maître'];m.pension={pts:50000,tick:at,laid:1,mons:[
 {mon:{id:1,uid:'train-a',level:95,rank:2,shiny:true,xp:0,reg:'kanto'},candy:60000},
 {mon:{id:2,uid:'train-b',level:95,rank:1,shiny:false,xp:0,reg:'kanto'},candy:120000},
 {mon:{id:531,uid:'support-xp',level:100,rank:3,shiny:false,xp:0,reg:'unova'},sup:1,at,candy:0}],eggs:[]};
const l=openHistoricalGame(process.argv[2],m,{originalBusiness:true,fullModules:true,clockFixture:true,modules:['nursery-eta.js']});
const result=l.runJSON(`(()=>{const g=T.Game,s=g.S,eta=PCG_NURSERY_ETA,config=T.CONFIG;
 const results=[];for(const support of [false,true])for(const backlog of [0,900000]){
  const copy=JSON.parse(JSON.stringify(s));copy.pension.tick=g.time()-backlog;
  if(!support)copy.pension.mons=copy.pension.mons.filter(x=>!x.sup);
  const row=g.sandbox(copy,()=>{const time=g.time(),before=JSON.stringify(g.S),expect=eta.project(g.S,g,config,time,true,true),boost=g.supportXp(g.S.pension.mons[0].mon),caps=g.S.pension.mons.filter(x=>!x.sup).map(x=>g.capFor(x.mon));
    if(JSON.stringify(g.S)!==before)throw Error('估时意外写存档');
    const names=['train-a','train-b'],found={};let now=time;
    // 先按原生续接积压，再按真实下一糖到达时刻推进。
    if(backlog)g.pensionTick(now);
    for(let i=0;i<5000;i++){
      for(const uid of names)if(found[uid]==null&&g.penGuests().find(x=>x.mon.uid===uid)?.mon.level===100)found[uid]=now-time;
      if(names.every(u=>found[u]!=null))break;
      const guests=g.penGuests(),delay=Math.min(...guests.map(x=>300000-x.candy));if(!(delay>0))throw Error('原生糖计时异常');
      now+=delay;runtime.clock.raidTime=now;g.setClock(now);g.pensionTick(now);
    }
    runtime.clock.raidTime=time;g.setClock(null);return {support,backlog,boost,caps,expected:Object.fromEntries(expect),actual:found};
  });
  for(const uid of ['train-a','train-b'])if(row.expected[uid]?.trainingEtaMs!==row.actual[uid])throw Error('新版估时与原生不一致 '+JSON.stringify(row));
  results.push(row);
 }
 return results;
})()`);
console.log(JSON.stringify({sha:l.sha,cases:result}));
