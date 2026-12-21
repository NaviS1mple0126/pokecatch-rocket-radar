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
    return adv.chapter === origin.chapter && base >= origin.base &&
      ((adv.node ?? 0) >= origin.node || Number.isInteger(origin.runs) && adv.runs === origin.runs + 1);
  }
  root.PCG_TRACKING_CONTROLLER = { round, source };
})(typeof window !== 'undefined' ? window : globalThis);
