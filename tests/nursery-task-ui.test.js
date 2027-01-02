const test=require('node:test'),assert=require('node:assert/strict');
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
test('明确授权后同账号刷新不进插件页也自动接管；暂停和账号隔离',async()=>{
  const memory={},a=page(memory);await start(a);
  const b=page(memory,'42:123|all',false);b.nativeOpen(false);b.nativeIdle(false);await wait();b.h.advance(1500);b.h.tick();await wait();assert.equal(b.arms.length,1);assert.deepEqual(b.eggCalls,[]);
  b.nativeIdle(true);b.foreground(false);b.h.advance(1500);b.h.tick();await wait();assert.equal(b.arms.length,1);
  const c=page(memory,'43:123|all');await wait();c.h.advance(1500);c.h.tick();await wait();assert.match(c.get('pc-nursery-task-queue').innerHTML,/尚未添加/);assert.equal(c.arms.length,0);
  b.get('pc-nursery-task-start').onclick();await wait();
  const d=page(memory,'42:123|all',false);await wait();d.h.advance(1500);d.h.tick();await wait();assert.equal(d.arms.length,0);
});
for(const verified of [false,true])test('刷新上次操作'+(verified?'明确确认后继续':'不明则停止，不重复执行'),async()=>{
  const memory={},a=page(memory);await start(a);
  const k=Object.keys(memory).find(k=>k.includes('nursery.session.v2')),r=memory[k],at=Date.now()-10000;
  r.pending={id:'pending',intent:{scope:'42:123|all',kind:'add',uid:'chosen',observedAt:at,residentUids:[],hatched:0,eggUids:[]},before:{scope:'42:123|all',observedAt:at,residents:[]}};
  const b=page(memory,'42:123|all',false);if(verified)b.completeAdd();await wait();b.h.advance(1500);b.h.tick();await wait();
  assert.equal(b.arms.length,verified?1:0);assert.equal(memory[k].active,verified);assert.equal(memory[k].pending?.id,verified?undefined:'pending');
});

test('两份名单独立、优先级上下调整、模式及连续收蛋一起明确授权，刷新恢复同顺序',async()=>{
 const memory={},a=page(memory);await wait();a.h.advance(1500);a.h.tick();
 const get=k=>a.get('pc-nursery-task-'+k);
 for(const uid of ['chosen','second']){choose(get('target'),uid);get('level').value='55';get('add').onclick();}
 for(const uid of ['ditto','parent']){choose(get('parent-target'),uid);get('parent-add').onclick();}
 assert.equal(get('train-count').textContent,'2');assert.equal(get('parent-count').textContent,'2');
 assert.match(get('queue').innerHTML,/src="\/assets\/pokemon\/art\/shiny\/still\/25\.png\?i=2012"/);assert.match(get('parents').innerHTML,/src="\/assets\/pokemon\/art\/still\/132\.png\?i=2012"/);
 get('queue').onclick({target:{dataset:{index:'1',move:'-1'}}});
 get('parents').onclick({target:{dataset:{index:'1',move:'-1'}}});
 get('auto').onclick();
 const aut=a.get('pc-auto-track');aut.checked=false;aut.onchange({target:aut});get('collect').checked=true;await get('start').onclick();
 assert.equal(a.arms.length,1);assert.deepEqual(a.arms[0].queue.map(q=>q.uid),['second','chosen']);
 assert.deepEqual(a.arms[0].parents.map(q=>q.uid),['parent','ditto']);assert.equal(a.arms[0].mode,'auto');assert.equal(a.arms[0].eggs,true);
 assert.equal(get('parent-add').disabled,true);
 const b=page(memory,'42:123|all',false);await wait();b.h.advance(1500);b.h.tick();await wait();
 assert.equal(b.arms.length,1);assert.deepEqual(b.arms[0],a.arms[0]);
});

test('四只在训不影响亲代选择，在任意原生页面配置，安全时后台接管',async()=>{
 const bonus=[{uid:'team-1',id:133,level:30,shiny:true,breedingEligible:true,location:'team',eligible:false},
   {uid:'full',id:6,level:100,breedingEligible:true,location:'pc'},
   ...Array.from({length:150},(_,i)=>({uid:'pc-'+i,id:i===149?143:39,level:10,breedingEligible:true,location:'pc'}))];
 const memory={},a=page(memory,'42:123|all',true,bonus),get=k=>a.get('pc-nursery-task-'+k);
 a.fillResidents();a.nativeOpen(false);a.nativeIdle(false);await wait();a.h.advance(1500);a.h.tick();await wait();a.h.advance(1000);a.h.tick();
 assert.match(get('parent-target').innerHTML,/百变怪/);
 for(const uid of ['chosen','second','parent','fourth']){get('train-search').value=String(({chosen:4,second:25,parent:1,fourth:7})[uid]);get('train-search').oninput();choose(get('target'),uid);get('level').value='99';get('add').onclick();}
 assert.equal(get('train-count').textContent,'4');
 get('parent-search').value='卡比兽';get('parent-search').oninput();assert.match(get('parent-target').innerHTML,/pc-149/);
 choose(get('parent-target'),'pc-149');get('parent-add').onclick();
 get('parent-search').value='百变怪';get('parent-search').oninput();choose(get('parent-target'),'ditto');get('parent-add').onclick();
 get('parent-search').value='伊布';get('parent-search').oninput();get('parent-shiny').value='shiny';get('parent-shiny').onchange();
 assert.match(get('parent-target').innerHTML,/team-1.*需先离队/);choose(get('parent-target'),'team-1');get('parent-add').onclick();
 assert.equal(get('parent-count').textContent,'3');
 assert.equal(get('train-search').value,'7');get('train-search').value='喷火龙';get('train-search').oninput();assert.doesNotMatch(get('target').innerHTML,/value="full"/);
 get('train-levels').value='max';get('train-levels').onchange();assert.match(get('target').innerHTML,/value="full"/);
 const aut=a.get('pc-auto-track');aut.checked=false;aut.onchange({target:aut});
 await get('start').onclick();await wait();assert.equal(a.arms.length,1);assert.match(get('message').textContent,/等待.*游戏当前操作结束/);
 a.nativeIdle(true);a.h.advance(1500);a.h.tick();await wait();await wait();assert.equal(a.arms.length,1);assert.equal(a.arms[0].queue.length,4);assert.equal(a.arms[0].parents.length,3);
});

test('自动喂果必须明确选择并保留库存；同账号刷新保留原授权，不要求进入培育屋',async()=>{
 const memory={},a=page(memory,'42:123|all'),get=k=>a.get('pc-nursery-task-'+k);
 a.nativeOpen(false);await wait();a.h.advance(1500);a.h.tick();
 assert.equal(get('feed-enable').checked,false);
 for(const u of ['ditto','parent']){choose(get('parent-target'),u);get('parent-add').onclick();}
 get('feed-enable').checked=true;get('feed-enable').onchange();
 assert.equal(get('feed-options').hidden,false);
 get('feed-berry-oran').checked=true;get('feed-berry-oran').onchange();get('reserve-berry-oran').value='20';get('reserve-berry-oran').onchange();
 get('feed-berry-sitrus').checked=true;get('feed-berry-sitrus').onchange();get('reserve-berry-sitrus').value='5';get('reserve-berry-sitrus').onchange();
 const aut=a.get('pc-auto-track');aut.checked=false;aut.onchange({target:aut});
 await get('start').onclick();await wait();assert.equal(a.arms.length,1);
 const task=a.arms[0].feed.breeding.targets[0].task;assert.ok(task);
 assert.deepEqual(a.arms[0].feed,{enabled:true,fruits:{'berry-oran':20,'berry-sitrus':5},fullOnly:false,breeding:{trainingParents:false,targets:[{id:1,quantity:3,parents:['parent'],allowNormal:false,task}]}});
 const b=page(memory,'42:123|all',false);b.nativeOpen(false);await wait();b.h.advance(1500);b.h.tick();await wait();await wait();
 assert.equal(b.arms.length,1);assert.deepEqual(b.arms[0].feed,a.arms[0].feed);
});

test('地下通道自己的合格蛋亲代满屋时仍可搜索添加，等待返回，刷新同账号保留独立授权',async()=>{
 const ug={uid:'ug-parent',id:143,level:30,shiny:true,breedingEligible:true,location:'underground',eligible:false},
       noLay={uid:'ug-no-lay',id:4,level:30,shiny:false,breedingEligible:false,location:'underground',eligible:false};
 const bonus=[ug,noLay],memory={},a=page(memory,'42:123|all',true,bonus),get=k=>a.get('pc-nursery-task-'+k);
 a.fillResidents();a.nativeOpen(false);a.nativeIdle(false);await wait();a.h.advance(1500);a.h.tick();await wait();
 get('parent-search').value='卡比兽';get('parent-search').oninput();
 assert.match(get('parent-target').innerHTML,/ug-parent.*地下通道.*等待返回/);
 choose(get('parent-target'),'ug-parent');get('parent-add').onclick();
 assert.equal(get('parent-count').textContent,'1');assert.match(get('parents').innerHTML,/地下通道.*等待返回/);
 get('parent-search').value='4';get('parent-search').oninput();assert.doesNotMatch(get('parent-target').innerHTML,/ug-no-lay/);
 get('parent-search').value='百变怪';get('parent-search').oninput();choose(get('parent-target'),'ditto');get('parent-add').onclick();
 assert.equal(get('parent-count').textContent,'2');
 get('train-search').value='卡比兽';get('train-search').oninput();assert.match(get('target').innerHTML,/ug-parent.*地下通道/);
 choose(get('target'),'ug-parent');get('level').value='55';get('add').onclick();
 assert.equal(get('train-count').textContent,'1');
 const aut=a.get('pc-auto-track');aut.checked=false;aut.onchange({target:aut});await get('start').onclick();await wait();
 assert.equal(a.arms.length,1);a.nativeIdle(true);a.h.advance(1500);a.h.tick();await wait();await wait();
 assert.equal(a.arms.length,1);assert.deepEqual(a.arms[0].parents.map(m=>m.uid),['ug-parent','ditto']);
 const b=page(memory,'42:123|all',false,bonus);b.nativeIdle(false);await wait();b.h.advance(1500);b.h.tick();await wait();
 assert.match(b.get('pc-nursery-task-parents').innerHTML,/地下通道.*等待返回/);
 assert.equal(b.get('pc-nursery-task-parent-count').textContent,'2');
 const c=page(memory,'43:123|all',true,bonus);await wait();c.h.advance(1500);c.h.tick();await wait();
 assert.equal(c.get('pc-nursery-task-parent-count').textContent,'0');assert.equal(c.arms.length,0);
});

test('蛋亲市场价值按实际常规蛋种稀有度查找、热门前5按不同蛋种聚合，且保留具体亲代选择',async()=>{
 const mk=(uid,id,eggSpecies,eggRarity,marketValue,rarity='common')=>({uid,id,eggSpecies,eggRarity,marketValue,eggReference:'usual-species',rarity,level:30,breedingEligible:true,location:'pc'});
 const extra=[mk('dratini-adult',149,147,'rare',99,'rare'),mk('dratini-parent',147,147,'rare',99,'rare'),
   mk('snorlax-parent',143,143,'rare',95),mk('rare3',131,131,'rare',90),mk('rare4',115,115,'rare',85),
   mk('rare5',142,142,'rare',80),mk('rare6',127,127,'rare',70),mk('big-common',6,4,'common',500,'rare'),
   {uid:'unknown-market',id:252,level:20,breedingEligible:true,location:'pc',rarity:'rare'}];
 const a=page({},'42:123|all',true,extra),get=k=>a.get('pc-nursery-task-'+k);
 await wait();a.h.advance(1500);a.h.tick();await wait();a.h.advance(1000);a.h.tick();
 get('parent-rarity').value='rare';get('parent-rarity').onchange();get('parent-market').value='top5';get('parent-market').onchange();
 const opts=get('parent-target').innerHTML;
 assert.match(opts,/dratini-adult/);assert.match(opts,/dratini-parent/);assert.match(opts,/rare5/);
 assert.doesNotMatch(opts,/rare6|big-common|unknown-market/);assert.match(get('parent-result-count').textContent,/5 蛋种 · 6 只/);
 assert.ok(opts.indexOf('dratini')<opts.indexOf('snorlax-parent'));
 get('parent-market').value='market';get('parent-market').onchange();assert.match(get('parent-target').innerHTML,/rare6/);
 get('parent-rarity').value='common';get('parent-rarity').onchange();assert.match(get('parent-target').innerHTML,/big-common/);
 assert.doesNotMatch(get('parent-target').innerHTML,/dratini-adult/);assert.match(get('parent-target').innerHTML,/常规蛋 小火龙 · 价值 500\.00/);
 assert.equal(get('train-shiny').value,'all');choose(get('parent-target'),'big-common');get('parent-add').onclick();assert.equal(get('parent-count').textContent,'1');
});

