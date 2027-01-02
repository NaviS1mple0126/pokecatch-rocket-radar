'use strict';
// 原包隔离存档：已有托管选择的两位亲代都能出闪时，按已配置顺序接手同一个 K。
const assert=require('node:assert/strict'),fs=require('node:fs'),{attach}=require('./historical-bridge-harness.cjs');
const {openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const path=process.argv[2],raw=fs.readFileSync(path),anchor=Date.parse('2026-12-31T01:00:00Z'),m=fixture();
const mon=(id,uid)=>({id,uid,level:100,rank:5,shiny:true,xp:0,reg:'kanto'});
m.lastTick=anchor;m.adv.unlocked=100;m.adv.badges=['Maître'];
m.pension={pts:50000,tick:anchor,laid:0,bx:0,egg:0,eggGoal:240*60000,mons:[{mon:mon(4,'current'),candy:0},{mon:mon(132,'ditto'),sup:1,at:anchor,candy:0}],eggs:[]};
const berry=process.argv.includes('--berry'),pairMode=process.argv.includes('--parent-pair');if(berry||pairMode)m.pension.mons[0].mon.shiny=false;
m.mons.push(mon(7,'preferred'));m.items['belue-berry']=4;
const lab=openHistoricalGame(path,m,{originalBusiness:true,fullModules:true,clockFixture:true});
attach(lab,raw,{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','nursery-targets.js','nursery-feed.js','nursery-cycle.js','nursery-resume.js','nursery-executor.js'],probeExpression:'PCG_NATIVE_NAVIGATION.nurseryCycle(["current","preferred","ditto"])',ready:x=>x?.guestReady===true});
const row=lab.runJSON(`(()=>{const N=PCG_NATIVE_NAVIGATION,g=T.Game,s=g.S,C=PCG_NURSERY_CYCLE,A=PCG_NURSERY_TARGETS,scope=N.liveScope(),ids=['ditto','preferred','current'],parents=[{uid:'ditto',manualDitto:true},{uid:'preferred'},{uid:'current'}];
 const berryMode=${berry},pairMode=${pairMode},feed=PCG_NURSERY_FEED.normalize({...(berryMode?{shinyReserve:2,shinyPolicy:"smart"}:{}),breeding:{trainingParents:false,wishAuto:true,wishOrder:[4],...(pairMode?{temporaryParents:{enabled:false,home:'current',borrow:'preferred'}}:{}),targets:[{id:4,quantity:2,parents:['current'],allowNormal:pairMode},{id:7,quantity:2,parents:['preferred'],allowNormal:false}]}});
 const cfg={scope,enabled:true,queue:[],parents,mode:'auto',collectEggs:false,feed},read=()=>{const v=N.nurseryCycle(ids,false,true,{preview:true}),b=v.breeding;b.progress=A.progress(A.reconcile(A.state(scope),feed.breeding,b),feed.breeding,b);return {...v,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true}};
 const rate=(id,fruit=false)=>g.eggRate({id,reg:'kanto',...(id===7||!berryMode&&!pairMode?{sp:2}:{}),...(fruit?{bx:1}:{}),sd:g.supportFor(132,g.supportRank(g.pensionDitto()))});
 let k=0;while(k<5000){const r=g.fixedRoll('egg',k,0);if(pairMode?r>=rate(4,true)&&r<rate(7)&&g.fixedRoll('egg',k+1,0)>=Math.max(rate(4,true),rate(7,true)):berryMode?r>=Math.max(rate(4,true),rate(7))&&r<rate(7,true):r<Math.min(rate(4),rate(7)))break;k++;}if(k>=5000)throw Error('没有可复核案例');
 s.pension.laid=k;s.pension.tick=g.time();s.pension.egg=0;g.save();try{T.App.show('pokedex')}catch{}if(T.App.current!=='pokedex')throw Error('图鉴页未就绪');
 const oldGrant=N.nurseryArm(scope,[],false,parents,'auto',feed);if(!oldGrant.ok)throw Error('首次授权不可用');
 const baseline=read(),before=C.plan(cfg,baseline,baseline.observedAt);
 if(!berryMode&&!pairMode&&before.kind==='remove')throw Error('更改愿望前不应换位');
 N.nurseryDisarm(oldGrant.grant);feed.breeding.wishOrder=[7];if(pairMode)feed.breeding.temporaryParents.enabled=true; // 模拟已授权 UI 派生排序更新，不修改手工目标名单
 const grant=N.nurseryArm(scope,[],false,parents,'auto',feed);if(!grant.ok)throw Error('托管授权不可用 '+JSON.stringify(grant));
 const start=read(),i=C.plan(cfg,start,start.observedAt);if(i.kind!=='remove'||i.uid!=='current'||i.replacement!=='preferred')throw Error('不是愿望交接 '+JSON.stringify({i,v:start,feed}));
 const capture=()=>({page:T.App.current,fruit:g.itemCount('belue-berry'),laid:s.pension.laid,supports:g.penSupports().map(x=>x.mon.uid)});
 const previous=capture(),deny=N.nurseryReturn({...i,replacement:'foreign'},null,grant.grant),first=N.nurseryReturn(i,null,grant.grant);
 if(deny.called!==false||!first.ok)throw Error('第一次回执或拒绝错误 '+JSON.stringify({deny,first}));
 const interim=read(),next=C.plan(cfg,interim,interim.observedAt);if(next.kind!=='add'||next.uid!=='preferred')throw Error('不是原愿望的下一步 '+JSON.stringify({next,b:interim.breeding}));
 const second=N.nurseryAdd(next,grant.grant),again=N.nurseryAdd(next,grant.grant),after=capture();if(!second.ok||again.called!==false)throw Error('入驻回执或重试错误 '+JSON.stringify({second,again}));
 const disk=runtime.savedCopy();if(JSON.stringify(previous)!==JSON.stringify(after)||disk.pension.mons.map(x=>x.mon.uid).sort().join(',')!=='ditto,preferred'||!disk.mons.some(x=>x.uid==='current'))throw Error('跨页、果效、蛋序或落盘不一致');
 if(berryMode){const start=read(),intent=C.plan(cfg,start,start.observedAt);if(intent.kind!=='feed'||intent.berry!=='belue-berry')throw Error('缺少独立喂果授权回执计划 '+JSON.stringify(intent));const given=N.nurseryFeed(intent,grant.grant),retry=N.nurseryFeed(intent,grant.grant);if(!given.ok||retry.called!==false||g.itemCount('belue-berry')!==3)throw Error('靛莓果非精确消费');}
 runtime.clock.raidTime=g.time()+240*60000;g.pensionTick(runtime.clock.raidTime);const egg=s.pension.eggs[0];let parentPair=null;
 if(pairMode){
  g.save();const current=read(),back=C.plan(cfg,current,current.observedAt);if(back.kind!=='remove'||back.uid!=='preferred'||back.replacement!=='current')throw Error('已验证临时亲代未归还 '+JSON.stringify({back,current}));
  const receipt=N.nurseryReturn(back,null,grant.grant);if(!receipt.ok)throw Error('临时亲代取回回执缺失 '+JSON.stringify(receipt));
  const after=read(),add=C.plan(cfg,after,after.observedAt),rr=N.nurseryAdd(add,grant.grant);if(add.uid!=='current'||!rr.ok||N.nurseryAdd(add,grant.grant).called!==false||!g.S.pension.mons.some(x=>x.mon.uid==='current')||!g.S.mons.some(m=>m.uid==='preferred'))throw Error('原亲代未准确还回');
  parentPair={restored:true,page:T.App.current,resources:g.itemCount('belue-berry')};
 }
 return {parentPair,manualOrder:feed.breeding.targets.map(t=>t.id),oldGrant:oldGrant.grant,before:before.kind,k,id:egg?.id,parent:egg?.pa?.uid,eggK:egg?.k,shiny:g.fixedRoll('egg',egg.k,0)<g.eggRate(egg),page:after.page,fruit:g.itemCount('belue-berry'),berryMode,rejectedForeign:deny.called===false,duplicate:again.called,received:first.ok&&second.ok};
})()`);
assert.equal(row.id,7);assert.equal(row.parent,'preferred');assert.equal(row.eggK,row.k);assert.equal(row.shiny,true);assert.equal(row.page,'pokedex');assert.equal(row.fruit,berry?3:4);console.log(JSON.stringify({build:lab.sha,...row}));
