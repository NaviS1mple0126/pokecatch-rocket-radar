# 两种 Cloud 迁移分支与最小本地接口边界（独立诊断，无新增权限）

a01、ce02 的完整 Cloud 模块词法对照不等价（见 800-history-candy-module-scopes.json）；ce02 源含明确 moved/503 恢复与原 pushId 保留的迁移路径，a01 没有同一形式。早先 a1d/ce02 真实 SDK/浏览器两标签与迟到回执证据表明客户端云结果还需独立账号世代，绝不从完整 Cloud 变化或本地保存推断完整云端等价。

本次对 a01、ce02 两份固定历史原包，仅合成资料、实际官方冻结后的隔离 Game。联结真实同一 Game 与 Cloud.touch 同步链，不替换触摸、标记、rush 或 submit。源核验确认：
- touch 写入实际 Game.S.updatedAt、置脏标记，根据 idle 参数调用实际 mark，再调用 rush。
- mark 使用实际 Cloud.linked 对应同一个本地绑定 key；只有原绑定存在且不是已 played 时才落标记，受真实 TabLock.mine 初步限制。
- rush 的条件关联私有 pending、ready、last、interval A，再调用实际提交函数。提交第一处在 client 或 owner 缺失时提前返回；owner 与公开 Cloud.user getter 是同一个词法槽。没有把后续云迁移/响应当作本地 writer 的等价证据。
- A 的计算含 CONFIG、实际 Update.leave/pushC getter、分组输入及本地Storage/日期读取，仍需证明其完整闭包及源、运行绑定、动态输入约束；本诊断只封住已识别分支，不产生生产许可。

五版实际原生 Game.useItem + 公共 localReceipt 各三种交错（初始 Lv20/XP3/糖2，真实结果 Lv21/XP0/糖1，重载持久）：

| 输入 | 实际本地写入/云状态 |
|---|---|
| 签出且无旧绑定 | 只有 game-save；实际本地盘面确认；Cloud.user absent/saveState off/pushedAt 不变 |
| 签出但存在合成旧云绑定 | 额外写原生 pokecatch-cloud-user 的 played 标记，再写 game-save；局部本地回执成功，但不能宣传无云状态副作用 |
| 签出无旧绑定但合成私有 ready/pending rush，客户端非空，实际 interval 时机满足 | 原生完整 touch/rush/submit 到达无 owner 提前退出条件；合成 RPC/from 调用计数0；仅 game-save，实际本地盘面确认、云时间不推进 |

第三场景的已就绪/待提交状态由测试专用输入探针设置，不登录、不替换原生业务、不声称线上玩家自动经过同一状态。所有用例均实际验证原生冻结，无网络、无真实账户。

## 可以继续完成的极窄边界

可将 a01/ce02 的 Cloud 各自完整词法模块做两个受审独立组件（不是版本白名单，也不声称其完整迁移等价）。若 ce02 被用于第二组件训练，则 CE02 不再能被称为整版未训练盲测。生产候选需匹配已证明实际依赖组件、真实官方冻结/代理身份、Cloud.user/linked/hold/checking 与 Game.S/账号世代实时证据，严格只在签出且未绑定旧云账号的原生有效状态下考虑最小单颗本地能力。该能力必须与完整 candyUse、成长/进化、批次喂糖分离，且还需完成 Story 运行态、FriendLend 同步副作用、其他外部依赖和独立未知构建的实际用户入口验证。当前尚未建立满足所有条件的生产合同，因此未发放未知写权限。

签出但旧绑定仍在、真实云登录、跨设备/账号同步、Cloud 旧/新迁移/提交及迟到回执全部不在此最小边界之内。公众 Cloud.saveState/pushedAt 只有全局意义，不允许根据它们确认一个特定本地动作已云端同步。不可临时登出、关云、跳过原生 touch、改写绑定或人工重发；本地回执不明确立即停。

复跑（固定完整 SHA，原生官方冻结测试锚点仅用于合成副本）：

    node scripts/verify-history-cloud-local-interface.cjs history/app.a01ad7ce1a.js history/app.ce02d6d06a.js

追加历史原包回放（这些原包早已在项目历史中，并非未见盲测）：

    node scripts/verify-history-cloud-local-interface.cjs --additional history/app.443c0fff1a.js history/app.a8d6877e98.js history/app.a1d85fb417.js

五版合计 15 组真实原生本地回执/重载及云状态用例均退出0，证据 800-history-cloud-local-interface.jsonl；额外三版使用 additionalHistoricalReplay 标记。

## Rush interval 与官方冻结后的 Update

    node --expose-internals scripts/audit-history-cloud-interval.cjs history/app.*.js

固定五版原包，以 Acorn 诊断原生 rush 调用的间隔计算器及其 7 个可达原生 helper（不包括后续 submit），在检测范围内没有赋值、递增、new、await、动态属性访问，外部调用仅 Date.now、JSON.parse、localStorage.getItem，成员读取与另 8 个外层值槽列在 800-history-cloud-interval.jsonl（诊断并非完整静态类型/副作用证明）。原生 getter `Update.leave/pushC` 与真正原包对应源一致、无 setter、执行原生官方冻结后 Reflect.set 未能改变。五版当前独立剥启动快照的两个 getter 都为 null，故实际间隔会采用 namespace 的 fallback，不能从此结果推断线上 Update 配置参数的新旧等价，亦不能闭合内部值槽的所有初始化或后续变化。五版仅有隔离签出状态；原生冻结不消灭 Story 的合法运行态变化、FriendLend 的内部引用行为或 Cloud 既有异步状态。因此，这些结果支持已核实原生本地回执和签出早退出的独立证据，**不支持生产未知单颗糖果授权**。仍缺独立项目未见原包、在线 Update 参数与完整外部动态依赖，且并非所有特殊状态都能安全约束；此时再造一个仅签出才能用的能力会增加维护与误用风险而非解决主要玩家使用场景。不要为通过测试而临时关闭游戏原生云、代写认证或绕过原生状态验证。

未修改生产授权和任何发布内容。
