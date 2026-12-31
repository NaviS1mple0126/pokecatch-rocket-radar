const test=require('node:test'),assert=require('node:assert/strict'),E=require('../nursery-executor.js'),R=require('../nursery-resume.js');
const wait=()=>new Promise(r=>setImmediate(r));
const mon=(uid,level,extra={})=>({uid,id:25,level,ditto:false,singleGroup:null,groupKnown:true,eligible:true,canAdd:true,...extra});
function fixture({residents=[mon('x',50)],candidates=[mon('y',10)],eggs=[],badReturn=false,badAdd=false,badFeed=false,duplicates=false,block=false,memory={},unresolved=false,lockMutation=null,eggRejects=[],coordinated=false,armHook=null,onDismiss=null}={}){
  const scope=coordinated?'42:123|all':'test-account';let now=1000,data={scope,cap:4,residents,candidates,eggs,hatched:0,online:true,foreground:true,activeTab:true,nurseryScreen:true,sourceReady:true,nativeActionIdle:true,clockSure:true,settlementIdle:true,modalIdle:!block,snapshotComplete:true,residentPageVisible:true,pcSpaceKnown:true,pcFree:1,eggPageVisible:true,readyEggVisible:true,eggCap:4};
  const actions=[],notices=[],disarmed=[];let locked=false,n=0,readDelay=0,readLag=0;
  const storage={get:async k=>structuredClone({[k]:memory[k]}),set:async values=>Object.assign(memory,structuredClone(values))},key=s=>coordinated?'pcg.nursery.session.v2.'+String(require('../road-shiny.js').hash(s)):'v2.'+s;
  const runtime=coordinated?require('./operation-port-fixture.cjs').runtime(storage):null,client=require('../operation-client.js').create;
  const coordinate=runtime?client(runtime,{module:'nursery'}):null,blocker=runtime?client(runtime,{module:'candy'}):null,other=runtime?R.create(storage,key,()=>String(++n),client(runtime,{module:'nursery'})):null;
  const journal=R.create(storage,key,()=>String(++n),coordinate);
  const make=(uid,kind)=>{const e={dataset:kind==='egg'?{egg:uid}:{uid},isConnected:true,hidden:false,disabled:false,closest:()=>null,hasAttribute:()=>false,matches:()=>false,getClientRects:()=>[{}],getBoundingClientRect:()=>({left:0,top:0,right:20,bottom:20,width:20,height:20}),contains:h=>h===e,
    click(){actions.push([kind,uid]);if(kind==='egg'){data={...data,hatched:data.hatched+1,eggs:data.eggs.filter(x=>x.uid!==uid)};}else {const m=data.candidates.find(x=>x.uid===uid);data={...data,residents:[...data.residents,m],candidates:data.candidates.filter(x=>x.uid!==uid)};}}};return e;};
  let element=null;
  const screen={querySelectorAll(selector){element=selector.includes('pen-eggs')?make(data.eggs.find(x=>x.ready)?.uid,'egg'):make(data.candidates[0]?.uid,'add');return duplicates?[element,element]:[element];}};
  const doc={defaultView:{innerWidth:100,innerHeight:100},addEventListener(){},removeEventListener(){},querySelector:()=>screen,elementFromPoint:()=>element};
  const executor=E.create({doc,journal,coordinate,read:()=>{now+=readDelay;return {...data,observedAt:now-readLag};},guard:own=>({operationIdle:own?locked:!locked,trackingIdle:true,offlineIdle:true}),lock:()=>{if(locked)return false;locked=true;if(lockMutation){data={...data,...lockMutation};lockMutation=null;}return true;},unlock:()=>{locked=false;},
    arm:()=>armHook?armHook(now):({ok:true,grant:12,expires:now+60000}),disarm:g=>disarmed.push(g),clock:()=>now,status:r=>notices.push(r),
    eggAction(intent){if(eggRejects.length)return eggRejects.shift();actions.push([intent.kind,intent.uid]);
      if(intent.kind==='resolve'&&!unresolved)data={...data,eggs:data.eggs.map(e=>e.uid===intent.uid?{...e,disposition:'collect'}:e)};
      else if(intent.kind==='collect')data={...data,hatched:data.hatched+1,eggs:data.eggs.filter(e=>e.uid!==intent.uid)};
      return {called:true,ok:true,uid:intent.uid};},
    dismissResult:onDismiss||(()=>({ok:false})),
    feedAction(intent){actions.push(['feed',intent.berry]);if(badFeed)return {called:true,ok:false};
      const proof=data.feed;if(intent.berry==='belue-berry')data={...data,feed:{...proof,belue:{stock:proof.belue.stock-1,waiting:proof.belue.waiting+1}}};
      else data={...data,feed:{...proof,progressMs:proof.progressMs+300000,stock:{...proof.stock,[intent.berry]:proof.stock[intent.berry]-1}}};
      return {called:true,ok:true,uid:intent.uid,berry:intent.berry};},
    addResident(intent,grant){if(duplicates)return {called:false,ok:false};actions.push(['add',intent.uid]);if(badAdd)return {called:true,ok:false};const m=data.candidates.find(x=>x.uid===intent.uid);
      data={...data,residents:[...data.residents,m],candidates:data.candidates.filter(x=>x.uid!==intent.uid)};return {called:true,ok:true,uid:intent.uid};},
    returnResident(intent,target,grant){actions.push(['remove',intent.uid,target,grant]);if(badReturn)return {called:true,ok:false};const m=data.residents.find(x=>x.uid===intent.uid);data={...data,candidates:[...data.candidates,m],residents:data.residents.filter(x=>x.uid!==intent.uid)};return {called:true,ok:true,uid:intent.uid};}});
  return {executor,journal,memory,actions,notices,disarmed,coordinate,blocker,other,scope,async advance(ms=1001){now+=ms;executor.pulse();await wait();},data:()=>data,mutate:v=>{data={...data,...v};},locked:()=>locked,readTiming:(delay,lag=0)=>{readDelay=delay;readLag=lag;},
    async enable(queue,eggs=false){executor.edit(scope,queue);const record=await journal.enable(scope,queue,eggs);return executor.enable(scope,eggs,record);}};
}
test('明确授权且先保存证明，达标取回后入驻下一只，不触碰其它个体',async()=>{
  const h=fixture(),e=h.executor,q=[{uid:'x',target:50},{uid:'y',target:100}];e.edit('test-account',q);
  assert.equal(e.enable('test-account',false,null),false);await h.advance();assert.deepEqual(h.actions,[]);
  assert.equal(await h.enable(q),true);await h.advance();assert.deepEqual(h.actions,[]);
  assert.equal((await h.journal.read('test-account')).pending.intent.uid,'x');
  await h.advance();assert.deepEqual(h.actions,[['remove','x',50,12]]);assert.equal(h.locked(),true);
  await h.advance();assert.equal(h.locked(),false);assert.equal((await h.journal.read('test-account')).pending,null);
  await h.advance();assert.equal(h.actions.length,1);await h.advance();assert.deepEqual(h.actions,[['remove','x',50,12],['add','y']]);
  await h.advance();assert.equal(h.locked(),false);assert.equal(h.data().residents[0].uid,'y');
});
test('返回错误、过期、模态、重复DOM、账号变化均停止或不执行',async()=>{
  const bad=fixture({badReturn:true});await bad.enable([{uid:'x',target:50}]);await bad.advance();await bad.advance();await bad.advance();
  assert.deepEqual(bad.actions,[['remove','x',50,12]]);assert.equal(bad.executor.state().phase,'stopped');assert.equal(bad.locked(),false);
  assert.equal((await bad.journal.read('test-account')).active,false);assert.ok((await bad.journal.read('test-account')).pending);
  await assert.rejects(bad.journal.enable('test-account',[{uid:'x',target:50}],false));
  for(const config of [{duplicates:true,residents:[]},{block:true},{residents:[]}]){
    const h=fixture(config);await h.enable([{uid:'y',target:100}]);if(!config.block&&!config.duplicates)h.mutate({scope:'other'});
    await h.advance();await h.advance();assert.deepEqual(h.actions,[]);assert.equal(h.locked(),false);
  }
  const expired=fixture();await expired.enable([{uid:'x',target:50}]);await expired.advance(60001);assert.deepEqual(expired.actions,[]);
});
test('收蛋独立授权，先核实实际结果再连续收取、每次单独持久证明',async()=>{
  const a=fixture({residents:[],candidates:[],eggs:[{uid:'skip',ready:true,visible:true,disposition:'skip'},{uid:'egg1',ready:true,visible:true,disposition:'resolve'},{uid:'egg2',ready:true,visible:true,disposition:'collect'}]});a.executor.edit('test-account',[]);
  assert.equal(a.executor.enable('test-account',false,null),false);await a.advance();assert.deepEqual(a.actions,[]);
  await a.enable([],true);
  for(const [kind,uid] of [['resolve','egg1'],['collect','egg1'],['collect','egg2']]){
    await a.advance();const pending=(await a.journal.read('test-account')).pending;assert.equal(pending.intent.kind,kind);assert.equal(pending.intent.uid,uid);
    await a.advance();assert.deepEqual(a.actions.at(-1),[kind,uid]);
    await a.advance();assert.equal((await a.journal.read('test-account')).pending,null);assert.equal(a.executor.state().phase,'armed');
  }
  await a.advance();assert.deepEqual(a.actions,[['resolve','egg1'],['collect','egg1'],['collect','egg2']]);assert.equal(a.data().eggs[0].uid,'skip');assert.equal(a.locked(),false);
  const fresh=fixture({residents:[mon('x',50)]});fresh.executor.edit('test-account',[{uid:'x',target:50}]);await fresh.advance();assert.deepEqual(fresh.actions,[]);
});
test('只读尚未知的就绪蛋等待，不撤销授权；获真实结果后一次收取',async()=>{
 const a=fixture({residents:[],candidates:[],eggs:[{uid:'egg',ready:true,visible:true,disposition:'unknown'}]});
 await a.enable([],true);await a.advance();assert.equal(a.executor.state().phase,'armed');assert.deepEqual(a.actions,[]);
 assert.equal((await a.journal.read('test-account')).active,true);assert.equal((await a.journal.read('test-account')).pending,null);
 a.mutate({eggs:[{uid:'egg',ready:true,disposition:'collect'}]});for(let i=0;i<5;i++)await a.advance();assert.deepEqual(a.actions,[['collect','egg']]);
});
test('准备后暂停，在操作之前清除已知未执行的记录；后台只等待',async()=>{
  const h=fixture();await h.enable([{uid:'x',target:50}]);await h.advance();assert.equal(h.actions.length,0);
  h.mutate({nativeActionIdle:false});await h.advance();assert.equal(h.actions.length,0);assert.ok((await h.journal.read('test-account')).pending);
  await h.executor.disable();await h.advance();assert.equal(h.actions.length,0);const r=await h.journal.read('test-account');assert.equal(r.active,false);assert.equal(r.pending,null);
});
test('其它会话已暂停持久授权时，原会话即使持有准备记录也不再执行动作',async()=>{
 const h=fixture();await h.enable([{uid:'x',target:50}]);await h.advance();
 await h.journal.pauseCurrent('test-account');await h.advance();assert.equal(h.actions.length,0);
 assert.equal((await h.journal.read('test-account')).active,false);
});

