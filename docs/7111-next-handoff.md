# 火箭队 7.1.11 后续开发 · 接手与验收说明

正式基线 `dbb6908c36e2cc1d1a9f98ba95653a1818333e3d`（tag v7.1.11）。离线神兽 15% 异色精英、普通 Mega 停止后同场人工重核恢复已经随这一版本发布，不重复应用旧 7.1.9/7.1.10 补丁。本文仅记录后续独立候选，不表示发布；不合并 main、不创建 Release，直至用户另行授权。

## P0 能力矩阵与恢复边界

所有静态合同、运行身份和业务状态分开处理。以下入口按功能列出依赖与失败后的下一步；“静态核验”不是实机点击及结果验收。仅当用户原任务仍授权、账号/背包范围未变、目标及资源重新核实，才允许原有流程继续。

| 功能 | 现有真实入口与依据 | 失配/业务等待及恢复 |
| --- | --- | --- |
| 路闪候选与可达性 | `road-shiny.js`、`encounters.js`、`routing.js`、`road-display-plan.js`，依赖实际野遇 K、当前地区、昼夜/天气、候选形态、图鉴规则与落点 | 未核实路线不称“最近可达”，保留指定目标，预览不授权消耗 |
| 目标保存与切换 | `road-preferences.js`、`road-reservation.js`、`content.js`，扩展自身偏好、账号作用域、明确用户点击 | 暂停、取消、换号不得自动复启；明确换目标前保留原任务 |
| 普通追踪进图 | `tracking-runner.js` → `map-actions.js` → `navigation-bridge.js` / 原生按钮；实时快照、同源 K、独立路线/当前战斗及落点回读 | 入口不明或匹配失败只等待/重核，不重复已发出未知动作；普通路径不是垫步许可 |
| 目标用果 | `target-berries.js`、`berry-actions.js`、`berry-auto.js`；同账号库存/保留量、果效、目标授权、可见按钮和实际消费回读 | 单独等待库存、互斥或果效，浏览不消费，不自行升级果子 |
| 加速赶路 | `tracking-padding.js`、`native-padding-contract.js`、`navigation-main.js`；已核实规则、实际安全草段/战斗边界、实时入口和下一落点 | 核验未通过仅释放加速控制，保留原目标，交由普通追踪独立重核；恢复时仍校验原授权与安全窗口 |
| 离线神兽模拟 | `raid-pool.js`、隔离 `sandbox/raidlab-*.js` 与 `offline-engine.js` / `offline-ui.js`；当前构建、沙盒协议、同一目标/存档/截止时间 | 模拟结果不是实际捕获。无法核对当前构建、沙盒或计划时保留任务，禁止用预测结果当成结算 |
| 离线刷新、继续、结算 | `offline-auto-v2.js`、`offline-preferences.js`；账号、后台协调、单次提交 journal，原生捕获字段 mc/cx/cxf、每日团战日期、普通区精确捕获记录 | 已发出/未知只核对，不重发继续；用户明确停止则撤销授权；7.1.11 普通 Mega 未捕获同场可明确重核后重新预测 |
| 自有库存/经验 | `native-capabilities.js`、`candy-native.js`；唯一自有 UID、原生对象与经验曲线、当前地区阶级 | 只读差额不授予用糖、购买、上限或可达结论 |
| 蛋闪预测与繁育 | `native-prediction-contract.js`、`nursery-target-prediction.js`、`nursery-executor.js`；蛋位、亲代、已核实锁闪/序列规则，执行另需授权及真实回读 | 局部预测不得授权繁育、收蛋或消费；已发出且结果未知禁止重试 |
| 普通交换 | `native-trade-contract.js` 与原生交换只读入口；订单、需求、时间、实际成交状态 | 预测非成交；7.1.9 已删除交换方案，不恢复托管或新单操作 |
| 糖果培养 | `candy-native.js`、`candy-session.js`；唯一实体、资源预算、地区等级上限、原生物品效果、保存和批次回读 | 部分 XP 只读不表示可培养；已消费待确认禁止重发 |
| 性格培养/购买 | `nature-native.js`、`nature-session.js`；实际塔状态、报价、库存、个体和许可 | 7.1.10 的塔待领蛋/结算明确提示继续保留；材料足够且原生允许时不拦截；不代领奖或主动结算 |
| 进化提示 | `today-evolution-native.js`；原生形态与进化依赖、实际持有/占用和昼夜/道具条件 | 动态闭包证据不足暂停完整提示，未知构建不按名字、参数数或相似度放行 |
| 今日实际异色收获 | `today-harvest-native.js`、`today-harvest-ledger.js`；真实持有 UID、领蛋标记、收获时间及图鉴独立差分 | 不把待领塔蛋、预测、重复转经验或旧库存算新收获；来源修复不增加第二条记录，时间穿越/跨账号/断档不盲补 |

对应的完整路径验收维度沿用 `docs/p3-compat-handoff.md` 的 12 项：只读 5、执行 7。已注册原生版本、历史留出静态合同、合成变异、合成业务测试、真实历史端到端证据分别汇报；不得混作一个兼容率。

## 今日行动补充（用户 12:38 反馈）

