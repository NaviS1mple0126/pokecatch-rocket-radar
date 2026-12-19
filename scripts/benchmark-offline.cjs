// 对同一套浏览器冒烟流程比较上一份串行安装包与当前并行源码。
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');

function run(args) {
  const started = performance.now();
  const result = spawnSync(process.execPath, ['--experimental-websocket', 'scripts/browser-smoke.cjs', '--fast-start', ...args], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 300000
  });
  if (result.status !== 0) throw new Error((result.stdout || '') + (result.stderr || '离线基准失败'));
  return { seconds: (performance.now() - started) / 1000 };
}

function benchmark(archive = path.join(root, 'dist', 'rocket-radar-1.3.5.zip')) {
  if (!fs.existsSync(archive)) throw new Error('缺少改造前的 1.3.5 基准包');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rocket-offline-bench-'));
  try {
    const extracted = spawnSync('tar.exe', ['-xf', archive, '-C', temp], { windowsHide: true, encoding: 'utf8' });
    if (extracted.status !== 0) throw new Error(extracted.stderr || '基准包解压失败');
    return { serial: run(['--allow-sequential', '--root=' + temp]).seconds, parallel: run([]).seconds };
  } finally {
    const resolved = path.resolve(temp), prefix = path.resolve(os.tmpdir()) + path.sep;
    if (!resolved.startsWith(prefix) || !path.basename(resolved).startsWith('rocket-offline-bench-')) {
      throw new Error('基准临时目录边界异常');
    }
    fs.rmSync(resolved, { recursive: true, force: true });
  }
}

if (require.main === module) {
  try { console.log(JSON.stringify(benchmark(), null, 2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}

module.exports = { benchmark };
