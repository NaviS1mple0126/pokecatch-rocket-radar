// 使用 Node 内置能力检查语法、文本格式和生产脚本只读边界，不引入工具依赖。
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const production = [...new Set([...manifest.content_scripts.flatMap(s => s.js), manifest.background.service_worker, 'update-policy.js', 'folder-update.js', 'installer.js', 'offline-engine.js', 'offline-estimates.js', 'offline-target.js', 'offline-ui.js', 'sandbox/offline-compat.js'])];
const testFiles = fs.readdirSync(path.join(root, 'tests')).filter(f => f.endsWith('.test.js')).map(f => 'tests/' + f);
production.push('ios/panel.js', 'offline-window.js', 'offline-window-background.js', 'today-road-ledger.js', 'today-road-background.js', 'today-harvest-ledger.js', 'today-harvest-background.js', 'operation-coordinator.js');
testFiles.push('scripts/verify-nursery-page-trace.cjs','scripts/verify-road-export-adaptation.cjs','scripts/verify-legend-adaptive.cjs','scripts/verify-today-fete-native.cjs','scripts/inspect-growth-surfaces.cjs','scripts/verify-evolution-live.cjs','scripts/verify-growth-live.cjs','scripts/verify-nursery-compatible-source.cjs','scripts/verify-wish-runtime.cjs','scripts/verify-nursery-pool.cjs','scripts/verify-nursery-egg-aware.cjs');
testFiles.push('scripts/build-padding-speed-proof.cjs','scripts/verify-padding-speed-history.cjs','scripts/history-padding-speed-chrome-scenario.cjs');
testFiles.push('scripts/build-evolution-simple-proof.cjs','scripts/verify-simple-evolution.cjs','scripts/verify-evolution-extended.cjs','scripts/benchmark-evolution-summary.cjs','scripts/historical-bridge-harness.cjs');
testFiles.push('scripts/audit-historical-nursery.cjs');
testFiles.push('scripts/verify-target-page-native.cjs','scripts/verify-820-capture.cjs','scripts/verify-road-cache-miss.cjs','scripts/verify-padding-cache-recovery.cjs','scripts/verify-road-family-stock.cjs','scripts/verify-road-padding-cycle.cjs','scripts/verify-native-legend-depart.cjs','scripts/verify-offline-640-native.cjs','scripts/verify-native-sweep-640.cjs','scripts/verify-nursery-640-read.cjs','scripts/verify-nursery-640-eta.cjs','scripts/verify-nursery-640-future.cjs','scripts/verify-nursery-640-multiple.cjs','scripts/verify-cache-640-recovery.cjs','scripts/verify-boss-forecast.cjs','scripts/verify-boss-padding-rotom.cjs','scripts/verify-boss-rotom-auto.cjs','scripts/verify-boss-padding-daily.cjs','scripts/verify-boss-padding-stop.cjs','scripts/verify-boss-handoff.cjs','scripts/verify-candy-640-native.cjs','scripts/verify-nature-640-native.cjs','scripts/verify-growth-640-activity.cjs','scripts/verify-today-640-native.cjs','scripts/verify-ranking-640.cjs','scripts/verify-padding-source-replan.cjs');
testFiles.push('scripts/verify-historical-nursery.cjs','scripts/verify-offline-chroma-native.cjs','scripts/verify-nursery-strategy-native.cjs','scripts/verify-nursery-strategy.cjs','scripts/verify-nursery-auto-native.cjs','scripts/verify-nursery-support-auto-plan.cjs');
testFiles.push('tests/fixtures/history-nursery-oracle.cjs');
testFiles.push('tests/fixtures/capture-oracle.cjs');
testFiles.push('scripts/nursery-layout-smoke.cjs');
testFiles.push('scripts/operation-browser-smoke.cjs');
testFiles.push('scripts/release-soak-smoke.cjs');
testFiles.push('scripts/verify-keep-native.cjs','scripts/verify-candy-large-native.cjs','scripts/verify-nursery-wish-schedule.cjs','scripts/verify-road-family-member-native.cjs','scripts/boss-recovery-browser-smoke.cjs','tests/nursery-task-ui-fixture.cjs','scripts/verify-road-wish-market-native.cjs','scripts/verify-boss-target-auto.cjs','scripts/verify-boss-target-mega.cjs','scripts/verify-nursery-spiky.cjs','scripts/verify-boss-target-daily.cjs','scripts/verify-road-league-shelter-native.cjs','scripts/verify-road-phenomenon-native.cjs','scripts/verify-boss-target-world.cjs');
testFiles.push('scripts/release-ui-smoke.cjs','scripts/ui-page-proof.cjs');
testFiles.push('scripts/release-benchmark.cjs');
testFiles.push('scripts/release-startup.cjs');
testFiles.push('scripts/release-upgrade-smoke.cjs');
testFiles.push('scripts/verify-capability-holdout.cjs','scripts/verify-historical-read.cjs','scripts/verify-historical-berry.cjs','scripts/verify-history-berry-quiet.cjs','scripts/berry-source-fixtures.cjs','scripts/build-berry-context.cjs','scripts/verify-berry-adaptive.cjs','scripts/verify-road-family-weights.cjs','scripts/verify-road-native-rate.cjs','scripts/verify-xp-adaptive.cjs','scripts/build-candy-context.cjs','scripts/candy-source-fixtures.cjs','scripts/verify-candy-adaptive.cjs','scripts/verify-combined-adaptation.cjs','scripts/verify-native-padding-growth.cjs','scripts/verify-history-candy-adaptive.cjs','scripts/verify-road-habitats-bridge.cjs','scripts/verify-road-habitats.cjs','scripts/verify-road-stage-bridge.cjs','scripts/verify-historical-trade-settlement.cjs','scripts/verify-road-history.cjs','scripts/verify-historical-road-runtime.cjs','scripts/verify-history-road-chrome.cjs','scripts/history-road-chrome-sandbox.cjs','scripts/history-nursery-chrome-scenario.cjs','scripts/history-growth-chrome-scenario.cjs','scripts/history-berry-chrome-scenario.cjs','scripts/history-candy-ui-chrome-scenario.cjs','scripts/audit-history-candy-ui.cjs','scripts/history-evolution-chrome-scenario.cjs','scripts/history-evolution-clock-chrome-scenario.cjs','scripts/verify-history-evolution-clock.cjs','scripts/verify-historical-nature.cjs','scripts/historical-nature-dom.js','scripts/verify-history-nature-full.cjs','scripts/verify-history-nature-local.cjs','scripts/verify-history-nature-purchase-local.cjs','scripts/historical-cloud-sdk-fixture.js','scripts/verify-history-cloud-sdk.cjs','scripts/history-cloud-chrome-page.js','scripts/verify-history-cloud-chrome.cjs','scripts/verify-history-candy-receipt.cjs','scripts/verify-history-cloud-local-interface.cjs','scripts/audit-history-cloud-interval.cjs','scripts/audit-history-cloud-component-holdout.cjs','scripts/verify-history-nature-receipt.cjs','scripts/audit-history-candy-module-scope.cjs','scripts/verify-history-candy-minimal.cjs','scripts/verify-history-berry-receipt.cjs','scripts/offline-history-proof.cjs','scripts/historical-game-harness.cjs','scripts/verify-history-growth.cjs','scripts/verify-egg-outcome.cjs','scripts/audit-read-closures.cjs','scripts/verify-independent-build.cjs','scripts/build-native-execution-compat.cjs','scripts/berry-browser-smoke.cjs','scripts/road-track-render-smoke.cjs','scripts/visual-stability-smoke.cjs','scripts/hud-layout-smoke.cjs', 'scripts/nature-layout-smoke.cjs', 'scripts/candy-layout-smoke.cjs', 'scripts/offline-auto-raid-smoke.cjs', 'tests/fixtures/trade-native-catalogue.cjs');
const packaged=new Set(require('./package.cjs').files());
assert.ok(manifest.content_scripts.every(entry=>[...(entry.js||[]),...(entry.css||[])].every(file=>packaged.has(file))), 'manifest 引用的运行脚本须全部打包');
const files = [...new Set([...production,'sandbox/nursery-support.js','scripts/verify-nursery-support.cjs', 'updater/core.cjs', 'updater/update.cjs', 'scripts/package.cjs', 'scripts/publish.cjs', 'scripts/publish-mirrors.cjs', 'scripts/build-ios-userscript.cjs', 'scripts/prepare-upload.cjs', 'scripts/verify-release.cjs', 'scripts/benchmark-offline.cjs', 'scripts/restore-source-bytes.cjs', 'sandbox/offline-runtime.js', 'raidlab-background.js', 'raidlab-page.js', 'sandbox/raidlab-host.js', 'sandbox/raidlab-runtime.js', 'sandbox/raidlab-roster.js', 'sandbox/raidlab-snapshot.js', 'sandbox/raidlab-battle.js', 'sandbox/raidlab-engine.js', 'sandbox/elite-custom-box.js', 'sandbox/elite-custom-engine.js', 'sandbox/elite-modes.js', 'sandbox/elite-time-env.js', 'sandbox/elite-utils.js', 'sandbox/elite-worker.js', 'sandbox/elite-worker-pool.js', 'sandbox/elite-engine-glue.js', 'elite-engine-host.js', 'scripts/browser-smoke.cjs', 'scripts/tracking-recovery-smoke.cjs', 'scripts/capture-padding-smoke.cjs', ...testFiles, 'tests/helpers.cjs','tests/offline-raid-harness.cjs', 'tests/operation-port-fixture.cjs', 'tests/native-navigation-harness.cjs', 'tests/hud-selection-fixture.cjs', 'tests/fixtures/encounter-oracle.cjs',  'scripts/check.cjs'])];
const assets = ['sandbox/elite-assets.js', 'sandbox/elite-data.js', 'sandbox/elite-reach.js', 'sandbox/elite-wasm.js'];
files.push(...assets);
for (const file of files) {
  const bytes = fs.readFileSync(path.join(root, file));
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (!file.startsWith('sandbox/elite-')) assert.ok(text.split('\n').length <= 1000, file + ' 超过 1000 行');
  const syntax = spawnSync(process.execPath, ['--check', path.join(root, file)], { encoding: 'utf8', windowsHide: true });
  assert.equal(syntax.status, 0, file + '\n' + syntax.stderr);
  if (production.includes(file)) {
    const checkedStorage=file==='keep-alive.js'?text.replace(/root\.sessionStorage\.setItem\(SELF,String\((?:now\(\)|t)\)\)/g,'').replace(/root\.sessionStorage\.removeItem\(SELF\)/g,''):text;
    assert.ok(!/\b(?:localStorage|sessionStorage)\s*(?:\.\s*(?:setItem|removeItem|clear)\s*\(|\[[^\]]+\]\s*=)/.test(checkedStorage), file + ' 包含存储写入');
    assert.ok(!/\b(?:unsafeWindow|wrappedJSObject)\b|\bGame\s*\.\s*(?:S|save|setChapter)\b/.test(text), file + ' 越过只读边界');
    // 糖果原生保存唯一许可：实际构建和钩子指纹校验后，预检官方保存，
    // 同步持有/释放及提交保存；不允许直接存档写入或其他保存入口。
    if(file==='berry-native.js'){
      assert.deepEqual(text.match(/\bg\.save\(\)/g),['g.save()'],'续果只允许原生保存一次');
      assert.ok(!/\.\s*(?:writeSave|stopSaving|holdSave)\s*\(/.test(text),'续果包含未授权的保存入口');
    }
    if(file==='nature-native.js'){
      assert.deepEqual(text.match(/\bg\.save\(\)/g),['g.save()'],'性格支付仅调用一次原生保存');
      assert.deepEqual(text.match(/\bns\.Tower\.bpOut\(/g),['ns.Tower.bpOut('],'性格支付仅调用一个已核实原生扣点入口');
      assert.deepEqual(text.match(/\bg\.addItem\(/g),['g.addItem('],'性格支付仅调用一个已核实原生入包入口');
      assert.ok(!/\.\s*(?:writeSave|stopSaving|holdSave)\s*\(/.test(text),'性格支付包含未授权保存入口');
    }
    if(file==='candy-native.js'){
      assert.deepEqual(text.match(/\bnative(?:Hold|Save)\.call\(g(?:,(?:true|false))?\)/g),['nativeSave.call(g)','nativeHold.call(g,true)','nativeHold.call(g,false)','nativeSave.call(g)'],'糖果批量保存入口与范围变化');
      assert.ok(!/\.\s*(?:writeSave|stopSaving|holdSave|save)\s*\(/.test(text),'糖果包含未授权的保存入口');
    }
  }
}
const formatted = ['actual-odds.js', 'tracking.js', 'hud-shell.js', 'content.js', 'encounters.js', 'routing.js', 'map-actions.js', 'form-display.js', 'hud-ui.js', 'hud.css',    'berries.js', 'berry-actions.js', 'berry-auto.js', 'berry-ui.js', 'berry.css', ...testFiles.filter(f => /encounters|integration|hud|berries/.test(f)), 'tests/helpers.cjs', 'tests/operation-port-fixture.cjs', 'tests/native-navigation-harness.cjs', 'tests/hud-selection-fixture.cjs', 'scripts/check.cjs'];
formatted.push('tracking-controller.js', 'tracking-runner.js', 'offline-state.js', 'offline-launcher.js', 'offline-observer.js',
  'offline-engine.js', 'offline-estimates.js', 'offline-ui.js', 'offline.html', 'offline.css', 'sandbox/offline.html',
  'sandbox/offline-runtime.js', 'scripts/browser-smoke.cjs', ...testFiles);
formatted.push('elite-engine.html', 'elite-engine-host.js', ...assets);
formatted.push('sandbox/offline-compat.js', 'folder-update.js', 'installer.js', 'installer.css', 'installer.html',
  'scripts/publish.cjs', 'scripts/publish-mirrors.cjs', 'scripts/build-ios-userscript.cjs', 'scripts/prepare-upload.cjs', 'scripts/verify-release.cjs', 'scripts/benchmark-offline.cjs', '.github/workflows/release.yml', 'RELEASE_NOTES.md');
require('../update-policy.js').parts(manifest.version);
const notes = fs.readFileSync(path.join(root, 'RELEASE_NOTES.md'), 'utf8');
assert.equal(notes.split(/\r?\n/)[0], manifest.name + ' ' + manifest.version, '更新日志首行应为插件名称和新版本号');
assert.ok(/^- \S/m.test(notes) && notes.length <= 12000, '请填写本版更新内容，最多12000字');
formatted.push('ios/panel.js', 'update-policy.js', 'update-background.js', 'update-ui.js', 'scripts/package.cjs', 'updater/core.cjs', 'updater/update.cjs');
formatted.push('navigation-main.js', 'navigation-bridge.js', 'today-tasks.js', 'today-road-ledger.js', 'today-road-background.js', 'today-road.js', 'today-ui.js', 'today-runtime.js', 'today-legends.js', 'today-evolution-native.js', 'today-friend-gifts.js', 'today-overview.js', 'today-alerts.js', 'today-harvest-native.js', 'today-harvest-ledger.js', 'today-harvest-background.js', 'operation-coordinator.js');
formatted.push('scripts/restore-source-bytes.cjs');
formatted.push('offline-target.js', 'title-continue.js');
formatted.push('offline-window.js', 'offline-window-background.js', 'raidlab-background.js', 'raidlab-page.js', 'raidlab-offscreen.html');
formatted.push('shiny-bonus.js', 'shiny-inventory.js', 'road-diagnostic.js', 'road-display-plan.js', 'road-reservation.js');
formatted.push('tracking-recovery.js', 'target-berries.js', 'arrival-risk.js', 'road-journal.js', 'hud-viewport.js');
formatted.push('padding-speed-native.js','padding-speed-learning.js','native-padding-speed-proof-data.js');
formatted.push('capture-outcome.js', 'tracking-pace.js', 'tracking-padding.js', 'padding-strategy.js', 'padding-ui.js');
formatted.push('scripts/tracking-recovery-smoke.cjs');
formatted.push('scripts/capture-padding-smoke.cjs');
formatted.push('native-legend-depart.js','native-nursery-guest.js','native-nursery-strategy.js','native-nursery-support-plan.js','native-nursery-auto-exec.js','nursery-strategy-session.js','nursery-strategy-executor.js','nursery-strategy-plan.js','berry-native.js','cloud-account-epoch.js','native-execution-compat-data.js','native-evolution-proof-data.js','native-execution-compat.js','native-prediction-contract.js','native-padding-contract.js','native-trade-contract.js','candy-planner.js','candy-native.js','candy-session.js','candy-native-ui.js','candy-ui.js','candy.css','nature-planner.js','nature-recommendation.js','nature-forecast.js','nature-native.js','nature-session.js','nature-ui.js','nature.css','nursery-eta.js','nursery-feed.js','nursery-monitor.js','nursery-cycle.js','nursery-executor.js','nursery-resume.js','nursery-task-ui.js','nursery.css','ranking.js','ranking-detail.js','ranking.css','trade-native.js','trade-forecast.js','trade-session.js','trade-page.js','trade-page.css','dex-overview.js');
for (const file of formatted) {
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  assert.ok(!/^\uFEFF|[\t ]+$/m.test(text), file + ' 包含 BOM 或行尾空格');
  assert.ok(text.endsWith('\n'), file + ' 缺少文件末尾换行');
}
console.log('语法、UTF-8、格式、文件长度与只读边界检查通过（' + files.length + ' 个脚本）。');
