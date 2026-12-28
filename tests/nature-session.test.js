const test=require('node:test'),assert=require('node:assert/strict'),P=require('../nature-planner.js'),S=require('../nature-session.js');
function fixture(coordinated=false){
 let time=4000,safe=true,guard=true,held=false,calls=0,arms=0,uncertain=false,replyReject=false,writeHook=null,actualScope='42:123|all';
 const mon={uid:'one',id:25,baseId:25,td:7,taste:{h:'spa',up:{atk:23},sw:{},n:14},eligible:true};
 let current={scope:actualScope,observedAt:time,sourceReady:true,safe:true,mon,stock:Object.fromEntries(P.ITEMS.map(k=>[k,30])),forecast:[]};
 const backing=new Map(),storage={async get(k){return {[k]:backing.get(k)};},async set(v){for(const [k,x] of Object.entries(v))backing.set(k,JSON.parse(JSON.stringify(x)));for(const x of Object.values(v))writeHook?.(x);}};
 const read=()=>JSON.parse(JSON.stringify({...current,scope:actualScope,safe,observedAt:++time}));
 const ports=require('./operation-port-fixture.cjs'),client=require('../operation-client.js').create,runtime=coordinated?ports.runtime(storage):null,coordinate=runtime?client(runtime,{module:'nature'}):null;
 const notices=[],controller=S.create({read,planner:P,storage,coordinate,guard:own=>guard&&(!held||own),lock:()=>{if(held)return false;held=true;return true;},unlock:()=>{held=false;},now:()=>time,status:s=>notices.push(s.text),
  arm(){arms++;return {ok:true,grant:1,expires:time+100000};},disarm(){},
  act(intent){calls++;if(replyReject)return {available:true,called:false,retryable:true};if(uncertain)return {available:true,called:true,ok:false};
   current={...current,mon:{...current.mon,td:intent.expected.td,taste:intent.expected.taste},stock:intent.expected.stock,...(intent.expected.shop?{shop:intent.expected.shop}:{})};return {called:true,ok:true,uid:intent.uid,item:intent.item,after:read()};}});
 const cfg={enabled:true,scope:actualScope,uid:mon.uid,target:{up:'atk',dn:'spa',boost:.2,td:7},allowRainbow:false,allowFlavor:true,maxRainbow:0,maxFlavor:5,reserveRainbow:0,reserveFlavor:0};
 return {controller,read,cfg,backing,notices,coordinate,blocker:runtime?client(runtime,{module:'candy'}):null,calls:()=>calls,arms:()=>arms,unsafe:()=>{safe=false;},safe:()=>{safe=true;},guard:v=>{guard=v;},advance:n=>{time+=n;},unknown:()=>{uncertain=true;},reject:()=>{replyReject=true;},accept:()=>{replyReject=false;},onWrite:f=>{writeHook=f;},changeTaste:()=>{current.mon.taste.up.atk=22;},stock:(item,value)=>{current.stock[item]=value;},shop:bp=>{current.shop={bp,prices:P.prices};},held:()=>held,switchAccount:()=>{actualScope='99:123|all';}};
}
test('授权可以在暂不安全时排队，安全后只逐颗喂选中口味并在目标达成时停止',async()=>{
 const h=fixture();h.unsafe();assert.equal(await h.controller.start(h.cfg,h.read()),true);assert.equal(h.controller.state().phase,'waiting');
 await h.controller.pulse();assert.equal(h.calls(),0);assert.equal(h.arms(),0);
 h.safe();h.advance(250);await h.controller.pulse();assert.equal(h.arms(),1);assert.equal(h.calls(),1);assert.equal(h.controller.state().phase,'running');
 for(let i=0;i<6&&h.controller.state().phase==='running';i++){h.advance(600);await h.controller.pulse();}
 assert.equal(h.controller.state().phase,'done');assert.ok(h.calls()>=1&&h.calls()<=5);assert.equal(h.controller.state().spentRainbow,0);assert.equal(h.read().stock['mystery-candy'],30);assert.equal(h.read().stock['taste-spicy'],30-h.calls());
});
test('原生未知结果持久记录阻止重复，明确未调用可有界重试',async()=>{
 const h=fixture();h.unknown();await h.controller.start(h.cfg,h.read());await h.controller.pulse();
 assert.equal(h.calls(),1);assert.equal(h.controller.state().phase,'stopped');assert.ok(h.controller.state().blocked);
 h.advance(2000);await h.controller.pulse();assert.equal(h.calls(),1);
 assert.equal(await h.controller.start(h.cfg,h.read()),false);assert.equal(h.calls(),1);
 assert.equal(await h.controller.acknowledge(h.cfg.scope,false),false);assert.equal(await h.controller.acknowledge(h.cfg.scope,true),true);
 const q=fixture();q.reject();await q.controller.start(q.cfg,q.read());for(let i=0;i<3;i++){q.advance(260);await q.controller.pulse();}q.advance(1000);await q.controller.pulse();
 assert.equal(q.calls(),3);assert.equal(q.controller.state().phase,'running');assert.equal(q.controller.state().spentFlavor,0);
 q.accept();q.advance(201);await q.controller.pulse();assert.equal(q.calls(),4);assert.equal(q.controller.state().spentFlavor,1);assert.equal(q.arms(),1);
});
test('等待安全期间切换账号即停止，不调用原生授权或喂食',async()=>{
 const h=fixture();h.unsafe();await h.controller.start(h.cfg,h.read());h.switchAccount();h.safe();h.advance(250);await h.controller.pulse();assert.equal(h.controller.state().phase,'stopped');assert.equal(h.arms(),0);assert.equal(h.calls(),0);
});

