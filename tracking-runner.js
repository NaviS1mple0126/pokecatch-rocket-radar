// 提前导航与临界轻量监视；动作只调用原生按钮适配层。
(function (root) {
  'use strict';
  function create(options) {
    let attempt = null, busy = false, cancelled = false;
    let previousBase = null, previousAt = 0, interval = 1000, navigationMs = 3500;
    const clock = options.clock || Date.now;
    const baseOf = save => root.PCG_ROAD_SHINY.wildBase(save).base;
    const modal = () => !!root.PCG_MAP_ACTIONS.isBlocked?.();
    function cancel(reason, recoverable = false) {
      cancelled = true;
      if (reason && attempt?.track) { attempt.track.failure = reason; attempt.track.retryNextRound = recoverable; }
      attempt = null;
    }
    function valid(task, save) {
      return attempt === task && !cancelled && options.enabled() && options.getTrack() === task.track &&
        !root.document?.hidden && root.PCG_BERRIES.scope(save) === task.track.scope &&
        save.adv?.chapter === task.chapter && (save.adv?.node ?? 0) >= task.node && baseOf(save) >= task.base &&
        baseOf(save) <= Math.max(...task.track.entries) && !modal();
    }
    function pulse() {
      const track = options.getTrack();
      if (!track || !options.enabled() || track.restarted || track.failure || !track.safe) { cancel(); return; }
      if (root.document?.hidden) { cancel('游戏页位于后台，插件已停止换图；回到前台后请重新选择目标'); return; }
      if (modal()) { cancel(); return; }
      const save = root.PCG_SAVE.read(true);
      if (!save) { cancel('无法核对最新存档，已停止换图'); return; }
      const base = baseOf(save), now = clock();
      if (previousBase !== null && base > previousBase) interval = Math.max(75, (now - previousAt) / (base - previousBase));
      if (base !== previousBase) { previousBase = base; previousAt = now; }
      const lead = Math.max(4, Math.ceil((navigationMs + 1500) / interval));
      if (!attempt) {
        if (track.entryK - base > lead || base > Math.max(...track.entries) || options.busy() || modal()) return;
        const task = { track, chapter: save.adv?.chapter, node: save.adv?.node ?? 0, base, prepared: null };
        attempt = task; cancelled = false; busy = true; options.lock(true);
        const started = clock();
        Promise.resolve(root.PCG_MAP_ACTIONS.prepare(track.chId, () => valid(task, root.PCG_SAVE.read(true))))
          .then(prepared => {
            navigationMs = Math.max(500, clock() - started);
            if (attempt !== task) return;
            if (!prepared) { cancel('地图准备未完成或条件已变化，请重新选择目标'); return; }
            task.prepared = prepared;
          }).catch(() => cancel('地图准备失败，已停止旧计划'))
          .finally(() => { busy = false; options.lock(false); });
        return;
      }
      const task = attempt;
      if (base > Math.max(...track.entries)) { cancel('已错过全部合法入图点，本轮停止换图，结束后重新规划', true); return; }
      if (!valid(task, save)) { cancel('存档、章节或条件已变化，旧进图计划已停止'); return; }
      if (!task.prepared || busy || options.busy() || save.adv?.battle || save.adv?.event) return;
      if (!track.entries.includes(base)) return;
      const validate = fresh => valid(task, fresh) && root.PCG_TRACKING.evaluate(track, fresh, baseOf(fresh), root.PCG_ENCOUNTERS.create(fresh)).state === 'ready' &&
        !!root.PCG_TRACKING.landing(track, fresh, baseOf(fresh));
      const result = root.PCG_MAP_ACTIONS.commit(task.prepared, validate,
        fresh => root.PCG_BERRIES.scope(fresh) === track.scope && root.PCG_TRACKING.landing(track, fresh, baseOf(fresh)));
      if (!result.clicked) return;
      if (result.ok) Object.assign(track, result.plan, { restarted: true, lastBase: result.plan.entryK });
      else track.failure = '原生进图后落点未通过核对，已停止旧计划；未修改游戏计数';
      cancel(); options.refresh?.();
    }
    return { pulse, cancel, get busy() { return busy; }, get critical() { return !!attempt; } };
  }
  root.PCG_TRACKING_RUNNER = { create };
})(typeof window !== 'undefined' ? window : globalThis);
