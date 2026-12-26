// 仅在当前账号的游戏刷新后，操作游戏原生标题页。不代登录、不选档、不处理弹窗。
(function (root) {
  'use strict';
  const PREF = 'pcg.titleContinue.v1.', JOB = 'pcg.offlineAutoJob.v2', QUEUE = 'pcg.legendSweepQueue.v1';
  const selector = '.title-fx > .ti-main > .ti-menu > button.ti-go';
  const labels = new Set(['继续','繼續','继续游戏','繼續遊戲','Continuer','Continue']);
  const visible = node => !!node?.getClientRects?.().length;
  const noteText = '仅点标题页的「继续」。离线神兽操作时不点。';
  function bind($, offlineHeld) {
    const box = $('pc-title-continue'), note = $('pc-title-continue-note'), doc = root.document;
    const storage = root.chrome?.storage?.local, rt = root.chrome?.runtime;
    if (!box || !storage?.get || !rt?.sendMessage || !doc.querySelectorAll || root.top !== root) return;
    const details = box.closest('details');
    const account = (fresh=false) => {
      const s = root.PCG_SAVE.read(fresh), t = s?.trainer;
      if (!t?.id || !t.since) return '';
      return PREF + JSON.stringify([root.location.origin,t.id,t.since,s.link?.from??null,s.link?.to??null,s.link?.side??null]);
    };
    let key = '', writes = false, renderId = 0;
    async function refresh() {
      if (writes) return;
      const id = ++renderId, k = account();
      key = ''; box.checked = false; box.disabled = true;
      try {
        if (k) {
          const prefs = await storage.get(k);
          if (id !== renderId || k !== account()) return;
          key = k; box.checked = prefs[k] === true; box.disabled = false;
        }
        note.textContent = k ? noteText : '等当前存档加载后再设置。';
      } catch { note.textContent = '设置读取失败，请重新打开通用设置。'; }
    }
    details.ontoggle = () => { if (details.open) refresh(); };
    box.onchange = async () => {
      const k = key, enabled = box.checked === true;
      if (!k || k !== account() || writes) { await refresh(); return; }
      writes = true; box.disabled = true;
      let failed = false;
      try { await storage.set({[k]:enabled}); } catch { failed = true; }
      writes = false; await refresh(); if (failed) note.textContent = '未能保存，请重试。';
    };
    let ended = false, pending = false, lastButton = null;
    const endedPage = () => { ended = true; };
    root.addEventListener('pagehide', endedPage, {once:true});
    const nav = root.performance?.getEntriesByType?.('navigation')?.[0];
    if (nav?.type !== 'reload' || root.name?.startsWith('pcg_offline_rocket_')) return;
    const permitted = () => root.PCG_UPDATE_UI?.riskAccepted?.() === true && !offlineHeld() &&
      !root.PCG_OFFLINE_AUTO_V2_API?.busy && !root.PCG_LEGEND_SWEEP_API?.sweeping;
    function button() {
      if (!doc.body?.classList.contains('titled') || !permitted()) return null;
      if ([...doc.querySelectorAll('#modal-root.open,.cl-modal,.cu-veil,.sleep-fx,#pc-release-dialog,[role="dialog"],[aria-modal="true"]')].some(visible)) return null;
      const buttons = doc.querySelectorAll(selector), b = buttons[0];
      if (buttons.length !== 1 || !visible(b) || b.disabled || !labels.has(b.textContent.trim())) return null;
      const r = b.getBoundingClientRect(), hit = doc.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      return hit && b.contains(hit) ? b : null;
    }
    let timer, sawTitle = false;
    function stop() { ended = true; root.clearInterval(timer); }
    async function tick() {
      if (ended) { root.clearInterval(timer); return; }
      if (pending) return;
      if (doc.body?.classList.contains('titled')) sawTitle = true;
      else if (sawTitle) { stop(); return; }
      const b = button();
      if (!b) { lastButton = null; return; }
      // 稳定两个采样；避免在标题刚插入、动画或原生事件绑定尚未完成时点击。
      if (lastButton !== b) { lastButton = b; return; }
      pending = true;
      try {
        const k = account();
        if (!k) return; // 存档仍在加载：等待，不借用上次账号设置。
        const v = await storage.get([k,JOB,QUEUE]);
        if (v[k] !== true) return;
        if (v[JOB] || (v[QUEUE] && (!['completed','stopped'].includes(v[QUEUE].phase) || v[QUEUE].bans?.length))) { stop(); return; }
        if (await rt.sendMessage({type:'pcg-title-continue-idle'}) !== true) { stop(); return; }
        const locks = await root.navigator.locks.query();
        if ([...locks.held,...locks.pending].some(l=>['pcg.offline.catch','pcg.legend.sweep'].includes(l.name))) { stop(); return; }
        const latest = await storage.get([k,JOB,QUEUE]);
        if (JSON.stringify(latest) !== JSON.stringify(v) || ended || account(true) !== k || button() !== b) return;
        stop(); b.click();
      } catch { /* 无法确认检测状态：不操作。 */ }
      finally { pending = false; }
    }
    timer = root.setInterval(tick, 1500);
    // 普通刷新只处理这一轮标题页。原生场景已启动、手动操作或超时则交还玩家。
    const userAction = e => { if (e.isTrusted && e.target?.closest?.('.title-fx')) stop(); };
    doc.addEventListener('pointerdown', userAction, true);
    doc.addEventListener('keydown', userAction, true);
    root.setTimeout(stop, 120000);
  }
  root.PCG_TITLE_CONTINUE = { bind };
})(typeof window !== 'undefined' ? window : globalThis);
