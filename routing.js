// 普通路线候选路由；随机进化阶段以概率表示，不改动存档。
(function (root) {
  'use strict';
  function build(save, base, targetK, engine = root.PCG_ENCOUNTERS.create(save), eligible = () => true) {
    const species = new Map(), chapters = root.PC_ENCOUNTER_DATA.chapters;
    const unlocked = Math.min(chapters.length - 1, save.adv?.unlocked ?? save.adv?.chapter ?? 0);
    for (let ch = 0; ch <= unlocked; ch++) {
      if (!eligible(ch)) continue;
      const nodes = engine.nodes(ch);
      for (let j = 0; j < nodes.length && j <= targetK - base; j++) {
        const prediction = engine.predict(nodes[j], ch, targetK);
        if (!prediction) continue;
        for (const candidate of prediction.candidates || [{ id: prediction.id, probability: 1 }]) {
          if (candidate.veiled) continue;
          const prev = species.get(candidate.id);
          const info = root.PC_DATA[candidate.id] || root.PC_DATA[root.PCG_ENCOUNTERS.baseOf(candidate.id)];
          const route = {
            id: candidate.id, name: info?.n || '#' + candidate.id, rate: info?.r || 0,
            probability: candidate.probability, level: prediction.level,
            chId: ch, j, entryK: targetK - j
          };
          if (prev) prev.routes.push(route);
          else species.set(candidate.id, { ...route, routes: [route] });
        }
      }
    }
    return [...species.values()].map(row => ({ ...row, ...(selectRoute(row, base, true) || selectRoute(row, base)), routes: row.routes }));
  }
  // 窗口只包含逐点预测通过的落点；绝不把中间空洞当成合法序号。
  function selectRoute(row, base, safeOnly = false) {
    const routes = row.routes || [row];
    const plans = routes.filter(r => r.entryK >= base).map(r => {
      const entries = routes.filter(x => x.chId === r.chId && x.probability >= r.probability && x.entryK >= base && (!safeOnly || x.j >= 2))
        .map(x => x.entryK).sort((a, b) => a - b);
      const unique = [...new Set(entries)];
      const windows = [];
      for (const k of unique) {
        const last = windows[windows.length - 1];
        if (last && k === last.end + 1) last.end = k;
        else windows.push({ start: k, end: k });
      }
      const window = windows.find(w => r.entryK >= w.start && r.entryK <= w.end);
      // 只有严格筛选的连续窗口才授予自动入图资格。宽松回退保留手动参考点，
      // 其中可能包括 j=0/1，不能重新标为“安全”，否则列表和执行会得到相反结论。
      return { ...r, entries: unique, window, safe: safeOnly && r.j >= 2 && !!window && window.end > window.start };
    }).filter(r => !safeOnly || r.safe);
    plans.sort((a, b) => b.probability - a.probability || Number(b.safe) - Number(a.safe) ||
      a.entryK - b.entryK || (b.window.end - b.window.start) - (a.window.end - a.window.start));
    return plans[0] || null;
  }
  function trackState(track, base, contextKey) {
    if (!track || base > track.K || track.contextKey !== contextKey) return 'invalid';
    if (track.restarted) return 'waiting';
    const entries = track.entries || [track.entryK];
    if (base > Math.max(...entries)) return 'missed';
    return entries.includes(base) ? 'ready' : 'pending';
  }
  root.PCG_ROUTING = { build, trackState, selectRoute };
})(typeof window !== 'undefined' ? window : globalThis);
