// 自动续吃仅管理用户选项与任务状态；持久化只使用扩展自己的存储。
(function (root) {
  'use strict';
  const STORAGE_KEY = 'pcg.autoBerries.v1';
  function create(options = {}) {
    const rules = root.PCG_BERRIES;
    const read = options.read || (() => root.PCG_SAVE.read(true));
    const clock = options.clock || Date.now;
    const storage = options.storage || root.chrome?.storage?.local;
    const use = options.use || root.PCG_BERRY_ACTIONS.eat;
    let currentScope = '', selected = [], loaded = false, busy = false, generation = 0;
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
      currentScope = target; selected = []; loaded = false; message = ''; generation++;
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
          selected = rules.normalize(settings[target]);
        } catch {
          if (token === generation) {
            selected = rules.normalize(settings[target]);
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
    function persist() {
      // 手动更改后不再让迟到的自动恢复覆盖本页选择。
      reloadAt = 0;
      settings = { ...settings, [currentScope]: selected.slice() };
      const value = settings;
      if (storage?.set) writeQueue = writeQueue.catch(() => {}).then(() => storage.set({ [STORAGE_KEY]: value })).catch(() => {
        persistent = false; message = '选项未能保存，刷新后需重新勾选';
      });
      return writeQueue;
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
      return rules.due(save, selected, now).filter(key => now >= (retryAt.get(key) || 0) && options.allowKey?.(key, save) !== false);
    }
    function shouldHold(save, now = clock()) {
      return busy || candidates(save, now).length > 0;
    }
    async function tick() {
      await sync(read());
      if (busy || options.canRun?.() === false) return false;
      const save = read(), now = clock(), key = candidates(save, now)[0];
      if (!key) return false;
      const token = generation, account = currentScope;
      const valid = () => {
        const fresh = read();
        return token === generation && account === rules.scope(fresh) && selected.includes(key) &&
          rules.count(fresh, key) > 0 && !rules.active(fresh, rules.catalog[key].family, clock());
      };
      busy = true; message = '正在使用 ' + rules.catalog[key].name + '…';
      // 点击结果未确认时也保留冷却，避免存档延迟造成连续消耗。
      retryAt.set(key, now + 30000);
      try {
        const result = await use(key, valid);
        // 只有明确没点过树果按钮才快速重试。点击后或结果不明时继续防重复。
        if (result?.clicked === false && !result.ok && account === currentScope && token === generation) {
          retryAt.set(key, clock() + 1000);
        }
        if (account === currentScope && token === generation) message = result?.ok
          ? '已使用 ' + rules.catalog[key].name + '，生效后到期再续'
          : result?.reason || '本次未确认使用，30 秒后重新检查';
        return !!result?.ok;
      } catch {
        if (token === generation) message = '自动续吃暂未成功，30 秒后重新检查';
        return false;
      } finally {
        busy = false;
      }
    }
    function state(save = read(), now = clock()) {
      const same = currentScope === rules.scope(save);
      const keys = same && loaded ? selected : [];
      return { rows: rules.inventory(save, keys, now), selected: keys.slice(), loaded: same && loaded, busy,
        message, persistent, enabled: keys.length, scope: rules.scope(save) };
    }
    function defer(key, until) {
      if (rules.catalog[key]?.automatic && Number.isFinite(until)) retryAt.set(key, Math.max(retryAt.get(key) || 0, until));
    }
    return { sync, select, clear, tick, state, shouldHold, defer, availableAt: key => retryAt.get(key) || 0, get busy() { return busy; }, saved: () => writeQueue };
  }
  root.PCG_BERRY_AUTO = { create, STORAGE_KEY };
})(typeof window !== 'undefined' ? window : globalThis);
