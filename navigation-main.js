// 主世界仅捕获原生命名空间、读取轻量状态和调用两种进章入口，不改写游戏字段。
(function (root) {
  'use strict';
  const requestEvent = 'pcg-native-navigation-request-v1', replyEvent = 'pcg-native-navigation-reply-v1';
  const origins = ['https://pokecatch-online.app', 'https://pokecatch-online.netlify.app', 'https://pokecatch-online.pages.dev'];
  if (root.top !== root || !origins.includes(root.location.origin)) return;
  let namespace = null, usedCommit = 0;
  const OriginalProxy = root.Proxy;
  const restore = () => { if (root.Proxy === capture) root.Proxy = OriginalProxy; };
  const capture = new OriginalProxy(OriginalProxy, {
    construct(target, args) {
      const value = Reflect.construct(target, args);
      const [object, handler] = args;
      const source = root.document.currentScript?.src;
      if (!namespace && object && Object.getPrototypeOf(object) === null && handler && source &&
        origins.includes(new URL(source).origin) && /^\/bundle\/app\.[a-f0-9]+\.js$/.test(new URL(source).pathname) &&
        ['get', 'set', 'has', 'deleteProperty'].every(key => typeof handler[key] === 'function')) {
        namespace = value;
        restore();
      }
      return value;
    }
  });
  root.Proxy = capture;
  root.setTimeout(restore, 90000);
  root.addEventListener('pagehide', restore, { once: true });
  function context() {
    const game = namespace?.Game, save = game?.S, adv = save?.adv, screen = namespace?.Screens?.adventure;
    if (!save?.trainer || save.trainer.id == null || save.trainer.since == null || !adv ||
      !Number.isSafeInteger(save.wildN) || save.wildN < 0 ||
      typeof screen?.goChapter !== 'function' || typeof screen?.restartChapter !== 'function') return null;
    return { save, adv, screen };
  }
  function scope(save) {
    const link = save.link;
    return save.trainer.since + ':' + save.trainer.id + '|' +
      (link ? link.from + '>' + link.to + ':' + link.side : 'all');
  }
  const blocked = adv => !!(adv.battle || adv.pending || adv.event || adv.zone || adv.league || adv.tower || adv.reward);
  // 与隔离世界的地图保护保持一致：隐藏浮窗和非模态 dialog 不代表游戏正在确认操作。
  function hasModal() {
    const selectors = '#modal-root.open, :is(dialog:modal), [aria-modal="true"]';
    const elements = root.document.querySelectorAll ? Array.from(root.document.querySelectorAll(selectors))
      : [root.document.querySelector(selectors)];
    return elements.some(element => {
      if (!element || element.hidden || element.isConnected === false) return false;
      const style = root.getComputedStyle?.(element);
      if (style && (style.display === 'none' || ['hidden', 'collapse'].includes(style.visibility) ||
        Number(style.opacity) === 0 && style.pointerEvents === 'none')) return false;
      if (element.getClientRects && !element.getClientRects().length) return false;
      const rect = element.getBoundingClientRect?.();
      if (rect && (rect.width <= 0 || rect.height <= 0)) return false;
      return !(rect && root.innerWidth > 0 && root.innerHeight > 0 &&
        (rect.right <= 0 || rect.bottom <= 0 || rect.left >= root.innerWidth || rect.top >= root.innerHeight));
    });
  }
  function battleView(battle) {
    if (!battle) return null;
    return { kind: battle.kind, wk: battle.wk, rate: battle.rate,
      enemies: (Array.isArray(battle.enemies) ? battle.enemies : []).slice(0, 6)
        .map(mon => ({ id: mon.id, wk: mon.wk, shiny: !!mon.shiny })) };
  }
  function evidence(request, c) {
    const { target, K } = request;
    if (request.scope !== scope(c.save) || !Number.isSafeInteger(target) || target < 1 ||
      !Number.isSafeInteger(K) || K < 0) return { available: true, evidence: null };
    // 只核对请求的物种和序号，不传完整背包、队伍或认证字段。
    const caught = (Array.isArray(c.save.mons) ? c.save.mons : []).filter(mon =>
      mon.id === target && mon.wk === K && mon.shiny && mon.uid).slice(0, 4)
      .map(mon => ({ uid: mon.uid, id: mon.id, wk: mon.wk, shiny: true }));
    return { available: true, evidence: { id: target, K, scope: request.scope, caught } };
  }
  // 只投影游戏已加载的出借条目。原生 offers() 会改写副本和每日记录，不能在真实存档上调用。
  function friendOffers(request, c) {
    const cloud = namespace.Cloud;
    if (request.scope !== scope(c.save) || namespace.TabLock?.lost || !cloud?.user ||
        !cloud.friends?.loaded || !Array.isArray(cloud.friends.list)) return { available: false };
    const offers = [];
    for (const friend of cloud.friends.list) {
      if (friend?.status !== 'accepted' || !friend.uid || !Array.isArray(friend.lend)) continue;
      for (const m of friend.lend) {
        if (!m?.u || !Number.isSafeInteger(m.id) || !Number.isInteger(m.level)) continue;
        offers.push({ uid: 'f:' + friend.uid + ':' + m.u, id: m.id, level: m.level,
          rank: m.rank || 0, shiny: !!m.shiny, taste: m.taste ? { h: m.taste.h, up: m.taste.up, n: m.taste.n } : null });
      }
    }
    return { available: true, offers };
  }
  function probe(c) {
    const { save, adv } = c;
    return { scope: scope(save), wildN: save.wildN, chapter: adv.chapter, node: adv.node, runs: adv.runs,
      battle: battleView(adv.battle), blocked: blocked(adv),
      lost: !!namespace.TabLock?.lost };
  }
  function snapshot(c) {
    const { save, adv } = c;
    const selected = {};
    for (const key of ['chapter', 'node', 'runs', 'unlocked', 'gifts', 'badges', 'paidLeaders', 'capture', 'speed']) selected[key] = adv[key];
    selected.loops = Array.isArray(adv.loops) ? adv.loops.filter(Number.isSafeInteger) : [];
    for (const key of ['pending', 'event', 'zone', 'league', 'tower', 'reward']) selected[key] = adv[key] ? true : null;
    selected.battle = battleView(adv.battle);
    // 路线只传类型与特殊标记；战斗另传有限物种/序号，不传属性或队伍。
    selected.nodes = Array.isArray(adv.nodes) ? adv.nodes.map(node => ({ type: node.type,
      phenom: !!node.phenom, event: !!node.event, way: !!node.way, special: !!node.special,
      megaRaid: !!node.megaRaid, static: !!node.static, roam: !!node.roam })) : null;
    const link = save.link ? { from: save.link.from, to: save.link.to, side: save.link.side } : null;
    const dex = Object.fromEntries(Object.entries(save.dex || {}).map(([id, row]) => [id,
      { n: row.n, shiny: !!row.shiny, regs: row.regs }]));
    // 固定字段白名单，不传认证信息、队伍或交易记录。
    return { trainer: { id: save.trainer.id, since: save.trainer.since }, wildN: save.wildN,
      adv: selected, link, dex, buffs: save.buffs || {}, items: save.items || {},
      roam: { at: save.roam?.at || {} }, vivz: save.vivz, mega: { s: save.mega?.s || {} } };
  }
  function enter(request, c) {
    const ch = request.chapter, state = probe(c), story = namespace.STORY;
    const chapter = story?.CHAPTERS?.[ch];
    if (!Number.isSafeInteger(ch) || ch < 0 || !chapter || chapter.league ||
      !Number.isSafeInteger(c.adv.unlocked) || ch > c.adv.unlocked || !story.regionOf?.(ch)?.open) return { available: true, called: false, reason: '目标章节未开放' };
    if (root.document.hidden) return { available: true, called: false, reason: '游戏在后台，回到前台后自动复核' };
    if (hasModal()) return { available: true, called: false, reason: '等待可见的游戏弹窗关闭后复核进图' };
    if (state.lost) return { available: true, called: false, reason: '本页已失去游戏活动权，请回到当前使用的游戏标签页' };
    if (!Number.isSafeInteger(request.action) || request.action <= usedCommit ||
      !Number.isFinite(request.deadline) || Date.now() > request.deadline || request.deadline - Date.now() > 1000 ||
      request.minute !== Math.floor(Date.now() / 60000) ||
      state.scope !== request.scope || state.chapter !== request.fromChapter ||
      state.wildN !== request.entryK || state.blocked) return { available: true, called: false, reason: '实时状态已变化，等待重新核对' };
    // 最终判定和原生调用处于同一同步任务，条件变化时拒绝旧预测。
    if (JSON.stringify(snapshot(c)) !== request.proof) return { available: true, called: false, reason: '路线快照已变化，等待重新核对' };
    usedCommit = request.action;
    const method = c.adv.chapter === ch ? 'restartChapter' : 'goChapter';
    try {
      c.screen[method](ch);
      const after = context();
      return { available: true, called: true, save: after ? snapshot(after) : null };
    } catch {
      return { available: true, called: true, save: null, reason: '原生进章未完成，停止本次尝试' };
    }
  }
  root.document.addEventListener(requestEvent, event => {
    let request, result;
    try {
      if (typeof event.detail !== 'string' || event.detail.length > 2097152) return;
      request = JSON.parse(event.detail);
      if (!Number.isSafeInteger(request.id) || !['probe', 'snapshot', 'enter', 'evidence', 'friendOffers'].includes(request.command)) return;
      const c = context();
      result = !c ? { available: false } : request.command === 'friendOffers' ? friendOffers(request, c)
        : request.command === 'evidence' ? evidence(request, c) : request.command === 'enter' ? enter(request, c)
        : request.command === 'probe' ? { available: true, state: probe(c) }
          : { available: true, save: snapshot(c) };
    } catch { result = { available: false }; }
    root.document.dispatchEvent(new root.CustomEvent(replyEvent, { detail: JSON.stringify({ id: request?.id, result }) }));
  });
})(window);
