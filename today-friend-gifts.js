// 首页只读投影：口径与原生好友页的收礼、群赠按钮一致；不触发刷新或写操作。
(function (root) {
  'use strict';
  const observed = new WeakMap();
  function snapshot(ns, day) {
    const wait = { state: 'sync' };
    try {
      const cloud = ns?.Cloud, friends = cloud?.friends, gifts = ns?.FriendGifts;
      if (!cloud?.user) return { state: 'sign-in' };
      if (!day || root.navigator?.onLine === false || cloud.waiting || ns.TabLock?.lost || friends?.loaded !== true || friends.isTest ||
          typeof gifts?.ready !== 'function' || typeof gifts.sendable !== 'function') return wait;
      const list = friends.list;
      if (!Array.isArray(list)) return wait;
      // 原生网络回复会替换列表。换日/换账号后不把同一份旧列表算作实时数据。
      const key = cloud.user.id;
      if (typeof key !== 'string' || !key) return wait;
      const previous = observed.get(list);
      if (previous && (previous.day !== day || previous.key !== key)) return wait;
      if (!previous) observed.set(list, { day, key });
      const incoming = gifts.ready(), recipients = gifts.sendable();
      if (!Number.isSafeInteger(incoming) || incoming < 0 || !Array.isArray(recipients)) return wait;
      return { state: 'ready', incoming, sendable: recipients.length };
    } catch { return wait; }
  }
  root.PCG_TODAY_FRIEND_GIFTS = { snapshot };
})(typeof window !== 'undefined' ? window : globalThis);
