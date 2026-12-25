const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../updater/core.cjs');
const policy = require('../update-policy.js');
const { latest, downloadArchive } = require('../updater/update.cjs');

const version = '4.10.4', current = '4.10.3';
const archive = Buffer.from([80, 75, 3, 4, 5, 6, 7, 8]);
const asset = 'rocket-team-' + version + '.zip';
const url = policy.RELEASES + '/download/v' + version + '/' + asset;
const metadata = {
  tag_name: 'v' + version, html_url: policy.RELEASES + '/tag/v' + version, draft: false, prerelease: false,
  assets: [
    { name: asset, label: '火箭队-' + version + '.zip', size: archive.length, digest: 'sha256:' + core.sha256(archive), browser_download_url: url },
    { name: asset.replace('.zip', '.json'), label: '火箭队-' + version + '.json', size: 123,
      digest: 'sha256:' + 'a'.repeat(64), browser_download_url: url.replace('.zip', '.json') }
  ]
};
const info = policy.metadata(JSON.stringify(metadata), current);
const redirect = location => new Response(null, { status: 302, headers: { location } });

test('Windows更新只从官方元数据获取版本、大小和可信SHA；官方均失败则不回退镜像元数据', async () => {
  const visited = [];
  const result = await latest(current, async (source, limit) => {
    visited.push(source);
    assert.equal(limit, 128 * 1024);
    if (visited.length === 1) throw new Error('offline');
    return Buffer.from(JSON.stringify(metadata));
  });
  assert.deepEqual(result, info);
  assert.deepEqual(visited, policy.SOURCES);
  visited.length = 0;
  await assert.rejects(latest(current, async source => {
    visited.push(source);
    return Buffer.from('{"digest":"forged"}');
  }));
  assert.deepEqual(visited, policy.SOURCES);
});

test('Windows安装包固定三路一批竞速，错误包不被接受', async () => {
  const sources = policy.assetSources(version, 'zip'), visited = [], displayed = [];
  assert.ok(sources.length >= 5);
  const bytes = await downloadArchive(info, current, async (source, limit, fetcher, timeout) => {
    assert.equal(fetcher, undefined);
    assert.ok(timeout >= 1 && timeout <= 30000);
    visited.push(source);
    assert.equal(limit, archive.length);
    const i = visited.length;
    if (i === 1) throw new Error('timeout');
    if (i === 2) return archive.subarray(0, 7);
    if (i === 3) return Buffer.concat([archive, Buffer.from([9])]);
    if (i === 4) return Buffer.from([80, 75, 3, 4, 9, 6, 7, 8]);
    return archive;
  }, (host, i, count) => displayed.push([host, i, count]));
  assert.equal(bytes, archive);
  const order = [sources[0], sources[2], sources[4], sources[1], sources[3], sources[5]];
  assert.deepEqual(visited, order);
  assert.deepEqual(displayed, visited.map((source, i) => [new URL(source).hostname, i + 1, sources.length]));
});

test('所有镜像失败、摘要缺失、版本回退、来源伪造均在写盘之前拒绝', async () => {
  const sources = policy.assetSources(version, 'zip'), visited = [];
  await assert.rejects(downloadArchive(info, current, async source => {
    visited.push(source); return Buffer.alloc(archive.length);
  }), /未替换任何文件.*最后错误：.*完整性校验失败/);
  assert.deepEqual(visited, [sources[0], sources[2], sources[4], sources[1], sources[3], sources[5]]);
  for (const invalid of [
    { ...info, digest: '' }, { ...info, bytes: 0 }, { ...info, bytes: 40 * 1024 * 1024 + 1 },
    { ...info, bytes: 1.5 }, { ...info, available: false }, { ...info, download: 'https://evil.example/' }
  ]) await assert.rejects(downloadArchive(invalid, current, async () => assert.fail('不应下载')));
  await assert.rejects(downloadArchive(info, version, async () => assert.fail('不应下载')));
});

