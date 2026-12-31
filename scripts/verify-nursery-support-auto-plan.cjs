'use strict';
// 原生原包隔离测试：规划只读取，测试副本才执行独立原生辅助动作核对收益。
const {fixture}=require('./verify-historical-road-runtime.cjs');
const {openHistoricalGame}=require('./historical-game-harness.cjs');
const fs=require('node:fs'),assert=require('node:assert/strict');
const file=process.argv[2],now=Date.parse('2026-12-31T07:00:00Z'),s=fixture();
const mon=(id,uid,level=100,rank=0,shiny=false)=>({id,uid,level,rank,reg:'kanto',xp:0,shiny,caughtAt:now-86400000});
s.lastTick=now;s.adv.unlocked=100;s.adv.badges=['Maître'];s.pension={pts:50000,tick:now,eggs:[],prep:{wishes:0},mons:[
 {mon:mon(25,'train',20),candy:0},{mon:mon(132,'ditto',100,0,true),sup:1,at:1,candy:0},{mon:mon(531,'old-xp',100,0),sup:1,at:1,candy:0}]};
s.mons.push(mon(200,'electric-xp',100,5),mon(322,'wrong-type',100,5),mon(531,'generic-xp',100,4),mon(385,'jirachi',100,5),mon(492,'spare',100,5),
 mon(113,'hatch',100,5),mon(494,'victini',100,5),mon(52,'money',100,5));
