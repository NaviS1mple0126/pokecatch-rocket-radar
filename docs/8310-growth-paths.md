# 8.3.10 第三阶段：糖果与性格调用路径（基线审计）

基线 = 交接提交 05fb453（独立导入 a316071）。以下为修改前实际业务链；适用构建必须由 `compat` 和运行时证明同时核实，不能从版本号推测未知包。

| 入口 | 已核实适用路径 | 原生方法 | 页面与弹窗 | 回执 / 未知处理 |
|---|---|---|---|---|
| 糖果确认 → candyArm/Act，单种 | `getUseBuild` 已核实，逐颗 / 同规格小批 | `Game.useItem(uid,key)` | 不主动 show、refresh 或打开原生弹窗；原生动作可能给出进化结果，停止剩余培养 | 每颗原生返回、XP/等级/全库存、`savedAt`、真实存档身份；未知撤销，不走 UI 补发 |
| 糖果确认 → 整配方 | 9cd34683c1、cd5ebdd3b7、60316f0bbb、443c0fff1a、a01ad7ce1a、a8d6877e98、a1d85fb417、279cf4dacc、95b6422fe0、b24eef4629、5af94fde34、f69a4c4cb9 或本机独立 `candy-native-live`，且 growth 同证 | 原生 `save` 预检 → `holdSave(true)` → `Game.useItem` → 只解除本次 hold → 一次原生 `save` | strict 不刷新；普通非特殊页会 `App.refresh` 全屏重绘，特殊活动/市场等只 `refreshHeader`；这正是需要处理的干扰点 | 预检保存、目标/权限和逐步实际差额、最终保存/快照；不明保存保留待核实，严禁重发；重绘异常原本独立提示 |
| 糖果只有 UI 路径 → candyUiBegin/Step/Commit/Poll | 无直接 candyUse，独立 UI 详情合同且唯一自有身份已证 | `openDexMon`→原生 MAX 按钮→原生精确报价→一次明确确认→原生按钮 | 有实际原生详情和 MAX 弹窗；可能去队伍页；strict 明确拒绝。非 strict 路径只作为已知页面交互 | 真实报价持久化、实际库存/个体本地保存；结果未知不重复点击 |
| 性格彩虹 / 口味 → natureArm/Act | 历史性格证据或 `nature-native-feed` 独立原生合同 | `Game.useMystery(uid)` / `Game.feedTaste(uid,stat)` | 不主动切页/刷新/购入；原生详情只读弹窗可保留，其他弹窗等待 | 目标 UID、原生口味/抽取结果、实际库存、本地存档投影；未知撤销授权 |
| 性格缺方块，已核实后台购买 | 独立 shop/`naturePurchaseBackground` 及实际塔账本；新构建或同合同 | `Tower.bpOut(cost)` → `Game.withWallet`/`addItem(item,n)` → `Game.save()` | 无原生塔页面/商店渲染，不结算塔奖励；原有页面/焦点/值/光标证据 | 塔 BP、账本、库存、其他背包、路线及本地保存；失败不重发、不回落旧按钮 |
| 性格缺方块，旧已核实塔商店 | 历史 `nature`/`naturePurchase` 证据匹配；`nature-local-v1`/`nature-640-local-v1` 只接受已打开商店 | 旧整包 `App.show(tower)`、原生商店标签/数量/购买按钮、满足条件时原页返回；local 原生 render | 必要的页面或商店重绘；strict 一律拒绝，不扩店铺/商品范围。本轮不擅自取消旧路径或扩大切页权限 | 原生单次购买、实际价格/库存/路线、落盘；未知撤销，不重发 |

来源：navigation-main.js、candy-native.js、candy-native-ui.js、candy-session.js、nature-native.js、nature-session.js、native-execution-compat.js。

## 第三阶段改动与验收证据

- 原生糖果按每次动作核实页面、真实焦点引用、输入值与选择区；保留已证实前缀，页面或输入意外改变则撤销剩余授权。正常地图/图鉴/培育屋只可刷新原生头部；玩家输入期间不请求任何原生重绘，严格保持页模式保持不变。旧 MAX 弹窗兜底在玩家编辑期间不打开。
- 性格原生喂食同样记录现场；旧塔商店需要实际 UI 时，玩家编辑期间等待而不是打断。已核实的后台购买仍只按原生 BP/库存/存档合同执行，不能改走旧按钮。
- 糖果旧只读名单/详情仍保留；当已选同一 UID 后续原地直接能力恢复，自动显示新可核实报价，无需刷新或重选，不会消费旧报价。已执行或待核验的回执不得被新报价覆盖。
- 基线焦点与页面回归实测：已有原包复放发现地图批量喂糖发生中间 App.refresh；自动化夹具重现专用页面全屏刷新、编辑中刷新、旧塔商店编辑中购买三个问题。候选代码以当前原包 f69a4c4cb9 在地图、图鉴、培育屋独立复放，三种页面均无 App.show、refresh、refreshHeader 调用（输入焦点夹具），实际等级、库存、经验糖、待核实与重复执行结果匹配；后台塔商店17种案例含三个保留页面及输入夹具，实际 BP/库存/存档回执正常。f69a4c4cb9、5af94fde34、b24eef4629 三包原生性格独立合同与消费/撤销复放通过。
- 原包复放使用公开原始 JS 和合成存档，页面/焦点夹具属于隔离测试；不是实际 Chrome DOM。真实 Chrome 在当前执行环境 IPC socket() EPERM，必须交 Windows Codex 做实机复查（玩家编辑框/选择区、弹窗、导航、账户回执）。未使用真实玩家账号、未发布。
