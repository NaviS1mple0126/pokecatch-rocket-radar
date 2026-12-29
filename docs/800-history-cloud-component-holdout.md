# 两个后取得历史原包：Cloud 窄本地链的组件留出

## 判定前提

训练基准保持原有 a01ad7ce1a / ce02d6d06a（见 800-history-cloud-local-interface.md 及 800-history-candy-module-scopes.json），不把两个追加原包纳入新匹配模板。60316f0bbb、cd5ebdd3b7 的完整 SHA 来自仓库记录，原包均此前未参与本轮 Cloud 组件训练。这是针对 Cloud 组件比较规则的留出，不宣称游戏版本本身未登记、不声称整个项目盲测；测试入口明确不调用整构建 profile、不生成授权，固定完整 SHA 仅为隔离原包执行的测试安全约束。

## 结果

- 真实官方冻结下的两版各三个场景全部通过（6/6）：原生 `Game.useItem`、原生 `Cloud.touch/mark/rush/submit` 和 `localReceipt` 保持不变。签出无绑定时真实 Lv20/XP3/糖2 → Lv21/XP0/糖1，唯一实际写入 game-save，读取存档重载一致；有旧绑定时实际额外写 played 标记；无绑定、已就绪的待处理 rush 进入无 owner 早退出，合成 RPC/from 计数 0。所有场景均签出、无网络，私有待提交状态仅是测试输入探针，没有真实认证、没有替换游戏 Cloud 代码。
- 两版间隔计算均追踪 7 个实际原生 helper，未见允许范围外调用，原生 Update.leave/pushC 实际 getter 与源码一致，无 setter、官方冻结后替换不生效。两值在当前剥启动样本同样是 null，实际依赖 namespace fallback，不能代表正常已签入/完成 Update 的在线参数。
- 原完整词法组件边界保守比较（不归一未证明外部别名，仅保留既有实际计时器锚点）两版均 **3/17** 原组件命中：POKEDEX、EVOLUTIONS、CandyRun。Game、FORMS、CONFIG、STORY、FriendLend、SaveWire、Cloud、TabLock、DAYTIME、WEATHER、UNOWN、Raids、LegendZones、Tower 未命中。未命中并不自动说明相关业务规则不同；例如自由代理/计时器/其他外部局部符号本身可能有重命名。但不允许据此自动认定等价，更不允许因已登记完整构建而将其算作组件命中。
- 实际具体源差异：两留出的 CONFIG 各 170 项，相较两训练版 171 项都缺少 DEV_WORD，FETE15 的源码也有差异（单凭文本差异不能断定业务算法差异）；Cloud 实际模块范围约 62.3k 字符，对照训练版本约 64.6k/65.0k，留出 `moved` 恢复分支特征未命中 ce02。完整依赖链不能只用少数方法局部签名或 `useItem` 回执替代。

## 结论

两留出给出真实原生局部分支正向证据，且也给出保守完整组件合同的真实负例。已签出无旧绑定的原生单颗本地消费是可重复观察的能力，但这不构成生产未知构建的最小写入授权：仍缺真实线上 Update 参数完整闭环、外部 Story/FriendLend 动态依赖的独立约束/实际入口验证，训练的完整模块边界也未泛化到留出。不能将实际游戏签出用作插件退化方案，或用写入本地成功宣传已确认云端同步。未修改生产许可，不扩未知写，不替换游戏 Cloud，未发布。

## 复跑（仅固定历史原包）

    node scripts/verify-history-cloud-local-interface.cjs --component-holdout history/app.60316f0bbb.js history/app.cd5ebdd3b7.js
    node --expose-internals scripts/audit-history-cloud-interval.cjs history/app.60316f0bbb.js history/app.cd5ebdd3b7.js
    node --expose-internals scripts/audit-history-cloud-component-holdout.cjs history/app.a01ad7ce1a.js history/app.ce02d6d06a.js history/app.60316f0bbb.js history/app.cd5ebdd3b7.js

三项均 exit0。证据分别见同名 holdout-local.jsonl、holdout-interval.jsonl、holdout-compare.jsonl。注意第三项 exit0 表示源诊断计算成功、返回实际组件未命中，不表示所有组件通过兼容闸门。