test('写入prepared或sent期间短暂路闪临界阻塞，已知未调用即清记录、保留授权并在安全后续作',async()=>{
 for(const stage of ['prepared','sent']){
  const h=fixture();await h.controller.start(h.cfg,h.read());
  h.onWrite(r=>{if(r?.stage===stage)h.guard(false);});
  await h.controller.pulse();
  assert.equal(h.calls(),0);assert.equal(h.held(),false);assert.equal(h.controller.state().phase,'running');
  assert.ok([...h.backing].filter(([k])=>k.startsWith('pcg.nature.pending.')).every(([,v])=>v===null));assert.equal(h.controller.state().spentFlavor,0);
  h.onWrite(null);h.guard(true);h.advance(600);await h.controller.pulse();
  assert.equal(h.calls(),1);assert.equal(h.arms(),1);assert.equal(h.controller.state().spentFlavor,1);
 }
});
test('写入后用户主动暂停依旧立即解除授权，临时等待后个体状态被修改则要求重新确认',async()=>{
 const a=fixture();await a.controller.start(a.cfg,a.read());a.onWrite(r=>{if(r?.stage==='sent')a.controller.stop();});await a.controller.pulse();
 assert.equal(a.calls(),0);assert.equal(a.controller.state().phase,'off');assert.equal(a.held(),false);assert.ok([...a.backing.values()].every(x=>x===null));
 a.onWrite(null);a.advance(10000);await a.controller.pulse();assert.equal(a.calls(),0);
 const b=fixture();await b.controller.start(b.cfg,b.read());b.onWrite(r=>{if(r?.stage==='prepared')b.guard(false);});await b.controller.pulse();
 b.onWrite(null);b.changeTaste();b.guard(true);b.advance(600);await b.controller.pulse();
 assert.equal(b.calls(),0);assert.equal(b.controller.state().phase,'stopped');assert.match(b.notices.at(-1),/重新预演/);
});

test('两次已核实喂食之间无关颜色库存变化可继续；选定颜色外部增减均需重新预演',async()=>{
 for(const changedStock of [0,30,null]){
  const h=fixture();await h.controller.start(h.cfg,h.read());await h.controller.pulse();assert.equal(h.calls(),1);
  h.stock('taste-dry',50);if(changedStock!==null)h.stock('taste-spicy',changedStock);h.advance(600);await h.controller.pulse();
  assert.equal(h.read().stock['taste-dry'],50);
  if(changedStock!==null){assert.equal(h.calls(),1);assert.equal(h.controller.state().phase,'stopped');assert.match(h.notices.at(-1),/重新预演/);
    h.stock('taste-spicy',30);h.advance(600);await h.controller.pulse();assert.equal(h.calls(),1);assert.equal(h.arms(),1);}
  else {assert.equal(h.calls(),2);assert.equal(h.controller.state().phase,'done');assert.equal(h.controller.state().spentFlavor,2);assert.equal(h.arms(),1);}
 }
});


