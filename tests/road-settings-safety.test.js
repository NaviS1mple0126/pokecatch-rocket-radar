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

test('真实内容入口加速规则未知，仅保留原目标按普通路径复核，恢复后才加速',async()=>{
 const h=require('./hud-selection-fixture.cjs').legacyBoot();
 h.setSave({...h.snapshot(),adv:{...h.snapshot().adv,node:1,nodes:[{type:'wild'},{type:'wild'},{type:'gym'}]}});
 const selected=h.selected();
 h.elements.get('pc-padding-mode').onchange({target:{value:'custom'}});
 h.elements.get('pc-padding-chapter').onchange({target:{value:'1'}});
 h.tick();await new Promise(setImmediate);h.tick();
 assert.deepEqual(h.actions,[]);assert.deepEqual(h.selected(),selected);
 assert.match(h.elements.get('pc-padding-status').textContent,/加速赶路待核验/);
 h.setSave({...h.snapshot(),adv:{...h.snapshot().adv,paddingRuleVerified:true}});
 h.tick();await new Promise(setImmediate);h.tick();
 assert.deepEqual(h.actions,[1]);assert.deepEqual(h.selected(),selected);
 h.elements.get('pc-auto-track').onchange({target:{checked:false}});
 h.setSave({...h.snapshot(),adv:{...h.snapshot().adv,paddingRuleVerified:false}});h.tick();
 h.setSave({...h.snapshot(),adv:{...h.snapshot().adv,paddingRuleVerified:true}});h.tick();await new Promise(setImmediate);
 assert.deepEqual(h.actions,[1]);
});

test('真实速度学习开关在账号刚切换时不写入旧账号，且新设置普通刷新可恢复',async()=>{
 const data={},storage={get:async()=>structuredClone(data),set:async changes=>Object.assign(data,structuredClone(changes))};
 const h=boot({storage}),get=id=>h.elements.get('pc-'+id);
 await turn();h.tick();
 const key=()=> 'pcg.roadPreferences.v1.'+h.ctx.PCG_BERRIES.scope(h.snapshot()),oldKey=key();
 get('padding-mode').value='speed';get('padding-mode').onchange({target:get('padding-mode')});
 await turn();
 const old=structuredClone(data[oldKey]);assert.equal(old.padding.speedLearning,false);
 h.setSave({...h.snapshot(),trainer:{id:888,since:1}});
 const nextKey=key();assert.notEqual(nextKey,oldKey);
 data[nextKey]={...structuredClone(old),candidateScope:'all',padding:{...old.padding,cutoff:'items'}};
 get('padding-speed-learning').checked=true;get('padding-speed-learning').onchange({target:get('padding-speed-learning')});
 await turn();h.tick();await turn();
 assert.deepEqual(data[oldKey],old);
 assert.equal(data[nextKey]?.padding.speedLearning,true);
 assert.equal(data[nextKey]?.candidateScope,'all');
 assert.equal(data[nextKey]?.padding.cutoff,'items');
 assert.equal(get('road-scope').value,'all');
 assert.equal(get('padding-speed-learning').checked,true);
 const change=checked=>{const e=get('padding-speed-learning');e.checked=checked;e.onchange({target:e});assert.equal(e.checked,checked);};
 change(false);await turn();assert.equal(data[nextKey]?.padding.speedLearning,false);
 change(true);await turn();assert.equal(data[nextKey]?.padding.speedLearning,true);
 const refreshed=boot({storage});refreshed.setSave(h.snapshot());refreshed.tick();await turn();refreshed.tick();
 assert.equal(refreshed.elements.get('pc-padding-speed-learning').checked,true);
});

test('实际路闪只读浏览刷新保留聚焦搜索内容和光标，原任务、库存与真实K不变',async()=>{
 const h=boot(),get=id=>h.elements.get('pc-'+id);await turn();h.tick();
 get('road-search').value='25';get('road-search').oninput({target:get('road-search')});get('road-find').onclick();h.tick();
 get('road-target-results').rows.find(r=>r.dataset.id==='25').onclick();h.tick();
 get('road-browse-all').onclick();h.tick();
 const before=h.snapshot(),input=get('road-browse-search');
 input.value='皮卡丘';input.selectionStart=1;input.selectionEnd=2;h.document.activeElement=input;
 input.oninput({target:input});for(let i=0;i<4;i++)h.tick();
 assert.equal(h.document.activeElement,input);assert.equal(input.value,'皮卡丘');assert.equal(input.selectionStart,1);assert.equal(input.selectionEnd,2);
 assert.match(get('track').innerHTML,/皮卡丘/);assert.deepEqual(h.snapshot(),before);assert.deepEqual(h.actions,[]);
});
