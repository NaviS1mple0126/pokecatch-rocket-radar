// 只保存扩展选项，账号切换和迟到读取不能覆盖用户刚做的设置。
(function (root) {
  'use strict';
  // 兼容早期偏好，仅在内存中迁移。读取配置不能自行授权，旧版仍可读原键。
  function restoreOptions(defaults, stored) {
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return null;
    const fixed = stored.reservation?.fixedTarget;
    const roadMode = stored.roadMode ?? (fixed ? 'fixed' : stored.autoTrack === true ? 'automatic' : 'idle');
    const result = {
      ...defaults, ...stored,
      roadMode: ['fixed', 'automatic', 'idle'].includes(roadMode) ? roadMode : 'idle',
      autoName: stored.autoName ?? stored.candidateName ?? '',
      autoTier: stored.autoTier ?? stored.candidateTier ?? 'all',
      candidateScope: stored.candidateScope ?? (stored.includeNonBonusForms === true ? 'missing' : 'bonus')
    };
    for (const option of ['autoTrack', 'trackBerry', 'targetCapture', 'targetShiny']) {
      if (option in result) result[option] = stored[option] === true;
    }
    if (result.roadMode === 'idle' || (result.roadMode === 'fixed' && !fixed)) result.autoTrack = false;
    if ('padding' in defaults) {
      const padding = stored.padding;
      result.padding = padding && typeof padding === 'object' && !Array.isArray(padding)
        ? { ...defaults.padding, ...padding, enabled: padding.enabled === true }
        : { ...defaults.padding, enabled: false };
    }
    return result;
  }
  function create({ read, apply, changed, storage = root.chrome?.storage?.local, clock = Date.now }) {
    let key = '', revision = 0, ready = false, loading = false, retryAt = 0;
    const defaults = read();
    async function sync(save) {
      const scope = root.PCG_BERRIES.scope(save), next = scope && 'pcg.roadPreferences.v1.' + scope;
      if (!next || (next === key && (ready || loading || clock() < retryAt))) return;
      if (next !== key) {
        key = next; ready = false; retryAt = 0;
        apply(JSON.parse(JSON.stringify(defaults)));
      }
      const rev = ++revision; loading = true;
      try {
        const data = await storage.get(next);
        if (key !== next || rev !== revision) return;
        const restored = restoreOptions(defaults, data[next]);
        if (restored) apply(restored);
        ready = true; loading = false; retryAt = 0; changed();
      } catch {
        if (key === next && rev === revision) { loading = false; retryAt = clock() + 1500; changed(); }
      }
    }
    function remember() {
      if (!key) return;
      revision++; ready = true; loading = false; retryAt = 0;
      const snapshot = read();
      return storage?.set?.({ [key]: snapshot })?.catch?.(() => {});
    }
    return { sync, remember, get ready() { return ready; } };
  }
  function bind(options) {
    const state = create(options), get = options.get || (id => options.host.querySelector('#' + id));
    const modern=!!get('pc-road-browse-search');
    const ids = ['pc-auto-track', 'pc-road-scope', 'pc-target-capture', 'pc-target-shiny', 'pc-show-all', 'pc-show-details',
      modern?'pc-road-browse-search':'pc-road-search', 'pc-road-rarity', 'pc-road-sort', 'pc-padding-mode', 'pc-padding-chapter', 'pc-padding-cutoff'];
    if(modern)ids.push('pc-road-browse-scope','pc-road-browse-sort','pc-road-auto-name','pc-road-auto-tier');
    for (const id of ids) {
      const control = get(id), event = id === 'pc-road-search'||id==='pc-road-browse-search'||id==='pc-road-auto-name' ? 'oninput' : 'onchange';
      if(!control)continue;
      const original = control[event];
      control[event] = function (...args) {
        const checked = this.checked, value = this.value;
        state.sync(root.PCG_SAVE.read(true));
        this.checked = checked; this.value = value;
        const result = original?.apply(this, args); state.remember(); return result;
      };
    }
    for (const id of ['pc-track-berry', modern?'pc-road-browse-clear':'pc-road-filter-clear']) {
      const control = get(id), original = control.onclick;
      control.onclick = function (...args) { state.sync(root.PCG_SAVE.read(true)); const value = original?.apply(this, args); state.remember(); return value; };
    }
    return state;
  }
  function reselect({ get, reset, apply, changed, storage = root.chrome?.storage?.local, clock = Date.now }) {
    let key = '', revision = 0, ready = false, loading = false, retryAt = 0;
    return {
      async sync(save) {
        const scope = root.PCG_BERRIES.scope(save), next = scope && 'pcg.reselect.' + scope;
        if (!next || (next === key && (ready || loading || clock() < retryAt))) return;
        if (next !== key) {
          key = next; ready = false; retryAt = 0;
          apply({ enabled: false, seconds: 30 }); reset();
        }
        const rev = ++revision; loading = true;
        try {
          const data = await storage.get(next);
          if (revision !== rev || key !== next) return;
          if (data?.[next]) apply(data[next]);
          ready = true; loading = false; retryAt = 0; changed();
        } catch {
          if (revision === rev && key === next) { loading = false; retryAt = clock() + 1500; }
        }
      },
      remember() {
        revision++; ready = true; loading = false; retryAt = 0;
        if (key) storage?.set({ [key]: get() })?.catch?.(() => {});
        reset(); changed();
      }
    };
  }
  root.PCG_ROAD_PREFERENCES = { create, bind, reselect };
})(typeof window !== 'undefined' ? window : globalThis);
