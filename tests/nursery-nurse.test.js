const test=require('node:test'),assert=require('node:assert/strict'),C=require('../nursery-cycle.js'),R=require('../nursery-resume.js'),F=require('../nursery-feed.js');
const scope='account',mon=(uid,id,extra={})=>({uid,id,level:100,ditto:false,singleGroup:null,groupKnown:true,eligible:true,canAdd:true,...extra});
const home=mon('home',4),train=mon('train',150),nurse=mon('nurse',531),ditto=mon('ditto',132,{ditto:true}),queue=[{uid:'train',target:100}],parents=[{uid:'home'},{uid:'ditto',manualDitto:true}];
const policy={enabled:true,uid:'nurse',shiny:false},feed=F.normalize({nurse:policy}),cfg={scope,enabled:true,queue,parents,mode:'breed',collectEggs:true,feed};
const s={scope,observedAt:1000,online:true,activeTab:true,sourceReady:true,nativeActionIdle:true,clockSure:true,operationIdle:true,trackingIdle:true,offlineIdle:true,settlementIdle:true,modalIdle:true,userIdle:true,snapshotComplete:true,cap:2,residents:[home,train],candidates:[nurse],eggs:[],hatched:3,pcSpaceKnown:true,pcFree:1,collectOnly:true,guestReady:true,supportSlots:2,supportUids:['ditto'],supportGroups:[ditto],layerUids:['home'],eggCap:4,eggWindowMs:90001,switchSafe:true,nurse:{opened:true,laid:13,nurses:[],available:[{uid:'nurse',shiny:false,waiting:true}],variants:[{shiny:false,n:24,need:25,found:false},{shiny:true,n:0,need:25,found:false}]}};
const plan=(c,v)=>C.plan(c,v,v.observedAt),withPolicy=p=>({...cfg,feed:F.normalize({nurse:p})});
test('默认关闭、未授权收蛋、原生未通关、近蛋窗口、定向闪和已驻同类型护士均不能启动护士借入',()=>{
 for(const c of [{...cfg,feed:F.normalize(null)},{...cfg,collectEggs:false},withPolicy({...policy,enabled:false}),{...cfg,feed:F.normalize({nurse:policy,breeding:{trainingParents:false,targets:[{id:4,quantity:1,parents:['home'],allowNormal:false}]}})}])assert.equal(plan(c,s).nurseChange,undefined);
 for(const v of [{...s,eggWindowMs:60000},{...s,nurse:{...s.nurse,opened:false}},{...s,nurse:{...s.nurse,available:[]}},{...s,nurse:{...s.nurse,nurses:[{uid:'other',shiny:false}]}},{...s,candidates:[]}])assert.equal(plan(cfg,v).nurseChange,undefined);
 assert.equal(F.normalize({nurse:{...policy,loan:{home:'train',index:0,guests:['home','train'],layers:['home'],k:13,phase:'planned'}}}).nurse,undefined);
});
test('护士满槽精准借还，预写日志、刷新后恢复、25次完成时还原原槽并拒绝错误回执',async()=>{
 const p=plan(cfg,s).nurseChange;assert.deepEqual(p.loan,{home:'train',index:1,guests:['home','train'],layers:['home'],k:13,phase:'planned'});
 const active=withPolicy(p),i=plan(active,s);assert.equal(i.kind,'parentSwap');assert.equal(i.reason,'nurse-in');
 const mem={},storage={get:async key=>structuredClone({[key]:mem[key]}),set:async values=>Object.assign(mem,structuredClone(values))};let n=0;
 const j=R.create(storage,k=>'r.'+k,()=>String(++n)),old=await j.enable(scope,queue,true,parents,'breed',feed);
 await assert.rejects(j.prepare(scope,old.session,i,s));await j.pause(scope,old.session);
 const rec=await j.enable(scope,queue,true,parents,'breed',active.feed),pending=await j.prepare(scope,rec.session,i,s);assert.equal(pending.intent.eggIndex,13);
 const a={...s,observedAt:1001,residents:[home,nurse],candidates:[train],nurse:{...s.nurse,nurses:[{uid:'nurse',shiny:false}],available:[]}};
 assert.equal(C.verify(pending.intent,pending.before,a,1001).kind,'verified');assert.notEqual(C.verify(pending.intent,pending.before,{...a,nurse:{...a.nurse,laid:14}},1001).kind,'verified');
 await j.settle(scope,rec.session,pending.id,true);const borrowed=plan(active,a).nurseChange;assert.equal(borrowed.loan.phase,'borrowed');
 const b={...a,observedAt:1002,layerUids:['home','nurse'],nurse:{...a.nurse,laid:14,variants:[{shiny:false,n:25,need:25,found:true},s.nurse.variants[1]]}};
 const back=plan(withPolicy(borrowed),b);assert.equal(back.reason,'nurse-return');assert.equal(back.replacement,'nurse');assert.equal(back.uid,'train');
 assert.equal(plan(withPolicy({...borrowed,enabled:false}),a).reason,'nurse-return');assert.notEqual(plan(withPolicy(borrowed),{...b,residents:[nurse,home]}).reason,'nurse-return');
 const done={...s,observedAt:1003,nurse:{...b.nurse,nurses:[],available:s.nurse.available}};
 assert.equal(plan(withPolicy(borrowed),done).nurseChange.loan,undefined);
});
test('空位归还及原收蛋授权独立，停止护士不新增孵化',()=>{
 const v={...s,cap:3},proposal=plan(cfg,v).nurseChange;assert.equal(proposal.loan.home,null);
 const a={...v,observedAt:1001,residents:[home,train,nurse],candidates:[],nurse:{...v.nurse,nurses:[{uid:'nurse',shiny:false}],available:[]}};
 const n=plan(withPolicy(proposal),a).nurseChange;
 const intent=plan({...withPolicy({...n,enabled:false}),collectEggs:false},a);assert.equal(intent.kind,'remove');assert.equal(intent.uid,'nurse');assert.equal(intent.reason,'nurse-return');
 const ready={...a,eggs:[{uid:'egg',ready:true,disposition:'collect',twinUid:null}],eggActionIdle:true,eggSettlementIdle:true};assert.equal(plan(withPolicy(n),ready).kind,'collect');assert.equal(plan(withPolicy(n),{...ready,eggWindowMs:60000}).kind,'wait');assert.equal(plan({...withPolicy(proposal),collectEggs:false},v).nurseChange.loan,undefined);
});
