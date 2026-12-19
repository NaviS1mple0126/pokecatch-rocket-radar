// 仅通过地图适配层操作原生按钮。临时阻塞取消导航，保留本轮目标和来源章节。
(function (root) {
  'use strict';
  function create(options) {
    let attempt = null, busy = false, message = '', retryAt = 0;
    let previousBase = null, previousAt = 0, interval = 1000, navigationMs = 3500;
    const clock = options.clock || Date.now;
    const baseOf = save => root.PCG_ROAD_SHINY.wildBase(save).base;
    const blocked = () => !!root.document?.hidden || !!root.PCG_MAP_ACTIONS.isBlocked?.();
    function cancel(reason = '') {
      attempt = null;
      message = reason;
      retryAt = 0;
    }
    function sameSource(track, save, base) {
      return root.PCG_BERRIES.scope(save) === track.scope && base >= track.lastBase &&
        (!track.origin || (save.adv?.chapter === track.origin.chapter &&
          (save.adv?.node ?? 0) >= track.origin.node && base >= track.origin.base));
    }
    function valid(task, save) {
      if (!save || attempt !== task || !options.enabled() || options.getTrack() !== task.track ||
        task.track.failure || task.track.restarted || blocked()) return false;
      const base = baseOf(save);
      return sameSource(task.track, save, base) && base <= Math.max(...task.track.entries);
    }
    async function navigate(track) {
      const task = { track, prepared: null };
      attempt = task;
      busy = true;
      options.lock(true);
      const started = clock();
      message = '正在准备地图';
      const report = value => { if (attempt === task) message = value; };
      try {
        const prepared = await root.PCG_MAP_ACTIONS.prepare(track.chId,
          () => valid(task, root.PCG_SAVE.read(true)), options.collapse, report);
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
        busy = false;
        options.lock(false);
      }
      // 地图就绪后直接复核，减少错过短暂战斗间隙的机会。
      if (attempt === task) {
        try { pulse(); }
        catch { track.failure = '进图复核异常，已停止旧计划，请重新选择目标'; cancel(); }
      }
    }
    function pulse() {
      const track = options.getTrack();
      if (!track || !options.enabled() || track.restarted || track.failure || !track.safe) { cancel(); return; }
      if (root.document?.hidden) { cancel('游戏在后台，回到前台后自动复核'); return; }
      if (blocked()) { cancel('等待游戏弹窗关闭'); return; }
      const save = root.PCG_SAVE.read(true);
      if (!save) { cancel('等待最新存档'); return; }
      const base = baseOf(save), now = clock();
      if (base > Math.max(...track.entries)) { cancel(); return; }
      if (!sameSource(track, save, base)) {
        track.failure = '账号、章节或进度已变化，请重新选择目标';
        cancel();
        return;
      }
      if (previousBase !== null && base > previousBase) interval = Math.max(75, (now - previousAt) / (base - previousBase));
      if (base !== previousBase) { previousBase = base; previousAt = now; }
      const next = track.entries.find(k => k >= base);
      const lead = Math.max(4, Math.ceil((navigationMs + 1500) / interval));
      if (!attempt && next - base > lead) return;
      if (now < retryAt) return;
      if (track.origin) {
        track.origin.base = base;
        track.origin.node = save.adv?.node ?? 0;
      }
      if (busy) return;
      if (options.busy()) { message = '等待树果续吃确认'; return; }
      if (!attempt) {
        const check = root.PCG_TRACKING.evaluate(track, save, base, root.PCG_ENCOUNTERS.create(save));
        if (!['pending', 'ready'].includes(check.state)) { cancel(check.reason); return; }
        track.origin ||= { chapter: save.adv?.chapter, node: save.adv?.node ?? 0, base };
        void navigate(track);
        return;
      }
      const task = attempt;
      if (!task.prepared || !valid(task, save)) { cancel(); return; }
      if (base !== next) { message = '地图已就绪，等待入图 k=' + next; return; }
      if (save.adv?.battle) { message = '等待当前战斗结束，最晚入图 k=' + Math.max(...track.entries); return; }
      const validate = fresh => valid(task, fresh) &&
        root.PCG_TRACKING.evaluate(track, fresh, baseOf(fresh), root.PCG_ENCOUNTERS.create(fresh)).state === 'ready' &&
        !!root.PCG_TRACKING.landing(track, fresh, baseOf(fresh));
      const result = root.PCG_MAP_ACTIONS.commit(task.prepared, validate,
        fresh => root.PCG_BERRIES.scope(fresh) === track.scope && root.PCG_TRACKING.landing(track, fresh, baseOf(fresh)),
        options.collapse);
      if (!result.clicked) { message = result.reason || '等待进图条件满足'; return; }
      if (result.ok) Object.assign(track, result.plan, { restarted: true, lastBase: result.plan.entryK });
      else track.failure = '原生进图后落点未通过核对，已停止旧计划；未修改游戏计数';
      cancel();
      options.refresh?.();
    }
    return { pulse, cancel, get busy() { return busy; }, get critical() { return !!attempt; }, get message() { return message; } };
  }
  root.PCG_TRACKING_RUNNER = { create };
})(typeof window !== 'undefined' ? window : globalThis);
