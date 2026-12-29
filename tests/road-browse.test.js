const test = require('node:test');
const assert = require('node:assert/strict');
const { legacyBoot:boot } = require('./hud-selection-fixture.cjs');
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
  await settle();const b = boot({ storage, setup }); await settle(); fruit(b);
  assert.match(status(b), /K 1800.*1700 场/);
  assert.ok(b.elements.get('pc-list').rows.some(row => row.dataset.id === '531' && !row.pressed));
  assert.deepEqual(b.actions, []);
  b.elements.get('pc-list').rows.find(row => row.dataset.id === '531').onclick();
  assert.deepEqual(b.selected(), ['531']);
  assert.deepEqual(b.actions, []);
  await settle();const c = boot({ storage, setup }); await settle(); fruit(c, false);
  assert.match(status(c), /实际异色加成不足/);
  assert.equal(c.elements.get('pc-list').rows.some(row => row.dataset.id === '531' && !row.pressed), false);
  c.setSave({ ...c.snapshot(), wildN: 1801 }); c.tick();
  assert.match(status(c), /过期/);
});
test('搜索每批最多四个后续闪点，账号变更后旧查看序号不泄露', async () => {
  const data = {}, storage = { get: async () => data, set: async changes => Object.assign(data, changes) };
  const h = boot({ storage, setup }); await settle(); fruit(h);
  const search = h.elements.get('pc-road-browse-search'); search.value = '差不多娃娃'; search.oninput({ target: search });
  click(h,'pc-road-browse-find'); assert.match(status(h), /K 1800.*找到/);
  const old = h.snapshot();
  h.setSave({ ...old, trainer: { ...old.trainer, id: 'other-account' } }); h.tick(); await settle();
  assert.doesNotMatch(status(h), /查看 K 1800/);
  search.value = '不可能存在的名字'; search.oninput({ target: search });
  click(h,'pc-road-browse-find'); assert.match(status(h), /K 2000.*本批未找到/);
  click(h,'pc-road-browse-find'); assert.match(status(h), /K 4000/);
  click(h,'pc-road-browse-find'); assert.match(status(h), /无更多/);
});
test('旧点击与跨点查询错误不会改追；计算失败后从原点重试', async () => {
  const h = boot({ setup }); fruit(h);
  const original = h.ctx.PCG_ROUTING.build;
  h.ctx.PCG_ROUTING.build = (save, base, K, ...args) => {
    if (K === 1800) throw new Error('合成预测故障');
    return original(save, base, K, ...args);
  };
  const search = h.elements.get('pc-road-browse-search'); search.value = '差不多娃娃'; search.oninput({ target: search });
  click(h, 'pc-road-browse-find');
  assert.match(status(h), /K 1800 计算失败/);
  assert.deepEqual(h.actions, []);
  h.ctx.PCG_ROUTING.build = original;
  click(h, 'pc-road-browse-find'); assert.match(status(h), /K 1800.*找到/);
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
  click(b, 'pc-road-default'); b.elements.get('pc-panel').hidden = false; click(b, 'pc-tab-road'); b.tick();await settle();
  assert.match(status(b), /推荐 K 500/); assert.equal(prefs().browse, null);
  assert.deepEqual(b.actions, []);
});

