// 仅通过地图适配层操作原生按钮。临时阻塞取消导航，保留本轮目标和来源章节。
(function (root) {
  'use strict';
  function create(options) {
    let attempt = null, preparing = null, buttonFallback = null, message = '', retryAt = 0;
    let previousBase = null, previousAt = 0, interval = 1000, navigationMs = 3500;
    let refreshPending = false;
    const clock = options.clock || Date.now;
    const read = () => root.PCG_NATIVE_NAVIGATION ? root.PCG_NATIVE_NAVIGATION.read() : root.PCG_SAVE.read(true);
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
      options.lock(false);
    }
    function cancel(reason = '') {
      attempt = null;
      if (preparing) release(preparing);
      message = reason;
      retryAt = 0;
    }
    function sameSource(track, save, base) {
      return root.PCG_TRACKING_CONTROLLER.source(track, save, base);
    }
    function valid(task, save) {
      if (!save || attempt !== task || !options.enabled() || options.getTrack() !== task.track ||
        task.track.failure || task.track.restarted || blocked()) return false;
      const base = baseOf(save);
      return sameSource(task.track, save, base) && base <= Math.max(...task.track.entries);
    }
    async function navigate(track) {
      const task = { track, prepared: null, started: clock() };
      attempt = task;
      preparing = task;
      options.lock(true);
      const started = clock();
      message = '正在准备地图';
      const report = value => { if (attempt === task) message = value; };
      try {
        const prepared = await root.PCG_MAP_ACTIONS.prepare(track.chId,
          () => valid(task, read()), options.collapse, report, buttonFallback !== track);
        if (attempt !== task) return;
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
    function pulse() {
      const track = options.getTrack();
      if (track?.handoffPending) { cancel(); return; }
      if (!track || !options.enabled() || track.restarted || track.failure || !track.safe) { cancel(); return; }
      if (root.document?.hidden) { cancel('游戏在后台，回到前台后自动复核'); return; }
      const now = clock();
      if (preparing && now - preparing.started >= 5000) {
        cancel('地图准备超时，稍后重新核对；请保持游戏在前台');
        retryAt = now + 400;
        return;
      }
      const save = read();
      if (!save) { cancel('等待实时进度恢复，暂不切图'); return; }
      const base = baseOf(save);
      if (track.deferred) {
        if (!sameSource(track, save, base)) {
          const origin = track.origin;
          track.failure = root.PCG_BERRIES.scope(save) !== track.scope ? '账号或地区背包已切换，请重新选择目标'
            : base < track.lastBase ? `进度回退（K ${track.lastBase}→${base}），请重新选择目标`
              : origin && save.adv?.chapter !== origin.chapter ? `已切换来源章节（${origin.chapter + 1}→${save.adv.chapter + 1}），请重新选择目标`
                : `进度回退或节点重置（节点 ${origin?.node}→${save.adv?.node}，轮次 ${origin?.runs}→${save.adv?.runs}），请重新选择目标`;
        } else {
          track.origin = root.PCG_TRACKING_CONTROLLER.anchor(save, base);
          track.lastBase = base;
        }
        cancel(); return;
      }
      if (base > Math.max(...track.entries)) {
        // 连续草丛跨过整个窗口时立即查找同目标的备用路线，不再多等一轮界面刷新。
        const missed = attempt?.track === track;
        cancel();
        if (missed && base <= track.K) refreshSoon();
        return;
      }
      if (!sameSource(track, save, base)) {
        track.failure = root.PCG_BERRIES.scope(save) !== track.scope ? '账号或地区背包已切换，请重新选择目标'
          : track.origin && save.adv?.chapter !== track.origin.chapter ? '已切换来源章节，请重新选择目标'
            : '进度回退或节点重置，请重新选择目标';
        cancel();
        return;
      }
      if (previousBase !== null && base > previousBase) interval = Math.max(75, (now - previousAt) / (base - previousBase));
      if (base !== previousBase) { previousBase = base; previousAt = now; }
      const next = track.entries.find(k => k >= base);
      const lead = Math.max(4, Math.ceil((navigationMs + 1500) / interval));
      if (!attempt && next - base > lead) { message = ''; return; }
      if (blocked()) { cancel('请先处理当前弹窗，关闭后自动复核进图时机'); return; }
      if (now < retryAt) return;
      if (track.origin) track.origin = root.PCG_TRACKING_CONTROLLER.anchor(save, base);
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
        !!root.PCG_TRACKING.landing(track, fresh, baseOf(fresh));
      const result = root.PCG_MAP_ACTIONS.commit(task.prepared, validate,
        (fresh, firstWild) => root.PCG_BERRIES.scope(fresh) === track.scope &&
          root.PCG_TRACKING.landing(track, fresh, firstWild ?? baseOf(fresh)),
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
      if (result.ok) Object.assign(track, result.plan, { restarted: true, lastBase: result.plan.entryK });
      else track.failure = '原生进图后落点未通过核对，已停止旧计划；未修改游戏计数';
      cancel();
      options.refresh?.();
    }
    return { pulse, cancel, get busy() { return !!preparing; }, get critical() { return !!attempt; },
      get lead() { return Math.max(4, Math.ceil((navigationMs + 1500) / interval)); }, get message() { return message; } };
  }
  root.PCG_TRACKING_RUNNER = { create };
})(typeof window !== 'undefined' ? window : globalThis);
