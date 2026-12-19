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
  root.PCG_TRACKING_CONTROLLER = { round };
})(typeof window !== 'undefined' ? window : globalThis);
