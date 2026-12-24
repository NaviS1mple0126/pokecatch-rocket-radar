// 隔离世界入口。只传当天原生计数所需的白名单字段，不接收/转发完整存档。
(function (root) {
  'use strict';
  const clean = s => s ? { scope: s.scope, lost: s.lost, gameTime: s.gameTime, clockSure: s.clockSure,
    observedAt: s.observedAt, stats: s.stats ? { shinyMet: s.stats.shinyMet, shinyGot: s.stats.shinyGot } : null } : null;
  const unknown = () => ({ dayKey: null, encounters: null, caught: null, coverageStart: null, coverageEnd: null,
    gaps: [], confidence: 'unknown', missedTargets: null });
  async function call(kind, status) {
    const fallback = kind === 'history' ? [] : unknown();
    try { return await root.chrome.runtime.sendMessage({ type: 'pcg-today-road-' + kind, status: clean(status) }) || fallback; }
    catch { return fallback; }
  }
  root.PCG_TODAY_ROAD = { observe: s => call('observe', s), history: s => call('history', s), clear: s => call('clear', s) };
})(typeof window !== 'undefined' ? window : globalThis);
