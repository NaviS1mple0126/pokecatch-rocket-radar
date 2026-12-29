# 路闪兼容历史原包运行对照（阶段证据）

基线：`96bec000c52463ae3b88955e0356c1c14f23b997`。本次只新增维护者验证工具，不改变正式插件规则、安全许可、清单权限、发布版本。**不是完整用户路径验收或发布许可。**

## 复现方法

`scripts/verify-road-history.cjs` 仅接受本轮提供的五个原包完整 SHA-256。此限制是历史实验输入的来源约束，绝不是扩展生产白名单。解析 Acorn AST，不下载、不启动原包；追踪到唯一 Game/Adventure 实际导出，依照真实开战表达式提取相关词法闭包。按原包顺序读取数值及物种、章节、天气、区域五次 `Object.assign` 遭遇数据、栖息地、进化及原生形态表。只为测试原生片段提供合成存档、时间、只读/记录型依赖；没有玩家账号、真实库存、联网、浏览器游戏运行或真实存档写入。定时回调不启动。

Windows CMD（原始公开游戏文件在自己授权的目录，不加入源码仓库）：

```cmd
node --expose-internals scripts\verify-road-history.cjs X:\public\app.443c0fff1a.js X:\public\app.a01ad7ce1a.js X:\public\app.a1d85fb417.js X:\public\app.a8d6877e98.js X:\public\app.ce02d6d06a.js
```

输出为每份原包的 JSON 证据；保持 `unverified`、`errors`、`mismatch`、`weatherMismatch`、`stageMismatch` 等字段。即使局部均通过也不升级为完整路径得分。

## 证据口径

- 路闪 RNG：实际原生 fixedRoll/nextWild 闭包与正式 `PCG_ROAD_SHINY.fixedRoll` 对比 400 个合成账号/场次/域/子序号，两个 nextWild 调用及由原生 roll 独立枚举的前20个真实 `scan` 命中 K/档位。
- 路闪天气/池：每份原包 267 条真实有野遇的路线，在三个时段对照原生 DAYTIME/WEATHER 及原生遭遇池的逐物种 ID、等级区间、权重，计801个天气和801个池样本。路线缺少自身等级时采用已知合成测试的生成等级；实际完整 buildChapter 尚未执行。原生数据包括 159 条原生形态表及其进化映射。
- 路闪物种：每条路线两个固定 K，由实际开战入口的过滤→加权→按固定域 roll 选种/等级，再调用实际原生阶段链/概率。不调用真实开战、不控制真实随机进化阶段。只比较可核实的阶段概率，直接运行原生 femaleHere/vivillonHere 在独立合成 vivz 中核对性别与花纹。另加一组 noon 下的谜芝果、合成已登记地区场景，实际原生 buff/buffMult/caughtHere 决定权重，使用测试时钟和目标地区参数。原生函数输入仍借助合成 Game/场景适配。
- 垫步：从真正 Adventure 导出提取原生 setChapter、reset 及其调用链。对七个合成入参运行真实 set/reset（匹配野战序号、其他野战、训练家、馆主、无战斗、负章节、未解锁章），核对 K、战斗清除及 build→heal→save 调用顺序。buildChapter/healTeam/save 为受限合成记录适配器，不运行真正游戏存档和页面刷新。生产原生导航安全门未修改，不授权未知写入。

## 重要发现

初版独立抽取只处理 ENCOUNTERS 的初始字面量，遗漏五次地区数据追加；Pont Yoneuve 与 Forêt Blanche 曾出现六个假差异。补齐实际合并链后，五份原包分别 801/801 原生遭遇池数据完全一致。阶段抽取初版漏掉 FORMS 实际表中的 `evo` 映射（例如东西海无壳海兔及四季四季鹿进化），产生22个假差异；补齐159条原生形态及动态进化后差异消失。不能把这些验证器缺依赖误报为插件错误。

还需补齐：完整原生 buildChapter 实际节点生成、PHENOMENA 等特殊流程、复杂地区/形态状态、其他实际树果效果与插件图鉴推荐筛选、真实游戏候选入口全链、进图至捕获和垫步交接轨迹（真实页面、跨标签、断线、结果不明）。这些不能由合成局部闭包调用推断。路径1、路径6仍不能宣称严格完整通过。
