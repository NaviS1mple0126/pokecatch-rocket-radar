// 官方原包 + 固定等价变异；正式双世界桥、库存、授权、原生保存和重放；不联网、不消费玩家物品。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixtureBytes}=require('./candy-source-fixtures.cjs');
const fixture={trainer:{id:42,since:1700000000,name:'synthetic-candy-adaptive'},lastTick:1798000000000,wildN:100,money:100000,items:{'rare-candy':4},dex:{},seen:{},buffs:{},stats:{},pension:{mons:[],eggs:[]},mons:[{id:258,uid:'fixtureA',level:20,xp:3,rank:0,shiny:true}],team:['fixtureA'],adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}};
function run(file){
 const lab=openHistoricalGame(file,fixture,{originalBusiness:true,fullModules:true,clockFixture:true,candySourceFixture:'candy-alpha'});
 const source=fixtureBytes(fs.readFileSync(file),'candy-alpha');assert.notEqual(lab.referenceSha,lab.sha);
 lab.runJSON('(()=>{T.Game.save();return true})()');
 const probe='(()=>{const n=PCG_NATIVE_NAVIGATION;n.read(true);n.candyInventory({});const r=n.candyStatus({scope:n.liveScope(),uid:"fixtureA"});return r})()';
 const bridge=attach(lab,source,{holdout:false,modules:['save-store.js','cloud-account-epoch.js','nature-forecast.js','nature-native.js','candy-planner.js','candy-native.js'],probeExpression:probe,ready:r=>!!r?.mon});
 const result=lab.runJSON(`(()=>{
 const n=PCG_NATIVE_NAVIGATION,g=T.Game,p=PCG_CANDY_PLANNER,uid='fixtureA',scope=n.liveScope(),eq=(v,msg)=>{if(!v)throw Error(msg)};
 const snap=n.candyStatus({scope,uid}),before=T.App.current,options={target:21,reserve:Object.fromEntries(p.ITEMS.map(k=>[k,0])),policy:'saveRare'},use=p.plan(snap,options)?.use;
 eq(use?.['rare-candy']===1,'原生计划未返回一颗糖');
 const arm=n.candyArm({scope,uid,snapshot:snap,options,use});eq(arm.ok,'未授权 '+JSON.stringify(arm));
 const action={uid,scope,key:'rare-candy',count:1,before:snap};
 const wrong=n.candyAct({...action,uid:'otherMon'},arm.grant);eq(!wrong.called&&g.itemCount('rare-candy')===4,'错误目标调用');
 // 错误意图撤销授权后，重新明确确认同一对象。
 const current=n.candyStatus({scope,uid}),grant=n.candyArm({scope,uid,snapshot:current,options,use});
 eq(grant.ok,'重新授权失败 '+JSON.stringify(grant));runtime.clock.raidTime=Math.max(runtime.clock.raidTime,Date.now())+200;
 const beforeStamp=[g.savedAt,Date.now(),runtime.clock.raidTime];const r=n.candyAct({...action,before:current},grant.grant);eq(r.ok,'用糖失败 '+JSON.stringify({r,beforeStamp,after:[g.savedAt,Date.now(),runtime.clock.raidTime,g.itemCount('rare-candy'),g.getMon(uid).level,g.saveFailed]}));eq(T.App.current===before,'发生切页');
 const disk=T.SaveWire.unpack(runtime.savedCopy());
 eq(g.getMon(uid).level===21&&disk.mons.find(x=>x.uid===uid)?.level===21&&disk.items['rare-candy']===3,'真实原生持久回执不符');
 eq(!n.candyAct(action,grant.grant).called&&g.itemCount('rare-candy')===3,'重发扣糖');
 return {success:true,level:21,stock:3,wrongTargetRejected:true,replayRejected:true,screenUnchanged:true,localReceipt:true};
 })()`);
 return {sha:lab.sha,base:lab.referenceSha,controlledMutation:'candy-alpha',bridge,result};
}
if(require.main===module)for(const p of process.argv.slice(2))console.log(JSON.stringify(run(p)));
