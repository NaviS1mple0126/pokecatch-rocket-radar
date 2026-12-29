const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers.cjs');
const { legacyBoot:boot } = require('./hud-selection-fixture.cjs');

function bootShinyFruit(coordinated=false) {
  const memory={},storage={async get(k){return {[k]:structuredClone(memory[k])};},async set(o){Object.assign(memory,structuredClone(o));}};
  const h = boot({ empty: true, clock: true,...(coordinated?{storage,setup(ctx){ctx.PCG_NATIVE_NAVIGATION.read=()=>ctx.PCG_SAVE.read();ctx.PCG_NATIVE_NAVIGATION.liveScope=()=>ctx.PCG_TODAY_OVERVIEW.account(ctx.PCG_SAVE.read());}}:{}) }), ctx = h.ctx;
  ctx.PCG_ROAD_SHINY.scan = load().PCG_ROAD_SHINY.scan;
  const ids = { 1455: 25, 2262: 10 };
  ctx.PCG_ROUTING.build = (s, base, K) => {
    const id = ids[K] || 1;
    const routes = [K - 3, K - 2].map(entryK => ({ id, probability: 1, chId: 0, j: K - entryK, entryK })).filter(r => r.entryK >= base);
    return routes.length ? [{ ...routes[0], name: ctx.PC_DATA[id].n, rate: ctx.PC_DATA[id].r, routes }] : [];
  };
  const listK = () => Number(h.elements.get('pc-status-details').innerHTML.match(/候选目标 k <b>([\d,]+)/)?.[1].replace(/,/g, ''));
  const visible = () => h.elements.get('pc-list').rows.map(r => r.dataset.id);
  const applyFruit = (until = ctx.Date.now() + 3600000) => h.setSave({ ...h.snapshot(),
    buffs: { ...h.snapshot().buffs, shiny: { key: 'starf-berry', until } } });
  h.ready(); h.tick();
  return { ...h, listK, visible, applyFruit };
}

test('实际异色果生效后独立刷新候选K，定时及K推进、续吃和到期不偷换已选远期目标', () => {
  const h = bootShinyFruit(), ctx = h.ctx;
  assert.equal(h.listK(), 2262); assert.deepEqual(h.selected(), ['10']);
  h.applyFruit(); h.tick();
  assert.match(h.elements.get('pc-status').innerHTML, /\+1,355/);
  assert.equal(h.listK(), 1455); assert.deepEqual(h.visible(), ['25']); assert.deepEqual(h.selected(), ['10']);
  h.tick(); assert.equal(h.listK(), 1455);
  h.setSave({ ...h.snapshot(), wildN: 101 }); h.tick();
  assert.equal(h.listK(), 1455); assert.match(h.elements.get('pc-status').innerHTML, /\+1,354/);
  h.applyFruit(ctx.Date.now() + 7200000); h.tick(); assert.equal(h.listK(), 1455);
  // 另一类果子被替换，不改变异色果档位。
  h.setSave({ ...h.snapshot(), buffs: { ...h.snapshot().buffs, rare: {key:'nanab-berry',until:ctx.Date.now()+3600000} } }); h.tick();
  assert.equal(h.listK(), 1455); assert.deepEqual(h.selected(), ['10']);
  h.advance(7200001); h.tick(); assert.equal(h.listK(), 2262); assert.deepEqual(h.visible(), ['10']);
  assert.deepEqual(h.selected(), ['10']); assert.deepEqual(h.actions, []);
});

test('确认显示K后才可选择异色果新候选；过期的旧候选按钮不能套用到新K', () => {
  const h = bootShinyFruit(); h.applyFruit(); h.tick();
  const stale = h.elements.get('pc-list').rows.find(r => r.dataset.id === '25').onclick;
  h.advance(3600001); stale(); h.tick();
  assert.equal(h.listK(), 2262); assert.deepEqual(h.selected(), ['10']);
  assert.match(h.elements.get('pc-selection-note').textContent, /候选已变化/);
  h.applyFruit(); h.tick();
  h.elements.get('pc-list').rows.find(r => r.dataset.id === '25').onclick(); h.tick();
  assert.equal(h.listK(), 1455); assert.deepEqual(h.selected(), ['25']);
  assert.match(h.elements.get('pc-track').innerHTML, /目标 K 1,455/);
  h.advance(3600001); h.tick();
  assert.equal(h.listK(), 2262); assert.deepEqual(h.selected(), ['25']);
  assert.deepEqual(h.actions, []);
});

