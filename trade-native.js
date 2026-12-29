// Native NPC trade helper. Read-only verified order forecasts + guarded native UI actions; no save mutation or trade API calls.
(function(root){
  'use strict';
  const positive=n=>Number.isSafeInteger(n)&&n>0, nonnegative=n=>Number.isSafeInteger(n)&&n>=0;
  const trained=m=>m?.rank>0||m?.td>0||!!m?.taste?.h||Object.values(m?.taste?.up||{}).some(n=>Number(n)>0);
  const parisDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
  const text=x=>String(x||'').trim(), dayOf=at=>parisDay.format(at);
  const all=(el,q)=>Array.from(el?.querySelectorAll?.(q)||[]), one=(el,q)=>{const a=all(el,q);return a.length===1?a[0]:null;};
  const active=x=>x&&x.isConnected!==false&&!x.disabled&&!x.hidden&&(!x.getClientRects||x.getClientRects().length>0);
  const stockPolicy=()=>root.PCG_TRADE_SINGLETON;
  // 原生糖果工厂/对战塔采用独立 c:/t: 战斗副本。提交前仍核对真实楼层、
  // 结算和副本来源，不因用户打开交换页面而越过同一安全条件。
  function idleReason(c,scan,{sourceReady,pointers,namespace,settlement}){
    if(!sourceReady(!scan))return '等待游戏同步';
    if(pointers.size)return '等待手动操作';
    const {adv}=c;
    if(adv.tower||adv.pending||adv.reward||adv.event||adv.zone||adv.league)return settlement(c,false,true);
    return namespace.App?.current==='trade'&&(!adv.battle||Array.isArray(adv.battle.enemies)&&adv.battle.enemies.every(m=>m&&!m.shiny&&!m.mask&&!m.veiled))?'':settlement(c,false,false);
  }
  // 原生 registerDex 按实际形态记录普通捕获 n，单独的 shiny 标识不能替代它。
  function normalCaught(game,save,id){
    try{
      if(!positive(id)||!game.DEX?.[id])return null;
      if(typeof game.normalCaught==='function'){
        const result=game.normalCaught(id);
        return typeof result==='boolean'?result:null;
      }
      if(!save?.dex||typeof save.dex!=='object'||Array.isArray(save.dex))return null;
      const row=save.dex[id];
      if(row==null)return Object.hasOwn(save.dex,id)?null:false;
      if(typeof row!=='object'||Array.isArray(row))return null;
      return row.n===1?true:row.n===0?false:null;
    }catch{return null;}
  }
  const requiredGame=['tierIndex','questTrade','shinyTradeOk','reached','tradeBlock','tradeFee','tradePreview','regOf','groupOf','onSideWild','walletMoney'];
  function interfaceMissing(ns){
    return [...requiredGame.filter(k=>typeof ns?.Game?.[k]!=='function').map(k=>'Game.'+k),
      ...['caps','tier'].filter(k=>typeof ns?.WorldTrade?.[k]!=='function').map(k=>'WorldTrade.'+k)];
  }
  function targetQualified(g,save,id){
    try{
      const d=g.DEX?.[id];if(!d)return null;
      if(d.unique||d.legendary||d.mythical||d.mega)return false;
      const checks=[normalCaught(g,save,id),g.reached(id),g.questTrade(id,true),g.shinyTradeOk(id)];
      if(save.link){if(!['from','to'].includes(save.link.side))return null;checks.push(g.onSideWild(id,save.link.side));}
      return checks.includes(false)?false:checks.every(x=>x===true)?true:null;
    }catch{return null;}
  }
  // Game-native market hours use a UTC timestamp. Return only read-only metadata, not a probability.
  function marketSnapshot(ns,at,verified){
    if(typeof at!=='number'||!Number.isFinite(at))return null;
    const world=ns.WorldTrade,config=ns.CONFIG.WORLD_TRADE,hour=3600000,start=Math.floor(at/hour)*hour;
    const finite=n=>typeof n==='number'&&Number.isFinite(n);
    const moodAt=t=>{try{const level=world.moodLevel(t),speed=world.speed(t),mood=world.mood(t);
      if(!Number.isInteger(level)||level<0||level>3||!finite(speed)||speed<=0||!finite(mood)||mood<=0)return null;
      const golden=Array.isArray(config.SHINY_GOLDEN)&&config.SHINY_GOLDEN.includes(new Date(t).toISOString().slice(0,13));
      return{start:Math.floor(t/hour)*hour,level,speed,mood,golden};}catch{return null;}};
    const market=moodAt(at);if(!market)return null;
    market.at=at;market.end=start+hour;market.future=ns.Clock?.sure===true?Array.from({length:6},(_,i)=>moodAt(start+(i+1)*hour)):[];
    if(Array.isArray(config.SHINY_TICK))market.listing={verified,life:config.SHINY_LIFE,jitter:config.JITTER,tick:config.SHINY_TICK,min:config.SHINY_MIN,slow:config.SHINY_SLOW,first:config.SHINY_TICK_FIRST,floor:config.SHINY_TICK_P,decay:config.SHINY_TICK_DECAY,target:config.SHINY_TARGET,after:config.SHINY_AFTER};
    return market;
  }
  // Unknown picker eligibility makes all same-species/level identities ambiguous, not just the defective row.
  function pickerCounts(game,save,raw,last,onSide){
    const counts=new Map(),unknown=new Set(),pension=new Set(save.pension.mons.map(x=>x.mon));let failures=0;
    for(const {mon,pc} of raw){
      if(!mon.shiny||mon.fav||!pc&&!pension.has(mon))continue;const key=mon.id+':'+mon.level;
      try{const d=game.DEX[mon.id],eligible=pc?game.tradeBlock(mon,{last})===null:d&&!d.unique&&!d.legendary&&!d.mythical&&!d.mega&&game.questTrade(mon.id,true)===true&&game.shinyTradeOk(mon.id)===true;
        if(eligible&&onSide(mon.id)&&(!save.link||game.groupOf(game.regOf(mon))===save.link.side))counts.set(key,(counts.get(key)||0)+1);
      }catch{unknown.add(key);failures++;}
    }
    for(const key of unknown)counts.delete(key);return{counts,failures};
  }
  function maySend(v,m,mode,{fresh=false}={}){
    if(!m||!m.shiny||m.fav||m.lent||trained(m)||v.save.team?.includes(m.uid)||(v.save.road||[]).includes(m.uid)||stockPolicy()?.protectedUse(v.save,m))return false;
    const p=stockPolicy();if(!p)return mode!=='singleton'&&stockOf(v.save).filter(x=>x.shiny&&!x.lent&&x.id===m.id).length>1;
    const count=p.copies(v.save,m.id);
    return mode==='singleton'?count===1&&p.nativeEligible(v.ns,v.save,m,{fresh}):count>1;
  }
  function collectionProof(v,give,receive,strict=false){
    if(strict)return JSON.stringify([Object.keys(v.save.dex||{}).filter(n=>v.save.dex[n]?.shiny).sort(),stockOf(v.save).filter(m=>m.shiny).map(m=>[m.uid,m.id,!!m.lent,m.reg]).sort(),[v.save.tradeOut,...(v.save.worldOuts||[])].filter(o=>o?.mon?.shiny).map(o=>[o.id,o.mon.uid,o.want,o.no??null,o.ready??null]).sort()]);
    // This inexpensive fingerprint is taken only before preparing and once at
    // the final consent click. Unrelated captures do not invalidate a prepared order.
    const e=v.ns.EVOLUTIONS||{},family=new Set([give,receive]);let changed=true;
    while(changed){changed=false;for(const [id,list] of Object.entries(e)){if(!Array.isArray(list))continue;for(const {to} of list)if(family.has(+id)||family.has(to)){for(const n of [+id,to])if(positive(n)&&!family.has(n)){family.add(n);changed=true;}}}}
    return JSON.stringify([[...family].sort((a,b)=>a-b).map(n=>[n,!!v.save.dex?.[n]?.shiny]),stockOf(v.save).filter(m=>m.shiny&&family.has(m.id)).map(m=>[m.uid,m.id,!!m.lent]).sort(),
      [v.save.tradeOut,...(v.save.worldOuts||[])].filter(o=>o?.mon?.shiny&&family.has(o.want)).map(o=>[o.mon.uid,o.want,o.no??null]).sort()]);
  }
  const validId=x=>typeof x==='string'&&/^world-(?:from-|to-)?[\w:-]+$/.test(x);
  const key=s=>JSON.stringify([s.kind==='instant'?'accept':s.kind,s.uid,s.give,s.want,s.receive,s.tier,s.fee,s.walletKey,s.offerId||null,s.stockMode||'duplicate']);
  // Native posting consumes one total slot and one shiny slot. Both legacy tradeOut
  // and worldOuts occupy slots until settlement, even across the Paris day boundary.
  function shinyPostSlots(config,outs){
    if(!positive(config?.OFFERS)||!Array.isArray(outs))return null;
    const shiny=config.SHINY_OFFERS;if(shiny&&!positive(shiny))return null;
    return Math.max(0,Math.min(config.OFFERS-outs.length,shiny?shiny-outs.filter(o=>o?.mon?.shiny).length:Infinity));
  }
  // Calling Game.roadLastUid() invokes activeTeam(), which normalizes save.road in place.
  // Supply the explicit 'last' argument; never offer a member of the active road roster.
  function readOnlyLast(save){if(root.PCG_NURSERY_CYCLE?.independentTower({adv:save.adv||{},save}))return null;const roster=Array.isArray(save.road)&&save.road.length?save.road:save.team||[];
    const live=roster.filter(uid=>{const m=save.mons.find(x=>x.uid===uid);return m&&!m.lent&&(m.hp==null||m.hp>0);});return live.length===1?live[0]:null;}
  // Native NPC successful putInMon writes the exact recipient, or, for a
  // duplicate converted to XP, increments dex[recipient].caught before saving.
  const stockOf=s=>[...(s?.mons||[]),...(s?.pension?.mons||[]).map(x=>x.mon),...(s?.under?.slots||[]).flatMap(x=>x?.mons||[])].filter(Boolean);
  const dexCount=(s,id)=>s?.dex&&s.dex[id]==null?0:nonnegative(s?.dex?.[id]?.caught)?s.dex[id].caught:null;
  function postReceived(ns,s,w,log,{allowDex=true}={}){
    if(ns?.Game?.saveFailed===true||!w||!positive(w.want)||!log||log.step!=='world-done')return false;
    const targets=new Set([w.want,w.receive].filter(positive));
    for(const id of [...targets])for(const evo of ns?.EVOLUTIONS?.[id]||[])if(evo.item==='link-cable'&&positive(evo.to))targets.add(evo.to);
    let npc=w.npc;
    if(!npc&&/^world-\d{1,16}$/.test(log.id))try{npc=ns?.WorldTrade?.trainerFor?.(w.uid+':'+w.want+':'+log.id.slice(6),w.want)?.name;}catch{}
    const prior=new Set(w.beforeOwned||[]),raw=stockOf(s);
    if(raw.some(m=>m.uid===w.uid))return false;
    if(npc&&raw.filter(m=>!prior.has(m.uid)&&m.id&&targets.has(m.id)&&m.ot===npc&&!!m.shiny===!!w.shiny&&m.level===w.level&&m.caughtAt>=log.at&&m.caughtAt<=log.at+5000).length===1)return true;
    // No individual survives a duplicate. Require an actual increment of this
    // target's native catch ledger; unrelated trades or money are not proof.
    return allowDex&&[...targets].some(id=>nonnegative(w.beforeDex?.[id])&&nonnegative(dexCount(s,id))&&dexCount(s,id)>w.beforeDex[id]);
  }
  function targetCounts(ns,s,w){
    const ids=new Set([w.want,w.receive].filter(positive));
    for(const id of [...ids])for(const evo of ns?.EVOLUTIONS?.[id]||[])if(evo.item==='link-cable'&&positive(evo.to))ids.add(evo.to);
    return Object.fromEntries([...ids].map(id=>[id,dexCount(s,id)]));
  }
  function create({getNamespace,getBuild=()=>null,getExecutionBuild=getBuild,getReadBuild=getBuild,getActualBuild=getBuild,compatReason=()=>null,context,scopeOf,sourceReady,scanReady=sourceReady,idleReason,document=root.document,now=Date.now}){
    let grant=null,pending=null,lastAction=0,lastFailure=null,observedScope=null,resetDay=null,resetAt=null;
    const watches=new Map(),receipts=new Map();
    // Count native-picker eligible copies rather than every stored same-level copy.
    // Favorited/region-blocked copies are absent from the game's picker; cultivated copies can still be visible.
    function pickerCopies(v,id,level=null){
      const {g,save}=v,last=readOnlyLast(save),side=m=>!save.link||g.groupOf(m.reg)===save.link.side&&g.onSideWild(m.id,save.link.side)===true;
      const same=m=>m?.id===id&&m.shiny===true&&(level==null||m.level===level)&&!m.fav&&side(m);
      return [...save.mons.filter(m=>same(m)&&g.tradeBlock(m,{last})===null),...(save.pension?.mons||[]).map(x=>x.mon).filter(m=>same(m)&&!g.DEX[m.id]?.unique&&!g.DEX[m.id]?.legendary&&!g.DEX[m.id]?.mythical&&!g.DEX[m.id]?.mega&&g.questTrade?.(m.id,true)===true&&g.shinyTradeOk?.(m.id)===true)];
    }
    const executionReady=()=>root.PCG_TRADE_FORECAST?.knownBuild(getExecutionBuild())===true, marketProfile=()=>getExecutionBuild()||getReadBuild()||getBuild();
    const e=c=>{const ns=getNamespace(),save=c?.save;return save&&ns?.Game?{ns,g:ns.Game,save,scope:scopeOf(save)}:null;};
    // The reviewed newer matcher uses Clock.steady; never charge for a withdrawal
    // when our real-time clock and the native clock visibly disagree.
    function withdrawalTime(ns,at){if(!['9cd34683c1','cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417'].includes(getBuild())||typeof ns?.Clock?.steady!=='function')return at;
      try{const t=ns.Clock.steady();return positive(t)&&Math.abs(at-t)<=60000?Math.max(at,t):null;}catch{return null;}}
    function snapshot(c=context(),{board=true,view=false}={}){
      const v=e(c),at=now(),marketNow=root.PCG_TRADE_FORECAST?.marketTime(v?.ns,at,marketProfile())??null;if(v?.scope&&observedScope!==v.scope){observedScope=v.scope;grant=null;pending=null;watches.clear();receipts.clear();lastFailure=null;}const base={scope:v?.scope||null,build:getActualBuild()||null,now:at,marketNow,day:dayOf(marketNow??at),resetAt:null,ready:false,reason:'等待游戏交换数据',slots:null,wallets:{},quotas:[],owned:[],offers:[],orders:[],logs:[],board:[],boardReady:false,boardReason:null,boardState:'loading',executionReady:executionReady(),withdrawSupported:root.PCG_TRADE_FORECAST?.knownBuild(getBuild())===true,withdrawReason:compatReason(),immediate:[],receipts:v?.scope===observedScope?[...receipts.values()]:[],phase:pending?.phase||'idle',unsubmitted:lastFailure};
      if(!v||v.ns.CONFIG?.WORLD_TRADE?.ON!==true)return base;if(marketNow==null){base.reason='等待游戏时钟同步';return base;}
      const {ns,g,save}=v,w=ns.WorldTrade,day=base.day;
      if(resetDay!==day||!positive(resetAt)||marketNow>=resetAt){let lo=Math.floor(marketNow/1000),hi=lo+26*3600;while(hi-lo>1){const m=Math.floor((lo+hi)/2);if(dayOf(m*1000)===day)lo=m;else hi=m;}resetDay=day;resetAt=hi*1000;}
      base.resetAt=resetAt;
      if(!Array.isArray(save.mons)||!Array.isArray(save.team)||!Array.isArray(save.pension?.mons)||save.worldOuts!=null&&!Array.isArray(save.worldOuts)){base.reason='原生交换库存或市场接口待核实';const missing=interfaceMissing(ns);if(missing.length)base.interfaceIssue=missing;return base;}
      const raw=[...save.mons,...save.pension.mons.map(p=>p.mon),...(save.under?.slots||[]).flatMap(s=>s?.mons||[])].filter(Boolean),team=new Set([...save.team,...(Array.isArray(save.road)?save.road:[])]);
      const outs=[save.tradeOut,...(save.worldOuts||[])].filter(Boolean),caps=(()=>{try{return w?.caps?.();}catch{return null;}})(),count=root.PCG_TRADE_FORECAST.usedCounts(save,day,typeof ns.Clock?.steady==='function');
      const walletOf=mon=>{if(typeof g.groupOf!=='function'||typeof g.walletMoney!=='function')return null;const nativeKey=g.groupOf(mon.reg);if(typeof nativeKey!=='string'&&!Number.isSafeInteger(nativeKey))return null;const walletKey=String(nativeKey);if(Object.hasOwn(base.wallets,walletKey))return walletKey;const balance=g.walletMoney(nativeKey);if(!nonnegative(balance))return null;base.wallets[walletKey]=balance;return walletKey;};
      // Preserve all individual identities for settlement evidence, including pension and underground.
      if(view){for(const m of raw)walletOf(m);}else base.owned=raw.map(m=>({uid:m.uid,id:m.id,shiny:m.shiny===true,level:m.level,region:m.reg,walletKey:walletOf(m),traded:!!m.ot,caughtAt:m.caughtAt||null}));base.trades=nonnegative(save.stats?.trades)?save.stats.trades:null;base.dexCaught=!view&&save.dex?Object.fromEntries(Object.entries(save.dex).map(([id,d])=>[id,nonnegative(d?.caught)?d.caught:null])):null;base.taken=view?[]:(save.worldTaken||[]).map(t=>t.id).filter(validId);
      if(new Set(raw.map(m=>m.uid)).size!==raw.length||raw.some(m=>typeof m.uid!=='string'||!positive(m.id))){base.reason='库存个体身份待核实';return base;}
      base.offers=outs.map(o=>{
        let receive=null;if(o.mon?.shiny&&positive(o.want)&&positive(o.mon.level)&&typeof g.tradePreview==='function')try{
          const p=g.tradePreview(o.want,true,o.reg||o.mon.reg,undefined,o.mon.level);if(p?.dup===false&&positive(p.id))receive=p.id;
        }catch{}
        const tier=o.mon&&g.tierIndex?.(o.mon.id),speedReturn=root.PCG_TRADE_FORECAST?.speedyReturn(o,w,getBuild(),withdrawalTime(ns,at),tier)===true;
        return{id:o.id,uid:o.mon?.uid,giveUid:o.mon?.uid,give:o.mon?.id,want:o.want,receive,fee:o.paid??0,paid:o.paid??0,walletKey:o.mon&&walletOf(o.mon),region:o.reg||o.mon?.reg,shiny:o.mon?.shiny===true,no:o.no??null,world:o.world===true,day:o.day||day,ready:o.ready||null,expires:o.expires||null,level:o.mon?.level,tier,demand:Number.isInteger(o.dem)?o.dem:null,speedReturn};
      });
      base.orders=base.offers;
      base.logs=view?[]:(save.tradeLog||[]).map(l=>({at:l.at,id:l.tid,orderId:l.tid,uid:l.uid,give:l.id,shiny:!!l.shiny,step:l.step}));
      base.slots=shinyPostSlots(ns.CONFIG.WORLD_TRADE,outs);
      const missing=interfaceMissing(ns);if(missing.length)base.interfaceIssue=missing;
      if(ns.Clock?.sure!==true||!Array.isArray(caps)||caps.length!==3||!Array.isArray(count)||count.length!==3||!count.every(nonnegative)||!caps.every(positive)){base.reason='今日交换额度或游戏时钟待核实';return base;}
      if(typeof w.tier!=='function'){base.interfaceIssue=['WorldTrade.tier'];base.reason='当前游戏版本无法核实交换资格，已暂停新交易';return base;}
      base.quotas=caps.map((cap,tier)=>{const reserved=(save.worldOuts||[]).filter(o=>o.mon?.shiny&&(!o.day||o.day===day)&&w.tier(o.mon.id)===tier).length;return{tier,cap,used:count[tier],reserved,available:Math.max(0,cap-count[tier]-reserved)};});
      if(missing.length){base.reason='当前游戏版本无法核实交换资格，已暂停新交易';return base;}
      if(!save.dex||typeof save.dex!=='object'||Array.isArray(save.dex)){base.reason='等待交换图鉴同步';return base;}
      const blocked=sourceReady(c)!==true?'等待游戏同步':idleReason(c);
      base.reason=blocked||(!ns.CONFIG.WORLD_TRADE.SHINY_ONLINE?'当前闪光市场未开放':save.tradeIn||save.tradeSettle?'等待原生交换结算':null);
      base.ready=!base.reason;
      if(board)try{
        const last=readOnlyLast(save),onBoard=ns.App?.current==='trade'&&!!document.querySelector?.('#screen-trade.active [data-ot-tab="1"].on')&&!!document.querySelector?.('#screen-trade.active #ot-offers');
        const dexNames=new Map();for(const [id,d] of Object.entries(g.DEX||{})){const n=text(d?.name);if(n){if(dexNames.has(n))dexNames.set(n,null);else dexNames.set(n,+id);}}
        const identity=box=>{if(!box||box.classList?.contains('unknown')||!box.querySelector?.('.shiny-ico'))return null;return dexNames.get(text(box.title))||null;};
        const listed=new Map();for(const tile of all(document,'#screen-trade.active .ot-tile[data-oid]:not(.off):not(.wait):not(.ot-gone)')){
          const offerId=tile.dataset?.oid,give=identity(one(tile,'.ot-box.give')),want=identity(one(tile,'.ot-box.get'));
          if(active(tile)&&validId(offerId)&&positive(give)&&positive(want))listed.set(offerId,{offerId,give,want});
        }
        // Board is the native deterministic metadata cache used by the trade screen. Never access its lazy give_mon getter.
        // A matching rendered native group/tile is required before execution, not a generated prediction.
        let market=null,quoteFailed=false;
        if(typeof w.board==='function'&&Array.isArray(ns.STORY?.REGIONS)&&typeof g.regionOfDex==='function'&&typeof g.questTrade==='function'&&typeof g.shinyTradeOk==='function'){
          try{
            const view=save.link?.side||'all',side=id=>!save.link||g.onSideWild(id,view)===true;
            const regs=[...new Set(ns.STORY.REGIONS.filter(r=>r.open&&r.dex?.length).map(r=>g.regionOfDex(r.dex[0])))];
            const eligible=save.mons.filter(m=>g.tradeBlock(m,{last})===null&&(!save.link||g.groupOf(m.reg)===view&&side(m.id)));
            for(const {mon:m} of save.pension.mons){const d=g.DEX[m?.id];if(m&&d&&!d.unique&&!d.legendary&&!d.mythical&&!d.mega&&!m.fav&&g.questTrade(m.id,!!m.shiny)===true&&(!m.shiny||g.shinyTradeOk(m.id)===true)&&(!save.link||g.groupOf(m.reg)===view&&side(m.id)))eligible.push(m);}
            const ok=id=>{const d=g.DEX[id];return !!d&&!d.legendary&&!d.mythical&&!d.unique&&!d.mega&&side(id)&&(g.questTrade(id,false)===true||ns.CONFIG.SOLO&&(ns.CONFIG.ONLINE_TRADE?.QUEST||[]).includes(id)&&!(ns.CONFIG.PENSION?.ONE_ONLY||[]).includes(id)&&save.dex?.[id]?.n!==1);};
            const rows=w.board({regs,view,ok,mine:[...new Set(eligible.map(m=>m.id))],mineShiny:[...new Set(eligible.filter(m=>m.shiny).map(m=>m.id))],wish:save.tradeWish||[],left:id=>base.quotas[w.tier(id)]?.available??0,now:marketNow});
            if(Array.isArray(rows)){const taken=new Set((save.worldTaken||[]).map(t=>t.id));market=[];const ids=new Set(eligible.filter(m=>m.shiny===true).map(m=>m.id));
              for(const o of rows)try{
                if(o?.fake!==true||o.world!==true||o.give_shiny!==true||taken.has(o.id)||!(Date.parse(o.expires_at)>marketNow)||!validId(o.id)||!positive(o.give_id))continue;
                if(positive(o.want_id)){market.push({offerId:o.id,give:o.want_id,want:o.give_id});continue;}
                // Native open-want offer: same rarity, not owned by this NPC, and minimum shiny score if specified.
                if(o.want_id!==0||!Array.isArray(o.have)||!o.have.every(positive)||o.min!=null&&((!Number.isFinite(o.min)||o.min<0)||o.min>0&&typeof w.shinyScore!=='function'))continue;
                for(const id of ids)if(!o.have.includes(id)&&g.tierIndex(id)===g.tierIndex(o.give_id)&&(!o.min||Number.isFinite(w.shinyScore(id))&&w.shinyScore(id)>=o.min))market.push({offerId:o.id,give:id,want:o.give_id,openWant:true});
              }catch{quoteFailed=true;}base.boardReady=true;}
          }catch{market=null;/* rendered exact offers remain available, no false complete flag */}
        }
        if(!market){market=onBoard?[...listed.values()]:[];base.boardReady=onBoard&&market.length>0;if(!base.boardReady)base.boardReason=onBoard?'原生市场订单尚未展开或读取失败':'等待原生异色市场页面就绪';}
        const byGive=new Map(),copies=new Map(),pickable=new Map();
        for(const m of raw)if(m?.shiny)copies.set(m.id,(copies.get(m.id)||0)+1);
        for(const m of save.mons)try{if(m.shiny&&!m.fav&&!trained(m)&&!m.lent&&!team.has(m.uid)&&!stockPolicy()?.protectedUse(save,m)&&g.tradeBlock(m,{last})===null){if(!byGive.has(m.id))byGive.set(m.id,[]);byGive.get(m.id).push(m);}}catch{quoteFailed=true;}
        for(const {offerId,give,want,openWant} of market){
          if(give===want)continue;
          const caught=targetQualified(g,save,want);
          if(caught===null){quoteFailed=true;continue;}
          if(!caught)continue;
          let tier;try{tier=g.tierIndex(give);if(tier!==g.tierIndex(want))continue;}catch{quoteFailed=true;continue;}
          for(const mon of byGive.get(give)||[])try{
            const pickKey=give+':'+mon.level;if(!pickable.has(pickKey))pickable.set(pickKey,pickerCopies(v,give,mon.level).length===1);
            if(!pickable.get(pickKey))continue; // impossible to select this exact UID in the native picker
            const fee=Math.round(g.tradeFee(mon)/2),walletKey=walletOf(mon),receive=g.tradePreview(want,true,g.regOf(mon),undefined,mon.level);
            if(!positive(fee)||!walletKey||!receive||receive.dup!==false||!positive(receive.id))continue;
            base.board.push({offerId,openWant:!!openWant,uid:mon.uid,give,want,receive:receive.id,tier,fee,level:mon.level,walletKey,region:mon.reg,copyCount:copies.get(give),autoEligible:true});
          }catch{quoteFailed=true;}
        }
        if(quoteFailed){base.boardReason='部分原生 NPC 订单资格或报价读取异常，待核实';base.boardState='partial';if(!base.board.length)base.boardReady=false;}
        else base.boardState=base.boardReady?(base.board.length?'ready':'empty'):'loading';
      }catch{base.board=[];base.boardReady=false;base.boardReason='原生 NPC 订单读取异常，请核对游戏版本或重新扫描';base.boardState='error';}
      base.immediate=base.board;
      return base;
    }
    // The native terminal log lacks requested species, price, and wallet. A UID
    // alone can recur on later attempts. For an unbound legacy post recover only
    // an unambiguous receipt with an independent native recipient witness.
    function inPostWindow(w,id){if(typeof id!=='string'||!/^world-\d{1,16}$/.test(id))return false;
      const posted=Number(id.slice(6)),start=positive(w.startedMarket)?w.startedMarket:marketProfile()==='c66a5bfb29'?w.started:null;
      return positive(start)&&posted>=start&&posted<=start+45000;}
    function settledPostId(w,s,v){
      const prior=new Set(w.beforeIds),ids=new Set(s.logs.filter(l=>l.uid===w.uid&&l.give===w.give&&l.shiny&&l.at>=w.started&&l.at<=s.now&&!prior.has(l.id)&&/^world-\d{1,16}$/.test(l.id)).map(l=>l.id));
      if(ids.size!==1)return null;
      const id=[...ids][0],tail=s.logs.filter(l=>l.id===id&&l.uid===w.uid).at(-1);
      if(!inPostWindow(w,id)||!tail||tail.at<w.started||tail.at>s.now||tail.step!=='world-done')return null;
      return postReceived(v.ns,v.save,{...w,shiny:true},tail,{allowDex:false})?id:null;
    }
    function observe(c=context(),request={}){
      const s=snapshot(c,{board:request.settlementOnly!==true,view:request.scanView===true});if(request.scanView===true)return s;const v=e(c);if(!v||!positive(s.marketNow)||!Array.isArray(s.taken))return s;
      // Recovery is read-only. Require exact saved account/order evidence and a durable pre-action baseline; never re-submit unknown work.
      for(const r of (Array.isArray(request.recover)?request.recover.slice(0,20):[])){
        if(r.scope!==s.scope||!['post','accept'].includes(r.kind)||typeof r.uid!=='string'||!positive(r.give)||!positive(r.want)||!positive(r.receive)||!positive(r.level)||!positive(r.fee)||!positive(r.started)||r.started>s.now||!Array.isArray(r.beforeOwned)||r.beforeOwned.length>20000||!Array.isArray(r.beforeTaken)||!Array.isArray(r.beforeIds)||!nonnegative(r.beforeTrades)||typeof r.walletKey!=='string')continue;
        const nativeId=r.orderId||r.offerId;
        if(watches.has(key(r))||receipts.has(nativeId))continue;
        const exact=o=>o.uid===r.uid&&o.give===r.give&&o.want===r.want&&o.fee===r.fee&&o.walletKey===r.walletKey;
        const open=s.offers.find(o=>exact(o)&&(nativeId?o.id===nativeId:inPostWindow(r,o.id))&&!r.beforeIds.includes(o.id));
        const known=r.kind==='post'?open?.id||nativeId||settledPostId(r,s,v):r.offerId;
        if(!validId(known)||receipts.has(known)||r.beforeIds.includes(known))continue;
        if(r.kind==='post'&&!open&&!s.logs.some(l=>l.id===known&&l.uid===r.uid&&l.give===r.give&&l.at>=r.started))continue;
        if(r.kind==='accept'&&(!s.taken.includes(known)||r.beforeTaken.includes(known)))continue;
        watches.set(key(r),{...r,key:key(r),orderId:known,charged:true,beforeOwned:new Set(r.beforeOwned),beforeTaken:new Set(r.beforeTaken),beforeIds:new Set(r.beforeIds)});
      }
      for(const [id,w] of watches){
        if(w.scope!==s.scope)continue;
        const offer=s.offers.find(o=>o.uid===w.uid&&o.give===w.give&&o.want===w.want&&o.fee===w.fee&&o.walletKey===w.walletKey&&(w.orderId?o.id===w.orderId:inPostWindow(w,o.id)));
        if(w.kind==='post'&&offer?.id&&!w.orderId&&!w.beforeIds.has(offer.id)){w.orderId=offer.id;w.offer=offer;w.charged=true;}
        if(w.kind==='post'&&offer){const native=[v.save.tradeOut,...(v.save.worldOuts||[])].find(o=>o?.id===offer.id);if(native?.npc?.name)w.npc=native.npc.name;if(!s.logs.some(l=>l.id===offer.id&&l.uid===w.uid&&l.at>=w.started))w.beforeDex=targetCounts(v.ns,v.save,w);}
        if(w.kind==='post'&&!w.orderId&&!offer){w.orderId=settledPostId(w,s,v);if(w.orderId)w.charged=true;}
        const nativeId=w.orderId||w.offerId;
        if(!nativeId)continue;
        const log=s.logs.filter(l=>l.id===nativeId&&l.uid===w.uid&&l.give===w.give&&l.shiny&&l.at>=w.started).at(-1);
        if(v.g.saveFailed===true||w.kind==='post'&&s.offers.some(o=>o.id===nativeId))continue; // Never settle while even a partially updated copy of this order remains live.
        const owned=s.owned.some(m=>m.uid===w.uid&&m.id===w.give&&m.shiny);
        const taken=w.kind==='accept'&&(v.save.worldTaken||[]).some(t=>t.id===nativeId)&&!w.beforeTaken.has(nativeId);
        const terminal=log&&['world-back','world-withdraw','world-fail','world-none','world-cap'].includes(log.step);
        let outcome=null,refunded=0,charged=w.fee;
        if(w.kind==='post'&&!offer&&terminal){outcome=log.step==='world-withdraw'?'withdrawn':'restored';if(['world-back','world-fail','world-none','world-cap'].includes(log.step))refunded=w.fee;}
        if(!owned&&v.g.saveFailed!==true&&(taken||w.kind==='post'&&!offer&&postReceived(v.ns,v.save,{...w,shiny:true},log,{allowDex:![...watches.values()].some(other=>other!==w&&other.kind==='post'&&other.want===w.want)})))outcome='success'; // native exact settlement also covers concurrent trades and incoming XP
        // Fake NPC immediate offers settle synchronously after the native confirm promise.
        // No taken ID + the same UID + same wallet and trade count after the dialog closed prove no net trade.
        // Do not infer a refund amount or replay the instant order; recovered/reloaded watches cannot use this proof.
        if(!outcome&&w.kind==='accept'&&w.liveConfirm===true&&s.now-w.started>=3000&&s.ready&&!hasModal()&&v.ns.App?.current==='trade'&&!taken&&owned&&nonnegative(w.beforeTrades)&&s.trades===w.beforeTrades&&nonnegative(w.walletBefore)&&s.wallets[w.walletKey]===w.walletBefore&&!s.offers.some(o=>o.uid===w.uid)&&!v.save.tradeIn&&!v.save.tradeSettle){outcome='failed';charged=0;}
        if(outcome){receipts.set(nativeId,{id:nativeId,orderId:nativeId,uid:w.uid,give:w.give,want:w.want,fee:w.fee,walletKey:w.walletKey,charged,refunded,outcome,at:s.now,nativeSettlement:!!terminal,retryable:owned&&outcome!=='success'&&(['world-back','world-fail'].includes(log?.step)||log?.step==='world-withdraw'&&w.withdrawSubmitted===true)});if(grant?.scope===w.scope){grant.spent=Math.max(0,grant.spent-(w.fee-charged+refunded));if(outcome!=='success')grant.loss+=charged-refunded;}watches.delete(id);}
      }
      s.receipts=[...receipts.values()];s.receipt=s.receipts.at(-1)||null;s.phase=pending?.phase||'idle';s.unsubmitted=lastFailure;return s;
    }
    function arm(r,c=context()){
      const s=observe(c,{settlementOnly:true});
      if(!s.ready||r.scope!==s.scope||r.day!==s.day||r.resetAt!==s.resetAt||!Array.isArray(r.steps||r.plan?.steps)||!nonnegative(r.maxCost??r.plan?.maxCost))return {called:false,reason:s.reason||'交换授权待核实'};
      const steps=r.steps||r.plan.steps, maxCost=r.maxCost??r.plan.maxCost;
      if(steps.length<1||steps.length>20||steps.some(x=>!['accept','instant','post'].includes(x.kind)||typeof x.uid!=='string'||!positive(x.give)||!positive(x.want)||!positive(x.receive)||![0,1,2].includes(x.tier)||!positive(x.fee)||typeof x.walletKey!=='string'))return{called:false,reason:'交换名单不完整'};
      if(!executionReady()&&!(r.allowCancel===true&&r.speedMode===true&&s.withdrawSupported&&steps.some(j=>j.kind==='post'&&s.offers.some(o=>o.uid===j.uid&&o.give===j.give&&o.want===j.want&&o.fee===j.fee&&o.walletKey===j.walletKey))))return {called:false,reason:'新交换规则待核实，已暂停新交易'};
      const allowCancel=r.allowCancel===true&&r.speedMode===true&&s.withdrawSupported,maxLoss=nonnegative(r.maxLoss)?r.maxLoss:0,spent=r.spent??0,loss=r.loss??0;if(!nonnegative(spent)||spent>maxCost||!nonnegative(loss)||loss>maxLoss||loss>spent||allowCancel&&maxLoss<=0)return{called:false,reason:'交换预算核对失败'};const signature=JSON.stringify([r.scope,s.day,s.resetAt,steps.map(key),maxCost,allowCancel,maxLoss]);
      if(grant?.signature===signature)return{called:true,scope:s.scope};
      if(pending||grant&&watches.size)return{called:false,reason:'原生交换仍在等待确认'};
      grant={scope:s.scope,day:s.day,resetAt:s.resetAt,signature,keys:new Set(steps.map(key)),maxCost,maxLoss,allowCancel,spent,loss};return{called:true,scope:s.scope};
    }
    function stop(reason,skip=false){if(pending){const box=modal();if(box&&box===pending.ownBox){const close=one(box,'button.dc-x');if(active(close))close.click();}lastFailure={scope:pending.scope||grant?.scope,uid:pending.uid,kind:pending.kind,offerId:pending.offerId,token:pending.token,reason,skip};pending=null;}return {called:false,notSubmitted:true,reason,skip};}
    function disarm(){const p=pending,scope=grant?.scope;stop('停止');grant=null;const failure=lastFailure;lastFailure=null;return{called:true,notSubmitted:!!p||!!failure,scope:scope||failure?.scope,uid:p?.uid||failure?.uid,kind:p?.kind||failure?.kind,offerId:p?.offerId||failure?.offerId,token:p?.token||failure?.token};}
    const modal=()=>one(document,'#modal-root.open > .modal.ot-dlg');
    const hasModal=()=>!!document.querySelector?.('#modal-root.open');
    function withdrawalProof(v,r,s){
      if(!v||!grant?.allowCancel||v.scope!==grant.scope||r.scope!==grant.scope||s.day!==grant.day||s.resetAt!==grant.resetAt||
        !positive(s.marketNow)||s.marketNow+5*60000>=grant.resetAt||![0,1].includes(r.tier)||grant.loss+r.fee>grant.maxLoss||grant.spent+r.fee>grant.maxCost||
        !grant.keys.has(key({...r,kind:'post',offerId:null}))||!(s.wallets[r.walletKey]>=r.fee))return null;
      const w=[...watches.values()].find(x=>x.orderId===r.offerId&&x.uid===r.uid&&x.give===r.give&&x.want===r.want&&x.fee===r.fee&&x.walletKey===r.walletKey);
      const o=(v.save.worldOuts||[]).find(x=>x.id===r.offerId&&x.mon?.uid===r.uid&&x.mon.id===r.give&&x.want===r.want&&x.paid===r.fee);
      const q=s.quotas.find(x=>x.tier===r.tier);
      if(!w||!o||v.g.tierIndex(o.mon.id)!==r.tier||o.day!==grant.day||String(v.g.groupOf(o.mon.reg))!==r.walletKey||
        root.PCG_TRADE_FORECAST?.speedyReturn(o,v.ns.WorldTrade,getBuild(),withdrawalTime(v.ns,now()),v.g.tierIndex(o.mon.id))!==true||
        !q||!nonnegative(q.reserved)||q.reserved<1||q.cap-q.used-q.reserved+1<=0)return null;
      const preview=v.g.tradePreview(o.want,true,o.reg||v.g.regOf(o.mon),undefined,o.mon.level);
      if(preview?.dup!==false||preview.id!==r.receive)return null;
      return {o,w};
    }
    function tick(r,c=context()){
      const p=pending;if(!p||!grant)return {called:false,notSubmitted:true,reason:lastFailure?.reason||'没有待填单'};
      if(p.kind!=='withdraw'&&!executionReady())return stop('新交换规则已变化，本笔未提交');
      if(r.scope!==grant.scope||!positive(r.action)||r.action<=lastAction)return {called:false,reason:'原生填单序号待核实'};lastAction=r.action;
      const v=e(c),t=root.PCG_TRADE_FORECAST?.marketTime(v?.ns,now(),marketProfile());if(!v||v.scope!==grant.scope||!positive(t)||t>=grant.resetAt)return stop('交换账号或日期已变化');
      if(now()>p.until)return stop('填单未完成，已跳过本笔',true);
      if(document.hidden||sourceReady(c)!==true||idleReason(c))return {called:true,phase:p.phase};
      const {g,save}=v;
      if(p.kind==='withdraw'){
        const verified=withdrawalProof(v,p,snapshot(c,{board:false}));
        if(!verified||p.collectionProof!==collectionProof(v,p.give,p.receive,p.strictBonus===true))return stop('省时撤单条件已变化，等待原生退回',true);
        if(p.phase==='withdrawListing'){
          const b=all(document,'#screen-trade.active [data-wd]').find(x=>x.dataset?.wd===p.offerId);
          if(active(b)){p.phase='withdrawConfirm';p.confirmAt=now();b.click();p.ownBox=modal();}
          return{called:true,phase:p.phase};
        }
        const box=modal(),b=one(box,'button.danger'),give=one(box,'.ot-box.give');
        if(box&&active(b)&&text(give?.title)===text(g.DEX[p.give]?.name)&&give?.querySelector?.('.shiny-ico')){
          if(p.ownBox&&box!==p.ownBox)return stop('撤单确认窗口已改变',true);
          if(!p.ownBox){p.ownBox=box;p.confirmAt=now();return{called:true,phase:p.phase};}
          if(now()-p.confirmAt>=900){verified.w.withdrawSubmitted=true;pending=null;b.click();return{called:true,phase:'submitted'};}
        }
        return{called:true,phase:p.phase};
      }
      const m=save.mons.find(x=>x.uid===p.uid);
      if(!m||m.id!==p.give||!m.shiny||m.fav||m.lent||trained(m)||save.team?.includes(m.uid)||(save.road||[]).includes(m.uid)||stockPolicy()?.protectedUse(save,m)||g.tradeBlock(m,{last:readOnlyLast(v.save)})!==null){return stop('交换精灵已变化',true);}
      if(p.phase==='postListing'){
        if(!document.querySelector?.('#screen-trade.active [data-ot-tab="1"].on'))return{called:true,phase:p.phase};
        const button=one(document,'#screen-trade.active .ot-box.get.add')||one(document,'#screen-trade.active #ot-post');
        if(active(button)){p.phase='target';button.click();}
        return{called:true,phase:p.phase};
      }
      if(p.phase==='listing'){
        const tile=all(document,'#screen-trade.active .ot-tile[data-oid]:not(.off):not(.wait):not(.ot-gone)').find(t=>t.dataset?.oid===p.offerId);
        if(active(tile)){const give=one(tile,'.ot-box.give'),get=one(tile,'.ot-box.get');
          if((p.openWant?!give?.classList?.contains('any'):text(give?.title)!==text(g.DEX[p.give]?.name))||text(get?.title)!==text(g.DEX[p.want]?.name)||!give?.querySelector?.('.shiny-ico')||!get?.querySelector?.('.shiny-ico'))return stop('即时订单已变化，跳过本笔',true);
          p.phase='individual';tile.click();
        }
        return{called:true,phase:p.phase};
      }
      const box=modal();if(box){
        const get=cell=>one(cell,'.ot-box.get'),give=cell=>one(cell,'.ot-box.give');
        const named=(cell,kind,id)=>{const b=kind==='get'?get(cell):give(cell);return b&&text(b.title)===text(g.DEX[id]?.name)&&b.querySelector?.('.shiny-ico');};
        if(box.classList?.contains('ot-pickdlg')){
          const cells=all(box,'.ot-cell:not(.ot-wait):not(.ot-fav)');
          // Native picker has no UID attribute. Only select when exactly one same-species physical individual exists among PC/pension.
          const others=pickerCopies(v,p.give,p.level);
          if(p.phase==='individual'&&named(box,'get',p.want))p.ownBox=box;
          const wantCells=cells.filter(x=>named(x,'get',p.want)),giveCells=cells.filter(x=>named(x,'give',p.give)&&Number(text(x.querySelector('.ot-cell-l')?.textContent).match(/\d+\s*$/)?.[0])===p.level);
          const candidate=p.kind==='post'&&p.phase==='target'&&wantCells.length===1?wantCells[0]:p.phase==='individual'&&others.length===1&&others[0].uid===p.uid&&giveCells.length===1?giveCells[0]:null;
          if(candidate&&active(candidate)){p.ownBox=box;p.phase=p.phase==='target'?'individual':'confirm';candidate.click();}
          else if(cells.length){return stop('同种同等级精灵无法区分，跳过本笔',true);}
        }else if(p.phase==='confirm'||p.kind==='accept'&&p.phase==='individual'){
          // The native confirmation displays exact price; we retain it as the last boundary if the picker cannot prove a UID.
          if(p.kind==='accept'&&p.phase==='individual'){
            // Native go bypasses picker when only one eligible individual; do not assume it chose our UID if others exist.
            const same=pickerCopies(v,p.give);
            if(same.length!==1||same[0].uid!==p.uid){return stop('交换个体无法确认，跳过本笔',true);}
          }
          const buttons=all(box,'button.primary').filter(active),button=buttons.length===1?buttons[0]:null;
          const price=text(button?.textContent).match(/([\d\s,.\u00a0\u202f]+)\s*₽/);
          if(box!==p.confirmBox){p.confirmBox=box;p.confirmAt=now();return{called:true,phase:p.phase};}
          if(button&&price&&Number(price[1].replace(/[^0-9]/g,''))===p.fee&&now()-p.confirmAt>=900&&g.walletMoney(g.groupOf(m.reg))>=p.fee){
            const latest=snapshot(c,{board:p.kind==='accept'}),preview=g.tradePreview(p.want,true,g.regOf(m),undefined,m.level);
            if(!maySend(v,m,p.stockMode||'duplicate',{fresh:true})||p.collectionProof!==collectionProof(v,p.give,p.receive,p.strictBonus===true))return stop('交换库存或图鉴已变化，未提交本笔',true);
            if(targetQualified(g,save,p.want)!==true||!latest.ready||grant.spent+p.fee>grant.maxCost||!latest.quotas[g.tierIndex(m.id)]?.available||p.kind==='post'&&!latest.slots||Math.round(g.tradeFee(m)/2)!==p.fee||String(g.groupOf(m.reg))!==p.walletKey||preview?.dup!==false||preview.id!==p.receive)return stop('额度、余额、费用或接收目标已变化');
            if(p.kind==='post'&&(!named(box,'get',p.want)||!named(box,'give',p.give))){return stop('原生确认精灵不符，跳过本笔',true);}
            if(p.kind==='accept'){
              const bannerMatch=(kind,id)=>{const side=one(box,'.ot-bn-side.'+kind),img=one(side,'.ot-bn-mon img.art'),src=img?.getAttribute?.('src'),ui=v.ns.UI;
                return !!side?.querySelector?.('.shiny-ico')&&typeof src==='string'&&[ui?.artSrc?.(id,true),ui?.artSrc?.(id,true,true),ui?.monSrc?.(id,true)].some(x=>typeof x==='string'&&x===src);};
              if(!latest.board.some(o=>o.offerId===p.offerId&&o.uid===p.uid&&o.want===p.want&&o.receive===p.receive&&o.fee===p.fee&&o.autoEligible!==false))return stop('即时单已变更，未成交',true);
              if(!bannerMatch('give',p.give)||!bannerMatch('get',p.want))return stop('原生即时交易确认对象不符，跳过本笔',true);
            }
            grant.spent+=p.fee;p.started=now();p.startedMarket=latest.marketNow;p.liveConfirm=true;p.walletBefore=latest.wallets[p.walletKey];p.beforeTrades=latest.trades;p.beforeDex=targetCounts(v.ns,save,p);p.beforeOwned=new Set(latest.owned.map(x=>x.uid));p.beforeTaken=new Set(latest.taken);p.beforeIds=new Set(latest.offers.map(x=>x.id));watches.set(p.key,p);pending=null;button.click();return{called:true,phase:'submitted'};
          }
        }
      }

      return{called:true,phase:p.phase};
    }
    function act(r,c=context()){
      if(r.kind==='advance')return tick(r,c);
      const v=e(c),k=key(r);
      // Scan is only native navigation. It must not depend on an expensive or incomplete board/quote snapshot.
      // Actual accepts/posts/withdrawals still require the original complete, synchronized native authorization.
      if(r.kind==='open'){
        if(!v||r.scope!==v.scope||!positive(r.action)||r.action<=lastAction)return{called:false,reason:'账号或扫描请求已变化，请重新扫描'};
        if(v.ns.CONFIG?.WORLD_TRADE?.ON!==true||v.ns.CONFIG.WORLD_TRADE.SHINY_ONLINE!==true)return{called:false,reason:'当前游戏 NPC 闪光市场未开放'};
        if(hasModal()||pending)return{called:false,reason:'等待游戏弹窗或上次操作结束'};
        if(scanReady(c)!==true)return{called:false,reason:'等待游戏在线、主标签页和离线结算就绪'};
        const blocked=idleReason(c,true);if(blocked)return{called:false,reason:blocked};
        if(typeof v.ns.App?.show!=='function')return{called:false,reason:'原生交换入口暂不可用'};
        lastAction=r.action;if(v.ns.App.current!=='trade')v.ns.App.show('trade');const shinyTab=one(document,'#screen-trade.active [data-ot-tab="1"]:not(.on)');if(active(shinyTab)&&!hasModal())shinyTab.click();const opened=!!document.querySelector?.('#screen-trade.active [data-ot-tab="1"].on')&&!!document.querySelector?.('#screen-trade.active #ot-offers');return{called:true,phase:opened?'opened':'opening',...(!opened?{reason:'等待原生异色市场页面就绪'}:{})};
      }
      if(r.kind!=='withdraw'&&!executionReady())return{called:false,notSubmitted:true,reason:'新交换规则待核实，未执行'};
      const s=observe(c,{settlementOnly:r.kind!=='accept'&&r.kind!=='instant'});
      if(r.kind==='withdraw'){
        if(!s.ready||pending||hasModal()||!positive(r.action)||r.action<=lastAction)return{called:false,reason:'等待原生市场就绪'};
        if(!withdrawalProof(v,r,s))return{called:false,skip:true,reason:'省时撤单条件不满足，等待原生退回'};
        if(v.ns.App?.current!=='trade'){if(typeof v.ns.App?.show!=='function')return{called:false,skip:true,reason:'原生市场入口不可用'};v.ns.App.show('trade');return{called:false,reason:'正在打开交换市场'};}
        let b=all(document,'#screen-trade.active [data-wd]').find(x=>x.dataset?.wd===r.offerId),phase='withdrawConfirm';
        if(!active(b)){b=one(document,'#screen-trade.active [data-ot-tab="mine"]:not(.on)');phase='withdrawListing';}
        if(!active(b))return{called:false,skip:true,reason:'原生撤单入口不可用，等待免费退回'};
        lastAction=r.action;lastFailure=null;pending={...r,phase,collectionProof:collectionProof(v,r.give,r.receive,r.strictBonus===true),until:now()+30000,confirmAt:now()};b.click();if(phase==='withdrawConfirm')pending.ownBox=modal();return{called:true,phase};
      }
      if(!v||!grant||r.scope!==grant.scope||s.scope!==grant.scope||s.day!==grant.day||s.resetAt!==grant.resetAt||!s.ready||!grant.keys.has(k)||pending||!positive(r.action)||r.action<=lastAction||grant.spent+r.fee>grant.maxCost)return{called:false,reason:s.reason||'交换授权或预算待核实'};
      const kind=r.kind==='instant'?'accept':r.kind,m=v.save.mons.find(x=>x.uid===r.uid),g=v.g;
      if(hasModal()||!m||m.id!==r.give||!maySend(v,m,r.stockMode||'duplicate')||!m.shiny||m.fav||trained(m)||m.lent||v.save.team.includes(m.uid)||g.tradeBlock(m,{last:readOnlyLast(v.save)})!==null||g.tierIndex(m.id)!==g.tierIndex(r.want)||!s.quotas[g.tierIndex(m.id)]?.available||String(g.groupOf(m.reg))!==r.walletKey||Math.round(g.tradeFee(m)/2)!==r.fee||!(s.wallets[r.walletKey]>=r.fee))return{called:false,reason:'请打开原生交换页，核对精灵及额度'};
      if(targetQualified(g,v.save,r.want)!==true)return{called:false,skip:true,reason:'接收目标资格未核实，跳过本笔'};
      const receive=g.tradePreview(r.want,true,g.regOf(m),undefined,m.level);if(!receive||receive.dup!==false||r.receive!==receive.id||r.tier!==g.tierIndex(m.id))return{called:false,reason:'原生接收目标已改变'};
      if(v.ns.App?.current!=='trade'){if(typeof v.ns.App?.show!=='function')return{called:false,reason:'请打开游戏市场'};v.ns.App.show('trade');return{called:false,reason:'正在打开游戏市场'};}
      let button,listing=false,postListing=false;
      if(kind==='accept'){
        if(!s.boardReady||!document.querySelector?.('#screen-trade.active [data-ot-tab="1"].on')){const b=one(document,'#screen-trade.active [data-ot-tab="1"]:not(.on)');if(active(b))b.click();return{called:false,reason:'正在读取闪光市场'};}
        if(!s.board.some(x=>x.offerId===r.offerId&&x.uid===r.uid&&x.give===r.give&&x.want===r.want&&x.fee===r.fee))return{called:false,skip:true,reason:'即时订单已消失，跳过本笔'};
        button=all(document,'#screen-trade.active .ot-tile[data-oid]:not(.off):not(.wait):not(.ot-gone)').find(t=>t.dataset?.oid===r.offerId);
        if(!active(button)){button=all(document,'#screen-trade.active .ot-sp[data-k]').find(t=>t.dataset?.k===r.want+':1');listing=true;}
      }else{
        if(!s.slots)return{called:false,reason:'挂单已满'};
        if(!document.querySelector?.('#screen-trade.active [data-ot-tab="1"].on')){button=one(document,'#screen-trade.active [data-ot-tab="1"]');postListing=true;}else button=one(document,'#screen-trade.active .ot-box.get.add')||one(document,'#screen-trade.active #ot-post');
      }
      if(!active(button))return{called:false,reason:'原生交换入口不可用'};
      if(watches.has(k))return{called:false,reason:'上一笔结果待确认'};
      lastAction=r.action;lastFailure=null;pending={...r,kind,key:k,collectionProof:collectionProof(v,r.give,r.receive,r.strictBonus===true),openWant:kind==='accept'&&s.board.find(x=>x.offerId===r.offerId&&x.uid===r.uid)?.openWant===true,level:m.level,receive:receive.id,scope:s.scope,phase:kind==='post'?(postListing?'postListing':'target'):listing?'listing':'individual',started:s.now,until:s.now+30000,confirmAt:kind==='accept'?s.now:null,beforeTrades:s.trades,beforeOwned:new Set(s.owned.map(x=>x.uid)),beforeIds:new Set(s.offers.map(x=>x.id)),beforeTaken:new Set((v.save.worldTaken||[]).map(x=>x.id))};
      button.click();return{called:true,phase:'preparing'};
    }
    return{status:observe,arm,act,disarm};
  }
  // Keep the bridge envelope below its existing 2 MiB message boundary.
  // UI recommendations do not consume settlement identity/log evidence; the session
  // obtains the full proof separately. Never interpret truncated orders as an empty market.
  function bridgeReply(request,result){
    if(!['tradeStatus','tradePlan'].includes(request?.command))return null;
    const encode=value=>JSON.stringify({id:request.id,result:value}),limit=2097152;
    if(request.command==='tradeStatus'&&result?.status){
      const {orders,immediate,...s}=result.status;
      if(request.scanView===true){delete s.owned;delete s.dexCaught;delete s.taken;delete s.logs;delete s.receipts;delete s.receipt;}
      let detail=encode({...result,status:s});
      if(detail.length<=limit)return detail;
      detail=encode({...result,status:{...s,board:[],boardReady:false,boardReason:'NPC 订单过多，本次完整读取超出安全上限'}});
      if(detail.length<=limit)return detail;
      return encode({available:true,status:{scope:s.scope,day:s.day,ready:false,boardReady:false,reason:'交换库存记录超过安全读取上限',boardReason:'交换库存记录超过安全读取上限'}});
    }
    let detail=encode(result);
    if(detail.length<=limit)return detail;
    const s=result?.tradePlan;
    return encode({available:true,tradePlan:{scope:s?.scope,day:s?.day,mode:s?.mode,complete:false,reason:'交换方案记录超过安全读取上限',targets:[],offers:s?.offers||[],quotas:s?.quotas||[]}});
  }
  root.PCG_TRADE_NATIVE={idleReason,normalCaught,targetQualified,interfaceMissing,marketSnapshot,pickerCounts,bridgeReply,create,shinyPostSlots,readOnlyLast,postReceived,targetCounts,stockOf};
})(typeof window==='undefined'?globalThis:window);
