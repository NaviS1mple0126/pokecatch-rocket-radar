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

test('后台拒绝旧观察窗登记、开始请求；不读取、关闭或聚焦游戏窗口', async()=>{
 const h=harness(),game={...h.sender,frameId:0,url:h.tabs.get(1).url,tab:{id:1}};
 assert.equal(await h.send(),false);
 assert.equal(await h.send({type:'pcg-offline-window-starting'},game),false);
 assert.equal(await h.send({type:'pcg-title-continue-idle'},game),true);
 assert.deepEqual(h.stored,{});assert.deepEqual(h.reads,[]);assert.deepEqual(h.updates,[]);
 assert.equal(h.listeners.removed,undefined);assert.equal(h.listeners.updated,undefined);
});
test('旧标记不永久阻塞标题继续，清理只针对旧观察窗记录',async()=>{
 const h=harness({'pcg.offlineWindow.v1.27':{tabId:27,windowId:90,sourceId:null},'pcg.predictionOpening.v1.42':Date.now()+30000,'pcg.install.ticket':{keep:true}});
 const game={...h.sender,frameId:0,url:h.tabs.get(1).url,tab:{id:1}};
 h.chrome.runtime.getContexts=async()=>[{contextType:'TAB'}];
 assert.equal(await h.send({type:'pcg-title-continue-idle'},game),true);
 assert.deepEqual(h.stored,{'pcg.install.ticket':{keep:true}});
 assert.equal(await h.send({type:'pcg-title-continue-idle'},{...game,frameId:1}),undefined);
 assert.deepEqual(h.reads,[]);assert.deepEqual(h.updates,[]);
});
