// 回合边界与取消编号只属于插件，不修改真实战斗或计数。
(function (root) {
  'use strict';
  function round(track, save, base) {
    if (!track || base <= track.K) return 'active';
    const adv = save.adv || {}, battle = adv.battle;
    // capture 是长期捕获偏好，不是捕获中标记，不能阻塞下一轮。
    if (adv.event || adv.zone || adv.league || adv.pending || adv.reward) return 'settling';
    if (battle && (!Number.isInteger(battle.wk) || battle.wk <= track.K)) return 'settling';
    return 'ended';
  }
  function source(track, save, base) {
    if (!track || !save || root.PCG_BERRIES.scope(save) !== track.scope || base < track.lastBase) return false;
    const origin = track.origin, adv = save.adv || {};
    if (!origin) return true;
    if (base < origin.base) return false;
    if (adv.chapter === origin.chapter) return (adv.node ?? 0) >= origin.node ||
      Number.isInteger(origin.runs) && adv.runs === origin.runs + 1;
    // 原生完成章会增加 runs，手动 setChapter 不增加；不能要求轮询恰好命中最后节点。
    if (!Number.isInteger(origin.runs) || adv.runs !== origin.runs + 1 ||
      !Number.isInteger(origin.length) || origin.length < 1 || origin.special ||
      !Number.isInteger(origin.node) || origin.node < 0 || origin.node >= origin.length ||
      !Array.isArray(adv.nodes) || !Number.isInteger(adv.node) || adv.node < 0 || adv.node >= adv.nodes.length ||
      adv.event || adv.zone || adv.league || adv.tower) return false;
    const data = root.PC_ENCOUNTER_DATA, old = data.chapters[origin.chapter];
    if (!old || old.league) return false;
    const loops = (origin.loops || []).filter(ch => Number.isInteger(ch) && ch >= 0 && ch <= (adv.unlocked ?? -1)).sort((a, b) => a - b);
    const currentLoops = (adv.loops || []).filter(ch => Number.isInteger(ch) && ch >= 0 && ch <= (adv.unlocked ?? -1)).sort((a, b) => a - b);
    if (JSON.stringify(loops) !== JSON.stringify(currentLoops)) return false;
    const next = loops.length ? loops.find(ch => ch > origin.chapter) ?? loops[0]
      : origin.chapter + 1 <= (adv.unlocked ?? -1) ? origin.chapter + 1 : origin.chapter;
    return adv.chapter === next && data.chapters[next]?.region === old.region;
  }
  function anchor(save, base = save.wildN) {
    const a = save.adv || {};
    return { chapter: a.chapter, node: a.node ?? 0, runs: a.runs, base,
      length: a.nodes?.length, loops: Array.isArray(a.loops) ? [...a.loops] : [],
      special: !!(a.event || a.zone || a.league || a.tower) };
  }
  root.PCG_TRACKING_CONTROLLER = { round, source, anchor };
})(typeof window !== 'undefined' ? window : globalThis);
