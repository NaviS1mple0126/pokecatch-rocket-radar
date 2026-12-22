// 离线神兽自动版 Worker 池：Blob Worker 加载 raidlab 引擎，
// 优先读取缓存，缓存缺失时匿名读取页面当前版本的同源公开脚本。
(function () {
  'use strict';
  if (window.__PCG_RAID_POOL__) return;
  window.__PCG_RAID_POOL__ = true;

  const SANDBOX = 'sandbox/';
  const touch = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 2;
  const limit = touch ? 2 : (navigator.deviceMemory || 8) < 8 ? 4 : cores >= 12 ? 8 : cores >= 8 ? 6 : 4;
  const count = Math.max(1, Math.min(limit, cores - 1));
  const files = ['raidlab-runtime', 'raidlab-roster', 'raidlab-snapshot', 'raidlab-battle', 'raidlab-engine'];
  const pattern = /^\/bundle\/app\.[a-z0-9]+\.js$/i;

  async function read(url, signal) {
    if (!url.startsWith(chrome.runtime.getURL(SANDBOX))) throw Error('只允许读取扩展内置资源');
    const res = await fetch(url, { signal });
    if (!res.ok) throw Error('模拟资源加载失败 · HTTP ' + res.status);
    return res.text();
  }

  let cachedGame;
  async function game(signal) {
    const match = url => {
      try { const u = new URL(url); return u.origin === location.origin && pattern.test(u.pathname); } catch { return false; }
    };
    let url;
    for (let i = 0; i < 40 && !url; i++) {
      signal.throwIfAborted();
      url = [...document.scripts].map(s => s.src).find(match) ||
        performance.getEntriesByType('resource').map(e => e.name).find(match);
      if (!url) await new Promise(resolve => setTimeout(resolve, 500));
    }
    if (!url) throw Error('当前页面未发现游戏脚本，未请求首页');
    if (cachedGame?.url === url) return cachedGame.source;
    let source;
    try {
      const res = await fetch(url, { signal, credentials: 'omit', mode: 'same-origin', cache: 'only-if-cached', redirect: 'error' });
      if (!res.ok) throw Error();
      source = await res.text();
    } catch (e) {
      signal.throwIfAborted();
      const controller = new AbortController();
      const abort = () => controller.abort();
      signal.addEventListener('abort', abort, { once: true });
      const timer = setTimeout(abort, 30000);
      try {
        const res = await fetch(url, { signal: controller.signal, credentials: 'omit', mode: 'same-origin', cache: 'default', redirect: 'error', referrerPolicy: 'no-referrer' });
        if (!res.ok) throw Error('HTTP ' + res.status);
        source = await res.text();
      } catch (error) {
        signal.throwIfAborted();
        throw Error('当前版本公开脚本读取失败，请检查网络后重试：' + (error.message || error));
      } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
      }
    }
    signal.throwIfAborted();
    if (source.length > 12000000 || !source.includes('new Proxy(Object.create(null)')) throw Error('当前游戏脚本大小异常或格式不兼容');
    cachedGame = { url, source };
    return source;
  }

  class Lane {
    queue = Promise.resolve();
    constructor(url) {
      this.worker = new Worker(url);
      this.worker.onmessage = ({ data }) => this.finish?.(data);
      this.worker.onerror = e => this.dispose(e.message || '模拟线程异常');
      this.worker.onmessageerror = () => this.dispose('模拟结果传输失败');
    }
    request(payload) {
      return new Promise((resolve, reject) => {
        if (!this.worker) throw Error('模拟已停止');
        const timeout = (payload.name === 'init' ? (touch ? 180 : 90) : (touch ? 300 : 240)) * 1000;
        const timer = setTimeout(() => this.dispose('模拟超时'), timeout);
        this.finish = ({ result, error }) => {
          clearTimeout(timer);
          this.finish = null;
          if (error) reject(Error(error));
          else resolve(result);
        };
        try { this.worker.postMessage(payload); } catch (e) { this.finish({ error: e.message }); }
      });
    }
    task(name, args, save) {
      const execute = async () => {
        const send = save !== this.lastSave;
        try {
          const result = await this.request({ name, args, ...(send ? { save } : {}) });
          this.lastSave = save;
          return result;
        } catch (e) { this.lastSave = null; throw e; }
      };
      const result = this.queue.then(execute);
      this.queue = result.catch(() => {});
      return result;
    }
    dispose(error = '模拟已停止') {
      this.worker?.terminate();
      this.worker = null;
      this.finish?.({ error });
      this.lastSave = null;
    }
  }

  let active;
  function disposePool() {
    const pool = active;
    active = null;
    pool?.abort.abort();
    if (pool?.url) URL.revokeObjectURL(pool.url);
    pool?.lanes.forEach(lane => lane.dispose());
  }
  async function build(pool, save) {
    const signal = pool.abort.signal;
    const [source, ...scripts] = await Promise.all([game(signal),
      ...files.map(file => read(chrome.runtime.getURL(SANDBOX + file + '.js'), signal))]);
    signal.throwIfAborted();
    pool.source = source;
    pool.url = URL.createObjectURL(new Blob([scripts.join('\n;\n')], { type: 'text/javascript' }));
    return resize(pool, save, pool.single ? 1 : count);
  }
  async function resize(pool, save, size) {
    while (pool.lanes.length > size) pool.lanes.pop().dispose();
    const original = pool.lanes.length, added = [];
    try {
      while (pool.lanes.length < size) {
        const lane = new Lane(pool.url);
        added.push(lane);
        pool.lanes.push(lane);
      }
      const dayfile = window.PCG_SAVE?.publicDayRaw?.() || null;
      await Promise.all(added.map(l => l.request({ name: 'init', source: pool.source, save, dayfile })));
    } catch (e) {
      for (const lane of added) lane.dispose();
      pool.lanes.splice(original);
      if (!pool.lanes.length || pool !== active) throw e;
    }
    return pool.lanes;
  }
  async function configure(save) {
    const session = active;
    if (!session) throw Error('请先同步 BOX');
    await session.ready;
    session.abort.signal.throwIfAborted();
    return resize(session, save, count);
  }
  function pool(save, single = false) {
    if (!active) {
      const session = active = { single, abort: new AbortController(), lanes: [] };
      session.ready = build(session, save).catch(e => {
        if (session === active) disposePool();
        throw e;
      });
    }
    return active.ready;
  }
  window.PCG_RAID_POOL = { source: () => active?.source, pool, disposePool, configure, count };
})();
