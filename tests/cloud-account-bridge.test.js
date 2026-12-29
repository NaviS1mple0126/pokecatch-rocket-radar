'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {nurseryHarness,advancedEggHarness}=require('./native-navigation-harness.cjs');
const {root}=require('./helpers.cjs');
function observe(h){
 vm.runInContext(fs.readFileSync(path.join(root,'cloud-account-epoch.js'),'utf8'),h.native);
 const c=h.namespace.Cloud,subscribers=new Set();c.user={id:'private-A'};
 c.on=cb=>{subscribers.add(cb);return ()=>subscribers.delete(cb)};
 const notify=()=>{for(const cb of subscribers)cb()};
 return {c,notify,set:id=>{c.user=id==null?null:{id};notify()},count:()=>subscribers.size};
}
function arm(h){
 const v=h.bridge.nurseryCycle(['x']),a=h.bridge.nurseryArm(v.scope,[{uid:'x',target:70}],false);
 assert.equal(a.ok,true);return {a,intent:{scope:v.scope,uid:'x',residentUids:v.residents.map(m=>m.uid),eggUids:v.eggs.map(e=>e.uid),hatched:v.hatched}};
}
test('正常 Cloud 通知、同号刷新不反复暂停长期培育；短命消费凭证撤销一次',()=>{
 const h=nurseryHarness(),cloud=observe(h);let candyReset=0,natureReset=0;
 h.native.PCG_CANDY_NATIVE={create:()=>({arm:()=>({ok:true}),disarm:()=>{candyReset++;return {ok:true}}})};
 h.native.PCG_NATURE_NATIVE={create:()=>({arm:()=>({ok:true}),reset(){natureReset++}})};
 const {a,intent}=arm(h);assert.equal(cloud.count(),1);
 h.bridge.candyArm({});h.bridge.natureArm({});cloud.notify();cloud.notify();
 assert.equal(candyReset,0);assert.equal(natureReset,0);
 cloud.set('private-A');cloud.notify();cloud.notify();
 assert.equal(candyReset,1);assert.equal(natureReset,1);
 assert.equal(h.bridge.nurseryReturn(intent,70,a.grant).ok,true);
 assert.deepEqual(h.calls,[['remove','x']]);assert.doesNotMatch(JSON.stringify(h.replies),/private-A/);
});
test('同号登出再登入或换号，即使游戏训练家与存档对象未变化也撤旧培育授权',()=>{
 for(const next of ['private-A','private-B']){
  const h=nurseryHarness(),cloud=observe(h),{a,intent}=arm(h);const original=h.get();
  cloud.set(null);cloud.set(next);assert.equal(h.get(),original);
  assert.equal(h.bridge.nurseryReturn(intent,70,a.grant).called,false);assert.deepEqual(h.calls,[]);
  const fresh=arm(h);assert.equal(h.bridge.nurseryReturn(fresh.intent,70,fresh.a.grant).ok,true);
 }
});
test('同训练家原生重载不继承旧凭证；页面卸载注销观察',()=>{
 const h=nurseryHarness(),cloud=observe(h),{a,intent}=arm(h);
 h.set({...h.get()});
 assert.equal(h.bridge.nurseryReturn(intent,70,a.grant).called,false);assert.deepEqual(h.calls,[]);
 h.pageEvent('pagehide',false);assert.equal(cloud.count(),0);
});
test('原生旧蛋确认迟到时同号认证变化撤旧授权，不重发或孵化',async()=>{
 const h=advancedEggHarness({resolved:false,shiny:false}),cloud=observe(h),game=h.namespace.Game;let finish;
 game.openEgg=uid=>{h.calls.push(['resolve',uid]);return new Promise(r=>{finish=r});};
 const v=h.bridge.nurseryCycle([],true),a=h.bridge.nurseryArm(v.scope,[],true,[],'auto');
 assert.equal(h.bridge.nurseryEggAction(h.intent(v,'resolve'),a.grant).ok,true);
 cloud.set('private-A');finish({ok:true});await new Promise(r=>setImmediate(r));
 const after=h.bridge.nurseryCycle([],true);
 assert.equal(h.bridge.nurseryEggAction(h.intent(after,'collect'),a.grant).called,false);
 assert.equal(h.bridge.nurseryEggAction(h.intent(after,'resolve'),a.grant).called,false);
 assert.deepEqual(h.calls,[['resolve','egg']]);assert.equal(h.get().stats.hatched,3);
});
test('普通路线提交的旧快照在云账号切换时失效；新快照重新核对才可执行',()=>{
 const h=nurseryHarness(),cloud=observe(h);
 h.set({...h.get(),adv:{...h.get().adv,battle:null,pending:null}});
 const old=h.bridge.read(true);assert.equal(old.accountRevision,0);
 const first=h.bridge.commit(0,()=>{cloud.set('private-B');return true;},()=>true);
 assert.equal(first.clicked,false);assert.deepEqual(h.calls,[]);
 assert.equal(h.bridge.read(true).accountRevision,old.accountRevision+1);
 // 新鲜提交仍按原生现有路线和落点保护；凭证作废不是永久禁用。
 const fresh=h.bridge.commit(0,()=>true,()=>true);
 assert.equal(fresh.clicked,true);assert.deepEqual(h.calls,[['go',0]]);
});
test('原生模拟作用域绝不读取或确认前台本地保存',()=>{
 const h=nurseryHarness();let reads=0;
 h.namespace.Game.inSandbox=()=>true;h.native.localStorage.getItem=()=>{reads++;return JSON.stringify(h.get())};
 const ack=h.native.PCG_NATIVE_EXECUTION_COMPAT.localReceipt(h.namespace,h.get(),()=> 'fixture',s=>s.trainer.id);
 assert.equal(ack,false);assert.equal(reads,0);
});