const sessionKey=memory=>Object.keys(memory).find(k=>k.includes('nursery.session.v2'));
const queueKey=memory=>Object.keys(memory).find(k=>k.includes('nursery.queue.v1'));
function pendingAdd(memory,active=false){
 const k=sessionKey(memory),r=memory[k],at=Date.now()-10000;
 memory[k]={...r,active,pending:{id:'old-pending',intent:{scope:'42:123|all',kind:'add',uid:'chosen',speciesId:4,observedAt:at,residentUids:[],hatched:0,eggUids:[]},before:{scope:'42:123|all',observedAt:at,residents:[]}}};return k;
}
test('已暂停且上次结果不明，展示精确动作，核对确认后仅解除保护，必须再次开始',async()=>{
 const memory={},a=page(memory);await start(a);const k=pendingAdd(memory);
 const b=page(memory,'42:123|all'),get=k=>b.get('pc-nursery-task-'+k);b.nativeIdle(false);await wait();b.h.advance(1500);b.h.tick();await wait();await wait();
 assert.equal(get('recovery').hidden,false);assert.match(get('recovery-title').textContent,/入驻.*小火龙/);
 assert.doesNotMatch(get('recovery-title').textContent,/chosen/);assert.equal(get('start').disabled,true);
 await get('recovery-release').onclick();assert.ok(memory[k].pending);assert.equal(b.arms.length,0);
 get('recovery-ack').checked=true;get('recovery-ack').onchange();assert.equal(get('recovery-release').disabled,true);
 b.nativeIdle(true);b.h.advance(2500);b.h.tick();await wait();await wait();
 assert.equal(get('recovery-release').disabled,false);await get('recovery-release').onclick();await wait();
 assert.equal(memory[k].pending,null);assert.equal(memory[k].active,false);assert.equal(b.arms.length,0);
 assert.equal(get('recovery').hidden,true);assert.match(get('message').textContent,/仍暂停/);
 await get('start').onclick();await wait();assert.equal(b.arms.length,1);assert.equal(memory[k].active,true);
});
test('旧名单已改变的暂停记录按自身精确 UID 自动核实，不偷偷重新托管',async()=>{
 const memory={},a=page(memory);await start(a);const k=pendingAdd(memory);
 memory[queueKey(memory)]={queue:[{uid:'second',id:25,target:80,shiny:true}],parents:[],mode:'auto',feed:{enabled:false,fruits:{},fullOnly:false}};
 const b=page(memory,'42:123|all');b.completeAdd();await wait();b.h.advance(1500);b.h.tick();await wait();await wait();b.h.advance(2500);b.h.tick();await wait();await wait();
 assert.ok(b.reads.some(ids=>ids.length===1&&ids[0]==='chosen'),'待核实动作 UID 独立于新名单');
 assert.equal(memory[k].pending,null);assert.equal(memory[k].active,false);assert.equal(b.arms.length,0);
 const get=k=>b.get('pc-nursery-task-'+k);assert.equal(get('recovery').hidden,true);assert.match(get('queue').innerHTML,/皮卡丘/);
 await get('start').onclick();await wait();assert.deepEqual(b.arms[0].queue,[{uid:'second',target:80}]);
});
test('本账号损坏记录明确核对才可解除，其他账号记录不能覆盖；未选果提示不误报日志异常',async()=>{
 const memory={},a=page(memory);await start(a);const k=sessionKey(memory);memory[k]={...memory[k],active:false,pending:{bad:true}};
 const b=page(memory,'42:123|all'),get=k=>b.get('pc-nursery-task-'+k);await wait();b.h.advance(1500);b.h.tick();await wait();await wait();
 assert.match(get('recovery-title').textContent,/损坏/);assert.equal(get('recovery').hidden,false);
 get('recovery-ack').checked=true;get('recovery-ack').onchange();await get('recovery-release').onclick();await wait();
 assert.equal(memory[k].pending,null);assert.equal(memory[k].active,false);assert.equal(b.arms.length,0);
 get('feed-enable').checked=true;get('feed-enable').onchange();await get('start').onclick();assert.match(get('message').textContent,/至少一种/);
 memory[k]={...memory[k],scope:'43:123|all'};
 const c=page(memory,'42:123|all'),getC=k=>c.get('pc-nursery-task-'+k);await wait();c.h.advance(1500);c.h.tick();await wait();await wait();
 assert.match(getC('recovery-title').textContent,/账号无法确认/);assert.equal(getC('recovery-release').hidden,true);
 await getC('start').onclick();assert.equal(memory[k].scope,'43:123|all');assert.equal(c.arms.length,0);
});

test('空名单仅收蛋/喂果在任意页立即登记授权；路闪临界与原生安全门独立保持，恢复后才真正收蛋',async()=>{
  const a=page({}),get=k=>a.get('pc-nursery-task-'+k);
  a.nativeOpen(false);a.readyEgg();a.nativeIdle(false);a.settlementIdle(false);
  await wait();a.h.advance(1500);a.h.tick();a.get('pc-road-auto-recommend').onclick();
  get('collect').checked=true;get('collect').onchange();
  get('feed-enable').checked=true;get('feed-enable').onchange();
  get('feed-berry-oran').checked=true;get('feed-berry-oran').onchange();
  await get('start').onclick();await wait();
  assert.equal(a.arms.length,1);assert.equal(a.arms[0].eggs,true);assert.equal(a.arms[0].feed.enabled,true);
  assert.match(get('message').textContent,/等待.*战斗.*尚未结算/);
  a.get('pc-tab-today').onclick();
  for(let i=0;i<4;i++){a.h.advance(1000);a.h.tick();await wait();}
  assert.deepEqual(a.eggCalls,[],'战斗中不得收蛋');
  a.h.setSave({...a.h.snapshot(),wildN:165});a.nativeIdle(true);a.settlementIdle(true);
  for(let i=0;i<4;i++){a.h.advance(1000);a.h.tick();await wait();}
  assert.deepEqual(a.eggCalls,[],'实际路闪近窗口不得抢占');
  assert.match(get('message').textContent,/路闪临近入图窗口|路闪正在准备进图或垫步交接/);
  const aut=a.get('pc-auto-track');aut.checked=false;aut.onchange({target:aut});
  a.modalIdle(false);
  for(let i=0;i<3;i++){a.h.advance(1000);a.h.tick();await wait();}
  assert.deepEqual(a.eggCalls,[],'弹窗仍保持阻挡');
  a.modalIdle(true);
  for(let i=0;i<6;i++){a.h.advance(1000);a.h.tick();await wait();await wait();}
  assert.deepEqual(a.eggCalls,['ready-egg'],'安全恢复后按已授权动作一次收蛋，无需重启或进培育屋');
  assert.equal(a.arms.length,1);
});
test('来源未就绪时仍持久化等待授权，恢复后一次接管，不把未知状态作为可操作',async()=>{
  const a=page({}),get=k=>a.get('pc-nursery-task-'+k);
  a.sourceReady(false);await wait();a.h.advance(1500);a.h.tick();
  get('collect').checked=true;get('collect').onchange();
  await get('start').onclick();await wait();
  assert.equal(a.arms.length,0);assert.match(get('message').textContent,/等待接管.*游戏同步/);
  a.sourceReady(true);a.nativeIdle(false);a.h.advance(1500);a.h.tick();await wait();await wait();
  assert.equal(a.arms.length,1);assert.match(get('message').textContent,/等待.*游戏当前操作结束/);
  assert.deepEqual(a.eggCalls,[]);
});

test('用户界面托管缺少百变怪时直接提示配置，无需误等战斗；单独获授权的就绪蛋仍可收取',async()=>{
 const a=page({}),get=k=>a.get('pc-nursery-task-'+k),aut=a.get('pc-auto-track');
 a.nativeOpen(false);aut.checked=false;aut.onchange({target:aut});
 await wait();a.h.advance(1500);a.h.tick();await wait();
 choose(get('parent-target'),'parent');get('parent-add').onclick();get('collect').checked=true;get('collect').onchange();
 a.settlementIdle(false);a.nativeIdle(false);
 await get('start').onclick();await wait();
 for(let i=0;i<3;i++){a.h.advance(1000);a.h.tick();await wait();}
 assert.equal(a.arms.length,1);assert.match(get('message').textContent,/未找到可用百变怪/);assert.deepEqual(a.eggCalls,[]);
 a.readyEgg();a.settlementIdle(true);a.nativeIdle(true);
 for(let i=0;i<8;i++){a.h.advance(1000);a.h.tick();await wait();await wait();}
 assert.deepEqual(a.eggCalls,['ready-egg']);
});

test('真实内容入口：远离闪点时已准备的培育动作先于下一垫步重开；进入近窗口后恢复路闪优先',async()=>{
 const hooks={},a=page({},'42:123|all',true,[],hooks),get=k=>a.get('pc-nursery-task-'+k);
 await wait();a.h.advance(1500);a.h.tick();await wait();a.get('pc-road-auto-recommend').onclick();
 a.readyEgg();get('collect').checked=true;get('collect').onchange();
 await get('start').onclick();await wait();assert.equal(a.arms.length,1);
 // Stage synchronously, before the persistent journal resolves.
 a.h.advance(1500);a.h.tick();assert.equal(hooks.busy(),true,'已准备的远窗培育动作须优先于发起下一垫步');
 a.h.setSave({...a.h.snapshot(),wildN:165});
 assert.equal(hooks.busy(),false,'近窗口的仅准备培育日志不得阻塞精准追踪');
 await wait();a.h.advance(1500);a.h.tick();await wait();assert.deepEqual(a.eggCalls,[]);
 const aut=a.get('pc-auto-track');aut.checked=false;aut.onchange({target:aut});
 for(let i=0;i<6;i++){a.h.advance(1000);a.h.tick();await wait();await wait();}
 assert.deepEqual(a.eggCalls,['ready-egg']);assert.equal(hooks.busy(),false);
});

test('真实内容入口：原生快照读取跨毫秒且短暂旧数据，保持已授权托管，恢复后只收一次蛋',async()=>{
  const memory={},a=page(memory),get=k=>a.get('pc-nursery-task-'+k);
  await wait();a.h.advance(1500);a.h.tick();await wait();
  const aut=a.get('pc-auto-track');aut.checked=false;aut.onchange({target:aut});
  a.readyEgg();get('collect').checked=true;get('collect').onchange();
  await get('start').onclick();await wait();assert.equal(a.arms.length,1);
  const clock=a.h.ctx.Date.now.bind(a.h.ctx.Date);
  a.h.ctx.Date.now=()=>{a.h.advance(1);return clock();};
  const native=a.h.ctx.PCG_NATIVE_NAVIGATION,snapshot=native.nurseryCycle;let lag=2500;
  native.nurseryCycle=(...args)=>{const view=snapshot(...args);return {...view,observedAt:view.observedAt-lag};};
  a.h.advance(1500);a.h.tick();await wait();
  assert.equal(memory[sessionKey(memory)].active,true);assert.deepEqual(a.eggCalls,[]);
  lag=0;
  for(let i=0;i<8;i++){a.h.advance(1000);a.h.tick();await wait();await wait();}
  assert.deepEqual(a.eggCalls,['ready-egg']);
  assert.equal(memory[sessionKey(memory)].active,true);assert.equal(memory[sessionKey(memory)].pending,null);
  assert.equal(get('start').disabled,false);assert.equal(get('start').getAttribute('aria-checked'),'true');assert.doesNotMatch(get('message').textContent,/数据过期/);
});

test('开始时自动选择可用异色百变怪，刷新保持准确个体；其他账号不继承',async()=>{
 const memory={},a=page(memory,'42:123|all',true,[],{autoDitto:true}),get=k=>a.get('pc-nursery-task-'+k);
 await wait();a.h.advance(1500);a.h.tick();await wait();
 a.nativeIdle(false);choose(get('parent-target'),'parent');get('parent-add').onclick();
 const aut=a.get('pc-auto-track');aut.checked=false;aut.onchange({target:aut});
 await get('start').onclick();await wait();
 assert.equal(a.arms.length,1);assert.deepEqual(a.arms[0].parents,[{uid:'auto-shiny',autoDitto:true},{uid:'parent'}]);
 assert.match(get('auto-ditto-note').textContent,/自动百变怪.*异色.*固定/);
 const b=page(memory,'42:123|all',false,[],{autoDitto:true});await wait();b.h.advance(1500);b.h.tick();await wait();await wait();
 assert.deepEqual(b.arms[0].parents,a.arms[0].parents);
 const c=page(memory,'43:123|all',true,[],{autoDitto:true});await wait();c.h.advance(1500);c.h.tick();await wait();assert.equal(c.arms.length,0);
});
test('托管运行中可更改训练和亲代、模式、收蛋与催果保留，自动重授权同方案无需暂停',async()=>{
 const memory={},a=page(memory),get=k=>a.get('pc-nursery-task-'+k);
 a.nativeIdle(false);await start(a);
 assert.equal(get('train').disabled,false);assert.equal(get('parent-search').disabled,false);
 choose(get('target'),'second');get('level').value='75';get('add').onclick();await wait();await wait();
 assert.deepEqual(a.arms.at(-1).queue,[{uid:'chosen',target:55},{uid:'second',target:75}]);
 choose(get('parent-target'),'ditto');get('parent-add').onclick();await wait();await wait();assert.deepEqual(a.arms.at(-1).parents,[{uid:'ditto'}]);
 get('breed').onclick();await wait();await wait();assert.equal(a.arms.at(-1).mode,'breed');
 get('collect').checked=true;get('collect').onchange();await wait();await wait();assert.equal(a.arms.at(-1).eggs,true);
 get('feed-enable').checked=true;get('feed-enable').onchange();assert.match(get('message').textContent,/至少一种催产果子/);
 get('feed-berry-oran').checked=true;get('feed-berry-oran').onchange();await wait();await wait();assert.equal(a.arms.at(-1).feed.enabled,true);
 get('reserve-berry-oran').value='17';get('reserve-berry-oran').onchange();await wait();await wait();assert.equal(a.arms.at(-1).feed.fruits['berry-oran'],17);
 const b=page(memory,'42:123|all',false);await wait();b.h.advance(1500);b.h.tick();await wait();await wait();assert.deepEqual(b.arms.at(-1),a.arms.at(-1));
});
test('编辑方案等待持久化期间点击暂停优先，不自动开启新权限',async()=>{
 const memory={},a=page(memory),get=k=>a.get('pc-nursery-task-'+k);a.nativeIdle(false);await start(a);const count=a.arms.length;
 get('breed').onclick();get('start').onclick();await wait();await wait();
 assert.equal(a.arms.length,count);const b=page(memory,'42:123|all',false);await wait();b.h.advance(1500);b.h.tick();await wait();assert.equal(b.arms.length,0);
});

