# 狭义神奇糖果 rare-candy：a01 与独立 ce02 真原生对照，尚不发放未知写

## 真正原生效果（官方冻结前后分层）

固定完整 SHA 的 a01 与 ce02 原包在独立合成 Game 执行真实 useItem，保持原生保存、Game.load、Cloud.touch、FriendLend。正常正例均未登录、未绑定真实云账号，Cloud.saveState=off、Cloud.linked=false、Cloud.pushedAt 不推进；本地保存和重载读回独立核实，不把本地保存称为云端同步。

两版七类结果完全相同：

| 原生输入 | 实际结果 |
|---|---|
| 普通 Lv20、库存4 | 21、3，原生本地重载一致 |
| 受伤 HP80 | 升级后 HP84（原生最大 HP 差额） |
| HP0 | 升一级但仍0，不擅自复活 |
| 当前实际等级上限24 | 拒绝、库存4不扣 |
| 刻意设置 lent=true 的自有别名（异常合成状态） | 原生仍扣1但等级不增加；插件必须继续拒绝借用/副本/出借/旧别名 |
| 原生离线锚 | 在原版 OFFLINE_MAX_LEVELS=Infinity 的样本仍正常升级，不能由此推论未知离线规则 |
| Lv15 草系前阶段到16 | 提示进化目标，个体原 id 不变，未实际进化 |

**已执行真实原生官方冻结后**再次复跑同样七类对照、云状态不确认和本地回读，结果一致；ce02 生产 candyUse 仍为 null，a01 正常已有审核范围。直接 Native Game.useItem 测试不是未知写授权，不使用合成“已审查”白名单。

去启动的隔离副本里，故意替换 STORY.levelCap/regionCap 方法，即使原生 Game.useItem/FORMS 引用未变，也能改变 cap 和消耗结果。故意让 FriendLend.keep / Cloud.touch 抛错（单独），原生先增加一级、扣糖，再在本地 writer 之前异常退出，savedAt 不推进、Game.load 仍读到旧等级/库存。**这是未执行官网冻结时的安全诊断，不是正常官网可替换方法的实证，更不是实际玩家故障。**

启用原包实际官方冻结（复用进化专项 officialEvolutionFreeze:true，仅隔离测试）后，两个版本上述三个公开方法替换负例均被原生守卫阻止。CONFIG、POKEDEX、EVOLUTIONS、DEX、EXP_CANDIES、目标 DEX 项、Math 真深冻结。公开命名空间的 CONFIG 替换也被拒。Game、STORY、FORMS、Cloud、FriendLend、SaveWire 等包装对象仍显示 Object.isFrozen=false，方法描述符看似可写，但实际 Reflect.set 验证原生封闭守卫阻止 Game.useItem、Story.regionCap、FriendLend.keep、Cloud.touch 替换，不能仅靠描述符称其可写；Object.isSealed(T)=false 也不代表其自定义 Proxy 守卫未生效。Story 内部地区对象动态字段仍可变，两个官方冻结副本中仅刻意修改 Kanto open=false 就让当前实际 cap 从24变100，恢复后重回24（未在异常进度下消费）。因此必须读取当前原生有效上限，不能仅依赖同一个方法引用或静态数据。

## 外部完整模块与闭包边界

复用同一进化专项词法作用域元数据生成器审查两版 17 个原生模块。Game 与 LegendZones 取完整声明 IIFE，FORMS/FriendLend/SaveWire/CandyRun/Raids/Tower 等取完整 RHS IIFE，CONFIG/STORY/POKEDEX/EVOLUTIONS 取实际 RHS 数据/方法定义。普通标识符按真实声明与绑定正规化，非自由别名不擅自合并，原生已定位 setInterval 别名 br/gr 另作显式映射。

| 比较 | 结果 |
|---|---|
| Game（完整 IIFE）、FORMS、STORY RHS、FriendLend、SaveWire、CandyRun、Raids、Tower、LegendZones（完整 IIFE） | 词法形状一致 |
| CONFIG、POKEDEX、EVOLUTIONS、TabLock、UNOWN | 源字节一致 |
| DAYTIME、WEATHER | 原自由名不同，经核实定时器别名正规化后一致 |
| Cloud | 定时器别名正规化后仍不同；真实迁移状态链有变，且已另证既有/独立两版均有迟到 SDK 回执错配边界 |

原生 rare-candy 分支选择相关 getMon/bagOk/itemCount/capped/levelUp/addItem/save 的联合诊断仍有102个本地定义（并非剪枝整个程序或生产证明），完整 useItem 111个、levelUp 91个、save/writeSave 8个；a01 与 ce02 正规化后的局部可变槽形状相同。完整模块词法一致并不证明这些模块未显式审核的**外部自由绑定、真实初始化依赖、当前可变槽、外部动态数据和回调行为**。STORY RHS 中的自由表与辅助函数、有效地区进度和私有进度缓存仍需单独验证。Cloud 完整链仍不能直接证明真实提交安全。

最小可达外部依赖：

