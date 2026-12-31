const test=require('node:test'),assert=require('node:assert/strict'),F=require('../nursery-feed.js');
const GOAL=14400000,M=60000,now=10000;
const stock={'berry-oran':20,'berry-pecha':3,'berry-sitrus':2};
const cfg={scope:'a',enabled:true,mode:'breed',parents:[{uid:'d'},{uid:'p'}],feed:{enabled:true,fruits:{'berry-oran':0,'berry-pecha':0,'berry-sitrus':0}}};
function state(extra={}){
  return {scope:'a',observedAt:now,online:true,activeTab:true,clockSure:true,settlementIdle:true,modalIdle:true,snapshotComplete:true,
    sourceReady:true,nativeActionIdle:true,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true,switchSafe:true,
    residents:[{uid:'d',ditto:true},{uid:'p',ditto:false,breedingEligible:true}],eggCap:4,eggs:[{uid:'old',ready:false}],hatched:9,
    feed:{known:true,dittoUid:'d',parentUids:['p'],goalMs:GOAL,progressMs:GOAL-20*M,tickMs:1000,gameTime:1000,stock:{...stock},pendingGifts:0},...extra};
}
const plan=s=>F.plan(cfg,s,now);
test('催蛋只认三种明确加速果；默认关闭，保底库存、最少浪费及最大推进',()=>{
 assert.deepEqual(F.normalize(),{enabled:false,fruits:{},fullOnly:false});
 assert.deepEqual(F.normalize({enabled:true,fruits:{'belue-berry':0,'berry-sitrus':-1,'berry-pecha':8,'berry-oran':2}}),
   {enabled:true,fruits:{'berry-oran':2,'berry-pecha':8},fullOnly:false});
 assert.equal(F.plan({...cfg,feed:undefined},state(),now).kind,'wait');
 const a=plan(state());assert.equal(a.kind,'feed');assert.equal(a.berry,'berry-pecha');assert.equal(a.uid,'d');
 assert.equal(F.choose(20*M,{'berry-oran':0,'berry-pecha':1,'berry-sitrus':1},cfg.feed),'berry-sitrus','避免先用15再浪费25min');
 assert.equal(F.choose(4*M,stock,cfg.feed),'berry-oran');
 assert.equal(F.choose(60*M,{'berry-oran':1,'berry-pecha':0,'berry-sitrus':0},cfg.feed),'berry-oran');
 assert.equal(F.choose(60*M,{'berry-oran':1,'berry-pecha':0,'berry-sitrus':0},{...cfg.feed,fullOnly:true}),null);
 assert.equal(F.choose(5*M,stock,{...cfg.feed,fruits:{...stock}}),null);
});
test('换账号、待确认状态、名单外亲代、已满/就绪蛋、未处理任务均不消耗',()=>{
 for(const extra of [
   {scope:'b'}, {snapshotComplete:false}, {nativeActionIdle:false}, {userIdle:false},{switchSafe:false},{eggCap:1},
   {eggs:[{uid:'old',ready:true,disposition:'collect'}]},{eggs:[{uid:'old',ready:true,disposition:'unknown'}]},
   {feed:{...state().feed,pendingGifts:1}}, {feed:{...state().feed,known:false}},
   {feed:{...state().feed,parentUids:['other']}},{feed:{...state().feed,gameTime:40000}},
   {residents:[...state().residents,{uid:'not-listed',ditto:false,breedingEligible:null}]}
 ])assert.equal(plan(state(extra)).kind,'wait');
 assert.equal(F.plan({...cfg,mode:'train'},state(),now).kind,'wait');
 assert.equal(F.plan({...cfg,parents:[{uid:'d'}]},state(),now).kind,'wait');
});
test('明确跳过的异色重复蛋不阻塞其他空位催蛋；仍禁止收取该蛋和未知蛋',()=>{
 const s=state({eggs:[{uid:'s',ready:true,disposition:'skip'}]});
 assert.equal(plan(s).kind,'wait');assert.equal(F.plan({...cfg,collectEggs:true},s,now).kind,'feed');
 assert.equal(F.plan({...cfg,collectEggs:true},{...s,eggCap:1},now).kind,'wait');
 assert.equal(F.plan({...cfg,collectEggs:true},{...s,eggs:[...s.eggs,{uid:'u',ready:true,disposition:'unknown'}]},now).kind,'wait');
});
test('库存恰扣一且原生进度增加严格验证，允许正常计时漂移但拒绝来源、库存或亲代变更',()=>{
 const before=state(),i=plan(before),after={...before,observedAt:now+2000,feed:{...before.feed,stock:{...stock,'berry-pecha':2},
   tickMs:2000,gameTime:2000,progressMs:before.feed.progressMs+15*M+1000}};
 assert.equal(F.verify(i,before,after,now+2000).kind,'verified');
 assert.equal(F.verifyNative(i,before,after,{key:'berry-pecha',gained:15*M,eggs:[],ditto:true,full:false},now+2000).kind,'verified');
 assert.equal(F.sameAction(i,plan({...before,feed:{...before.feed,tickMs:2000,gameTime:2000,progressMs:before.feed.progressMs+1000}})),true);
 for(const q of [
   {...after,scope:'b'}, {...after,hatched:10}, {...after,eggs:[]},
   {...after,feed:{...after.feed,stock:{...stock,'berry-pecha':1}}},
   {...after,feed:{...after.feed,stock:{...stock,'berry-pecha':2,'berry-oran':19}}},
   {...after,feed:{...after.feed,progressMs:before.feed.progressMs}},
   {...after,feed:{...after.feed,parentUids:['other']}},
 ])assert.equal(F.verify(i,before,q,now+2000).kind,'stop');
 assert.equal(F.verifyNative(i,before,after,{key:'berry-pecha',gained:1,eggs:[],ditto:true,full:false},now+2000).kind,'stop');
});
test('新蛋仅在原生剩余进度被填满后确认；不增加孵化计数，不接受重复或丢失旧蛋',()=>{
 const s=state({feed:{...state().feed,progressMs:GOAL-4*M}}),i=plan(s);assert.equal(i.berry,'berry-oran');
 const after={...s,observedAt:now+1,eggs:[...s.eggs,{uid:'new',ready:false}],
   feed:{...s.feed,stock:{...stock,'berry-oran':19},progressMs:0}};
 const native={key:'berry-oran',gained:4*M,eggs:[{uid:'new'}],ditto:true,full:false};
 assert.equal(F.verifyNative(i,s,after,native,now+1).kind,'verified');
 assert.equal(F.verify(i,s,after,now+1).kind,'verified');
 assert.equal(F.verifyNative(i,s,after,{...native,eggs:[{uid:'other'}]},now+1).kind,'stop');
 assert.equal(F.verify(i,s,{...after,eggs:[{uid:'new',ready:false}]},now+1).kind,'stop');
 assert.equal(F.verify(i,s,{...after,eggs:[...after.eggs,{uid:'extra',ready:false}]},now+1).kind,'stop');
});

