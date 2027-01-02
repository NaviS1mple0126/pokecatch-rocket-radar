# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

火箭队 — Chrome/Edge 的 PokéCatch 辅助扩展（Manifest V3 内容脚本）。提供路闪追踪、树果续吃、神兽固定 K 预测与原生垫刀、培育屋、蛋闪和养成工具。纯原生 JavaScript，无构建步骤、无第三方运行时依赖。

**8.3.10 及后续授权边界：** 旧离线神兽自动抓捕、重抽和扫荡已退休；下方相关历史架构及测试仅供原包隔离预测、历史回执和升级迁移参考，不能作为重新启用授权的依据。旧文件清单见 docs/8310-operation-retirement-audit.md；不得恢复在线人数功能。

## 常用命令

### 检查
```cmd
node scripts\check.cjs
```
语法、UTF-8、格式、文件长度及只读边界检查，修改 JS 后必须通过。

### 测试
按模块选择测试文件，Windows 下传入明确路径，不依赖 shell 通配符：
```cmd
node --test tests\offline-target.test.js tests\offline.test.js
```
完整测试集：
```cmd
node --test tests\encounters.test.js tests\integration.test.js tests\hud.test.js tests\hud-selection.test.js tests\hud-dock.test.js tests\road-shiny.test.js tests\save-store.test.js tests\berries.test.js tests\berries-integration.test.js tests\berries-hud.test.js tests\tracking-safety.test.js tests\tracking-recovery.test.js tests\offline.test.js tests\offline-target.test.js tests\offline-window.test.js tests\berry-renewal.test.js tests\updates.test.js tests\mobile-updates.test.js tests\publish.test.js tests\folder.test.js tests\native-navigation.test.js tests\padding-strategy.test.js tests\capture-padding.test.js
```

### 浏览器冒烟
```cmd
node --experimental-websocket scripts\browser-smoke.cjs
node --experimental-websocket scripts\browser-smoke.cjs --navigation
node --experimental-websocket scripts\browser-smoke.cjs --hud
node --experimental-websocket scripts\browser-smoke.cjs --berries
node --experimental-websocket scripts\browser-smoke.cjs --offline-target=capture
```
专用冒烟脚本：
```cmd
node scripts\hud-layout-smoke.cjs
node scripts\capture-padding-smoke.cjs
node scripts\tracking-recovery-smoke.cjs
```
使用独立临时 Chrome 和合成存档，不在真实账号验证。用户已明确禁止 Edge 自动化，回归脚本自动寻找 Chrome，或通过 `PCG_BROWSER_EXE` 指定 Chrome 路径，并显式拒绝 Edge；专用冒烟同样遵守。

### 发布
```cmd
node scripts\publish.cjs --dry-run   :: 演练
node scripts\publish.cjs             :: 正式发布（检查+测试+推送 main）
```
发布前提高 `manifest.json` 的 `version`，更新 `RELEASE_NOTES.md`（首行格式：`火箭队 版本号`）。新增文件需同步维护 `scripts/package.cjs` 和 `scripts/prepare-upload.cjs` 白名单。

## 架构

### 入口与脚本加载顺序

`manifest.json` 定义四组内容脚本，加载顺序至关重要：

1. **MAIN world**（`document_start`）：`navigation-main.js` — 唯一允许调用游戏内部 `Screens.adventure.goChapter/restartChapter` 的脚本，通过 `CustomEvent` 桥接到 content script。
2. **观察器**（`document_start`，`match_about_blank`）：`save-store.js` + `offline-state.js` + `offline-observer.js` — 在 about:blank 离线窗中也可运行，只读真实存档。
3. **主 content script**（`document_idle`）：`data.js → save-store.js → road-shiny.js → encounters.js → ... → content.js` — 业务脚本链，`content.js` 是 UI 编排主入口。
4. **离线与引擎**（`document_idle`）：`offline-target.js → sandbox/offline-compat.js → offline-engine.js → offline-estimates.js → raid-pool.js → offline-auto-v2.js → legend-sweep.js → legend-team.js → elite-loader.js` — 离线目标识别、预测引擎、全自动离线捕获和神兽配队。
5. **扩展自有页面**：`offline.html`（离线观察窗，加载 `offline-window.js` + 业务脚本链）和 `elite-engine.html`（配队引擎，加载 `elite-engine-host.js`）不在 manifest content_scripts 中，脚本直接在各自 HTML 中引用。

### 核心数据流

- **存档**：统一通过 `save-store.js` 的 `PCG_SAVE` 只读访问 `localStorage`，业务代码不直接解析。
- **路闪预测**：统一通过 `road-shiny.js` 的 `PCG_ROAD_SHINY` 访问。
- **遭遇计算**：纯计算在 `encounters.js`，UI 在 `content.js`，加成在 `actual-odds.js`，追踪重校验在 `tracking.js`。
- **特殊形态**：`data.js` 的 `PC_FORM_DATA` 统一维护。普通形态 ID 编码为 `base*100 + form`（如 `38601`），由 `form-display.js` 自动填充到 `PC_DATA` 并可按 ID 直接查找名字。
- **Mega 团体战形态**：使用 7xxxx 编码（`70000 + base*10 + form`，如 `73801`），名字不在 `PC_DATA` 中，需通过 `Math.floor((nid - 70000) / 10)` 回退查找基础形态名。此回退逻辑在各使用文件（`offline-ui.js`、`offline-auto-v2.js`）中以局部 `nm()` 函数实现，非全局函数。

