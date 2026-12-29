# 7.1.11 后续 P0：已入槽蛋闪光概率独立读取

## 变更
- 新增 `eggOutcome` 只读能力。与下一枚蛋的亲代选取、产蛋写入、家族容量、自动收蛋分开。对应旧交接 P0 的独立读取、局部暂停及新构建留出要求。
- 静态合同由游戏真实导出的 fixedRoll、eggRate、hatchEgg 沿同命名空间追到完整随机域/账号种子、哈希常数及算法、概率公式/PENSION 配置、原生结果表达式、孵化前的天气及性别形态选择函数。禁止下载新代码、执行原包、访问玩家存档文件。
- 运行态逐项比对原生源文本、存档 getter、函数及模块引用；概率与锁闪规则变化则拒绝。同名空函数不再可以冒充未知构建 eggRead 的运行证据。原有已审核路径保持不变。
- 入口：`navigation-main.js::targetContext` 经真实双世界桥向培育屋 `project/eggRow` 降级提供已入槽蛋的概率。在原有 `eggRead` 不能核实时启用；无原生服务端预测、简单非传说/神话/特殊形态，当前账号种子、K、果子及亲代倍率合法才进行纯读取。结果仍是预测、不是已孵化或服务器确认。
- 不提供未核实亲代、未来预测或自动执行授权；不影响收蛋判重执行合同。账号切换/运行对象替换遵循上一阶段回收规则。仍未完成 Windows Chrome 真实游戏确认，不声称完整读写路径均已自动适配。
- 进化完整读取暂保持原有核验：存在等级、地区、随机分支、形态、时段、天气、party 条件、全库存/交易/地下通道以及家族重复闭包，不能因局部同形就放行。

## 可复验
- `node --test tests/native-prediction-contract.test.js tests/native-capabilities.test.js tests/game-compat.test.js tests/nursery-target-prediction.test.js tests/nature-native.test.js tests/hud-polish.test.js`
- `node scripts/verify-egg-outcome.cjs <443> <a01> <a8d> <a1d> <ce02>`，五个原包 SHA256 完整核对；静态正反例共 30 组（原版、亲代选取改动仅保留已有蛋读取、哈希盐/倍率/锁闪/形态函数变更拒绝）。这不是原包运行证据。
- `PCG_HOLDOUT_ONLY=1 node scripts/verify-capability-holdout.cjs <443> <a01> <a8d> <a1d>`，清除专用版本登记后完整 inspect；旧历史回放可不带环境变量。
- 合成运行夹具分离了产蛋结构、已有蛋合同及所有写入。500 K × 3 亲代状态 × 2 果子状态的结果与独立函数逐项比较；通过真实插件 MAIN/isolated 桥确认只读出现已有蛋预测、未来蛋及执行仍禁止、服务端条件与当前接口替换立即停止、存档无变化、零操作调用。
- 公开原包只能作为历史样本，不能证明尚未出现的未来游戏构建。Windows 验收需要使用真游戏入口核对本地已入槽蛋界面和收蛋规则；不要把概率预测认作孵化/收蛋已完成。

## 待后续
- 未知游戏版本中原生家族闭包/完整产蛋、孵化写链、普通路闪全链和进化完整条件仍需要独立证据。不能据新能力扩大写权限。
- 不发布，不合并 main。
