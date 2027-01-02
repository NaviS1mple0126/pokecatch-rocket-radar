'use strict';
// 两份已审查原包的独立合成账号；只验证安静页面的原生批量糖，不声称已恢复活动队伍写入。
const fs=require('node:fs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs');
const file=process.argv[2],requestedPage=process.argv.find(a=>a.startsWith('--page='))?.slice(7)||'pokedex',focused=process.argv.includes('--focus'),m={trainer:{id:42,since:1700000000,name:'synthetic-candy-640'},lastTick:1798000000000,wildN:100,money:100000,items:{'rare-candy':4},dex:{},seen:{},buffs:{},stats:{},pension:{mons:[],eggs:[]},mons:[{id:258,uid:'fixtureA',level:20,xp:3,rank:0,shiny:true,reg:'kanto'}],team:[],road:[],adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}};
if(!['map','pokedex','pension'].includes(requestedPage))throw Error('仅支持隔离浏览页地图、图鉴、培育屋');
const l=openHistoricalGame(file,m,{originalBusiness:true,fullModules:true,clockFixture:true});
const actualPage=l.runJSON('(()=>{T.Game.save();try{T.App.show('+JSON.stringify(requestedPage)+')}catch{}return T.App.current})()');
if(actualPage!==requestedPage)throw Error('隔离原生页面未到达 '+requestedPage+' / '+actualPage);
const bridge=attach(l,fs.readFileSync(file),{holdout:false,cacheMode:process.argv.includes('--cold')?'miss':'hit',modules:['save-store.js','cloud-account-epoch.js','nature-forecast.js','nature-native.js','candy-planner.js','candy-native.js'],
 // 仅测试包装官方原生公开入口，发生的每次 show/刷新都记入轨迹；实际 Game.useItem、账本和保存不改。
 beforeProbeExpression:`(()=>{globalThis.growthTrace=[];for(const key of ['show','refresh','refreshHeader']){const raw=T.App[key];if(typeof raw!=='function')throw Error('App 入口缺失 '+key);T.App[key]=function(...args){growthTrace.push([key,...args.map(a=>typeof a==='string'?a:null)]);return raw.apply(this,args);};if(T.App[key]===raw)throw Error('轨迹探针未挂载');}
 globalThis.growthFocus=${focused?'({tagName:"INPUT",type:"search",value:"小火龙",selectionStart:1,selectionEnd:2,selectionDirection:"forward"})':'null'};document.activeElement=growthFocus;
 return document.activeElement===growthFocus&&document.hasFocus()===true;})()`,probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION;return n.candyStatus({scope:n.liveScope(),uid:"fixtureA"})})()',ready:r=>!!r?.mon});
