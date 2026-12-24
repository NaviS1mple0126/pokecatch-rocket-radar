// 真实 HUD 输入提交、扩展配置持久化及刷新恢复入口；自动抓取引擎仅用记录器，不触发游戏动作。
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./hud-selection-fixture.cjs');
const CFG = 'pcg.offlineAutoCfg.v1';
const flush = () => new Promise(resolve => setImmediate(resolve));
async function fixture(data = {}) {
  const changes = [];
  const storage = { async get(key) { return { [key]: structuredClone(data[key]) }; },
    async set(value) { Object.assign(data, structuredClone(value)); } };
  const h = boot({ storage });
  const get = id => h.elements.get(id);
  get('pc-offline-auto-v2').nextElementSibling = {};
  h.ctx.PCG_OFFLINE_AUTO_V2_API = { setOn: async on => changes.push({ on, limit: data[CFG]?.limit }) };
  await flush();
  const field = get('pc-offline-auto-limit');
  get('pc-offline-auto-cut').value = '8';
  get('pc-offline-auto-v2').checked = false;
  async function edit(value) { field.value = value; field.onchange(); await flush(); }
  return { field, edit, data, changes };
}

test('重抽上限合法0从输入提交到扩展配置、实际调用参数和同配置刷新均保持0', async () => {
  const h = await fixture();
  await h.edit('0');
  assert.equal(h.data[CFG].limit, 0);
  assert.deepEqual(h.changes.at(-1), { on: false, limit: 0 });
  assert.equal(String(h.field.value), '0');
  const next = await fixture(h.data);
  assert.equal(String(next.field.value), '0');
  await next.edit(String(next.field.value));
  assert.equal(next.data[CFG].limit, 0);
});

test('合法正数、边界、整数收敛及空或无效恢复原默认；未提交编辑不会重写配置', async () => {
  const h = await fixture();
  for (const [value, expected] of [['12', 12], ['500', 500], ['900', 500], ['-1', 0], ['3.9', 3], ['', 100], ['   ', 100], ['NaN', 100], ['Infinity', 100]]) {
    await h.edit(value);
    assert.equal(h.data[CFG].limit, expected, value);
    assert.equal(String(h.field.value), String(expected), value);
  }
  h.field.value = '0'; // 尚未触发 change，用户正在输入。
  assert.equal(h.data[CFG].limit, 100);
  assert.equal(h.field.value, '0');
});
