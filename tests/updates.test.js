const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const policy = require('../update-policy.js'), core = require('../updater/core.cjs');
const { pack, metadata } = require('../scripts/package.cjs');
const { verify } = require('../scripts/verify-release.cjs');
const project = path.resolve(__dirname, '..');
function release(version = '1.3.4') {
  const name = 'rocket-team-' + version + '.zip';
  const base = policy.RELEASES + '/download/v' + version + '/' + encodeURIComponent(name);
  return { tag_name: 'v' + version, html_url: policy.RELEASES + '/tag/v' + version, draft: false, prerelease: false,
    assets: [{ name, label: '火箭队-' + version + '.zip', size: 100, browser_download_url: base, digest: 'sha256:' + 'a'.repeat(64) },
      { name: name.replace('.zip', '.json'), label: '火箭队-' + version + '.json', size: 123, digest: 'sha256:' + 'b'.repeat(64),
        browser_download_url: base.replace('.zip', '.json') }], body: '更新说明' };
}
function temp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'rocket-test-')); }

test('版本比较按数字，预发布、未知仓库、缺失ZIP和回退不会自动安装', () => {
  assert.equal(policy.compare('1.10.0', '1.9.9'), 1);
  assert.equal(policy.release(release(), '1.3.3').available, true);
  assert.equal(policy.release(release('1.3.2'), '1.3.3').available, false);
  for (const value of ['1.3', '1.3.4-beta', '01.3.4', '65536.1.1', '../evil']) assert.throws(() => policy.parts(value));
  for (const r of [{ ...release(), prerelease: true }, { ...release(), draft: true }, { ...release(), html_url: 'https://evil.example' },
    { ...release(), assets: [] }, { ...release(), assets: [{ ...release().assets[0], browser_download_url: 'https://evil.example/a.zip' }] }]) assert.throws(() => policy.release(r, '1.3.3'));
});

test('后端检查合并并发并缓存，404说明尚未发布，不读取游戏信息', async () => {
  const handlers = {}, writes = [], requests = []; let value;
  const ctx = { URL, AbortSignal, Date, console, fetch: async (url, options) => {
    requests.push({ url, options }); return { status: 404, ok: false };
  }, chrome: { runtime: { id: 'this-extension', getManifest: () => ({ version: '1.3.3' }),
    onInstalled: { addListener: fn => { handlers.install = fn; } }, onStartup: { addListener() {} },
    onMessage: { addListener: fn => { handlers.message = fn; } } },
  storage: { local: { get: async () => ({ 'pcg.updates.v1': value }), set: async record => { writes.push(record); value = record['pcg.updates.v1']; } } },
  alarms: { create: async () => {}, onAlarm: { addListener: fn => { handlers.alarm = fn; } } } } };
  vm.createContext(ctx);
  ctx.importScripts = file => vm.runInContext(fs.readFileSync(path.join(project, file), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(project, 'update-background.js'), 'utf8'), ctx);
  const send = () => new Promise(resolve => handlers.message({ type: 'pcg-update-check' }, { id: 'this-extension' }, resolve));
  const result = await Promise.all([send(), send()]);
  assert.equal(result[0].status, 'unpublished'); assert.equal(requests.length, 2); assert.equal(writes.length, 1);
  await send(); assert.equal(requests.length, 2);
  assert.deepEqual(requests.map(r => r.url), policy.SOURCES); assert.equal(requests[0].options.credentials, 'omit');
  assert.equal(handlers.message({ type: 'pcg-update-check' }, { id: 'other' }, () => assert.fail()), undefined);
});

test('未知下载主机、超大响应和未知重定向在更新前失败', async () => {
  await assert.rejects(core.download('https://evil.example/x', 100), /未知/);
  await assert.rejects(core.download(policy.SOURCES[0], 5, async () => new Response('too-large-response')), /大小限制/);
  await assert.rejects(core.download(policy.SOURCES[0], 100, async () => new Response(null, { status: 302, headers: { location: 'https://evil.example/x' } })), /重定向/);
});

