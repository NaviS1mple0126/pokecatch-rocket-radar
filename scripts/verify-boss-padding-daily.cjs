'use strict';
// 原生每日团战实际完整战斗，不把人为压低敌方 HP 的测试耗时当作垫刀速度。
const {openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const file=process.argv[2],day='2026-12-31',anchor=Date.parse(day+'T09:00:00Z'),reg='kanto',id=132,calendar={v:1,day,raids:{from:day,days:{[day]:{[reg]:id}}}};
function model(n=0){const s=fixture();s.lastTick=anchor;s.adv.unlocked=100;s.adv.badges=['Maître'];s.mons=[150,248,635,445,461,625].map((id,i)=>({id,uid:'u'+i,level:100,rank:5,shiny:true,xp:0,reg:'kanto'}));s.team=s.mons.map(m=>m.uid);s.road=s.team.slice();s.eventTeams={'raid:kanto':['u0','u1']};s.raids={pity:{[reg]:{n,whole:true,date:day}},done:{}};s.stats={battles:0,throws:0,caught:0};s.dex={};return s;}
for(const mode of ['fail','success','pity']){
 const h=openHistoricalGame(file,model(mode==='pity'?149:0),{originalBusiness:true,fullModules:true});
 h.startAsync(`(async()=>{const rr=boot(PCG_OFFLINE_COMPAT.sourceWithoutStartup(raw),save,${JSON.stringify(JSON.stringify(calendar))});rr.restore(save);const g=T.Game,s=g.S,R=T.Raids,a=T.Adventure,reg='kanto',day='${day}';await R.sync();if(R.bossOn(reg,day)!==132||!a.startRaid(reg))throw Error('原生每日团战无法进入');
 const p=T.CONFIG.RAID.CATCH,good=k=>[0,1,2,3].every(i=>g.fixedRoll('bosscatch',k,i)<Math.pow(p,.25));let k=1;while(k<10000&&good(k)!==${mode==='success'})k++;
 s.bossN=k-1;const span=28800000,throws=s.stats.throws;rr.clock.raidTime=s.lastTick+span;const sim=a.offline(span);let steps=0;
 for(;steps<100000&&!sim.done&&!sim.failed&&s.bossN<k;steps++)sim.run(0);
 const caught=R.done(reg,day,132),expected=${mode!=='fail'};if(s.bossN!==k||s.stats.throws-throws!==1||caught!==expected)throw Error('原生实际团战未达成首次投球预期 '+JSON.stringify({K:s.bossN,throws:s.stats.throws,steps,progress:sim.progress,caught,expected,failed:sim.failed}));
 const elapsedMs=Math.round(sim.progress*span),after={event:!!s.adv.event,raid:!!s.adv.event?.raid,node:s.adv.node,battle:s.adv.battle?.kind??null,pending:s.adv.pending??null};let nextSteps=0;while(nextSteps<250&&!sim.done&&!sim.failed&&s.bossN===k){sim.run(0);nextSteps++;}return {k,steps,elapsedMs,caught,pity:R.pity(reg,day),after,nextSteps,autoContinues:s.bossN>k,reusable:!caught};})()`);
 console.log(JSON.stringify({sha:h.sha,mode,...h.finishAsync()}));
}
