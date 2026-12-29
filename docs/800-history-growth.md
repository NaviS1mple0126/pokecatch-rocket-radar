# 8.0.0 验收证据：历史原生进化与糖果
五个完整 SHA 见附录 JSONL 和验证器白名单（仅用于测试隔离，不是插件兼容放行）。固定原包和合成存档通过仓库 raidlab 的独立 Game 副本运行，使用原生 Game.load、Game.useItem、Game.levelEvolution、Game.itemEvolutions，以 originalBusiness 模式保留原有业务函数，移除启动调用并取得模块引用；不做战斗加速或业务表达式替换。没有使用玩家存档、真实账户或公网服务。

| 核查 | 实际结果 | 不代表 |
|---|---|---|
| 未登记模式下的糖果库存、本级经验及目标预算 | 每包做真实导出 + 源码合同校对；真实地区数据、6 个地区 × 6 个阶级 × 99 个等级（共 17,820 个），当前经验为 0 与差 1 升级均一致。Lv20→22（当前经验 3）的实测预算 9,899 XP；生产名单返回本级经验、拒绝执行。| 未解锁未知构建喂糖、等级上限、用糖处方或写权限。 |
| 道具实际效果及重新加载 | 每包 5 种糖（4 种经验糖和神奇糖果）×2 种等级边界；人工账户当前原生上限 24。50 次游戏原生调用后生产下一步预测的等级、经验和扣量全部一致，原生 Game.load 重载后账目一致；到顶不重复扣糖。| 原生付款/购买、跨标签云存储与实机按钮流程未验证；仅关都做了真实扣量。 |
| 生产授权与执行 | 四个已审查原包保留真实 App/Screens，用生产兼容解析器取得 candy/candyUse/growth/evolution。按生产接口完成 Lv20→22 的报价、授权、原生消费（2 颗）及拒绝重发；另在全新合成存档验证整配方（2 颗）、原生持有/释放保存和提交后重新加载。ce02 这四项均不授权，零消费。 | 不是 DOM 点击：页面可见、无弹窗及无人工操作为受控输入。惰性 DOM 中四包实际回执均为 refreshFailed:true；动作与重载成功，真实界面刷新效果尚未确认。 |
| 进化与培养提示 | 四个已审查构建调用生产 Today 进化读入口：丰缘未开不提示，开放后异色水跃鱼 Lv20 提示进化、Lv15 提示培养，挂单时不提示；顽皮熊猫夜间可进化、白天不可；雷之石无/有库存分别为不可立即/可立即进化，查看建议不扣库存。 | 未联网时一律无提示。正例受控合成“校时完成/地区开放”输入；真实同步、购物和所有进化规则未实证。 |
| ce02 与留出负例 | ce02 原生确有上述进化条件，但插件目前不将其当作已审查版本；无论有无道具、时段及等级，完整进化读均拒绝。五包均检查传空审核标记不能解锁。 | 安全停用不计作未知构建兼容成功；正向已审查行为不能代替留出版本自动适配。 |

**修复**：真实历史地区表尾部包含无 key 的阿罗拉、伽勒尔、帕底亚展示条目。旧生产 XP 读入口因任一条目不合法便拒绝整个地区表，导致库存经验与指定个体的目标预算没有结果。现在只忽略完全由 name/gen/color 构成且不携带任何作用字段的展示条目；缺 key 且带成长、倍率、开放等字段仍停止。未改原生培养权限、执行策略或 UI。

**Windows 本机或 CI 复跑**（Node 24；将历史文件放入 history 目录）：

```cmd
node scripts/verify-history-growth.cjs history\app.443c0fff1a.js history\app.a01ad7ce1a.js history\app.a8d6877e98.js history\app.a1d85fb417.js history\app.ce02d6d06a.js
node --test tests/native-capabilities.test.js tests/today-evolution.test.js tests/candy.test.js
node scripts/check.cjs
```

