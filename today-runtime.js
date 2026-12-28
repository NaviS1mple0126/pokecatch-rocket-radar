// 今日首页独立低频只读刷新；共享原生投影，不进入精准追踪的75ms循环。
(function (root) {
  'use strict';
  const pluginTargets={
    'quick-dex':['pc-tab-dex'],'quick-trade':['pc-tab-trade'],'quick-candy':['pc-tab-growth','pc-growth-candy'],
    'quick-nature':['pc-tab-growth','pc-growth-nature'],'quick-ranking':['pc-tab-growth','pc-growth-ranking'],
    trade:['pc-subtab-trade'],'quick-road':['pc-tab-road'],'quick-offline':['pc-tab-offline'],
    'quick-nursery':['pc-tab-growth','pc-growth-nursery'],'quick-berry':['pc-tab-growth','pc-growth-berry']};
  const nativeTargets={candy:['raid','candy'],bloc:['raid','bloc'],under:['underground'],raid:['raid','chroma'],trade:['trade'],gifts:['friends'],eventhub:['raid','home']};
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
      if(root.document?.hidden||root.document?.hasFocus?.()===false||!canNavigate(action))return false;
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
        if(page==='home'){
          const back=root.document?.querySelector?.('#screen-raid.active .rh-back[data-raid-page="home"]');
          if(back)complete=press(back);
        }else if(page){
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
      const dest=pluginTargets[action];
      if(dest[0]==='pc-tab-growth'&&typeof options.openGrowth==='function')return options.openGrowth(dest[1].slice('pc-growth-'.length))===true;
      for(const id of dest)if(!press(node(id)))return false;
      return true;
    }
    function openEvolution(entry){
      if(!visible()||!entry||!snapshot||snapshot.scope!==entry.scope||root.document?.hasFocus?.()===false||
        root.PCG_MAP_ACTIONS?.hasModal?.()||options.beforeNative?.('evolution')!==true)return {ok:false,reason:'等待当前游戏战斗或自动化操作完成'};
      const result=root.PCG_NATIVE_NAVIGATION?.openEvolution?.(entry)||{ok:false,reason:'实时进化资格无法核实'};
      evoAt=-Infinity;evolution=null;
      if(result.ok===true)options.afterNative?.('evolution',true);
      else show(true);
      return result;
    }
    const ui=root.PCG_TODAY_UI.bind(host,{navigate,canNavigate,openEvolution});
    let sampledAt = -Infinity, snapshot = null, scopeKey = null, generation = 0, wasVisible=false;
    let signature=null,lastHarvestModel=null,lastHarvestSignature=null,paintPending=false,lastObservedAt=null,lastObservedKey=null,roadBusy=false,roadSentAt=-Infinity,roadBreak=false,harvestBusy=false,harvestSentAt=-Infinity,harvestBreak=false;
    let seq = 0, applied = 0, taskSeq = -1, taskModel = null, road = null, overview=null;
    let legends=null,legendAt=-Infinity,legendKey=null,legendGameTime=null;
    let evolution=null,evoAt=-Infinity,evoKey=null;
    let harvest=null,harvestAt=-Infinity,harvestKey=null,harvestGeneration=0,harvestSequence=0,harvestApplied=0;
    // Compare the displayed model (not raw timestamps, ETA milliseconds or new object identity).
    // Async receipts only schedule one paint per microtask. Scope/day invalidation and reopen are immediate.
    function show(force=false) {
      if (!visible()) return;
      try {
        if (taskSeq !== seq) {
          taskModel = tasks.compute(snapshot);
          taskSeq = seq;
        }
        const details={...overview,legends,harvest,evolution};details.alerts=root.PCG_TODAY_ALERTS?.build?.(taskModel,details)||[];
        const model=root.PCG_TODAY_UI.model?.(taskModel,road,details);
        const nav=model?[...Object.keys(nativeTargets),...Object.keys(pluginTargets)].map(canNavigate):[];
        if(model&&model.harvest!==lastHarvestModel){lastHarvestModel=model.harvest;lastHarvestSignature=JSON.stringify(model.harvest);}
        const key=JSON.stringify([snapshot?.scope||null,model?{...model,harvest:lastHarvestSignature}:[taskModel,road,details],nav]);
        if(force||key!==signature){ui.render(taskModel, road, details, snapshot?.scope||null,model);signature=key;}
      } catch { /* 今日显示故障不影响其他页。 */ }
    }
    const minute=t=>Number.isFinite(t)?Math.floor(t/60000):null;
    const roadDisplayKey=r=>r?JSON.stringify([r.dayKey,r.encounters,r.caught,r.confidence,r.missedTargets,
      minute(r.coverageStart),minute(r.coverageEnd),r.gaps]):null;
    function setRoad(next){const changed=roadDisplayKey(next)!==roadDisplayKey(road);road=next;if(changed)queueShow();}
    function queueShow(){
      if(!visible()||paintPending)return;paintPending=true;
      Promise.resolve().then(()=>{paintPending=false;show();});
    }
    function pulse() {
      const now = Date.now(),shown=visible(),justOpened=shown&&!wasVisible;wasVisible=shown;
      // Hidden tabs keep only the native clock/identity/counters and genuine acquisition ledger.
      if (!justOpened&&now >= sampledAt && now - sampledAt < 1000)return;
      sampledAt = now;
      try { snapshot = (shown?root.PCG_NATIVE_NAVIGATION?.dailyStatus?.():root.PCG_NATIVE_NAVIGATION?.dailyCounters?.()) ?? null; }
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
      // 首页可见才每15秒读取当前账号的原生资格摘要；不触发离线引擎或周规则加载。
      const legendDay=shown&&current&&snapshot.clockSure===true&&Number.isSafeInteger(snapshot.gameTime)?tasks.dayKey(snapshot.gameTime):null;
      const nextLegendKey=legendDay?JSON.stringify([snapshot.scope,legendDay]):null;
      if(nextLegendKey!==legendKey||now<legendAt||nextLegendKey&&legendGameTime!==null&&snapshot.gameTime<legendGameTime){
        legendKey=nextLegendKey;legendAt=-Infinity;legends=null;
      }
      legendGameTime=nextLegendKey?snapshot.gameTime:null;
      // 截止时刻即重新核对原生阶段；即使没有新的有效回包，也不能保留旧完成状态。
      if(nextLegendKey&&legends?.events?.some(e=>e.until<=snapshot.gameTime)){
        legends={...legends,events:legends.events.filter(e=>e.until>snapshot.gameTime)};legendAt=-Infinity;
      }
      if(nextLegendKey&&visible()&&now-legendAt>=15000){
        legendAt=now;legends=null;
        try{
          const result=root.PCG_NATIVE_NAVIGATION?.legendSummary?.();
          if(result?.scope===snapshot.scope&&Number.isSafeInteger(result.observedAt)&&Math.abs(result.observedAt-now)<=1000&&
            ['normal','chroma'].every(k=>(result[k]===null||Number.isSafeInteger(result[k])&&result[k]>=0)&&typeof result[k+'Unknown']==='boolean'))
            legends={normal:result.normal,chroma:result.chroma,normalUnknown:result.normalUnknown,chromaUnknown:result.chromaUnknown,events:Array.isArray(result.events)?result.events.slice(0,2).filter(e=>Number.isSafeInteger(e?.until)&&e.until>snapshot.gameTime):[]};
        }catch{}
      }else if(now-legendAt>=15000)legends=null;
      // Evolution eligibility uses the normal PC roster only; never request it while hidden.
      if(!shown||!legendDay){evolution=null;evoKey=null;evoAt=-Infinity;}
      else {
        const key=JSON.stringify([snapshot.scope,legendDay]);if(key!==evoKey||now<evoAt){evoKey=key;evoAt=-Infinity;evolution=null;}
        if(now-evoAt>=30000){
          evoAt=now;evolution=null;
          try{const value=root.PCG_NATIVE_NAVIGATION?.evolutionSummary?.();
            if(value?.scope===snapshot.scope&&Math.abs(value.observedAt-now)<=1000&&Array.isArray(value.entries)&&value.entries.length<=3&&
              Number.isSafeInteger(value.count)&&value.count>=value.entries.length&&value.count<=512&&Number.isSafeInteger(value.readyCount)&&value.readyCount>=0&&value.readyCount<=value.count&&(value.trainingCount===undefined||Number.isSafeInteger(value.trainingCount)&&value.trainingCount>=0&&value.trainingCount<=value.count-value.readyCount))evolution=value;
          }catch{}
        }
      }
      // 真实收获独立于路闪计数。每20秒只读最近新增个体投影；失联/跨日立即清空显示，
      // 后台串行哈希去重，异步旧账号回复不得覆盖当前页面。
      const harvestDay=current&&snapshot.clockSure===true&&Number.isSafeInteger(snapshot.gameTime)&&ledger.dateKey(snapshot.gameTime);
      const hKey=harvestDay?JSON.stringify([snapshot.scope,harvestDay]):null,changedHarvest=hKey!==harvestKey;
      if(changedHarvest){harvestKey=hKey;harvest=null;harvestAt=-Infinity;harvestGeneration++;}
      if(changedHarvest&&(!hKey||harvestBusy))harvestBreak=true;
      if(harvestBusy&&now-harvestSentAt>90000){harvest=null;harvestBreak=true;}
      if(!harvestBusy&&(harvestBreak||changedHarvest||hKey&&now-harvestAt>=20000)){
        const breakOnly=harvestBreak;harvestBreak=false;harvestBusy=true;harvestSentAt=now;
        harvestAt=now;const gen=harvestGeneration,request=++harvestSequence;
        try{
          const projected=!breakOnly&&hKey?root.PCG_NATIVE_NAVIGATION?.harvestStatus?.():null;
          const evidence=projected&&snapshot&&projected.scope===snapshot.scope&&Number.isSafeInteger(projected.observedAt)&&Math.abs(projected.observedAt-now)<=5000?projected:null;
          if(!evidence&&hKey)harvest=null;if(breakOnly&&hKey)harvestAt=-Infinity;
          Promise.resolve(root.chrome?.runtime?.sendMessage?.({type:'pcg-today-harvest-observe',evidence})).then(value=>{
            harvestBusy=false;if(gen!==harvestGeneration||request<=harvestApplied||Date.now()-now>90000)return;harvestApplied=request;
            harvest=!breakOnly&&hKey&&value?.day===harvestDay?value:null;queueShow();
          },()=>{harvestBusy=false;if(gen===harvestGeneration&&request>harvestApplied){harvestApplied=request;harvest=null;queueShow();}});
        }catch{harvestBusy=false;}
      }
      const valid = current && snapshot.clockSure === true &&
        Number.isSafeInteger(snapshot.stats?.shinyMet) && snapshot.stats.shinyMet >= 0 &&
        Number.isSafeInteger(snapshot.stats?.shinyGot) && snapshot.stats.shinyGot >= 0;
      const day = valid && Number.isSafeInteger(snapshot.gameTime) && snapshot.gameTime >= 0 && ledger.dateKey(snapshot.gameTime);
      const key = day ? JSON.stringify([snapshot.scope, day]) : null;
      // 账号、背包、日期或实时来源中断时，立即清旧数字；异步回包不得复活上个来源。
      const changedRoad=key!==scopeKey;
      if (changedRoad) {
        scopeKey = key;
        generation++;
        road = null;
      }
      const order = ++seq, source = generation, expectedDay = day;
      show(justOpened);
      if(!key||changedRoad&&roadBusy)roadBreak=true;
      if(roadBusy){if(now-roadSentAt>5000){roadBreak=true;setRoad(null);}return;}
      if(key&&key===lastObservedKey&&snapshot.observedAt===lastObservedAt&&!roadBreak)return;
      lastObservedKey=key;lastObservedAt=snapshot?.observedAt??null;
      roadBusy=true;roadSentAt=now;
      // 后台账本自行串行。每秒共享这一个实时投影，不等待回包或阻塞原 runner。
      try {
        const breakOnly=roadBreak&&!!key;roadBreak=false;
        const observation = breakOnly?null:!snapshot || day ? snapshot : { scope: snapshot.scope, lost: snapshot.lost === true,
          observedAt: snapshot.observedAt, gameTime: null, clockSure: false, stats: null };
        Promise.resolve(root.PCG_TODAY_ROAD.observe(observation)).then(result => {
          roadBusy=false;if (source !== generation || order <= applied||Date.now()-now>5000) return;
          applied = order;
          setRoad(!breakOnly&&key && result?.dayKey === expectedDay ? result : null);
        }, () => {
          roadBusy=false;if (source !== generation || order <= applied||Date.now()-now>5000) return;
          applied = order; setRoad(null);
        });
      } catch {
        roadBusy=false;applied = order; setRoad(null);
      }
    }
    return { pulse, show };
  }
  root.PCG_TODAY_RUNTIME = { bind };
})(typeof window !== 'undefined' ? window : globalThis);
