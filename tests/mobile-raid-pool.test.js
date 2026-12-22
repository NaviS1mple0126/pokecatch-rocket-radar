const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('自动版关闭且未持有任务时，不解除手动预测的暂停', async () => {
  const events = [];
  const context = { setInterval() {}, setTimeout, clearTimeout,
    chrome: { storage: { local: { get: async key => ({ [key]: null }) } } },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    dispatchEvent: event => events.push(event) };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../offline-auto-v2.js'), 'utf8'), context);
  await context.PCG_OFFLINE_AUTO_V2_API.tick();
  assert.equal(events.length, 0, '未拥有暂停权时不能发送解除暂停事件');
});

function harness(fetcher) {
  const requests = [];
  class Worker {
    postMessage() { queueMicrotask(() => this.onmessage({ data: { result: true } })); }
    terminate() {}
  }
  const context = { URL, Blob, AbortController, setTimeout, clearTimeout, Worker,
    navigator: { hardwareConcurrency: 2 }, matchMedia: () => ({ matches: true }),
    location: { origin: 'https://pokecatch-online.app' },
    document: { scripts: [{ src: 'https://pokecatch-online.app/bundle/app.abcdef.js' }] },
    performance: { getEntriesByType: () => [] }, chrome: { runtime: { getURL: p => 'chrome-extension://test/' + p } },
    fetch: async (url, options) => {
      requests.push({ url, options });
      if (url.startsWith('chrome-extension://')) return { ok: true, text: async () => '' };
      return fetcher(url, options);
    }
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../raid-pool.js'), 'utf8'), context);
  return { api: context.PCG_RAID_POOL, requests };
}

test('手机缓存缺失时匿名读取当前同源构建，成功后复用，不请求首页或账号接口', async () => {
  const h = harness(async (_, options) => {
    if (options.cache === 'only-if-cached') throw Error('手机缓存被回收');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    return { ok: true, text: async () => 'new Proxy(Object.create(null),{})' };
  });
  await h.api.pool('{}', true);
  h.api.disposePool();
  await h.api.pool('{}', true);
  h.api.disposePool();
  const remote = h.requests.filter(r => r.url.startsWith('https:'));
  assert.equal(remote.length, 2);
  assert.ok(remote.every(r => r.url === 'https://pokecatch-online.app/bundle/app.abcdef.js'));
});

test('缓存命中时不联网；下载不兼容资源不创建可用模拟池', async () => {
  const cached = harness(async (_, options) => {
    assert.equal(options.cache, 'only-if-cached');
    return { ok: true, text: async () => 'new Proxy(Object.create(null),{})' };
  });
  await cached.api.pool('{}', true);
  cached.api.disposePool();
  assert.equal(cached.requests.filter(r => r.url.startsWith('https:')).length, 1);
  const invalid = harness(async () => ({ ok: true, text: async () => '<html>错误页面</html>' }));
  await assert.rejects(invalid.api.pool('{}', true), /格式不兼容/);
});
