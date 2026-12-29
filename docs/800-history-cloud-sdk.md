# 已登记 a1d 与留出 ce02：真实 SDK 认证世代、迟到云回执

## 证据范围

使用完整 SHA-256 固定的两个原包（a1d85fb417、ce02d6d06a）和公开 SDK vendor-supabase.8596965fe9.js（完整摘要 8596965fe918e656600a1b568d3a168f5c0d3d22a600886bb6f44a6555db01e7）。Node 24 隔离 VM、惰性 DOM、内存合成存档与本地时钟；不访问真实账户、认证或游戏云服务。游戏原生 Cloud.init 注册 SDK 原始回调；auth 对象为原版真实 AuthClient，真实 signInWithPassword/signOut/refreshSession 只接收合成本地 HTTP 结果；SDK 跨客户端通知走真实 SDK 的 BroadcastChannel 接收处理，传输为同 VM 的内存模拟。原生本地 Game.useItem/save/load、旧云提交、迁移、SaveBlob、回执处理和 Cloud.signOut 的实际 5 秒 Promise.race 均执行。测试探针只提供“初始云准备就绪”、重置独立场景的旧绑定、等待原生请求及观察私有 base；不替换认证回调/云迁移/最终回执。没有执行新账号后续云拉取任务或真实多设备服务端结算，这不是浏览器/线上账户问题发生证明。

两版各 8 种完整异步交错，外加真实 TOKEN_REFRESHED 测试，结果一致。实际本地先消费一颗糖（Lv4→5，2→1）并重载，所有云回执和账号变化场景中本地没有再次扣糖。

| 场景 | 实际原生结果（两版相同） | 独立插件世代观察 |
|---|---|---|
| 同账号稳定，迁移成功 | 一次旧提交、一次 blob 迁移，同 pushId，云回执 true、pushedAt 推进 | 仍同世代；不从全局时间推断单一云请求确认 |
| 真实 SDK 同标签 A→B（旧 blob 已发） | 旧提交回执 true、全局 pushedAt 推进，旧 base 被当前 B 记为新绑定 | 账号世代改变，撤旧凭证 |
| 第二 SDK 客户端登录 B，真实广播回调 | 同上 | 账号世代改变，撤旧凭证 |
| 第二 SDK 客户端登出 | 迟到回执读取 null.id 抛错，不推进 pushedAt | 账号世代改变，撤旧凭证 |
| 原生登出等待 5 秒超时 | 真实 SDK 登出事件，旧回复同样异常，不推进 pushedAt | 账号世代改变，撤旧凭证 |
| 原生登出超时后重新登入 B | 旧回执仍成功并把 base 纳入 B | 账号世代改变，撤旧凭证 |
| A→登出→A，同一 ID 往返 | 旧回执仍成功、时间推进 | Cloud.on 观察中间态，不能凭最终 ID 相同复用旧凭证 |
| 同账号原生 Game.load 重载 | 旧回执仍成功、时间推进，真实本地对象重新建立 | 存档引用世代改变，撤旧凭证 |

此交错在**已兼容的 a1d 与留出的 ce02 都存在**，不应仅针对 ce02 加禁止，也不应将此前这项云差异一概说成游戏新版本独有的串档。由于没有向真实服务器发送数据，不能断言实际玩家发生错误覆盖或服务器接受了跨账号数据；这里证明的是原生客户端在这些 SDK 事件交错下会接受迟到回执、修改其本地云绑定和时间的行为。

## 最小安全观察模块

`cloud-account-epoch.js` 提供内存观察器 `PCG_CLOUD_ACCOUNT_EPOCH.create({getNamespace,onChange})`；`sync()` 进入实际业务请求前同步检查；`Cloud.on` 到达异步状态时也同步检查；`dispose()` 注销监听清理引用。回调仅变化分类布尔值和整数世代，不保存或返回云 UID/用户资料、令牌、存档引用。模块不发送请求、不接管认证、不注册新游戏操作许可，也不推断远端成功。

- 两版 `Cloud.on(cb)` 原生只是回调列表被无参调用，来自认证状态、提交开始/结束以及普通内部通知。不能按回调次数撤权。两版实际普通提交开始/完成无世代变化；四个独立单测还覆盖回调反复通知、多次调用 sync、注销旧云模块/订阅、缺少 Cloud.on。
- 确切的 owner ID 出现、消失、变化必须撤旧临时授权；同 ID 经登出再登录也因中间通知而撤旧。Game.S 引用、trainer.id/since、替换 Cloud 模块分别追踪，避免把旧本地存档的授权用到同训练家刚重载的新对象上；实际原生重载负例通过。账号、库存、会话对象的完整性检查仍需原有保护。
- 两版真实 SDK TOKEN_REFRESHED 都会替换当前 Cloud.user 对象而 owner ID 不变。观察模块发出一次 `sessionRefChanged=true, ownerChanged=false`，此后普通通知不再变。不能从公开无参 Cloud.on 区分“正常刷新”和“同 ID 直接重新认证而没有登出中间态”。只有现存短命授权需要保守作废一次，以重新读取对象再颁发；绝不将刷新当成换号、自动关闭托管或永久禁用该能力。若不采用对象引用判定，必须明示无法识别未经过中间登出的同号重新认证。
- 本地入账：原生 UID、同一存档世代、具体动作预期库存/等级/口味、Game.saveFailed 和回读核账。云端传输：公开 Cloud.saveState/pushedAt 只有全局信号，没有指定 pushId 或响应所绑定的账号世代。send/response 即便显示成功也不能据此证明特定动作云端入账；没有安全公开证明时保持未知云端确认，不自动重做本地动作，不读取会话令牌或拦截原生认证/网络。云迁移同 pushId 不等于再次培养。

本模块只提供独立设计组件，由 MAIN 集成方在既有失效机制中明确调用，不自行更改 manifest 或任何生产权限。云兼容完成标准仍需要真实浏览器/两标签独立事件循环、原生存档接管和 UI 路径，不能依靠 Node 证据或静态规则白名单单独宣布 8.0.0 完整兼容。

## 复跑

```sh
node scripts/verify-history-cloud-sdk.cjs history/app.ce02d6d06a.js history/vendor-supabase.8596965fe9.js
node scripts/verify-history-cloud-sdk.cjs history/app.a1d85fb417.js history/vendor-supabase.8596965fe9.js
node --test tests/cloud-account-epoch.test.js
node scripts/verify-history-growth.cjs --cloud history/app.ce02d6d06a.js
```

`800-history-cloud-sdk.jsonl` 每版一行，失败即非零；仅含合成账号与合成 pushId，原包/SDK 不入库、不进入发布包。浏览器补测应在隔离本地 HTTP 源、不同真实页面标签、实际 BroadcastChannel/storage/navigator.locks 与拦截完备的假认证/云服务实现下装载固定 SDK/历史原包；不要接入真实账号或云服务。需要分别驱动同页切号、另页登出、五秒真实时钟超时、迟到旧回复、同号往返以及本地保存重载，再验证 MAIN 授权失效，不重复消费。不将真实标签传输测试与真实服务端结算混为一谈。