test('待原生结果核实期间只暂锁授权编辑，不锁搜索；结束后可修改并继续托管',async()=>{
 const a=page({}),get=k=>a.get('pc-nursery-task-'+k);
 await wait();a.h.advance(1500);a.h.tick();a.readyEgg();get('collect').checked=true;get('collect').onchange();
 const aut=a.get('pc-auto-track');aut.checked=false;aut.onchange({target:aut});
 await get('start').onclick();await wait();
 a.h.advance(1500);a.h.tick();assert.equal(get('train').disabled,true);assert.equal(get('parent-search').disabled,false);assert.match(get('message').textContent,/核实结束后可修改/);
 get('parent-search').value='百变怪';get('parent-search').oninput();assert.match(get('parent-target').innerHTML,/百变怪/);
 await wait();for(let i=0;i<5;i++){a.h.advance(1000);a.h.tick();await wait();await wait();}
 assert.deepEqual(a.eggCalls,['ready-egg']);assert.equal(get('train').disabled,false);
 get('train').onclick();await wait();await wait();assert.equal(a.arms.at(-1).mode,'train');
});

test('手选非异色百变怪不被可用自动异色替换',async()=>{
 const a=page({},'42:123|all',true,[],{autoDitto:true}),get=k=>a.get('pc-nursery-task-'+k);a.nativeIdle(false);
 await wait();a.h.advance(1500);a.h.tick();await wait();for(const uid of ['ditto','parent']){choose(get('parent-target'),uid);get('parent-add').onclick();}
 await get('start').onclick();assert.deepEqual(a.arms.at(-1).parents,[{uid:'ditto'},{uid:'parent'}]);assert.match(get('auto-ditto-note').textContent,/手选优先/);
});

test('运行中手动选择可用普通百变怪替换已在位的自动异色，只将原精确在位Ditto纳入仅退回权限',async()=>{
 const a=page({},'42:123|all',true,[],{autoDitto:true}),get=k=>a.get('pc-nursery-task-'+k);a.nativeIdle(false);
 await wait();a.h.advance(1500);a.h.tick();await wait();choose(get('parent-target'),'parent');get('parent-add').onclick();
 await get('start').onclick();await wait();a.seatAuto();a.h.advance(1500);a.h.tick();await wait();
 choose(get('parent-target'),'ditto');get('parent-add').onclick();await wait();await wait();
 assert.deepEqual(a.arms.at(-1).parents,[{uid:'parent'},{uid:'ditto',manualDitto:true},{uid:'auto-shiny',retireOnly:true}]);
 assert.match(get('parents').innerHTML,/手选替换旧百变怪/);assert.match(get('parents').innerHTML,/仅退回旧百变怪/);
});
test('等待安全接管且无未决动作的授权可修改配置，原记录暂停，新方案安全恢复',async()=>{
 const memory={},a=page(memory),get=k=>a.get('pc-nursery-task-'+k);a.sourceReady(false);
 await wait();a.h.advance(1500);a.h.tick();await wait();choose(get('target'),'chosen');get('level').value='55';get('add').onclick();get('collect').checked=true;get('collect').onchange();
 await get('start').onclick();await wait();assert.equal(a.arms.length,0);assert.equal(get('train').disabled,false);
 get('train').onclick();await wait();await wait();assert.equal(a.arms.length,0);
 a.sourceReady(true);a.h.advance(1500);a.h.tick();await wait();await wait();assert.equal(a.arms.length,1);assert.equal(a.arms[0].mode,'train');
});

test('托管中清空训练名单会取回移除的在位成员，其他手工在位成员保留，收蛋设置不变',async()=>{
 const memory={},a=page(memory),get=k=>a.get('pc-nursery-task-'+k);a.nativeIdle(false);await start(a);
 a.completeAdd();a.seatOther();a.h.advance(1500);a.h.tick();await wait();
 get('queue').onclick({target:{dataset:{remove:'0'}}});await wait();await wait();
 assert.equal(get('train-count').textContent,'0');assert.match(get('queue').innerHTML,/待取回 1 只/);
 assert.match(get('message').textContent,/待取回 1 只/);
 assert.deepEqual(a.arms.at(-1).queue,[{uid:'chosen',target:55,retireOnly:true}]);
 a.nativeIdle(true);for(let i=0;i<12;i++){a.h.advance(1000);a.h.tick();await wait();await wait();}
 assert.deepEqual(a.returns,[{uid:'chosen',reason:'retire'}]);assert.equal(get('train-count').textContent,'0');assert.doesNotMatch(get('queue').innerHTML,/待取回/);
 const record=memory[Object.keys(memory).find(k=>k.includes('nursery.session.v2'))];assert.equal(record.active,true);assert.equal(record.pending,null);assert.equal(get('state').textContent,'等待条件');
});

test('训练名单删除同一精灵仍是蛋亲时不撤出，并保留原收蛋授权',async()=>{
 const memory={},a=page(memory),get=k=>a.get('pc-nursery-task-'+k);a.nativeIdle(false);await start(a);a.completeAdd();a.h.advance(1500);a.h.tick();await wait();
 choose(get('parent-target'),'chosen');get('parent-add').onclick();await wait();await wait();get('collect').checked=true;get('collect').onchange();await wait();await wait();
 get('queue').onclick({target:{dataset:{more:'0'}}});assert.match(get('queue').innerHTML,/仍在繁育名单/);
 get('queue').onclick({target:{dataset:{remove:'0'}}});await wait();await wait();
 assert.equal(get('train-count').textContent,'0');assert.equal(get('parent-count').textContent,'1');assert.equal(a.arms.at(-1).eggs,true);assert.deepEqual(a.arms.at(-1).queue,[]);
 assert.deepEqual(a.arms.at(-1).parents,[{uid:'chosen'}]);assert.deepEqual(a.returns,[]);
});

test('自动收蛋偏好独立于运行授权，勾选未开始也记住，暂停不清除，取消勾选后刷新保持关闭',async()=>{
 const memory={},open=async(scope='42:123|all')=>{const p=page(memory,scope);await wait();p.h.advance(1500);p.h.tick();await wait();return p;};
 const a=await open(),get=(p,k)=>p.get('pc-nursery-task-'+k);
 assert.equal(get(a,'collect').checked,false);
 get(a,'collect').checked=true;get(a,'collect').onchange();await wait();
 assert.equal(memory[queueKey(memory)].collectEggs,true);assert.equal(a.arms.length,0);
 const b=await open();assert.equal(get(b,'collect').checked,true);assert.equal(b.arms.length,0);
 await get(b,'start').onclick();await wait();assert.equal(b.arms[0].eggs,true);
 get(b,'start').onclick();await wait();assert.equal(get(b,'collect').checked,true);assert.equal(memory[sessionKey(memory)].active,false);
 const c=await open();assert.equal(get(c,'collect').checked,true);assert.equal(c.arms.length,0);
 get(c,'collect').checked=false;get(c,'collect').onchange();await wait();assert.equal(memory[queueKey(memory)].collectEggs,false);
 assert.equal((await open()).get('pc-nursery-task-collect').checked,false);
 assert.equal((await open('43:123|all')).get('pc-nursery-task-collect').checked,false);
});

test('旧版收蛋授权记忆兼容；已保存偏好与活动授权冲突时不自动收蛋',async()=>{
 const memory={},a=page(memory);await wait();a.h.advance(1500);a.h.tick();await wait();
 const get=(p,k)=>p.get('pc-nursery-task-'+k);
 get(a,'collect').checked=true;get(a,'collect').onchange();await wait();await get(a,'start').onclick();await wait();
 const k=queueKey(memory),j=sessionKey(memory);delete memory[k].collectEggs;
 const b=page(memory);await wait();b.h.advance(1500);b.h.tick();await wait();
 assert.equal(get(b,'collect').checked,true);assert.equal(b.arms.length,1);
 memory[k].collectEggs=false;
 const c=page(memory);c.readyEgg();await wait();c.h.advance(1500);c.h.tick();await wait();
 assert.equal(get(c,'collect').checked,false);assert.equal(c.arms.length,0);assert.equal(memory[j].active,false);assert.deepEqual(c.eggCalls,[]);
});

test('新版自动模式满蛋且无训练，只取回已授权的在位成员，不挪名单外居民',async()=>{
 const a=page({}),get=k=>a.get('pc-nursery-task-'+k);a.fillResidents();a.fullEggs();
 const aut=a.get('pc-auto-track');aut.checked=false;aut.onchange({target:aut});await wait();a.h.advance(1500);a.h.tick();await wait();
 for(const uid of ['ditto','parent']){choose(get('parent-target'),uid);get('parent-add').onclick();}
 assert.equal(get('train-count').textContent,'0');assert.equal(get('parent-count').textContent,'2');
 await get('start').onclick();await wait();
 for(let i=0;i<25;i++){a.h.advance(1000);a.h.tick();await wait();await wait();}
 assert.equal(a.returns.length,1,get('message').textContent);assert.ok(a.returns.every(x=>x.reason==='idle-clear'));
 assert.deepEqual(a.returns.map(x=>x.uid),['parent']);assert.deepEqual(a.eggCalls,[]);
});

test('训练默认显示未满级异色，已升阶优先，切换原有筛选仍能添加其他成员',async()=>{
 const mk=(uid,level,rank,shiny)=>({uid,id:25,level,rank,shiny,breedingEligible:true,location:'pc'});
 const a=page({},'42:123|all',true,[mk('ready-ranked',70,2,true),mk('rank-zero',70,0,true),mk('normal-ranked',70,2,false),mk('full-ranked',100,5,true),mk('unknown-ranked',70,null,true)],{newFilters:true}),get=k=>a.get('pc-nursery-task-'+k);
 await wait();a.h.advance(1500);a.h.tick();await wait();
 assert.equal(get('train-shiny').value,'shiny');assert.equal(get('train-levels').value,'unfinished');
 const choices=get('target').innerHTML;
 assert.ok(choices.indexOf('ready-ranked')>=0&&choices.indexOf('ready-ranked')<choices.indexOf('second'));
 get('train-levels').value='ranked';get('train-levels').onchange();
 assert.match(get('target').innerHTML,/ready-ranked/);assert.doesNotMatch(get('target').innerHTML,/rank-zero|normal-ranked|full-ranked|unknown-ranked/);
 get('train-shiny').value='all';get('train-shiny').onchange();assert.match(get('target').innerHTML,/normal-ranked/);
 get('train-levels').value='unfinished';get('train-levels').onchange();assert.match(get('target').innerHTML,/rank-zero|unknown-ranked/);
 get('train-levels').value='max';get('train-levels').onchange();assert.match(get('target').innerHTML,/full-ranked/);
});
test('后台已授权收蛋在等待阶段不重复读展示快照，就绪后仍在隐藏页执行及核实',async()=>{
 const a=page({},'42:123|all');a.h.ctx.PCG_NATIVE_NAVIGATION.liveScope=()=>'42:123|all';
 await wait();a.h.advance(1500);a.h.tick();await wait();
 a.get('pc-nursery-task-collect').checked=true;await a.get('pc-nursery-task-start').onclick();await wait();assert.equal(a.arms.length,1);
 a.get('pc-tab-today').onclick();a.get('pc-nursery-task-queue').getClientRects=()=>[];a.reads.length=0;
 for(let n=0;n<6;n++){a.h.advance(500);a.h.tick();await wait();}
 assert.ok(a.reads.length>0&&a.reads.length<=6,'一次托管 tick 不得采样两次，实际 '+a.reads.length);
 a.readyEgg();for(let n=0;n<10;n++){a.h.advance(500);a.h.tick();await wait();}
 assert.deepEqual(a.eggCalls,['ready-egg']);
});

test('真实养成入口：空名单开启后保持待命，刷新不授予原生动作，添加任务即接管，关闭后不再恢复',async()=>{
  const memory={},a=page(memory),el=(p,k)=>p.get('pc-nursery-task-'+k);
  const advance=async p=>{await wait();p.h.advance(1500);p.h.tick();await wait();await wait();};
  await advance(a);
  const toggle=el(a,'start');assert.equal(toggle.getAttribute('aria-checked'),'false');
  await toggle.onclick();await advance(a);
  assert.equal(toggle.getAttribute('aria-checked'),'true');assert.equal(toggle.disabled,false);
  assert.equal(el(a,'state').textContent,'等待条件');assert.equal(el(a,'collection-state').textContent,'未开启');
  assert.equal(memory[sessionKey(memory)].active,true);assert.deepEqual(a.arms,[]);
  const b=page(memory);await advance(b);await advance(b);
  assert.equal(el(b,'start').getAttribute('aria-checked'),'true');assert.equal(el(b,'state').textContent,'等待条件');
  assert.equal(b.arms.length,0);assert.deepEqual(b.returns,[]);assert.deepEqual(b.eggCalls,[]);
  b.nativeIdle(false);choose(el(b,'target'),'chosen');el(b,'level').value='55';el(b,'add').onclick();await advance(b);
  assert.deepEqual(b.arms.at(-1).queue,[{uid:'chosen',target:55}]);assert.equal(el(b,'train').disabled,false);
  b.completeAdd();await advance(b);assert.equal(el(b,'training-state').textContent,'运行中');assert.equal(el(b,'collection-state').textContent,'未开启');
  await el(b,'start').onclick();await advance(b);assert.equal(el(b,'start').getAttribute('aria-checked'),'false');
  const c=page(memory);await advance(c);assert.deepEqual(c.arms,[]);assert.equal(el(c,'state').textContent,'未开启');
});
test('真实养成入口：只有等级已达的训练名单显示已完成，而不是关闭托管',async()=>{
  const memory={},a=page(memory);a.nativeIdle(false);await start(a);await wait();
  const native=a.h.ctx.PCG_NATIVE_NAVIGATION,read=native.nurseryCycle;
  native.nurseryCycle=(...args)=>{const s=read(...args);return {...s,candidates:s.candidates.map(m=>m.uid==='chosen'?{...m,level:55}:m)};};
  a.h.advance(1500);a.h.tick();await wait();const get=k=>a.get('pc-nursery-task-'+k);
  assert.equal(get('training-state').textContent,'已完成');assert.equal(get('state').textContent,'已完成');
  assert.equal(get('start').getAttribute('aria-checked'),'true');assert.equal(get('collection-state').textContent,'未开启');assert.equal(memory[sessionKey(memory)].active,true);
});

