// 用户可手动运行或自行安装当前用户定时任务；更新时保持安装路径不变。
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const policy = require('../update-policy.js'), core = require('./core.cjs');
function browserRunning() {
  const result = spawnSync('tasklist.exe', ['/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true });
  return result.status !== 0 || /"(?:chrome|msedge)\.exe"/i.test(result.stdout);
}
async function latest(version, download = core.download) {
  for (const url of policy.SOURCES) {
    try {
      const body = await download(url, 128 * 1024);
      return policy.metadata(body.toString('utf8'), version);
    } catch (error) {
      if (url === policy.SOURCES.at(-1)) throw error;
    }
  }
}
async function main() {
  const root = path.resolve(__dirname, '..');
  if (process.platform !== 'win32') throw new Error('文件夹更新器目前支持Windows');
  if (Number(process.versions.node.split('.')[0]) < 20) throw new Error('请先安装Node.js 20或更新版本');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  if (process.argv.includes('--install-task')) {
    const name = 'RocketRadarUpdate-' + core.sha256(Buffer.from(root)).slice(0, 12);
    const task = '"' + process.execPath + '" "' + __filename + '" --apply';
    const query = spawnSync('schtasks.exe', ['/Query', '/TN', name], { windowsHide: true, encoding: 'utf8' });
    if (query.status === 0) { console.log('本目录的更新任务已存在：' + name); return; }
    const r = spawnSync('schtasks.exe', ['/Create', '/TN', name, '/TR', task, '/SC', 'HOURLY', '/MO', '6', '/IT', '/RL', 'LIMITED'], { windowsHide: true, encoding: 'utf8' });
    if (r.status !== 0) throw new Error('无法安装当前用户定时任务，可继续手动运行update.cmd：' + r.stderr);
    console.log('已创建每6小时检查的任务：' + name + '。浏览器未关闭时会跳过替换。'); return;
  }
  const release = await latest(manifest.version);
  if (!release.available) { console.log('当前已是最新发布版：' + manifest.version); return; }
  console.log('发现新版 ' + release.version + '，当前 ' + manifest.version);
  if (!process.argv.includes('--apply')) { console.log('运行 node updater/update.cjs --apply 执行更新'); return; }
  if (browserRunning()) {
    console.log('Chrome或Edge仍在运行，已跳过文件替换。关闭浏览器后再运行update.cmd。'); return;
  }
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rocket-update-'));
  try {
    const archive = await core.download(release.download, 40 * 1024 * 1024);
    let expected = release.digest;
    if (!expected && release.checksum) {
      const text = (await core.download(release.checksum, 4096)).toString('utf8').trim();
      const match = text.match(/^([a-f0-9]{64})\s+([^\r\n]+)$/i);
      if (match && match[2] === release.asset) expected = match[1].toLowerCase();
    }
    if (!expected || core.sha256(archive) !== expected || archive.length !== release.bytes) throw new Error('安装包完整性校验失败，未替换任何文件');
    const zip = path.join(temp, 'release.zip'), stage = path.join(temp, 'stage');
    fs.writeFileSync(zip, archive); fs.mkdirSync(stage);
    core.extract(zip, stage);
    if (browserRunning()) { console.log('检测到浏览器重新启动，已跳过替换，请关闭后重试。'); return; }
    const result = core.apply(stage, root, release.version);
    console.log('已更新至 ' + result.version + '。备份：' + result.backup);
    console.log('请到浏览器扩展管理页重新加载火箭队，再刷新游戏页。');
  } finally {
    const resolved = path.resolve(temp), prefix = path.resolve(os.tmpdir()) + path.sep;
    if (!resolved.startsWith(prefix) || !path.basename(resolved).startsWith('rocket-update-')) throw new Error('临时目录边界异常');
    fs.rmSync(resolved, { recursive: true, force: true });
  }
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { main, latest };