test('已发起原生实际确认但结果未知，持久日志保持并禁止再次发起',async()=>{
 const a=fixture({residents:[],candidates:[],unresolved:true,eggs:[{uid:'egg',ready:true,visible:true,disposition:'resolve'}]});
 await a.enable([],true);await a.advance();await a.advance();assert.deepEqual(a.actions,[['resolve','egg']]);
 await a.advance(30001);assert.equal(a.executor.state().phase,'stopped');
 const r=await a.journal.read('test-account');assert.equal(r.active,false);assert.equal(r.pending.intent.kind,'resolve');
 await a.advance();assert.deepEqual(a.actions,[['resolve','egg']]);await assert.rejects(a.journal.enable('test-account',[],true));
});

test('离屏入驻在持久记录后才调用一次，未知结果保留日志并禁止重试',async()=>{
 const h=fixture({residents:[],candidates:[mon('off',10,{buttonVisible:false})],badAdd:true});await h.enable([{uid:'off',target:100}]);
 await h.advance();assert.deepEqual(h.actions,[]);assert.equal((await h.journal.read('test-account')).pending.intent.kind,'add');
 await h.advance();assert.deepEqual(h.actions,[['add','off']]);await h.advance();
 assert.equal(h.executor.state().phase,'stopped');assert.ok((await h.journal.read('test-account')).pending);await assert.rejects(h.journal.enable('test-account',[{uid:'off',target:100}],false));
});

