const test = require('node:test');
const assert = require('node:assert/strict');
const { legacyBoot:boot } = require('./hud-selection-fixture.cjs');
const { load } = require('./helpers.cjs');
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
