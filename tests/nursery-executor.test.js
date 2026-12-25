const test=require('node:test'),assert=require('node:assert/strict'),E=require('../nursery-executor.js'),R=require('../nursery-resume.js');
const wait=()=>new Promise(r=>setImmediate(r));
const mon=(uid,level,extra={})=>({uid,id:25,level,ditto:false,singleGroup:null,groupKnown:true,eligible:true,buttonVisible:true,...extra});
function fixture({residents=[mon('x',50)],candidates=[mon('y',10)],eggs=[],badReturn=false,duplicates=false,block=false,memory={},unresolved=false}={}){
  let now=1000,data={scope:'test-account',cap:4,residents,candidates,eggs,hatched:0,online:true,foreground:true,activeTab:true,nurseryScreen:true,clockSure:true,settlementIdle:true,modalIdle:!block,snapshotComplete:true,residentPageVisible:true,pcSpaceKnown:true,pcFree:1,eggPageVisible:true,readyEggVisible:true,eggCap:4};
  const actions=[],notices=[],disarmed=[];let locked=false,n=0;
  const journal=R.create({get:async k=>structuredClone({[k]:memory[k]}),set:async values=>Object.assign(memory,structuredClone(values))},s=>'v2.'+s,()=>String(++n));
  const make=(uid,kind)=>{const e={dataset:kind==='egg'?{egg:uid}:{uid},isConnected:true,hidden:false,disabled:false,closest:()=>null,hasAttribute:()=>false,matches:()=>false,getClientRects:()=>[{}],getBoundingClientRect:()=>({left:0,top:0,right:20,bottom:20,width:20,height:20}),contains:h=>h===e,
    click(){actions.push([kind,uid]);if(kind==='egg'){data={...data,hatched:data.hatched+1,eggs:data.eggs.filter(x=>x.uid!==uid)};}else {const m=data.candidates.find(x=>x.uid===uid);data={...data,residents:[...data.residents,m],candidates:data.candidates.filter(x=>x.uid!==uid)};}}};return e;};
  let element=null;
  const screen={querySelectorAll(selector){element=selector.includes('pen-eggs')?make(data.eggs.find(x=>x.ready)?.uid,'egg'):make(data.candidates[0]?.uid,'add');return duplicates?[element,element]:[element];}};
  const doc={defaultView:{innerWidth:100,innerHeight:100},addEventListener(){},removeEventListener(){},querySelector:()=>screen,elementFromPoint:()=>element};
  const executor=E.create({doc,journal,read:()=>({...data,observedAt:now}),guard:own=>({operationIdle:own?locked:!locked,trackingIdle:true,offlineIdle:true}),lock:()=>{if(locked)return false;locked=true;return true;},unlock:()=>{locked=false;},
    arm:()=>({ok:true,grant:12,expires:now+60000}),disarm:g=>disarmed.push(g),clock:()=>now,status:r=>notices.push(r),
    eggAction(intent){actions.push([intent.kind,intent.uid]);
      if(intent.kind==='resolve'&&!unresolved)data={...data,eggs:data.eggs.map(e=>e.uid===intent.uid?{...e,disposition:'collect'}:e)};
      else if(intent.kind==='collect')data={...data,hatched:data.hatched+1,eggs:data.eggs.filter(e=>e.uid!==intent.uid)};
      return {called:true,ok:true,uid:intent.uid};},
    dismissResult:()=>({ok:false}),
    returnResident(intent,target,grant){actions.push(['remove',intent.uid,target,grant]);if(badReturn)return {called:true,ok:false};const m=data.residents.find(x=>x.uid===intent.uid);data={...data,candidates:[...data.candidates,m],residents:data.residents.filter(x=>x.uid!==intent.uid)};return {called:true,ok:true,uid:intent.uid};}});
  return {executor,journal,memory,actions,notices,disarmed,async advance(ms=1001){now+=ms;executor.pulse();await wait();},data:()=>data,mutate:v=>{data={...data,...v};},locked:()=>locked,
    async enable(queue,eggs=false){executor.edit('test-account',queue);const record=await journal.enable('test-account',queue,eggs);return executor.enable('test-account',eggs,record);}};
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
test('原生确认未知结果时保留未核实日志，不再次发起',async()=>{
 const a=fixture({residents:[],candidates:[],eggs:[{uid:'egg',ready:true,visible:true,disposition:'unknown'}]});
 await a.enable([],true);await a.advance();assert.equal(a.executor.state().phase,'stopped');assert.deepEqual(a.actions,[]);
 assert.equal((await a.journal.read('test-account')).active,false);
});
test('准备后暂停，在操作之前清除已知未执行的记录；后台只等待',async()=>{
  const h=fixture();await h.enable([{uid:'x',target:50}]);await h.advance();assert.equal(h.actions.length,0);
  h.mutate({foreground:false});await h.advance();assert.equal(h.actions.length,0);assert.ok((await h.journal.read('test-account')).pending);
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
