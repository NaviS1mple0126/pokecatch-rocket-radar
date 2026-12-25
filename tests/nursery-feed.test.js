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