test('跨账号拒绝把旧异色候选点击套用到新存档，不清除原选中的安全提示', () => {
  const h = bootShinyFruit(); h.applyFruit(); h.tick();
  const stale = h.elements.get('pc-list').rows[0].onclick;
  h.setSave({ ...h.snapshot(), trainer: { id: 777, since: 1 }, buffs: {} });
  stale(); h.tick();
  assert.match(h.elements.get('pc-selection-note').textContent, /账号或背包已变化/);
  assert.deepEqual(h.selected(), ['10']); assert.deepEqual(h.actions, []);
});

test('插件自动使用异色果确认实际生效后，无刷新页面重算候选，保留当前目标', async () => {
  const h = bootShinyFruit(true); const used = [];
  h.setSave({ ...h.snapshot(), items: { 'starf-berry': 1 } });
  const cell = { disabled: false, getClientRects: () => [{}], click() {
    used.push('starf-berry');
    h.applyFruit(); h.setSave({ ...h.snapshot(), items: { 'starf-berry': 0 } });
  } };
  h.document.querySelector = selector => selector === '#bag-panel .bag-cell.berry[data-k="starf-berry"]' ? cell : null;
  await new Promise(resolve => setImmediate(resolve)); h.tick();
  h.elements.get('pc-berry-list').onchange({ target: { dataset: { berry: 'starf-berry' }, checked: true } });
  await new Promise(resolve => setImmediate(resolve)); await new Promise(resolve => setImmediate(resolve));
  h.tick();
  assert.deepEqual(used, ['starf-berry']);
  assert.equal(h.listK(), 1455); assert.deepEqual(h.visible(), ['25']);
  assert.deepEqual(h.selected(), ['10']); assert.deepEqual(h.actions, []);
});

test('已进图则异色果导致新候选也保留旧任务，点击新目标仍受本轮结算保护', async () => {
  const h = boot({ clock: true }), ctx = h.ctx;
  h.setSave({ ...h.snapshot(), wildN: 198 }); h.tick();
  await new Promise(resolve => setImmediate(resolve)); h.tick();
  assert.deepEqual(h.actions, [0]); assert.match(h.elements.get('pc-track').innerHTML, /已进图|已确认重新开始/);
  ctx.PCG_ROAD_SHINY.scan = s => ({ ready: true, base: s.wildN, merged: [
    {gap: 199-s.wildN, k:199, tier:1}, {gap: 200-s.wildN, k:200, tier:0}] });
  ctx.PCG_ROUTING.build = (s, base, K) => {
    const id = K === 199 ? 25 : 10, row = { id, name:ctx.PC_DATA[id].n, rate:ctx.PC_DATA[id].r, probability:1, chId:0, j:K-base, entryK:base };
    return [{...row, routes:[row]}];
  };
  h.setSave({ ...h.snapshot(), buffs: { shiny:{ key:'starf-berry', until:ctx.Date.now()+3600000 } } }); h.tick();
  assert.match(h.elements.get('pc-status-details').innerHTML, /候选目标 k <b>199/);
  assert.deepEqual(h.selected(), ['10']);
  h.elements.get('pc-list').rows.find(r => r.dataset.id === '25').onclick(); h.tick();
  assert.match(h.elements.get('pc-selection-note').textContent, /本轮结算前不能切换/);
  assert.deepEqual(h.selected(), ['10']);
  h.advance(3600001); h.tick();
  assert.deepEqual(h.selected(), ['10']); assert.deepEqual(h.actions, [0]);
});
test('异色果改变显示K且同一物种再次出现时，保留任务卡不能误点成另一个K', () => {
  const h = bootShinyFruit(), ctx = h.ctx;
  h.elements.get('pc-list').rows[0].onclick(); h.tick(); // 手选原 K2262。
  const build = ctx.PCG_ROUTING.build;
  ctx.PCG_ROUTING.build = (s, base, K) => build(s, base, K).map(r => ({ ...r, id: 10,
    name: ctx.PC_DATA[10].n, rate: ctx.PC_DATA[10].r, routes: r.routes.map(x => ({ ...x, id: 10 })) }));
  h.applyFruit(); h.tick();
  assert.equal(h.listK(), 1455); assert.deepEqual(h.selected(), ['10']);
  assert.equal(h.elements.get('pc-list').rows[0].pressed, false);
  const pinned = h.elements.get('pc-pinned-target').rows[0]; assert.equal(pinned.pressed, true);
  pinned.onclick(); h.tick();
  assert.match(h.elements.get('pc-track').innerHTML, /目标 K 2,262/);
  assert.deepEqual(h.actions, []);
});

