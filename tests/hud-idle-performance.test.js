const test=require('node:test'),assert=require('node:assert/strict');
const {legacyBoot:boot}=require('./hud-selection-fixture.cjs');
const {nurseryHarness}=require('./native-navigation-harness.cjs');
const turn=()=>new Promise(setImmediate);
test('面板收起且无路闪目标：75ms只保留必要任务，不跨原生桥重复读；定时刷新不构建隐藏候选或诊断',async()=>{
  let reads=0,diagnostics=0,renders=0,natureScope=0;
  const h=boot({empty:true,clock:true,setup(ctx,els,doc){
    doc.hidden=false;ctx.PCG_NATIVE_NAVIGATION.read=()=>{reads++;return ctx.PCG_SAVE.read();};
    ctx.PCG_NATIVE_NAVIGATION.liveScope=()=>{natureScope++;return '';};
    for(const [mod,key,increment] of [[ctx.PCG_ROAD_DIAGNOSTIC,'update',()=>diagnostics++],[ctx.PCG_HUD_UI,'renderCandidateGroups',()=>renders++]]){
      const orig=mod[key];mod[key]=(...args)=>{increment();return orig(...args);};
    }
  }});
  await turn();reads=diagnostics=renders=natureScope=0;
  for(let i=1;i<=40;i++){h.advance(75);h.pulse();}
  assert.equal(reads,0,'空闲心跳不得读取路闪');
  for(let i=0;i<3;i++){h.advance(1000);h.periodic();}
  assert.equal(diagnostics,0);assert.equal(renders,0);assert.equal(natureScope,0);
  h.elements.get('pc-panel').hidden=false;h.elements.get('pc-tab-road').onclick();
  assert.ok(renders>0,'打开路闪立即绘制最新候选');
});
test('面板收起时实时时钟仍按原75ms复核进图，隐藏绘制不会取代抓闪精度',async()=>{
  const h=boot({empty:true,clock:true});
  h.setSave({...h.snapshot(),wildN:180,adv:{chapter:0,unlocked:3,node:1,runs:5,nodes:[{},{},{},{},{}],loops:[0,1]}});
  h.ready();h.periodic();h.setSave({...h.snapshot(),wildN:190,adv:{...h.snapshot().adv,chapter:1,node:3,runs:6}});
  h.advance(1000);h.periodic();
  h.setSave({...h.snapshot(),wildN:196});h.advance(75);h.pulse();await turn();
  h.setSave({...h.snapshot(),wildN:197});h.advance(75);h.pulse();await turn();h.pulse();
  assert.deepEqual(h.actions,[0]);
});
test('隐藏培育屋空闲只读取账号，不再每秒遍历1200只库存；账号变化立即恢复完整同步',async()=>{
  const native=nurseryHarness(),storage={get:async()=>({}),set:async()=>{},remove:async()=>{}};
  const original=native.get();native.set({...original,mons:[...original.mons,...Array.from({length:1200},(_,i)=>({uid:'large-'+i,id:25,level:100,shiny:false}))]});
  let full=0,scope=0;
  const h=boot({empty:true,clock:true,storage,setup(ctx,els,doc){
    doc.hidden=false;ctx.PCG_NATIVE_NAVIGATION.read=()=>ctx.PCG_SAVE.read();
    ctx.PCG_NATIVE_NAVIGATION.nurseryCycle=(...a)=>{full++;return native.bridge.nurseryCycle(...a);};
    ctx.PCG_NATIVE_NAVIGATION.liveScope=()=>{scope++;return native.bridge.liveScope();};
  }});
  for(let i=0;i<4;i++){await turn();h.advance(1000);native.advance(1000);h.periodic();}
  assert.ok(full>0,'首次仍读取并恢复持久授权');
  full=scope=0;
  for(let i=0;i<5;i++){h.advance(1000);native.advance(1000);h.periodic();}
  assert.equal(full,0);assert.ok(scope>=5);
  native.set({...native.get(),trainer:{...native.get().trainer,id:999}});
  h.advance(1000);native.advance(1000);h.periodic();
  assert.ok(full>0,'新账号必须重新核对完整状态');
});

test('追踪日志同一秒同一原生快照只做一次预计投球计算，实时战斗及时间变化立即再核实',()=>{
 const {load,save}=require('./helpers.cjs');const ctx=load();let now=1700000000000,calls=0;
 const journal=ctx.PCG_ROAD_JOURNAL.create({clock:()=>now});
 const original=ctx.PCG_CAPTURE_OUTCOME.evaluate;ctx.PCG_CAPTURE_OUTCOME.evaluate=(...a)=>{calls++;return original(...a);};
 const s=save(),track={id:25,K:200,chId:0,rate:190,scope:ctx.PCG_BERRIES.scope(s)};
 for(let i=0;i<13;i++){journal.observe(track,s);now+=75;}
 assert.equal(calls,1);
 const battle={...s,adv:{...s.adv,battle:{wk:200,rate:15,enemies:[{id:25,wk:200,shiny:true}]}}};
 journal.observe(track,battle);assert.equal(calls,2);
 now+=1000;journal.observe(track,battle);assert.equal(calls,3);
 assert.ok(journal.list().some(r=>r.type==='encounter'));
});

test('果子管理从真实养成子页入口打开立即重绘库存，不依赖周期计时或触发消费',async()=>{
 const h=boot({empty:true,clock:true});const els=h.elements,list=els.get('pc-berry-list');
 list.closest=s=>s==='[hidden]'&&(els.get('pc-panel').hidden||els.get('pc-growth-panel').hidden||els.get('pc-berry-panel').hidden)?{}:null;
 els.get('pc-panel').hidden=false;
 h.setSave({...h.snapshot(),items:{'golden-razz-berry':8}});h.advance(1000);h.periodic();
 const before=list.writes;h.setSave({...h.snapshot(),items:{'golden-razz-berry':7}});
 els.get('pc-tab-growth').onclick();assert.equal(list.writes,before);
 els.get('pc-growth-berry').onclick();assert.ok(list.writes>before);assert.match(list.innerHTML,/×7/);assert.deepEqual(h.actions,[]);
});

test('切入路闪与连续筛选立即绘制，不额外推进培育托管或自动进图',async()=>{
 let ticks=0;
 const h=boot({empty:true,clock:true,setup(c,els,doc){
  doc.hidden=false;const bind=c.PCG_NURSERY_TASK_UI.bind;
  c.PCG_NURSERY_TASK_UI.bind=(...args)=>{const result=bind(...args),original=result.tick;
    result.tick=(...rest)=>{ticks++;return original(...rest);};return result;};
 }});
 await turn();h.elements.get('pc-panel').hidden=false;
 const before=ticks,actions=h.actions.length,save=JSON.stringify(h.snapshot());
 h.elements.get('pc-tab-road').onclick();const field=h.elements.get('pc-road-browse-search');
 for(const q of ['皮','25',''])field.oninput({target:{value:q}});
 assert.equal(ticks,before);assert.equal(h.actions.length,actions);assert.equal(JSON.stringify(h.snapshot()),save);
});