每包一行 JSON，任何断言失败命令非零退出，未知完整 SHA 拒绝加载。附录：`800-history-growth.jsonl`。
未计整路径通过：5 仍缺独立未知构建的正向全功能读取、10 仍缺未登记构建的执行兼容、真实浏览器点击与刷新闭环。不得仅以本表发版。

## ce02 能否扩大兼容范围

在独立区域和合成存档加载同名版本 a01（0.6.351）与 ce02（0.6.351），以及后来的 a1d（0.6.354）。同版本不等于同包：a01/ce02 的 CONFIG、进化表、形态表、地区和章节 JSON 投影相同；a1d 有 ELITE.CHROMA.STAT=0.15，ce02 无此项；因此不能把独立历史 ce02 当成 a1d 的无规则变化更新，亦不能把精英战变化推给进化或用糖。JSON 投影不包含函数和闭包状态。

复用仓库已有词法审查器，从真实 Game 导出追踪到其本地声明。与同号 a01 相比：
- **适合优先继续的只读链**：23 项中 18 项本地形状一致。levelEvolution（64 个局部定义）、itemEvolutions（32）、evoBlocked（31）、capFor（5）、expCandyXp（9）、rankOf、xpForNext、evoScan 等为正向线索。未完成的独立外部证据包括 STORY 地区可达/上限、FRIEND/TOWER/培育屋个体来源、DAYTIME、形态与借用占用；相同形状不能自动证明这些行为或读取无副作用。
- **不放行用糖写入**：另五项本地形状并不一致：capped（8）、useItem（111）、holdSave（1）、save（8）、writeSave（3）。其中 capped 的离线上限表会按 UID 初始化；useItem 依赖该上限及后续原生保存；hold/save/写失败路径涉及可变 hold、离线状态、标签锁、FriendLend、Cloud、SaveWire 回退与存储。对未审变量绑定，审查器会保守记录变化；这并非断言游戏用糖规则已变，但不能以普通成功回执反向证明这些边界等价。

下一步分开提交：
1. **只读进化**先冻结外部字段清单、可变缓存读写边界及原生载入后的函数/模块身份；盖住已交换/借出、地区未开放、时段切换、重复家族、满阶、物品与货币不足负例。对刻意替换同名 helper、时钟、时间条件、库存读取和形态表的候选必须拒绝；不能以新 SHA 登记或方法名做权限。
2. **糖果报价**独立完成地区切换/两地存档/离线等级锚点、四种糖在各地区倍率和无副作用预算验证，先发布只读可用性确有提升的切片。
3. **实际喂糖**在单独的执行合同覆盖原生持有、写入、SaveWire/空间不足、原始 UID 对活动副本、存档切换、重复意图和失败后不重发之前，未知写保持关。至少用真实 Chrome 扩展入口证实页面效果刷新、标签切换与保存故障后重载，再计真实路径。

复跑词法与静态数据对照（仅测试，不产生放行记录）：

```cmd
node --expose-internals scripts/verify-history-growth.cjs --compare history\app.a01ad7ce1a.js history\app.a1d85fb417.js history\app.ce02d6d06a.js
```

输出 `800-history-growth-diff.jsonl` 包含各导出定义数、匹配状态、外部依赖及未解决项。

### 可变槽正规化与失败重放（不授权）
词法工具的附加诊断只对 Identifier 读取的模块可变槽做跨导出一致的一一更名，不改属性、自由模块、字面量、操作、别名关系。a01 对 ce02 的 capped/useItem/holdSave/save/writeSave 各自及其联合闭包（另含 setAway/levelCap）经此处理相同，联合 15 个槽的原生初值也相同。原严格摘要仍有差异。改用 a1d 对照则联合闭包仍不全等；门槛没有把所有历史包归为一类。工具负例向不同槽写入、改常量、改槽初值均能区分；仍不追认所有未知写入者、间接属性调用与云/多标签。