test('路径穿越、Windows设备名、重复路径与符号链接不能进入更新目标', () => {
  const root = temp();
  for (const name of ['../x.js', '/a.js', 'C:/a.js', 'sandbox/../../x.js', 'icons/NUL.png', 'sandbox/file. ', 'updater\\x.cjs', '.agentdocs/a.md']) {
    assert.throws(() => core.localFile(root, name), /路径|更新该文件/);
  }
  const target = temp(); fs.symlinkSync(target, path.join(root, 'sandbox'), 'junction');
  assert.throws(() => core.localFile(root, 'sandbox/offline.html'), /链接/);
});

test('解压只允许新建或真实空暂存目录，不可通过已有链接或文件落入其他目录', () => {
  const root = temp(), target = temp(), linked = path.join(root, 'linked');
  fs.symlinkSync(target, linked, 'junction');
  assert.throws(() => core.extract('unused.zip', linked), /空的真实目录/);
  fs.writeFileSync(path.join(target, 'keep.js'), 'unchanged');
  assert.throws(() => core.extract('unused.zip', target), /空的真实目录/);
  assert.equal(fs.readFileSync(path.join(target, 'keep.js'), 'utf8'), 'unchanged');
});

test('本地发布包根目录含manifest与完整运行清单，不包含代理文档和测试', { timeout: 30000 }, () => {
  const result = pack(project, temp()), stage = temp();
  core.extract(result.zip, stage);
  const files = core.validate(stage, result.version);
  assert.ok(files.includes('manifest.json')); assert.ok(files.includes('update-background.js')); assert.ok(files.includes('updater/update.cjs'));
  assert.ok(!files.some(f => /agentdocs|^tests\//.test(f)));
  assert.equal(fs.readFileSync(result.checksum, 'utf8').split(' ')[0], core.sha256(fs.readFileSync(result.zip)));
});

test('正式资源按逐文件内容核验，不受 ZIP 注释等压缩元数据影响', { timeout: 30000 }, () => {
  const local = temp(), remote = temp(), result = pack(project, local);
  const base = 'rocket-team-' + result.version;
  const source = fs.readFileSync(result.zip), marker = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
  const end = source.lastIndexOf(marker), comment = Buffer.from('github-actions');
  assert.ok(end >= 0);
  const changed = Buffer.from(source);
  changed.writeUInt16LE(comment.length, end + 20);
  const remoteZip = path.join(remote, base + '.zip');
  fs.writeFileSync(remoteZip, Buffer.concat([changed, comment]));
  fs.writeFileSync(path.join(remote, base + '.zip.sha256'), core.sha256(fs.readFileSync(remoteZip)) + '  ' + base + '.zip\n');
  fs.copyFileSync(result.bundle, path.join(remote, base + '.json'));
  assert.equal(verify(remote, local).files > 50, true);
  const rows = JSON.parse(fs.readFileSync(path.join(remote, base + '.json'), 'utf8'));
  rows[0][1] = Buffer.from('tampered').toString('base64');
  fs.writeFileSync(path.join(remote, base + '.json'), JSON.stringify(rows));
  assert.throws(() => verify(remote, local), /正式运行文件/);
});

test('系统ZIP解压阻止路径穿越和重复文件，不写出临时目录', () => {
  for (const names of [['../escape.js'], ['manifest.json', 'MANIFEST.JSON']]) {
    const dir = temp(), zip = path.join(dir, 'malicious.zip'), stage = path.join(dir, 'stage'); fs.mkdirSync(stage);
    const code = '$ErrorActionPreference="Stop";Add-Type -AssemblyName System.IO.Compression;Add-Type -AssemblyName System.IO.Compression.FileSystem;' +
      '$z=[IO.Compression.ZipFile]::Open($env:PCG_TEST_ARCHIVE,[IO.Compression.ZipArchiveMode]::Create);try{foreach($n in ($env:PCG_TEST_NAMES|ConvertFrom-Json)){$z.CreateEntry($n)|Out-Null}}finally{$z.Dispose()}';
    const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', code], {
      env: { ...process.env, PCG_TEST_ARCHIVE: zip, PCG_TEST_NAMES: JSON.stringify(names) }, windowsHide: true, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.throws(() => core.extract(zip, stage), /解压校验失败/);
    assert.equal(fs.existsSync(path.join(dir, 'escape.js')), false);
  }
});

function stageFixture() {
  const stage = temp();
  const files = {
    'manifest.json': JSON.stringify({ name: '火箭队', manifest_version: 3, version: '1.3.4', content_scripts: [] }),
    'update-policy.js': 'new policy', 'update.cmd': 'new cmd', 'updater/core.cjs': 'new core', 'updater/update.cjs': 'new updater'
  };
  for (const [name, text] of Object.entries(files)) { const dest = path.join(stage, name); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, text); }
  fs.writeFileSync(path.join(stage, 'runtime-files.json'), JSON.stringify({ version: '1.3.4', files: Object.entries(files).map(([name, text]) => ({ path: name, sha256: core.sha256(Buffer.from(text)) })) }));
  const parent = temp(), root = path.join(parent, 'fixed-folder'); fs.mkdirSync(root);
  fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify({ name: '火箭队', manifest_version: 3, version: '1.3.3' }));
  fs.writeFileSync(path.join(root, 'update-policy.js'), 'old policy'); fs.writeFileSync(path.join(root, 'my-notes.txt'), 'keep');
  return { stage, root };
}

