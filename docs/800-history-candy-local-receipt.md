# 已登记 Game：逐颗糖果的真实本地保存回执

独立合成存档启动完整固定 SHA a01、a1d 的实际 Game，生产 PCG_GAME_COMPAT.bind 颁发已有登记的 candyUse，走原生产 candy-native 非整配方授权/执行；仅在内存存储适配器按场景拒写，不修改 Game.useItem、Game.save、保存钩子、云网络或原生保存状态。记录 native savedAt/saveFailed、本地等级/库存、实际落盘后 Game.load 重载。未访问真实账户。

## 已证实的问题（a01 修复前）

初始 Lv20、4 神奇糖果，确认两颗目标 Lv22：

| 场景 | 旧桥错误回执 | 实际原生读回 |
|---|---|---|
| 首颗保存失败且所有回退写均失败 | ok=true，verifiedCount=2 | 当前内存 Lv22/2；saveFailed=true，savedAt 不变；重载 Lv20/4 |
| 首颗成功、第二颗失败 | ok=true，verifiedCount=2 | 当前内存 Lv22/2；重载 Lv21/3 |
| 第三方已 holdSave | ok=true，verifiedCount=2 | 内存 Lv22/2；saveFailed=false，savedAt 不变；零保存调用实际写，重载 Lv20/4 |

这些是**已登记构建真实生产非整配方回执机制**在故障输入下的错误，不是线上玩家真实发生数据丢失的证明，也不是 CE02 兼容问题独有。

## 修复

逐颗交易不把内存等级/扣量当本地落盘：
- 每颗调用前检查原生 saveFailed=false、有效 savedAt、原生毫秒时钟；相同保存戳的同毫秒尚未调用则短暂等待，不撤已授权预算。成功一颗后下一颗同毫秒则主动让出已证前缀。
- 每颗调用后必须 saveFailed=false 且 native savedAt 确实推进，至少达到调用前时钟；同时核实当前 Game、存档引用、标签锁、授权未撤及原有精确 UID/库存/等级预期。不能区分真实落盘和被原生持有的 no-op 时立即标未知并撤剩余。
- 部分失败仅回报已成功、已确认本地保存的前缀；原会话保留未明意图，禁止自动重发。非整配方和整配方都允许“明确未调用”的 retryable 短等待，不因同毫秒保护停掉整个托管。既有整配方保存/刷新流程不改。
- 若第三方保存持有但调用前戳较旧，第一颗原生可能仍改变内存；桥只能在本次调用后可靠检测未推进并立即停止，不能撤销该原生内存动作或擅自解除 hold。必须用户核对，不会重复。
- savedAt 仅为本地原生落盘证据；不用于云端同步结论。不改变未知构建任何消费权限。

## 验证

修复后 a01、a1d 五场景均通过：正常 2 颗落盘，首颗失败仅调用一次且 verifiedCount=0，第二颗失败确认前缀 1，第三方 hold 首颗未确认后立即停止且不解除 hold，真实相同毫秒等待后仍可完成剩余计划。日志 `800-history-candy-local-receipt.jsonl`，另有 66/66 糖果单元/会话/入口回归；新增“保存失败只保留已落盘前缀且刷新不重试”和“真正未调用的同毫秒等待保留原授权”两项通过。

```sh
node scripts/verify-history-candy-receipt.cjs history/app.a01ad7ce1a.js history/app.a1d85fb417.js
node --test tests/candy.test.js
```

该脚本使用隔离 VM 和内存存储故障，不冒充真实 Chrome 浏览器配额异常。
