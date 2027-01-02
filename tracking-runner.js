// 仅通过地图适配层操作原生按钮。临时阻塞取消导航，保留本轮目标和来源章节。
(function (root) {
  'use strict';
  function create(options) {
    let attempt = null, preparing = null, buttonFallback = null, message = '', retryAt = 0;
    let previousBase = null, previousAt = 0, interval = 1000, navigationMs = 3500;
    let refreshPending = false;
    const clock = options.clock || Date.now;
    const read = () => root.PCG_NATIVE_NAVIGATION ? root.PCG_NATIVE_NAVIGATION.read() : root.PCG_SAVE.read(true);
    const readFresh=options.readFresh||(()=>root.PCG_NATIVE_NAVIGATION?.read?.(true));
    const baseOf = save => root.PCG_ROAD_SHINY.wildBase(save).base;
    const blocked = () => !!root.document?.hidden || !!root.PCG_MAP_ACTIONS.isBlocked?.();
    function refreshSoon() {
      if (refreshPending || !options.refresh) return;
      refreshPending = true;
      // 合并临界期复核，离开当前提交栈后重算，避免同步刷新递归或沿用旧导航。
      Promise.resolve().then(() => { refreshPending = false; options.refresh(); }).catch(() => {});
    }
    // 操作锁属于准备任务；取消后旧 Promise 即使迟到，也不能释放新任务的锁。
    function release(task) {
      if (preparing !== task) return;
      preparing = null;
      options.lock(false,task.lease);
    }
    function cancel(reason = '') {
      void attempt?.prepared?.operation?.close();attempt = null;
      if (preparing) release(preparing);
      message = reason;
      retryAt = 0;
    }
    function sameSource(track, save, base) {
      return root.PCG_TRACKING_CONTROLLER.source(track, save, base);
    }
    function valid(task, save) {
      if (!save || attempt !== task || !options.enabled() || options.getTrack() !== task.track ||
        task.track.failure || task.track.restarted || root.PCG_SHINY_INVENTORY?.autoAllowed?.(task.track,save)===false || blocked()) return false;
      const base = baseOf(save);
      return root.PCG_ROAD_SHINY.tierAt(save,task.track.K,task.track.tier)>=0 && sameSource(task.track, save, base) && base <= Math.max(...task.track.entries);
    }
    async function navigate(track) {
      const task = { track, prepared: null, started: clock() };
      task.lease = options.lock(true,track.scope);
      if (task.lease === false) return;
      attempt = task;
      preparing = task;
      const started = clock();
      message = '正在准备地图';
      const report = value => { if (attempt === task) message = value; };
      try {
        const prepared = await root.PCG_MAP_ACTIONS.prepare(track.chId,
          () => valid(task, read()), options.collapse, report, buttonFallback !== track,options.coordinator?{coordinator:options.coordinator,kind:'road',track}:null);
        if (attempt !== task) {void prepared?.operation?.close();return;}
        if (!prepared) {
          cancel(message || '等待地图就绪');
          retryAt = clock() + 400;
          return;
        }
        navigationMs = Math.max(500, clock() - started);
        task.prepared = prepared;
        message = '';
      } catch {
        if (attempt === task) {
          cancel('地图准备失败，稍后重试');
          retryAt = clock() + 1000;
        }
      } finally {
        release(task);
      }
      // 地图就绪后直接复核，减少错过短暂战斗间隙的机会。
      if (attempt === task) {
        try { pulse(); }
        catch { track.failure = '进图复核异常，已停止旧计划，请重新选择目标'; cancel(); }
      }
    }
    // 只在可入图的战斗期间补查下一帧，快照未变化时不跑路线计算。
    function watchBattle(task, snapshot) {
      if (task.watching || !root.requestAnimationFrame) return;
      task.watching = true;
      root.requestAnimationFrame(() => {
        task.watching = false;
        if (attempt !== task) return;
        if (read() === snapshot && !root.document?.hidden) watchBattle(task, snapshot);
        else pulse();
      });
    }
    let naturalSave,naturalTrack,naturalResult;
    function observeNatural(save) {
      const t=options.getTrack(),base=save?.wildN;
      if(!t||!save||t.natural||t.restarted||t.failure||t.handoffPending||t.riskPaused||!options.enabled()||
        root.PCG_SHINY_INVENTORY?.autoAllowed?.(t,save)===false||!Number.isSafeInteger(base)||t.K<base||t.K-base>=(save.adv?.nodes?.length||0)||!sameSource(t,save,base))return false;
      if(naturalSave===save&&naturalTrack===t&&!naturalResult)return false;
      const engine=root.PCG_ENCOUNTERS.create(save),odds=root.PCG_ACTUAL_ODDS.create(save),n=root.PCG_ROUTING.natural(save,base,t.K,engine,ch=>odds.eligible(ch, t.tier, t.K));
      naturalSave=save;naturalTrack=t;naturalResult=(root.PCG_TRACKING.candidateOf(t,n?.candidates)?.probability||0)+1e-9>=t.probability&&root.PCG_CAPTURE_OUTCOME.evaluate(save,{...t,chId:n.chId},t.K,odds).state==='catch';
      if(!naturalResult||options.busy())return false;
      cancel();Object.assign(t,{natural:true,normal:true,precise:false,chId:n.chId,entryK:base,j:t.K-base,entries:[base],deferred:false});refreshSoon();return true;
    }
    function pulse(observed) {
      const track = options.getTrack();
      if (!track || !options.enabled() || track.restarted || track.failure || (!track.safe && !track.riskPaused)) { cancel(); return; }
      if (root.document?.hidden) { cancel('游戏在后台，回到前台后自动复核'); return; }
      const now = clock();
      if (preparing && now - preparing.started >= 5000) {
        cancel('地图准备超时，稍后重新核对；请保持游戏在前台');
        retryAt = now + 400;
        return;
      }
      let save = observed === undefined ? read() : observed;
      if (!save) { cancel('等待实时进度恢复，暂不切图'); return; }
      let base = baseOf(save);
      if(base>track.K){cancel('已过原闪点，等待结果核对');return;}
      if(root.PCG_SHINY_INVENTORY?.autoAllowed?.(track,save)===false){cancel('家族已满或库存待核实，暂不进图');return;}
      if(root.PCG_ROAD_SHINY.tierAt(save,track.K,track.tier)<0&&!track.restarted){cancel('原闪点待核实，保留目标');return;}
      if (!sameSource(track, save, base)) {
        // 旧导航尚未提交：取消准备，再从实际进度重算同一个绝对闪点。
        if(Number.isSafeInteger(track.origin?.accountRevision)&&!track.landingRecoveryUsed){
          cancel();if(blocked()||options.busy()){message='来源变化，等待当前操作完成后重新核对';return;}
          const r=root.PCG_TRACKING_CONTROLLER.recheck(track,readFresh);
          if(r.kind==='wait'){message='来源变化，等待实时进度重新核对';return;}
          if(r.kind==='replan'){root.PCG_TRACKING_CONTROLLER.replan(track,r.save);message='已核实原生进度，等待同一闪点路线重算';refreshSoon();return;}
          if(r.save){save=r.save;base=baseOf(save);}
        }
        if(!sameSource(track,save,base)){
        const origin = track.origin;
        track.failureCode = root.PCG_TRACKING_RECOVERY.sourceFailure(track, save, base);track.sourceFailureBeforeSubmit=true;
        track.failure = root.PCG_BERRIES.scope(save) !== track.scope ? '账号或地区背包已切换，请重新选择目标'
          : base < track.lastBase ? `进度回退（K ${track.lastBase}→${base}），请重新选择目标`
            : origin && save.adv?.chapter !== origin.chapter ? `已切换来源章节（${origin.chapter + 1}→${save.adv.chapter + 1}），请重新选择目标`
              : `进度回退或节点重置（节点 ${origin?.node}→${save.adv?.node}，轮次 ${origin?.runs}→${save.adv?.runs}），请重新选择目标`;
        cancel();
        return;
        }
      }
      if (previousBase !== null && base > previousBase) interval = Math.max(75, (now - previousAt) / (base - previousBase));
      if (base !== previousBase) { previousBase = base; previousAt = now; }
      // 即使尚未进入导航提前量，也记录已验证的来源，保留自然跨章的末尾证据。
      track.origin = root.PCG_TRACKING_CONTROLLER.anchor(save, base);
      track.lastBase = base;
      // 交接暂无候选、远期暂存、窄窗口等待均继续观察来源，但不能提交旧计划。
      if (track.natural || track.handoffPending || track.riskPaused) { cancel(); return; }
      if(observeNatural(save))return;
      if(track.deferred){cancel();return;}
      if (base > Math.max(...track.entries)) {
        const missed = attempt?.track === track;
        cancel();
        if (missed && base <= track.K) refreshSoon();
        return;
      }
      const next = track.entries.find(k => k >= base);
      const lead = Math.max(4, Math.ceil((navigationMs + 1500) / interval));
      if (!attempt && next - base > lead) { message = ''; return; }
      if (blocked()) { cancel('请先处理当前弹窗，关闭后自动复核进图时机'); return; }
      if (now < retryAt) return;
      if (preparing) return;
      if (options.busy()) { message = '等待树果续吃确认'; return; }
      if (!attempt) {
        const check = root.PCG_TRACKING.evaluate(track, save, base, root.PCG_ENCOUNTERS.create(save));
        if (!['pending', 'ready'].includes(check.state)) {
          cancel(check.reason);
          if (check.recoverable) refreshSoon();
          return;
        }
        track.origin ||= root.PCG_TRACKING_CONTROLLER.anchor(save, base);
        void navigate(track);
        return;
      }
      const task = attempt;
      if (task.prepared?.operation&&!task.prepared.operation.alive()){cancel('进图凭证到期，重新核对');return;}
      if (!task.prepared || !valid(task, save)) { cancel(); return; }
      if (base !== next) {
        message = '地图已就绪，等待入图 k=' + next;
        // 原生通道准备后便逐帧观察，避免第一次到点仍等常规定时器。
        if (task.prepared.native) watchBattle(task, save);
        return;
      }
      if (save.adv?.battle) {
        message = '等待战斗结算，最晚入图 k=' + Math.max(...track.entries);
        watchBattle(task, save);
        return;
      }
      const validate = fresh => valid(task, fresh) &&
        root.PCG_TRACKING.evaluate(track, fresh, baseOf(fresh), root.PCG_ENCOUNTERS.create(fresh)).state === 'ready' &&
        (!track.captureOutcome||root.PCG_CAPTURE_OUTCOME.evaluate(fresh,track,track.K).state==='catch') &&
        !!root.PCG_TRACKING.landing(track, fresh, baseOf(fresh));
      const result = root.PCG_MAP_ACTIONS.commit(task.prepared, validate,
        (fresh, firstWild) => root.PCG_BERRIES.scope(fresh) === track.scope &&
          root.PCG_TRACKING.landed(track, fresh, firstWild ?? baseOf(fresh)),
        options.collapse);
      if (!result.clicked) {
        if (result.reprepare) cancel(result.reason);
        else if (task.prepared.native && result.unavailable) {
          // 仅明确尚未调用的能力失败可回退，调用结果未知时绝不补点。
          buttonFallback = track;
          cancel('原生通道未就绪，改用地图按钮');
        }
        else if (task.prepared.native && !root.PCG_NATIVE_NAVIGATION?.available()) cancel(result.reason);
        else {
          const fresh = read();
          const check = fresh && root.PCG_TRACKING.evaluate(track, fresh, baseOf(fresh), root.PCG_ENCOUNTERS.create(fresh));
          if (check?.recoverable) { cancel(check.reason); refreshSoon(); return; }
          message = result.reason || '等待进图条件满足';
          if (task.prepared.native) watchBattle(task, save);
        }
        return;
      }
      if (result.ok) {
        const fresh=result.plan.landingUnverified&&result.plan.landingSpecies?.length?read():null;
        const retry=fresh&&root.PCG_TRACKING.landingRetry(track,result.plan,fresh);
        if(retry){Object.assign(track,result.plan,retry);cancel('实际地图落点与预计不符；仅在下一不同合法入口复核并重试同一目标');options.refresh?.();return;}
        Object.assign(track, result.plan, { restarted: true, lastBase: result.plan.entryK });
      }
      else track.failure = '原生进图后落点未通过核对，已停止旧计划；未修改游戏计数';
      cancel();
      options.refresh?.();
    }
    return { pulse, cancel, observeNatural, get busy() { return !!preparing; }, get critical() { return !!attempt; },
      get lead() { return Math.max(4, Math.ceil((navigationMs + 1500) / interval)); }, get navigationMs() { return navigationMs; }, get message() { return message; } };
  }
  root.PCG_TRACKING_RUNNER = { create };
})(typeof window !== 'undefined' ? window : globalThis);