const result=l.runJSON(`(()=>{growthTrace.length=0;const n=PCG_NATIVE_NAVIGATION,g=T.Game,p=PCG_CANDY_PLANNER,scope=n.liveScope(),uid='fixtureA',snapshot=n.candyStatus({scope,uid}),page=T.App.current,options={target:23,reserve:Object.fromEntries(p.ITEMS.map(k=>[k,0])),policy:'saveRare'},use=p.plan(snapshot,options)?.use;
 if(!snapshot.safe||use?.['rare-candy']!==3)throw Error('新版原生用糖方案待核实 '+JSON.stringify({snapshot,use}));
 let a=n.candyArm({scope,uid,snapshot,options,use,wholeRecipe:true});if(!a.ok||a.maxRecipe<3)throw Error('新版批量授权待核实 '+JSON.stringify(a));
 const wrong=n.candyAct({scope,uid:'other',recipe:use,before:snapshot},a.grant);if(wrong.called||g.itemCount('rare-candy')!==4)throw Error('错误目标消费');
 const before=n.candyStatus({scope,uid});a=n.candyArm({scope,uid,snapshot:before,options,use,wholeRecipe:true});if(!a.ok)throw Error('重新授权失败');
 runtime.clock.raidTime=Math.max(runtime.clock.raidTime,Date.now())+200;
 const r=n.candyAct({scope,uid,recipe:use,before},a.grant),disk=runtime.savedCopy(),after=g.getMon(uid);
 if(!r.ok||r.verifiedUse?.['rare-candy']!==3||after.level!==23||g.itemCount('rare-candy')!==1||disk.mons.find(x=>x.uid===uid)?.level!==23||disk.items['rare-candy']!==1||T.App.current!==page)throw Error('新版真实批量回执不符 '+JSON.stringify({r,after,diskStock:disk.items['rare-candy'],page:T.App.current,beforePage:page}));
 if(n.candyAct({scope,uid,recipe:use,before},a.grant).called!==false)throw Error('批量旧授权重发');
 const trace=growthTrace.slice(),focusUnchanged=document.activeElement===growthFocus&&(!growthFocus||growthFocus.value==='小火龙'&&growthFocus.selectionStart===1&&growthFocus.selectionEnd===2&&growthFocus.selectionDirection==='forward');
 if(trace.some(x=>x[0]==='show'||x[0]==='refresh')||growthFocus&&trace.length||!focusUnchanged)throw Error('玩家浏览页或输入受到干扰 '+JSON.stringify({trace,focusUnchanged}));
 return {level:after.level,stock:disk.items['rare-candy'],consumed:r.verifiedUse,screen:page,wrongTargetRejected:true,replayRejected:true,trace,focusUnchanged,focusFixture:!!growthFocus};
})()`);
console.log(JSON.stringify({sha:l.sha,bridge,result}));
// 新版实际普通经验糖和保存故障；授权不重放。
const other=l.runJSON(`(()=>{const n=PCG_NATIVE_NAVIGATION,g=T.Game,p=PCG_CANDY_PLANNER,scope=n.liveScope(),uid='fixtureA',page=T.App.current;
 const s=g.S;s.items['rare-candy']=0;s.items['exp-candy-big']=3;runtime.clock.raidTime=Date.now()-1000;g.save();runtime.clock.raidTime=Math.max(runtime.clock.raidTime,Date.now())+200;
 const before=n.candyStatus({scope,uid}),options={target:24,reserve:Object.fromEntries(p.ITEMS.map(k=>[k,0])),policy:'saveRare'},plan=p.plan(before,options);
 if(!plan||!plan.use['exp-candy-big'])throw Error('新版经验糖方案未确认 '+JSON.stringify({before,plan}));
 const a=n.candyArm({scope,uid,snapshot:before,options,use:plan.use,wholeRecipe:true});if(!a.ok)throw Error('经验糖授权失败');
 runtime.clock.raidTime=Math.max(runtime.clock.raidTime,Date.now())+200;
 const r=n.candyAct({scope,uid,recipe:plan.use,before},a.grant),disk=runtime.savedCopy(),after=g.getMon(uid);
 if(!r.ok||r.verifiedUse?.['exp-candy-big']!==plan.use['exp-candy-big']||disk.items['exp-candy-big']!==3-plan.use['exp-candy-big']||disk.mons.find(x=>x.uid===uid)?.xp!==after.xp||T.App.current!==page)throw Error('经验糖实际回执不符 '+JSON.stringify(r));
 const xpLevel=after.level;if(xpLevel<24)throw Error('经验糖未达原生规划等级');g.getMon(uid).level=20;g.getMon(uid).xp=0;s.items['rare-candy']=2;s.items['exp-candy-big']=0;runtime.clock.raidTime=Date.now()-1000;g.save();runtime.clock.raidTime=Math.max(runtime.clock.raidTime,Date.now())+200;
 const f=n.candyStatus({scope,uid}),opt={...options,target:Math.min(100,g.getMon(uid).level+1)},use=p.plan(f,opt)?.use,grant=n.candyArm({scope,uid,snapshot:f,options:opt,use,wholeRecipe:true});
 if(!grant.ok)throw Error('保存故障前授权失败 '+JSON.stringify(grant));
 const level=g.getMon(uid).level;runtime.clock.raidTime=Math.max(runtime.clock.raidTime,Date.now())+200;runtime.clock.saveDenied=true;
 const denied=n.candyAct({scope,uid,recipe:use,before:f},grant.grant),replay=n.candyAct({scope,uid,recipe:use,before:f},grant.grant);runtime.clock.saveDenied=false;
 if(denied.ok||replay.called||g.itemCount('rare-candy')!==2||g.getMon(uid).level!==level||runtime.savedCopy().items['rare-candy']!==2)throw Error('保存失败仍消费或重发');return {experience:{used:r.verifiedUse,level:xpLevel},failure:{denied,replay,stock:2,page}};
})()`);
console.log(JSON.stringify({other}));
