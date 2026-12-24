// 异色果效变更后独立刷新展示候选，不改变已选任务或自动追踪/恢复的规划。
(function (root) {
  'use strict';
  function create() {
    let basis = null, independent = false;
    function choose(save, base, odds, track, planned, replan) {
      const scope = root.PCG_BERRIES.scope(save), mult = odds.at(save.adv?.chapter ?? 0).shinyMult;
      if (basis?.scope !== scope) independent = false;
      else if (basis.mult !== mult) independent = !!track;
      basis = { scope, mult };
      // 多次定时刷新及 K 推进继续重算展示；选择新目标时才恢复跟随。
      // 同类果续吃仅延长生效时间，不因期限本身变更再切换展示。
      const plan = independent || (track && track.scope !== scope) ? replan() : planned;
      const next = plan.next, gap = next?.gap ?? 0, K = base + gap;
      function rows(legacyRows, enrich, sort) {
        if (plan === planned || (next && planned.next && next.gap === planned.next.gap && next.tier === planned.next.tier)) return legacyRows;
        if (!next) return [];
        const list = plan.routing.species.filter(s => s.j <= gap && odds.eligible(s.chId, next.tier)).map(s => {
          const row = enrich({ ...s, K });
          row.shinyPriority = root.PCG_CAPTURE_OUTCOME.priority(row);
          return row;
        });
        return root.PCG_HUD_UI.sortCandidates(list, sort);
      }
      return { next, gap, K, rows };
    }
    return { choose, reset() { independent = false; } };
  }
  root.PCG_ROAD_DISPLAY_PLAN = { create };
})(typeof window !== 'undefined' ? window : globalThis);
