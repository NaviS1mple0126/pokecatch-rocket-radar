const test=require('node:test'),assert=require('node:assert/strict'),C=require('../nursery-cycle');
const mon=(uid,level,extra={})=>({uid,id:25,level,ditto:false,singleGroup:null,groupKnown:true,eligible:true,buttonVisible:true,...extra});
const orig=()=>({scope:'account',observedAt:1000,online:true,foreground:true,activeTab:true,nurseryScreen:true,clockSure:true,operationIdle:true,trackingIdle:true,offlineIdle:true,settlementIdle:true,modalIdle:true,userIdle:true,snapshotComplete:true,cap:4,residents:[mon('x',25)],candidates:[mon('y',10)],eggs:[],hatched:3,residentPageVisible:true,pcSpaceKnown:true,pcFree:1});
const cfg=(queue=[{uid:'x',target:25},{uid:'y',target:99}],extra={})=>({enabled:true,scope:'account',queue,...extra});
test('所有前台、原生数据和操作保护均满足才开始；过期、换号、禁用均停止',()=>{
 for(const key of ['online','foreground','activeTab','nurseryScreen','clockSure','operationIdle','trackingIdle','offlineIdle','settlementIdle','modalIdle','userIdle','snapshotComplete'])
   assert.equal(C.plan(cfg(),{...orig(),[key]:false},1000).kind,'stop',key);
 assert.equal(C.plan(cfg(),orig(),2600).kind,'stop');
 assert.equal(C.plan(cfg([],{scope:'other'}),orig(),1000).kind,'stop');
 assert.equal(C.plan(cfg([],{enabled:false}),orig(),1000).kind,'stop');
 assert.equal(C.plan(cfg([{uid:'x',target:101}]),orig(),1000).kind,'stop');
});
test('只取回白名单中已达标的精确成员、原生PC满或无法核实时停止',()=>{
 const s=orig(),p=C.plan(cfg(),s,1000);
 assert.equal(p.kind,'remove');assert.equal(p.uid,'x');assert.equal(p.observedAt,1000);
 assert.equal(C.plan(cfg(),{...s,pcFree:0},1000).kind,'stop');
 assert.equal(C.plan(cfg([{uid:'x',target:26}]),s,1000).kind,'wait');
 assert.equal(C.plan(cfg(),{...s,residents:[mon('x',25,{ditto:true})]},1000).kind,'wait');
});
test('白名单、空位和原生可点性、特殊群组均核对，禁止替换未授权成员',()=>{
 const s={...orig(),residents:[mon('z',1,{singleGroup:'1'})],candidates:[mon('y',10,{singleGroup:'1'})]};
 assert.equal(C.plan(cfg(),s,1000).kind,'wait');
 const ready={...s,candidates:[mon('y',10)]};
 assert.equal(C.plan(cfg(),ready,1000).uid,'y');
 assert.equal(C.plan(cfg(),{...ready,cap:1},1000).kind,'wait');
 assert.equal(C.plan(cfg(),{...ready,candidates:[mon('y',10,{buttonVisible:false})]},1000).kind,'wait');
});
test('精确取回/入驻证明，其他成员变化或数据未经验证时不得重复',()=>{
 const s=orig(),p=C.plan(cfg(),s,1000);
 const after={...s,observedAt:1001,residents:[],candidates:[...s.candidates,s.residents[0]]};
 assert.equal(C.verify(p,s,after,1001).kind,'verified');
 assert.equal(C.verify(p,s,{...after,residents:[mon('z',10)]},1001).kind,'stop');
 assert.equal(C.verify(p,s,{...after,candidates:s.candidates},1001).kind,'stop');
 const add=C.plan(cfg(),after,1001),done={...after,observedAt:1002,residents:[mon('y',10)],candidates:[mon('x',25)]};
 assert.equal(add.kind,'add');assert.equal(C.verify(add,after,done,1002).kind,'verified');
 assert.equal(C.verify(add,after,{...done,scope:'other'},1002).kind,'stop');
 assert.equal(C.verify(add,after,{...done,snapshotComplete:false},1002).kind,'stop');
});
test('收蛋单独授权，一次仅特定已就绪蛋，计数+1且该蛋消失才确认并暂停',()=>{
 const s={...orig(),eggs:[{uid:'egg',ready:true},{uid:'next',ready:false}],eggPageVisible:true,readyEggVisible:true};
 assert.equal(C.plan(cfg(),s,1000).kind,'remove');
 const p=C.plan(cfg([],{collectEggs:true}),s,1000);
 assert.equal(p.kind,'collect');assert.equal(p.uid,'egg');
 const after={...s,observedAt:1001,eggs:[{uid:'next',ready:false},{uid:'new',ready:false}],hatched:4};
 assert.deepEqual(C.verify(p,s,after,1001),{kind:'verified',pause:true});
 assert.equal(C.verify(p,s,{...after,hatched:3},1001).kind,'stop');
 assert.equal(C.verify(p,s,{...after,eggs:s.eggs},1001).kind,'stop');
});
test('状态机拒绝无授权、重新开始与丢失证明',()=>{
 let state=C.reduce(undefined,{type:'enable',scope:'account'});assert.equal(state.phase,'off');
 state=C.reduce(undefined,{type:'enable',scope:'account',explicit:true});assert.equal(state.phase,'armed');
 const snapshot=orig(),config=cfg();state=C.reduce(state,{type:'plan',scope:'account',snapshot,config,now:1000});
 const p=state.intent;
 assert.equal(C.reduce(state,{type:'begin',scope:'account',confirmed:true,kind:p.kind,uid:'other',observedAt:p.observedAt}).phase,'stopped');
 state=C.reduce(state,{type:'begin',scope:'account',confirmed:true,kind:p.kind,uid:p.uid,observedAt:p.observedAt,config,snapshot,now:1000});
 assert.equal(state.phase,'verifying');
 assert.equal(C.reduce(state,{type:'verify',scope:'account',snapshot:{...snapshot,observedAt:1001},now:1001}).phase,'stopped');
});
