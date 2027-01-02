# 8.3.10 培育屋第一、三阶段验收

基线：交接正式源码快照 a31607115ef27f8a20870b2b12b36de8a89ad7db（正式 05fb4538）；独立候选，不修改版本、不推送、不发布。全部原生测试为公开固定完整 SHA 原包、合成账号及历史隔离 DOM，非玩家真实账号。

## 第一阶段：正式 Chrome 验收脚本

- 原脚本的身份字符串进行了 SHA 替换，但 nurseryRuleBuild 仍保留字面量 SHA，导致新版实际祈愿读资格校验失败。两个脚本现在将从原包实际计算且与固定许可摘要一致的完整 SHA 注入同一 fixture 常量，并验证两个入口相同。
- 基线和候选各使用自己的 manifest 依赖顺序、页面脚本与原生 sandbox；不再以候选引擎比对旧 UI。普通和 --locked 都运行 before、after × 390、560 宽度，不跳过旧基线。兼容旧版的折叠预览入口；若确实没有策略页，执行其预测回归并明确记录功能不存在，不伪称策略验过。
- 预测、策略分开；默认不查询，点击一次对应一个 reader 与一个 task；20/100 日历、锁定、标签切换不重复读、实际确认前零执行、取消确认不执行、明确确认只调用一次测试桩。训练状态变化时基于真实 UI 状态等待，不用固定等待；同时断言搜索焦点、内容、光标不变。
- Python AST/语法检查及从脚本生成的 JavaScript fixture 语法检查已通过。基线脚本实际 Chrome 启动退出1：系统 chromium wrapper 缺少二进制；独立下载的 Chrome 159 实际进程启动 IPC socket 被沙箱拒绝（主报告证据 chrome-launch-probe.log）。不能绕开限制，真实 Chrome 390/560、对应旧/新 UI及截图、焦点行为均为待 Windows 验收，非已通过。用户需按交接命令执行两个脚本各普通、--locked。

## 第三阶段：培育调用路径与实际导航证据（先分析再改）

| 入口 | 原生/隔离路径 | 已适用构建 | 原生导航、提示与写入 | 回执与失败边界 |
|---|---|---|---|---|
| 培育屋已在槽蛋、未来蛋闪 | nursery-task-ui.js futureTick → navigation-bridge nurseryFuture → navigation-main nurseryFuture → nursery-target-prediction / native-nursery-guest forecast，Game.fixedRoll、eggRate、pensionLayers、supportRank | 95b6422fe0、b24eef4629、5af94fde34、f69a4c4cb9 | 各构建的地图/图鉴/培育屋，12行未来蛋条件预览，0写入、0导航、0弹窗 | 当前原生亲代、蛋序、果效、完整规则必须匹配；未知只暂停预览。已有蛋按其身份单独核对，预测不消费。 |
| 辅助位祈愿 | nursery-support-ui.js run → raid-pool openReader → sandbox/raidlab-engine nurserySupport → sandbox/nursery-support.js nurserySupportPreview，Game.sandbox 副本内 wishGifts、fixedRoll、wishLeft/penWish | 同四构建；新版独立祈愿，95b 为旧辅助祈愿 | 四构建各三页直接隔离副本核对100行预测，0主存档写入、0原生导航/弹窗；共享 reader 及镜像容错由阶段二独立测试 | 完整摘要与独立原生方法组合证明；换账号、构建、方法、奖励类型/格式等失配拒绝旧结果；不调用 makeWish 或领奖。 |
| 自动辅助位换位 | nursery-executor.js → nursery-cycle supportAuto → navigation-main nurseryGuestAct → native-nursery-auto-exec.act → Game.toPension/swapPension；刷新仅当前页或页头 | 同四构建 | 每构建三页各一次真实原生 swap，主操作不切页、无弹窗。 | 主托管+自动辅助必须已授权；定向精确蛋序策略另需明确开启。实际库存旧/新UID、保留亲代、蛋序、待孵蛋、库存/资源、落盘收据均核对，回执不明不重发。 |
| 手动辅助位安排 | nursery-support-ui 核对并安排/确认 → nursery-strategy-executor/日志 → navigation-main strategyCommand → native-nursery-strategy arm、act、receipt → Game.swapPension/toPension/fromPension | 同四构建 | 每构建三页，每次准备步骤不写入；明确确认后一次真实原生换位，0导航、0弹窗。 | 自动托管活跃时手动原生安排不获得授权。按名单和步骤短期授权，旧/新日志回执分别 before/after，旧授权重发拒绝。 |

统计方法：verify-nursery-page-trace.cjs 在固定已审查原包隔离环境包装原生 App.show、UI.modal 及全部 23 个 Screen.enter/leave（未存在原生钩子时仅新增无操作统计函数，存在时委托原函数）；测试者主动选择三个场景的调用排除。自动与手动动作分别记录中间调用列表，均为空，不以起止页比较代替。只读存档以序列化全状态逐字比较。真实输入框焦点、视图滚动及中间弹窗视觉表现仍待浏览器确认。

## 真实原包发现的唯一产品修改

在独立洁净基线通过相同 trace 脚本，地图页阶5 基拉祈的原生愿望奖池返回合法至尊晶洞（key=geode、t=4、n=1），原 sandbox/nursery-support.js 将 geode 等级仅允许 0–3，导致全部预测被拒绝，基线退出1。更正到 0–4（与现有 UI 五档晶洞名称、原生实际返回一致）。不扩大未知奖品或写入授权。核对四份已审查原包真实预测后，若原生奖池有 t=4 则100次日历必须显示实际合法机会。未知奖励 key 和 t=5 均拒绝，实际 Wish 方法替换立即撤销资格且不改存档，恢复原方法仅重新核验无需刷新。

## 命令/证据

- Node 22.24.0：洁净基线 a316071 培育相关 306/306；修复后原有306/306，增补至尊晶洞 UI 用例后完整307/307（辅助测试28/28）。
- Node 22：四原包逐个 verify-nursery-page-trace.cjs，退出0；四原包逐个 verify-wish-runtime.cjs，退出0。f69 原生合法奖励拒绝的基线 trace 退出1，候选退出0。
- 日志独立于源码，位于本轮 8310-evidence/nursery 目录：8310-baseline-page-trace.log、8310-page-trace-app.*.js.log、8310-wish-runtime-app.*.js.log、8310-nursery-unit-clean-baseline.log、8310-nursery-unit-candidate.log、8310-nursery-unit-final.log、8310-nursery-support-unit-final.log。
- 本轮未对生产游戏页面、保存、权限、回执策略做其它修改。真实 Chrome 因环境限制未通过运行，不以隔离原包测试代替。