test('后台跨页直接运行，无需按钮或页面切换；原生准备中等待，再恢复',async()=>{
 const h=fixture({residents:[],candidates:[mon('offscreen',10)]});
 h.mutate({foreground:false,nurseryScreen:false,residentPageVisible:false,eggPageVisible:false,nativeActionIdle:false});
 await h.enable([{uid:'offscreen',target:99}]);await h.advance();assert.deepEqual(h.actions,[]);
 h.mutate({nativeActionIdle:true});await h.advance();assert.ok((await h.journal.read('test-account')).pending);
 await h.advance();assert.deepEqual(h.actions,[['add','offscreen']]);await h.advance();
 assert.equal(h.executor.state().phase,'armed');assert.equal(h.data().residents[0].uid,'offscreen');
});

function feedFixture(badFeed=false,shiny=false){
 const F=require('../nursery-feed'),d=mon('d',10,{ditto:true}),p=mon('p',20,{breedingEligible:true}),
  h=fixture({residents:[d,p],candidates:[],badFeed}),parents=[{uid:'d'},{uid:'p'}],feed=F.normalize(shiny?{shinyReserve:2}:{enabled:true,fruits:{'berry-oran':0}});
 h.mutate({sourceReady:true,nativeActionIdle:true,switchSafe:true,feed:{known:true,...(shiny?{belue:{stock:3,waiting:0}}:{}),dittoUid:'d',parentUids:['p'],progressMs:0,goalMs:14400000,tickMs:1000,gameTime:1000,pendingGifts:0,
  stock:{'berry-oran':1,'berry-pecha':0,'berry-sitrus':0}}});
 return {...h,async begin(){assert.equal(h.executor.edit('test-account',[],parents,'breed',feed),true);
  const record=await h.journal.enable('test-account',[],false,parents,'breed',feed);assert.equal(h.executor.enable('test-account',false,record),true);}};
}
test('催蛋独立持久授权、原生调用前有单次库存证明，确认精确消耗后继续监测',async()=>{
 const h=feedFixture();await h.begin();await h.advance();
 assert.deepEqual(h.actions,[]);const rec=await h.journal.read('test-account');assert.equal(rec.pending.intent.kind,'feed');
 assert.equal(rec.pending.intent.feedProof.stock['berry-oran'],1);
 await h.advance();assert.deepEqual(h.actions,[['feed','berry-oran']]);await h.advance();
 assert.equal((await h.journal.read('test-account')).pending,null);assert.equal(h.executor.state().phase,'armed');
 await h.advance();assert.equal(h.actions.length,1);assert.equal(h.data().feed.stock['berry-oran'],0);
});
test('催蛋结果未知时保留未确认库存记录且不重试；未执行证明过期只安全重算',async()=>{
 const bad=feedFixture(true);await bad.begin();await bad.advance();await bad.advance();await bad.advance();
 assert.deepEqual(bad.actions,[['feed','berry-oran']]);assert.equal(bad.executor.state().phase,'stopped');
 assert.equal((await bad.journal.read('test-account')).pending.intent.kind,'feed');
 const stale=feedFixture();await stale.begin();await stale.advance();await stale.advance(10001);await stale.advance();
 assert.deepEqual(stale.actions,[]);assert.equal(stale.executor.state().phase,'armed');
});

