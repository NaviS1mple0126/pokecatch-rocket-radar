'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
require('../native-execution-compat-data.js');const C=require('../native-execution-compat.js');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
// 离线生成自以下完全虚构的源码；测试不执行字符串中的程序。
const source='(()=>{const globalValue=Math.floor(3.8),local=7;function inner(value){const local=value*2;return {local,value:local+globalValue,text:`${local}`,ok:/ab+/.test("ab")}}return inner(local)})()';
const meta={build:'72b71c8af1',count:69,free:['Math'],regex:'NA==',fixed:'JAYI',dual:'Ig==',digest:'09ecc03483965fb724ba5d0dc67057f001465cf4a5ae787b90b1c4c952717380'};
const inspect=x=>C.inspect(x,sha(x),{profiles:[meta],yielding:false});
test('整包合同自动接受不同名字的局部绑定，完整调用及闭包关系不变',async()=>{
 assert.equal(await inspect(source),meta.build);
 const renamed=source.replaceAll('globalValue','outer').replaceAll('inner','run').replace('(value)','(arg)').replace('value*2','arg*2');
 assert.notEqual(sha(renamed),sha(source));assert.equal(await inspect(renamed),meta.build);
 assert.equal(await C.inspect(renamed,sha(source),{profiles:[meta],yielding:false}),null);
});
test('真实规则、属性、正则、模板、外部 API、绑定重指向或简写属性变化全部拒绝',async()=>{
 for(const changed of [source.replace('local=value*2','local=globalValue*2'),source.replace('value*2','value+2'),source.replace('Math.floor','Math.ceil'),source.replace('Math.floor','Date.floor'),source.replace('value:local','other:local'),source.replace('3.8','3.9'),source.replace('/ab+/','/ab-/'),source.replace('`${local}`','`x${local}`'),source.replace('`${local}`','`${globalValue}`'),source.replaceAll('local','renamed'),source.replaceAll('globalValue','local'),source.replace('function inner(value)','function inner(local)'),source.replace('return inner(local)','return inner(globalValue)')]){
  assert.notEqual(changed,source);assert.equal(await inspect(changed),null,changed);
 }
});
function renamedHooks(){
 // 全部使用合成内存和局部时钟，writer 从不访问真实存档。
 let held=false,stopped=false,sandboxed=false,failed=false,stampAt=0,saveState={stats:{}},compressed=false,writes=0;
 const ns={TabLock:{mine:()=>true}},cfg={SAVE_KEY:'synthetic'},cleanup=/^mock/,localStorage={setItem(){writes++;},removeItem(){}};
 const money=()=>0,coins=()=>0,items=()=>0;const stamper=()=>{saveState.earnSince&&(saveState.stats.moneySeen=money()),saveState.coinSince&&(saveState.stats.coinSeen=coins()),saveState.itemSince&&(saveState.stats.itemSeen=items()),saveState.under?.geoSince&&(saveState.stats.geoSeen=[0,1,2,3,4].map(x=>(+saveState.under.geodes?.[x]||0)+(+saveState.under.opened?.[x]||0)))};
 function writer(data){const store=raw=>{try{return localStorage.setItem(cfg.SAVE_KEY,raw),!0}catch(err){return console.warn("Save not written",err?.name||err),!1}};if(!compressed&&store(JSON.stringify(data)))return!0;const packed=JSON.stringify(ns.SaveWire?ns.SaveWire.pack(data):data);if(store(packed))return compressed=!0;try{Object.keys(localStorage).filter(raw=>cleanup.test(raw)).forEach(raw=>localStorage.removeItem(raw))}catch{}return store(packed)&&(compressed=!0)}
 const holder=arg=>{held=arg};function saver(opts){held||stopped||sandboxed||ns.TabLock?.mine()===!1||(stamper(),ns.FriendLend?.keep(),ns.Cloud?.touch(opts?.idle===!0),failed=!writer(saveState),failed||(stampAt=Date.now()))}
 const g={get S(){return saveState},get savedAt(){return stampAt},get saveFailed(){return failed},holdSave:holder,save:saver,writeSave:writer,stampMoney:stamper,moneyHeld:money,coinsHeld:coins,itemsHeld:items};
 return {g,writes:()=>writes,held:()=>held};
}
test('批量保存运行合同：完整 writer、同一 hold 绑定、实际 getter 和账本 helper 关联，未知钩子不调用',()=>{
 const h=renamedHooks(),hooks=C.saveHooks(h.g);assert.ok(hooks);assert.equal(hooks.nativeHold,h.g.holdSave);assert.equal(hooks.nativeSave,h.g.save);assert.equal(h.writes(),0);
 hooks.nativeHold(true);hooks.nativeSave();assert.equal(h.writes(),0);hooks.nativeHold(false);hooks.nativeSave();assert.equal(h.writes(),1);assert.equal(h.g.saveFailed,false);
 for(const mutate of [g=>{g.holdSave=arg=>{other=arg};},g=>{g.writeSave=function writer(){return true;};},g=>{g.stampMoney=()=>{};},g=>{Object.defineProperty(g,'savedAt',{get(){return 0;}});},g=>{g.moneyHeld=function other(){return 0;};},g=>{g.save=function saver(opts){return true;};}]){
  const k=renamedHooks();mutate(k.g);assert.equal(C.saveHooks(k.g),null);assert.equal(k.writes(),0);
 }
});
