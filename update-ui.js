// 日志、提醒、版本详情共用面板内窗口；自动通知让位于正在操作的其他HUD层。
(function (root) {
  'use strict';
  let acceptedForVersion=false;
  const riskAccepted=()=>!root.chrome?.runtime?.getManifest||acceptedForVersion;
  function bind(host,{openPanel}={}) {
    const runtime = root.chrome?.runtime, storage = root.chrome?.storage;
    if (!runtime?.sendMessage || !runtime.getManifest || !host.querySelector) return;
    const get = id => host.querySelector('#pc-' + id);
    const panel = get('panel'), dialog = get('release'), open = get('update-open');
    if (!panel || !dialog || !open) return;
    const version = runtime.getManifest().version;
    const directoryUpdate = typeof root.showDirectoryPicker === 'function';
    const installed = 'pcg.notes.installed.' + version, riskKey = 'pcg.risk.accepted.' + version;
    acceptedForVersion=false;
    const releases = 'https://github.com/NaviS1mple0126/pokecatch-rocket-radar/releases';
    const send = (type, extra) => runtime.sendMessage({ type, ...extra });
    const check = get('update-check'), install = get('release-go'), link = get('update-download');
    const next = get('update-next'), status = get('update-status'), ack=get('risk-ack'), riskError=get('risk-error');
    const snooze = () => 'pcg.notes.remind.' + state.version;
    const guide = get('offline-guide'), settings = get('road-settings'), running = get('padding-options');
    const background = [get('header'), host.querySelector('.pc-nav'), get('body')].filter(Boolean);
    const layerOpen = () => guide?.hidden === false || settings?.open === true && !settings.hidden ||
      running?.open === true && !running.hidden;
    let state = {}, notes = '', mode = '', checking = false, pending = false, retry = false, focus;
    let priorInert = [], riskLoaded=false, riskSaving=false, riskPrompted=false;
    let feedback = '', feedbackTimer = 0;
    const clean = text => String(text || '暂无更新说明').replace(/^火箭队(?: · 闪光雷达)? [\d.]+\s*/, '').trim();
    function draw() {
      const available = state.available, details = mode === 'details', notice = mode === 'notice', risk=mode==='risk';
      const badge = available||riskLoaded&&!acceptedForVersion ? 'true' : 'false';
      open.dataset.upgrade = get('launcher').dataset.upgrade = badge;
      open.title = riskLoaded&&!acceptedForVersion?'请先确认版本使用风险':available ? '发现新版 ' + state.version : '插件更新';
      open.setAttribute('aria-label', open.title);
      get('update-current').textContent = 'v' + version;
      get('update-latest').textContent = state.version ? 'v' + state.version : '待检查';
      status.textContent = checking ? '正在检查更新…' : feedback || state.message || (available ? '发现新版 ' + state.version
        : state.version === version ? '当前已是最新正式版' : state.version ? '本地版本高于正式版' : '正在读取版本…');
      const time = state.verifiedAt ? new Date(state.verifiedAt).toLocaleTimeString('zh-CN', { hour12: false }) : '';
      get('update-time').textContent = (time ? '上次成功检查 ' + time + ' · ' : '') + '每 5 分钟自动检查';
      check.disabled = checking;
      check.textContent = checking ? '检查中…' : feedback ? '已检查 ✓' : '检查更新';
      install.disabled = checking || !available || !state.bundle || !!state.message;
      const action = directoryUpdate ? '一键安装' : '下载更新';
      install.textContent = available && state.bundle ? action + ' v' + state.version : action;
      get('update-tip').hidden = install.disabled;
      get('update-tip').textContent = directoryUpdate
        ? '请先结束离线预测。首次需选择插件目录，授权有效时直接安装。成功后会自动重载扩展并刷新本页。'
        : '请先结束离线预测。打开更新页下载校验后的 ZIP，再到浏览器扩展管理中手动导入，确认版本后刷新游戏。';
      link.href = state.version ? releases + '/tag/v' + state.version : releases + '/latest';
      if (!mode) return;
      get('release-title').textContent = risk?'使用风险提示 · v'+version:details ? '插件更新' : notice ? '插件有新版本' : '更新日志 · v' + version;
      dialog.dataset.mode=mode;get('risk-box').hidden=!risk;get('release-close').hidden=risk;get('update-free-notice').hidden=risk;
      get('update-reminder').textContent = '当前 v' + version + '，可更新至 v' + state.version + '。稍后提醒将延后 30 分钟。';
      get('update-reminder').hidden = !notice;
      get('update-info').hidden = !details;
      const controls = get('update-controls'); if (controls) controls.hidden = !details;
      get('update-notes').hidden = notice||risk;
      get('notes-heading').textContent = details && available ? '新版更新内容' : '本版更新内容';
      get('release-text').textContent = clean(details && available ? state.notes : notes);
      get('update-log').hidden = link.hidden = !details;
      get('update-later').hidden = !notice;
      next.textContent = risk?'确认并继续':notice ? '查看更新' : details ? '关闭' : '知道了';
      next.disabled=risk&&(!ack.checked||riskSaving);ack.disabled=riskSaving;
    }
    function show(type) {
      if (layerOpen()||type!=='risk'&&!acceptedForVersion||type==='risk'&&acceptedForVersion) return false;
      if (!mode) {
        focus = document.activeElement;
        priorInert = background.map(element => !!element.inert);
        background.forEach(element => { element.inert = true; });
      }
      if(type==='risk'&&mode!=='risk'){ack.checked=false;riskError.hidden=true;}
      mode = type;
      dialog.hidden = false;
      open.setAttribute('aria-expanded', 'true');
      draw();
      const card = host.querySelector('.pc-update-card'), scroll = host.querySelector('.pc-update-scroll');
      if (card) card.scrollTop = 0;
      if (scroll) scroll.scrollTop = 0;
      (type==='risk'?ack:type === 'details' ? check.disabled ? get('release-close') : check : next).focus?.({ preventScroll: true });
      return true;
    }
    function dismiss(force=false) {
      if (!mode||mode==='risk'&&force!==true) return;
      const follow = mode === 'log';
      mode = '';
      dialog.hidden = true;
      open.setAttribute('aria-expanded', 'false');
      background.forEach((element, i) => { element.inert = priorInert[i]; });
      priorInert = [];
      if (!panel.hidden) (focus || open).focus?.({ preventScroll: true });
      if (follow) notify();
    }
    async function notify() {
      if(!riskLoaded)return;
      if(!acceptedForVersion){
        if(document.hidden||layerOpen())return;
        if(panel.hidden&&!riskPrompted&&typeof openPanel==='function'){riskPrompted=true;openPanel();}
        if(!panel.hidden){
          if(mode!=='risk')show('risk');
          else if(!dialog.contains?.(document.activeElement))ack.focus?.({preventScroll:true});
        }
        return;
      }
      if(mode==='risk')dismiss(true);
      if (panel.hidden) { dismiss(); return; }
      if (document.hidden || mode || layerOpen()) return;
      if (pending) { retry = true; return; }
      pending = true;
      try {
        const seen = await storage.local.get(installed);
        if (!notes) notes = await send('pcg-update-notes');
        if (!acceptedForVersion||mode || panel.hidden || document.hidden || layerOpen()) return;
        if (!seen[installed] && notes) {
          if (show('log')) await storage.local.set({ [installed]: true });
        } else if (state.available) {
          const key = snooze(), reminder = (await storage.local.get(key))[key];
          if (!acceptedForVersion||mode || panel.hidden || document.hidden || layerOpen() || !state.available || key !== snooze() || reminder > Date.now()) return;
          if (show('notice')) await storage.local.set({ [key]: Date.now() + 1800000 });
        }
      } catch { status.textContent = '读取日志失败，请刷新游戏页'; }
      finally { pending = false; if (retry) { retry = false; notify(); } }
    }
    function render(value) {
      if (!value || value.current && value.current !== version) return;
      state = value;
      if (mode === 'notice' && !state.available) dismiss();
      draw();
      notify();
    }
    function checked(value) {
      root.clearTimeout(feedbackTimer);
      feedback = value?.message ? '' : value?.available ? '检查完成，发现新版 ' + value.version
        : value?.version === version ? '检查完成，当前已是最新正式版'
          : value?.version ? '检查完成，本地版本高于正式版 ' + value.version : '检查完成';
      if (feedback) feedbackTimer = root.setTimeout(() => { feedback = ''; draw(); }, 4000);
    }
    async function request(manual) {
      if (checking) return;
      const started = Date.now();
      checking = true;
      draw();
      try {
        const response = await new Promise((resolve, reject) => {
          const timer = root.setTimeout(() => reject(new Error('timeout')), 22000);
          send(manual ? 'pcg-update-check' : 'pcg-update-state').then(value => {
            root.clearTimeout(timer); resolve(value);
          }, error => { root.clearTimeout(timer); reject(error); });
        });
        if (manual && Date.now() - started < 450) {
          await new Promise(resolve => root.setTimeout(resolve, 450 - (Date.now() - started)));
        }
        render(response);
        if (manual) checked(response);
      } catch {
        feedback = '';
        state.message = '更新检查超时，请检查网络后重试';
      }
      finally { checking = false; draw(); }
    }
    open.onclick = () => {
      // 手动点更新入口是明确切换HUD层；仅关闭详情，不改变追踪/垫步/离线状态。
      if (guide?.hidden === false) get('offline-guide-close')?.click?.();
      if (settings?.open) settings.open = false;
      if (running?.open) running.open = false;
      if(acceptedForVersion)show('details');else notify();
    };
    get('release-close').onclick = dismiss;
    dialog.onclick = event => { if (event.target === dialog) dismiss(); };
    document.addEventListener('keydown', event => {
      if (!mode || dialog.hidden) return;
      if (event.key === 'Escape') { event.preventDefault?.(); event.stopImmediatePropagation?.(); dismiss(); }
      if (event.key === 'Tab' && dialog.querySelectorAll) {
        const items = [...dialog.querySelectorAll('button, a[href], input[type=checkbox]')].filter(el =>
          !el.disabled && !el.closest('[hidden]') && el.getClientRects().length);
        const first = items[0], last = items.at(-1), active = document.activeElement;
        if (first && (event.shiftKey ? active === first || !dialog.contains(active) : active === last || !dialog.contains(active))) {
          event.preventDefault?.(); (event.shiftKey ? last : first).focus?.();
        }
      }
    }, true);
    get('update-later').onclick = () => {
      storage.local.set({ [snooze()]: Date.now() + 1800000 }).catch(() => {});
      dismiss();
    };
    ack.onchange=()=>draw();
    next.onclick = async event => {
      if(mode!=='risk')return mode==='notice'?show('details'):dismiss();
      if(event?.isTrusted!==true||!ack.checked||riskSaving||acceptedForVersion)return;
      riskSaving=true;riskError.hidden=true;draw();
      try{
        await storage.local.set({[riskKey]:true});
        if((await storage.local.get(riskKey))?.[riskKey]!==true)throw Error('risk acknowledgment not stored');
        acceptedForVersion=true;dismiss(true);notify();
      }catch{riskError.hidden=false;}
      finally{riskSaving=false;draw();}
    };
    get('update-log').onclick = async () => {
      if (!notes) notes = await send('pcg-update-notes').catch(() => '');
      if (mode === 'details') show('log');
    };
    check.onclick = () => request(true);
    install.onclick = async event => {
      if (!event.isTrusted || install.disabled || mode !== 'details') return;
      install.disabled = true;
      const ok = await send('pcg-update-install', { version: state.version }).catch(() => false);
      draw();
      status.textContent = ok ? (directoryUpdate ? '已打开安装页，请查看更新进度' : '已打开更新页，请下载 ZIP 并按步骤导入')
        : '请重新检查版本或从发布页下载';
    };
    const observer = new MutationObserver(notify);
    observer.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
    // 不新开轮询：其它层关闭或显隐变化后重试，确保延后提示不会丢失。
    if (guide) observer.observe(guide, { attributes: true, attributeFilter: ['hidden'] });
    for (const layer of [settings, running]) {
      if (layer) observer.observe(layer, { attributes: true, attributeFilter: ['open', 'hidden'] });
    }
    document.addEventListener('visibilitychange', notify);
    storage.onChanged.addListener((changes, area) => {
      if(area==='local'&&changes[riskKey]&&!riskSaving){
        riskLoaded=true;acceptedForVersion=changes[riskKey].newValue===true;
        if(acceptedForVersion&&mode==='risk')dismiss(true);
        if(!acceptedForVersion&&mode&&mode!=='risk')dismiss();
        notify();
      }
      if (area === 'local' && changes['pcg.updates.v1']) render(changes['pcg.updates.v1'].newValue);
    });
    // Fail closed for a real installed extension until this version's local acknowledgment is read.
    Promise.resolve().then(()=>storage.local.get(riskKey)).then(value=>{
      if(!riskLoaded)acceptedForVersion=value?.[riskKey]===true;
    }).catch(()=>{}).finally(()=>{riskLoaded=true;draw();notify();});
    request(false);
    return {riskAccepted};
  }
  root.PCG_UPDATE_UI = { bind,riskAccepted };
})(typeof window !== 'undefined' ? window : globalThis);