test('已核实的连续喂食仅间隔150ms，最后一颗成功立即完成，无额外一秒等待',async()=>{
 const h=fixture();await h.controller.start(h.cfg,h.read());await h.controller.pulse();
 assert.equal(h.calls(),1);assert.match(h.notices.at(-1),/正在喂食 1/);
 h.advance(100);await h.controller.pulse();assert.equal(h.calls(),1);
 h.advance(50);await h.controller.pulse();assert.equal(h.calls(),2);assert.equal(h.controller.state().phase,'done');
 assert.equal(h.held(),false);assert.ok([...h.backing].filter(([k])=>k.startsWith('pcg.nature.pending.')).every(([,v])=>v===null));
});

test('任务只计本次已核实的购买金额和实际投喂；未知购买不当作已花费',async()=>{
 for(const uncertain of [false,true]){
  const h=fixture(),item=P.ITEM.atk;h.stock(item,0);h.shop(100);
  assert.equal(await h.controller.start({...h.cfg,purchaseCaps:{[item]:2}},h.read()),true);
  if(uncertain)h.unknown();
  for(let i=0;i<8&&h.controller.state().phase==='running';i++){h.advance(200);await h.controller.pulse();}
  const s=h.controller.state();assert.equal(s.phase,uncertain?'stopped':'done');
  assert.equal(s.spentBP,uncertain?0:40);assert.equal(s.spentFlavor,uncertain?0:2);assert.equal(s.spentRainbow,0);
  assert.equal(h.read().shop.bp,100-s.spentBP);assert.equal(h.read().stock[item],0);
 }
});

test('只读历史按范围隔离并限20条，零消耗或中断任务不写入记录',async()=>{
 const h=fixture(),key='pcg.nature.history.v1:'+encodeURIComponent(h.cfg.scope);
 const base={at:1,id:25,baseId:25,td:7,nature:{up:'atk',dn:'spa'},quantity:{rainbow:0,flavor:1},spentBP:0,
   beforeMultipliers:P.multipliers(null),afterMultipliers:P.multipliers(null)};
 h.backing.set(key,{v:1,scope:h.cfg.scope,rows:Array.from({length:20},(_,i)=>({...base,uid:'previous'+i}))});
 const run=async()=>{await h.controller.start(h.cfg,h.read());for(let i=0;i<4&&h.controller.state().phase==='running';i++){h.advance(200);await h.controller.pulse();}};
 await run();const recent=await h.controller.history(h.cfg.scope);
 assert.equal(recent.length,20);assert.equal(recent[0].uid,'one');assert.equal(recent.at(-1).uid,'previous18');
 assert.equal(h.backing.get(key).rows.length,20);recent[0].uid='modified';assert.equal((await h.controller.history(h.cfg.scope))[0].uid,'one');
 await run();assert.equal(h.controller.state().phase,'done');assert.equal(h.controller.state().result,null);assert.equal((await h.controller.history(h.cfg.scope))[1].uid,'previous0');
 h.backing.set(key,{...h.backing.get(key),scope:'other'});assert.deepEqual(await h.controller.history(h.cfg.scope),[]);
});

test('性格执行器同账号被糖果占锁时不喂；释放后正常执行，断开后持久记录不重发',async()=>{
 const h=fixture(true);let release,entered;const ready=new Promise(r=>entered=r),hold=h.blocker.run(h.cfg.scope,async()=>{entered();await new Promise(r=>release=r);});
 await ready;assert.ok(await h.controller.start(h.cfg,h.read()));await h.controller.pulse();assert.equal(h.calls(),0);assert.equal(h.backing.size,0);
 release();await hold;await new Promise(setImmediate);h.advance(300);await h.controller.pulse();assert.equal(h.calls(),1);
 const bad=fixture(true);bad.onWrite(r=>{if(r?.stage==='sent')void bad.coordinate.cancel();});
 assert.ok(await bad.controller.start(bad.cfg,bad.read()));await bad.controller.pulse();assert.equal(bad.calls(),0);assert.ok(bad.controller.state().blocked);
 assert.equal(bad.backing.get('pcg.nature.pending.v1:'+encodeURIComponent(bad.cfg.scope)).stage,'sent');
 bad.advance(500);await bad.controller.pulse();assert.equal(bad.calls(),0);
});
