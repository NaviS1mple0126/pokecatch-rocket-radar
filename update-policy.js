// 发布元数据共用规则；浏览器和 Windows 更新器均限定正式发布源。
(function (root) {
  'use strict';
  const REPO = 'NaviS1mple0126/pokecatch-rocket-radar';
  const SOURCES = Object.freeze([
    'https://navis1mple0126.github.io/pokecatch-rocket-radar/latest.json',
    'https://raw.githubusercontent.com/' + REPO + '/gh-pages/latest.json'
  ]);
  const RELEASES = 'https://github.com/' + REPO + '/releases';
  function parts(value) {
    if (typeof value !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value)) throw new Error('版本号必须为三段数字');
    const p = value.split('.').map(Number);
    if (p.some(n => n > 65535)) throw new Error('版本号超出Chrome范围');
    return p;
  }
  function compare(a, b) {
    const x = parts(a), y = parts(b);
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return Math.sign(x[i] - y[i]);
    return 0;
  }
  function assetUrl(value, version, name) {
    const expected = RELEASES + '/download/v' + version + '/' + encodeURIComponent(name);
    let actual;
    try { actual = new URL(value); } catch { throw new Error('发布资源地址不合法'); }
    const target = new URL(expected);
    if (actual.origin !== target.origin || actual.pathname !== target.pathname || actual.search || actual.hash ||
      actual.username || actual.password || actual.port) throw new Error('发布资源地址不属于指定仓库');
    return expected;
  }
  // 静态文件只按已校验的版本构造；第三方不能参与 latest.json 或提供摘要。
  function assetSources(version, ext) {
    parts(version);
    if (ext !== 'zip' && ext !== 'json') throw new Error('不支持的更新资源');
    const name = 'rocket-team-' + version + '.' + ext, path = 'downloads/v' + version + '/' + name;
    return [RELEASES + '/download/v' + version + '/' + name,
      ...SOURCES.map(s => s.replace('latest.json', path)),
      ...['cdn', 'fastly', 'testingcf'].map(host => 'https://' + host + '.jsdelivr.net/gh/' + REPO + '@gh-pages/' + path)];
  }
  function assetDestination(source, final) {
    if (source === final) return true;
    if (!source.startsWith(RELEASES + '/download/')) return false;
    try {
      const u = new URL(final);
      return u.protocol === 'https:' && !u.username && !u.password && !u.port && !u.hash &&
        ['release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(u.hostname);
    } catch { return false; }
  }
  function release(data, current) {
    parts(current);
    if (!data || data.draft || data.prerelease || typeof data.tag_name !== 'string' || !data.tag_name.startsWith('v')) throw new Error('仅支持已发布的稳定版本');
    const version = data.tag_name.slice(1); parts(version);
    const page = RELEASES + '/tag/v' + version;
    if (data.html_url !== page) throw new Error('发布页不属于指定仓库');
    const display = '火箭队-' + version;
    const name = 'rocket-team-' + version + '.zip';
    const assets = (Array.isArray(data.assets) ? data.assets : []).filter(a => a.name === name);
    if (assets.length !== 1 || assets[0].label !== display + '.zip' ||
      !(assets[0].size > 0 && assets[0].size <= 40 * 1024 * 1024)) throw new Error('正式安装包缺失或大小异常');
    const zip = assets[0];
    const checksum = (data.assets || []).find(a => a.name === name + '.sha256');
    const bundleName = name.replace(/\.zip$/, '.json');
    const item = data.assets.find(a => a.name === bundleName);
    const bundle = item && item.label === display + '.json' && Number.isSafeInteger(item.size) && item.size > 0 && item.size <= 40 * 1024 * 1024 &&
      /^sha256:[a-f0-9]{64}$/i.test(item.digest || '') ? {
        url: assetUrl(item.browser_download_url, version, bundleName), size: item.size, hash: item.digest.slice(7).toLowerCase()
      } : null;
    return { bundle, version, current, available: compare(version, current) > 0, page,
      download: assetUrl(zip.browser_download_url, version, name), asset: name, bytes: zip.size,
      digest: /^sha256:[a-f0-9]{64}$/i.test(zip.digest || '') ? zip.digest.slice(7).toLowerCase() : '',
      checksum: checksum ? assetUrl(checksum.browser_download_url, version, name + '.sha256') : '',
      notes: String(data.body || '').slice(0, 12000) };
  }
  function metadata(text, current) {
    if (text.length > 128 * 1024) throw new Error('发布信息大小异常');
    const result = release(JSON.parse(text), current);
    if (!result.digest || !result.bundle || !Number.isSafeInteger(result.bytes)) throw new Error('发布信息缺少有效的安装包摘要');
    return result;
  }
  const api = { REPO, SOURCES, RELEASES, parts, compare, assetUrl, assetSources, assetDestination, release, metadata };
  root.PCG_UPDATE_POLICY = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
