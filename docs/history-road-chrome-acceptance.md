# 历史路闪原生 Screen 浏览器验收

**结论：两份历史原包的正向 Screen 回执及切图保护均通过（2/2）。** 本报告补足原先惰性 DOM 运行只能验证未知结果不可重发的缺口。

- GitHub Actions run: [52488639902](https://github.com/NaviS1mple0126/pokecatch-rocket-radar/actions/runs/52488639902)
- 正向回放测试夹具提交：`9ac88e75248c2964f80b0962170cfa9a157f7016`
- 逐项完整日志 JSON：`history-road-chrome-results.json`（取自上述成功 job 的实际 HISTORY_ROAD_REPORT，不含历史原包）。
- a1d85fb417 job: [162380903245](https://github.com/NaviS1mple0126/pokecatch-rocket-radar/actions/runs/52488639902/job/162380903245)；443c0fff1a job: [162380902696](https://github.com/NaviS1mple0126/pokecatch-rocket-radar/actions/runs/52488639902/job/162380902696)。

| 验收 | a1d85fb417 | 443c0fff1a |
| --- | --- | --- |
| 原生 Screen 初始化 | 15 个，0 错误 | 15 个，0 错误 |
| 固定原目标身份 | ID27、K4332 | ID27、K4332 |
| 正式 runner → map actions → bridge → MAIN → 原生 goChapter | 一次请求，called=true，有真实快照 | 一次请求，called=true，有真实快照 |
| 原生页面结果 | 章节0→1，节点0，K4332未变化，adventure active | 同左 |
| 落点复核 | restarted=true，landingUnverified=false，实际新地图自然候选确认 | 同左 |
| 当前追踪 | 已确认进图，等待实际遭遇和投球结算 | 同左 |
| 前段实际训练家战斗垫步拒绝 | 通过，战斗未被中止 | 通过 |
| 普通进章拒绝截断实际尾馆主 | 通过 | 通过 |
| 已核实 grass 尾馆主 restartChapter | clicked=true, ok=true，K100不变，节点0，battle=null | 同左 |

## 证据边界

运行在 Windows Chrome for Testing，不透明扩展沙盒内只读公开历史完整 SHA 原包、当前公开 boot 的真实 DOM 模板和 vendor；仅独立合成账号和内存存储，禁止联网。不宣称当前模板与历史 boot/vendor 属于同一个构建。不在浏览器内执行真实玩家账号。

之前两轮试验中的原生异步战斗循环曾抢先进入尾馆主或消费 K4332，导致安全拒绝，这是应保留的正确保护，而非生产导航缺陷。最终测试只在隔离的合成存档中使用游戏自身 `adv.paused` 状态隔离自动推进的时钟，正常运行原生 Screen 和未改动的业务／授权判定；前段训练家、尾馆主战斗均由历史原生 `Adventure.step()` 实际生成。原生 go 和 restart 实际 Screen 回执由生产桥/runner 验证。没有以预期输出替代原生结果。

此测试证明实际普通固定 K 追踪与 grass 截点正向 Screen 交接，不等同于所有速度垫步策略或真实玩家持续自动战斗中的每个时序均已验收，不宣称实际捕获成功。本路径的候选物种、实际异色野遇、投球概率、未知结果不重发还需与前述五版历史隔离运行报告合并阅读。
