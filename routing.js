// 普通路线候选路由；随机进化阶段以概率表示，不改动存档。
(function (root) {
  'use strict';
  const proof = new WeakMap(); // Only this pure, fixed-K producer certifies cross-encounter reuse.
  function build(save, base, targetK, engine = root.PCG_ENCOUNTERS.create(save), eligible = () => true) {
    const species = new Map(), chapters = root.PC_ENCOUNTER_DATA.chapters;
    const unlocked = Math.min(chapters.length - 1, save.adv?.unlocked ?? save.adv?.chapter ?? 0);
    for (let ch = 0; ch <= unlocked; ch++) {
      if (!eligible(ch)) continue;
      const nodes = engine.nodes(ch), predictions = new Map();
      for (let j = 0; j < nodes.length && j <= targetK - base; j++) {
        // A chapter repeats the same route object for its wild slots. Species odds depend on (node, chapter, K), not slot j.
        const node = nodes[j];
        if (!predictions.has(node)) predictions.set(node, engine.predict(node, ch, targetK));
        const prediction = predictions.get(node);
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
    const result = [...species.values()].map(row => ({ ...row, ...(selectRoute(row, base, true) || selectRoute(row, base)), routes: row.routes }));
    let through = targetK;
    for (const row of result) for (const r of row.routes) through = Math.min(through,r.entryK);
    if (result.length) proof.set(result,through);
    return result;
  }
  // 窗口只包含逐点预测通过的落点；绝不把中间空洞当成合法序号。
  function selectRoute(row, base, safeOnly = false) {
    const routes = row.routes || [row];
    // Construct windows once per chapter/probability threshold, not once per occurrence of a common species.
    const byChapter = new Map(), windows = new Map();
    for (const r of routes) if (r.entryK >= base && (!safeOnly || r.j >= 2)) {
      if (!byChapter.has(r.chId)) byChapter.set(r.chId, []);
      byChapter.get(r.chId).push(r);
    }
    let best = null;
    const compare = (a,b) => b.probability - a.probability || Number(b.safe) - Number(a.safe) ||
      a.entryK - b.entryK || (b.window.end - b.window.start) - (a.window.end - a.window.start);
    for (const r of routes) {
      if (r.entryK < base || (safeOnly && r.j < 2)) continue;
      if (!windows.has(r.chId)) windows.set(r.chId, new Map());
      const thresholds = windows.get(r.chId);
      if (!thresholds.has(r.probability)) {
        const entries = [...new Set((byChapter.get(r.chId) || []).filter(x => x.probability >= r.probability).map(x => x.entryK))].sort((a,b) => a-b);
        const at = new Map(); let w;
        for (const k of entries) { if (w && k === w.end+1) w.end=k; else w={start:k,end:k}; at.set(k,w); }
        thresholds.set(r.probability,{entries,at});
      }
      const {entries,at}=thresholds.get(r.probability), window=at.get(r.entryK);
      const safe=safeOnly && !!window && window.end>window.start;
      if (safeOnly && !safe) continue;
      const plan={...r,entries,window,safe}; if(!best || compare(plan,best)<0) best=plan;
    }
    return best;
  }
  function trackState(track, base, contextKey) {
    if (!track || base > track.K || track.contextKey !== contextKey) return 'invalid';
    if (track.restarted) return 'waiting';
    const entries = track.entries || [track.entryK];
    if (base > Math.max(...entries)) return 'missed';
    return entries.includes(base) ? 'ready' : 'pending';
  }
  root.PCG_ROUTING = { build, trackState, selectRoute, stableThrough: (rows,base) => proof.get(rows) ?? base };
})(typeof window !== 'undefined' ? window : globalThis);