test('真实培育屋：靛莓果单独开启、设置保留数、同账号刷新恢复，不顺带开启催产',async()=>{
 const memory={},a=page(memory),get=k=>a.get('pc-nursery-task-'+k);a.nativeOpen(false);a.nativeIdle(false);
 await wait();a.h.advance(1500);a.h.tick();await wait();
 assert.equal(get('belue-enable').checked,false);assert.equal(get('belue-options').hidden,true);
 get('belue-enable').checked=true;get('belue-enable').onchange();
 get('belue-reserve').value='2';get('belue-reserve').onchange();assert.equal(get('belue-options').hidden,false);
 for(const uid of ['ditto','parent']){choose(get('parent-target'),uid);get('parent-add').onclick();}
 await get('start').onclick();await wait();assert.equal(a.arms.length,1);
 assert.deepEqual(a.arms[0].feed,{enabled:false,fruits:{},fullOnly:false,shinyReserve:2,shinyPolicy:'smart',breeding:{trainingParents:false,targets:[{id:1,quantity:3,parents:['parent'],allowNormal:false,task:a.arms[0].feed.breeding.targets[0].task}]}});
 const b=page(memory,'42:123|all',false);b.nativeIdle(false);await wait();b.h.advance(1500);b.h.tick();await wait();
 assert.equal(b.arms.length,1);assert.deepEqual(b.arms[0].feed,a.arms[0].feed);
});

test('优先级在分页前生效，跨页勾选只写一次名单并保留用户选择顺序',async()=>{
 const memory={},extra=Array.from({length:72},(_,i)=>({uid:'member-'+i,id:25,level:i===71?89:10,rank:i===71?2:0,shiny:true,location:'pc',breedingEligible:true}));
 const a=page(memory,'42:123|all',true,extra),get=k=>a.get('pc-nursery-task-'+k);
 await wait();a.h.advance(1500);a.h.tick();await wait();
 get('manage-train').onclick();get('pick').onclick();get('level').value='95';
 const rows=get('target').innerHTML;
 assert.ok(rows.indexOf('member-71')>=0&&rows.indexOf('member-71')<rows.indexOf('member-0'));
 choose(get('target'),'member-71');get('train-next').onclick();
 const next=get('target').innerHTML.match(/value="(member-\d+)"/)[1];
 choose(get('target'),next);assert.match(get('add').textContent,/2$/);
 get('add').onclick();await wait();
 assert.deepEqual(memory[queueKey(memory)].queue.map(q=>[q.uid,q.target]),[['member-71',95],[next,95]]);
 assert.equal(get('manager').hidden,false);assert.equal(get('picker').hidden,true);
 get('queue').onclick({target:{dataset:{top:'1'}}});await wait();
 assert.equal(memory[queueKey(memory)].queue[0].uid,next);
 assert.equal(a.arms.length,0);
});

test('批量核对失败不部分添加，繁育批量加入仍支持百变怪及亲代',async()=>{
 const memory={},a=page(memory),get=k=>a.get('pc-nursery-task-'+k);
 await wait();a.h.advance(1500);a.h.tick();await wait();
 get('manage-train').onclick();get('pick').onclick();
 choose(get('target'),'chosen');choose(get('target'),'second');
 const nav=a.h.ctx.PCG_NATIVE_NAVIGATION,read=nav.nurseryInventory;
 nav.nurseryInventory=q=>({...read(q),scope:'other'});
 get('level').value='100';get('add').onclick();await wait();
 assert.equal(get('train-count').textContent,'0');
 nav.nurseryInventory=read;
 get('cancel').onclick();get('list-parent').onclick();get('pick').onclick();
 choose(get('parent-target'),'ditto');choose(get('parent-target'),'parent');
 get('parent-add').onclick();await wait();
 assert.deepEqual(memory[queueKey(memory)].parents.map(p=>p.uid),['ditto','parent']);
 assert.equal(a.arms.length,0);
});

test('同蛋种共用目标数量、实际家族余量限制、孵化后确认及重建独立任务',async()=>{
 const mk=(u,id,extra={})=>({uid:u,id,eggSpecies:175,familyKey:'family175',familyRemaining:3,level:60,shiny:true,breedingEligible:true,location:'pc',...extra});
 const memory={},a=page(memory,'42:123|all',true,[mk('kiss',468),mk('tic',176),mk('unverified',133,{eggSpecies:133,familyRemaining:null})]),get=k=>a.get('pc-nursery-task-'+k);
 const advance=async()=>{await wait();a.h.advance(1600);a.h.tick();await wait();};
 await advance();get('manage-parent').onclick();get('pick').onclick();choose(get('parent-target'),'kiss');choose(get('parent-target'),'tic');get('parent-add').onclick();await wait();
 const key=queueKey(memory),goal=()=>memory[key].feed.breeding.targets[0],task=goal().task;assert.ok(task);
 assert.deepEqual(goal(),{id:175,quantity:3,parents:['kiss','tic'],allowNormal:false,task});assert.equal((get('parents').innerHTML.match(/· 定向闪光/g)||[]).length,1);
 const eggs=[{uid:'other',id:176,shinyState:'shiny',parentUid:null,familyKey:'family175',exactForm:true,eggIndex:9}];
 a.projection({eggs});for(let i=0;i<4;i++)await advance();
 get('parents').onclick({target:{dataset:{goal:'175'}}});assert.equal(get('goal-qty').max,'2');assert.equal(get('goal-qty').value,'2');assert.equal(goal().quantity,3);assert.equal(get('goal-editor').hidden,false);assert.equal(get('parents').hidden,false);
 get('goal-qty').value='3';get('goal-save').onclick();await wait();assert.equal(goal().quantity,3);assert.match(get('message').textContent,/最多可定向 2/);assert.match(get('goal-error').textContent,/最多可定向 2/);
 get('goal-qty').value='2';get('goal-save').onclick();await wait();assert.deepEqual(goal(),{id:175,quantity:2,parents:['kiss','tic'],allowNormal:false,task});
 a.projection({eggs:[...eggs,{uid:'hatch',id:175,shinyState:'shiny',parentUid:'kiss',familyKey:'family175',exactForm:true,eggIndex:10}],eggIndex:11});
 for(let i=0;i<3;i++)await advance();assert.match(get('parents').innerHTML,/待孵 1/);
 a.projection({eggs,eggIndex:11,ownedMatches:[{uid:'hatch',id:175,shiny:true}]});for(let i=0;i<3;i++)await advance();assert.match(get('parents').innerHTML,/已获 1 · 待孵 \d+ · 目标 2/);
 get('parents').onclick({target:{dataset:{remove:'0'}}});await wait();assert.deepEqual(goal().parents,['tic']);assert.equal(goal().task,task);
 get('pick').onclick();choose(get('parent-target'),'unverified');get('parent-add').onclick();await wait();assert.match(get('message').textContent,/家族余量.*待核实/);
 get('cancel').onclick();get('parents').onclick({target:{dataset:{remove:'0'}}});await wait();assert.deepEqual(memory[key].feed.breeding.targets,[]);
 get('pick').onclick();choose(get('parent-target'),'tic');get('parent-add').onclick();await wait();assert.notEqual(goal().task,task);assert.equal(a.arms.length,0);
});
test('旧亲代清空，训练果子保留，未确认旧日志保持暂停保护',async()=>{
 const memory={},a=page(memory);await start(a);const k=queueKey(memory),j=sessionKey(memory);
 const old={uid:'parent',id:1,ditto:false,shiny:false},oldFeed={enabled:false,fullOnly:false,fruits:{},shinyReserve:3};
 memory[k].parents=[old];memory[k].feed=oldFeed;memory[j].signature=a.h.ctx.PCG_NURSERY_RESUME.signature(memory[k].queue,[old],memory[k].mode,oldFeed);pendingAdd(memory,true);
 const b=page(memory);b.nativeIdle(false);await wait();b.h.advance(1800);b.h.tick();await wait();await wait();
 assert.deepEqual(memory[k].parents,[]);assert.equal(memory[k].queue[0].uid,'chosen');assert.equal(memory[k].feed.shinyReserve,3);assert.equal(memory[j].active,false);assert.equal(memory[j].pending.id,'old-pending');assert.equal(b.arms.length,0);
});
test('未来预测默认折叠，显式打开只读取12枚授权亲代，切屏和关闭停止',async()=>{
 const a=page({}),get=k=>a.get('pc-nursery-task-'+k),calls=[];
 await wait();a.h.advance(1500);a.h.tick();await wait();
 for(const u of ['ditto','parent']){choose(get('parent-target'),u);get('parent-add').onclick();}
 let eggIndex=10;
 a.h.ctx.PCG_NATIVE_NAVIGATION.nurseryFuture=(uids,horizon)=>{
  calls.push({uids:Array.from(uids),horizon});
  return {scope:'42:123|all',eggIndex,boostQueued:0,horizon:12,known:true,conditional:true,rows:Array.from({length:12},(_,offset)=>({offset,boostQueued:0,eggIndex:eggIndex+offset,opportunities:[{uid:'parent',eggId:1,deterministic:true,classification:offset?'berry-only':'natural'},{uid:'second',eggId:25,deterministic:true,classification:'natural'}]}))};
 };
 const advance=async()=>{a.h.advance(1500);a.h.tick();await wait();};
 await advance();assert.equal(calls.length,0);a.get('pc-panel').hidden=false;
 const future=get('future');future.open=true;future.ontoggle();await advance();
 assert.deepEqual(calls,[{uids:['parent'],horizon:12}]);assert.equal((get('future-list').innerHTML.match(/pc-nursery-future-row/g)||[]).length,12);assert.doesNotMatch(get('future-list').innerHTML,/皮卡丘/);
 eggIndex=11;a.projection({eggs:[],eggIndex});await advance();assert.equal(calls.length,2);
 a.get('pc-tab-today').onclick();eggIndex=12;a.projection({eggs:[],eggIndex});await advance();assert.equal(calls.length,2);
 a.get('pc-tab-growth').onclick();await advance();assert.equal(calls.length,3);
 future.open=false;future.ontoggle();eggIndex=13;a.projection({eggs:[],eggIndex});await advance();assert.equal(calls.length,3);assert.equal(a.arms.length,0);
});
test('最后一个繁育授权移除时只保留一次在位退回，不加入训练',async()=>{
 const memory={},a=page(memory),get=k=>a.get('pc-nursery-task-'+k);a.seatOther();await wait();a.h.advance(1500);a.h.tick();await wait();
 get('manage-parent').onclick();get('pick').onclick();choose(get('parent-target'),'parent');
 get('parent-qty').value='4';get('parent-add').onclick();assert.match(get('message').textContent,/最多可定向 3/);
 get('parent-qty').value='2';get('parent-add').onclick();await wait();
 const key=queueKey(memory);assert.equal(memory[key].feed.breeding.targets[0].quantity,2);
 get('parents').onclick({target:{dataset:{remove:'0'}}});await wait();assert.deepEqual(memory[key].parents,[]);assert.deepEqual(memory[key].queue.map(q=>[q.uid,q.retireOnly]),[['parent',true]]);
});
test('仅训练兼任可实际配置异色百变怪，并标记繁育运行中',async()=>{
 const a=page({},'42:123|all',true,[],{autoDitto:true}),get=k=>a.get('pc-nursery-task-'+k);a.seatOther();a.seatAuto();
 await wait();a.h.advance(1500);a.h.tick();await wait();choose(get('target'),'parent');get('level').value='90';get('add').onclick();get('training-parents').checked=true;get('training-parents').onchange();
 a.projection({eggs:[],known:true,eggIndex:10,boostQueued:0,opportunities:[{uid:'parent',eggId:1,shiny:false,withBerry:false,deterministic:true,seated:true,classification:'ordinary',capacity:{known:true,remaining:1,familyKey:'test'}}]});
 await get('start').onclick();await wait();a.h.advance(1500);a.h.tick();await wait();assert.equal(get('breeding-state').textContent,'运行中');assert.match(get('queue').innerHTML,/兼任亲代/);
});
test('隐藏仅训练不进行整队下一蛋预测',async()=>{
 const a=page({}),get=k=>a.get('pc-nursery-task-'+k),reads=[];
 await wait();a.h.advance(1500);a.h.tick();await wait();choose(get('target'),'chosen');get('level').value='99';get('add').onclick();get('train').onclick();
 const nav=a.h.ctx.PCG_NATIVE_NAVIGATION,read=nav.nurseryCycle;nav.nurseryCycle=(uids,c,f,q)=>{reads.push(!!q?.preview);return read(uids,c,f,q);};
 a.get('pc-panel').hidden=true;a.get('pc-tab-today').onclick();await get('start').onclick();await wait();a.h.advance(2000);a.h.tick();await wait();assert.ok(reads.length&&reads.every(x=>!x));
 a.get('pc-panel').hidden=false;a.get('pc-tab-growth').onclick();a.h.advance(2000);a.h.tick();await wait();assert.ok(reads.includes(true));
});
test('升级保留已启用每蛋靛莓果策略，切换智能后才改变，关闭不再授权',async()=>{
 const memory={},a=page(memory),get=k=>a.get('pc-nursery-task-'+k);await wait();a.h.advance(1600);a.h.tick();get('collect').checked=true;get('collect').onchange();await wait();
 const key=queueKey(memory);memory[key]={...memory[key],parents:[{uid:'parent',id:1,shiny:false,ditto:false}],feed:{enabled:false,fruits:{},fullOnly:false,shinyReserve:4}};
 const b=page(memory),el=k=>b.get('pc-nursery-task-'+k);await wait();b.h.advance(1600);b.h.tick();await wait();
 assert.equal(el('belue-policy').value,'each');assert.equal(el('training-parents').checked,false);assert.deepEqual(memory[key].parents,[]);assert.deepEqual(memory[key].feed.breeding,{trainingParents:false,targets:[]});
 el('belue-policy').value='smart';el('belue-policy').onchange();el('training-parents').checked=true;el('training-parents').onchange();await wait();
 assert.equal(memory[key].feed.shinyPolicy,'smart');assert.equal(memory[key].feed.shinyReserve,4);assert.equal(memory[key].feed.breeding.trainingParents,true);
 el('belue-enable').checked=false;el('belue-enable').onchange();await wait();assert.equal(memory[key].feed.shinyPolicy,undefined);assert.equal(memory[key].feed.shinyReserve,undefined);assert.equal(b.arms.length,0);
});
test('仅繁育且只有训练名单，显式允许兼任才安排可用百变怪',async()=>{
 const a=page({},'42:123|all',true,[],{autoDitto:true}),get=k=>a.get('pc-nursery-task-'+k);await wait();a.h.advance(1500);a.h.tick();await wait();
 choose(get('target'),'chosen');get('level').value='99';get('add').onclick();get('breed').onclick();get('training-parents').checked=true;get('training-parents').onchange();
 await get('start').onclick();await wait();assert.equal(a.arms.length,1);assert.deepEqual(a.arms[0].parents,[{uid:'auto-shiny',autoDitto:true}]);assert.equal(a.arms[0].mode,'breed');
});

