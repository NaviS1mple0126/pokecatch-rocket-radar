# 8.0.0 候选：性格已有库存操作独立兼容

此前 800-history-nature-local-receipt.md 中 ce02 保持只读，是当时完整版本锁结果，不代表已经识别的原生本地喂食必须一直停用。此次复用旧 443/a01 Game/FORMS 词法组件，额外由固定真实 a01 的独立 TASTES 闭包生成词法参考。a1d 和 ce02 是两个未登记能力留出，均真实匹配该组件。补充数据没有修改已有 Game、FORMS、DAYTIME、STORY 的词法数据，也没有登记新游戏版本 SHA。

运行时核对实际原生 Game 的自有 UID/背包/原生允许谓词、彩虹和口味使用、抽取和保存方法/getter；核对真实 TASTES 算法 export 及同一个实际 FORMS，官方冻结的 CONFIG.TASTES 和 DEX，当前非原生 sandbox，实际本地保存钩子与标签/账号。实际游戏规则参数与口味 ITEM 映射仍由原有业务校验。保持原性格名单、唯一自有 UID、明确用户方块预算和余量、预测及消费后真实本地回执；不替换原生 Game.useMystery/feedTaste/save，不拦截游戏网络，不因无关 Cloud 运输错误处理变化把已验证本地动作停掉。直接原生允许的后台页面按现已审原生状态的同一规则处理。

历史 a1d/ce02 原包的合众初始 open=false。此次没有手工修改 REGIONS.open 或 tastesOpen；使用合成合法旅行进度 `travel.to:['unova']` 和真实章节进度输入，经原生 Game.load 自己恢复地区开放，再走真实 App 官方冻结步骤。没有真实玩家账号/线上数据。

## 实际结果

- a1d/ce02 分别去掉专用能力记录后，生产 MAIN 在实际本地组件合同和官方冻结下均取得已有库存培养凭证。一次彩虹与 16 次实际原生口味块达到指定 +25；逐颗核对精确 UID、TD、预测、库存和独立本地盘面，实际原生重载一致；旧意图不能重复发。始终停留实际 adventure 后台，不打开对战塔。
- 配置中已有对战塔补购预算时不再因未知补购将独立已核实喂食一起禁用；生产授予 **purchasePaused=true**，本次凭证不包含购买数量。实际状态不返回未知塔报价。以伪造可行的 20 BP 购买报价发请求，真实生产入口 called=false、BP 200 和材料库存 0 不变。只有购买自身另外取得真实原生证明才允许按既有用户明确授权申请。
- 两版各 8 项实际原生保存场景（彩虹/口味 × 正常、原生 fallback fmt:2 压缩、配额全拒写、原生 holdSave）。16/16：同毫秒实际落盘确认；已调用却未真正落盘只报待核，持久意图不清，不自动重喂。重新载入的 ID、库存、口味和 TD 对应独立盘面。
- ce02 真实 Game.sandbox 中 status.safe=false、实际 MAIN 授权失败；回到原存档/同账号后重新授权有效。
- 静态留出：反转真实 TASTES.feed 的禁止讨厌口味判断、修改真实彩虹块物品规则均失去本地证明；仅修改无关 Cloud moved 恢复分支仍保留本地证明。未运行任何变更后的源码。
- 相关既有 Node 回归 67/67。Windows 真 Chrome 另有 `nature-local` mode 已通过本地预备/JS 检查，尚需 CI 实际跑完后才能说浏览器链通过。

复跑：

```cmd
node scripts/verify-history-nature-local.cjs <历史a1d原包> <历史ce02原包>
node scripts/verify-history-nature-local.cjs --fault <历史a1d原包> <历史ce02原包>
node scripts/verify-history-nature-local.cjs --mutants <历史ce02原包>
```

Chrome 使用现有 `verify-history-road-chrome.cjs` 和 `PCG_HISTORY_MODE=nature-local`，ce02 是未知本地能力验收目标；该模式按实际原生旅行进度及冻结、真实 adventure 页面生产授权、保存/重载及真实内存配额拒写路径验收。未发布，未给未知塔购买授权，也不把本地盘面证明当作云同步。
