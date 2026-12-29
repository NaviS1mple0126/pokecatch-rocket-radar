'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),E=require('../cloud-account-epoch.js');
function cloud(user=null){
 const callbacks=new Set();return {user,on(cb){callbacks.add(cb);return()=>callbacks.delete(cb)},notice(){for(const cb of callbacks)cb()},count(){return callbacks.size}};
}
test('原生普通状态通知不撤授权；公开用户引用变化单独标识，云身份数据不出模块',()=>{
 const c=cloud({id:'private-owner',metadata:{private:'profile'}}),g={S:{trainer:{id:1,since:2}}},ns={Cloud:c,Game:g},rows=[];
 const e=E.create({getNamespace:()=>ns,onChange:x=>rows.push(x)});
 assert.equal(e.sync(),0);c.notice();c.notice();assert.equal(e.sync(),0);assert.equal(c.count(),1);
 c.user={id:'private-owner'};c.notice();assert.equal(e.epoch,1);
 assert.deepEqual(rows[0],{cloudChanged:false,ownerChanged:false,sessionRefChanged:true,saveChanged:false,epoch:1});
 c.notice();c.notice();assert.equal(e.sync(),1);assert.equal(rows.length,1);
 assert.doesNotMatch(JSON.stringify(rows),/private-owner|metadata|profile/);
});
test('用户登出再登录同一个 ID 即使没有桥调用中间态，公开原生通知也能撤旧授权',()=>{
 const c=cloud({id:'A'}),ns={Cloud:c,Game:{S:{trainer:{id:1,since:2}}}},rows=[],e=E.create({getNamespace:()=>ns,onChange:x=>rows.push(x)});
 e.sync();c.user=null;c.notice();c.user={id:'A'};c.notice();assert.equal(e.sync(),2);assert.ok(rows.every(x=>x.ownerChanged));
 c.user={id:'B'};c.notice();assert.equal(e.epoch,3);assert.equal(rows[2].ownerChanged,true);
});
test('同一 trainer 重载或 trainer/since 替换撤旧本地授权；稳定普通通知不增加世代',()=>{
 const c=cloud({id:'A'}),g={S:{trainer:{id:1,since:2}}},ns={Cloud:c,Game:g},rows=[],e=E.create({getNamespace:()=>ns,onChange:x=>rows.push(x)});
 e.sync();g.S={...g.S};assert.equal(e.sync(),1);assert.equal(rows[0].saveChanged,true);c.notice();assert.equal(e.epoch,1);
 g.S.trainer.since=3;c.notice();assert.equal(e.epoch,2);c.notice();assert.equal(e.epoch,2);
 ns.Cloud=cloud({id:'A'});assert.equal(e.sync(),3);assert.equal(c.count(),0);assert.equal(ns.Cloud.count(),1);assert.equal(rows[2].cloudChanged,true);
 e.dispose();assert.equal(ns.Cloud.count(),0);ns.Cloud.notice();assert.equal(e.sync(),3);
});
test('未提供 Cloud.on 或暂不可读，不提取凭据；可通过下一次普通同步发现出现/变化',()=>{
 let ns={Cloud:null,Game:{S:{trainer:{id:1,since:2}}}},rows=[],e=E.create({getNamespace:()=>ns,onChange:x=>rows.push(x)});
 e.sync();assert.equal(e.sync(),0);ns.Cloud={user:{id:'A',get token(){throw Error('never')}}};assert.equal(e.sync(),1);assert.ok(rows[0].ownerChanged);
 ns.Cloud.user={id:'B'};assert.equal(e.sync(),2);assert.ok(rows[1].ownerChanged);
});
