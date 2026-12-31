'use strict';
// 两版游戏原包真实章节及战斗流程；只用隔离合成存档。不要在玩家存档执行。
const {openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const file=process.argv[2],anchor=Date.parse('2026-12-31T12:00:00Z');
function make(){const m=fixture();m.lastTick=anchor;m.adv.unlocked=100;m.mons=[150,248,635,445,461,625].map((id,i)=>({id,uid:'pad'+i,level:100,rank:5,xp:0,shiny:true,reg:'kanto'}));m.team=m.mons.map(x=>x.uid);m.road=m.team.slice();m.dex={};m.adv.capture={on:true,shiny:true,target:'new'};m.adv.speed=4;m.items={};m.stats={battles:0,throws:0,caught:0};return m;}
for(const mode of ['fail','success']){
 const l=openHistoricalGame(file,make(),{originalBusiness:true,fullModules:true,clockFixture:true});
 const row=l.runJSON(`(()=>{const g=T.Game,s=g.S,a=T.Adventure,story=T.STORY;story.REGIONS.forEach(r=>r.open=true);s.adv.unlocked=100;s.adv.speed=Math.max(...T.CONFIG.SPEEDS);if(T.DAYTIME.phase().key!=='night')throw Error('夜间夹具不匹配');const chapter=story.CHAPTERS.findIndex(c=>c.steps.some(x=>x.once==='rotom-tv'&&x.kind==='static'&&x.id===479));if(chapter<0||!a.setChapter(chapter))throw Error('原生洛托姆章未开放');
 const node=s.adv.nodes.findIndex(x=>x.id===479&&x.once==='rotom-tv'&&x.type==='static');if(node<0)throw Error('原生洛托姆节点未生成');
 const prob=13/255,good=k=>[0,1,2,3].every(i=>g.fixedRoll('bosscatch',k,i)<Math.pow(prob,.25));let k=1;while(k<10000&&good(k)!==${mode==='success'})k++;if(k===10000)throw Error('固定捕获序号无法找到');
 s.bossN=k-1;const start=s.bossN,throws=s.stats.throws,span=1200000;let steps=0,seen=null;
 runtime.clock.raidTime=s.lastTick+span;const sim=a.offline(span);
 for(;steps<12000&&!sim.done&&!sim.failed;steps++){
  const prior=s.adv.battle?.enemies?.[0]?.id,priorNode=s.adv.nodes[s.adv.node];sim.run(0);
  if(s.bossN>start){seen={id:prior??priorNode?.id,success:!!s.adv.gifts['rotom-tv'],prob,delta:s.bossN-start};break;}
 }
 if(!seen||seen.id!==479||s.bossN!==k||seen.success!==${mode==='success'})throw Error('原生洛托姆捕获结果不匹配 '+JSON.stringify({seen,steps,actual:s.bossN,expected:k,node:s.adv.node,progress:sim.progress,battle:s.adv.battle?.kind,pending:s.adv.pending,failed:sim.failed}));
 const after={gift:s.adv.gifts['rotom-tv']??false,owned:g.owns(479),K:s.bossN,throws:s.stats.throws-throws};
 if(!a.setChapter(chapter))throw Error('原生无法重进洛托姆章');const reappears=s.adv.nodes.some(x=>x.id===479&&x.type==='static'&&x.once==='rotom-tv');
 if(after.gift!==${mode==='success'}||reappears===${mode==='success'})throw Error('原生一次性遇敌标记错误');
 return {chapter,node,phase:T.DAYTIME.phase().key,k,start,steps,prob,success:seen.success,elapsed:Math.round(sim.progress*span),after,reappears};})()`);
 console.log(JSON.stringify({sha:l.sha,mode,...row}));
}
