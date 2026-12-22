// 刷新恢复只保存扩展意图，先校验再重新规划，不恢复旧DOM按钮或导航Promise。
(function (root) {
  'use strict';
  const KEY = 'pcg.roadResume.v1', TTL = 12 * 3600000;
  function cleanTrack(track) {
    if (!track || !Number.isSafeInteger(track.id) || !Number.isSafeInteger(track.K)) return null;
    const keys = ['id', 'name', 'rate', 'K', 'tier', 'chId', 'j', 'entryK', 'entries', 'entryPool', 'probability',
      'safe', 'manual', 'restarted', 'failure', 'scope', 'lastBase', 'origin', 'captureBefore', 'queueTarget'];
    return Object.fromEntries(keys.filter(k => track[k] !== undefined).map(k => [k, track[k]]));
  }
  function validate(intent, save, now = Date.now()) {
    if (!intent?.enabled || !intent.autoTrack || !intent.track) return { action: 'none' };
    if (!Number.isFinite(intent.at) || now < intent.at || now - intent.at >= TTL) return { action: 'reject', reason: '上次追踪记录已过期' };
    if (!save || !root.PCG_BERRIES.scope(save)) return { action: 'wait', reason: '等待实时存档' };
    const track = intent.track, base = root.PCG_ROAD_SHINY.wildBase(save).base, a = save.adv || {};
    if (track.scope !== root.PCG_BERRIES.scope(save)) return { action: 'reject', reason: '账号或地区背包已变化，不恢复旧任务' };
    if (!Number.isSafeInteger(base) || base < track.lastBase) return { action: 'reject', reason: '真实进度回退，不恢复旧任务' };
    if (a.event || a.zone || a.league || a.tower || root.PCG_OFFLINE_AUTO_V2_API?.busy || root.PCG_OFFLINE_LAUNCHER?.held)
      return { action: 'wait', reason: '特殊挑战或离线任务中，等待原任务结束' };
    if (root.document?.hidden || root.PCG_MAP_ACTIONS?.hasModal?.()) return { action: 'wait', reason: '等待前台与弹窗关闭' };
    if (!Array.isArray(track.entries) || !track.entries.length || !track.entries.every(Number.isSafeInteger) ||
      !Number.isInteger(track.chId) || !root.PC_ENCOUNTER_DATA.chapters[track.chId] ||
      track.chId > (a.unlocked ?? a.chapter ?? -1)) return { action: 'reject', reason: '旧目标路线数据无效或章节未解锁' };
    if (!Number.isSafeInteger(track.lastBase) || !Number.isSafeInteger(track.entryK) || !Number.isFinite(track.probability) || !track.origin || track.failure)
      return { action: 'reject', reason: '恢复记录缺少完整来源或目标条件' };
    if (track.restarted) {
      if (a.chapter !== track.chId) return { action: 'reject', reason: '已离开原目标章节，不恢复旧任务' };
    } else if (!root.PCG_TRACKING_CONTROLLER.source(track, save, base))
      return { action: 'reject', reason: '来源章节或循环配置已变化，不恢复旧任务' };
    if (base > track.K && root.PCG_TRACKING_CONTROLLER.round(track, save, base) === 'ended')
      return { action: 'ended', track, reason: '原轮次已结算，先核对入包证据再规划下一轮' };
    return { action: 'restore', track: { ...track, deferred: !track.restarted, contextKey: '' } };
  }
  function create(options = {}) {
    const storage = options.storage || root.chrome?.storage?.local, clock = options.clock || Date.now;
    let enabled = false, loaded = false, pending = null, blocked = false, generation = 0;
    let writing = Promise.resolve(), last = '', lastAt = 0, message = '';
    function persist(value) {
      writing = writing.catch(() => {}).then(() => storage?.set?.({ [KEY]: value })).catch(() => { message = '恢复意图保存失败，本次不保证刷新续接'; });
      return writing;
    }
    const ready = Promise.resolve().then(() => storage?.get?.(KEY)).then(data => {
      if (generation) return;
      const value = data?.[KEY]; enabled = !!value?.enabled; blocked = !!value?.stopped;
      pending = value?.track && !blocked ? value : null;
    }).catch(() => { message = '恢复选项读取失败，未自动恢复'; }).finally(() => { loaded = true; });
    function configure(on) {
      generation++; enabled = !!on; pending = null; blocked = false; last = '';
      void persist({ enabled, stopped: false });
    }
    function stop(reason = '已手动停止，不自动恢复') {
      generation++; pending = null; blocked = true; message = reason; last = '';
      void persist({ enabled, stopped: true });
    }
    function observe(track, save, opts = {}) {
      if (!loaded || !enabled || blocked || pending || !opts.autoTrack || opts.hold || !track || !save) return;
      if (track.failure) { stop(track.failure); return; }
      const cleaned = cleanTrack(track);
      if (!cleaned || track.scope !== root.PCG_BERRIES.scope(save)) return;
      cleaned.origin ||= root.PCG_TRACKING_CONTROLLER.anchor(save, save.wildN);
      const value = { enabled, stopped: false, autoTrack: true, at: clock(), track: cleaned,
        settings: { filterDex: !!opts.filterDex, candidateSort: opts.candidateSort === 'rarity' ? 'rarity' : 'dex' } };
      const signature = JSON.stringify({ ...value, at: 0 });
      if (signature === last && clock() - lastAt < 30000) return;
      last = signature; lastAt = clock(); void persist(value);
    }
    function take(save) {
      if (!loaded || !pending || blocked) return { action: 'none' };
      const result = validate(pending, save, clock());
      if (result.action === 'wait') { message = result.reason; return result; }
      if (result.action === 'restore' || result.action === 'ended') result.settings = pending.settings;
      pending = null; message = result.reason || '已读取旧任务，等待新鲜路线复核';
      // 在进入新控制器之前先消费旧意图，避免异常重入重复恢复。
      generation++; void persist({ enabled, stopped: result.action === 'reject' });
      if (result.action === 'reject') blocked = true;
      return result;
    }
    function authorize() { blocked = false; last = ''; }
    return { ready, configure, stop, observe, take, authorize, saved: () => writing,
      state: () => ({ enabled, loaded, pending: !!pending, blocked, message }) };
  }
  root.PCG_ROAD_RESUME = { create, validate, cleanTrack, KEY };
})(typeof window !== 'undefined' ? window : globalThis);
