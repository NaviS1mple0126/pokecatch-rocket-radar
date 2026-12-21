// 普通路闪的单次投球判定；不预测战斗胜负，不操作库存或捕获偏好。
(function (root) {
  'use strict';
  function evaluate(save, row, K, odds = root.PCG_ACTUAL_ODDS.create(save)) {
    const unknown = reason => ({ state: 'unknown', label: '待核对', reason, weight: 0 });
    if (!save?.trainer || save.trainer.id == null || save.trainer.since == null ||
      !Number.isSafeInteger(K) || K < 0 || !Number.isSafeInteger(row?.id) || !(row.rate > 0) || row.veiled) {
      return unknown('未读到完整账号、遭遇序号或物种规则');
    }
    if (row.special || row.roam || row.override) return unknown('特殊捕获流程，不能套用普通路闪判定');
    const probability = odds.captureChance(row.id, row.rate);
    if (!(probability >= 0 && probability <= 1)) return unknown('当前捕获加成无法核对');
    const threshold = Math.pow(probability, 0.25);
    let caught = true;
    for (let sub = 0; sub < 4; sub++) {
      const roll = root.PCG_ROAD_SHINY.fixedRoll(save, 'wildcatch', K, sub);
      if (!Number.isFinite(roll) || roll < 0 || roll >= 1) return unknown('捕获判定无法核对');
      if (roll >= threshold) caught = false;
    }
    const conditional = row.probability < 1 ? '仅在刷出本阶段时适用；' : '';
    return { state: caught ? 'catch' : 'flee', label: caught ? '可捕获' : '会脱球', weight: caught ? 1 : 0,
      reason: (odds.at?.(row.chId)?.captureLabel || '当前实际生效加成') + '。' + conditional +
        '按本 K 核对标准投球。须先战胜、开启相应捕获偏好且有容量；转糖与特殊捕获另算。' };
  }
  function priority(row) {
    return row.shinyGain * (row.captureOutcome ? row.captureOutcome.weight : row.captureChance) * row.probability;
  }
  root.PCG_CAPTURE_OUTCOME = { evaluate, priority };
})(typeof window !== 'undefined' ? window : globalThis);