test('原生明确预检拒绝没有实际调用时清理日志并暂停，重新开始不再被误拦',async()=>{
 const a=fixture({residents:[],duplicates:true});await a.enable([{uid:'y',target:100}]);await a.advance();
 assert.equal((await a.journal.read('test-account')).pending.intent.kind,'add');await a.advance();await a.advance();
 assert.deepEqual(a.actions,[]);assert.equal(a.executor.state().phase,'stopped');assert.equal(a.locked(),false);
 const rec=await a.journal.read('test-account');assert.equal(rec.pending,null);assert.equal(rec.active,false);
 assert.match(a.notices.at(-1).text,/明确未执行/);
 assert.equal(await a.enable([{uid:'y',target:100}]),true);
});

test('原生数据暂缺或就绪蛋自然变化发生在发送前时等待并重规划，不停止、不重复收蛋',async()=>{
 const a=fixture({residents:[],candidates:[],eggs:[{uid:'egg1',ready:true,disposition:'collect'}]});
 await a.enable([],true);await a.advance();
 assert.equal((await a.journal.read('test-account')).pending.intent.uid,'egg1');
 a.mutate({scope:null,sourceReady:false});await a.advance();assert.deepEqual(a.actions,[]);
 assert.equal(a.executor.state().phase,'armed');assert.ok((await a.journal.read('test-account')).pending);
 a.mutate({scope:'test-account',sourceReady:true,eggs:[{uid:'egg2',ready:true,disposition:'collect'}],hatched:1});
 await a.advance();assert.deepEqual(a.actions,[]);assert.equal((await a.journal.read('test-account')).pending,null);
 assert.equal(a.executor.state().phase,'armed');
 await a.advance();assert.equal((await a.journal.read('test-account')).pending.intent.uid,'egg2');
 await a.advance();await a.advance();assert.deepEqual(a.actions,[['collect','egg2']]);
 assert.equal(a.executor.state().phase,'armed');assert.equal((await a.journal.read('test-account')).pending,null);
});

