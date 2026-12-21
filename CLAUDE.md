# 开发与验证约定

## JavaScript

- 2.1.1 路闪布局/筛选与垫步交接变更执行完整 Node 测试、`scripts/check.cjs` 及浏览器 `--hud`、`--navigation`、`--berries`。`scripts/hud-layout-smoke.cjs` 验证六组尺寸、候选可用高度、滚动/焦点、组合筛选与目标保留；名称17px、开关15px不缩小。垫步测试覆盖 Mega 章节排除、未调用入口失败回退、交接一次通知、较低概率同物种重规划及外部来源仍停止；不得把已调用但未知结果改成自动重试。
- 捕获结论、速度和快速垫步变更运行 `node --test tests/capture-padding.test.js tests/hud-selection.test.js tests/native-navigation.test.js` 及 `scripts/browser-smoke.cjs --navigation`、`--hud`、`--berries`。对照 `tests/fixtures/capture-oracle.cjs` 的公开标准投球片段，使用合成账号，不在真实游戏试抓。垫步仍复用原入口提交/确认，来源仅在确认后受控交接；不得写真实计数或打断战斗。原生路线投影只包含节点类型和特殊标记，不暴露真实对象。交换提示样式变更另运行 `--trades`。
- 追踪复核与自动替代方案变更执行 `node --test tests/tracking-recovery.test.js tests/hud-selection.test.js tests/tracking-safety.test.js` 及 `node --experimental-websocket scripts/browser-smoke.cjs --navigation`。浏览器中使用 `scripts/tracking-recovery-smoke.cjs` 合成泡沫栗鼠候选，验证同物种优先、期望收益回退、阶段概率、无安全路线等待、手动停止和旧导航取消；游戏键和真实原生调用数保持不变。
- 独立窗显示管理变更运行 `node --test tests/offline-window.test.js tests/offline.test.js`，以及正常浏览器冒烟与 `--edge-fallback`。临时扩展保留真实窗口管理模块，先最小化预测窗，再关闭合成来源标签，核对恢复 normal、前置及一次消费；用户再次最小化后不得抢回。不增加 tabs 权限，不以持续 focus 冒充始终置顶。
- 代码保持与现有原生 JavaScript 风格一致，不引入构建步骤或第三方运行时依赖。
- 数据分析只能只读访问游戏数据，不得直接写入游戏存档或 Web Storage。用户已授权原生进章快路径：`navigation-main.js` 只允许调用 `Screens.adventure.goChapter/restartChapter`，正常游戏行为由游戏执行，禁止直接更改队伍、计数、果子或调用保存/读档接口。接口未识别时回退原 DOM 按钮；自动续吃仍只点击原按钮；选项仅写扩展自身 `chrome.storage.local`。
- 修改 JavaScript 后执行本地语法、格式、长度及只读边界检查：

```cmd
node scripts\check.cjs
```

- 新增或修改功能后运行 Node.js 内置测试：

```cmd
node --test tests\encounters.test.js tests\integration.test.js tests\hud.test.js tests\hud-selection.test.js tests\hud-dock.test.js tests\road-shiny.test.js tests\save-store.test.js tests\trades.test.js tests\trade-integration.test.js tests\berries.test.js tests\berries-integration.test.js tests\berries-hud.test.js tests\tracking-safety.test.js tests\offline.test.js tests\berry-renewal.test.js tests\updates.test.js tests\publish.test.js tests\folder.test.js
```

