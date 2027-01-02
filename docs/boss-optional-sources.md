# 额外神兽垫刀验收

## 行为与边界

- 原每日团闪/洛托姆来源默认方式不变。普通、精英异色、Mega（普通/异色）、阿尔宙斯（普通/异色）逐个选择，默认关闭；只有额外的前台自动确认和指定来源同时勾选，才可原生出发。
- 用真实原生已保存队伍、开放地区、当周所选 Mega、精英捕获档位、世界首领本届捕获期限、真实捕获率和已累计保底核算预计不命中区间。未核实、愿望或固定目标、下一球有捕获机会均不发起。临时活动队按原生隔离投影验证，不修改保存队伍、果子、道具、盾或周选择。
- 到本来源安全区间边界、下一球预计命中、用户停止、窗口隐藏或原生条件变化时，尝试在原生结算后退出；核验实际 K、投球数、真实返回及保存回执才能换另一明确勾选的来源。无替代停止。玩家也可手动原生进入并仅监测，安全空档点击原生退出。
- **原生失败后可能自动继续投球。** 无硬停合同；前台近实时监测不是断网、睡眠、崩溃或后台无限安全保证。额外来源的恢复记录不会授予刷新后自动重发权限；原生保存失败、越过区间、意外捕获或回执不明时停，不重发。已有每日团闪和洛托姆也有相同失联风险。

## 原生隔离验证

对完整摘要核实的 `app.f69a4c4cb9.js`（合成账号，不访问玩家存档），以下命令使用真实原生战斗、投球和保存；不直接调用 tryCapture。`$g` 为文件路径。

- `node scripts/verify-boss-optional-auto-auto.cjs $g`，另 `--multi`、`--cross`、`--elite`、`--elite --weak`、`--hidden`、`--multi --hidden-after`、`--save-fail`。
- `node scripts/verify-boss-optional-auto-mega.cjs $g`，另 `--shiny`。
- `node scripts/verify-boss-optional-auto-world.cjs $g`，另 `--shiny`、`--shiny --weak`、`--expired`。
- `node scripts/verify-boss-optional-chain.cjs $g`：K31→32 普通神兽未命中，原生退出后用完整原生保存重新加载精英来源 K32→33 未命中并退出，保留 K34，两个来源均未捕获。
- `node scripts/verify-boss-optional-manual-exit.cjs $g`：用户主动原生开始后，在安全空档显式退出；错误 K、隐藏、无授权、错来源、重复请求均不执行。
- `...verify-boss-optional-auto-{auto,mega,world}.cjs $g --cross --forecast`，普通另可 `--elite`，世界另可 `--shiny`：加载实际沙盒页面模块，检验真实候选档位和概率元数据，K 不变化。
- `node scripts/probe-boss-miss-auto.cjs $g`（可 `--elite`）、`probe-boss-miss-mega.cjs`（可 `--shiny`）、`probe-boss-miss-world.cjs`（可 `--shiny`）：无轮询原生反例，一球未中后第二球实际捕获。`probe-boss-miss-rotom.cjs`（另 `--loop`）同样表明洛托姆无硬停。每日团闪的失败后自动继续已在 `verify-boss-padding-daily.cjs` 证明。
- `node --test tests/boss-k.test.js`：业务规划、愿望保护、锁定来源、显式授权、换源、刷新不重发。

真实 Windows Chrome MV3：`node scripts/browser-smoke.cjs --boss-optional`。该独立 UI/存储夹具不替代原生战斗测试；验证实际扩展UI、真实 storage.local、真实第二标签隐藏、无锁不能操作及真实页面刷新后不重发。云端容器无法启动实际 MV3 扩展，须在 Windows CI 运行。
