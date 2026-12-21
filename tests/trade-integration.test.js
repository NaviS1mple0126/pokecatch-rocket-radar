const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { load, save, freeze, root } = require('./helpers.cjs');

test('切换交换页显示待退回与新方案，切回路闪保留追踪选择', () => {
  const nodes = new Map(), timers = [], forbidden = () => { throw new Error('不得操作交换或写入游戏数据'); };
  function element(id) {
    const attrs = {};
    const el = { id, style: {}, dataset: {}, rows: [], children: [], scrollTop: 0, classList: { contains: () => false, toggle() {} },
      setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: k => attrs[k], querySelectorAll: () => el.rows,
      appendChild(child) { el.children.push(child); child.remove = () => { el.children = el.children.filter(row => row !== child); }; return child; },
      append(...children) { children.forEach(child => el.appendChild(child)); },
      get firstElementChild() { return el.children[0]; },
      get innerHTML() { return el.html || ''; },
      set innerHTML(value) {
        el.html = value;
        if (id === 'pc-list') el.rows = Array.from(value.matchAll(/data-id="(\d+)" aria-pressed="(true|false)"/g), m => ({ dataset: { id: m[1] }, active: m[2] === 'true' }));
        else for (const m of value.matchAll(/id="([^"]+)"/g)) if (!nodes.has(m[1])) nodes.set(m[1], element(m[1]));
      }
    };
    return el;
  }
  const document = { getElementById: id => nodes.get(id), createElement: () => element('host'), body: { appendChild: el => nodes.set(el.id, el) } };
  const ctx = load({ document, addEventListener() {}, setInterval: cb => timers.push(cb), localStorage: { setItem: forbidden }, sessionStorage: { setItem: forbidden }, fetch: forbidden });
  const now = Date.now();
  const s = freeze(save({ worldReset1912: 1, mons: [{ uid: 'available', id: 19, shiny: true, level: 50 }], money: 2000000,
    team: [], dex: { 13: { n: 1 } },
    worldOuts: [{ id: 'world-test', world: true, no: true, mon: { id: 1, uid: 'pending', shiny: true }, want: 4, ready: now - 60000, expires: now + 10800000 }] }));
  let current = s;
  ctx.PCG_SAVE.read = () => current;
  ctx.PCG_CAPTURE_OUTCOME.evaluate = () => ({ state: 'catch', label: '可捕获', weight: 1 });
  ctx.PCG_ROAD_SHINY.scan = () => ({ ready: true, base: 100, merged: [{ gap: 100, tier: 0 }] });
  ctx.PCG_ROUTING.build = () => [{ id: 10, name: '绿毛虫', rate: 255, probability: 1, chId: 0, j: 0, entryK: 200 }];
  ctx.PCG_MAP_ACTIONS.restart = forbidden;
  const before = JSON.stringify(s);
  vm.runInContext(fs.readFileSync(path.join(root, 'content.js'), 'utf8'), ctx);
  const selected = nodes.get('pc-list').rows.find(r => r.active).dataset.id;
  nodes.get('pc-tab-trade').onclick();
  assert.equal(nodes.get('pc-road-panel').hidden, true);
  assert.equal(nodes.get('pc-trade-panel').hidden, false);
  assert.equal(nodes.get('pc-tab-trade').getAttribute('aria-selected'), 'true');
  assert.match(nodes.get('pc-trade-content').innerHTML, /预计到期退回，不计次/);
  assert.match(nodes.get('pc-trade-content').innerHTML, /小拉达/);
  assert.match(nodes.get('pc-trade-content').innerHTML, /独角虫/);
  const quotaLabels = Array.from(nodes.get('pc-trade-content').innerHTML
    .matchAll(/<div><strong>(普通|少见|稀有)<\/strong><b>/g), match => match[1]);
  assert.deepEqual(quotaLabels, ['普通', '少见', '稀有']);
  assert.doesNotMatch(nodes.get('pc-trade-content').innerHTML, /较稀有/);
  const tradeSelect = ctx.PCG_HUD_UI.markup.match(/<select id="pc-trade-tier"[^>]*>([\s\S]*?)<\/select>/)[1];
  assert.deepEqual(Array.from(tradeSelect.matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g),
    match => [match[1], match[2]]), [['all', '全部'], ['0', '普通'], ['1', '少见'], ['2', '稀有']]);
  nodes.get('pc-trade-tier').onchange({ target: { value: '2' } });
  assert.match(nodes.get('pc-trade-content').innerHTML, /暂无合适方案/);
  timers[0]();
  nodes.get('pc-tab-road').onclick();
  assert.equal(nodes.get('pc-road-panel').hidden, false);
  assert.equal(nodes.get('pc-trade-panel').hidden, true);
  assert.equal(nodes.get('pc-list').rows.find(r => r.active).dataset.id, selected);
  current = freeze({ ...s, worldOuts: [] });
  timers.forEach(timer => timer());
  assert.equal(nodes.get('pc-trade-toast-stack').children.length, 0, '缺少入包证据时不得报成功');
  current = freeze({ ...s, worldOuts: [], mons: [...s.mons, { uid: 'received', id: 4, shiny: true }] });
  timers.forEach(timer => timer());
  const toastStack = nodes.get('pc-trade-toast-stack');
  assert.ok(toastStack, '结果提醒容器未挂载');
  assert.equal(toastStack.children.length, 1, '成功结算后应显示一次提醒');
  const toast = toastStack.children[0];
  assert.equal(toast.dataset.outcome, 'success');
  assert.match(toast.children.map(child => child.textContent).join(' '), /火箭队提醒您，本次交换成功/);
  timers.forEach(timer => timer());
  assert.equal(toastStack.children.length, 1, '同一次成功不重复提醒');
  assert.equal(JSON.stringify(s), before);
});

