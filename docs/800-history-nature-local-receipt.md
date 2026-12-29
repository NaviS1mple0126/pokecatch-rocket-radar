# 性格方块及塔购买：实际本地持久化回执

a01、a1d 固定历史原包真实 MAIN 授权入口，完整原生 Game.useMystery、Game.feedTaste、对战塔原生 render 生成购买按钮及真实 onclick，原生 BP 账和库存，隔离合成存档。注入内存存储故障/第三方 hold，不替换原生保存、真实游戏规则或许可。

**旧代码反例（a01 9场景）**：正常三类同毫秒写入成功，另外六类（彩虹、口味、塔购买分别在拒绝保存及 holdSave 下）都报告 ok=true，但实际磁盘重载无操作：彩虹 td 0→1 仅在内存，磁盘仍0；喂口味材料 2→1 仅在内存，磁盘仍2；塔购买 BP 200→180、库存0→1 仅在内存，盘面仍200/0。拒绝写入时 saveFailed=true；第三方持有时 saveFailed=false、savedAt 不推进。因此内存后效、原生返回成功和 saveFailed=false 单一信号均不足。故障验证不等于真实玩家已有存档事故。

**修复**：复用公共 MAIN localReceipt，对原生同一账号/存档/标签锁/inSandbox 状态，在操作后独立读取实际本地存档，普通或原生 SaveWire 打包均按真实解包核对。投影仅输出目标 UID、物种 id、td、规范化 taste、全部方块库存，以及购买时 tower.bp；完整存档不跨世界传输，不额外写存储、不替换原生保存、不解除第三方 hold。购买前确认页面切换未替换原生 Game/存档；消费后再次核实账号授权，任何无法确认保存的原生动作立即停止，保留未明会话意图，不自动重喂或重复支付。原有安全规则和未知构建写门槛不变。实际本地落盘可通过独立盘面在同毫秒证明，不以时间戳推进作为必要条件，不因相同毫秒停止正常塔购买。实际本地成功不表示云已同步。

**修复后两版各12场景**：三类动作各正常、原生打包回退、拒写、hold；正常和打包回退均在同毫秒确认并读回，拒写/hold 均 called=true、ok=false，live 与盘面如实区分，旧意图重放零调用。32项既有性格/真实内容入口及新增2项会话故障测试通过；五版完整原生正常路径和五版局部历史脚本再次复跑全部通过（ce02 仅只读，不增加写授权）。故障脚本证据 800-history-nature-local-receipt.jsonl，旧代码 800-history-nature-local-receipt-before.jsonl。真实浏览器配额及完整服务端同步不在此证据内。

复跑：

    node scripts/verify-history-nature-receipt.cjs history/app.a01ad7ce1a.js history/app.a1d85fb417.js
    node --test tests/nature-native.test.js tests/nature-content.test.js
    node scripts/verify-history-nature-full.cjs <五版固定 app>
    node --expose-internals scripts/verify-historical-nature.cjs <五版固定 app>

verify-history-nature-receipt.cjs 的 --before 仅用于旧生产源复现错误；已修复版本不得期望前述反例返回成功。
