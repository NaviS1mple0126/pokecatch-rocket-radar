// 只用真实野外序号增量估计速度，停顿与跳变不伪造成稳定推进。
(function (root) {
  'use strict';
  function create(clock = Date.now) {
    let points = [], scope = '', chapter = null, lastChange = 0, lastBase = null, lastAt = 0;
    function reset() { points = []; scope = ''; chapter = null; lastChange = 0; lastBase = null; lastAt = 0; }
    function observe(save, active = true) {
      const now = clock(), base = root.PCG_ROAD_SHINY.wildBase(save).base, key = root.PCG_BERRIES.scope(save);
      if (!active || !Number.isSafeInteger(base)) { reset(); return; }
      if (scope !== key || chapter !== save.adv?.chapter || now < lastAt || now - lastAt > 15000 ||
        lastBase !== null && (base < lastBase || base - lastBase > 30)) reset();
      scope = key; chapter = save.adv?.chapter; lastAt = now;
      if (lastBase === null || base !== lastBase) {
        lastChange = now; points.push({ at: now, base }); lastBase = base;
      }
      points = points.filter(p => now - p.at <= 120000);
    }
    function state(gap = 0) {
      const now = clock(), first = points[0], last = points.at(-1), elapsed = last && first ? last.at - first.at : 0;
      const count = last && first ? last.base - first.base : 0;
      const stalled = lastBase !== null && now - lastChange >= 20000;
      const ready = !stalled && count >= 3 && elapsed >= 3000 && now - lastChange < 15000;
      const perMinute = ready ? count * 60000 / elapsed : null;
      return { ready, stalled, perMinute, interval: ready ? elapsed / count : null,
        eta: ready && gap >= 0 ? [gap / perMinute * 60000 * 0.8, gap / perMinute * 60000 * 1.4] : null };
    }
    function describe(gap) {
      const current = state(gap);
      if (current.stalled) return '较长时间没有遭遇推进，请检查战斗、弹窗或后台变慢';
      if (!current.ready) return '正在采样实际遭遇速度，预计时间尚未稳定';
      const format = ms => ms < 60000 ? Math.max(1, Math.ceil(ms / 1000)) + '秒' : Math.ceil(ms / 60000) + '分钟';
      return '实测 ' + current.perMinute.toFixed(1) + ' 遭遇/分钟 · 预计 ' + current.eta.map(format).join('～') + '到达（参考）';
    }
    return { reset, observe, state, describe };
  }
  root.PCG_TRACKING_PACE = { create };
})(typeof window !== 'undefined' ? window : globalThis);