test('校验成功才原地替换，额外文件保留、原文件备份；中途失败恢复原版', () => {
  const good = stageFixture(), result = core.apply(good.stage, good.root, '1.3.4');
  assert.equal(JSON.parse(fs.readFileSync(path.join(good.root, 'manifest.json'))).version, '1.3.4');
  assert.equal(fs.readFileSync(path.join(good.root, 'my-notes.txt'), 'utf8'), 'keep');
  assert.equal(fs.readFileSync(path.join(result.backup, 'update-policy.js'), 'utf8'), 'old policy');
  const failed = stageFixture();
  assert.throws(() => core.apply(failed.stage, failed.root, '1.3.4', { beforeCopy: f => { if (f === 'manifest.json') throw new Error('模拟写入失败'); } }), /已恢复/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(failed.root, 'manifest.json'))).version, '1.3.3');
  assert.equal(fs.readFileSync(path.join(failed.root, 'update-policy.js'), 'utf8'), 'old policy');
  assert.equal(fs.existsSync(path.join(failed.root, 'updater/update.cjs')), false);
  const corrupt = stageFixture(); fs.appendFileSync(path.join(corrupt.stage, 'update-policy.js'), 'tampered');
  assert.throws(() => core.apply(corrupt.stage, corrupt.root, '1.3.4'), /校验失败/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(corrupt.root, 'manifest.json'))).version, '1.3.3');
});

test('每五分钟检查，合并手动请求，遇限流保留可信版本且尊重重试时间', async () => {
  const listeners = {}, requests = [], key = 'pcg.updates.v1';
  let now = 1800000000000, value, timer;
  const ctx = { URL, AbortSignal, TextDecoder, Date: { now: () => now }, chrome: {
    runtime: { id: 'radar', getManifest: () => ({ version: '1.3.3' }),
      onInstalled: { addListener: fn => { listeners.start = fn; } }, onStartup: { addListener() {} },
      onMessage: { addListener: fn => { listeners.message = fn; } } },
    storage: { local: { get: async () => ({ [key]: value }), set: async record => { value = record[key]; } } },
    alarms: { create: async (name, options) => { timer = { name, ...options }; },
      onAlarm: { addListener: fn => { listeners.alarm = fn; } } }
  }, fetch: async (url, options) => {
    requests.push({ url, ...options });
    if (requests.length === 2 || requests.length === 3) return new Response(null, { status: 429, headers: { 'Retry-After': '480' } });
    if (requests.length === 4) return new Response(null, { status: 304 });
    return new Response(JSON.stringify(release()), { headers: { etag: 'tag1' } });
  } };
  vm.createContext(ctx);
  ctx.importScripts = file => vm.runInContext(fs.readFileSync(path.join(project, file), 'utf8'), ctx);
  ctx.importScripts('update-background.js');
  const tick = async () => { listeners.alarm(timer); await new Promise(resolve => setImmediate(resolve)); };
  listeners.start();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(timer.periodInMinutes, 5);
  assert.equal(timer.delayInMinutes, 5);
  assert.equal(value.version, '1.3.4');
  now += 300000;
  await tick();
  assert.equal(requests[1].headers['If-None-Match'], 'tag1');
  assert.match(value.message, /限流/);
  assert.equal(value.available, true);
  now += 300000;
  await tick();
  assert.equal(requests.length, 3);
  assert.equal(requests[2].url, policy.SOURCES[1]);
  assert.equal(requests[2].headers['If-None-Match'], undefined);
  now += 300000;
  await tick();
  assert.equal(requests.length, 4);
  assert.equal(value.message, '');
  assert.equal(value.verifiedAt, now);
  assert.equal(value.version, '1.3.4');
});

