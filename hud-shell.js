// 面板布局与侧边入口分别记忆；收起面板不停止已授权的追踪和续吃。
(function (root) {
  'use strict';
  const STORAGE_KEY = 'pcg.dock.v1';
  const PANEL_KEY = 'pcg.panelLayout.v1';
  const LOCK_KEY = 'pcg.panelLock.v1';
  // 设置/运行详情共享面板内的固定位置；只控制界面展开，不干预垫步或追踪状态。
  function bindRoadPanels(doc, panel) {
    const settings = doc.getElementById('pc-road-settings'), run = doc.getElementById('pc-padding-options');
    if (!settings?.querySelector || !run?.querySelector) return { closeAll() {}, escape() { return false; }, measure() {}, containFocus() {} };
    const help = settings.querySelector('.pc-help'), journal = settings.querySelector('#pc-road-journal');
    const metrics = doc.getElementById('pc-status')?.closest?.('.pc-metrics-details'), nearest = doc.getElementById('pc-nearest-diagnostic');
    metrics?.querySelector?.('summary')?.addEventListener?.('click',e=>{if(metrics.open&&nearest?.open&&!e.target?.closest?.('button,#pc-status'))nearest.open=false;});
    const runBody = run.querySelector('.pc-run-info');
    const summary = el => el.querySelector('summary');
    function closeOne(el, restoreFocus = false) {
      if (!el.open) return;
      if (el === settings) { help.open = false; journal.open = false; }
      if (el === run) { const diagnostic = run.querySelector('.pc-run-diagnostic'); if (diagnostic) diagnostic.open = false; }
      el.open = false;
      if (restoreFocus && !panel.hidden && !el.hidden && !summary(el)?.closest?.('[hidden]')) summary(el)?.focus?.({ preventScroll: true });
    }
    function closeAll() { if(doc.getElementById('pc-road-settings-page')&&!doc.getElementById('pc-road-settings-page').hidden){if(!settings.querySelector('#pc-road-settings-menu')){help.open=false;journal.open=false;}}else closeOne(settings); closeOne(run); }
    // 常规桌面自然高度足够；长诊断或矮屏放回正文滚动。保留缓冲，避免临界高度反复切换。
    function measure() {
      if (!run.open || run.hidden || panel.hidden || !runBody || !panel.clientHeight) return;
      const inline = panel.dataset.runInline === 'true', room = panel.clientHeight - 134;
      const next = runBody.offsetHeight > room - (inline ? 24 : 2);
      if (next !== inline) panel.dataset.runInline = String(next);
    }
    settings.addEventListener('toggle', () => {
      if (settings.open) {
        closeOne(run);
        if (doc.activeElement === summary(settings)) doc.getElementById('pc-road-settings-close')?.focus?.({ preventScroll: true });
      } else { help.open = false; journal.open = false; }
    });
    run.addEventListener('toggle', () => {
      if (run.open && !run.hidden) {
        closeOne(settings); measure();
        if (doc.activeElement === summary(run)) doc.getElementById('pc-road-run-close')?.focus?.({ preventScroll: true });
        // Inline fallback: make the two speed actions reachable without first scrolling through copy.
        root.requestAnimationFrame?.(() => {
          if (!run.open || run.hidden || panel.hidden) return;
          const tools = doc.getElementById('pc-speed-tools'), body = doc.getElementById('pc-body');
          if (!tools || tools.hidden || !body || root.getComputedStyle?.(runBody).position !== 'static') return;
          const b = body.getBoundingClientRect(), t = tools.getBoundingClientRect();
          if (b.height > 0 && t.height > 0) {
            const delta = t.bottom > b.bottom ? t.bottom - b.bottom + 8 : t.top < b.top ? t.top - b.top - 8 : 0;
            if (delta) body.scrollTop += delta * body.clientHeight / b.height;
          }
        });
      } else {
        const diagnostic = run.querySelector('.pc-run-diagnostic');
        if (diagnostic) diagnostic.open = false;
        panel.dataset.runInline = 'false';
      }
    });
    // 立即互斥，不等待原生 details 的异步 toggle；保留原生键盘启用和 journal 的 toggle。
    for (const [el, other] of [[settings, run], [run, settings], [help, journal], [journal, help]]) {
      summary(el).addEventListener('click', () => { if (!el.open) closeOne(other); });
    }
    for (const el of [help, journal]) {
      el.addEventListener('toggle', () => { if (el.open) closeOne(el === help ? journal : help); });
    }
    for (const [id, el] of [['pc-road-settings-close', settings], ['pc-road-run-close', run]]) {
      const button = doc.getElementById(id);
      if (button) button.onclick = () => closeOne(el, true);
      // 仅关闭点在背景遮罩，正文内部点击不触发。
      el.addEventListener('click', e => { if (e.target === el && el.open) closeOne(el, true); });
    }
    if (root.ResizeObserver && runBody) new root.ResizeObserver(measure).observe(runBody);
    function escape() {
      if (settings.open) {
        if(settings.querySelector('#pc-road-settings-menu'))return false;
        const sub = [help, journal].find(el => el.open);
        if (!sub&&doc.getElementById('pc-road-settings-page')&&!doc.getElementById('pc-road-settings-page').hidden) return false;
        if (sub) closeOne(sub, true); else closeOne(settings, true);
        return true;
      }
      if (run.open && !run.hidden) {
        const diagnostic = run.querySelector('.pc-run-diagnostic');
        if (diagnostic?.open) closeOne(diagnostic, true); else closeOne(run, true);
        return true;
      }
      return false;
    }
    function containFocus(event) {
      if (event.key !== 'Tab' || doc.getElementById('pc-road-settings-page')) return;
      const el = settings.open ? settings : run.open && !run.hidden ? run : null;
      if (!el || !el.contains(doc.activeElement)) return;
      const card = el.querySelector(el === settings ? '.pc-settings-body' : '.pc-run-info');
      const items = [...card.querySelectorAll('button, input, select, summary')].filter(node =>
        !node.disabled && node.getClientRects().length && !node.closest('[hidden]'));
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1], active = doc.activeElement;
      if (event.shiftKey ? active === first || !card.contains(active) : active === last || !card.contains(active)) {
        event.preventDefault?.(); (event.shiftKey ? last : first).focus?.();
      }
    }
    return { closeAll, escape, measure, containFocus };
  }
  // 四个内容页共用一个正文滚动容器，切页只改变可见性，不触碰追踪或用果授权。
  function bindRoadViews(doc, panel, changed) {
    const ids={home:'pc-road-home',browser:'pc-road-browser',settings:'pc-road-settings-page',detail:'pc-road-detail'};
    const pages=Object.fromEntries(Object.entries(ids).map(([key,id])=>[key,doc.getElementById(id)]));
    const body=doc.getElementById('pc-body'),road=doc.getElementById('pc-road-panel');
    if(!pages.home||!body)return null;
    let current='home', back='home', focusBack=null,listScroll=0,onMode=null,onFindReturn=null;const list=doc.getElementById('pc-list'),scroll={home:0,browser:0,settings:0,detail:0};
    const get=id=>doc.getElementById(id), groupNames={dex:'自动补图鉴',route:'赶路方式',fruit:'自动用果',interrupt:'中断处理',display:'候选显示',journal:'追踪记录与排查',help:'使用说明'};
    const menu=get('pc-road-settings-menu'), modern=!!menu?.querySelector;let group='',menuScroll=0;
    const actions=get('pc-road-task-actions'),pause=get('pc-road-task-pause');
    // 首页和设置复用同一组控件，避免重复绑定或切页时覆盖偏好。
    function placePadding(){
      const controls=get('pc-route-controls'),home=get('pc-home-padding');
      if(!controls||!home?.appendChild)return;
      if(current!=='settings')home.appendChild(controls);
      else get('pc-road-pref-route-page').insertBefore(controls,get('pc-road-pref-route-explain').parentElement);
    }
    let switching=false, savedTaskScroll=0, taskKey='';
    function syncTask(){
      const has=!!actions&&!actions.hidden, key=actions?.dataset?.taskKey||'';
      if(!has||key!==taskKey){switching=false;savedTaskScroll=0;}taskKey=key;
      const homeMode=current==='home', search=has&&switching;
      road.dataset.task=has?'active':'idle';road.dataset.finding=String(search);
      if(homeMode&&has)pages.home.hidden=!search;
      else if(homeMode)pages.home.hidden=false;else if(current==='detail'&&has&&!search)pages.home.hidden=true;
      const banner=get('pc-road-replace-banner');if(banner)banner.hidden=!search||!['home','browser'].includes(current);
      const label=get('pc-road-replace-label'),name=actions?.dataset?.targetName;
      if(label){const v=name?(actions?.dataset?.running==='true'?'仍在追踪 ':'仍保留目标 ')+name:'仍保留原追踪任务';if(label.textContent!==v)label.textContent=v;}
      const change=get('pc-road-task-change'),reason=get('pc-road-switch-reason');
      if(reason){reason.hidden=!has||!change?.disabled||current==='settings';const v=reason.hidden?'':change.title||'本轮操作待核对，暂不能换目标';if(reason.textContent!==v)reason.textContent=v;}
      const note=get('pc-road-auto-intent-note'),sel=id=>get(id)?.selectedOptions?.[0]?.textContent;
      if(note&&!has){const s=sel('pc-road-scope'),t=sel('pc-road-auto-tier'),n=get('pc-road-auto-name')?.value;
        const v=s?[s,t,n,get('pc-track-berry')?.getAttribute?.('aria-pressed')==='true'?'按已授权范围用果':'不自动用果'].filter(Boolean).join(' · '):'正在核实当前追踪偏好。';if(note.textContent!==v)note.textContent=v;}
    }
    function beginFind(focus=true){
      if(current!=='home')show('home',false);
      if(!switching)savedTaskScroll=body.scrollTop||0;
      switching=true;syncTask();body.scrollTop=0;
      if(focus){const el=get('pc-road-search');el?.focus?.({preventScroll:true});el?.select?.();}
    }
    function finishFind(){const saved=savedTaskScroll;switching=false;if(current!=='home')show('home',false);syncTask();onFindReturn?.();body.scrollTop=saved;get('pc-road-task-change')?.focus?.({preventScroll:true});}
    const switcher=get('pc-road-group-switch'),done=get('pc-road-settings-done');
    if(switcher){
      switcher.innerHTML=Object.entries(groupNames).map(([key,name])=>'<option value="'+key+'">'+name+'</option>').join('');
      switcher.onchange=()=>settingsGroup(switcher.value,false);
    }
    // 两种查找模式只切换结果页。当前目标和控制区是唯一共享节点。
    const tabBar=get('pc-road-view-tabs'), controls=get('pc-road-controls'), autoSection=get('pc-road-auto-section');
    const disclosures=[get('pc-status')?.closest?.('.pc-metrics-details'),get('pc-nearest-diagnostic'),get('pc-road-near-plans')],disclosureState={home:disclosures.map(el=>!!el?.open),browser:[false,false,false],detail:[false,false,false]};
    function saveDisclosures(view){if(disclosureState[view])disclosureState[view]=disclosures.map(el=>!!el?.open);}
    function restoreDisclosures(view){if(disclosureState[view])disclosures.forEach((el,i)=>{if(el&&el.open!==disclosureState[view][i])el.open=disclosureState[view][i];});}
    function syncTabs(mode){
      if(tabBar)tabBar.hidden=mode==='settings';
      if(controls)controls.hidden=mode==='settings';
      if(autoSection)autoSection.hidden=mode==='settings';
      const browse=mode==='browser';
      get('pc-road-browse-all')?.setAttribute?.('aria-selected',String(browse));
      get('pc-road-browser-back')?.setAttribute?.('aria-selected',String(!browse));
      if(get('pc-road-settings-open'))get('pc-road-settings-open').hidden=browse;
      if(get('pc-road-browser-settings'))get('pc-road-browser-settings').hidden=!browse;
    }
    function settingsGroup(next='',focus=true){
      if(!modern||next&&!groupNames[next])return false;
      if(next&&!group)menuScroll=body.scrollTop||0;
      const previous=group;group=next;menu.hidden=!!next;
      if(switcher){switcher.hidden=!next;switcher.value=next;}
      if(done)done.hidden=!next;
      for(const key of Object.keys(groupNames)){const page=get('pc-road-pref-'+key+'-page');if(page)page.hidden=key!==next;}
      const title=get('pc-road-settings-title');if(title)title.textContent=next?groupNames[next]:'路闪设置';
      const journal=get('pc-road-journal'),help=pages.settings.querySelector('.pc-help');if(journal)journal.open=next==='journal';if(help)help.open=next==='help';
      body.scrollTop=next?0:menuScroll;
      if(focus)get(next?'pc-road-settings-close':previous?'pc-road-pref-'+previous:'pc-road-settings-close')?.focus?.({preventScroll:true});
      refreshSettings();return true;
    }
    function refreshSettings(){
      syncTask();if(!modern)return;
      const text=(id,value)=>{const el=get(id);if(el&&el.textContent!==value)el.textContent=value;};
      if(current!=='settings'){
        const track=get('pc-track');
        const preview=get('pc-road-target-results')?.hidden===false;
        const state=track?.querySelector?.('.pc-track-state')?.textContent;
        const paused=state==='已暂停'||actions?.dataset?.running==='false';
        const name=track?.querySelector?.('.pc-track-heading strong')?.textContent;
        text('pc-road-settings-target',name||'自动补图鉴');
        text('pc-road-settings-state',[track?.querySelector?.('.pc-mission-count')?.textContent?.trim(),paused?'已暂停':state||'运行中'].filter(Boolean).join(' · '));
        const same=preview&&get('pc-road-target-results')?.querySelector?.('.pc-quick-plan[aria-pressed="true"]');
        text('pc-road-current-label',!actions?.hidden&&!actions?.dataset?.targetName?'自动补图鉴':switching&&preview&&!same?'原任务 · 确认后才更换':'当前目标');
        if(actions?.dataset&&actions.dataset.paused!==String(paused))actions.dataset.paused=String(paused);
        return;
      }

      const selected=id=>get(id)?.selectedOptions?.[0]?.textContent?.trim()||'待同步';
      const checked=id=>!!get(id)?.checked;const on=get('pc-track-berry')?.getAttribute('aria-pressed')==='true';
      text('pc-road-pref-dex-value',selected('pc-road-scope')+' · '+selected('pc-road-sort')+(get('pc-road-auto-name')?.value||get('pc-road-auto-tier')?.value&&get('pc-road-auto-tier')?.value!=='all'?' · 有范围限制':''));
      text('pc-road-pref-scope-explain',({bonus:'补加成图鉴，含可进化补齐的已登记精灵。',missing:'含未登记特殊形态及可补进化图鉴。',all:'包括已登记精灵，可重复追踪。'})[get('pc-road-scope')?.value]||'等待偏好同步。');
      text('pc-road-pref-sort-explain',({dex:'优先按图鉴和属性加成收益。',near:'优先较近可执行的闪点。',rarity:'同等收益中优先高稀有度。'})[get('pc-road-sort')?.value]||'等待偏好同步。');
      const mode=get('pc-padding-mode')?.value;
      text('pc-road-pref-route-explain',({off:'关闭：留在当前路线。',speed:'速度优先：按历史测速或实际路线选择较快地图。',giant:'巨人优先：优先巨人洞窟。',custom:'指定地图：按所选已解锁地图赶路。'})[mode]||'等待偏好同步。');
      text('pc-road-pref-route-value',selected('pc-padding-mode')+(mode&&mode!=='off'?' · '+selected('pc-padding-cutoff')+(mode==='custom'?' · '+selected('pc-padding-chapter'):''):''));
      text('pc-road-pref-fruit-value',on?'已开启'+(checked('pc-target-capture')?' · 捕获果':'')+(checked('pc-target-shiny')?' · 星桃果':''):'关闭 · 仍可单次授权');
      text('pc-road-pref-interrupt-value',checked('pc-auto-reselect')?'开启 · '+(get('pc-reselect-seconds')?.value||'30')+' 秒':'关闭');
      const delay=get('pc-road-reselect-delay');if(delay)delay.hidden=!checked('pc-auto-reselect');
      text('pc-road-pref-display-value',(checked('pc-show-all')?'含不可捕获':'仅可捕获')+' · '+(checked('pc-show-details')?'详细':'简洁'));
      const fixed=get('pc-road-settings-fixed-note');if(fixed)fixed.hidden=actions?.dataset?.mode!=='fixed';
      const t=get('pc-track'),name=t?.querySelector('.pc-track-heading strong')?.textContent||'自动补图鉴',state=t?.querySelector('.pc-track-state')?.textContent;
      text('pc-road-settings-target',name);text('pc-road-settings-state',actions?.dataset?.running==='true'?(state||'寻找目标'):'已暂停 · 目标保留');
      if(pause&&actions?.dataset?.running==='true'){pause.textContent='紧急暂停';pause.setAttribute?.('aria-label','紧急暂停：保留目标并停止自动追踪');}
    }
    if(modern){const summary=get('pc-road-task-summary');if(summary)summary.hidden=false;
      for(const key of Object.keys(groupNames)){const el=get('pc-road-pref-'+key);if(el)el.onclick=()=>settingsGroup(key);}
      pages.settings.addEventListener('change',refreshSettings);pages.settings.addEventListener('click',()=>root.queueMicrotask?.(refreshSettings));
    }
    function show(next,focus=true,source=null) {
      if(!pages[next]||next===current)return false;
      saveDisclosures(current);if(current==='settings'){if(modern&&group)settingsGroup('',false);if(pause){pause.removeAttribute?.('aria-label');pause.textContent=actions?.dataset?.running==='true'?'暂停追踪':'继续追踪';}}
      scroll[current]=body.scrollTop||0;if(current==='browser'&&list)listScroll=list.scrollTop||0;if(current==='detail'){const run=doc.getElementById('pc-padding-options');if(run)run.open=false;panel.dataset.runInline='false';}
      if(next==='settings'||next==='detail'){back=current==='detail'||current==='settings'?back:current;if(back!=='home'&&back!=='browser')back='home';focusBack=source||doc.activeElement;}
      current=next;road.dataset.view=next;const mode=next==='detail'?back:next;syncTabs(mode);placePadding();restoreDisclosures(next);
      for(const [key,el] of Object.entries(pages))el.hidden=key!==next&&!(next==='detail'&&key===back);
      syncTask();const toggle=get('pc-road-task-detail');
      if(toggle){
        toggle.setAttribute?.('aria-expanded',String(next==='detail'));
        toggle.textContent=next==='detail'?'收起详情 ▴':'速度与详情 ▾';
      }
      const settings=doc.getElementById('pc-road-settings');if(settings)settings.open=next==='settings';
      if(next==='detail'){const run=doc.getElementById('pc-padding-options');if(run&&!run.hidden)run.open=true;}
      if(next==='detail')pages.detail.scrollIntoView?.({block:'nearest'});
      else body.scrollTop=scroll[next];
      if(next==='settings'&&modern){menuScroll=scroll[next];settingsGroup('',false);}
      changed?.();
      if(mode==='home'||mode==='browser')onMode?.(mode);
      if(next==='browser'&&list){
        // 设置页内改变面板高度时，候选滚动可能已经交给正文。
        list.scrollTop=listScroll;
        if(listScroll>0&&root.getComputedStyle?.(list)?.overflowY==='visible')body.scrollTop=scroll.browser+listScroll;
      }
      if(focus){const target=next==='browser'?'pc-road-browse-all':next==='settings'?'pc-road-settings-close':next==='detail'?'pc-road-detail-back':'pc-road-search';doc.getElementById(target)?.focus?.({preventScroll:true});}
      return true;
    }
    function returnPage(){const previous=back==='settings'||back==='detail'?'home':back;show(previous,false);focusBack?.focus?.({preventScroll:true});focusBack=null;return true;}
    const bind=(id,fn)=>{const el=doc.getElementById(id);if(el)el.onclick=fn;};
    for(const id of ['pc-road-settings-open','pc-road-browser-settings'])bind(id,()=>show('settings',true,doc.getElementById(id)));
    bind('pc-road-settings-done',returnPage);
    bind('pc-road-wish-open',()=>{if(current!=='settings')show('settings',false,get('pc-road-wish-open'));settingsGroup('dex',false);get('pc-road-wish-search')?.focus?.({preventScroll:true});});
    bind('pc-road-task-detail',()=>current==='detail'?returnPage():show('detail',true,doc.getElementById('pc-road-task-detail')));bind('pc-road-browse-all',()=>show('browser'));
    bind('pc-road-task-change',()=>beginFind());bind('pc-road-replace-back',finishFind);
    bind('pc-road-browser-back',()=>{const returning=current!=='home';if(returning)show('home',false);if(actions&&!actions.hidden){if(returning){switching=true;syncTask();}else beginFind(false);}get('pc-road-browser-back')?.focus?.({preventScroll:true});});bind('pc-road-settings-close',()=>modern&&group?settingsGroup(''):returnPage());bind('pc-road-detail-back',returnPage);
    bind('pc-road-run-close',returnPage);
    const view={show,refreshSettings,beginFind,finishFind,onMode(fn){onMode=fn;},onFindReturn(fn){onFindReturn=fn;},openJournal(source){if(current!=='settings')show('settings',false,source);settingsGroup('journal',false);get('pc-road-settings-done')?.focus?.({preventScroll:true});},get current(){return current;},get mode(){return current==='settings'||current==='detail'?back:current;},escape(){if(current==='settings'&&modern&&group)return settingsGroup('');if(current==='settings'||current==='detail')return returnPage();if(current==='browser')return show('home');if(switching){finishFind();return true;}return false;}};
    placePadding();syncTabs(current);road.dataset.view=current;for(const [key,el] of Object.entries(pages))el.hidden=key!==current;const details=doc.getElementById('pc-road-settings');if(details)details.open=false;
    return view;
  }
  // 依据路闪实际剩余高度切换滚动所有权，不改用户的窗口尺寸。
  function bindCandidateSpace(doc, panel) {
    const body = doc.getElementById('pc-body'), road = doc.getElementById('pc-road-panel'), list = doc.getElementById('pc-list'), card=doc.getElementById('pc-road-current');
    function measure() {
      if(body?.style&&card?.getBoundingClientRect&&!panel.hidden&&!road?.hidden){const height=root.getComputedStyle?.(card)?.position==='sticky'?Math.ceil(card.getBoundingClientRect().height):0;body.style.setProperty('--pc-road-sticky-height',height+'px');}
      if (panel.hidden || road?.hidden || road?.dataset?.view && road.dataset.view!=='browser' || !body?.clientHeight || !list?.getBoundingClientRect) return;
      const usable = body.clientHeight - (list.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop) - 8;
      if (!Number.isFinite(usable)) return;
      const inline = panel.dataset.candidateInline === 'true';
      const next = usable < (inline ? 205 : 195);
      if (next !== inline) {
        const offset = (body.scrollTop || 0) + (list.scrollTop || 0);
        panel.dataset.candidateInline = String(next);
        if (next) body.scrollTop = offset;
        else if (panel.dataset.compact !== 'true') {
          body.scrollTop = 0;
          list.scrollTop = offset;
        }
      }
    }
    if (root.ResizeObserver && body && list && road?.querySelectorAll) {
      const observer = new root.ResizeObserver(measure);
      for (const el of [body, list, ...road.querySelectorAll(':scope > :not(.pc-candidates), .pc-road-view-head, .pc-road-overview, .pc-list-title, .pc-candidate-notices')]) observer.observe(el);
    }
    return measure;
  }
  // 主导航使用同一条点击路径，避免键盘切换时遗漏业务页刷新。
  function bindNavigation(doc) {
    const nav = doc.getElementById('pc-nav');
    if (!nav?.querySelectorAll) return () => {};
    const tabs = Array.from(nav.querySelectorAll('button[role="tab"]'));
    function sync() {
      for (const tab of tabs) tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
    }
    nav.addEventListener?.('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const available = tabs.filter(tab => !tab.disabled && !tab.hidden);
      const index = available.indexOf(event.target);
      if (index < 0) return;
      let next;
      switch (event.key) {
        case 'Home': next = 0; break;
        case 'End': next = available.length - 1; break;
        case 'ArrowUp': if (nav.closest?.('#pc-panel')?.dataset.layout !== 'wide') return;
        case 'ArrowLeft': next = (index + available.length - 1) % available.length; break;
        case 'ArrowDown': if (nav.closest?.('#pc-panel')?.dataset.layout !== 'wide') return;
        case 'ArrowRight': next = (index + 1) % available.length; break;
        default: return;
      }
      event.preventDefault(); event.stopPropagation();
      if (next !== index) available[next].click();
      available[next].focus({ preventScroll: true });
    });
    sync();
    return sync;
  }
  // 仅按需读取兼容状态。复制使用白名单字段，不导出原因原文、存档、帐号和 URL。
  function bindDiagnostics(doc){
    const by=id=>doc.getElementById('pc-compat-'+id),box=by('details');
    if(!box?.addEventListener||!doc.createElement)return;
    const states={idle:'未触发',waiting:'等待游戏接口',cache:'等待本机缓存',busy:'等待核验空位',verified:'已核实',checking:'核验中',pending:'待核验',paused:'已暂停'};
    const names={berryRenew:'原地续果',roadQuiet:'原地进图',ownedRoster:'自有精灵',xpRead:'经验读取',roadRngRead:'路闪随机基础',eggOutcome:'已入槽蛋闪光',nurseryGuest:'培养辅助位',legendDepart:'神兽原生直达',eggRead:'蛋闪预测',nurseryExecute:'自动繁育',egg:'旧版繁育规则',candyUse:'使用糖果',naturePurchase:'性格道具购买',evolution:'旧版完整进化规则',evolutionSimpleRead:'普通进化提示',candy:'糖果',growth:'培养',nature:'性格',padding:'垫步',paddingSpeed:'速度学习',trade:'交换',nursery:'培育屋',berries:'果子',berry:'果子',road:'路闪',offline:'离线',raid:'团战',sweep:'扫荡',ranking:'排行',prediction:'预测'};
    const read=()=>{try{return root.PCG_NATIVE_NAVIGATION?.compatStatus?.()||null;}catch{return null;}};
    let timer=null,attempt=0;
    const stop=()=>{if(timer!==null)root.clearTimeout(timer);timer=null;};
    function paint(){
      stop();
      const snap=read(),rows=Array.isArray(snap?.capabilities)?snap.capabilities.filter(row=>!['tradeExecute','withdraw','timing'].includes(row?.capability)).slice(0,64):[],build=typeof snap?.build==='string'&&/^[a-f0-9]{6,64}$/i.test(snap.build)?snap.build:'待核验';
      by('build').textContent='游戏构建：'+build+(rows.length?'':' · 未取得能力记录，不代表已兼容');by('list').replaceChildren();
      const lines=['游戏构建：'+build];
      const boot=!snap?root.PCG_NATIVE_NAVIGATION?.bootstrapStatus?.():null,stage={'waiting-bridge':'等待火箭队页面桥接就绪','waiting-game':'已连接页面，等待游戏加载','waiting-compat':'已连接游戏，等待兼容模块就绪','waiting-save':'已连接游戏，等待存档就绪'}[boot];if(stage){lines.push(stage);by('build').textContent+=' · '+stage;}
      if(snap?.phase==='mirror-proof'){lines.push('镜像缺少此构建的完整摘要，请直接打开 pokecatch-online.app');by('build').textContent+=' · 当前镜像缺少完整摘要，请打开主站';}
      if(snap?.phase==='cache')lines.push('未读到游戏缓存，自动恢复当前构建源码后复查');
      if(snap?.source==='revalidated'){lines.push('旧缓存不匹配，已在本页重新取得并核实原包');by('build').textContent+=' · 已自动修复缓存读取';}
      if(snap?.phase==='busy')lines.push('其他构建正在核验，等待复查');
      if(snap?.phase==='checking')lines.push('正在核验当前游戏构建');
      if(box.open&&root.setTimeout&&root.clearTimeout&&attempt<18&&
         (stage||!snap||['waiting','checking','cache','busy'].includes(snap?.phase)||rows.some(row=>row?.state==='checking'))){
        attempt++;
        timer=root.setTimeout(paint,!snap||['waiting','cache','busy'].includes(snap.phase)?2500:500);
      }
      for(const row of rows){if(!row||!Object.hasOwn(states,row.state))continue;
        const key=typeof row.capability==='string'&&/^[a-z][a-zA-Z0-9.-]{0,64}$/.test(row.capability)?row.capability:'unknown';
        const li=doc.createElement('li'),label=doc.createElement('strong'),note=doc.createElement('small');
        const when=Number.isSafeInteger(row.verifiedAt)&&row.verifiedAt>0&&row.verifiedAt<=Date.now()+60000?new Date(row.verifiedAt).toLocaleString('zh-CN',{hour12:false}):null;
        const name=Object.hasOwn(names,key)?names[key]:key,modes={read:'仅可读取','open-shop':'需先打开原生塔商店','in-place':'符合条件时可原地执行'};
        const status=states[row.state]+(row.state==='verified'&&Object.hasOwn(modes,row.access)?' · '+modes[row.access]:'');
        label.textContent=name+' · '+status;note.textContent=[row.reason,row.nextStep,when].filter(x=>typeof x==='string'&&x).join(' · ').slice(0,280);
        li.dataset.state=row.state;li.append(label,note);by('list').append(li);
        lines.push(name+'：'+status+(row.state==='verified'&&when?' · '+when:''));
      }
      return lines.join('\n');
    }
    box.addEventListener('toggle',()=>{stop();attempt=0;if(box.open){by('feedback').textContent='';paint();}});
    by('refresh').onclick=async()=>{const btn=by('refresh'),msg=by('feedback');attempt=0;btn.disabled=true;try{const recheck=root.PCG_NATIVE_NAVIGATION?.compatRecheck;if(typeof recheck==='function'){await recheck();msg.textContent='已请求重新核验，以下为当前状态';}else msg.textContent='本版没有主动核验接口，已重新读取诊断状态';paint();}catch{msg.textContent='核验请求失败，未改变任何授权';}finally{btn.disabled=false;}};
    by('copy').onclick=async()=>{const msg=by('feedback');try{await root.navigator.clipboard.writeText(paint());msg.textContent='已复制构建、能力状态与时间';}catch{msg.textContent='复制受限，请手动查看诊断';}};
  }
  function bind(host) {
    const doc = root.document, launcher = doc.getElementById('pc-launcher'), panel = doc.getElementById('pc-panel');
    const close = doc.getElementById('pc-close'), storage = root.chrome?.storage?.local;
    bindDiagnostics(doc);
    const syncNavigation = bindNavigation(doc);
    const roadPanels = bindRoadPanels(doc, panel), measureCandidateSpace = bindCandidateSpace(doc, panel);
    const roadViews = bindRoadViews(doc,panel,measureCandidateSpace); if(roadViews)root.PCG_ROAD_VIEW=roadViews;
    const roadTop = doc.getElementById('pc-road-top'), body = doc.getElementById('pc-body');
    if (roadTop && body) roadTop.onclick = () => { body.scrollTop = 0; };
    const move = doc.getElementById('pc-panel-move'), scale = doc.getElementById('pc-panel-scale');
    const value = doc.getElementById('pc-scale-value');
    const lock = doc.getElementById('pc-panel-lock');
    const guide = doc.getElementById('pc-offline-guide'), guideOpen = doc.getElementById('pc-offline-guide-open');
    const guideClose = doc.getElementById('pc-offline-guide-close'), guideDone = doc.getElementById('pc-offline-guide-done');
    const background = ['pc-header', 'pc-nav', 'pc-tasks', 'pc-body'].map(id => doc.getElementById(id)).filter(Boolean);
    let guideFocus = null, previousInert = [];
    function closeGuide(restoreFocus = true) {
      if (!guide || guide.hidden) return;
      guide.hidden = true;
      guideOpen?.setAttribute('aria-expanded', 'false');
      background.forEach((element, i) => { element.inert = previousInert[i]; });
      if (restoreFocus && !panel.hidden) (guideFocus || guideOpen)?.focus?.({ preventScroll: true });
    }
    if (guideOpen && guide) {
      guideOpen.onclick = () => {
        if (!guide.hidden || panel.hidden) return;
        guideFocus = doc.activeElement || guideOpen;
        previousInert = background.map(element => !!element.inert);
        background.forEach(element => { element.inert = true; });
        guide.hidden = false;
        guideOpen.setAttribute('aria-expanded', 'true');
        const scroll = doc.getElementById('pc-offline-guide-scroll'), card = guide.querySelector?.('.pc-guide-card');
        if (scroll) scroll.scrollTop = 0;
        if (card) card.scrollTop = 0;
        guideClose?.focus?.({ preventScroll: true });
      };
      if (guideClose) guideClose.onclick = () => closeGuide();
      if (guideDone) guideDone.onclick = () => closeGuide();
      guide.onclick = event => { if (event.target === guide) closeGuide(); };
    }
    let position = { edge: 'right', y: 0.38 }, drag = null, suppressClick = false, moved = false;
    let locked = true, lockChanged = false;
    function setLocked(value) {
      locked = value;
      lock?.setAttribute('aria-pressed', String(locked));
      if (lock) lock.title = locked ? '已锁定：点击外部保持展开，点击解锁' : '已解锁：点击外部自动收起，点击锁定';
    }
    if (lock) lock.onclick = () => {
      lockChanged = true;
      setLocked(!locked);
      try { storage?.set?.({ [LOCK_KEY]: locked })?.catch?.(() => {}); } catch {}
    };
    const rect = el => el.getBoundingClientRect?.() || { left: 0, top: 0, width: 56, height: 56 };
    const clamp = (n, min, max) => Math.max(min, Math.min(Math.max(min, max), n));
    // 左下角只改变窗口几何尺寸，不再缩放文字或按钮。null 表示恢复原有自然/默认尺寸。
    let anchor = null, size = null, gesture = null, edited = false;
    function available(v) {
      return { width: Math.max(1, Math.floor(v.width - 24)), height: Math.max(1, Math.floor(v.height - 24)) };
    }
    function boundedSize(width, height, maxWidth, maxHeight) {
      return { width: clamp(Math.round(width), Math.min(320, maxWidth), maxWidth),
        height: clamp(Math.round(height), Math.min(280, maxHeight), maxHeight) };
    }
    function placePanel() {
      if (panel.hidden) return;
      const v = root.PCG_HUD_VIEWPORT.read(), a = rect(host), room = available(v);
      const actual = size && boundedSize(size.width, size.height, room.width, room.height);
      const fit = actual ? actual.height : Math.min(860, room.height);
      const width = actual ? actual.width : Math.min(560, room.width);
      panel.style.setProperty?.('--pc-fit-height', fit + 'px');
      panel.style.width = actual ? actual.width + 'px' : '';
      panel.style.height = actual ? actual.height + 'px' : '';
      panel.style.maxHeight = actual ? actual.height + 'px' : '';
      panel.style.transform = ''; // 清除旧版等比缩放。
      panel.dataset.customSize = String(!!actual);
      panel.dataset.panelNarrow = String(width <= 500);
      panel.dataset.layout=width>=760?'wide':width<480?'narrow':'compact';
      panel.dataset.panelTight = String(width <= 400);
      panel.dataset.compact = String(fit < 700 || width <= 500);
      panel.dataset.roadShort = String(fit < 550);
      panel.dataset.roadPanelsInline = String(fit < 560 || width <= 500);
      roadPanels.measure(); measureCandidateSpace();
      const b = rect(panel);
      const x = anchor ? v.left + anchor.right * v.width - b.width
        : position.edge === 'right' ? a.left - b.width - 12 : a.left + a.width + 12;
      const y = anchor ? v.top + anchor.top * v.height : a.top - 56;
      panel.style.left = clamp(x, v.left + 12, v.right - b.width - 12) + 'px';
      panel.style.top = clamp(y, v.top + 12, v.bottom - b.height - 12) + 'px';
      if (value) value.textContent = Math.round(b.width) + ' × ' + Math.round(b.height) + ' px';
    }
    function savePanel() {
      edited = true;
      try { storage?.set?.({ [PANEL_KEY]: { anchor, width: size?.width ?? null, height: size?.height ?? null } })?.catch?.(() => {}); } catch {}
    }
    function start(control, e) {
      const b = rect(panel);
      return { control, id: e.pointerId, x: e.clientX, y: e.clientY, right: b.left + b.width,
        top: b.top, width: b.width, height: b.height, anchor, size };
    }
    function adjust(g, dx, dy) {
      const v = root.PCG_HUD_VIEWPORT.read();
      if (g.control === scale) {
        // 右上角固定，左右位移只改宽度、上下位移只改高度。
        const room = available(v);
        const maxWidth = Math.max(1, Math.min(room.width, Math.floor(g.right - v.left - 12)));
        const maxHeight = Math.max(1, Math.min(room.height, Math.floor(v.bottom - g.top - 12)));
        size = boundedSize(g.width - dx, g.height + dy, maxWidth, maxHeight);
        dx = dy = 0;
      }
      anchor = { right: (g.right + dx - v.left) / v.width, top: (g.top + dy - v.top) / v.height };
      placePanel();
      const b = rect(panel);
      anchor = { right: (b.left + b.width - v.left) / v.width, top: (b.top - v.top) / v.height };
    }
    function endGesture(cancel) {
      if (!gesture) return;
      const g = gesture;
      gesture = null;
      if (value) value.hidden = true;
      if (cancel) { anchor = g.anchor; size = g.size; placePanel(); }
      else if (g.changed) savePanel();
    }
    for (const control of [move, scale].filter(Boolean)) {
      control.onpointerdown = e => {
        if (e.button !== 0 || gesture || drag || panel.hidden) return;
        gesture = start(control, e);
        control.setPointerCapture?.(e.pointerId);
        if (control === scale && value) value.hidden = false;
      };
      control.onpointermove = e => {
        if (!gesture || e.pointerId !== gesture.id) return;
        const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
        if (!gesture.changed && Math.hypot(dx, dy) < 3) return;
        gesture.changed = true;
        adjust(gesture, dx, dy);
      };
      control.onpointerup = e => { if (gesture?.id === e.pointerId) endGesture(false); };
      control.onpointercancel = control.onlostpointercapture = e => { if (gesture?.id === e.pointerId) endGesture(true); };
      control.ondblclick = () => {
        if (control === move) anchor = null;
        else size = null;
        placePanel(); savePanel();
      };
      control.onkeydown = e => {
        const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!dir && e.key !== 'Home') return;
        e.preventDefault(); e.stopPropagation();
        if (!dir) { control.ondblclick(); return; }
        const [x, y] = dir;
        adjust(start(control, e), x * 12, y * 12);
        savePanel();
      };
    }
    function place() {
      const v = root.PCG_HUD_VIEWPORT.read();
      host.style.left = (position.edge === 'right' ? Math.max(v.left + 8, v.right - 64) : v.left + 8) + 'px';
      host.style.top = clamp(v.top + position.y * v.height, v.top + 8, v.bottom - 64) + 'px';
      placePanel();
    }
    function toggle(open) {
      if (!open) { endGesture(true); closeGuide(false); roadPanels.closeAll(); }
      panel.hidden = !open;
      launcher.setAttribute('aria-expanded', String(open));
      launcher.setAttribute('aria-label', (open ? '收起' : '打开') + '火箭队');
      if (open) { placePanel(); close.focus?.({ preventScroll: true }); }
      else launcher.focus?.({ preventScroll: true });
    }
    launcher.onclick = () => {
      if (suppressClick) { suppressClick = false; return; }
      toggle(panel.hidden);
    };
    close.onclick = () => toggle(false);
    launcher.onpointerdown = e => {
      if (gesture || (e.button != null && e.button !== 0)) return;
      const r = rect(host);
      drag = { x: e.clientX, y: e.clientY, left: r.left, top: r.top, changed: false };
      suppressClick = false; launcher.setPointerCapture?.(e.pointerId);
    };
    root.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.changed && Math.hypot(dx, dy) < 5) return;
      drag.changed = true;
      const v = root.PCG_HUD_VIEWPORT.read();
      host.style.left = clamp(drag.left + dx, v.left + 8, v.right - 64) + 'px';
      host.style.top = clamp(drag.top + dy, v.top + 8, v.bottom - 64) + 'px';
      placePanel();
    });
    function finish() {
      if (!drag) return;
      if (drag.changed) {
        const r = rect(host), v = root.PCG_HUD_VIEWPORT.read();
        position = { edge: r.left + r.width / 2 < v.left + v.width / 2 ? 'left' : 'right', y: clamp((r.top - v.top) / v.height, 0, 1) };
        moved = true; suppressClick = true;
        try { storage?.set?.({ [STORAGE_KEY]: position })?.catch?.(() => {}); } catch {}
        place();
      }
      drag = null;
    }
    root.addEventListener('pointerup', finish);
    root.addEventListener('pointercancel', finish);
    root.PCG_HUD_VIEWPORT.bind(host, place);
    doc.addEventListener?.('keydown', e => {
      if (panel.hidden) return;
      if (guide && !guide.hidden) {
        if (e.key === 'Escape') { e.preventDefault?.(); e.stopImmediatePropagation?.(); closeGuide(); }
        if (e.key === 'Tab') {
          const buttons = Array.from(guide.querySelectorAll('button, summary')).filter(element => !element.disabled);
          const first = buttons[0], last = buttons[buttons.length - 1];
          if (first && (e.shiftKey ? doc.activeElement === first || !guide.contains(doc.activeElement)
            : doc.activeElement === last || !guide.contains(doc.activeElement))) {
            e.preventDefault?.(); (e.shiftKey ? last : first).focus?.();
          }
        }
        return;
      }
      if (!host.querySelector?.('#pc-release:not([hidden])')) roadPanels.containFocus(e);
      if (e.key === 'Escape' && !host.querySelector?.('#pc-release:not([hidden])')) {
        if (roadPanels.escape() || roadViews?.escape()) { e.preventDefault?.(); e.stopImmediatePropagation?.(); return; }
        toggle(false);
      }
    });
    doc.addEventListener?.('pointerdown', e => { if (!locked && !panel.hidden && !host.contains?.(e.target)) toggle(false); });
    if (root.ResizeObserver) new root.ResizeObserver(placePanel).observe(panel);
    panel.hidden = true; setLocked(true); place();
    Promise.resolve().then(() => storage?.get?.([STORAGE_KEY, LOCK_KEY, PANEL_KEY])).then(data => {
      if (!lockChanged && typeof data?.[LOCK_KEY] === 'boolean') setLocked(data[LOCK_KEY]);
      const layout = data?.[PANEL_KEY];
      if (!edited && !gesture && layout && typeof layout === 'object') {
        if (Number.isFinite(layout.width) && layout.width > 0 && Number.isFinite(layout.height) && layout.height > 0) {
          // 保留用户希望的尺寸，暂时较小的浏览器窗口只影响显示，不覆盖保存值。
          size = { width: clamp(Math.round(layout.width), 1, 10000), height: clamp(Math.round(layout.height), 1, 10000) };
        } else if (Number.isFinite(layout.zoom) && layout.zoom !== 1) {
          // 旧版比例迁移为一次性的窗口几何大小，字号从此维持正常。
          const old = clamp(layout.zoom, 0.6, 1.5);
          size = { width: Math.round(560 * old), height: Math.round(860 * old) };
        }
        const p = layout.anchor;
        if (Number.isFinite(p?.right) && Number.isFinite(p?.top)) anchor = { right: clamp(p.right, 0, 1), top: clamp(p.top, 0, 1) };
        placePanel();
      }
      const saved = data?.[STORAGE_KEY];
      if (moved || !saved || !['left', 'right'].includes(saved.edge) || !Number.isFinite(saved.y)) return;
      position = { edge: saved.edge, y: clamp(saved.y, 0, 1) }; place();
    }).catch(() => {});
    return { placePanel, toggle, syncNavigation, closeRoadPanels: roadPanels.closeAll, roadView:roadViews, get locked() { return locked; } };
  }
  root.PCG_HUD_SHELL = { bind, bindDiagnostics, bindRoadPanels, bindRoadViews, bindCandidateSpace, STORAGE_KEY, LOCK_KEY, PANEL_KEY };
})(typeof window !== 'undefined' ? window : globalThis);
