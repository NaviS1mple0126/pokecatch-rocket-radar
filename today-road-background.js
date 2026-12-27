// 后台单一串行入口；原生观察不是预测。不访问游戏服务器或游戏存档，不存原账号字符串。
(function (root) {
  'use strict';
  const ledger = root.PCG_TODAY_ROAD_LEDGER, KEY = 'pcg.todayRoad.v1';
  const origins = new Set(['https://pokecatch-online.app', 'https://pokecatch-online.netlify.app', 'https://pokecatch-online.pages.dev']);
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  function senderOK(sender, id) {
    try { return sender?.id === id && sender.frameId === 0 && natural(sender.tab?.id) && origins.has(new URL(sender.url).origin); }
    catch { return false; }
  }
  function create({ storage, crypto = root.crypto, now = Date.now }) {
    let tail = Promise.resolve(), current = null, salt = null, lastFlush = 0;
    const encoder = new TextEncoder(), identityCache=new Map();
    const hash = async input => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(input))),
      x => x.toString(16).padStart(2, '0')).join('');
    // One tab repeatedly hashes the same account/backpack. Keep only a bounded volatile cache;
    // no raw account is written to disk and a service-worker restart naturally discards it.
    async function identity(input){
      if(identityCache.has(input))return identityCache.get(input);
      const value=await hash(input);if(identityCache.size>=16)identityCache.delete(identityCache.keys().next().value);
      identityCache.set(input,value);return value;
    }
    async function load() {
      if (current) return;
      const stored = (await storage.get(KEY))[KEY];
      salt = typeof stored?.salt === 'string' && /^[a-f0-9]{32}$/.test(stored.salt) ? stored.salt :
        Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
      const prior = stored?.salt === salt && stored.state?.accounts ? stored.state : null;
      const loaded = ledger.migrate(prior);
      if (prior?.version === 1) {
        await storage.set({ [KEY]: { salt, state: loaded } });
        lastFlush = now();
      }
      current = loaded;
    }
    async function project(status, tab, origin, received) {
      const s = status || {};
      // 只有采集时标完整且与消息接收时间吻合，才能用原始计数。
      // 无效/迟到投影只能打断水位，不能伪造观察时刻或累计任何数值。
      const fresh = natural(s.observedAt) && s.observedAt <= received + 1000 && received - s.observedAt <= 5000;
      const observedAt = fresh ? s.observedAt : received;
      const valid = fresh && s.clockSure === true && natural(s.gameTime) && !!ledger.dateKey(s.gameTime);
      const raw = typeof s.scope === 'string' && s.scope.length <= 200 && /^[^:|]+:[^:|]+\|[^|]+$/.test(s.scope) ? s.scope : null;
      const account = raw ? await identity('road-account:' + salt + ':' + raw.slice(0, raw.indexOf('|'))) : null;
      const scope = raw ? await identity('road-backpack:' + salt + ':' + origin + ':' + raw) : null;
      return { account, scope, tab, observedAt, lost: s.lost === true, clockSure: valid,
        gameTime: valid ? s.gameTime : null, met: valid ? s.stats?.shinyMet : null, got: valid ? s.stats?.shinyGot : null };
    }
    async function perform(kind, status, tab, origin, received) {
      await load();
      const s = await project(status, tab, origin, received);
      if (!s) return kind === 'history' ? [] : ledger.unknown();
      if (kind === 'history') return !s.lost && s.clockSure ? ledger.history(current, s.account, s.gameTime) : [];
      const result = kind === 'clear' ? ledger.clear(current, s) : ledger.observe(current, s);
      // 原生计数/日界/连续性实际变化立即写入；相同计数仅间歇检查点，避免每秒磁盘重写。
      if (result.changed || result.state !== current && now() - lastFlush >= 15000) {
        await storage.set({ [KEY]: { salt, state: result.state } });
        lastFlush = now();
      }
      current = result.state;
      return result.road;
    }
    function request(kind, status, tab, origin = 'https://pokecatch-online.app') {
      const received = now();
      const task = tail.then(() => perform(kind, status, tab, origin, received));
      tail = task.catch(() => {});
      return task;
    }
    return { request };
  }
  const api = { create, senderOK, KEY };
  if (typeof module !== 'undefined') module.exports = api;
  if (!root.chrome?.runtime?.onMessage || !root.chrome?.storage?.local) return;
  const service = create({ storage: root.chrome.storage.local });
  root.chrome.runtime.onMessage.addListener((message, sender, reply) => {
    const kinds = { 'pcg-today-road-observe': 'observe', 'pcg-today-road-history': 'history', 'pcg-today-road-clear': 'clear' };
    const kind = kinds[message?.type];
    if (!Object.hasOwn(kinds, message?.type) || !senderOK(sender, root.chrome.runtime.id)) return;
    service.request(kind, message.status, sender.tab.id, new URL(sender.url).origin).then(reply, () => reply(kind === 'history' ? [] : ledger.unknown()));
    return true;
  });
})(globalThis);
