'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../nursery-strategy-session.js'),E=require('../nursery-strategy-executor.js'),client=require('../operation-client.js').create,C=require('../operation-coordinator.js'),{runtime,records}=require('./operation-port-fixture.cjs'),R=require('../nursery-resume.js'),T=require('../trade-session.js');
const scope='100:42|all',different='100:43|all';
function fixture(){
 const mem={},storage={async get(k){return Object.fromEntries((Array.isArray(k)?k:[k]).map(x=>[x,structuredClone(mem[x])]));},async set(o){Object.assign(mem,structuredClone(o));}};
 const domains={...records,nurseryStrategy:C.recordDomain('nurseryStrategy',S.validRecord)},service=()=>C.create({storage,validRecord:T.validRecord,records:domains,hash:require('../road-shiny.js').hash});
 let rt=runtime(storage,service()),held=false,idle=true,owner=scope,seq=0,lost=false,mode='ok';
 const plan={scope,beforeGuests:['old','manual'],beforeSupports:['held'],guests:['new','manual'],supports:['j'],training:['old','new'],parents:[],replaceSupports:['held']};
 const steps=[{kind:'swap',role:'support',uid:'j',out:'held',before:{guests:['old','manual'],supports:['held']},after:{guests:['old','manual'],supports:['j']}},{kind:'swap',role:'guest',uid:'new',out:'old',before:{guests:['old','manual'],supports:['j']},after:{guests:['new','manual'],supports:['j']}}];
 let current=steps[0].before,calls=[];
 const native={liveScope:()=>owner,nurseryStrategyArm:()=>({ok:true,grant:7,steps}),nurseryStrategyAct(grant,index,step){
  assert.equal(grant,7);assert.equal(mem[S.key(scope)]?.step.uid,step.uid,'必须原生发出前写入本地记录');
  calls.push(step.uid);
  if(mode==='denied')return {called:false,ok:false,reason:'原生留置'};
  current=steps[index].after;
  if(mode==='unknown')return null;
  if(mode==='scope')owner=different;
  if(mode==='idle')idle=false;
  return {called:true,ok:true,step};
 },nurseryStrategyDisarm(){},nurseryStrategyReceipt(r){return {ok:true,scope,kind:JSON.stringify(current)===JSON.stringify(r.step.before)?'before':JSON.stringify(current)===JSON.stringify(r.step.after)?'after':'changed'};}};
 function executor(){return E.create({native,coordinate:client(rt,{module:'nurseryStrategy'}),guard:own=>own?held:!held,lock:()=>{if(held)return null;held=true;return 'lease';},unlock:()=>{held=false;},taskIdle:()=>idle,taskContext:()=>({ready:true,idle,trainingTargets:plan.training.map(uid=>({uid,target:100})),parentUids:plan.parents}),clock:()=>123,id:()=>String(++seq)});}
 return {plan,steps,calls,mem,storage,service,domains,native,executor,get held(){return held;},set mode(v){mode=v;},set idle(v){idle=v;},set owner(v){owner=v;},reload(){rt=runtime(storage,service());}};
}
test('明确一次确认逐步记账、原生证明后才清除，成功不改变手工成员',async()=>{
 const f=fixture(),e=f.executor();const r=await e.arrange(f.plan);assert.equal(r.ok,true);assert.deepEqual(f.calls,['j','new']);assert.equal(f.mem[S.key(scope)],null);assert.equal(f.held,false);assert.equal((await e.inspect(scope)).pending,false);
});
test('未知回执跨后台重建保留、禁止重发与阻断自动繁育，只核对后解除',async()=>{
 const f=fixture();f.mode='unknown';let e=f.executor(),r=await e.arrange(f.plan);assert.equal(r.unknown,true);assert.deepEqual(f.calls,['j']);assert.equal(f.held,false);assert.ok(f.mem[S.key(scope)]);
 f.reload();e=f.executor();const nursery=client(runtime(f.storage,f.service()),{module:'nursery'});assert.equal((await nursery.run(scope,()=>assert.fail('未决安排期间不可繁育'))).acquired,false);
 assert.equal((await e.inspect(scope)).pending,true);assert.equal((await e.arrange(f.plan)).unknown,true);assert.deepEqual(f.calls,['j']);
 const resolved=await e.reconcile(scope);assert.equal(resolved.kind,'after');assert.equal(f.mem[S.key(scope)],null);assert.deepEqual(f.calls,['j']);
 assert.equal((await nursery.run(scope,()=>true)).value,true);
});
test('原生明确拒绝不重发、授权名单变化后不送余下动作',async()=>{
 for(const mode of ['denied','idle','scope']){
  const f=fixture(),e=f.executor();f.mode=mode;const r=await e.arrange(f.plan);assert.equal(r.ok,false);assert.deepEqual(f.calls,['j']);assert.equal(f.held,false);
  if(mode==='scope'){assert.equal(r.unknown,true);assert.ok(f.mem[S.key(scope)]);}else assert.equal(f.mem[S.key(scope)],null);
 }
});
test('未授权移出普通成员、亲代、跨角色调位及两辅助换位不能提交',async()=>{
 const f=fixture(),e=f.executor();
 for(const p of [{...f.plan,guests:['new'],training:['old','new']},{...f.plan,parents:['old']},{...f.plan,guests:['held'],training:['held','old','manual']},{...f.plan,beforeSupports:['a','b'],replaceSupports:['a','b']},{...f.plan,allowBreedingRisk:'yes'}]){assert.equal(S.validPlan(p),false);assert.equal((await e.arrange(p)).ok,false);}
 assert.deepEqual(f.calls,[]);
});
test('后台同账号排他且实际托管启用/未决时拒绝策略执行，显式暂停标记生效',async()=>{
 const f=fixture(),k=f.domains.nursery.key(scope);
 f.mem[k]={v:4,scope,session:'hosting',signature:R.signature([{uid:'old',target:100}],[],'train'),active:true,collectEggs:false,pending:null};
 let e=f.executor(),r=await e.arrange(f.plan);assert.equal(r.ok,false);assert.match(r.reason,/托管/);assert.deepEqual(f.calls,[]);
 f.mem[k+'.manual-pause']={scope,session:'hosting'};const rt=runtime(f.storage,f.service()),strategy=client(rt,{module:'nurseryStrategy'}),nutrition=client(rt,{module:'candy'});const hold=await strategy.hold(scope);assert.ok(hold.acquired);
 assert.equal((await nutrition.run(scope,()=>assert.fail('账号并发'))).acquired,false);await hold.release();
 f.mem[k].pending={id:'unresolved'};assert.equal((await e.arrange(f.plan)).ok,false);assert.deepEqual(f.calls,[]);
});
