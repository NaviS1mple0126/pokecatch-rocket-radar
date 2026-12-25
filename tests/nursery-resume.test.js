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
 assert.equal((await a.service.enable('a',queue,true,[],'train')).v,4);
});

test('旧前台双队授权升级到后台需重新启用，持久暂停保留',async()=>{
 const a=fixture();const v=await a.service.enable(scope,queue,true,[],'train');
 a.memory['v2.a']={...v,v:3,signature:JSON.stringify({queue,parents:[],mode:'train'})};
 const b=fixture(a.memory),old=await b.service.inspect(scope,queue,[],'train');
 assert.equal(old.active,false);assert.equal(old.v,4);assert.equal((await b.service.enable(scope,queue,true,[],'train')).active,true);
});

test('催蛋作为单独授权写入签名，保底变动暂停恢复，持久记录只存明确原生进度和库存',async()=>{
 const F=require('../nursery-feed'),feed=F.normalize({enabled:true,fruits:{'berry-oran':1}}),parents=[{uid:'d'},{uid:'p'}],a=fixture();
 const s=await a.service.enable(scope,[],false,parents,'breed',feed);
 assert.equal(s.active,true);assert.equal((await a.service.inspect(scope,[],parents,'breed',feed)).active,true);
 const snapshot={scope,observedAt:1000,online:true,activeTab:true,sourceReady:true,nativeActionIdle:true,clockSure:true,settlementIdle:true,modalIdle:true,
  snapshotComplete:true,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true,switchSafe:true,eggCap:2,eggs:[],hatched:0,
  residents:[{uid:'d',level:10,ditto:true,singleGroup:null},{uid:'p',level:10,ditto:false,singleGroup:null,breedingEligible:true}],
  feed:{known:true,dittoUid:'d',parentUids:['p'],progressMs:0,goalMs:14400000,tickMs:1000,gameTime:1000,pendingGifts:0,
  stock:{'berry-oran':2,'berry-pecha':0,'berry-sitrus':0}}};
 const intent=F.plan({scope,enabled:true,mode:'breed',parents,feed},snapshot,1000);
 assert.equal(intent.kind,'feed');await assert.rejects(a.service.prepare(scope,s.session,{...intent,reserve:0},snapshot));
 const pending=await a.service.prepare(scope,s.session,intent,snapshot);assert.equal(pending.intent.berry,'berry-oran');
 assert.equal(pending.intent.feedProof.stock['berry-oran'],2);assert.equal(pending.intent.feedProof.pendingGifts,0);
 const b=fixture(a.memory);const changed=F.normalize({enabled:true,fruits:{'berry-oran':2}});
 assert.equal((await b.service.inspect(scope,[],parents,'breed',changed)).active,false);assert.ok((await b.service.read(scope)).pending);
 await assert.rejects(b.service.enable(scope,[],false,parents,'breed',feed));
});
test('催蛋未独立开关、未配置任何果、非法果键或名单之外均不能持久授权执行',async()=>{
 const F=require('../nursery-feed'),a=fixture(),parents=[{uid:'d'},{uid:'p'}],disabled=F.normalize(),empty=F.normalize({enabled:true});
 await assert.rejects(a.service.enable(scope,[],false,parents,'breed',empty));
 await assert.rejects(a.service.enable(scope,[],false,parents,'breed',{enabled:true,fruits:{'berry-belue':0},fullOnly:false}));
 const r=await a.service.enable(scope,[],false,parents,'breed',disabled);
 const intent={kind:'feed',uid:'d',scope,observedAt:1000,residentUids:[],hatched:0,eggUids:[],mode:'breed',berry:'berry-oran',reserve:0,feedProof:{}};
 await assert.rejects(a.service.prepare(scope,r.session,intent,{scope}));
});
