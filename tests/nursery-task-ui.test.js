const test=require('node:test'),assert=require('node:assert/strict');
const {boot}=require('./hud-selection-fixture.cjs');
const wait=()=>new Promise(resolve=>setImmediate(resolve));
function page(memory,scope='native-a',openGrowth=true){
  const arms=[];let nativeOpen=true,n=0,residents=[],candidates=[
    {uid:'chosen',id:4,level:20,ditto:false,singleGroup:null,groupKnown:true,eligible:true,buttonVisible:true,breedingEligible:true},
    {uid:'second',id:25,level:20,ditto:false,singleGroup:null,groupKnown:true,eligible:true,buttonVisible:true,breedingEligible:true,shiny:true},
    {uid:'ditto',id:132,level:25,ditto:true,singleGroup:null,groupKnown:true,eligible:true,buttonVisible:true},
    {uid:'parent',id:1,level:20,ditto:false,singleGroup:null,groupKnown:true,eligible:true,buttonVisible:true,breedingEligible:true}];
  const storage={get:async k=>k?JSON.parse(JSON.stringify({[k]:memory[k]})):JSON.parse(JSON.stringify(memory)),set:async values=>Object.assign(memory,JSON.parse(JSON.stringify(values)))};
  const h=boot({clock:true,storage,setup(ctx){
    ctx.crypto={randomUUID:()=>scope+'-'+(++n)};ctx.PCG_NATIVE_NAVIGATION.dailyStatus=()=>null;
    ctx.PCG_NATIVE_NAVIGATION.nurseryCycle=()=>({scope,observedAt:ctx.Date.now(),online:true,foreground:true,activeTab:true,nurseryScreen:nativeOpen,clockSure:true,settlementIdle:true,modalIdle:true,snapshotComplete:true,cap:4,residents,candidates,eggs:[],hatched:0,residentPageVisible:true,pcSpaceKnown:true,pcFree:1});
    ctx.PCG_NATIVE_NAVIGATION.nurseryArm=(s,queue,eggs,parents,mode)=>{arms.push({scope:s,queue:JSON.parse(JSON.stringify(queue)),eggs,parents:JSON.parse(JSON.stringify(parents)),mode});return {ok:true,grant:1,expires:ctx.Date.now()+60000};};
    ctx.PCG_NATIVE_NAVIGATION.nurseryDisarm=()=>({ok:true});
  }});
  const get=id=>h.elements.get(id);
  for(const k of ['type','mode','search','owned','prev','next'])get('pc-rank-'+k).addEventListener=()=>{};
  get('pc-rank-rows').getClientRects=()=>[];get('pc-nursery-body').getClientRects=()=>[{}];get('pc-nursery-task-queue').getClientRects=()=>[{}];
  if(openGrowth)get('pc-tab-growth').onclick();
  return {h,get,arms,nativeOpen:v=>{nativeOpen=v;},completeAdd:()=>{residents=candidates.filter(m=>m.uid==='chosen');candidates=candidates.filter(m=>m.uid!=='chosen');}};
}
async function start(a){
  await wait();a.h.advance(1500);a.h.tick();
  a.get('pc-nursery-task-target').value='chosen';a.get('pc-nursery-task-level').value='55';a.get('pc-nursery-task-add').onclick();await wait();
  assert.match(a.get('pc-nursery-task-queue').innerHTML,/小火龙.*55/);
  const aut=a.get('pc-auto-track');aut.checked=true;aut.onchange({target:aut});await a.get('pc-nursery-task-start').onclick();assert.match(a.get('pc-nursery-task-message').textContent,/暂停路闪/);assert.equal(a.arms.length,0);
  aut.checked=false;aut.onchange({target:aut});await a.get('pc-nursery-task-start').onclick();assert.equal(a.arms.length,1);assert.deepEqual(a.arms[0].queue,[{uid:'chosen',target:55}]);await wait();
}
test('明确授权后同账号刷新不进插件页也自动接管；暂停和账号隔离',async()=>{
  const memory={},a=page(memory);await start(a);
  const b=page(memory,'native-a',false);b.nativeOpen(false);await wait();b.h.advance(1500);b.h.tick();await wait();assert.equal(b.arms.length,0);
  b.nativeOpen(true);b.h.advance(1500);b.h.tick();await wait();assert.equal(b.arms.length,1);
  const c=page(memory,'native-b');await wait();c.h.advance(1500);c.h.tick();await wait();assert.match(c.get('pc-nursery-task-queue').innerHTML,/尚未添加/);assert.equal(c.arms.length,0);
  b.get('pc-nursery-task-stop').onclick();await wait();
  const d=page(memory,'native-a',false);await wait();d.h.advance(1500);d.h.tick();await wait();assert.equal(d.arms.length,0);
});
for(const verified of [false,true])test('刷新上次操作'+(verified?'明确确认后继续':'不明则停止，不重复执行'),async()=>{
  const memory={},a=page(memory);await start(a);
  const k=Object.keys(memory).find(k=>k.includes('nursery.session.v2')),r=memory[k],at=Date.now()-10000;
  r.pending={id:'pending',intent:{scope:'native-a',kind:'add',uid:'chosen',observedAt:at,residentUids:[],hatched:0,eggUids:[]},before:{scope:'native-a',observedAt:at,residents:[]}};
  const b=page(memory,'native-a',false);if(verified)b.completeAdd();await wait();b.h.advance(1500);b.h.tick();await wait();
  assert.equal(b.arms.length,verified?1:0);assert.equal(memory[k].active,verified);assert.equal(memory[k].pending?.id,verified?undefined:'pending');
});

test('两份名单独立、优先级上下调整、模式及连续收蛋一起明确授权，刷新恢复同顺序',async()=>{
 const memory={},a=page(memory);await wait();a.h.advance(1500);a.h.tick();
 const get=k=>a.get('pc-nursery-task-'+k);
 for(const uid of ['chosen','second']){get('target').value=uid;get('level').value='55';get('add').onclick();}
 for(const uid of ['ditto','parent']){get('parent-target').value=uid;get('parent-add').onclick();}
 assert.equal(get('train-count').textContent,'2');assert.equal(get('parent-count').textContent,'2');
 get('queue').onclick({target:{dataset:{index:'1',move:'-1'}}});
 get('parents').onclick({target:{dataset:{index:'1',move:'-1'}}});
 get('mode').value='auto';get('mode').onchange();
 const aut=a.get('pc-auto-track');aut.checked=false;aut.onchange({target:aut});get('collect').checked=true;await get('start').onclick();
 assert.equal(a.arms.length,1);assert.deepEqual(a.arms[0].queue.map(q=>q.uid),['second','chosen']);
 assert.deepEqual(a.arms[0].parents.map(q=>q.uid),['parent','ditto']);assert.equal(a.arms[0].mode,'auto');assert.equal(a.arms[0].eggs,true);
 assert.equal(get('parent-add').disabled,true);
 const b=page(memory,'native-a',false);await wait();b.h.advance(1500);b.h.tick();await wait();
 assert.equal(b.arms.length,1);assert.deepEqual(b.arms[0],a.arms[0]);
});
