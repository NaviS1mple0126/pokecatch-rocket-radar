const assert=require('node:assert/strict');
const {boot}=require('./hud-selection-fixture.cjs');
const wait=()=>new Promise(resolve=>setImmediate(resolve));
function choose(box,value,checked=true){box.onchange({target:{value,checked}});}
function page(memory,scope='42:123|all',openGrowth=true,extra=[],paddingHooks){
  const arms=[],reads=[],eggCalls=[],returns=[];let taskBinding=null,nativeOpen=true,nativeIdle=true,settlementIdle=true,modalIdle=true,sourceReady=true,foreground=true,n=0,residents=[],eggs=[],hatched=0,candidates=[
    {uid:'chosen',id:4,level:20,ditto:false,singleGroup:null,groupKnown:true,eligible:true,buttonVisible:true,breedingEligible:true},
    {uid:'second',id:25,level:20,ditto:false,singleGroup:null,groupKnown:true,eligible:true,buttonVisible:true,breedingEligible:true,shiny:true},
    {uid:'ditto',id:132,level:25,ditto:true,singleGroup:null,groupKnown:true,eligible:true,buttonVisible:true},
    {uid:'parent',id:1,level:20,ditto:false,singleGroup:null,groupKnown:true,eligible:true,buttonVisible:true,breedingEligible:true}];
  if(paddingHooks?.autoDitto||paddingHooks?.modernDitto){const d=candidates.find(m=>m.ditto);d.canAdd=!paddingHooks.modernDitto;d.canSupport=!!paddingHooks.modernDitto;d.autoDittoEligible=true;candidates.push({...d,uid:'auto-shiny',shiny:true});}
  let breedingProjection={eggs:[]};
  const projection=(uids,options)=>{
    const eligible=[...residents,...candidates,...extra].filter(m=>uids.includes(m.uid)&&!m.ditto&&m.breedingEligible===true);
    const opportunities=eligible.map(m=>({uid:m.uid,eggId:m.eggSpecies??m.id,classification:'unknown',deterministic:false,
      capacity:{known:m.familyRemaining!==null,remaining:m.familyRemaining===undefined?3:m.familyRemaining,owned:m.familyOwned??2,familyKey:'family'+(m.eggSpecies??m.id)}}));
    return {known:false,eggIndex:10,boostQueued:0,opportunities,ownedMatchesKnown:true,ownedMatches:[],watchedUids:Array.from(options?.watchUids||[]),...breedingProjection};
  };
  const storage={get:async k=>{if(typeof k==='string'&&k.startsWith('pcg.nursery.queue.v1.')&&paddingHooks?.failQueueRead>0){paddingHooks.failQueueRead--;throw Error('模拟暂时存储失联');}return k?JSON.parse(JSON.stringify({[k]:memory[k]})):JSON.parse(JSON.stringify(memory));},set:async values=>Object.assign(memory,JSON.parse(JSON.stringify(values)))};
  const h=boot({clock:true,storage,setup(ctx){
    const taskBind=ctx.PCG_NURSERY_TASK_UI.bind;ctx.PCG_NURSERY_TASK_UI.bind=(...args)=>(taskBinding=taskBind(...args));if(paddingHooks){const make=ctx.PCG_TRACKING_PADDING.create;ctx.PCG_TRACKING_PADDING.create=opts=>{paddingHooks.busy=opts.busy;return make(opts);};}
    if(paddingHooks?.runtime)ctx.chrome.runtime=paddingHooks.runtime;
    ctx.crypto={randomUUID:()=>scope+'-'+(++n)};ctx.PCG_NATIVE_NAVIGATION.dailyStatus=()=>null;if(paddingHooks?.supportAutoConfig)ctx.PCG_NATIVE_NAVIGATION.liveScope=()=>scope;
    ctx.PCG_NATIVE_NAVIGATION.nurseryCycle=(uids=[],collect=false,feeding=false,options)=>{reads.push(Array.from(uids));return {scope,observedAt:ctx.Date.now(),online:true,foreground,activeTab:true,nurseryScreen:nativeOpen,sourceReady,nativeActionIdle:nativeIdle,clockSure:true,settlementIdle,modalIdle,snapshotComplete:true,cap:4,eggCap:4,breeding:projection(uids,options),switchSafe:true,residents,candidates,...(paddingHooks?.supportGroups?{supportGroups:paddingHooks.supportGroups}:{}),eggs:eggs.map(e=>collect?e:{uid:e.uid,ready:e.ready}),hatched,residentPageVisible:true,pcSpaceKnown:true,pcFree:1,feed:{known:true,stock:{'berry-oran':100,'berry-pecha':50,'berry-sitrus':25}}};};

    ctx.PCG_NATIVE_NAVIGATION.nurseryInventory=({offset=0,limit=100,uids=[],ids=[]}={})=>{
      const rows=[...residents.map(m=>({...m,location:'nursery'})),...candidates.map(m=>({...m,location:m.location||'pc'})),...extra].map(m=>({eggSpecies:m.id,familyRemaining:3,...m,shiny:m.shiny===true,ditto:m.ditto===true,breedingEligible:m.breedingEligible??null,eligible:!['team','underground'].includes(m.location)&&m.eligible!==false})).filter(m=>(!uids.length||uids.includes(m.uid))&&(!ids.length||ids.includes(m.id)));
      const slice=rows.slice(offset,offset+limit);return {scope,complete:true,unlocked:true,rows:slice,total:rows.length,offset,nextOffset:offset+slice.length<rows.length?offset+slice.length:null};
    };
    ctx.PCG_NATIVE_NAVIGATION.nurseryArm=(s,queue,eggs,parents,mode,feed)=>{arms.push({scope:s,queue:JSON.parse(JSON.stringify(queue)),eggs,parents:JSON.parse(JSON.stringify(parents)),mode,feed:JSON.parse(JSON.stringify(feed||{enabled:false,fruits:{},fullOnly:false}))});if(paddingHooks?.armRejects>0){paddingHooks.armRejects--;return {ok:false};}return {ok:true,grant:1,expires:ctx.Date.now()+60000};};
    ctx.PCG_NATIVE_NAVIGATION.nurseryDisarm=()=>({ok:true});
    ctx.PCG_NATIVE_NAVIGATION.nurseryEggAction=intent=>{eggCalls.push(intent.uid);eggs=eggs.filter(e=>e.uid!==intent.uid);hatched++;return {called:true,ok:true,uid:intent.uid};};
    ctx.PCG_NATIVE_NAVIGATION.nurseryReturn=intent=>{const m=residents.find(x=>x.uid===intent.uid);if(!m)return {called:false,retryable:true};returns.push({uid:intent.uid,reason:intent.reason});residents=residents.filter(x=>x.uid!==m.uid);candidates=[...candidates,m];return {called:true,ok:true,uid:m.uid};};
    ctx.PCG_NATIVE_NAVIGATION.nurseryDismiss=()=>({ok:true});
  }});
  const get=id=>h.elements.get(id);
  h.ctx.PCG_NURSERY_MONITOR.materialize(get);
  for(const k of ['type','mode','search','owned','prev','next'])get('pc-rank-'+k).addEventListener=()=>{};
  get('pc-rank-rows').getClientRects=()=>[];get('pc-nursery-body').getClientRects=()=>[{}];get('pc-nursery-task-queue').getClientRects=()=>[{}];
  if(openGrowth)get('pc-tab-growth').onclick();
  // Original broad-filter scenarios opt into all unfinished members explicitly.
  if(!paddingHooks?.newFilters){get('pc-nursery-task-train-shiny').value='all';get('pc-nursery-task-train-levels').value='unfinished';}
  return {h,get,arms,reads,eggCalls,returns,get task(){return taskBinding;},projection:x=>{breedingProjection=x;},seatOther:()=>{const m=candidates.find(x=>x.uid==='parent');residents=[...residents,m];candidates=candidates.filter(x=>x!==m);},readyEgg:()=>{eggs=[{uid:'ready-egg',ready:true,disposition:'collect'}]},fullEggs:()=>{eggs=Array.from({length:4},(_,i)=>({uid:'full-egg-'+i,ready:false}));},settlementIdle:v=>{settlementIdle=v;},modalIdle:v=>{modalIdle=v;},sourceReady:v=>{sourceReady=v;},seatAuto:()=>{const m=candidates.find(m=>m.uid==='auto-shiny');residents.push(m);candidates=candidates.filter(x=>x!==m);},nativeOpen:v=>{nativeOpen=v;},nativeIdle:v=>{nativeIdle=v;},foreground:v=>{foreground=v;},fillResidents:()=>{residents=candidates.filter(m=>!m.ditto).concat([{uid:'fourth',id:7,level:40,ditto:false,singleGroup:null,groupKnown:true,eligible:true,breedingEligible:true}]);candidates=candidates.filter(m=>m.ditto);},completeAdd:()=>{residents=candidates.filter(m=>m.uid==='chosen');candidates=candidates.filter(m=>m.uid!=='chosen');}};
}
async function start(a){
  await wait();a.h.advance(1500);a.h.tick();
  choose(a.get('pc-nursery-task-target'),'chosen');a.get('pc-nursery-task-level').value='55';a.get('pc-nursery-task-add').onclick();await wait();
  assert.match(a.get('pc-nursery-task-queue').innerHTML,/小火龙.*55/);
  const aut=a.get('pc-auto-track');aut.checked=false;aut.onchange({target:aut});await a.get('pc-nursery-task-start').onclick();assert.equal(a.arms.length,1);assert.deepEqual(a.arms[0].queue,[{uid:'chosen',target:55}]);await wait();
}
const queueKey=memory=>Object.keys(memory).find(k=>k.includes('nursery.queue.v1'));
module.exports={page,start,wait,choose,queueKey};
