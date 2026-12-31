// 两份 0.6.40 原包：原生创建活动节点与战斗副本，生产养成桥真实落盘；不使用线上账号或真实网络。
'use strict';
const fs=require('node:fs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-nursery.cjs');
function verify(file,kind){
 const m=fixture();m.travel={to:['unova'],at:m.lastTick};m.adv.unlocked=100;m.adv.badges=['Maître Hoenn'];m.mons[0].level=100;m.mons[0].rank=5;m.mons[1].id=3;m.mons[1].level=20;m.mons[1].td=7;m.mons[1].taste={h:'def',up:{atk:24},sw:{},n:0};m.team=['bulb','starter'];m.road=['bulb','starter'];m.items['rare-candy']=4;m.tower={bp:200,eggs:[]};m.pension.pts=50000;m.pension.mons=[25,133,7,6,132,113].map((id,i)=>({mon:{id,uid:'pen-'+i,shiny:false,level:100,rank:5,reg:'kanto'},candy:0,...(i>=4?{sup:1,at:m.lastTick}:{})}));
 const lab=openHistoricalGame(file,m,{fullModules:true,originalBusiness:true,clockFixture:true,modules:['nursery-eta.js','nature-planner.js','nature-forecast.js','nature-native.js','candy-planner.js','candy-native.js']});
 const native=lab.runJSON(`(()=>{const g=T.Game,s=g.S,kind=${JSON.stringify(kind)};s.items[T.TASTES.ITEM.atk]=2;if(kind==='candy')s.candy={run:{day:T.CandyRun.dayKey(),type:T.CandyRun.TYPES[0],from:1,floor:1,ms:0,at:g.time(),mons:s.mons.filter(m=>s.team.includes(m.uid)).map(m=>({...m,uid:'c:'+m.uid,src:m.uid,xp:0})),got:{},skipPaid:true}};
 if(kind==='wild'){T.Adventure.ensure();T.Adventure.step();}else{if(T.Adventure.startTower(true,kind)!==true)throw Error('原生活动入口失败');T.Adventure.step();}
 if(!s.adv.battle||!g.tastesOpen())throw Error('原生战斗或口味未开放');g.save();return {node:s.adv.nodes[s.adv.node].type,kind:s.adv.battle.kind,allies:s.adv.battle.allies,screen:T.App.current,training:s.pension.mons.filter(x=>!x.sup).length,support:s.pension.mons.filter(x=>x.sup).length}})()`);
 const transport=attach(lab,fs.readFileSync(file),{holdout:false,modules:['nursery-eta.js','save-store.js','cloud-account-epoch.js','nature-planner.js','nature-forecast.js','nature-native.js','candy-planner.js','candy-native.js'],probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION;return n.candyStatus({scope:n.liveScope(),uid:"bulb"})})()',ready:r=>!!r?.mon});
 const result=lab.runJSON(`(()=>{const N=PCG_NATIVE_NAVIGATION,g=T.Game,s=g.S,scope=N.liveScope(),uid='bulb',kind=${JSON.stringify(kind)},P=PCG_CANDY_PLANNER,Q=PCG_NATURE_PLANNER,raw=g.getMon(uid),prefix=kind==='wild'?null:kind==='candy'?'c:':'t:';
 const state=()=>JSON.stringify([s.adv,s[kind],s.team,s.road,s.pension]),before=state(),page=T.App.current,clone=prefix&&g.getMon(prefix+uid);
 if(prefix&&(!clone||clone===raw||clone.src!==uid))throw Error('实际原生副本身份不符');
 const snapshot=N.candyStatus({scope,uid}),options={target:22,reserve:Object.fromEntries(P.ITEMS.map(k=>[k,0])),policy:'saveRare'},recipe=P.plan(snapshot,options)?.use;
 if(!snapshot?.safe||recipe?.['rare-candy']!==2)throw Error('新版活动糖果资格未证 '+JSON.stringify(snapshot));
 if(prefix&&N.candyStatus({scope,uid:prefix+uid})!==null)throw Error('活动副本被授权喂糖');
 const arm=N.candyArm({scope,uid,snapshot,options,use:recipe,wholeRecipe:true});if(!arm.ok)throw Error('新版活动糖果授权未证 '+JSON.stringify(arm));
 runtime.clock.raidTime=Math.max(runtime.clock.raidTime,Date.now())+200;const r=N.candyAct({scope,uid,recipe,before:snapshot},arm.grant),disk=runtime.savedCopy();
 if(!r.ok||r.verifiedUse?.['rare-candy']!==2||disk.mons.find(m=>m.uid===uid).level!==22||disk.items['rare-candy']!==2||state()!==before||T.App.current!==page)throw Error('活动战斗被修改或原生用糖回执未证 '+JSON.stringify({r,before,after:state(),level:disk.mons.find(m=>m.uid===uid).level}));
 if(N.candyAct({scope,uid,recipe,before:snapshot},arm.grant).called!==false)throw Error('活动糖果旧凭证重放');
 const status=N.natureStatus({uid,horizon:10}),cfg={scope,uid,enabled:true,target:{up:'atk',dn:'def',td:7,boost:.2},allowRainbow:false,allowFlavor:true,maxRainbow:0,maxFlavor:1,reserveRainbow:0,reserveFlavor:0,spentRainbow:0,spentFlavor:0,purchaseCaps:{}},plan=Q.plan(cfg,status,{now:status?.observedAt}),permit=N.natureArm(cfg);
 if(!status?.safe||plan.kind!=='flavor'||!permit.ok)throw Error('新版活动口味授权未证 '+JSON.stringify({status,plan,permit}));
 const taste=N.natureAct(plan.intent,permit.grant),disk2=runtime.savedCopy();if(!taste.ok||disk2.mons.find(m=>m.uid===uid).taste.up.atk!==25||disk2.items[T.TASTES.ITEM.atk]!==1||state()!==before||T.App.current!==page)throw Error('口味原生落盘或活动副本不同 '+JSON.stringify({taste,before,after:state()}));
 if(prefix&&g.getMon(prefix+uid)!==clone)throw Error('实际副本身份被替换');
 const ally=s.adv.battle.allies;s.adv.battle.allies=['missing-uid'];const denied=N.candyStatus({scope,uid}),nDenied=N.natureStatus({uid,horizon:10});s.adv.battle.allies=ally;
 if(denied?.safe||nDenied?.safe||state()!==before)throw Error('未知当前战斗身份误放行');
 return {kind,page,clone:clone?.uid??null,level:disk2.mons.find(m=>m.uid===uid).level,rare:disk2.items['rare-candy'],taste:disk2.mons.find(m=>m.uid===uid).taste.up.atk,stock:disk2.items[T.TASTES.ITEM.atk],headerOnly:snapshot.headerOnly,activityUnchanged:true,wrongBattleRejected:true};
 })()`);
 return {sha:lab.sha,transport,native,result};
}
if(require.main===module){for(const f of process.argv.slice(2))for(const kind of ['tower','candy','wild'])console.log(JSON.stringify(verify(f,kind)));}
module.exports={verify};
