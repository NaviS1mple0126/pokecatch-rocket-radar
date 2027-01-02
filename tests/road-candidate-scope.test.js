const test = require('node:test');
const assert = require('node:assert/strict');
const { legacyBoot:boot } = require('./hud-selection-fixture.cjs');
const { load, save } = require('./helpers.cjs');
const allLit = h => Object.fromEntries(Object.keys(h.ctx.PC_DATA).map(id => [id, { shiny: true }]));
const scope = (h, value) => { const el = h.elements.get('pc-road-scope'); el.value = value; el.onchange({target:el}); h.tick(); };
const rows = h => h.elements.get('pc-list').rows;
test('三档范围兼容旧布尔值，已登记无收益只在全部闪光显示', () => {
  const ui = load().PCG_HUD_UI;
  const cases = [
    [{registered:false,gain:1},1,[true,true,true]],
    [{registered:false,gain:1},0,[false,true,true]],
    [{registered:true,gain:1},1,[true,true,true]],
    [{registered:true,gain:1},0,[false,true,true]],
    [{registered:true,gain:0},0,[false,false,true]]
  ];
  for (const [collection, shinyBonusGain, expected] of cases) {
    const row = {collection,shinyBonusGain};
    assert.deepEqual(['bonus','missing','all'].map(s=>ui.displayDexPass(row,s)),expected);
    assert.equal(ui.displayDexPass(row,false),expected[0]);
    assert.equal(ui.displayDexPass(row,true),expected[1]);
  }
  assert.equal(ui.normalizeScope('unknown'),'bonus');
});
test('全图鉴时第三档自动选重复、手选跨点仍校验并可自动进图、切回保留手选', async () => {
  const h = boot({empty:true});
  h.setSave({...h.snapshot(),dex:allLit(h)});h.ready();h.tick();
  assert.deepEqual(h.selected(),[]);
  scope(h,'missing');assert.deepEqual(h.selected(),[]);
  scope(h,'all');assert.ok(h.selected().length===1);
  assert.ok(rows(h).some(r=>r.dataset.id==='25'));
  assert.match(h.elements.get('pc-list').innerHTML,/已登记 · 可重复追踪/);
  const search=h.elements.get('pc-road-browse-search');search.value='皮卡丘';search.oninput({target:search});
  h.elements.get('pc-road-browse-find').onclick();h.tick();
  assert.match(h.elements.get('pc-road-browse-status').textContent,/已找到符合当前筛选的精灵/);
  rows(h).find(r=>r.dataset.id==='25').onclick();h.tick();
  assert.deepEqual(h.selected(),['25']);
  scope(h,'bonus');assert.deepEqual(h.selected(),['25']);
  assert.equal(h.elements.get('pc-outside-filter-target').hidden,false);
  scope(h,'all');assert.deepEqual(h.selected(),['25']);
  h.setSave({...h.snapshot(),wildN:198});h.tick();await new Promise(resolve=>setImmediate(resolve));h.tick();
  assert.deepEqual(h.actions,[0]);
});
test('三档均可独立叠加稀有度和名称，全部闪光不会放行脱球或无安全路线', () => {
  const h=boot({empty:true}),ctx=h.ctx;
  ctx.PCG_ROUTING.build=(_s,base,K)=>[1,10,25].map((id,i)=>{
    const routes=(i===2?[K-1]:[K-3,K-2]).map(entryK=>({id,probability:1,chId:0,j:K-entryK,entryK}));
    return {...routes[0],name:ctx.PC_DATA[id].n,rate:255,routes};
  });
  ctx.PCG_CAPTURE_OUTCOME.evaluate=(_s,row)=>({state:row.id===10?'flee':'catch',label:row.id===10?'预计会脱球':'预计投球通过',weight:row.id===10?0:1});
  // Explicitly make 25's route unavailable even when the native precise-route logic accepts a single point.
  const original=ctx.PCG_ROUTING.selectRoute;
  ctx.PCG_ROUTING.selectRoute=(r,...args)=>r.id===25?null:original(r,...args);
  h.setSave({...h.snapshot(),dex:allLit(h)});h.ready();h.tick();
  scope(h,'all');
  assert.deepEqual(h.selected(),['1']);
  assert.ok(rows(h).every(r=>r.dataset.id!=='10'));
  assert.equal(rows(h).find(r=>r.dataset.id==='25').disabled,true);
  h.elements.get('pc-show-all').onchange({target:{checked:true}});h.tick();
  assert.equal(rows(h).find(r=>r.dataset.id==='10').disabled,true);
  const rare=h.elements.get('pc-road-rarity');rare.value=ctx.PCG_HUD_UI.rarity(1);rare.onchange({target:rare});h.tick();
  const expected=ctx.PCG_HUD_UI.rarity(1);
  assert.ok(rows(h).every(r=>ctx.PCG_HUD_UI.rarity(Number(r.dataset.id))===expected));
  assert.deepEqual(h.actions,[]);
});
test('原特殊形态开关迁移为全部未登记，第三档刷新恢复且账号隔离', async()=>{
  const data={},storage={get:async()=>data,set:async changes=>Object.assign(data,changes)};
  const first=boot({storage});await new Promise(resolve=>setImmediate(resolve));
  const key='pcg.roadPreferences.v1.'+first.ctx.PCG_BERRIES.scope(first.snapshot());
  data[key]={filterDex:true,includeNonBonusForms:true};
  const h=boot({storage});await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.elements.get('pc-road-scope').value,'missing');
  scope(h,'all');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(data[key].candidateScope,'all');
  const refreshed=boot({storage});await new Promise(resolve=>setImmediate(resolve));
  assert.equal(refreshed.elements.get('pc-road-scope').value,'all');
  refreshed.setSave({...refreshed.snapshot(),trainer:{id:888,since:1}});refreshed.tick();
  assert.equal(refreshed.elements.get('pc-road-scope').value,'bonus');
});

