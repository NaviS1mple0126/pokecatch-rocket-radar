# 历史 Cloud / 真实 Chrome 双标签专项（待真实浏览器验收）

新增开发专用 `scripts/verify-history-cloud-chrome.cjs`、`scripts/history-cloud-chrome-page.js`，针对已登记 a1d 与留出 ce02。校验两个完整原包与固定完整 SHA 的公开 SDK，不提交或发布它们。生成临时 Chrome MV3 扩展和独立 profile；每版两个**真实顶层 Chrome 标签**，正常同扩展 origin 而非不透明 iframe。真实 SDK、BroadcastChannel、浏览器 Storage、storage 事件、浏览器锁与真实浏览器计时。CSP 禁止 HTTP 连接/外部对象/iframe，状态记录拒绝非隔离 HTTP 请求，不加载游戏网络、真实认证或账户。测试 SDK 只收到合成登录、刷新、登出 HTTP 响应，游戏 Cloud client 从本地假旧 upsert/blob 回执接收可控时序。

主标签静态外部脚本运行原生 Game/Cloud（不使用 eval/unsafe-eval）；去除原生 App 在线启动，只注入原包中测试用命名空间、合成初始云就绪/场景重置及回执观察锚点；惰性游戏 DOM、合成游戏 Date/校时输入与原生本地持久化。不同于 Node 专项，游戏存档使用**测试 profile 的真实 localStorage**，SDK 使用**浏览器原版 BroadcastChannel、同源真实 localStorage 和 SDK 默认锁**，第二标签仅 SDK，不运行第二份游戏以免把负例归咎于游戏双实例。原生 Cloud.signOut 等待 5 秒使用真实 Chrome setTimeout，记录实际 performance.now，不直接触发定时回调。游戏其它定时任务、特别是初始及换号后的云拉取，仍不运行，因此不作真实服务端同步闭环、完整游戏多标签或真实游戏视觉证据。

验收程序至少覆盖同账号成功、同页/跨页真实 SDK 切号、跨页 SDK 登出、原生真实五秒超时登出、超时后重新登录、同号往返、本地存档重载，以及真实 SDK TOKEN_REFRESHED 单独分类引用变化并检测普通状态通知不会重复增加授权世代。要求：原生在途旧回复不会被理解为新的本地消费，Lv5/1 颗库存维持；一次旧传输及一次 blob 保留同 pushId；正常账号世代稳定，账号变更与存档重载使世代变化；真实跨页 storage 事件、浏览器原生 BroadcastChannel 和两个不同 target；两个历史样本均逐项断言。观察旧回执的行为不等于生产允许云确认；插件的本地授权世代仅用于撤销旧短期凭证。

## 复跑（Chrome for Testing，Node 24+）

```cmd
set PCG_BROWSER_EXE=C:\path\ChromeForTesting\chrome.exe
node scripts\verify-history-cloud-chrome.cjs history\vendor-supabase.8596965fe9.js history\app.ce02d6d06a.js history\app.a1d85fb417.js
```

仅检查临时扩展生成而不启动 Chrome：
```cmd
set PCG_HISTORY_PREPARE_ONLY=1
node scripts\verify-history-cloud-chrome.cjs history\vendor-supabase.8596965fe9.js history\app.ce02d6d06a.js history\app.a1d85fb417.js
```

输出 `HISTORY_CLOUD_CHROME_PREPARED` 包括临时目录；真正运行须退出 0 并为两版各输出 `HISTORY_CLOUD_CHROME_REPORT`，其中 `strict:true` 及完整断言报告。只有生成并进行 JS 语法检查不算浏览器通过。

**当前实际证据：** 两固定原包和 SDK 摘要核对、临时扩展生成及生成 game.js 语法检查成功。Linux 云端 Chromium 运行尝试失败在 DevTools 端口没有启动，尚无真实标签/广播/Storage 运行报告。另用 Node 模拟全局对生成的主标签游戏脚本做开发诊断，真实 Game/Cloud 初始化和单笔消费/模拟云回执正常；Node 的浏览器对象及事件并非 Chrome，故不计入上述真实 Chrome 验收。下一步由独立 Windows CfT CI 执行完整脚本并将失败原样报告、修正夹具后复跑，禁止把未通过的浏览器场景计为通过或用于发布。

## 18:31 真实 CI 验收记录

[52501315369](https://github.com/NaviS1mple0126/pokecatch-rocket-radar/actions/runs/52501315369) 两个 Chrome job 均成功：ce02 162423701674，a1d 162423701980；验证分支 87b624a9d3427ec63f2acc2b878db6b60e11ef31。Windows 官方 Chrome for Testing，真实独立两个标签、真实 BroadcastChannel、真实 Storage 跨标签事件、navigator.locks、无网络请求；每版8种交错断言全部通过，包含真实5秒原生登出等待（四次约5004–5008ms），同 ID token refresh 只标识 sessionRefChanged，不标识 ownerChanged。真实原生迟到回执仍可接受新账号绑定，已知/留出两版一致。插件公开观察模块正确标记账号变化与重载（同 ID 往返同样标记），没有任何重复本地糖果消耗。两个浏览器机器报告在 800-history-cloud-chrome-results.json。真实服务器、后续云存档拉取、游戏完整 DOM 拟真仍不在此证据内；不声称实际玩家串档或云端入账成功。
