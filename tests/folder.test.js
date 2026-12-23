const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pack, hash } = require('../scripts/package.cjs');
const folder = require('../folder-update.js');
const policy = require('../update-policy.js');

test('配队资源无损还原 4.7.0 数据及 WASM，损坏的压缩数据不能静默通过', async () => {
  const { unpackBytes } = await import('../sandbox/elite-assets.js');
  await assert.rejects(unpackBytes('H4sI'));
  const expected = {
    reach: '062f148da5055b7f2bbd982cc88833df37f2ea437cef2082f8a64cd6899ffe0a',
    data: '897e092352c568eb8beffe6cb2a2f4d2178ad60819060ee14fa0c042348e7ae8',
    wasm: '884a995a05ef4842af9bc13733dc86ded606774ad9e4ef0c9408f2438681dc67'
  };
  for (const [name, digest] of Object.entries(expected)) {
    const { default: asset } = await import('../sandbox/elite-' + name + '.js');
    const bytes = name === 'wasm' ? await asset() : Buffer.from(JSON.stringify(asset));
    assert.equal(hash(bytes), digest, name);
  }
});

function info(version, bytes) {
  const base = policy.RELEASES + '/download/v' + version + '/';
  const assets = ['.zip', '.json'].map(ext => {
    const name = 'rocket-team-' + version + ext;
    return { name, label: '火箭队-' + version + ext, browser_download_url: base + encodeURIComponent(name),
      size: bytes.length, digest: 'sha256:' + hash(bytes) };
  });
  return policy.release({ assets, tag_name: 'v' + version, html_url: policy.RELEASES + '/tag/v' + version }, '1.0.0');
}

test('校验浏览器安装包及逐项摘要，拒绝畸形路径、大小写重复、回退和篡改', async () => {
  for (const name of ['../file.js', 'updater/other.exe', 'publish.cmd', 'icons/../file', 'AUX.js', '.git/config']) assert.ok(!folder.allowed(name));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rocket-folder-test-'));
  try {
    const { version, bundle, zip: archive } = pack(path.resolve(__dirname, '..'), dir);
    const bytes = fs.readFileSync(bundle), state = info(version, bytes);
    const decoded = await folder.decode(bytes, state, '1.0.0');
    assert.ok(decoded.has('installer.html'));
    for (const name of ['assets', 'reach', 'data', 'wasm']) {
      const file = 'sandbox/elite-' + name + '.js';
      assert.deepEqual(Buffer.from(decoded.get(file)), fs.readFileSync(path.resolve(__dirname, '..', file)));
    }
    const progress = [], original = global.fetch;
    try {
      global.fetch = async () => ({ ok: true, url: state.bundle.url, body: new ReadableStream({
        start(controller) {
          controller.enqueue(bytes.subarray(0, 100));
          controller.enqueue(bytes.subarray(100));
          controller.close();
        }
      }) });
      const files = await folder.download(state, '1.0.0', (...row) => progress.push(row));
      assert.deepEqual(progress[1], ['download', 100, bytes.length]);
      assert.deepEqual(progress[2], ['download', bytes.length, bytes.length]);
      assert.deepEqual(progress.at(-1), ['verify', files.size - 1, files.size - 1]);
      const zipBytes = fs.readFileSync(archive), zipState = info(version, zipBytes), zipProgress = [];
      global.fetch = async () => ({ ok: true, url: 'https://release-assets.githubusercontent.com/test.zip',
        body: new Blob([zipBytes]).stream() });
      assert.deepEqual(Buffer.from(await folder.downloadZip(zipState, '1.0.0', (...row) => zipProgress.push(row))), zipBytes);
      assert.deepEqual(zipProgress.at(-1), ['verify', 1, 1]);
    } finally { global.fetch = original; }
    await assert.rejects(folder.decode(bytes, state, version), /版本/);
    await assert.rejects(folder.decode(bytes.subarray(1), state, '1.0.0'), /摘要/);
    const rows = JSON.parse(bytes);
    rows.find(([file]) => file === 'hud.css')[1] = 'YWJj';
    const bad = Buffer.from(JSON.stringify(rows));
    await assert.rejects(folder.decode(bad, info(version, bad), '1.0.0'), /文件校验/);
    rows.push(['HUD.css', '']);
    const duplicate = Buffer.from(JSON.stringify(rows));
    await assert.rejects(folder.decode(duplicate, info(version, duplicate), '1.0.0'), /重复/);
  } finally {
    if (path.dirname(dir) === path.resolve(os.tmpdir()) && path.basename(dir).startsWith('rocket-folder-test-')) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

const manifest = version => Buffer.from(JSON.stringify({ version, name: '火箭队', manifest_version: 3,
  background: { service_worker: 'update-background.js' } }));
function mock(fail) {
  const entries = new Map([['manifest.json', manifest('1.0.0')], ['hud.css', Buffer.from('old')], ['keep', Buffer.from('user')]]);
  const order = [];
  function directory(prefix) {
    return {
      getDirectoryHandle: async name => directory(prefix + name + '/'),
      removeEntry: async name => entries.delete(prefix + name),
      getFileHandle: async name => {
        const file = prefix + name;
        return {
          async getFile() {
            if (!entries.has(file)) throw new DOMException('missing', 'NotFoundError');
            return new Blob([entries.get(file)]);
          },
          async createWritable() {
            return { async write(bytes) {
              if (fail && file === 'manifest.json') { fail = false; throw new Error('disk'); }
              entries.set(file, Buffer.from(bytes));
              order.push(file);
            }, async close() {}, async abort() {} };
          }
        };
      }
    };
  }
  return { root: directory(''), entries, order };
}
test('仅更新授权安装目录，先备份最后替换 manifest，写入失败时回滚', async () => {
  const data = new Map([['manifest.json', manifest('1.1.0')], ['hud.css', Buffer.from('new')], ['new.js', Buffer.from('added')]]);
  const { root, entries, order } = mock(false);
  await assert.rejects(folder.verify(root, '2.0.0'), /目录/);
  const events = [], report = (...row) => events.push(row);
  const backup = await folder.install(root, data, '1.0.0', report);
  assert.deepEqual(events[3], ['backup', 3, 3]);
  assert.deepEqual(events.at(-1), ['write', 3, 3]);
  assert.equal(order.at(-1), 'manifest.json');
  assert.equal(entries.get(backup + '/hud.css').toString(), 'old');
  assert.equal(entries.get('keep').toString(), 'user');
  const bad = mock(true);
  await assert.rejects(folder.install(bad.root, data, '1.0.0', report), /已撤销/);
  assert.deepEqual(events.at(-1), ['rollback', 3, 3]);
  assert.equal(bad.entries.get('hud.css').toString(), 'old');
  assert.equal(bad.entries.has('new.js'), false);
  entries.set('publish.cmd', Buffer.from(''));
  await assert.rejects(folder.verify(root, '1.1.0'), /源码/);
});
