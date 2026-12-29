// 向空目录导出经过审核的文件，不扫描个人文件夹。
const fs = require('node:fs');
const path = require('node:path');
const { files } = require('./package.cjs');
const root = path.resolve(__dirname, '..');
const names = [...files(),
  'tests/padding-speed-learning.test.js','scripts/build-padding-speed-proof.cjs','scripts/verify-padding-speed-history.cjs','scripts/history-padding-speed-chrome-scenario.cjs','docs/800-padding-speed-learning.md','docs/800-padding-speed-history.jsonl',
  'scripts/build-ranking-data.cjs', 'scripts/verify-ranking-source.cjs', 'scripts/ranking-source-0.6.331.json', 'tests/ranking.test.js', 'tests/ranking-detail.test.js', 'tests/trade-page.test.js', 'tests/dex-overview.test.js', 'tests/nursery-monitor.test.js', 'tests/nursery-eta.test.js', 'tests/nursery-feed.test.js', 'tests/mon-visuals.test.js', 'tests/nursery-cycle.test.js', 'tests/nursery-resume.test.js', 'tests/nursery-executor.test.js', 'tests/nursery-task-ui.test.js', 'tests/nature-forecast.test.js', 'tests/nature-planner.test.js', 'tests/nature-proposals.test.js', 'tests/nature-recommendation.test.js', 'tests/nature-content.test.js', 'tests/nature-navigation.test.js', 'tests/nature-proposals-session-ui.test.js', 'tests/nature-native.test.js', 'tests/nature-session.test.js', 'tests/nature-ui.test.js',
  'scripts/benchmark-hud-idle.cjs', 'scripts/benchmark-road-progress.cjs',
  'scripts/operation-browser-smoke.cjs',
  'scripts/release-soak-smoke.cjs',
  'docs/715-ui-handoff.md', 'scripts/ui-page-proof.cjs', 'scripts/release-ui-smoke.cjs',
  'scripts/release-benchmark.cjs',
  'scripts/release-startup.cjs',
  'scripts/release-upgrade-smoke.cjs',
  'tests/task-status.test.js',
  'scripts/candy-layout-smoke.cjs', 'scripts/verify-game-compat.cjs', 'scripts/verify-capability-holdout.cjs','scripts/verify-historical-read.cjs','scripts/verify-historical-berry.cjs','scripts/verify-historical-trade-settlement.cjs','scripts/verify-road-history.cjs','scripts/verify-historical-road-runtime.cjs','scripts/verify-history-road-chrome.cjs','scripts/history-road-chrome-sandbox.cjs','scripts/verify-historical-nature.cjs','scripts/history-nursery-chrome-scenario.cjs','scripts/history-growth-chrome-scenario.cjs','scripts/history-berry-chrome-scenario.cjs','scripts/history-candy-ui-chrome-scenario.cjs','scripts/audit-history-candy-ui.cjs','docs/800-history-candy-ui-static.jsonl','docs/800-history-candy-ui.md','docs/history-spider-native-ui-results.json','docs/history-candy-ui-production-results.json','docs/history-candy-nature-trusted-results.json','docs/history-800-candidate-final-results.json','docs/history-800-route-progress-benchmark.json','docs/history-800-speed-final-results.json','docs/800-release-acceptance.md','docs/history-operation-scoped-chrome-results.json','scripts/history-evolution-chrome-scenario.cjs','scripts/history-evolution-clock-chrome-scenario.cjs','scripts/verify-history-evolution-clock.cjs','docs/800-history-evolution-clock-holdout.jsonl','docs/800-history-evolution-clock-regression.jsonl','docs/800-history-evolution-clock.jsonl','docs/800-history-evolution-clock.md','scripts/historical-nature-dom.js','scripts/verify-history-nature-full.cjs','scripts/verify-history-nature-local.cjs','scripts/verify-history-nature-purchase-local.cjs','docs/800-history-nature-purchase-local.json','docs/800-history-nature-purchase-local.md','docs/800-history-nature-local-execute.json','docs/800-history-nature-local-execute.md','scripts/historical-cloud-sdk-fixture.js','scripts/verify-history-cloud-sdk.cjs','docs/800-history-cloud-sdk.md','docs/800-history-cloud-sdk.jsonl','scripts/history-cloud-chrome-page.js','scripts/verify-history-cloud-chrome.cjs','docs/800-history-cloud-chrome.md','docs/800-history-cloud-chrome-results.json','scripts/verify-history-candy-receipt.cjs','scripts/verify-history-cloud-local-interface.cjs','scripts/audit-history-cloud-interval.cjs','scripts/audit-history-cloud-component-holdout.cjs','docs/800-history-cloud-component-holdout-compare.jsonl','docs/800-history-cloud-component-holdout-interval.jsonl','docs/800-history-cloud-component-holdout-local.jsonl','docs/800-history-cloud-component-holdout.md','docs/800-history-cloud-interval.jsonl','docs/800-history-cloud-local-interface.md','docs/800-history-cloud-local-interface.jsonl','scripts/verify-history-nature-receipt.cjs','docs/800-history-nature-local-receipt-before.jsonl','docs/800-history-nature-local-receipt.jsonl','docs/800-history-nature-local-receipt.md','scripts/audit-history-candy-module-scope.cjs','scripts/verify-history-candy-minimal.cjs','docs/800-history-candy-minimal.md','docs/800-history-candy-minimal.jsonl','docs/800-history-candy-minimal-official.jsonl','docs/800-history-candy-module-scopes.json','docs/800-history-candy-local-receipt.jsonl','docs/800-history-candy-local-receipt.md','scripts/verify-history-berry-receipt.cjs','docs/history-berry-persistence.md','docs/history-berry-persistence-results.jsonl','docs/history-berry-chrome-results.json','docs/history-nursery-persistence-results.json','docs/history-nursery-local-execute-results.json','docs/800-history-growth-cloud.jsonl','docs/800-compat-validation.md','docs/800-handoff-status.md','docs/history-road-chrome-acceptance.md','docs/history-road-chrome-results.json','docs/history-road-account-epoch-results.json','docs/history-growth-chrome-results.json','docs/history-evolution-chrome-results.json','docs/history-final-native-growth-road-nursery.json','docs/history-nursery-chrome-acceptance.md','docs/history-nursery-chrome-results.json','docs/p3-nature-full-evidence.md','tests/cloud-account-epoch.test.js','tests/cloud-account-bridge.test.js','scripts/verify-history-growth.cjs','scripts/verify-simple-evolution.cjs','scripts/verify-evolution-extended.cjs','scripts/benchmark-evolution-summary.cjs','docs/800-history-evolution-benchmark.jsonl','docs/800-history-evolution-extended-optimized.jsonl','scripts/build-evolution-simple-proof.cjs','docs/800-history-evolution-bridge.jsonl','docs/800-history-evolution-extended.jsonl','scripts/historical-game-harness.cjs','docs/800-history-growth.md','docs/800-history-growth.jsonl','docs/800-history-growth-diff.jsonl','docs/800-history-growth-sections.json','docs/800-history-growth-simple.jsonl','scripts/audit-read-closures.cjs','scripts/verify-independent-build.cjs','tests/read-closure-audit.test.js', 'tests/native-capabilities.test.js', 'scripts/build-native-execution-compat.cjs',
  'tests/candy.test.js', 'tests/candy-native-ui.test.js', 'tests/daily-counters.test.js', 'tests/game-compat.test.js', 'tests/native-execution-compat.test.js', 'tests/native-prediction-contract.test.js', 'tests/native-padding-contract.test.js', 'tests/native-trade-contract.test.js', 'tests/road-candidate-scope.test.js',
  'tests/road-fixed-target.test.js', 'tests/road-reservation-eta.test.js', 'tests/road-safari-lookup.test.js',
  'tests/road-settings-safety.test.js', 'tests/road-subtabs.test.js', 'tests/today-evolution.test.js',
  'scripts/historical-bridge-harness.cjs',
  'scripts/audit-historical-nursery.cjs',
  'scripts/verify-historical-nursery.cjs','scripts/verify-offline-chroma-native.cjs',
  'tests/fixtures/history-nursery-oracle.cjs',
  'tests/fixtures/trade-native-catalogue-0332.json', 'tests/fixtures/trade-native-catalogue.cjs',
  '.github/workflows/release.yml', '.gitignore', 'CLAUDE.md',
  'publish.cmd', 'scripts/package.cjs', 'scripts/prepare-upload.cjs', 'scripts/verify-release.cjs', 'scripts/benchmark-offline.cjs',
  'scripts/publish.cjs', 'scripts/browser-smoke.cjs', 'scripts/berry-browser-smoke.cjs', 'scripts/tracking-recovery-smoke.cjs', 'scripts/capture-padding-smoke.cjs', 'scripts/check.cjs', 'scripts/restore-source-bytes.cjs',
  'tests/berries-hud.test.js', 'tests/berries-integration.test.js', 'tests/berries.test.js',
  'tests/berry-renewal.test.js', 'tests/encounters.test.js', 'tests/helpers.cjs',
  'tests/hud-dock.test.js', 'tests/hud-selection.test.js', 'tests/road-browse.test.js', 'tests/road-reservation.test.js', 'tests/hud-selection-fixture.cjs', 'tests/hud-live-display.test.js', 'tests/hud.test.js', 'tests/hud-polish.test.js', 'tests/hud-road-panels.test.js', 'tests/hud-update-layers.test.js', 'tests/hud-audit.test.js', 'tests/rocket-theme.test.js',
  'tests/integration.test.js', 'tests/offline.test.js', 'tests/road-shiny.test.js',
  'tests/save-store.test.js', 'tests/task-runtime.test.js', 'tests/operation-coordinator.test.js', 'tests/operation-port-fixture.cjs', 'tests/tracking-safety.test.js',
  'tests/updates.test.js', 'tests/mirror-windows.test.js', 'tests/publish-mirrors.test.js', 'scripts/publish-mirrors.cjs',
  'ios/panel.js', 'scripts/build-ios-userscript.cjs', 'tests/ios-userscript.test.js', 'docs/ios-userscript.md', 'docs/p3-compat-handoff.md', 'docs/7110-compat-handoff.md', 'docs/7111-egg-outcome-handoff.md', 'docs/7111-next-handoff.md', 'docs/7112-spider-handoff.md', 'scripts/verify-egg-outcome.cjs',
  'tests/fixtures/encounter-oracle.cjs',  'tests/publish.test.js',
  'tests/folder.test.js', 'tests/native-navigation.test.js', 'tests/native-navigation-lifecycle.test.js', 'tests/native-navigation-harness.cjs', 'tests/mobile-updates.test.js', 'tests/offline-target.test.js',
  'tests/offline-window.test.js', 'tests/tracking-recovery.test.js', 'tests/capture-padding.test.js', 'tests/capture-return.test.js',
  'tests/fixtures/capture-oracle.cjs', 'tests/padding-strategy.test.js', 'scripts/hud-layout-smoke.cjs', 'scripts/road-track-render-smoke.cjs','scripts/visual-stability-smoke.cjs', 'scripts/nature-layout-smoke.cjs', 'scripts/nursery-layout-smoke.cjs', 'scripts/offline-auto-raid-smoke.cjs', 'scripts/offline-history-proof.cjs',
  'tests/today-tasks.test.js', 'tests/today-road.test.js', 'tests/today-ui.test.js', 'tests/today-integration.test.js', 'tests/today-alerts.test.js', 'tests/today-harvest.test.js', 'tests/today-dashboard-runtime.test.js', 'tests/today-friend-gifts.test.js',
  'tests/hud-idle-performance.test.js', 'tests/native-dex-cache.test.js', 'tests/nursery-auto-ditto.test.js', 'tests/nursery-belue-native.test.js', 'tests/nursery-directed-integration.test.js', 'tests/nursery-family.test.js', 'tests/nursery-growth-perf.test.js', 'tests/nursery-retire-native.test.js', 'tests/nursery-target-prediction.test.js', 'tests/nursery-targets.test.js', 'tests/nursery-training-parents.test.js', 'tests/offline-idle-perf.test.js', 'tests/raidlab-host.test.js', 'tests/road-precise-natural.test.js', 'tests/road-route-performance.test.js', 'tests/title-continue.test.js', 'tests/trade-forecast.test.js', 'tests/trade-session.test.js',
  'tests/hud-sweep-region.test.js', 'tests/hud-offline-options.test.js', 'tests/manual-native-permissions.test.js',
  'tests/shiny-inventory.test.js', 'tests/shiny-bonus.test.js', 'tests/berry-discovery.test.js', 'tests/road-reliability.test.js', 'tests/legend-availability.test.js', 'tests/legend-team.test.js', 'tests/raidlab-away.test.js', 'tests/elite-chroma-accuracy.test.js', 'tests/offline-raid-refresh.test.js','tests/offline-normal-terminal.test.js', 'tests/mobile-raid-pool.test.js', 'tests/sweep-resume.test.js'
];
function prepare(target, from = root) {
  if (fs.existsSync(target)) throw new Error('上传目录已存在，请先检查其中内容：' + target);
  // 只比对 tests/ 内的测试入口；不递归搜集源码，不把未审查文件带入快照。
  const missing = fs.readdirSync(path.join(from, 'tests')).filter(n => n.endsWith('.test.js') && !names.includes('tests/' + n));
  if (missing.length) throw new Error('开发导出缺少已发现的测试，请先审查白名单（不会自动收录）：' + missing.join(', '));
  for (const name of names) {
    const file = path.join(from, name), to = path.join(target, name);
    if (!fs.lstatSync(file).isFile() || fs.realpathSync(file) !== file) throw new Error('源码路径异常：' + name);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(file, to, fs.constants.COPYFILE_EXCL);
  }
  return target;
}
if (require.main === module) {
  const version = require('../manifest.json').version;
  console.log('可上传源码：' + prepare(path.join(root, 'dist', 'github-upload-' + version)));
}
// 仅删除明确退役的受管理文件，不触及仓库中的其他文件。
const retired = ['tests/trade-native.test.js', 'tests/trade-content.test.js','tests/trade-singleton.test.js','tests/trade-timing.test.js','scripts/build-trade-singleton-data.cjs','trade-singleton-data.js','trade-singleton.js', 'trade-plan.js','trade-plan.css','trade-plan-ui.js','trade-auto-ui.js','scripts/trade-layout-smoke.cjs','tests/trade-plan.test.js','tests/trade-auto-ui.test.js','tests/native-trade.test.js', 'trade.css', 'trade-data.js', 'trade-ui.js', 'trades.js', 'tests/trades.test.js', 'tests/trade-integration.test.js', 'tests/fixtures/trade-basis.json', 'tests/fixtures/trade-oracle.cjs', 'road-queue.js', 'road-resume.js', 'road-collection.js',
  'tests/road-collection.test.js', 'tests/road-collection-integration.test.js', 'scripts/road-collection-smoke.cjs'];
module.exports = { prepare, names, retired };