test('长繁育名单中目标编辑即时打开并恢复滚动；证据缺失时就地提示，重新核实才允许保存',async()=>{
 const extra=Array.from({length:36},(_,i)=>({uid:'parent-long-'+i,id:175+i,eggSpecies:175+i,familyRemaining:3,level:60,shiny:true,breedingEligible:true,location:'pc'}));
 const memory={},a=page(memory,'42:123|all',true,extra),get=k=>a.get('pc-nursery-task-'+k);
 await wait();a.h.advance(1500);a.h.tick();await wait();get('manage-parent').onclick();get('pick').onclick();
 for(const m of extra)choose(get('parent-target'),m.uid);
 get('parent-add').onclick();await wait();a.h.advance(1600);a.h.tick();await wait();
 const cfg=()=>memory[queueKey(memory)],goal=()=>cfg().feed.breeding.targets.find(t=>t.id===210);
 assert.equal(cfg().feed.breeding.targets.length,36);assert.equal(goal().quantity,3);
 const nav=a.h.ctx.PCG_NATIVE_NAVIGATION,read=nav.nurseryInventory;
 nav.nurseryInventory=r=>r.uids?.includes('parent-long-35')?{scope:'42:123|all',complete:false}:read(r);
 const body=a.get('pc-body');body.scrollTop=1220;
 let focused=0,scrolled=0;get('goal-title').focus=()=>focused++;get('goal-editor').scrollIntoView=()=>scrolled++;
 get('parents').onclick({target:{dataset:{goal:'210'}}});assert.equal(get('goal-editor').hidden,false);assert.equal(get('parents').hidden,false);assert.equal(body.scrollTop,1220);assert.equal(focused,1);assert.equal(scrolled,1);
 assert.equal(get('goal-save').disabled,true);assert.match(get('goal-proof').textContent,/未核实.*亲代/);assert.equal(get('goal-reload').hidden,false);get('goal-qty').value='2';get('goal-save').onclick();await wait();assert.equal(goal().quantity,3);assert.match(get('goal-error').textContent,/原目标未修改/);
 nav.nurseryInventory=read;get('goal-reload').onclick();assert.equal(get('goal-save').disabled,false);assert.equal(get('goal-qty').value,'3');get('goal-qty').value='2';get('goal-save').onclick();await wait();assert.equal(goal().quantity,2);assert.equal(get('goal-editor').hidden,true);assert.equal(get('parents').hidden,false);assert.equal(body.scrollTop,1220);
 assert.equal(a.arms.length,0);
});
test('上次操作待核实时，繁育目标可打开查看但数量与保存受保护',async()=>{
 const memory={},a=page(memory);await start(a);getParent(a,'manage-parent').onclick();getParent(a,'pick').onclick();choose(getParent(a,'parent-target'),'parent');getParent(a,'parent-add').onclick();await wait();await wait();
 const key=queueKey(memory),before=JSON.stringify(memory[key].feed.breeding.targets),j=pendingAdd(memory);
 const b=page(memory);b.nativeIdle(false);await wait();b.h.advance(1800);b.h.tick();await wait();await wait();
 const get=k=>getParent(b,k);assert.equal(get('recovery').hidden,false);get('manage-parent').onclick();get('parents').onclick({target:{dataset:{goal:'1'}}});
 assert.equal(get('goal-editor').hidden,false);assert.equal(get('goal-qty').disabled,true);assert.equal(get('goal-save').disabled,true);assert.match(get('goal-limit').textContent,/待核实.*解除保护/);
 get('goal-qty').value='2';get('goal-save').onclick();await wait();assert.equal(JSON.stringify(memory[key].feed.breeding.targets),before);assert.ok(memory[j].pending);assert.equal(b.arms.length,0);
});
function getParent(a,k){return a.get('pc-nursery-task-'+k);}

test('默认按各家族最大名额，待孵闪占位；本体稀有度不与蛋种混淆；已有目标不覆盖',async()=>{
 const rows=[
   {uid:'a-rare',id:468,eggSpecies:175,rarity:'rare',eggRarity:'uncommon',familyKey:'family175',familyRemaining:2},
   {uid:'a-common',id:176,eggSpecies:175,rarity:'common',eggRarity:'uncommon',familyKey:'family175',familyRemaining:2},
   {uid:'b-uncommon',id:143,eggSpecies:143,rarity:'uncommon',eggRarity:'rare',familyKey:'family143',familyRemaining:4},
   {uid:'unknown-rarity',id:133,eggSpecies:133,rarity:null,familyKey:'family133',familyRemaining:1},
   {uid:'full',id:172,eggSpecies:172,rarity:'common',familyKey:'family172',familyRemaining:0,familyState:'full'}
 ].map(x=>({level:70,location:'pc',shiny:true,breedingEligible:true,...x}));
 const memory={},a=page(memory,'42:123|all',true,rows),get=k=>getParent(a,k);
 const tick=async()=>{await wait();a.h.advance(1500);a.h.tick();await wait();};
 const eggs=[{uid:'b-already-waiting',id:143,shinyState:'shiny',parentUid:null,familyKey:'family143',exactForm:true,eggIndex:9}];
 a.projection({eggs});await tick();get('manage-parent').onclick();get('pick').onclick();
 assert.equal(get('parent-qty').value,'');assert.doesNotMatch(get('parent-target').innerHTML,/value="full"/);
 for(const uid of ['a-rare','b-uncommon','unknown-rarity'])choose(get('parent-target'),uid);
 get('parent-add').onclick();await wait();const config=()=>memory[queueKey(memory)],goal=id=>config().feed.breeding.targets.find(t=>t.id===id);
 assert.deepEqual([goal(175).quantity,goal(143).quantity,goal(133).quantity],[2,4,1]);assert.match(get('parents').innerHTML,/data-rarity="rare" title="亲代本体稀有度">稀有<\/span> · 蛋种少见/);assert.match(get('parents').innerHTML,/data-rarity="uncommon" title="亲代本体稀有度">少见<\/span> · 蛋种稀有/);assert.match(get('parents').innerHTML,/稀有度未知/);
 for(let i=0;i<3;i++)await tick();
 get('parents').onclick({target:{dataset:{goal:'175'}}});assert.equal(get('goal-qty').value,'2');get('goal-qty').value='1';get('goal-save').onclick();await wait();assert.equal(goal(175).quantity,1);
 get('parents').onclick({target:{dataset:{goal:'175'}}});assert.equal(get('goal-qty').value,'2');assert.equal(goal(175).quantity,1);get('goal-cancel').onclick();assert.equal(goal(175).quantity,1);
 get('pick').onclick();choose(get('parent-target'),'a-common');get('parent-qty').value='2';get('parent-add').onclick();await wait();assert.equal(goal(175).quantity,1);assert.deepEqual(goal(175).parents,['a-rare','a-common']);assert.match(get('parents').innerHTML,/data-rarity="common" title="亲代本体稀有度">常见<\/span>/);
 const e={uid:'a-hatch',id:175,shinyState:'shiny',parentUid:'a-rare',familyKey:'family175',exactForm:true,eggIndex:10};
 a.projection({eggs:[...eggs,e],eggIndex:11});for(let i=0;i<3;i++)await tick();
 get('parents').onclick({target:{dataset:{goal:'175'}}});assert.equal(get('goal-qty').value,'2');assert.equal(goal(175).quantity,1);get('goal-cancel').onclick();
 rows[0].familyRemaining=rows[1].familyRemaining=1;a.projection({eggs,eggIndex:11,ownedMatches:[{uid:'a-hatch',id:175,shiny:true}]});for(let i=0;i<3;i++)await tick();
 get('parents').onclick({target:{dataset:{goal:'175'}}});assert.equal(get('goal-qty').value,'2','已获1和余量1合计上限2，已获不能重复计算');assert.equal(goal(175).quantity,1);get('goal-save').onclick();await wait();assert.equal(goal(175).quantity,2);
 // Remaining family capacity falls to zero: only a confirmed existing acquisition is a valid adjustment.
 rows[0].familyRemaining=rows[1].familyRemaining=0;rows[0].familyState=rows[1].familyState='full';for(let i=0;i<3;i++)await tick();
 get('parents').onclick({target:{dataset:{goal:'175'}}});assert.equal(get('goal-qty').value,'1');assert.equal(goal(175).quantity,2);
 get('goal-qty').value='2';get('goal-save').onclick();await wait();assert.equal(goal(175).quantity,2);get('goal-qty').value='1';get('goal-save').onclick();await wait();assert.equal(goal(175).quantity,1);assert.equal(a.arms.length,0);
});

test('波克比家族已有两只异色并有同蛋种待孵一枚，新任务累计目标2、实际还可补1；已核实不显示重试，刷新不改手填数量',async()=>{
 const parents=[{uid:'kiss175',id:468,eggSpecies:175,familyKey:'family175',familyRemaining:2,level:90,shiny:true,breedingEligible:true,location:'pc'}];
 const memory={},a=page(memory,'42:123|all',true,parents),get=k=>getParent(a,k),nav=a.h.ctx.PCG_NATIVE_NAVIGATION;
 const tick=async()=>{await wait();a.h.advance(1500);a.h.tick();await wait();};
 const egg={uid:'old-togepi-egg',id:175,shinyState:'predicted-shiny',parentUid:'different-parent',familyKey:'family175',exactForm:true,eggIndex:9};
 a.projection({eggs:[egg]});await tick();get('manage-parent').onclick();get('pick').onclick();choose(get('parent-target'),'kiss175');get('parent-add').onclick();await wait();
 const goal=()=>memory[queueKey(memory)].feed.breeding.targets[0];
 assert.equal(goal().quantity,2);for(let i=0;i<4;i++)await tick();
 assert.match(get('parents').innerHTML,/还需产出 1 颗.*已获 0 · 待孵 1 · 目标 2/);assert.match(get('parents').innerHTML,/家族已拥有 2 · 家族原生空位 2 · 本家族待孵闪 1 · 实际还可补 1/);assert.match(get('parents').innerHTML,/data-goal-card="175".*改目标.*data-goal-slot="175".*data-remove=/);
 get('parents').onclick({target:{dataset:{goal:'175'}}});assert.equal(get('goal-qty').value,'2');assert.equal(get('goal-reload').hidden,true);assert.match(get('goal-proof').textContent,/已核实.*家族原生空位 2.*本家族待孵闪 1.*本任务 1/);assert.match(get('goal-limit').textContent,/累计目标上限 2.*实际还可补 1/);
 assert.match(get('parents').innerHTML,/<details data-family-proof="175"[^>]*><summary>家族详情.*家族原生空位 2/);
 assert.equal(get('goal-needed').textContent,'还需产出 1 颗目标闪蛋');get('goal-minus').onclick();assert.equal(get('goal-qty').value,'1');assert.equal(get('goal-needed').textContent,'还需产出 0 颗目标闪蛋');assert.equal(get('goal-minus').disabled,true);
 get('goal-plus').onclick();assert.equal(get('goal-qty').value,'2');assert.equal(get('goal-plus').disabled,true);
 get('goal-one').onclick();get('goal-max').onclick();assert.equal(get('goal-qty').value,'2');get('goal-one').onclick();assert.equal(get('goal-qty').value,'1');assert.equal(goal().quantity,2);
 const orig=nav.nurseryCycle;
 nav.nurseryCycle=(...args)=>{const x=orig(...args);return {...x,observedAt:x.observedAt-6000};};await tick();assert.equal(get('goal-reload').hidden,false);assert.equal(get('goal-save').disabled,true);assert.match(get('goal-proof').textContent,/未核实.*过期/);
 get('goal-max').onclick();assert.equal(get('goal-max').disabled,true);assert.equal(get('goal-qty').value,'1');get('goal-reload').onclick();assert.match(get('goal-proof').textContent,/未核实.*过期/);assert.equal(goal().quantity,2);
 nav.nurseryCycle=orig;get('goal-reload').onclick();assert.equal(get('goal-reload').hidden,true);assert.equal(get('goal-save').disabled,false);assert.match(get('goal-proof').textContent,/已核实/);assert.equal(get('goal-qty').value,'1');assert.equal(goal().quantity,2);
 get('goal-cancel').onclick();assert.equal(goal().quantity,2);assert.equal(a.arms.length,0);
});
test('同族不同蛋种、同蛋种缺少精确证据不能按可接纳的现存蛋计入新目标',async()=>{
 for(const e of [{id:176,exactForm:true,eggIndex:9},{id:175,exactForm:false,eggIndex:9},{id:175,exactForm:true,eggIndex:null}]){
  const m={uid:'kiss',id:468,eggSpecies:175,familyKey:'family175',familyRemaining:2,level:80,shiny:true,breedingEligible:true,location:'pc'},memory={},a=page(memory,'42:123|all',true,[m]),get=k=>getParent(a,k);
  a.projection({eggs:[{uid:'egg-other',familyKey:'family175',shinyState:'shiny',...e}]});await wait();a.h.advance(1500);a.h.tick();await wait();
  get('manage-parent').onclick();get('pick').onclick();choose(get('parent-target'),'kiss');get('parent-add').onclick();await wait();assert.equal(memory[queueKey(memory)].feed.breeding.targets[0].quantity,1);
 }
});

