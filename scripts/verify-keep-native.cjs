// 原包真实 Game/Perf/App，隔离合成账号和替身DOM；不接触真实云存档。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const file=process.argv[2],raw=fs.readFileSync(file),s=fixture();const lab=openHistoricalGame(file,s,{fullModules:true,originalBusiness:true,clockFixture:true});
attach(lab,raw,{holdout:false,modules:['keep-alive-native.js'],beforeProbeExpression:'(()=>{globalThis.activeSleep=true;document.getElementById=k=>k.startsWith("pc-keep-")?{checked:k==="pc-keep-active"?activeSleep:true}:null;document.documentElement={className:"",classList:{toggle(){}}};globalThis.dispatchEvent=()=>true;globalThis.Event=class {constructor(type){this.type=type;}};T.UI.syncCalm=()=>{};T.Perf.set("sleep",120000);return true;})()',probeExpression:'PCG_NATIVE_NAVIGATION.keep("keepStatus")',ready:v=>v?.ready===true&&v.owner===true&&/^[a-f0-9]{64}$/.test(v.build||'')});
const result=lab.runJSON(`(()=>{const N=PCG_NATIVE_NAVIGATION,g=T.Game,v=N.keep('keepStatus'),act=(command,extra={})=>N.keep(command,{scope:v.scope,...extra});const out={start:v};
 const before=JSON.stringify(g.S);if(!Array.isArray(T.Perf?.SLEEPS))throw Error('缺原生休眠设置');
 const p=T.Perf.get('sleep');const record={v:1,scope:v.scope,build:v.build,before:p,applied:0,phase:'prepared'};out.active=act('keepSleep',{on:true,record});out.sleep=T.Perf.get('sleep');
 activeSleep=false;out.restore=act('keepSleep',{on:false,record:{...record,phase:'applied'}});out.restored=T.Perf.get('sleep');
 if(JSON.stringify(g.S)!==before)throw Error('改变游戏存档');
 g.S.candy={run:{}};out.blocked=act('keepSave',{kind:'reload'});delete g.S.candy;
 out.owner=act('keepSave',{scope:'other',kind:'reload'});
 return out;})()`);
assert.equal(result.sleep,0);assert.equal(result.active?.ok,true);assert.equal(result.restore?.ok,true);assert.equal(result.restored,result.start.sleep);
assert.equal(result.blocked?.ok,false);assert.equal(result.owner?.ok,false);
console.log(JSON.stringify({sha:lab.sha,result}));
