// 静态镜像使用已发布的同一份文件；任何摘要不一致均停止发布。
const fs = require('node:fs');
const path = require('node:path');
const policy = require('../update-policy.js');
const { hash, metadata } = require('./package.cjs');
const mirrorPath = /^downloads\/v(\d+\.\d+\.\d+)\/rocket-team-\1\.(?:zip|json|user\.js(?:\.sha256)?)$/;

function artifacts(release, version, dist) {
  const text = metadata(release, version);
  const info = policy.metadata(text, version);
  const sources = [
    ['zip', info.bytes, info.digest],
    ['json', info.bundle.size, info.bundle.hash]
  ];
  const result = sources.map(([ext, size, digest]) => {
    const name = 'rocket-team-' + version + '.' + ext;
    const bytes = fs.readFileSync(path.join(dist, name));
    if (bytes.length !== size || hash(bytes) !== digest) throw new Error('正式发布资源摘要或长度不一致：' + name);
    return { path: 'downloads/v' + version + '/' + name, bytes };
  });
  const script = 'rocket-team-' + version + '.user.js';
  let scriptDigest;
  for (const name of [script, script + '.sha256']) {
    if (!fs.existsSync(path.join(dist, name))) continue;
    const assets = release.assets.filter(asset => asset.name === name);
    const asset = assets[0];
    if (assets.length !== 1 || !Number.isSafeInteger(asset.size) || asset.size < 1 ||
      asset.size > (name === script ? 40 * 1024 * 1024 : 4096) || !/^sha256:[a-f0-9]{64}$/i.test(asset.digest || '')) throw new Error('正式用户脚本资源信息缺失：' + name);
    policy.assetUrl(asset.browser_download_url, version, name);
    const bytes = fs.readFileSync(path.join(dist, name)), digest = asset.digest.slice(7).toLowerCase();
    if (bytes.length !== asset.size || digest !== hash(bytes)) throw new Error('正式用户脚本资源摘要或长度不一致：' + name);
    if (name === script) scriptDigest = digest;
    else if (!scriptDigest || bytes.toString('utf8').trim().toLowerCase() !== scriptDigest + '  ' + script) throw new Error('用户脚本校验文件不一致');
    result.push({ path: 'downloads/v' + version + '/' + name, bytes });
  }
  return { text, result };
}
async function publishMirrors({ github, owner, repo, version, dist = 'dist' }) {
  policy.parts(version);
  const { data: release } = await github.rest.repos.getLatestRelease({ owner, repo });
  const { text, result } = artifacts(release, version, dist);
  const git = github.rest.git, ref = 'heads/gh-pages';
  const current = await git.getRef({ owner, repo, ref }).catch(error => {
    if (error.status !== 404) throw error;
    return null;
  });
  const parent = current?.data.object.sha;
  const base = parent && (await git.getCommit({ owner, repo, commit_sha: parent })).data.tree.sha;
  const previous = base ? (await git.getTree({ owner, repo, tree_sha: base, recursive: '1' })).data : { tree: [] };
  if (previous.truncated) throw new Error('静态发布目录过大，无法安全检查旧版镜像');
  const oldFiles = new Map(previous.tree.map(file => [file.path, file]));
  const entries = [{ path: 'latest.json', type: 'blob', mode: '100644', content: text }];
  const keep = new Set(result.map(file => file.path));
  for (const file of result) {
    const { data: blob } = await git.createBlob({ owner, repo, content: file.bytes.toString('base64'), encoding: 'base64' });
    const old = oldFiles.get(file.path);
    if (old && (old.type !== 'blob' || old.mode !== '100644' || old.sha !== blob.sha)) throw new Error('拒绝覆盖已存在的固定版本镜像：' + file.path);
    entries.push({ path: file.path, type: 'blob', mode: '100644', sha: blob.sha });
  }
  // 只移除符合本项目旧版发布格式的镜像文件；保留其他路径及普通 Git 历史。
  for (const file of previous.tree) {
    const match = mirrorPath.exec(file.path);
    if (!match || keep.has(file.path) || file.type !== 'blob' || file.mode !== '100644') continue;
    let older = false;
    try { older = policy.compare(match[1], version) < 0; } catch { continue; }
    if (older) entries.push({ path: file.path, type: 'blob', mode: '100644', sha: null });
  }
  const { data: tree } = await git.createTree({ owner, repo, base_tree: base, tree: entries });
  if (tree.sha !== base) {
    const { data: commit } = await git.createCommit({ owner, repo, tree: tree.sha,
      message: '更新火箭队版本信息及静态镜像 v' + version, parents: parent ? [parent] : [] });
    if (parent) await git.updateRef({ owner, repo, ref, sha: commit.sha, force: false });
    else await git.createRef({ owner, repo, ref: 'refs/' + ref, sha: commit.sha });
  }
  // Actions Pages 和 branch/raw 镜像使用同一批已经验证的字节。
  const site = path.join(dist, 'site');
  fs.mkdirSync(site, { recursive: true });
  fs.writeFileSync(path.join(site, 'latest.json'), text);
  for (const file of result) {
    const target = path.join(site, file.path);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file.bytes);
  }
}
module.exports = { artifacts, publishMirrors };
