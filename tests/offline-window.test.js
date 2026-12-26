const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const page = 'chrome-extension://' + 'a'.repeat(32) + '/offline.html';
const tick = () => new Promise(resolve => setImmediate(resolve));
function harness(stored = {}) {
  const listeners = {}, updates = [], reads = [];
  const event = name => ({ addListener(fn) { (listeners[name] ||= []).push(fn); } });
  const tabs = new Map([[1, { id: 1, windowId: 10, url: 'https://pokecatch-online.app/' }],
    [2, { id: 2, windowId: 20, openerTabId: 1, url: 'about:blank' }]]);
  const windows = new Map([[20, { id: 20, type: 'popup', state: 'normal', tabs: [{ id: 2 }] }]]);
  const chrome = {
    runtime: { id: 'a'.repeat(32), getURL: file => page.replace('offline.html', file),
      getManifest: () => require('../manifest.json'), onMessage: event('message') },
    storage: { session: { get: async key => key ? { [key]: stored[key] } : { ...stored },
      set: async data => Object.assign(stored, structuredClone(data)), remove: async key => { delete stored[key]; } } },
    tabs: { onRemoved: event('removed'), onUpdated: event('updated'), get: async id => {
      reads.push(id); if (!tabs.has(id)) throw new Error('标签已关闭'); return { ...tabs.get(id) };
    } },
    windows: { get: async id => {
      if (!windows.has(id)) throw new Error('窗口已关闭'); return { ...windows.get(id) };
    }, update: async (id, change) => {
      updates.push({ id, ...change }); Object.assign(windows.get(id), change);
    } }
  };
  const ctx = vm.createContext({ chrome });
  vm.runInContext(fs.readFileSync(path.join(root, 'offline-window-background.js'), 'utf8'), ctx);
  const sender = { id: chrome.runtime.id, url: page, frameId: 3, tab: { id: 2 } };
  function send(message = { type: 'pcg-offline-window-register' }, from = sender) {
    return new Promise(resolve => {
      const result = listeners.message[0](message, from, resolve);
      if (result !== true) resolve(undefined);
    });
  }
  async function emit(name, ...args) { for (const fn of listeners[name] || []) fn(...args); await tick(); }
  return { chrome, listeners, tabs, windows, updates, reads, stored, send, sender, emit };
}

test('来源关闭时只恢复自己的最小化预测窗，记录先消费，主动切走不再抢焦点', async () => {
  const h = harness();
  assert.equal(await h.send({ type: 'pcg-offline-window-register', windowId: 999, sourceId: 999 }), true);
  assert.deepEqual(Object.values(h.stored), [{ tabId: 2, sourceId: 1, windowId: 20 }]);
  h.windows.get(20).state = 'minimized';
  h.tabs.delete(1);
  await h.emit('removed', 1);
  assert.deepEqual(h.updates, [{ id: 20, state: 'normal', focused: true }]);
  assert.equal(h.stored['pcg.offlineWindow.v1.2'].sourceId,null);
  await h.emit('removed', 1); await h.emit('removed', 99);
  assert.equal(h.updates.length, 1);
  assert.equal(h.listeners.focusChanged, undefined);
});

test('正常与最大化预测窗保持尺寸状态，仅在来源关闭时前置', async () => {
  for (const state of ['normal', 'maximized']) {
    const h = harness(); h.windows.get(20).state = state;
    assert.equal(await h.send(), true);
    await h.emit('removed', 99); assert.equal(h.updates.length, 0);
    await h.emit('removed', 1);
    assert.deepEqual(h.updates, [{ id: 20, focused: true }]);
    assert.equal(h.windows.get(20).state, state);
  }
});

test('会话记录跨后台重启，多个来源只恢复对应观察窗且保留其他会话数据', async () => {
  const h = harness({ 'pcg.install.ticket': { keep: true } });
  await h.send();
  const restarted = harness(h.stored);
  restarted.stored['pcg.offlineWindow.v1.9'] = { tabId: 9, sourceId: 8, windowId: 90 };
  await restarted.emit('removed', 1);
  assert.equal(restarted.updates.length, 1);
  assert.ok(restarted.stored['pcg.offlineWindow.v1.9']);
  assert.deepEqual(restarted.stored['pcg.install.ticket'], { keep: true });
});

test('拒绝伪造发送者、顶层页面、其他扩展页和无标签请求，不读取任意窗口', async () => {
  const h = harness();
  for (const change of [{ id: 'other' }, { url: 'https://pokecatch-online.app/' },
    { url: page + '?other' }, { frameId: 0 }, { tab: null }]) {
    assert.notEqual(await h.send(undefined, { ...h.sender, ...change }), true);
  }
  assert.equal(await h.send({ type: 'other' }), undefined);
  assert.deepEqual(h.stored, {}); assert.deepEqual(h.reads, []);
});

