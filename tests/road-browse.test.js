const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./hud-selection-fixture.cjs');
const settle = () => new Promise(resolve => setImmediate(resolve));
function setup(ctx) {
  const realScan = ctx.PCG_ROAD_SHINY.scan;
  ctx.PCG_ROAD_SHINY.scan = save => ({
    ready: true, base: save.wildN,
    merged: [500, 1000, 1800, 2000, 2500, 3000, 3500, 4000].filter(k => k >= save.wildN)
      .map(k => ({ k, gap: k - save.wildN, tier: k === 1800 ? 1 : 0 }))
  });
  ctx.PCG_ACTUAL_ODDS.create = save => {
    // 控制唯一的异色档位，不改其余 UI 接口。
    const mult = save.buffs?.shiny ? 2 : 1;
    return { at: () => ({ shinyMult: mult, denominator: 2048 / mult }), eligible: (_, t) => mult >= 2 ** (t || 0),
      next: scan => scan.merged.find(x => mult >= 2 ** x.tier) || null, captureChance: () => 1 };
  };
  ctx.PCG_ROUTING.build = (save, base, K) => {
    const ids = K === 1800 ? [531] : [10];
    return ids.map(id => ({ id, name: ctx.PC_DATA[id]?.n || '差不多娃娃', rate: 255, probability: 1, chId: 0, j: 2, entryK: K - 2,
      routes: [K - 3, K - 2].map(entryK => ({ id, probability: 1, chId: 0, j: K - entryK, entryK })) }));
  };
  const old = ctx.PCG_ENCOUNTERS.create;
  ctx.PCG_ENCOUNTERS.create = save => ({ ...old(save), nodes: () => [{}, {}, {}, {}], predict: () => ({ candidates: [10,531].map(id => ({ id, probability: 1 })) }) });
}
function fruit(h, active = true) {
  h.setSave({ ...h.snapshot(), wildN: 100, buffs: active ? { shiny: { key: 'frista-berry', until: Date.now() + 3600000 } } : {} });
  h.tick();
}
const status = h => h.elements.get('pc-road-browse-status').textContent;
const click = (h, id) => h.elements.get(id).onclick();