test('没有存档的交换页明确等待，不影响路闪错误展示', () => {
  const html = load().PCG_TRADE_UI.render({ ready: false });
  assert.match(html, /尚未读取到存档/);
});

test('未知报价文字转义且不附加交换操作入口', () => {
  const c = load();
  const html = c.PCG_TRADE_UI.pending({ state: 'unknown', give: 10, want: 13, result: '<img src=x>', detail: '<script>test</script>', ready: 0, expires: 0 }, Date.now());
  assert.ok(html.includes('&lt;img'));
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('onclick'));
});

test('交换面板反映手动撤回、重新发布及到时结算，所有分析与展示保持只读', () => {
  const deny = () => { throw new Error('不得自动交换、联网或修改存档'); };
  const c = load({ fetch: deny, localStorage: { setItem: deny }, Math: Object.assign(Object.create(Math), { random: deny }) });
  const time = Date.parse('2026-12-19T04:00:00Z');
  const old = { id: 'world-old', world: true, no: true, mon: { id: 10, uid: 'busy', shiny: true, level: 50 },
    want: 13, ready: time + 45000, expires: time + 10800000 };
  const s = freeze(save({ worldReset1912: 1, mons: [{ id: 10, uid: 'spare', shiny: true, level: 50 }], money: 900000,
    dex: { 13: { n: 1 } }, worldDay: { d: c.PCG_TRADES.dayKey(time), ns: [1, 0, 0] }, worldOuts: [old] }));
  const original = JSON.stringify(s);
  let state = c.PCG_TRADES.state(s, time), html = c.PCG_TRADE_UI.render(state);
  assert.match(html, /等待到期退回/); assert.match(html, /03:00:00/);
  assert.match(html, /已结算 1 \/ 2/); assert.match(html, /今日挂单占位 1/);
  const withdrawn = freeze({ ...s, worldOuts: [] });
  state = c.PCG_TRADES.state(withdrawn, time + 1000); html = c.PCG_TRADE_UI.render(state);
  assert.equal(state.quotas[0].used, 1); assert.equal(state.quotas[0].available, 1);
  assert.match(html, /暂无已挂报价/); assert.match(html, /每次发布手续费/);
  assert.match(html, /当前余额最多支付/); assert.doesNotMatch(html, /至少成功一次|同概率尝试/);
  const fresh = freeze({ ...withdrawn, worldOuts: [{ ...old, id: 'world-new', no: false }] });
  state = c.PCG_TRADES.state(fresh, time + 2000); html = c.PCG_TRADE_UI.render(state);
  assert.match(html, /预计可匹配，尚未成交/); assert.match(html, /建议保留/);
  html = c.PCG_TRADE_UI.render(c.PCG_TRADES.state(fresh, old.ready));
  assert.match(html, /时间已到，先确认结算/);
  assert.doesNotMatch(html, /建议手动撤回|撤回时间窗口剩余|onclick|data-action|<button/);
  assert.equal(JSON.stringify(s), original);
});

test('待退回与可匹配报价区分展示，未知提示文本保持转义', () => {
  const c = load(), time = Date.parse('2026-12-19T04:00:00Z');
  const base = { world: true, mon: { id: 10, uid: 'x', shiny: true, level: 50 }, want: 13,
    ready: time + 60000, expires: time + 10800000 };
  const s = freeze(save({ worldReset1912: 1, worldOuts: [{ ...base, id: 'accepted' }, { ...base, id: 'returning', no: true }] }));
  const html = c.PCG_TRADE_UI.render(c.PCG_TRADES.state(s, time));
  assert.ok(html.indexOf('data-result="returning"') < html.indexOf('data-result="accepted"'));
  const text = c.PCG_TRADE_UI.pending({ give: 10, want: 13, state: 'unknown', result: '<img>', detail: '<script>',
    guidance: '<iframe>', action: 'review' }, time);
  assert.doesNotMatch(text, /<img>|<script>|<iframe>/);
  assert.match(text, /&lt;iframe&gt;/);
});

