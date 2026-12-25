// 优先点击已挂载的原树果按钮；缺失时打开背包，不调用内部保存或回写游戏数据。
(function (root) {
  'use strict';
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function eat(key, stillValid = () => true, action = {}) {
    const rules = root.PCG_BERRIES, doc = root.document;
    const read = rules.read;
    const hasModal = () => root.PCG_MAP_ACTIONS?.hasModal?.() ?? !!doc.querySelector('#modal-root.open');
    const first = read(), firstScope = rules.scope(first);
    if (!rules.catalog[key]?.automatic || !firstScope) return { ok: false, reason: '不支持自动使用该果子' };
    const config={duration:action.stack===true?action.duration:60,reserve:action.reserve};
    const valid = () => {
      const save = read();
      const candidate=rules.plan(save,key,config);
      return stillValid() && rules.scope(save) === firstScope && !!candidate && (action.stack === true ? candidate.stack : !candidate.stack) && !hasModal();
    };
    const waiting = reason => ({ ok: false, clicked: false, reason });
    const click = element => {
      if (!valid() || !element || element.disabled || element.hidden || element.isConnected === false || !element.getClientRects().length) return false;
      element.click(); return true;
    };
    let clicked = false, before = null;
    function clickBerry(requireVisible) {
      const cell = doc.querySelector(`#bag-panel .bag-cell.berry[data-k="${key}"]`);
      if (!valid() || !cell || cell.disabled || cell.isConnected === false ||
        cell.getAttribute?.('aria-disabled') === 'true' || cell.classList?.contains('empty') ||
        typeof cell.click !== 'function' || requireVisible && (cell.hidden || !cell.getClientRects().length)) return null;
      before = rules.proof(read(), key);
      // 背包被页面隐藏或折叠并不代表原按钮失效；最终由原生处理器消费。
      clicked = true;
      cell.click();
      return before;
    }
    async function confirm(proof) {
      for (let n = 0; n < 6; n++) {
        const after = read();
        if (after && rules.scope(after) !== firstScope) return { ok: false, clicked: true, proof, reason: '背包或账号已切换，停止本次操作' };
        if (rules.verified(proof,after)) return { ok: true, clicked: true, proof };
        await wait(200);
      }
      return { ok: false, clicked: true, proof, reason: '已点击但尚未确认库存和果效；暂停重复使用' };
    }
    try {
      if (!valid()) return waiting('等待当前效果结束、弹窗关闭或账号稳定后重试');
      const mounted = clickBerry(false);
      if (mounted !== null) return await confirm(mounted);
      if (!doc.querySelector('#screen-adventure.active')) {
        const side = doc.querySelector('#side [data-screen="adventure"]');
        const entry = side?.getClientRects().length ? side : doc.querySelector('#tabs [data-screen="adventure"]');
        if (!click(entry)) return waiting('等待冒险入口就绪，随后自动续吃');
        await wait(300);
      }
      if (!doc.querySelector('#screen-adventure.active')) return waiting('等待冒险页面加载');
      const fold = doc.querySelector('#bag-panel.folded .zone-head');
      if (fold) { if (!click(fold)) return waiting('等待游戏背包展开'); await wait(100); }
      const amount = doc.querySelector('#screen-adventure.active') ? clickBerry(true) : null;
      if (amount === null) {
        return waiting('等待' + rules.catalog[key].name + '按钮就绪，随后自动续吃');
      }
      return await confirm(amount);
    } catch {
      return { ok: false, clicked, proof:before, reason: clicked?'原生操作结果待核实，暂停重复使用':'游戏页面暂时不可操作，稍后重试' };
    }
  }
  root.PCG_BERRY_ACTIONS = { eat };
})(typeof window !== 'undefined' ? window : globalThis);