test('波克比旧累计目标1已有一枚watch，第二枚同种待孵可纳入扩容到2且额外产蛋需求为0',async()=>{
 const m={uid:'togepi-kiss',id:468,eggSpecies:175,familyKey:'family175',familyRemaining:2,level:80,shiny:true,breedingEligible:true,location:'pc'};
 const memory={},a=page(memory,'42:123|all',true,[m]),get=k=>getParent(a,k);
 const tick=async()=>{await wait();a.h.advance(1500);a.h.tick();await wait();};
 const egg=(uid,eggIndex)=>({uid,id:175,shinyState:'shiny',familyKey:'family175',exactForm:true,eggIndex});
 a.projection({eggs:[egg('one',8),egg('two',9)]});await tick();get('manage-parent').onclick();get('pick').onclick();choose(get('parent-target'),m.uid);get('parent-qty').value='1';get('parent-add').onclick();await wait();
 const goal=()=>memory[queueKey(memory)].feed.breeding.targets[0];assert.equal(goal().quantity,1);for(let i=0;i<4;i++)await tick();
 assert.match(get('parents').innerHTML,/等待孵化.*已获 0 · 待孵 1 · 目标 1.*家族原生空位 2 · 本家族待孵闪 2 · 实际还可补 0/);get('parents').onclick({target:{dataset:{goal:'175'}}});
 assert.equal(get('goal-qty').value,'2');assert.equal(goal().quantity,1);assert.match(get('goal-limit').textContent,/累计目标上限 2.*实际还可补 0/);assert.equal(get('goal-needed').textContent,'还需产出 0 颗目标闪蛋');get('goal-save').onclick();await wait();assert.equal(goal().quantity,2);
 for(let i=0;i<4;i++)await tick();assert.match(get('parents').innerHTML,/等待孵化.*已获 0 · 待孵 2 · 目标 2.*实际还可补 0/);assert.equal(a.arms.length,0);
});

test('繁育卡直接置顶、移除绑定实际UID；旧索引与个体不一致不执行',async()=>{
 const memory={},a=page(memory,'42:123|all',true,[{uid:'other-p',id:25,eggSpecies:25,familyRemaining:2,level:40,shiny:true,breedingEligible:true,location:'pc'}]),get=k=>getParent(a,k);
 await wait();a.h.advance(1500);a.h.tick();await wait();get('manage-parent').onclick();get('pick').onclick();choose(get('parent-target'),'parent');choose(get('parent-target'),'other-p');get('parent-add').onclick();await wait();
 const list=()=>memory[queueKey(memory)].parents.map(x=>x.uid);
 assert.deepEqual(list(),['parent','other-p']);assert.match(get('parents').innerHTML,/data-top="1" data-uid="other-p"/);assert.match(get('parents').innerHTML,/data-remove="0" data-uid="parent"/);
 get('parents').onclick({target:{dataset:{top:'1',uid:'parent'}}});await wait();assert.deepEqual(list(),['parent','other-p']);
 get('parents').onclick({target:{dataset:{top:'1',uid:'other-p'}}});await wait();assert.deepEqual(list(),['other-p','parent']);
 get('parents').onclick({target:{dataset:{remove:'0',uid:'parent'}}});await wait();assert.deepEqual(list(),['other-p','parent']);
 get('parents').onclick({target:{dataset:{remove:'1',uid:'parent'}}});await wait();assert.deepEqual(list(),['other-p']);assert.equal(a.arms.length,0);
});

test('折叠卡只总结首选亲代下一枚：不借用后备亲代的自然闪预测，详情仍保留其操作',async()=>{
 const mons=[['lead',468],['reserve',176]].map(([uid,id])=>({uid,id,eggSpecies:175,familyKey:'family175',familyRemaining:3,level:70,shiny:true,breedingEligible:true,location:'pc'}));
 const a=page({},'42:123|all',true,mons),get=k=>getParent(a,k),tick=async()=>{await wait();a.h.advance(1500);a.h.tick();await wait();};
 await tick();get('manage-parent').onclick();get('pick').onclick();for(const m of mons)choose(get('parent-target'),m.uid);get('parent-add').onclick();await wait();
 a.projection({eggs:[],known:true,opportunities:mons.map((m,i)=>({uid:m.uid,eggId:175,classification:i?'natural':'ordinary',deterministic:true,capacity:{known:true,remaining:3,owned:1,familyKey:'family175'}}))});
 for(let i=0;i<4;i++)await tick();const card=get('parents').innerHTML;
 assert.match(card,/data-uid="lead".*首选亲代 · 下一枚普通.*<details data-family-proof="175"[^>]*><summary>家族详情 · 其他亲代 1.*data-uid="reserve"/);
 assert.doesNotMatch(card,/下一枚自然闪/);assert.equal(a.arms.length,0);
});

test('名单预览在原生图片完成加载、裁切或降级后不再重建，真实名单变化仍立即刷新',async()=>{
 const a=page({});await wait();a.h.advance(1500);a.h.tick();await wait();
 const get=k=>a.get('pc-nursery-task-'+k);
 choose(get('target'),'chosen');get('level').value='55';get('add').onclick();choose(get('parent-target'),'parent');get('parent-add').onclick();await wait();
 const train=get('standby'),breed=get('breeders');
 assert.match(train.innerHTML,/候补 1.*\/still\/4\.png/);assert.match(breed.innerHTML,/亲代 1.*\/still\/1\.png/);
 // 浏览器 load 回调会添加属性/裁切，error 回调会改为原生像素图；序列化不再等于模板。
 train.html=train.html.replace('data-pcg-mon-sprite','data-pcg-mon-sprite="" data-pcg-mon-ready="" style="object-position: 50% 50%;"');
 breed.html=breed.html.replace('/assets/pokemon/art/still/1.png','/assets/pokemon/1.png').replace(' data-pcg-mon-art data-pcg-mon-fallback="/assets/pokemon/1.png?i=2012"',' data-pcg-mon-ready=""');
 const before=[train.writes,breed.writes],loaded=[train.innerHTML,breed.innerHTML];
 for(let i=0;i<4;i++){a.h.advance(1500);a.h.tick();await wait();}
 assert.deepEqual([train.writes,breed.writes],before,'图片加载后的正常心跳不得重建名单预览');
 assert.deepEqual([train.innerHTML,breed.innerHTML],loaded,'已经加载的图片与降级资源仍然保留');
 choose(get('target'),'second');get('level').value='55';get('add').onclick();await wait();
 assert.match(train.innerHTML,/候补 2.*still\/25\.png/);assert.equal(train.writes,before[0]+1);
 assert.equal(breed.writes,before[1],'训练名单更新不影响繁育头像');
});

test('新增亲代勾选即按真实家族空位和待孵蛋预览，加入前不授权也不修改名单',async()=>{
 const memory={},a=page(memory,'42:123|all',true,[{uid:'roselia',id:315,eggSpecies:406,eggFamily:'family406',familyRemaining:3,level:100,shiny:true,breedingEligible:true,location:'pc'}]),get=k=>a.get('pc-nursery-task-'+k);
 a.get('pc-panel').hidden=false;a.get('pc-growth-panel').hidden=false;a.get('pc-growth-nursery-body').hidden=false;
 const advance=async(ms=1600)=>{await wait();a.h.advance(ms);a.h.tick();await wait();};
 await advance();a.projection({eggs:[{uid:'existing',id:406,shinyState:'shiny',familyKey:'family406',exactForm:true,eggIndex:8},{uid:'other',id:407,shinyState:'shiny',familyKey:'family406',exactForm:true,eggIndex:9}]});
 get('manage-parent').onclick();get('pick').onclick();assert.match(get('parent-target').innerHTML,/家族空位 3 只/);
 choose(get('parent-target'),'roselia');
 assert.equal(get('parent-qty').max,'2');assert.match(get('parent-limit').textContent,/2 只.*新增 1 个目标，需产闪蛋 1 颗/);
 assert.equal(get('parent-count').textContent,'0');assert.equal(a.arms.length,0);assert.equal(a.eggCalls.length,0);
 const previewReads=()=>a.reads.filter(x=>x.includes('roselia')).length,count=previewReads();
 await advance(500);assert.equal(previewReads(),count); // unchanged selection doesn't poll at every UI tick
 get('parent-qty').value='1';get('parent-qty').oninput();assert.match(get('parent-limit').textContent,/需产闪蛋 0 颗/);
 a.projection({eggs:[{uid:'unknown',id:406,shinyState:'unknown',familyKey:'family406',exactForm:true,eggIndex:8}]});await advance(2500);
 assert.equal(get('parent-qty').max,'');assert.match(get('parent-limit').textContent,/家族余量待核实/);
 get('parent-add').onclick();await wait();assert.equal(get('parent-count').textContent,'0');assert.match(get('message').textContent,/家族余量.*待核实/);
 a.projection({eggs:[]});await advance(2500);assert.equal(get('parent-qty').max,'3');
 get('parent-qty').value='';get('parent-add').onclick();await wait();assert.equal(memory[queueKey(memory)].feed.breeding.targets[0].quantity,3);assert.equal(a.arms.length,0);
});

test('前台托管等待不重复读取展示快照，首页不循环全库，打开选择器才刷新库存',async()=>{
 const a=page({},'42:123|all'),get=k=>a.get('pc-nursery-task-'+k),nav=a.h.ctx.PCG_NATIVE_NAVIGATION;
 let inventoryReads=0;const read=nav.nurseryInventory;nav.nurseryInventory=(args)=>{if(!args.uids?.length&&!args.ids?.length)inventoryReads++;return read(args);};
 await start(a);a.nativeIdle(false);a.reads.length=0;inventoryReads=0;
 for(let n=0;n<24;n++){a.h.advance(500);a.h.tick();await wait();}
 assert.equal(a.reads.length,24,'健康阻塞状态下每 500ms 只读一次原生状态');assert.equal(inventoryReads,0,'首页不再周期扫描全库');
 const before=inventoryReads;get('manage-train').onclick();get('pick').onclick();
 assert.ok(inventoryReads>before,'确实打开选择器后立即刷新全库');
 assert.equal(a.returns.length,0);assert.equal(a.eggCalls.length,0);
});

test('托管设置的低频细项默认折叠，开启果子时展开，重进保留策略而不是重置偏好',async()=>{
 const a=page({}),get=k=>a.get('pc-nursery-task-'+k);
 await wait();a.h.advance(1500);a.h.tick();await wait();get('config').onclick();
 assert.equal(get('feed-detail').open,false);assert.equal(get('belue-detail').open,false);
 get('feed-enable').checked=true;get('feed-enable').onchange();assert.equal(get('feed-detail').open,true);
 get('feed-berry-oran').checked=true;get('feed-berry-oran').onchange();get('reserve-berry-oran').value='9';get('reserve-berry-oran').onchange();
 get('belue-enable').checked=true;get('belue-enable').onchange();assert.equal(get('belue-detail').open,true);
 get('belue-reserve').value='4';get('belue-reserve').onchange();get('belue-policy').value='each';get('belue-policy').onchange();
 get('close').onclick();get('config').onclick();
 assert.equal(get('feed-detail').open,false);assert.equal(get('belue-detail').open,false);assert.equal(get('feed-enable').checked,true);assert.equal(get('belue-enable').checked,true);
 assert.equal(get('reserve-berry-oran').value,'9');assert.equal(get('belue-reserve').value,'4');assert.equal(get('belue-policy').value,'each');assert.equal(a.arms.length,0);
});

test('自动轮换目标超出可信未来范围时：首页直达目标设置，不偷偷开启训练兼任或普通自由繁育',async()=>{
 const memory={},a=page(memory,'42:123|all',true,[],{autoDitto:true}),get=k=>a.get('pc-nursery-task-'+k);
 a.seatOther();a.seatAuto();await wait();a.h.advance(1600);a.h.tick();await wait();
 get('manage-parent').onclick();get('pick').onclick();choose(get('parent-target'),'parent');get('parent-qty').value='2';get('parent-add').onclick();await wait();
 a.projection({eggs:[],known:true,source:'native-local',eggIndex:10,boostQueued:0,opportunities:[{uid:'parent',eggId:1,shiny:false,withBerry:false,deterministic:true,seated:true,classification:'ordinary',capacity:{known:true,remaining:3,familyKey:'family1'}}],bridges:[]});
 get('back').onclick();await wait();get('auto').onclick();await get('start').onclick();await wait();
 for(let i=0;i<3;i++){a.h.advance(1500);a.h.tick();await wait();}
 const button=get('ordinary-setting');assert.equal(button.hidden,false);assert.match(button.textContent,/未来闪蛋未核实.*管理目标/);
 const key=queueKey(memory);assert.equal(memory[key].feed.breeding.trainingParents,false);assert.equal(memory[key].feed.breeding.targets[0].allowNormal,false);
 button.onclick();assert.match(get('parents').innerHTML,/改目标/);assert.equal(memory[key].feed.breeding.targets[0].allowNormal,false);
});