test('靛莓果独立于催产授权，每枚蛋仅补一颗；保留库存和手动预存都被尊重',()=>{
 const ready=(waiting=0,stock=3)=>{const s=state();s.feed.belue={waiting,stock};return s;};
 const next=(s,c)=>F.plan({...cfg,feed:c},s,now);
 const only={shinyReserve:2},both={...cfg.feed,shinyReserve:2};
 assert.equal(next(ready(),only).berry,F.BELUE);assert.equal(next(ready(),both).berry,F.BELUE);
 assert.notEqual(plan(ready()).berry,F.BELUE,'旧配置未授权闪果');
 for(const w of [1,2,3,4]){assert.equal(next(ready(w),only).kind,'wait');assert.equal(next(ready(w),both).berry,'berry-pecha');}
 assert.equal(next(ready(0,2),only).kind,'wait');assert.equal(next(ready(0,2),both).berry,'berry-pecha');
 for(const bad of [ready(5),ready(-1),ready(0,-1),state()])assert.equal(next(bad,only).kind,'wait');
 for(const change of [{eggs:Array.from({length:4},(_,k)=>({uid:'e'+k,ready:false}))},{residents:[]},{sourceReady:false},{scope:'b'}])
  assert.equal(next({...ready(),...change},only).kind,'wait');
 const s=ready(),i=next(s,only),after={...ready(1,2),observedAt:now+10};
 assert.equal(F.verifyNative(i,s,after,true,now+10).kind,'verified');assert.equal(F.verify(i,s,after,now+10).kind,'verified');
 assert.equal(F.verifyNative(i,s,after,{},now+10).kind,'stop');
 for(const bad of [ready(0,2),ready(1,3),ready(2,2),ready(1,1)])assert.equal(F.verify(i,s,{...bad,observedAt:now+10},now+10).kind,'stop');
});