test('首个有效安装包胜出立即取消其他两路，快速坏摘要不抢先', async () => {
  const sources = policy.assetSources(version, 'zip'), seen = [], canceled = [];
  const slow = (signal, source) => new Promise((resolve, reject) => signal.addEventListener('abort', () => { canceled.push(source); reject(signal.reason); }, { once: true }));
  const result = await downloadArchive(info, current, async (source, limit, fetcher, timeout, signal) => {
    seen.push(source);
    if (source === sources[0]) return slow(signal, source);
    if (source === sources[2]) return Buffer.alloc(archive.length);
    await new Promise(resolve => setTimeout(resolve, 10));
    return archive;
  });
  assert.equal(result, archive);
  assert.deepEqual(seen, [sources[0], sources[2], sources[4]]);
  assert.deepEqual(canceled, [sources[0]]);
});

test('首批到时才启用备用三源，总预算限制即使测试下载器未响应取消', async () => {
  const sources = policy.assetSources(version, 'zip'), seen = [];
  const result = await downloadArchive(info, current, async (source, limit, fetcher, timeout, signal) => {
    seen.push({ source, signal });
    if (seen.length <= 3) return new Promise(() => {});
    return archive;
  }, undefined, 1000);
  assert.equal(result, archive);
  assert.equal(seen.length, 6);
  assert.ok(seen.every(call => call.signal.aborted));
  const start = performance.now();
  await assert.rejects(downloadArchive(info, current, () => new Promise(()=>{}), undefined, 60), /未替换任何文件/);
  assert.ok(performance.now()-start < 2000);
  assert.deepEqual(seen.map(call=>call.source), [sources[0], sources[2], sources[4], sources[1], sources[3], sources[5]]);
});

test('core外层取消与内部超时共用原生请求信号且拒绝继续重定向', async () => {
  const controller = new AbortController();
  let count = 0;
  const pending = core.download(url, archive.length, async (source, options) => {
    count++;
    return new Promise((resolve, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once:true }));
  }, 1000, controller.signal);
  controller.abort(new Error('cancelled'));
  await assert.rejects(pending, /cancelled/);
  assert.equal(count, 1);
  await assert.rejects(core.download(url, archive.length, () => assert.fail('取消后不应发请求'), 1000, controller.signal), /cancelled/);
});

test('Windows下载仅接受精确固定镜像，未知源和镜像跳转均不联网或不继续联网', async () => {
  const sources = policy.assetSources(version, 'zip');
  for (const invalid of ['https://evil.example/' + asset, url + '?x=1', url.replace('/download/', '/elsewhere/'),
    url.replace('https://', 'http://'), 'https://release-assets.githubusercontent.com/' + asset,
    ...sources.slice(1).map(source => source + '#fragment')]) {
    await assert.rejects(core.download(invalid, archive.length, async () => assert.fail('未知源不得发请求')), /未知/);
  }
  for (const source of sources.slice(1)) {
    const calls = [];
    await assert.rejects(core.download(source, archive.length, async requested => {
      calls.push(requested); return redirect(url);
    }), /重定向/);
    assert.deepEqual(calls, [source]);
  }
});

test('GitHub资产跳转仅允许HTTPS指定存储；每源使用整个下载共用的超时和字节限制', async () => {
  const target = 'https://release-assets.githubusercontent.com/github-production-release-asset/123/a?token=example';
  const calls = [];
  const bytes = await core.download(url, archive.length, async (requested, options) => {
    calls.push({ requested, options });
    return requested === url ? redirect(target) : new Response(archive);
  });
  assert.deepEqual(bytes, archive);
  assert.deepEqual(calls.map(call => call.requested), [url, target]);
  assert.equal(calls[0].options.signal, calls[1].options.signal);
  assert.equal(calls[0].options.credentials, 'omit');
  assert.equal(calls[0].options.redirect, 'manual');
  for (const illegal of ['http://release-assets.githubusercontent.com/x', 'https://evil.example/x',
    'https://release-assets.githubusercontent.com.evil.example/x', 'https://github.com/other/repo/x']) {
    let count = 0;
    await assert.rejects(core.download(url, archive.length, async () => {
      count++; return redirect(illegal);
    }), /重定向/);
    assert.equal(count, 1);
  }
  await assert.rejects(core.download(url, archive.length - 1, async () => new Response(archive)), /大小限制/);
});