test('持续普通野怪战斗中只允许确认与收蛋；蛋后等待严格正常时机才取回成员',async()=>{
 const h=fixture({residents:[mon('x',50)],candidates:[mon('y',10)],eggs:[{uid:'egg1',ready:true,disposition:'resolve'}]});
 h.mutate({nativeActionIdle:false,settlementIdle:false,eggActionIdle:true,eggSettlementIdle:true});
 await h.enable([{uid:'x',target:50},{uid:'y',target:100}],true);
 for(let n=0;n<8;n++)await h.advance();
 assert.deepEqual(h.actions,[['resolve','egg1'],['collect','egg1']]);
 assert.equal(h.executor.state().phase,'armed');assert.equal(h.locked(),false);
 h.mutate({nativeActionIdle:true,settlementIdle:true});
 await h.advance();await h.advance();await h.advance();
 assert.deepEqual(h.actions.at(-1),['remove','x',50,12]);
});
test('缺任何原生收蛋专用安全字段不宽松，训练/催蛋在普通战斗中不会执行',async()=>{
 const h=fixture({residents:[],candidates:[],eggs:[{uid:'egg1',ready:true,disposition:'collect'}]});
 h.mutate({nativeActionIdle:false,settlementIdle:false,eggActionIdle:true});
 await h.enable([],true);for(let n=0;n<4;n++)await h.advance();assert.deepEqual(h.actions,[]);
 const f=feedFixture();f.mutate({nativeActionIdle:false,settlementIdle:false,eggActionIdle:true,eggSettlementIdle:true});await f.begin();
 for(let n=0;n<4;n++)await f.advance();assert.deepEqual(f.actions,[]);
});

test('收蛋专用安全字段在日志准备后或取得共享锁瞬间撤销，均不会调用原生',async()=>{
 const egg={uid:'egg1',ready:true,disposition:'collect'};
 for(const duringLock of [false,true]){
   const h=fixture({residents:[],candidates:[],eggs:[egg],lockMutation:duringLock?{eggSettlementIdle:false}:null});
   h.mutate({nativeActionIdle:false,settlementIdle:false,eggActionIdle:true,eggSettlementIdle:true});
   await h.enable([],true);await h.advance();assert.ok((await h.journal.read('test-account')).pending);
   if(!duringLock)h.mutate({eggSettlementIdle:false});
   await h.advance();assert.deepEqual(h.actions,[]);assert.equal(h.locked(),false);
   assert.equal(h.executor.state().phase,'armed');
   h.mutate({eggSettlementIdle:true});
   for(let n=0;n<5;n++)await h.advance();
   assert.deepEqual(h.actions,[['collect','egg1']]);assert.equal((await h.journal.read('test-account')).pending,null);
 }
});

