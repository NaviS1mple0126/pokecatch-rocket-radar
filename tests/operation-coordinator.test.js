const test=require('node:test'),assert=require('node:assert/strict');
const {create,senderOK,account}=require('../operation-coordinator.js');
const {create:client}=require('../operation-client.js');
const T=require('../trade-session.js'),{runtime,records}=require('./operation-port-fixture.cjs');
const scope='100:200|all',other='100:200|kanto>johto:to';
const job={kind:'post',uid:'u',give:10,want:1,receive:1,tier:0,walletKey:'all',fee:75};
const plan={scope,day:'date',resetAt:100000,maxCost:75,maxLoss:0,maxAttempts:1,allowCancel:false,jobs:[job]};
const record=()=>({v:1,id:'r',plan,jobs:[{...job,index:0,tries:[],state:'queued'}],seq:0,active:true,pending:null});
function fixture(){
 const mem=new Map(),storage={async get(k){return {[k]:structuredClone(mem.get(k))};},async set(o){for(const [k,v] of Object.entries(o))mem.set(k,structuredClone(v));}};
 const service=create({storage,validRecord:T.validRecord,records});return {mem,storage,service,a:client(runtime(storage,service)),b:client(runtime(storage,service)),candy:client(runtime(storage,service),{module:'candy'}),nature:client(runtime(storage,service),{module:'nature'})};
}
const flush=()=>new Promise(r=>setImmediate(r));
test('后台仅接受官方游戏顶层扩展 Port；不同背包归同账号，不存原始锁键',()=>{
 const s={id:'extension',frameId:0,tab:{id:1},url:'https://pokecatch-online.app/'};
 assert.equal(senderOK(s,'extension'),true);
 for(const x of [{...s,frameId:1},{...s,id:'wrong'},{...s,url:'https://another.example/'},{...s,tab:{id:-1}}])assert.equal(senderOK(x,'extension'),false);
 assert.equal(account(scope),account(other));assert.notEqual(account(scope),account('100:201|all'));assert.equal(account('invalid'),null);
});
test('同账号两标签并发申请，仅一个可写；另一背包同样互斥，释放后可接管',async()=>{
 const h=fixture();let unlock,signal;const held=new Promise(r=>{signal=r;});
 const p=h.a.run(scope,async()=>{await h.a.load(scope);signal();await new Promise(r=>{unlock=r});await h.a.save(scope,record());});
 await held;
 assert.equal((await h.b.run(other,()=>assert.fail('不应获取'))).acquired,false);
 assert.equal((await h.b.run('100:201|all',async()=>true)).acquired,true);
 unlock();assert.equal((await p).acquired,true);await flush();
 assert.equal((await h.b.run(scope,async()=>!!await h.b.load(scope))).value,true);
 assert.equal(h.a.alive(scope),false);
});
test('断开期间已开始持久写入先结束再释放；下一页见到真实账本，旧响应不能授权',async()=>{
 const h=fixture();let entered,release;
 const start=new Promise(r=>{entered=r;});const original=h.storage.set;
 h.storage.set=async o=>{entered();await new Promise(r=>{release=r});await original(o);};
 const p=h.a.run(scope,async()=>{await h.a.load(scope);await h.a.save(scope,record());assert.fail('断开后不能成功');});
 await start;const cancelling=h.a.cancel();await flush();let secondDone=false;
 const q=h.b.run(scope,async()=>!!await h.b.load(scope)).then(r=>{secondDone=true;return r;});
 await flush();assert.equal(secondDone,false);release();await cancelling;
 assert.equal((await p).acquired,false);assert.equal((await q).value,true);
});
test('同一事务读取后外部记录变化拒绝覆盖；换账号不能访问原记录',async()=>{
 const h=fixture();const r=await h.a.run(scope,async()=>{
   await h.a.load(scope);h.mem.set('pcg.trade.instant.v1:'+encodeURIComponent(scope),{...record(),id:'new'});
   await assert.rejects(()=>h.a.save(scope,record()),/已变化/);
   await assert.rejects(()=>h.a.load(other),/失效/);
 });assert.equal(r.acquired,true);assert.equal(h.mem.get('pcg.trade.instant.v1:'+encodeURIComponent(scope)).id,'new');
});
test('后台重建后读取持久 sent 记录，只读核实且不能在另一页面重放旧提交',async()=>{
 const h=fixture(),old={...record(),actor:'original-page',pending:{phase:'sent',id:'r:1',index:0,kind:'post',action:1,at:1000,beforeIds:[],walletBefore:900},seq:1};
 await h.a.run(scope,async()=>{await h.a.load(scope);await h.a.save(scope,old);});
 const c=client(runtime(h.storage,create({storage:h.storage,validRecord:T.validRecord}))),calls=[];
 const session=T.create({manualOnly:true,actor:'new-page',coordinate:c,load:s=>c.load(s),save:(s,r)=>c.save(s,r),
   readNative:()=>({scope,now:1000,day:'date',resetAt:100000,ready:true,slots:1,wallets:{all:900},owned:[{uid:'u',id:10,shiny:true,level:10}],offers:[],receipts:[],phase:'confirm',quotas:[{tier:0,available:1}]}),
   arm:r=>{calls.push('arm');return {ok:true,scope:r.scope};},act:()=>{calls.push('act');return {called:true};},disarm:()=>{},now:()=>1000});
 assert.equal(await session.restore(scope),true);await session.pulse();await session.pulse();
 assert.equal(session.state().foreignActive,true);assert.equal(session.state().pending.phase,'sent');assert.deepEqual(calls,[]);
 assert.equal(await session.pause(),true);assert.equal(session.state().foreignActive,false);assert.ok(session.state().pending);assert.deepEqual(calls,[]);
});
test('旧开启托管记录即使还有队列、费用和损失授权，也不会发起新交易',async()=>{
 const h=fixture(),old={...record(),plan:{...plan,maxAttempts:3,maxLoss:75,allowCancel:true,speedMode:true},jobs:[{...job,index:0,tries:[],state:'queued',recurring:true,attemptCap:3}]};
 await h.a.run(scope,async()=>{await h.a.load(scope);await h.a.save(scope,old);});
 const calls=[],session=T.create({manualOnly:true,actor:'new-page',coordinate:h.b,load:s=>h.b.load(s),save:(s,r)=>h.b.save(s,r),now:()=>1000,
 readNative:()=>({scope,now:1000,day:'date',resetAt:100000,ready:true,slots:1,wallets:{all:900},owned:[{uid:'u',id:10,shiny:true,level:10}],offers:[],receipts:[],phase:'idle'}),
 arm:()=>{calls.push('arm');return {ok:true};},act:()=>{calls.push('act');return {called:true};},disarm:()=>{}});
 await session.restore(scope);await session.pulse();assert.equal(await session.dispatch(plan),false);
 assert.equal(session.state().active,false);assert.equal(session.state().jobs[0].state,'failed');assert.deepEqual(calls,[]);
});

