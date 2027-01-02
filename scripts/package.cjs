// 使用系统ZIP实现生成仅含运行文件的发布包，不包含存档、代理文档或测试夹具。
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
// 固定清单同时用于打包和上传，避免带入本地临时脚本。
function files() {
  return [
    'README.md', 'RELEASE_NOTES.md', 'actual-odds.js', 'road-preferences.js', 'road-diagnostic.js', 'road-display-plan.js', 'road-reservation.js',
    'berries.js', 'berry-actions.js', 'berry-auto.js', 'ranking.js', 'ranking-detail.js', 'ranking-data.js', 'ranking.css', 'nursery-support-ui.js', 'sandbox/nursery-support.js', 'nursery-monitor.js', 'nursery-targets.js', 'native-execution-compat-data.js', 'native-evolution-proof-data.js', 'native-execution-compat.js', 'native-capabilities.js', 'berry-native.js', 'cloud-account-epoch.js', 'native-prediction-contract.js', 'native-padding-speed-proof-data.js', 'native-padding-contract.js','native-legend-depart.js','native-nursery-guest.js', 'native-nursery-strategy.js', 'native-nursery-support-plan.js', 'native-nursery-auto-exec.js', 'nursery-strategy-session.js', 'nursery-strategy-plan.js', 'nursery-strategy-executor.js', 'padding-speed-native.js', 'native-trade-contract.js', 'nursery-target-prediction.js', 'nursery-feed.js', 'nursery-cycle.js', 'nursery-resume.js', 'nursery-executor.js', 'nursery-wishlist-ui.js', 'nursery-task-ui.js', 'nursery.css', 'dex-overview.js',
    'berry-ui.js', 'berry.css', 'catch-data.js',
    'content.js', 'title-continue.js', 'capture-outcome.js', 'tracking-pace.js', 'padding-strategy.js', 'padding-ui.js', 'padding-speed-learning.js', 'tracking-padding.js', 'data.js', 'encounter-data.js',
    'encounters.js', 'folder-update.js', 'form-display.js',
    'habitats.js', 'task-runtime.js', 'keep-alive.js', 'keep-alive-native.js', 'hud-shell.js', 'hud-ui.js',
    'hud.css', 'dashboard.css', 'icons/rocket-128.png', 'icons/rocket-16.png',
    'icons/rocket-32.png', 'icons/rocket-48.png', 'install-auto-update.cmd',
    'installer.css', 'installer.html', 'installer.js',
    'manifest.json', 'map-actions.js', 'offline-preferences.js', 'offline-auto-v2.js', 'legend-sweep.js', 'legend-team.js', 'elite-loader.js',
    'elite-engine.html', 'elite-engine-host.js',
    'offline-engine.js',
    'offline-estimates.js', 'offline-target.js', 'offline-launcher.js', 'offline-observer.js', 'raid-pool.js', 'boss-k-ui.js',
    'offline-state.js', 'offline-ui.js', 'offline-window.js', 'offline-window-background.js', 'offline.css',
    'offline.html', 'prevoLevel.js', 'road-shiny.js',
    'routing.js', 'sandbox/offline-compat.js', 'sandbox/offline-runtime.js',
    'sandbox/offline.html', 'sandbox/raidlab.html', 'sandbox/raidlab-host.js', 'raidlab-page.html', 'raidlab-offscreen.html', 'raidlab-page.js', 'raidlab-background.js',
    'sandbox/elite-custom-box.js', 'sandbox/elite-custom-engine.js', 'sandbox/elite-modes.js',
    'sandbox/elite-time-env.js', 'sandbox/elite-utils.js', 'sandbox/elite-worker.js',
    'sandbox/elite-worker-pool.js', 'sandbox/elite-engine-glue.js', 'sandbox/elite-wasm.js',
    'sandbox/elite-assets.js', 'sandbox/elite-data.js', 'sandbox/elite-reach.js', 'save-store.js', 'sandbox/raidlab-runtime.js', 'sandbox/raidlab-roster.js',
    'sandbox/raidlab-snapshot.js', 'sandbox/raidlab-battle.js', 'sandbox/raidlab-engine.js', 'tracking-controller.js',
    'shiny-bonus.js', 'shiny-inventory.js', 'trade-native.js', 'trade-forecast.js', 'trade-session.js', 'operation-client.js', 'operation-coordinator.js', 'trade-page.js', 'trade-page.css', 'target-berries.js', 'arrival-risk.js', 'road-journal.js', 'hud-viewport.js',
    'tracking-runner.js', 'tracking.js', 'tracking-recovery.js', 'nursery-eta.js', 'nature-planner.js', 'nature-recommendation.js', 'nature-forecast.js', 'nature-native.js', 'nature-session.js', 'nature-ui.js', 'nature.css', 'candy-planner.js', 'candy-native.js', 'candy-native-ui.js', 'candy-session.js', 'candy-ui.js', 'candy.css', 'mon-tier-native.js', 'native-dex-cache.js', 'navigation-main.js', 'navigation-bridge.js',

    'today-road-ledger.js', 'today-road-background.js', 'today-road.js', 'today-tasks.js', 'today-ui.js', 'today-overview.js', 'today-alerts.js', 'today-harvest-native.js', 'today-harvest-ledger.js', 'today-harvest-background.js', 'today-runtime.js', 'today-legends.js', 'today-evolution-native.js', 'today-friend-gifts.js',
    'update-background.js', 'update-policy.js', 'update-ui.js', 'wishlist.js',
    'update.cmd', 'updater/core.cjs', 'updater/update.cjs'];
}
function pack(root = path.resolve(__dirname, '..'), output = path.join(root, 'dist')) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  require(path.join(root, 'update-policy.js')).parts(manifest.version);
  const stage = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rocket-release-')));
  fs.mkdirSync(output, { recursive: true });
  const name = '火箭队-' + manifest.version + '.zip', zip = path.resolve(output, name);
  if (fs.existsSync(zip)) throw new Error('发布包已存在，请先确认版本或选择新的输出目录：' + zip);
  try {
    const entries = files(root).map(file => {
      const from = path.join(root, file), to = path.join(stage, file);
      if (!fs.lstatSync(from).isFile() || fs.realpathSync(from) !== from) throw new Error('运行文件异常：' + file);
      fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to);
      return { path: file, sha256: hash(fs.readFileSync(from)) };
    });
    fs.writeFileSync(path.join(stage, 'runtime-files.json'), JSON.stringify({ version: manifest.version, files: entries }, null, 2) + '\n', 'utf8');
    const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      '$ErrorActionPreference="Stop"; Add-Type -AssemblyName System.IO.Compression; Add-Type -AssemblyName System.IO.Compression.FileSystem; $z=[IO.Compression.ZipFile]::Open($env:PCG_RELEASE_ZIP,[IO.Compression.ZipArchiveMode]::Create); try {' +
      'foreach($f in [IO.Directory]::EnumerateFiles($env:PCG_RELEASE_STAGE,"*",[IO.SearchOption]::AllDirectories)){' +
      '$n=$f.Substring($env:PCG_RELEASE_STAGE.Length+1).Replace([char]92,[char]47); [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z,$f,$n) | Out-Null }} finally {$z.Dispose()}'],
    { env: { ...process.env, PCG_RELEASE_STAGE: stage, PCG_RELEASE_ZIP: zip }, encoding: 'utf8', windowsHide: true });
    if (result.status !== 0) throw new Error(result.stderr || 'ZIP打包失败');
    fs.writeFileSync(zip + '.sha256', hash(fs.readFileSync(zip)) + '  ' + name + '\n', 'utf8');
    // 供浏览器目录授权升级使用，直接验证 GitHub 提供的资源摘要，无需第三方解压库。
    const bundle = zip.replace(/\.zip$/, '.json');
    const data = [...entries.map(e => e.path), 'runtime-files.json'].map(file =>
      [file, fs.readFileSync(path.join(stage, file)).toString('base64')]);
    fs.writeFileSync(bundle, JSON.stringify(data), { flag: 'wx' });
    return { version: manifest.version, zip, bundle, checksum: zip + '.sha256', count: entries.length };
  } finally {
    // 删除前确认只处理刚创建的临时目录，不对安装目录做递归删除。
    const resolved = path.resolve(stage), temp = path.resolve(os.tmpdir()) + path.sep;
    if (!resolved.startsWith(temp) || !path.basename(resolved).startsWith('rocket-release-')) throw new Error('临时路径校验失败');
    fs.rmSync(resolved, { recursive: true, force: true });
  }
}
if (require.main === module) {
  try { console.log(JSON.stringify(pack(), null, 2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
// 只发布正式版本的公开字段，两个更新器共用同一校验规则。
function metadata(release, version) {
  const { tag_name, html_url, body, draft, prerelease } = release;
  const assets = release.assets.map(({ name, label, size, digest, browser_download_url }) =>
    ({ name, label, size, digest, browser_download_url }));
  const text = JSON.stringify({ tag_name, html_url, body, draft, prerelease, assets }) + '\n';
  const info = require('../update-policy.js').metadata(text, version);
  if (info.version !== version) throw new Error('正式版与打包版本不一致');
  return text;
}
module.exports = { files, pack, hash, metadata };