test('原生明确未调用且专用重试标志时清日志、冷却后重规划；重复三次延长等待后自动恢复',async()=>{
 const egg={uid:'egg',ready:true,disposition:'collect'},reply={available:true,called:false,retryable:true,reason:'现场短暂变化'};
 const h=fixture({residents:[],candidates:[],eggs:[egg],eggRejects:[reply]});await h.enable([],true);
 await h.advance();await h.advance();assert.equal(h.executor.state().phase,'armed');
 assert.equal((await h.journal.read('test-account')).pending,null);assert.deepEqual(h.actions,[]);
 await h.advance(1000);assert.equal((await h.journal.read('test-account')).pending,null);
 await h.advance(501);assert.ok((await h.journal.read('test-account')).pending);
 await h.advance();await h.advance();assert.deepEqual(h.actions,[['collect','egg']]);
 assert.equal(h.executor.state().phase,'armed');
 const repeat=fixture({residents:[],candidates:[],eggs:[egg],eggRejects:[reply,reply,reply]});await repeat.enable([],true);
 for(let i=0;i<6;i++)await repeat.advance(1600);
 assert.equal(repeat.executor.state().phase,'armed');assert.deepEqual(repeat.actions,[]);
 assert.equal((await repeat.journal.read('test-account')).pending,null);
 assert.match(repeat.notices.at(-1).text,/15秒后再检查/);
 await repeat.advance(14000);assert.deepEqual(repeat.actions,[]);assert.equal((await repeat.journal.read('test-account')).pending,null);
 await repeat.advance(1001);await repeat.advance();await repeat.advance();
 assert.deepEqual(repeat.actions,[['collect','egg']]);assert.equal(repeat.executor.state().phase,'armed');
});
test('仅原因文本像暂时变化、无专用标志或已经调用的未知结果均禁止自动重试',async()=>{
 const egg={uid:'egg',ready:true,disposition:'collect'};
 for(const reply of [{available:true,called:false,reason:'现场短暂变化'},{available:true,called:true,retryable:true,ok:false}]){
   const h=fixture({residents:[],candidates:[],eggs:[egg],eggRejects:[reply]});await h.enable([],true);
   await h.advance();await h.advance();
   assert.equal(h.executor.state().phase,'stopped');assert.deepEqual(h.actions,[]);
   assert.equal(!!(await h.journal.read('test-account')).pending,reply.called);
   await h.advance(5000);assert.deepEqual(h.actions,[]);
 }
});

test('原生读取跨过毫秒边界时使用返回后的时钟，取回、入驻及确认均不误判数据过期',async()=>{
  const h=fixture();h.readTiming(3);
  assert.equal(await h.enable([{uid:'x',target:50},{uid:'y',target:100}]),true);
  for(let i=0;i<7;i++)await h.advance();
  assert.deepEqual(h.actions,[['remove','x',50,12],['add','y']]);
  assert.equal(h.executor.state().phase,'armed');assert.equal(h.locked(),false);
  const r=await h.journal.read('test-account');assert.equal(r.active,true);assert.equal(r.pending,null);
  assert.ok(!h.notices.some(x=>x.text==='数据过期'));
});
test('旧快照不撤销托管、不执行操作；新快照恢复后收蛋仅一次，确认时的旧数据不能当成冲突',async()=>{
  const h=fixture({residents:[],candidates:[],eggs:[{uid:'egg',ready:true,disposition:'collect'}]});
  await h.enable([],true);h.readTiming(3,2500);
  await h.advance();assert.equal(h.executor.state().phase,'armed');assert.equal((await h.journal.read('test-account')).active,true);
  assert.deepEqual(h.actions,[]);assert.match(h.notices.at(-1).text,/等待实时数据恢复/);
  h.readTiming(3);await h.advance();await h.advance();assert.deepEqual(h.actions,[['collect','egg']]);
  h.readTiming(3,2000);await h.advance(4000);
  assert.equal(h.executor.state().phase,'armed');assert.equal(h.locked(),true);assert.ok((await h.journal.read('test-account')).pending);
  h.readTiming(3);await h.advance();assert.equal(h.locked(),false);assert.equal((await h.journal.read('test-account')).pending,null);
  assert.equal(h.executor.state().phase,'armed');assert.deepEqual(h.actions,[['collect','egg']]);
});
test('已调用原生但一直得不到新鲜结果仍在核实期限后安全停止，绝不重复收蛋',async()=>{
  const h=fixture({residents:[],candidates:[],eggs:[{uid:'egg',ready:true,disposition:'collect'}]});
  await h.enable([],true);await h.advance();await h.advance();assert.deepEqual(h.actions,[['collect','egg']]);
  h.readTiming(3,2500);await h.advance(12001);assert.equal(h.executor.state().phase,'stopped');
  const r=await h.journal.read('test-account');assert.equal(r.active,false);assert.ok(r.pending);
  h.readTiming(3);await h.advance();assert.deepEqual(h.actions,[['collect','egg']]);
});

