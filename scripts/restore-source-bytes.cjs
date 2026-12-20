// Windows Actions 打包前按 Git blob 原始字节恢复白名单运行文件，避免 checkout 行尾转换。
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { files } = require('./package.cjs');

function restore(root, revision, names = files(root)) {
  const base = path.resolve(root), ref = String(revision || 'HEAD');
  for (const name of names) {
    const target = path.resolve(base, name);
    if (!target.startsWith(base + path.sep)) throw new Error('源码路径越界：' + name);
    const bytes = execFileSync('git', ['-c', 'core.autocrlf=false', 'show', ref + ':' + name],
      { cwd: base, encoding: 'buffer', windowsHide: true, maxBuffer: 32 * 1024 * 1024 });
    fs.writeFileSync(target, bytes);
  }
  return names.length;
}

if (require.main === module) {
  try {
    const count = restore(path.resolve(__dirname, '..'), process.env.GITHUB_SHA || 'HEAD');
    console.log('已按 Git 原始字节恢复 ' + count + ' 个运行文件');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { restore };
