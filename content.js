(function() {
  if (document.getElementById('pc-hud')) return;
  const zhChapterMap = {
      "Badge Coléoptère": "虫虫徽章", "Grotte Cyclopéenne": "巨人洞窟", "Mont Mémoria": "送神山", "Tour Dragospire": "龙螺旋之塔", "Badge Végétal": "植物徽章", "Maître de la Ligue": "联盟冠军",
      "Badge Roche": "灰色徽章", "Badge Cascade": "蓝色徽章", "Badge Foudre": "橙色徽章", "Badge Prisme": "彩虹徽章", "Badge Âme": "粉红徽章", "Badge Marais": "金色徽章", "Badge Volcan": "深红徽章", "Badge Terre": "绿色徽章",
      "Badge Zéphyr": "飞翼徽章", "Badge Essaim": "昆虫徽章", "Badge Plaine": "平原徽章", "Badge Brume": "雾徽章", "Badge Choc": "冲击徽章", "Badge Minéral": "钢铁徽章", "Badge Glacier": "冰河徽章", "Badge Lever": "升龙徽章",
      "Badge Roche (Hoenn)": "原石徽章", "Badge Poing": "拳头徽章", "Badge Dynamo": "发电徽章", "Badge Chaleur": "热量徽章", "Badge Balance": "平衡徽章", "Badge Plume": "羽毛徽章", "Badge Esprit": "心灵徽章", "Badge Pluie": "雨滴徽章",
      "Badge Charbon": "煤炭徽章", "Badge Forêt": "森林徽章", "Badge Fantôme": "遗迹徽章", "Badge Pavé": "铺石徽章", "Badge Palustre": "湿地徽章", "Badge Mine": "矿山徽章", "Badge Glaçon": "冰河徽章", "Badge Phare": "灯塔徽章",
      "Badge Triple": "三重徽章", "Badge Basique": "基础徽章", "Badge Élytre": "甲虫徽章", "Badge Volt": "伏特徽章", "Badge Sismique": "震动徽章", "Badge Jet": "喷射徽章", "Badge Stalactite": "冰柱徽章", "Badge Mythe": "传说徽章",
      "Route Victoire": "冠军之路", "Conseil 4 : Olga": "四天王：科拿", "Conseil 4 : Aldo": "四天王：希巴", "Conseil 4 : Agatha": "四天王：菊子", "Conseil 4 : Peter": "四天王：阿渡",
      "Lac Colère": "愤怒之湖", "Tour Radio": "广播塔", "Mont Argenté": "白银山", "Mont Chimnée": "烟囱山", "La crise": "危机", "QG Galaxie": "银河队基地", "Monde Distorsion": "毁坏的世界",
      "Château Enfoui": "古代城", "Illumis": "密阿雷市", "Palais Chaydeuvre": "巴尔法姆香薰", "Team Flare": "闪焰队", "Après la Ligue": "打败联盟后"
  };
  // 展示层与预测逻辑分开，样式由 manifest 限定加载到游戏页。
  const UI = window.PCG_HUD_UI;
  const host = document.createElement('div');
  host.id = 'pc-hud';
  host.innerHTML = UI.markup;
  document.body.appendChild(host);
  const $ = (id) => document.getElementById(id);
  const shell = window.PCG_HUD_SHELL.bind(host);
  window.PCG_UPDATE_UI.bind(host,{openPanel:()=>shell.toggle(true)}); const riskAccepted=()=>window.PCG_UPDATE_UI?.riskAccepted?.()!==false;
  let autoTrack = !$('pc-road-browse-search') && UI.defaults.autoTrack, roadMode=autoTrack?'automatic':'idle';
  let candidateScope = UI.defaults.candidateScope;
  let candidateName = '', candidateTier = 'all',autoName='',autoTier='all';
  let candidateSort = 'dex', browseSort='dex', browseScope='all', showAll = false, autoReselect = false;
  const reselect = window.PCG_TRACKING_RECOVERY.createReselect();
  let track = null, queuedRoadSelection = null; // { id, name, chId, j, entryK, K }
  let hasChosenTarget = false, cancelFollowVisible = false;
  let routingCache = null;   // { cacheKey, K, species: [...] }
  const displayPlan = window.PCG_ROAD_DISPLAY_PLAN.create(), fixedSearch=window.PCG_ROAD_DISPLAY_PLAN.createFixedSearch();
  const roadBrowser = window.PCG_ROAD_DISPLAY_PLAN.browser({ get: $, running:()=>autoTrack, changed: () => updateUI(null,false,true), remember: () => roadPrefs.remember(), visible: () => activeTab === 'road' && !$('pc-panel').hidden && !document.hidden });
  const reservation = window.PCG_ROAD_RESERVATION.create({ get: $, completed: previous=>{if(previous?.oneTimeTrack||previous?.fixedTarget){roadMode='idle';autoTrack=$('pc-auto-track').checked=false;$('pc-auto-track-label').textContent='自动追踪';runner?.cancel();padding?.cancel();pace.reset();}}, remember: () => roadPrefs.remember(), changed: updateUI,
    clearTrack: () => { runner?.cancel(); padding?.cancel(); track = berryOpportunity = null; hasChosenTarget = false; routingCache = null; },
    cancelled: (record, live) => { if(record.fixedTarget){roadMode='idle';autoTrack=$('pc-auto-track').checked=false;}queuedRoadSelection = null; cancelFollowVisible = true; displayPlan.reset(); const p = window.PCG_ROAD_SHINY.wildBase(live.save);
      if (p.ready && p.live && p.base <= record.K && window.PCG_BERRIES.scope(live.save) === record.scope) roadBrowser.view(record.K, p.base, record.id); else roadBrowser.recommend(); },
    captured: (finished, save, cleared) => { $('pc-capture-last').textContent = '上轮 ' + finished.name + '：已核实异色入包'; journal.record('result', '已核实异色入包', finished, save);
      roadBrowser.finish(finished.K); if (cleared) { displayPlan.reset(); UI.renderTracking($('pc-track'),null); } },
    view: (record, base, explicit) => roadBrowser.view(record.K, base, record.id,explicit), current: () => { const save = readTargetBerry(); return { save, base: window.PCG_ROAD_SHINY.wildBase(save).base }; },
    canChange: (save, base,cancelling=false) => !!save && !( !cancelling&&autoTrack&&track?.fixedTarget&&!track.failure&&!track.restarted&&!track.sourceReplanPending&&(runner?.critical||(track.entries||[]).some(k=>k>=base&&k-base<=(runner?.lead||5)))) && !(track?.restarted && track.scope === window.PCG_BERRIES.scope(save) && window.PCG_TRACKING_CONTROLLER.round(track, save, base) !== 'ended') });
  const actions = window.PCG_TASK_RUNTIME.actionGate();
  let runner = null, padding = null, offlineHold = false, manualOfflineHold = false, autoOfflineHold = false, bossPadHold = false, fastPadding = false;
  let trackBerry = false, trackBerryLastAt = {};
  const pace = window.PCG_TRACKING_PACE.create();
  const journal = window.PCG_ROAD_JOURNAL.create();
  const arrivalRisk = window.PCG_ARRIVAL_RISK.create();
  const journalUI = window.PCG_ROAD_JOURNAL.bind(host, journal);
  const paddingUI = window.PCG_PADDING_UI.bind({ get: () => padding, name: ch => chapterName(ch),changedLearning:()=>{roadPrefs.remember();updateUI();},
    changed: enabled => {
      fastPadding = enabled;
      // 关闭时先交接来源，再重算候选。
      if (enabled) padding?.resetSettings(); else padding?.pulse();
      runner?.cancel(); updateUI();
    } });
  let activeTab = 'today';
  const tabScroll = { today: 0, road: 0, dex: 0, offline: 0, growth: 0, more: 0 };
  const today = window.PCG_TODAY_RUNTIME.bind(host, () => activeTab === 'today' && !$('pc-panel').hidden && !document.hidden, {openGrowth:tab=>{selectTab('growth');growth().show(tab);return true;},beforeNative:()=>!actions.busy&&!offlineHold&&!berryAuto.busy&&!targetBerryBusy&&!runner?.critical&&!runner?.busy&&!padding?.busy&&!padding?.returner.active,afterNative:()=>shell.toggle(false),overview:snap=>{const save=readTargetBerry();if(!save||window.PCG_TODAY_OVERVIEW.account(save)!==snap.scope)return null;const base=window.PCG_ROAD_SHINY.wildBase(save),berry=berryAuto.state(save),ns=window.PCG_NATIVE_NAVIGATION?.nurseryStatus?.({summary:true}),house=window.PCG_NURSERY_MONITOR?.project?.(ns,snap.scope),target=reservation.active&&!reservation.installed?reservation.record:track;return window.PCG_TODAY_OVERVIEW?.project?.({snapshot:snap,save,base,target,auto:autoTrack,near:nurseryTrackReason().startsWith('路闪临近入图窗口'),eta:target&&Number.isSafeInteger(target.K)&&Number.isSafeInteger(base.base)?pace.state(Math.max(0,target.K-base.base)).eta:null,berry,house,nursery:nurseryTask?.todaySummary?.(snap.scope),offline:window.PCG_OFFLINE_AUTO_V2_API?.todaySummary?.(save),sweep:window.PCG_LEGEND_SWEEP_API?.todaySummary?.(window.PCG_BERRIES.scope(save))})||null;}});
  window.PCG_TITLE_CONTINUE.bind($, () => offlineHold);
  const canUseBerry = () => riskAccepted()&&!actions.busy && !offlineHold && !padding?.returner.active && !window.PCG_MAP_ACTIONS.hasModal?.();
  const roadCoord=window.PCG_MAP_ACTIONS.createCoordinator({coordinate:window.PCG_OPERATION_CLIENT?.create(undefined,{module:'road'})});
  const roadRecovery=window.PCG_ROAD_DIAGNOSTIC.bindExecutionRecovery($,roadCoord,{pause:()=>{autoTrack=$('pc-auto-track').checked=false;runner?.cancel();padding?.cancel();padding?.returner?.cancel?.();pace.reset();roadPrefs.remember();},notice:fruitNotice,changed:()=>updateUI()});
  const berryCoord=window.PCG_BERRY_ACTIONS.createCoordinator({coordinate:window.PCG_OPERATION_CLIENT?.create(undefined,{module:'berry'})});
  const berryAuto = window.PCG_BERRY_AUTO.create({
    peekPending:save=>berryCoord.peek(save),resetPending:record=>berryCoord.reset(record),
    canRun: canUseBerry,
    allowKey: (key,save,action) => window.PCG_BERRIES.safeWindow(key,save,action,{ runner, track, autoTrack, offlineHold }),
    use:window.PCG_BERRY_ACTIONS.bindUse(berryCoord,{canRun:()=>riskAccepted()&&!actions.busy&&!offlineHold,cancel:()=>{runner?.cancel();padding?.cancel();},
      acquire:()=>actions.acquire('berry',window.PCG_BERRIES.scope(window.PCG_BERRIES.read())),release:lease=>actions.release(lease),allowed:()=>riskAccepted()&&!offlineHold&&!padding?.returner.active&&!window.PCG_MAP_ACTIONS.hasModal?.()})
  });
  let targetBerryBusy = false, targetBerryFeedback = '';
  let targetCapture = false, targetShiny = false, berryOpportunity = null, opportunityScanKey = '';
  const nearPreview = window.PCG_TARGET_BERRIES.createPreview(), preview = window.PCG_TARGET_BERRIES.createPreview(), visiblePreview = window.PCG_TARGET_BERRIES.createPreview();
  const autoFilter=()=> $('pc-road-browse-search')?{name:autoName,tier:autoTier}:{name:candidateName,tier:candidateTier}; const previewFilter = () => JSON.stringify([candidateSort, autoFilter(), candidateScope]);
  let previewOnly = true;
  const berryRetryTimes = () => Object.fromEntries(Object.keys(window.PCG_BERRIES.catalog).map(key =>
    [key, Math.max(trackBerryLastAt[key] || 0, berryAuto.availableAt(key))]));
  const opportunityOptions = () => ({ includeNonBonusForms: candidateScope, now: Date.now(), selected: berryAuto.state(readTargetBerry()).selected,
    retryAt: berryRetryTimes(), lead: runner?.lead || 5, etaFor: gap => pace.state(gap).eta });
  const reservationOptions = (explicit=false) => ({ ...opportunityOptions(), canSpend: (save,key) => (trackBerry || explicit || reservation.record?.oneTimeFruit && reservation.scoped(save)&&reservation.record.keys.includes(key)) && (autoTrack || explicit) && !offlineHold && !padding?.returner.active && (!actions.busy||targetBerryBusy) && !berryAuto.busy && !window.PCG_MAP_ACTIONS.hasModal?.() && berryAuto.canSpend(save,key) });
  const reservationCanRun = () => !reservation.active || reservation.canRun(readTargetBerry(), track);
  function refreshReservation(save) {
    if (!reservation.active) return;
    const plan = reservation.evaluate(save, reservationOptions(), track);
    if(autoTrack&&!offlineHold&&!actions.busy&&!runner?.busy&&!runner?.critical&&!padding?.busy&&!padding?.returner.active&&reservation.advanceExpiredUninstalled(save,track))return;
    if (plan?.confirmed && !reservation.installed && autoTrack && !offlineHold && reservation.activate(save, plan.base, chooseTarget))
      fruitNotice('果效及路线已复核，已切换追踪' + track.name);
  }
  const targetBerryPlanner = window.PCG_TARGET_BERRIES.create();
  const readTargetBerry = () => window.PCG_NATIVE_NAVIGATION
    ? window.PCG_NATIVE_NAVIGATION.read() : window.PCG_SAVE.read(true);
  const browsingFruit = () => roadBrowser.exact ? !roadBrowser.exactRunning : ((!$('pc-road-browse-search')&&!!candidateName.trim()) || roadBrowser.inspecting || (activeTab === 'road' && !$('pc-panel').hidden && !!$('pc-preview').querySelector?.('details[open]')));
  let feedbackUntil = 0;
  function fruitNotice(message) {
    feedbackUntil = Date.now() + 8000;
    $('pc-target-berry-status').textContent = targetBerryFeedback = message;
  }
  function targetBerryPlan(save = readTargetBerry(), now = Date.now()) {
    if(roadPrefs.issue)return {ready:false,reason:roadPrefs.issue};
    if(berryAuto.state(save).pending)return {ready:false,reason:'上次用果结果待核实，请在果子管理核对'};
    const result=rawTargetBerryPlan(save,now);
    return result.ready&&!berryAuto.canSpend(save,result.key)?{...result,ready:false,reason:'已达保底库存、使用待核实或背包尚未就绪'}:result;
  }
  function rawTargetBerryPlan(save,now) {
    const target=reservation.record||berryOpportunity?.track||track;if(track?.automaticFallback&&!reservation.active)return {ready:false,reason:'兜底追踪无需额外目标树果'};
    if(target&&!reservation.active&&!target.manual&&!target.fixedTarget&&!berryOpportunity?.manual&&(!save||!window.PCG_SHINY_INVENTORY.autoAllowed(target,save)))return {ready:false,reason:'家族已满或库存待核实，不消耗树果'};if(target&&!target.needsNext&&window.PCG_ROAD_SHINY.tierAt(save,target.K,target.tier)<0)return {ready:false,reason:'原闪点待核实，保留目标，不消耗果子'};
    if (reservation.locked) return reservation.scoped(save) ? reservation.plan || { ready: false, reason: '预约等待实时复核' } : { ready: false, reason: '预约账号不符' };
    if (trackBerry && browsingFruit() && !berryOpportunity?.manual && !targetBerryBusy)
      return { ready: false, reason: '正在选择树果方案，收起后恢复自动选果' };
    if (berryOpportunity && berryOpportunity.filter !== previewFilter()) { berryOpportunity = null; opportunityScanKey = ''; }
    if (trackBerry && autoTrack && !offlineHold && !track?.restarted && !track?.failure && berryOpportunity &&
      (!track?.manual || berryOpportunity.manual)) {
      return window.PCG_TARGET_BERRIES.opportunityPlan(berryOpportunity, save, opportunityOptions());
    }
    if (trackBerry && !berryAuto.state(save).loaded) return { ready: false, reason: '等待读取果子管理选项后比较目标树果' };
    const remaining = track && save ? track.K - window.PCG_ROAD_SHINY.wildBase(save).base : 0;
    return window.PCG_BERRIES.targetPlan(track, save, { enabled: trackBerry, autoTrack,
      offlineHold, mode: candidateSort, now, retryAt: berryRetryTimes(),
      lead: runner?.lead || 5, eta: pace.state(remaining).eta, planner: targetBerryPlanner,
      allowCapture: targetCapture, allowShiny: targetShiny, selected: berryAuto.state(save).selected });
  }
  function targetBerryPending() {
    if ((!trackBerry && !reservation.locked) || (reservation.locked && !reservation.record?.keys.length)) return null; const plan = targetBerryPlan();
    return plan.ready ? plan.key : null;
  }
  async function trackBerryEat(key) {
    if (!riskAccepted()||actions.busy || targetBerryBusy || offlineHold || padding?.returner.active || window.PCG_MAP_ACTIONS.hasModal?.()) return;
    const expected = track, expectedReservation = reservation.locked ? reservation.record : null, expectedOpportunity = berryOpportunity, expectedMode = candidateSort, expectedCapture = targetCapture, expectedShiny = targetShiny;
    const valid = () => {
      if (expectedReservation) return reservation.record === expectedReservation && reservationOptions().canSpend(window.PCG_BERRIES.read(),key) && reservation.evaluate(readTargetBerry(), reservationOptions(), track)?.key === key && reservation.plan.ready;
      return track === expected && berryOpportunity === expectedOpportunity && candidateSort === expectedMode &&
      targetCapture === expectedCapture && targetShiny === expectedShiny &&
      targetBerryPlan().ready && targetBerryPlan().key === key;
    };
    if (!valid()) { berryOpportunity = null; fruitNotice('方案已变化，请重新选择'); return; }
    runner?.cancel(); padding?.cancel();
    const lease = actions.acquire('targetBerry', window.PCG_BERRIES.scope(readTargetBerry())); if (!lease) return;
    targetBerryBusy = true;
    $('pc-preview').inert = true;
    targetBerryFeedback = '正在使用' + window.PCG_BERRIES.catalog[key].name + '，等待实际生效';
    $('pc-target-berry-status').textContent = targetBerryFeedback;
    let result;const before=window.PCG_BERRIES.proof(window.PCG_BERRIES.read(),key);
    try {
      const t=expectedReservation||expectedOpportunity?.track||expected;result = await window.PCG_BERRY_ACTIONS.eat(key, valid,{stack:false,reserve:berryAuto.state(window.PCG_BERRIES.read()).prefs?.[key]?.reserve,coordination:berryCoord,target:t&&{id:t.id,K:t.K,tier:window.PCG_ROAD_SHINY.tierAt(readTargetBerry(),t.K,t.tier),key,count:1,round:[t.K,t.id,t.tier,t.base??t.lastBase??0].join(':')}});
      targetBerryFeedback = result.ok ? window.PCG_BERRIES.catalog[key].name + '已生效'
        : result.reason || '目标吃果尚未完成';
      if (result.clicked || result.ok) { routingCache = null; runner?.cancel(); }
      if (result.ok && expectedOpportunity && berryOpportunity === expectedOpportunity && trackBerry && autoTrack && !offlineHold &&
        expectedOpportunity.filter === previewFilter() && track === expected) {
        const fresh = readTargetBerry(), confirmed = window.PCG_TARGET_BERRIES.opportunityPlan(expectedOpportunity, fresh, opportunityOptions());
        if (confirmed.confirmed) {
          const actual = window.PCG_TARGET_BERRIES.confirmedRow(expectedOpportunity, fresh), p = expectedOpportunity.track;
          if (actual) {
            chooseTarget(actual.row, p.K, actual.contextKey, p.tier, fresh, actual.base, !!expectedOpportunity.manual);
            targetBerryFeedback += '，已切换追踪' + p.name;
          }
          else targetBerryFeedback = '果效已生效，目标未通过实际路线或投球复核，未切换';
          berryOpportunity = null; opportunityScanKey = '';
        } else if (!confirmed.ready) { targetBerryFeedback += '，未切换：' + confirmed.reason; berryOpportunity = null; opportunityScanKey = ''; }
      }
    } catch {
      result = { clicked: true };
      targetBerryFeedback = '目标吃果结果待确认，暂缓重复操作';
    } finally {
      trackBerryLastAt[key] = Date.now() + (result?.alreadySpent?300000:result?.clicked || result?.ok ? 30000 : 1000);
      berryAuto.defer(key, trackBerryLastAt[key]);
      if(result?.clicked&&!result.ok) berryAuto.markUnknown(key,{proof:result.proof||before},before.scope);
      if (track === expected || expectedOpportunity) journal.record('berry', targetBerryFeedback, expectedOpportunity?.track || expected, readTargetBerry());
      if (!result?.ok && expectedOpportunity?.manual) { berryOpportunity = null; opportunityScanKey = ''; }
      feedbackUntil = Date.now() + 8000;
      $('pc-preview').inert = false;
      actions.release(lease); targetBerryBusy = false;
      updateUI();
    }
  }
  let pendingSettings = null;
  function updateBerries(save, selecting, liveSave) {
    const berrySave=window.PCG_BERRIES.read(), loading = berryAuto.sync(berrySave);
    const state = berryAuto.state(berrySave);
    if (!state.loaded && loading !== pendingSettings) {
      pendingSettings = loading;
      loading.then(() => {
        if (loading !== pendingSettings) return;
        pendingSettings = null;
        updateUI();
      });
    }
    $('pc-berry-count').textContent = state.enabled ? '已选 ' + state.enabled + ' 种' : '未选择';
    const due = state.loaded ? window.PCG_BERRIES.due(berrySave, state.selected, Date.now(), state.prefs) : [];
    const deferred = runner?.critical && due.length && due.every(key => ['xp', 'money'].includes(window.PCG_BERRIES.catalog[key]?.family));
    const pauseReason = state.enabled && !state.busy ? offlineHold ? '离线预测期间暂停续吃，关闭预测窗或刷新游戏页后自动恢复'
      : actions.busy ? '正在完成进图操作，完成后自动续吃'
        : window.PCG_MAP_ACTIONS.hasModal?.() ? '游戏弹窗未关闭，关闭后自动补续'
          : deferred ? '正在等待进图窗口，经验和金钱果稍后续吃' : '' : '';
    $('pc-berry-go-bag').hidden=!!pauseReason||!state.needsBag;$('pc-berry-message').textContent = pauseReason || state.message || (state.loaded ? state.enabled ? '到期自动续吃，缺货时等待补货' : '勾选需要自动使用的持续加成果' : '正在读取选项…');
    window.PCG_BERRY_UI.update($('pc-berry-list'),state);
    // 续吃确认期间不沿用临时失效的遭遇池，也不与自动进图同时点击。
    if (berryAuto.busy || targetBerryBusy) return true;
    if (selecting) return false;
    refreshReservation(berrySave && window.PCG_BERRIES.scope(berrySave) === window.PCG_BERRIES.scope(liveSave) ? liveSave : null);
    const targetPlan = trackBerry || reservation.locked ? targetBerryPlan(liveSave) : {ready:false,reason:''};
    $('pc-target-berry-status').textContent = trackBerry || reservation.locked ? (targetBerryFeedback && Date.now() < feedbackUntil
      ? targetBerryFeedback : targetPlan.reason) : '';
    const pendingBerry = targetPlan.ready ? targetPlan.key : null;
    if (pendingBerry && !actions.busy) {
      if (canUseBerry()) trackBerryEat(pendingBerry);
      return true;
    }
    if (canUseBerry() && berryAuto.shouldHold(berrySave)) {
      berryAuto.tick().then(() => updateUI(), () => {});
      return true;
    }
    return false;
  }
  window.PCG_BERRY_UI.bind($,berryAuto,updateUI);
  function selectTab(tab) {
    const body = $('pc-body');
    tabScroll[activeTab] = body.scrollTop || 0;
    if (tab !== activeTab) shell.closeRoadPanels?.(); activeTab = tab;
    UI.showPage($,tab);
    shell.syncNavigation();
    body.scrollTop = tabScroll[tab];
    shell.placePanel(); today.pulse();
  }
  $('pc-tab-more').onclick = () => selectTab('more');
  for(const [source,target] of [['pc-more-settings','pc-general-open'],['pc-more-update','pc-update-open']])$(source).onclick=()=>$(target).click();
  $('pc-tab-today').onclick = () => selectTab('today');
  const dexOverview = window.PCG_DEX_OVERVIEW.connect($, selectTab, roadBrowser, { openNature: target=>openNature(target), beforeOpen: () => { if (actions.busy || berryAuto.busy || targetBerryBusy || offlineHold) return false; runner?.cancel(); padding?.cancel(); return true; }, opened: () => shell.toggle(false) });
  $('pc-tab-dex').onclick = () => { selectTab('dex'); dexOverview.pulse(); };
  const tradeNoticePage=window.PCG_TRADE_PAGE?.create(); let tradeNoticeActive=false;
  function pulseTradeNotice(){const active=!!document.querySelector?.('#screen-trade.active');if(active||tradeNoticeActive){const snap=window.PCG_NATIVE_NAVIGATION?.tradeNotice?.();tradeNoticePage?.update(active?snap:null);}tradeNoticeActive=active;}
  function nurseryTrackReason() {
    if (!riskAccepted()) return '请先确认版本使用风险'; if (!roadPrefs.ready) return roadPrefs.issue||'正在核实路闪账号设置';
    if (runner?.critical || runner?.busy || padding?.busy || padding?.returner.active) return '路闪正在准备进图或垫步交接';
    if (!autoTrack) return '';
    if (targetBerryPending()) return '路闪目标树果操作优先';
    const focus = reservation.active && !reservation.installed ? reservation.paddingTrack || track : track;
    if (!focus || focus.restarted || focus.failure || !focus.safe && !focus.riskPaused && !padding?.active) return '';
    const live = readTargetBerry(), base = live && window.PCG_ROAD_SHINY.wildBase(live).base;
    if (!Number.isSafeInteger(base) || !Number.isSafeInteger(focus.K)) return '路闪实时窗口待核实';
    const entry = (focus.entries || []).filter(k => Number.isSafeInteger(k) && k >= base).sort((a,b)=>a-b)[0] ?? focus.K;
    const gap = Math.min(entry,focus.K) - base, eta = pace.state(gap).eta;
    return gap > Math.max(30,(runner?.lead || 5)+20) && (eta ? eta[0]>60000 : gap>60) ? '' : '路闪临近入图窗口（优先保证追踪；可手动暂停追踪）';
  }
  let growthCenter; const nurseryTask = window.PCG_NURSERY_TASK_UI.bind($, { guard: (own,lease) => { const trackingReason=nurseryTrackReason(); return { operationIdle: own ? actions.owns(lease) : !actions.busy && !berryAuto.busy && !targetBerryBusy, trackingIdle: !trackingReason, trackingReason, offlineIdle: !offlineHold }; }, lock: scope => { if (actions.busy || nurseryTrackReason() || offlineHold || berryAuto.busy || targetBerryBusy) return false; return actions.acquire('nursery',scope); }, unlock: lease => actions.release(lease) });
  const waitReason=(own,automatic=false,lease)=>!riskAccepted()?'请先确认版本使用风险':offlineHold?'等待离线神兽操作':runner?.critical||runner?.busy||padding?.busy||padding?.returner.active?'等待路闪进图操作':berryAuto.busy||targetBerryBusy||automatic&&targetBerryPending()?'等待树果操作':(own?!actions.owns(lease):actions.busy)?'等待其他操作完成':'';
  const growthOptions = owner => ({
    visible: () => activeTab === 'growth' && !$('pc-panel').hidden && !$('pc-growth-' + owner + '-body').hidden && !document.hidden,
    guard: (own,lease) => !waitReason(own,false,lease), waitReason: (own,lease) => waitReason(own,false,lease),
    lock: scope => !waitReason(false) && actions.acquire(owner,scope),
    unlock: lease => actions.release(lease)
  });
  let natureUI=null,candyUI=null;
  const growth=()=>{if(!growthCenter){window.PCG_NURSERY_MONITOR.materialize($);natureUI=window.PCG_NATURE_UI?.mount($,growthOptions('nature'));candyUI=window.PCG_CANDY_UI?.mount($,growthOptions('candy'));growthCenter=window.PCG_NURSERY_MONITOR.centerBind($,{task:nurseryTask,candy:candyUI,openNature,supportExecutor:window.PCG_NURSERY_STRATEGY_EXECUTOR?.create({guard:(own,lease)=>!nurseryTrackReason()&&!offlineHold&&!berryAuto.busy&&!targetBerryBusy&&(own?actions.owns(lease):!actions.busy),lock:scope=>!nurseryTrackReason()&&!offlineHold&&!berryAuto.busy&&!targetBerryBusy&&!actions.busy&&actions.acquire('nursery',scope),unlock:lease=>actions.release(lease),taskIdle:scope=>nurseryTask.strategyContext(scope)?.idle===true,taskContext:scope=>nurseryTask.strategyContext(scope)}),refreshBerry:()=>window.PCG_BERRY_UI.update($('pc-berry-list'),berryAuto.state(window.PCG_BERRIES.read()))});}return growthCenter;};
  const openNature=target=>{const scope=window.PCG_RANKING?.nativeScope?.(target.scope);if(!scope)return false;growth();if(!natureUI?.canOpen?.())return false;shell.toggle(true);selectTab('growth');growth().showNature();return natureUI.openTarget?.({...target,scope})===true;}; $('pc-tab-growth').onclick = () => { selectTab('growth'); growth().pulse(true); };
  const rankDetail = window.PCG_RANK_DETAIL?.bind(target => { shell.toggle(true); $('pc-tab-growth').onclick(); return growthCenter?.focusRanking(target) === true; }, {openNature});
  const taskStatus=window.PCG_TASK_STATUS.bind($,{visible:()=>!$('pc-panel').hidden&&!document.hidden,open:id=>{if(id==='settings'){$('pc-tab-road').onclick();$('pc-road-settings-open')?.click?.();}else if(id==='road')$('pc-tab-road').onclick();else if(id==='offline')$('pc-tab-offline').onclick();else{$('pc-tab-growth').onclick();growth().show(id==='nursery'?'nursery':id);}},read:save=>{if(!save)return null;const scope=window.PCG_TODAY_OVERVIEW.account(save),b=berryAuto.state(save),target=reservation.record||track,region=window.PCG_BERRIES.scope(save),scoped=roadPrefs.scope===region;return {scope,settings:(scoped&&roadPrefs.issue)||(reselectPrefs.scope===region&&reselectPrefs.issue),road:scoped&&(autoTrack||target?.scope===region&&roadMode!=='idle')?{enabled:autoTrack,target:!!target,issue:roadPrefs.issue||target?.failure,waiting:offlineHold||!roadPrefs.canExecute||track?.riskPaused,reason:offlineHold?'等待离线任务结束':padding?.active?'快速垫步中':target?.name}:null,berry:b.loaded&&b.scope===region&&b.rows.some(r=>r.selected)?{enabled:b.enabled,needsReview:!!b.pending,reason:b.pending?'上次用果结果待核实':''}:null,nursery:nurseryTask.todaySummary(scope),candy:candyUI?.taskSummary?.(scope),nature:natureUI?.taskSummary?.(scope),offline:window.PCG_BOSS_K_UI?.todaySummary?.(save)||window.PCG_OFFLINE_AUTO_V2_API?.todaySummary?.(save)||window.PCG_LEGEND_SWEEP_API?.todaySummary?.(window.PCG_BERRIES.scope(save))};}});
  $('pc-tab-road').onclick = () => {selectTab('road');updateUI(null,false,true);}; $('pc-tab-offline').onclick = () => {selectTab('offline');void loadOfflinePrefs();selectOfflineMode('auto');paintOfflineFocus(window.PCG_SAVE.read(true));window.PCG_BOSS_K_UI?.open?.();};
  $('pc-offline-open').onclick = () => {
    if (!riskAccepted()||actions.busy || berryAuto.busy || autoOfflineHold || bossPadHold) { $('pc-offline-message').textContent = '请等待当前按钮操作确认完成后再打开'; return; }
    if (!window.PCG_OFFLINE_LAUNCHER.open()) { $('pc-offline-message').textContent = '预测窗被浏览器拦截，请允许本网站弹出窗口'; return; }
    manualOfflineHold = offlineHold = true; padding?.meter?.interrupt?.('offline'); runner?.cancel(); padding?.cancel(); pace.reset();
    $('pc-offline-message').textContent = '已暂停进图与续吃。等规则准备完成后关闭游戏标签。关闭预测窗或刷新游戏页可自动恢复。';
  };
  const paintOfflineFocus=save=>{const T=window.PCG_OFFLINE_TARGET,t=save&&T?.describe(save),cfg=offlineAutoCfg(),auto=save&&window.PCG_OFFLINE_AUTO_V2_API?.todaySummary?.(save),sweep=save&&window.PCG_LEGEND_SWEEP_API?.todaySummary?.(window.PCG_BERRIES.scope(save));return UI.renderOfflineFocus($,{target:t,stage:T?.stages?.[t?.stage],name:t&&(window.PCG_MON_VISUALS?.name(t.id)||'#'+t.id),challenge:T?.challenge(t),auto,sweep,...cfg,on:offlinePrefsReady&&offlinePrefsScope===window.PCG_TODAY_OVERVIEW.account(save)&&cfg.on,ready:offlinePrefsReady&&offlinePrefsScope===window.PCG_TODAY_OVERVIEW.account(save)});};
  const selectOfflineMode = mode => {
    const manual = mode !== 'auto';
    $('pc-offline-tab-manual').classList.toggle('on', manual);
    $('pc-offline-tab-auto').classList.toggle('on', !manual);
    $('pc-offline-tab-manual').setAttribute('aria-selected', String(manual));
    $('pc-offline-tab-auto').setAttribute('aria-selected', String(!manual));
    $('pc-offline-manual-view').hidden = !manual;
    $('pc-offline-auto-view').hidden = manual;

  };
  $('pc-offline-tab-manual').onclick = () => selectOfflineMode('manual');
  $('pc-offline-tab-auto').onclick = () => selectOfflineMode('auto');
  const offlineAutoCfg = () => {
    const cut = Math.max(1, Math.min(120, Number($('pc-offline-auto-cut').value) || 8));
    const rawLimit = String($('pc-offline-auto-limit').value ?? '').trim(), value = Number(rawLimit);
    const limit = Math.max(0, Math.min(500, Math.floor(rawLimit && Number.isFinite(value) ? value : 100)));
    const winRate = currentWinRate;
    return { on: $('pc-offline-auto-v2').checked, cutMs: cut * 60000, limit, winRate,
      borrow: $('pc-sweep-borrow').checked, autoBan: $('pc-sweep-ban').checked };
  };
  const offlineScope=()=>window.PCG_TODAY_OVERVIEW.account(window.PCG_SAVE.read(true));
  let offlinePrefsReady=false,offlinePrefsFlight=null,offlinePrefsRetryAt=0,offlinePrefsScope=null,offlinePrefsSeq=0;
  const applyOfflinePrefs=cfg=>{
    const box=$('pc-offline-auto-v2'),status=$('pc-auto-state');box.checked=cfg.on===true;box.disabled=false;
    status.textContent=cfg.on?'已启用':cfg.needsAuthorization?'请重新授权':'未启用';status.dataset.on=String(box.checked);
    if(box.nextElementSibling)box.nextElementSibling.textContent=cfg.on?'停止自动抓取':'启用自动抓取';
    $('pc-offline-auto-cut').value=Math.round(cfg.cutMs/60000);$('pc-offline-auto-limit').value=cfg.limit;
    $('pc-sweep-borrow').checked=cfg.borrow!==false;$('pc-sweep-ban').checked=cfg.autoBan!==false;
    currentWinRate=cfg.winRate;for(const b of getWinrateBtns())b.setAttribute('aria-pressed',String(Number(b.dataset.winrate)===currentWinRate));
  };
  const saveOfflineAutoCfg = async (intent=null) => {
    const scope=offlineScope(),seq=++offlinePrefsSeq,api=window.PCG_OFFLINE_AUTO_V2_API;
    if(!offlinePrefsReady||!scope||scope!==offlinePrefsScope){void loadOfflinePrefs();return false;}
    if(intent!==null)$('pc-auto-state').textContent=intent?'正在核实启用…':'正在停止…';
    try{const prefs=offlineAutoCfg(),cfg=await (intent===null?api.configure(prefs,scope):api.setOn(intent,prefs,scope));
      if(scope!==offlineScope()||seq!==offlinePrefsSeq||cfg?.scope!==scope)return false;
      applyOfflinePrefs(cfg);updateUI();return intent===null||cfg.on===intent;
    }catch(error){if(scope===offlineScope()&&seq===offlinePrefsSeq){offlinePrefsReady=false;$('pc-offline-auto-v2').disabled=true;$('pc-auto-state').textContent='设置保存待核实';$('pc-offline-message').textContent=String(error?.message||'请重新核对设置').slice(0,160);}return false;}
  };
  $('pc-offline-auto-v2').onchange = () => { saveOfflineAutoCfg($('pc-offline-auto-v2').checked===true); };
  const REGIONS = { kanto: '关都', johto: '城都', hoenn: '丰缘', sinnoh: '神奥', unova: '合众', kalos: '卡洛斯' };
  const REG_ORDER = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos'];
  // 胜率阈值：按钮组替代数字输入
  let currentWinRate = 75;
  const getWinrateBtns = () => {
    const g = $('pc-offline-winrate-group');
    return g ? [...g.querySelectorAll('.pc-winrate-btn')] : [];
  };
  const bindWinrateBtns = () => {
    for (const btn of getWinrateBtns()) {
      btn.onclick = () => {
        if (window.PCG_LEGEND_SWEEP_API?.sweeping) return;
        currentWinRate = Number(btn.dataset.winrate) || 75;
        for (const b of getWinrateBtns()) b.setAttribute('aria-pressed', String(b === btn));
        saveOfflineAutoCfg();
        updateSweepStartLabel();
      };
    }
  };
  bindWinrateBtns();
  const SWEEP_SEL_KEY = 'pcg.sweepLegends.v1';
  const sweepSelectedLegends = new Set();let sweepSelectionReady=false,sweepSelectionFlight=null,sweepSelectionRetryAt=0,sweepSelectionRevision=0;
  const saveSweepSelection = () => {
    sweepSelectionRevision++;sweepSelectionReady=true;try { chrome.storage.local.set({ [SWEEP_SEL_KEY]: [...sweepSelectedLegends] }); } catch {}
  };
  const loadSweepSelection = () => {if(sweepSelectionReady||sweepSelectionFlight||Date.now()<sweepSelectionRetryAt)return sweepSelectionFlight;const rev=sweepSelectionRevision;return sweepSelectionFlight=(async()=>{
    try {
      const arr = (await chrome.storage.local.get(SWEEP_SEL_KEY))[SWEEP_SEL_KEY];
      if(rev!==sweepSelectionRevision)return;if (Array.isArray(arr)) { sweepSelectedLegends.clear(); for (const k of arr) if (typeof k === 'string') sweepSelectedLegends.add(k); }sweepSelectionReady=true;updateSweepStartLabel();if(catchableItems.length)renderSweepList($('pc-offline-catchable-list'));
    } catch {sweepSelectionRetryAt=Date.now()+1500;}
  })().finally(()=>{sweepSelectionFlight=null;});};
  function updateSweepStartLabel() {
    $('pc-sweep-ban').disabled = $('pc-sweep-borrow').disabled = !!(window.PCG_LEGEND_SWEEP_API?.sweeping||window.PCG_LEGEND_SWEEP_API?.pending);
    const btn = $('pc-offline-sweep');
    if (!btn || window.PCG_LEGEND_SWEEP_API?.sweeping) return;if(window.PCG_LEGEND_SWEEP_API?.pending){btn.textContent='停止扫荡（等待中）';btn.classList.toggle('stop',true);btn.disabled=false;return;}btn.classList.toggle('stop',false);
    const supported = catchableItems.filter(it => !it.unsupported);
    const total = supported.filter(it => sweepSelectedLegends.has(String(it.id))).length;
    $('pc-sweep-count').textContent = '已选 ' + total + ' / ' + supported.length;
    btn.textContent = total ? `一键扫荡（已选 ${total} · 胜率 ≥ ${currentWinRate}%）` : '请先勾选扫荡目标';
    btn.disabled = !total;
  }
  let catchableItems = [];
  let pendingCatchable = null;
  function refreshCatchable() {
    if (!pendingCatchable) pendingCatchable = readCatchable().finally(() => { pendingCatchable = null; });
    return pendingCatchable;
  }
  const readCatchable = async () => {
    const list = $('pc-offline-catchable-list');
    catchableItems = [];
    updateSweepStartLabel();
    list.textContent = '正在加载配队引擎并读取神兽列表…';
    try {
      const projection = window.PCG_NATIVE_NAVIGATION?.legendProjection?.();
      const engine = window.PCG_WASM_ENGINE;
      if (!projection || !Array.isArray(projection.rows) || (projection.normal===null&&projection.chroma===null)) throw Error('游戏神兽资格尚未同步，请稍后重试');
      const states = projection.rows,native=states.length>0&&states.every(x=>x.nativeAdvice===true);
      if(!engine&&!native)throw Error('配队引擎尚未就绪');
      const fights=native?[]:await Promise.race([engine.call('list'),new Promise((_,reject)=>setTimeout(()=>reject(Error('配队目录超时')),30000))]);
      if(!native&&!fights?.length)throw Error('游戏区域或配队目录为空，请刷新重试');
      catchableItems = window.PCG_LEGEND_SWEEP_API.catalog(states, fights);
      for (const key of sweepSelectedLegends) {
        if (!catchableItems.some(it => !it.unsupported && String(it.id) === key)) sweepSelectedLegends.delete(key);
      }
      saveSweepSelection();
      if (!catchableItems.length) { list.textContent = projection.normalUnknown||projection.chromaUnknown ? '部分神兽资格尚待同步，请稍后刷新' : '当前没有可抓的神兽'; updateSweepStartLabel(); return; }
      // 按地区分组渲染
      renderSweepList(list);
      return true;
    } catch (e) {
      list.textContent = '读取失败：' + (e && e.message ? e.message : e);
      return false;
    }
  };
  // 阶段状态 badge
  function stageBadge(it) {
    if (it.unsupported) return '暂无配队数据';
    if (it.megaZone) return it.chroma ? '超级异色' : '超级捕获';
    if (it.chroma) return '异色团战';
    if (it.chromaStage === 1) return '闪光挑战';
    if (it.normal) return '普通';
    if (it.state && it.state !== 'open' && it.state !== 'done') return '暂不可打';
    return '精英挑战';
  }
  function renderSweepList(list) {
    const byReg = new Map();
    for (const it of catchableItems) {
      const r = it.region || '_unknown';
      if (!byReg.has(r)) byReg.set(r, []);
      byReg.get(r).push(it);
    }
    // 按地区排序
    const sortedRegs = [...byReg.keys()].sort((a, b) => {
      const ia = REG_ORDER.indexOf(a), ib = REG_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    const frag = document.createDocumentFragment();
    for (const regKey of sortedRegs) {
      const items = byReg.get(regKey);
      const regName = REGIONS[regKey] || (regKey === '_unknown' ? '其他' : regKey);
      const box = document.createElement('div');
      box.className = 'pc-sweep-reg-box';
      // 地区标题行
      const head = document.createElement('div');
      head.className = 'pc-sweep-reg-head';
      const usable = items.filter(it => !it.unsupported);
      const allChecked = () => usable.length && usable.every(it => sweepSelectedLegends.has(String(it.id)));
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.disabled = !usable.length;
      const updateRegionLabel = () => { toggleBtn.textContent = allChecked() ? '取消本区' : '全选本区'; }; updateRegionLabel();
      toggleBtn.onclick = () => {
        const remove = allChecked();
        for (const it of usable) {
          const key = String(it.id);
          if (remove) sweepSelectedLegends.delete(key);
          else sweepSelectedLegends.add(key);
        }
        saveSweepSelection();
        renderSweepList(list);
      };
      head.append(Object.assign(document.createElement('span'), { textContent: regName + '（' + items.length + '）' }), toggleBtn);
      box.append(head);
      // chip 容器
      const chips = document.createElement('div');
      chips.className = 'pc-sweep-chips';
      for (const it of items) {
        const key = String(it.id);
        const checked = sweepSelectedLegends.has(key);
        const locked = it.unsupported;
        const label = document.createElement('label');
        label.className = 'pc-sweep-chip' + (checked ? ' is-checked' : '') + (locked ? ' is-locked' : '');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = checked;
        cb.disabled = locked;
        cb.onchange = () => {
          if (cb.checked) sweepSelectedLegends.add(key);
          else sweepSelectedLegends.delete(key);
          saveSweepSelection();
          updateSweepStartLabel(); updateRegionLabel();
          label.classList.toggle('is-checked', cb.checked); // 单只变更不重建列表，保留焦点
        };
        const nm = it.name || (window.PC_DATA && window.PC_DATA[it.foe] && window.PC_DATA[it.foe].n) || ('#' + it.foe);
        const shortName = nm.replace(/\s*\(Lv\.\d+\).*$/, '').trim();
        const badge = stageBadge(it);
        label.append(cb, Object.assign(document.createElement('span'), { textContent: shortName }), Object.assign(document.createElement('small'), { textContent: badge }));
        chips.append(label);
      }
      box.append(chips);
      frag.append(box);
    }
    if (!catchableItems.length) frag.append(Object.assign(document.createElement('span'), { textContent: '所有神兽均已捕获异色', className: 'pc-sweep-hint' }));
    list.replaceChildren(frag);
    updateSweepStartLabel();
  }
  if ($('pc-offline-list-refresh')) $('pc-offline-list-refresh').onclick = () => refreshCatchable();
  // 全选/清空按钮
  if ($('pc-offline-sweep-all')) $('pc-offline-sweep-all').onclick = () => {
    for (const it of catchableItems) if (!it.unsupported) sweepSelectedLegends.add(String(it.id));
    saveSweepSelection();
    const list = $('pc-offline-catchable-list');
    if (catchableItems.length) renderSweepList(list);
    updateSweepStartLabel();
  };
  if ($('pc-offline-sweep-clear')) $('pc-offline-sweep-clear').onclick = () => {
    sweepSelectedLegends.clear();
    saveSweepSelection();
    const list = $('pc-offline-catchable-list');
    if (catchableItems.length) renderSweepList(list);
    updateSweepStartLabel();
  };
  $('pc-offline-sweep').onclick = async () => {
    const api = window.PCG_LEGEND_SWEEP_API;
    if (!api) { $('pc-offline-message').textContent = '扫荡引擎未加载'; return; }
    // 扫荡中 → 停止
    if (api.sweeping || api.pending) {
      await api.stop();
      $('pc-offline-message').textContent = '已请求停止扫荡，等待当前步骤结束…';updateSweepStartLabel();
      return;
    }
    // 只扫本次点击时同一账号勾选的目标。
    const requestScope=offlineScope();
    if (!requestScope||await refreshCatchable() === false) { $('pc-offline-message').textContent = '刷新失败，请查看扫荡目标区'; return; }
    if(requestScope!==offlineScope())return;
    const selectedItems = catchableItems.filter(it => !it.unsupported && sweepSelectedLegends.has(String(it.id)));
    if (!selectedItems.length) {
      if (!catchableItems.length) { $('pc-offline-message').textContent = '没有可抓的神兽'; return; }
      $('pc-offline-message').textContent = '请先勾选至少一个扫荡目标'; return;
    }
    if (!window.PCG_OFFLINE_AUTO_V2_API) { $('pc-offline-message').textContent = '自动版引擎未加载'; return; }
    // 开启自动版 + 扫荡
    if(!await saveOfflineAutoCfg(true)||requestScope!==offlineScope())return;
    api.setSweepList(selectedItems);
    const winRate = currentWinRate;
    const cutMs = Math.max(1, Math.min(120, Number($('pc-offline-auto-cut').value) || 8)) * 60000;
    $('pc-sweep-ban').disabled = $('pc-sweep-borrow').disabled = true;
    $('pc-sweep-skips').hidden = true;
    $('pc-offline-sweep').textContent = '停止扫荡';
    $('pc-offline-sweep').classList.add('stop');
    $('pc-offline-sweep').disabled = false;
    try {
      const r = await api.sweep(prog => {
        $('pc-offline-message').textContent = '扫荡 [' + (prog.index + 1) + '/' + prog.total + '] ' + prog.label + '：' + prog.status;
      }, winRate, cutMs, offlineAutoCfg());
      $('pc-offline-message').textContent = sweepResult(r);
    } catch (error) {
      $('pc-offline-message').textContent = '扫荡已停止：' + (error.message || error);
    } finally {
      $('pc-offline-sweep').classList.remove('stop');
      updateSweepStartLabel();
    }
  };
  $('pc-offline-auto-cut').onchange = () => { saveOfflineAutoCfg(); };
  $('pc-offline-auto-limit').onchange = () => { $('pc-offline-auto-limit').value = String(offlineAutoCfg().limit); saveOfflineAutoCfg(); };
  $('pc-sweep-ban').onchange = $('pc-sweep-borrow').onchange = () => { saveOfflineAutoCfg(); };
  function sweepResult(r) {
    if (!r.ok) return (r.waiting?'扫荡等待：':'扫荡失败：') + r.reason;
    const details = $('pc-sweep-skips');
    details.hidden = !r.skips?.length;
    details.querySelector('summary').textContent = '跳过记录（' + r.skipped + '）';
    details.querySelector('ol').replaceChildren(...(r.skips || []).map(textContent => Object.assign(document.createElement('li'), { textContent })));
    return '扫荡' + (r.stopped ? '已停止' : '结束') + '，捕获 ' + r.done + '，跳过 ' + r.skipped + (r.lastSkip ? ' · ' + r.lastSkip : '');
  }
  let sweepRestorePending = false;
  // 自动版先完成原生结算，再恢复持久化队列；不依赖用户重新打开面板。
  const restoreSweep = async () => {
    const api = window.PCG_LEGEND_SWEEP_API;
    void loadOfflinePrefs();void loadSweepSelection();if (!riskAccepted()||window.PCG_BOSS_PAD_ACTIVE||sweepRestorePending || !api?.resume || api.restoreIdle || api.sweeping || window.PCG_OFFLINE_AUTO_V2_API?.busy) return;
    const save = window.PCG_SAVE.read(true);
    if (!save?.trainer?.id || !document.querySelector('#screen-adventure.active,button[data-screen].active') ||
      [...document.querySelectorAll('.title-fx,.sleep-fx,.modal')].some(el => el.getClientRects().length)) return;
    sweepRestorePending = true;
    try {
      const r = await api.resume(prog => {
        $('pc-sweep-ban').disabled = $('pc-sweep-borrow').disabled = true;
        $('pc-offline-sweep').textContent = '停止扫荡';
        $('pc-offline-sweep').classList.add('stop');
        $('pc-offline-sweep').disabled = false;
        $('pc-offline-message').textContent = '扫荡 [' + (prog.index + 1) + '/' + prog.total + '] ' + prog.label + '：' + prog.status;
      });
      if (r?.ok||r?.waiting) $('pc-offline-message').textContent = sweepResult(r);
    } catch (error) {
      $('pc-offline-message').textContent = '扫荡恢复待核实：' + (error.message || error);
    } finally {
      sweepRestorePending = false;
      if (!api.sweeping) { $('pc-offline-sweep').classList.remove('stop'); updateSweepStartLabel(); }
    }
  };
  const loadOfflinePrefs=()=>{
    const scope=offlineScope(),box=$('pc-offline-auto-v2'),status=$('pc-auto-state');
    if(scope!==offlinePrefsScope){offlinePrefsSeq++;offlinePrefsReady=false;offlinePrefsScope=scope;offlinePrefsRetryAt=0;box.checked=false;box.disabled=true;status.dataset.on='false';status.textContent=scope?'正在恢复账号设置':'等待确认当前账号';}
    if(!scope||offlinePrefsReady||offlinePrefsFlight||Date.now()<offlinePrefsRetryAt)return offlinePrefsFlight;
    box.disabled=true;status.textContent='正在恢复设置';const seq=offlinePrefsSeq;
    return offlinePrefsFlight=(async()=>{try{
      const api=window.PCG_OFFLINE_AUTO_V2_API;if(!api?.readPreferences)throw Error('等待离线引擎');
      const cfg=await api.readPreferences(scope);if(seq!==offlinePrefsSeq||scope!==offlineScope()||cfg?.scope!==scope)return;
      applyOfflinePrefs(cfg);offlinePrefsReady=true;
    }catch{if(seq===offlinePrefsSeq&&scope===offlineScope()){status.textContent='恢复设置待重试';offlinePrefsRetryAt=Date.now()+1500;}return;}
    await loadSweepSelection();updateSweepStartLabel();
    })().finally(()=>{offlinePrefsFlight=null;});};void loadOfflinePrefs();
  function resumeOnline() {
    if (!manualOfflineHold) return;
    manualOfflineHold = false; offlineHold = autoOfflineHold || bossPadHold; if (offlineHold) return;
    runner?.cancel(); padding?.cancel(); routingCache = null;
    $('pc-offline-message').textContent = '已恢复在线操作。游戏弹窗关闭后，按当前账号和背包的设置继续。';
  }
  $('pc-offline-resume').onclick = () => { resumeOnline(); updateUI(); };
  function chooseTarget(s, targetK, contextKey, tier, save, base, manual = false, fromReservation = false) {
    tier=window.PCG_ROAD_SHINY.tierAt(save,targetK,tier);if(tier<0)return false;if(!manual&&!fromReservation){const row=window.PCG_ROAD_DISPLAY_PLAN.autoRows([s],base,window.PCG_SHINY_INVENTORY.create(save))[0];if(!row)return false;s=row;}
    // 已确认进图的本轮只能等待结算，手选不能撤销落点事实。
    if (manual && track?.restarted && track.scope === window.PCG_BERRIES.scope(save) && window.PCG_TRACKING_CONTROLLER.round(track, save, base) !== 'ended') {
      $('pc-selection-note').textContent = '已进图，本轮结算前不能切换目标';
      journal.record('control', $('pc-selection-note').textContent, track, save);
      return false;
    }
    if (!fromReservation && reservation.active) { if (reservation.locked) return false; reservation.complete(); }
    runner?.cancel(); padding?.cancel(); reselect.reset();
    $('pc-selection-note').textContent = '';
    routingCache = null;
    berryOpportunity = null; opportunityScanKey = '';
    if (manual && padding?.returner.active) padding.returner.cancel('用户已手动选择新目标'); const original = track?.scope === window.PCG_BERRIES.scope(save) && Number.isInteger(track.returnChapter) ? track.returnChapter : save.adv?.chapter;
    const route = window.PCG_ROUTING.selectRoute(s, base, true) || window.PCG_ROUTING.selectRoute(s, base) || s;
    track = { ...s, ...route, entries: route.entries || [s.entryK], K: targetK, contextKey, tier, restarted: false,
      scope: window.PCG_BERRIES.scope(save), returnChapter: original, lastBase: base, manual, fixedTarget:fromReservation&&reservation.record?.fixedTarget===true,allowRandom:fromReservation&&reservation.record?.allowRandom===true };
    track.deferred = !track.natural && track.safe && track.entryK - base > (runner?.lead || 5);
    track.captureBefore = window.PCG_CAPTURE_OUTCOME.snapshot(save, track);
    if (!track.safe) { track.riskPaused = true; track.origin = window.PCG_TRACKING_CONTROLLER.anchor(save, base); }
    hasChosenTarget = true; displayPlan.reset();
    if (cancelFollowVisible) { cancelFollowVisible = false; roadPrefs.remember(); }
    if (manual && (!fromReservation || !reservation.record?.keys.length)) roadBrowser.selected(targetK, base, s.id);
    return true;
  }
  $('pc-auto-track').checked = autoTrack;
  $('pc-road-scope').value = candidateScope;
  $('pc-auto-track').onchange = e => { autoTrack = e.target.checked;if(autoTrack&&reservation.record?.fixedTarget&&reservation.record.paused)autoTrack=e.target.checked=false;roadMode=reservation.record?.fixedTarget?'fixed':autoTrack?'automatic':'idle'; if(autoTrack&&!reservation.record?.fixedTarget)reservation.clearOneTimeTrack(); runner?.cancel(); padding?.cancel(); pace.reset();
    journal.record('control', autoTrack ? '已开启自动追踪' : '已手动关闭自动追踪', track, readTargetBerry()); updateUI(); };
  const reselectPrefs = window.PCG_ROAD_PREFERENCES.reselect({ get: () => ({ enabled: autoReselect, seconds: Number($('pc-reselect-seconds').value) }),
    reset: () => reselect.reset(), changed: updateUI, apply: value => {
      autoReselect = $('pc-auto-reselect').checked = value.enabled === true;
      $('pc-reselect-seconds').value = String(Math.min(300, Math.max(5, Number(value.seconds) || 30)));
    } });
  const restoreReselect = save => reselectPrefs.sync(save);
  const rememberReselect = () => reselectPrefs.remember();
  $('pc-auto-reselect').onchange = e => { autoReselect = e.target.checked; rememberReselect(); };
  $('pc-reselect-seconds').onchange = e => { e.target.value = Math.max(5, Math.min(300, Math.round(Number(e.target.value) || 30))); rememberReselect(); };
  $('pc-road-scope').onchange = (e) => {
    candidateScope = UI.normalizeScope(e.target.value);
    updateUI();
  };
  $('pc-target-capture').onchange = e => { targetCapture = e.target.checked; targetBerryFeedback = ''; updateUI(); };
  $('pc-target-shiny').onchange = e => { targetShiny = e.target.checked; targetBerryFeedback = ''; updateUI(); };
  UI.bindBerryMode($, (auto, previewing) => {
    trackBerry = auto; previewOnly = !auto;
    if (!auto) targetCapture = targetShiny = false;
    berryOpportunity = null; opportunityScanKey = ''; targetBerryFeedback = ''; updateUI();
  });
  $('pc-show-all').onchange = e => { showAll = e.target.checked; updateUI(); };
  const queryInput=$('pc-road-search'),browseInput=$('pc-road-browse-search'),queryScope=()=>window.PCG_BERRIES.scope(readTargetBerry()),goal=()=>Math.min(99,Math.max(1,Math.floor(Number($('pc-road-query-count')?.value)||1)));
  if(browseInput)roadBrowser.bindSearch(queryScope);
  (browseInput||queryInput).oninput = e => { if(browseInput||!$('pc-road-suggestions')){candidateName=e.target.value;$('pc-list').scrollTop=0;updateUI(null,false,!!browseInput);}else roadBrowser.localInput(e.target.value,queryScope()); };
  if(!browseInput)queryInput.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault?.();$('pc-road-find').onclick?.();}};
  if($('pc-road-auto-name'))$('pc-road-auto-name').oninput=e=>{autoName=String(e.target.value||'');updateUI(null,false,!!browseInput);};if($('pc-road-auto-tier'))$('pc-road-auto-tier').onchange=e=>{autoTier=e.target.value||'all';updateUI(null,false,!!browseInput);};$('pc-road-rarity').onchange = e => { candidateTier = e.target.value; $('pc-list').scrollTop = 0; updateUI(null,false,!!browseInput); };
  $('pc-road-sort').onchange = e => { candidateSort = e.target.value; updateUI(null,false,!!browseInput); }; if($('pc-road-browse-sort'))$('pc-road-browse-sort').onchange=e=>{browseSort=['dex','near','rarity'].includes(e.target.value)?e.target.value:'dex';$('pc-list').scrollTop=0;updateUI(null,false,!!browseInput);};if($('pc-road-browse-scope'))$('pc-road-browse-scope').onchange=e=>{browseScope=UI.normalizeScope(e.target.value);$('pc-list').scrollTop=0;updateUI(null,false,!!browseInput);};
  const clearBrowse=()=>{candidateName='';candidateTier='all';(browseInput||queryInput).value='';$('pc-road-rarity').value='all';$('pc-list').scrollTop=0;updateUI(null,false,!!browseInput);};
  $('pc-road-filter-clear').onclick=browseInput?()=>roadBrowser.clearQuery():clearBrowse;if($('pc-road-browse-clear'))$('pc-road-browse-clear').onclick=clearBrowse;
  const retryTarget=()=>reservation.record?.paused||track?.failure&&(!autoTrack||reservation.locked||!autoReselect)?(reservation.record||track):null;
  const syncRoadActions=()=>{const target=reservation.record||track,actions=$('pc-road-task-actions'),pause=$('pc-road-task-pause'),stop=$('pc-road-task-stop');const recordButton=$('pc-road-stop-record');if(recordButton){recordButton.hidden=!target;recordButton.onclick=()=>{if(target?.scope===queryScope()){journalUI.focusRound?.(target.id,target.K);window.PCG_ROAD_VIEW?.openJournal?.(recordButton);}};}if(actions){actions.dataset.taskKey=target?[target.scope,target.id,target.K].join(':'):autoTrack?'automatic':'';actions.dataset.targetName=target?.name||window.PC_DATA?.[target?.id]?.n||'';actions.hidden=!target&&!autoTrack;actions.dataset.running=String(!!autoTrack);actions.dataset.mode=reservation.record?.fixedTarget?'fixed':roadMode;}if(pause){pause.textContent=autoTrack?'暂停追踪':'继续追踪';pause.disabled=!autoTrack&&(!target||!!reservation.record?.paused||!!track?.failure);}if(pause&&retryTarget()?.id){pause.disabled=false;pause.textContent='重新找'+(window.PC_DATA?.[retryTarget().id]?.n||'这只');pause.title='重新查找当前精灵，仅预览，不自动恢复';}else if(pause)pause.title='暂停保留目标，继续后仍追当前目标';if(stop){stop.disabled=!target&&!autoTrack;stop.textContent=target?'确认取消':'确认停止';}const ch=$('pc-road-task-change');if(ch){ch.disabled=!!(track?.restarted||reservation.record?.armed||reservation.record?.entered||runner?.critical||targetBerryBusy||berryAuto.busy||roadRecovery.blocked);ch.title=ch.disabled?'本轮操作或结算待核对，暂不能换目标':'查找新目标，未确认前仍保留原任务';}const cancel=$('pc-road-task-more'),confirmMessage=$('pc-road-task-confirm-message');if(cancel){cancel.disabled=!target&&!autoTrack;cancel.textContent=target?'停止追踪':'停止补图鉴';}if(confirmMessage)confirmMessage.textContent=target?(track?.restarted||reservation.record?.armed||reservation.record?.entered||roadRecovery.blocked?'停止自动追踪；已提交或待核实的本轮记录保留。':'停止追踪并清除当前目标。'):'确认停止自动补图鉴？';window.PCG_ROAD_VIEW?.refreshSettings?.();}; const pauseTask=()=>{autoTrack=$('pc-auto-track').checked=false;runner?.cancel();padding?.cancel();paddingUI.stopLearning();pace.reset();roadPrefs.remember();updateUI();}; if($('pc-road-task-pause'))$('pc-road-task-pause').onclick=()=>{if(retryTarget()?.id&&window.PCG_ROAD_VIEW?.current!=='settings'){const target=retryTarget();if(target.scope===queryScope()){if(autoTrack)pauseTask();roadBrowser.selectExact(target.id,target.scope);}}else if(autoTrack)pauseTask();else if(track&&!track.failure&&!reservation.record?.paused||reservation.active&&!reservation.record?.paused){enableForSelection();updateUI();}};if($('pc-road-task-stop'))$('pc-road-task-stop').onclick=()=>{pauseTask();if(track?.restarted||reservation.record?.armed||reservation.record?.entered||roadRecovery.blocked)return;if(!reservation.cancel()&&!track?.restarted){cancelFollowVisible=!!track;track=null;hasChosenTarget=false;roadMode='idle';roadPrefs.remember();updateUI();}};if($('pc-road-auto-recommend'))$('pc-road-auto-recommend').onclick=()=>{if(reservation.record?.fixedTarget)return;roadMode='automatic';roadBrowser.recommend();enableForSelection();cancelFollowVisible=false;hasChosenTarget=false;updateUI();};
  const roadPrefs = window.PCG_ROAD_PREFERENCES.bind({ get: $, changed: updateUI,
    read: () => ({ autoTrack, roadMode, filterDex: true, includeNonBonusForms: candidateScope !== "bonus", candidateScope, candidateSort, browseSort,browseScope,autoName,autoTier,candidateTier, candidateName, showAll, trackBerry, previewOnly, targetCapture, targetShiny,
      details: $('pc-show-details').checked, padding: paddingUI.settings(), browse: roadBrowser.snapshot,recentSearches:roadBrowser.recent,savedSearch:roadBrowser.savedQuery,reservation: reservation.record, cancelFollowVisible }),
    apply: value => {
      roadBrowser.restore(value.browse,value.recentSearches,value.savedSearch); reservation.restore(value.reservation); cancelFollowVisible = value.cancelFollowVisible === true;
      roadMode=value.reservation?.fixedTarget?'fixed':value.roadMode||'idle';autoTrack=$('pc-auto-track').checked=value.autoTrack===true&&(!browseInput||roadMode!=='idle')&&!value.reservation?.paused;
      candidateScope = $('pc-road-scope').value = UI.normalizeScope(value.candidateScope);
      candidateSort = $('pc-road-sort').value = value.candidateSort; browseSort=['dex','near','rarity'].includes(value.browseSort)?value.browseSort:'dex';browseScope=UI.normalizeScope(value.browseScope??'all');if($('pc-road-browse-sort'))$('pc-road-browse-sort').value=browseSort;if($('pc-road-browse-scope'))$('pc-road-browse-scope').value=browseScope;
      candidateTier = $('pc-road-rarity').value = value.candidateTier || 'all'; candidateName = (browseInput||queryInput).value = value.candidateName || '';if(browseInput){queryInput.value='';autoName=String(value.autoName||'');autoTier=value.autoTier||'all';if($('pc-road-auto-name'))$('pc-road-auto-name').value=autoName;if($('pc-road-auto-tier'))$('pc-road-auto-tier').value=autoTier;}
      showAll = $('pc-show-all').checked = value.showAll;
      trackBerry = value.trackBerry; previewOnly = !trackBerry;
      targetCapture = $('pc-target-capture').checked = value.targetCapture;
      targetShiny = $('pc-target-shiny').checked = value.targetShiny;
      $('pc-show-details').checked = value.details;
      $('pc-track-berry').setAttribute('aria-pressed',String(trackBerry)); $('pc-track-berry').textContent=trackBerry?'智能用果：开':'智能用果：关';
      $('pc-extra-fruit').hidden = !trackBerry;
      paddingUI.restore(value.padding); fastPadding = value.padding.enabled;
      routingCache = null;
    } });
  const buildRouting = (save, base, K, engine, odds, tier) =>
    window.PCG_ROAD_DISPLAY_PLAN.buildRouting(routingCache ||= new Map(), save, base, K, engine, odds, tier);
  const planNext = (save, base, scan, engine, odds, ignoreCurrent = false, inventoryFor) => window.PCG_ROAD_DISPLAY_PLAN.planNext({
    save, base, scan, odds, ignoreCurrent, track, nearFilter:candidateSort==='near'||autoFilter().name||autoFilter().tier!=='all'?autoFilter():null, includeNonBonusForms: candidateScope, allowFallback:autoTrack&&roadMode==='automatic'&&!roadBrowser.active&&!roadBrowser.inspecting&&!cancelFollowVisible&&!reservation.active&&!track?.fixedTarget&&!track?.manual, inventoryFor, routingFor: hit => buildRouting(save, base, base + hit.gap, engine, odds, hit.tier) });
  function chapterName(chId) {
    const raw = (window.PC_CATCH.ch[chId] && window.PC_CATCH.ch[chId].n) || ('第 ' + (chId + 1) + ' 章');
    return zhChapterMap[raw] || raw;
  }
  let noteUntil = 0; const enableForSelection=()=>{roadMode=reservation.record?.fixedTarget?'fixed':'automatic';if(!autoTrack){autoTrack=$('pc-auto-track').checked=true;$('pc-auto-track-label').textContent='本次追踪';pace.reset();journal.record('control','已为本次选择开启追踪',track,readTargetBerry());roadPrefs.remember();}};
  function updateUI(selection = null, periodic = false, browseOnly = false) {
    const note=$('pc-selection-note'), paintRoad = !periodic || activeTab === 'road' && !$('pc-panel').hidden && !document.hidden; today.pulse();
    if(!browseOnly){if (activeTab === 'dex' && !$('pc-panel').hidden && !document.hidden) dexOverview.pulse();
    if (activeTab === 'growth' && !$('pc-panel').hidden && !document.hidden) growthCenter?.pulse(); nurseryTask.tick(); natureUI?.pulse(); rankDetail?.pulse(); pulseTradeNotice();
    $('pc-auto-track-label').textContent=reservation.record?.oneTimeTrack&&autoTrack?'本次追踪':'自动追踪'; if (selection && (!Number.isSafeInteger(selection.id) || !Number.isSafeInteger(selection.K) || !Number.isSafeInteger(selection.base) || typeof selection.scope !== 'string')) selection = null;
    if (selection) { queuedRoadSelection = null; noteUntil = Date.now() + 5000; note.textContent = '等待实时进度或操作完成，请稍后重选'; routingCache = null; }
    else if (queuedRoadSelection && Date.now() >= queuedRoadSelection.until) { queuedRoadSelection = null; noteUntil = Date.now() + 5000; note.textContent = '等待超时，请从最新候选重新选择'; }
    else if (queuedRoadSelection) { selection = queuedRoadSelection; noteUntil = Date.now() + 5000; } else if (Date.now() >= noteUntil) note.textContent = '';
    if (manualOfflineHold && window.PCG_OFFLINE_LAUNCHER.closed) resumeOnline();
    } try {
      if (selection && !targetBerryBusy) { berryOpportunity = null; opportunityScanKey = ''; }
      const saved = window.PCG_SAVE && window.PCG_SAVE.read(true);
      let save = window.PCG_NATIVE_NAVIGATION ? window.PCG_NATIVE_NAVIGATION.read() : saved;if(!browseOnly&&autoTrack&&!offlineHold&&save&&!roadRecovery.blocked){const t=reservation.active&&!reservation.installed?reservation.paddingTrack:track,C=window.PCG_TRACKING_CONTROLLER,R=window.PCG_TRACKING_RECOVERY;if(t?.origin&&R.sourceRecoverable(t)&&!reservation.record?.armed&&!reservation.record?.entered&&Number.isSafeInteger(t.origin.accountRevision)&&(t.failure||!C.source(t,save,save.wildN))){if(actions.busy||runner?.critical||runner?.busy||padding?.busy||targetBerryBusy||berryAuto.busy){$('pc-status').textContent='赶路来源变化，等待当前操作核实';return;}const r=R.resumeSource(t,()=>window.PCG_NATIVE_NAVIGATION?.read?.(true));if(r.kind==='wait'){$('pc-status').textContent='赶路来源变化，等待实时进度重新核对';return;}if(r.save)save=r.save;if(r.kind==='replan'){if(reservation.active&&!reservation.resumeSourcePause(save,t,save.wildN))return;runner?.cancel();padding?.cancel();R.clearSourceFailure(t);C.replan(t,save);routingCache=null;journal.record('control','已核实实际赶路进度，按原目标重新规划',t,save);}}}
      taskStatus.pulse(save);if(activeTab==='offline'&&!$('pc-panel').hidden&&!document.hidden)paintOfflineFocus(save);
      if(!browseOnly){journal.sync(save);roadRecovery.sync(save);}
      if (paintRoad) {journalUI.render();const hint=$('pc-road-task-hint');if(hint){const message=UI.roadTaskHint({target:reservation.record||track,currentScope:window.PCG_BERRIES.scope(save),running:autoTrack,offline:offlineHold,save,manualCheck:roadRecovery.blocked,paddingMessage:fastPadding?padding?.message:''});hint.hidden=!message;if(hint.textContent!==message)hint.textContent=message;}}
      if(browseOnly&&(!save||!roadPrefs.ready||roadPrefs.scope!==window.PCG_BERRIES.scope(save))){$('pc-road-browse-status').textContent='正在核实当前账号候选，稍后自动刷新';return;}
      if (!save) { queuedRoadSelection = null; roadBrowser.pause('实时进度未恢复，暂停验证闪点'); window.PCG_ROAD_DIAGNOSTIC.update($); reselect.pause(); $('pc-status').innerText = '等待实时进度恢复，暂不切图'; return; }
      if(!browseOnly){restoreReselect(save); roadPrefs.sync(save);}
      if (selection?.deferred) { const live = window.PCG_ROAD_SHINY.wildBase(save); if (selection.scope !== window.PCG_BERRIES.scope(save) || !live.ready || !live.live || live.base < selection.base || live.base >= selection.K) { queuedRoadSelection = null; selection = null; note.textContent = '账号或实时闪点已变化，请重新选择'; } }
      if (!roadPrefs.ready) { if(selection&&selection.scope!==window.PCG_BERRIES.scope(save))note.textContent='账号或背包已变化，请重新选择';queuedRoadSelection = null; roadBrowser.pause(roadPrefs.issue||'正在核实当前账号设置'); window.PCG_ROAD_DIAGNOSTIC.update($);$('pc-status').innerText=roadPrefs.issue||'正在核实当前账号设置'; return; }
      if(!browseOnly)reservation.settleCaptured(save, track);syncRoadActions();
      if (!browseOnly&&updateBerries(saved || save, selection, save)) { if (paintRoad && reservation.locked) reservation.render(save, window.PCG_ROAD_SHINY.wildBase(save).base, track, autoTrack && !offlineHold, targetBerryBusy); if (selection && (berryAuto.busy || targetBerryBusy)) { const live = window.PCG_ROAD_SHINY.wildBase(save); if (selection.scope !== window.PCG_BERRIES.scope(save) || !live.ready || !live.live || live.base < selection.base || live.base >= selection.K) { queuedRoadSelection = null; note.textContent = '账号或实时闪点已变化，请重新选择'; } else if (track?.restarted && window.PCG_TRACKING_CONTROLLER.round(track, save, live.base) !== 'ended') { queuedRoadSelection = null; note.textContent = '已进图，本轮结算前不能切换目标'; } else { queuedRoadSelection = {...selection, deferred:true, until:selection.until ?? Date.now()+30000}; note.textContent = '已记下选择，树果操作完成后自动复核'; } } roadBrowser.pause(); window.PCG_ROAD_DIAGNOSTIC.update($); reselect.pause(); return; }
      if(!browseOnly)queuedRoadSelection = null; if (!paintRoad && !selection && !track && !reservation.active && (!autoTrack || offlineHold)) return;
      const RS = window.PCG_ROAD_SHINY;
      const engine = window.PCG_ENCOUNTERS.create(save);
      const scan = RS.scan(save, 100);
      if (!scan || !scan.ready) { if(!browseOnly){runner?.cancel();padding?.cancel();}if(browseOnly){$('pc-road-browse-status').textContent='候选数据未就绪，稍后自动刷新';return;}roadBrowser.pause('扫描未就绪，无法验证闪点'); window.PCG_ROAD_DIAGNOSTIC.update($); reselect.pause(); $('pc-status').innerText = scan?.why||'等待存档数据...'; return; }
      const base = scan.base;
      if(!browseOnly)pace.observe(save, autoTrack && !offlineHold && !document.hidden && !window.PCG_MAP_ACTIONS.settling(save.adv));
      const odds = window.PCG_ACTUAL_ODDS.create(save); let index; const inventoryFor = () => index ||= window.PCG_SHINY_INVENTORY.create(save); if(!browseOnly&&autoTrack&&track&&!track.manual&&!track.fixedTarget&&!track.restarted&&!track.failure&&!reservation.active&&!actions.busy&&!runner?.busy&&!runner?.critical&&!padding?.busy&&inventoryFor().roadFamily(track.id,track.chId)?.remaining===0){runner?.cancel();padding?.cancel();track=null;hasChosenTarget=false;routingCache=null;} if(!browseOnly&&track?.origin&&!track.handoffPending&&!track.landingRecoveryUsed&&!reservation.record?.armed&&!reservation.record?.entered&&!roadRecovery.blocked&&!actions.busy&&!targetBerryBusy&&!runner?.busy&&!runner?.critical&&!padding?.busy&&!padding?.returner.active)window.PCG_TRACKING_CONTROLLER.observe(track,save,base);
      if (!browseOnly&&autoTrack && !selection && track && !track.manual && !track.automaticFallback && !track.restarted && !track.failure && !track.handoffPending && !track.paddingHandedOff && !reservation.active && !offlineHold && !actions.busy && !runner?.busy && !runner?.critical && !padding?.active && !window.PCG_MAP_ACTIONS.settling(save.adv) && track.scope === window.PCG_BERRIES.scope(save) && base >= track.lastBase && base < track.K) {
        const inv = inventoryFor(); if (!UI.displayDexPass({...track, collection: inv.inspect(track.id), shinyBonusGain: inv.bonusGain(track.id)}, candidateScope)) { runner?.cancel(); padding?.cancel(); track = berryOpportunity = null; hasChosenTarget = false; displayPlan.reset(); }
      }
      const retry = browseOnly?{ready:false}:reselect.observe({ enabled: reselectPrefs.ready&&!reselectPrefs.issue&&autoReselect && autoTrack && !offlineHold && !reservation.locked, track, save, base,
        checked: window.PCG_TRACKING.evaluate(track, save, base, engine, odds),
        blocked: document.hidden || actions.busy || berryAuto.busy || window.PCG_MAP_ACTIONS.isBlocked(),
        settling: window.PCG_MAP_ACTIONS.settling(save.adv),
        seconds: Number($('pc-reselect-seconds').value) });
      if (retry.ready && !selection) routingCache = null;
      const planned = planNext(save, base, scan, engine, odds, retry.ready && !selection, inventoryFor), next = planned.next;
      const nextGap = next?.gap ?? 0, K = base + nextGap;
      const paceTarget = reservation.active ? reservation.record : track; $('pc-pace').textContent = !autoTrack ? '自动追踪已关闭' : offlineHold ? '离线预测期间暂停在线追踪' : paceTarget && paceTarget.scope !== window.PCG_BERRIES.scope(save) ? '目标账号或背包待核实，暂不估算时间' : paceTarget?.needsNext ? '正在查找同目标下一闪点，暂不估算时间' : pace.describe(paceTarget ? Math.max(0, paceTarget.K - base) : nextGap);
      const taskEta=$('pc-road-task-eta'),taskK=$('pc-road-task-k');syncRoadActions();if(taskEta){const measured=paceTarget&&$('pc-pace').textContent.match(/^实测 .*? · (预计 .+)$/);taskEta.hidden=!measured;taskEta.textContent=measured?measured[1]:'';}if(taskK)taskK.textContent=paceTarget?.needsNext?'下一闪点待核对':paceTarget&&paceTarget.scope===window.PCG_BERRIES.scope(save)&&Number.isSafeInteger(paceTarget.K)?'目标 K '+paceTarget.K.toLocaleString('zh-CN'):'目标 K 待核实';
      const routing = planned.routing;
      const shinyDex = paintRoad && window.PCG_SAVE.shinyDexIds(save), inventory = inventoryFor();
      let avail = routing.species.filter(s => odds.eligible(s.chId, next?.tier));
      // 家族说明按该行实际路线复用预测结果；同一路线只读取一次，不影响候选或排序。
      const stageCache = new Map();
      const enrich = s => {
        const actual = odds.at(s.chId);
        const captureChance = odds.captureChance(s.id, s.rate);
        const shinyGain = inventory.gain(s.id);
        const captureOutcome = window.PCG_CAPTURE_OUTCOME.evaluate(save, s, s.K ?? K, odds);
        const eta = pace.state(Math.max(0, (s.K ?? K) - base)).eta;
        if (captureOutcome.dependency && captureOutcome.berryUntil && eta &&
          captureOutcome.berryUntil <= Date.now() + eta[1] + 60000) {
          captureOutcome.note += ' · 可能在投球前到期';
        }
        const stageKey = [s.chId, s.j, s.K ?? K].join(':');
        const stageEvidence = paintRoad && window.PCG_ROUTING.stageCandidates(s); if (paintRoad && !s.natural && !stageEvidence && !stageCache.has(stageKey)) {
          const node = engine.nodes(s.chId)[s.j];
          stageCache.set(stageKey, node ? engine.predict(node, s.chId, s.K ?? K)?.candidates || [] : []);
        }
        return Object.assign({}, s, {routePlanBase:base,routePlan:(window.PCG_ROUTING.displayRoute || window.PCG_ROUTING.selectRoute)(s,base,true),
          stageCandidates: s.natural?s.stageCandidates:stageEvidence||stageCache.get(stageKey),
          denominator: actual.denominator, captureLabel: actual.captureLabel,
          captureChance: captureChance,
          shinyGain: shinyGain, shinyBonusGain: inventory.bonusGain(s.id), collection: inventory.inspect(s.id),
          captureOutcome,
          shinyPriority: shinyGain * captureChance * s.probability
        });
      };
      avail = avail.map(enrich);
      avail.forEach(s => { s.shinyPriority = window.PCG_CAPTURE_OUTCOME.priority(s); });
      avail = window.PCG_HUD_UI.sortCandidates(avail, candidateSort);
      const recoveryRows = avail, displayScope=browseInput&&roadBrowser.allMode?browseScope:candidateScope, displaySort=browseInput&&roadBrowser.allMode?browseSort:candidateSort;
      const { view, invalidBrowse, status, lookup, exact, allowRandom, lookupIds, matches } = roadBrowser.update({ base, scan, odds, K, enrich, includeNonBonusForms: displayScope, candidateName, candidateTier, showAll, scope: window.PCG_BERRIES.scope(save),
        routeFor: hit => buildRouting(save, base, base + hit.gap, engine, odds, hit.tier), lookupContext:engine.cacheKey()+'|'+save.adv?.chapter+'|'+JSON.stringify(save.adv?.capture)+'|'+Object.keys(window.PCG_BERRIES.catalog).map(k=>window.PCG_BERRIES.count(save,k)).join(','), findPreview:(hit,raw)=>nearPreview(save,hit,raw,{...opportunityOptions(),base,mode:displaySort,name:candidateName,tier:candidateTier,includeNonBonusForms:displayScope}).proposals, lookupPreview:(hit,raw,targetIds)=>nearPreview(save,hit,raw,{...opportunityOptions(),base,targetIds,inventory:inventoryFor(),includeNonBonusForms:'all',compareCapture:true,lookupExperiment:true}).proposals,
        choose: browsing => displayPlan.choose(save, base, odds, track, planned,
          () => retry.ready && !selection ? planned : planNext(save, base, scan, engine, odds, true, inventoryFor), browsing) });
      $('pc-road-browse-status').textContent = status;const targetResults=$('pc-road-target-results');if(targetResults){targetResults.hidden=!exact;if(!exact){targetResults.innerHTML='';targetResults.formGroupsMarkup=null;}} const hasDexTarget = window.PCG_ROAD_DISPLAY_PLAN.autoRows(UI.filterCandidates(avail,autoFilter()),base,inventoryFor()).some(row => UI.displayDexPass(row, candidateScope) && row.captureOutcome.state === 'catch');
      const viewFruit=paintRoad&&activeTab==='road'&&!$('pc-panel').hidden; const showPreview = (trackBerry || viewFruit) && next && berryAuto.state(save).loaded;
      const plannedFruit = showPreview && preview(save, next, avail, { ...opportunityOptions(), base,
        mode: candidateSort, ...autoFilter(), includeNonBonusForms: candidateScope });
      const authorized = trackBerry && autoTrack && !offlineHold && !track?.failure && !track?.restarted; const canStartFruit = riskAccepted() && !offlineHold && !track?.failure && !track?.restarted && roadPrefs.ready;
      let lookupPlans=paintRoad&&lookup&&view.next?nearPreview(save,view.next,view.raw,{...opportunityOptions(),base,targetIds:lookupIds,inventory:inventoryFor(),includeNonBonusForms:'all',compareCapture:true,lookupExperiment:true}).proposals:[];if(exact)lookupPlans=lookupPlans.flatMap(p=>{const r=window.PCG_ROAD_DISPLAY_PLAN.exactRow(p.track,base,allowRandom);return r?[{...p,track:r}]:[];});
      let previewRows = viewFruit && view.next && berryAuto.state(save).loaded ?
        (!lookup&&view.K === K&&!roadBrowser.allMode ? plannedFruit : visiblePreview(save, view.next, view.raw, { ...opportunityOptions(), base, mode: displaySort, name: lookup?'':candidateName, tier: lookup?'all':candidateTier, targetIds:lookupIds, includeNonBonusForms: lookup?'all':displayScope })) : null;if(exact&&previewRows)previewRows={...previewRows,proposals:lookupPlans};
      const fixedSelection=exact===true||!!browseInput&&roadMode!=='automatic';const chanceOf=window.PCG_ROAD_DISPLAY_PLAN.familyChance;const chooseFruit = proposal => {const chance=chanceOf(proposal?.track),fixed=fixedSelection||chance!==null;
        const fresh = readTargetBerry(), currentBase = window.PCG_ROAD_SHINY.wildBase(fresh).base;
        if (fixed&&autoTrack&&runner?.critical&&track?.id!==proposal?.track?.id) return fruitNotice('原目标已临近进图，等本轮结算再切换');
        if (!canStartFruit || !riskAccepted() || offlineHold || actions.busy || berryAuto.busy || targetBerryBusy || !fresh || !proposal?.track || proposal.track.K !== roadBrowser.displayK) return fruitNotice('当前无法预约，等待实时进度或本轮结算');
        const inv = window.PCG_SHINY_INVENTORY.create(fresh), id = proposal.track.id;
        const verified = window.PCG_TARGET_BERRIES.rebuildReservation(proposal, fresh, reservationOptions(true));
        if(verified?.track&&(verified.track.id!==id||verified.track.K!==proposal.track.K||!window.PCG_ROAD_DISPLAY_PLAN.acceptsManualChance(proposal.track.probability,verified.track.probability,true)))return fruitNotice('目标或形态概率已变化，请查看新方案再选');if(fixed&&!window.PCG_ROAD_DISPLAY_PLAN.exactRow(verified?.track||{},currentBase,chance!==null))return fruitNotice('目标路线已变化，请重新选择');if (!verified?.track?.safe || !['ready','waiting','confirmed'].includes(verified.state)) return fruitNotice(verified?.reason || '树果方案已变化，请重新选择'); if (!(lookup?matches(proposal.track):UI.displayDexPass({...proposal.track, collection: inv.inspect(id), shinyBonusGain: inv.bonusGain(id)}, displayScope)) || !reservation.select({...proposal,oneTimeFruit:fixed||!trackBerry, oneTimeTrack:fixed||!autoTrack,fixedTarget:fixed,goal:goal(),allowRandom:chance!==null}, fresh, currentBase)) return fruitNotice('候选已变化或本轮未结算，请重新选择');
        roadBrowser.selected(proposal.track.K,currentBase,id);queuedRoadSelection = null; enableForSelection(); fruitNotice('已锁定' + proposal.track.name + ' · 等待实际果效与路线复核'); updateUI();
      }; if (paintRoad) UI.renderPreview($('pc-preview'), previewRows?.proposals, authorized, chooseFruit, true);
      if(!browseOnly){if (reservation.active) { berryOpportunity = null; opportunityScanKey = ''; }
      else if (!authorized || cancelFollowVisible || track?.manual || track?.automaticFallback || selection || retry.ready || browsingFruit()) { berryOpportunity = null; opportunityScanKey = ''; }
      else if (plannedFruit?.best || hasDexTarget || autoFilter().name || autoFilter().tier !== 'all') {
        berryOpportunity = plannedFruit?.best || null; opportunityScanKey = '';
      } else {
        const proposalKey = engine.cacheKey() + '|' + Math.floor(Date.now() / 5000) + '|' +
          (scan.merged || []).slice(0, 3).map(h => base + h.gap).join(',') + '|' + JSON.stringify(save.items) + '|' +
          berryAuto.state(save).selected.join(',') + '|' + previewFilter();
        if (proposalKey !== opportunityScanKey) {
          opportunityScanKey = proposalKey;
          berryOpportunity = window.PCG_TARGET_BERRIES.discover(save, scan, opportunityOptions());
        }
      }
      if (berryOpportunity) berryOpportunity.filter = previewFilter();}
      avail = UI.displayDexCandidates(avail, candidateScope);
      const listOptions = { name: candidateName, tier: candidateTier, capturableOnly: !showAll };
      const displayed = view.rows(recoveryRows, enrich, roadBrowser.allMode&&displaySort==='near'?'entry':displaySort);
      const displayRows = lookup ? displayed.filter(matches).map(row=>exact?(window.PCG_ROAD_DISPLAY_PLAN.exactRow(row,base,allowRandom)||{...row,safe:false,routes:[]}):row) : UI.displayDexCandidates(displayed, displayScope);
      const fruitStock=paintRoad&&(previewRows?.proposals?.length||lookupPlans.length)?berryAuto.state(save):null,filtered = UI.filterCandidates(displayRows, lookup ? {} : listOptions), fruitRows=paintRoad?UI.fruitCandidates({proposals:previewRows?.proposals,experiments:lookupPlans,actual:filtered,save,base,authorized:canStartFruit&&!actions.busy&&!berryAuto.busy&&!targetBerryBusy,globalEnabled:trackBerry,canSpend:berryAuto.canSpend,selected:fruitStock?.selected||[],reserves:fruitStock?.loaded?Object.fromEntries(Object.keys(window.PCG_BERRIES.catalog).map(k=>[k,window.PCG_BERRIES.preference(fruitStock.prefs[k]).reserve])):{},lead:runner?.lead||5}):[],fruitMap=new Map(fruitRows.map(s=>[s.id,s]));
      const arrivalChecked = rows => {
        const head = rows.slice(0, 8).map(s => ({ row: s, risk: arrivalRisk.assess(
          { ...s, K: s.K ?? K, scope: window.PCG_BERRIES.scope(save) }, save,
          pace.state(Math.max(0, (s.K ?? K) - base)).eta) }));
        head.sort((a, b) => a.risk.rank - b.risk.rank);
        return [...head.map(x => x.row), ...rows.slice(8)];
      };
      const pickSafe = rows => window.PCG_ROAD_DISPLAY_PLAN.autoRows(rows,base,inventoryFor()).find(s => UI.actionable(s,base));
      const autoPickSafe = () => pickSafe(arrivalChecked(UI.filterCandidates(avail,{...autoFilter(),capturableOnly:true}))) || (autoTrack&&roadMode==='automatic'&&!roadBrowser.active&&!roadBrowser.inspecting&&!cancelFollowVisible&&!reservation.active&&!track?.fixedTarget&&!track?.manual&&!berryOpportunity&&!roadRecovery.blocked ? window.PCG_ROAD_DISPLAY_PLAN.fallbackRow(recoveryRows,base,K,save,odds,autoFilter()) : null);
      const recommend=()=>window.PCG_ROAD_DISPLAY_PLAN.recommendedRow(recoveryRows,base,candidateScope,autoFilter(),inventoryFor());
      const eligibleRows=displayRows.filter(s=>UI.actionable(s,base)), shownRows=filtered.filter(s=>UI.actionable(s,base)); $('pc-count').innerText = `可追踪 ${UI.displayGroupCount(shownRows, displayScope)} / ${UI.displayGroupCount(eligibleRows, displayScope)}`+(fruitRows.length?' · 需果 '+fruitRows.length:'');
      $('pc-count').title = `可追踪形态 ${shownRows.length} / ${eligibleRows.length}（${UI.byForm(displayScope)?'按形态':'按图鉴分组'}，不重复计入已选目标）`+(fruitRows.length?'；另有 '+fruitRows.length+' 种用果预演，其中 '+fruitRows.filter(s=>s.fruitAvailable).length+' 种可预约':'');
      $('pc-road-sort-label').textContent = displaySort==='near'?'优先最近可追点 · 不更换已选目标':candidateScope === 'all' ? (candidateSort === 'rarity' ? '加成收益优先 · 同类稀有度优先' : '加成收益优先 · 同类补图鉴优先') : candidateSort === 'rarity' ? '属性加成优先 · 同类高稀有度优先' : '属性加成优先 · 同类补图鉴收益优先';
      // 顶部最近闪点与收益规划目标分别展示，不能把远期目标当作途中不会有闪光。
      const nearest = save.adv?.event || save.adv?.zone || save.adv?.league || save.adv?.tower ? null
        : scan.merged?.find(hit => hit.gap >= 0 && odds.eligible(save.adv?.chapter ?? 0, hit.tier));
      if (view.next || nearest) $('pc-status').innerHTML = UI.status({ base, gap: view.gap, targetK: view.K, phase: engine.phase, tier: view.next?.tier,
        nearestGap: nearest?.gap ?? null, actual: odds.at(save.adv?.chapter ?? 0) });
      $('pc-status-details').innerHTML = invalidBrowse ? '' : UI.statusDetails({ base, gap: view.gap, targetK: view.K, actual: odds.at(save.adv?.chapter ?? 0) });
      if (paintRoad) {const diagnostic=window.PCG_ROAD_DIAGNOSTIC.update($,{nearest,base,save,odds,inventory,targetK:view.next?view.K:null,track:track||reservation.record,includeNonBonusForms:displayScope,name:candidateName,tier:candidateTier,showAll,routingFor:hit=>buildRouting(save,base,base+hit.gap,engine,odds,hit.tier)});
        roadBrowser.compare({nearest,base,view,track:track||reservation.record,preview:nearPreview,options:{...opportunityOptions(),odds,inventory,mode:displaySort,enabled:viewFruit||trackBerry,authorized,allowCapture:targetCapture,lookupPlans,unifiedIds:new Set(fruitMap.keys())},save,scope:displayScope,filter:listOptions,lookup,diagnostic});roadBrowser.nearPreview(diagnostic,base,window.PCG_BERRIES.scope(save));}
      if (!view.next && !nearest) $('pc-status').innerText = '当前地区暂无可核对闪点';
      function renderVisibleRows(state){const chNameOf=chapterName;
      const list = exact&&$('pc-road-target-results')?$('pc-road-target-results'):$('pc-list'), pinnedBox = $('pc-pinned-target');
      const sameScope = !!track && track.scope === window.PCG_BERRIES.scope(save);
      const sameTarget = s => sameScope && track.K === view.K && track.id === s.id;
      const visible = UI.groupCandidates(UI.prioritizeReachable(filtered,base).filter(s=>UI.actionable(s,base)), displayScope, base, sameTarget).slice(0, 60);
      const pin = !exact && track && (!visible.some(group => group.rows.some(sameTarget)) || ['paused', 'holding', 'missed', 'completed', 'waiting', 'settling', 'deferred'].includes(state));
      const pinnedRow = pin ? enrich(track) : null, outsidePin = pinnedRow && (!sameScope || track.K !== view.K || !UI.displayDexPass(pinnedRow, displayScope));
      if(!exact&&!track&&!reservation.active&&!autoTrack&&!roadBrowser.allMode){const r=recommend();
        roadBrowser.showPick({row:r,base,k:next?K:null,scope:window.PCG_BERRIES.scope(save),chapter:r?chNameOf(r.chId):'',enabled:canStartFruit&&!roadRecovery.blocked,start:sel=>{if(track||reservation.active||autoTrack||!riskAccepted()||offlineHold||roadRecovery.blocked||!roadPrefs.ready||sel.scope!==queryScope()||actions.busy||berryAuto.busy||targetBerryBusy)return;roadBrowser.recommend();updateUI(sel);}});}
      else if($('pc-road-pick'))$('pc-road-pick').hidden=true;
      const selectedHtml = pin ? UI.candidate(pinnedRow, { hasShiny: shinyDex.has(track.id),
        chapter: state === 'deferred' ? '临近重算路线' : chNameOf(track.chId),
        need: state === 'deferred' ? track.K - base : track.entryK - base,
        active: true, pinned: true, state }) : '';
      $('pc-outside-filter-target').hidden = !outsidePin; window.PCG_MON_VISUALS?.patchHTML?.(pinnedBox,outsidePin ? selectedHtml : '')??(pinnedBox.innerHTML=outsidePin ? selectedHtml : '');
      UI.renderCandidateGroups(list, visible, { fruitRows, unavailable: filtered.filter(s=>!UI.actionable(s,base)&&!sameTarget(s)&&!fruitMap.has(s.id)), sameTarget, selectedHtml: outsidePin ? '' : selectedHtml, enrich: () => enrich(track),
        viewKey: window.PCG_BERRIES.scope(save) + '|' + view.K + (lookup?'|lookup':''), openUnavailable:lookup, focusedId: document.activeElement?.closest?.('#pc-list .pc-row')?.dataset.id,
        focusedGroup: document.activeElement?.closest?.('#pc-list .pc-other-forms > summary')?.parentElement?.dataset.formGroup,
        rowOptions: s => ({ distance:exact&&Number.isSafeInteger(view.K)?view.K-base:null, actionLabel: exact&&sameTarget(s)&&retryTarget()?'原任务已暂停':fixedSelection&&!sameTarget(s)?(track||reservation.active?'改追 '+s.name:'追踪 '+s.name):'', hasShiny: shinyDex.has(s.id), chapter: chNameOf(s.chId), need: s.entryK - base, active: sameTarget(s) }) });
      pinnedBox.querySelectorAll('.pc-row').forEach(el => { el.onclick = () => updateUI(null,false,true); });
      list.querySelectorAll('.pc-row').forEach(el => {
        const scope = window.PCG_BERRIES.scope(save);
        el.onclick = () => {if(el.disabled)return;const p=fruitMap.get(Number(el.dataset.id));if(el.dataset.fruitPlan==='1'){if(p?.fruitAvailable)chooseFruit(p.fruitPlan);return;}if(!riskAccepted()||offlineHold)return;const id=Number(el.dataset.id),shown=filtered.find(s=>s.id===id),chance=chanceOf(shown);if(!shown)return;updateUI({id,scope,base,K:view.K,start:true,fixedTarget:fixedSelection||chance!==null||!browseInput&&!!(lookup||candidateName.trim()),goal:goal(),shownProbability:shown.probability,allowRandom:chance!==null});};
      });
      } if(browseOnly){renderVisibleRows(track&&!autoTrack?'paused':null);return;}
      const contextKey = engine.cacheKey();
      if (selection) {
        // 推荐与高级浏览的筛选不同；点击后依然按实时同一规划及原保护复核，不复用旧行。
        const suggested=selection.recommendation?recommend():null, row=selection.recommendation?(suggested?.id===selection.id?suggested:null):filtered.find(s=>s.id===selection.id);
        const currentRow=selection.recommendation?row:UI.filterCandidates(displayRows,lookup?{}:{name:candidateName,tier:candidateTier}).find(s=>s.id===selection.id), point=selection.recommendation?{next,K}:view, strict=true;
        if (selection.scope !== window.PCG_BERRIES.scope(save)) note.textContent = '账号或背包已变化，请重新选择';
        else if(selection.fixedTarget&&(roadRecovery.blocked||offlineHold))note.textContent='本轮操作待核对，保留原目标';
        else if(selection.fixedTarget&&autoTrack&&runner?.critical&&track?.id!==selection.id)note.textContent='原目标已临近进图，等本轮结算再切换';
        else if (base < selection.base) note.textContent = '进度回退，请核实后重选';
        else if (point.next && point.K === selection.K && strict && currentRow?.captureOutcome && currentRow.captureOutcome.state !== 'catch') note.textContent = '投球条件已变化：' + currentRow.captureOutcome.label + '，请核对捕获设置和实际果效后重选';
        else if(row&&((selection.shownProbability!==undefined&&!window.PCG_ROAD_DISPLAY_PLAN.acceptsManualChance(selection.shownProbability,row.probability))||(selection.fixedTarget&&!selection.allowRandom&&row.probability!==1)))note.textContent='形态概率已变化，请查看新候选再选'; else if (!row || !point.next || point.K !== selection.K) note.textContent = '候选已变化，请从最新列表重选';
        else if (strict && !window.PCG_ROUTING.selectRoute(row, base, true)) note.textContent = row.name + '：当前路线暂不可追踪，可跨点搜索';
        else {
          if (!reservation.activateOrdinary(row, point.K, contextKey, point.next.tier, save, base, chooseTarget,selection.start&&!autoTrack,selection.fixedTarget===true,selection.goal||1,selection.allowRandom===true,track)) note.textContent = track?.restarted ? '已进图，本轮结算前不能切换目标' : '当前无法重选，请先核实预约或本轮结算';
          else { if(selection.start&&riskAccepted()&&!offlineHold)enableForSelection(); note.textContent = ''; retry.message = ''; }
        }
      } else if (retry.ready && next && !reservation.locked) {
        const first = autoPickSafe();
        if (first) {
          const previousName = track.name;
          chooseTarget(first, K, contextKey, next.tier, save, base);
          track.origin = window.PCG_TRACKING_CONTROLLER.anchor(save, base);
          track.recoveryNote = previousName + '中断后已重新探测，按当前筛选与排序改追' + track.name;
          journal.record('control', track.recoveryNote, track, save);
          retry.message = '';
        }
      }
      window.PCG_CAPTURE_OUTCOME.observeEncounter(track,save);if(autoTrack&&!offlineHold&&!roadRecovery.blocked&&!actions.busy&&!runner?.busy&&!runner?.critical&&!padding?.busy)reservation.releaseMissedUnentered(save,track,base);const roundEnded = track && track.scope === window.PCG_BERRIES.scope(save) && !track.failure &&
        window.PCG_TRACKING_CONTROLLER.round(track, save, base) === 'ended';
      if (roundEnded) {
        padding?.returner.observe(track, save); const outcome=window.PCG_CAPTURE_OUTCOME.roundResult(track,save,t=>window.PCG_NATIVE_NAVIGATION?.evidence?.(t)), result=outcome.text;
        $('pc-capture-last').textContent = '上轮 ' + track.name + '：' + result;
        journal.record('result', result, track, save);
        if(outcome.stop||track.fixedTarget){if(reservation.active)reservation.paused(result);track.failure=result;autoTrack=$('pc-auto-track').checked=false;runner?.cancel();padding?.cancel();roadPrefs.remember();}else if ((track.restarted || !reservation.locked || reservation.record?.oneTimeTrack&&!reservation.record?.keys.length) && reservation.matches(track)) { reservation.complete(); roadBrowser.finish(track.K); }
      }
      if (autoTrack && roundEnded && !track.fixedTarget) { runner?.cancel(); track = null; hasChosenTarget = false; routingCache = null; }
      if ((autoTrack||!browseInput)&&!padding?.returner.active && !reservation.active && !hasChosenTarget && recoveryRows.length) {
        const first = cancelFollowVisible ? (autoTrack && !roadBrowser.active && view.K === K ? autoPickSafe() : null) : autoPickSafe();
        if (first) {
          chooseTarget(first, K, contextKey, next.tier, save, base);
        }
      }
      if (track?.deferred && track.K === K && track.scope === window.PCG_BERRIES.scope(save) &&
        !track.failure && !track.restarted && next?.tier === track.tier) {
        const row = routing.species.find(s => s.id === track.id);
        const resolved = window.PCG_TRACKING.resolveDeferred(track, row, base, runner?.lead || 5, contextKey);
        if (resolved) { runner?.cancel(); track = resolved; }
      }
      let checked = window.PCG_TRACKING.evaluate(track, save, base, engine, odds);if(track?.landingRecoveryUsed&&!track.restarted&&(checked.state==='missed'||checked.recoverable)){runner?.cancel();padding?.cancel();Object.assign(track,{restarted:true,landingUnverified:true});checked=window.PCG_TRACKING.evaluate(track,save,base,engine,odds);}
      if (track && checked.state === 'paused' && /账号|进度回退|已离开目标章节|已切换来源章节/.test(checked.reason || '')) {
        track.failure = checked.reason; track.failureCode ||= checked.failureCode || 'source-unsafe';if(!runner?.critical&&!runner?.busy&&!padding?.busy&&!track.restarted)track.sourceFailureBeforeSubmit=true;
      }
      if (autoTrack && !offlineHold && next) {
        const recovered = window.PCG_TRACKING_RECOVERY.choose({ track, checked, rows: recoveryRows, includeNonBonusForms: candidateScope,
          save, base, K, tier: next.tier, engine, odds, lead: runner?.lead || 5 });
        if (recovered && (!reservation.locked || recovered.kind === 'route')) {
          runner?.cancel(); padding?.cancel();
          if (reservation.active && recovered.kind !== 'route' && !reservation.locked) reservation.complete();
          track = recovered.track;
          track.recoveryNote = recovered.kind === 'route'
            ? '复核后已重新规划' + track.name + '的可用路线：' + chapterName(track.chId)
            : recovered.previousName + '暂无可执行路线，已按补图鉴收益自动改追' + track.name;
          checked = window.PCG_TRACKING.evaluate(track, save, base, engine, odds);
        } else if (track && !track.failure && !track.restarted && checked.recoverable) {
          const gone = ['所选路线节点已变化，请重新选择目标',
            '天气、时段或遭遇条件已变化，原目标暂不可遇见',
            '遭遇条件已变化，剩余入图点暂不可用，等待重算'].includes(checked.reason);
          const fallback = gone && !reservation.locked&&!track.fixedTarget ? autoPickSafe() : null;
          if (fallback && fallback.id !== track.id) {
            const previousName = track.name;
            chooseTarget(fallback, K, contextKey, next.tier, save, base);
            track.recoveryNote = previousName + '已无可用路线，已按当前排序自动改追' + track.name;
          } else if(!track.fixedTarget) {
            runner?.cancel();
            if (track.safe) track.deferred = true;
            track.recoveryNote = '复核后暂无同目标或可补图鉴的安全路线，保留目标并等待重新计算';
          }
          checked = window.PCG_TRACKING.evaluate(track, save, base, engine, odds);
        }
      }
      if((track?.fixedTarget||track?.landingRecoveryUsed)&&track.failure&&autoTrack){if(reservation.active)reservation.paused(track.failure);autoTrack=$('pc-auto-track').checked=false;runner?.cancel();padding?.cancel();roadPrefs.remember();}
      if(autoTrack&&!offlineHold&&!roadRecovery.blocked&&!actions.busy&&!runner?.busy&&!runner?.critical&&!padding?.busy&&!padding?.returner.active&&window.PCG_ROAD_DISPLAY_PLAN.shouldHoldFixed(track,checked,base,runner?.lead||5)&&reservation.holdCurrent(save,track,base))checked=window.PCG_TRACKING.evaluate(track,save,base,engine,odds);
      if(autoTrack&&roadPrefs.canExecute&&!roadRecovery.blocked&&!offlineHold&&!document.hidden&&reservation.record?.needsNext&&reservation.plan?.state==='waiting'){const result=fixedSearch({record:reservation.record,scope:window.PCG_BERRIES.scope(save),base,scan,odds,contextKey:JSON.stringify([contextKey,save.adv?.chapter,save.adv?.runs,save.adv?.capture]),routeFor:hit=>buildRouting(save,base,base+hit.gap,engine,odds,hit.tier),enrich});if(result?.waiting)reservation.waitingNext(result.reason);else if(result?.row){if(reservation.advanceFixed(result.row,result.K,contextKey,result.tier,save,base,chooseTarget))checked=window.PCG_TRACKING.evaluate(track,save,base,engine,odds);else reservation.waitingNext('已找到同目标闪点 K '+result.K+'，等库存和追踪状态就绪后复核');}}
      if (track && window.PCG_TRACKING_RECOVERY.releaseHandoff?.(track, checked, base, runner?.lead || 5)) {
        checked = window.PCG_TRACKING.evaluate(track, save, base, engine, odds);
      }
      journal.observe(track, save, checked);
      const state = track&&!autoTrack&&!['completed','settling','waiting'].includes(checked.state)?'paused':checked.state === 'paused' && checked.recoverable ? 'holding' : checked.state;
      if (checked.plan) Object.assign(track, checked.plan);
      if (track && checked.contextKey) { track.contextKey = checked.contextKey; track.lastBase = base; track.probability = checked.probability; }
      const progress = autoTrack && ['pending', 'ready'].includes(state)
        ? offlineHold ? '离线预测期间暂停进图' : runner?.message : '';
      const arrival = arrivalRisk.assess(track, save, pace.state(track ? Math.max(0, track.K - base) : 0).eta);
      $('pc-arrival-risk').textContent = track && ['risk', 'future'].includes(arrival.level) ? arrival.text : '';
      $('pc-pace').title = reservation.active && !reservation.installed ? '预约闪点 K ' + reservation.record.K + ' · ' + (reservation.scoped(save) ? reservation.plan?.reason || '等待实际条件' : '账号待核实') : track ? arrival.text : '';
      $('pc-arrival-risk').dataset.level = arrival.level;
      $('pc-launcher-dot').dataset.state = track ? state : 'idle';
      $('pc-launcher').title = track ? '火箭队 · ' + track.name + '｜' + (checked.reason || progress || '追踪进行中') : '火箭队｜点击展开，拖动贴边';
      if (paintRoad) { const chNameOf=chapterName;renderVisibleRows(state);
      const reservedCard = reservation.render(save, base, track, autoTrack && !offlineHold);
      if (!reservedCard && !track) {
        if (cancelFollowVisible) UI.renderTracking($('pc-track'),{ name: '预约已取消', state: 'paused',
          message: roadBrowser.active ? '保留原闪点，可重新选择目标或返回推荐。' : autoTrack ? '等待当前筛选内的安全候选，不追踪列表外目标。' : '自动追踪已关闭，可手动选择目标。' });
        else if (avail.length && avail.every(s => s.captureOutcome.state === 'flee')) {
          UI.renderTracking($('pc-track'),{ name: '等待可捕获候选', state: 'paused',
            message: '本 K 候选按当前加成均会脱球，等待实际加成变化或下一闪点；仍可手动选择。' });
        } else if (autoTrack && next) {const capturable=UI.filterCandidates(recoveryRows,{...autoFilter(),capturableOnly:true}),full=capturable.length>0&&capturable.every(s=>(s.routes||[s]).every(r=>inventoryFor().roadFamily(s.id,r.chId)?.remaining===0));UI.renderTracking($('pc-track'),{name:full?'当前候选家族已满':'等待安全图鉴候选',state:'paused',message:full?'自动跳过已满家族，继续寻找下一闪点；仍可手动指定。':save.adv?.roadFamily===null?'家族库存待核实，手动候选仍可查看。':'当前推荐范围暂无符合图鉴条件的安全候选，等待重新计算。'});} else UI.renderTracking($('pc-track'),null);
      } else if (!reservedCard) {
        const nextEntry = track.entries.find(k => k >= base) ?? track.entryK;
        const need = nextEntry - base;
        const message = !autoTrack&&state==='paused'&&!track.failure?'已暂停，仍保留'+track.name:checked.reason || progress || (state === 'waiting'
          ? '已确认重新开始，距目标还剩 ' + (track.K - base) + ' 场'
          : state === 'missed'
            ? (autoTrack ? '已错过全部入图点，本轮结算后自动续追' : '已错过入图序号，请重新选择目标')
            : state === 'pending'
              ? '再遇 ' + need + ' 场，在 k=' + nextEntry + ' 时' + (autoTrack ? '自动' : '手动') + '重新开始 ' + chNameOf(track.chId)
              : '已到入图序号，' + (autoTrack ? '正在核对条件，准备自动' : '请手动') + '重新开始 ' + chNameOf(track.chId));
        const recoveryNote = track.recoveryNote && !['paused', 'completed', 'settling'].includes(state)
          ? track.recoveryNote + '。' : '';
        UI.renderTracking($('pc-track'),{ id: track.id, name: track.name, message: (track.automaticFallback?'暂无补图鉴候选，自动追踪必出且预计投球通过的候选。':'') + recoveryNote + message + (retry.message ? '。' + retry.message : ''), state, remaining: track.K - base, K: track.K });
      } if(track) pulseRoad();
      $('pc-padding-status').textContent = padding?.returner.message || (fastPadding ? padding?.message || '临近目标时优先精准追踪' : '未开启快速垫步');
      paddingUI.render(save);
      } else if (track) pulseRoad();syncRoadActions();
    } catch (err) {
      window.PCG_ROAD_DIAGNOSTIC.update($); $('pc-status').innerText = '计算异常: ' + (err && err.message ? err.message : err); const list = $('pc-list'); list.innerHTML = '<div class="pc-empty">候选重新核对中，请稍候</div>'; list.formGroupsMarkup = null;
    }
  }
  runner = window.PCG_TRACKING_RUNNER.create({ coordinator:roadCoord,getTrack: () => track, enabled: () => roadPrefs.canExecute&&!roadRecovery.blocked&&riskAccepted() && autoTrack && !offlineHold && !padding?.active && !padding?.returner.active && !berryOpportunity?.manual && reservationCanRun(),
    busy: () => actions.busy || berryAuto.busy || berryAuto.shouldHold(window.PCG_BERRIES.read()) || !!targetBerryPending(),
    collapse: () => shell.toggle(false),
    lock: (value,leaseOrScope) => {
      const ok = value ? actions.acquire('road',leaseOrScope) : actions.release(leaseOrScope);
      if (ok) reservation.arm(track, value);
      return ok;
    }, refresh: () => updateUI() });
  padding = window.PCG_TRACKING_PADDING.create({ coordinator:roadCoord,compatible:save=>save?.adv?.paddingRuleVerified===true,getTrack: () => reservation.active && !reservation.installed ? reservation.paddingTrack : track,
    chapterName, disabledReason: () => offlineHold ? '离线预测期间暂停垫步，所选策略已保留'
      : !autoTrack ? '自动追踪已关闭，所选策略已保留' : '请开启自动垫步后执行所选策略',
    returnEnabled: () => roadPrefs.canExecute&&riskAccepted() && autoTrack && !offlineHold, returnBusy: () => actions.busy || berryAuto.busy || targetBerryBusy, settings: () => paddingUI.settings(), metricsSave: () => window.PCG_SAVE.read(true),
    enabled: () => roadPrefs.canExecute&&!roadRecovery.blocked&&riskAccepted() && fastPadding && autoTrack && !offlineHold && (reservationCanRun() || !!reservation.paddingTrack && ['waiting','ready'].includes(reservation.plan?.state)),
    busy: () => actions.busy || berryAuto.busy || berryAuto.shouldHold(window.PCG_BERRIES.read()) || !!targetBerryPending() || (nurseryTask.pending && !nurseryTrackReason()),
    lock: (value,leaseOrScope) => value ? actions.acquire('padding',leaseOrScope) : actions.release(leaseOrScope), trackingCritical:()=>runner?.critical||runner?.busy, lead: () => runner.lead, navigationMs: () => runner.navigationMs, reservationPending: () => reservation.active && !reservation.installed, pace,
    collapse: () => shell.toggle(false),
    changed: () => { routingCache = null; runner.cancel(); },
    handoff: current => {
      if (!autoTrack || offlineHold || current !== track) return;
      current.handoffPending = true;
      routingCache = null;
      runner.cancel();
      // 退出提交栈后立即重新规划，不能等到最后几步才复核旧窗口。
      Promise.resolve().then(() => { if (track === current) updateUI(); });
    } });
  function pulseRoad() {
    if(!riskAccepted()||document.hidden||(offlineHold&&!padding?.returner.active&&!runner?.busy&&!runner?.critical)||(!track&&!reservation.paddingTrack&&!padding?.returner.active&&!padding?.active&&!runner?.busy&&!runner?.critical)){padding?.meter?.interrupt?.(offlineHold?'offline':'pause');paddingUI.learningPulse(null,offlineHold?'离线任务运行，暂停学习':document.hidden?'等待游戏回到前台':'等待已授权的普通垫步目标');return;} const observed = readTargetBerry();
    window.PCG_CAPTURE_OUTCOME.observeEncounter(track,observed);journal.observe(track, observed); padding?.returner.observe(track, observed);
    const before=track, stamp=track&&[track.restarted,track.failure,track.chId,track.lastBase].join('|'), urgent=()=>fastPadding||padding?.returner.active||padding?.busy||runner?.busy||runner?.critical;
    const wasUrgent=urgent(); runner?.observeNatural?.(observed); const held = padding?.pulse();
    if (!held) runner?.pulse(wasUrgent || urgent() || before !== track ? undefined : observed);
    const fresh = wasUrgent||urgent()||before!==track||stamp!==(track&&[track.restarted,track.failure,track.chId,track.lastBase].join('|'))?readTargetBerry():observed;
    if(fresh!==observed||before!==track||stamp!==(track&&[track.restarted,track.failure,track.chId,track.lastBase].join('|')))journal.observe(track, fresh);
    journal.navigation(track, fresh, runner?.message || padding?.message || '');paddingUI.learningPulse(paddingUI.settings().speedLearning===true?padding?.speedWindow?.(fresh):null,padding?.learningWait);
  }
  updateUI(); $('pc-launcher').addEventListener?.('click',()=>{if(!$('pc-panel').hidden){if(activeTab==='road')updateUI();else if(activeTab==='growth'&&!$('pc-berry-panel').hidden)growthCenter?.pulse(true);}});
  window.PCG_TASK_RUNTIME.start({
    refresh: periodic => updateUI(null, periodic),
    fast() { nurseryTask.tick(); pulseRoad(); natureUI?.tick(); candyUI?.tick(); },
    road: pulseRoad, flush: () => journal.flush(), sweep: restoreSweep, resume: resumeOnline,
    suspend(hidden) {
      runner.cancel(hidden ? '游戏在后台，回到前台后自动复核' : undefined);
      padding.cancel();paddingUI.stopLearning(); pace.reset();
    }
  });
  window.PCG_PAGE_POLICY?.bind($('pc-page-mode'),$('pc-page-mode-note'),()=>{runner?.cancel();padding?.cancel();if(window.PCG_PAGE_POLICY.strict())paddingUI.stopLearning();updateUI();}); window.PCG_OFFLINE_TRANSITION_ALLOWED = () => !window.PCG_BOSS_PAD_ACTIVE && !manualOfflineHold && !actions.busy && !berryAuto.busy && !targetBerryBusy && !runner?.critical && !runner?.busy && !padding?.busy && !padding?.returner.active; const reconcileOfflineHold = () => { offlineHold = manualOfflineHold || autoOfflineHold || bossPadHold; if (offlineHold) { padding?.meter?.interrupt?.('offline');runner?.cancel(); padding?.cancel();paddingUI.stopLearning();pace.reset(); } updateUI(); }; window.addEventListener?.('pcg-offline-auto-hold', e => { autoOfflineHold = !!e.detail; reconcileOfflineHold(); }); window.addEventListener?.('pcg-boss-pad-hold',e=>{bossPadHold=!!e.detail;reconcileOfflineHold();});
})();