### 自动化功能互斥

路闪进图、垫步、续吃和离线全自动之间互斥：
- 离线预测期间暂停进图与续吃（`pcg-offline-auto-hold` 事件）。
- 续吃与进图互斥，有弹窗或战斗时暂停续吃。
- 全自动离线期间使用 `navigator.locks` 排他（`pcg.offline.catch`），同一账号不可并发。
- 关闭预测窗后自动恢复进图与续吃。

### 离线全自动与神兽配队

离线捕获 v2（`offline-auto-v2.js`）和神兽扫荡（`legend-sweep.js`）+ 配队（`legend-team.js`）构成完整的离线全自动链路：
- `offline-auto-v2.js`：管理离线全自动任务（重抽配置、排他锁、Worker 引擎调度），只点击原生「继续」按钮，不写存档。
- `legend-sweep.js`：自动进图到神兽区域并触发捕获战，只点击游戏地图原生按钮。
- `legend-team.js`：把 WASM 推荐队伍写入游戏编队窗，只点击原生编队窗按钮。
- `raid-pool.js`：团战池数据与筛选逻辑。
- 重型 WASM 配队引擎在 `elite-engine.html` 内以隐藏 iframe 运行，`elite-loader.js` 负责加载和消息桥接。
- 离线观察窗由 `offline-window.js`（前景页）和 `offline-window-background.js`（后台服务）管理，关闭来源游戏标签后恢复前置一次。

### 沙盒隔离

离线预测在不透明源沙盒（`sandbox/offline.html`）中运行，CSP 禁止联网：
- `offline-engine.js` 自动发现游戏构建并双重核对结构。
- `sandbox/offline-compat.js` 验证沙盒隔离完整性。
- 两份独立副本给出观测区间，样本次数不是真实捕获概率。
- WASM 引擎运行环境：`sandbox/raidlab-*.js`（团战计算）和 `sandbox/elite-*.js`（配队引擎）在沙盒内执行；`elite-engine.html` 需要 `'wasm-unsafe-eval'` CSP。

### 原生导航桥

`navigation-bridge.js` 在 content script 侧桥接 MAIN world 的 `navigation-main.js`：
- 通过 `CustomEvent`（`pcg-native-navigation-request/reply-v1`）同步请求/响应。
- 接通实时来源后，`probe`/`snapshot` 暂缺返回 `null` 等待恢复，不降级到旧落盘数据。
- 未识别接口或连接丢失时回退到原 DOM 按钮流程。

### 更新系统

- `update-background.js`（service worker）每 5 分钟读取 `latest.json`。
- `updater/core.cjs` 提供校验、解压、替换和回滚；`localFile` 验证路径安全（穿越、设备名、链接）。
- Windows 外部更新器（`update.cmd`）在浏览器关闭后替换文件。
- 手机通过 ZIP 下载+手动导入。
- GitHub Actions 在 main 分支变更时发布正式版。

### 测试体系

- **单元测试**：Node.js 内置 `node:test`，不引入第三方框架。
- **Oracle 夹具**：`tests/fixtures/encounter-oracle.cjs`（336 条路线遭遇规则）、`tests/fixtures/capture-oracle.cjs`（投球片段）。生产环境不得加载 oracle 文件。
- **冒烟测试**：`scripts/browser-smoke.cjs` 使用 Puppeteer 启动临时浏览器，合成存档验证完整流程。另有 `scripts/hud-layout-smoke.cjs`、`scripts/capture-padding-smoke.cjs`、`scripts/tracking-recovery-smoke.cjs` 专项冒烟。

## 只读边界（红线）

- 禁止直接写入或篡改游戏的 `localStorage`、`sessionStorage`、存档对象及内部状态。
- 进图只使用核实过的原生 `Screens.adventure.goChapter/restartChapter` 或独立通过回执合同的 `Adventure.setChapter`。普通精准进图不得冒充垫步；当前页面可保留时不主动重绘地图、页头或借页。未证实原地路径保留原入口，正在操作或弹窗中应等待；已派发结果不明绝不补点。
- 普通自动续吃不得自动带走当前页面：已核实原生执行时按原方法和保存顺序执行，仅在明确未派发时使用已挂载的原控件；入口缺失保留队列，由玩家主动前往。不得直接改写库存，未核实的消费只核对、不重放。
- 离线全自动只点击原生「继续」按钮，神兽扫荡只点击地图原生按钮，配队只点击编队窗原生按钮。
- 所有选项仅写扩展自身 `chrome.storage.local`。
- 闪光图鉴以 `save.dex[id].shiny` 真值为准，不自行判定。
- 离线沙盒禁止联网，副本不运行真实 Game 内部方法。
- 不自动挂单、撤回、刷新报价或回写存档。

