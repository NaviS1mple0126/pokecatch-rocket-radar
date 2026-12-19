// 只点击游戏原有背包按钮；不调用内部游戏方法，不直接写游戏数据。
(function (root) {
  'use strict';
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function eat(key, stillValid = () => true) {
    const rules = root.PCG_BERRIES, doc = root.document, read = () => root.PCG_SAVE.read(true);
    const hasModal = () => root.PCG_MAP_ACTIONS?.hasModal?.() ?? !!doc.querySelector('#modal-root.open');
    const first = read(), firstScope = rules.scope(first);
    if (!rules.catalog[key]?.automatic || !firstScope) return { ok: false, reason: '不支持自动使用该果子' };
    const valid = () => {
      const save = read();
      return stillValid() && rules.scope(save) === firstScope && rules.count(save, key) > 0 &&
        !rules.active(save, rules.catalog[key].family) && !hasModal();
    };
    const click = element => {
      if (!valid() || !element || element.disabled || !element.getClientRects().length) return false;
      element.click(); return true;
    };
    try {
      if (!valid()) return { ok: false, reason: '等待当前效果结束、弹窗关闭或账号稳定后重试' };
      if (!doc.querySelector('#screen-adventure.active')) {
        if (!click(doc.querySelector('#side [data-screen="adventure"]'))) return { ok: false, reason: '无法打开游戏冒险背包' };
        await wait(300);
      }
      const fold = doc.querySelector('#bag-panel.folded .zone-head');
      if (fold) { if (!click(fold)) return { ok: false, reason: '无法展开游戏果子背包' }; await wait(100); }
      const cell = doc.querySelector(`#bag-panel .bag-cell.berry[data-k="${key}"]`);
      const before = read(), amount = rules.count(before, key);
      if (!click(cell)) return { ok: false, reason: '未找到可用的游戏果子按钮，稍后重试' };
      for (let n = 0; n < 6; n++) {
        const after = read(), b = rules.active(after, rules.catalog[key].family);
        if (rules.scope(after) !== firstScope) return { ok: false, reason: '背包或账号已切换，停止本次操作' };
        if (b?.key === key && rules.count(after, key) < amount) return { ok: true };
        await wait(200);
      }
      return { ok: false, reason: '已点击，尚未确认生效；等待存档同步后再检查' };
    } catch {
      return { ok: false, reason: '游戏页面暂时不可操作，稍后重试' };
    }
  }
  root.PCG_BERRY_ACTIONS = { eat };
})(typeof window !== 'undefined' ? window : globalThis);