test('新名称从最近有效闪点找，即使浏览或推荐已在目标之后', async()=>{
  const h=boot({setup});fruit(h);
  for(let i=0;i<5;i++)click(h,'pc-road-next');
  assert.match(status(h),/K 3000/);
  const search=h.elements.get('pc-road-browse-search');search.value='差不多娃娃';search.oninput({target:search});click(h,'pc-road-browse-find');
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

test('70 场近点可直接查看树果与范围外机会，原来的 500 场目标不变',async()=>{
  const h=boot({setup(ctx){
    setup(ctx);
    ctx.PCG_ROAD_SHINY.scan=save=>({ready:true,base:save.wildN,merged:[170,600].map(k=>({k,gap:k-save.wildN,tier:0}))});
    const build=ctx.PCG_ROUTING.build;
    ctx.PCG_ROUTING.build=(save,base,k)=>k===170?[]:build(save,base,k);
    ctx.PCG_TARGET_BERRIES.createPreview=()=>()=>({proposals:[{keys:['nanab-berry'],track:{id:531,name:'差不多娃娃',shinyBonusGain:0,collection:{registered:true,gain:0}}}],best:null});
  }});
  await settle();fruit(h);
  const get=id=>h.elements.get('pc-'+id);
  assert.match(get('road-comparison').textContent,/70 场.*差不多娃娃/);
  const original=get('track').innerHTML,scope=get('road-scope').value;
  assert.match(original,/500/);
  assert.equal(get('road-comparison').dataset.inspecting,'false');
  click(h,'pc-road-comparison');
  assert.match(status(h),/70 场.*500 场/);
  assert.match(get('road-comparison').textContent,/范围外/);
  assert.equal(get('road-scope').value,scope);assert.equal(get('track').innerHTML,original);
  click(h,'pc-road-default');assert.match(status(h),/推荐 K 600/);
  assert.deepEqual(h.actions,[]);
});

test('70 场与 500 场真实捕获公式对照：金色蔓莓果仅试算，重复浏览缓存路由且原目标、库存、偏好不变',async()=>{
  let builds=0,fruitCalls=0;
  const h=boot({realCapture:true,setup(ctx){
    ctx.PCG_ROAD_SHINY.scan=save=>({ready:true,base:save.wildN,merged:[170,600].map(k=>({gap:k-save.wildN,tier:0}))});
    // 四次投球固定在 .94，无果与普通蔓莓果皆失败，金果才通过。远点真实判定通过。
    ctx.PCG_ROAD_SHINY.fixedRoll=(_s,domain,k)=>domain==='wildcatch'&&k===170?.94:.2;
    ctx.PCG_ROAD_SHINY.wildRoll=()=>0;
    ctx.PCG_ROUTING.build=(_s,base,k)=>{
      builds++;
      const id=k===170?531:108,routes=[k-3,k-2].map(entryK=>({id,chId:0,j:k-entryK,probability:1,entryK}));
      return [{...routes[0],rate:255,name:ctx.PC_DATA[id].n,routes}];
    };
    ctx.PCG_BERRY_ACTIONS.eat=async()=>{fruitCalls++;throw Error('只读预演禁止吃果');};
  }});
  await settle();
  h.setSave({...h.snapshot(),items:{'golden-razz-berry':2,'razz-berry':2}});h.tick();
  const get=id=>h.elements.get('pc-'+id);
  const target=get('track').innerHTML,scope=get('road-scope').value,save=JSON.stringify(h.snapshot());
  assert.match(target,/500/);assert.match(get('road-comparison').textContent,/70 场.*金色蔓莓果/);
  click(h,'pc-road-near');
  assert.match(status(h),/查看 \+70 场.*仍追踪.*500 场/);
  assert.match(get('road-comparison').textContent,/可直追 0 种.*用果可新增 1 种/);
  assert.match(get('road-near-plan-rows').innerHTML,/差不多娃娃.*捕获果方案.*金色蔓莓果 ×1（库存 2）/s);
  assert.doesNotMatch(get('road-near-plan-rows').innerHTML,/data-preview|预约追踪/);
  const calls=builds;
  h.tick();h.tick();h.tick();
  assert.equal(builds,calls,'近点与推荐点复用路线缓存，不因重复打开重新扫描地图');
  assert.equal(get('track').innerHTML,target);assert.equal(get('road-scope').value,scope);assert.equal(JSON.stringify(h.snapshot()),save);
  assert.equal(fruitCalls,0);assert.deepEqual(h.actions,[]);
  click(h,'pc-road-default');assert.match(status(h),/推荐 K 600/);
});

test('近点独立诊断分别统计未新增图鉴、范围外和投球失败，不把锁定目标写成排除原因',()=>{
  const {load}=require('./helpers.cjs'),ctx=load(),inventory={
    inspect:id=>({registered:id===25,gain:id===25?0:1}),
    bonusGain:id=>id===25?0:1
  };
  const rows=[25,10,531,108].map(id=>({id,name:ctx.PC_DATA[id].n,rate:255,chId:0,j:2,entryK:168,probability:1}));
  ctx.PCG_CAPTURE_OUTCOME.evaluate=(_s,row)=>({state:row.id===108?'unknown':row.id===10?'flee':'catch'});
  const base=100,save={trainer:{id:1,since:2},adv:{}},actual={nearest:{gap:70,tier:0},base,save,odds:{},inventory,
    routingFor:()=>({species:rows}),targetK:600,track:{K:600},name:'差不多娃娃',tier:'all'};
  const r=ctx.PCG_ROAD_DIAGNOSTIC.inspect({...actual,includeNonBonusForms:'bonus'});
  assert.equal(r.reasons.duplicate,1);assert.equal(r.reasons.flee,1);assert.equal(r.reasons.unknown,1);assert.equal(r.reasons.current,1);
  assert.equal(r.shown,1);assert.equal(r.locked,true);assert.equal(r.visible,0);
  const all=ctx.PCG_ROAD_DIAGNOSTIC.inspect({...actual,includeNonBonusForms:'all'});
  assert.equal(all.reasons.filter,1);assert.equal(all.reasons.duplicate,0);assert.equal(all.shown,1);
});


test('同点默认不新增对照行；点击最近点后才展示详细比较，返回推荐恢复紧凑',async()=>{
  const h=boot({setup});await settle();fruit(h);
  const get=id=>h.elements.get('pc-'+id),original=get('track').innerHTML;
  assert.equal(get('road-comparison').hidden,true);
  assert.equal(get('road-near').hidden,false);
  click(h,'pc-road-near');
  assert.equal(get('road-comparison').hidden,false);assert.equal(get('road-comparison').dataset.inspecting,'true');
  assert.equal(get('road-near').hidden,true);
  assert.equal(get('track').innerHTML,original);
  click(h,'pc-road-default');
  assert.equal(get('road-comparison').hidden,true);assert.equal(get('road-near').hidden,false);
  assert.deepEqual(h.actions,[]);
  const markup=h.ctx.PCG_HUD_UI.markup;
  assert.match(markup,/<summary[^>]*>[^]*?id="pc-status"[^]*?id="pc-road-comparison"[^]*?<\/summary>/);
  assert.equal((markup.match(/id="pc-road-comparison"/g)||[]).length,1);
});

test('路闪基础核验仅在诊断打开或目标存在时低频请求，换号与暂缺保存不会显示旧结论',()=>{
 const {load,save}=require('./helpers.cjs');let now=10000,calls=0,verified=true;
 class Clock extends Date {static now(){return now;}}
 const c=load({Date:Clock}),row={hidden:true,textContent:''},details={open:false},get=id=>id==='pc-road-rng-status'?row:id==='pc-nearest-diagnostic'?details:null;
 c.PCG_NATIVE_NAVIGATION.roadRuleStatus=()=>{calls++;return {verified};};
 const update=opts=>c.PCG_ROAD_DIAGNOSTIC.update(get,opts),s=save();
 update({save:s});assert.equal(calls,0);assert.equal(row.hidden,true);
 details.open=true;update({save:s});assert.equal(calls,1);assert.match(row.textContent,/已核验/);
 for(let i=0;i<10;i++)update({save:s});assert.equal(calls,1);
 now+=2000;verified=false;update({save:s,track:{}});assert.equal(calls,2);assert.match(row.textContent,/待独立核验/);
 verified=true;update({save:save({trainer:{since:1700000000,id:43}})});assert.equal(calls,3);assert.match(row.textContent,/已核验/);
 update();assert.equal(row.hidden,true);assert.equal(calls,3);
});
