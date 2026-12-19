// 面板展开后才呈现日志，记录保存在扩展内，不打断后台游戏。
(function (root) {
  'use strict';
  function bind(host) {
    const runtime = root.chrome?.runtime, storage = root.chrome?.storage;
    if (!runtime?.sendMessage || !runtime.getManifest || !host.querySelector) return;
    const get = id => host.querySelector('#pc-' + id);
    const panel = get('panel'), dialog = get('release'), go = get('release-go');
    if (!panel || !dialog?.showModal) return;
    const check = get('update-check'), status = get('update-status'), link = get('update-download');
    const preview = get('update-preview'), version = runtime.getManifest().version;
    let latest = null, localNotes = '', busy = false;
    const send = type => runtime.sendMessage({ type });
    const key = candidate => 'pcg.notes.' + (candidate ? 'preview.' + candidate.version : 'installed.' + version);

    async function show(candidate, manual = false) {
      if (busy || dialog.open || panel.hidden || document.hidden) return;
      busy = true;
      try {
        const seen = key(candidate);
        if (!manual && (await storage.local.get(seen))[seen]) return;
        if (!candidate && !localNotes) localNotes = await send('pcg-update-notes');
        if (panel.hidden || document.hidden || dialog.open || (candidate && candidate !== latest)) return;
        const notes = candidate ? candidate.notes : localNotes;
        if (!notes && !manual) return;
        get('release-title').textContent = candidate ? '发现新版 · ' + candidate.version : '更新日志 · ' + version;
        get('release-text').textContent = String(notes || '暂无更新说明').replace(/^火箭队 · 闪光雷达 [\d.]+\s*/, '').trim();
        go.hidden = !candidate;
        dialog.showModal();
        get('release-text').scrollTop = 0;
        await storage.local.set({ [seen]: true });
      } catch { status.textContent = '暂时无法读取日志，请刷新游戏页'; }
      finally { busy = false; }
    }
    async function notify() {
      await show(null);
      if (latest && !dialog.open) await show(latest);
    }
    get('release-close').onclick = () => dialog.close();
    go.onclick = async e => {
      if (!e.isTrusted) return;
      dialog.close();
      if (!await send('pcg-update-install').catch(() => false)) status.textContent = '请从发布页手动下载';
    };
    get('update-log').onclick = () => show(null, true);
    preview.onclick = () => { if (latest) show(latest, true); };
    new MutationObserver(notify).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('visibilitychange', notify);
    function render(state) {
      latest = state?.status === 'ready' && state.available ? state : null;
      preview.hidden = link.hidden = !latest;
      get('update-summary').textContent = latest ? '版本与更新 · 新版 ' + latest.version : '版本与更新';
      if (latest) {
        status.textContent = '发现新版 ' + latest.version + '，当前版本 ' + version;
        link.href = 'https://github.com/NaviS1mple0126/pokecatch-rocket-radar/releases/tag/v' + latest.version;
        notify();
      } else if (state?.status === 'ready') {
        status.textContent = state.version === version ? '已是最新正式版' : '本地版本高于正式版 ' + state.version;
      } else status.textContent = state?.message || '每 6 小时检查一次新版';
    }
    async function request(type) {
      check.disabled = true;
      try { render(await send(type)); }
      catch { status.textContent = '检查暂不可用，请重新加载扩展'; }
      finally { check.disabled = false; }
    }
    check.onclick = () => request('pcg-update-check');
    storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes['pcg.updates.v1']) render(changes['pcg.updates.v1'].newValue);
    });
    request('pcg-update-state');
  }
  root.PCG_UPDATE_UI = { bind };
})(typeof window !== 'undefined' ? window : globalThis);