test('繁育卡无需改目标：实际孵化后再交换出头盖龙，自动重新核实累计量及剩余；缺亲代给原因',async()=>{
 const m={uid:'rampardos',id:409,eggSpecies:408,familyRemaining:2,familyOwned:1,level:100,shiny:true,breedingEligible:true,location:'pc'};
 const memory={},a=page(memory,'42:123|all',true,[m]),get=k=>getParent(a,k);
 const tick=async()=>{await wait();a.h.advance(1500);a.h.tick();await wait();};
 const op=(ids,remaining)=>({uid:m.uid,eggId:408,classification:'ordinary',deterministic:true,capacity:{known:true,owned:ids.length,ownedUids:ids,remaining,familyKey:'family408'}});
 const egg={uid:'egg-408',id:408,shinyState:'shiny',familyKey:'family408',exactForm:true,eggIndex:9};
 a.projection({eggs:[egg],opportunities:[op([m.uid],2)]});await tick();get('manage-parent').onclick();get('pick').onclick();choose(get('parent-target'),m.uid);get('parent-add').onclick();await wait();
 for(let i=0;i<4;i++)await tick();
 assert.match(get('parents').innerHTML,/还需产出 1 颗.*已获 0 · 待孵 1 · 目标 2/);
 a.projection({eggs:[],opportunities:[op([m.uid,egg.uid],1)],watchedUids:[egg.uid],ownedMatchesKnown:true,ownedMatches:[{uid:egg.uid,id:408,shiny:true}]});
 for(let i=0;i<4;i++)await tick();
 assert.match(get('parents').innerHTML,/还需产出 1 颗.*已获 1 · 待孵 0 · 目标 2/);
 a.projection({eggs:[],opportunities:[op([m.uid],2)],watchedUids:[],ownedMatchesKnown:true,ownedMatches:[]});
 for(let i=0;i<3;i++)await tick();
 assert.match(get('parents').innerHTML,/还需产出 2 颗.*已获 0 · 待孵 0 · 目标 2/);
 a.projection({eggs:[],opportunities:[{uid:m.uid,eggId:null,reason:'亲代不在当前背包或培育屋',capacity:{known:false,reason:'亲代不在当前背包或培育屋'}}]});
 await tick();assert.match(get('parents').innerHTML,/亲代不在当前库存/);assert.match(get('parents').innerHTML,/亲代不在当前背包或培育屋/);assert.equal(a.arms.length,0);
});

test('真实内容入口：往返缓存丢弃旧前台凭证，凭持久授权恢复；未决动作不重放',async()=>{
 for(const pending of [false,true]){
  const memory={},a=page(memory);await start(a);
  const k=Object.keys(memory).find(k=>k.startsWith('pcg.nursery.session.v2.')),r=memory[k];
  assert.equal(r.active,true);assert.equal(a.arms.length,1);
  if(pending){const at=a.h.ctx.Date.now();memory[k]={...r,pending:{id:'bf-pending',intent:{scope:'42:123|all',kind:'add',uid:'chosen',observedAt:at,residentUids:[],hatched:0,eggUids:[]},before:{scope:'42:123|all',observedAt:at,residents:[]}}};}
  a.h.lifecycle('pagehide',{persisted:true});await wait();assert.equal(memory[k].active,true);
  a.h.advance(2000);a.h.lifecycle('pageshow',{persisted:true});await wait();
  for(let i=0;i<4;i++){a.h.advance(1500);a.h.tick();await wait();}
  if(pending){assert.equal(memory[k].active,false);assert.equal(memory[k].pending.id,'bf-pending');assert.equal(a.arms.length,1);}
  else {assert.equal(memory[k].active,true);assert.equal(a.arms.length,2);}
 }
});


test('繁育名单实时核对 UID：交换离开的旧亲代不显示旧电脑库存，重新进入选择器立即读新增个体',async()=>{
 const extra=[{uid:'togepi-old',id:175,eggSpecies:175,level:20,shiny:true,breedingEligible:true,location:'pc',rarity:'rare'}];
 const memory={},a=page(memory,'42:123|all',true,extra),get=k=>getParent(a,k);
 const tick=async(ms=1500)=>{await wait();a.h.advance(ms);a.h.tick();await wait();};
 await tick();get('manage-parent').onclick();get('pick').onclick();choose(get('parent-target'),'togepi-old');get('parent-add').onclick();await wait();await tick();
 assert.match(get('parents').innerHTML,/波克比.*电脑/);
 extra.splice(0,1,{uid:'togekiss-new',id:468,eggSpecies:175,level:100,shiny:true,breedingEligible:true,location:'pc',rarity:'rare'});
 a.projection({eggs:[],opportunities:[{uid:'togepi-old',eggId:null,reason:'亲代不在当前背包或培育屋',capacity:{known:false,reason:'亲代不在当前背包或培育屋'}}]});
 await tick(2200);assert.match(get('parents').innerHTML,/亲代不在当前库存/);assert.match(get('parents').innerHTML,/不在当前库存/);assert.doesNotMatch(get('parents').innerHTML,/Lv\.20 · 亲代 · 电脑/);
 get('pick').onclick();assert.match(get('parent-target').innerHTML,/togekiss-new/);assert.doesNotMatch(get('parent-target').innerHTML,/togepi-old/);
});


test('刷新时另一模块持有同账号后台凭证：读取原托管授权不抢锁，后续保持开启',async()=>{
 const memory={},scope='42:123|all',storage={get:async k=>typeof k==='string'?{[k]:structuredClone(memory[k])}:Object.fromEntries(k.map(x=>[x,structuredClone(memory[x])])),set:async v=>Object.assign(memory,structuredClone(v))};
 const runtime=require('./operation-port-fixture.cjs').runtime(storage),client=require('../operation-client.js').create(runtime,{module:'candy'}),a=page(memory,scope,true,[],{runtime});
 await start(a);a.h.lifecycle('pagehide',{persisted:false});await wait();const key=Object.keys(memory).find(k=>k.startsWith('pcg.nursery.session.v2.')),session=memory[key].session;
 const held=await client.hold(scope);assert.equal(held.acquired,true);
 const b=page(memory,scope,true,[],{runtime}),get=k=>b.get('pc-nursery-task-'+k);await wait();b.h.advance(1500);b.h.tick();await wait();
 assert.equal(memory[key].active,true);assert.equal(memory[key].session,session);assert.match(get('start').textContent,/自动托管 · 开/);assert.deepEqual(b.returns,[]);
 await held.release();for(let i=0;i<4;i++){b.h.advance(1500);b.h.tick();await wait();}assert.equal(b.arms.length,1);assert.equal(memory[key].active,true);assert.equal(memory[key].session,session);
});

test('普通刷新名单存储一时读取失败或原生授权临时拒绝：保留旧会话，恢复后自动接管；人工暂停不恢复',async()=>{
 const memory={},scope='42:123|all',a=page(memory,scope);await start(a);a.h.lifecycle('pagehide',{persisted:false});await wait();
 const key=Object.keys(memory).find(k=>k.startsWith('pcg.nursery.session.v2.')),session=memory[key].session;
 const b=page(memory,scope,true,[],{failQueueRead:1,armRejects:1}),get=k=>b.get('pc-nursery-task-'+k);await wait();
 for(let i=0;i<8;i++){b.h.advance(1700);b.h.tick();await wait();assert.equal(memory[key].active,true);assert.equal(memory[key].session,session);}
 assert.equal(b.arms.length,2);assert.match(get('start').textContent,/自动托管 · 开/);assert.match(get('queue').innerHTML,/小火龙.*55/);
 get('start').onclick();await wait();b.h.advance(1500);b.h.tick();await wait();assert.equal(memory[key].active,false);
 const c=page(memory,scope);await wait();c.h.advance(1500);c.h.tick();await wait();assert.equal(c.arms.length,0);
});


test('恢复过程中同账号后台占锁，明确点击暂停立即持久化，刷新后不得自行复活',async()=>{
 const memory={},scope='42:123|all',storage={get:async k=>typeof k==='string'?{[k]:structuredClone(memory[k])}:Object.fromEntries(k.map(x=>[x,structuredClone(memory[x])])),set:async v=>Object.assign(memory,structuredClone(v))};
 const runtime=require('./operation-port-fixture.cjs').runtime(storage),client=require('../operation-client.js').create(runtime,{module:'candy'}),a=page(memory,scope,true,[],{runtime});
 await start(a);a.h.lifecycle('pagehide',{persisted:false});await wait();const lease=await client.hold(scope);assert.equal(lease.acquired,true);
 const b=page(memory,scope,true,[],{runtime,armRejects:5}),get=k=>b.get('pc-nursery-task-'+k);await wait();b.h.advance(1500);b.h.tick();await wait();assert.match(get('start').textContent,/自动托管 · 开/);
 get('start').onclick();await wait();assert.match(get('start').textContent,/自动托管 · 关/);b.h.lifecycle('pagehide',{persisted:false});
 const c=page(memory,scope,true,[],{runtime});await wait();c.h.advance(1500);c.h.tick();await wait();assert.equal(c.arms.length,0);
 await lease.release();for(let i=0;i<4;i++){c.h.advance(1500);c.h.tick();await wait();}assert.equal(c.arms.length,0);assert.match(c.get('pc-nursery-task-start').textContent,/自动托管 · 关/);
});

for(const seated of [false,true])test('新版自动百变怪正确识别'+(seated?'已在辅助位':'电脑可入辅助位')+'，不要求普通训练位权限',async()=>{
 const support={uid:'existing-support',id:132,level:100,shiny:true,ditto:true,location:'nursery',eligible:false,support:true,autoDittoEligible:true},hooks=seated?{supportGroups:[support]}:{modernDitto:true};
 const a=page({},'42:123|all',true,seated?[support]:[],hooks),get=k=>a.get('pc-nursery-task-'+k);
 await wait();a.h.advance(1500);a.h.tick();await wait();a.nativeIdle(false);choose(get('parent-target'),'parent');get('parent-add').onclick();
 const aut=a.get('pc-auto-track');aut.checked=false;aut.onchange({target:aut});await get('start').onclick();await wait();
 assert.equal(a.arms.length,1);assert.deepEqual(a.arms[0].parents,[{uid:seated?'existing-support':'auto-shiny',autoDitto:true},{uid:'parent'}]);
});

test('辅助轮换开关和锁定同页生效，原托管 session 不变，普通刷新/账号隔离',async()=>{
 const memory={},a=page(memory,'42:123|all',true,[],{supportAutoConfig:true});await start(a);const scope='42:123|all';
 const key=Object.keys(memory).find(k=>k.includes('nursery.session.v2')&&!k.endsWith('.manual-pause')),session=memory[key].session;
 const setting=async (owner,next)=>{let result;owner.task.setSupportAuto(scope,next).then(r=>result=r);for(let i=0;i<40&&!result;i++){await wait();owner.h.advance(1000);owner.h.tick();}assert.ok(result?.ok,result?.reason||'配置没有同页应用');};
 a.nativeIdle(false);assert.equal(a.task.strategyContext(scope).supportAuto.enabled,false);
 await setting(a,{enabled:true,locked:['parent']});
 assert.equal(a.task.strategyContext(scope).supportAuto.enabled,true);assert.deepEqual(Array.from(a.task.strategyContext(scope).supportAuto.locked),['parent']);
 assert.equal(a.task.strategyContext(scope).active,true);assert.equal(memory[key].session,session);
 assert.equal(a.arms.at(-1).feed.supportAuto.enabled,true);
 await setting(a,{enabled:true,locked:[]});assert.deepEqual(Array.from(a.task.strategyContext(scope).supportAuto.locked),[]);assert.equal(memory[key].session,session);
 const b=page(memory,scope,false,[],{supportAutoConfig:true});await wait();b.h.advance(1500);b.h.tick();await wait();
 assert.equal(b.task.strategyContext(scope).supportAuto.enabled,true);assert.equal(b.arms.at(-1).feed.supportAuto.enabled,true);
 b.nativeIdle(false);await setting(b,{enabled:false,locked:[]});assert.equal(b.task.strategyContext(scope).supportAuto.enabled,false);assert.equal(b.arms.at(-1).feed.supportAuto?.enabled??false,false);
 const c=page(memory,'43:123|all',false,[],{supportAutoConfig:true});await wait();c.h.advance(1500);c.h.tick();await wait();assert.equal(c.task.strategyContext('43:123|all').supportAuto.enabled,false);assert.equal(c.task.strategyContext(scope),null);
});

test('辅助设置连续关开以最新点击为准，真实账号不匹配时不能写旧号',async()=>{
 const scope='42:123|all',memory={},a=page(memory,scope,true,[],{supportAutoConfig:true});await start(a);a.nativeIdle(false);
 let first,last;a.task.setSupportAuto(scope,{enabled:true,locked:['parent']}).then(r=>first=r);a.task.setSupportAuto(scope,{enabled:false,locked:[]}).then(r=>last=r);
 for(let i=0;i<45&&(!first||!last);i++){await wait();a.h.advance(1000);a.h.tick();}
 assert.ok(last?.ok,last?.reason);assert.equal(a.task.strategyContext(scope).supportAuto.enabled,false);assert.equal(a.arms.at(-1).feed.supportAuto?.enabled??false,false);
 const before=JSON.stringify(memory);a.h.ctx.PCG_NATIVE_NAVIGATION.liveScope=()=> '43:123|all';
 assert.equal((await a.task.setSupportAuto(scope,{enabled:true,locked:[]})).ok,false);assert.equal(JSON.stringify(memory),before);
});