test('自动补图鉴无图鉴候选时兜底选必出、预测投球通过且不依赖用果的路闪，仍保留候选筛选',async ()=>{
 const h=boot({empty:true}),c=h.ctx;
 const capture=row=>({state:row.id===10?'flee':'catch',withoutBerry:row.id!==25,dependency:row.id===25,weight:1});
 c.PCG_CAPTURE_OUTCOME.evaluate=(_s,row)=>capture(row);
 const s=h.snapshot();h.setSave({...s,dex:allLit(h),adv:{...s.adv,capture:{on:true,shiny:true}}});h.ready();h.tick();await new Promise(setImmediate);const f=h.elements.get('pc-road-wish-fallback');f.value='any';f.onchange({target:f});h.tick();
 assert.deepEqual(h.selected(),['1']);assert.equal(h.elements.get('pc-road-scope').value,'bonus');
 assert.equal(h.elements.get('pc-outside-filter-target').hidden,false);
 assert.match(h.elements.get('pc-track').innerHTML,/暂无补图鉴候选/);
 h.tick();assert.deepEqual(h.selected(),['1'],'不应每次刷新丢弃兜底目标');
 assert.deepEqual(h.actions,[]);
 h.elements.get('pc-road-task-stop').onclick();h.tick();assert.equal(h.elements.get('pc-auto-track').checked,false);
 assert.deepEqual(h.selected(),[]);assert.deepEqual(h.actions,[]);
});
test('兜底不选随机形态、果效依赖、脱球、无安全路线或不匹配显式名称／稀有度',()=>{
 const c=load(),s=save();s.adv.capture={on:true,shiny:true};
 const C=c.PCG_ROAD_DISPLAY_PLAN,K=200,base=100;
 function row(id,probability=1,entryK=198){return {id,name:c.PC_DATA[id].n,rate:255,probability,chId:0,j:K-entryK,entryK,collection:{held:1}};}
 c.PCG_CAPTURE_OUTCOME.evaluate=(_s,r)=>({state:r.id===10?'flee':'catch',withoutBerry:r.id!==25,dependency:r.id===25,weight:1});
 const odds=c.PCG_ACTUAL_ODDS.create(s),a=[row(1,.5),row(10),row(25),row(4,1,99)];
 assert.equal(C.fallbackRow(a,base,K,s,odds),null);
 const good=row(1);assert.equal(C.fallbackRow([...a,good],base,K,s,odds).id,1);
 assert.equal(C.fallbackRow([good],base,K,s,odds,{name:'绝不匹配'}),null);
 assert.equal(C.fallbackRow([good],base,K,s,odds,{tier:'unknown'}),null);
 s.adv.capture.shiny=false;assert.equal(C.fallbackRow([good],base,K,s,odds),null);
});

