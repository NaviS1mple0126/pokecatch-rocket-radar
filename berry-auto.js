// 自动续吃仅管理用户选项与任务状态；持久化只使用扩展自己的存储。
(function (root) {
  'use strict';
  const STORAGE_KEY = 'pcg.autoBerries.v1';
  function create(options = {}) {
    const rules = root.PCG_BERRIES;
    const read = options.read || rules.read;
    const clock = options.clock || Date.now;
    const storage = options.storage || root.chrome?.storage?.local;
    const use = options.use || root.PCG_BERRY_ACTIONS.eat;
    let currentScope = '', selected = [], prefs = {}, blocked = {}, loaded = false, busy = false, generation = 0;
    let loading = null, settings = {}, writeQueue = Promise.resolve(), message = '', persistent = !!storage;
    const retryAt = new Map();
    let reloadAt = 0;
    function sync(save) {
      const target = rules.scope(save);
      if (target === currentScope && (loading || (loaded && (!reloadAt || clock() < reloadAt)))) {
        return loading || Promise.resolve();
      }
      reloadAt = 0;
      loading = null;
      currentScope = target; selected = []; prefs = {}; blocked = {}; retryAt.clear(); loaded = false; message = ''; generation++;
      const token = generation;
      if (!target) { loaded = true; return Promise.resolve(); }
      loading = (async () => {
        try {
          // 切换账号前等待本页待写选项，避免旧读取覆盖尚未落盘的勾选。
          await writeQueue;
          if (token !== generation) return;
          const stored = storage?.get ? await storage.get(STORAGE_KEY) : null;
          if (token !== generation) return;
          if (storage?.get) persistent = true;
          const value = stored?.[STORAGE_KEY];
          settings = value && typeof value === 'object' && !Array.isArray(value) ? value : settings;
          restore(settings[target]);
        } catch {
          if (token === generation) {
            restore(settings[target]);
            persistent = false;
            reloadAt = clock() + 3000;
            message = '读取续吃选项失败，3 秒后重试，也可手动选择';
          }
        } finally {
          if (token === generation) { loaded = true; loading = null; }
        }
      })();
      return loading;
    }
    function decode(value) {
      const extended=value && !Array.isArray(value) && typeof value==='object';
      const policy={}, holds={};
      if (extended) {
        for (const key of Object.keys(value.prefs||{})) if (rules.catalog[key]?.automatic) policy[key]=rules.preference(value.prefs[key]);
        for (const key of Object.keys(value.blocked||{})) if (rules.catalog[key]?.automatic && value.blocked[key] && typeof value.blocked[key]==='object') {
          const p=value.blocked[key].proof;
          holds[key]={proof:p && p.key===key && typeof p.scope==='string' && Number.isSafeInteger(p.amount) && Number.isFinite(p.until)?p:null};
        }
      }
      return {selected:rules.normalize(extended?value.selected:value),prefs:policy,blocked:holds};
    }
    function restore(value) { const cfg=decode(value); selected=cfg.selected;prefs=cfg.prefs;blocked=cfg.blocked; }
    function encode(cfg) { return Object.keys(cfg.prefs).length || Object.keys(cfg.blocked).length ?
      {selected:cfg.selected.slice(),prefs:{...cfg.prefs},blocked:{...cfg.blocked}} : cfg.selected.slice(); }
    function writeSettings() {
      const value=settings;
      if (storage?.set) writeQueue = writeQueue.catch(() => {}).then(() => storage.set({ [STORAGE_KEY]: value })).catch(() => {
        persistent = false; message = '选项未能保存，刷新后需重新勾选';
      });
      return writeQueue;
    }
    function persist() {
      reloadAt=0;
      if (currentScope) settings={...settings,[currentScope]:encode({selected,prefs,blocked})};
      return writeSettings();
    }
    function checkBlocked(save) {
      if (!currentScope || currentScope!==rules.scope(save)) return;
      let changed=false;
      for (const [key,b] of Object.entries(blocked)) if (rules.verified(b.proof,save,clock())) {
        delete blocked[key]; changed=true; message='已核实 '+rules.catalog[key].name+' 的使用结果';
      }
      if (changed) persist();
    }
    function configure(key, patch) {
      if (!loaded || currentScope!==rules.scope(read()) || !rules.catalog[key]?.automatic) return false;
      const value=rules.preference({...rules.preference(prefs[key]),...patch});
      prefs={...prefs,[key]:value};generation++;persist();return true;
    }
    function markUnknown(key,result,account=currentScope) {
      if (!account || !rules.catalog[key]?.automatic) return;
      const proof=result?.proof?.scope===account && result.proof.key===key?result.proof:null;
      if (account===currentScope) { blocked={...blocked,[key]:{proof}};message='使用结果待核实，已暂停该果子';persist(); }
      else { const cfg=decode(settings[account]);cfg.blocked[key]={proof};settings={...settings,[account]:encode(cfg)};writeSettings(); }
    }
    function reset(key) {
      if (!loaded || currentScope!==rules.scope(read()) || !blocked[key]) return false;
      delete blocked[key];retryAt.set(key,clock()+30000);generation++;message='已手动重置，30 秒后重新检查';persist();return true;
    }
    function canSpend(save,key) {
      if (!loaded || !currentScope || currentScope!==rules.scope(save) || !rules.catalog[key]?.automatic) return false;
      checkBlocked(save);
      return !blocked[key] && rules.count(save,key)>rules.preference(prefs[key]).reserve;
    }
    function select(key, enabled) {
      const save = read();
      if (!loaded || !currentScope || currentScope !== rules.scope(save) || !rules.catalog[key]?.automatic) return false;
      const family = rules.catalog[key].family;
      selected = selected.filter(k => k !== key && (!enabled || rules.catalog[k].family !== family));
      if (enabled) selected.push(key);
      generation++; message = ''; retryAt.delete(key); persist(); return true;
    }
    function clear() {
      if (!loaded || currentScope !== rules.scope(read())) return;
      selected = []; generation++; message = '已暂停所有自动续吃'; persist();
    }
    function candidates(save, now) {
      if (!loaded || currentScope !== rules.scope(save)) return [];
      checkBlocked(save);
      return rules.due(save, selected, now, prefs).filter(key => !blocked[key] && now >= (retryAt.get(key) || 0) && options.allowKey?.(key, save, rules.plan(save,key,prefs[key],now)) !== false);
    }
    function shouldHold(save, now = clock()) {
      return busy || candidates(save, now).length > 0;
    }
    async function tick() {
      await sync(read());
      if (busy || options.canRun?.() === false) return false;
      const save = read(), now = clock(), key = candidates(save, now)[0];
      if (!key) return false;
      const token = generation, account = currentScope, action=rules.plan(save,key,prefs[key],now), before=rules.proof(save,key,now);
      const valid = () => {
        const fresh = read();
        const current=rules.plan(fresh,key,prefs[key],clock());
        return token === generation && account === rules.scope(fresh) && selected.includes(key) && !blocked[key] && current && current.stack===action?.stack;
      };
      busy = true; message = '正在使用 ' + rules.catalog[key].name + '…';
      // 点击结果未确认时也保留冷却，避免存档延迟造成连续消耗。
      retryAt.set(key, now + 30000);
      try {
        const result = await use(key, valid, action);
        const confirmed=result?.ok && rules.verified(result.proof||before,read(),clock());
        if ((result?.clicked===true || result?.ok) && !confirmed) markUnknown(key,{proof:result.proof||before},account);
        // 只有明确没点过树果按钮才快速重试。点击后或结果不明时继续防重复。
        if (result?.clicked === false && !result.ok && account === currentScope && token === generation) {
          retryAt.set(key, clock() + 1000);
        }
        if (account === currentScope && token === generation && !blocked[key]) message = confirmed
          ? '已使用 ' + rules.catalog[key].name + '，已核实库存和实际果效'
          : result?.reason || '本次未确认使用，30 秒后重新检查';
        return !!confirmed;
      } catch {
        markUnknown(key,{proof:before},account);
        return false;
      } finally {
        busy = false;
      }
    }
    function state(save = read(), now = clock()) {
      const same = currentScope === rules.scope(save);
      const keys = same && loaded ? selected : [];
      return { rows: rules.inventory(save, keys, now, same?prefs:{},same?blocked:{}), selected: keys.slice(), prefs:same?{...prefs}:{}, loaded: same && loaded, busy,
        message, persistent, enabled: keys.length, scope: rules.scope(save) };
    }
    function defer(key, until) {
      if (rules.catalog[key]?.automatic && Number.isFinite(until)) retryAt.set(key, Math.max(retryAt.get(key) || 0, until));
    }
    return { sync, select, clear, configure, markUnknown, reset, canSpend, tick, state, shouldHold, defer, availableAt: key => blocked[key]?Number.MAX_SAFE_INTEGER:retryAt.get(key) || 0, get busy() { return busy; }, saved: () => writeQueue };
  }
  root.PCG_BERRY_AUTO = { create, STORAGE_KEY };
})(typeof window !== 'undefined' ? window : globalThis);
