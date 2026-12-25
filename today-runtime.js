// 今日首页独立低频只读刷新；共享原生投影，不进入精准追踪的75ms循环。
(function (root) {
  'use strict';
  const pluginTargets={trade:['pc-subtab-trade'],'quick-road':['pc-tab-road'],'quick-offline':['pc-tab-offline'],
    'quick-nursery':['pc-tab-growth','pc-growth-nursery'],'quick-berry':['pc-tab-growth','pc-growth-berry']};
  const nativeTargets={candy:['raid','candy'],bloc:['raid','bloc'],under:['underground'],raid:['raid','chroma'],trade:['trade']};
  function bind(host, visible, options={}) {
    const tasks = root.PCG_TODAY_TASKS, ledger = root.PCG_TODAY_ROAD_LEDGER;
    const node=id=>root.document?.getElementById?.(id);
    const press=button=>{if(!button||button.disabled||button.hidden)return false;
      if(typeof button.click==='function')button.click();else if(typeof button.onclick==='function')button.onclick();else return false;return true;};
    function menu(screen) {
      for(const area of ['#side','#tabs']){
        const button=root.document?.querySelector?.(area+' button[data-screen="'+screen+'"]');
        if(button&&!button.disabled&&!button.hidden&&button.getClientRects?.().length)return button;
      }
      return null;
    }
    const nativeAction=action=>nativeTargets[action]&&(action!=='trade'||options.nativeTrade===true);
    function canNavigate(action){
      if(options.canNavigate?.(action)===false)return false;
      if(nativeAction(action))return typeof options.beforeNative==='function'&&!!(root.document?.querySelector?.('#screen-'+nativeTargets[action][0]+'.active')||menu(nativeTargets[action][0]));
      return !!pluginTargets[action]?.every(id=>node(id));
    }
    function navigate(action) {
      if(!canNavigate(action))return false;
      if(nativeAction(action)){
        // 只响应用户点击已核实的菜单，不在刷新循环启动任务、领取、交换或重试。
        if(!snapshot||snapshot.lost!==false||!Number.isSafeInteger(snapshot.observedAt)||Date.now()-snapshot.observedAt>5000||
          snapshot.observedAt-Date.now()>1000||root.document?.hidden||root.document?.hasFocus?.()===false||
          root.PCG_MAP_ACTIONS?.hasModal?.()||options.beforeNative(action)!==true)return false;
        const [screen,page]=nativeTargets[action];
        const active=()=>root.document?.querySelector?.('#screen-'+screen+'.active');
        if(!active()&&!press(menu(screen)))return false;
        if(!active()||root.PCG_MAP_ACTIONS?.hasModal?.()||options.beforeNative(action)!==true)return false;
        let complete=true;
        if(page){
          const selector='#screen-'+screen+'.active button[data-raid-page="'+page+'"]';
          let target=root.document?.querySelector?.(selector);
          // 游戏当前若在另一个团战子页，可使用原生返回按钮，仅切换显示。
          if(!target){
            const back=root.document?.querySelector?.('#screen-raid.active .rh-back[data-raid-page="home"]');
            if(back&&press(back))target=root.document?.querySelector?.(selector);
          }
          complete=!!target&&(!target.getClientRects||target.getClientRects().length>0)&&press(target);
          // 无可核实的子页时停在已打开的任务中心，不自行模拟开始/确认。
        }
        if(complete)options.afterNative?.(action,true);
        return complete;
      }
      for(const id of pluginTargets[action])if(!press(node(id)))return false;
      return true;
    }
    const ui=root.PCG_TODAY_UI.bind(host,{navigate,canNavigate});
    let sampledAt = -Infinity, snapshot = null, scopeKey = null, generation = 0;
    let seq = 0, applied = 0, taskSeq = -1, taskModel = null, road = null, overview=null;
    function show() {
      if (!visible()) return;
      try {
        if (taskSeq !== seq) {
          taskModel = tasks.compute(snapshot);
          taskSeq = seq;
        }
        ui.render(taskModel, road, overview, snapshot?.scope||null);
      } catch { /* 今日显示故障不影响其他页。 */ }
    }
    function pulse() {
      const now = Date.now();
      if (now >= sampledAt && now - sampledAt < 1000) { show(); return; }
      sampledAt = now;
      try { snapshot = root.PCG_NATIVE_NAVIGATION?.dailyStatus?.() ?? null; }
      catch { snapshot = null; }
      const current = snapshot && snapshot.lost === false &&
        typeof snapshot.scope === 'string' && !!snapshot.scope && Number.isSafeInteger(snapshot.observedAt) && snapshot.observedAt >= 0 &&
        now >= snapshot.observedAt - 1000 && now - snapshot.observedAt <= 5000;
      // 即使切离今日页也清除上个账号像素；头像不依赖游戏时钟、统计字段或后台账本。
      ui.avatar(current ? { scope: snapshot.scope, sprite: snapshot.avatarSprite } : null);
      overview=null;
      if(current&&visible()&&typeof options.overview==='function'){
        try {const value=options.overview(snapshot);if(value?.scope===snapshot.scope)overview=value;}catch{}
      }
      const valid = current && snapshot.clockSure === true &&
        Number.isSafeInteger(snapshot.stats?.shinyMet) && snapshot.stats.shinyMet >= 0 &&
        Number.isSafeInteger(snapshot.stats?.shinyGot) && snapshot.stats.shinyGot >= 0;
      const day = valid && Number.isSafeInteger(snapshot.gameTime) && snapshot.gameTime >= 0 && ledger.dateKey(snapshot.gameTime);
      const key = day ? JSON.stringify([snapshot.scope, day]) : null;
      // 账号、背包、日期或实时来源中断时，立即清旧数字；异步回包不得复活上个来源。
      if (key !== scopeKey) {
        scopeKey = key;
        generation++;
        road = null;
      }
      const order = ++seq, source = generation, expectedDay = day;
      show();
      // 后台账本自行串行。每秒共享这一个实时投影，不等待回包或阻塞原 runner。
      try {
        const observation = !snapshot || day ? snapshot : { scope: snapshot.scope, lost: snapshot.lost === true,
          observedAt: snapshot.observedAt, gameTime: null, clockSure: false, stats: null };
        Promise.resolve(root.PCG_TODAY_ROAD.observe(observation)).then(result => {
          if (source !== generation || order <= applied) return;
          applied = order;
          road = key && result?.dayKey === expectedDay ? result : null;
          show();
        }, () => {
          if (source !== generation || order <= applied) return;
          applied = order; road = null; show();
        });
      } catch {
        applied = order; road = null; show();
      }
    }
    return { pulse, show };
  }
  root.PCG_TODAY_RUNTIME = { bind };
})(typeof window !== 'undefined' ? window : globalThis);
