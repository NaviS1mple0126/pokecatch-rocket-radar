// 离线任务只保存内存快照；任何原始存档变化都使旧结果失效。
(function (root) {
  'use strict';
  const ORIGINS = ['https://pokecatch-online.app', 'https://pokecatch-online.netlify.app', 'https://pokecatch-online.pages.dev'];
  const PRIVATE_KEYS = new Set(['token', 'accesstoken', 'refreshtoken', 'idtoken', 'authtoken', 'auth', 'authorization',
    'password', 'session', 'usersession', 'cloudsession', 'cloud', 'email', 'credentials', 'supabase', 'jwt']);
  const calendar = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
  const ends = new Map();
  function dayKey(at) {
    const p = Object.fromEntries(calendar.formatToParts(at).map(p => [p.type, p.value]));
    return `${p.year}-${p.month}-${p.day}`;
  }
  function context(dayRaw, anchor, now) {
    const blocked = reason => ({ ready: false, reason, duration: 0 });
    if (!Number.isFinite(anchor) || anchor <= 0) return blocked('等待有效存档');
    let data;
    try { data = JSON.parse(dayRaw); } catch { return blocked('缺少每日规则缓存，请保留游戏标签，等待游戏联网加载规则'); }
    const day = dayKey(anchor);
    if (data?.v !== 1 || data.day !== day) return blocked('每日规则与存档日期不匹配，请回游戏重新准备');
    if (!ends.has(day)) {
      let low = anchor, high = anchor + 27 * 3600000;
      while (high - low > 1) {
        const mid = Math.floor((high + low) / 2);
        if (dayKey(mid) === day) low = mid; else high = mid;
      }
      ends.set(day, high);
    }
    const end = ends.get(day), duration = Math.min(28800000, end - anchor - 180000);
    if (now >= end || duration < 1000) return blocked('已接近或跨过巴黎日界，请重新进入游戏结算并准备新规则');
    return { ready: true, dayRaw, duration, validUntil: end, day };
  }
  function sanitize(value) {
    if (Array.isArray(value)) return value.map(sanitize);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).filter(([k, v]) =>
      !PRIVATE_KEYS.has(k.replace(/[-_]/g, '').toLowerCase()) || typeof v === 'number' || typeof v === 'boolean')
      .map(([k, v]) => [k, sanitize(v)]));
  }
  function create() {
    let raw = '', dayRaw = '', today = '', changedAt = 0, generation = 0, stopped = false;
    return {
      observe(next, open, now, nextDayRaw = '') {
        const nextToday = dayKey(now), changed = next !== raw || nextDayRaw !== dayRaw || today !== nextToday;
        if (changed) { raw = next; dayRaw = nextDayRaw; today = nextToday; changedAt = now; generation++; }
        const save = root.PCG_SAVE.parse(raw);
        const anchor = Number(save?.lastTick);
        const valid = Number.isFinite(anchor) && anchor > 0 && anchor <= now + 60000;
        return { changed, raw, anchor, generation, save: valid ? sanitize(save) : null,
          ready: valid && !open && !stopped && now - changedAt >= 15000,
          phase: !valid ? 'nosave' : open ? 'open' : stopped ? 'stopped' : 'waiting' };
      },
      stop() { stopped = true; generation++; },
      resume() { stopped = false; generation++; },
      valid: token => token === generation
    };
  }
  root.PCG_OFFLINE_STATE = { create, sanitize, context, dayKey, ORIGINS };
})(typeof window !== 'undefined' ? window : globalThis);
