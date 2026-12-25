const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto, createHash } = require('node:crypto');
const policy = require('../update-policy.js');
const project = path.resolve(__dirname, '..');
const zip = Buffer.from([80, 75, 3, 4, 1, 2, 3, 4]);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const state = () => ({ available: true, version: '9.0.0', digest: hash(zip), bytes: zip.length,
  download: policy.RELEASES + '/download/v9.0.0/rocket-team-9.0.0.zip',
  bundle: { url: 'unused' }, notes: '<img> 只作文本显示' });
const tick = () => new Promise(resolve => setImmediate(resolve));

// 加载真实安装页脚本与下载器；浏览器 API 与 DOM 仅记录边界动作。
async function page(options = {}) {
  const elements = new Map(), downloads = [], requests = [], tabs = [], blobs = [], timers = [], writes = [];
  const element = id => {
    if (!elements.has(id)) elements.set(id, { hidden: id === 'meter', disabled: true, dataset: {}, textContent: '' });
    return elements.get(id);
  };
  const ctx = vm.createContext({ PCG_UPDATE_POLICY: policy, TextDecoder, TextEncoder, Uint8Array,
    crypto: webcrypto, Blob, AbortSignal, AbortController, Date,
    URL: class extends URL {
      static createObjectURL(blob) { blobs.push(blob); return 'blob:verified-zip'; }
      static revokeObjectURL(url) { assert.equal(url, 'blob:verified-zip'); }
    },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); },
    fetch: async (url, init) => {
      requests.push({ url, init });
      if (options.respond) return options.respond(url, init);
      if (options.fetchError) throw Error('网络断开');
      return { ok: true, url: options.redirect || url, body: new ReadableStream({ start(controller) {
        controller.enqueue(options.bytes || zip); controller.close();
      } }) };
    },
    document: { getElementById: element, body: { append() {} }, createElement: tag => {
      assert.equal(tag, 'a');
      return { click() { downloads.push({ name: this.download, url: this.href }); }, remove() {} };
    } },
    navigator: { userAgent: options.ua || 'Android Chrome/130', locks: { request: async (name, flags, fn) => fn({}) } },
    indexedDB: { open() { writes.push('indexedDB'); throw Error('未保存目录'); } },
    location: { hash: '', pathname: '/installer.html' }, history: { replaceState() {} },
    chrome: {
      runtime: { getManifest: () => ({ version: '1.4.2', optional_host_permissions: ['https://github.com/*'] }),
        sendMessage: async msg => ({ ...state(), ...options.state, ...(msg.type === 'pcg-update-verify' ? options.verified : {}) }), reload() { writes.push('reload'); } },
      permissions: { request: () => options.permission ? options.permission() : Promise.resolve(true) },
      tabs: { create: async value => { if (options.tabError) throw Error('禁止内置页'); tabs.push(value.url); } },
      storage: { local: { set: async () => writes.push('storage'), remove: async () => {} } }
    }
  });
  ctx.window = ctx;
  ctx.addEventListener = () => {};
  if (options.directory) ctx.showDirectoryPicker = async () => { throw Error('需要用户选择'); };
  for (const name of ['folder-update.js', 'installer.js']) vm.runInContext(fs.readFileSync(path.join(project, name), 'utf8'), ctx);
  await tick();
  return { ctx, element, downloads, requests, tabs, blobs, timers, writes,
    click: id => element(id).onclick() };
}

test('无目录 API 仍可下载真实校验 ZIP，命名正确，不安装、不重载或写游戏数据', async () => {
  const p = await page();
  assert.equal(p.element('directory-update').hidden, true);
  assert.equal(p.element('apply').hidden, true);
  assert.equal(p.element('download-zip').disabled, false);
  assert.match(p.element('notes').textContent, /<img>/);
  await p.click('download-zip');
  assert.deepEqual(p.downloads, [{ name: '火箭队-9.0.0.zip', url: 'blob:verified-zip' }]);
  assert.deepEqual(Buffer.from(await p.blobs[0].arrayBuffer()), zip);
  assert.equal(p.requests[0].url, state().download);
  assert.equal(p.requests[0].init.credentials, 'omit');
  assert.equal(p.element('progress').value, 100);
  assert.equal(p.element('stage').textContent, '安装包已校验');
  assert.match(p.element('status').textContent, /请求浏览器保存.*下载记录.*手动导入/);
  assert.deepEqual(p.writes, []);
  assert.equal(p.timers[0].ms, 60000);
  p.timers[0].fn();
});