test('交易、糖果、性格共用账号互斥，各自仅能操作已注册的账本',async()=>{
 const h=fixture();let release,entered;
 const ready=new Promise(r=>entered=r),held=h.a.run(scope,async()=>{entered();await new Promise(r=>release=r);});
 await ready;assert.equal((await h.candy.run(other,()=>assert.fail())).acquired,false);
 assert.equal((await h.nature.run(scope,()=>assert.fail())).acquired,false);
 release();await held;await flush();
 await h.a.run(scope,async()=>{await h.a.load(scope);await h.a.save(scope,record());});
 const r=await h.candy.run(scope,async()=>{assert.equal(await h.candy.load(scope),null);await assert.rejects(h.candy.save(scope,record()),/记录/);await h.candy.save(scope,null);});
 assert.equal(r.acquired,true);assert.equal(h.mem.get('pcg.trade.instant.v1:'+encodeURIComponent(scope)).id,'r');
 assert.equal(h.mem.get('pcg.candy.pending.v1:'+encodeURIComponent(scope)),null);
 assert.equal((await client(runtime(h.storage,h.service),{module:'history'}).run(scope,()=>assert.fail())).acquired,false);
});

test('培育哈希账本碰撞或缺少账号证明拒绝覆盖；旧长凭证不能释放后来操作',async()=>{
 const R=require('../nursery-resume.js'),{nurseryDomain}=require('../operation-coordinator.js'),h=fixture();
 const collision=nurseryDomain(R,()=>0.125),service=create({storage:h.storage,validRecord:T.validRecord,records:{nursery:collision}}),rt=runtime(h.storage,service);
 const a=client(rt,{module:'nursery'}),b=client(rt,{module:'nursery'}),k=collision.key(scope);
 const valid=s=>({v:4,scope:s,session:'one',signature:R.signature([],[],'train'),active:false,collectEggs:false,pending:null});
 const first=await a.hold(scope);assert.equal(first.acquired,true);await a.load(scope);await a.save(scope,valid(scope));
 await first.release();
 const next=await a.hold(scope);assert.equal(next.acquired,true);await first.release();assert.equal(next.alive(),true);
 assert.equal((await b.hold(scope)).acquired,false);await next.release();
 const different='100:201|all';
 await b.run(different,async()=>{assert.equal((await b.load(different)).scope,scope);await assert.rejects(b.save(different,valid(different)),/无效/);});
 assert.equal(h.mem.get(k).scope,scope);
 h.mem.set(k,null);await b.run(different,async()=>{await b.load(different);await assert.rejects(b.save(different,valid(different)),/无效/);});
 assert.equal(h.mem.get(k),null);
});

