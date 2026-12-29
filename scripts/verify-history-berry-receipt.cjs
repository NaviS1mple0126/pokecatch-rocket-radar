// 实际原生 Game 的野外果子按钮使用→保存链（合成按钮调用同一原生入口），注入内存配额故障。
// 仅固定历史原包与隔离内存账号，检查真实 live 和已落盘结果，不访问玩家。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs');
const {load}=require('../tests/helpers.cjs'),{runtime:portRuntime}=require('../tests/operation-port-fixture.cjs');
const key='enigma-berry';
function fixture(){return {trainer:{id:42,since:1700000000,name:'synthetic-berry-receipt'},lastTick:1798000000000,money:100000,items:{[key]:2},dex:{},seen:{},buffs:{},stats:{},
 pension:{mons:[],eggs:[]},mons:[],team:[],adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}};}
function faultSetup(){
 const saveKey=T.CONFIG.SAVE_KEY,prior=memoryStorage;let active=false,stored=null,attempts=0;
 memoryStorage=data=>{const storage=prior(data);if(data.has(saveKey)){
  stored=()=>JSON.parse(data.get(saveKey)||'null');const set=storage.setItem;
  storage.setItem=(k,v)=>{if(active&&k===saveKey){attempts++;throw Error('synthetic quota')}return set(k,v)};
 }return storage};
 let rt;try{rt=boot(PCG_OFFLINE_COMPAT.sourceWithoutStartup(raw),save);rt.restore(save);T.Game.save()}finally{memoryStorage=prior}
 globalThis.receiptFixture={live:()=>T.Game.S,persisted:()=>T.SaveWire.unpack(stored()),fail(on){active=on;},state:()=>({time:T.Game.time(),saveFailed:T.Game.saveFailed,savedAt:T.Game.savedAt,attempts}),consume:()=>{const r=T.Game.useBuffBerry('enigma-berry');if(r)T.Game.save();return !!r;},reload(){T.Game.load();return T.Game.S}};
 return receiptFixture.state();
}
async function verify(file,fail){
 const lab=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true}),start=lab.runJSON('('+faultSetup.toString()+')()'),time=start.time;
 const read=()=>lab.runJSON('receiptFixture.live()'),stored=()=>lab.runJSON('receiptFixture.persisted()');
 const nativeScope='1700000000:42|all',mem={},storage={async get(k){return {[k]:structuredClone(mem[k])}},async set(v){Object.assign(mem,structuredClone(v))}};
 const client=require('../operation-client.js').create(portRuntime(storage),{module:'berry'});
 let clicks=0;const cell={disabled:false,getClientRects:()=>[{}],click(){clicks++;assert(lab.runJSON('receiptFixture.consume()'))}};
 class Clock extends Date{static now(){return time}}
 const app=load({Date:Clock,document:{querySelector:s=>s.includes('bag-cell.berry')?cell:s==='#screen-adventure.active'?{}:null,querySelectorAll:()=>[]},setTimeout:fn=>fn(),clearTimeout});
 app.PCG_NATIVE_NAVIGATION.read=read;app.PCG_NATIVE_NAVIGATION.liveScope=()=>nativeScope;app.PCG_SAVE.read=stored;
 const coord=app.PCG_BERRY_ACTIONS.createCoordinator({coordinate:client,storage,read,nativeScope:()=>nativeScope,clock:()=>time});
 lab.runJSON('(receiptFixture.fail('+String(fail)+'),true)');
 const first=await app.PCG_BERRY_ACTIONS.eat(key,()=>true,{coordination:coord,reserve:1});
 const live=read(),disk=stored(),nativeState=lab.runJSON('receiptFixture.state()'),record=await coord.peek();
 const replay=await app.PCG_BERRY_ACTIONS.eat(key,()=>true,{coordination:coord,reserve:1});
 lab.runJSON('(receiptFixture.fail(false),true)');const reload=lab.runJSON('receiptFixture.reload()');
 const out={sha:lab.sha,fail,clicks,ok:first.ok,pending:!!record,replayClicked:replay.clicked,liveCount:live.items[key],storedCount:disk.items[key],reloadedCount:reload.items[key],saveFailed:nativeState.saveFailed,attempts:nativeState.attempts};
 console.log(JSON.stringify(out));if(process.env.PCG_BERRY_FAULT_OBSERVE==='1')return out;
 assert.equal(clicks,1);assert.equal(live.items[key],1);assert.equal(replay.clicked,false);
 if(fail){assert(nativeState.saveFailed&&disk.items[key]===2&&reload.items[key]===2&&!first.ok&&record&&first.pending);}
 else assert(!nativeState.saveFailed&&disk.items[key]===1&&reload.items[key]===1&&first.ok&&!record);
 return out;
}
if(require.main===module)(async()=>{for(const p of process.argv.slice(2)){await verify(p,false);await verify(p,true)}})().catch(e=>{console.error(e.stack);process.exitCode=1});