test('已核实普通桥接蛋：即便用户旧策略为每蛋靛莓果也不浪费异色果；催蛋果仍按库存保留',()=>{
 const s=state();s.feed.belue={waiting:0,stock:5};const decision={kind:'parent',uid:'p',targetId:25,eggIndex:3,opportunity:'bridge',useBerry:false};
 const auto={...cfg,mode:'auto',feed:{...cfg.feed,shinyReserve:2}};
 assert.equal(F.plan(auto,s,now,s.residents,decision).berry,'berry-pecha');
 assert.equal(F.plan({...auto,feed:{...auto.feed,fruits:{...stock}}},s,now,s.residents,decision).kind,'wait');
 assert.equal(F.plan({...auto,feed:{shinyReserve:2}},s,now,s.residents,decision).kind,'wait');
});

test('新版辅助百变怪智能靛莓单次消费，保留库存、目标与辅助证明均独立核对',()=>{
 const options={...cfg,collectEggs:false,feed:{shinyReserve:1,shinyPolicy:'smart',breeding:{trainingParents:false,targets:[{id:4,quantity:1,parents:['p'],allowNormal:false}]}}};
 const p={...state().feed,modern:true,supportUids:['d'],belue:{stock:4,waiting:0}},b={modernForecast:true,actualParentKnown:true,actualParentUid:'p',eggIndex:3,eggs:[],opportunities:[{uid:'p',eggId:4,selectedNow:true,deterministic:true,shiny:false,withBerry:true,eventShinyCount:0,capacity:{known:true,remaining:1,familyKey:'4'}}],progress:[{id:4,obtained:0,reserved:0,remaining:1,maxQuantity:1,unknown:false,mismatch:false}]};
 const s=state({collectOnly:true,guestReady:true,supportUids:['d'],layerUids:['p'],residents:[{uid:'p',ditto:false}],eggs:[],feed:p,breeding:b});
 const i=F.planModern(options,s,now);assert.equal(i.kind,'feed');assert.equal(i.berry,F.BELUE);assert.deepEqual(i.supportUids,['d']);assert.equal(i.eggIndex,3);
 for(const altered of [{...s,supportUids:['x']},{...s,layerUids:['x']},{...s,feed:{...p,belue:{stock:1,waiting:0}}},{...s,feed:{...p,belue:{stock:4,waiting:1}}},{...s,breeding:{...b,progress:[{...b.progress[0],remaining:0}]}},{...s,breeding:{...b,opportunities:[{...b.opportunities[0],eventShinyCount:1}]}},{...s,online:false}])assert.equal(F.planModern(options,altered,now).kind,'wait');
 assert.equal(F.sameAction(i,{...i,supportUids:['x']}),false);
 const after={...s,observedAt:now+1,feed:{...p,belue:{stock:3,waiting:1}}};assert.equal(F.verifyNative(i,s,after,true,now+1).kind,'verified');
 assert.equal(F.verifyNative(i,s,{...after,supportUids:['x']},true,now+1).kind,'stop');assert.equal(F.verifyNative(i,s,after,false,now+1).kind,'stop');
});

