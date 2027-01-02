const test=require('node:test'),assert=require('node:assert/strict'),F=require('../nursery-feed.js'),U=require('../nursery-support-ui.js');
const cfg={enabled:true,eggAware:true,autoPair:true,locked:[]},scope='42:123|all';
const view={scope,sourceReady:true,snapshotComplete:true,activeTab:true,online:true,supportUids:['ditto','home'],breeding:{eggIndex:12},supportAuto:{ok:true,kind:'pair-proposal',candidateUid:'borrow',replaceUid:'home',homeIndex:1,eggIndex:12,before:{supports:['ditto','home']},stockUids:['borrow'],benefit:{event:{before:{count:0},after:{count:1}}}}};
test('默认关、同K原位提案只形成精确配对，陌生账号和锁定名单拒绝',()=>{
 assert.equal(U.autoPairChange({enabled:true,locked:[]},view,scope),null);
 assert.equal(U.autoPairChange({...cfg,locked:['borrow']},view,scope),null);
 assert.equal(U.autoPairChange(cfg,{...view,scope:'other'},scope),null);
 const next=U.autoPairChange(cfg,view,scope);assert.deepEqual(next.temporary,{enabled:true,auto:true,home:'home',borrow:'borrow',k:12,homeIndex:1,phase:'planned'});
 assert.deepEqual(F.normalizeSupportAuto(next),next);
});
test('自动配对归还状态仅由实际精确位置核实；未决及原位变化保留',()=>{
 const planned=U.autoPairChange(cfg,view,scope);
 const loan={...view,supportUids:['ditto','borrow'],supportAuto:{ok:true,kind:'pair-status',phase:'borrowed',home:'home',borrow:'borrow',homeIndex:1,eggIndex:12,before:{supports:['ditto','borrow']},stockUids:['home']}};
 assert.equal(U.autoPairChange(planned,{...loan,online:false},scope),null);
 const borrowed=U.autoPairChange(planned,loan,scope);assert.equal(borrowed.temporary.phase,'borrowed');
 const back={...view,supportAuto:{ok:true,kind:'pair-status',phase:'complete',home:'home',borrow:'borrow',homeIndex:1,eggIndex:13,before:{supports:['ditto','home']},stockUids:['borrow']}};
 assert.equal(U.autoPairChange({...borrowed,autoPair:false},back,scope),null);
 assert.deepEqual(U.autoPairChange(borrowed,back,scope),{...cfg,autoLastK:12});
});
test('生产托管自动候选提案先持久配置并保持同一主会话，不发游戏动作',async()=>{
 const {page,wait,choose,queueKey}=require('./nursery-task-ui-fixture.cjs'),mem={},a=page(mem,scope,true,[],{supportAutoConfig:true}),get=k=>a.get('pc-nursery-task-'+k),native=a.h.ctx.PCG_NATIVE_NAVIGATION,read=native.nurseryCycle;
 await wait();a.h.advance(1500);a.h.tick();await wait();choose(get('parent-target'),'parent');get('parent-add').onclick();await wait();
 const auto=a.get('pc-auto-track');auto.checked=false;auto.onchange({target:auto});await get('start').onclick();await wait();
 const sessionKey=Object.keys(mem).find(k=>k.includes('nursery.session.v2')&&!k.endsWith('.manual-pause')),session=mem[sessionKey].session;
 a.nativeIdle(false);let result;void a.task.setSupportAuto(scope,{enabled:true,eggAware:true,autoPair:true,locked:[]}).then(r=>result=r);
 for(let i=0;i<40&&!result;i++){a.h.advance(1000);a.h.tick();await wait();}assert.equal(result?.ok,true);
 native.nurseryCycle=(...args)=>{const s=read(...args);s.supportUids=['ditto','home'];s.breeding.eggIndex=12;s.supportAuto=view.supportAuto;return s;};
 for(let i=0;i<20&&!mem[queueKey(mem)].feed.supportAuto?.temporary;i++){a.h.advance(1000);a.h.tick();await wait();}
 const persisted=mem[queueKey(mem)].feed.supportAuto;assert.equal(persisted.temporary?.home,'home');assert.equal(persisted.temporary.borrow,'borrow');assert.equal(persisted.temporary.phase,'planned');
 assert.equal(mem[sessionKey].session,session);assert.equal(a.eggCalls.length,0);assert.equal(a.returns.length,0);
});
test('自动借用空辅助位先保存原始在位顺序，成功取回后只认精确空位恢复',()=>{
 const empty={...view,supportUids:['ditto'],supportSlots:2,supportAuto:{...view.supportAuto,replaceUid:null,before:{supports:['ditto']},homeIndex:1}};
 const planned=U.autoPairChange(cfg,empty,scope);
 assert.deepEqual(planned.temporary,{enabled:true,auto:true,home:null,borrow:'borrow',k:12,homeIndex:1,phase:'planned',baselineSupports:['ditto']});assert.deepEqual(F.normalizeSupportAuto(planned),planned);
 const state={...empty,supportUids:['ditto','borrow'],supportAuto:{ok:true,kind:'pair-status',phase:'borrowed',home:null,borrow:'borrow',homeIndex:1,eggIndex:12,before:{supports:['ditto','borrow']},stockUids:[]}};
 const borrowed=U.autoPairChange(planned,state,scope);assert.equal(borrowed.temporary.phase,'borrowed');
 const complete={...empty,supportAuto:{ok:true,kind:'pair-status',phase:'complete',home:null,borrow:'borrow',homeIndex:1,eggIndex:13,before:{supports:['ditto']},stockUids:['borrow']}};
 assert.deepEqual(U.autoPairChange(borrowed,complete,scope),{...cfg,autoLastK:12});
 assert.equal(U.autoPairChange(borrowed,{...complete,supportUids:['other'],supportAuto:{...complete.supportAuto,before:{supports:['other']}}},scope),null);
});