test('原生短期会话到期后，同账号同名单仍明确托管且无待核实操作时续接；已暂停不续接',async()=>{
 const h=fixture(),q=[{uid:'x',target:50}];await h.enable(q);
 const record=await h.journal.read('test-account');await h.advance(60001);assert.deepEqual(h.actions,[]);
 assert.equal(h.executor.state().phase,'armed');assert.ok(h.executor.state().expires>61001);
 assert.equal((await h.journal.read('test-account')).session,record.session);
 for(let i=0;i<4;i++)await h.advance();assert.deepEqual(h.actions,[['remove','x',50,12]]);
 const p=fixture();await p.enable(q);await p.journal.pauseCurrent('test-account');
 await p.advance(60001);assert.equal(p.executor.state().phase,'stopped');assert.deepEqual(p.actions,[]);
});

test('靛莓果托管与持久操作日志贯通，升级不会授予消费，已预存和库存保留都不再消费',async()=>{
 const h=feedFixture(false,true);await h.begin();await h.advance();
 const pending=(await h.journal.read('test-account')).pending;
 assert.equal(pending.intent.berry,'belue-berry');assert.deepEqual(pending.intent.feedProof.belue,{stock:3,waiting:0});
 await h.advance();await h.advance();await h.advance();
 assert.deepEqual(h.actions,[['feed','belue-berry']]);assert.equal((await h.journal.read('test-account')).pending,null);
 assert.deepEqual(h.data().feed.belue,{stock:2,waiting:1});
 h.mutate({feed:{...h.data().feed,belue:{stock:2,waiting:0}}});await h.advance();await h.advance();
 assert.equal(h.actions.length,1);assert.equal(h.executor.state().phase,'armed');
});

test('跨模块占锁时培育不准备，完整收蛋结算期间另一标签不能喂糖或清除待核实记录',async()=>{
 const h=fixture({coordinated:true,residents:[],candidates:[],eggs:[{uid:'egg',ready:true,visible:true,disposition:'collect'}]});
 assert.ok(await h.enable([],true));await wait();
 const busy=await h.blocker.hold(h.scope);assert.equal(busy.acquired,true);
 await h.advance();assert.deepEqual(h.actions,[]);assert.equal((await h.journal.read(h.scope)).pending,null);
 await busy.release();await h.advance(2000);
 const r=await h.journal.read(h.scope);assert.ok(r.pending);assert.equal(r.pending.intent.uid,'egg');
 await assert.rejects(h.other.settle(h.scope,r.session,r.pending.id,true),{code:'BUSY'});
 await assert.rejects(h.other.pauseCurrent(h.scope),{code:'BUSY'});
 assert.equal((await h.blocker.run(h.scope,()=>assert.fail('不能跨过异步核实'))).acquired,false);
 await h.advance();assert.deepEqual(h.actions,[['collect','egg']]);
 assert.equal((await h.blocker.run(h.scope,()=>assert.fail('不能跨过结算'))).acquired,false);
 await h.advance();assert.equal((await h.journal.read(h.scope)).pending,null);
 assert.equal((await h.blocker.run(h.scope,()=>true)).value,true);
 await h.advance();assert.deepEqual(h.actions,[['collect','egg']]);
});
test('持久准备后或原生发送后断开：保留本次意图，不重做，另一标签不猜测恢复',async()=>{
 for(const send of [false,true]){
  const h=fixture({coordinated:true,residents:[],candidates:[],eggs:[{uid:'egg',ready:true,visible:true,disposition:'collect'}]});
  await h.enable([],true);await h.advance();const before=await h.journal.read(h.scope);assert.ok(before.pending);
  if(send){await h.advance();assert.equal(h.actions.length,1);}
  await h.coordinate.cancel();await h.advance();await wait();
  assert.equal(h.executor.phase,'stopped');assert.equal(h.locked(),false);
  const latest=await h.other.read(h.scope);assert.equal(latest.pending.id,before.pending.id);assert.equal(latest.active,false);
  await assert.rejects(h.other.enable(h.scope,[],true),{code:'PENDING'});
  await h.advance(5000);assert.equal(h.actions.length,send?1:0);
 }
});


