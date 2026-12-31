// 隔离存档对照原生每日祈愿、奖励序列与辅助留置。
'use strict';
const assert=require('node:assert/strict');
const {fixture}=require('./verify-historical-road-runtime.cjs');
const {openHistoricalGame}=require('./historical-game-harness.cjs');
const s=fixture(),now=Date.parse('2027-01-01T07:00:00Z');
const mon=(id,uid,level,rank=0)=>({id,uid,level,rank,reg:'kanto',xp:0,caughtAt:now-1e7});
s.lastTick=now;
s.adv.unlocked=100;
s.adv.badges=['Maître'];
s.pension={pts:50000,tick:now,eggs:[],mons:[{mon:mon(4,'training',35),candy:0},
 {mon:mon(494,'lift',100),sup:1,at:now,candy:0},{mon:mon(113,'hatch',100),sup:1,at:now,candy:0}],prep:{wishes:7}};
s.mons.push(mon(385,'jirachi',100,5),{...mon(385,'low',100,1),shiny:true});
s.pension.mons.push({mon:mon(132,'layer',100),sup:1,lay:1,at:now,candy:0});
const lab=openHistoricalGame(process.argv[2],s,{modules:['nursery-eta.js','nursery-strategy-plan.js','sandbox/nursery-support.js'],originalBusiness:true,fullModules:true,clockFixture:true});
const result=lab.runJSON(`(()=>{
 const g=T.Game,original=JSON.stringify(g.S);
 const layout=PCG_NURSERY_ETA.supportLayout(g.S.pension,T.CONFIG.PENSION);
 if(layout?.layer?.mon?.uid!=='layer'||layout.layer.mon!==g.pensionDitto()||layout.supports.length!==2||g.penSupports().length!==2)throw Error('独立繁育位与辅助位不符');
 const view=nurserySupportPreview(T,{uid:'low',horizon:100,strategy:true});
 const v=view.variants[0];
 if(!v.daily||v.k!==8||v.rank!==g.wishRank(g.wishMon())||v.strategy?.victini||view.uid!=='jirachi')throw Error(JSON.stringify(view).slice(0,600));
 for(const row of v.calendar){
   const copy=JSON.parse(original);
   copy.wish={n:row.k-1,at:0};
   g.sandbox(copy,()=>{
     const gift=g.makeWish();
     if(!gift||gift.key!==row.prize.key||gift.n!==row.prize.n||gift.t!==row.prize.t)throw Error(JSON.stringify({row,gift}));
     if(gift.key==='egg'&&(gift.egg.mon?.id??gift.egg.id)!==row.prize.eggId)throw Error('闪蛋物种不符');
   });
 }
 const left=at=>{const copy=JSON.parse(original);copy.wish={at,n:12};runtime.restore(JSON.stringify(copy));return nurserySupportPreview(T,{uid:'jirachi',horizon:1}).variants[0].cooldown};
 if(JSON.stringify(g.S)!==original)throw Error('预览修改存档');
 const time=g.time(),same=left(time-60000),prior=left(time-86400000);
 const before=left(Date.parse('2026-12-31T22:59:59Z')),after=left(Date.parse('2026-12-31T23:00:00Z'));
 if(before!==0||after<=0)throw Error('巴黎零点重置不符');
 runtime.restore(original);
 return {count:v.calendar.length,same,prior,slots:view.current.length,hold:g.supportLeft('hatch'),now:time};
})()`);
assert.equal(result.count,100);
assert.equal(result.slots,2);
assert.equal(result.prior,0);
assert(result.same>0&&result.same<86400000);
assert.equal(result.hold,14400000);
console.log(result);

const prod=openHistoricalGame(process.argv[2],s,{modules:['sandbox/nursery-support.js']});
const engine=require('node:fs').readFileSync('sandbox/raidlab-engine.js','utf8');
prod.runJSON('(()=>{'+engine+';globalThis.command=dispatch;return true})()');
prod.startAsync(`(async()=>{
 await command({name:'init',source:raw,save});
 const preview=await command({name:'nurserySupport',args:{uid:'jirachi',now:${now},horizon:100},save});
 return preview.variants[0].calendar;
})()`);
const calendar=prod.finishAsync();
assert.equal(calendar.length,100);
assert.equal(calendar[0].k,8);
assert(calendar.some(r=>r.prize.key==='egg'&&Number.isInteger(r.prize.eggId)));
