'use strict';
// 隔离两世界：真实原包洛托姆章节进入、投球失败重进、精确停止、捕获提前结束与原生落盘。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs'),{attach}=require('./historical-bridge-harness.cjs');
const file=process.argv[2],raw=fs.readFileSync(file),date=Date.parse('2026-12-31T12:00:00Z');
const page=process.argv.includes('--pension')?'pension':'adventure';
function model(K,shape){const s=fixture();s.lastTick=shape?.now??date;s.bossN=K;s.adv.unlocked=100;s.stats={battles:0,throws:0,caught:0};s.mons=[150,248,635,445,461,625].map((id,i)=>({id,uid:'pad'+i,level:100,rank:5,xp:0,shiny:true,reg:'kanto'}));s.team=s.mons.map(x=>x.uid);s.road=s.team.slice();s.dex=shape?{479:{caught:1}}:{};if(shape)s.adv.gifts={...s.adv.gifts,...Object.fromEntries(['rotom-tv','rotom-fan','rotom-wash','rotom-heat','rotom-frost','rotom-mow'].filter(x=>x!==shape.once).map(x=>[x,true]))};s.adv.capture={on:true,shiny:true,target:'new'};s.adv.speed=4;s.items={};return s;}
function directBridge(lab){
 for(const f of ['native-execution-compat.js','native-legend-depart.js'])lab.runJSON('(()=>{(0,eval)('+JSON.stringify(fs.readFileSync(f,'utf8'))+');return true})()');
 return lab.runJSON(`(()=>{const N=PCG_NATIVE_LEGEND_DEPART,p=N.sourceProof(raw,'${lab.sha}'),scope=s=>s.trainer.since+':'+s.trainer.id+'|all',env={namespace:()=>T,scope,revision:()=>1,verified:()=>N.runtime(T,p),ready:()=>true,hidden:()=>false,busy:()=>false};const pad=N.createPadStop(env),live=()=>({save:T.Game.S,adv:T.Game.S.adv});globalThis.PCG_NATIVE_NAVIGATION={bossState:()=>({scope:scope(T.Game.S),revision:1}),bossPad:(command,fields)=>pad.handle({command,...fields},live())};return PCG_NATIVE_NAVIGATION.bossPad('bossPadCheck')})()`);
}
function run(start,target,expected,shape=null){
 const lab=openHistoricalGame(file,model(start,shape),{originalBusiness:true,fullModules:true,clockFixture:true});
 const init=lab.runJSON(`(()=>{const g=T.Game,s=g.S;T.STORY.REGIONS.forEach(r=>r.open=true);s.adv.unlocked=100;s.adv.speed=Math.max(...T.CONFIG.SPEEDS);T.Adventure.setChapter(0);try{T.App.show('${page}')}catch{};let ch=T.STORY.CHAPTERS.findIndex(c=>c.steps.some(x=>x.once===${JSON.stringify(shape?.once??'rotom-tv')}&&x.kind==='static'));if(${!!shape?.preenter}){for(let i=0;i<64;i++){T.Adventure.setChapter(ch);const statics=s.adv.nodes.filter(x=>x.type==='static');if(statics.some(x=>x.once===${JSON.stringify(shape?.once??'rotom-tv')})&&statics.every(x=>x.once?.startsWith('rotom-')))break;if(i===63)throw Error('实际形态未生成');}}g.save();return {chapter:ch,night:T.DAYTIME.phase().key,back:s.adv.chapter,shape:${JSON.stringify(shape?.once??'rotom-tv')}}})()`);
 if(!shape)assert.equal(init.night,'night');
 const direct=process.argv.includes('--direct');const cmd=`(()=>{const n=PCG_NATIVE_NAVIGATION,v=n.bossState();return v?n.bossPad('bossPadArm',{scope:v.scope,revision:v.revision,targetK:${target},source:{key:${JSON.stringify(shape?'rotom:'+shape.once:'rotom')},chapter:${init.chapter}}}):null})()`;
 // 先独立完成核验，避免在 SHA 未就绪时反复发起原生调用。
 let bridge;
 if(direct){
  bridge=directBridge(lab);
  assert.equal(bridge.rotom,true,JSON.stringify(bridge));
 }else bridge=attach(lab,raw,{holdout:false,modules:['native-legend-depart.js','cloud-account-epoch.js','save-store.js'],probeExpression:"PCG_NATIVE_NAVIGATION.bossPad('bossPadCheck')",ready:r=>r?.verified===true&&r?.rotom===true});
 let result=lab.runJSON(cmd);
 if(shape&&!shape.preenter){for(let i=0;i<5&&result.phase==='unusable';i++){const checkpoint=lab.runJSON('runtime.savedCopy()');assert.equal(checkpoint.bossN,start);assert.notEqual(checkpoint.adv.chapter,init.chapter);result=lab.runJSON(cmd);}}
 assert.equal(result.phase,'armed',JSON.stringify(result));
 const row=lab.runJSON(`(()=>{const n=PCG_NATIVE_NAVIGATION,g=T.Game,s=g.S,span=1200000;runtime.clock.raidTime=s.lastTick+span;const sim=T.Adventure.offline(span);let r=n.bossPad('bossPadPoll'),step=0,restarts=0,lastNodes=s.adv.nodes,history=[],actualThrow=null;for(;step<20000&&r.phase==='armed'&&!sim.done&&!sim.failed;step++){const before=s.bossN,prior=s.adv.battle?.enemies?.[0]?.id??s.adv.nodes[s.adv.node]?.id;sim.run(0);if(s.bossN>before)actualThrow=prior;r=n.bossPad('bossPadPoll');if(lastNodes!==s.adv.nodes){restarts++;lastNodes=s.adv.nodes;history.push({K:s.bossN,phase:r.phase,reason:r.reason,chapter:s.adv.chapter});}}
 const disk=runtime.savedCopy();return {r,page:T.App.current,step,restarts,history,actualThrow,battle:s.adv.battle,node:s.adv.nodes[s.adv.node],K:s.bossN,diskK:disk.bossN,chapter:s.adv.chapter,diskChapter:disk.adv.chapter,gift:!!disk.adv.gifts['rotom-tv'],throws:disk.stats.throws,again:n.bossPad('bossPadPoll')};})()`);
 console.log(JSON.stringify({sha:lab.sha,start,target,init,bridge,expected,...row}));
 assert.equal(row.page,page);assert.equal(row.r.phase,expected,JSON.stringify(row));assert.equal(row.K,row.diskK);assert.equal(row.chapter,row.diskChapter);assert.notEqual(row.chapter,init.chapter);assert.equal(row.again.phase,expected);if(shape)assert.equal(row.actualThrow,{'rotom-fan':47904,'rotom-wash':47902,'rotom-heat':47901,'rotom-frost':47903,'rotom-mow':47905}[shape.once]);if(expected==='reached')assert.equal(row.K,target-1);if(expected==='ended')assert.equal(row.gift,true);
 return row;
}
function bounds(){
 const lab=openHistoricalGame(file,model(0),{originalBusiness:true,fullModules:true,clockFixture:true});
 lab.runJSON(`(()=>{T.STORY.REGIONS.forEach(r=>r.open=true);T.Game.S.adv.unlocked=100;T.Adventure.setChapter(0);try{T.App.show('${page}')}catch{}T.Game.save();return true})()`);
 assert.equal(directBridge(lab).rotom,true);
 const row=lab.runJSON(`(()=>{const n=PCG_NATIVE_NAVIGATION,g=T.Game,v=n.bossState(),ch=T.STORY.CHAPTERS.findIndex(x=>x.steps.some(y=>y.once==='rotom-tv')),r={...v,targetK:5,source:{key:'rotom',chapter:ch}},before=runtime.savedCopy();const wrong=n.bossPad('bossPadArm',{...r,scope:'wrong'});const wrongDisk=runtime.savedCopy();const arm=n.bossPad('bossPadArm',r);const cancel=n.bossPad('bossPadCancel'),cancelled=runtime.savedCopy();runtime.clock.saveDenied=true;const failed=n.bossPad('bossPadArm',r);runtime.clock.saveDenied=false;const poll=n.bossPad('bossPadPoll'),disk=runtime.savedCopy();return {wrong,wrongK:wrongDisk.bossN,wrongChapter:wrongDisk.adv.chapter,arm,cancel,cancelledK:cancelled.bossN,cancelledChapter:cancelled.adv.chapter,failed,poll,diskK:disk.bossN,diskChapter:disk.adv.chapter,beforeK:before.bossN,beforeChapter:before.adv.chapter}})()`);
 assert.equal(row.wrong.phase,'idle');assert.equal(row.wrongChapter,row.beforeChapter);assert.equal(row.wrongK,row.beforeK);
 assert.equal(row.arm.phase,'armed');assert.equal(row.cancel.phase,'stopped');assert.equal(row.cancelledK,row.beforeK);assert.equal(row.cancelledChapter,row.beforeChapter);
 assert.equal(row.failed.phase,'uncertain');assert.equal(row.poll.phase,'uncertain');assert.equal(row.diskK,row.beforeK);assert.equal(row.diskChapter,row.beforeChapter);
 console.log(JSON.stringify({sha:lab.sha,bounds:row}));
}
if(process.argv.includes('--bounds'))bounds();else if(process.argv.includes('--forms')){
 const anchors=[['rotom-fan',1798722000000],['rotom-wash',1798722000000],['rotom-heat',1798725600000],['rotom-frost',1798732800000],['rotom-mow',1798761600000]];
 for(const [once,now] of anchors)run(0,2,'reached',{once,now,preenter:process.argv.includes('--preenter')});
}else{run(0,3,'reached');run(32,35,'ended');}