test('正式版本静态文件可供两个更新器使用，拒绝错误版本、缺失摘要与外部资源', async () => {
  const { latest } = require('../updater/update.cjs');
  const text = metadata({ ...release(), privateValue: 'omit' }, '1.3.4');
  assert.equal(text.includes('omit'), false);
  const info = policy.metadata(text, '1.3.3');
  assert.equal(info.notes, '更新说明');
  assert.equal(info.bundle.hash, 'b'.repeat(64));
  const urls = [];
  assert.deepEqual(await latest('1.3.3', async url => {
    urls.push(url);
    if (urls.length === 1) throw new Error('不可用');
    return Buffer.from(text);
  }), info);
  assert.deepEqual(urls, policy.SOURCES);
  assert.throws(() => metadata(release(), '1.3.5'), /不一致/);
  const broken = release();
  broken.assets[0].digest = '';
  assert.throws(() => metadata(broken, '1.3.4'), /摘要/);
  assert.throws(() => policy.metadata(text.replace('/download/', '/other/'), '1.3.3'), /指定仓库/);
  assert.throws(() => policy.metadata(' '.repeat(131073), '1.3.3'), /大小/);
});

test('新版只刷新一次原游戏页，过期、非更新启动、版本错误和标签变更均跳过', async () => {
  const url = 'https://pokecatch-online.app/', key = 'pcg.reload.v1', refreshed = [];
  let installed, job, tab, tabsSequence;
  const chrome = {
    runtime: { getManifest: () => require('../manifest.json'), getURL: name => 'chrome-extension://test/' + name,
      onInstalled: { addListener: fn => { installed = fn; } }, onStartup: { addListener() {} }, onMessage: { addListener() {} } },
    storage: { local: { get: async name => name === key ? { [key]: job } : {},
      remove: async name => { if (name === key) job = undefined; } } },
    tabs: { get: async id => {
      if (id !== 20) throw Error('标签不存在');
      if (tabsSequence?.length) tab = tabsSequence.shift();
      if (!tab) throw Error('标签不存在'); return tab; },
      reload: async id => refreshed.push(id) },
    alarms: { onAlarm: { addListener() {} }, create: async () => { throw Error('跳过联网'); } }
  };
  const ctx = vm.createContext({ chrome, PCG_UPDATE_POLICY: policy, importScripts() {}, setTimeout: fn => queueMicrotask(fn) });
  vm.runInContext(fs.readFileSync(path.join(project, 'update-background.js'), 'utf8'), ctx);
  async function run(changes = {}, target = { url }, reason = 'update') {
    job = { tabId: 20, url, version: require('../manifest.json').version, at: Date.now(), ...changes };
    tab = target;
    installed({ reason });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(job, undefined);
  }
  await run({ at: Date.now() - 121000 });
  await run({ version: '0.1.0' });
  await run({}, { url }, 'install');
  await run({}, null);
  await run({}, { url: url + 'elsewhere' });
  await run({}, { url, pendingUrl: 'https://example.org/' });
  await run({ url: 'https://example.org/' }, { url: 'https://example.org/' });
  assert.deepEqual(refreshed, []);
  await run();
  installed({ reason: 'update' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(refreshed, [20]);
  tabsSequence = [{ url, status: 'loading', pendingUrl: url }, { url, status: 'complete' }];
  await run();
  assert.deepEqual(refreshed, [20, 20]);
  tabsSequence = [{ url, status: 'loading' }, { url: url + 'elsewhere', status: 'complete' }];
  await run();
  tabsSequence = [{ url, status: 'loading' }, null];
  await run();
  assert.deepEqual(refreshed, [20, 20]);
  job = { tabId: 20, url, version: require('../manifest.json').version, at: Date.now() };
  tabsSequence = [{ url, status: 'loading' }, { url, status: 'complete' }];
  installed({ reason: 'update' }); installed({ reason: 'update' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(refreshed, [20, 20, 20]);
  assert.equal(job, undefined);
});

test('安装页必须从正式源实时取得有效完整元数据，不接受缓存、304、镜像或游戏页强刷', async () => {
  const requests = [], key = 'pcg.updates.v1', installerUrl = 'chrome-extension://radar/installer.html';
  let handler, calls = 0;
  const cached = { ...policy.release(release(), '1.3.3'), checkedAt: Date.now(), status: 'ready',
    etag: 'cached', source: policy.SOURCES[0] };
  const ctx = vm.createContext({ PCG_UPDATE_POLICY: policy, importScripts() {}, TextDecoder, AbortSignal, Date,
    chrome: {
      runtime: { id: 'radar', getManifest: () => ({ version: '1.3.3' }),
        getURL: name => 'chrome-extension://radar/' + name,
        onMessage: { addListener: fn => { handler = fn; } }, onInstalled: { addListener() {} },
        onStartup: { addListener() {} } },
      storage: { local: { get: async () => ({ [key]: cached }), set: async () => assert.fail('安装校验不应覆盖更新缓存') } },
      alarms: { onAlarm: { addListener() {} } }
    },
    fetch: async (url, options) => {
      requests.push({ url, options }); calls++;
      if (calls === 1) return new Response(null, { status: 304 });
      if (calls === 2) return new Response('x'.repeat(128 * 1024 + 1));
      if (calls === 5) return new Response(JSON.stringify(release('1.3.3')));
      if (calls === 3) return new Response(JSON.stringify({ ...release(), tag_name: 'v../../evil' }));
      return new Response(JSON.stringify(release()));
    }
  });
  vm.runInContext(fs.readFileSync(path.join(project, 'update-background.js'), 'utf8'), ctx);
  const message = { type: 'pcg-update-verify' };
  const send = () => new Promise(resolve => handler(message, { id: 'radar', frameId: 0, url: installerUrl }, resolve));
  for (const sender of [{ id: 'other', frameId: 0, url: installerUrl },
    { id: 'radar', frameId: 0, url: 'https://pokecatch-online.app/' }]) {
    assert.equal(handler(message, sender, () => assert.fail('拒绝越权请求')), undefined);
  }
  assert.equal(calls, 0);
  const [failed, same] = await Promise.all([send(), send()]);
  assert.equal(failed.status, 'error');
  assert.equal(failed, same);
  assert.equal(calls, 2);
  const valid = await send();
  assert.equal(valid.version, '1.3.4');
  assert.equal(valid.source, policy.SOURCES[1]);
  assert.equal(valid.digest, cached.digest);
  assert.equal(calls, 4);
  assert.deepEqual(requests.map(r => r.url), [...policy.SOURCES, ...policy.SOURCES]);
  assert.ok(requests.every(({ options }) => options.cache === 'no-store' && options.credentials === 'omit' &&
    options.redirect === 'error' && !options.headers['If-None-Match']));
  const ticketUrl = installerUrl + '#pcg.install.11111111-2222-3333-4444-555555555555';
  const checked = await new Promise(resolve => handler({ ...message, version: '1.3.4' },
    { id: 'radar', url: ticketUrl, tab: { id: 42, url: installerUrl } }, resolve));
  assert.equal(checked.source, policy.SOURCES[1]);
  assert.equal(checked.version, '1.3.4');
  for (const sender of [
    { id: 'radar', url: ticketUrl, tab: { id: 42, url: 'https://pokecatch-online.app/' } },
    { id: 'radar', frameId: 1, url: ticketUrl, tab: { id: 42, url: ticketUrl } }
  ]) assert.equal((await new Promise(resolve => handler(message, sender, resolve))).status, 'error');
  assert.equal(handler(message, { id: 'radar', frameId: 0, url: installerUrl + '?redirect=elsewhere' },
    () => assert.fail('错误路径不得请求')), undefined);
  for (const tab of [undefined, { id: 42 }]) {
    const result = await new Promise(resolve => handler(message, { id: 'radar', url: ticketUrl, tab }, resolve));
    assert.equal(result.status, 'ready');
  }

});

test('手动目录更新与自动目录更新在正式信息无法核实或摘要变化时不下载、不写入', async () => {
  const state = policy.release(release(), '1.3.3');
  const ticket = 'pcg.install.12345678-1234-1234-1234-123456789abc';
  for (const automatic of [false, true]) {
    for (const fresh of [{ status: 'error', message: '无法实时核实正式发布信息' },
      { ...state, bundle: { ...state.bundle, hash: 'f'.repeat(64) } }]) {
      const elements = new Map(), messages = [], actions = [], remembered = new Map();
      const element = id => {
        if (!elements.has(id)) elements.set(id, { disabled: true, hidden: id === 'meter', dataset: {} });
        return elements.get(id);
      };
      const dir = { name: 'test-extension', queryPermission: async () => 'granted',
        requestPermission: async () => 'granted' };
      const ctx = vm.createContext({
        PCG_UPDATE_POLICY: policy, PCG_FOLDER: { verify: async () => actions.push('verify'),
          download: async () => assert.fail('未核实不下载'), install: async () => assert.fail('未核实不安装') },
        chrome: {
          runtime: { getManifest: () => ({ version: '1.3.3', optional_host_permissions: [] }),
            sendMessage: async message => {
              messages.push(message.type);
              return message.type === 'pcg-update-state' ? state : fresh;
            } },
          permissions: { request: async () => true, contains: async () => true },
          tabs: { getCurrent: async () => ({ id: 43, openerTabId: 42 }) },
          storage: { session: { get: async key => key === ticket ? ({ [ticket]: { version: state.version, at: Date.now(), tabId: 42, installerId: 43 } }) : ({ [key]: remembered.get(key) }),
            set: async data => { for (const [key, value] of Object.entries(data)) remembered.set(key, value); },
            remove: async key => { remembered.delete(key); } } }
        },
        document: { getElementById: element }, location: { hash: automatic ? '#' + ticket : '', pathname: '/installer.html' },
        history: { replaceState() {} },
        navigator: { locks: { request: async (name, options, fn) => (fn || options)(true) } },
        indexedDB: { open() {
          if (!automatic) throw new Error('尚未记住目录');
          const tx = { objectStore: () => ({ get: () => ({ result: dir }) }) };
          const request = { result: { transaction: () => tx, close() {} } };
          queueMicrotask(() => { request.onsuccess(); tx.oncomplete(); });
          return request;
        } },
        showDirectoryPicker: async () => dir, addEventListener() {}, Date, setTimeout
      });
      ctx.window = ctx;
      vm.runInContext(fs.readFileSync(path.join(project, 'installer.js'), 'utf8'), ctx);
      await new Promise(resolve => setImmediate(resolve));
      if (!automatic) {
        await element('choose').onclick(); await element('apply').onclick();
      }
      assert.deepEqual(messages, ['pcg-update-state', 'pcg-update-verify']);
      assert.match(element('status').textContent, /更新未完成.*(?:无法实时核实|已变化)/);
      assert.ok(actions.includes('verify'));
    }
  }
});

test('真实安装入口的票据跨刷新保留且仅原安装标签可用；临时核验失败重试不重复安装', async () => {
  const state = policy.release(release(), '1.3.3');
  const ticket = 'pcg.install.12345678-1234-1234-1234-123456789abc';
  const url = 'https://pokecatch-online.app/';
  let pending, handoff, reloads = 0, writes = 0;
  let handler, created;
  const background = vm.createContext({
    PCG_UPDATE_POLICY: policy, importScripts() {}, crypto: { randomUUID: () => ticket.slice('pcg.install.'.length) },
    chrome: {
      runtime: { id: 'radar', getManifest: () => ({ version: '1.3.3', content_scripts: [{ matches: [url + '*'] }] }),
        getURL: name => 'chrome-extension://radar/' + name,
        onMessage: { addListener: fn => { handler = fn; } }, onInstalled: { addListener() {} }, onStartup: { addListener() {} } },
      storage: { local: { get: async () => ({ 'pcg.updates.v1': { ...state, current: '1.3.3', status: 'ready', checkedAt: Date.now() } }) },
        session: { set: async data => { pending = data[ticket]; } } },
      tabs: { create: async data => { created = data; return { id: 43 }; } },
      alarms: { onAlarm: { addListener() {} } }
    }
  });
  vm.runInContext(fs.readFileSync(path.join(project, 'update-background.js'), 'utf8'), background);
  assert.equal(await new Promise(resolve => handler({ type: 'pcg-update-install', version: state.version },
    { id: 'radar', url, frameId: 0, tab: { id: 42, windowId: 5 } }, resolve)), true);
  assert.equal(created.url, 'chrome-extension://radar/installer.html#' + ticket);
  assert.equal(created.openerTabId, 42);
  assert.equal(pending.installerId, 43);
  const remembered = new Map();
  async function page(id, hash, replies, storageFailure = false, noOpener = false) {
    const elements = new Map();
    const dir = { name: 'test-extension', queryPermission: async () => 'granted' };
    const ctx = vm.createContext({
      PCG_UPDATE_POLICY: policy,
      PCG_FOLDER: { verify: async () => {}, download: async () => ({}), install: async () => { writes++; return 'backup'; } },
      chrome: {
        runtime: { getManifest: () => ({ version: '1.3.3', optional_host_permissions: [] }),
          sendMessage: async msg => msg.type === 'pcg-update-state' ? state : replies.shift(),
          reload: () => reloads++ },
        permissions: { contains: async () => true },
        tabs: { getCurrent: async () => ({ id, openerTabId: noOpener ? undefined : 42 }) },
        storage: { session: { get: async key => ({ [key]: key === ticket ? pending : remembered.get(key) }),
          set: async data => { for (const [key, value] of Object.entries(data)) remembered.set(key, value); },
          remove: async key => { if (key === ticket) pending = null; else remembered.delete(key); } },
          local: { set: async values => { if (storageFailure) throw Error('storage failed'); handoff = values['pcg.reload.v1']; }, remove: async () => {} } }
      },
      document: { getElementById(id) {
        if (!elements.has(id)) elements.set(id, { disabled: true, hidden: false, dataset: {}, style: {} });
        return elements.get(id);
      } },
      location: { hash, pathname: '/installer.html' }, history: { replaceState() {} },
      navigator: { locks: { request: async (name, options, fn) => (fn || options)(true) } },
      indexedDB: { open() {
        const tx = { objectStore: () => ({ get: () => ({ result: dir }) }) };
        const request = { result: { transaction: () => tx, close() {} } };
        queueMicrotask(() => { request.onsuccess(); tx.oncomplete(); });
        return request;
      } },
      showDirectoryPicker: async () => dir, addEventListener() {}, Date,
      setTimeout: fn => { queueMicrotask(fn); }
    });
    ctx.window = ctx;
    vm.runInContext(fs.readFileSync(path.join(project, 'installer.js'), 'utf8'), ctx);
    await new Promise(resolve => setImmediate(resolve));
    return elements;
  }
  await page(44, '#' + ticket, [state]);
  assert.ok(pending); assert.equal(writes, 0);
  await page(43, '#' + ticket, [undefined, undefined]);
  assert.equal(pending, null); assert.equal(writes, 0);
  await page(44, '', [state]); // duplicated page gets a different storage key and cannot read bound source
  assert.equal(writes, 0);
  await page(43, '', [undefined, state], false, true);
  assert.equal(writes, 1); assert.equal(reloads, 1);
  assert.equal(handoff.tabId, 42);
  assert.equal(handoff.installerId, 43);
  assert.equal(handoff.url, url);
  await page(43, '', [state]);
  assert.equal(writes, 1); // installed source cannot be reused by an accidental refresh
  handoff = undefined;
  assert.equal(await new Promise(resolve => handler({ type: 'pcg-update-install', version: state.version },
    { id: 'radar', url, frameId: 0, tab: { id: 42, windowId: 5 } }, resolve)), true);
  const failed = await page(43, '#' + ticket, [state], true);
  assert.equal(reloads, 2);
  assert.equal(handoff, undefined);
  assert.match(failed.get('status').textContent, /更新已安装.*手动刷新/);
});
