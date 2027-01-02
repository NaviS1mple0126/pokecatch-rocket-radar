# 8.3.10 协调恢复与旧文件审计（交接第一、第四阶段）

基线：交接 source 的独立 Git 基线 `a31607115ef27f8a20870b2b12b36de8a89ad7db`（正式源码 `05fb4538ea8a8d613d6beed15cf04f79d8310cdb`）。未推送、发布或修改版本。不访问玩家账号。

## 验收记录

| 场景 | 基线 | 候选 | 证据 |
|---|---|---|---|
| 启动旧离线/扫荡客户端 | 生产后台拒绝；旧 Chrome 验收脚本仍要求成功执行旧离线，合同冲突 | 确认旧两个客户端均拒绝且动作回调为零；历史记录保留 | 新 `scripts/operation-browser-smoke.cjs`，真实 Chrome 待验收 |
| 同一合成账号两标签路闪与糖果互斥 | 原脚本仅一标签且持锁模块已退休 | 新脚本真实双标签 Port，对跨背包同账号保持互斥；释放后恢复；另一账号不阻塞 | Chrome 待验收；协调器真实模块+消息/存储夹具通过 |
| 持锁页关闭 / 后台重启 / 迟到连接 | 原有基础互斥可用；迟到异步回调在 Port 断开后仍返回 `acquired:true` | 断开后返回失效；旧许可/迟到值不得复用；新 Port 独立申请，未决账本保持原样 | 同一新增测试基线 15/17，候选通过 |
| 退休 watch-release 被明确拒绝 | 未关闭已经被拒的 Port（仍可重复积累） | 只关闭被拒 Port，不发布释放通知，不授予顺带执行 | 同上 |
| 已发送糖果未知报价，重建后台与切页 | 已有待核实保护 | 生产糖果会话 + 后台记录夹具实际读取旧价，原生调用次数 0；完整回执意图不变 | 新增 `operation-coordinator.test.js` |
| 当前目标与实际进度恢复 | 不改变路闪或任务执行入口 | 原有 tracking-recovery、map-actions 一并通过，避免改变路闪恢复策略 | 候选专项 46/46 |

命令：基线将新增的测试文件复制到另一个只用旧实现的独立副本后运行 `node --test --test-reporter=tap tests/operation-coordinator.test.js`（退出 1，仅新增两项断言失败）；候选运行 `node --test --test-reporter=tap tests/operation-coordinator.test.js tests/tracking-recovery.test.js tests/map-actions.test.js tests/candy-native-ui.test.js`（退出 0，46/46）。原始日志在交接证据目录 `operation-baseline.log`、`operation-candidate.log`。

Chrome 命令：Windows 设置 `PCG_BROWSER_EXE` 为 Chrome 路径，使用 Node 22 运行 `node scripts/browser-smoke.cjs --coordination`。脚本创建临时真实扩展及本地合成游戏站，后台仅在测试副本允许本地测试域，复用生产 operation-coordinator，不替换权限逻辑。第二标签通过 CDP 等待真实扩展隔离上下文；通过关闭持锁标签、关闭旧 MV3 worker 目标并证明新目标 ID 变化检查恢复。脚本产生 `COORDINATION` 结构化动作计数，保留旧队列、原生待核实账本。真实 Chrome **未通过验收**：本轮官方 Chrome 159 下载成功但当前隔离执行环境禁止 IPC socket，证据 `chrome-launch-probe.log`。未绕过该限制，也不以截图或模拟对象代替真实标签验证。需要 Windows 真机运行验证 CDP 的 worker 关闭路径、两个扩展世界和回执落盘。

## 旧神兽文件引用分类

审查入口：manifest.json 内容脚本与 sandbox/web_accessible_resources；scripts/package.cjs 正式包；update-background.js 后台导入；folder-update.js 强制运行文件清单；scripts/prepare-upload.cjs 开发导出；游戏运行入口通过文件名、页面 script src、全局 PCG_* 交叉定位。只检查源码引用，不能证明玩家升级和回滚到较老版本时无需这些文件。

| 类别 | 文件 | 依据 / 保留原因 |
|---|---|---|
| 现用：神兽固定 K、祈愿共享池 | raid-pool.js、raidlab-background.js、raidlab-page.js、raidlab-page.html、raidlab-offscreen.html、sandbox/raidlab.html、sandbox/raidlab-host.js、sandbox/raidlab-runtime.js、sandbox/raidlab-roster.js、sandbox/raidlab-snapshot.js、sandbox/raidlab-battle.js、sandbox/raidlab-engine.js | boss-k-ui、nursery-support-ui 仍使用预测池；后台和独立页显式引用。不可作为旧离线功能删除。 |
| 现用：神兽与事件 | native-legend-depart.js、boss-k-ui.js、today-legends.js | 新固定 K 垫刀、原生挑战、今日行动仍使用。 |
| 仅迁移/旧回执 | offline-preferences.js | manifest 加载；boss-k-ui 的 legacyReceipt 和 title-continue 的 captureProof 等只读历史任务兼容依赖它。不能删除或恢复自动重试。 |
| 仅迁移/旧窗口拒绝 | offline-window-background.js、offline.html | 后台仍导入前者以拒绝旧请求、清理会话标记并回应标题继续；后者已经是无脚本退役提示页，保留旧地址安全提示。 |
| 无现用启动入口但仍在 manifest 或旧沙盒内 | sandbox/offline.html、sandbox/offline-compat.js、sandbox/offline-runtime.js、offline-target.js | manifest 仍声明旧 sandbox/web resources；旧 sandbox 引用 target、compat 和 runtime，旧模拟与历史测试仍使用，且安装器要求 offline-target.js。不是“确认完全无引用”，保留。 |
| 无现用启动入口但正式包、升级器或旧离线链仍有引用 | offline-ui.js、offline-engine.js、offline-estimates.js、offline.css | 当前 offline.html 不再加载；folder-update.js 强制验证这些文件的存在。移除前必须同步安装包验证合同，实证自动更新、失败回滚与手动回退。 |
| 无现用启动入口但被历史测试或旧代码链引用 | offline-auto-v2.js、legend-sweep.js、legend-team.js、offline-launcher.js、offline-observer.js、offline-state.js、offline-window.js | 不在当前 manifest 的内容脚本入口；正式包仍包含，旧自动脚本互相引用，历史原包与测试夹具仍可能调用。旧 Port 生产拒绝。没有升级回退实证，保留。 |
| 确认未发现当前运行入口及正式打包引用 | offline-auto.js | 不在 manifest、正式包、后台导入；历史旧脚本本身仍存在于交接源码。候选删除项而非本轮删除，待历史交接与回退验证后单独处理。 |

**本轮不删除。** 仅静态图不能替代版本间升级、回滚、共享预测池并发读取和原生原包历史用例；旧预测与扫荡不再被授权执行、旧回执不被抹去。后续如需清理，应先把运行包必需文件表、manifest 资源公开范围、更新器兼容和历史测试归档统一，并跑真实 Chrome 升级/失败/回退及固定 K/祈愿双读测试；旧文件名本身不是删除依据。