- 自有原始 UID、地区背包和复制源：原生 Game.S/getMon、FriendLend.mon、Raids.allyMon/team、CandyRun/Tower.runMon，培育屋、地下通道、出借、交易及队伍路由记录。必须保留当前唯一自有且非 f:/t:/c:/lent 的现有保护。
- XP、cap、HP、进化建议：CONFIG 的经验/等级/阶级与活动配置，Story 当前地区、进度、事件/塔/区域/联盟等级上限，真实冻结的 DEX/POKEDEX/EVOLUTIONS/FORMS、DAYTIME/WEATHER/UNOWN 等可达条件。rare-candy 仍进入 levelUp/gainXP、HP 与 levelEvolution 逻辑，即使单颗无进化写。
- 本地保存：Game 真实原生保存钩子与私有 hold/stop/sandbox/failed/savedAt 槽、TabLock.mine，FriendLend.keep 会维护借用缓存/路队和外部对象（即使目标并非借用），SaveWire.pack，存储落盘和压缩回退。不能自行替换原生 writer，也不能解第三方 hold。
- 云端：Game.save 固定在原生本地 writer 前调用 Cloud.touch。它不等于纯无副作用函数：修改 updatedAt、脏标记、旧云基线 played 状态，可能启动 rush 提交。a01/ce02 Cloud 完整源有真实差异，已证 SDK 迟到回执对两版有风险。真实 Cloud.saveState/pushedAt 无指定 pushId 与账号世代回执，不能作为本地消费或云确认替代证明。

## 严格的将来最小能力建议（未实现、无授权）

1. 独立 candyOneRare（示意名），不是 candyUse/growth 一揽子放开；只一个 UID、一次明确确认、一颗 rare-candy；不支持整配方、快速连续批次、经验糖、升阶、购买或进化。
2. 在源层证明实际 Game 与相关完整模块的作用域和跨模块绑定，锁定实际运行实例和原生官方冻结状态，校验静态数据同值以及当前地区/Story 私有缓存来源、Cloud 和 FriendLend 可达条件。不能仅复用已完成 Game/FORMS 局部只读证明。任何源/引用/状态疑点只影响这个能力。初次安全尝试可限闲置、无活动/战斗/待奖励、无丢失标签锁、普通非派生且当前无进化分支、唯一 PC 自有原始实例，未借用/派遣/交易、不关联地区钱包，不在离线模拟或第三方保存持有期间，不在未知地区进度。
3. Cloud 与本地独立：初次可考虑仅 Cloud.user 不存在、Cloud.linked=false、saveState=off、未 checking/hold 的狭窄原生离线路径，但仍须证明 Cloud.touch 可达的 mark/rush/auth 早退出与 FriendLend.keep 的目标、源和当前状态；绝不能临时停云、改 owner、跳过 Cloud.touch、模拟云回执或自行重置私有槽。之后是否开放真实云登录下本地消费，需要独立合同。
4. 紧邻原生动作之前再读同账户/世代、实际唯一 UID、库存、cap、XP 与保护。原生一次调用后核实等级、经验、HP/合法其他变化和库存，检查 saveFailed=false 且 savedAt 确实推进；同毫秒按已修复的明确未调用等待，不盲重发。云端确认不参与本地成功判断；结果不明即撤旧权限，保留已落盘前缀。
5. 再做独立留出未登记历史原包的实际 MAIN 入口，真实浏览器空闲、活动切换、原生保存失败/回退、账号切换、重载、库存/链接/借用边界，真实拒绝变异并观察本地持久化结果。未满足前不新增写能力。

## 复跑证据

800-history-candy-minimal.jsonl（去启动未官方冻，刻意外部替换实验）；800-history-candy-minimal-official.jsonl（实际官方冻结启用后的七类结果、动态进度和封闭负例）；800-history-candy-module-scopes.json（完整词法模块、官方冻结前后描述符与实际替换结果）。全是固定公开历史包合成测试，未执行实时账号，未发放 CE02 写权限。

    node --expose-internals scripts/verify-history-candy-minimal.cjs history/app.a01ad7ce1a.js history/app.ce02d6d06a.js
    PCG_OFFICIAL_HISTORY_HARNESS=/path/to/official-freeze-aware/historical-game-harness.cjs node --expose-internals scripts/verify-history-candy-minimal.cjs history/app.a01ad7ce1a.js history/app.ce02d6d06a.js
    PCG_LEXICAL_PROOF_TOOL=/path/to/build-evolution-simple-proof.cjs node --expose-internals scripts/audit-history-candy-module-scope.cjs history/app.a01ad7ce1a.js history/app.ce02d6d06a.js

官方冻结测试需要进化专项已核实的冻结锚点/历史 harness（工作分支 growth 3ace1b1），一旦集成到主工作区可使用对应本地脚本路径；**仅合成副本允许测试钩子 App.__historyFreeze**，绝不在真实游戏页面调用。普通去启动测试不能替代官网冻结证据。当前没有新增生产能力、改变外部保护或发版。