test('跨入火爆时段，预报与方案刷新，已挂单仍按匹配时刻核对', () => {
  const c = load(), at = Date.parse('2026-12-19T15:00:00Z');
  const s = freeze(save({ worldReset1912: 1, worldOuts: [{ id: 't', world: true, mon: { id: 10, shiny: true },
    want: 13, ask: 0.4, roll: 0.9, ready: at + 1000, expires: at + 7200000 }] }));
  const render = now => c.PCG_TRADE_UI.render(c.PCG_TRADES.state(s, now));
  assert.match(render(at - 1), /市场平稳/);
  for (const now of [at - 1, at]) {
    const html = render(now);
    assert.match(html, /接取阈值 95%/);
    assert.match(html, /预计可匹配/);
    assert.match(html, /手动撤回不退费/);
    assert.doesNotMatch(html, /发布手续费不退|单次接取|100%/);
  }
  assert.match(render(at), /市场火爆 · 黄金时段/);
  assert.match(render(at), /23:00–00:00/);
});

test('NPC 精简视图区分次日时段并在异常挂单时保留核对提示', () => {
  const c = load(), at = Date.parse('2026-12-19T23:45:00+08:00');
  const s = freeze(save({ worldReset1912: 1, worldOuts: [{ id: 'partial', mon: { id: 10, shiny: true }, want: 13 }] }));
  const render = time => c.PCG_TRADE_UI.render(c.PCG_TRADES.state(s, time));
  const html = render(at);
  assert.match(html, /次日 00:00 <b>冷清/);
  assert.match(html, /未识别到有效的 NPC 挂单/);
  assert.doesNotMatch(html, /玩家|由对方决定|挂单建议|<ol>/);
  assert.doesNotMatch(render(at + 900000), /次日 0[1-6]:00/);
});

test('原生交换条措辞明确区分预计成交、到期退回、发布中和真实结果', () => {
  const { PCG_TRADE_UI: ui } = load();
  const ready = Date.parse('2026-12-19T23:15:00Z');
  const predicted = ui.notice({ state: 'accepted', ready, detail: '不应展示的调试说明' });
  assert.match(predicted.title, /火箭队提醒您，本次交换预计成功/);
  assert.match(predicted.detail, /预计成交时间：.*12\/20.*07:15.*北京时间/);
  assert.doesNotMatch(predicted.detail, /调试|额度|实际结算/);
  assert.doesNotMatch(predicted.title, /本次交换成功/);
  for (const state of ['returning', 'expired']) {
    const message = ui.notice({ state });
    assert.match(message.title, /预计到期退回/);
    assert.match(message.detail, /预计退回时间：待核对/);
  }
  assert.match(ui.notice({ state: 'accepted', phase: 'sending', detail: '等待保存' }).title, /正在发布/);
  assert.match(ui.notice({ state: 'quota' }).title, /次数不足/);
  assert.equal(ui.notice({ state: 'unknown', detail: '缺少参数' }).detail, '');
  assert.match(ui.outcomeNotice({ outcome: 'success', give: 10, want: 13, shiny: true }).title, /本次交换成功/);
  assert.match(ui.outcomeNotice({ outcome: 'restored', give: 10 }).title, /退回或撤回/);
  assert.match(ui.outcomeNotice({ outcome: 'unknown', give: 10 }).title, /结果待确认/);
});

test('原生交换条在页面尚未创建时可更新，数据与浏览器存储保持只读', () => {
  const deny = () => { throw Error('不能写游戏数据或请求交易接口'); };
  const c = load({ document: { getElementById: () => null }, fetch: deny, localStorage: { setItem: deny }, sessionStorage: { setItem: deny } });
  const snapshot = freeze(save({ worldReset1912: 1, worldOuts: [] })), before = JSON.stringify(snapshot);
  const notices = c.PCG_TRADE_PAGE.create();
  notices.update(snapshot);
  notices.update(null);
  assert.equal(JSON.stringify(snapshot), before);
});

test('撤回/退回结果立即移出持续交换清单，实际成功记录继续保留', () => {
  const { PCG_TRADE_PAGE: page } = load(), recent = new Map();
  page.remember(recent, { id: 'withdrawn', outcome: 'restored' }, 1000);
  assert.equal(recent.size, 0);
  page.remember(recent, { id: 'accepted', outcome: 'success', give: 10, want: 13 }, 2000);
  assert.equal(recent.size, 1);
  page.remember(recent, { id: 'accepted', outcome: 'restored' }, 3000);
  assert.equal(recent.size, 0, '同一 ID 后续被识别为退回时移除已有持续记录');
  page.remember(recent, { id: 'pending', outcome: 'unknown' }, 4000);
  assert.equal(recent.get('pending').at, 4000);
});
