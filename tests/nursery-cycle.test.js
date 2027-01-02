const test=require('node:test'),assert=require('node:assert/strict'),C=require('../nursery-cycle');
const mon=(uid,level,extra={})=>({uid,id:25,level,ditto:false,singleGroup:null,groupKnown:true,eligible:true,canAdd:true,...extra});
const orig=()=>({scope:'account',observedAt:1000,online:true,foreground:true,activeTab:true,nurseryScreen:true,sourceReady:true,nativeActionIdle:true,clockSure:true,operationIdle:true,trackingIdle:true,offlineIdle:true,settlementIdle:true,modalIdle:true,userIdle:true,snapshotComplete:true,cap:4,residents:[mon('x',25)],candidates:[mon('y',10)],eggs:[],hatched:3,residentPageVisible:true,pcSpaceKnown:true,pcFree:1});
const cfg=(queue=[{uid:'x',target:25},{uid:'y',target:99}],extra={})=>({enabled:true,scope:'account',queue,...extra});
test('所有前台、原生数据和操作保护均满足才开始；过期、换号、禁用均停止',()=>{
 for(const key of ['online','activeTab','sourceReady','nativeActionIdle','clockSure','operationIdle','trackingIdle','offlineIdle','settlementIdle','modalIdle','userIdle','snapshotComplete'])
   assert.equal(C.plan(cfg(),{...orig(),[key]:false},1000).kind,'stop',key);
 assert.equal(C.plan(cfg(),orig(),2600).kind,'stop');
 assert.equal(C.plan(cfg([],{scope:'other'}),orig(),1000).kind,'stop');
 assert.equal(C.plan(cfg([],{enabled:false}),orig(),1000).kind,'stop');
 assert.equal(C.plan(cfg([{uid:'x',target:101}]),orig(),1000).kind,'stop');
});
test('只取回白名单中已达标的精确成员、原生PC满或无法核实时停止',()=>{
 const s=orig(),p=C.plan(cfg(),s,1000);
 assert.equal(p.kind,'remove');assert.equal(p.uid,'x');assert.equal(p.observedAt,1000);
 assert.equal(C.plan(cfg(),{...s,pcFree:0},1000).kind,'wait');
 assert.equal(C.plan(cfg([{uid:'x',target:26}]),s,1000).kind,'wait');
 assert.equal(C.plan(cfg(),{...s,residents:[mon('x',25,{ditto:true})]},1000).kind,'wait');
});
test('白名单、空位和原生入驻资格、特殊群组均核对，禁止替换未授权成员',()=>{
 const s={...orig(),residents:[mon('z',1,{singleGroup:'1'})],candidates:[mon('y',10,{singleGroup:'1'})]};
 assert.equal(C.plan(cfg(),s,1000).kind,'wait');
 const ready={...s,candidates:[mon('y',10)]};
 assert.equal(C.plan(cfg(),ready,1000).uid,'y');
 assert.equal(C.plan(cfg(),{...ready,cap:1},1000).kind,'wait');
 assert.equal(C.plan(cfg(),{...ready,candidates:[mon('y',10,{canAdd:false})]},1000).kind,'wait');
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
test('收蛋单独授权，准确确认后继续下颗；不检查未就绪蛋',()=>{
 const s={...orig(),eggs:[{uid:'egg',ready:true,visible:true,disposition:'collect'},{uid:'next',ready:false}],eggPageVisible:true,readyEggVisible:true};
 assert.equal(C.plan(cfg(),s,1000).kind,'remove');
 const p=C.plan(cfg([],{collectEggs:true}),s,1000);
 assert.equal(p.kind,'collect');assert.equal(p.uid,'egg');
 const after={...s,observedAt:1001,eggs:[{uid:'next',ready:false},{uid:'new',ready:false}],hatched:4};
 assert.deepEqual(C.verify(p,s,after,1001),{kind:'verified'});
 assert.equal(C.verify(p,s,{...after,hatched:3},1001).kind,'stop');
 assert.equal(C.verify(p,s,{...after,eggs:s.eggs},1001).kind,'stop');
 assert.equal(C.verify(p,s,{...after,eggs:[{uid:'new',ready:false}]},1001).kind,'stop','其它原有蛋必须仍然存在');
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

test('自动培育名单以实际孵化空位选择亲代/训练，不预测蛋或碰名单外成员',()=>{
 const d=mon('ditto',10,{ditto:true}),parent=mon('parent',20,{breedingEligible:true}),train=mon('train',10,{breedingEligible:true}),other=mon('other',5,{breedingEligible:false});
 const config=cfg([{uid:'train',target:50}],{mode:'auto',parents:[{uid:'ditto'},{uid:'parent'}]});
 let s={...orig(),cap:3,eggCap:2,residents:[train,other],candidates:[d,parent],eggs:[]};
 let p=C.plan(config,s,1000);assert.equal(p.kind,'remove');assert.equal(p.uid,'train');assert.equal(p.reason,'switch');assert.equal(p.mode,'breed');
 assert.equal(C.plan(config,{...s,switchSafe:false},1000).kind,'wait','等待原生临界计时结算');
 s={...s,residents:[d,parent,other],candidates:[train],eggs:[{uid:'egg1',ready:false},{uid:'egg2',ready:false}]};
 p=C.plan(config,s,1000);assert.equal(p.kind,'remove');assert.equal(p.uid,'ditto');assert.equal(p.mode,'train');assert.equal(p.reason,'isolate');
 assert.notEqual(p.uid,'other');
 s={...s,candidates:[]};assert.equal(C.plan(config,s,1000).kind,'wait','没有替补不清空名单');
 s={...s,eggs:[],residents:[mon('unknown-parent',5,{breedingEligible:true})],candidates:[d,parent,train]};
 const q=C.plan(config,s,1000);assert.notEqual(q.mode,'breed','未知亲代不参与自动繁育');
});
test('跳过明确重复异色已就绪蛋；其他已就绪蛋继续处理，未知暂停，先原生确认再孵化',()=>{
 const config=cfg([],{collectEggs:true}),s={...orig(),residents:[],candidates:[],eggs:[{uid:'blocked',ready:true,visible:true,disposition:'skip'},{uid:'ready',ready:true,visible:true,disposition:'resolve'},{uid:'future',ready:false}],eggPageVisible:true};
 const p=C.plan(config,s,1000);assert.equal(p.kind,'resolve');assert.equal(p.uid,'ready');
 const next={...s,observedAt:1001,eggs:s.eggs.map(e=>e.uid==='ready'?{...e,disposition:'collect'}:e)};
 assert.equal(C.verify(p,s,next,1001).kind,'verified');
 assert.equal(C.verify(p,s,{...next,hatched:4},1001).kind,'stop');
 assert.equal(C.verify(p,s,{...next,eggs:next.eggs.filter(e=>e.uid!=='ready')},1001).kind,'stop');
 assert.equal(C.plan(config,next,1001).kind,'collect');
 assert.equal(C.plan(config,{...next,eggs:[{uid:'bad',ready:true,visible:true,disposition:'unknown'}]},1001).kind,'wait');
 assert.equal(C.plan(config,{...s,eggPageVisible:false,nurseryScreen:false,foreground:false},1000).kind,'resolve');
 assert.equal(C.plan(config,{...s,eggs:[{uid:'skip',ready:true,visible:true,disposition:'skip'}]},1000).kind,'wait');
});

test('自动模式训练目标达标后即使无替补也可按原有授权取回，不误取繁育模式成员',()=>{
  const config=cfg([{uid:'x',target:25}],{mode:'auto',parents:[]}),s={...orig(),candidates:[],eggCap:1,eggs:[{uid:'egg',ready:false}]};
  const p=C.plan(config,s,1000);assert.equal(p.kind,'remove');assert.equal(p.uid,'x');assert.equal(p.reason,'done');
});

test('离屏名单候选不需要依赖原生 PC 按钮，实际资格缺失或等待结算则不操作',()=>{
  const s={...orig(),residents:[],candidates:[mon('offscreen',20,{buttonVisible:false,canAdd:true})],switchSafe:true};
  const c=cfg([{uid:'offscreen',target:100}]);assert.equal(C.plan(c,s,1000).kind,'add');
  assert.equal(C.plan(c,{...s,switchSafe:false},1000).kind,'wait');
  assert.equal(C.plan(c,{...s,candidates:[mon('offscreen',20,{canAdd:false,buttonVisible:true})]},1000).kind,'wait');
});

test('已授权且完全就位的繁育名单可独立催蛋，未启用、训练模式、未就位与未知蛋都等待',()=>{
 const F=require('../nursery-feed'),d=mon('d',10,{ditto:true}),p=mon('p',10,{breedingEligible:true});
 const feed=F.normalize({enabled:true,fruits:{'berry-oran':0}}),parents=[{uid:'d'},{uid:'p'}],config=cfg([],{mode:'breed',parents,feed});
 const s={...orig(),residents:[d,p],candidates:[],eggCap:2,switchSafe:true,feed:{known:true,dittoUid:'d',parentUids:['p'],progressMs:0,goalMs:14400000,tickMs:1000,gameTime:1000,pendingGifts:0,
  stock:{'berry-oran':1,'berry-pecha':0,'berry-sitrus':0}}};
 const intent=C.plan(config,s,1000);assert.equal(intent.kind,'feed');assert.equal(intent.berry,'berry-oran');
 assert.equal(C.plan({...config,feed:F.normalize()},s,1000).kind,'wait');
 assert.notEqual(C.plan({...config,mode:'train'},s,1000).kind,'feed');
 assert.notEqual(C.plan(config,{...s,residents:[d],candidates:[p]},1000).kind,'feed');
 assert.notEqual(C.plan(config,{...s,eggs:[{uid:'ready',ready:true}]},1000).kind,'feed');
 const after={...s,observedAt:1001,feed:{...s.feed,progressMs:300000,stock:{...s.feed.stock,'berry-oran':0}}};
 assert.equal(C.verify(intent,s,after,1001).kind,'verified');assert.equal(C.verify(intent,s,{...after,feed:{...after.feed,stock:s.feed.stock}},1001).kind,'stop');
});

test('达标训练成员遇原生结算临界时等待，不提前发起取回',()=>{
 const s={...orig(),switchSafe:false};
 assert.equal(C.plan(cfg(),s,1000).kind,'wait');
 const ready=C.plan(cfg(),{...s,switchSafe:true},1000);
 assert.equal(ready.kind,'remove');assert.equal(ready.uid,'x');
});

test('普通野怪战斗只允许独立原生收蛋证明，训练、轮换、催蛋仍用严格保护',()=>{
 const before={...orig(),nativeActionIdle:false,settlementIdle:false,eggActionIdle:true,eggSettlementIdle:true,
   eggs:[{uid:'egg',ready:true,disposition:'resolve'}]};
 const config=cfg(undefined,{collectEggs:true});
 assert.equal(C.plan(config,before,1000).kind,'resolve');
 assert.equal(C.plan(config,{...before,eggs:[{uid:'egg',ready:true,disposition:'collect'}]},1000).kind,'collect');
 for(const field of ['eggActionIdle','eggSettlementIdle','trackingIdle','operationIdle','offlineIdle','userIdle','modalIdle','sourceReady']){
   assert.equal(C.plan(config,{...before,[field]:false},1000).kind,'stop',field);
 }
 const old={...before};delete old.eggActionIdle;delete old.eggSettlementIdle;
 assert.equal(C.plan(config,old,1000).kind,'stop');
 const incomplete={...before};delete incomplete.eggSettlementIdle;
 assert.equal(C.plan(config,incomplete,1000).kind,'stop');
 assert.equal(C.plan(config,{...before,eggs:[{uid:'egg',ready:true,disposition:'unknown'}]},1000).kind,'stop');
 assert.equal(C.plan(config,{...before,eggs:[]},1000).kind,'stop');
 assert.equal(C.plan(cfg(),before,1000).kind,'stop');
 const d=mon('d',10,{ditto:true}),p=mon('p',10,{breedingEligible:true}),t=mon('t',10);
 const breeding=cfg([{uid:'t',target:100}],{mode:'auto',parents:[{uid:'d'},{uid:'p'}],feed:{enabled:true,fruits:{'berry-oran':0}}});
 assert.equal(C.plan(breeding,{...before,eggs:[],eggCap:4,residents:[d,p],candidates:[t],feed:{known:true}},1000).kind,'stop');
});

test('等待提示由真实空位、授权名单与明确重复蛋状态区分',()=>{
 const s={...orig(),residents:[],candidates:[],eggCap:4};
 assert.match(C.plan(cfg([],{collectEggs:true}),s,1000).reason,/暂无可收取/);
 assert.match(C.plan(cfg([],{collectEggs:true}),{...s,eggs:[{uid:'dup',ready:true,disposition:'skip'}]},1000).reason,/明确跳过/);
 assert.match(C.plan(cfg([],{mode:'breed',parents:[{uid:'d'}]}),s,1000).reason,/未找到可用百变怪/);
 assert.match(C.plan(cfg([{uid:'missing',target:100}]),s,1000).reason,/暂无符合授权的待训练/);
});

test('收蛋独立条件未满足不封锁已授权的电脑训练；没有百变怪时只提示而不擅自补入',()=>{
 const s={...orig(),eggActionIdle:false,eggSettlementIdle:false,eggs:[{uid:'e',ready:true,disposition:'collect'}],eggActionReason:'队伍未满，等待战斗结束后收蛋'};
 assert.equal(C.plan(cfg(undefined,{collectEggs:true}),s,1000).kind,'remove');
 assert.match(C.plan(cfg([],{collectEggs:true}),s,1000).reason,/队伍未满/);
 s.eggs=[];s.settlementIdle=s.nativeActionIdle=false;
 assert.match(C.passiveReason(cfg([],{mode:'auto',parents:[{uid:'y'}],collectEggs:true}),s),/未找到可用百变怪/);
});

test('无动作记录的未知就绪蛋不会阻止训练；只等结果明确才收取',()=>{const s={...orig(),eggs:[{uid:'e',ready:true,disposition:'unknown'}]};assert.equal(C.plan(cfg(undefined,{collectEggs:true}),s,1000).kind,'remove');assert.equal(C.plan(cfg([],{collectEggs:true}),s,1000).kind,'wait');});

test('resolve只有原生明确未执行时间戳可安全清除，已确认但判重unknown不等于孵化',()=>{
 const s={scope:'test',observedAt:10,residents:[],candidates:[],eggs:[{uid:'egg',ready:true,disposition:'resolve'}],hatched:3,snapshotComplete:true,sourceReady:true,activeTab:true,online:true};
 const i={kind:'resolve',uid:'egg',scope:s.scope,observedAt:10,residentUids:[],eggUids:['egg'],hatched:3};
 const verify=(egg)=>C.verify(i,s,{...s,observedAt:20,eggs:[{uid:'egg',ready:true,disposition:'unknown',...egg}]},20);
 assert.equal(verify({resolution:'confirmed'}).kind,'verified');
 assert.equal(verify({resolution:'unperformed',resolutionAt:15}).kind,'not-performed');
 assert.equal(verify({resolution:'unperformed',resolutionAt:9}).kind,'stop');
 assert.equal(verify({resolution:'unperformed'}).kind,'stop');
 assert.equal(verify({}).kind,'stop');
});

test('已移除的训练成员只允许取回，不必达标，名单外成员保留；电脑满或另一角色保留时不能取回',()=>{
 const s={...orig(),switchSafe:true,residents:[mon('x',10),mon('unlisted',20)]},c=cfg([{uid:'x',target:99,retireOnly:true}]);
 const intent=C.plan(c,s,1000);assert.equal(intent.kind,'remove');assert.equal(intent.uid,'x');assert.equal(intent.reason,'retire');
 assert.equal(C.plan(c,{...s,pcFree:0},1000).kind,'wait');
 assert.equal(C.plan(c,{...s,residents:[mon('unlisted',20)],candidates:[mon('x',10)]},1000).kind,'wait');
 assert.equal(C.plan({...c,parents:[{uid:'x'}]},s,1000).kind,'stop');
});

test('自动轮换蛋满且训练名单为空时清空在位成员，先退百变怪；仅收蛋、仅繁育、蛋位有空或待训练时不触发',()=>{
 const d=mon('ditto',40,{ditto:true}),p=mon('parent',60),other=mon('old-train',75),c=cfg([],{mode:'auto',parents:[{uid:'ditto'},{uid:'parent'}]});
 const s={...orig(),residents:[p,other,d],candidates:[],eggCap:2,eggs:[{uid:'a',ready:false},{uid:'b',ready:false}],switchSafe:true};
 const intent=C.plan(c,s,1000);assert.equal(intent.kind,'remove');assert.equal(intent.uid,'ditto');assert.equal(intent.reason,'idle-clear');
 const next={...s,residents:[p,other]};assert.equal(C.plan(c,next,1000).uid,'parent');
 assert.equal(C.plan(c,{...next,residents:[other]},1000).uid,'old-train');
 assert.notEqual(C.plan({...c,parents:[],collectEggs:true},s,1000).reason,'idle-clear');
 for(const mode of ['train','breed'])assert.notEqual(C.plan({...c,mode},s,1000).reason,'idle-clear');
 assert.notEqual(C.plan({...c,queue:[{uid:'planned',target:100}]},s,1000).reason,'idle-clear');
 assert.notEqual(C.plan(c,{...s,eggs:s.eggs.slice(0,1)},1000).reason,'idle-clear');
 assert.equal(C.plan(c,{...s,pcFree:0},1000).kind,'wait');
});


test('四个训练位占满而孵化器仅1/4：已离开库存的首亲代不阻断有效家族轮换',()=>{
 require('../nursery-targets');
 const residents=['t1','t2','t3','t4'].map(u=>mon(u,80,{breedingEligible:true})),d=mon('ditto',50,{ditto:true}),parent=mon('rampardos',100,{id:409,breedingEligible:true,shiny:true});
 const feed={breeding:{trainingParents:true,targets:[{id:175,quantity:1,parents:['missing'],allowNormal:false},{id:408,quantity:1,parents:[parent.uid],allowNormal:false}]}};
 const config=cfg(residents.map(m=>({uid:m.uid,target:100})),{mode:'auto',parents:[{uid:d.uid},{uid:'missing'},{uid:parent.uid}],feed});
 const progress=[{id:175,obtained:0,reserved:0,remaining:0,maxQuantity:null,unknown:true,mismatch:false},{id:408,obtained:0,reserved:0,remaining:1,maxQuantity:1,unknown:false,mismatch:false}];
 const s={...orig(),residents,candidates:[d,parent],eggCap:4,eggs:[{uid:'ordinary-egg',ready:false}],switchSafe:true,breeding:{known:true,eggIndex:80,executionVerified:true,progress,opportunities:[{uid:parent.uid,eggId:408,shiny:true,withBerry:true,deterministic:true,capacity:{known:true,remaining:1}}]}};
 const selection=C.roster(config,s);assert.equal(selection.mode,'breed');assert.deepEqual(selection.target.map(m=>m.uid),[d.uid,parent.uid]);
 const move=C.plan(config,s,1000);assert.equal(move.kind,'remove');assert.equal(move.mode,'breed');assert.ok(residents.some(m=>m.uid===move.uid));assert.equal(move.replacement,parent.uid);
 assert.notEqual(C.plan(config,{...s,switchSafe:false},1000).kind,'remove');
});

test('自动轮换名单外满级暴飞龙卡位：满蛋有候补取回，空蛋且真实繁育可行也取回',()=>{
 const max=mon('salamence',100,{breedingEligible:true}),training=[mon('r1',67,{breedingEligible:true}),mon('r2',71,{breedingEligible:true}),mon('r3',33,{breedingEligible:true})],
  candidate=mon('next',83,{breedingEligible:true}),d=mon('ditto',100,{ditto:true}),p=mon('parent',100,{breedingEligible:true});
 const config=cfg([...training,candidate].map(m=>({uid:m.uid,target:100})),{mode:'auto',parents:[{uid:d.uid},{uid:p.uid}]});
 const s={...orig(),residents:[max,...training],candidates:[candidate,d,p],eggCap:4,eggs:Array.from({length:4},(_,i)=>({uid:'e'+i,ready:false})),switchSafe:true};
 for(const snap of [s,{...s,eggs:s.eggs.slice(0,3)}]){
  const intent=C.plan(config,snap,1000);assert.equal(intent.kind,'remove');assert.equal(intent.uid,max.uid);assert.equal(intent.reason,'completed-blocker');
  assert.equal(C.plan(config,{...snap,pcFree:0},1000).kind,'wait');
  assert.notEqual(C.plan({...config,mode:'train'},snap,1000).reason,'completed-blocker');
  assert.notEqual(C.plan(config,{...snap,residents:[{...max,level:99},...training]},1000).reason,'completed-blocker');
  assert.notEqual(C.plan({...config,parents:[...config.parents,{uid:max.uid}]},snap,1000).reason,'completed-blocker');
  assert.notEqual(C.plan(config,{...snap,eggCap:null},1000).reason,'completed-blocker');
 }
 const after={...s,residents:training,candidates:[...s.candidates,max]};
 assert.equal(C.plan(config,after,1000).uid,candidate.uid);
 const breedPlan=C.plan(config,{...after,eggs:after.eggs.slice(0,3)},1000);
 assert.equal(breedPlan.mode,'breed');assert.notEqual(breedPlan.uid,max.uid);
 const noNeed={...config,queue:training.map(m=>({uid:m.uid,target:100})),parents:[]};
 assert.notEqual(C.plan(noNeed,s,1000).reason,'completed-blocker');
});

test('新版仅收蛋授权：辅助位独立核验，双胞胎必须同槽替换、不会执行旧轮换',()=>{
 const s={...orig(),collectOnly:true,supportUids:['support1','support2'],eggs:[{uid:'primary',ready:true,disposition:'collect',twinUid:'sibling'},{uid:'later',ready:false,twinUid:null}]};
 const c=cfg([],{collectEggs:true}),p=C.plan(c,s,1000);
 assert.equal(p.kind,'collect');assert.deepEqual(p.supportUids,s.supportUids);assert.equal(p.twinUid,'sibling');
 assert.equal(C.plan(cfg(),s,1000).kind,'wait');
 assert.equal(C.plan(c,{...s,supportUids:['x']},1000).kind,'wait');
 const after={...s,observedAt:1001,hatched:4,eggs:[{uid:'sibling',ready:true,disposition:'collect',twinUid:null},{uid:'later',ready:false,twinUid:null}]};
 assert.equal(C.verify(p,s,after,1001).kind,'verified');
 assert.equal(C.verify(p,s,{...after,supportUids:['support2','support1']},1001).kind,'stop');
 assert.equal(C.verify(p,s,{...after,eggs:[...after.eggs].reverse()},1001).kind,'stop');
 assert.equal(C.verify(p,s,{...after,eggs:[after.eggs[1]]},1001).kind,'stop');
 assert.equal(C.plan(c,after,1001).uid,'sibling');
});

test('新版定向空位只入驻已授权自然闪亲代，双胞胎超过实际目标或旧蛋序时等待',()=>{
 const p=mon('p',100),d=mon('d',100,{ditto:true}),config=cfg([],{mode:'breed',parents:[{uid:'d',manualDitto:true},{uid:'p'}],feed:{breeding:{trainingParents:false,targets:[{id:4,quantity:1,parents:['p'],allowNormal:false}]}}});
 const opportunity={uid:'p',eggId:4,conditional:true,deterministic:true,shiny:true,eventShinyCount:1,capacity:{known:true,remaining:1,familyKey:'4'}},b={known:true,modernForecast:true,eggIndex:13,eggs:[],opportunities:[opportunity],progress:[{id:4,obtained:0,reserved:0,remaining:1,maxQuantity:1,unknown:false,mismatch:false}]};
 const s={...orig(),collectOnly:true,guestReady:true,supportSlots:2,supportUids:['d'],supportGroups:[d],layerUids:[],residents:[],candidates:[p],eggCap:4,switchSafe:true,breeding:b};
 const i=C.plan(config,s,1000);assert.equal(i.kind,'add');assert.equal(i.uid,'p');assert.equal(i.eggIndex,13);assert.deepEqual(i.breedingProgress,b.progress);
 for(const op of [{...opportunity,eventShinyCount:2},{...opportunity,eventShinyCount:0},{...opportunity,conditional:false},{...opportunity,capacity:{known:true,remaining:0,familyKey:'4'}}])assert.equal(C.plan(config,{...s,breeding:{...b,opportunities:[op]}},1000).kind,'wait');
 for(const progress of [{...b.progress[0],unknown:true},{...b.progress[0],mismatch:true},{...b.progress[0],remaining:0}])assert.equal(C.plan(config,{...s,breeding:{...b,progress:[progress]}},1000).kind,'wait');
 assert.equal(C.plan(config,{...s,breeding:{...b,eggIndex:null}},1000).kind,'wait');
});

test('新版多亲代产蛋只退回名单内确切达标的亲代，其他居民、辅助及蛋位不动',()=>{
 const d=mon('d',100,{ditto:true}),p=mon('p',100,{id:4}),q=mon('q',100,{id:7}),r=mon('r',100,{id:25});
 const config=cfg([],{mode:'breed',parents:[{uid:'d',manualDitto:true},{uid:'p'},{uid:'q'}],feed:{breeding:{trainingParents:false,targets:[{id:4,quantity:1,parents:['p'],allowNormal:false},{id:7,quantity:2,parents:['q'],allowNormal:false}]}}});
 const op=(m,remaining)=>({uid:m.uid,eggId:m.id,conditional:false,deterministic:true,shiny:false,eventShinyCount:0,capacity:{known:true,remaining,familyKey:String(m.id)}});
 const progress=[{id:4,obtained:1,reserved:0,remaining:0,maxQuantity:2,unknown:false,mismatch:false},{id:7,obtained:0,reserved:0,remaining:2,maxQuantity:2,unknown:false,mismatch:false}];
 const b={known:true,modernForecast:true,eggIndex:13,eggs:[],opportunities:[op(p,2),op(q,2)],progress};
 const s={...orig(),collectOnly:true,guestReady:true,supportSlots:2,supportUids:['d'],supportGroups:[d],layerUids:['q','p','r'],residents:[q,p,r],candidates:[],eggCap:4,switchSafe:true,breeding:b};
 const intent=C.plan(config,s,1000);assert.equal(intent.kind,'remove');assert.equal(intent.uid,'p');assert.equal(intent.reason,'done');assert.deepEqual(intent.supportUids,['d']);assert.deepEqual(intent.residentUids,['q','p','r']);
 const after={...s,observedAt:1001,layerUids:['q','r'],residents:[q,r],candidates:[p]};
 assert.equal(C.verify(intent,s,after,1001).kind,'verified');
 assert.equal(C.verify(intent,s,{...after,residents:[r]},1001).kind,'stop');
 assert.equal(C.plan(config,{...s,pcFree:0},1000).kind,'wait');
 assert.equal(C.plan(config,{...s,breeding:{...b,progress:progress.map(x=>({...x,unknown:true}))}},1000).kind,'wait');
 assert.equal(C.plan(config,{...s,breeding:{...b,eggIndex:null}},1000).kind,'wait');
 assert.equal(C.plan(config,after,1001).kind,'wait');
});

test('新版自动模式没有可用百变怪仍训练；玩家明确允许训练兼任才按原生家族余量入驻',()=>{
 const d=mon('d',100,{ditto:true}),p=mon('p',20,{id:4}),q=mon('q',20,{id:7});
 const op={uid:'q',eggId:7,conditional:true,deterministic:true,shiny:false,eventShinyCount:0,capacity:{known:true,remaining:2,familyKey:'7'}};
 const b={known:true,modernForecast:true,eggIndex:5,eggs:[],opportunities:[op],progress:[]};
 const base={...orig(),collectOnly:true,guestReady:true,supportSlots:2,supportUids:[],supportGroups:[],layerUids:[],residents:[],candidates:[q],eggCap:4,switchSafe:true,breeding:b};
 const c=cfg([{uid:'q',target:100}],{mode:'auto',parents:[{uid:'p'}]});
 const noDitto=C.plan(c,base,1000);assert.equal(noDitto.kind,'add');assert.equal(noDitto.mode,'train');assert.equal(noDitto.uid,'q');
 const supported={...base,supportUids:['d'],supportGroups:[d]};
 const explicit={...c,parents:[{uid:'d',manualDitto:true}],feed:{breeding:{trainingParents:true,targets:[]}}};
 const allowed=C.plan(explicit,supported,1000);assert.equal(allowed.kind,'add');assert.equal(allowed.role,'parent');assert.equal(allowed.uid,'q');
 assert.equal(C.plan({...explicit,feed:{breeding:{trainingParents:false,targets:[]}}},supported,1000).kind,'wait');
 assert.equal(C.plan(explicit,{...supported,breeding:{...b,opportunities:[{...op,capacity:{known:true,remaining:0,familyKey:'7'}}]}},1000).kind,'wait');
 const finished={...supported,residents:[{...q,level:100}],candidates:[],layerUids:['q']};
 const release=C.plan(explicit,finished,1000);assert.equal(release.kind,'remove');assert.equal(release.uid,'q');assert.equal(release.mode,'train');
});

test('当前蛋可给多个定向亲代时，采纳已授权目标顺序，不因愿望增加成员或牺牲双闪',()=>{
 const d=mon('d',100,{ditto:true}),p=mon('p',100,{id:4}),q=mon('q',100,{id:7});
 const goals=[{id:7,quantity:2,parents:['q'],allowNormal:false},{id:4,quantity:2,parents:['p'],allowNormal:false}];
 const config=cfg([],{mode:'auto',parents:[{uid:'d',manualDitto:true},{uid:'p'},{uid:'q'}],feed:{breeding:{trainingParents:false,targets:goals}}});
 const op=(m,selected)=>({uid:m.uid,eggId:m.id,conditional:!selected,selectedNow:selected,deterministic:true,shiny:true,withBerry:true,eventTwin:false,eventShinyCount:1,capacity:{known:true,remaining:2,familyKey:String(m.id)}});
 const a=op(p,true),c=op(q,false),progress=goals.map(t=>({id:t.id,obtained:0,reserved:0,remaining:2,maxQuantity:2,unknown:false,mismatch:false})),b={known:true,modernForecast:true,actualParentKnown:true,actualParentUid:p.uid,eggIndex:13,eggs:[],boostQueued:0,berryStock:4,opportunities:[a,c],progress};
 const s={...orig(),collectOnly:true,guestReady:true,supportSlots:2,supportUids:['d'],supportGroups:[d],layerUids:['p'],residents:[p],candidates:[q],eggCap:4,eggWindowMs:90001,switchSafe:true,breeding:b};
 const plan=(change={},opts=config)=>C.plan(opts,{...s,...change},1000);
 const i=plan();assert.equal(i.kind,'remove');assert.equal(i.uid,'p');assert.equal(i.replacement,'q');assert.equal(i.eggIndex,13);assert.deepEqual(i.breedingProgress,progress);
 for(const change of [{eggWindowMs:60000},{pcFree:0},{sourceReady:false},{breeding:{...b,boostQueued:1}},{breeding:{...b,actualParentUid:'foreign'}},{layerUids:['p','r']},{breeding:{...b,opportunities:[{...a,eventTwin:true,eventShinyCount:2},c]}},{breeding:{...b,opportunities:[a,{...c,eventTwin:true}]}},{breeding:{...b,progress:[{...progress[0],remaining:0},progress[1]]}}])assert.notEqual(plan(change).kind,'remove');
 const reversed={...config,feed:{breeding:{...config.feed.breeding,targets:[...goals].reverse()}}};assert.notEqual(plan({breeding:{...b,progress:[...progress].reverse()}},reversed).kind,'remove');
 const normal={...a,shiny:false,eventShinyCount:0,withBerry:false},berryOnly={...c,shiny:false,eventShinyCount:0,withBerry:true};
 const fruit={...b,opportunities:[normal,berryOnly]},authorized={...config,feed:{...config.feed,shinyReserve:2,shinyPolicy:'smart'}};
 assert.equal(plan({breeding:fruit},authorized).replacement,'q');
 for(const [change,opts] of [[{breeding:fruit},config],[{breeding:{...fruit,berryStock:2}},authorized],[{breeding:{...fruit,opportunities:[{...normal,withBerry:true},berryOnly]}},authorized]])assert.notEqual(plan(change,opts).kind,'remove');
});