test('拒绝下载权限不发请求，按钮恢复；连点仅下载一次', async () => {
  let allow, calls = 0;
  const p = await page({ permission: () => { calls++; return new Promise(resolve => { allow = resolve; }); } });
  const first = p.click('download-zip');
  await p.click('download-zip');
  assert.equal(calls, 1);
  assert.equal(p.element('download-zip').disabled, true);
  allow(false); await first;
  assert.equal(p.requests.length, 0);
  assert.equal(p.element('download-zip').disabled, false);
  assert.match(p.element('status').textContent, /需要允许/);
  const retry = p.click('download-zip'); allow(true); await retry;
  assert.equal(p.downloads.length, 1);
});

test('网络故障、摘要篡改、截断、超长和未知跳转不能导出，失败后允许重试', async () => {
  for (const options of [{ fetchError: true }, { state: { digest: 'a'.repeat(64) } },
    { bytes: zip.subarray(1) }, { bytes: Buffer.concat([zip, zip]) }, { redirect: 'https://evil.example/file.zip' },
    { bytes: Buffer.from('not zip!'), state: { digest: hash(Buffer.from('not zip!')) } }]) {
    const p = await page(options);
    await p.click('download-zip');
    assert.equal(p.downloads.length, 0);
    assert.equal(p.element('download-zip').disabled, false);
    assert.match(p.element('status').textContent, /下载未完成/);
    assert.deepEqual(p.writes, []);
  }
});

test('缺失摘要、错误来源、非新版和不完整大小在下载前拒绝', async () => {
  for (const invalid of [{ digest: '' }, { download: 'https://evil.example/x.zip' },
    { available: false }, { bytes: 0 }, { bytes: 1.1 }, { bytes: 41 * 1024 * 1024 }, { message: '检查失败' }]) {
    const p = await page({ state: invalid });
    assert.equal(p.element('download-zip').disabled, true);
    await p.click('download-zip');
    assert.equal(p.requests.length, 0);
  }
  const p = await page({ state: { version: '1.4.2', download: policy.RELEASES + '/download/v1.4.2/rocket-team-1.4.2.zip' } });
  await p.click('download-zip');
  assert.equal(p.requests.length, 0);
});

test('扩展管理只打开固定内置地址，被浏览器拒绝时显示菜单指引', async () => {
  for (const [ua, expected] of [['Android Chrome/130', 'chrome://extensions/'], ['Android EdgA/130', 'edge://extensions/']]) {
    const p = await page({ ua }); await p.click('extensions');
    assert.deepEqual(p.tabs, [expected]);
  }
  const p = await page({ tabError: true }); await p.click('extensions');
  assert.match(p.element('status').textContent, /浏览器菜单.*扩展程序/);
});

test('桌面继续提供目录更新，缺少文件 bundle 时仍保留 ZIP 下载', async () => {
  const p = await page({ directory: true });
  assert.equal(p.element('directory-update').hidden, false);
  assert.equal(p.element('choose').disabled, false);
  assert.equal(p.element('download-zip').disabled, false);
  const zipOnly = await page({ directory: true, state: { bundle: null } });
  assert.equal(zipOnly.element('directory-update').hidden, true);
  assert.equal(zipOnly.element('download-zip').disabled, false);
  await zipOnly.click('download-zip');
  assert.equal(zipOnly.downloads.length, 1);
});

