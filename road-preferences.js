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
      wishFallback: ['new','any','skip'].includes(stored.wishFallback)?stored.wishFallback:stored.autoTrack===true&&roadMode==='automatic'?'any':'new',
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
  const same=(a,b)=>a===b||!!a&&!!b&&typeof a==='object'&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)&&
    Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
  // 保留原键与可读旧配置。逐次写入并回读，较早操作不能覆盖新选择或串到另一账号。
  function writer(storage,clock,changed){
    let key='',generation=0,pending=null,issue='',retryAt=0,tail=Promise.resolve(),working=false;
    function use(next){if(key!==next){key=next;generation++;pending=null;issue='';retryAt=0;}}
    function flush(){
      if(!pending||working||clock()<retryAt)return tail;
      const desired=pending,rev=generation;working=true;let notify=false;
      const work=tail.then(async()=>{
        if(rev!==generation||desired!==pending)return false;
        try{
          if(!storage?.set||!storage?.get)throw Error('设置存储暂不可用');
          await storage.set({[desired.key]:desired.value});
          const found=(await storage.get(desired.key))?.[desired.key];
          if(!same(found,desired.value))throw Error('设置保存未核实');
          if(rev===generation&&pending===desired){notify=!!issue;pending=null;issue='';retryAt=0;}
          return true;
        }catch{
          if(rev===generation&&pending===desired){notify=!issue;issue='设置未保存，相关自动任务已暂停，正在重试';retryAt=clock()+1500;}
          return false;
        }
      });
      tail=work.finally(()=>{working=false;if(notify)changed();if(pending&&generation!==rev)void flush();});
      return tail;
    }
    return {use,flush,write(next,value){use(next);generation++;pending={key:next,value:JSON.parse(JSON.stringify(value))};retryAt=0;return working?tail.then(()=>flush()):flush();},
      get ready(){return pending===null;},get issue(){return issue;}};
  }
  function create({ read, apply, changed, storage = root.chrome?.storage?.local, clock = Date.now }) {
    let key = '', revision = 0, ready = false, loading = false, retryAt = 0;
    const defaults = read();
    const persistence=writer(storage,clock,changed);
    async function sync(save) {
      const scope = root.PCG_BERRIES.scope(save), next = scope && 'pcg.roadPreferences.v1.' + scope;
      if(next===key&&!persistence.ready){await persistence.flush();return;}
      if (!next || (next === key && (ready || loading || clock() < retryAt))) return;
      if (next !== key) {
        key = next; ready = false; retryAt = 0;
        persistence.use(next);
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
      return persistence.write(key,snapshot);
    }
    return { sync, remember, get scope(){return key.slice('pcg.roadPreferences.v1.'.length);},get ready() { return ready; },get persisted(){return persistence.ready;},get canExecute(){return ready&&!persistence.issue;},get issue(){return persistence.issue;} };
  }
  function bind(options) {
    const state = create(options), get = options.get || (id => options.host.querySelector('#' + id));
    const modern=!!get('pc-road-browse-search');
    const ids = ['pc-auto-track', 'pc-road-scope', 'pc-target-capture', 'pc-target-shiny', 'pc-show-all', 'pc-show-details',
      modern?'pc-road-browse-search':'pc-road-search', 'pc-road-rarity', 'pc-road-sort', 'pc-padding-mode', 'pc-padding-chapter', 'pc-padding-cutoff'];
    if(modern)ids.push('pc-road-wish-fallback','pc-road-young','pc-road-remind-ahead','pc-road-remind-sound','pc-road-browse-scope','pc-road-browse-sort','pc-road-auto-name','pc-road-auto-tier');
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
    // 速度学习拥有独立保存回调；切号时等新账号偏好就绪，避免把旧界面值写入另一账号。
    const speed = get('pc-padding-speed-learning');
    if(speed){
      const original=speed.onchange;let revision=0,pending=null;
      speed.onchange=function (...args){
        const checked=this.checked,save=root.PCG_SAVE.read(true),scope=root.PCG_BERRIES.scope(save),rev=++revision;
        if(!scope)return;
        const apply=()=>{
          if(rev!==revision||!state.ready||state.scope!==scope||root.PCG_BERRIES.scope(root.PCG_SAVE.read(true))!==scope)return;
          this.checked=checked;return original?.apply(this,args);
        };
        if(state.scope===scope&&state.ready)return apply();
        const work=pending?.scope===scope?pending.work:state.sync(save);
        pending={scope,work};return work.then(apply).finally(()=>{if(pending?.work===work)pending=null;});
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
    const persistence=writer(storage,clock,changed);
    return {
      async sync(save) {
        const scope = root.PCG_BERRIES.scope(save), next = scope && 'pcg.reselect.' + scope;
        if(next===key&&!persistence.ready){await persistence.flush();return;}
        if (!next || (next === key && (ready || loading || clock() < retryAt))) return;
        if (next !== key) {
          key = next; ready = false; retryAt = 0;
          persistence.use(next);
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
        reset(); changed();
        if(key)return persistence.write(key,get());
      },get scope(){return key.slice('pcg.reselect.'.length);},get ready(){return ready;},get persisted(){return persistence.ready;},get issue(){return persistence.issue;}
    };
  }
  root.PCG_ROAD_PREFERENCES = { create, bind, reselect, restoreOptions };
})(typeof window !== 'undefined' ? window : globalThis);
