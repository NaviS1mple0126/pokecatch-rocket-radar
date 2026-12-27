// 只保存扩展选项，账号切换和迟到读取不能覆盖用户刚做的设置。
(function (root) {
  'use strict';
  function create({ read, apply, changed, storage = root.chrome?.storage?.local }) {
    let key = '', revision = 0, ready = false;
    const defaults = read();
    async function sync(save) {
      const scope = root.PCG_BERRIES.scope(save), next = scope && 'pcg.roadPreferences.v1.' + scope;
      if (!next || next === key) return;
      key = next; ready = false;
      const rev = ++revision;
      apply(JSON.parse(JSON.stringify(defaults)));
      try {
        const data = await storage.get(next);
        if (key !== next || rev !== revision) return;
        if (data[next] && typeof data[next] === 'object') apply({ ...defaults, ...data[next], roadMode:data[next].roadMode??(data[next].reservation?.fixedTarget?'fixed':data[next].autoTrack?'automatic':'idle'),autoName:data[next].autoName??data[next].candidateName??'',autoTier:data[next].autoTier??data[next].candidateTier??'all',candidateScope: data[next].candidateScope ?? (data[next].includeNonBonusForms === true ? 'missing' : 'bonus') });
        ready = true; changed();
      } catch { if (key === next) { ready = true; changed(); } }
    }
    function remember() {
      if (!key) return;
      revision++; ready = true;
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
  function reselect({ get, reset, apply, changed, storage = root.chrome?.storage?.local }) {
    let key = '', revision = 0;
    return {
      sync(save) {
        const scope = root.PCG_BERRIES.scope(save), next = scope && 'pcg.reselect.' + scope;
        if (!next || next === key) return;
        key = next; const rev = ++revision;
        apply({ enabled: false, seconds: 30 }); reset();
        Promise.resolve(storage?.get(next)).then(data => {
          if (revision !== rev || key !== next || !data?.[next]) return;
          apply(data[next]); changed();
        }).catch(() => {});
      },
      remember() { revision++; if (key) storage?.set({ [key]: get() })?.catch?.(() => {}); reset(); changed(); }
    };
  }
  root.PCG_ROAD_PREFERENCES = { create, bind, reselect };
})(typeof window !== 'undefined' ? window : globalThis);
