# 火箭队

Chrome / Edge 的 PokéCatch 辅助扩展，提供路闪追踪、选定树果续吃、交换只读分析和隔离离线估算。

作者：清明。本插件完全免费，请勿花钱购买。

离线预测期间暂停进图与续吃。关闭预测窗、重新进入或刷新游戏页后，插件自动恢复，等游戏弹窗关闭再检查当前账号和背包的已选树果。

## 安装与更新

从 [正式版下载页](https://github.com/NaviS1mple0126/pokecatch-rocket-radar/releases/latest) 下载“火箭队-版本号.zip”，解压到固定文件夹。在 Chrome 或 Edge 的扩展管理页开启开发者模式，选择“加载已解压的扩展程序”，选中包含 manifest.json 的文件夹。

点击游戏侧边 R，首次打开面板会显示本版日志。点击右上角更新图标可回看日志、检查更新和一键安装。浏览器每 5 分钟读取静态版本文件，选择稍后提醒后，30 分钟内不再提示同一版。

1. 先结束离线预测。点击“一键安装”，请等游戏保存完毕并保留安装页和原游戏标签。已授权且权限仍有效时，将直接安装。
2. 首次使用时，选择浏览器已加载的插件目录，点击“授权并更新”，按提示允许 GitHub 下载和目录读写。浏览器会记住目录，授权到期时请重新允许。
3. 从 1.3.9 起，安装页会显示下载、校验、备份和写入进度，完成后自动重载扩展并刷新发起更新的游戏页。若游戏页已跳转、已关闭或浏览器未自动刷新，请手动重新加载扩展并打开游戏。更新器将变更前的文件备份至目录内的 `rocket-backup-版本号-编号`。若浏览器限制文件写入，可解压正式版 ZIP 到原目录并重新加载。

Windows 也可安装 Node.js 20 或以上版本，双击 `update.cmd` 更新。双击 `install-auto-update.cmd` 并确认，可创建每 6 小时运行的任务，仅在 Chrome 和 Edge 均关闭时替换，备份在同级的 `.rocket-radar-backups`。可在任务计划程序删除对应的 RocketRadarUpdate 任务。

## 作者发布

在作者源码目录安装 Git 和 Node.js 20 或以上版本。提高 manifest.json 的 version，填写 RELEASE_NOTES.md，首行保留插件名称和版本号。双击 `publish.cmd` 后检查、测试并上传到 main。首次按 Git 提示登录有写入权限的 GitHub 账号。用 `node scripts/publish.cjs --dry-run` 可只演练上传。

GitHub Actions 在 main 的 manifest.json 变更时执行检查并发布正式版，也支持在 Actions 页手动重试。正式版发布后，工作流将 latest.json 同步到 gh-pages 分支。GitHub Pages 使用 GitHub Actions 作为发布源时会自动部署，未开启时使用同分支静态文件。请在发布页核实 ZIP、校验文件和浏览器更新用的 JSON 都已生成。保留作者目录内的 .rocket-main 用于比对上次提交，遇到其他提交应先核对并合并远端变更。发布工具仅包含在源码中。
