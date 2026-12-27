// 从作者目录生成干净快照。以远端 main 为父提交，保留未受管理的远端文件。
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { names, prepare, retired } = require('./prepare-upload.cjs');
const policy = require('../update-policy.js');
const root = path.resolve(__dirname, '..');
const remote = 'https://github.com/' + policy.REPO + '.git';
// 仅接受作者核对过的父提交；缺失时不能从远端或历史常量猜测。
function checkedParent(marker) {
  if (!fs.existsSync(marker)) throw new Error('缺少 .rocket-main：请对比当前源码与远端 main，核实父提交后再准备发布。');
  if (!fs.lstatSync(marker).isFile() || fs.realpathSync(marker) !== marker) throw new Error('.rocket-main 路径异常');
  const expected = fs.readFileSync(marker, 'utf8').trim();
  if (!/^[a-f0-9]{40}$/.test(expected)) throw new Error('.rocket-main 不是有效的完整提交 SHA');
  return expected;
}

function git(cwd, ...args) {
  return execFileSync('git', ['-c', 'core.autocrlf=false', ...args], {
    cwd, encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'], windowsHide: true
  }).trim();
}
function upload(dir, url, expected, dryRun) {
  const { version, name } = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  git(dir, 'init', '-q');
  git(dir, 'symbolic-ref', 'HEAD', 'refs/heads/main');
  git(dir, 'fetch', '-q', '--no-tags', '--depth=1', url, 'refs/heads/main');
  const parent = git(dir, 'rev-parse', 'FETCH_HEAD');
  const previous = JSON.parse(git(dir, 'show', parent + ':manifest.json'));
  const identity = name === '火箭队' && ['火箭队', '火箭队 · 闪光雷达'].includes(previous.name);
  if (!identity || policy.compare(version, previous.version) <= 0) throw new Error('请核对仓库并将 manifest.json 的版本号提高到 ' + previous.version + ' 以上');
  if (parent !== expected) throw new Error('远端有其他提交，请先核对并合并。当前 main 为 ' + parent);
  git(dir, 'update-ref', 'refs/heads/main', parent);
  git(dir, 'read-tree', parent);
  git(dir, 'add', '--', ...names);
  git(dir, 'rm', '--cached', '--ignore-unmatch', '--', ...retired);
  const changes = git(dir, 'diff', '--cached', '--name-only').split('\n');
  if (!changes.includes('manifest.json') || changes.some(n => !names.includes(n) && !retired.includes(n))) throw new Error('上传清单异常');
  console.log('即将上传 ' + changes.length + ' 个变更文件，版本 ' + version);
  git(dir, '-c', 'user.name=清明', '-c', 'user.email=NaviS1mple0126@users.noreply.github.com',
    'commit', '-q', '-m', '发布火箭队 v' + version);
  const commit = git(dir, 'rev-parse', 'HEAD');
  if (!dryRun) git(dir, 'push', url, 'HEAD:refs/heads/main');
  return commit;
}

function publish(dryRun) {
  const marker = path.join(root, '.rocket-main');
  const expected = checkedParent(marker);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rocket-publish-'));
  try {
    const dir = prepare(path.join(tmp, 'source'));
    const run = args => execFileSync(process.execPath, args, { cwd: dir, stdio: 'inherit' });
    run(['scripts/check.cjs']);
    run(['--test', ...names.filter(n => n.endsWith('.test.js'))]);
    const commit = upload(dir, remote, expected, dryRun);
    if (dryRun) return console.log('演练通过，未推送。');
    fs.writeFileSync(marker, commit + '\n', 'utf8');
    console.log('源码已上传。发布结果请查看 https://github.com/' + policy.REPO + '/actions');
  } finally {
    if (path.dirname(tmp) === path.resolve(os.tmpdir()) && path.basename(tmp).startsWith('rocket-publish-')) {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
}
if (require.main === module) {
  try {
    if (process.argv.slice(2).some(arg => arg !== '--dry-run')) throw new Error('参数仅支持 --dry-run');
    publish(process.argv.includes('--dry-run'));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { git, upload, checkedParent };
