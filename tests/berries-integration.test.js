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
    if (selector === '#bag-panel .bag-cell.berry[data-k="starf-berry"]') return options.missing ? null : cell;
    return null;
  } };
  const blocked = () => { throw new Error('不得直接修改游戏数据'); };
  const ctx = load({ document: doc, localStorage: { setItem: blocked }, sessionStorage: { setItem: blocked },
    setTimeout: fn => { options.onWait?.(); fn(); } });
  ctx.PCG_SAVE.read = () => current;
  return { ctx, clicks, cell, read: () => current, setSave: s => { current = freeze(s); } };
}

test('自动续吃通过原有冒险导航和指定果子按钮，仅消耗一颗并校验已生效', async () => {
  const h = setup({ onAdventure: false, folded: true });
  const result = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
  assert.equal(result.ok, true);
  assert.deepEqual(h.clicks, ['adventure', 'unfold', 'berry']);
  assert.equal(h.read().items['starf-berry'], 1);
  const again = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
  assert.equal(again.ok, false); assert.equal(h.read().items['starf-berry'], 1);
});

test('已有弹窗、按钮缺失、按钮不可见时不消费、不确认别的对话框', async () => {
  for (const options of [{ modal: true }, { missing: true }]) {
    const h = setup(options), result = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
    assert.equal(result.ok, false); assert.deepEqual(h.clicks, []);
  }
  const h = setup(); h.cell.getClientRects = () => [];
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).ok, false);
  assert.deepEqual(h.clicks, []);
});

test('操作途中用户取消或账号切换时，禁止最终吃果点击', async () => {
  let valid = true;
  const h = setup({ onAdventure: false, onWait: () => { valid = false; } });
  const result = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry', () => valid);
  assert.equal(result.ok, false); assert.deepEqual(h.clicks, ['adventure']);
  let second;
  second = setup({ onAdventure: false, onWait: () => { second.setSave({ ...second.read(), trainer: { id: 'other', since: 1 } }); } });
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
  const h = setup({ onAdventure: false });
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
