'use strict';
// 实际原包、每种计划独立合成副本；仅对照代码才执行原生放入/取出/祈愿。
const {fixture}=require('./verify-historical-road-runtime.cjs');
const {openHistoricalGame}=require('./historical-game-harness.cjs');
const fs=require('node:fs'),assert=require('node:assert/strict');
const file=process.argv[2],now=Date.parse('2026-12-31T07:00:00Z'),s=fixture();
const mon=(id,uid,level,rank=0)=>({id,uid,level,rank,reg:'kanto',xp:0,caughtAt:now-86400000});
s.lastTick=now;s.adv.unlocked=100;s.adv.badges=['Maître'];
s.pension={pts:50000,tick:now,eggs:[],prep:{wishes:27},mons:[
 {mon:mon(1,'manual',20),candy:0},{mon:mon(4,'parent',40),candy:0},{mon:mon(7,'old',90),candy:0},{mon:mon(25,'old2',25),candy:0},
 {mon:mon(132,'ditto',100),sup:1,at:1,candy:0}]};
s.mons.push(mon(385,'jirachi',100,4),mon(11,'newgrad',31),mon(16,'newgain',1),mon(19,'lowtarget',70),mon(43,'parentpc',10),mon(63,'team',1),{...mon(58,'lent',1),lent:1},mon(494,'victini',100));
s.team.push('team');
const targets=[['old',100],['old2',100],['newgrad',100],['newgain',100],['lowtarget',80],['parentpc',100],['team',100],['lent',100],['victini',100]].map(([uid,target])=>({uid,target}));
const args={strategy:true,horizon:100,uid:'jirachi',training:targets.map(x=>x.uid),trainingTargets:targets,parentUids:['parent','parentpc']};
const lab=openHistoricalGame(file,s,{modules:['nursery-strategy-plan.js','sandbox/nursery-support.js'],originalBusiness:true,fullModules:true,clockFixture:true});
const model=lab.runJSON(`(()=>{
 const g=T.Game,original=JSON.stringify(g.S),args=${JSON.stringify(args)};
 const v=nurserySupportPreview(T,args).variants.find(x=>x.label==='free');
 if(v.prize.key!=='levels'||v.prize.n!==70||!v.strategy.available)throw Error('预期+70升级 '+JSON.stringify(v));
 const x=v.strategy,ids=p=>p.members.map(m=>m.uid),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 if(!same(x.current.map(m=>m.uid),['manual','parent','old','old2'])||
    !same(ids(x.graduate),['manual','parent','old','newgrad'])||
    !same(ids(x.gain),['manual','parent','old2','newgain']))throw Error('策略没有保留人工/亲代或排序不符 '+JSON.stringify(x));
 if(x.graduate.graduates!==2||x.gain.graduates!==0||x.graduate.gain!==209||x.gain.gain!==270||x.graduate.swaps!==1||x.gain.swaps!==1)throw Error('策略收益统计不符 '+JSON.stringify(x));
 if(!x.graduate.breedingRisk.dittoActive||!x.graduate.breedingRisk.added.includes('newgrad')||x.graduate.breedingRisk.added.includes('parentpc'))throw Error('百变怪繁育风险未正确说明');
 for(const uid of ['team','lent','parentpc'])if(!x.excluded.some(m=>m.uid===uid&&m.blocked))throw Error('不可入驻候选未排除 '+uid);
 const expected=x.basis.find(m=>m.uid==='newgrad');if(!expected||expected.level!==31||expected.cap!==100||expected.target!==100||expected.current!==false||!expected.eligible)throw Error('实时重算basis信息不足');
 let actualChecks=0;
 for(const p of [x.graduate,x.gain]){
  const actual=g.sandbox(JSON.parse(original),()=>{
   const r=g.toPension('jirachi',Infinity,true);if(r.error)throw Error('实际辅助入驻失败 '+r.error);
   for(const m of g.penGuests().slice())if(!p.members.some(row=>row.uid===m.mon.uid)){const result=g.fromPension(m.mon.uid);if(result.error)throw Error('实际取出失败 '+result.error);}
   for(const row of p.members.filter(row=>!row.current)){const result=g.toPension(row.uid,Infinity,false);if(result.error)throw Error('实际训练入驻失败 '+result.error);}
   const prize=g.makeWish();
   return {prize,levels:g.penGuests().map(r=>({uid:r.mon.uid,level:r.mon.level}))};
  });
  if(actual.prize.key!=='levels'||!same(actual.levels,p.members.map(r=>({uid:r.uid,level:r.after}))))throw Error('真实准备与许愿对照不一致 '+JSON.stringify({p,actual}));
  actualChecks++;
 }
 const noParents=nurserySupportPreview(T,{...args,parentUids:undefined}).variants.find(x=>x.label==='free').strategy;
 if(noParents.parentKnown!==false||noParents.graduate.swaps||noParents.graduate.additions||!same(ids(noParents.gain),['manual','parent','old','old2']))throw Error('缺亲代名单却建议换人');
 // 另一个空辅助位的比克提尼只读提示：真实入驻后按新有效阶重新抽奖，并非沿用原结果。
 const open=JSON.parse(original),ditto=open.pension.mons.find(r=>r.mon.uid==='ditto');open.pension.mons=open.pension.mons.filter(r=>r!==ditto);open.mons.push(ditto.mon);
 runtime.restore(JSON.stringify(open));const openPreview=nurserySupportPreview(T,args).variants.find(x=>x.label==='free');
 const alt=openPreview.strategy.victini;if(!alt||alt.boost!==1||alt.effectiveRank!==5||alt.prize.key!=='levels'||alt.prize.n!==100||openPreview.prize.n!==70||x.victini)throw Error('候补比克提尼预测错误');
 let liftChecks=0,liftExamples=[];
 for(const k of [28,1]){
  const snap=JSON.parse(JSON.stringify(open));snap.pension.prep.wishes=k-1;runtime.restore(JSON.stringify(snap));const before=JSON.stringify(g.S),p=nurserySupportPreview(T,args).variants.find(x=>x.label==='free'),o=p.strategy.victini;
  const actual=g.sandbox(JSON.parse(before),()=>{g.toPension('jirachi',Infinity,true);const placed=g.toPension('victini',Infinity,true);if(placed.error)throw Error(placed.error);const rank=g.supportRank(g.penSupports().find(r=>r.mon.uid==='jirachi').mon),prize=g.makeWish();return {rank,prize};});
  if(actual.rank!==o.effectiveRank||actual.prize.key!==o.prize.key||actual.prize.n!==o.prize.n||JSON.stringify(g.S)!==before)throw Error('比克提尼真实入驻/奖励与提示不一致');
  liftChecks++;liftExamples.push({k,rank:actual.rank,base:p.prize.key,boosted:o.prize});
 }
 runtime.restore(original);
 const hatchRow=v.calendar.find(r=>r.prize.key==='hatch');if(!hatchRow)throw Error('待测孵化奖励未出现');
 const hatchSave=JSON.parse(original);hatchSave.pension.prep.wishes=hatchRow.k-1;hatchSave.pension.eggs=[
  {id:1,uid:'ready',k:1,reg:'kanto',laidAt:${now}-86400000,hatchAt:${now}-1},
  {id:4,uid:'waiting',k:2,reg:'kanto',laidAt:${now},hatchAt:${now}+86400000},
  {id:7,uid:'twin-ready',k:3,reg:'kanto',laidAt:${now}-86400000,hatchAt:${now}-1,two:{uid:'twinr',k:4}},
  {id:25,uid:'twin-wait',k:5,reg:'kanto',laidAt:${now},hatchAt:${now}+86400000,two:{uid:'twinw',k:6}}];
 runtime.restore(JSON.stringify(hatchSave));const prior=JSON.stringify(g.S),h=nurserySupportPreview(T,args).variants.find(x=>x.label==='free');
 if(h.prize.key!=='hatch'||h.prize.hatchCount!==3||h.prize.hatchSlots!==2||h.strategy.gain.swaps||h.strategy.graduate.additions)throw Error('孵化策略数量/换人不符 '+JSON.stringify(h));
 const actualHatch=g.sandbox(JSON.parse(prior),()=>{g.toPension('jirachi',Infinity,true);const waiting=g.S.pension.eggs.filter(e=>!g.eggReady(e)).map(e=>e.uid),reward=g.makeWish();
  return {reward,changed:g.S.pension.eggs.filter(e=>waiting.includes(e.uid)&&g.eggReady(e)).reduce((n,e)=>n+1+Number(!!e.two),0)};});
 if(actualHatch.reward.key!=='hatch'||actualHatch.changed!==3||JSON.stringify(g.S)!==prior)throw Error('实际孵化数量不符');
 return {nativePlans:actualChecks,liftChecks,liftExamples,graduate:{uids:ids(x.graduate),gain:x.graduate.gain,graduates:x.graduate.graduates},gain:{uids:ids(x.gain),gain:x.gain.gain,graduates:x.gain.graduates},missingParentsProtected:true,hatchCount:h.prize.hatchCount,hatchSlots:h.prize.hatchSlots,excluded:x.excluded.map(m=>({uid:m.uid,reason:m.reason}))};
})()`);
console.log(JSON.stringify({sha:lab.sha,...model}));
const prod=openHistoricalGame(file,s,{modules:['nursery-strategy-plan.js','sandbox/nursery-support.js']});
prod.runJSON('(()=>{'+fs.readFileSync('sandbox/raidlab-engine.js','utf8')+';globalThis.command=dispatch;return true})()');
prod.startAsync(`(async()=>{await command({name:'init',source:raw,save});const model=await command({name:'nurserySupport',args:{...(${JSON.stringify(args)}),now:${now}},save});const v=model.variants.find(x=>x.label==='free');return {graduate:v.strategy.graduate.members.map(r=>r.uid),gain:v.strategy.gain.members.map(r=>r.uid),prize:v.prize}})()`);
const dispatched=prod.finishAsync();assert.deepEqual(dispatched.graduate,['manual','parent','old','newgrad']);assert.deepEqual(dispatched.gain,['manual','parent','old2','newgain']);console.log(JSON.stringify({source:'raidlab-engine.js',...dispatched}));
