const test=require('node:test'),assert=require('node:assert/strict'),R=require('../nursery-resume.js');
const queue=[{uid:'x',target:50}],scope='a';
const fixture=(memory={})=>{let n=0;const storage={get:async k=>structuredClone({[k]:memory[k]}),set:async values=>Object.assign(memory,structuredClone(values))};return {memory,storage,service:R.create(storage,s=>'v2.'+s,()=>String(++n))};};
const proof={kind:'remove',uid:'x',scope,observedAt:10,residentUids:['x'],hatched:0,eggUids:[]},before={scope,observedAt:10,residents:[{uid:'x',level:50,ditto:false,singleGroup:null}]};
test('首次仅名单不授权，明确同账号、同名单及独立收蛋授权可恢复',async()=>{
 const a=fixture();assert.equal(await a.service.inspect(scope,queue),null);const r=await a.service.enable(scope,queue,true);
 const b=fixture(a.memory);assert.equal((await b.service.inspect(scope,queue)).session,r.session);assert.equal((await b.service.inspect(scope,queue)).collectEggs,true);
 assert.equal(await b.service.inspect('b',queue),null);assert.equal((await b.service.inspect(scope,[{uid:'x',target:51}])).active,false);
});
test('明确暂停跨刷新保存，旧会话无法改动新授权',async()=>{
 const a=fixture(),r=await a.service.enable(scope,queue,false);assert.equal(await a.service.pause(scope,'wrong'),false);
 assert.equal(await a.service.pause(scope,r.session),true);assert.equal((await fixture(a.memory).service.inspect(scope,queue)).active,false);
});
test('未核实日志禁止重复准备或重新启用，仅匹配操作证据才能核销',async()=>{
 const a=fixture(),r=await a.service.enable(scope,queue,false),p=await a.service.prepare(scope,r.session,proof,before);
 assert.equal((await fixture(a.memory).service.inspect(scope,queue)).pending.id,p.id);
 await assert.rejects(a.service.prepare(scope,r.session,proof,before));await assert.rejects(a.service.enable(scope,queue,false));
 await assert.rejects(a.service.settle(scope,r.session,'wrong'));await a.service.settle(scope,r.session,p.id,true);
 const rec=await a.service.inspect(scope,queue);assert.equal(rec.pending,null);assert.equal(rec.active,false);
});
test('存储故障、损坏记录或不匹配名单均拒绝动作',async()=>{
 const a=fixture(),r=await a.service.enable(scope,queue,false);a.storage.set=async()=>{throw Error('IO');};
 await assert.rejects(a.service.prepare(scope,r.session,proof,before),/IO/);assert.equal((await a.service.read(scope)).pending,null);
 a.memory['v2.a'].pending={id:'bad'};await assert.rejects(a.service.read(scope),/无效/);
});