test('原生调用前写入一时失败且回读原授权无待核实动作：保留运行，重新核对后只执行一次',async()=>{
 const h=fixture({coordinated:true,residents:[],candidates:[],eggs:[{uid:'egg',ready:true,disposition:'collect'}]});await h.enable([],true);
 const prepare=h.journal.prepare;let failures=1;h.journal.prepare=(...a)=>failures-- >0?Promise.reject(Error('暂时写入失败')):prepare(...a);
 await h.advance();await wait();assert.equal(h.executor.phase,'armed');assert.equal((await h.journal.read(h.scope)).pending,null);assert.equal((await h.journal.read(h.scope)).active,true);assert.deepEqual(h.actions,[]);
 for(let i=0;i<6;i++)await h.advance(1500);assert.deepEqual(h.actions,[['collect','egg']]);assert.equal(h.executor.phase,'armed');assert.equal((await h.journal.read(h.scope)).pending,null);
});


test('明确收蛋授权仍有效，蛋位或就绪条件在原生调用前变化只重规划；账号变化不重试',()=>{
 const {advancedEggHarness}=require('./native-navigation-harness.cjs');const h=advancedEggHarness({resolved:true,shiny:false}),old=h.bridge.nurseryCycle([],true),g=h.bridge.nurseryArm(old.scope,[],true),initial=h.get();
 h.set({...initial,pension:{...initial.pension,eggs:[...initial.pension.eggs,{...initial.pension.eggs[0],uid:'new-ready',k:99}]}});
 const rejected=h.bridge.nurseryEggAction(h.intent(old,'collect'),g.grant);assert.equal(rejected.called,false);assert.equal(rejected.retryable,true);assert.deepEqual(h.calls,[]);
 h.set(initial);const live=h.bridge.nurseryCycle([],true);assert.equal(h.bridge.nurseryEggAction(h.intent(live,'collect'),g.grant).ok,true);assert.deepEqual(h.calls,[['collect','egg']]);
});

test('规则重核时保留培育意图，恢复须重新向原账号账本核验并签发新凭据；手动暂停不复活',async()=>{
 for(const stopped of [false,true]){
  let arms=0,ok=false;const h=fixture({armHook:now=>({ok:true,grant:++arms,readOnly:!ok,expires:now+3600000})}),queue=[{uid:'x',target:50},{uid:'y',target:100}];
  h.mutate({executionReady:false});assert.equal(await h.enable(queue),true);await h.advance(2000);
  assert.deepEqual(h.actions,[]);assert.equal(arms,1);assert.equal((await h.journal.read(h.scope)).pending,null);
  if(stopped)await h.executor.disable();ok=true;h.mutate({executionReady:true});await h.advance(16000);
  if(stopped){assert.equal(arms,1);assert.deepEqual(h.actions,[]);continue;}
  assert.equal(arms,2);assert.deepEqual(h.actions,[]);await h.advance(1600);await h.advance(1600);await h.advance(1600);
  assert.equal(h.actions.filter(x=>x[0]==='remove').length,1);
 }
});

test('保持当前页：异步蛋结果未回不代收；已核实孵化后不代关原生结果卡',async t=>{
 let closes=0;t.after(()=>{delete globalThis.PCG_PAGE_POLICY;});globalThis.PCG_PAGE_POLICY={strict:()=>true};
 const a=fixture({residents:[],candidates:[],eggs:[{uid:'egg',ready:true,disposition:'unknown'}],onDismiss:()=>closes++});
 await a.enable([],true);for(let i=0;i<4;i++)await a.advance();assert.deepEqual(a.actions,[]);
 a.mutate({eggs:[{uid:'egg',ready:true,disposition:'collect'}]});for(let i=0;i<5;i++)await a.advance();
 assert.deepEqual(a.actions,[['collect','egg']]);assert.equal(closes,0);assert.equal((await a.journal.read(a.scope)).pending,null);
});

test('0.6.40 托管执行器真实脉冲：独立训练证据就绪时不被旧收蛋提示提前拦截',async()=>{
 const h=fixture({residents:[mon('x',100)],candidates:[mon('y',10)]});
 h.mutate({collectOnly:true,guestReady:false,switchSafe:true,supportUids:[],supportGroups:[],supportSlots:2,layerUids:[]});
 assert.equal(await h.enable([{uid:'x',target:100},{uid:'y',target:100}]),true);
 await h.advance();assert.equal(h.actions.length,0);
 h.mutate({guestReady:true});
 for(let i=0;i<20&&h.actions.length<2;i++)await h.advance();
 assert.deepEqual(h.actions.map(x=>x.slice(0,2)),[['remove','x'],['add','y']]);
 assert.equal(h.data().residents[0].uid,'y');
});