三个样本的真实 Game 又验证：
- capFor=24 的样本，setAway 指定空表之后首次 capped 记录当下等级 2，后续同 UID 保留原锚点。原版 OFFLINE_MAX_LEVELS 是 **Infinity**（JSON 投影会丢为 null），这一版本不会另设有限的离线上限；达到实际 24 级时 useItem 返回空且不扣糖。
- 生产 saveHooks 验证器识别真实 holdSave/save/writeSave 和钱币/库存记账组合；持有时保存调用写入次数 0，解除后首次写失败时第二次打包回退成功，二次全部拒写时 saveFailed=true、savedAt 未推进、重载仍为旧库存。恢复存储后可重新保存并重载新库存。这是对内存存储注入配额故障，不是云覆盖或真实浏览器配额验收。
- **刻意进入原生模拟作用域的保护用例，不是前台游戏 bug**：测试主动调用游戏自带 Game.sandbox 切入临时 Game.S 后，当前 dex 没有目标登记，而同一个 Game.shinyGot 却读取原始存档并返回 true。这是原生模拟保留源存档图鉴的预期行为，不说明真实在线前台串号。退出并用原始业务函数重新载入后，训练家 ID/起始时间、原生 getMon 返回对象和库存 UID 相符，Game.inSandbox=false，Game.shinyGot 与当前 dex 一致；受控校时输入下，已审查版本读取水跃鱼的正确进化提示，ce02 仍安全拒绝。仅检查方法名、函数源码或 Game.S 身份一致，不能证明“本次库存与本次闪光登记同源”；需独立证明 inSandbox 的闭包、保存/标签状态与实际 UID 来源。已有已审查读取入口在该状态拒绝运行。

### 最小后续接口
建议拆出只读 pure 接口 `evolutionReadOne(scope, uid, snapshotRevision)`，只接受同账户唯一自有 UID；返回 `unknown(reason)` 或 `verified({ uid, from, to, kind, asOf })`，**没有执行、购买和批量授权参数**。先只做普通、单目标、非派生形态、无进化石/队友/天气/时段条件的等级提示（例如水跃鱼），用能力合同覆盖读取对象来源 + 地区可达 + 家族重复和登记/占用状态，合成变异逐项验证后才开放。完整 item/shop/weather/party 分支应分别验证再逐个开启。当前没有把这个设计作为已实现能力。

整体 evolutionRead 组合在 ce02 涉及 80 个本地定义、93 条外部访问路径。读 Game.S 以外还会进入原生 FORMS.baseOf/isMega/single、UNOWN.ids、FriendLend.mon、Tower/CandyRun.runMon、Raids.allyMon/team、DAYTIME.matches/WEATHER.current、STORY.levelCap/regionCap、LegendZones.get 等；另含动态索引、可变缓存、异常处理及赋值。只读生产入口还依赖 Clock.sure/TabLock/保存、完整 DEX/SHOP 及可购买条件。这些实时模块的来源、启动后替换、模拟/借用槽和调用副作用尚无完整合同。现在只保留库存与 XP 读合同，**不发布“进化可读/可培养已自动适配”这一结论**。

### 整包定位：a01 与 ce02 不是纯改名或换图
将两份完整固定原包的立即执行外层拆为 148 个相同位置/导出锚点的声明或表达式，仅为定位而抹去普通标识符拼写，保留属性名、运算、字面量、树形。9 个片段仍不相同：Perf、BattleFX、CaptureFX、LinkFx、HealFX、Screens.tower、第 12.80 段（含交易报价相关页面逻辑）、Cloud、CatchUp/DevWord/App。其余 139 段在这种粗粒度比较下相同，**不是**绑定或远程行为等价证明。不能仅由模块名声称塔/交易的结算算法变化。

Cloud 的差异可具体定位：ce02 新增已接入调用点的响应恢复函数，仅在原保存响应为 `moved`、HTTP 503 且当前账户仍相同时进入该路径，并检查原生后端可用状态；适用时经 SaveWire 解包并按 SAVE_SLIM 重新打包，保留 pushId，交给另一种原生保存提交。a01 的对应调用直接处理原响应。这里审查的是源码中的错误处理，没有连接任何服务、没有复现线上故障，也没有证据证明玩家存档出错。分支在云路径而非经验算法中；Game.save 会通知 Cloud.touch，因此本地落盘回执不能代替云端结果。

