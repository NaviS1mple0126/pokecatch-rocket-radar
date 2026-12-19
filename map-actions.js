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
  function hasModal() {
    const doc = root.document;
    if (!doc) return false;
    const elements = doc.querySelectorAll ? Array.from(doc.querySelectorAll('#modal-root.open, .modal'))
      : [doc.querySelector?.('#modal-root.open'), doc.querySelector?.('.modal')];
    return elements.some(visibleModal);
  }
  // 后台限制只用于临界换图；续吃单独使用可见弹窗判断。
  const isBlocked = () => !!root.document?.hidden || hasModal();
  function unobstructed(button) {
    if (!button?.getBoundingClientRect || !root.document.elementFromPoint) return true;
    const rect = button.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const hit = root.document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return hit === button || !!button.contains(hit);
  }
  async function prepare(chId, valid = () => true) {
    const doc = root.document;
    const click = async (el, ms) => {
      if (!valid() || !el || el.disabled || el.isConnected === false || isBlocked()) return false;
      const rect = el.getBoundingClientRect?.();
      if (rect?.width > 0 && rect.height > 0 && !unobstructed(el)) return false;
      el.click(); await wait(ms); return valid();
    };
    if (!valid() || isBlocked()) return null;
    if (!doc.querySelector('#screen-map.active') && !await click(doc.querySelector('#side [data-screen="map"]'), 1000)) return null;
    let row = doc.querySelector(`.mp-row[data-ch="${chId}"]`);
    if (!row) {
      const region = root.PC_ENCOUNTER_DATA.chapters[chId]?.region;
      if (!region || !await click(doc.querySelector(`.rg[data-rg="${region}"]`), 1000)) return null;
      row = doc.querySelector(`.mp-row[data-ch="${chId}"]`);
    }
    if (!row || row.classList.contains('locked')) return null;
    if (!row.classList.contains('sel') && !await click(row, 600)) return null;
    const tab = doc.querySelector('#screen-map [data-ch-tab="chapter"]');
    if (tab && !tab.classList.contains('on') && !await click(tab, 300)) return null;
    return valid() ? { chId } : null;
  }
  // 最后重读、校验、点击和确认在同一同步任务中完成，中途不让出执行权。
  function commit(prepared, validate, confirm) {
    const doc = root.document, chId = prepared.chId;
    if (isBlocked() || !doc.querySelector('#screen-map.active')) return { clicked: false };
    const save = root.PCG_SAVE.read(true);
    if (chId > (save?.adv?.unlocked ?? save?.adv?.chapter ?? -1)) return { clicked: false };
    if (!save || save.adv?.battle || save.adv?.event || save.adv?.pending || save.adv?.zone || save.adv?.league || !validate(save)) return { clicked: false };
    const row = doc.querySelector(`.mp-row[data-ch="${chId}"]`);
    if (!row || !row.classList.contains('sel') || row.classList.contains('locked')) return { clicked: false };
    const button = (save.adv?.chapter === chId && doc.querySelector(`#screen-map .mp-restart[data-restart="${chId}"]`)) ||
      doc.querySelector(`#screen-map .mp-go[data-go="${chId}"]:not([disabled])`);
    if (!button || button.disabled || button.isConnected === false || button.hidden || !unobstructed(button)) return { clicked: false };
    button.click();
    const current = root.PCG_SAVE.read(true), adv = current?.adv;
    if (!adv || adv.chapter !== chId || adv.node !== 0 || adv.battle || adv.event || adv.zone || adv.league) return { clicked: true, ok: false };
    const plan = confirm(current);
    return { clicked: true, ok: !!plan, plan };
  }
  async function restart(chId, stillValid = () => true) {
    try {
      const prepared = await prepare(chId, stillValid);
      return !!prepared && commit(prepared, () => stillValid(), () => true).ok === true;
    } catch {
      return false;
    }
  }
  root.PCG_MAP_ACTIONS = { restart, prepare, commit, hasModal, isBlocked };
})(typeof window !== 'undefined' ? window : globalThis);