test('异色果刷新后的多形态组保留旧任务并用新展示K选择真实形态', () => {
  const h = bootShinyFruit(), ctx = h.ctx, list = h.elements.get('pc-list');
  const build = ctx.PCG_ROUTING.build;
  ctx.PCG_ROUTING.build = (s, base, K) => K === 1455 ? [20101, 20102, 10].map(id => {
    const routes = [K-3,K-2].map(entryK => ({ id, chId:0, probability:1, entryK, j:K-entryK }));
    return { ...routes[0], name:ctx.PC_DATA[id].n, rate:ctx.PC_DATA[id].r, routes };
  }) : build(s, base, K);
  const create = ctx.PCG_ENCOUNTERS.create;
  ctx.PCG_ENCOUNTERS.create = s => ({ ...create(s), predict: () => ({ candidates: [20101,20102,10,25].map(id => ({id,probability:1})) }) });
  h.applyFruit(); h.tick(); assert.equal(h.listK(),1455);
  assert.deepEqual(h.selected(), ['10']);
  assert.equal(list.rows.find(row => row.dataset.id==='10').pressed,false, '同物种不同K不能冒充旧锁定目标');
  assert.equal(h.elements.get('pc-pinned-target').rows[0].dataset.id,'10');
  assert.equal(list.groups[0].dataset.formGroup,'201');
  assert.match(h.elements.get('pc-count').innerText,/2 \/ 2/);
  assert.match(h.elements.get('pc-nearest-details').innerHTML,/2 个基础图鉴组（3 个实际形态）/);
  list.groups[0].open=true; h.tick();
  list.rows.find(row=>row.dataset.id==='20102').onclick(); h.tick();
  assert.deepEqual(h.selected(),['20102']);
  assert.match(h.elements.get('pc-track').innerHTML,/目标 K 1,455/);
  assert.deepEqual(h.actions,[]);
});

test('同一路闪目标静止时不重写当前卡；进度、暂停和真正换目标仍及时更新', () => {
  const h=boot({clock:true});h.tick();const box=h.elements.get('pc-track'), before=box.writes, selected=h.selected()[0];
  assert.ok(selected);for(let i=0;i<5;i++){h.advance(1000);h.tick();}
  assert.equal(box.writes,before,'不应随心跳重建未改变的卡片');
  const firstGap=box.innerHTML.match(/距目标<\/span> <strong>([\d,]+)/)[1];h.setSave({...h.snapshot(),wildN:h.snapshot().wildN+1});h.tick();
  assert.equal(Number(box.innerHTML.match(/距目标<\/span> <strong>([\d,]+)/)[1].replace(/,/g,'')),Number(firstGap.replace(/,/g,''))-1);
  h.elements.get('pc-auto-track').onchange({target:{checked:false}});h.tick();assert.match(box.innerHTML,/已暂停/);
  const candidate=h.elements.get('pc-list').rows.find(row=>row.dataset.id!==selected&&!row.disabled);
  assert.ok(candidate);candidate.onclick();h.tick();assert.match(box.innerHTML,new RegExp('data-target-id="'+candidate.dataset.id+'"'));
});
