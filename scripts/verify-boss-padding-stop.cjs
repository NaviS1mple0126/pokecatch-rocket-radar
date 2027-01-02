'use strict';
// 真实每日团闪原生进入、隔离逐步作战、固定K监控与原生退出保存回执；独立合成存档。
const fs=require('node:fs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const file=process.argv[2],raw=fs.readFileSync(file),day='2026-12-31',date=Date.parse(day+'T09:00:00Z'),calendar={v:1,day,raids:{from:day,days:{[day]:{kanto:132,johto:201}}}};
const page=process.argv.includes('--pension')?'pension':'adventure';
const s=fixture();s.lastTick=date;s.bossN=0;s.adv.unlocked=100;s.adv.badges=['Maître'];s.stats={battles:0,throws:0,caught:0};s.mons=[150,248,635,445,461,625].map((id,i)=>({id,uid:'u'+i,level:100,rank:5,xp:0,shiny:true,reg:'kanto'}));s.team=s.mons.map(m=>m.uid);s.road=s.team.slice();s.eventTeams={'raid:kanto':['u0','u1'],'raid:johto':['u0','u1']};s.raids={pity:{},done:{}};s.dex={};
const lab=openHistoricalGame(file,s,{fullModules:true,originalBusiness:true,clockFixture:true,dayfile:calendar});
lab.startAsync(`(async()=>{await T.Raids.sync();const g=T.Game;T.Adventure.setChapter(0);if(T.Raids.bossOn('kanto','${day}')!==132||!T.Adventure.startRaid('kanto'))throw Error('原生团战未开启');g.save();try{T.App.show('${page}')}catch{}return {event:g.S.adv.event,back:g.S.adv.event.back};})()`);
const started=lab.finishAsync();
const bridge=attach(lab,raw,{holdout:false,modules:['native-legend-depart.js','cloud-account-epoch.js','save-store.js'],probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION,v=n.bossState();return v?n.bossPad("bossPadArm",{scope:v.scope,revision:v.revision,targetK:2}):null})()',ready:r=>r?.phase==='armed'});
const result=lab.runJSON(`(()=>{const n=PCG_NATIVE_NAVIGATION,g=T.Game,original=g.S.adv.event,back=original.back;let steps=0,r=n.bossPad('bossPadPoll');const span=600000;runtime.clock.raidTime=g.S.lastTick+span;const sim=T.Adventure.offline(span);for(;steps<4000&&r.phase==='armed'&&!sim.done&&!sim.failed;steps++){sim.run(0);r=n.bossPad('bossPadPoll');}
 const disk=runtime.savedCopy();if(T.App.current!=='${page}'||r.phase!=='reached'||g.S.bossN!==1||disk.bossN!==1||g.S.adv.event||disk.adv.event||disk.adv.chapter!==back)throw Error('精准停止未确认 '+JSON.stringify({r,steps,K:g.S.bossN,chapter:g.S.adv.chapter,event:g.S.adv.event,battle:g.S.adv.battle,pending:g.S.adv.pending}));
 const again=n.bossPad('bossPadPoll');if(again.phase!=='reached'||g.S.bossN!==1)throw Error('重复退出');return {result:r,steps,K:disk.bossN,back,page:T.App.current,replay:again.phase};})()`);
console.log(JSON.stringify({sha:lab.sha,started,bridge,result}));
const boundaries=lab.runJSON(`(()=>{const n=PCG_NATIVE_NAVIGATION,g=T.Game;
 const fresh=()=>{runtime.restore(save);T.Adventure.setChapter(0);if(!T.Adventure.startRaid('kanto'))throw Error('原生团战重建失败');g.save();const v=n.bossState();return v;};
 let v=fresh();const invalid=n.bossPad('bossPadArm',{scope:'wrong',revision:v.revision,targetK:2});if(invalid.phase==='armed'||!g.S.adv.event)throw Error('错账号授权');
 v=fresh();let r=n.bossPad('bossPadArm',{scope:v.scope,revision:v.revision,targetK:5});if(r.phase!=='armed')throw Error('前台授权未证');document.hidden=true;r=n.bossPad('bossPadPoll');document.hidden=false;if(r.phase!=='stopped'||g.S.adv.event||runtime.savedCopy().adv.event)throw Error('隐藏早停未证 '+JSON.stringify(r));
 const hidden=r;
 v=fresh();r=n.bossPad('bossPadArm',{scope:v.scope,revision:v.revision,targetK:5});g.S.stats.throws+=1;r=n.bossPad('bossPadPoll');if(r.phase!=='uncertain'||!g.S.adv.event)throw Error('计数不符仍调用原生');const drift=r;
 v=fresh();runtime.clock.saveDenied=true;const failed=n.bossPad('bossPadArm',{scope:v.scope,revision:v.revision,targetK:1});runtime.clock.saveDenied=false;
 const again=n.bossPad('bossPadPoll');if(failed.phase!=='uncertain'||again.phase!=='uncertain'||!runtime.savedCopy().adv.event)throw Error('落盘失败不应重试 '+JSON.stringify({failed,again,disk:runtime.savedCopy().adv.event}));
 return {invalid,hidden,drift,failed,again};})()`);
console.log(JSON.stringify({sha:lab.sha,boundaries}));
const depart=lab.runJSON(`(()=>{const n=PCG_NATIVE_NAVIGATION,g=T.Game;runtime.restore(save);T.Adventure.setChapter(0);g.save();try{T.App.show('${page}')}catch{}const v=n.bossState(),source={region:'kanto',id:132,date:'${day}'};
 const wrong=n.bossPad('bossPadArm',{scope:v.scope,revision:v.revision,targetK:2,source:{...source,id:999}});if(wrong.phase==='armed'||g.S.adv.event)throw Error('错误团闪来源迁移');
 const started=n.bossPad('bossPadArm',{scope:v.scope,revision:v.revision,targetK:2,source});if(T.App.current!=='${page}'||started.phase!=='armed'||g.S.adv.event?.reg!=='kanto'||runtime.savedCopy().adv.event?.id!==132||g.S.bossN!==0)throw Error('原生自动出发未证 '+JSON.stringify({started,event:g.S.adv.event,team:g.S.eventTeams,pick:g.S.raids?.pick}));
 const cancelled=n.bossPad('bossPadCancel');if(cancelled.phase!=='stopped'||g.S.adv.event||runtime.savedCopy().adv.event)throw Error('自动开始后原生取消不符');
 return {wrong,started,cancelled,K:g.S.bossN};})()`);
console.log(JSON.stringify({sha:lab.sha,depart}));


// 提前捕获后在同一合成存档的独立新运行副本核对下一场，避免测试离线生成器的闭包时间锚点污染。
const k=lab.runJSON(`(()=>{const g=T.Game,p=T.CONFIG.RAID.CATCH,good=k=>[0,1,2,3].every(i=>g.fixedRoll('bosscatch',k,i)<Math.pow(p,.25));let n=1;while(n<10000&&(!good(n)||good(n+1)||good(n+2)))n++;return n})()`);
const target=k+3;
function chainRun(model,reg,expected){
 const h=openHistoricalGame(file,model,{fullModules:true,originalBusiness:true,clockFixture:true,dayfile:calendar});
 h.startAsync(`(async()=>{await T.Raids.sync();T.Adventure.setChapter(0);T.Game.save();try{T.App.show('${page}')}catch{}return T.Raids.bossOn('${reg}','${day}')})()`);
 const id=h.finishAsync();if(!Number.isSafeInteger(id))throw Error('未核实下一场日程 '+reg);
 const transport=attach(h,raw,{holdout:false,modules:['native-legend-depart.js','cloud-account-epoch.js','save-store.js'],probeExpression:`(()=>{const n=PCG_NATIVE_NAVIGATION,v=n.bossState();return v?n.bossPad("bossPadArm",{scope:v.scope,revision:v.revision,targetK:${target},source:{region:"${reg}",date:"${day}",id:${id}}}):null})()`,ready:r=>r?.phase==='armed'});
 const row=h.runJSON(`(()=>{const n=PCG_NATIVE_NAVIGATION,g=T.Game,R=T.Raids,span=1200000;runtime.clock.raidTime=g.S.lastTick+span;const sim=T.Adventure.offline(span);let count=0,r=n.bossPad('bossPadPoll');while(r.phase==='armed'&&!sim.done&&!sim.failed&&count++<12000){sim.run(0);r=n.bossPad('bossPadPoll');}
 const disk=runtime.savedCopy();if(r.phase!=='${expected}'||disk.adv.event)throw Error('跨来源停止未证 '+JSON.stringify({r,K:g.S.bossN,done:sim.done,steps:sim.sum.steps,event:disk.adv.event}));return {r,disk,caught:R.done('${reg}','${day}',${id})};})()`);
 return {transport,...row};
}
const first=chainRun({...s,bossN:k-1},'kanto','ended');if(!first.caught||first.disk.bossN!==k)throw Error('提前捕获回执未证');
const second=chainRun(first.disk,'johto','reached');if(second.caught||second.disk.bossN!==k+2)throw Error('跨团闪精准停步未证');
console.log(JSON.stringify({sha:lab.sha,chained:{from:k-1,target,first:first.r,second:second.r,final:second.disk.bossN,kantoCaught:first.caught,johtoCaught:second.caught,isolatedResume:true}}));
