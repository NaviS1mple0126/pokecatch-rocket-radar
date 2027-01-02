'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),E=require('../nursery-executor.js'),R=require('../nursery-resume.js'),F=require('../nursery-feed.js'),C=require('../nursery-cycle.js');
const flush=()=>new Promise(r=>setImmediate(r)),mon=(uid,id=25)=>({uid,id,level:20,ditto:false,singleGroup:null,groupKnown:true,eligible:true,canAdd:true});
const policy=(enabled=true,locked=[])=>({enabled,locked});
const fixture=async({enabled=false,fail=false}={})=>{
  let now=1000,sequence=0,held=false,scope='42:123|all',feed=F.normalize({supportAuto:policy(enabled)}),mem={},calls=[],arms=[],disarms=[];
  let data={cap:4,eggCap:4,supportSlots:2,supportUids:['old'],supportGroups:[mon('old',531)],residents:[mon('train')],candidates:[mon('new',200)],eggs:[],hatched:0,collectOnly:true,guestReady:true,layerUids:[],switchSafe:true,online:true,foreground:true,activeTab:true,nurseryScreen:false,sourceReady:true,nativeActionIdle:true,clockSure:true,settlementIdle:true,modalIdle:true,snapshotComplete:true,pcSpaceKnown:true,pcFree:1,eggPageVisible:false,readyEggVisible:false,supportAuto:{ok:true,kind:'action',mode:'train',candidateUid:'new',replaceUid:'old',before:{guests:['train'],supports:['old']},after:{guests:['train'],supports:['new']},stockUids:['new']}};
  const storage={get:async k=>structuredClone({[k]:mem[k]}),set:async values=>Object.assign(mem,structuredClone(values))},key=s=>'v4.'+s;
  const journal=R.create(storage,key,()=>String(++sequence));
  const doc={defaultView:{innerWidth:100,innerHeight:100},addEventListener(){},removeEventListener(){},querySelector:()=>null};
  const executor=E.create({doc,journal,clock:()=>now,read:()=>({...data,scope,observedAt:now}),guard:own=>({operationIdle:own?held:!held,trackingIdle:true,offlineIdle:true}),lock:()=>{held=true;return true;},unlock:()=>held=false,
    arm:(s,q,c,p,m,f)=>{arms.push(f.supportAuto);return {ok:true,grant:arms.length,expires:now+60000};},disarm:g=>disarms.push(g),status:()=>{},
    addResident(intent){calls.push(intent);data={...data,supportUids:['new'],supportGroups:[mon('new',200)],candidates:[mon('old',531)],supportAuto:{ok:true,kind:'wait',stockUids:['old']}};return {called:true,ok:!fail,uid:intent.uid};}});
  const q=[{uid:'train',target:100}],rec=await journal.enable(scope,q,false,[],'train',feed);
  executor.edit(scope,q,[],'train',feed);assert.equal(executor.enable(scope,false,rec),true);
  const set=next=>executor.updateSupportAuto(next,async f=>{feed=f;});
  return {executor,journal,peer:R.create(storage,key,()=>String(++sequence)),scope,rec,calls,arms,disarms,set,clock:()=>now,feed:()=>feed,data:()=>data,mutate:v=>{data={...data,...v};},switchAccount:()=>scope='42:345|all',advance:async(ms=1001)=>{now+=ms;executor.pulse();await flush();await flush();}};
};
test('辅助策略即时开启，原托管同会话持续、原生单次换位及落盘',async()=>{
  const h=await fixture();await h.advance();assert.equal(h.calls.length,0);
  const r=await h.set(policy());assert.equal(r.ok,true);assert.equal(h.executor.phase,'armed');assert.equal(h.executor.supportAutoStatus().active,true);
  assert.equal((await h.journal.read(h.scope)).session,h.rec.session);assert.deepEqual(h.arms,[policy(false),policy()]);
  await h.advance();const pending=(await h.journal.read(h.scope)).pending;assert.equal(pending.intent.kind,'supportAuto');assert.equal(pending.before.guestReady,true);
  await h.advance();await h.advance();assert.equal(h.calls.length,1);assert.equal(h.executor.phase,'armed');assert.equal((await h.journal.read(h.scope)).pending,null);
  const view={...h.data(),scope:h.scope,observedAt:pending.intent.observedAt+1,supportAuto:null};
  assert.equal(C.verify(pending.intent,pending.before,view,view.observedAt).kind,'verified','无需重新取得 grant，即可核对已入驻和已取回UID');
});
test('即时关闭取消已准备但未发出的辅助操作，不关闭原托管',async()=>{
 const h=await fixture({enabled:true});await h.advance();assert.equal(h.executor.pending,true);
 const stop=h.set(policy(false));assert.equal(h.executor.supportAutoStatus().updating,true);await h.advance();await h.advance();assert.equal((await stop).ok,true);
 assert.equal(h.calls.length,0);assert.equal(h.executor.phase,'armed');assert.equal((await h.journal.read(h.scope)).session,h.rec.session);
 await h.advance();assert.equal(h.calls.length,0);
});
test('连续快速选择以最后一次锁定/关闭为准，账号变更不写错账户',async()=>{
 const h=await fixture();const a=h.set(policy()),b=h.set(policy(true,['old'])),c=h.set(policy(false,['old']));
 assert.equal((await a).ok,false);assert.equal((await b).ok,false);assert.equal((await c).ok,true);assert.deepEqual(h.feed().supportAuto,policy(false,['old']));
 assert.equal(JSON.parse((await h.journal.read(h.scope)).signature).feed.supportAuto.enabled,false);
 const before=h.feed();h.switchAccount();const r=await h.set(policy());assert.equal(r.ok,false);assert.deepEqual(h.feed(),before);assert.equal(await h.journal.read('42:345|all'),null);
});
test('保存结果未知，原托管暂停并保留单次操作日志、不自动重发',async()=>{
 const h=await fixture({enabled:true,fail:true});await h.advance();await h.advance();await h.advance();assert.equal(h.calls.length,1);assert.equal(h.executor.phase,'stopped');
 assert.equal((await h.journal.read(h.scope)).active,false);assert.equal((await h.journal.read(h.scope)).pending.intent.kind,'supportAuto');
 await h.advance();assert.equal(h.calls.length,1);
});
test('缺少辅助策略字段的旧签名保持不变、无需重复授权',()=>{
 assert.equal(R.signature([{uid:'a',target:100}],[],'train'),JSON.stringify({queue:[{uid:'a',target:100}],parents:[],mode:'train',feed:{enabled:false,fruits:{},fullOnly:false}}));
 assert.equal(F.normalize({supportAuto:{enabled:true,locked:['same','same']}}).supportAuto,undefined);
});
test('同账号旧上下文持久授权重核拒绝关闭后的旧辅助建议',async()=>{
 const h=await fixture({enabled:true}),old=h.executor.state().config,before={...h.data(),scope:h.scope,observedAt:h.clock(),operationIdle:true,offlineIdle:true,trackingIdle:true,userIdle:true},i=C.plan(old,before,h.clock());
 assert.equal(i.kind,'supportAuto');assert.equal((await h.set(policy(false))).ok,true);
 await assert.rejects(h.peer.prepare(h.scope,h.rec.session,i,before));
 assert.equal((await h.journal.read(h.scope)).active,true);assert.equal((await h.journal.read(h.scope)).pending,null);assert.equal(h.calls.length,0);
});
test('长时间续接只重发最新短期凭证，不重置原会话；关闭后持续pulse无动作',async()=>{
 const h=await fixture();assert.equal((await h.set(policy(true,['old']))).ok,true);
 await h.advance(61000);await h.advance();assert.deepEqual(h.arms.at(-1),policy(true,['old']));
 assert.equal((await h.set(policy(false))).ok,true);
 for(let k=0;k<100;k++)await h.advance();
 assert.equal(h.calls.length,0);assert.equal(h.executor.phase,'armed');assert.deepEqual(h.arms.at(-1),policy(false));assert.equal((await h.journal.read(h.scope)).session,h.rec.session);
});
test('已发辅助动作仍按原单据核验，关闭等待回执后即时续接原托管',async()=>{
 const h=await fixture({enabled:true});await h.advance();await h.advance();assert.equal(h.calls.length,1);
 const change=h.set(policy(false));assert.equal(h.executor.supportAutoStatus().updating,true);
 await h.advance();await h.advance();assert.equal((await change).ok,true);assert.equal(h.calls.length,1);assert.equal(h.executor.phase,'armed');
 assert.equal((await h.journal.read(h.scope)).session,h.rec.session);assert.equal((await h.journal.read(h.scope)).pending,null);
});

test('定向蛋序协同独立保存并同步原辅助授权，不启新托管、不消耗资源',async()=>{
 const h=await fixture(),next={...policy(true),eggAware:true};
 const r=await h.set(next);assert.equal(r.ok,true);
 assert.deepEqual(h.arms.at(-1),next);
 assert.equal(JSON.parse((await h.journal.read(h.scope)).signature).feed.supportAuto.eggAware,true);
 assert.equal((await h.journal.read(h.scope)).session,h.rec.session);
 assert.equal(h.calls.length,0);
 const disabled=await h.set(policy(true));assert.equal(disabled.ok,true);
 assert.equal(h.arms.at(-1).eggAware,undefined);
 assert.equal(h.calls.length,0);
});
