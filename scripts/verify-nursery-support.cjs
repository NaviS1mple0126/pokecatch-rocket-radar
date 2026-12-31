'use strict';
// 实际游戏原包与隔离合成账号；生产命令只预览，独立对照才在另一份存档调用原生许愿。
const {fixture}=require('./verify-historical-road-runtime.cjs'),{openHistoricalGame}=require('./historical-game-harness.cjs');
const fs=require('node:fs'),assert=require('node:assert/strict');
const file=process.argv[2],now=Date.parse('2026-12-31T07:00:00Z'),s=fixture(),mon=(id,uid,level,rank=0)=>({id,uid,level,rank,reg:'kanto',xp:0,caughtAt:now-1e7});
s.lastTick=now;s.adv.unlocked=100;s.adv.badges=['Maître'];s.pension={pts:50000,tick:now,eggs:[],mons:[20,51,80,1].map((n,i)=>({mon:mon([1,4,7,25][i],'train'+i,n),candy:0})),prep:{wishes:0}};
s.mons.push(mon(385,'jirachi',100,4),mon(494,'victini',100,0),mon(10,'waiting',10));
const lab=openHistoricalGame(file,s,{modules:['sandbox/nursery-support.js'],originalBusiness:true,fullModules:true,clockFixture:true});
const result=lab.runJSON(`(()=>{const g=T.Game,original=JSON.stringify(g.S),out=[];let n=0;
 for(const [rank,lift] of [[0,false],[4,false],[4,true],[5,false],[5,true]]){
  const snap=JSON.parse(original);snap.mons.find(m=>m.uid==='jirachi').rank=rank;
  if(lift){const v=snap.mons.find(m=>m.uid==='victini');snap.mons=snap.mons.filter(m=>m!==v);snap.pension.mons.push({mon:v,sup:1,at:1});}
  const found=new Set();
  for(let k=1;k<=110;k++){
   snap.pension.prep.wishes=k-1;
   const one=JSON.parse(JSON.stringify(snap));
   runtime.restore(JSON.stringify(one));const before=JSON.stringify(g.S),p=nurserySupportPreview(T,{uid:'jirachi',training:['waiting']});if(before!==JSON.stringify(g.S))throw Error('预览修改当前存档');
   const v=p.variants.find(x=>x.label==='free');if(!v?.prize)throw Error('候选错误 '+JSON.stringify(p));
   const key=v.prize.key;if(found.has(key))continue;
   const actualCopy=JSON.parse(JSON.stringify(snap));
   const a=g.sandbox(actualCopy,()=>{const placed=g.toPension('jirachi',Infinity,true);if(placed.error)throw Error('原生入驻失败 '+placed.error);
    const prize=g.makeWish(),levels=g.S.pension.mons.filter(x=>!x.sup).map(x=>x.mon.level);
    return {prize,levels,cool:g.penWish()};});
   if(a.prize?.key!==key||a.prize.n!==v.prize.n||v.k!==k||a.cool!==86400000||v.cooldown!==0)throw Error('实际祈愿不一致 '+JSON.stringify({v,a}));
   if(key==='levels'){if(JSON.stringify(v.members.map(x=>x.after))!==JSON.stringify(a.levels)||!v.recommend.some(x=>x.uid==='waiting')||v.members.some(x=>x.id===385||x.id===494))throw Error('训练位预测不符');
    out.push({rank,lift,effective:v.rank,k,added:v.prize.n,levels:a.levels});}
   found.add(key);n++;
  }
  if(!found.has('levels'))throw Error('未覆盖升级奖励');
 }
 const edge=[];for(const kind of ['empty','full','lent']){
 const snap=JSON.parse(original);snap.pension.prep.wishes=27;
 if(kind==='empty')snap.pension.mons=[];if(kind==='full')for(const r of snap.pension.mons)r.mon.level=100;if(kind==='lent')snap.pension.mons[0].mon.lent=1;
 runtime.restore(JSON.stringify(snap));const x=nurserySupportPreview(T,{uid:'jirachi'}).variants[0];
 const actual=g.sandbox(JSON.parse(JSON.stringify(snap)),()=>{g.toPension('jirachi',Infinity,true);const prize=g.makeWish();return {key:prize.key,levels:g.penGuests().map(r=>r.mon.level)};});
 if(x.prize.key!=='levels'||actual.key!=='levels'||JSON.stringify(x.members.map(m=>m.after))!==JSON.stringify(actual.levels))throw Error('空位/满级/外借边界不符 '+kind);
 edge.push({kind,levels:actual.levels});}
 const queued=JSON.parse(original);queued.team.push('jirachi');runtime.restore(JSON.stringify(queued));const teamForecast=nurserySupportPreview(T,{uid:'jirachi'}).variants.find(r=>r.label==='free');if(!teamForecast.prize||!teamForecast.prerequisite?.includes('队伍')||!g.S.team.includes('jirachi'))throw Error('队伍中的基拉祈应可只读预览，不得离队');
 const copy=JSON.parse(original),j=copy.mons.find(m=>m.uid==='jirachi');copy.mons=copy.mons.filter(m=>m!==j);copy.pension.mons.push({mon:j,sup:1,at:${now},hold:86400000});copy.pension.prep.wishAt=${now};
 runtime.restore(JSON.stringify(copy));const before=JSON.stringify(g.S),locked=nurserySupportPreview(T,{uid:'jirachi'});if(locked.variants[0].cooldown!==86400000||locked.current[0].hold!==86400000)throw Error('实际冷却/留置错误');
 if(JSON.stringify(g.S)!==before)throw Error('预览改变外层存档');
 return {nativeComparisons:n,edge,teamForecast:teamForecast.prerequisite,levels:out,cooldown:locked.variants[0].cooldown,outerUnchanged:true};})()`);
console.log(JSON.stringify({sha:lab.sha,...result}));
const prod=openHistoricalGame(file,s,{modules:['sandbox/nursery-support.js']});
prod.runJSON('(()=>{'+fs.readFileSync('sandbox/raidlab-engine.js','utf8')+';globalThis.command=dispatch;return true})()');
prod.startAsync(`(async()=>{await command({name:'init',source:raw,save});const result=await command({name:'nurserySupport',args:{uid:'jirachi',now:${now},training:['waiting']},save});return {source:'sandbox/raidlab-engine.js',kind:result.variants[0]?.prize?.key,options:result.candidates.length}})()`);
const dispatched=prod.finishAsync();assert.ok(dispatched.kind);console.log(JSON.stringify(dispatched));
