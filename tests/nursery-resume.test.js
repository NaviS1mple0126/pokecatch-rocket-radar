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

test('双名单顺序与轮换模式属于同一授权，改动任何一项都会停止自动恢复',async()=>{
 const a=fixture(),parents=[{uid:'ditto'},{uid:'p'}],r=await a.service.enable(scope,queue,true,parents,'auto');
 assert.equal((await a.service.inspect(scope,queue,parents,'auto')).active,true);
 assert.equal((await a.service.inspect(scope,queue,[...parents].reverse(),'auto')).active,false);
 const b=fixture();await b.service.enable(scope,queue,true,parents,'auto');
 assert.equal((await b.service.inspect(scope,queue,parents,'train')).active,false);
 const c=fixture();await c.service.enable(scope,queue,true,parents,'auto');
 assert.notEqual(r.signature,R.signature(queue,parents,'train'));
});
test('旧单次收蛋授权升级后不自动扩展至连续或双名单；未确认日志仍在',async()=>{
 const memory={'v2.a':{v:2,scope:'a',session:'legacy',signature:JSON.stringify(queue),active:true,collectEggs:true,pending:null}};
 const a=fixture(memory),r=await a.service.inspect('a',queue,[],'train');
 assert.equal(r.active,false);assert.equal(r.collectEggs,false);
 assert.equal((await a.service.enable('a',queue,true,[],'train')).v,3);
});
