const test=require('node:test'),assert=require('node:assert/strict');
const {boot}=require('./hud-selection-fixture.cjs');
const turn=()=>new Promise(setImmediate);

test('指定目标追踪时修改补图鉴范围和排序、显示偏好，不换目标；手停后切页仍不启动或用果',async()=>{
  const fruit=[];
  const h=boot({clock:true,setup(ctx){ctx.PCG_BERRY_ACTIONS.eat=async key=>{fruit.push(key);return {ok:false,called:false,reason:'测试不得消费'};};}}),get=id=>h.elements.get('pc-'+id);
  await turn();h.tick();
  get('road-search').value='25';get('road-search').oninput({target:get('road-search')});get('road-find').onclick();h.tick();
  const row=get('road-target-results').rows.find(r=>r.dataset.id==='25');assert.ok(row&&!row.disabled);row.onclick();h.tick();
  assert.equal(get('auto-track').checked,true);assert.equal(get('road-task-actions').dataset.mode,'fixed');
  assert.match(get('track').innerHTML,/皮卡丘/);
  const change=(id,value)=>{const e=get(id);if(typeof value==='boolean')e.checked=value;else e.value=value;e.onchange({target:e});};
  change('road-scope','all');change('road-sort','near');change('show-all',true);change('show-details',true);
  h.tick();assert.match(get('track').innerHTML,/皮卡丘/);assert.equal(get('road-task-actions').dataset.mode,'fixed');
  assert.deepEqual(h.actions,[]);assert.deepEqual(fruit,[]);
  get('road-task-pause').onclick();h.tick();
  assert.equal(get('auto-track').checked,false);assert.equal(get('road-task-actions').dataset.running,'false');assert.match(get('track').innerHTML,/皮卡丘/);
  change('road-sort','rarity');get('tab-growth').onclick();get('tab-road').onclick();h.tick();await turn();
  assert.equal(get('auto-track').checked,false);assert.equal(get('road-task-actions').dataset.running,'false');assert.match(get('track').innerHTML,/皮卡丘/);
  assert.deepEqual(h.actions,[]);assert.deepEqual(fruit,[]);
  get('road-task-pause').onclick();h.tick();assert.equal(get('auto-track').checked,true);assert.equal(get('road-task-actions').dataset.mode,'fixed');assert.match(get('track').innerHTML,/皮卡丘/);
  assert.deepEqual(h.actions,[]);assert.deepEqual(fruit,[]);
});

test('全部闪点展示范围、筛选和排序与自动补图鉴规则分离，保留指定查询且不提交操作',async()=>{
 const h=boot(),get=id=>h.elements.get('pc-'+id);await turn();h.tick();
 get('road-auto-recommend').onclick();h.tick();
 const original=get('track').innerHTML;assert.match(original,/绿毛虫/);
 get('road-search').value='25';get('road-search').oninput({target:get('road-search')});get('road-find').onclick();h.tick();
 assert.ok(get('road-target-results').rows.some(r=>r.dataset.id==='25'&&!r.disabled));
 get('road-browse-all').onclick();
 const change=(id,value)=>{const e=get(id);e.value=value;e.onchange({target:e});};
 change('road-browse-scope','all');change('road-browse-sort','rarity');change('road-rarity','rare');get('road-browse-search').value='no matching';get('road-browse-search').oninput({target:get('road-browse-search')});h.tick();
 assert.equal(get('road-sort').value,'dex');assert.equal(get('road-scope').value,'bonus');assert.match(get('track').innerHTML,/绿毛虫/);
 // 模拟真实同级切换回原来指定查询。
 h.ctx.PCG_ROAD_VIEW?.show?.('home');h.tick();
 assert.equal(get('auto-track').checked,true);assert.deepEqual(h.actions,[]);
});