test('规划扫描先补图鉴，若没有则选最近有必出可捕获路线的闪点，保留已锁定目标',()=>{
 const c=load(),s=save();s.adv.capture={on:true,shiny:true};
 const base=100,scan={merged:[{gap:20,tier:0},{gap:30,tier:0},{gap:40,tier:0}]};
 const odds={next:({merged})=>merged[0],eligible:()=>true};
 c.PCG_CAPTURE_OUTCOME.evaluate=(_s,row,K)=>({state:K===120&&row.id!==10?'flee':'catch',withoutBerry:true,dependency:false});
 let missing=25;
 const inventoryFor=()=>({inspect:id=>({registered:id!==missing,held:0,gain:Number(id===missing)}),bonusGain:id=>Number(id===missing),roadFamily:()=>({owned:0,remaining:1})});
 function row(id,K){return {id,name:c.PC_DATA[id].n,rate:255,probability:1,chId:0,j:2,entryK:K-2};}
 const routingFor=h=>({species:[row(h.gap===20?1:h.gap===30?4:25,base+h.gap)]});
 const args={save:s,base,scan,odds,includeNonBonusForms:'bonus',allowFallback:true,routingFor,inventoryFor};
 assert.equal(c.PCG_ROAD_DISPLAY_PLAN.planNext(args).next.gap,40,'优先后续可补图鉴目标');
 missing=999;
 assert.equal(c.PCG_ROAD_DISPLAY_PLAN.planNext(args).next.gap,30,'跳过首个不能捕获的点');
 assert.equal(c.PCG_ROAD_DISPLAY_PLAN.planNext({...args,allowFallback:false}).next.gap,20);
 assert.equal(c.PCG_ROAD_DISPLAY_PLAN.planNext({...args,track:{id:25,K:140,manual:true,fixedTarget:true}}).next.gap,40);
});

test('兜底实际入图后须等结算再选下一闪点，错误个体或没有原生入包证据则停止',async()=>{
 for(const settled of [true,false]){
  const h=boot({empty:true}),c=h.ctx;
  c.PCG_CAPTURE_OUTCOME.evaluate=(_s,row)=>({state:row.id===1?'catch':'flee',withoutBerry:true,dependency:false,weight:1});
  const s=h.snapshot();h.setSave({...s,dex:allLit(h),adv:{...s.adv,capture:{on:true,shiny:true}}});h.ready();h.tick();await new Promise(setImmediate);const f=h.elements.get('pc-road-wish-fallback');f.value='any';f.onchange({target:f});h.tick();
  assert.deepEqual(h.selected(),['1']);
  h.setSave({...h.snapshot(),wildN:197});h.tick();await new Promise(setImmediate);h.tick();
  assert.deepEqual(h.actions,[0]);assert.match(h.elements.get('pc-track').innerHTML,/已进图|已确认重新开始/);
  h.setSave({...h.snapshot(),wildN:201,mons:settled?[{id:1,uid:'repeat-verified',shiny:true,wk:200}]:[]});h.tick();
  if(settled){assert.equal(h.elements.get('pc-auto-track').checked,true);await new Promise(setImmediate);h.tick();assert.deepEqual(h.selected(),['1']);assert.match(h.elements.get('pc-track').innerHTML,/400/);assert.deepEqual(h.actions,[0,s.adv.chapter]);}
  else{assert.equal(h.elements.get('pc-auto-track').checked,false);assert.match(h.elements.get('pc-capture-last').textContent,/待确认/);assert.deepEqual(h.actions,[0]);}
 }
});