- `#73831` 原始固拉多通过已有公共形态名称解析，不给所有 Mega 硬编码一种前缀；原生闪光立绘对应形态的公开资源路径已复核。
- 对战塔原生领取函数创建异色真实个体：`where="Tour de Combat"`，`tw=week:floor`，周键由原生 UTC 星期一计算，`caughtAt` 是原生创建时刻。待领队列或重复转化经验没有新取得 UID，不能算新获得。
- 增加真实塔蛋来源筛选与分类；同一已核实 UID 可补原 unknown 来源且不重复计数。仅在同账号同背包既有观察水位之后、实际入包且可核实的塔蛋允许在断档中补记录；首次基线、已越过水位的历史缺漏不给无依据补记。独立的图鉴新增统计规则不改变。
- 仍需用玩家实际领取场景确认此前缺失记录属于未入包、断档或重复转经验；不能承诺补齐已经没有凭据的历史。

## P1 路闪页面（已获方案授权）

使用任务状态主导首屏，不改算法的捕获承诺。闲置：单只已核实可达、无需额外用果的推荐，常驻精确名称/编号查询，明确连续补图鉴入口；保留高级候选、筛选、翻页、设置和诊断。正在追踪：只显示明确对象、剩余场次和真实等待原因，预览换目标时原任务保留，明确点击确认后才替换。加速规则待核验时保留原目标并由普通控制器重新校验，不悄悄消费、不擅自换种。果子额外消耗继续走原确认与互斥。实际实机尺寸、截图、首次用户操作成功率与稳定性须另行验收。

## 本轮新增分能力合同及原生字节证明

- `eggOutcome` 独立核验已入槽蛋的种子、随机域、盐值、概率/锁闪和原生孵化表达式。在产蛋/亲代完整链失配时，仅显示无服务器确认、当前简单形态的已有蛋预测；不解锁未来蛋、亲代家族计算、孵化或自动消费。运行时检查原生实际导出内容及引用；切号/变换模块/服务器模式不满足立即失效。详见 `docs/7111-egg-outcome-handoff.md`。
- 4 份真正历史原包（443、a01、a8d、a1d）在移除专用登记后，以及独立未登记的 ce02，均获得五项限缩静态读取信号：ownedRoster、xpRead、eggOutcome、eggRead、tradeRead。相互有依赖，不等于五个独立的完整用户路径。五份原包静态正反例 30/30；未扩展未知写权限。
- 5 份原包路闪静态锚点比对中，训练师种子、哈希盐与常量、普通 K 自增、基础闪率 1/2048、wild/wildsp/wildcatch 随机域、四次摇球规则及普通捕获常量均存在。锚点不是完整的路线池、天气、地区图鉴或运行时调用链等价证明；不能作为授权证据。
- 自动离线 `raid-pool` 绑定当前页面唯一同源 app.10hex.js：读取原始字节，核算完整 SHA-256 并对照 URL 前缀，严格 UTF-8，缓存仅针对已核实源。a1d 与 a8d 真实原包进入读入口均匹配，各改一个字节均拒绝。持久预测及未发出继续动作绑定 URL + 全 SHA；新构建重新核实/预测，变更中的旧计算即停。已发出继续仍只核对实际结果，不回放旧动作。用户停用或离页也取消正在核验的读取。现有手动独立离线窗口的 boot 规则准备路径仍须单独解决“来源页已关闭后的实际构建证据”，本次不假称已覆盖。
- 旧正式版本的功能诊断打开时主动触发核验、账号变化后可能存在旧凭据；本轮取消旧回调、撤当前培育/糖果/性格票据，保留未核实动作记录。未触发显示未触发，不假造时间；缓存未就绪/队列忙有限退避，与真实规则失配分开。

## 验收命令

以正式 7.1.11 的独立工作树为父提交，依次应用整合补丁，不重放拆分补丁。Windows CMD + 系统代理按项目规则，以 Chrome 独立临时配置和合成存档，不用真实账户。

```cmd
node scripts/check.cjs
node --test tests/game-compat.test.js tests/native-capabilities.test.js tests/native-prediction-contract.test.js tests/native-padding-contract.test.js tests/capture-padding.test.js tests/tracking-safety.test.js tests/tracking-recovery.test.js tests/offline-raid-refresh.test.js tests/mobile-raid-pool.test.js tests/today-harvest.test.js tests/today-ui.test.js tests/road-fixed-target.test.js
node --experimental-websocket scripts/browser-smoke.cjs --release-ui
node --experimental-websocket scripts/browser-smoke.cjs --ui-proof
node --experimental-websocket scripts/browser-smoke.cjs --navigation
node --experimental-websocket scripts/browser-smoke.cjs --offline-target=capture
```

同一浏览器合成存档分别在正式父提交和候选运行 `--ui-proof`，对照 1366、768、360 等宽度、按钮是否可点击、溢出/遮挡、保留目标及库存；真实五名用户的首次使用另行测试。历史原包仅从授权公开来源作为本地数据读取，完整 SHA 核对后执行 `scripts/verify-capability-holdout.cjs`、`scripts/verify-egg-outcome.cjs` 和 `scripts/verify-independent-build.cjs`，绝不执行整个历史游戏脚本或接触真实账号。