test('游戏内更新入口按目录能力显示下载指引，电脑保留一键安装文案', async () => {
  for (const directory of [false, true]) {
    const nodes = new Map();
    const node = id => {
      if (!nodes.has(id)) nodes.set(id, { hidden: ['#pc-panel','#pc-release','#pc-offline-guide','#pc-padding-options'].includes(id), dataset: {}, setAttribute() {}, focus() {} });
      return nodes.get(id);
    };
    const ctx = vm.createContext({
      chrome: { runtime: { getManifest: () => ({ version: '1.4.2' }), sendMessage: async message =>
        message.type === 'pcg-update-install' ? true : state() },
      storage: { local: { get: async () => ({}) }, onChanged: { addListener() {} } } },
      document: { hidden: false, addEventListener() {} }, MutationObserver: class { observe() {} },
      setTimeout, clearTimeout, Date
    });
    ctx.window = ctx;
    if (directory) ctx.showDirectoryPicker = () => {};
    vm.runInContext(fs.readFileSync(path.join(project, 'update-ui.js'), 'utf8'), ctx);
    ctx.PCG_UPDATE_UI.bind({ querySelector: node });
    await tick();
    assert.equal(node('#pc-release-go').textContent, (directory ? '一键安装' : '下载更新') + ' v9.0.0');
    assert.match(node('#pc-update-tip').textContent, directory ? /选择插件目录/ : /ZIP.*手动导入/);
    node('#pc-update-open').onclick();
    await node('#pc-release-go').onclick({ isTrusted: true });
    assert.match(node('#pc-update-status').textContent, directory ? /安装页/ : /下载 ZIP.*导入/);
  }
});


test('手机 ZIP 下载从 Release 故障、Pages 错摘要及 raw 重定向切到固定 CDN，未扩大扩展权限', async () => {
  const sources = policy.assetSources('9.0.0', 'zip');
  const p = await page({ respond: async (url, init) => {
    const n = sources.indexOf(url);
    assert.equal(init.redirect, n === 0 ? 'follow' : 'error');
    if (n === 0) throw Error('timeout');
    return { ok: true, url: n === 2 ? 'https://evil.example/redirect' : url,
      body: new Blob([n === 1 ? Buffer.alloc(zip.length) : zip]).stream() };
  } });
  await p.click('download-zip');
  assert.deepEqual(p.requests.map(r => r.url), sources.slice(0, 4));
  assert.deepEqual(Buffer.from(await p.blobs[0].arrayBuffer()), zip);
  assert.equal(p.downloads.length, 1);
  const manifest = require('../manifest.json');
  assert.ok(![...manifest.host_permissions, ...manifest.optional_host_permissions].some(x => x.includes('jsdelivr')));
});

test('固定镜像不能给出官方版本信息、替换版本路径、携带凭据或跳回同主机任意路径', () => {
  const urls = policy.assetSources('4.10.4', 'json');
  assert.equal(urls.length, 6);
  for (const url of urls) {
    assert.match(url, /v4\.10\.4\/rocket-team-4\.10\.4\.json$/);
    assert.ok(policy.assetDestination(url, url));
    assert.ok(!policy.assetDestination(url, url + '?override'));
    assert.ok(!policy.assetDestination(url, url.replace('4.10.4', '4.10.3')));
  }
  for (const url of urls.slice(1)) assert.ok(!policy.assetDestination(url, 'https://objects.githubusercontent.com/bin'));
  assert.ok(!policy.assetDestination(urls[0], 'https://user@objects.githubusercontent.com/bin'));
  assert.ok(!policy.SOURCES.some(url => /jsdelivr/.test(url)));
  assert.throws(() => policy.assetSources('../', 'json'));
  assert.throws(() => policy.assetSources('4.10.4', 'js'));
});

test('已打开的页面不能用旧版缓存授权：正式源失联或摘要、版本改变均零下载', async () => {
  for (const verified of [{ message: '官方源失联' }, { version: '9.1.0' }, { digest: '0'.repeat(64) }]) {
    const p = await page({ verified });
    assert.equal(p.element('download-zip').disabled, false);
    await p.click('download-zip');
    assert.deepEqual(p.requests, []);
    assert.deepEqual(p.downloads, []);
    assert.match(p.element('status').textContent, /失联|已变化/);
  }
});
