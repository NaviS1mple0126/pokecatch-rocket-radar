'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),E=require('../nursery-eta.js');
const PERIOD=300000,OFFLINE=28800000;
const times=(fn)=>Array.from({length:101},(_,i)=>i?fn(i):0);
const row=(uid,level=99,cap=100,xp=0,rank=0,extra={})=>({uid,family:1,level,cap,xp,rank,lent:false,...extra});
const source=(uid,candyMs=0,shiny=false,extra={})=>({uid,family:1,candyMs,shiny,ditto:false,...extra});
const calc=(groups,opts={})=>E.calculate({time:100000000,tick:100000000,clockSure:true,period:PERIOD,offlineMs:OFFLINE,candyXp:times(()=>30),xpByRank:Array.from({length:6},(_,i)=>times(()=>120*(i+1))),groups,...opts});
const group=(members,sources)=>({members,sources});
test('normal, shiny and partial native candy phase produce different exact ETA',()=>{
 const normal=calc([group([row('a')],[source('a',60000)])]).get('a');
 assert.equal(normal.trainingEtaMs,4*PERIOD-60000);assert.equal(normal.trainingState,'estimate');
 const shiny=calc([group([row('b')],[source('b',60000,true)])]).get('b');
 assert.equal(shiny.trainingEtaMs,PERIOD-60000);assert.equal(shiny.trainingCap,100);
});
test('share exact family and side, capped members drop out; capped residents still donate; lent rows remain divisor',()=>{
 const g=group([row('a',99,100,0),row('b',99,100,105),row('lent',99,100,0,0,{lent:true})],[source('a'),source('b')]);
 const res=calc([g]);assert.equal(res.get('b').trainingEtaMs,PERIOD);
 // First event: a+10,b+10; second: a+10,b+10 to Lv100. Next periods: a 30/p.
 assert.equal(res.get('a').trainingEtaMs,5*PERIOD);
 const separate=calc([group([row('left')],[source('left')]),group([row('right',99,100,0,0),row('unrelated',99,100,0,0,{family:3})],[source('right')])]);
 assert.equal(separate.get('left').trainingEtaMs,4*PERIOD);assert.equal(separate.get('right').trainingEtaMs,4*PERIOD);
});
test('native 8-hour offline backlog is a batch, not individual replay; time skew follows native 5-minute clamp',()=>{
 const g=group([row('a',99,100,0)],[source('a')]),res=calc([g],{tick:1});
 assert.equal(res.get('a').trainingEtaMs,0);
 const capBacklog=calc([g],{tick:1,candyXp:times(()=>1),xpByRank:Array.from({length:6},()=>times(()=>100))});
 assert.equal(capBacklog.get('a').trainingEtaMs,4*PERIOD); // 96 capped backlog candies exactly.
 assert.equal(calc([g],{tick:100150000}).get('a').trainingEtaMs,4*PERIOD+150000);
 assert.equal(calc([g],{tick:100400000}).get('a').trainingEtaMs,4*PERIOD);
});
test('levels use correct current rank and threshold; clock unsure, ditto, max and regional cap fail closed',()=>{
 const g=group([row('a',99,100,30,1),row('max',100,100),row('cap',90,90),row('d',1,100,0,0,{family:2})],[source('a'),source('d',0,false,{family:2,ditto:true}),source('max'),source('cap')]);
 const off=calc([g],{clockSure:false});
 assert.equal(off.get('a').trainingState,'unknown');assert.equal(off.get('a').trainingEtaMs,null);
 assert.equal(off.get('max').trainingState,'max');assert.equal(off.get('max').trainingEtaMs,0);
 assert.equal(off.get('cap').trainingState,'cap');assert.equal(off.get('cap').trainingCap,90);
 assert.equal(off.get('d').trainingState,'ditto');
 const on=calc([g]);assert.equal(on.get('a').trainingEtaMs,3*PERIOD); // 3 donors, 90XP per period, needs 210.
});
test('bounded cycle skipping agrees with a straightforward native-style event simulation across deterministic mixtures',()=>{
 let seed=594;const rnd=n=>{seed=(seed*1664525+1013904223)>>>0;return seed%n;};
 const xp=times(l=>50+l),thresholds=Array.from({length:6},(_,r)=>times(l=>100+(l-1)*5+r*70));
 for(let i=0;i<35;i++){
   const a=row('a',90+rnd(10),100,rnd(30),rnd(3)),b=row('b',90+rnd(10),100,rnd(30),rnd(3));
   const c=row('c',90+rnd(10),90+rnd(11),rnd(20),rnd(3));
   const ms=[a,b,c],ss=[source('a',rnd(PERIOD),rnd(2)===0),source('b',rnd(PERIOD),rnd(2)===0)];
   const got=calc([group(ms,ss)],{candyXp:xp,xpByRank:thresholds});
   const sim=ms.map(m=>({...m})),eta=new Map(),events=ss.map((s,j)=>({at:PERIOD-s.candyMs,count:s.shiny?10:1,j}));
   for(let n=0;n<5000&&eta.size<2;n++){
     events.sort((a,b)=>a.at-b.at||a.j-b.j);const e=events[0],under=sim.filter(m=>m.level<m.cap);
     for(const m of under){m.xp+=Math.round(xp[m.level]*e.count/under.length);while(m.level<m.cap&&m.xp>=thresholds[m.rank][m.level])m.xp-=thresholds[m.rank][m.level++];
       if(m.level>=m.cap)m.xp=0;if(m.level===100&&m.uid!=='c'&&!eta.has(m.uid))eta.set(m.uid,e.at);}
     e.at+=PERIOD;
   }
   assert.equal(got.get('a').trainingEtaMs,eta.get('a'));assert.equal(got.get('b').trainingEtaMs,eta.get('b'));
 }
});
test('native projection reads only approved helpers, exact side grouping; original frozen objects remain unchanged',()=>{
 const a=Object.freeze({uid:'a',id:1,level:99,rank:0,xp:0,shiny:false,reg:'kanto'}), b=Object.freeze({uid:'b',id:2,level:99,rank:0,xp:0,shiny:false,reg:'johto'}), c=Object.freeze({uid:'c',id:2,level:100,rank:0,xp:0,shiny:false,reg:'kanto'});
 const save=Object.freeze({pension:Object.freeze({tick:100000000,mons:Object.freeze([Object.freeze({mon:a,candy:0})])})});
 const deny=()=>{throw Error('native mutation prohibited');};
 const native={DITTO:132,capFor:()=>100,groupOf:r=>r==='kanto'?'from':'to',collection:r=>r==='kanto'?[a,c]:[b],candyFamily:()=>1,rankOf:m=>m.rank,levelXp:()=>10,xpForNext:()=>120,gainXp:deny,feedFamily:deny,capped:deny};
 const cfg={CANDY_LEVEL_SHARE:3,OFFLINE_MAX_LEVELS:Infinity,PENSION:{CANDY_MIN:5,OFFLINE_MS:OFFLINE,SHINY_CANDY_MULT:10}};
 const r=E.project(save,native,cfg,100000000,true);assert.equal(r.get('a').trainingEtaMs,4*PERIOD);assert.equal(a.level,99);assert.equal(a.xp,0);
 assert.equal(E.project(save,{...native,collection:()=>[a,b]},cfg,100000000,true).get('a').trainingState,'unknown');
 assert.equal(E.project(save,native,{...cfg,OFFLINE_MAX_LEVELS:1},100000000,true).get('a').trainingState,'unknown');
});
