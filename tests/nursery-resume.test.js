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
 await assert.rejects(a.service.prepare(scope,r.session,proof,before),{code:'STORAGE'});assert.equal((await a.service.read(scope)).pending,null);
 a.memory['v2.a'].pending={id:'bad'};await assert.rejects(a.service.read(scope),{code:'CORRUPT'});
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
  snapshotComplete:true,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true,switchSafe:true,cap:4,candidates:[],eggCap:2,eggs:[],hatched:0,
  residents:[{uid:'d',level:10,ditto:true,singleGroup:null,groupKnown:true},{uid:'p',level:10,ditto:false,singleGroup:null,groupKnown:true,breedingEligible:true}],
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

test('已暂停未确认日志必须明确核对、同记录令牌和当前实时安全才能解除；解除保持暂停',async()=>{
 const a=fixture(),r=await a.service.enable(scope,queue,true),p=await a.service.prepare(scope,r.session,proof,before);
 await assert.rejects(a.service.enable(scope,queue,false),{code:'PENDING'});let d=await a.service.diagnose(scope);assert.equal(d.kind,'pending');
 await assert.rejects(a.service.acknowledge(scope,d.token,true,queue,[],'train',undefined,true,()=>true),{code:'CHANGED'});
 await a.service.pause(scope,r.session);d=await a.service.diagnose(scope);
 await assert.rejects(a.service.acknowledge(scope,d.token,false,queue,[],'train',undefined,true,()=>true),{code:'RECOVERY'});
 await assert.rejects(a.service.acknowledge(scope,d.token,true,queue,[],'train',undefined,true,()=>false),{code:'RECOVERY'});
 assert.equal((await a.service.read(scope)).pending.id,p.id);
 const cleared=await a.service.acknowledge(scope,d.token,true,queue,[],'train',undefined,true,()=>true);
 assert.equal(cleared.active,false);assert.equal(cleared.pending,null);assert.equal(cleared.collectEggs,true);
 assert.notEqual(cleared.session,r.session);await assert.rejects(a.service.acknowledge(scope,d.token,true,queue,[],'train',undefined,true,()=>true));
 assert.equal((await a.service.enable(scope,queue,true)).active,true);
});
test('损坏本账号记录只可明确解除、账号不一致或记录变化不覆盖',async()=>{
 const a=fixture(),r=await a.service.enable(scope,queue,false);a.memory['v2.a'].pending={bad:true};
 let d=await a.service.diagnose(scope);assert.equal(d.kind,'corrupt');assert.ok(d.token);
 a.memory['v2.a'].pending={bad:'changed'};
 await assert.rejects(a.service.acknowledge(scope,d.token,true,queue,[],'train',undefined,false,()=>true),{code:'CHANGED'});
 d=await a.service.diagnose(scope);const cleared=await a.service.acknowledge(scope,d.token,true,queue,[],'train',undefined,false,()=>true);
 assert.equal(cleared.active,false);assert.equal(cleared.pending,null);
 a.memory['v2.a']={...r,scope:'b'};const foreign=await a.service.diagnose(scope);assert.equal(foreign.kind,'foreign');assert.equal(foreign.token,undefined);
 await assert.rejects(a.service.enable(scope,queue,false),{code:'FOREIGN'});assert.equal(a.memory['v2.a'].scope,'b');
});
test('合法授权和持久证明字段顺序被存储重排时仍通过；无选果提示准确',async()=>{
 const a=fixture(),r=await a.service.enable(scope,queue,true),old=JSON.parse(r.signature);
 a.memory['v2.a'].signature=JSON.stringify({feed:old.feed,mode:old.mode,parents:old.parents,queue:old.queue});
 assert.equal((await a.service.inspect(scope,queue)).active,true);
 const orig=a.storage.set;a.storage.set=async values=>{const sorted=Object.fromEntries(Object.entries(values).map(([k,v])=>[k,Object.fromEntries(Object.entries(v).reverse())]));await orig(sorted);};
 const p=await a.service.prepare(scope,r.session,proof,before);assert.equal((await a.service.read(scope)).pending.id,p.id);
 await a.service.settle(scope,r.session,p.id,true);
 await assert.rejects(a.service.enable(scope,queue,false,[],'train',{enabled:true,fruits:{},fullOnly:false}),{code:'FRUIT'});
});

