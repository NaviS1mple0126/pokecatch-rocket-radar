// 通过游戏内真实 update-ui.bind 入口验证更新提醒与其它HUD层竞争，全部消息/DOM为合成夹具。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const installed = 'pcg.notes.installed.4.10.1', snooze = 'pcg.notes.remind.4.10.2';
const flush = async () => { for (let i = 0; i < 4; i++) await new Promise(resolve => setImmediate(resolve)); };

function fixture({ openLayer, available = false, seen = false, delayInstalled = false } = {}) {
  const elements = new Map(), handlers = new Map(), observed = new Map(), writes = [], messages = [];
  const saved = seen ? { [installed]: true } : {};
  let focus = null, releaseInstalled;
  const wait = delayInstalled ? new Promise(resolve => { releaseInstalled = resolve; }) : null;
  let hold = delayInstalled;
  function node(selector) {
    if (!elements.has(selector)) {
      const el = { selector, hidden: ['#pc-release', '#pc-offline-guide', '#pc-padding-options'].includes(selector),
        open: false, inert: false, disabled: false, dataset: {}, setAttribute() {}, scrollTop: 90,
        focus() { focus = el; }, getClientRects() { return el.hidden ? [] : [{}]; },
        closest(sel) { return sel === '[hidden]' && el.hidden ? el : null; }
      };
      elements.set(selector, el);
    }
    return elements.get(selector);
  }
  const document = { hidden: false, get activeElement() { return focus; },
    addEventListener(event, fn) { handlers.set(event, fn); } };
  const modal = node('#pc-release'), close = node('#pc-release-close'), next = node('#pc-update-next'), check = node('#pc-update-check');
  modal.querySelectorAll = () => node('#pc-update-controls').hidden ? [close, next] : [close, check, next];
  modal.contains = element => [close, check, next].includes(element);
  const layer = openLayer ? node('#pc-' + openLayer) : null;
  if (layer) {
    if (openLayer === 'offline-guide') layer.hidden = false;
    else { layer.open = true; layer.hidden = false; }
    layer.focus();
  }
  node('#pc-offline-guide-close').click = () => { node('#pc-offline-guide').hidden = true; };
  const state = { current: '4.10.1', version: available ? '4.10.2' : '4.10.1', available, bundle: available ? { url: 'test' } : null, notes: '测试说明' };
  const c = vm.createContext({ document, Date, setTimeout, clearTimeout, chrome: {
    runtime: { getManifest: () => ({ version: '4.10.1' }), sendMessage: async message => {
      messages.push(message.type); return message.type === 'pcg-update-notes' ? '火箭队 4.10.1\n- 测试日志' : state;
    } },
    storage: { local: {
      async get(key) { if (key === installed && hold) { hold = false; await wait; } return { [key]: saved[key] }; },
      async set(record) { Object.assign(saved, record); writes.push(record); }
    }, onChanged: { addListener() {} } }
  }, MutationObserver: class { constructor(fn) { this.fn = fn; } observe(el) { observed.set(el, this.fn); } } });
  c.window = c;
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../update-ui.js'), 'utf8'), c);
  c.PCG_UPDATE_UI.bind({ querySelector: node });
  return { node, layer, writes, saved, messages, releaseInstalled,
    get focus() { return focus; },
    changeLayer(name, open) {
      const el = node('#pc-' + name);
      if (name === 'offline-guide') el.hidden = !open;
      else { el.open = open; el.hidden = false; }
      observed.get(el)?.();
    },
    key(key, shiftKey = false) {
      const e = { key, shiftKey, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; } };
      handlers.get('keydown')(e);
      return e;
    }
  };
}

