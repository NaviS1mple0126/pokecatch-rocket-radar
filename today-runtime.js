// 今日首页独立低频只读刷新；共享原生投影，不进入精准追踪的75ms循环。
(function (root) {
  'use strict';
  function bind(host, visible) {
    const ui = root.PCG_TODAY_UI.bind(host), tasks = root.PCG_TODAY_TASKS, ledger = root.PCG_TODAY_ROAD_LEDGER;
    let sampledAt = -Infinity, snapshot = null, scopeKey = null, generation = 0;
    let seq = 0, applied = 0, taskSeq = -1, taskModel = null, road = null;
    function show() {
      if (!visible()) return;
      try {
        if (taskSeq !== seq) {
          taskModel = tasks.compute(snapshot);
          taskSeq = seq;
        }
        ui.render(taskModel, road);
      } catch { /* 今日显示故障不影响其他页。 */ }
    }
    function pulse() {
      const now = Date.now();
      if (now >= sampledAt && now - sampledAt < 1000) { show(); return; }
      sampledAt = now;
      try { snapshot = root.PCG_NATIVE_NAVIGATION?.dailyStatus?.() ?? null; }
      catch { snapshot = null; }
      const current = snapshot && snapshot.lost === false &&
        typeof snapshot.scope === 'string' && !!snapshot.scope && Number.isSafeInteger(snapshot.observedAt) && snapshot.observedAt >= 0 &&
        now >= snapshot.observedAt - 1000 && now - snapshot.observedAt <= 5000;
      // 即使切离今日页也清除上个账号像素；头像不依赖游戏时钟、统计字段或后台账本。
      ui.avatar(current ? { scope: snapshot.scope, sprite: snapshot.avatarSprite } : null);
      const valid = current && snapshot.clockSure === true &&
        Number.isSafeInteger(snapshot.stats?.shinyMet) && snapshot.stats.shinyMet >= 0 &&
        Number.isSafeInteger(snapshot.stats?.shinyGot) && snapshot.stats.shinyGot >= 0;
      const day = valid && Number.isSafeInteger(snapshot.gameTime) && snapshot.gameTime >= 0 && ledger.dateKey(snapshot.gameTime);
      const key = day ? JSON.stringify([snapshot.scope, day]) : null;
      // 账号、背包、日期或实时来源中断时，立即清旧数字；异步回包不得复活上个来源。
      if (key !== scopeKey) {
        scopeKey = key;
        generation++;
        road = null;
      }
      const order = ++seq, source = generation, expectedDay = day;
      show();
      // 后台账本自行串行。每秒共享这一个实时投影，不等待回包或阻塞原 runner。
      try {
        const observation = !snapshot || day ? snapshot : { scope: snapshot.scope, lost: snapshot.lost === true,
          observedAt: snapshot.observedAt, gameTime: null, clockSure: false, stats: null };
        Promise.resolve(root.PCG_TODAY_ROAD.observe(observation)).then(result => {
          if (source !== generation || order <= applied) return;
          applied = order;
          road = key && result?.dayKey === expectedDay ? result : null;
          show();
        }, () => {
          if (source !== generation || order <= applied) return;
          applied = order; road = null; show();
        });
      } catch {
        applied = order; road = null; show();
      }
    }
    return { pulse, show };
  }
  root.PCG_TODAY_RUNTIME = { bind };
})(typeof window !== 'undefined' ? window : globalThis);
