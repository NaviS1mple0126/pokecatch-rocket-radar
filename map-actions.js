// 自动进图仅使用页面已有按钮，不读写游戏内部对象或存档。
(function (root) {
  'use strict';
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  function visibleModal(element) {
    if (!element || element.hidden || element.isConnected === false) return false;
    const style = root.getComputedStyle?.(element);
    if (style && (style.display === 'none' || ['hidden', 'collapse'].includes(style.visibility))) return false;
    if (style && Number(style.opacity) === 0 && style.pointerEvents === 'none') return false;
    if (element.getClientRects && !element.getClientRects().length) return false;
    const rect = element.getBoundingClientRect?.();
    if (rect && (rect.width <= 0 || rect.height <= 0)) return false;
    if (rect && root.innerWidth > 0 && root.innerHeight > 0 &&
      (rect.right <= 0 || rect.bottom <= 0 || rect.left >= root.innerWidth || rect.top >= root.innerHeight)) return false;
    return true;
  }
  function hasModal(forMap = false) {
    const doc = root.document;
    if (!doc) return false;
    // 原生弹窗由根节点的 open 标识。地图另有按钮命中检查，普通浮窗不必全局拦截。
    // 没有原生容器时保留旧版判断，树果按钮始终按原规则保护。
    const selectors = ['#modal-root.open', ':is(dialog:modal)', '[aria-modal="true"]'];
    if (!forMap || !doc.getElementById?.('modal-root')) selectors.push('.modal');
    const elements = doc.querySelectorAll ? Array.from(doc.querySelectorAll(selectors.join(', ')))
      : selectors.map(selector => doc.querySelector?.(selector));
    return elements.some(visibleModal);
  }
  // 后台限制只用于临界换图；续吃单独使用可见弹窗判断。
  const isBlocked = () => !!root.document?.hidden || hasModal(true);
  function obstruction(button, collapse) {
    if (!button || button.disabled || button.hidden || button.isConnected === false) return '按钮尚未就绪';
    if (!button.getBoundingClientRect || !root.document.elementFromPoint) return '';
    let rect = button.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return '按钮尚未显示';
    let hit = root.document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    if (hit !== button && !button.contains(hit) && button.scrollIntoView) {
      button.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      rect = button.getBoundingClientRect();
      hit = root.document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
    if (hit === button || button.contains(hit)) return '';
    if (collapse && hit?.closest?.('#pc-hud #pc-panel')) {
      collapse();
      return obstruction(button);
    }
    return hit ? '按钮被遮挡，请移开浮窗' : '按钮在屏幕外，请滚动到目标位置';
  }
  async function prepare(chId, valid = () => true, collapse, report = () => {}, useNative = true) {
    if (useNative && valid() && !isBlocked() && root.PCG_NATIVE_NAVIGATION?.available()) return { chId, native: true };
    const find = selector => root.document.querySelector(selector);
    const active = () => find('#screen-map.active');
    const row = () => find('.mp-row[data-ch="' + chId + '"]');
    const tab = () => find('#screen-map [data-ch-tab="chapter"]');
    const allowed = () => valid() && !isBlocked();
    // 同步渲染时直接继续。异步渲染只等到下一步可用，等待期间随时取消。
    async function step(label, element, ready, limit) {
      if (!allowed()) return false;
      const reason = obstruction(element, collapse);
      if (reason) { report(label + ' · ' + reason); return false; }
      if (!allowed()) return false;
      report('正在' + label);
      element.click();
      for (let elapsed = 0; allowed(); elapsed += 40) {
        if (ready()) return true;
        if (elapsed >= limit) break;
        await wait(40);
      }
      if (allowed()) report(label + '超时，等待页面就绪');
      return false;
    }
    if (!allowed()) return null;
    if (!active() && !await step('打开地图', find('#side [data-screen="map"]'), active, 1000)) return null;
    if (!row()) {
      const region = root.PC_ENCOUNTER_DATA.chapters[chId]?.region;
      if (!region || !await step('切换地区', find('.rg[data-rg="' + region + '"]'), row, 1000)) return null;
    }
    if (!row() || row().classList.contains('locked')) { report('目标章节尚未开放'); return null; }
    if (!row().classList.contains('sel') && !await step('选择章节', row(),
      () => row()?.classList.contains('sel'), 600)) return null;
    if (tab() && !tab().classList.contains('on') && !await step('切回章节', tab(),
      () => !tab() || tab().classList.contains('on') || find('#screen-map .mp-go[data-go="' + chId + '"]:not([disabled])'), 320)) return null;
    return allowed() ? { chId } : null;
  }
  // 最后重读、校验、点击和确认在同一同步任务中完成，中途不让出执行权。
  function commit(prepared, validate, confirm, collapse, paddingPolicy = null) {
    const blocked = reason => ({ clicked: false, reason });
    const doc = root.document, chId = prepared.chId;
    if (isBlocked()) return blocked('游戏在后台或有弹窗，等待恢复');
    if (prepared.native) {
      const native = root.PCG_NATIVE_NAVIGATION?.commit(chId, validate, confirm, paddingPolicy);
      if (native && !native.unavailable) return native;
      return { ...blocked('原生通道未就绪，改用地图按钮'), unavailable: true };
    }
    if (!doc.querySelector('#screen-map.active')) return { ...blocked('地图页已变化，重新准备进图'), reprepare: true };
    const save = root.PCG_SAVE.read(true);
    if (chId > (save?.adv?.unlocked ?? save?.adv?.chapter ?? -1)) return blocked('目标章节尚未解锁');
    if (!save || save.adv?.battle || settling(save.adv)) {
      return blocked('等待战斗、事件或奖励结算');
    }
    if (!validate(save)) return blocked('当前落点未通过路线复核，等待下一个合法落点');
    const row = doc.querySelector(`.mp-row[data-ch="${chId}"]`);
    if (!row || !row.classList.contains('sel')) return { ...blocked('目标章节已重绘，重新准备进图'), reprepare: true };
    if (row.classList.contains('locked')) return blocked('目标章节尚未开放');
    const button = (save.adv?.chapter === chId && doc.querySelector(`#screen-map .mp-restart[data-restart="${chId}"]`)) ||
      doc.querySelector(`#screen-map .mp-go[data-go="${chId}"]:not([disabled])`);
    const reason = obstruction(button, collapse);
    if (reason) return blocked('进图' + reason);
    button.click();
    const current = root.PCG_SAVE.read(true), adv = current?.adv;
    if (!adv || adv.chapter !== chId || adv.node !== 0 || settling(adv)) return { clicked: true, ok: false };
    // 点击前必须无战斗。点击后首格可能已开战，只认本次入图序号对应的普通野怪。
    const battle = adv.battle;
    if (battle && (battle.kind !== 'wild' || !Number.isInteger(battle.wk) ||
      battle.wk !== save.wildN || current.wildN !== battle.wk + 1)) return { clicked: true, ok: false };
    const plan = confirm(current, battle?.wk);
    return { clicked: true, ok: !!plan, plan };
  }
  function settling(adv) {
    return adv?.event || adv?.pending || adv?.zone || adv?.league || adv?.tower || adv?.reward;
  }
  function showProgress(collapse) {
    if (isBlocked()) return false;
    if (root.document?.querySelector?.('#screen-map.active')) return true;
    const button = root.document?.querySelector?.('#side [data-screen="map"]');
    if (obstruction(button, collapse)) return false;
    button.click();
    return !!root.document?.querySelector?.('#screen-map.active');
  }
  async function restart(chId, stillValid = () => true) {
    try {
      const prepared = await prepare(chId, stillValid);
      return !!prepared && commit(prepared, () => stillValid(), () => true).ok === true;
    } catch {
      return false;
    }
  }
  root.PCG_MAP_ACTIONS = { restart, prepare, commit, hasModal, isBlocked, settling, showProgress };
})(typeof window !== 'undefined' ? window : globalThis);
