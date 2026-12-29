# 8.0.0 独立自然昼夜原生只读合同

## 原生实际行为与证据范围

已核实 Game/FORMS/DAYTIME 的全闭包保持原样；新增 Clock 独立组件按实际原生源码和 timer/performance 捕获别名进行词法合同，不用整版白名单。Clock 单独由 443c0fff1a 训练，a01/a8d/a1d/ce02 未参与该组件训练；旧 generated forms/game/day/story/tastes 字段全部逐项相等，仅追加 clock。

- 原生 `Game.now()` 可能读取私有临时战斗时间，正常分支转 `Game.time()`→实际 `Clock.now()`；官方 Adventure 离线模拟才调用 setClock，设置模拟标记并在 finally 恢复时钟。其他插件仍可能留下临时时间，因此不凭一个字段猜测。
- 原生 Clock 正常读取只推进自身单调读数。真正墙钟与绑定的 performance 时间出现超过30秒偏差时，原生自身发起必要校时，随后保存游戏自己的 `pokecatch.clock`。插件不能把 `Clock.sure` 当作绝对无在途校时，也不需要擅自替游戏校正时钟。
- 已校时且正常非模拟、CatchUp 无在途、实际 Game.S/TabLock 状态核实后，一次扫描最多做一组同步时钟查询：用公开原生 `Game.now()` 和 `Clock.steady()`，真实时间差 ≤250ms，原生 skew 前后不变，两个实际时间经原生 `DAYTIME.indexAt(new Date(实际原生时间戳))` 得到同一昼夜（morning归day）。不以本地 Date.now 推算，不调用 Clock.retry、Game.setClock，不修改存档/时钟，不触发额外校时；如果真实墙钟跳变，原生自身必要校时而本次拒绝提示。
- 实际 `Clock.ready()` 经过完整源核实，表达式为在途 Promise 或新返回的已解决 Promise；同步观察两次返回引用相同意味着仍在校时，暂停自然时段，不进入时钟查询，不重新校时。真实运行的方法和 getter 引用逐一核对，不以假的 sure 值通过。
- forced、章节强制白天仍走原生已核实短路，不依自然时钟能力；Clock 不匹配、被修改或未能核实时，普通等级/已有石头及符合既有原生上限的培养提醒仍保留。计划/写能力不增加。

## 测试结果

5份真实原包各完成10个边界（总50）：7:59:59.999 / 8点 / 9:59:59.999 / 10点 / 中午 / 19:59:59.999 / 20点 / 午夜前 / 午夜 / 次日8点，原生夜间675、日间697与正式只读提示完全相等。实际原生 Clock 自己从受控 HEAD 进行正常校时，没有替换实际 Clock.now/steady/sure 或正式 Game/DAYTIME；使用隔离合成墙钟与绑定 steady 一起推进，不读取玩家账号、存档或真实网络。所有正常查询零新增 HEAD、零 Clock 写入、零 Game Save 写入，实际存档不变。

五版另验证：200ms 临时真实 slot 同相位不误阻，251ms、12h旧 slot、100ms跨昼夜均待核；正常恢复后立即恢复原生结果；真实40秒漂移触发原生必要 HEAD 恰1且拒绝提示，在途真实 native Promise 继续拒绝且零加请求，校时结束后自动恢复；真正未校时失败返回空且零重试、存档不变。只有测试夹具为构建负例调用原生 setClock，生产从不调用。

旧 ce02 上限/强制时段回归：380组培养差分（266正、108上限拦截）及21组原生forced/章节时段（5已可进化、4待培养）仍成功；模拟器时钟/假的 sure/替换 Game.now 时自然仍待核且 forced 无时钟调用。源变异验证 Clock 模块变动只关闭自然能力，其他组件保持。两个额外此前未用于Clock训练的旧历史原包60316f0bbb/cd5ebdd3b7也匹配Clock组件，但完整Game/FORMS主合同不匹配，不能把组件命中冒充全局未知许可；它们只做静态诊断，不在此专项执行。

## 复跑

    node scripts/verify-history-evolution-clock.cjs history/app.443c0fff1a.js history/app.a01ad7ce1a.js history/app.a8d6877e98.js history/app.a1d85fb417.js history/app.ce02d6d06a.js
    node scripts/verify-history-evolution-clock.cjs --component-holdout history/app.60316f0bbb.js history/app.cd5ebdd3b7.js
    node scripts/verify-evolution-extended.cjs --single history/app.ce02d6d06a.js

三项已 exit0，机器证据分别 `800-history-evolution-clock.jsonl`、`800-history-evolution-clock-holdout.jsonl`、`800-history-evolution-clock-regression.jsonl`。Chrome真实生产 MAIN 桥专项另准备 `PCG_HISTORY_MODE=evolution-clock`，只跑 ce02 原包（公开 boot/vendor 与既有模式相同）；场景验证真实时钟边界及旧夜间提示跨时段拒绝打开、临时时间前后。已通过 prepare-only 和语法检查，但真实Chrome结果需由集成CI确认。未新增任何写权限，未发布。