## 原生操作权限

- 保护判断必须基于当前已核实的游戏原生操作规则及实际对象身份；原生允许的功能不因页面、战斗类型或队伍位置被插件额外拦截。区分实际参战原体与糖果工厂、对战塔等独立副本。
- 原生资格和插件任务调度分开：手动操作不被尚未开始的后台计划笼统拦截；仍保留实际并发操作互斥、精确目标与授权范围、账号/存档冲突及未知结果禁止重复执行的保护。
- 修改保护前查原生按钮、处理函数与状态变更路径，验证可执行与不可执行的正反例，不能仅凭页面名称、未核实状态或旧构建推测权限。
- 游戏更新必须按独立原生能力核验，而非用单一构建号关闭所有功能。优先复用原生计算和稳定 API；与已审核规则完全一致的本机代码可继承能力，未核实的变化只暂停受影响的功能，不猜测等价、不扩大授权。
- 维护兼容签名时用原版完整 SHA-256 对照及规则差分测试；至少验证无关更新继续、相关规则变更拒绝、运行模块替换拒绝。浏览器核验仅使用已加载的同源本机缓存，不额外下载游戏代码。
- 只读显示、随机预测、自动资源操作须分开验证；能调用实际原生只读接口且最小语义合同、确定性及结构一致时，不因全局构建号或压缩变量名变化关闭预测。只读证明不能转为自动喂食、产蛋或交易授权。
- 性能问题先定位重复读取、计算、重绘；优先同次只读快照复用与不可见页面跳过渲染，不能把陈旧快照用于执行，不为降低负载延迟精准追踪和实际结算。

## 代码风格

- 原生 JavaScript，与现有风格一致，不引入构建步骤或第三方依赖。
- 单文件不超过 1000 行（`sandbox/elite-*.js` 例外，WASM 胶水代码允许超出）。
- 7xxxx Mega 团体战形态 ID 名字查找需通过 `Math.floor((nid - 70000) / 10)` 回退到基础形态名（`PC_DATA[base]`），此逻辑在各文件中以局部 `nm()` 函数实现，非全局函数。
- 全局对象导出模式：每个模块用 IIFE 封装并通过 `window.PCG_*` 或 `window.PC_*` 挂载，后续脚本通过全局变量访问。新增模块遵循同一模式。

## 修改验证矩阵

| 变更范围 | 必须执行 |
|---|---|
| 任何 JS | `node scripts\check.cjs` |
| 新增/修改功能 | Node 测试 + 对应冒烟 |
| 库存补分支/指定队列/刷新恢复 | `road-collection.test.js` `road-collection-integration.test.js` + Chrome `--hud --navigation --berries` |
| 路闪布局/筛选/垫步 | `--hud --navigation --berries` + `scripts/hud-layout-smoke.cjs` + 垫步测试 |
| 捕获结论/速度/垫步 | `capture-padding.test.js` `padding-strategy.test.js` `hud-selection.test.js` `native-navigation.test.js` + `--navigation --hud --berries` + `scripts/capture-padding-smoke.cjs` |
| 追踪复核/替代方案 | `tracking-recovery.test.js` `hud-selection.test.js` `tracking-safety.test.js` + `--navigation` + `scripts/tracking-recovery-smoke.cjs` |
| 离线目标/结果 | `offline-target.test.js` `offline.test.js` + 完整冒烟 + `--offline-target=challenge/capture` |
| 离线全自动/配队/扫荡 | `offline-window.test.js` `offline-target.test.js` `offline.test.js` + 完整冒烟 + `--offline-target=capture` |
| 原生导航 | `native-navigation.test.js` `tracking-safety.test.js` + `--navigation` |
| 浮动入口/页头/图标 | `hud-dock.test.js` `hud.test.js` + `--hud` + `scripts/hud-layout-smoke.cjs` |
| 自动续吃 | `--berries` |
| 沙盒/manifest/预测窗 | 完整冒烟 |
| 更新模块 | `updates.test.js` + `--updates` + 必读 `.agentdocs/frontend/updates.md` |
| 手机更新 | `mobile-updates.test.js` `folder.test.js` + `--updates` |
| manifest.json | 重新加载插件 + 游戏页刷新 + 手工冒烟 |

## 文档

`.agentdocs/index.md` 为索引，记录所有代理文档的位置与用途。修改功能前查阅对应文档：
- `frontend/reference-road-review.md` — 路闪对照与4.1.0演进依据
- `frontend/capture-padding.md` — 捕获结论、垫步与交接
- `frontend/encounters.md` — 遭遇预测与自动进图
- `frontend/hud.md` — 面板展示层与样式约定
- `frontend/berries.md` — 续吃授权与互斥
- `frontend/offline-prediction.md` — 离线沙盒与双样本估算
- `frontend/tracking-safety-plan.md` — 连续续追与防抢跑
- `frontend/updates.md` — 更新系统
