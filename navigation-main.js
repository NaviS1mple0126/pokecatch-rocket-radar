// 主世界只读轻量状态并受控调用游戏原生入口，不直接改写游戏字段。
(function (root) {
  'use strict';
  const requestEvent = 'pcg-native-navigation-request-v1', replyEvent = 'pcg-native-navigation-reply-v1';
  let composing=false;root.PCG_PAGE_POLICY=Object.freeze({strict:()=>root.document.getElementById?.('pc-page-mode')?.value==='strict',composing:()=>composing}); root.document.addEventListener('compositionstart',e=>{if(e.isTrusted)composing=true;},true);root.document.addEventListener('compositionend',e=>{if(e.isTrusted)composing=false;},true);
  const origins = ['https://pokecatch-online.app', 'https://pokecatch-online.netlify.app', 'https://pokecatch-online.pages.dev'];
  if (root.top !== root || !origins.includes(root.location.origin)) return;
  let nurseryStrategyInstance=null;const strategyCommand=(r,c)=>(nurseryStrategyInstance||=root.PCG_NATIVE_NURSERY_STRATEGY?.create({namespace:()=>namespace,scope,revision:()=>accountEpoch?.epoch??0,verified:()=>verified('nurseryGuest')==='nursery-guest-640-v1',sourceReady:()=>nurserySourceReady(),idle:c=>nurseryNativeIdle(c,'roster'),autoIdle:()=>!nurseryGrant&&!nurseryEggPending,protected:(u,c)=>nurseryAway(c.save).has(u)||nurseryRoadProtected(u,c)||!Array.isArray(c.save.mons)||!!namespace.Game.godOut?.(c.save.mons.find(m=>m.uid===u)),switchSafe:c=>nurseryCycle({uids:[]},c).nursery?.switchSafe,route:nurseryRouteProof,routeIntact:x=>nurseryRouteIntact(x,context()),context,refresh:nurseryRefresh}))?.handle(r,c);let namespace = null, namespaceBuild = null, usedCommit = 0, usedNurseryReturn = 0, usedNurseryGrant = 0, usedDexOpen = 0, nurseryGrant = null;
  let compat=null;const verified=cap=>compat?.(cap,namespace)||null,allowLive=cap=>compat?.allowLive?.(cap)===true,compatReason=cap=>compat?.reason?.(cap)||null,paddingVerified=()=>!!verified('padding');const OriginalProxy = root.Proxy;
  const restore = () => { if (root.Proxy === capture) root.Proxy = OriginalProxy; };
  const capture = new OriginalProxy(OriginalProxy, {
    construct(target, args) {
      const value = Reflect.construct(target, args);
      const [object, handler] = args;
      const source = root.document.currentScript?.src;
      if (!namespace && object && Object.getPrototypeOf(object) === null && handler && source &&
        origins.includes(new URL(source).origin) && /^\/bundle\/app\.[a-f0-9]+\.js$/.test(new URL(source).pathname) &&
        ['get', 'set', 'has', 'deleteProperty'].every(key => typeof handler[key] === 'function')) {
        namespace = value; namespaceBuild = new URL(source).pathname.match(/app\.([a-f0-9]+)\.js$/)?.[1] || null;
        compat=root.PCG_GAME_COMPAT?.bind(source,namespace)||null;restore();
      }
      return value;
    }
  });
  root.Proxy = capture; root.PCG_BIND_MON_TIERS?.(()=>namespace?.Game,()=>namespace);
  root.setTimeout(restore, 90000);
  let pageParked=false,pageGone=false;
  root.addEventListener('pagehide', event => {
    pageParked=true;composing=false;nurseryStrategyInstance?.reset();nurseryGrant=null;berryRenew=null;legendDepartInstance=null;restore();
    if(event.persisted===true&&!pageGone)compat?.scopeChanged?.();
    else {pageGone=true;compat?.dispose?.();accountEpoch?.dispose?.();}
  });
  root.addEventListener('pageshow', event => {if(event.persisted===true&&!pageGone)pageParked=false;});
  function context() {
    const game = namespace?.Game, save = game?.S, adv = save?.adv, screen = namespace?.Screens?.adventure;
    if (!save?.trainer || save.trainer.id == null || save.trainer.since == null || !adv ||
      !Number.isSafeInteger(save.wildN) || save.wildN < 0) return null; // 地图入口只属于进章功能，不应阻断其他原生读取。
    return { save, adv, screen };
  }
  function scope(save) {
    const link = save.link;
    return save.trainer.since + ':' + save.trainer.id + '|' +
      (link ? link.from + '>' + link.to + ':' + link.side : 'all');
  }
  const blocked = adv => !!(adv.battle || adv.pending || adv.event || adv.zone || adv.league || adv.tower || adv.reward);
  const scopedPadding=()=>verified('padding')==='native-padding-entry-v1';
  const paddingSourceReady=c=>scopedPadding()||typeof namespace?.TabLock?.mine==='function'&&typeof namespace?.Game?.inSandbox==='function'&&typeof namespace?.Game?.saveFailed==='boolean'?root.PCG_NATIVE_PADDING_CONTRACT?.ready(namespace,c?.save)===true:nurserySourceReady(false);
 const paddingBattleCut=(adv,policy)=>{const b=adv.battle,n=adv.nodes?.[adv.node],special=x=>!x||x.phenom||x.event||x.way||x.special||x.megaRaid||x.static||x.roam||x.roamer||x.league||x.leagueElite||x.zone||x.elite||x.tower;if(!paddingVerified()||!['opening','grass','items'].includes(policy)||!['trainer','gym'].includes(b?.kind)||n?.type!==b.kind||b.wk!=null||special(n)||special(b)||adv.pending||adv.event||adv.zone||adv.league||adv.tower||adv.reward||!Number.isSafeInteger(adv.node)||!Array.isArray(adv.nodes))return false;
   // 与垫步控制器独立核对首草变体。仍须在截点之后，且当前战斗通过上面的普通战斗检查。
   const first=adv.nodes[1];
   if(adv.chapter===83&&policy==='opening'&&adv.node>1&&adv.nodes[0]?.type==='heal'&&adv.nodes[2]?.type==='trainer'&&
      first?.phenom==='grass'&&['wild','item'].includes(first.type)&&!special({...first,phenom:false}))return true;
   let end=-1,count=0;for(let i=0;i<adv.nodes.length;i++){const x=adv.nodes[i];if(x?.type==='wild'&&!special(x)){end=i;count++;}else if(policy==='opening'){if(count||!['heal','item','loot','chest','berry','candy'].includes(x?.type))break;}else if(policy==='items'&&['item','loot','chest'].includes(x?.type))end=i;}return count>0&&adv.node>end;};
  // 与隔离世界的地图保护保持一致：隐藏浮窗和非模态 dialog 不代表游戏正在确认操作。
  function hasModal(ignore=null) {
    const selectors = '#modal-root.open, :is(dialog:modal), [aria-modal="true"]';
    const elements = root.document.querySelectorAll ? Array.from(root.document.querySelectorAll(selectors))
      : [root.document.querySelector(selectors)];
    return elements.some(element => {
      if (!element || element.hidden || element.isConnected === false || typeof ignore==='function'&&ignore(element)) return false;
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
  // 显式点击图鉴“去进化”时只打开原生队伍电脑与个体卡片，不交易、不进化、不调整队伍。
  function openDexMon(request,c,localUi=false) {
    const now=Date.now(),game=namespace.Game,doc=root.document,fail=reason=>({available:true,ok:false,reason});
    if(!Number.isSafeInteger(request.action)||request.action<=usedDexOpen||!Number.isSafeInteger(request.deadline)||request.deadline<now||request.deadline-now>500)return fail('请求已过期');
    usedDexOpen=request.action;
    if(request.scope!==scope(c.save)||doc.hidden||doc.hasFocus?.()!==true||namespace.TabLock?.lost!==false||!localUi&&root.navigator?.onLine!==true||hasModal()||
        c.adv.pending||c.adv.reward)return fail('等待当前账号前台及结算完成');
    if(typeof request.uid!=='string'||!request.uid.length||request.uid.length>128||!Number.isSafeInteger(request.species)||request.species<1||typeof request.shiny!=='boolean'||
      !Array.isArray(c.save.mons)||typeof game.getMon!=='function'||typeof namespace.App?.show!=='function'||typeof namespace.UI?.monDetail!=='function')return fail('个体或原生详情入口待核实');
    const owned=s=>{
      const matches=Array.isArray(s.mons)?s.mons.filter(m=>m?.uid===request.uid):[],mon=matches[0];
      if(matches.length!==1||mon.id!==request.species||!!mon.shiny!==request.shiny||mon.lent||game.getMon(mon.uid)!==mon)return null;
      if(Array.isArray(s.under?.slots)&&s.under.slots.some(slot=>Array.isArray(slot?.mons)&&slot.mons.some(m=>(m?.uid||m)===mon.uid)))return null;
      return [s.tradeOut,s.tradeIn,...(Array.isArray(s.worldOuts)?s.worldOuts:[]),...(Array.isArray(s.mktOut)?s.mktOut:[])].some(x=>x?.mon?.uid===mon.uid)?null:mon;
    },mon=owned(c.save);if(!mon)return fail('现有个体位置或形态已变化，请重新筛选');
    const evo=()=>root.PCG_TODAY_EVOLUTION_NATIVE?.read(namespace,c.save,scope(c.save),evolutionCapability(),Date.now(),{uid:request.uid,id:request.species,to:request.evolutionTo})?.entries;
    const invalidEvolution=()=>!Number.isSafeInteger(request.evolutionTo)||!nurserySourceReady()||!evo()?.some(x=>x.uid===request.uid&&x.to===request.evolutionTo&&x.ready===request.evolutionReady&&(request.evolutionKind==='training'?x.kind==='training'&&x.level===request.evolutionLevel&&x.required===request.evolutionRequired&&x.when===request.evolutionWhen:x.kind!=='training'&&(x.ready||x.buyable===request.evolutionBuyable)));
    if(request.evolutionTo!=null&&invalidEvolution())return fail('现在未满足进化条件，已重新核实，请稍后查看');
    try {
      if(namespace.App.current!=='team'||!doc.querySelector?.('#screen-team.active')){if(localUi)return fail('保持当前页面：原地喂糖尚待核实，没有切页或消费');namespace.App.show('team');}
      if(namespace.App.current!=='team'||hasModal())return fail('队伍电脑已切换，请关闭游戏提示后重试');
      const fresh=context();if(!fresh||fresh.adv.pending||fresh.adv.reward||scope(fresh.save)!==request.scope||namespace.TabLock?.lost!==false||doc.hidden||doc.hasFocus?.()!==true||fresh.save!==c.save||owned(fresh.save)!==mon)return fail('个体状态已变化');
      if(request.evolutionTo!=null&&invalidEvolution())return fail('进化条件已变化，未打开详情');
      namespace.UI.monDetail(mon.uid);return {available:true,ok:true};
    } catch { return fail('原生个体详情没有打开，请手动核对'); }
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
          rank: m.rank || 0, shiny: !!m.shiny, ...(m.shiny&&Number.isFinite(m.sb)&&m.sb>=0?{sb:Math.trunc(m.sb)}:{}), taste: m.taste ? { h: m.taste.h, up: m.taste.up, n: m.taste.n } : null });
      }
    }
    return { available: true, offers };
  }
  // 只投影仍在普通 Mega 捕获阶段且该目标没有入包回执的实时场次。
  function capturePhase(save) {
    const a=save.adv,z=a?.zone,m=save.elite?.[z?.id]?.mc;
    if(!z||z.mcap!==true||z.elite!==1||z.won||z.chroma||z.mch||z.riddle||a.pending||a.reward||a.event||
       !Number.isSafeInteger(z.id)||!Number.isSafeInteger(save.lastTick)||!save.elite||save.elite[z.id]?.got?.[1]==="capture"||m?.caught!=null||m?.uid!=null)return null;
    return {id:z.id,foe:z.foe||z.id,tick:save.lastTick};
  }
  // 异色形态记录由原生关卡表决定；同一场须仍为可捕获阶段，不能把精英挑战或历史入包当作失败。
  function chromaPhase(save) {
    const a=save.adv,z=a?.zone,lz=namespace.LegendZones;
    if(!z||z.chroma!==2||z.elite!==5||z.won||z.mcap||z.mch||z.riddle||a.pending||a.reward||a.event||
       !Number.isSafeInteger(z.id)||!Number.isSafeInteger(save.lastTick)||!Array.isArray(a.nodes))return null;
    if(z.id===493)return root.PCG_NATIVE_LEGEND_DEPART?.worldChromaPhase(namespace,save)||null;const foe=z.foe||z.id,zone=lz?.get?.(z.id),e=save.elite?.[z.id],forms=Array.isArray(zone?.forms);
    if(!zone||!e||!Number.isSafeInteger(foe)||lz.chromaStage?.(z.id,foe)!==2||
       (forms?!zone.forms.includes(foe)||!!e.cx:!!e.cxf||foe!==z.id)||
       a.nodes.filter(n=>n?.type==='static'&&n.zone===z.id&&n.id===foe&&n.chroma===2&&n.elite===5&&n.shiny===true).length!==1)return null;
    const m=forms?e.cxf?.[foe]:e.cx;
    if(m?.uid!=null||m?.caught!=null||m?.tries!=null&&(!Number.isSafeInteger(m.tries)||m.tries<0)||
       m?.won!=null&&!Number.isSafeInteger(m.won))return null;
    return {id:z.id,foe,tick:save.lastTick,forms,tries:m?.tries??0,won:m?.won??null};
  }
  function normalPhase(save) {
    const a=save.adv,z=a?.zone,lz=namespace.LegendZones;
    if(!z||z.id===493||z.elite||z.chroma||z.won||z.mcap||z.mega||z.mch||z.riddle||a.pending||a.reward||a.event||
       !Number.isSafeInteger(z.id)||!Number.isSafeInteger(save.lastTick)||!Array.isArray(a.nodes))return null;
    const foe=z.foe||z.id,zone=lz?.get?.(z.id);
    if(!zone||!Number.isSafeInteger(foe)||typeof namespace.Game?.owns!=='function'||namespace.Game.owns(foe)!==false||
       a.nodes.filter(n=>n?.type==='static'&&n.zone===z.id&&n.id===foe&&!n.elite&&!n.chroma&&!n.shiny).length!==1)return null;
    return {id:z.id,foe,tick:save.lastTick};
  }
  const captureView=(reader,s)=>{try{return reader(s);}catch{return null;}};
  function probe(c) {
    const { save, adv } = c;
    return { scope: scope(save), accountRevision:accountEpoch?.epoch??0, roadRateConfig:namespace.CONFIG?.SHINY_RATE, wildN: save.wildN, bossN:Number.isSafeInteger(save.bossN??0)&&(save.bossN??0)>=0?save.bossN??0:null, bossThrows:Number.isSafeInteger(save.stats?.throws)?save.stats.throws:null, bossRaid:adv.event?.raid&&!adv.event.fete?{reg:adv.event.reg,date:adv.event.date,id:adv.event.id}:null, chapter: adv.chapter, node: adv.node, runs: adv.runs,
      battle: battleView(adv.battle), blocked: blocked(adv),
      lost: !!namespace.TabLock?.lost, captureSync: { megaCapture: capturePhase(save), chromaCapture: captureView(chromaPhase,save), normalCapture: captureView(normalPhase,save), lockKnown:typeof namespace.TabLock?.lost==='boolean', cloud:namespace.Cloud?.checking===true, catchup:namespace.CatchUp?.held===true||namespace.CatchUp?.busy===true||namespace.CatchUp?.pending===true||namespace.CatchUp?.launching===true, simulating:namespace.Adventure?.simulating===true } };
  }
  function snapshot(c,includeDex=true) {
    const { save, adv } = c;
    const selected = {};
    for (const key of ['chapter', 'node', 'runs', 'unlocked', 'gifts', 'badges', 'paidLeaders', 'capture', 'speed', 'paused']) selected[key] = adv[key];
    selected.loops = Array.isArray(adv.loops) ? adv.loops.filter(Number.isSafeInteger) : []; selected.loopKindsKnown=Array.isArray(adv.loops)&&adv.loops.every(Number.isSafeInteger);
    for (const key of ['pending', 'event', 'zone', 'league', 'tower', 'reward']) selected[key] = adv[key] ? true : null;
    selected.stageOdds=compat?.roadStage?.();selected.roadFamily=root.PCG_NATIVE_PREDICTION_CONTRACT?.roadFamilyStock?.(namespace,save);selected.roadRate=compat?.roadRate?.();selected.habitatStamp=compat?.roadHabitat?.(includeDex)?.stamp;selected.battle = battleView(adv.battle); selected.paddingRuleVerified = paddingVerified(); selected.paddingChoiceBlocked=root.PCG_NATIVE_PREDICTION_CONTRACT?.roadPaddingChoiceBlocked?.(namespace,save)||null; selected.paddingBattleCut = selected.paddingRuleVerified&&paddingSourceReady(c);
    // 普通草格只投影预测字段。相同路线身份去重，节点仅存短编号；不传原生引用、敌人或队伍。
    const identities=[], identityKeys=new Map(), routeId=n=>{if(n.type!=='wild'||typeof n.name!=='string')return null;const v={name:n.name,bg:n.bg,areas:Array.isArray(n.areas)?n.areas.filter(x=>typeof x==='string'):null,species:Array.isArray(n.species)?n.species.filter(Number.isSafeInteger):null,lv:Array.isArray(n.lv)?n.lv.filter(Number.isSafeInteger):null,habitat:typeof n.habitat==='string'?n.habitat:null,climate:typeof n.climate==='string'?n.climate:n.climate&&typeof n.climate==='object'?Object.fromEntries(Object.entries(n.climate).filter(([k,v])=>Number.isFinite(v)).sort()):null,weatherOverride:n.weather!==undefined,hasPool:!!n.pool,hasVeil:!!n.veil||!!n.veilIds?.length,indoor:n.indoor===true},key=JSON.stringify(v);if(!identityKeys.has(key)){identityKeys.set(key,identities.length);identities.push(v);}return identityKeys.get(key);};
    selected.nodes = Array.isArray(adv.nodes) ? adv.nodes.map(node => ({ type: node.type, routeId:routeId(node),
      phenom: !!node.phenom, ...(node.phenom&&node.type==='wild'?{phenomenon:root.PCG_NATIVE_PREDICTION_CONTRACT?.roadPhenomenon?.(namespace,node,namespaceBuild,verified('roadRngRead'))}:{}), event: !!node.event, way: !!node.way, special: !!node.special, ...(node.type==='wild'&&node.special&&!node.event&&!node.way&&Array.isArray(node.pool)&&node.pool.length<=100?{specialPoolHint:node.pool.map(row=>row?.id).filter(id=>Number.isSafeInteger(id)&&id>0)}:{}),
      megaRaid: !!node.megaRaid, static: !!node.static, roam: !!node.roam||!!node.roamer })) : null; selected.routeIdentities=identities;
    const link = save.link ? { from: save.link.from, to: save.link.to, side: save.link.side } : null;
    const dex = includeDex?Object.fromEntries(Object.entries(save.dex || {}).map(([id, row]) => [id,
      { n: row.n, shiny: !!row.shiny, regs: row.regs }])):null;
    // 固定字段白名单，不传认证信息、队伍或交易记录。
    return { trainer: { id: save.trainer.id, since: save.trainer.since }, accountRevision:accountEpoch?.epoch??0, wildN: save.wildN,
      adv: selected, link, ...(includeDex?{dex}:{}), ...(['5af94fde34','f69a4c4cb9'].includes(namespaceBuild)&&verified('berryRenew')?{buffWallet:true}:{}), buffs: save.buffs || {}, items: save.items || {},
      roam: { at: save.roam?.at || {} }, vivz: save.vivz, mega: { s: save.mega?.s || {} } };
  }
  const dexFrames=root.PCG_NATIVE_DEX_CACHE?.create();
  function liveFrame(request,c){if(request.delta!==true||!dexFrames)return {available:true,save:snapshot(c)};const d=dexFrames.project(c.save.dex,scope(c.save),request.dexRevision);return {available:true,dexRevision:d.revision,save:{...snapshot(c,false),...(d.dex?{dex:d.dex}:{})}};}
  const nurseryUid = x => typeof x === 'string' && x.length > 0 && x.length <= 128;
  const nurseryInt = x => Number.isSafeInteger(x) && x >= 0;
  function nurseryVisible(el,hitTest=false) {
    if(!el||el.hidden||el.isConnected!==true||el.closest?.('[hidden]')||!el.getClientRects?.().length)return false;
    const r=el.getBoundingClientRect?.(),doc=root.document;
    if(!r||r.width<=0||r.height<=0||r.left<0||r.top<0||r.right>root.innerWidth||r.bottom>root.innerHeight)return false;
    return !hitTest || el.contains(doc.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  }
  // 只读原生培育状态；不调用初始化、分配或推算蛋的函数。
  function nurseryStatus(c,summary=false,supportQuery=false) {
    const {save}=c,game=namespace.Game,p=save.pension,cfg=namespace.CONFIG?.PENSION,modern=cfg?.SUPPORT===2,layout=modern?root.PCG_NURSERY_ETA?.supportLayout(p,cfg):null;
    const observedAt=Date.now(),time=typeof game.time==='function'?game.time():null;
    const base={scope:scope(save),observedAt,gameTime:nurseryInt(time)?time:null,clockSure:namespace.Clock?.sure===true,lost:namespace.TabLock?.lost!==false};
    const invalid=()=>({available:true,nursery:{...base,complete:false,breedingActive:null}});
    if(base.lost||typeof game.pensionUnlocked!=='function'||cfg?.SLOTS!==4||cfg?.INCUBATOR!==4||cfg?.CANDY_MIN!==5||cfg?.EGG_MIN!==240||(!modern&&cfg?.HATCH_MIN!==240))return invalid();
    if(!game.pensionUnlocked())return {available:true,nursery:{...base,complete:true,unlocked:false,breedingActive:false}};
    if(!p||!Array.isArray(p.mons)||!Array.isArray(p.eggs)||(modern?!layout:p.mons.length>4)||p.eggs.length>4||!nurseryInt(game.DITTO))return invalid();
    const open=(key,len)=>{const n=p.open?.[key]??1;return nurseryInt(n)&&n>0?Math.min(4,Math.max(n,len,1)):null;};
    const slots=layout?.slots??open('slots',p.mons.length),incubator=layout?.incubator??open('eggs',p.eggs.length);
    const num=v=>Number.isFinite(v)&&v>=0?v:null;
    // 只投影各培养成员的计算结果；同家族背包、经验、阶段等内部快照不出 MAIN world。
    const eta=summary?null:root.PCG_NURSERY_ETA?.project(save,game,namespace.CONFIG,time,base.clockSure,modern&&verified('nurseryExecute')==='nursery-collect-640-v1');
    const residents=(layout?.guests??p.mons).map(x=>{const m=x?.mon;return m&&nurseryUid(m.uid)&&nurseryInt(m.id)&&m.id>0&&nurseryInt(m.level)&&m.level>0?
      {uid:m.uid,id:m.id,level:m.level,shiny:m.shiny===true,ditto:m.id===game.DITTO,candyMs:num(x.candy),
       ...(eta?.get(m.uid)||{trainingState:m.id===game.DITTO?'ditto':m.level===100?'max':'unknown',trainingCap:null,trainingEtaMs:m.level===100?0:null})}:null;});
    // 蛋只投影匿名顺序和孵化时间，绝不提供种类、异色或随机字段。
    const eggs=p.eggs.map(x=>x&&nurseryUid(x.uid)&&nurseryInt(x.laidAt)&&nurseryInt(x.hatchAt)&&x.hatchAt>=x.laidAt?
      {uid:x.uid,laidAt:x.laidAt,hatchAt:x.hatchAt}:null);
    if(!slots||!incubator||residents.some(x=>!x)||eggs.some(x=>!x)||
      new Set(residents.map(x=>x.uid)).size!==residents.length||new Set(eggs.map(x=>x.uid)).size!==eggs.length)return invalid();
    let breedingActive=modern?null:false;
    if(!modern&&!summary&&residents.some(m=>m.ditto)&&residents.some(m=>!m.ditto)){
      let possible=[];
      try{possible=p.mons.filter(x=>x.mon.id!==game.DITTO).map(x=>typeof game.canLay==='function'?game.canLay(x.mon):null);}catch{possible=[null];}
      breedingActive=possible.some(x=>x===true)?true:possible.every(x=>x===false)?false:null;
    }
    const supportRead=layout?compat?.nurserySupportRead?.(supportQuery):null; return {available:true,nursery:{...base,complete:true,unlocked:true,slots,incubator,residents,eggs,breedingActive:summary?null:breedingActive,
      ...(layout?{supportSlots:layout.supportSlots,supportCount:layout.supports.length,...(supportRead?{nurseryRuleBuild:supportRead,wishMode:typeof game.wishMon==='function'&&typeof game.wishLeft==='function'&&typeof game.wishRank==='function'?'daily':'support'}:{})}:{}),eggMs:num(p.egg),eggGoalMs:num(p.eggGoal),tick:nurseryInt(p.tick)?p.tick:null,candyGoalMs:cfg.CANDY_MIN*60000,eggWait:Array.isArray(p.wait)?p.wait.length:null}};
  }
  // 仅就绪且已授权处理的蛋：读实际服务器结果，或者原生已明确允许的本地结果。
  // 不外传蛋种、异色值、概率或随机字段；绝不检查未就绪的蛋。
  const nurseryResolvedLocal=new Map(),nurseryResolveState=new Map(),nurseryResolveWait=new Map();
  let nurseryEggPending=null,nurseryResultModal=null,nurseryUser=0;
  root.document.addEventListener('pointerdown',e=>{if(e.isTrusted)nurseryUser++;},true);
  root.document.addEventListener('keydown',e=>{if(e.isTrusted)nurseryUser++;},true);
  function nurseryEggDisposition(egg,c,time){
    if(!nurseryInt(time)||!nurseryInt(egg?.hatchAt)||time<egg.hatchAt||!nurseryUid(egg.uid)||!nurseryInt(egg.id)||egg.id<1)return 'unknown';
    const game=namespace.Game,forms=namespace.FORMS,account=scope(c.save),key=JSON.stringify([account,egg.uid]),waiting=nurseryResolveWait.get(key);
    let shiny;const locked=namespace.CONFIG?.PENSION?.SHINY_LOCK;if(locked!==undefined&&(!Array.isArray(locked)||locked.length>256||!locked.every(id=>Number.isSafeInteger(id)&&id>0)))return 'unknown';
    if(locked?.includes(egg.id)){if(!verified('egg')&&!(['nursery-local-v1','nursery-collect-640-v1'].includes(verified('nurseryExecute'))&&verified('eggOutcome')))return 'unknown';if('shiny' in egg&&typeof egg.shiny!=='boolean')return 'unknown';shiny=egg.shiny===true;}else if(egg.so===0||egg.so===1)shiny=egg.so===1;
    else if(typeof egg.shiny==='boolean')shiny=egg.shiny;
    else if('so' in egg||'shiny' in egg)return 'unknown';
    else if(Number.isSafeInteger(egg.k)&&egg.k>=0&&(namespace.Cloud?.eggServer===false||nurseryResolvedLocal.get(key)===egg.k)){
      if(!verified('egg')&&!(['nursery-local-v1','nursery-collect-640-v1'].includes(verified('nurseryExecute'))&&verified('eggOutcome'))||typeof game.eggRate!=='function'||typeof game.fixedRoll!=='function')return 'unknown';
      const rate=game.eggRate(egg),roll=game.fixedRoll('egg',egg.k,0);
      if(!Number.isFinite(rate)||rate<0||rate>1||!Number.isFinite(roll)||roll<0||roll>=1)return 'unknown';
      shiny=roll<rate;
    }else if(verified('nurseryExecute')!=='nursery-local-v1'&&Number.isSafeInteger(egg.k)&&egg.k>=0&&namespace.Cloud?.eggServer===true&&(!nurseryResolveState.has(key)||nurseryResolveState.get(key)==='retry'&&waiting?.k===egg.k&&waiting.id===egg.id&&waiting.laidAt===egg.laidAt&&waiting.hatchAt===egg.hatchAt&&Date.now()>=waiting.until))return 'resolve';
    else return 'unknown';
    // 普通蛋重复转经验是用户授权的原生收取行为；异色只允许原生明确不会重复转经验。
    if(!shiny)return 'collect';
    try{
      if(!forms||typeof forms.hatchForm!=='function'||typeof forms.femaleHere!=='function'||typeof forms.regionOf!=='function'||
        typeof game.homeHere!=='function'||typeof game.homeKey!=='function'||typeof game.isDup!=='function')return 'unknown';
      if(!Array.isArray(forms.LIST))return 'unknown';
      // 原生孵化前会经过实时 tick，恰逢天气边界时形态可能切换。
      // 只针对已就绪且实际确认异色的蛋检查全部天气变体；混合结果不猜、不消费。
      const current=forms.hatchForm(egg.id),weather=forms.LIST.filter(f=>f?.base===egg.id&&Array.isArray(f.weather)&&f.weather.length);
      const raw=[...new Set([egg.id,...weather.map(f=>f.id)])];
      if(!raw.includes(current))return 'unknown';
      let home=egg.reg;
      if(!home&&egg.place){
        const chapters=namespace.STORY?.CHAPTERS;
        if(!Array.isArray(chapters)||typeof namespace.STORY.regionOf!=='function')return 'unknown';
        const at=chapters.findIndex(ch=>Array.isArray(ch.steps)&&ch.steps.some(v=>v.name===egg.place&&(v.kind==='egg'||Object.keys(v.loot||{}).some(k=>k.startsWith('egg:')))));
        if(at>=0)home=namespace.STORY.regionOf(at)?.key;
      }
      home=game.homeKey(home||game.homeHere());if(typeof home!=='string')return 'unknown';
      const proofs=[];
      for(const candidate of raw){
        const id=forms.femaleHere(candidate,'h'+egg.uid);
        if(!nurseryInt(id)||id<1||!game.DEX?.[id])return 'unknown';
        if(typeof namespace.SPECIALS?.noShiny==='function'&&namespace.SPECIALS.noShiny(id)){proofs.push(false);continue;}
        const finalHome=game.homeKey(forms.regionOf(id)||home);if(typeof finalHome!=='string')return 'unknown';
        const early=game.isDup({id,shiny:true,reg:home},home),actual=game.isDup({id,shiny:true,reg:finalHome},finalHome);
        if(typeof early!=='boolean'||typeof actual!=='boolean'||early!==actual)return 'unknown';
        proofs.push(actual);
      }
      return proofs.every(v=>v===false)?'collect':proofs.every(v=>v===true)?'skip':'unknown';
    }catch{return 'unknown';}
  }
  const nurseryPointers=new Map();let roadSelect=null;
  root.document.addEventListener('pointerdown',e=>{if(e.isTrusted){roadSelect=null;if(Number.isSafeInteger(e.pointerId)&&!e.target?.closest?.('#pc-hud'))nurseryPointers.set(e.pointerId,e.pointerType);}},true);
  for(const event of ['pointermove','pointerup','pointercancel','lostpointercapture'])root.document.addEventListener(event,e=>{if(e.isTrusted&&(event!=='pointermove'||e.buttons===0&&['mouse','pen'].includes(e.pointerType)&&nurseryPointers.get(e.pointerId)===e.pointerType))nurseryPointers.delete(e.pointerId);},true);
  for(const event of ['keydown','wheel','focusout'])root.document.addEventListener(event,e=>{if(e.isTrusted)roadSelect=null;},true);root.document.addEventListener('change',e=>{if(e.isTrusted&&e.target?.tagName==='SELECT'&&e.target.closest?.('#pc-hud'))roadSelect={element:e.target,at:Date.now()};},true);
  root.addEventListener('blur',()=>{nurseryPointers.clear();composing=false;roadSelect=null;});
  function nurserySourceReady(requireClock=true,requireOnline=true){
    const doc=root.document,catchUp=namespace.CatchUp;
    return doc.prerendering!==true&&(!requireOnline||root.navigator?.onLine===true)&&namespace.TabLock?.lost===false&&(requireClock===false||namespace.Clock?.sure===true)&&
      namespace.Cloud?.checking===false&&namespace.Adventure?.simulating===false&&catchUp?.held===false&&catchUp?.busy===false&&
      catchUp?.pending===false&&catchUp?.launching===false;
  }
  // 原生普通野怪消耗 K；普通训练家/馆主不消耗 K。仅孵化可能在未满队时把新成员加入当前战斗。
  function nurserySettlementReason(c,collect=true,allowTower=true){
    const {adv,save}=c,b=adv.battle,game=namespace.Game;
    if(adv.pending||adv.event||adv.zone||adv.league||adv.reward)return '等待特殊玩法或奖励结算';
    if(adv.tower&&(!allowTower||!root.PCG_NURSERY_CYCLE?.independentTower(c,namespace.CONFIG?.PENSION)))return '等待塔内队伍或楼层结算';
    if(!b&&!adv.tower)return '';
    const node=Array.isArray(adv.nodes)&&nurseryInt(adv.node)?adv.nodes[adv.node]:null,ordinary=b&&node&&node.type===b.kind&&(b.kind==='wild'?nurseryInt(b.wk)&&b.wk+1===save.wildN:['trainer','gym'].includes(b.kind)&&b.wk==null&&typeof b.trainer==='string'&&!!b.trainer&&(b.kind!=='gym'||!!node.gym&&node.gym.leader===b.gym?.leader&&b.trainer===node.gym.leader));
    if(!adv.tower&&(!ordinary||namespace.STORY?.CHAPTERS?.[adv.chapter]?.league||
      [b,node].some(x=>['roam','roamer','megaRaid','boss','event','raid','special','phenom','way','static','zone','elite','league','leagueElite','chapterBoss','tower','reward','nocatch','spirit','chroma'].some(k=>x[k]))||
      !Array.isArray(b.enemies)||!b.enemies.length||b.enemies.length>6||!b.enemies.every(m=>{
        const dex=game.DEX?.[m?.id],knownOrdinary=dex&&[dex.legendary,dex.mythical].every(v=>v===false||v===undefined)&&(dex.legendary===false&&dex.mythical===false||dex.id===m.id&&Array.isArray(dex.types)&&dex.types.length>0&&game.isLegend?.(m.id)===false);
        return nurseryInt(m?.id)&&m.id>0&&m.shiny===false&&!m.veiled&&!m.mask&&!m.boss&&!m.elite&&!m.spirit&&!m.nocatch&&knownOrdinary&&!dex.unique&&!dex.mega;
      })))return '等待特殊、异色或未知战斗结算';
    if(!collect)return ''; // 电脑入驻、取回与催蛋不会走孵化后自动入队的原生路径。
    if(namespace.CONFIG?.TEAM_SIZE!==6||!Array.isArray(save.team)||(adv.tower?save.team.length>6:save.team.length!==6)||new Set(save.team).size!==save.team.length||
      !Array.isArray(save.mons)||!save.team.every(uid=>nurseryUid(uid)&&save.mons.some(m=>m?.uid===uid&&!m.lent)))return '队伍未满或无法核实，等待战斗结束后收蛋';
    return '';
  }
  function nurseryNativeCore(c){return nurserySourceReady()&&!nurserySettlementReason(c,false)&&nurseryPointers.size===0;}
  const nurseryRouteProof=c=>c?.adv.battle||c?.adv.tower?JSON.stringify([c.save.wildN,c.adv.chapter,c.adv.node,c.adv.battle,c.save.team,c.save.road,c.adv.tower,c.adv.tower&&c.save[c.adv.tower.kind??'tower']?.run]):null;
  const nurseryRouteIntact=(proof,c)=>!proof||proof===nurseryRouteProof(c);
  function nurseryIdleReason(c,action='strict'){
    const doc=root.document;
    if(!nurserySourceReady())return '等待原生在线、校时或存档接管';
    if(namespace.Game?.saveFailed===true)return '原生保存失败，等待游戏恢复保存';
    if(action==='collect'||action==='roster'){const reason=nurserySettlementReason(c,action==='collect');if(reason)return reason;}
    else if(blocked(c.adv))return '等待原生战斗或奖励结算';
    if(nurseryPointers.size||hasModal()||nurseryEggPending)return '等待指针、原生提示或蛋结果确认';
    // Native result/animation or a manual PC swap/drag may have an uncommitted operation not stored in adv.
    if(doc.hidden&&doc.querySelector('#modal-root.open:not([hidden]),dialog:modal')||
       doc.querySelector('.mon-sorting,.lk-fx,.hatch-fx,#pen-eggs .hatching,#screen-pension.active #pen-grid .pc-cell.picked'))return '等待原生操作或动画结束';
    if(doc.activeElement?.matches?.('input,textarea,select,[contenteditable="true"],[contenteditable=""]')&&doc.activeElement.closest?.('.screen.active'))return '等待原生输入结束';
    return (['adventure','team','pension','pokedex','map','shop','achievements','gems'].includes(namespace.App?.current)||namespace.App?.current==='tower'&&['collect','roster'].includes(action)&&root.PCG_NURSERY_CYCLE?.independentTower(c,namespace.CONFIG?.PENSION))?'':'等待离开交易或其他特殊页面';
  }
  // 本地只比较培育受影响的字段（同毫秒也可确认）；不将实际存档内容传到隔离世界。
  function nurserySavedReceipt(save){
    const mon=m=>[m.uid,m.id,m.level,m.xp,m.rank,!!m.shiny];
    const tuple=s=>{
      const p=s.pension;
      return [s.stats?.hatched,p.laid,p.bx,p.egg,p.eggGoal,p.tick,
        p.eggs.map(e=>[e.uid,e.id,e.k,e.laidAt,e.hatchAt,e.so,e.shiny,e.sg,e.sig,e.pa?.uid,e.sd,e.hl,e.two?[e.two.uid,e.two.k,e.two.bx,e.two.hl,e.two.sd,e.two.so,e.two.sg,e.two.sig,e.two.shiny]:null]),
        p.mons.map(e=>[mon(e.mon),e.candy,e.sup,e.at,e.hold]),s.mons.map(mon),
        ['berry-oran','berry-pecha','berry-sitrus','belue-berry'].map(k=>s.items?.[k]??0)];
    };
    return root.PCG_NATIVE_EXECUTION_COMPAT?.localReceipt(namespace,save,scope,tuple)===true;
  }
  function nurseryNativeIdle(c,action='strict'){return !nurseryIdleReason(c,action);}
  function nurseryGrantIdentity(request,c,now=Date.now()){
    return nurseryGrant?.profile&&nurseryGrant.profile===verified('nurseryExecute')&&request.grant===nurseryGrant.id&&request.scope===nurseryGrant.scope&&scope(c.save)===request.scope&&now<nurseryGrant.expires&&
      namespace.TabLock?.lost===false&&typeof namespace.TabLock?.mine==='function'&&namespace.TabLock.mine()===true;
  }
  function nurseryGrantValid(request,c,now=Date.now()){
    return nurseryNativeCore(c)&&nurseryGrantIdentity(request,c,now);
  }
  // Native mutations save synchronously. Refresh PC/pension only if they are the visible current screen; other pages retain selection and scroll.
  function nurseryRefresh(){
    const app=namespace.App,doc=root.document;
    if(root.PCG_PAGE_POLICY.strict())return true;if(doc.hidden||doc.hasFocus?.()!==true)return;
    // 原生视图可能正切换；渲染异常不能推翻库存回执，也不能成为重发动作的理由。
    try{if(['pension','team'].includes(app?.current))app.refresh?.();else app?.refreshHeader?.();return true;}catch{return false;}
  }
  function nurseryEggAction(request,c){
    const game=namespace.Game,{save}=c,doc=root.document,p=save.pension,now=Date.now();
    const reject=reason=>({available:true,called:false,reason}),retry=reason=>({available:true,called:false,retryable:true,reason});
    if(!nurseryInt(request.action)||request.action<=usedNurseryReturn||!nurseryInt(request.deadline)||request.deadline<now||request.deadline-now>500)return reject('请求已过期');
    usedNurseryReturn=request.action;
    if(!nurseryGrantIdentity(request,c,now)||!nurseryGrant.collectEggs&&!(request.kind==='collect'&&root.PCG_NATIVE_NURSERY_GUEST?.spikyCollect(targetContext(c),nurseryGrant.feed?.breeding?.spiky,request.uid))||!['resolve','collect'].includes(request.kind)||!nurseryUid(request.uid)||
      typeof game.time!=='function'||typeof game.pensionUnlocked!=='function')return reject('收蛋授权或原生入口已变化');
    if(!Array.isArray(p?.eggs)||!Array.isArray(p?.mons)||game.pensionUnlocked()!==true)return retry('等待蛋位或培育屋状态恢复');
    const idleReason=nurseryIdleReason(c,'collect');
    if(idleReason)return {...reject(idleReason),retryable:true}; // 已确认当前授权、未调用任何原生动作。
    const modern=nurseryGrant.profile==='nursery-collect-640-v1',layout=modern?root.PCG_NURSERY_ETA?.supportLayout(p,namespace.CONFIG.PENSION):null,time=game.time(),previous=(layout?.guests??p.mons).map(x=>x?.mon?.uid),oldEggs=p.eggs.map(e=>e?.uid),hatched=save.stats?.hatched,supports=layout?.supports.map(x=>x.mon.uid);
    if(!nurseryInt(hatched)||hatched!==request.hatched||
      !previous.every(nurseryUid)||new Set(previous).size!==previous.length||oldEggs.length>4||!oldEggs.every(nurseryUid)||new Set(oldEggs).size!==oldEggs.length||
      JSON.stringify(request.proof)!==JSON.stringify(previous)||JSON.stringify(request.eggUids)!==JSON.stringify(oldEggs)||modern&&(!layout||JSON.stringify(request.supportProof)!==JSON.stringify(supports)))return retry('蛋位或培养成员已变化');
    const egg=p.eggs.find(e=>e.uid===request.uid),twin=egg?.two?.uid??null;if(modern&&(twin!==request.twinUid||egg?.two&&(!nurseryUid(twin)||twin===egg.uid||oldEggs.includes(twin)||!nurseryInt(egg.two.k)||egg.two.k===egg.k)))return retry('双胞胎身份已变化');
    if(modern&&namespace.Cloud?.eggServer!==false&&!(egg?.so===0||egg?.so===1||typeof egg?.shiny==='boolean'))return retry('等待原生确认服务器蛋结果');if(!egg||!nurseryInt(egg.laidAt)||!nurseryInt(egg.hatchAt)||!nurseryInt(time)||time<egg.hatchAt||egg.hatchAt<egg.laidAt)return retry('目标蛋未就绪'); const disposition=nurseryEggDisposition(egg,c,time);
    if(disposition!==(request.kind==='resolve'?'resolve':'collect'))return retry('实际处理条件已变化');
    if(request.kind==='resolve'){
      if(['nursery-local-v1','nursery-collect-640-v1'].includes(nurseryGrant.profile))return reject('等待原生确认服务器蛋结果');
      if(typeof game.openEgg!=='function')return reject('原生就绪蛋确认入口不可用');
      const key=JSON.stringify([request.scope,request.uid]),token={key,scope:request.scope,uid:request.uid,k:egg.k,id:egg.id,laidAt:egg.laidAt,hatchAt:egg.hatchAt,hatched,previous,oldEggs,grant:request.grant};
      nurseryEggPending=token;nurseryResolveState.set(key,'pending');nurseryResolveWait.delete(key);
      try{
        Promise.resolve(game.openEgg(request.uid)).then(reply=>{
          if(nurseryEggPending!==token)return;
          const after=context();syncCompatScope(after);const q=after?.save?.pension,same=after&&scope(after.save)===token.scope&&after.save.stats?.hatched===token.hatched&&
            nurseryGrant?.id===token.grant&&namespace.TabLock?.lost===false&&Array.isArray(q?.mons)&&Array.isArray(q?.eggs)&&
            JSON.stringify(q.mons.map(x=>x?.mon?.uid))===JSON.stringify(token.previous)&&JSON.stringify(q.eggs.map(e=>e?.uid))===JSON.stringify(token.oldEggs);
          const found=same&&q.eggs.find(e=>e.uid===token.uid&&e.k===token.k&&e.id===token.id&&e.laidAt===token.laidAt&&e.hatchAt===token.hatchAt);
          if(reply?.ok===true&&found&&nurseryInt(game.time())&&game.time()>=found.hatchAt){
            // 原生 local 回应只记当前页面中的确认集合，不发生存档写入；不能要求它保存本次未变更的存档。
            const local=!(found.so===0||found.so===1)&&typeof found.shiny!=='boolean';
            if(!local&&!nurserySavedReceipt(after.save)){nurseryGrant=null;nurseryResolveState.set(key,'failed');return;}
            if(local)nurseryResolvedLocal.set(key,token.k);
            nurseryResolveState.set(key,'resolved');
          }else if(found&&reply?.ok===false&&['net','off'].includes(reply.wait)&&!('so' in found)&&!('shiny' in found)){
            const at=Date.now();nurseryResolveState.set(key,'retry');nurseryResolveWait.set(key,{k:token.k,id:token.id,laidAt:token.laidAt,hatchAt:token.hatchAt,at,until:at+15000});
          }else nurseryResolveState.set(key,'failed');
        }).catch(()=>{if(nurseryEggPending===token)nurseryResolveState.set(key,'failed');}).finally(()=>{if(nurseryEggPending===token)nurseryEggPending=null;});
        return {available:true,called:true,ok:true,uid:request.uid};
      }catch{nurseryResolveState.set(key,'failed');nurseryEggPending=null;return {available:true,called:true,ok:false};}
    }
    if(typeof game.hatchEgg!=='function')return reject('原生孵化入口不可用');
    // 与原按钮相同的原生孵化业务函数；在同步重核对之后调用一次，跳过纯展示动画而非奖励/保存。
    try{
      const route=nurseryRouteProof(c),oldMonUids=c.save.mons.map(m=>m.uid);
      const result=game.hatchEgg(request.uid),after=context(),remaining=after?.save?.pension?.eggs?.map(e=>e.uid);
      const intact=nurseryRouteIntact(route,after)||root.PCG_NURSERY_CYCLE?.hatchTowerRosterIntact(route,nurseryRouteProof(after),after,result,oldMonUids);
      const exact=!!result&&!result.error&&after&&intact&&root.PCG_NURSERY_CYCLE?.hatchReceipt(oldMonUids,after.save,egg,result)&&scope(after.save)===request.scope&&after.save.stats?.hatched===hatched+1&&
        Array.isArray(remaining)&&remaining.length<=4&&remaining.every(nurseryUid)&&new Set(remaining).size===remaining.length&&!remaining.includes(request.uid)&&
        oldEggs.filter(u=>u!==request.uid).every(u=>remaining.includes(u))&&(!modern||JSON.stringify(after.save.pension.mons.filter(x=>x.sup).map(x=>x.mon.uid))===JSON.stringify(supports)&&JSON.stringify(after.save.pension.mons.filter(x=>!x.sup).map(x=>x.mon.uid))===JSON.stringify(previous)&&(twin?result.twin===twin&&remaining[oldEggs.indexOf(request.uid)]===twin&&after.save.pension.eggs.find(e=>e.uid===twin)?.k===egg.two.k:result.twin==null));
      if(!exact||!nurserySavedReceipt(after.save)){nurseryGrant=null;return {available:true,called:true,ok:false};}
      const key=JSON.stringify([request.scope,request.uid]);nurseryResolvedLocal.delete(key);nurseryResolveState.delete(key);nurseryResolveWait.delete(key);
      const viewRefreshPending=nurseryRefresh()===false;
      // 只识别本次操作后新出现、原生固定结果结构与单一 Super ! 按钮的无交易信息卡。
      const expected=result.mon?.uid===request.uid&&!result.duplicate,card=expected&&doc.querySelector('#modal-root.open .modal.dexcard-modal');
      const button=card&&nurseryResultButton(card);
      nurseryResultModal=button?{card,button,scope:request.scope,uid:request.uid,user:nurseryUser,expires:Date.now()+10000}:null;
      return {available:true,called:true,ok:true,uid:request.uid,...(viewRefreshPending?{viewRefreshPending:true}:{})};
    }catch{nurseryGrant=null;return {available:true,called:true,ok:false};}
  }
  function nurseryResultButton(card){
    const text=namespace.I18n?.t?.('Super !');
    if(!text||!card?.isConnected||!card.querySelector('.dexcard.v2')||card.querySelector('form,input,textarea,select,.dc-x,.lk-ask'))return null;
    const all=[...card.querySelectorAll('button')],button=card.querySelector('.modal-actions.solo > button.btn.gold');
    return all.length===1&&all[0]===button&&button&&!button.disabled&&button.textContent.trim()===text&&nurseryVisible(button,true)?button:null;
  }
  function nurseryFeed(request,c){
    const F=root.PCG_NURSERY_FEED,game=namespace.Game,now=Date.now(),modern=namespace.CONFIG?.PENSION?.SUPPORT===2;
    const reject=reason=>({available:true,called:false,reason}),retry=reason=>({available:true,called:false,retryable:true,reason});
    const uncertain=()=>{nurseryGrant=null;return {available:true,called:true,ok:false,uid:request.uid};};
    if(!nurseryInt(request.action)||request.action<=usedNurseryReturn||!nurseryInt(request.deadline)||request.deadline<now||request.deadline-now>500)return reject('请求已过期');
    usedNurseryReturn=request.action;
    if(!F||!nurseryGrantIdentity(request,c,now)||(nurseryGrant.profile==='nursery-collect-640-v1'&&(!modern||!verified('nurseryGuest')))||!F.active(nurseryGrant.feed)||
      (request.berry===F.BELUE?typeof game.feedDittoBerry!=='function':typeof game.usePensionBerry!=='function'||typeof game.save!=='function')||typeof game.pensionUnlocked!=='function'||game.pensionUnlocked()!==true)
      return reject('催蛋授权或原生状态已变化');
    if(!nurseryNativeIdle(c,'roster'))return retry('原生状态已变化');
    const cfg={enabled:true,scope:request.scope,mode:nurseryGrant.mode,queue:nurseryGrant.queue,parents:nurseryGrant.parents,feed:nurseryGrant.feed,collectEggs:nurseryGrant.collectEggs};
    const uids=[...new Set([...cfg.queue,...cfg.parents].map(x=>x.uid))];
    const before=nurseryCycle({uids,feed:true,collectEggs:cfg.collectEggs,progress:request.intent?.breedingProgress},c).nursery,roster=!modern&&before?.snapshotComplete?nurseryRoster(cfg,before):null,plan=modern?root.PCG_NURSERY_CYCLE.plan(cfg,{...before,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true},Date.now()):F.plan(cfg,before,Date.now(),roster?.target??[],roster?.decision);
    if(nurseryGrant.feed?.breeding&&request.intent?.eggIndex!=null&&before?.breeding?.eggIndex!==request.intent.eggIndex)return retry('当前蛋序已变化');
    if(!F.sameAction(plan,request.intent)||request.intent.berry!==request.berry||request.intent.uid!==request.uid)return retry('催蛋计划、库存或亲代已变化');
    if(!modern&&(roster?.mode!=='breed'||!roster.target.length||!roster.target.every(m=>before.residents.some(r=>r.uid===m.uid))||before.residents.some(m=>!m.ditto&&m.breedingEligible!==false&&!roster.target.some(t=>t.uid===m.uid))))return retry('繁育名单尚未就位或有非目标产蛋成员');
    // 同一同步任务内，仅调用与原生单击相同的业务函数；不替游戏改库存、计时或蛋。
    try{
      const route=nurseryRouteProof(c),shiny=plan.berry===F.BELUE,result=shiny?game.feedDittoBerry():game.usePensionBerry(plan.berry);
      if(!result)return uncertain();
      if(!shiny)game.save(); // feedDittoBerry saves inside the native action.
      const afterContext=context();
      if(!afterContext||!nurseryRouteIntact(route,afterContext)||scope(afterContext.save)!==plan.scope)return uncertain();
      const after=nurseryCycle({uids,feed:true},afterContext).nursery,checked=F.verifyNative(plan,before,after,result,Date.now());
      if(checked.kind!=='verified'||!nurserySavedReceipt(afterContext.save))return uncertain();
      // 在原生培育屋显示中时重绘结果；后台不抢界面，结果以同账号原生读数为准。
      try{nurseryRefresh();}catch{/* 业务已核实，不重试 */}
      return {available:true,called:true,ok:true,uid:request.uid,berry:plan.berry};
    }catch{return uncertain();}
  }
  function nurseryDismiss(request,c){
    const m=nurseryResultModal;
    if(!m||root.document.hidden||root.document.hasFocus?.()!==true||!nurseryGrantValid(request,c)||m.scope!==request.scope||m.uid!==request.uid||m.user!==nurseryUser||Date.now()>m.expires)return {available:true,ok:false};
    const cards=[...root.document.querySelectorAll('#modal-root.open .modal')];
    if(cards.length!==1||cards[0]!==m.card||nurseryResultButton(m.card)!==m.button)return {available:true,ok:false};
    nurseryResultModal=null;m.button.click();return {available:true,ok:true};
  }
  // 只读实际拥有的个体。地下通道原生将自己的精灵移出 PC，存为 slot.mons 中完整个体；
  // Game.ownedMons 也将非借用的地下通道个体计为拥有，但不能直接调用该函数（可能初始化培育屋）。
  const nurseryUnderValid=save=>save.under?.slots==null||Array.isArray(save.under.slots)&&
    save.under.slots.every(slot=>slot?.mons==null||Array.isArray(slot.mons));
  function nurseryUnderground(save){
    const rows=[];
    for(const slot of Array.isArray(save.under?.slots)?save.under.slots:[])for(const m of Array.isArray(slot?.mons)?slot.mons:[])rows.push(m);
    return rows;
  }
  function nurseryTradeAway(save){
    const away=new Set();
    for(const x of [save.tradeOut,save.tradeIn,...(Array.isArray(save.worldOuts)?save.worldOuts:[]),...(Array.isArray(save.mktOut)?save.mktOut:[])])if(nurseryUid(x?.mon?.uid))away.add(x.mon.uid);
    return away;
  }
  // 执行时所有地下通道引用都须阻挡，包括残留的仅 UID 旧记录、借用对象及未知资格。
  function nurseryAway(save){
    const away=nurseryTradeAway(save);
    for(const m of nurseryUnderground(save)){const uid=m?.uid||m;if(nurseryUid(uid))away.add(uid);}
    return away;
  }
  function nurseryBreeding(m,c){
    // canLay reads the existing pension via native eggMaker; don't initialize a missing pension to inspect eligibility.
    const game=namespace.Game;
    try{if(m.id!==game.DITTO&&Array.isArray(c.save.pension?.mons)&&typeof game.canLay==='function'){const native=game.canLay(m);if(typeof native==='boolean')return native;}}catch{/* 未知资格不加入繁育名单 */}
    return null;
  }
  // Native egg species and duplicate rules are authoritative: branch-specific empty evolution
  // places, owned shiny individuals, trading copies and regional wallets, not registered dex.
  function nurseryFamily(m,c,eligible){
    const game=namespace.Game,forms=namespace.FORMS,p=namespace.CONFIG?.PENSION;
    if(eligible!==true||!p?.LAYS||!Array.isArray(forms?.LIST)||typeof forms.eggOf!=='function'||typeof forms.hatchForm!=='function'||
      typeof forms.regionOf!=='function'||typeof game.famHead!=='function'||typeof game.regOf!=='function'||typeof game.homeKey!=='function'||typeof game.isDup!=='function')return 'unknown';
    try{
      const egg=p.LAYS[m.id]??forms.eggOf(m.id)??game.famHead(m.id),spiky=p.SPIKY_PICHU,raw=new Set([egg]);
      if(spiky?.egg===egg&&Array.isArray(spiky.parents)&&spiky.parents.includes(m.id)&&spiky.rate>0)raw.add(spiky.form);
      for(const id of [...raw]){
        for(const f of forms.LIST)if(f?.base===id&&Array.isArray(f.weather)&&f.weather.length)raw.add(f.id);
        if(!raw.has(forms.hatchForm(id)))return 'unknown';
      }
      for(const id of [...raw])for(const f of forms.LIST)if(f?.base===id&&f.female)raw.add(f.id);
      const home=game.homeKey(game.regOf(m));if(typeof home!=='string'||!home)return 'unknown';
      const memo=c.nurseryFamilyMemo??=new Map(),key=JSON.stringify([home,[...raw].sort((a,b)=>a-b)]);
      if(memo.has(key))return memo.get(key);
      const results=[];
      for(const id of raw){
        if(!nurseryInt(id)||!id||!game.DEX?.[id])return 'unknown';
        if(namespace.SPECIALS?.noShiny?.(id)===true) return 'unknown';
        const region=game.homeKey(forms.regionOf(id)||home);
        if(typeof region!=='string'||!region)return 'unknown';
        const early=game.isDup({id,shiny:true,reg:home},home),final=game.isDup({id,shiny:true,reg:region},region);
        if(typeof early!=='boolean'||typeof final!=='boolean'||early!==final)return 'unknown';
        results.push(early);
      }
      const state=results.every(Boolean)?'full':'missing';memo.set(key,state);return state;
    }catch{return 'unknown';}
  }
  function nurseryGroup(m,c){
    if(!m||!nurseryUid(m.uid)||/^(?:t|c|f):/.test(m.uid)||m.lent||!nurseryInt(m.level)||!m.level||!nurseryInt(m.id)||!m.id||
      typeof namespace.FORMS?.single!=='function'||!nurseryInt(namespace.Game.DITTO))return;
    const memo=c.nurseryGroups??=new Map();if(memo.has(m.id))return memo.get(m.id);
    let group;try{group=namespace.FORMS.single(m.id);}catch{return;}
    if(group!==null&&(!nurseryInt(group)||group<1))return;memo.set(m.id,group);return group;
  }
  function nurseryMon(m,c,checkBreeding=true,group=nurseryGroup(m,c)){
    const game=namespace.Game;if(group===undefined)return null;
    const breedingEligible=checkBreeding?nurseryBreeding(m,c):null;
    return {uid:m.uid,id:m.id,level:m.level,shiny:m.shiny===true,ditto:m.id===game.DITTO,singleGroup:group===null?null:String(group),groupKnown:true,
      breedingEligible,familyState:checkBreeding?nurseryFamily(m,c,breedingEligible):'unknown'};
  }
  // 蛋亲价值仅为游戏内置市场权重：用原生产蛋的常规蛋种映射，绝不读取现有蛋、预测异色/天气/性别形态或访问交易接口。
  // 特殊产蛋概率及孵化形态可能变化；返回 eggReference 提醒消费者只展示常规蛋种参考，不承诺实际后代。
  function nurseryMarketValue(mon,c,breedingEligible){
    const unavailable={eggSpecies:null,eggRarity:null,marketValue:null,eggReference:null};
    const game=namespace.Game,forms=namespace.FORMS,config=namespace.CONFIG,p=config?.PENSION,world=namespace.WorldTrade;
    if(breedingEligible!==true||!mon||mon.id===game.DITTO||!game.DEX?.[mon.id]||
      config?.WORLD_TRADE?.ON!==true||!p?.LAYS||typeof p.LAYS!=='object'||Array.isArray(p.LAYS)||
      typeof forms?.eggOf!=='function'||typeof game.famHead!=='function'||typeof game.tierIndex!=='function'||
      typeof game.reached!=='function'||typeof game.questTrade!=='function'||typeof game.shinyTradeOk!=='function'||
      typeof world?.score!=='function')return unavailable;
    try{
      const id=p.LAYS[mon.id]??forms.eggOf(mon.id)??game.famHead(mon.id),dex=game.DEX[id];
      if(!nurseryInt(id)||id<1||!dex||dex.unique||dex.legendary||dex.mythical||dex.mega||game.reached(id)!==true)return unavailable;
      const rarity=nurseryRarity(id,c),tier=game.tierIndex(id);
      if(!Number.isInteger(tier)||tier<0||tier>2||rarity!==['common','uncommon','rare'][tier]||
        game.questTrade(id,true)!==true||game.shinyTradeOk(id)!==true)return unavailable;
      const value=world.score(id);
      return typeof value==='number'&&Number.isFinite(value)&&value>0?{eggSpecies:id,eggRarity:rarity,marketValue:value,eggReference:'usual-species'}:unavailable;
    }catch{return unavailable;}
  }
  const targetContext=c=>c.nurseryPredictionContext??=({game:namespace.Game,config:namespace.CONFIG,forms:namespace.FORMS,specials:namespace.SPECIALS,cloud:namespace.Cloud,save:c.save,scope:scope(c.save),expectedBuild:verified('nurseryExecute')&&verified('egg'),nativeLocalExecution:verified('nurseryExecute')==='nursery-local-v1',readFamily:root.PCG_NATIVE_PREDICTION_CONTRACT?.family(namespace,c.save)===true,readPrediction:!!verified('eggRead'),modernVerified:verified('nurseryGuest')==='nursery-guest-640-v1'&&!!verified('eggOutcome'),readEggOutcome:!verified('eggRead')&&!!verified('eggOutcome'),compatReason:compatReason('eggRead')||compatReason('egg'),clockSure:namespace.Clock?.sure===true});
  function targetFamily(mon,c){
    const P=root.PCG_NURSERY_TARGET_PREDICTION;if(!P)return {};try{const memo=c.nurseryTargetFamilies??=new Map(),key=JSON.stringify([mon.id,namespace.Game.regOf?.(mon)]);if(!memo.has(key))memo.set(key,P.family(targetContext(c),mon,undefined,c.nurseryReadPool??=P.familyPoolReader?.(namespace.Game)));const f=memo.get(key);
    return {...(nurseryInt(f.eggId)&&f.eggId>0?{eggSpecies:f.eggId}:{}),familyRemaining:f.known?f.remaining:null,eggFamily:f.known?f.familyKey:null};}catch{return {familyRemaining:null,eggFamily:null};}
  }
  function targetPreview(request,c){
    const P=root.PCG_NURSERY_TARGET_PREDICTION,T=root.PCG_NURSERY_TARGETS,g=nurseryGrant?.scope===scope(c.save)?nurseryGrant:null,b=g?.feed?.breeding;
    const preview=request.preview===true||namespace.CONFIG?.PENSION?.SUPPORT===2&&g?.mode!=='train'&&g?.parents?.length||g?.mode!=='train'&&(b?.trainingParents===true||b?.targets?.length||g?.feed?.shinyPolicy==='smart');if(!P||!preview&&!(Array.isArray(request.watchUids)&&request.watchUids.length))return {};
    const projection=P.project({...targetContext(c),parentUids:preview?request.uids:[],watchUids:request.watchUids||[],spikyUid:b?.spiky?.enabled===true?b.spiky.uid:request.preview===true&&nurseryUid(request.spikyUid)&&request.uids?.includes(request.spikyUid)?request.spikyUid:null});
    return {breeding:{...projection,...(preview&&g?.mode==='auto'&&b?.targets?.length?{bridges:P.bridges?.(targetContext(c),{...projection,opportunities:projection.opportunities.filter(o=>b.targets.some(t=>t.parents.includes(o.uid)&&t.id===o.eggId))})||[]}:{}),...(b&&T?.validProgress(request.progress,b)?{progress:request.progress}:{})}};
  }
  // 条件预测仅按蛋序与亲代计算，不以校时判定就绪；执行、云核实、页锁和结算保护保持原样。
  function nurseryFuture(request,c){const P=root.PCG_NURSERY_TARGET_PREDICTION;return {available:true,forecast:{scope:scope(c.save),...((nurserySourceReady(false)?P?.future?.({...targetContext(c),parentUids:request.uids},request.horizon):null)??{known:false,reason:'未来蛋预测暂不可用',rows:[]})}};}
  function nurseryRarity(id,c){
    try{const key=namespace.Game.tierOf?.(id)?.key;return ['common','uncommon','rare','legendary','unique','mega'].includes(key)?key:null;}catch{return null;}
  }
  // 查询本账号 PC/队伍/培育屋及地下通道的真实个体；地下通道仅为待返回名单候选，不授予外出取回权限。
  function nurseryInventory(request,c){
    const {save}=c,game=namespace.Game,p=save.pension,account=scope(save),modern=namespace.CONFIG?.PENSION?.SUPPORT===2,layout=modern&&p?root.PCG_NURSERY_ETA?.supportLayout(p,namespace.CONFIG.PENSION):null;
    const offset=request.offset??0,limit=request.limit??100,ids=request.ids??[],uids=request.uids??[];
    const unlocked=typeof game.pensionUnlocked==='function'?game.pensionUnlocked():null;
    const base={scope:account,complete:false,unlocked:typeof unlocked==='boolean'?unlocked:null,rows:[],total:0,offset:0,nextOffset:null};
    const fail=()=>({available:true,inventory:base});
    if(namespace.TabLock?.lost!==false||!Array.isArray(save.mons)||!Array.isArray(save.team)||!nurseryUnderValid(save)||p!=null&&(!Array.isArray(p.mons)||(modern?!layout:p.mons.length>4))||
      typeof namespace.FORMS?.single!=='function'||!nurseryInt(game.DITTO)||!nurseryInt(offset)||!nurseryInt(limit)||limit<1||limit>100||
      !Array.isArray(ids)||ids.length>2048||ids.some(id=>!nurseryInt(id)||id<1)||!Array.isArray(uids)||uids.length>128||uids.some(u=>!nurseryUid(u)))return fail();
    const team=new Set(save.team),trade=nurseryTradeAway(save),raw=[...save.mons.map(m=>({m,location:team.has(m?.uid)?'team':'pc'})),
      ...(p?.mons||[]).map(x=>({m:x?.mon,location:'nursery',support:modern&&!!x.sup})),...nurseryUnderground(save).map(m=>({m,location:'underground'}))],counts=new Map();
    // 借用、旧版仅 UID 引用及重复身份都参与冲突检测，但只投影完整、非借用、独立的拥有个体。
    for(const {m} of raw){const uid=m?.uid||m;if(nurseryUid(uid))counts.set(uid,(counts.get(uid)||0)+1);}
    const species=new Set(ids),selected=new Set(uids),filtered=species.size||selected.size;
    const rows=[];for(const {m,location,support} of raw){
      if(counts.get(m?.uid)!==1||trade.has(m.uid)||['nursery','underground'].includes(location)&&team.has(m.uid)||filtered&&!species.has(m.id)&&!selected.has(m.uid))continue;
      if(location==='underground'&&!game.DEX?.[m.id])continue;
      const group=nurseryGroup(m,c);if(group!==undefined)rows.push({m,location,group,support});
    }
    rows.sort(({m:a},{m:b})=>a.id-b.id||Number(b.shiny===true)-Number(a.shiny===true)||a.uid.localeCompare(b.uid));
    const total=rows.length,nextOffset=offset+limit<total?offset+limit:null;return {available:true,inventory:{...base,complete:true,rows:rows.slice(offset,offset+limit).map(({m:mon,location,group,support})=>{
      const row=nurseryMon(mon,c,false,group),breedingEligible=modern?null:nurseryBreeding(mon,c);let rank=null;try{const value=game.rankOf?.(mon),max=namespace.CONFIG?.UNDERGROUND?.RANK_MAX;if(nurseryInt(value)&&nurseryInt(max)&&value<=max)rank=value;}catch{/* rank unknown; keep other filters available */}
      return {...row,location,...(support?{support:true}:{}),eligible:!support&&(location==='pc'||location==='nursery'),autoDittoEligible:row.ditto&&(!modern?(location==='nursery'||location==='pc'&&!nurseryRoadProtected(mon.uid,c)):!!verified('nurseryGuest')&&(support||location==='pc'&&!nurseryRoadProtected(mon.uid,c)&&root.PCG_NATIVE_NURSERY_GUEST?.supportCandidate(namespace,mon))),rank,rarity:nurseryRarity(row.id,c),breedingEligible,familyState:nurseryFamily(mon,c,breedingEligible),...nurseryMarketValue(mon,c,breedingEligible),...(breedingEligible===true?targetFamily(mon,c):{})};
    }),total,offset,nextOffset}};
  }
  // 只投影当前原生产蛋进度、实际授权亲代及加速果库存，不读取任何蛋种或随机值。
  function nurseryFeedSnapshot(c,residents,time){
    const F=root.PCG_NURSERY_FEED,game=namespace.Game,p=c.save.pension,cfg=namespace.CONFIG?.PENSION,stock={},modern=cfg?.SUPPORT===2,layout=modern?root.PCG_NURSERY_ETA?.supportLayout(p,cfg):null;
    if(!F||modern&&(!layout||!verified('nurseryGuest'))||typeof game.itemCount!=='function'||cfg?.EGG_MIN!==240||cfg?.OFFLINE_MS!==28800000||
      F.keys.some(k=>cfg.BERRIES?.[k]?.minutes*60000!==F.durations[k]))return {known:false,stock};
    for(const key of F.keys){const n=game.itemCount(key);if(!nurseryInt(n)||n!==(c.save.items?.[key]??0))return {known:false,stock:{}};stock[key]=n;}
    const unknown={known:false,stock};
    if(!Array.isArray(p?.mons)||!Array.isArray(p.eggs)||!nurseryInt(time)||namespace.Clock?.sure!==true||
      typeof game.pensionDitto!=='function'||typeof game.pensionLayers!=='function'||typeof game.pensionEggGoal!=='function')return unknown;
    try{
      const ditto=game.pensionDitto(),layers=game.pensionLayers(),goalMs=game.pensionEggGoal(),progressMs=p.egg??0,tickMs=p.tick;
      if(!ditto||!Array.isArray(layers)||!layers.length||layers.length>(modern?4:3)||goalMs!==14400000||
        p.eggGoal!=null&&p.eggGoal!==goalMs||!nurseryInt(tickMs)||tickMs>time||
        !Array.isArray(residents)||(modern?layout.layer?.mon!==ditto&&!layout.supports.some(x=>x.mon===ditto):residents.find(m=>m.uid===ditto.uid)?.ditto!==true)||
        !layers.every(r=>r?.mon&&(modern?layout.guests.includes(r):residents.find(m=>m.uid===r.mon.uid)?.breedingEligible===true))||
        p.wait!=null&&!Array.isArray(p.wait))return unknown;
      const value={known:true,dittoUid:ditto.uid,parentUids:layers.map(r=>r.mon.uid),...(modern?{modern:true,supportUids:layout.supports.map(x=>x.mon.uid)}:{}),progressMs,goalMs,tickMs,gameTime:time,stock,pendingGifts:p.wait?.length??0};
      if(cfg.SHINY_BERRY===F.BELUE&&cfg.SHINY_BERRY_MAX===4&&cfg.SHINY_BERRY_MULT===2&&typeof game.myrteWaiting==='function'&&typeof game.feedDittoBerry==='function'){const n=game.itemCount(F.BELUE),w=game.myrteWaiting();
        if(n===(c.save.items?.[F.BELUE]??0)&&w===(p.bx??0)&&F.validBelue({stock:n,waiting:w}))value.belue={stock:n,waiting:w};}
      return F.validProof(value)?value:unknown;
    }catch{return unknown;}
  }
  // 执行快照仅投影明确列入队列或当前网格的个体；未选中的 PC 成员不能参与动作。
  function nurseryRoadProtected(uid,c){
    const {save,adv}=c,road=save.road;
    if(road==null)return false; // Team members already excluded.
    if(!Array.isArray(road)||!road.every(nurseryUid))return true;
    if(!road.includes(uid)||root.PCG_NURSERY_CYCLE?.independentTower(c,namespace.CONFIG?.PENSION))return false;
    if(adv.battle)return true;
    // Native roadLast() invokes activeTeam() which normalizes save.road. Never use it in a read-only snapshot.
    return !road.some(u=>u!==uid&&save.mons.some(m=>m?.uid===u&&!m.lent&&Number.isFinite(m.hp)&&m.hp>0));
  }
  function nurseryCycle(request,c) {
    const {save,adv} = c, game = namespace.Game, doc = root.document, p = save.pension, modern=namespace.CONFIG?.PENSION?.SUPPORT===2,layout=modern?root.PCG_NURSERY_ETA?.supportLayout(p,namespace.CONFIG.PENSION):null,guestReady=modern&&verified('nurseryGuest')==='nursery-guest-640-v1';
    const now = Date.now(), screen = doc.querySelector('#screen-pension.active');
    const eggActionReason=nurseryIdleReason(c,'collect'),nativeActionReason=nurseryIdleReason(c,'roster');
    const base = { scope:scope(save),executionReady:modern?verified('nurseryExecute')==='nursery-collect-640-v1':!!verified('nurseryExecute'), observedAt:now, foreground:doc.hidden === false && doc.hasFocus?.() === true,
      online:root.navigator?.onLine === true, activeTab:namespace.TabLock?.lost === false, nurseryScreen:!!screen,
      clockSure:namespace.Clock?.sure === true, settlementIdle:!nurserySettlementReason(c,false), modalIdle:!hasModal(),sourceReady:nurserySourceReady(),nativeActionIdle:!nativeActionReason,nativeActionReason:nativeActionReason||null,
      eggSettlementIdle:!nurserySettlementReason(c),eggActionIdle:!eggActionReason,eggActionReason:eggActionReason||null,snapshotComplete:false };
    const fail = () => ({ available:true, nursery:request.feed===true?{...base,feed:base.sourceReady&&base.activeTab?nurseryFeedSnapshot(c,[],null):{known:false,stock:{}}}:base });
    if (!base.sourceReady || !base.activeTab || !base.online || !Array.isArray(p?.mons) || !Array.isArray(p?.eggs) || modern&&!layout ||
        !Array.isArray(save.mons) || !Array.isArray(save.team) || !nurseryUnderValid(save) || typeof namespace.FORMS?.single !== 'function' ||
        !nurseryInt(game.DITTO) || !Array.isArray(request.uids) || request.uids.length > 128 || request.uids.some(x => !nurseryUid(x))) return fail();
    const unique = xs => new Set(xs).size === xs.length;
    const selected = new Set(request.uids),away=nurseryAway(save),team=new Set(save.team);
    const residents=(layout?.guests??p.mons).map(x=>away.has(x?.mon?.uid)||team.has(x?.mon?.uid)?null:nurseryMon(x?.mon,c,!modern));
    // 只允许已明确授权候选，原生接口无视 PC 网格筛选和虚拟滚动。队伍个体先手动撤离。
    if(adv.battle&&!root.PCG_NURSERY_CYCLE?.independentTower(c,namespace.CONFIG?.PENSION)){if(save.road!=null&&(!Array.isArray(save.road)||!save.road.every(nurseryUid)))return fail();for(const u of save.road||[])team.add(u);}
    const candidates=save.mons.filter(m=>selected.has(m?.uid)&&!away.has(m.uid)&&!team.has(m.uid)&&!m.lent).map(m=>{
      const x=nurseryMon(m,c,!modern);
      return x&&{...x,eligible:true,...(modern?{layerOnly:typeof game.penLay==='function'&&m.id===game.DITTO&&!m.shiny,canSupport:guestReady&&root.PCG_NATIVE_NURSERY_GUEST?.supportCandidate(namespace,m)===true&&!nurseryRoadProtected(x.uid,c),canReplaceSupport:guestReady&&!nurseryRoadProtected(x.uid,c)?layout.supports.find(old=>root.PCG_NATIVE_NURSERY_GUEST?.supportReplacement(namespace,m,old))?.mon.uid??null:null}:{}),canAdd:(!modern||guestReady&&!x.ditto)&&typeof game.toPension==='function'&&typeof game.getMon==='function'&&game.getMon(x.uid)===m&&!nurseryRoadProtected(x.uid,c)};
    }).filter(Boolean);
    const cfg=namespace.CONFIG?.PENSION, max=cfg?.SLOTS, open=p.open?.slots??1;
    const cap=layout?.slots??(max===4&&nurseryInt(open)&&open>0?Math.min(max,Math.max(open,residents.length,1)):null);
    const time=typeof game.time==='function'?game.time():null, eggs=p.eggs.map(e=>{
      if(!e||!nurseryUid(e.uid)||!nurseryInt(e.laidAt)||!nurseryInt(e.hatchAt)||e.hatchAt<e.laidAt||!nurseryInt(time)||time<e.laidAt)return null;
      const ready=time>=e.hatchAt,row={uid:e.uid,ready};
      if(modern){row.twinUid=e.two==null?null:nurseryUid(e.two.uid)&&e.two.uid!==e.uid&&nurseryInt(e.two.k)&&e.two.k!==e.k&&!e.two.two?e.two.uid:null;}if(ready&&request.collectEggs===true&&base.clockSure&&(!modern||base.executionReady&&(!e.two||row.twinUid))){row.disposition=nurseryEggDisposition(e,c,time);if(modern&&row.disposition==='resolve')row.disposition='unknown';const key=JSON.stringify([base.scope,e.uid]),w=nurseryResolveWait.get(key);
        if(e.so===0||e.so===1||typeof e.shiny==='boolean'||nurseryResolvedLocal.get(key)===e.k&&Number.isSafeInteger(e.k))row.resolution='confirmed';
        else if(w&&w.k===e.k&&w.id===e.id&&w.laidAt===e.laidAt&&w.hatchAt===e.hatchAt&&nurseryResolveState.get(key)==='retry'){row.resolution='unperformed';row.resolutionAt=w.at;}}
      return row;
    });
    const eggsOpen=p.open?.eggs??1,eggCap=layout?.incubator??(cfg?.INCUBATOR===4&&nurseryInt(eggsOpen)&&eggsOpen>0?Math.min(4,Math.max(eggsOpen,eggs.length,1)):null);
    if (residents.some(x=>!x)||candidates.some(x=>!x)||eggs.some(x=>!x)||!unique([...residents,...candidates].map(x=>x.uid))||!unique(eggs.map(x=>x.uid))||!cap||residents.length>cap||candidates.length>128||eggs.length>4) return fail();
    // 原生取回入口会先执行 pensionTick。若下一次结算可能改变等级或填满蛋槽，
    // 先等游戏自己的周期结算，不主动触发计时器或按旧名单清除培养进度。
    const tick=p.tick??time,elapsed=nurseryInt(tick)&&nurseryInt(time)?Math.max(0,time-(tick||time)):null;
    const candyPeriod=cfg?.CANDY_MIN===5?300000:null,eggPeriod=cfg?.EGG_MIN===240?14400000:null;
    const offlineLimit=nurseryInt(cfg?.OFFLINE_MS)?cfg.OFFLINE_MS:28800000;
    const candyCross=elapsed===null||candyPeriod===null||(layout?.guests??p.mons).some(row=>row.mon.id!==game.DITTO&&
      (!Number.isFinite(row.candy)||row.candy<0||row.candy+Math.min(elapsed,offlineLimit)>=candyPeriod));
    let eggProgress=p.egg??0;
    if(Number.isFinite(eggProgress)&&Number.isFinite(p.eggGoal)&&p.eggGoal>0&&eggPeriod!==null&&p.eggGoal!==eggPeriod)eggProgress=Math.min(eggProgress*eggPeriod/p.eggGoal,eggPeriod);
    const canProduce=(modern?!!layout?.layer||layout?.supports.some(x=>x.mon.id===game.DITTO):residents.some(m=>m.ditto))&&residents.some(m=>!m.ditto&&m.breedingEligible!==false);
    const eggCross=!eggCap||elapsed===null||p.eggs.length<eggCap&&(
      Array.isArray(p.wait)&&p.wait.length>0||canProduce&&(eggPeriod===null||!Number.isFinite(eggProgress)||eggProgress<0||eggProgress+elapsed>=eggPeriod));
    const switchSafe=(!modern||guestReady&&!layout.supports.some(x=>(namespace.FORMS?.baseOf?.(x.mon.id)??x.mon.id)===492||game.supportKey?.(x.mon.id)==='spare'))&&!candyCross&&!eggCross;
    const residentPageVisible=!!screen?.querySelector('#pen-tabs [data-pen-tab="res"].on')&&nurseryVisible(screen.querySelector('#pen-res'));
    const eggPageVisible=!!screen?.querySelector('#pen-tabs [data-pen-tab="egg"].on')&&nurseryVisible(screen.querySelector('#pen-eggs'));
    const ready=eggs.find(e=>e.ready), matchingEggs=ready&&screen?[...screen.querySelectorAll('#pen-eggs button.pen-egg.ready[data-egg]')].filter(x=>x.dataset.egg===ready.uid):[];
    const space = typeof game.storageFull === 'function' && game.storageFull() === false;
    const nursery={...base,snapshotComplete:true,cap,eggCap,switchSafe,residents,candidates,eggs,...(modern?{collectOnly:true,layerDitto:layout.layer?.mon.uid??null,supportUids:layout.supports.map(x=>x.mon.uid),guestReady,supportSlots:layout.supportSlots,layerUids:guestReady?root.PCG_NATIVE_NURSERY_GUEST?.layers(namespace,save):null,eggWindowMs:eggPeriod!==null&&Number.isFinite(eggProgress)&&elapsed!==null&&!p.wait?.length?Math.max(0,eggPeriod-eggProgress-elapsed):null,supportGroups:layout.supports.map(x=>nurseryMon(x.mon,c,false)),nurse:guestReady?root.PCG_NATIVE_NURSERY_GUEST?.nurseSnapshot(namespace,new Set(candidates.filter(m=>m.id===531).map(m=>m.uid))):null}:{}),...targetPreview(request,c),...(request.feed===true?{feed:nurseryFeedSnapshot(c,residents,time)}:{}),hatched:nurseryInt(save.stats?.hatched)?save.stats.hatched:null,
      residentPageVisible,eggPageVisible,readyEggVisible:matchingEggs.length===1&&nurseryVisible(matchingEggs[0],true)&&!matchingEggs[0].disabled&&!matchingEggs[0].classList.contains('hatching'),pcSpaceKnown:space,pcFree:space?1:null};if(nurseryGrant?.scope===base.scope&&nurseryGrant.feed?.supportAuto?.enabled===true)nursery.supportAuto=root.PCG_NATIVE_NURSERY_AUTO_EXEC?.projection(namespace,{...nurseryGrant,enabled:true},nursery,{verified:()=>guestReady&&root.PCG_NATIVE_NURSERY_STRATEGY?.runtimeProof(namespace)===true,protected:u=>away.has(u)||nurseryRoadProtected(u,c),probe:request.supportProbe,fresh:request.supportFresh===true},request.supportProgress)??{ok:false,kind:'wait',reason:'辅助自动原生规则待核实'};return {available:true,nursery};
  }
  // 会话内授权：防插件误调用/过期操作，不是抵御原生页面自身脚本的隔离边界。
  function nurseryArm(request,c) {
    const now=Date.now(), q=request.queue, parents=request.parents??[],mode=request.mode??'train',max=namespace.CONFIG?.MAX_LEVEL;
    const feed=root.PCG_NURSERY_FEED?.normalize(request.feed);
    if(request.feed!=null&&(!feed||JSON.stringify(feed)!==JSON.stringify(request.feed))||feed?.breeding&&root.PCG_NURSERY_TARGETS?.validConfig?.(feed.breeding,parents)!==true)return {available:true,ok:false};
    if (!compat||!nurseryInt(request.arm)||request.arm<=usedNurseryGrant) return {available:true,ok:false};
    usedNurseryGrant=request.arm; nurseryGrant=null;
    if (!nurseryInt(max)||!max||!Array.isArray(q)||q.length>128||q.some(x=>!x||!nurseryUid(x.uid)||!nurseryInt(x.target)||x.target<1||x.target>max||x.retireOnly&&x.retireOnly!==true)||new Set(q.map(x=>x.uid)).size!==q.length||
      !Array.isArray(parents)||parents.length>128||parents.some(x=>!nurseryUid(x?.uid)||x.autoDitto&&x.autoDitto!==true||x.manualDitto&&x.manualDitto!==true||x.retireOnly&&x.retireOnly!==true||Number(!!x.autoDitto)+Number(!!x.manualDitto)+Number(!!x.retireOnly)>1)||new Set(parents.map(x=>x.uid)).size!==parents.length||parents.filter(x=>x.autoDitto||x.manualDitto).length>1||parents.filter(x=>x.retireOnly).length>Number(parents.some(x=>x.autoDitto||x.manualDitto))||
      q.some(x=>x.retireOnly&&parents.some(p=>p.uid===x.uid))||!['auto','train','breed'].includes(mode)||new Set([...q.map(x=>x.uid),...parents.map(x=>x.uid)]).size>128||
      scope(c.save)!==request.scope||root.document.prerendering===true||namespace.TabLock?.lost!==false||typeof namespace.TabLock?.mine!=='function'||namespace.TabLock.mine()!==true||root.navigator?.onLine!==true) return {available:true,ok:false};
    nurseryGrant={id:request.arm,profile:namespace.CONFIG?.PENSION?.SUPPORT===2?(verified('nurseryExecute')==='nursery-collect-640-v1'?'nursery-collect-640-v1':null):verified('nurseryExecute'),scope:request.scope,expires:now+8*3600000,targets:new Map(q.map(x=>[x.uid,x.target])),queue:q.map(x=>({uid:x.uid,target:x.target,...(x.retireOnly===true?{retireOnly:true}:{})})),parents:parents.map(x=>({uid:x.uid,...(x.autoDitto===true?{autoDitto:true}:{}),...(x.manualDitto===true?{manualDitto:true}:{}),...(x.retireOnly===true?{retireOnly:true}:{})})),mode,collectEggs:request.collectEggs===true,feed:feed||{enabled:false,fruits:{},fullOnly:false}};
    return {available:true,ok:true,readOnly:!nurseryGrant.profile,grant:nurseryGrant.id,expires:nurseryGrant.expires};
  }
  function nurseryDisarm(request){ if(nurseryGrant?.id===request.grant)nurseryGrant=null; return {available:true,ok:true}; }
  // MAIN 重新计算最新训练名单及真实辅助槽位，不接受隔离世界传入的最终决定。
  const nurseryGuestAct=(kind,r,c,now)=>root.PCG_NATIVE_NURSERY_GUEST?.act(kind,r,c,{ns:namespace,verified:()=>verified('nurseryGuest')==='nursery-guest-640-v1',verifiedAuto:()=>verified('nurseryGuest')==='nursery-guest-640-v1',protected:u=>nurseryAway(c.save).has(u)||nurseryRoadProtected(u,c),authorized:()=>nurseryGrantIdentity(r,c,now),idle:()=>nurseryNativeIdle(c,'roster'),cfg:()=>({...nurseryGrant,enabled:true}),view:()=>({...nurseryCycle({collectEggs:nurseryGrant.collectEggs,feed:kind==='supportAuto'||kind==='supportLoanReturn',supportFresh:kind==='supportAuto'||kind==='supportLoanReturn'||r.reason==='support-hold',supportProbe:kind==='supportAuto'||kind==='supportLoanReturn'||r.reason==='support-hold',supportProgress:r.supportProgress,progress:['supportAuto','supportLoanReturn'].includes(kind)?undefined:r.breedingProgress,uids:[...new Set([...nurseryGrant.queue,...nurseryGrant.parents].map(x=>x.uid).concat([nurseryGrant.feed?.nurse?.uid,nurseryGrant.feed?.nurse?.loan?.home].filter(Boolean)))]},c).nursery,operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true}),scope,route:()=>nurseryRouteProof(c),routeIntact:x=>nurseryRouteIntact(x,context()),receipt:nurserySavedReceipt,retire:u=>{nurseryGrant.targets.delete(u);nurseryGrant.queue=nurseryGrant.queue.filter(q=>q.uid!==u);},revoke:()=>{nurseryGrant=null;},refresh:nurseryRefresh})??{available:true,called:false,reason:'新版训练规则未核实'};
  function nurseryRoster(cfg,s){return root.PCG_NURSERY_CYCLE.roster(cfg,s);}
  function nurseryReturn(request,c) {
    const game=namespace.Game,doc=root.document,{save,adv}=c,now=Date.now(),p=save.pension;
    const reject=reason=>{nurseryGrant=null;return {available:true,called:false,reason};},retry=reason=>({available:true,called:false,retryable:true,reason});
    if (!nurseryInt(request.action)||request.action<=usedNurseryReturn||!nurseryInt(request.deadline)||request.deadline<now||request.deadline-now>500)return reject('请求已过期');
    usedNurseryReturn=request.action;
    const max=namespace.CONFIG?.MAX_LEVEL;if(namespace.CONFIG?.PENSION?.SUPPORT===2)return nurseryGuestAct('remove',request,c,now);
    if (!nurseryGrantIdentity(request,c,now)||nurseryGrant.profile==='nursery-collect-640-v1'||!nurseryUid(request.uid)||!nurseryInt(max)||
      !(request.reason==='idle-clear'||request.reason==='completed-blocker'||nurseryGrant.targets.has(request.uid)||nurseryGrant.parents.some(x=>x.uid===request.uid)))return reject('授权范围无效');
    if(!nurseryNativeIdle(c,'roster'))return retry('原生状态已变化');
    if (!Array.isArray(p?.mons)||p.mons.length>4||!Array.isArray(save.mons)||!Array.isArray(save.team)||!nurseryUnderValid(save)||typeof game.fromPension!=='function'||typeof game.storageFull!=='function'||typeof game.pensionUnlocked!=='function'||game.pensionUnlocked()!==true||game.storageFull()!==false)return retry('原生数据或PC容量待核实');
    const old=p.mons.map(x=>x?.mon);
    if(old.some(m=>!m||!nurseryUid(m.uid)||!nurseryInt(m.level)||m.level<1||!nurseryInt(m.id)||m.id<1)||new Set(old.map(m=>m.uid)).size!==old.length||!nurseryInt(game.DITTO))return retry('居民不完整');
    const previous=old.map(m=>m.uid);
    if(!Array.isArray(request.proof)||request.proof.length!==previous.length||request.proof.some((u,i)=>u!==previous[i]))return retry('培育成员已变化');
    const target=old.find(m=>m.uid===request.uid);if(nurseryGrant.parents.some(x=>x.uid===request.uid&&(x.autoDitto||x.manualDitto||x.retireOnly))&&target?.id!==game.DITTO)return reject('自动百变怪身份不符');
    if(!target||save.mons.some(m=>m?.uid===target.uid)||nurseryAway(save).has(target.uid)||save.team.includes(target.uid))return retry('目标不在当前培育屋或位置冲突');
    if(!Array.isArray(p.eggs)||p.eggs.length>4||!Array.isArray(request.eggUids)||JSON.stringify(request.eggUids)!==JSON.stringify(p.eggs.map(e=>e.uid))||!nurseryInt(request.hatched)||request.hatched!==save.stats?.hatched)return retry('蛋位或孵化记录变化');
    const purpose=request.reason??'done',mode=request.mode??'train';
    let current;
    const observe=()=>current??=nurseryCycle({progress:request.breedingProgress,uids:[...new Set([...nurseryGrant.queue,...nurseryGrant.parents].map(q=>q.uid))]},c).nursery;
    // Bind a known ordinal independently of the UI proposal. Native gifts/offline
    // settlement can advance the counter even when the same UIDs remain seated.
    if(nurseryGrant.feed?.breeding&&request.eggIndex!=null){const view=observe();if(view?.breeding?.eggIndex!==request.eggIndex)return retry('当前蛋序已变化');}
    if(purpose==='retire'){const r=observe();if(!r?.snapshotComplete||r.switchSafe!==true||target.id===game.DITTO||!nurseryGrant.queue.some(q=>q.uid===target.uid&&q.retireOnly)||nurseryGrant.parents.some(p=>p.uid===target.uid)||mode!==(nurseryGrant.mode==='breed'?'breed':'train'))return retry('取回已移除训练成员条件变化');}else if(nurseryGrant.queue.some(q=>q.uid===target.uid&&q.retireOnly))return reject('已移除训练成员仅允许取回');else if(purpose==='done'){
      if(mode!=='train'||!['train','auto'].includes(nurseryGrant.mode)||nurseryGrant.targets.get(request.uid)!==request.target||!nurseryInt(request.target)||request.target<1||request.target>max)return reject('训练达标授权不符');
      if(target.level<request.target||old.some(m=>m.id===game.DITTO))return retry('原生达标条件已变化');
      if(nurseryGrant.mode==='auto'){
        const roster=observe();
        if(!roster?.snapshotComplete||!Array.isArray(request.eggUids)||JSON.stringify(request.eggUids)!==JSON.stringify(p.eggs?.map(e=>e.uid))||request.hatched!==save.stats?.hatched)return retry('孵化槽或名单状态变化');
        const selection=nurseryRoster(nurseryGrant,roster);
        if(selection.mode!=='train'||nurseryGrant.parents.length&&!selection.incubKnown)return retry('当前原生条件已切换至繁育');
      }
    }else if(purpose==='completed-blocker'){const r=observe(),first=r?.snapshotComplete&&root.PCG_NURSERY_CYCLE.completedBlocker(nurseryGrant,r);if(mode!=='train'||nurseryGrant.mode!=='auto'||r?.switchSafe!==true||target.level!==max||target.id===game.DITTO||first?.uid!==target.uid)return retry('名单外满级占位或实际轮换条件变化');
    }else if(purpose==='idle-clear'){const r=observe(),first=r?.snapshotComplete&&root.PCG_NURSERY_CYCLE.idleClear(nurseryGrant,r);
      if(mode!=='train'||nurseryGrant.mode!=='auto'||!nurseryGrant.parents.some(p=>!p.retireOnly&&!p.autoDitto&&!p.manualDitto)||nurseryGrant.queue.some(q=>!q.retireOnly)||!r?.snapshotComplete||r.switchSafe!==true||!nurseryInt(r.eggCap)||r.eggCap<1||r.eggCap>4||!Array.isArray(r.eggs)||r.eggs.length!==r.eggCap||first?.uid!==target.uid)return retry('蛋位或空训练名单条件已变化');
    }else if(purpose==='isolate'){const r=observe(),selection=r?.snapshotComplete&&nurseryRoster(nurseryGrant,r),wanted=new Set(selection?.target?.map(m=>m.uid)),idleMixed=selection?.incubKnown&&!selection.breedingPossible&&r.eggs.length<r.eggCap&&r.residents.some(m=>!m.ditto&&m.breedingEligible===true);if(!selection||selection.decision?.kind==='unknown'&&!selection.target.length||r.switchSafe!==true||target.id!==game.DITTO||!nurseryGrant.parents.some(x=>x.uid===target.uid&&!x.retireOnly)||(nurseryGrant.mode==='breed'?'breed':selection.mode)!==mode||!(idleMixed||selection.target.length>0&&(mode==='train'||mode==='breed'&&wanted.has(target.uid)&&(r.residents.some(m=>!m.ditto&&!wanted.has(m.uid)&&m.breedingEligible!==false)||selection.target.some(m=>!m.ditto&&!r.residents.some(x=>x.uid===m.uid))))))return retry('暂退百变怪的混养条件已变化');
    }else if(purpose==='switch'){
      const roster=observe();
      const eggs=p.eggs?.map(e=>e.uid);
      if(!roster?.snapshotComplete||roster.switchSafe!==true||JSON.stringify(request.eggUids)!==JSON.stringify(eggs)||request.hatched!==save.stats?.hatched)return retry('孵化槽或名单状态变化');
      const selection=nurseryRoster(nurseryGrant,roster),wanted=selection.target.map(m=>m.uid),replacement=selection.target.find(m=>m.uid===request.replacement);
      if(selection.mode!==mode||!replacement||wanted.includes(target.uid)||!selection.authorized.has(target.uid)||nurseryGrant.parents.some(x=>x.uid===target.uid&&x.retireOnly)&&!(mode==='breed'&&replacement.ditto===true&&nurseryGrant.parents.some(x=>x.uid===replacement.uid&&(x.autoDitto||x.manualDitto)))||
        !(roster.residents.some(m=>m.uid===replacement.uid)||roster.candidates.some(m=>m.uid===replacement.uid&&m.canAdd===true)))return retry('名单切换不再符合原生条件');
    }else return reject('不支持的取回动作');
    // 原生确认后调用的同一个业务函数；由游戏结算及保存，插件不写其字段。
    try { const route=nurseryRouteProof(c),value=game.fromPension(target.uid);
      const next=game.S?.pension?.mons?.map(x=>x?.mon?.uid),pc=game.S?.mons,expected=previous.filter(u=>u!==target.uid);
      const exact=nurseryRouteIntact(route,context())&&value?.mon?.uid===target.uid&&scope(game.S)===request.scope&&Array.isArray(next)&&next.length===expected.length&&expected.every(u=>next.includes(u))&&Array.isArray(pc)&&pc.filter(x=>x?.uid===target.uid).length===1&&nurserySavedReceipt(game.S);
      if(!exact)nurseryGrant=null;else if(purpose==='retire'){nurseryGrant.targets.delete(target.uid);nurseryGrant.queue=nurseryGrant.queue.filter(q=>q.uid!==target.uid);}
      if(exact)nurseryRefresh();
      return {available:true,called:true,ok:exact,uid:target.uid};
    } catch { nurseryGrant=null; return {available:true,called:true,ok:false}; }
  }
  // Native toPension defaults to appending, but implicitly swaps single-family members even when an empty slot exists.
  // Authorize exact desired PC UID, prove empty slot/no single-family conflict and verify no member was displaced.
  function nurseryAdd(request,c){
    const game=namespace.Game,doc=root.document,{save}=c,now=Date.now(),p=save.pension;
    const reject=reason=>{nurseryGrant=null;return {available:true,called:false,reason};},retry=reason=>({available:true,called:false,retryable:true,reason});
    if(!nurseryInt(request.action)||request.action<=usedNurseryReturn||!nurseryInt(request.deadline)||request.deadline<now||request.deadline-now>500)return reject('请求已过期');
    usedNurseryReturn=request.action;
    if(namespace.CONFIG?.PENSION?.SUPPORT===2)return nurseryGuestAct(request.kind==='supportAuto'?'supportAuto':request.kind==='supportLoanReturn'?'supportLoanReturn':request.kind==='parentSwap'?'parentSwap':'add',request,c,now);if(!nurseryGrantIdentity(request,c,now)||nurseryGrant.profile==='nursery-collect-640-v1'||!nurseryUid(request.uid)||
       !(nurseryGrant.queue.some(q=>q.uid===request.uid&&!q.retireOnly)||nurseryGrant.parents.some(x=>x.uid===request.uid&&!x.retireOnly))||
       typeof game.toPension!=='function'||typeof game.getMon!=='function'||
       typeof game.pensionUnlocked!=='function'||game.pensionUnlocked()!==true)return reject('授权或原生入口待核实');
    if(!nurseryNativeIdle(c,'roster'))return retry('原生状态已变化');
    const roster=nurseryCycle({progress:request.breedingProgress,uids:[...new Set([...nurseryGrant.queue,...nurseryGrant.parents].map(x=>x.uid).concat([nurseryGrant.feed?.nurse?.uid,nurseryGrant.feed?.nurse?.loan?.home].filter(Boolean)))]},c).nursery;
    if(!roster?.snapshotComplete||roster.switchSafe!==true||roster.residents.length>=roster.cap||
      JSON.stringify(request.proof)!==JSON.stringify(roster.residents.map(m=>m.uid))||
      JSON.stringify(request.eggUids)!==JSON.stringify(roster.eggs.map(e=>e.uid))||request.hatched!==roster.hatched)return retry('原生居民、蛋位或结算状态变化');
    if(nurseryGrant.feed?.breeding&&request.eggIndex!=null&&roster?.breeding?.eggIndex!==request.eggIndex)return retry('当前蛋序已变化');
    const selection=nurseryRoster(nurseryGrant,roster),target=roster.candidates.find(m=>m.uid===request.uid&&m.canAdd===true);
    if(!target||nurseryGrant.parents.some(x=>x.uid===target.uid&&(x.autoDitto||x.manualDitto))&&!target.ditto||request.reason!=='fill'||request.mode!==selection.mode||!selection.target.some(m=>m.uid===target.uid)||
      (nurseryGrant.mode==='auto'||nurseryGrant.mode==='breed')&&nurseryGrant.parents.length&&!selection.incubKnown||
      target.groupKnown!==true||roster.residents.some(m=>m.groupKnown!==true||target.singleGroup!==null&&m.singleGroup===target.singleGroup)||roster.residents.some(m=>m.ditto)||target.ditto&&(selection.mode!=='breed'||selection.target.some(m=>!m.ditto&&!roster.residents.some(r=>r.uid===m.uid))||roster.residents.some(m=>!m.ditto&&m.breedingEligible!==false&&!selection.target.some(t=>t.uid===m.uid))))return retry('目标、模式、独立槽位或混养状态已变化');
    const matches=save.mons.filter(m=>m?.uid===target.uid),mon=matches[0];
    if(matches.length!==1||game.getMon(target.uid)!==mon||mon.lent||save.team.includes(target.uid)||nurseryAway(save).has(target.uid)||nurseryRoadProtected(target.uid,c))return retry('个体不在可用电脑中');
    const oldPC=save.mons.map(m=>m?.uid);
    const expectedResidents=[...roster.residents,target].map(m=>m.uid);
    if(oldPC.some(u=>!nurseryUid(u))||new Set(oldPC).size!==oldPC.length)return retry('PC身份不完整');
    try{
      const route=nurseryRouteProof(c),value=game.toPension(target.uid);
      const fresh=game.S,next=fresh?.pension?.mons?.map(x=>x?.mon?.uid),pc=fresh?.mons?.map(m=>m?.uid),expectedPC=oldPC.filter(u=>u!==target.uid);
      const exact=nurseryRouteIntact(route,context())&&value?.mon?.uid===target.uid&&!value.out&&fresh&&scope(fresh)===request.scope&&
        Array.isArray(next)&&next.length===expectedResidents.length&&new Set(next).size===next.length&&expectedResidents.every(u=>next.includes(u))&&
        Array.isArray(pc)&&pc.length===expectedPC.length&&new Set(pc).size===pc.length&&expectedPC.every(u=>pc.includes(u))&&nurserySavedReceipt(fresh);
      if(!exact)nurseryGrant=null;else nurseryRefresh();
      return {available:true,called:true,ok:exact,uid:target.uid};
    }catch{nurseryGrant=null;return {available:true,called:true,ok:false};}
  }
  // 首页低频只读快照：不调用会初始化/迁移存档的各玩法 state/day/left 方法。
  function dailyStatus(c,counters=false) {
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
    if(counters)return {available:true,daily:{scope:scope(save),lost,observedAt,gameTime,time:gameTime,clockSure,avatarSprite,stats:{shinyMet:natural(save.stats?.shinyMet),shinyGot:natural(save.stats?.shinyGot)}}};
    const cfg = namespace.CONFIG, badges = Array.isArray(adv.badges) ? adv.badges : null;
    const badge = key => badges && typeof key === 'string' ? badges.includes(key) : null;
    const regionDone = key => typeof game.regionDone === 'function' ? !!game.regionDone(key) : null;
    const kalosDone = regionDone('kalos'), unovaDone = regionDone('unova');
    const unlocked = (record, b) => record?.ignoreLock === true || record?.ignoreLock === 1 ? true : b;
    const regions = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos'];
    const eligible = Array.isArray(namespace.STORY?.REGIONS) && typeof game.regionDone === 'function'
      ? regions.filter(key => namespace.STORY.REGIONS.some(r => r.key === key && r.open && r.dex && !r.wip) && regionDone(key))
      : null;
    const format=dailyStatus.calendar ||= new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
    const parts = gameTime == null ? null : Object.fromEntries(format.formatToParts(gameTime).map(x => [x.type,x.value]));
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
      kalosDone, gifts: root.PCG_TODAY_FRIEND_GIFTS?.snapshot(namespace, currentDay),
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
        outs, postSlots:Array.isArray(outs)?root.PCG_TRADE_NATIVE?.shinyPostSlots?.(cfg?.WORLD_TRADE,[save.tradeOut,...(save.worldOuts||[])].filter(Boolean))??null:null }
    } };
  }
  // 原生交换报价条只读提示：不触发结算、不重算随机接取、不读取别人的交易。
  let tradeNoticeScope=null,tradeNoticeFloor=0;const tradeNoticeWatch=new Map(),tradeNoticeRecent=new Map();
  function tradeNoticeClear(){compat?.observeTrade?.(null);tradeNoticeScope=null;tradeNoticeWatch.clear();tradeNoticeRecent.clear();}
  function tradeNotice(c){
    const {save}=c,account=scope(save),now=Date.now(),positive=n=>Number.isSafeInteger(n)&&n>0;
    const inactive=()=>({available:true,tradeNotice:{scope:account,active:false,offers:[],recent:[],legacyId:null}});
    if(tradeNoticeScope!==account||namespace.TabLock?.lost!==false){if(tradeNoticeScope)tradeNoticeFloor=now;tradeNoticeClear();tradeNoticeScope=account;}
    if(!account||namespace.TabLock?.lost!==false||namespace.CONFIG?.WORLD_TRADE?.ON!==true||namespace.App?.current!=='trade')return inactive();
    const profile=verified('trade'),project=root.PCG_TRADE_FORECAST?.projectOffers?.(namespace,now,profile,profile?null:compatReason('trade'));
    if(!project)return inactive();
    const raw=[save.tradeOut,...(Array.isArray(save.worldOuts)?save.worldOuts:[])].filter(Boolean),own=[],offerIds=new Set(),uids=new Set();
    if(save.worldOuts!=null&&!Array.isArray(save.worldOuts)||raw.length>20)return inactive();
    const offerId=id=>typeof id==='string'&&/^world-\d{1,16}$/.test(id);
    const stock=new Map((root.PCG_TRADE_NATIVE?.stockOf(save)||[]).filter(m=>nurseryUid(m?.uid)).map(m=>[m.uid,m]));
    const trades=Number.isSafeInteger(save.stats?.trades)&&save.stats.trades>=0?save.stats.trades:null;
    const ownedById=new Map();for(const m of stock.values()){if(!ownedById.has(m.id))ownedById.set(m.id,[]);ownedById.get(m.id).push(m.uid);}
    for(const o of raw){
      if(!o?.world)continue;
      if(!offerId(o.id)||offerIds.has(o.id)||!nurseryUid(o.mon?.uid)||uids.has(o.mon.uid)||!positive(o.mon.id))return inactive();
      offerIds.add(o.id);uids.add(o.mon.uid);
      own.push(project(o));
      const want=positive(o.want)?o.want:positive(o.anyId)?o.anyId:null,old=tradeNoticeWatch.get(o.id),same=old?.uid===o.mon.uid&&old.give===o.mon.id&&old.want===want;
      const settling=same&&(save.tradeLog||[]).some(l=>l.tid===o.id&&l.uid===o.mon.uid&&l.at>=old.at);
      const beforeDex=settling?old.beforeDex:root.PCG_TRADE_NATIVE?.targetCounts(namespace,save,{want});
      const beforeOwned=settling?old.beforeOwned:Object.keys(beforeDex||{}).flatMap(id=>ownedById.get(+id)||[]);
      tradeNoticeWatch.set(o.id,{id:o.id,uid:o.mon.uid,give:o.mon.id,want,shiny:!!o.mon.shiny,level:o.mon.level,npc:o.npc?.name,at:same?old.at:now,beforeDex,beforeOwned,beforeTrades:settling?old.beforeTrades:trades,lastSeen:now});
    }
    if(compat?.observeTrade?.(account,raw.filter(o=>o.world),own,namespace.CONFIG.WORLD_TRADE))for(const row of own){delete row.forecast;row.forecastReason=compatReason('trade');}
    const logs=(Array.isArray(save.tradeLog)?save.tradeLog:[]).slice(-8);
    const tails=new Map();for(const l of logs)if(offerId(l?.tid)&&positive(l.at)&&l.at<=now&&nurseryUid(l.uid)&&positive(l.id))tails.set(l.tid,l);
    for(const [id,l] of tails){
      if(namespace.Game?.saveFailed===true||offerIds.has(id)||now-l.at>120000)continue;
      const w=tradeNoticeWatch.get(id),m=stock.get(l.uid),returned=m?.id===l.id&&!!m.shiny===!!l.shiny;
      if(w&&(w.uid!==l.uid||w.give!==l.id||w.shiny!==!!l.shiny||l.at<w.at))continue;
      const back=['world-back','world-cap','world-fail','world-none'].includes(l.step),withdraw=l.step==='world-withdraw';
      if(!back&&!withdraw&&l.step!=='world-done')continue;
      // done precedes putInMon and can be followed by fail. Keep the evidence across polls
      // and navigation. Exact recipient or that species' caught ledger covers evolution/XP.
      const verified=w&&Array.isArray(save.mons)&&!m&&root.PCG_TRADE_NATIVE?.postReceived(namespace,save,w,{...l,id,step:l.step},{allowDex:![...tradeNoticeWatch.values()].some(x=>x.id!==id&&x.want===w.want)});
      // 原生 world-back/fail/withdraw 先记录日志，随后才真正退回；只认对应原 UID。
      const outcome=withdraw&&returned?'withdrawn':back&&returned?'restored':!back&&!withdraw&&verified?'success':'unknown';
      // On a cold start only an observed return/withdrawal with the returned UID is certain.
      if(!w&&(l.at<=tradeNoticeFloor||!(back||withdraw)||!returned))continue;
      tradeNoticeRecent.set(id,{id,give:l.id,want:w?.want??null,shiny:!!l.shiny,outcome,at:l.at});
    }
    for(const [id,w] of tradeNoticeWatch)if(!offerIds.has(id)&&now-w.lastSeen>120000)tradeNoticeWatch.delete(id);
    for(const [id,w] of tradeNoticeRecent)if(offerIds.has(id)||now-w.at>120000)tradeNoticeRecent.delete(id);
    const recent=[...tradeNoticeRecent.values()].sort((a,b)=>a.at-b.at).slice(-3);
    return {available:true,tradeNotice:{scope:account,active:true,offers:own,legacyId:save.tradeOut?.world&&offerIds.has(save.tradeOut.id)?save.tradeOut.id:null,recent}};
  }
  function enter(request, c) {
    const ch = request.chapter, state = probe(c), story = namespace.STORY,strict=request.strict===true||root.PCG_PAGE_POLICY.strict();
    const chapter = story?.CHAPTERS?.[ch];
    if (!Number.isSafeInteger(ch) || ch < 0 || !chapter || chapter.league ||
      !Number.isSafeInteger(c.adv.unlocked) || ch > c.adv.unlocked || !story.regionOf?.(ch)?.open) return { available: true, called: false, reason: '目标章节未开放' };
    if (root.document.hidden) return { available: true, called: false, reason: '游戏在后台，回到前台后自动复核' };
    if (hasModal()) return { available: true, called: false, ...(request.paddingPolicy?{wait:true}:{}), reason: '等待可见的游戏弹窗关闭后复核进图' };
    if (state.lost) return { available: true, called: false, reason: '本页已失去游戏活动权，请回到当前使用的游戏标签页' };
    if (!Number.isSafeInteger(request.action) || request.action <= usedCommit ||
      !Number.isFinite(request.deadline) || Date.now() > request.deadline || request.deadline - Date.now() > 1000 ||
      request.minute !== Math.floor(Date.now() / 60000) ||
      state.scope !== request.scope || state.chapter !== request.fromChapter ||
      state.wildN !== request.entryK || state.blocked && !(paddingBattleCut(c.adv,request.paddingPolicy)&&paddingSourceReady(c))) return { available: true, called: false, reason: '实时状态已变化，等待重新核对' };
    if(request.paddingPolicy&&c.adv.paused===true)return {available:true,called:false,wait:true,reason:'游戏已暂停，恢复原生战斗后自动复核'};if (request.paddingPolicy && !paddingVerified()) return { available: true, called: false, reason: '加速赶路规则待核验，普通追踪仍需独立复核' };
    const scoped=request.paddingPolicy&&scopedPadding();
    if(scoped&&(!paddingSourceReady(c)||state.blocked&&ch!==state.chapter))return {available:true,called:false,reason:'等待当前原生任务稳定；切断尾段只允许原生同章重开'};
    const paddingPage=namespace.App?.current,backgroundPadding=!!request.paddingPolicy&&(strict||paddingPage!=='adventure');
    if((strict||request.paddingPolicy)&&(typeof paddingPage!=='string'||!paddingPage.trim()))return {available:true,called:false,wait:true,reason:'等待原生页面身份恢复，不切换页面'};
    const paddingWait=request.paddingPolicy&&(nurseryEggPending||nurseryPointers.size||composing?'等待当前拖动或原生蛋回执，不切换页面':backgroundPadding?root.PCG_NATIVE_PADDING_CONTRACT?.backgroundPaddingReason?.(namespace,c,request,paddingPage):null);
    if(paddingWait||backgroundPadding&&!root.PCG_NATIVE_PADDING_CONTRACT?.backgroundPaddingReason)return {available:true,called:false,wait:true,reason:paddingWait||'原生后台垫步入口暂不可用，保留当前页面'};
    // 最终判定和原生调用处于同一同步任务，条件变化时拒绝旧预测。
    if (JSON.stringify(snapshot(c)) !== request.proof) return { available: true, called: false, reason: '路线快照已变化，等待重新核对' };
    const quiet=!request.paddingPolicy&&root.PCG_NATIVE_PADDING_CONTRACT?.quietPage?.(namespace.App?.current,strict)&&namespace.STORY.regionOf(c.adv.chapter)?.key===namespace.STORY.regionOf(ch)?.key&&verified('roadQuiet')&&root.PCG_NATIVE_PADDING_CONTRACT?.quietEnter,focusControl=root.document.activeElement,editing=(focusControl?.matches?.('input,textarea,select,[contenteditable="true"]')||focusControl?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(focusControl?.tagName))&&!(focusControl.tagName==='INPUT'&&['button','submit','reset','checkbox','radio'].includes(focusControl.type))&&!(focusControl===roadSelect?.element&&Date.now()-roadSelect.at>=3000);
    if(strict&&(composing||nurseryPointers.size||nurseryEggPending||!quiet&&!request.paddingPolicy||request.paddingPolicy&&(!root.PCG_NATIVE_PADDING_CONTRACT?.quietPage?.(paddingPage,true)&&paddingPage!=='bloc'||!namespace.STORY.regionOf(c.adv.chapter)?.key||namespace.STORY.regionOf(c.adv.chapter)?.key!==namespace.STORY.regionOf(ch)?.key||typeof namespace.Adventure?.setChapter!=='function')))return {available:true,called:false,wait:true,reason:'保持当前页面：等待原生入口、同区条件或玩家当前操作结束'}; if(!request.paddingPolicy&&namespace.App?.current==='pension'&&nurseryEggPending)return {available:true,called:false,reason:'等待培育屋原生蛋结果确认后再进图'};
    if(!request.paddingPolicy&&namespace.App?.current&&(nurseryPointers.size||composing||!quiet&&editing))return {available:true,called:false,reason:'玩家正在操作，等待重新核对'};
    const method = c.adv.chapter === ch ? 'restartChapter' : 'goChapter',directPadding=backgroundPadding&&typeof namespace.Adventure?.setChapter==='function';
    if(!quiet&&!directPadding&&typeof c.screen?.[method]!=='function')return {available:true,called:false,reason:'当前地图进章入口待核实，其他功能不受影响'};usedCommit=request.action;try {
      const backgroundEntry=quiet?quiet(namespace,c,{...request,strict},scope,hasModal):null;if(backgroundEntry&&!backgroundEntry.quiet)return {available:true,...backgroundEntry};
      const interaction=root.PCG_NATIVE_PADDING_CONTRACT?.interaction?.(paddingPage),focus=root.document.activeElement,scroll=root.document.scrollingElement?.scrollTop,windowScroll=root.scrollY;
      if(!backgroundEntry?.quiet&&directPadding){
        if(namespace.Adventure.setChapter(ch)!==true)return {available:true,called:true,save:null,reason:'原生未确认重开，停止本次尝试'};
      }else if(!backgroundEntry?.quiet){if(typeof c.screen?.[method]!=='function')return {available:true,called:!!quiet,save:null,reason:'原生地图入口待核实，不重复调用'};c.screen[method](ch);}
      const after = context();syncCompatScope(after);
      if((scoped||directPadding)&&(!after||after.save!==c.save||!root.PCG_NATIVE_PADDING_CONTRACT?.receipt(namespace,after.save,ch,request.entryK,scope)||
       directPadding&&(namespace.App?.current!==paddingPage||interaction&&!interaction()||root.document.activeElement!==focus||root.document.scrollingElement?.scrollTop!==scroll||root.scrollY!==windowScroll||hasModal())))
        return {available:true,called:true,save:null,reason:'原生垫步本地回执待核实，不重复重开'};
      return { available: true, called: true, quiet:backgroundEntry?.quiet===true, save: after ? snapshot(after) : null };
    } catch { return { available: true, called: true, save: null, reason: '原生进章未完成，停止本次尝试' }; }
  }
  let candyNativeInstance=null,natureNativeInstance=null,paddingSpeedInstance=null,candyUiInstance=null,legendDepartInstance=null;const legendDepart=(r,c)=>(legendDepartInstance||=root.PCG_NATIVE_LEGEND_DEPART?.create({namespace:()=>namespace,scope,revision:()=>accountEpoch?.epoch??0,verified:()=>!!verified('legendDepart'),strict:()=>root.PCG_PAGE_POLICY.strict(),ready:()=>nurserySourceReady(),busy:()=>root.document.hidden||hasModal()||composing||nurseryPointers.size||nurseryEggPending||root.document.activeElement?.matches?.('input,textarea,select,[contenteditable="true"]')||['INPUT','TEXTAREA','SELECT'].includes(root.document.activeElement?.tagName)}))?.handle(r,c); let bossPadInstance=null;const bossPad=(r,c)=>(bossPadInstance||=root.PCG_NATIVE_LEGEND_DEPART?.createPadStop({namespace:()=>namespace,scope,revision:()=>accountEpoch?.epoch??0,verified:()=>!!verified('legendDepart'),strict:()=>root.PCG_PAGE_POLICY.strict(),ready:()=>nurserySourceReady(),hidden:()=>root.document.hidden===true,busy:()=>hasModal()||composing||!!nurseryPointers.size}))?.handle(r,c);
  function paddingSpeedNative(){return paddingSpeedInstance||=root.PCG_PADDING_SPEED_NATIVE?.create({getNamespace:()=>namespace,context,scopeOf:scope,
    verify:()=>!!verified('paddingSpeed')&&paddingVerified(),verificationReason:()=>compatReason('paddingSpeed')||compatReason('padding'),manualVerified:()=>root.PCG_NATIVE_PADDING_CONTRACT?.speedManual(namespace)===true,authorized:()=>!root.PCG_PAGE_POLICY.strict()&&root.document.getElementById('pc-padding-speed-learning')?.checked===true&&root.document.getElementById('pc-padding-mode')?.value!=='off',sourceReady:c=>paddingSourceReady(c),hasModal});}
  let keepNativeInstance=null;const keepNative=(r)=>(keepNativeInstance||=root.PCG_KEEP_NATIVE?.create({namespace:()=>namespace,context,scope,build:()=>compat?.gameSource?.()?.sha??null,busy:kind=>composing||!!nurseryPointers.size||nurseryEggPending||hasModal(kind==='update'?e=>e.id==='modal-root'&&!!e.querySelector?.('.up-modal'):null),ready:()=>!!namespace&&nurserySourceReady(false,false)}))?.action(r);let activeScope=null,accountEpoch=null,berryRenew=null;const nativeBerry=(r,c)=>(berryRenew||=root.PCG_BERRY_NATIVE?.create({namespace:()=>namespace,scopeOf:scope,revision:()=>accountEpoch?.epoch??0,verified:()=>!!verified('berryRenew'),verificationReason:()=>compatReason('berryRenew'),allowLive:()=>allowLive('berryRenew'),sourceReady:()=>nurserySourceReady(false,false),targetRate:()=>verified('roadRngRead')&&compat?.roadRate?.(),busy:()=>hasModal()||!!nurseryPointers.size||composing}))?.(r,c);
  function revokeAccountGrants(){
    paddingSpeedInstance?.stop();compat?.scopeChanged?.();tradeNoticeClear();nurseryStrategyInstance?.reset();nurseryGrant=null;berryRenew=null;legendDepartInstance=null;bossPadInstance?.reset();bossPadInstance=null;natureNativeInstance?.reset();candyNativeInstance?.disarm();candyUiInstance?.cancel();
  }
  function syncCompatScope(c){
    // 原生账号和本地存档决定临时授权世代。普通 Cloud 通知/同账号刷新不暂停长期繁育；
    // 短命消费凭证或在途孵化确认必须重新核对，避免迟到回执跨认证会话。
    accountEpoch||=root.PCG_CLOUD_ACCOUNT_EPOCH?.create({getNamespace:()=>namespace,onChange:change=>{
      if(change.cloudChanged||change.ownerChanged||change.saveChanged){revokeAccountGrants();return;}
      if(change.sessionRefChanged){berryRenew=null;natureNativeInstance?.reset();candyNativeInstance?.disarm();candyUiInstance?.cancel();if(nurseryEggPending)nurseryGrant=null;}
    }});
    accountEpoch?.sync();
    const s=c?.save||namespace?.Game?.S,next=s?.trainer?.id!=null&&s.trainer.since!=null?scope(s):null;
    if(activeScope!==null&&next!==activeScope)revokeAccountGrants();
    activeScope=next;
  }
  function natureNative(){return natureNativeInstance||=root.PCG_NATURE_NATIVE?.create({getNamespace:()=>namespace,getBuild:()=>verified('nature'),getPurchaseBuild:()=>verified('naturePurchase'),allowLive,compatReason:()=>compatReason('nature'),context,scopeOf:scope,
    sourceReady:()=>nurserySourceReady(),readReady:()=>nurserySourceReady(false,false),hasModal,idleReason:(c,nativeVerified)=>root.PCG_NATURE_NATIVE.idleReason(c,{namespace,sourceReady:nurserySourceReady,hasModal,pointers:nurseryPointers,nativeVerified,extraScreens:nativeVerified?['candy','bloc','fete','megaRaid','noel']:[]})});}
  const evolutionCapability=()=>verified('evolution')||verified('evolutionSimpleRead')||(allowLive('evolution')&&root.PCG_NATIVE_EXECUTION_COMPAT?.growthLive?.(namespace,'evolution')==='ready'?'evolution-native-live':null),candyCapability=cap=>verified(cap)||(allowLive(cap)&&root.PCG_NATIVE_EXECUTION_COMPAT?.growthLive?.(namespace,'candy')==='ready'?'candy-native-live':null);const candyUi=()=>candyUiInstance||=root.PCG_CANDY_NATIVE_UI?.create({getNamespace:()=>namespace,context,scopeOf:scope,sourceReady:()=>nurserySourceReady(false,false),ownedRead:()=>!!(verified('ownedRoster')||candyCapability('candy')),allow:()=>allowLive('candyUse')&&!candyCapability('candyUse'),openDetail:(r,c)=>openDexMon(r,c,true),hasModal});
  const candyNative=()=>candyNativeInstance||=root.PCG_CANDY_NATIVE?.create({getNamespace:()=>namespace,getBuild:()=>candyCapability('candy'),getOwnedRead:()=>!!verified('ownedRoster'),getXpRead:()=>!!verified('xpRead'),getUseBuild:()=>candyCapability('candyUse'),getUiCandidates:s=>candyUi()?.candidates(s),getGrowthBuild:()=>candyCapability('growth'),compatReason:()=>compatReason('candy'),context,scopeOf:scope,sourceReady:()=>nurserySourceReady(),idleReason:c=>root.PCG_NATURE_NATIVE.idleReason(c,{namespace,sourceReady:nurserySourceReady,hasModal,pointers:nurseryPointers,nativeVerified:['9cd34683c1','cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417','279cf4dacc','95b6422fe0','b24eef4629','5af94fde34','f69a4c4cb9','candy-native-live'].includes(candyCapability('growth'))&&candyCapability('growth')===candyCapability('candy'),extraScreens:['9cd34683c1','cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417','279cf4dacc','95b6422fe0','b24eef4629','5af94fde34','f69a4c4cb9','candy-native-live'].includes(candyCapability('growth'))&&candyCapability('growth')===candyCapability('candy')?['candy','bloc','fete','megaRaid','noel']:[]})});root.addEventListener('pagehide',()=>{natureNativeInstance?.reset();candyNativeInstance?.disarm();candyUiInstance?.cancel();});
  root.document.addEventListener(requestEvent, event => {
    let request, result;
    try {
      if (typeof event.detail !== 'string' || event.detail.length > 2097152) return;
      request = JSON.parse(event.detail);
      if (!Number.isSafeInteger(request.id) || !['keepStatus','keepRetry','keepSave','keepVisible','keepSleep','keepResultCheck','bossPadCheck','bossPadArm','bossPadPoll','bossPadCancel','bossPadTargetArm','bossPadTargetPoll','bossPadTargetCancel','bossPadOptionalArm','bossPadOptionalExit','legendDepartCheck','legendDepartEnter','berryCheck','berryRenew','gameSource','compatStatus','compatRecheck','roadHabitatTable','roadWishCatalog','roadRuleStatus','probe', 'snapshot', 'enter', 'evidence', 'friendOffers', 'dailyStatus', 'dailyCounters', 'harvestStatus', 'legendSummary', 'evolutionSummary', 'legendProjection', 'tradeNotice', 'nurseryStrategyStatus','nurseryStrategyArm','nurseryStrategyAct','nurseryStrategyDisarm','nurseryStrategyReceipt','nurseryStatus', 'nurseryInventory', 'nurseryFuture', 'nurseryCycle', 'nurseryArm', 'nurseryDisarm', 'nurseryReturn', 'nurseryAdd', 'nurseryEggAction', 'nurseryDismiss', 'nurseryFeed', 'openDexMon', 'natureInventory', 'natureForecast', 'natureStatus', 'natureArm', 'natureAct', 'natureDisarm', 'candyInventory', 'candyStatus', 'candyArm', 'candyAct', 'candyDisarm', 'candyUiBegin','candyUiStep','candyUiCommit','candyUiPoll','candyUiCancel','paddingSpeedPrepare','paddingSpeedBegin','paddingSpeedPulse','paddingSpeedStop','paddingSpeedRecover'].includes(request.command)) return;
      if(pageParked)throw Error('页面已挂起，等待恢复');
      const c = request.command==='gameSource'?null:context();
      if(request.command!=='gameSource')syncCompatScope(c);
      if(!c&&request.command==='tradeNotice')tradeNoticeClear();
      result = request.command.startsWith('keep')?keepNative(request):request.command==='gameSource'?{source:compat?.gameSource?.()||null}:['compatStatus','compatRecheck'].includes(request.command)?{available:!!compat,bootstrap:!namespace?'waiting-game':!compat?.snapshot?'waiting-compat':!c?'waiting-save':'ready',compat:request.command==='compatRecheck'?compat?.recheck?.():compat?.snapshot?.()} : request.command==='natureDisarm'?natureNative()?.disarm(request) : request.command==='candyDisarm'?candyNative()?.disarm(request) : request.command==='candyUiCancel'?candyUi()?.cancel(request) : request.command.startsWith('paddingSpeed')?paddingSpeedNative()?.handle(request,c) : request.command.startsWith('bossPad')?bossPad(request,c) : !c ? { available: false }
        : ['legendDepartCheck','legendDepartEnter'].includes(request.command)?legendDepart(request,c):request.command==='roadHabitatTable'?{available:true,habitat:compat?.roadHabitat?.(false)}:request.command==='roadWishCatalog'?(root.PCG_NATIVE_PREDICTION_CONTRACT?.roadWishCatalog?.(namespace,c.save,request.ids)||{available:false}):['berryCheck','berryRenew'].includes(request.command)?nativeBerry(request,c):request.command==='roadRuleStatus'?{available:true,roadRule:{verified:!!verified('roadRngRead'),reason:compatReason('roadRngRead'),...(request.quiet===true?{quiet:!!verified('roadQuiet'),quietReason:compatReason('roadQuiet')}: {})}}
        : request.command==='natureInventory'?{available:true,inventory:root.PCG_NATURE_FORECAST?.inventory(natureNative()?.env(c),request)}
        : request.command==='natureForecast'?{available:true,forecast:root.PCG_NATURE_FORECAST?.preview(natureNative()?.env(c),request)}
        : request.command==='natureStatus'?{available:true,status:natureNative()?.status(request,c)}
        : ['candyUiBegin','candyUiStep','candyUiCommit'].includes(request.command)?{available:true,called:false,ok:false,reason:'保持当前页面：插件仅允许已核实的原生后台喂糖'}:request.command==='candyUiPoll'?candyUi()?.poll(request)
        : request.command==='candyInventory'?{available:true,inventory:candyNative()?.inventory(request,c)}:request.command==='candyStatus'?{available:true,status:candyNative()?.status(request,c)}:request.command==='candyArm'?candyNative()?.arm(request,c):request.command==='candyAct'?candyNative()?.act(request,c):request.command==='natureArm'?natureNative()?.arm(request,c)
        : request.command==='natureAct'?natureNative()?.act(request,c) : request.command === 'legendProjection' ? {available:true,legends:root.PCG_TODAY_LEGENDS?.project(namespace,c.save,scope(c.save),Date.now())} : request.command === 'legendSummary' ? {available:true,legends:root.PCG_TODAY_LEGENDS?.summarize(namespace,c.save,scope(c.save),Date.now())} : request.command === 'harvestStatus' ? {available:true,harvest:nurserySourceReady()?root.PCG_TODAY_HARVEST_NATIVE?.read?.(namespace,c.save,scope(c.save),Date.now())??null:null} : ['dailyStatus','dailyCounters'].includes(request.command) ? dailyStatus(c,request.command==='dailyCounters') : request.command === 'tradeNotice' ? tradeNotice(c)
        : request.command.startsWith('nurseryStrategy') ? strategyCommand(request,c) : request.command === 'nurseryStatus' ? nurseryStatus(c,request.summary===true,request.supportQuery===true)
        : request.command === 'nurseryFuture' ? nurseryFuture(request,c) : request.command === 'nurseryInventory' ? nurseryInventory(request,c) : request.command === 'nurseryCycle' ? nurseryCycle(request,c) : request.command === 'nurseryArm' ? nurseryArm(request,c)
        : request.command === 'nurseryDisarm' ? nurseryDisarm(request) : request.command === 'nurseryReturn' ? nurseryReturn(request,c)
        : request.command === 'nurseryAdd' ? nurseryAdd(request,c) : request.command === 'nurseryEggAction' ? nurseryEggAction(request,c) : request.command === 'nurseryDismiss' ? nurseryDismiss(request,c)
        : request.command === 'nurseryFeed' ? nurseryFeed(request,c)
        : request.command === 'evolutionSummary' ? {available:true,evolution:nurserySourceReady()&&!root.document.hidden?root.PCG_TODAY_EVOLUTION_NATIVE?.read(namespace,c.save,scope(c.save),evolutionCapability(),Date.now()):null}
        : request.command === 'openDexMon' ? openDexMon(request,c)
        : request.command === 'friendOffers' ? friendOffers(request, c)
        : request.command === 'evidence' ? evidence(request, c) : request.command === 'enter' ? enter(request, c)
        : request.command === 'probe' ? { available: true, state: probe(c) }
          : liveFrame(request,c);
    } catch { result = { available: false }; }
    root.document.dispatchEvent(new root.CustomEvent(replyEvent, { detail: JSON.stringify({ id: request?.id, result }) }));
  });
})(window);