test('训练移除标记随账号授权跨刷新，禁止再次入驻或达标等其他用途',async()=>{
 const a=fixture(),retired=[{uid:'x',target:99,retireOnly:true}],r=await a.service.enable(scope,retired,false);
 assert.match(r.signature,/retireOnly/);assert.equal((await fixture(a.memory).service.inspect(scope,retired)).active,true);
 await assert.rejects(a.service.prepare(scope,r.session,{...proof,kind:'add',reason:'fill',mode:'train'},before));await assert.rejects(a.service.prepare(scope,r.session,{...proof,reason:'done',mode:'train'},before));
 const p=await a.service.prepare(scope,r.session,{...proof,reason:'retire',mode:'train'},before);assert.equal(p.intent.reason,'retire');
});


test('同名单只读恢复不需要后台排他锁，名单真失配必须重新取锁并暂停',async()=>{
 const a=fixture(),scope='42:123|all',key=s=>'pcg.nursery.session.v2.'+String(require('../road-shiny.js').hash(s));
 const runtime=require('./operation-port-fixture.cjs').runtime(a.storage),C=require('../operation-client.js'),service=R.create(a.storage,key,()=> 'one',C.create(runtime,{module:'nursery'})),other=C.create(runtime,{module:'candy'});
 const r=await service.enable(scope,queue,true),lease=await other.hold(scope);assert.equal(lease.acquired,true);
 assert.equal((await service.inspect(scope,queue)).session,r.session);assert.equal((await service.inspect(scope,queue)).active,true);
 await assert.rejects(service.inspect(scope,[{uid:'x',target:51}]),{code:'BUSY'});assert.equal((await service.read(scope)).active,true);
 await lease.release();assert.equal((await service.inspect(scope,[{uid:'x',target:51}])).active,false);
});


test('其他模块持锁时玩家手停先独立持久记录，刷新不恢复，旧会话禁止调用，新授权才允许',async()=>{
 const a=fixture(),scope='42:123|all',key=s=>'pcg.nursery.session.v2.'+String(require('../road-shiny.js').hash(s));
 const runtime=require('./operation-port-fixture.cjs').runtime(a.storage),C=require('../operation-client.js');let next=0;const service=R.create(a.storage,key,()=>String(++next),C.create(runtime,{module:'nursery'})),other=C.create(runtime,{module:'candy'});
 const original=await service.enable(scope,queue,true),lease=await other.hold(scope);assert.equal(lease.acquired,true);assert.equal(await service.manualPause(scope,original.session),true);
 assert.equal((await service.inspect(scope,queue)).active,false);assert.equal(a.memory[key(scope)].active,true,'原账本等待互斥锁，但明确手停已持久化');
 await lease.release();const old={...proof,scope},snapshot={...before,scope};await assert.rejects(service.prepare(scope,original.session,old,snapshot));
 const current=await service.enable(scope,queue,true);assert.notEqual(current.session,original.session);assert.equal((await service.inspect(scope,queue)).active,true);
});

test('满级占位取回只写入可证明的同账号单次日志，其他名单外居民不取得权限',async()=>{
 const a=fixture(),q=[{uid:'next',target:100}],r=await a.service.enable(scope,q,false,[],'auto');
 const m=(uid,level)=>({uid,id:25,level,ditto:false,singleGroup:null,groupKnown:true,eligible:true,canAdd:true,breedingEligible:true});
 const snap={scope,observedAt:10,residents:[m('max',100),m('unlisted',99)],candidates:[m('next',40)],cap:2,eggs:[],eggCap:4,hatched:0,switchSafe:true,pcSpaceKnown:true,pcFree:1};
 const intent={kind:'remove',uid:'max',scope,observedAt:10,residentUids:['max','unlisted'],hatched:0,eggUids:[],mode:'train',reason:'completed-blocker'};
 await assert.rejects(a.service.prepare(scope,r.session,{...intent,uid:'unlisted'},snap));
 await assert.rejects(a.service.prepare(scope,r.session,intent,{...snap,pcFree:0}));
 const p=await a.service.prepare(scope,r.session,intent,snap);
 const recovered=await fixture(a.memory).service.inspect(scope,q,[],'auto');assert.equal(recovered.pending.id,p.id);assert.equal(recovered.pending.intent.reason,'completed-blocker');
 await assert.rejects(a.service.prepare(scope,r.session,intent,snap));
});