test('仅登记独立 popup，拒绝不存在来源、非游戏来源、待跳转和同窗标签', async () => {
  for (const mode of ['missing', 'foreign', 'pending-source', 'same', 'normal', 'multiple', 'pending-popup', 'no-opener']) {
    const h = harness();
    if (mode === 'missing') h.tabs.delete(1);
    if (mode === 'foreign') h.tabs.get(1).url = 'https://pokecatch-online.app.evil.test/';
    if (mode === 'pending-source') h.tabs.get(1).pendingUrl = 'https://evil.test/';
    if (mode === 'same') h.tabs.get(1).windowId = 20;
    if (mode === 'normal') h.windows.get(20).type = 'normal';
    if (mode === 'multiple') h.windows.get(20).tabs.push({ id: 3 });
    if (mode === 'pending-popup') h.tabs.get(2).pendingUrl = 'https://evil.test/';
    if (mode === 'no-opener') delete h.tabs.get(2).openerTabId;
    assert.equal(await h.send(), false, mode);
    assert.deepEqual(h.stored, {}); assert.deepEqual(h.updates, []);
  }
});

test('预测窗先关闭、被移动或导航后不再恢复；窗口API失败不影响其他事件', async () => {
  for (const mode of ['closed', 'moved', 'navigated', 'window-gone', 'multiple']) {
    const h = harness(); await h.send();
    if (mode === 'closed') { h.tabs.delete(2); await h.emit('removed', 2); }
    if (mode === 'moved') h.tabs.get(2).windowId = 90;
    if (mode === 'navigated') await h.emit('updated', 2, { status: 'loading' });
    if (mode === 'window-gone') h.windows.delete(20);
    if (mode === 'multiple') h.windows.get(20).tabs.push({ id: 3 });
    await h.emit('removed', 1);
    assert.deepEqual(h.updates, [], mode); assert.deepEqual(h.stored, {});
  }
});

test('登记与关闭事件串行处理，重复装载不产生多次恢复', async () => {
  const h = harness();
  const first = h.send(), second = h.send();
  const close = h.emit('removed', 1);
  assert.equal(await first, true); assert.equal(await second, true); await close;
  assert.equal(h.updates.length, 1); assert.equal(h.stored['pcg.offlineWindow.v1.2'].sourceId,null);
  await h.emit('removed', 2); assert.deepEqual(h.stored, {});
});

test('扩展界面与后台集成：空白及 Blob 观察窗用相同登记协议，不传任何游戏数据', async () => {
  for (const url of ['about:blank', 'blob:https://pokecatch-online.app/unique']) {
    const h = harness(), note = {}; h.tabs.get(2).url = url;
    h.chrome.runtime.sendMessage = message => {
      assert.deepEqual(JSON.parse(JSON.stringify(message)), { type: 'pcg-offline-window-register' });
      return h.send(message);
    };
    vm.runInNewContext(fs.readFileSync(path.join(root, 'offline-window.js'), 'utf8'), {
      chrome: h.chrome, document: { getElementById: () => note }
    });
    await tick(); assert.match(note.textContent, /自动恢复并前置一次/);
    await h.emit('removed', 1); assert.equal(h.updates.length, 1);
  }
});

test('窗口管理不可用或登记失败时保留手动流程，异常不阻塞界面', async () => {
  for (const mode of ['missing', 'rejected', 'false']) {
    const note = { textContent: '请保留独立预测窗' };
    vm.runInNewContext(fs.readFileSync(path.join(root, 'offline-window.js'), 'utf8'), {
      chrome: mode === 'missing' ? {} : { runtime: { sendMessage: () => mode === 'rejected'
        ? Promise.reject(new Error('已卸载')) : Promise.resolve(false) } },
      document: { getElementById: () => note }
    });
    await tick();
    assert.match(note.textContent, mode === 'false' ? /任务栏找回/ : /请保留/);
  }
});

test('通用继续入口查询：手动预测打开中、登记后和关闭来源后都让位；预测窗关闭才放行', async () => {
  const h = harness(), game = {...h.sender, frameId:0, url:h.tabs.get(1).url, tab:{id:1}};
  const can = () => h.send({type:'pcg-title-continue-idle'}, game);
  assert.equal(await can(), true);
  assert.equal(await h.send({type:'pcg-offline-window-starting'}, game), true);
  assert.equal(await can(), false);
  await h.send(); assert.equal(await can(), false);
  await h.emit('removed',1); assert.equal(await can(), false);
  await h.emit('removed',2); assert.equal(await can(), true);
  h.chrome.runtime.getContexts = async () => [{contextType:'TAB'}]; assert.equal(await can(),false);
  assert.equal(await h.send({type:'pcg-title-continue-idle'},{...game,frameId:1}),undefined);
});

test('遗留关闭预测窗的会话标记自动清理；新继续检测不会永久停止',async()=>{
  const h=harness({'pcg.offlineWindow.v1.27':{tabId:27,windowId:90,sourceId:null}});
  const game={...h.sender,frameId:0,url:h.tabs.get(1).url,tab:{id:1}};
  assert.equal(await h.send({type:'pcg-title-continue-idle'},game), true);
  assert.deepEqual(h.stored,{});
});