test('历史离线回执与扫荡队列只读保留，不会阻塞新功能；旧客户端一律拒绝授权',async()=>{
 const mem={'pcg.offlineAutoCfg.v1':{on:true},'pcg.offlineAutoJob.v2':{owner:'[200,100]',phase:'settle'},'pcg.legendSweepQueue.v1':{v:1,phase:'waiting'}};
 const storage={async get(k){return Object.fromEntries((Array.isArray(k)?k:[k]).map(x=>[x,structuredClone(mem[x])]));},async set(o){Object.assign(mem,structuredClone(o));}};
 const make=()=>runtime(storage,create({storage,validRecord:T.validRecord,records}));
 for(const phase of ['away','retry','settle','return','confirmed','failed']){
   mem['pcg.offlineAutoJob.v2'].phase=phase;
   const before=structuredClone(mem),rt=make();
   for(const module of ['road','candy','nature','berry','nursery'])assert.equal((await client(rt,{module}).run(scope,()=>42)).value,42,module+' '+phase);
   for(const module of ['offline','sweep'])for(const s of [scope,'100:201|all'])assert.equal((await client(rt,{module}).run(s,()=>assert.fail('退役客户端不得执行'))).acquired,false);
   assert.deepEqual(mem,before);
 }
});
test('同一账号现有功能互斥时按端口标明本页、另一标签页或未知来源，交接后再放行',async()=>{
  const {service}=fixture();
  const make=(tab,module)=>client({connect:()=>require('./operation-port-fixture.cjs').pair(service,tab)},{module});
  const held=await make(7,'road').hold(scope);
  assert.ok(held.acquired);
  for(const [tab,place] of [[7,'本页'],[8,'另一标签页'],[undefined,'同账号']]){
    const result=await make(tab,'candy').run(other,()=>assert.fail('占用期间禁止执行'));
    assert.equal(result.busy,true);
    assert.equal(result.reason,place+'正在核实路闪追踪，请稍候');
  }
  await held.release();
  assert.equal((await make(7,'candy').run(scope,()=>42)).value,42);
});
test('旧释放通知不复活旧执行器，即使现有持有者退出',async()=>{
 const h=fixture(),rt=runtime(h.storage,h.service),a=client(rt,{module:'offline'}),b=client(rt,{module:'sweep'});
 const holder=await h.a.hold(scope);let calls=0;
 a.watchRelease(scope,()=>calls++); b.watchRelease(scope,()=>calls++);
 await flush();await holder.release();await flush();
 assert.equal(calls,0);assert.equal((await a.run(scope,()=>assert.fail())).acquired,false);
});

test('原生垫步、糖果和口味方块交替取得同一账号短事务锁，不并发提交、不永久占用',async()=>{
 const h=fixture(),rt=runtime(h.storage,h.service),road=client(rt,{module:'road'}),candy=h.candy,nature=h.nature;
 const calls=[],ordered=[['padding',road],['candy',candy],['nature',nature],['padding',road]];
 for(const [label,owner] of ordered){
  const hold=await owner.hold(scope);assert.equal(hold.acquired,true,label);assert.equal(hold.alive(),true);
  for(const guest of [road,candy,nature].filter(x=>x!==owner)){
   const blocked=await guest.run(other,()=>assert.fail('同账号仍被占用，禁止写入 '+label));assert.equal(blocked.acquired,false,label);
  }
  calls.push(label);await hold.release();await flush();assert.equal(hold.alive(),false);
 }
 assert.deepEqual(calls,['padding','candy','nature','padding']);
 const last=await road.hold(scope);assert.equal(last.acquired,true);await last.release();
});

test('扩展更新时真正存活的旧 WebLock 让现有新事务暂缓；仅等待的旧锁不拦截',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),h=fixture();
 let held=true;
 const context=vm.createContext({navigator:{locks:{query:async()=>({held:held?[{name:'pcg.offline.catch'}]:[],pending:[{name:'pcg.legend.sweep'}]})}},setTimeout,clearTimeout});
 vm.runInContext(fs.readFileSync(require.resolve('../operation-client.js'),'utf8'),context);
 const c=context.PCG_OPERATION_CLIENT.create(runtime(h.storage,h.service),{module:'road'});
 assert.equal((await c.run(scope,()=>assert.fail('旧锁未释放'))).acquired,false);
 held=false;assert.equal((await c.run(scope,()=>42)).value,42);
});

