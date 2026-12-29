# 历史蛋闪和繁育：8.0.0 候选证据

基线 `9bea7b7`。不读取玩家数据，不调用在线游戏，不改变未知构建的任何写授权。

- 生产预测入口 `project/future` 与五个真实历史原包中的实际产蛋、选亲、序号和结果函数差分。以各自 SHA-256 确认原件，再由生产只读合同验证其语法/调用关系。亲代正反序、普通/异色亲代、0/1/4 份预喂果、普通蛋/皮丘/刺刺耳、12 枚连续预测、锁闪、空名单、赠礼待入槽分别验证。每版 3,456，五版 17,280 对照全部通过。
- 这是核心算法与历史函数的差分，不是五版原生 UI 或授权执行链的通行证明：家族/地区/亲代目录与 UID 来自合成夹具，不是真实用户库存。没有通过静态 read 合同开启任何未知版写操作。
- 经生产 `nurseryEggAction` 桥入口复现：蛋消失、已孵计数 +1 但实际个体未入包，旧版仍回报成功。现在核对相同成员确实新增入册；原生明确普通重复转经验时则应无新增，且不是异色。两条路径均须保留原库存 UID，并复核原蛋位/计数/战斗与授权。结果不明返回已调用但未确认，撤销授权，不自动重发。不影响原生确实会为 UID 碰撞分配新 UID 的语义。验收包括移除旧成员、错个体、假重复、异色重复等。
- 专项 79/79 通过（含既有普通野怪、塔、队伍追加和收蛋确认操作）。默认单测不下载历史原包。需要本机真实 Chrome 页面证明、五版完整自动入驻/取回/喂果/历史写合同，之前不得宣称第 9 条完整验收。

复跑（PowerShell 使用已保存官方 `app.<短摘要>.js` 的目录）：

```powershell
$env:PCG_NURSERY_HISTORY_DIR='D:\test\pokecatch-historical'
node --expose-internals --test --test-name-pattern=五个历史 tests/nursery-target-prediction.test.js
node --test tests/nursery-retire-native.test.js tests/native-navigation.test.js
```