test('更新日志在路闪设置关闭后才自动显示，不抢焦点、不提前标记已读，Escape只关闭更新层', async () => {
  const f = fixture({ openLayer: 'road-settings' });
  await flush();
  assert.equal(f.node('#pc-release').hidden, true);
  assert.equal(f.focus, f.layer);
  assert.equal(f.writes.length, 0);
  assert.equal(f.messages.includes('pcg-update-notes'), false);
  f.changeLayer('road-settings', false); await flush();
  assert.equal(f.node('#pc-release').hidden, false);
  assert.equal(f.node('#pc-release-title').textContent, '更新日志 · v4.10.1');
  assert.equal(f.saved[installed], true);
  assert.equal(f.node('#pc-update-controls').hidden, true);
  assert.equal(f.node('#pc-header').inert, true);
  assert.equal(f.node('#pc-body').inert, true);
  assert.equal(f.node('.pc-nav').inert, true);
  assert.equal(f.node('.pc-update-card').scrollTop, 0);
  assert.equal(f.node('.pc-update-scroll').scrollTop, 0);
  assert.equal(f.focus, f.node('#pc-update-next'));
  const e = f.key('Escape'); assert.equal(e.stopped, true); assert.equal(e.prevented, true);
  assert.equal(f.node('#pc-release').hidden, true);
  assert.equal(f.node('#pc-header').inert, false);
  assert.equal(f.node('#pc-body').inert, false);
  assert.equal(f.focus, f.layer);
});

test('新版提醒遇离线手册延后，详情按键和滚动复位，Tab焦点仅留在顶层并恢复先前inert', async () => {
  const f = fixture({ openLayer: 'offline-guide', available: true, seen: true });
  await flush();
  assert.equal(f.node('#pc-release').hidden, true);
  assert.equal(f.saved[snooze], undefined);
  f.node('#pc-body').inert = true;
  f.changeLayer('offline-guide', false); await flush();
  assert.equal(f.node('#pc-release-title').textContent, '插件有新版本');
  assert.ok(f.saved[snooze] > Date.now());
  assert.equal(f.node('#pc-update-controls').hidden, true);
  f.node('.pc-update-card').scrollTop = 500;
  f.node('.pc-update-scroll').scrollTop = 600;
  f.node('#pc-update-next').onclick();
  assert.equal(f.node('#pc-release-title').textContent, '插件更新');
  assert.equal(f.node('#pc-update-controls').hidden, false);
  assert.equal(f.node('.pc-update-card').scrollTop, 0);
  assert.equal(f.node('.pc-update-scroll').scrollTop, 0);
  assert.equal(f.focus, f.node('#pc-update-check'));
  f.node('#pc-update-next').focus(); assert.equal(f.key('Tab').prevented, true);
  assert.equal(f.focus, f.node('#pc-release-close'));
  assert.equal(f.key('Tab', true).prevented, true); assert.equal(f.focus, f.node('#pc-update-next'));
  f.key('Escape');
  assert.equal(f.node('#pc-header').inert, false);
  assert.equal(f.node('#pc-body').inert, true);
  assert.equal(f.node('.pc-nav').inert, false);
});

test('异步读取日志期间又打开运行详情也不弹；关闭后重试；手动更新入口正常且可主动切层', async () => {
  const f = fixture({ delayInstalled: true });
  await flush();
  f.changeLayer('padding-options', true);
  f.releaseInstalled(); await flush();
  assert.equal(f.node('#pc-release').hidden, true);
  assert.equal(f.writes.length, 0);
  f.changeLayer('padding-options', false); await flush();
  assert.equal(f.node('#pc-release').hidden, false);
  assert.equal(f.saved[installed], true);
  f.key('Escape'); await flush();
  f.changeLayer('road-settings', true);
  f.node('#pc-update-open').onclick();
  assert.equal(f.node('#pc-road-settings').open, false);
  assert.equal(f.node('#pc-release-title').textContent, '插件更新');
  assert.equal(f.node('#pc-update-controls').hidden, false);
  await f.node('#pc-update-check').onclick();
  assert.ok(f.messages.includes('pcg-update-check'));
  f.key('Escape');
  assert.equal(f.node('#pc-release').hidden, true);
});
