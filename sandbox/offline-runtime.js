// 此文件仅允许在不透明源沙盒运行，所有游戏写入都落到内存副本。
(function () {
  'use strict';
  const realSetTimeout = window.setTimeout.bind(window), realClearTimeout = window.clearTimeout.bind(window);
  const nativeDate = window.Date, timers = new Set(), handlers = [];
  const sleep = ms => new Promise(resolve => realSetTimeout(resolve, ms));
  let started = false, token = '', stage = '隔离检查', virtualNow = 0;
  const send = (type, extra = {}) => parent.postMessage({ type, token, ...extra }, '*');
  function memory(seed = {}) {
    const data = { ...seed };
    return { getItem: k => Object.hasOwn(data, k) ? data[k] : null, setItem: (k, v) => { data[k] = String(v); },
      removeItem: k => { delete data[k]; }, clear: () => { for (const k of Object.keys(data)) delete data[k]; },
      key: i => Object.keys(data)[i] ?? null, get length() { return Object.keys(data).length; } };
  }
  function isolate(save, anchor, dayRaw) {
    let opaque = false;
    try { void parent.document; } catch { opaque = true; }
    if (!opaque || location.protocol !== 'chrome-extension:') throw new Error('不是不透明源扩展沙盒，拒绝启动');
    const set = (obj, key, value) => {
      Object.defineProperty(obj, key, { configurable: false, writable: false, value });
      if (obj[key] !== value) throw new Error('隔离能力设置失败：' + key);
    };
    virtualNow = anchor;
    function VirtualDate(...args) {
      return new.target ? new nativeDate(...(args.length ? args : [virtualNow])) : new nativeDate(virtualNow).toString();
    }
    Object.setPrototypeOf(VirtualDate, nativeDate); VirtualDate.prototype = nativeDate.prototype;
    VirtualDate.now = () => virtualNow;
    set(window, 'Date', VirtualDate);
    const future = JSON.parse(JSON.stringify(save)); future.lastTick = anchor + 32400000;
    const store = memory({ 'gachamon-save-v1': JSON.stringify(future), 'pokecatch.lang': 'fr', 'pokecatch.dayfile': dayRaw });
    set(window, 'localStorage', store); set(window, 'sessionStorage', memory());
    // 保持 fetch 的异步拒绝语义，让引擎正常处理离线；不调用真实实现。
    set(window, 'fetch', async () => { throw new Error('模拟副本禁止 fetch 联网'); });
    for (const key of ['XMLHttpRequest', 'WebSocket', 'EventSource', 'Worker', 'SharedWorker', 'open']) {
      set(window, key, () => { throw new Error('模拟副本禁止调用 ' + key); });
    }
    for (const key of ['indexedDB', 'caches']) set(window, key, undefined);
    set(navigator, 'sendBeacon', () => false); set(navigator, 'serviceWorker', undefined);
    set(window, 'setInterval', () => 0); set(window, 'requestAnimationFrame', () => 0);
    set(window, 'setTimeout', (fn, ms, ...args) => {
      if (typeof fn !== 'function') return 0;
      const id = realSetTimeout(() => { timers.delete(id); fn(...args); }, ms); timers.add(id); return id;
    });
    const ProxyClass = window.Proxy;
    window.Proxy = new ProxyClass(ProxyClass, { construct(target, args) {
      const proxy = Reflect.construct(target, args);
      if (typeof args[1]?.get === 'function') handlers.push(args[1]);
      return proxy;
    } });
    window.LANG_PICK = { pref: 'fr', lang: 'fr', LANGS: ['fr'] };
    window.LANG_FILES = { fr: [] }; window.CDN = ''; window.BUILD = 'offline-copy';
    window.Theme = { pref: 'dark', resolved: () => 'dark', set() {} };
    if (store.getItem('gachamon-save-v1') !== JSON.stringify(future) || !Number.isFinite(anchor)) throw new Error('虚拟存储校验失败');
  }
  async function run(data) {
    if (data.type === 'pcg-sim-probe') {
      // 自检只喂合成数据，不接收或模拟真实账号快照。
      const anchor = 1700000000000;
      data = { ...data, anchor, save: { trainer: { id: 1, since: 1 }, lastTick: anchor, mons: [], team: [],
        items: {}, dex: {}, buffs: {}, stats: {}, adv: { nodes: [], chapter: 0, gifts: {}, badges: [] } }, dayRaw: '' };
    }
    isolate(data.save, data.anchor, data.dayRaw || '');
    stage = '装载公开规则';
    const doc = new DOMParser().parseFromString(data.bundle.html, 'text/html');
    doc.querySelectorAll('script,iframe,object,embed,link,base,form').forEach(el => el.remove());
    doc.querySelectorAll('*').forEach(el => {
      for (const attr of Array.from(el.attributes)) if (/^on|^(?:src|srcset|href|action)$/i.test(attr.name)) el.removeAttribute(attr.name);
    });
    document.body.innerHTML = doc.body.innerHTML;
    // 打包器需要脚本路径来建立内部基址；使用不入 DOM 的惰性元素，不发请求。
    const marker = document.createElement('script'); marker.src = 'https://offline.invalid/rules.js';
    Object.defineProperty(document, 'currentScript', { configurable: true, get: () => marker });
    try {
      for (let i = 0; i < data.bundle.scripts.length; i++) {
        let source = data.bundle.scripts[i];
        if (i === data.bundle.scripts.length - 1) {
          // 自动提取当前构建入口；沙盒内再次核对，不信任父窗传来的位置。
          source = window.PCG_OFFLINE_COMPAT.sourceWithoutStartup(source);
        }
        (0, eval)(source);
      }
    }
    finally { delete document.currentScript; }
    document.dispatchEvent(new Event('DOMContentLoaded'));
    let modules = null;
    for (let i = 0; i < 300 && !modules; i++) {
      for (const handler of handlers) {
        try {
          const adventure = handler.get({}, 'Adventure'), game = handler.get({}, 'Game');
          if (typeof adventure?.offline === 'function' && typeof game?.load === 'function') { modules = { adventure, game, clock: handler.get({}, 'Clock'), config: handler.get({}, 'CONFIG') }; break; }
        } catch { /* 其他模块代理不构成离线入口。 */ }
      }
      if (!modules) await sleep(50);
    }
    if (!modules) throw new Error('当前构建未提供可验证的离线引擎');
    stage = '创建离线任务';
    for (const id of timers) realClearTimeout(id);
    timers.clear();
    const { adventure, game, clock, config } = modules;
    for (const method of ['load', 'teamMons', 'setClock', 'time', 'isLegend']) if (typeof game[method] !== 'function') throw new Error('缺少离线接口：' + method);
    // 此处的 load 只读取已验证的内存 Storage，绝不接触真实游戏对象。
    game.load();
    if (data.type === 'pcg-sim-probe') {
      if (!game.S || !Number.isFinite(config?.OFFLINE_MAX_MS) || config.OFFLINE_MAX_MS < 1000 ||
        !Number.isFinite(config.OFFLINE_STEP_MS) || config.OFFLINE_STEP_MS <= 0) throw new Error('离线配置不兼容');
      game.S.lastTick = data.anchor;
      virtualNow = data.anchor + 1000 - (clock?.skew || 0); clock.now = () => data.anchor + 1000;
      game.setClock(null);
      if (game.time() !== data.anchor + 1000) throw new Error('自检时钟不兼容');
      const task = adventure.offline(1000);
      if (typeof task.run !== 'function' || !Array.isArray(task.sum?.captures) || !Number.isFinite(task.progress)) throw new Error('离线任务协议不兼容');
      task.run(-Infinity);
      if (task.failed || !Number.isFinite(task.progress)) throw new Error('离线自检无法推进');
      send('pcg-sim-probe-ok', { version: data.bundle.version }); return;
    }
    const duration = Math.min(data.duration, Number(config?.OFFLINE_MAX_MS));
    if (!Number.isFinite(duration) || duration <= 0) throw new Error('无法核对游戏离线上限');
    if (!Array.isArray(game.S.adv?.nodes)) throw new Error('路线快照不完整，请先在游戏中进入野外路线再打开预测窗');
    if (!game.teamMons().length) throw new Error('没有读取到可用队员，请先在游戏中设置队伍');
    game.S.lastTick = data.anchor;
    // time 是物理时钟，now 才受 setClock 的战斗时钟影响，必须分别处理。
    virtualNow = data.anchor + duration - (clock?.skew || 0);
    clock.now = () => data.anchor + duration;
    game.setClock(null);
    if (game.time() !== data.anchor + duration) throw new Error('副本游戏时钟未通过校验');
    const simulation = adventure.offline(duration), events = [], seenLegend = new Set();
    let count = 0, previous = 0, from = 0, loops = 0, coveredProgress = 0;
    const record = (capture, to) => {
      const legend = !!game.isLegend(Number(capture.id));
      if (legend || capture.shiny || /raid|mega/i.test(capture.where || '')) events.push({
        id: Number(capture.id), shiny: typeof capture.shiny === 'boolean' ? capture.shiny : null, legend, from, to
      });
    };
    while (!simulation.done && loops++ < 80000) {
      stage = '运行离线步骤';
      const before = simulation.progress;
      // 单次只推进一个 yield，不受不同 performance 时间原点影响。
      // 原生 done 后 progress 会强制变1；保留最后一次真实进度，防止把提前停止说成完整模拟。
      simulation.run(-Infinity);
      coveredProgress = simulation.done ? before : simulation.progress;
      const to = Math.round(duration * coveredProgress), captures = simulation.sum.captures || [];
      for (let i = previous; i < captures.length; i++) { record(captures[i], to); count++; }
      previous = captures.length;
      const legend = simulation.sum.legend;
      if (legend?.caught && !seenLegend.has(legend.id)) {
        seenLegend.add(legend.id);
        if (!events.some(e => e.id === Number(legend.id) && e.to === to)) { record(legend, to); count++; }
      }
      from = to;
      if (data.fast && events.some(e => e.legend)) break;
      if ((loops & 511) === 0) { send('pcg-sim-progress', { progress: coveredProgress }); await sleep(0); }
    }
    if (simulation.failed) throw new Error('离线引擎报告失败，未生成有效结果');
    send('pcg-sim-result', { result: { events, duration, done: !!simulation.done && coveredProgress >= 1, elapsed: Math.round(duration * coveredProgress),
      steps: simulation.sum.steps || 0, battles: simulation.sum.battles || 0, captures: count, partial: !simulation.done } });
  }
  window.addEventListener('message', event => {
    const data = event.data;
    if (event.source !== parent || started || !['pcg-sim-start', 'pcg-sim-probe'].includes(data?.type) || typeof data.token !== 'string') return;
    started = true; token = data.token;
    send('pcg-sim-ready');
    if (!/^app\.[a-f0-9]+\.js$/.test(data.bundle?.version || '') || data.bundle?.compatibility?.protocol !== window.PCG_OFFLINE_COMPAT?.PROTOCOL ||
      !Array.isArray(data.bundle.scripts) || data.bundle.scripts.length !== 2 ||
      data.type === 'pcg-sim-start' && (!Number.isFinite(data.duration) || data.duration < 1000 || data.duration > 28800000)) {
      send('pcg-sim-error', { message: '不支持的离线规则或时长' }); return;
    }
    run(data).catch(err => send('pcg-sim-error', { message: stage + '：' + String(err.message).slice(0, 200), detail: String(err.stack || '').slice(0, 1800) }));
  });
})();
