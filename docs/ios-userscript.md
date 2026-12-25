# iPhone / iPad：火箭队 4.10.4 前台测试版（已归档）

此测试版停止后续开发与发布，已发布版本保留。

此版本给 Safari 的 [Userscripts（quoid）](https://github.com/quoid/userscripts) 使用，不是 Chrome 扩展，也不是下载后让 Safari 直接打开 JS。**无需安装证书、描述文件或开启开发者模式。**

1. 从 [Userscripts 官方项目](https://github.com/quoid/userscripts) 的 App Store 链接安装 **Userscripts**，打开应用，按提示在「文件」中选一个脚本目录。
2. 在「设置 → App → Safari → 扩展」（旧系统为「设置 → Safari → 扩展」）启用 Userscripts。
3. 从 [4.10.4 GitHub Release](https://github.com/NaviS1mple0126/pokecatch-rocket-radar/releases/tag/v4.10.4) 下载 **rocket-team-4.10.4.user.js**，保存到刚选的目录。若 GitHub Release 下载失败，可以从本项目 GitHub Pages 的同版本镜像获取，例如 `https://navis1mple0126.github.io/pokecatch-rocket-radar/downloads/v版本号/rocket-team-版本号.user.js`，并按同名 .sha256 核对文件摘要。保留完整的 .user.js 后缀，不要下载 Windows 安装包或桌面扩展 ZIP。
4. 用 Safari 打开 [游戏](https://pokecatch-online.app/)，在页面菜单的扩展项打开 Userscripts，允许它访问该游戏网站并确认脚本已启用。重新加载游戏，点右下角「火箭队」。不必给所有网站权限。
5. 不要把后续 PC 版本当作 iOS 更新。 同一站点不要同时启用两份火箭队脚本。

**可用：** 今日行动五项按游戏自身的每日规则显示；实时数据未就绪就显示「待核对」。点击「查看路闪候选」，查看最近适用闪点中预计可捕获、有安全路线且可新增异色加成的候选；已收录祖形仍可能因进化有收益入选。最近闪点无满足条件的路线时显示 0 组，不代表以后没有目标。候选基于游戏最近落盘存档，可能落后于游戏画面；切回前台或数据变化会重新计算。

**今日路闪：** 按北京时间，仅记录本页连续前台观察到的实际遇见/捕获增量。不补算未观察时段，刷新/关闭就清零，不跨账号共享。首次载入不会把历史累计误算成今天的数据。

**没有：** 自动捕获、吃果、垫步、进章、后台挂机、离线预测窗口、远程脚本更新或跨设备同步。面板操作只影响面板本身，不写游戏存档，没有后端。切去其他 App、锁屏或浏览器挂起不保证运行。

**排查：** 没有按钮时先确认是 Safari、选对脚本目录且允许访问当前域名；重新加载页面。若能打开面板而待办持续「待核对」，先让游戏完成加载并回到活动标签页，再刷新一次。脚本管理器启动过晚、游戏变更或页面安全策略均可能使原生快照不可用，不应通过关闭网页安全策略解决。

开发：运行 `node scripts/build-ios-userscript.cjs` 在 dist/ 生成与 manifest 同版的独立脚本；运行 `node --test tests/ios-userscript.test.js` 检查真实打包入口与前台逻辑。合成入口测试不替代 iPhone/iPad 的 Safari 真机安装验收。
