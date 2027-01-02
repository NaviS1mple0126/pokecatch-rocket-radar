'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {build}=require('../today-alerts');
const day='2026-12-26',time=Date.parse(day+'T13:00:00Z');
const model={dayKey:day,gameTime:time,tasks:[]};
const under=(today=2,prev=1)=>({id:'under',source:'live',sourceDay:day,freshness:'live',state:'in-progress',details:{waitingRewards:today,previousRewards:prev}});
const shiny={id:147,name:'迷你龙',auto:true,near:true,remaining:8};
const shield={kind:'arceus',phase:'shield',remaining:2,until:time+35*60000};
const raid={kind:'mega',phase:'elite',step:2,boss:383,until:time+15*60000};
const fruit={key:'pinap-berry',name:'凰梨果',selected:true,blocked:false,amount:1,config:{reserve:1},shortage:true};
const ids=(m,v)=>build(m,v).map(r=>r.id);
test('Today sorts priorities and proven deadlines; route uses actual target; no action callbacks',()=>{
 const m={...model,tasks:[under()]},v={road:shiny,nursery:{collectEnabled:false,readyEggs:2},
   offline:{needsReview:true,reason:'上次提交待确认'},berry:{rows:[fruit]},legends:{events:[shield,raid]}};
 const before=JSON.stringify(v);const rows=build(m,v);
 assert.deepEqual(rows.map(r=>r.priority),[1,2,3,3,4,4,5]);assert.equal(rows[0].speciesId,147);
 assert.equal(rows[0].target,'quick-road');assert.match(rows[0].text,/迷你龙还差 8 场/);
 assert.equal(rows[2].deadline,raid.until);assert.equal(rows[3].deadline,shield.until);
 assert.match(rows[4].text,/3 份/);assert.equal(JSON.stringify(v),before);
});
test('Near window is authoritative and automatic: neither remaining nor ETA alone raises an alert',()=>{
 for(const road of [{...shiny,auto:false},{...shiny,near:false},{id:147,remaining:1,eta:[100,200]},{...shiny,remaining:-1},{...shiny,id:null}])
   assert.deepEqual(build(model,{road}),[]);
 assert.equal(build(model,{road:{...shiny,remaining:0}})[0].speciesId,147);
});
test('Normal progress, user paused, disabled or restore-pending are not errors',()=>{
 const v={road:{...shiny,auto:false},nursery:{enabled:false,phase:'paused',pending:true},offline:{active:false,phase:'off'},
 trade:{blocked:false,pending:true,phase:'waiting'},berry:{rows:[{...fruit,selected:false,blocked:true}]}};
 assert.deepEqual(build(model,v),[]);
 for(const target of ['road','offline','nursery'])assert.equal(build(model,{[target]:{needsReview:true}})[0].priority,2);
 assert.deepEqual(ids(model,{road:{...shiny,needsReview:true}}),['quick-road:review']);
});
test('No event hint for sync, closed/ineligible stage, expired date, zero shield attempts or remote deadline',()=>{
 for(const e of [{...shield,phase:'caught'},{...shield,phase:'sign-in'},{...shield,phase:'held'},{...shield,remaining:0},
   {...shield,until:time-1},{...shield,until:time+3600001},{...raid,phase:'sync'},{...raid,phase:'base'},
   {...raid,phase:'done'},{...raid,boss:0},{...raid,step:0}]){
   assert.deepEqual(build(model,{legends:{events:[e]}}),[]);
 }
 assert.match(build(model,{legends:{events:[{...shield,until:time+1}]}})[0].text,/1 分钟/);
});
test('Next-day, partial or stale tunnel snapshots never yield an invented reward count',()=>{
 for(const u of [{...under(),sourceDay:'2026-12-25'},{...under(),source:'cache'},{...under(),freshness:'stale'},
   {...under(),state:'unknown'},under(0,0),under(1,null)]){
   assert.deepEqual(build({...model,tasks:[u]},{}),[]);
 }
 assert.match(build({...model,tasks:[under(0,2)]},{})[0].text,/2 份/);
});
test('Only manual, currently ready, not auto-collecting eggs appear',()=>{
 for(const n of [{readyEggs:2},{readyEggs:2,collectEnabled:true},{readyEggs:2,collectEnabled:false,pendingCollect:true},
   {readyEggs:0,collectEnabled:false},{readyEggs:5,collectEnabled:false}]){
   assert.deepEqual(build(model,{nursery:n}),[]);
 }
 assert.deepEqual(ids(model,{nursery:{readyEggs:2,collectEnabled:false,needsReview:true}}),['quick-nursery:review']);
 assert.deepEqual(ids(model,{nursery:{readyEggs:2,collectEnabled:false}}),['nursery:eggs']);
});
test('Reserve warnings require an actual authorized shortage; pending proof takes precedence',()=>{
 for(const row of [{...fruit,shortage:false},{...fruit,selected:false},{...fruit,amount:2},{...fruit,config:{}},{...fruit,amount:null}])
   assert.deepEqual(build(model,{berry:{rows:[row]}}),[]);
 assert.deepEqual(ids(model,{berry:{rows:[{...fruit,blocked:true}]}}),['berry:proof:pinap-berry']);
 const s={key:'belue-berry',name:'靛莓果',amount:4,reserve:4};
 assert.deepEqual(ids(model,{nursery:{enabled:true,berryShortage:s}}),['nursery:stock:belue-berry']);
 assert.deepEqual(build(model,{nursery:{enabled:false,berryShortage:s}}),[]);
});
test('Stable de-dup keys and earliest known deadline independent of source order, no stale carry-over',()=>{
 const elder={...fruit,key:'lansat-berry',name:'兰萨果'},a={...fruit,until:time+1000},b={...elder,until:time+3000};
 const random=(rows,events)=>({berry:{rows},legends:{events}});
 const list=build(model,random([a,fruit,b,elder],[shield,raid,raid]));
 assert.deepEqual(list,build(model,random([elder,b,fruit,a],[raid,shield,raid])));
 assert.equal(list.filter(r=>r.id==='berry:stock:pinap-berry').length,1);assert.equal(list[2].deadline,a.until);
 assert.deepEqual(build(model,{}),[]);assert.deepEqual(build({...model,dayKey:null},random([a],[raid])),[]);
 assert.deepEqual(build({...model,gameTime:null},random([a],[raid])),[]);
});

test('世界首领后续阶段提醒只针对有效次数或可挑战阶段',()=>{
 for(const phase of ['secondShield','worldElite','worldChroma']){
   const r=build(model,{legends:{events:[{...shield,phase,boss:493}]}});
   assert.equal(r.length,1);assert.match(r[0].text,/第二护盾|后续精英|后续异色/);
 }
 for(const phase of ['secondWait','secondSpent'])assert.deepEqual(build(model,{legends:{events:[{...shield,phase} ]}}),[]);
});
