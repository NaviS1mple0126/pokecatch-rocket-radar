const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');
function setup(options = {}) {
  let current = freeze(save({ items: { 'starf-berry': 2 } }));
  const clicks = [];
  const el = (label, action) => ({ disabled: false, getClientRects: () => [{}], click() { clicks.push(label); action?.(); } });
  let onAdventure = options.onAdventure !== false;
  const cell = el('berry', () => {
    current = freeze({ ...current, items: { 'starf-berry': current.items['starf-berry'] - 1 },
      buffs: { ...current.buffs, shiny: { key: 'starf-berry', until: Date.now() + 3600000 } } });
  });
  const doc = { querySelector: selector => {
    if (selector === '#screen-adventure.active') return onAdventure ? {} : null;
    if (selector === '#side [data-screen="adventure"]') return el('adventure', () => { onAdventure = true; });
    if (selector === '#modal-root.open') return options.modal ? {} : null;
    if (selector === '#bag-panel.folded .zone-head') return options.folded ? el('unfold') : null;
    if (selector === '#bag-panel .bag-cell.berry[data-k="starf-berry"]') return options.missing || options.mountOnAdventure && !onAdventure ? null : cell;
    return null;
  } };
  const blocked = () => { throw new Error('不得直接修改游戏数据'); };
  const ctx = load({ document: doc, localStorage: { setItem: blocked }, sessionStorage: { setItem: blocked },
    setTimeout: fn => { options.onWait?.(); fn(); } });
  ctx.PCG_SAVE.read = () => current;
  return { ctx, clicks, cell, read: () => current, setSave: s => { current = freeze(s); } };
}

test('自动续吃通过原有冒险导航和指定果子按钮，仅消耗一颗并校验已生效', async () => {
  const h = setup({ onAdventure: false, folded: true, mountOnAdventure: true });
  const result = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
  assert.equal(result.ok, true);
  assert.deepEqual(h.clicks, ['adventure', 'unfold', 'berry']);
  assert.equal(h.read().items['starf-berry'], 1);
  const again = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
  assert.equal(again.ok, false); assert.equal(h.read().items['starf-berry'], 1);
});

test('已有弹窗、按钮缺失或禁用时不消费、不确认别的对话框', async () => {
  for (const options of [{ modal: true }, { missing: true }]) {
    const h = setup(options), result = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
    assert.equal(result.ok, false); assert.deepEqual(h.clicks, []);
  }
  const h = setup(); h.cell.disabled = true;
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).ok, false);
  assert.deepEqual(h.clicks, []);
});

test('操作途中用户取消或账号切换时，禁止最终吃果点击', async () => {
  let valid = true;
  const h = setup({ onAdventure: false, mountOnAdventure: true, onWait: () => { valid = false; } });
  const result = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry', () => valid);
  assert.equal(result.ok, false); assert.deepEqual(h.clicks, ['adventure']);
  let second;
  second = setup({ onAdventure: false, mountOnAdventure: true, onWait: () => { second.setSave({ ...second.read(), trainer: { id: 'other', since: 1 } }); } });
  assert.equal((await second.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).ok, false);
  assert.deepEqual(second.clicks, ['adventure']);
});

test('专用培育屋树果不会误走野外吃果流程，冻结快照不会被直接修改', async () => {
  const h = setup(), before = JSON.stringify(h.read());
  const result = await h.ctx.PCG_BERRY_ACTIONS.eat('belue-berry');
  assert.equal(result.ok, false); assert.deepEqual(h.clicks, []);
  assert.equal(JSON.stringify(h.read()), before);
});

test('窄屏隐藏侧栏时使用游戏可见的冒险入口，只有真正点到果子才进入确认', async () => {
  const h = setup({ onAdventure: false, mountOnAdventure: true });
  const doc = h.ctx.document, lookup = doc.querySelector;
  doc.querySelector = selector => {
    if (selector === '#side [data-screen="adventure"]') return { getClientRects: () => [] };
    if (selector === '#tabs [data-screen="adventure"]') return lookup('#side [data-screen="adventure"]');
    return lookup(selector);
  };
  const result = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
  assert.equal(result.ok, true);
  assert.deepEqual(h.clicks, ['adventure', 'berry']);
  const missing = setup({ missing: true });
  assert.equal((await missing.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).clicked, false);
});

test('已挂载但隐藏或折叠的树果按钮直接生效，不切冒险页、不展开背包', async () => {
  const h = setup({ onAdventure: false, folded: true });
  h.cell.getClientRects = () => [];
  const before = h.read();
  const result = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
  assert.equal(result.ok, true);
  assert.deepEqual(h.clicks, ['berry']);
  assert.equal(before.items['starf-berry'], 2);
  assert.equal(h.read().items['starf-berry'], 1);
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).clicked, false);
  assert.deepEqual(h.clicks, ['berry']);
});

test('原按钮已点但效果延迟或处理器异常时不导航补点', async () => {
  for (const throws of [false, true]) {
    const h = setup({ onAdventure: false, folded: true });
    let calls = 0;
    h.cell.click = () => { calls++; if (throws) throw new Error('模拟原按钮失败'); };
    const result = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
    assert.equal(result.ok, false);
    assert.equal(result.clicked, true);
    assert.equal(calls, 1);
    assert.deepEqual(h.clicks, []);
    assert.equal(h.read().items['starf-berry'], 2);
  }
});

test('快速续吃使用实时库存与效果确认，不等待持久化保存', async () => {
  const h = setup({ onAdventure: false });
  const persisted = h.read();
  h.ctx.PCG_SAVE.read = () => persisted;
  h.ctx.PCG_NATIVE_NAVIGATION.read = () => h.read();
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).ok, true);
  assert.equal(persisted.items['starf-berry'], 2);
  assert.equal(h.read().items['starf-berry'], 1);
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).clicked, false);
  assert.deepEqual(h.clicks, ['berry']);
});

test('叠加续时必须明确授权并精确核实扣一和过期时间增加',async()=>{
  const h=setup(),t=Date.now()+3500000;
  h.setSave({...h.read(),buffs:{shiny:{key:'starf-berry',until:t}}});
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).clicked,false);
  h.cell.click=()=>{
    h.setSave({...h.read(),items:{'starf-berry':1},buffs:{shiny:{key:'starf-berry',until:t+3600000}}});
  };
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry',()=>true,{stack:true,duration:120,reserve:1})).ok,true);
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry',()=>true,{stack:true,duration:480,reserve:1})).clicked,false);
  const unknown=setup();
  unknown.setSave({...unknown.read(),buffs:{shiny:{key:'starf-berry',until:t}}});
  unknown.cell.click=()=>unknown.setSave({...unknown.read(),items:{'starf-berry':1}});
  const result=await unknown.ctx.PCG_BERRY_ACTIONS.eat('starf-berry',()=>true,{stack:true,duration:120});
  assert.equal(result.ok,false);assert.equal(result.clicked,true);
  assert.equal(result.proof.until,t);
});

test('原生桥明确失联时不从旧存档获得消费确认或点击资格',async()=>{
  const h=setup();h.ctx.PCG_NATIVE_NAVIGATION.read=()=>null;
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).ok,false);
  assert.deepEqual(h.clicks,[]);
});