**可实施的单能力验证器边界**：将“本地训练确实入账”与“云端同步已完成”分开。前者绑定已证 raw getter、唯一 UID、原生效果、有效上限、hold/writeSave/SaveWire 与同一 account+storage 的回读；后者基于明确的 Cloud 状态合同单独检验，两者不得共用白名单。下一项测试在无网的隔离副本里，为两版原生云适配提供受控响应（成功、moved/503 同账号或账号已切、写失败/重载），验证不会在未知结果执行第二次喂糖，不提交真实账号或同步。若要把部分写自动放开，还需浏览器真实入口、源存档切换/配额/多标签回读及新的 Cloud 异常合同通过。

整包对照复跑：

```cmd
node --expose-internals scripts/audit-read-closures.cjs --sections history\app.a01ad7ce1a.js history\app.ce02d6d06a.js
```

### 狭义普通等级进化实验与必须保留的暂停边界

新增可单独复跑的 `--simple` 实验。五个原始构建各 215 种无特殊形态、无时段/天气/道具/队友等条件的单目标等级进化：地区开关 × 等级低于/等于/超过要求，各 1,290 条，共 6,450 条；各 430 个正例，全部与真实 Game.levelEvolution 一致。这里只对受控、无同目标和无 link 的普通未升阶个体比较候选，不把实验作为生产读取能力。源静态链为 levelEvolution→Jo→Go→bo/zo：无 link 时 Er 恒为 all；bo 先判阶级，再按 Pn（主库存、培育屋、地下通道非借用）和 rn（tradeOut、worldOuts、tradeIn、mktOut）合并，若无同目标直接通过；存在同目标则进入未证实的家族容量复杂分支。真实原生在七种库存位置出现水跃鱼的第二阶段时仍可能允许进化，而终阶（5→6）重复会禁止；实验保守拒绝所有同目标，不声称已恢复完整家族规则。

**留出变异明确证明仅公开表与方法引用的合同不够。** 在五个原包的隔离副本中，给普通前一阶段 520 的个体找到一个原生选择雌性 52101 的合成 UID。仅在测试中移除公开 FORMS.LIST 中的 52101 元数据项（所有现有导出方法引用、对象键未变），用新公开表重算的狭义实验推导 521，而真实 levelEvolution 仍返回 52101，恢复该表后退出。真实 FORMS.femaleHere 闭包在初始化时以 F 构造私有 Se（雌性映射）与 Mt（形态索引）；公开 LIST 并非每次调用重建映射，静态函数形状及公开表当前内容不足以证明该内部数据同源。这不是玩家实际游戏发生过这种修改的证据，不应放大为游戏缺陷。

生产放开前需新增能力独立合同，证明 F 的构造/导出与 Se/Mt 的同源绑定且无未审写入、证明私有 DEX 与 POKEDEX/REGIONS 仍为真实原生来源，核对 evoScan 同步缓存生命期与 inSandbox 的真实闭包，再进行能力级源变异与真实浏览器入口检查。保存写、成长执行、训练、购物、属性加成均不应从这个只读合同获权。若 UI 显示有限子集，必须将“仅已核实的简单等级进化”与“全部进化提示”区别，未证明 bonus 不应标为真，零个狭义候选不能解释为没有任何可进化精灵。当前有意保持 ce02 进化读取暂停，未新增生产权限、版本登记或发布动作。

复跑：`node scripts/verify-history-growth.cjs --simple history\app.443c0fff1a.js history\app.a01ad7ce1a.js history\app.a8d6877e98.js history\app.a1d85fb417.js history\app.ce02d6d06a.js`。证据见 `800-history-growth-simple.jsonl`。

### ce02 云保存迁移原生异步回执专项