test('跨 K 查看远期差不多娃娃、刷新后只读验证而不恢复旧追踪；手选重新验证真实 K', async () => {
  const data = {}, storage = { get: async () => data, set: async changes => Object.assign(data, changes) };
  const a = boot({ storage, setup }); await settle(); fruit(a);
  click(a, 'pc-road-next'); click(a, 'pc-road-next');
  assert.match(status(a), /K 1800.*1700 场/);
  assert.ok(a.elements.get('pc-list').rows.some(row => row.dataset.id === '531'));
  assert.deepEqual(a.actions, []);
  const b = boot({ storage, setup }); await settle(); fruit(b);
  assert.match(status(b), /K 1800.*1700 场/);
  assert.ok(b.elements.get('pc-list').rows.some(row => row.dataset.id === '531' && !row.pressed));
  assert.deepEqual(b.actions, []);
  b.elements.get('pc-list').rows.find(row => row.dataset.id === '531').onclick();
  assert.deepEqual(b.selected(), ['531']);
  assert.deepEqual(b.actions, []);
  const c = boot({ storage, setup }); await settle(); fruit(c, false);
  assert.match(status(c), /实际异色加成不足/);
  assert.equal(c.elements.get('pc-list').rows.some(row => row.dataset.id === '531' && !row.pressed), false);
  c.setSave({ ...c.snapshot(), wildN: 1801 }); c.tick();
  assert.match(status(c), /过期/);
});
test('搜索每批最多四个后续闪点，账号变更后旧查看序号不泄露', async () => {
  const data = {}, storage = { get: async () => data, set: async changes => Object.assign(data, changes) };
  const h = boot({ storage, setup }); await settle(); fruit(h);
  const search = h.elements.get('pc-road-search'); search.value = '差不多娃娃'; search.oninput({ target: search });
  click(h,'pc-road-find'); assert.match(status(h), /K 1800.*找到/);
  const old = h.snapshot();
  h.setSave({ ...old, trainer: { ...old.trainer, id: 'other-account' } }); h.tick(); await settle();
  assert.doesNotMatch(status(h), /查看 K 1800/);
  search.value = '不可能存在的名字'; search.oninput({ target: search });
  click(h,'pc-road-find'); assert.match(status(h), /K 2000.*本批未找到/);
  click(h,'pc-road-find'); assert.match(status(h), /K 4000/);
  click(h,'pc-road-find'); assert.match(status(h), /无更多/);
});
test('旧点击与跨点查询错误不会改追；计算失败后从原点重试', async () => {
  const h = boot({ setup }); fruit(h);
  const original = h.ctx.PCG_ROUTING.build;
  h.ctx.PCG_ROUTING.build = (save, base, K, ...args) => {
    if (K === 1800) throw new Error('合成预测故障');
    return original(save, base, K, ...args);
  };
  const search = h.elements.get('pc-road-search'); search.value = '差不多娃娃'; search.oninput({ target: search });
  click(h, 'pc-road-find');
  assert.match(status(h), /K 1800 计算失败/);
  assert.deepEqual(h.actions, []);
  h.ctx.PCG_ROUTING.build = original;
  click(h, 'pc-road-find'); assert.match(status(h), /K 1800.*找到/);
  const stale = h.elements.get('pc-list').rows.find(row => row.dataset.id === '531').onclick;
  h.setSave({ ...h.snapshot(), wildN: 99 }); stale();
  assert.match(status(h), /进度回退/);
  assert.match(h.elements.get('pc-selection-note').textContent, /进度回退/);
  assert.doesNotMatch(h.elements.get('pc-track').innerHTML, /差不多娃娃/);
  assert.deepEqual(h.actions, []);
});
test('远期浏览中的手选仍不能覆盖已进图的原轮次', async () => {
  const h = boot({ setup }); fruit(h);
  h.setSave({ ...h.snapshot(), wildN: 498 }); h.tick();
  await settle(); h.tick();
  assert.deepEqual(h.actions, [0]);
  click(h, 'pc-road-next');
  if (!h.elements.get('pc-list').rows.some(row => row.dataset.id === '531')) click(h, 'pc-road-next');
  const row = h.elements.get('pc-list').rows.find(row => row.dataset.id === '531');
  assert.ok(row); row.onclick();
  assert.match(h.elements.get('pc-selection-note').textContent, /已进图.*结算/);
  assert.deepEqual(h.actions, [0]);
});
test('仅实际展开路闪页时保存默认推荐K，刷新后可回看且不恢复追踪', async () => {
  const data = {}; let writes = 0;
  const storage = { get: async () => data, set: async changes => { writes++; Object.assign(data, changes); } };
  const a = boot({ storage, setup(ctx) {
    setup(ctx);
    const evaluate = ctx.PCG_CAPTURE_OUTCOME.evaluate;
    ctx.PCG_CAPTURE_OUTCOME.evaluate = (save, row, K, ...args) => K < 1800 ? { state: 'flee', weight: 0, label: '脱球' } : evaluate(save,row,K,...args);
  } });
  await settle(); fruit(a);
  const prefs = () => Object.entries(data).find(([k]) => k.startsWith('pcg.roadPreferences.'))?.[1];
  assert.equal(prefs()?.browse, undefined);
  a.elements.get('pc-panel').hidden = false; click(a, 'pc-tab-road'); a.tick(); await settle();
  assert.equal(prefs().browse.k, 1800);
  assert.equal(prefs().browse.source, 'auto');
  const count = writes; a.tick(); a.tick(); await settle(); assert.equal(writes, count);
  const b = boot({ storage, setup }); await settle(); fruit(b);
  assert.match(status(b), /查看 K 1800.*1700 场/);
  assert.ok(b.elements.get('pc-list').rows.some(row => row.dataset.id === '531' && !row.pressed));
  click(b, 'pc-road-default'); b.elements.get('pc-panel').hidden = false; click(b, 'pc-tab-road'); b.tick();
  assert.match(status(b), /推荐 K 500/); assert.equal(prefs().browse, null);
  assert.deepEqual(b.actions, []);
});

test('新名称从最近有效闪点找，即使浏览或推荐已在目标之后', async()=>{
  const h=boot({setup});fruit(h);
  for(let i=0;i<5;i++)click(h,'pc-road-next');
  assert.match(status(h),/K 3000/);
  const search=h.elements.get('pc-road-search');search.value='差不多娃娃';search.oninput({target:search});click(h,'pc-road-find');
  assert.match(status(h),/K 1800.*已找到/);assert.ok(h.elements.get('pc-list').rows.some(row=>row.dataset.id==='531'));
  assert.deepEqual(h.actions,[]);
});

