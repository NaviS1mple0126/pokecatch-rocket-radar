# 路径 11 整包原生动作复验

复用 historical-game-harness 与 historical-bridge-harness；完整历史 app 的真实 Game、塔商城和许可谓词，未经数据/接口替换。所有输入、保存及浏览器时钟均为合成内存资料，未接触账号或网络。给定合众进度后由游戏原生 tastesOpen、Tower.unlocked 认定资格。

- 443/a01/a8d/a1d：每版打开性格预测 10 阶，正式 MAIN 性格授权，然后用一次原生彩虹与十六次原生颜色块达到 25/25；逐颗检查原生保存中的 UID、td、库存和结果，旧计划重放被拒绝，重载一致。
- 每版另在玩家原生打开的对战塔页面，以零库存申请补买一颗 20 BP 的方块。DOM 夹具仅解析真实塔 render 生成的 HTML 按钮，并提供能注册 onclick 的元素。插件走真正的购买按钮，游戏真实处理器调用 bpOut、withWallet、addItem、save；保存确认 200→180 BP、0→1 个方块。生产桥随后使用该材料，库存归零、口味到 25，重载核账。待领塔蛋不补买。
- ce02：生产 MAIN 当前入口准确输出预览但不颁发写权限；合成原包存档不变。上一阶段 verify-historical-nature.cjs 已在真实生产兼容闸完整核验完成的状态下证明同一 ce02 停止写，不用这里的早期只读信号代替。
- 未验证：真实浏览器 DOM、塔商店的视觉/点击手感及从冒险跨页购买后自动切回的完整渲染。惰性 DOM 缺真正冒险队伍元素，初次切回测试不能计作成功；本次选择用户已打开塔商店的合法生产入口。视觉动画与冒险卡片刷新仅作空实现，真实塔商品处理器、原生钱包和保存函数未替换。不能据此宣称未知构建已经自动获得写证明或全部路径完整验收。

```sh
node scripts/verify-history-nature-full.cjs app.443c0fff1a.js app.a01ad7ce1a.js app.a8d6877e98.js app.a1d85fb417.js app.ce02d6d06a.js
```

仅开发脚本 `historical-nature-dom.js` 与 `verify-history-nature-full.cjs`，不得包含于插件发布包。