固定 SHA 的原样 Game（业务函数未替换）及 Cloud 副本新增测试专用闭包钩子。只注入内存合成 Cloud client/账号、校时输入、字节字符串转换和等待点；实际 Game.useItem、Game.save/load、Cloud 的提交入口 dn、迁移 un、blob 提交 Ys、响应 Ln、SaveWire 与 SaveBlob 的原生 JavaScript gzip/full 逻辑均运行。直接用原生 SaveBlob.openNow 解开 fake client 接收到的 blob；核对同账号训练家字段、UID、等级、库存和 pushId，不模拟成功数据消费。启动脚本仍移除，环境禁止网络且未使用玩家存档。

|场景|实际原生行为|
|---|---|
|一次本地消费、原生 load|合成 UID Lv20/4 颗神奇糖果，消费后 Lv21/3；训练家 id/since、库存及 UID 重载一致。|
|相同账号，旧回复 moved/503|一次旧 upsert，迁移到一次 blob_sync；原生 SaveWire 重打包/原生 gzip 解码所得实际等级/库存一致，原 pushId 完全保留；在途第二次 submit 共享同一回执，没有再发请求；真正回执成功后 pushedAt 推进。|
|旧路径直接成功|一次请求，不迁移。|
|消息或 HTTP 状态不匹配、原生 blob 模式禁用|均仅一次旧请求，不迁移；失败且 pushedAt 不推进。|
|旧回复到达前改变合成 Cloud owner|不进入迁移，不为新账号提交第二次。|
|完成原生压缩、blob 发送前改变合成 Cloud owner|原生现有 owner 复核拒绝发送，不推进确认时间。|
|blob 迁移请求失败|一旧一新共两次请求，返回 false、Cloud.saveState=error、pushedAt 不推进；原生 Game.load 后仍 Lv21/3，未再喂糖。|
|**blob 已发送，旧成功回复到达前改变合成 Cloud owner（故障留出）**|旧回执仍返回 true，pushedAt 推进，云绑定记录接受当前新 owner 与旧回复的 base。此为刻意通过测试钩子修改私有 owner 的边界实验，未走真实 SDK 登录/登出；不能认定玩家实际出现串号，也不能由此删除游戏原生同步或保护。|

最后一个留出定位了独立云合同的必要性。源中 Ys 在原生压缩后发送前检查 X.id；成功结算时其内部 blob 缓存更新亦检查旧/当前账号。但外层 dn 的通用最终回复处理记录新的云 base 时并非同一处检查。原生 SDK auth 回调存在变更 X 的逻辑；原生手动登出先等待提交或 5 秒超时再 signOut。是否在真实浏览器生命周期及跨标签条件中可出现实验的交错尚未验证，仍须使用合成账号真实 SDK 事件、等待和云端回读验证，不夸大源观察。

**局部合同的最小实现边界，不发放未知构建写权限：**

- `local write outcome`：绑定一次用户授权、游戏构建、同一账户范围（trainer.id/since）与原生唯一 UID/getMon、原始读数、目标/道具、有效上限；单次原生调用后精确核对预期等级/经验/扣量，核实保存失败状态及同份有效存档的回读。成功仅说明本地动作确实完成，未知或不一致不可重发同一动作。
- `cloud sync readiness`：独立以原生账号/会话世代、首次发送的 pushId、提交序列、当前存档归属及对应云回复为证明。仅同一原始请求的成功回执，以及当前账号和已提交存档仍匹配，才能确认云同步；Cloud.saveState=ok/pushedAt 单独不足。迁移内部同 pushId 运输并不等价于再次执行培养。若缺少安全可读的请求/世代接口，不拦截游戏网络、不复制登录凭据，也不以本地入账推断云端成功。真实浏览器/SDK 断线、登入、超时及多标签故障场景未通过之前，保持未知写暂停。

复跑：`node scripts/verify-history-growth.cjs --cloud history\app.ce02d6d06a.js`。见 `800-history-growth-cloud.jsonl`。真实服务端响应、压缩的浏览器流式分支、增量 blob、旧版服务器回放/真实客户端跨标签均不在此实验内；这不是完整 8.0.0 兼容验收。