test('旧版自动保存的隐藏图鉴推荐不再遮住新推荐，明确手动查看仍独立保留', async () => {
  for(const source of ['auto','explicit']) {
    const data={}, storage={get:async()=>data,set:async changes=>Object.assign(data,changes)};
    const a=boot({storage,setup}); await settle(); fruit(a);
    a.elements.get('pc-panel').hidden=false; click(a,'pc-tab-road'); a.tick(); await settle();
    const key=Object.keys(data).find(k=>k.startsWith('pcg.roadPreferences.'));
    data[key]={...data[key],browse:{k:500,base:100,id:null,source}};
    const b=boot({storage,setup(ctx){
      setup(ctx); const build=ctx.PCG_ROUTING.build;
      ctx.PCG_ROUTING.build=(save,base,K)=>build(save,base,K).map(row=>{
        if(K!==500)return row;
        return {...row,id:20101,name:'未知图腾（B）',routes:row.routes.map(r=>({...r,id:20101}))};
      });
      const read=ctx.PCG_SAVE.read; ctx.PCG_SAVE.read=()=>({...read(),dex:{201:{shiny:true}}});
    }});
    await settle(); fruit(b);
    // 初次模拟实时存档读取也要与测试账号图鉴一致。
    b.setSave({...b.snapshot(),dex:{201:{shiny:true}}}); b.tick();
    assert.match(status(b),source==='auto'?/推荐 K 1000/:/查看 K 500/);
    assert.deepEqual(b.selected(),['10']);
    if(source==='auto') assert.ok(b.elements.get('pc-list').rows.some(r=>r.dataset.id==='10'&&r.pressed));
    assert.deepEqual(b.actions,[]);
  }
});

test('跨闪点三处连续落点、投球通过而状态不变时，点击真实目标必须可选', async () => {
  const h=boot({setup(ctx) {
    setup(ctx);const build=ctx.PCG_ROUTING.build;
    ctx.PCG_ROUTING.build=(save,base,K,...args)=>build(save,base,K,...args).map(row=>{
      if(K!==1800)return row;
      const routes=[K-4,K-3,K-2].map(entryK=>({id:row.id,probability:1,chId:0,j:K-entryK,entryK}));
      return {...row,...ctx.PCG_ROUTING.selectRoute({...row,routes},base,true),routes};
    });
  }});
  await settle();fruit(h);click(h,'pc-road-next');click(h,'pc-road-next');
  assert.match(status(h),/K 1800.*仅查看/);
  assert.match(h.elements.get('pc-list').innerHTML,/多落点 3 场/);
  h.elements.get('pc-list').rows.find(r=>r.dataset.id==='531').onclick();
  assert.deepEqual(h.selected(),['531']);assert.equal(h.elements.get('pc-selection-note').textContent,'');assert.deepEqual(h.actions,[]);
});

test('跨闪点点击即时重算后安全落点消失或投球变为脱球，分别说明真实原因并拒绝旧路线', async()=>{
  for(const mode of ['route','capture']){
    const h=boot({setup(ctx) {
      setup(ctx);const build=ctx.PCG_ROUTING.build;
      ctx.PCG_ROUTING.build=(save,base,K,...args)=>build(save,base,K,...args).map(row=>{
        if(K!==1800)return row;
        const routes=[K-4,K-3,K-2].map(entryK=>({id:row.id,probability:1,chId:0,j:K-entryK,entryK}));
        return {...row,...ctx.PCG_ROUTING.selectRoute({...row,routes},base,true),routes};
      });
    }});
    await settle();fruit(h);click(h,'pc-road-next');click(h,'pc-road-next');click(h,'pc-road-next');
    h.elements.get('pc-list').rows.find(r=>r.dataset.id==='10').onclick();click(h,'pc-road-prev');
    const el=h.elements.get('pc-list');assert.match(el.innerHTML,/多落点 3 场/);
    const clickOld=el.rows.find(r=>r.dataset.id==='531').onclick;
    if(mode==='route'){
      const build=h.ctx.PCG_ROUTING.build;
      h.ctx.PCG_ROUTING.build=(save,base,K,...args)=>build(save,base,K,...args).map(row=>{
        if(K!==1800)return row;
        const routes=[row.routes[0]];
        return {...row,...h.ctx.PCG_ROUTING.selectRoute({...row,routes},base),routes};
      });
      h.setSave({...h.snapshot(),wildN:1799});
    }else{
      const old=h.ctx.PCG_CAPTURE_OUTCOME.evaluate;
      h.ctx.PCG_CAPTURE_OUTCOME.evaluate=(save,row,K,...args)=>K===1800&&row.id===531?{state:'flee',label:'预计会脱球',weight:0}:old(save,row,K,...args);
    }
    clickOld();
    assert.match(h.elements.get('pc-selection-note').textContent,mode==='route'?/暂不可追踪/:/投球条件已变化：预计会脱球/);
    assert.doesNotMatch(h.elements.get('pc-track').innerHTML,/差不多娃娃/);assert.deepEqual(h.actions,[]);
  }
});