test('新版同槽双胞胎与辅助位证据在调用前持久保留，缺证不准备',async()=>{
 const a=fixture(),r=await a.service.enable(scope,queue,true),C=require('../nursery-cycle.js');
 const snap={scope,observedAt:1000,collectOnly:true,supportUids:['sup'],residents:[{uid:'x',level:50,id:1,ditto:false,singleGroup:null,groupKnown:true}],candidates:[],hatched:3,eggs:[{uid:'egg',ready:true,disposition:'collect',twinUid:'twin'}],cap:4,online:true,activeTab:true,sourceReady:true,clockSure:true,operationIdle:true,trackingIdle:true,offlineIdle:true,modalIdle:true,userIdle:true,snapshotComplete:true,nativeActionIdle:true,settlementIdle:true};
 const i=C.plan({scope,enabled:true,queue,parents:[],collectEggs:true,mode:'train'},snap,1000);
 assert.equal(i.kind,'collect');await assert.rejects(a.service.prepare(scope,r.session,{...i,supportUids:[]},snap));
 const p=await a.service.prepare(scope,r.session,i,snap);assert.equal(p.intent.twinUid,'twin');assert.deepEqual(p.intent.supportUids,['sup']);assert.deepEqual(p.before.supportUids,['sup']);
 assert.equal((await fixture(a.memory).service.inspect(scope,queue)).pending.intent.twinUid,'twin');
 await assert.rejects(a.service.prepare(scope,r.session,i,snap));
});

test('新版催产持久日志绑定辅助位及蛋事件，刷新时不可重放未核实消费',async()=>{
 require('../nursery-targets.js');const C=require('../nursery-cycle.js'),F=require('../nursery-feed.js'),a=fixture(),parents=[{uid:'d',manualDitto:true},{uid:'p'}],feed=F.normalize({enabled:true,fruits:{'berry-oran':1}}),config={scope,enabled:true,queue:[],parents,mode:'breed',collectEggs:false,feed};
 const p={uid:'p',id:4,level:100,ditto:false,singleGroup:null,groupKnown:true},d={uid:'d',id:132,level:100,ditto:true,singleGroup:null,groupKnown:true},snap={scope,observedAt:10,collectOnly:true,guestReady:true,supportUids:['d'],supportSlots:2,supportGroups:[d],layerUids:['p'],residents:[p],candidates:[],hatched:0,eggs:[],cap:4,eggCap:4,switchSafe:true,online:true,activeTab:true,sourceReady:true,clockSure:true,operationIdle:true,trackingIdle:true,offlineIdle:true,modalIdle:true,userIdle:true,snapshotComplete:true,nativeActionIdle:true,settlementIdle:true,feed:{known:true,modern:true,supportUids:['d'],dittoUid:'d',parentUids:['p'],progressMs:14300000,goalMs:14400000,tickMs:10,gameTime:10,stock:{'berry-oran':2,'berry-pecha':0,'berry-sitrus':0},pendingGifts:0,belue:{stock:1,waiting:0}},breeding:{modernForecast:true,actualParentKnown:true,actualParentUid:'p',eggIndex:6,eggs:[],opportunities:[{uid:'p',eggId:4,selectedNow:true,deterministic:true,shiny:false,withBerry:false,eventShinyCount:0,eventTwin:false,capacity:{known:true,remaining:1,familyKey:'4'}}]}};
 const rec=await a.service.enable(scope,[],false,parents,'breed',feed),intent=C.plan(config,snap,10);assert.equal(intent.kind,'feed');
 await assert.rejects(a.service.prepare(scope,rec.session,{...intent,supportUids:['wrong']},snap));
 await assert.rejects(a.service.prepare(scope,rec.session,{...intent,feedProof:{...intent.feedProof,event:{...intent.feedProof.event,index:7}}},snap));
 const prepared=await a.service.prepare(scope,rec.session,intent,snap),recovered=await fixture(a.memory).service.inspect(scope,[],parents,'breed',feed);assert.equal(recovered.pending.id,prepared.id);assert.deepEqual(recovered.pending.intent.feedProof.event,intent.feedProof.event);assert.deepEqual(recovered.pending.intent.supportUids,['d']);await assert.rejects(a.service.prepare(scope,rec.session,intent,snap));
});
