// 核对从 GitHub 下载的正式资源与本地打包结果，不修改安装目录。
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const core = require('../updater/core.cjs');

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function verify(download, local = path.resolve(__dirname, '..', 'dist')) {
  const version = require('../manifest.json').version;
  const name = '火箭队-' + version;
  const remote = 'rocket-team-' + version;
  const zip = path.join(download, remote + '.zip');
  const checksum = path.join(download, remote + '.zip.sha256');
  const bundle = path.join(download, remote + '.json');
  const expected = fs.readFileSync(checksum, 'utf8').trim().split(/\s+/)[0].toLowerCase();
  const actual = sha256(zip);
  if (!/^[a-f0-9]{64}$/.test(expected) || actual !== expected) throw new Error('正式 ZIP 校验失败');
  if (sha256(path.join(local, name + '.json')) !== sha256(bundle)) throw new Error('正式运行文件与本地打包结果不同');
  const rows = JSON.parse(fs.readFileSync(bundle, 'utf8'));
  const validRows = Array.isArray(rows) && rows.length >= 50 && rows.every(row =>
    Array.isArray(row) && row.length === 2 && typeof row[0] === 'string' && typeof row[1] === 'string');
  if (!validRows || new Set(rows.map(row => row[0].toLowerCase())).size !== rows.length) {
    throw new Error('浏览器更新资源清单异常');
  }
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'rocket-release-verify-'));
  try {
    core.extract(zip, stage);
    const files = core.validate(stage, version);
    if (files.length !== rows.length) throw new Error('ZIP 与浏览器更新资源数量不同');
    const encoded = new Map(rows);
    for (const file of files) {
      if (fs.readFileSync(path.join(stage, file)).toString('base64') !== encoded.get(file)) {
        throw new Error('ZIP 与浏览器更新资源内容不同：' + file);
      }
    }
    return { version, sha256: actual, files: files.length };
  } finally {
    const resolved = path.resolve(stage), temp = path.resolve(os.tmpdir()) + path.sep;
    if (!resolved.startsWith(temp) || !path.basename(resolved).startsWith('rocket-release-verify-')) {
      throw new Error('临时验证目录边界异常');
    }
    fs.rmSync(resolved, { recursive: true, force: true });
  }
}

if (require.main === module) {
  try { console.log(JSON.stringify(verify(path.resolve(process.argv[2] || '.')), null, 2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}

module.exports = { verify };