test('同页更改原托管模式与喂果设置不会丢失辅助开关和锁定；普通刷新保持',async()=>{
 const scope='42:123|all',memory={},a=page(memory,scope,true,[],{supportAutoConfig:true});await wait();a.h.advance(1500);a.h.tick();await wait();
 const saved=await a.task.setSupportAuto(scope,{enabled:true,locked:['parent']});assert.ok(saved?.ok,saved?.reason);
 const get=k=>a.get('pc-nursery-task-'+k);get('train').onclick();get('belue-enable').checked=true;get('belue-enable').onchange();await wait();await wait();
 const k=Object.keys(memory).find(k=>k.includes('nursery.queue.v1'));assert.equal(memory[k].mode,'train');assert.equal(memory[k].feed.shinyReserve,0);assert.deepEqual(memory[k].feed.supportAuto,{enabled:true,locked:['parent']});
 const b=page(memory,scope,true,[],{supportAutoConfig:true});await wait();b.h.advance(1500);b.h.tick();await wait();
 assert.equal(b.task.strategyContext(scope).mode,'train');assert.equal(b.task.strategyContext(scope).supportAuto.enabled,true);assert.deepEqual(Array.from(b.task.strategyContext(scope).supportAuto.locked),['parent']);
});

test('长会话连续20轮辅助配置刷新原生授权，不改变主托管会话或产生额外动作',async()=>{
 const scope='42:123|all',memory={},a=page(memory,scope,true,[],{supportAutoConfig:true});await start(a);a.nativeIdle(false);
 const key=Object.keys(memory).find(k=>k.includes('nursery.session.v2')&&!k.endsWith('.manual-pause')),session=memory[key].session;
 for(let i=0;i<20;i++){
  const next={enabled:i%2===0,locked:i%3===0?['parent']:[]};let result;a.task.setSupportAuto(scope,next).then(r=>result=r);
  for(let j=0;j<30&&!result;j++){await wait();a.h.advance(1000);a.h.tick();}
  assert.ok(result?.ok,result?.reason);assert.equal(memory[key].session,session);assert.equal(a.task.strategyContext(scope).active,true);
  assert.equal(a.task.strategyContext(scope).supportAuto.enabled,next.enabled);assert.deepEqual(Array.from(a.task.strategyContext(scope).supportAuto.locked),next.locked);
  a.h.advance(30000);a.h.tick();await wait();
 }
 assert.equal(a.returns.length,0);assert.equal(a.eggCalls.length,0);assert.equal(a.task.strategyContext(scope).supportAuto.enabled,false);
});

test('首屏概览与两处预测在八槽前，名单入口归组；预测仍默认不计算',()=>{
 const a=page({}),html=a.h.ctx.PCG_NURSERY_TASK_UI.markup('<div id="fixture-slots"></div>','<div id="fixture-support"></div>');
 const order=['pc-nursery-task-overview','pc-nursery-task-support-open','pc-nursery-task-future','fixture-slots','pc-nursery-task-manage-parent','pc-nursery-task-manage-train','pc-nursery-task-options'];
 for(let i=1;i<order.length;i++)assert.ok(html.indexOf('id="'+order[i-1]+'"')<html.indexOf('id="'+order[i]+'"'),order[i]);
 for(const id of order)assert.equal(html.split('id="'+id+'"').length,2);
 assert.match(html,/<details id="pc-nursery-task-future" class="pc-nursery-future">/);
 assert.match(html,/<section id="pc-nursery-task-support" hidden>/);
 const css=require('node:fs').readFileSync(require('node:path').join(__dirname,'../nursery.css'),'utf8');
 assert.match(css,/\.pc-nursery-quick,.*?\.pc-nursery-list-links\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(min\(100%,174px\),1fr\)\)/);
});

test('蛋闪愿望从实际培育页面读取，优先可产出蛋种、不选满家族、不自动扩展名单',async()=>{
 const mem={},a=page(mem,'42:123|all',true,[{uid:'full',location:'pc',id:6,eggSpecies:4,level:20,familyState:'full',eligible:true,breedingEligible:true},{uid:'other-face',location:'pc',id:26,eggSpecies:25,level:20,eligible:true,breedingEligible:true}]);
 const get=k=>a.get('pc-nursery-task-'+k),items=[{mode:'mon',id:25,name:'皮卡丘'},{mode:'fam',id:4,name:'小火龙'}];
 let owner='42:123|all',changes=0;
 a.h.ctx.PCG_WISHLIST={scope:()=>owner,get:()=>({ready:true,items}),familyRoot:(_,id)=>id,priority:(list,id,fam)=>{const n=list.findIndex(w=>w.mode==='mon'?id===w.id:fam===w.id);return n<0?Infinity:n;},move:()=>{changes++;return true},remove:()=>{changes++;return true},add:()=>{changes++;return true}};
 await wait();a.h.advance(1500);a.h.tick();
 get('wishes').open=true;get('wishes').ontoggle();assert.match(get('wish-rows').innerHTML,/皮卡丘/);
 const before=JSON.stringify(mem);get('wish-browse').onclick();
 assert.match(get('parent-target').innerHTML,/second/);assert.match(get('parent-target').innerHTML,/other-face/);assert.match(get('parent-target').innerHTML,/chosen/);
 assert.doesNotMatch(get('parent-target').innerHTML,/value="(?:parent|full)"/);
 assert.ok(get('parent-target').innerHTML.indexOf('value="second"')<get('parent-target').innerHTML.indexOf('value="chosen"'));
 assert.deepEqual(a.arms,[]);assert.equal(JSON.stringify(mem),before);
 get('cancel').onclick();get('back').onclick();get('wishes').open=true;get('wishes').ontoggle();
 owner='43:123|all';get('wish-rows').onclick({target:{closest:()=>({dataset:{op:'remove',mode:'mon',id:'25'}})}});await wait();assert.equal(changes,0);
});

test('蛋闪愿望整理仅调整已选择实际亲代顺序，不添加新亲代及重排非定向成员',()=>{
 const w=require('../nursery-wishlist-ui.js'),parents=[{uid:'ditto'},{uid:'a'},{uid:'untouched'},{uid:'b'}],targets=[{id:4,parents:['a']},{id:25,parents:['b']}];
 assert.deepEqual(w.reorder(parents,targets,id=>id===25?0:id===4?1:Infinity).map(x=>x.uid),['ditto','b','untouched','a']);
 assert.deepEqual(w.reorder(parents,targets,()=>Infinity),parents);
 assert.deepEqual(w.rankRows([{uid:'evolved',id:6,eggSpecies:4},{uid:'base',id:25,eggSpecies:25},{uid:'ditto',ditto:true}], 'wish-only',id=>id===25?0:Infinity).map(x=>x.uid),['base','ditto']);
});

test('只有玩家点击整理才写入既有定向优先级；未来蛋闪只标注实际确定的匹配机会',async()=>{
 const mem={},a=page(mem),get=k=>a.get('pc-nursery-task-'+k),w=[{mode:'mon',id:25,name:'皮卡丘'}],scope='42:123|all';
 a.h.ctx.PCG_WISHLIST={scope:()=>scope,get:()=>({ready:true,items:w}),familyRoot:()=>null,priority:(list,id)=>list.some(x=>x.id===id)?0:Infinity};
 await wait();a.h.advance(1500);a.h.tick();await wait();
 for(const u of ['parent','second']){choose(get('parent-target'),u);get('parent-add').onclick();await wait();}
 const key=queueKey(mem);assert.deepEqual(mem[key].feed.breeding.targets.map(t=>t.id),[1,25]);const original=JSON.stringify(mem);
 a.h.ctx.PCG_NATIVE_NAVIGATION.nurseryFuture=()=>({scope,eggIndex:10,boostQueued:0,horizon:12,known:true,conditional:true,rows:Array.from({length:12},(_,offset)=>({offset,eggIndex:10+offset,boostQueued:0,opportunities:[{uid:'second',eggId:25,deterministic:true,classification:'natural'},{uid:'parent',eggId:1,deterministic:true,classification:'natural'}]}))});
 a.get('pc-panel').hidden=false;get('future').open=true;get('future').ontoggle();a.h.advance(1500);a.h.tick();await wait();
 assert.match(get('future-list').innerHTML,/皮卡丘 · 自然闪 · 愿望/);assert.doesNotMatch(get('future-list').innerHTML,/妙蛙种子 · 自然闪 · 愿望/);
 assert.equal(JSON.stringify(mem),original);get('wishes').open=true;get('wishes').ontoggle();get('wish-sort').onclick();await wait();
 assert.deepEqual(mem[key].feed.breeding.targets.map(t=>t.id),[25,1]);assert.deepEqual(mem[key].feed.breeding.targets.map(({id,quantity,parents})=>[id,quantity,parents]),[[25,3,['second']],[1,3,['parent']]]);
 assert.equal(a.arms.length,0);assert.deepEqual(a.eggCalls,[]);
});

test('图鉴愿望完成时保留登记状态但不再推荐；手动收藏愿望仍可筛选，状态更新不需要刷新',async()=>{
 const a=page({}),get=k=>a.get('pc-nursery-task-'+k),scope='42:123|all',rows=[{mode:'mon',id:25,name:'皮卡丘',origin:'dex'},{mode:'fam',id:4,name:'小火龙家族',origin:'dex'},{mode:'mon',id:1,name:'妙蛙种子'}];
 let statuses={25:'pending',4:'unknown',1:'complete'},snapshot={};
 a.h.ctx.PCG_SAVE.read=()=>snapshot;
 a.h.ctx.PCG_WISHLIST={scope:()=>scope,get:()=>({ready:true,items:rows}),completion:(_,w)=>statuses[w.id],familyRoot:(_,id)=>id,priority:(items,id,fam)=>{const n=items.findIndex(x=>x.mode==='fam'?x.id===fam:x.id===id);return n<0?Infinity:n;},remove:async()=>({ok:false,reason:'测试拒绝'})};
 await wait();a.h.advance(1500);a.h.tick();await wait();
 get('wishes').open=true;get('wishes').ontoggle();assert.match(get('wish-rows').innerHTML,/妙蛙种子[\s\S]*?图鉴已登记 · 仍可补收藏/);
 assert.match(get('wish-rows').innerHTML,/小火龙家族[\s\S]*?图鉴待核实/);
 get('wish-browse').onclick();assert.match(get('parent-target').innerHTML,/value="second"/);assert.match(get('parent-target').innerHTML,/value="parent"/);assert.doesNotMatch(get('parent-target').innerHTML,/value="chosen"/);
 // 新存档快照仅图鉴变化，清单原条目不变，仍在同一页面即可更新筛选与标签。
 statuses={25:'complete',4:'complete',1:'complete'};snapshot={};a.h.advance(1500);a.h.tick();await wait();
 assert.doesNotMatch(get('parent-target').innerHTML,/value="second"/);assert.match(get('parent-target').innerHTML,/value="parent"/);
 get('cancel').onclick();get('back').onclick();get('wishes').open=true;get('wishes').ontoggle();assert.match(get('wish-rows').innerHTML,/小火龙家族[\s\S]*?家族已完成/);
 get('wish-rows').onclick({target:{closest:()=>({dataset:{op:'remove',mode:'mon',id:'25'}})}});await wait();assert.equal(get('wish-msg').textContent,'测试拒绝');assert.deepEqual(a.arms,[]);
});

test('未来蛋闪短时布局抖动、跨账号/错果队列/异常实际蛋序拒绝并自动重查，折叠不查询',async()=>{
 const a=page({}),get=k=>a.get('pc-nursery-task-'+k),scope='42:123|all';let calls=0,fault='',layout='A',boost=1;await wait();a.h.advance(1500);a.h.tick();await wait();a.seatOther();
 a.h.ctx.PCG_NATIVE_NAVIGATION.nurseryFuture=()=>{calls++;return {scope:fault==='scope'?'40:123|all':scope,eggIndex:10,layoutKey:fault==='layout'?'wrong':layout,boostQueued:fault==='boost'?undefined:boost,horizon:12,conditional:true,known:fault!=='unknown',reason:'原生暂不可用',rows:fault==='empty'?[]:Array.from({length:fault==='oversized'?13:12},(_,offset)=>({offset:fault==='duplicate'&&offset===1?0:offset,eggIndex:10+offset+(fault==='egg'?1:0),boostQueued:fault==='queue'?99:Math.max(0,boost-offset),opportunities:[{uid:fault==='parent'?'foreign':'parent',eggId:1,deterministic:true,classification:'natural'}]}))};};
 const step=async(ms,key)=>{layout=key;a.projection({known:true,eggs:[],eggIndex:10,modernForecast:true,modernKey:key,boostQueued:boost});a.h.advance(ms);a.h.tick();await wait();};
 await step(1500,'A');a.get('pc-panel').hidden=false;get('future').open=true;get('future').ontoggle();assert.equal(calls,1);assert.match(get('future-list').innerHTML,/自然闪/);
 await step(500,'B');assert.match(get('future-list').textContent,/等待更新预测/);await step(500,'A');assert.equal(calls,2,'回到原键必须恢复列表');
 for(const bad of ['unknown','scope','layout','boost','empty','oversized','duplicate','egg','queue','parent']){fault=bad;const key='fault-'+bad,prior=calls;await step(1200,key);assert.equal(calls,prior+1,bad);assert.match(get('future-list').textContent,/待核实|暂不可用/,bad);fault='';await step(1200,key);assert.equal(calls,prior+2,bad+' 必须重查');assert.equal((get('future-list').innerHTML.match(/pc-nursery-future-row/g)||[]).length,12,bad);}
 const prior=calls;await step(1200,null);assert.equal(calls,prior,'无辅助布局不查询');boost=null;await step(1200,'C');assert.equal(calls,prior,'无果队列不查询');boost=0;await step(1200,'C');assert.equal(calls,prior+1);assert.match(get('future-list').innerHTML,/自然闪/);await step(1500,'C');assert.equal(calls,prior+1,'同一现场不重复预测');
 get('future').open=false;get('future').ontoggle();await step(1500,'D');assert.equal(calls,prior+1);assert.deepEqual(a.eggCalls,[]);assert.equal(a.arms.length,0);
});
