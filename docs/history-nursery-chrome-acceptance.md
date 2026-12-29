# 五版真实 Chrome 培育屋读取与孵化原生回执
Windows Chrome for Testing 独立验证 [CI 52500453336](https://github.com/NaviS1mple0126/pokecatch-rocket-radar/actions/runs/52500453336)，验证分支提交 82f2ccb3d35adb6bf800e12a94b039cdb300c56b，无 release 权限。测试使用公开历史 app 原包完整 SHA、当前公开 boot 模板、公开 vendor；临时 Chrome 独立账号/不透明扩展沙盒、内存存档与受控原生校时，绝不接真实游戏账户、服务器或资产。
五版均实际初始化 15 个原生 Screen，无初始化异常。实际打开原生培育屋，生产 MAIN/隔离世界桥读取真实三亲代，12 枚未来蛋预测；实际原生催蛋消耗一颗、产生第18个蛋、物种7，预测与真实普通孵化结果相符。原生孵化内同时推进自然产蛋，新蛋被保留下来，严格确认旧蛋 UID 消失、计数+1、实际保存/重载、新蛋位与正式监视卡片一致、原生重复收取拒绝。预测只读不改变存档，账号范围相同。
|构建|真实Chrome结果|执行能力状态|
|---|---|---|
|443c0fff1a|通过|verified|
|a01ad7ce1a|通过|verified|
|a8d6877e98|通过|verified|
|a1d85fb417|通过|verified|
|ce02d6d06a|通过|paused（只读预测，未授权写）|
测试通过不是未知写入获权。实际原生催蛋和孵化是合成环境的原生结果 oracle，不是插件自动写授权；四已登记原生写入/授权另见 verify-historical-nursery.cjs 与现有实测资料。游戏源的历史 boot/vendor 关联未证明，不称实机线上玩家环境。
初轮独立浏览器暴露夹具大跨度墙钟导致原生 Clock 自身防漂移；补真实原生 HEAD 合成日期、稳定时钟且保持所有其他网络拒绝后已走真实就绪条件。再轮旧断言错误假设收蛋后所有蛋位必须清空，实际原生产生新蛋并有效保存；现按同一旧 UID 与原生新蛋位完整回执验证。Windows 全量同一 CI 因开发脚本一处尾空白失败，已独立修复；不能混淆该失败与五个 Chrome Job 的真实通过。机器报告见 history-nursery-chrome-results.json。
