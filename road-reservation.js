// 账号隔离的预约仅保存选择意图；路线始终从实时存档重建。
(function (root) {
  'use strict';
  function create({ get, remember, changed, clearTrack, view, current, canChange, cancelled, captured, completed }) {
    let record = null, plan = null, installed = false, paddingTrack = null, planReservation = null;
    const wait = (state, reason) => ({ state, reason, ready: false, confirmed: false });
    const name = id => root.PC_DATA[id]?.n || root.PC_DATA[root.PCG_ENCOUNTERS.baseOf(id)]?.n || '#' + id;
    const goalOf=v=>Number.isSafeInteger(v)&&v>=1&&v<=99?v:1;
    function baseline(id,K,save){
      const local=root.PCG_SAVE.read(true);
      if(!local||root.PCG_BERRIES.scope(local)!==root.PCG_BERRIES.scope(save)||!Array.isArray(local.mons))return null;
      const scope=root.PCG_BERRIES.scope(save),ev=root.PCG_NATIVE_NAVIGATION?.evidence?.({id,K,scope});
      const native=ev?.scope===scope&&ev.id===id&&ev.K===K&&Array.isArray(ev.caught)?ev.caught:[];
      const rows=[...root.PCG_SHINY_INVENTORY.individuals(local),...root.PCG_SHINY_INVENTORY.individuals(save),...native];
      return [...new Set(rows.filter(m=>m.id===id&&m.wk===K&&m.shiny&&typeof m.uid==='string').map(m=>m.uid))];
    }
    function paused(reason){if(record?.fixedTarget){record.paused=reason;record.needsNext=false;remember();}return false;}
    function restore(value) {
      if (record?.keys.length && record.scope !== value?.scope) clearTrack();
      record = value && Number.isSafeInteger(value.id) && Number.isSafeInteger(value.K) &&
        Number.isSafeInteger(value.base) && value.K >= value.base && [0, 1, 2].includes(value.tier) &&
        typeof value.scope === 'string' && Array.isArray(value.keys) && value.keys.every(key => root.PCG_BERRIES.catalog[key]) ?
        { id: value.id, K: value.K, tier: value.tier, keys: [...value.keys], oneTimeFruit:value.oneTimeFruit===true,queueFruit:value.queueFruit===true,queueExact:value.queueExact===true, oneTimeTrack:value.oneTimeTrack===true,fixedTarget:value.fixedTarget===true,allowRandom:value.allowRandom===true,goal:goalOf(value.goal),count:Number.isSafeInteger(value.count)?Math.max(0,Math.min(goalOf(value.goal),value.count)):0,needsNext:value.queueExact!==true&&value.needsNext===true,before:Array.isArray(value.before)&&value.before.length<=1000&&value.before.every(x=>typeof x==='string')?value.before:null, scope: value.scope, base: value.base, lastBase: Number.isSafeInteger(value.lastBase) ? value.lastBase : value.base, entered: value.entered === true, armed: value.armed === true, paused: typeof value.paused === 'string' ? value.paused : '' } : null;
      plan = paddingTrack = null; installed = false; get('pc-reservation-actions').hidden = !record;
    }
    // 同一预约重新点选，本次仅放宽已显示的目标阶段概率，不清空基线、果授权或未知回执。
    function acceptShownChance(row,explicit){
      if(explicit&&record?.fixedTarget&&!record.allowRandom&&!record.paused&&!record.armed&&!record.entered&&
        row.id===record.id&&root.PCG_ROAD_DISPLAY_PLAN.familyChance(row)!==null){record.allowRandom=true;remember();}
    }
    function select(proposal, save, base, show=true) {
      const progress = root.PCG_ROAD_SHINY.wildBase(save);
      if (!save || !progress.ready || !progress.live || base !== progress.base || !canChange(save, base)) return false;
      const p = proposal.track || proposal, scope = root.PCG_BERRIES.scope(save);
      if ((p.scope && p.scope !== scope) || !scope || !Number.isSafeInteger(p.K) || p.K < base ||
        !Number.isSafeInteger(p.id) || (proposal.base != null && base < proposal.base)) return false;
      const keys = [...(proposal.keys || [])],fixed=proposal.fixedTarget===true;
      const before=fixed?baseline(p.id,p.K,save):null;if(fixed&&!before)return false;
      if (record && record.id === p.id && record.K === p.K && record.scope === scope && record.tier === (p.tier || 0) && JSON.stringify(record.keys) === JSON.stringify(keys)) { if(proposal.queueExact===true&&!record.queueExact){record.queueExact=true;record.needsNext=false;remember();}if(proposal.queueFruit===true&&!record.queueFruit){record.queueFruit=true;remember();}if(proposal.oneTimeFruit===true&&!record.oneTimeFruit){record.oneTimeFruit=true;remember();}if(proposal.oneTimeTrack===true&&!record.oneTimeTrack){record.oneTimeTrack=true;remember();}if(fixed&&!record.fixedTarget){record.fixedTarget=true;record.oneTimeTrack=true;record.before=before;record.goal=goalOf(proposal.goal);record.count=0;record.allowRandom=proposal.allowRandom===true;remember();}else acceptShownChance(p,fixed&&proposal.allowRandom===true);return true; }
      // 更换目标不能借新预约覆盖仍待核实的旧进图凭证。
      if(record&&record.scope===scope&&(record.armed||record.entered))return false;
      record = { id: p.id, K: p.K, tier: p.tier || 0, keys, oneTimeFruit:proposal.oneTimeFruit===true,queueFruit:proposal.queueFruit===true,queueExact:proposal.queueExact===true,oneTimeTrack:fixed||proposal.oneTimeTrack===true||record?.oneTimeTrack===true,fixedTarget:fixed,allowRandom:proposal.allowRandom===true,goal:goalOf(proposal.goal),count:0,needsNext:false,before, scope, base, lastBase: base };
      plan = paddingTrack = null; installed = false; clearTrack(); remember(); if (show) view(record, base); return true;
    }
    function scoped(save) { return record && root.PCG_BERRIES.scope(save) === record.scope; }
    function matches(track) { return !!record && track?.id === record.id && track?.K === record.K && track?.scope === record.scope; }
    function complete() { const previous=record; record = plan = paddingTrack = null; installed = false; get('pc-reservation-actions').hidden = true; completed?.(previous); remember(); }
    function cancel() {
      const live = current();
      if (record && !canChange(live.save, live.base,true)) return false;
      if (!record) return false;
      const previous = record; complete(); clearTrack(); cancelled?.(previous, live); changed(); return true;
    }
    get('pc-reservation-cancel').onclick = cancel;
    get('pc-reservation-view').onclick = () => {
      const live = current();
      const progress = root.PCG_ROAD_SHINY.wildBase(live.save);
      if (!scoped(live.save) || !progress.ready || !progress.live) return;
      view(record, live.base,true); changed();
    };
    function arm(track, armed) {
      if (!matches(track) || !installed || record.entered) return;
      if (record.armed && !armed && (track.restarted || track.failure&&!track.sourceFailureBeforeSubmit)) record.entered = true;
      if (record.armed !== armed || record.entered) { record.armed = armed; remember(); }
    }
    // 预约可能尚未交接真实追踪、进图来源发生变化或跨刷新恢复。只有同账号同物种同 K 的实际异色入包证据可解锁这类预约。
    function settleCaptured(save, track) {
      if (!scoped(save)||record.needsNext) return false;
      const progress = root.PCG_ROAD_SHINY.wildBase(save);
      if (!progress.ready || !progress.live || progress.base <= record.K || progress.base < record.lastBase ||
          root.PCG_MAP_ACTIONS.settling(save.adv) || root.PCG_TRACKING_CONTROLLER.round(record, save, progress.base) !== 'ended') return false;
      if(record.fixedTarget&&!Array.isArray(record.before))return false;
      const matching = matches(track), before = record.fixedTarget?{id:record.id,K:record.K,scope:record.scope,uids:record.before}:matching && track.captureBefore?.id === record.id && track.captureBefore?.K === record.K &&
        track.captureBefore.scope === record.scope ? track.captureBefore : { id: record.id, K: record.K, scope: record.scope, uids: [] };
      // 实时桥仅返回目标入包证据；落盘背包必须独立核对账号，不能把跨账号合并快照当作捕获证明。
      const evidence = root.PCG_NATIVE_NAVIGATION?.evidence?.(record), local = root.PCG_SAVE.read(true);
      const inventory = root.PCG_BERRIES.scope(local) === record.scope ? local : {};
      if (!root.PCG_CAPTURE_OUTCOME.confirmed(before, inventory, evidence)) return false;
      const finished = { id: record.id, K: record.K, scope: record.scope, name: name(record.id) };
      if(record.fixedTarget&&record.count+1<record.goal){record.count++;record.needsNext=true;record.keys=[];record.paused='';record.entered=record.armed=false;installed=false;plan=paddingTrack=null;clearTrack();remember();captured?.(finished,save,true);return true;}
      complete(); if (matching || !track) clearTrack(); captured?.(finished, save, matching || !track);
      return true;
    }
    function evaluate(save, options, track) {
      if (!record) return null;
      if (!scoped(save)) return plan = wait('blocked', '等待原账号实时进度');
      const progress = root.PCG_ROAD_SHINY.wildBase(save);
      if (!progress.ready || !progress.live) return plan = wait('blocked', '等待有效实时遇敌计数，预约保留');
      const base = progress.base;
      if (matches(track) && track.restarted) {
        if (!record.entered) { record.entered = true; remember(); }
        return plan = wait('settling', '已进图，本轮等待结算');
      }
      if (record.entered || record.armed && !installed) return plan = wait('blocked', '上次已准备或执行进图；刷新后无法确认落点，请先核实本轮结算');
      if (record.paused) return plan = wait('blocked', record.paused);
      if (matches(track) && track.failure) {
        if (record.keys.length) { record.paused = track.failure; remember(); }
        return plan = wait('blocked', track.failure);
      }
      if (base < record.lastBase) { record.paused = '进度回退，取消后重新预约'; remember(); return plan = wait('invalid', record.paused); }
      if (paddingTrack?.failure || paddingTrack && !root.PCG_TRACKING_CONTROLLER.source(paddingTrack, save, base)) {
        if(root.PCG_TRACKING_RECOVERY.sourceRecoverable(paddingTrack)&&root.PCG_TRACKING_RECOVERY.sourceFailure(paddingTrack,save,base)==='source-reset')
          return plan=wait('waiting','垫步来源变化，保留预约，等待实时重新核对');
        record.paused = paddingTrack.failure || '垫步来源已变化，取消后重新预约'; remember();
        return plan = wait('blocked', record.paused);
      }
      if (base > record.lastBase) { record.lastBase = base; remember(); }
      if(record.fixedTarget&&record.needsNext)return plan=wait('waiting','同一目标已保留，正在查找下一闪点');
      if(save?.adv?.roadRate!==undefined){
        const actual=root.PCG_ROAD_SHINY.tierAt(save,record.K,record.tier);
        if(actual<0){paddingTrack=null;return plan=wait('waiting','原闪点待核实，目标保留，不消耗树果');}
        if(actual!==record.tier){record.tier=actual;if(matches(track))track.tier=actual;remember();}
      }
      if (installed && record.keys.length === 0) return plan = { state: 'confirmed', confirmed: true, ready: false, reason: '普通手选，使用原实时追踪复核' };
      if (!root.PCG_TARGET_BERRIES.rebuildReservation) return plan = wait('blocked', '等待预约复核模块');
      planReservation ||= root.PCG_TARGET_BERRIES.createReservationPlanner?.() || root.PCG_TARGET_BERRIES.rebuildReservation;
      plan = planReservation(record, save, options);
      if(record.fixedTarget&&!record.allowRandom&&plan?.track?.safe){
        const exact=root.PCG_ROAD_DISPLAY_PLAN.exactRow(plan.track,base,false);
        if(!exact)plan=wait('waiting','当前只有随机阶段方案，未授权放宽，等待同形态路线');
        else if(plan.row){const row=root.PCG_ROAD_DISPLAY_PLAN.exactRow(plan.row,base,false);if(!row)plan=wait('waiting','当前实际果效尚不能确认目标形态');else plan={...plan,row,track:exact};}
        else plan={...plan,track:exact};
      }
      // 预约物种暂时无法复现不代表绝对闪点消失。只向垫步提供保守的赶路边界，
      // 不当作已验证捕获路线，不交给进图执行器，不授权任何果子。
      const widest = root.PCG_PADDING_STRATEGY.maxRouteWild();
      const boundary = record.K - widest;
      const travel = plan.track?.safe ? {...plan.track,entryPool:plan.track.entries,routeUnknown:false,queueTarget:true,natural:false,riskPaused:false,restarted:false} :
        plan.state==='waiting' && /暂无法复现预约精灵|实际路线预计无法保持|当前只有随机阶段方案|当前实际果效尚不能确认目标形态/.test(plan.reason||'') && Number.isSafeInteger(base) && boundary>base && widest>0
        ? {id:record.id,K:record.K,scope:record.scope,tier:record.tier,safe:false,queueTarget:true,deferred:true,
           routeUnknown:true,natural:false,riskPaused:false,restarted:false,chId:null,contextKey:null,probability:0,routes:[],j:widest,entryK:boundary,entries:[boundary],entryPool:[boundary],lastBase:base} : null;
      if(!installed&&plan.state==='waiting'&&!travel&&record.fixedTarget&&base<=record.K&&base>=boundary)plan={...plan,reason:(plan.reason||'当前条件待核对')+'；原K保留，继续野遇可能错过，请先停止增加野遇计数的操作'};
      if (!installed && ['waiting','ready'].includes(plan.state) && travel) {
        if (!paddingTrack) paddingTrack = travel;
        else { const origin = paddingTrack.origin; Object.assign(paddingTrack, travel, { origin }); }
      } else if (!installed) paddingTrack = null;
      return plan;
    }
    function activate(save, base, choose) {
      if (!record || !plan?.confirmed || !plan.row || !canChange(save, base)) return false;
      const captureOutcome = root.PCG_CAPTURE_OUTCOME.evaluate(save, plan.row, record.K, root.PCG_ACTUAL_ODDS.create(save));
      if (captureOutcome.state !== 'catch' || choose({ ...plan.row, captureOutcome }, record.K, plan.contextKey, record.tier, save, base, true, true) === false) return false;
      installed = true; paddingTrack = null; view(record, base); return true;
    }
    function activateOrdinary(row, K, contextKey, tier, save, base, choose,single=false,fixedTarget=false,goal=1,allowRandom=false,previousTrack=null,queueExact=false) {
      // 明确重新选择同一目标，只解除已核实的未提交来源暂停；原地回档、
      // 账户变化、未知进图及已产生执行回执仍不得借重选绕过。
      const same=record&&record.id===row.id&&record.K===K&&record.tier===tier&&scoped(save),progress=root.PCG_ROAD_SHINY.wildBase(save);
      const sourcePaused=/^(进度回退或节点重置（节点|垫步来源核对未通过（(?:节点重置|章节变化)|已切换来源章节|垫步来源已变化)/.test(record?.paused||'');
      const checkedTrack=matches(previousTrack)&&previousTrack.failureCode==='source-reset'&&previousTrack.sourceFailureBeforeSubmit===true&&root.PCG_TRACKING_RECOVERY.sourceFailure(previousTrack,save,base)==='source-reset';
      // 旧版刷新后没有 track 内存：仅显式重选、明确从未准备/进图、可复核的来源提示。
      const sourceRetry=same&&(sourcePaused||checkedTrack&&/^(进度回退或节点重置)/.test(record?.paused||''))&&(checkedTrack||!previousTrack)&&
        !record.entered&&!record.armed&&!previousTrack?.restarted&&!previousTrack?.landingRecoveryUsed&&
        progress.ready&&progress.live&&base===progress.base&&base>=record.lastBase&&base<K&&canChange(save,base)&&
        row.captureOutcome?.state==='catch'&&
        !!root.PCG_ROUTING.selectRoute(row,base,true);
      if(same&&(record.entered||record.armed||record.paused&&!record.keys.length&&!sourceRetry))return false;
      if (record?.keys.length && record.id === row.id && record.K === K && record.tier === tier && scoped(save)) {
        // 同一个预约重新点选：只有已明确变化的来源可重新验证；未知进图、回退不可借此重试。
        const progress = root.PCG_ROAD_SHINY.wildBase(save);
        if (!progress.ready || !progress.live || base !== progress.base || base < record.lastBase ||
            base >= K || !canChange(save, base) || record.entered || record.armed) return false;
        if (record.paused) {
          const sourceChanged = sourceRetry||/^(已切换来源章节|垫步来源已变化|垫步来源核对未通过（章节变化)/.test(record.paused);
          if (!sourceChanged || row.captureOutcome?.state !== 'catch' ||
              !root.PCG_ROUTING.selectRoute(row, base, true)) return false;
          record = { ...record, base, lastBase: base, paused: '' };
          plan = paddingTrack = null; installed = false; clearTrack(); remember();
        }
        if(queueExact&&!record.queueExact){record.queueExact=true;record.needsNext=false;remember();}if(single&&!record.oneTimeTrack){record.oneTimeTrack=true;remember();}acceptShownChance(row,fixedTarget&&allowRandom);view(record, base); return true;
      }
      if (!select({ ...row, K, tier, oneTimeTrack:single, fixedTarget,goal,allowRandom,queueExact }, save, base, false)) return false;
      if (choose(row, K, contextKey, tier, save, base, true, true) === false) return false;
      if(sourceRetry){record.paused='';record.lastBase=base;remember();}
      installed = true; plan = { state: 'confirmed', confirmed: true, ready: false }; return true;
    }
    function awaitNext(){
      if(!record?.fixedTarget||record.queueExact)return false;
      record.needsNext=true;record.keys=[];record.oneTimeFruit=false;record.entered=record.armed=false;installed=false;plan=paddingTrack=null;
      clearTrack();remember();return true;
    }
    // 已有目标但当前天气/节点/捕获条件暂不可复现，先解除旧的未提交路线，保持绝对 K。
    // 仅在未进图、未提交和同账号真实进度前进时调用，不重放旧的单次用果授权。
    function holdCurrent(save, track, base) {
      const progress=root.PCG_ROAD_SHINY.wildBase(save);
      if(!record?.fixedTarget||record.needsNext||record.paused||record.entered||record.armed||!installed||!matches(track)||
        track.restarted||track.failure||track.landingRecoveryUsed||!scoped(save)||!progress.ready||!progress.live||
        base!==progress.base||base<record.lastBase||base>record.K)return false;
      record.keys=[];record.oneTimeFruit=false;record.lastBase=base;
      installed=false;plan=wait('waiting','当前条件变化，保留原闪点，自动重新核对');paddingTrack=null;
      clearTrack();remember();return true;
    }
    function releaseMissedUnentered(save,track,base){
      const progress=root.PCG_ROAD_SHINY.wildBase(save);
      if(!record?.fixedTarget||!installed||!matches(track)||record.paused||record.armed||record.entered||
        track.restarted||track.landingRecoveryUsed||track.failure||track.actualEncounter||!scoped(save)||!progress.ready||!progress.live||
        progress.base!==base||base<=record.K||base<record.lastBase||root.PCG_TRACKING_CONTROLLER.round(track,save,base)!=='ended')return false;
      // 下一次 evaluate + advanceExpiredUninstalled 仍独立查真实入包后才进入下一 K。
      installed=false;plan=wait('expired','原闪点已过，等待实际入包核实');paddingTrack=null;clearTrack();remember();return true;
    }
    // 未曾准备提交或进图的固定预约才能在旧 K 过期后继续找同一形态；不把经过 K 当失败或入包证据。
    function advanceExpiredUninstalled(save,track){
      if(!record?.fixedTarget||record.needsNext||record.paused||!Array.isArray(record.before)||installed||track||
        record.armed||record.entered||plan?.state!=='expired'||!scoped(save))return false;
      const progress=root.PCG_ROAD_SHINY.wildBase(save);
      if(!progress.ready||!progress.live||!Number.isSafeInteger(progress.base)||progress.base<=record.K||progress.base<record.lastBase||
        root.PCG_MAP_ACTIONS.settling(save.adv)||root.PCG_TRACKING_CONTROLLER.round(record,save,progress.base)!=='ended')return false;
      const local=root.PCG_SAVE.read(true),scope=record.scope,bridge=root.PCG_NATIVE_NAVIGATION;
      const evidence=bridge?.evidence?.(record),localProgress=local&&root.PCG_ROAD_SHINY.wildBase(local);
      if(bridge?.evidence ? evidence?.scope!==scope||evidence?.id!==record.id||evidence?.K!==record.K||!Array.isArray(evidence.caught) :
        root.PCG_BERRIES.scope(local)!==scope||!Array.isArray(local?.mons)||!localProgress?.ready||!localProgress.live||localProgress.base<=record.K)
        {plan=wait('holding','原闪点已过，等待实际入包记录核实，不重做本轮');return false;}
      const before={id:record.id,K:record.K,scope,uids:record.before};
      if(root.PCG_CAPTURE_OUTCOME.confirmed(before,root.PCG_BERRIES.scope(local)===scope?local:{},evidence))return settleCaptured(save,track);
      if(record.queueExact){paused('队列原K已过且未核实入包，保留原预约，不追其他闪点');return false;}
      return awaitNext();
    }
    function advanceFixed(row,K,contextKey,tier,save,base,choose){
      const progress=root.PCG_ROAD_SHINY.wildBase(save);
      if(!record?.fixedTarget||record.queueExact||!record.needsNext||record.paused||record.entered||record.armed||!scoped(save)||!progress.ready||!progress.live||base!==progress.base||base<record.lastBase||
        row.id!==record.id||!Number.isSafeInteger(K)||K<=record.K||K<base||!canChange(save,base)||
        !record.allowRandom&&row.probability!==1||row.captureOutcome?.state!=='catch')return false;
      const before=baseline(record.id,K,save);if(!before)return false;
      record={...record,K,tier,base,lastBase:base,keys:[],oneTimeFruit:false,needsNext:false,before,entered:false,armed:false,paused:''};
      installed=false;plan=paddingTrack=null;clearTrack();remember();
      if(choose(row,K,contextKey,tier,save,base,true,true)===false)return paused('新闪点条件已变化，等待手动核对');
      installed=true;plan={state:'confirmed',confirmed:true,ready:false};return true;
    }
    // 仅显示本轮只读计划的等待原因，不把暂缺库存或路线写成永久停用。
    function waitingNext(reason) {
      if(record?.needsNext&&!record.paused&&!record.entered&&!record.armed&&plan?.state==='waiting')plan=wait('waiting',reason);
    }
    function resumeSourcePause(save,track,base){
      if(!record||!scoped(save)||record.entered||record.armed||!root.PCG_TRACKING_RECOVERY.sourceRecoverable(track)||track.scope!==record.scope||track.id!==record.id||track.K!==record.K||base<record.lastBase)return false;
      if(record.paused&&!/^(进度回退或节点重置|已切换来源章节|垫步来源已变化|垫步来源核对未通过)/.test(record.paused))return false;
      if(record.paused){record.paused='';record.lastBase=base;remember();}
      return true;
    }
    function canRun(save, track) {
      if(track&&!track.restarted&&root.PCG_ROAD_SHINY.tierAt(save,track.K,track.tier)<0)return false;
      if(record?.fixedTarget&&(record.paused||record.needsNext||!scoped(save)||!matches(track)))return false;
      if (!record || !record.keys.length && installed) return true;
      if (!installed || !matches(track) || !scoped(save)) return false;
      if (track.restarted) return true;
      if (!plan?.confirmed) return false;
      const p = root.PCG_ROAD_SHINY.wildBase(save);
      if (!p.ready || !p.live || p.base < record.lastBase || p.base >= record.K) return false;
      const odds = root.PCG_ACTUAL_ODDS.create(save);
      return odds.eligible(track.chId, record.tier, record.K) && root.PCG_CAPTURE_OUTCOME.evaluate(save, track, record.K, odds).state === 'catch';
    }
    function render(save, base, track, running, eating=false) {
      get('pc-reservation-actions').hidden = !record;
      if (!record) return false;
      const waitingFruit = record.keys.length > 0 && !installed, label = '目标';
      const viewButton = get('pc-reservation-view'), cancelButton = get('pc-reservation-cancel');
      viewButton.textContent = '查看' + label + '闪点'; cancelButton.textContent = '取消' + label;
      viewButton.title = '仅切换候选浏览，不改变当前追踪或自动操作'; viewButton.setAttribute?.('aria-label', viewButton.textContent + '：' + viewButton.title);
      cancelButton.title = '解除当前' + label + '，保留尚未过期的原闪点';
      if (!root.PCG_ROAD_SHINY.wildBase(save).live) base = record.lastBase;
      if (installed && matches(track) && (plan?.confirmed || track.restarted) && running) return false;
      root.PCG_HUD_UI.renderTracking(get('pc-track'),{ id: record.id, name: name(record.id)+(record.fixedTarget&&record.goal>1?' · '+record.count+'/'+record.goal:''),
        K: record.K, remaining: record.needsNext ? null : record.K - base, state: !running || record.paused || plan?.state === 'invalid' || (plan?.state === 'blocked' && (record.armed || record.entered || matches(track)&&track.failure)) ? 'paused' : plan?.state === 'expired' ? 'missed' : ['blocked','holding'].includes(plan?.state)||record.needsNext ? 'holding' : waitingFruit ? (eating?'preparingFruit':'reserved') : 'deferred',
        message: !scoped(save) ? '目标账号或背包未确认' : record.paused?record.paused:plan?.state === 'expired' ? plan.reason : !running ? '目标已保留，自动追踪暂停' : eating ? '正在准备所需果，等待实际生效' : '目标已锁定 · ' + (plan?.reason || '等待实时复核') });
      return true;
    }
    return { clearOneTimeTrack(){if(record?.oneTimeTrack){record.oneTimeTrack=false;remember();}}, restore, select, cancel, complete, paused, awaitNext, releaseMissedUnentered, advanceExpiredUninstalled, advanceFixed, holdCurrent, waitingNext, settleCaptured, evaluate, activate, activateOrdinary, render, matches, scoped, arm, resumeSourcePause, canRun, get paddingTrack() { return paddingTrack; }, get active() { return !!record; },
      get installed() { return installed; }, get locked() { return !!record && (record.keys.length > 0 || record.oneTimeTrack || record.fixedTarget || !installed); }, get record() { return record; }, get plan() { return plan; } };
  }
  root.PCG_ROAD_RESERVATION = { create };
})(typeof window !== 'undefined' ? window : globalThis);
