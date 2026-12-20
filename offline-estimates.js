// 原生训练师队伍和部分群体判断仍含普通随机；汇总独立副本的观测范围，不伪造确定性。
(function (root) {
  'use strict';
  function merge(samples) {
    if (!samples.length) throw new Error('没有可用模拟样本');
    const events = new Map();
    for (const sample of samples) {
      if (!Array.isArray(sample.events) || !Number.isFinite(sample.duration) || !Number.isFinite(sample.elapsed)) throw new Error('模拟数据不完整');
      const seen = new Set();
      for (const event of sample.events) {
        if (!Number.isSafeInteger(event.id) || event.id <= 0 || !Number.isFinite(event.from) || !Number.isFinite(event.to) ||
          event.from < 0 || event.to < event.from || event.to > sample.duration + 1) throw new Error('模拟时间区间不合法');
        const key = `${event.id}|${event.shiny}|${event.legend}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const previous = events.get(key);
        events.set(key, previous ? { ...previous, from: Math.min(previous.from, event.from), to: Math.max(previous.to, event.to), hits: previous.hits + 1 }
          : { ...event, hits: 1 });
      }
    }
    const range = key => ({ min: Math.min(...samples.map(s => s[key] || 0)), max: Math.max(...samples.map(s => s[key] || 0)) });
    const fingerprint = s => JSON.stringify([s.elapsed, s.steps, s.battles, s.captures, s.events, s.target]);
    return { events: [...events.values()].sort((a, b) => a.to - b.to), samples: samples.length,
      uncertain: samples.some(s => fingerprint(s) !== fingerprint(samples[0])), targets: samples.map(s => s.target || null),
      stoppedOnCapture: samples.every(s => s.stopReason === 'captured'), defeats: range('defeats'),
      done: samples.every(s => s.done), elapsed: Math.min(...samples.map(s => s.elapsed)), duration: Math.min(...samples.map(s => s.duration)),
      battles: range('battles'), captures: range('captures'), steps: range('steps') };
  }
  root.PCG_OFFLINE_ESTIMATES = { merge };
})(typeof window !== 'undefined' ? window : globalThis);