const lab=openHistoricalGame(file,s,{modules:['native-nursery-support-plan.js'],originalBusiness:true,fullModules:true,clockFixture:true});
const result=lab.runJSON(`(()=>{
 const g=T.Game,P=PCG_NATIVE_NURSERY_SUPPORT_AUTO_PLAN,initial=JSON.stringify(g.S),examples=[];
 const cfg=(mode='train',locked=[],parents=[{uid:'ditto',manualDitto:true}],queue=[{uid:'train',target:100}])=>({scope:'synthetic',mode,queue,parents,feed:{supportAuto:{enabled:true,locked},breeding:{targets:[]}}});
 function frame(config,room=4){
  const L=g.S.pension.mons,guests=L.filter(r=>!r.sup),sup=L.filter(r=>r.sup),layers=g.pensionLayers().map(r=>r.mon.uid);
  const wanted=new Set([...(config.queue||[]),...(config.parents||[])].map(x=>x.uid));
  return {scope:'synthetic',sourceReady:true,snapshotComplete:true,guestReady:true,switchSafe:true,residents:guests.map(r=>({uid:r.mon.uid,id:r.mon.id,level:r.mon.level})),supportUids:sup.map(r=>r.mon.uid),
   supportSlots:g.penOpen('support'),eggCap:g.penOpen('eggs'),eggs:g.S.pension.eggs.map(e=>({uid:e.uid})),layerUids:layers,eggWindowMs:180000,
   candidates:g.S.mons.filter(m=>wanted.has(m.uid)).map(m=>({uid:m.uid,ditto:m.id===g.DITTO,canAdd:true,canSupport:true})),
   breeding:{known:true,modernForecast:true,opportunities:layers.map(uid=>({uid,capacity:{known:true,remaining:room}})),progress:config.feed.breeding.targets.map(x=>({id:x.id,remaining:room,unknown:false,mismatch:false}))}};
 }
 function preview(snapshot,config,room=4,options={verified:true,protected:()=>false}){
  runtime.restore(JSON.stringify(snapshot));const before=JSON.stringify(g.S),view=frame(config,room),p=P.plan(T,config,view,options);
  if(JSON.stringify(g.S)!==before)throw Error('预测改变原生外层状态');return {p,before,view};
 }
 function act(before,p){
  return g.sandbox(JSON.parse(before),()=>{
   const result=p.action==='add'?g.toPension(p.candidateUid,Infinity,true):g.swapPension(p.candidateUid,p.replaceUid);
   if(!result||result.error)throw Error('真实辅助动作未获原生许可 '+JSON.stringify({p,result}));
   const support=g.penSupports().map(r=>r.mon.uid),guests=g.penGuests().map(r=>r.mon.uid);
   if(JSON.stringify({supports:support,guests})!==JSON.stringify({supports:p.after.supports,guests:p.after.guests}))throw Error('原生名单回执不符');
   const score=p.mode==='train'?p.benefit.after.perTarget.map(r=>({uid:r.uid,bonus:g.supportXp(g.penGuests().find(x=>x.mon.uid===r.uid).mon)})):[];
   if(score.some((x,i)=>Math.abs(x.bonus-p.benefit.after.perTarget[i].bonus)>1e-7))throw Error('实际原生经验加成不一致');
   const hatch=g.penSupports().find(r=>g.supportKey(r.mon.id)==='hatch'),twin=hatch?g.twinRate(g.supportRank(hatch.mon)):0;
   if(p.mode==='breed'&&twin!==p.benefit.after.twin)throw Error('实际原生双胞胎概率不一致');
   return {support,guests,score,twin};
  });
 }
 const original=JSON.parse(initial),train=cfg(),test=preview(original,train);
 if(test.p.kind!=='action'||test.p.candidateUid!=='electric-xp'||test.p.replaceUid!=='old-xp'||test.p.score.after[0]<=test.p.score.before[0])throw Error('训练对应属性计划错误 '+JSON.stringify(test.p));
 examples.push({case:'训练属性优先',plan:test.p,actual:act(test.before,test.p)});
 const locked=preview(original,cfg('train',['old-xp']));if(locked.p.kind!=='wait')throw Error('锁定辅助被替换');
 const hold=JSON.parse(initial);hold.pension.mons.find(r=>r.mon.uid==='old-xp').at=${now};if(preview(hold,train).p.kind!==(typeof g.wishMon==='function'?'action':'wait'))throw Error('原生留置被绕过');
 const reserved=cfg('train',[],[{uid:'ditto',manualDitto:true},{uid:'electric-xp'}],[{uid:'train',target:100},{uid:'generic-xp',target:100}]);
 const unavailable=preview(original,reserved,4,{verified:true,protected:u=>u==='wrong-type'});
 if(unavailable.p.candidateUid==='electric-xp'||unavailable.p.candidateUid==='generic-xp'||unavailable.p.candidateUid==='wrong-type')throw Error('亲代/训练/路闪保护被绕过');
 const withWish=JSON.parse(initial),j=withWish.mons.find(m=>m.uid==='jirachi');withWish.mons=withWish.mons.filter(m=>m!==j);withWish.pension.mons.find(r=>r.mon.uid==='old-xp').mon=j;
 if(typeof g.wishMon!=='function'&&preview(withWish,train).p.kind!=='wait')throw Error('祈愿组合被改变');
 const bad=preview(original,train,4,{verified:false,protected:()=>false});if(bad.p.kind!=='wait'||bad.p.ok!==false)throw Error('未知构建输出动作');
 // 培育屋空蛋槽、授权亲代+既有百变怪：核实双胞胎/未来新蛋，而非承诺旧蛋加速。
 const breedSave=JSON.parse(initial),old=breedSave.pension.mons.find(r=>r.mon.uid==='old-xp');breedSave.pension.mons=breedSave.pension.mons.filter(r=>r!==old);breedSave.mons.push(old.mon);
 breedSave.pension.mons.find(r=>r.mon.uid==='train').mon.id=1;
 const breed=cfg('breed',[],[{uid:'ditto',manualDitto:true},{uid:'train'}],[]);
 const b=preview(breedSave,breed);
 if(b.p.kind!=='action'||b.p.candidateUid!=='hatch'||b.p.replaceUid!==null)throw Error('繁育应优先未来新蛋孵化及双胎 '+JSON.stringify(b.p));
 examples.push({case:'原生孵化双胎候补',plan:b.p,actual:act(b.before,b.p)});
 const one=preview(breedSave,breed,1);if(one.p.candidateUid==='hatch')throw Error('单目标家族余量不能增加双胎');
 const queued=JSON.parse(JSON.stringify(breedSave));queued.pension.bx=1;if(preview(queued,breed).p.kind!=='wait')throw Error('已预喂果仍改变蛋序');
 const manualParent=cfg('breed',[],[{uid:'ditto',manualDitto:true}],[]);if(preview(breedSave,manualParent).p.kind!=='wait')throw Error('未授权可产蛋成员被进一步自动安排');
 const full=JSON.parse(JSON.stringify(breedSave));full.pension.eggs=Array.from({length:4},(_,i)=>({uid:'e'+i,id:1,k:i,laidAt:${now},hatchAt:${now}+86400000,reg:'kanto'}));
 if(preview(full,breed).p.kind!=='wait')throw Error('满蛋槽仅繁育错误加速当前蛋');
 const auto=cfg('auto',[],[{uid:'ditto',manualDitto:true},{uid:'train'}],[{uid:'train',target:100}]),a=preview(full,auto);
 if(a.p.mode!=='train'||a.p.candidateUid==='hatch')throw Error('自动轮换满蛋槽未使用训练模式');
 // 已授权但暂不能入驻的百变怪仍保留一个空辅助位，避免被自由收益占满。
 const reservedSave=JSON.parse(initial),d=reservedSave.pension.mons.find(r=>r.mon.uid==='ditto');reservedSave.pension.mons=reservedSave.pension.mons.filter(r=>r!==d);reservedSave.mons.push({...d.mon,lent:true});
 const blockedDitto=cfg('auto',[],[{uid:'ditto',manualDitto:true},{uid:'train'}]);
 if(preview(reservedSave,blockedDitto).p.kind!=='wait')throw Error('有空蛋槽却抢占已授权百变怪辅助位');
 reservedSave.pension.eggs=full.pension.eggs;const reserveFull=preview(reservedSave,blockedDitto);
 if(reserveFull.p.kind==='action'&&reserveFull.p.action==='add')throw Error('暂时满蛋槽也不能占用已授权百变怪预留位');
 // 无实际训练/繁育目标时保留空位，避免被动生产辅助占用未来位置。
 const passive=JSON.parse(initial);const prev=passive.pension.mons.find(r=>r.mon.uid==='old-xp');passive.pension.mons=passive.pension.mons.filter(r=>r!==prev);passive.mons.push(prev.mon);
 const c=preview(passive,cfg('train',[],[{uid:'ditto',manualDitto:true}],[]));
 if(c.p.kind!=='wait'||c.p.candidateUid!==null||c.p.before.supports.length!==1)throw Error('无目标不得填补被动收益 '+JSON.stringify(c.p));
 examples.push({case:'空闲保留辅助空位',plan:{...c.p,score:{before:[0,0,0],after:[0,0,0]}},actual:{support:c.p.before.supports,guests:c.p.before.guests}});
 // 平分：原生效果已经一样时不触碰。
 const tie=JSON.parse(initial),current=tie.pension.mons.find(r=>r.mon.uid==='old-xp'),candidate=tie.mons.find(m=>m.uid==='electric-xp');tie.mons=tie.mons.filter(m=>m!==candidate);tie.mons.push(current.mon);current.mon=candidate;
 const t=preview(tie,train);if(t.p.kind!=='wait')throw Error('平分/已有最优辅助被替换');
 // 压力夹具：实际原包函数，合成大库存；计时仅代表隔离 Node，不是玩家 Chrome 帧率。
 const stress=JSON.parse(initial);
 stress.adv.badges=[...new Set([...stress.adv.badges,'Forêt'])];
 // 一种普通和一种异色的实际物种库存；原生加载可能消除非法重复个体。
 const seen=new Set();for(const species of T.POKEDEX){
  if(!g.DEX[species.id]||seen.has(species.id))continue;seen.add(species.id);
  for(const shiny of [false,true]){
   if(shiny&&T.SPECIALS?.noShiny(species.id))continue;
   const id=species.id,reg=g.homeKey(g.nativeHome(id,undefined)||g.homeHere());
   stress.mons.push({uid:'bulk'+id+(shiny?'s':'n'),id,reg,level:100,rank:id%6,xp:0,shiny});
  }
 }
 runtime.restore(JSON.stringify(stress));
 const supportKeys=['xp','typexp','hatch','lift','copy','money','sweet','candy','seek','find','geode'],enriched=JSON.parse(JSON.stringify(g.S)),extraSpecies=new Set();
 for(const m of g.S.mons){
  if(extraSpecies.size>=12)break;
  if(!supportKeys.includes(g.supportKey(m.id))||extraSpecies.has(m.id)||g.isDup({id:m.id,reg:m.reg,shiny:!!m.shiny},m.reg))continue;
  extraSpecies.add(m.id);enriched.mons.push({...m,uid:'extra-support'+m.id});
 }
 runtime.restore(JSON.stringify(enriched));const stressRaw=JSON.stringify(g.S),stressFrame=frame(train),times=[];
 const objectiveCount=g.S.mons.filter(m=>['xp','typexp','hatch','lift','copy'].includes(g.supportKey(m.id))).length,supportCount=g.S.mons.filter(m=>['xp','typexp','hatch','lift','copy','money','sweet','candy','seek','find','geode'].includes(g.supportKey(m.id))).length;
 let last;
 for(let i=0;i<100;i++){const at=Date.now();last=P.plan(T,train,stressFrame,{verified:true,protected:()=>false});times.push(Date.now()-at);if(last.kind!=='action')throw Error('大库存规划失效');}
 if(JSON.stringify(g.S)!==stressRaw||g.S.mons.length<1000||supportCount<100)throw Error('大库存夹具或只读边界不符 '+JSON.stringify({same:JSON.stringify(g.S)===stressRaw,stock:g.S.mons.length,objectiveCount,supportCount}));
 times.sort((a,b)=>a-b);const perf={stock:g.S.mons.length,objectiveCount,supportCount,iterations:times.length,minMs:times[0],p50Ms:times[49],p95Ms:times[94],maxMs:times.at(-1),totalMs:times.reduce((a,b)=>a+b,0),finalUid:last.candidateUid};
 return {checks:15,perf,examples:examples.map(e=>({case:e.case,uid:e.plan.candidateUid,replaced:e.plan.replaceUid,mode:e.plan.mode,before:e.plan.score.before,after:e.plan.score.after,actual:e.actual}))};
})()`);
console.log(JSON.stringify({sha:lab.sha,...result}));
