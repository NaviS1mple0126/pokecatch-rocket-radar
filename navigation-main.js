// 主世界仅捕获原生命名空间、读取轻量状态和调用两种进章入口，不改写游戏字段。
(function (root) {
  'use strict';
  const requestEvent = 'pcg-native-navigation-request-v1', replyEvent = 'pcg-native-navigation-reply-v1';
  const origins = ['https://pokecatch-online.app', 'https://pokecatch-online.netlify.app', 'https://pokecatch-online.pages.dev'];
  if (root.top !== root || !origins.includes(root.location.origin)) return;
  let namespace = null, usedCommit = 0, usedNurseryReturn = 0, usedNurseryGrant = 0, nurseryGrant = null;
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
  root.addEventListener('pagehide', () => { nurseryGrant=null; restore(); }, { once: true });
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
  const nurseryUid = x => typeof x === 'string' && x.length > 0 && x.length <= 128;
  const nurseryInt = x => Number.isSafeInteger(x) && x >= 0;
  function nurseryVisible(el,hitTest=false) {
    if(!el||el.hidden||el.isConnected!==true||el.closest?.('[hidden]')||!el.getClientRects?.().length)return false;
    const r=el.getBoundingClientRect?.(),doc=root.document;
    if(!r||r.width<=0||r.height<=0||r.left<0||r.top<0||r.right>root.innerWidth||r.bottom>root.innerHeight)return false;
    return !hitTest || el.contains(doc.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  }
  // 只读原生培育状态；不调用初始化、分配或推算蛋的函数。
  function nurseryStatus(c) {
    const {save}=c,game=namespace.Game,p=save.pension,cfg=namespace.CONFIG?.PENSION;
    const observedAt=Date.now(),time=typeof game.time==='function'?game.time():null;
    const base={scope:scope(save),observedAt,gameTime:nurseryInt(time)?time:null,clockSure:namespace.Clock?.sure===true,lost:namespace.TabLock?.lost!==false};
    const invalid=()=>({available:true,nursery:{...base,complete:false}});
    if(base.lost||typeof game.pensionUnlocked!=='function'||cfg?.SLOTS!==4||cfg?.INCUBATOR!==4||cfg?.CANDY_MIN!==5||cfg?.EGG_MIN!==240||cfg?.HATCH_MIN!==240)return invalid();
    if(!game.pensionUnlocked())return {available:true,nursery:{...base,complete:true,unlocked:false}};
    if(!p||!Array.isArray(p.mons)||!Array.isArray(p.eggs)||p.mons.length>4||p.eggs.length>4||!nurseryInt(game.DITTO))return invalid();
    const open=(key,len)=>{const n=p.open?.[key]??1;return nurseryInt(n)&&n>0?Math.min(4,Math.max(n,len,1)):null;};
    const slots=open('slots',p.mons.length),incubator=open('eggs',p.eggs.length);
    const num=v=>Number.isFinite(v)&&v>=0?v:null;
    const residents=p.mons.map(x=>{const m=x?.mon;return m&&nurseryUid(m.uid)&&nurseryInt(m.id)&&m.id>0&&nurseryInt(m.level)&&m.level>0?
      {uid:m.uid,id:m.id,level:m.level,shiny:m.shiny===true,ditto:m.id===game.DITTO,candyMs:num(x.candy)}:null;});
    // 蛋只投影匿名顺序和孵化时间，绝不提供种类、异色或随机字段。
    const eggs=p.eggs.map(x=>x&&nurseryUid(x.uid)&&nurseryInt(x.laidAt)&&nurseryInt(x.hatchAt)&&x.hatchAt>=x.laidAt?
      {uid:x.uid,laidAt:x.laidAt,hatchAt:x.hatchAt}:null);
    if(!slots||!incubator||residents.some(x=>!x)||eggs.some(x=>!x)||
      new Set(residents.map(x=>x.uid)).size!==residents.length||new Set(eggs.map(x=>x.uid)).size!==eggs.length)return invalid();
    return {available:true,nursery:{...base,complete:true,unlocked:true,slots,incubator,residents,eggs,
      eggMs:num(p.egg),eggGoalMs:num(p.eggGoal),tick:nurseryInt(p.tick)?p.tick:null,candyGoalMs:cfg.CANDY_MIN*60000,eggWait:Array.isArray(p.wait)?p.wait.length:null}};
  }
  // 只投影已在原生产屏幕上出现、或用户已明确列入队列的个体；不传蛋种或随机字段。
  function nurseryCycle(request,c) {
    const {save,adv} = c, game = namespace.Game, doc = root.document, p = save.pension;
    const now = Date.now(), screen = doc.querySelector('#screen-pension.active');
    const base = { scope:scope(save), observedAt:now, foreground:doc.hidden === false && doc.hasFocus?.() === true,
      online:root.navigator?.onLine === true, activeTab:namespace.TabLock?.lost === false, nurseryScreen:!!screen,
      clockSure:namespace.Clock?.sure === true, settlementIdle:!blocked(adv), modalIdle:!hasModal(), snapshotComplete:false };
    const fail = () => ({ available:true, nursery:base });
    if (!screen || !base.activeTab || !base.foreground || !base.online || !Array.isArray(p?.mons) || !Array.isArray(p?.eggs) ||
        !Array.isArray(save.mons) || !Array.isArray(save.team) || typeof namespace.FORMS?.single !== 'function' ||
        !nurseryInt(game.DITTO) || !Array.isArray(request.uids) || request.uids.length > 128 || request.uids.some(x => !nurseryUid(x))) return fail();
    const unique = xs => new Set(xs).size === xs.length;
    const cells = [...screen.querySelectorAll('#pen-grid .pc-cell[data-uid]')];
    const usable = u => { const matches = cells.filter(x => x.dataset.uid === u), el = matches[0];
      return matches.length === 1 && !el.hasAttribute('data-out') && !el.matches('.ug-out,.picked,[disabled],[aria-disabled="true"]') && nurseryVisible(el,true); };
    const selected = new Set([...request.uids, ...cells.filter(x => usable(x.dataset.uid)).map(x => x.dataset.uid)]);
    const away = new Set(save.team);
    for (const slot of Array.isArray(save.under?.slots) ? save.under.slots : []) for (const m of Array.isArray(slot?.mons) ? slot.mons : []) {
      if (nurseryUid(m?.uid || m)) away.add(m.uid || m);
    }
    for (const x of [save.tradeOut,save.tradeIn,...(Array.isArray(save.worldOuts)?save.worldOuts:[]),...(Array.isArray(save.mktOut)?save.mktOut:[])]) if(nurseryUid(x?.mon?.uid))away.add(x.mon.uid);
    const mon = m => { if (!m || !nurseryUid(m.uid) || !nurseryInt(m.level) || !m.level || !nurseryInt(m.id) || !m.id) return null;
      let group; try { group = namespace.FORMS.single(m.id); } catch { return null; }
      if (group !== null && (!nurseryInt(group) || group < 1)) return null;
      return { uid:m.uid,id:m.id,level:m.level,ditto:m.id===game.DITTO,singleGroup:group===null?null:String(group),groupKnown:true }; };
    const residents=p.mons.map(x=>mon(x?.mon));
    const candidates=save.mons.filter(m=>selected.has(m?.uid)&&!away.has(m.uid)).map(m=>{const x=mon(m);return x&&{...x,eligible:true,buttonVisible:usable(x.uid)};});
    const cfg=namespace.CONFIG?.PENSION, max=cfg?.SLOTS, open=p.open?.slots??1;
    const cap=max===4&&nurseryInt(open)&&open>0?Math.min(max,Math.max(open,residents.length,1)):null;
    const time=typeof game.time==='function'?game.time():null, eggs=p.eggs.map(e=>e&&nurseryUid(e.uid)&&nurseryInt(e.laidAt)&&nurseryInt(e.hatchAt)&&e.hatchAt>=e.laidAt&&nurseryInt(time)&&time>=e.laidAt?{uid:e.uid,ready:time>=e.hatchAt}:null);
    if (residents.some(x=>!x)||candidates.some(x=>!x)||eggs.some(x=>!x)||!unique([...residents,...candidates].map(x=>x.uid))||!unique(eggs.map(x=>x.uid))||!cap||residents.length>cap||candidates.length>128||eggs.length>4) return fail();
    const residentPageVisible=!!screen.querySelector('#pen-tabs [data-pen-tab="res"].on')&&nurseryVisible(screen.querySelector('#pen-res'));
    const eggPageVisible=!!screen.querySelector('#pen-tabs [data-pen-tab="egg"].on')&&nurseryVisible(screen.querySelector('#pen-eggs'));
    const ready=eggs.find(e=>e.ready), matchingEggs=ready?[...screen.querySelectorAll('#pen-eggs button.pen-egg.ready[data-egg]')].filter(x=>x.dataset.egg===ready.uid):[];
    const space = typeof game.storageFull === 'function' && game.storageFull() === false;
    return {available:true,nursery:{...base,snapshotComplete:true,cap,residents,candidates,eggs,hatched:nurseryInt(save.stats?.hatched)?save.stats.hatched:null,
      residentPageVisible,eggPageVisible,readyEggVisible:matchingEggs.length===1&&nurseryVisible(matchingEggs[0],true)&&!matchingEggs[0].disabled&&!matchingEggs[0].classList.contains('hatching'),pcSpaceKnown:space,pcFree:space?1:null}};
  }
  // 会话内授权：防插件误调用/过期操作，不是抵御原生页面自身脚本的隔离边界。
  function nurseryArm(request,c) {
    const now=Date.now(), q=request.queue, max=namespace.CONFIG?.MAX_LEVEL;
    if (!nurseryInt(request.arm)||request.arm<=usedNurseryGrant) return {available:true,ok:false};
    usedNurseryGrant=request.arm; nurseryGrant=null;
    if (!nurseryInt(max)||!max||!Array.isArray(q)||q.length>128||q.some(x=>!x||!nurseryUid(x.uid)||!nurseryInt(x.target)||x.target<1||x.target>max)||new Set(q.map(x=>x.uid)).size!==q.length||
      scope(c.save)!==request.scope||root.document.hidden||root.document.hasFocus?.()!==true||namespace.TabLock?.lost!==false||root.navigator?.onLine!==true) return {available:true,ok:false};
    nurseryGrant={id:request.arm,scope:request.scope,expires:now+8*3600000,targets:new Map(q.map(x=>[x.uid,x.target])),collectEggs:request.collectEggs===true};
    return {available:true,ok:true,grant:nurseryGrant.id,expires:nurseryGrant.expires};
  }
  function nurseryDisarm(request){ if(nurseryGrant?.id===request.grant)nurseryGrant=null; return {available:true,ok:true}; }
  function nurseryReturn(request,c) {
    const game=namespace.Game,doc=root.document,{save,adv}=c,now=Date.now(),p=save.pension;
    const reject=reason=>{nurseryGrant=null;return {available:true,called:false,reason};};
    if (!nurseryInt(request.action)||request.action<=usedNurseryReturn||!nurseryInt(request.deadline)||request.deadline<now||request.deadline-now>500)return reject('请求已过期');
    usedNurseryReturn=request.action;
    const max=namespace.CONFIG?.MAX_LEVEL;
    if (!nurseryGrant||request.grant!==nurseryGrant.id||nurseryGrant.scope!==request.scope||now>=nurseryGrant.expires||nurseryGrant.targets.get(request.uid)!==request.target||
      !nurseryUid(request.uid)||!nurseryInt(max)||!nurseryInt(request.target)||request.target<1||request.target>max||request.scope!==scope(save))return reject('授权范围或等级无效');
    if (doc.hidden||doc.hasFocus?.()!==true||root.navigator?.onLine!==true||namespace.TabLock?.lost!==false||namespace.Clock?.sure!==true||blocked(adv)||hasModal())return reject('原生状态已变化');
    if (!Array.isArray(p?.mons)||p.mons.length>4||!Array.isArray(save.mons)||typeof game.fromPension!=='function'||typeof game.storageFull!=='function'||typeof namespace.App?.refresh!=='function'||typeof game.pensionUnlocked!=='function'||game.pensionUnlocked()!==true||game.storageFull()!==false)return reject('原生数据或PC容量待核实');
    const old=p.mons.map(x=>x?.mon);
    if(old.some(m=>!m||!nurseryUid(m.uid)||!nurseryInt(m.level)||m.level<1||!nurseryInt(m.id)||m.id<1)||new Set(old.map(m=>m.uid)).size!==old.length||!nurseryInt(game.DITTO)||old.some(m=>m.id===game.DITTO))return reject('居民不完整或有繁育组合');
    const previous=old.map(m=>m.uid);
    if(!Array.isArray(request.proof)||request.proof.length!==previous.length||request.proof.some((u,i)=>u!==previous[i]))return reject('培育成员已变化');
    const target=old.find(m=>m.uid===request.uid);
    if(!target||target.level<request.target||save.mons.some(m=>m?.uid===target.uid))return reject('目标不在当前培育屋或尚未达标');
    const screen=doc.querySelector('#screen-pension.active');
    if(!screen||!screen.querySelector('#pen-tabs [data-pen-tab="res"].on')||screen.querySelector('#pen-grid .pc-cell.picked'))return reject('请保持原生训练区打开且退出换人模式');
    const cells=[...screen.querySelectorAll('#pen-res button.pen-res[data-uid]')].filter(el=>el.dataset.uid===target.uid);
    if(cells.length!==1||cells[0].disabled||cells[0].classList.contains('swap')||!nurseryVisible(cells[0],true))return reject('目标原生按钮不唯一或不可见');
    // 原生确认后调用的同一个业务函数；由游戏结算及保存，插件不写其字段。
    try { const value=game.fromPension(target.uid); namespace.App.refresh();
      const next=game.S?.pension?.mons?.map(x=>x?.mon?.uid),pc=game.S?.mons,expected=previous.filter(u=>u!==target.uid);
      const exact=value?.mon?.uid===target.uid&&scope(game.S)===request.scope&&Array.isArray(next)&&next.length===expected.length&&expected.every(u=>next.includes(u))&&Array.isArray(pc)&&pc.filter(x=>x?.uid===target.uid).length===1;
      if(!exact)nurseryGrant=null;
      return {available:true,called:true,ok:exact,uid:target.uid};
    } catch { nurseryGrant=null; return {available:true,called:true,ok:false}; }
  }
  // 首页低频只读快照：不调用会初始化/迁移存档的各玩法 state/day/left 方法。
  function dailyStatus(c) {
    const { save, adv } = c, observedAt = Date.now(), game = namespace.Game;
    const natural = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
    const number = n => Number.isFinite(n) && n >= 0 ? n : null;
    const day = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
    const scalar = value => value === null || ['string', 'number', 'boolean'].includes(typeof value) ? value : null;
    const object = o => o && typeof o === 'object' && !Array.isArray(o);
    const fields = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, scalar(o[k])]));
    // 缺省是原生未初始化，非法形状单独标明（false）；仅传裁剪后的值。
    const pick = (o, keys) => o == null ? null : object(o) ? fields(o, keys) : false;
    const project = (o, keys, extra) => o == null ? null : object(o) ? { ...fields(o, keys), ...extra(o) } : false;
    const lost = !!namespace.TabLock?.lost;
    if (lost) return { available: true, daily: { scope: scope(save), lost, gameTime: null,
      time: null, clockSure: false, observedAt, stats: null, avatarSprite: null } };
    const sprite = save.trainer?.sprite;
    const avatarSprite = typeof sprite === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(sprite) ? sprite : null;
    const gameTime = typeof game.time === 'function' ? number(game.time()) : null;
    const clockSure = namespace.Clock?.sure === true;
    const cfg = namespace.CONFIG, badges = Array.isArray(adv.badges) ? adv.badges : null;
    const badge = key => badges && typeof key === 'string' ? badges.includes(key) : null;
    const regionDone = key => typeof game.regionDone === 'function' ? !!game.regionDone(key) : null;
    const kalosDone = regionDone('kalos'), unovaDone = regionDone('unova');
    const unlocked = (record, b) => record?.ignoreLock === true || record?.ignoreLock === 1 ? true : b;
    const regions = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos'];
    const eligible = Array.isArray(namespace.STORY?.REGIONS) && typeof game.regionDone === 'function'
      ? regions.filter(key => namespace.STORY.REGIONS.some(r => r.key === key && r.open && r.dex && !r.wip) && regionDone(key))
      : null;
    const parts = gameTime == null ? null : Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(gameTime).map(x => [x.type, x.value]));
    const currentDay = parts ? parts.year + '-' + parts.month + '-' + parts.day : null;
    const file = namespace.DayFile?.file;
    const todayKeys = object(file?.raids?.days?.[currentDay]) ? file.raids.days[currentDay] : null;
    const byRegion = (o, suffix = '') => object(o) ? Object.fromEntries(regions
      .filter(key => o[key + suffix] !== undefined).map(key => [key, scalar(o[key + suffix])])) : null;
    const byDay = o => currentDay ? byRegion(o, '|' + currentDay) : null;
    const extraLimit = Array.isArray(cfg?.UNDERGROUND?.PER_BOUGHT) && Array.isArray(cfg?.UNDERGROUND?.SLOT_BUY)
      ? cfg.UNDERGROUND.PER_BOUGHT.slice(0, cfg.UNDERGROUND.SLOT_BUY.length).map(natural) : null;
    const cap = key => Array.isArray(cfg?.[key]?.MORE) && typeof game.regionDone === 'function'
      ? 1 + cfg[key].MORE.filter(region => typeof region === 'string' && regionDone(region)).length : null;
    const tradeOn = typeof cfg?.WORLD_TRADE?.ON === 'boolean' ? cfg.WORLD_TRADE.ON : null;
    const tradeCaps = badges && tradeOn ? [2 + ['Maître Johto', 'Maître Sinnoh', 'Maître Kalos']
      .filter(b => badges.includes(b)).length, 2, 1] : null;
    const outs = save.worldOuts == null ? [] : Array.isArray(save.worldOuts) ? save.worldOuts.map(o => {
      if (!object(o) || !object(o.mon)) return false;
      if (!o.mon.shiny) return null;
      const tier = typeof game.tierIndex === 'function' && Number.isSafeInteger(o.mon.id) && o.mon.id > 0
        ? natural(game.tierIndex(o.mon.id)) : null;
      return { day: o.day == null ? null : day(o.day) || false, tier: tier == null ? null : Math.min(2, tier) };
    }).filter(o => o !== null) : false;
    return { available: true, daily: { scope: scope(save), lost, observedAt, gameTime, time: gameTime, clockSure, avatarSprite,
      stats: { shinyMet: natural(save.stats?.shinyMet), shinyGot: natural(save.stats?.shinyGot) },
      kalosDone,
      unlocked: { candy: unlocked(save.candy, badge(cfg?.CANDY_RUN?.UNLOCK)),
        bloc: unlocked(save.bloc, unovaDone), under: badge(cfg?.UNDERGROUND?.OPEN_BADGE),
        raid: unlocked(save.raids, badge(cfg?.RAID?.UNLOCK)) },
      limits: { candy: cap('CANDY_RUN'), bloc: cap('BLOC_BOSS'), underBase: natural(cfg?.UNDERGROUND?.PER_DAY), underGains: extraLimit },
      candy: project(save.candy, ['played', 'runs'], o => ({ run: pick(o.run, ['day', 'floor']),
        last: pick(o.last, ['day', 'at']) })),
      bloc: project(save.bloc, ['played', 'runs'], o => ({ last: pick(o.last, ['day', 'at', 'step']) })),
      under: project(save.under, ['day', 'sent', 'extra'], o => ({ slots: o.slots == null ? [] :
        Array.isArray(o.slots) ? o.slots.map(slot => pick(slot, ['start', 'end', 'recalled'])) : false })),
      raids: project(save.raids, [], o => ({ doneTodayByRegion: o.done == null ? {} : byDay(o.done),
        doneBossTodayByRegion: o.doneBoss == null ? {} : byDay(o.doneBoss),
        reroll: pick(o.reroll, ['day', 'from', 'to']) })),
      raidEligible: eligible, dayDraw: pick(save.dayDraw, ['day', 'reg', 'rerolled']),
      raidEvent: adv.event?.raid ? pick(adv.event, ['raid', 'reg', 'date', 'id']) : null,
      dayfile: project(file, ['v', 'day'], o => ({ candy: pick(o.candy, ['day', 'reset', 'type']),
        bloc: pick(o.bloc, ['day', 'boss', 'taste']),
        raids: project(o.raids, ['drawFrom'], () => ({ bossesToday: byRegion(todayKeys) })) })),
      trade: { on: tradeOn, caps: tradeCaps, reset1912: !!save.worldReset1912,
        day: project(save.worldDay, ['d'], o => ({ ns: Array.isArray(o.ns) ? o.ns.slice(0, 3).map(natural) : false })),
        outs }
    } };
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
      if (!Number.isSafeInteger(request.id) || !['probe', 'snapshot', 'enter', 'evidence', 'friendOffers', 'dailyStatus', 'nurseryStatus', 'nurseryCycle', 'nurseryArm', 'nurseryDisarm', 'nurseryReturn'].includes(request.command)) return;
      const c = context();
      result = !c ? { available: false } : request.command === 'dailyStatus' ? dailyStatus(c)
        : request.command === 'nurseryStatus' ? nurseryStatus(c)
        : request.command === 'nurseryCycle' ? nurseryCycle(request,c) : request.command === 'nurseryArm' ? nurseryArm(request,c)
        : request.command === 'nurseryDisarm' ? nurseryDisarm(request) : request.command === 'nurseryReturn' ? nurseryReturn(request,c)
        : request.command === 'friendOffers' ? friendOffers(request, c)
        : request.command === 'evidence' ? evidence(request, c) : request.command === 'enter' ? enter(request, c)
        : request.command === 'probe' ? { available: true, state: probe(c) }
          : { available: true, save: snapshot(c) };
    } catch { result = { available: false }; }
    root.document.dispatchEvent(new root.CustomEvent(replyEvent, { detail: JSON.stringify({ id: request?.id, result }) }));
  });
})(window);
