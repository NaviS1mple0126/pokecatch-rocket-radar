// 通过实际 manifest/content.js 的离线地区选择入口，使用隔离的合成目录，不触发游戏动作。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { boot } = require('./hud-selection-fixture.cjs');

function node(tag) {
  return { tag, children: [], classList: { toggle() {} }, append(...children) { this.children.push(...children); } };
}
async function fixture() {
  const h = boot(), { ctx, document, elements } = h;
  document.createElement = node;
  document.createDocumentFragment = () => node('fragment');
  const list = elements.get('pc-offline-catchable-list');
  list.replaceChildren = fragment => { list.children = fragment.children; };
  ctx.setTimeout = () => 0; // 只使用立即解决的合成引擎 Promise，不创建真实计时器。
  ctx.PCG_SAVE.raw = () => JSON.stringify(h.snapshot());
  const rows = [1, 2, 3].map(id => ({ id, foe: id, normal: true, state: 'open', region: id <= 2 ? 'kanto' : 'johto' }));
  ctx.PCG_NATIVE_NAVIGATION = { legendProjection: () => ({ rows, normal:3, chroma:0 }) };
  ctx.PCG_WASM_ENGINE = { call: async () => rows.map(r => ({ zoneId: r.id, foeId: r.foe, region: r.region, name: '合成' + r.id })) };
  ctx.PCG_OFFLINE_PREFS=require('../offline-preferences.js');
  vm.runInContext(fs.readFileSync(require.resolve('../legend-sweep.js'), 'utf8'), ctx);
  assert.equal(await elements.get('pc-offline-list-refresh').onclick(), true);
  const region = i => {
    const [head, chips] = list.children[i].children;
    return { toggle: head.children[1], checks: chips.children.map(label => label.children[0]) };
  };
  const select = (check, on) => { check.checked = on; check.onchange(); };
  const count = () => elements.get('pc-sweep-count').textContent;
  return { region, select, count };
}

test('手选某区最后一只立即变成取消本区，再点击仅清本区，不影响其他区', async () => {
  const ui = await fixture(), k = ui.region(0), j = ui.region(1);
  ui.select(j.checks[0], true);
  assert.equal(k.toggle.textContent, '全选本区');
  ui.select(k.checks[0], true);
  assert.equal(k.toggle.textContent, '全选本区');
  ui.select(k.checks[1], true);
  assert.equal(k.toggle.textContent, '取消本区');
  assert.equal(ui.count(), '已选 3 / 3');
  k.toggle.onclick();
  assert.deepEqual(ui.region(0).checks.map(c => c.checked), [false, false]);
  assert.equal(ui.region(1).checks[0].checked, true);
  assert.equal(ui.count(), '已选 1 / 3');
});

test('全选本区后手动取消一只，区域按钮立即恢复全选而非误清其余选中目标', async () => {
  const ui = await fixture();
  ui.region(0).toggle.onclick();
  const k = ui.region(0);
  assert.equal(k.toggle.textContent, '取消本区');
  ui.select(k.checks[0], false);
  assert.equal(k.toggle.textContent, '全选本区');
  assert.equal(ui.count(), '已选 1 / 3');
  k.toggle.onclick();
  assert.deepEqual(ui.region(0).checks.map(c => c.checked), [true, true]);
  assert.equal(ui.region(0).toggle.textContent, '取消本区');
  assert.equal(ui.region(1).checks[0].checked, false);
  assert.equal(ui.count(), '已选 2 / 3');
});