test('持锁页面关闭与后台重建：待核实原地进图账本不丢失，换页只能读取',async()=>{
 const h=fixture(),ports=[];
 const hash=require('../road-shiny.js').hash,scopeKey='pcg.road.pending.v1:'+encodeURIComponent(scope);
 const r={v:1,scope,legacyScope:String(hash('100:200'))+'|all',id:'unknown-road',kind:'road',K:101,chId:1,base:99,chapter:0,node:2,at:100};
 const make=service=>({connect:()=>{const p=require('./operation-port-fixture.cjs').pair(service,9);ports.push(p);return p;}});
 const a=client(make(h.service),{module:'road'}),b=client(make(h.service),{module:'candy'});
 const lease=await a.hold(scope);assert.ok(lease.acquired);assert.equal(await a.load(scope),null);await a.save(scope,r);
 assert.equal((await b.run(scope,()=>assert.fail('不能消费'))).acquired,false);
 ports[0].disconnect();await flush();assert.equal(lease.alive(),false);
 await assert.rejects(a.save(scope,null),/失效/);assert.deepEqual(h.mem.get(scopeKey),r);
 const restarted=create({storage:h.storage,validRecord:T.validRecord,records}),next=client(make(restarted),{module:'road'});
 const res=await next.run(scope,async()=>{
   assert.deepEqual(await next.load(scope),r);
   await assert.rejects(next.save('100:201|all',null),/失效/);
   return true;
 });
 assert.equal(res.value,true);assert.deepEqual(h.mem.get(scopeKey),r);
 const diff=await next.run('100:201|all',()=>next.load('100:201|all'));assert.equal(diff.value,null);
});
test('后台重启等断开之后迟到的异步回调不回报成功，重建许可不继承旧回调',async()=>{
 const h=fixture(),ports=[];let wake,release,calls=0;
 const rt={connect:()=>{const p=require('./operation-port-fixture.cjs').pair(h.service,7);ports.push(p);return p;}};
 const c=client(rt,{module:'road'}),start=new Promise(r=>wake=r);
 const work=c.run(scope,async()=>{wake();await new Promise(r=>release=r);if(c.alive(scope))calls++;return 42;});
 await start;ports[0].disconnect();await flush();assert.equal(c.alive(scope),false);
 release();const result=await work;assert.equal(result.acquired,false);assert.equal(calls,0);
 assert.equal((await c.run(other,()=>++calls)).value,1);
});
test('后台迟到才连接与旧释放通知被拒绝：首次无执行，随后重新取得许可，退役端口关闭',async()=>{
 const h=fixture(),ports=[];let calls=0,wakes=0;const rt={};
 const c=client(rt,{module:'candy'});assert.equal((await c.run(scope,()=>++calls)).acquired,false);
 rt.connect=()=>{const p=require('./operation-port-fixture.cjs').pair(h.service,7);ports.push(p);return p;};
 assert.equal((await c.run(scope,()=>++calls)).value,1);
 const old=client(rt,{module:'offline'});old.watchRelease(scope,()=>wakes++);let disconnected=false;ports.at(-1).onDisconnect.addListener(()=>{disconnected=true;});
 await flush();assert.equal(wakes,0);assert.equal(disconnected,true);
});

test('糖果已发送未核实的原生报价跨后台重建及同账号切页后仍阻止重新消费',async()=>{
 const P=require('../candy-planner.js'),S=require('../candy-session.js'),h=fixture(),uid='test-candy-unknown';
 const zeros=()=>Object.fromEntries(P.ITEMS.map(k=>[k,0]));
 const input={scope,uid,policy:{bigFirst:true,rare:true},reserve:zeros()};
 const quote={...input,target:24,before:{mon:{uid,id:128,shiny:false,level:20,xp:3},stock:{...zeros(),'exp-candy-s':10,[P.RARE]:4}},use:{...zeros(),'exp-candy-s':2,[P.RARE]:3}};
 const saved={v:3,scope,uid,at:100,quote},ports=[],rt={connect:()=>{const p=require('./operation-port-fixture.cjs').pair(h.service,4);ports.push(p);return p;}};
 const first=client(rt,{module:'candy'}),held=await first.hold(scope);assert.equal(held.acquired,true);
 assert.equal(await first.load(scope),null);await first.save(scope,saved);
 // 模拟发出后页面关闭，未知回执的意图持久化，禁止再次进入原生调用。
 ports[0].disconnect();await flush();assert.equal(held.alive(),false);
 const restarted=create({storage:h.storage,validRecord:T.validRecord,records});
 const coordinate=client(runtime(h.storage,restarted),{module:'candy'}),calls=[];
 const session=S.create({storage:h.storage,coordinate,guard:()=>true,lock:()=>({}),unlock(){},planner:P});
 assert.equal(await session.runNative(input,(...args)=>{calls.push(args);assert.fail('未知回执不得重新消费');},()=>true,{target:quote.target,use:quote.use,before:quote.before}),false);
 assert.deepEqual(calls,[]);assert.deepEqual(h.mem.get('pcg.candy.pending.v1:'+encodeURIComponent(scope)),saved);
});