- 修改 `manifest.json` 后需在 Chrome 扩展管理页重新加载插件，并在游戏页刷新后做一次手工冒烟验证。
- 原生导航变更执行 `node --test tests/native-navigation.test.js tests/tracking-safety.test.js` 与 `node --experimental-websocket scripts/browser-smoke.cjs --navigation`。使用隔离配置和合成游戏对象验证 MAIN 捕获、实时序号、同章重开/跨章前往、队伍与游戏键不变，不对真实账号试进图。
- 浮动入口、页头锁定和图标变更执行 `node --test tests/hud-dock.test.js tests/hud.test.js` 与 `node --experimental-websocket scripts/browser-smoke.cjs --hud`，检查默认锁定、解锁后的外部点击收起、偏好恢复、窄屏按钮及 SVG 渐变 ID 不重复。
- Windows 下传入明确测试路径，不依赖 shell 展开通配符。
- 手机更新分支修改后运行 `node --test tests/mobile-updates.test.js tests/folder.test.js` 及 `node --experimental-websocket scripts/browser-smoke.cjs --updates`。用无目录 API 的隔离页面验证实际 Blob 保存、固定来源/摘要/大小、权限拒绝/重试、320px 布局，并回归电脑目录安装和单次刷新；不安装真实手机扩展，不把 ZIP 保存当成安装成功。
- 发布前用 `node scripts/publish.cjs --dry-run` 演练，自动化测试仅向本地临时仓库推送。新增文件同步维护 `scripts/package.cjs` 和 `scripts/prepare-upload.cjs` 白名单。发布与更新模块修改前必读 `.agentdocs/frontend/updates.md`。运行 `node --experimental-websocket scripts\browser-smoke.cjs --updates` 检查真实后台与合成GitHub响应，更新器测试仅操作临时安装目录，不在本机注册任务或覆盖真实安装。
- `node scripts\package.cjs` 生成仅含运行文件的ZIP与SHA-256校验；`node scripts\prepare-upload.cjs` 生成不含代理文档的版本化上传目录。Windows更新器及ZIP调用系统.NET，GitHub工作流使用windows-latest。所有下载限制固定仓库，完整性校验必须通过后才能替换，失败要恢复备份；不能自动关闭用户浏览器。
- 交换规则变更运行 `node --experimental-websocket scripts\browser-smoke.cjs --trades`，只用本地合成挂单核对到期退回、发布日占位、视口与只读边界。
- 自动续吃变更另运行 `node --experimental-websocket scripts\browser-smoke.cjs --berries`，用独立临时浏览器及本地模拟原按钮验证隐藏弹窗、真弹窗关闭后补续、后台续吃和防重复消费；不访问真实账号、不消耗真实库存。
- 涉及独立预测窗、沙盒或 manifest 时，执行 `node --experimental-websocket scripts\browser-smoke.cjs`，使用独立临时浏览器配置与合成存档核对关原标签后继续运行、完整模拟以及真实存档键不变；不在真实账号验证。可通过 `PCG_BROWSER_EXE` 指定浏览器，不引入第三方测试框架。`--fast-start` 仅缩短临时副本稳定等待用于调试，正式验收不用此选项。
- 离线沙盒必须先验证不透明源和内存存储；CSP 禁止联网，任何隔离失败均不得启动规则代码。独立观察器只读真实存档；消息验证父窗/沙盒来源与任务编号，快照任何字段变化都使旧结果失效。
- 离线构建不绑定固定hash文件名或压缩入口变量：由 `sandbox/offline-compat.js` 双重核对结构，再运行合成沙盒自检。自检通过才接收真实快照副本，失败/取消/超时销毁且不回退到真实游戏。自动兼容不等于保证全部未来规则正确。
- 离线目标与结果变更运行 `node --test tests/offline-target.test.js tests/offline.test.js`，以及完整浏览器冒烟和 `--offline-target=challenge`、`--offline-target=capture`。使用合成异色焰白快照与公开原生离线函数验证挑战阶段退出、捕获阶段继续尝试、特殊形态名、未捕获状态、窄屏和真实键不变；不得通过改写真实 zone/chroma 修复预测。
- 遭遇规则回归使用 `tests/fixtures/encounter-oracle.cjs` 中的上游纯计算片段，覆盖 336 条路线的天气、昼夜、季节及每日轮换；生产环境不得加载或执行该测试片段。
- 自动进图保留，通过游戏原有 DOM 按钮完成；操作前重读存档，只在目标序号相等且条件仍有效时点击，验证成功后才能标记已重开。不得直接调用游戏内部方法。
- 交换计算对照 `tests/fixtures/trade-oracle.cjs`；新挂单按发布热度算等待，按匹配时热度与需求格算概率，上限95%，覆盖整点、封顶和已保存判定。无接取到期退费不计次，额度按发布日计算。补偿迁移仅只读游戏保存结果，不写计数。不得自动挂单、撤回、刷新报价或回写存档。
- 自动续吃的独立模块约定见 `.agentdocs/frontend/berries.md`。概率已移除手动估算开关，只按实际生效果子和对应地区图鉴计算；续吃仍必须用户独立勾选授权；必须覆盖到期、同类有效、缺货、取消、账号切换、延迟存储及与进图互斥，不在真实账号上消耗物品做自动验证。
- 火箭队 R 入口和追踪状态约定见 `.agentdocs/frontend/hud.md`；缓存变化不得直接清空目标，必须重校验所选节点。实际加成不足只暂停，只有入图序号恰好相等且重新校验通过才可点击。
- 深色主题统一维护 `hud.css`、`trade.css` 和 `berry.css`；离线验证可见文字对比度至少 4.5:1。培育屋四种果子必须在库存合并入口过滤，不能修改游戏库存或仅隐藏某一种来源。
- 交换指引变更验证ready前/到ready/expires边界、no挂单跨ready继续等到期、额度用完、发布日跨午夜、旧day兼容、补偿未保存、发送中/非 NPC 记录/未知及撤回释放占位。每日额度不是重发次数上限，手续费每次收取。