test('自动路闪按家族而非精确物种库存排序，满家族不得进入自动候选，手动列表不受影响',()=>{
 const c=load(),s=save({mons:[]}),base=100,K=200,UI=c.PCG_HUD_UI,P=c.PCG_ROAD_DISPLAY_PLAN;
 const row=id=>({id,name:c.PC_DATA[id].n,rate:255,probability:1,chId:0,j:2,entryK:K-2,collection:{registered:true,gain:0},captureOutcome:{state:'catch',withoutBerry:true,dependency:false}});
 // 家族1已有其他进化形态，家族10已满，家族25未持有。图鉴均已登记。
 s.adv.roadFamily={roots:{1:1,2:1,10:10,25:25},byRegion:{kanto:'all'},groups:{all:{1:{owned:1,remaining:3},10:{owned:4,remaining:0}}}};
 s.adv.capture={on:true,shiny:true};c.PCG_CAPTURE_OUTCOME.evaluate=()=>({state:'catch',withoutBerry:true,dependency:false});
 const inv=c.PCG_SHINY_INVENTORY.create(s),rows=[row(1),row(10),row(25)];
 assert.deepEqual(Array.from(P.autoRows(rows,base,inv),r=>r.id),[25,1]);
 assert.equal(P.fallbackRow(rows,base,K,s,c.PCG_ACTUAL_ODDS.create(s)).id,25);
 assert.equal(P.recommendedRow(rows,base,'all',{},inv).id,25);
 assert.deepEqual(Array.from(UI.displayDexCandidates(rows,'all'),r=>r.id),[1,10,25]);
 assert.equal(c.PCG_SHINY_INVENTORY.autoAllowed(row(10),s),false);
 assert.equal(c.PCG_SHINY_INVENTORY.autoAllowed({...row(10),fixedTarget:true},s),true);
 s.adv.roadFamily.groups.all[25]={owned:2,remaining:0};
 assert.equal(P.fallbackRow([row(10),row(25)],base,K,s,c.PCG_ACTUAL_ODDS.create(s)),null);
});
test('实际今日路闪候选入口：跳过满家族，另一形态已持有时优先全新家族',async ()=>{
 const h=boot({empty:true}),c=h.ctx,s=h.snapshot();
 c.PCG_CAPTURE_OUTCOME.evaluate=()=>({state:'catch',withoutBerry:true,dependency:false,weight:1});
 const fam={roots:{1:1,10:10,25:25},byRegion:{kanto:'all'},groups:{all:{1:{owned:4,remaining:0},10:{owned:1,remaining:2}}}};
 h.setSave({...s,dex:allLit(h),adv:{...s.adv,capture:{on:true,shiny:true},roadFamily:fam}});h.ready();h.tick();await new Promise(setImmediate);const f=h.elements.get('pc-road-wish-fallback');f.value='any';f.onchange({target:f});h.tick();
 assert.deepEqual(h.selected(),['25']);assert.deepEqual(h.actions,[]);
 h.setSave({...h.snapshot(),adv:{...h.snapshot().adv,roadFamily:{...fam,groups:{all:{...fam.groups.all,25:{owned:3,remaining:0}}}}}});h.tick();
 assert.deepEqual(h.selected(),['10'],'库存改变后重新计算自动目标，不能继续选择满家族');
});

test('旧自动树果方案在家族已满后不再授权消费，原来手动指定的路线仍可查看',()=>{
 const c=load(),s=save({mons:[],items:{'enigma-berry':1}}),base=s.wildN,K=200;
 s.adv={...s.adv,chapter:0,capture:{on:true,shiny:true},roadFamily:{roots:{1:1},byRegion:{kanto:'all'},groups:{all:{1:{owned:4,remaining:0}}}}};
 const scope=c.PCG_BERRIES.scope(s),track={id:1,K,tier:0,scope,chId:0,entries:[198],entryK:198,lastBase:base,origin:c.PCG_TRACKING_CONTROLLER.anchor(s,base)};
 const out=c.PCG_TARGET_BERRIES.opportunityPlan({base,scope,track,keys:['enigma-berry']},s,{includeNonBonusForms:'all'});
 assert.equal(out.ready,false);assert.match(out.reason,/家族已满/);assert.equal(s.items['enigma-berry'],1);
});

test('自动补图鉴已明确开启时，全列表只读浏览不能关闭后台安全兜底；手动停止仍生效',async()=>{
 const h=boot({empty:true}),get=id=>h.elements.get('pc-'+id),c=h.ctx;
 c.PCG_CAPTURE_OUTCOME.evaluate=(_s,row)=>({state:row.id===1?'catch':'flee',withoutBerry:true,dependency:false,weight:1});
 const s=h.snapshot();h.setSave({...s,dex:allLit(h),adv:{...s.adv,capture:{on:true,shiny:true}}});h.ready();h.tick();await new Promise(setImmediate);const f=h.elements.get('pc-road-wish-fallback');f.value='any';f.onchange({target:f});h.tick();
 assert.deepEqual(h.selected(),['1']);
 h.setSave({...h.snapshot(),wildN:197});h.tick();await new Promise(setImmediate);h.tick();
 assert.deepEqual(h.actions,[0]);
 get('road-browse-all').onclick();h.tick();
 h.setSave({...h.snapshot(),wildN:201,mons:[{id:1,uid:'view-verified',shiny:true,wk:200}]});h.tick();await new Promise(setImmediate);h.tick();
 assert.equal(get('auto-track').checked,true);assert.deepEqual(h.selected(),['1']);assert.match(get('track').innerHTML,/400/);
 get('road-task-stop').onclick();h.tick();assert.equal(get('auto-track').checked,false);
});