test('新版催产果核验一个物理槽的两颗独立蛋、预存靛莓、父母和家族容量',()=>{
 const options={...cfg,feed:{enabled:true,fruits:{'berry-oran':1}}},p={...state().feed,modern:true,supportUids:['d','h'],progressMs:GOAL-2*M,belue:{stock:3,waiting:2}},b={modernForecast:true,actualParentKnown:true,actualParentUid:'p',eggIndex:7,eggs:[],opportunities:[{uid:'p',eggId:4,selectedNow:true,deterministic:true,shiny:true,withBerry:true,eventShinyCount:1,eventTwin:true,capacity:{known:true,remaining:2,familyKey:'4'}}]};
 const s=state({collectOnly:true,guestReady:true,supportUids:['d','h'],layerUids:['p'],residents:[{uid:'p',ditto:false}],eggs:[],feed:p,breeding:b});
 const i=F.planModern(options,s,now);assert.equal(i.kind,'feed');assert.equal(i.berry,'berry-oran');assert.deepEqual(i.feedProof.event,{index:7,id:4,parent:'p',twin:true,shiny:1});
 const primary={uid:'egg',id:4,eggIndex:7,parentUid:'p',shinyState:'predicted-shiny'},twin={uid:'twin',id:4,eggIndex:8,parentUid:'p',shinyState:'predicted-ordinary'},next={...s,observedAt:now+1,eggs:[{uid:'egg',ready:false,twinUid:'twin'}],breeding:{...b,eggs:[{...primary,twin}]},feed:{...p,progressMs:0,stock:{...p.stock,'berry-oran':19},belue:{stock:3,waiting:0}}};
 const result={key:i.berry,gained:2*M,eggs:[{uid:'egg'}],ditto:true,full:false};assert.equal(F.verifyNative(i,s,next,result,now+1).kind,'verified');
 for(const altered of [{...next,breeding:{...b,eggs:[primary]}},{...next,breeding:{...b,eggs:[{...primary,twin:{...twin,parentUid:'wrong'}}]}},{...next,feed:{...next.feed,belue:{stock:3,waiting:1}}}])assert.equal(F.verifyNative(i,s,altered,result,now+1).kind,'stop');
 assert.equal(F.sameAction(i,{...i,feedProof:{...i.feedProof,event:{...i.feedProof.event,index:8}}}),false);
});

test('新版训练兼任催果仅受已明确授权且未达训练目标的真实亲代约束',()=>{
 const options={...cfg,parents:[{uid:'d',manualDitto:true}],queue:[{uid:'p',target:100}],feed:{enabled:true,fruits:{'berry-oran':0},breeding:{trainingParents:true,targets:[]}}};
 const p={...state().feed,modern:true,supportUids:['d'],belue:{stock:4,waiting:0}},b={modernForecast:true,actualParentKnown:true,actualParentUid:'p',eggIndex:3,eggs:[],opportunities:[{uid:'p',eggId:4,selectedNow:true,deterministic:true,shiny:false,withBerry:false,eventShinyCount:0,capacity:{known:true,remaining:2,familyKey:'4'}}]};
 const s=state({collectOnly:true,guestReady:true,supportUids:['d'],layerUids:['p'],residents:[{uid:'p',ditto:false,level:20}],eggs:[],feed:p,breeding:b});
 assert.equal(F.planModern(options,s,now).kind,'feed');
 assert.equal(F.planModern({...options,feed:{...options.feed,breeding:{trainingParents:false,targets:[]}}},s,now).kind,'wait');
 assert.equal(F.planModern(options,{...s,residents:[{uid:'p',ditto:false,level:100}]},now).kind,'wait');
 assert.equal(F.planModern({...options,queue:[]},s,now).kind,'wait');
});