test('实时复核后若渲染异常，不继续显示上一次的可捕状态，恢复后再显示真实候选', async()=>{
  const h=boot({setup});await settle();fruit(h);click(h,'pc-road-next');click(h,'pc-road-next');click(h,'pc-road-next');
  h.elements.get('pc-list').rows.find(r=>r.dataset.id==='10').onclick();click(h,'pc-road-prev');
  const list=h.elements.get('pc-list');assert.ok(list.rows.some(r=>r.dataset.id==='531'));
  const render=h.ctx.PCG_HUD_UI.renderCandidateGroups,oldBuild=h.ctx.PCG_ROUTING.build;
  h.ctx.PCG_ROUTING.build=(save,base,K,...args)=>oldBuild(save,base,K,...args).map(row=>{
    if(K!==1800)return row;
    const routes=[row.routes[0]];return {...row,...h.ctx.PCG_ROUTING.selectRoute({...row,routes},base),routes};
  });
  h.setSave({...h.snapshot(),wildN:1799});
  h.ctx.PCG_HUD_UI.renderCandidateGroups=()=>{throw new Error('模拟渲染异常');};
  list.rows.find(r=>r.dataset.id==='531').onclick();
  assert.match(h.elements.get('pc-selection-note').textContent,/暂不可追踪/);
  assert.match(list.innerHTML,/候选重新核对中/);assert.equal(list.rows.length,0);assert.deepEqual(h.actions,[]);
  h.ctx.PCG_HUD_UI.renderCandidateGroups=render;h.tick();
  assert.match(list.innerHTML,/暂不可追踪（1）/);assert.ok(list.rows.some(r=>r.dataset.id==='531'&&r.disabled));assert.deepEqual(h.actions,[]);
});

test('顽皮熊猫 K148618：距目标2、1、0场的三个真实落点可选，临近逐点复核',async()=>{
 const K=148618,base=K-32,id=674;
 const h=boot({setup(ctx){
   require('node:vm').runInContext(require('node:fs').readFileSync(require.resolve('../routing.js'),'utf8'),ctx);
   const build=ctx.PCG_ROUTING.build;
   setup(ctx);
   ctx.PCG_ROAD_SHINY.scan = save=>({ready:true,base:save.wildN,merged:[base+4,K].filter(k=>k>=save.wildN).map(k=>({gap:k-save.wildN,tier:0}))});
   const oldBuild=ctx.PCG_ROUTING.build;
   ctx.PCG_ROUTING.build=(save,b,k,...args)=>k===K?build({...save,adv:{...save.adv,unlocked:0}},b,k,{
     nodes:()=>[0,1,2],predict:()=>({id,level:10,candidates:[{id,probability:1}]})
   },()=>true):oldBuild(save,b,k,...args);
 }});
 await settle();h.setSave({...h.snapshot(),wildN:base});h.tick();click(h,'pc-road-next');
 assert.match(status(h),/K 148618.*32 场/);
 const el=h.elements.get('pc-list');
 assert.match(el.innerHTML,/多落点 3 场|精准入图/);assert.match(el.innerHTML,/预计投球通过|可捕获/);
 el.rows.find(r=>r.dataset.id===String(id)).onclick();
 assert.equal(h.elements.get('pc-selection-note').textContent,'');
 assert.ok(h.selected().includes(String(id)));assert.deepEqual(h.actions,[]);
});
