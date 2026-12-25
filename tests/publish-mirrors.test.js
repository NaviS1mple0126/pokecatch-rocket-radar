const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const policy = require('../update-policy.js');
const { hash } = require('../scripts/package.cjs');
const { artifacts, publishMirrors } = require('../scripts/publish-mirrors.cjs');

const version = '4.10.4';
const prefix = 'downloads/v' + version + '/rocket-team-' + version;
const releaseAsset = (version, ext, bytes) => {
  const name = 'rocket-team-' + version + '.' + ext;
  return { name, label: '火箭队-' + version + '.' + ext, size: bytes.length,
    digest: 'sha256:' + hash(bytes), browser_download_url: policy.RELEASES + '/download/v' + version + '/' + name };
};
function fixture(t, userscript = false) {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'rocket-mirror-test-'));
  t.after(() => fs.rmSync(dist, { recursive: true, force: true }));
  const bytes = { zip: Buffer.from([80, 75, 3, 4, 255, 0, 3]), json: Buffer.from('[["manifest.json","abc="]]') };
  if (userscript) {
    bytes['user.js'] = Buffer.from('// ==UserScript==\n// 火箭队\n// ==/UserScript==\n');
    bytes['user.js.sha256'] = Buffer.from(hash(bytes['user.js']) + '  rocket-team-' + version + '.user.js\r\n');
  }
  const assets = Object.entries(bytes).map(([ext, body]) => {
    const asset = releaseAsset(version, ext, body);
    fs.writeFileSync(path.join(dist, asset.name), body);
    return asset;
  });
  const release = { tag_name: 'v' + version, html_url: policy.RELEASES + '/tag/v' + version, draft: false, prerelease: false, assets, body: '更新' };
  return { dist, release, bytes };
}
function fake(release, previous = [], missing = false, truncated = false) {
  const calls = [];
  const call = (name, value) => async args => {
    calls.push([name, args]);
    return { data: typeof value === 'function' ? value(args) : value };
  };
  return { calls, github: { rest: { repos: { getLatestRelease: call('release', release) }, git: {
    getRef: missing ? async () => { throw Object.assign(new Error('missing'), { status: 404 }); } : call('ref', { object: { sha: 'parent' } }),
    getCommit: call('commit', { tree: { sha: 'base' } }), getTree: call('old-tree', { tree: previous, truncated }),
    createBlob: call('blob', args => ({ sha: crypto.createHash('sha1').update(Buffer.from(args.content, args.encoding)).digest('hex') })),
    createTree: call('tree', { sha: 'new-tree' }), createCommit: call('new-commit', { sha: 'new-parent' }),
    createRef: call('new-ref', {}), updateRef: call('update', {})
  } } } };
}
test('静态镜像来自官方正式 ZIP/JSON/用户脚本的同一字节；只清理旧版管理文件', async t => {
  const { release, dist, bytes } = fixture(t, true);
  const stale = 'downloads/v4.10.3/rocket-team-4.10.3';
  const old = [stale + '.zip', stale + '.json', stale + '.user.js', stale + '.user.js.sha256'];
  const previous = [...old, 'downloads/v4.10.3/rocket-team-other.zip', 'README.md', 'unrelated.js', 'downloads/v4.10.5/rocket-team-4.10.5.zip']
    .map(name => ({ path: name, type: 'blob', mode: '100644', sha: 'old-sha' }));
  const { calls, github } = fake(release, previous);
  await publishMirrors({ github, owner: 'owner', repo: 'repo', version, dist });
  const tree = calls.find(([name]) => name === 'tree')[1], entries = tree.tree;
  assert.equal(tree.base_tree, 'base');
  assert.deepEqual(entries.filter(entry => entry.sha === null).map(entry => entry.path), old.slice(0, 2));
  assert.ok(!entries.some(entry => old.slice(2).includes(entry.path)), "保留已归档的手机脚本镜像");
  assert.deepEqual(entries.filter(entry => entry.sha != null).map(entry => entry.path), Object.keys(bytes).map(ext => prefix + '.' + ext));
  for (const [i, [ext, value]] of Object.entries(bytes).entries()) {
    const blob = calls.filter(([name]) => name === 'blob')[i][1];
    assert.deepEqual(Buffer.from(blob.content, blob.encoding), value);
    assert.deepEqual(fs.readFileSync(path.join(dist, 'site', prefix + '.' + ext)), value);
  }
  assert.equal(entries.find(entry => entry.path === 'latest.json').content, fs.readFileSync(path.join(dist, 'site/latest.json'), 'utf8'));
  assert.equal(calls.find(([name]) => name === 'update')[1].force, false);
});
test('首发创建 gh-pages；可选用户脚本不存在仍正常发布', async t => {
  const { release, dist } = fixture(t);
  const { calls, github } = fake(release, [], true);
  await publishMirrors({ github, owner: 'owner', repo: 'repo', version, dist });
  assert.equal(calls.find(([name]) => name === 'new-ref')[1].ref, 'refs/heads/gh-pages');
  assert.deepEqual(calls.find(([name]) => name === 'new-commit')[1].parents, []);
  assert.equal(calls.filter(([name]) => name === 'blob').length, 2);
});
test('正式下载摘要、长度、来源、版本不一致或用户脚本未发布时禁止静态发布', async t => {
  const { release, dist } = fixture(t, true);
  for (const mutate of [
    r => { r.assets[0].size++; },
    r => { r.assets[1].digest = 'sha256:' + 'a'.repeat(64); },
    r => { r.assets[0].browser_download_url = 'https://example.com/x'; },
    r => { r.tag_name = 'v4.10.5'; },
    r => { r.assets = r.assets.filter(asset => !asset.name.endsWith('.user.js')); },
    r => { r.assets[2].digest = 'sha256:' + 'b'.repeat(64); },
    r => { r.assets[3].size++; },
    r => { r.prerelease = true; }
  ]) {
    const data = structuredClone(release);
    mutate(data);
    const { calls, github } = fake(data);
    await assert.rejects(publishMirrors({ github, owner: 'owner', repo: 'repo', version, dist }));
    assert.deepEqual(calls.map(([name]) => name), ['release']);
  }
  assert.equal(fs.existsSync(path.join(dist, 'site')), false);
  const wrong = Buffer.from('f'.repeat(64) + '  rocket-team-' + version + '.user.js\n');
  fs.writeFileSync(path.join(dist, release.assets[3].name), wrong);
  release.assets[3] = releaseAsset(version, 'user.js.sha256', wrong);
  assert.throws(() => artifacts(release, version, dist), /校验文件不一致/);
});
test('固定版本镜像冲突或目录清单截断时拒绝改写 gh-pages', async t => {
  const { release, dist } = fixture(t);
  for (const [prior, truncated] of [[[{ path: prefix + '.zip', type: 'blob', mode: '100644', sha: 'wrong' }], false], [[], true]]) {
    const { calls, github } = fake(release, prior, false, truncated);
    await assert.rejects(publishMirrors({ github, owner: 'owner', repo: 'repo', version, dist }));
    assert.ok(!calls.some(([name]) => ['tree', 'new-commit', 'update'].includes(name)));
    assert.equal(fs.existsSync(path.join(dist, 'site')), false);
  }
});
