// 主世界：仅对已授权且原生可用的自有个体使用彩虹/口味方块。无其他道具动作。
(function(root){
  'use strict';
  const int=n=>Number.isSafeInteger(n)&&n>=0,uid=x=>typeof x==='string'&&x.length>0&&x.length<=128;
  const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  const stable=x=>JSON.stringify(x,(_,v)=>object(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  const eq=(a,b)=>stable(a)===stable(b);
  const clone=x=>JSON.parse(JSON.stringify(x));
  const uids=x=>Array.isArray(x)&&x.every(uid);
  // 喂食只改变所选自有个体的口味、抽取次数和方块库存；不移动队伍、不收蛋。
  // 已核实构建按原生资格操作，旧构建使用原有战斗保护。
  function natureDetailOnly(doc,hasModal){
    // The original team/PC detail modal is a view, not the native flavor-block confirmation modal.
    const card=doc.querySelector('#modal-root.open > .modal.dexcard-modal.mon-modal'),parent=card?.parentElement;
    if(!parent||parent.id!=='modal-root'||!parent.children||!card.contains)return false;
    const dialogs=Array.from(parent.children).filter(x=>x.classList?.contains('modal'));
    if(dialogs.length!==1||dialogs[0]!==card)return false;
    return !hasModal(x=>x===parent||x===card||card.contains(x));
  }
  // 原生个体卡按原始 UID、背包、等级和道具判断；战斗并不限制喂糖/方块。
  // 仅确认活动记录结构，塔内副本与原始队伍/来源 UID 分离，不能把原体当成副本。
  function nativeActivity(c,namespace){
    const {adv,save}=c,g=namespace?.Game,b=adv?.battle,node=adv?.nodes?.[adv.node];
    if(!adv||!g||adv.reward)return false;
    // 原生 pending 只观察 gift/riddle 栏目。直接喂食不会切换页面或回答；未知待结算状态仍拒绝。
    if(adv.pending){
      const p=adv.pending,key=x=>typeof x==='string'&&x.length>0;
      if(b||!node||p.node!==adv.node||!(p.type==='riddle'&&node.type==='riddle'&&key(p.riddle?.key)&&p.riddle.key===node.riddle?.key||
        p.type==='gift'&&['gift','static'].includes(node.type)&&key(p.gift?.key)&&p.gift.key===(node.gift??node.reward)?.key&&
        (Array.isArray(p.gift.items)||Array.isArray(p.gift.choices))))return false;
    }
    if(adv.tower){
      if(adv.event||adv.zone||adv.league||!root.PCG_NURSERY_CYCLE?.independentTower(c,namespace.CONFIG?.PENSION))return false;
      const kind=adv.tower.kind??'tower',run=save[kind]?.run;
      const ids=run.mons.map(m=>m.uid),sources=run.mons.map(m=>m.src);
      if(new Set(ids).size!==ids.length||new Set(sources).size!==sources.length||sources.some(u=>!uid(u)||/^(?:c|t|f):/.test(u))||
        b&&(!Array.isArray(b.allies)||b.allies.some(u=>u!==null&&(!ids.includes(u)||g.getMon(u)?.uid!==u))))return false;
    }
    if(!b)return true;
    return ['wild','trainer','gym','static'].includes(b.kind)&&node?.type===b.kind&&
      Array.isArray(b.enemies)&&b.enemies.length>0&&b.enemies.every(m=>int(m?.id)&&m.id>0&&g.DEX?.[m.id])&&
      Array.isArray(b.allies)&&new Set(b.allies.filter(u=>u!==null)).size===b.allies.filter(u=>u!==null).length&&b.allies.every(u=>u===null||uid(u)&&g.getMon(u)?.uid===u);
  }
  function idleReason(c,{namespace,sourceReady,hasModal,pointers,extraScreens=[],nativeVerified=false}){
    const doc=root.document,{adv}=c;
    if(!sourceReady())return '等待游戏同步';
    if(adv.reward||adv.pending&&!nativeVerified)return '等待捕获或奖励结算';
    if(nativeVerified){if(!nativeActivity(c,namespace))return '等待原生活动与队伍身份核实';}
    else {
      if(adv.tower&&(adv.event||adv.zone||adv.league||!root.PCG_NURSERY_CYCLE?.independentTower(c,namespace.CONFIG?.PENSION)))return '等待塔内队伍或楼层结算';
      const b=adv.battle;
      if(b){
        const special=['roam','roamer','megaRaid','boss','raid','special','phenom','static'];
        const node=Array.isArray(adv.nodes)&&int(adv.node)?adv.nodes[adv.node]:null;
        if(!Array.isArray(b.enemies)||!b.enemies.length||b.enemies.some(m=>!int(m?.id)||m.id<1||m.shiny===true||m.boss||m.veiled||m.mask||m.spirit)||
          ['boss','static','raid','megaRaid','roam'].includes(b.kind)||special.some(k=>b[k])||
          b.kind==='wild'&&(special.some(k=>node?.[k])||b.enemies.some(m=>{const dex=namespace.Game.DEX?.[m.id];return !dex||dex.legendary===true||dex.mythical===true||dex.unique||dex.mega;})))return '等待异色或特殊捕获结算';
      }
    }
    if(pointers.size)return '等待手动游戏操作';
    if(hasModal()&&!natureDetailOnly(doc,hasModal))return '等待游戏弹窗关闭';
    if(Array.from(doc.querySelectorAll?.('.mon-sorting,.lk-fx')||[]).some(el=>!el.hidden&&el.isConnected!==false&&(!el.getClientRects||el.getClientRects().length)))return '等待精灵调整完成';
    return ['adventure','team','pension','pokedex','map','shop','achievements','gems','underground','event','raid','tower','friends',...extraScreens,...(nativeVerified?['trade','market','casino']:[])].includes(namespace.App?.current)?'':'等待交易或特殊页面操作结束';
  }
  function create({getNamespace,getBuild=()=>null,getPurchaseBuild=()=>null,allowLive=()=>false,compatReason=()=>null,context,scopeOf,sourceReady,readReady=sourceReady,idleReason,hasModal,now=Date.now}){
    let grant=null,lastArm=0,lastAction=0;
    const P=()=>root.PCG_NATURE_PLANNER;
    function env(c=context()){
      const ns=getNamespace(),game=ns?.Game,save=c?.save;
      if(!save||!ns?.Game)return null;
      const ready=readReady(c)===true,writeReady=sourceReady(c)===true,contract=root.PCG_NATIVE_PREDICTION_CONTRACT;
      const reviewed=getBuild(),build=reviewed||(writeReady&&allowLive('nature')&&game.S===save&&contract?.tasteFeed?.(ns)?'nature-native-feed':null);
      const directShop=!!build&&allowLive('naturePurchase')&&root.PCG_NATIVE_EXECUTION_COMPAT?.growthLive?.(ns,'shop')==='ready';
      const purchaseVerified=directShop||!!reviewed&&getPurchaseBuild()===reviewed,readVerified=!!build||ready&&allowLive('nature')&&contract?.taste(ns)===true;
      const reason=!writeReady?'等待游戏同步后培养，仍可预览':idleReason(c,!!build&&(build!=='c66a5bfb29'))||(!build?(compatReason()||'性格培养入口待核实'):null);
      return {game:ns.Game,tastes:ns.TASTES,forms:ns.FORMS,config:ns.CONFIG,moves:ns.MOVES,namespace:ns,save,scope:scopeOf(save),observedAt:now(),
        sourceReady:ready,writeReady,build,purchaseVerified,backgroundPurchase:directShop||purchaseVerified&&root.PCG_NATIVE_EXECUTION_COMPAT?.naturePurchaseBackground(ns)===true,readVerified,safe:ready&&!reason,unsafeReason:reason||(!ready?'等待游戏同步':null)};
    }
    function rules(e){
      const t=e?.config?.TASTES,p=P(),native=e?.tastes;
      return !!p&&!!t&&Object.entries({MAX:25,CAP:.2,LIN:.4,LIKE0:.1,DIS0:.2,RAISED:2}).every(([k,v])=>t[k]===v)&&
        eq(native?.ORDER,p.ORDER)&&p.ORDER.every(k=>native?.ITEM?.[k]===p.ITEM[k])&&typeof native?.feed==='function'&&typeof native?.draw==='function';
    }
    // 仅允许当前 save.mons 内的唯一自有精灵；队伍与活动配队本身不是占用限制。
    function resolve(e,target){
      const {game,forms,save}=e||{};
      if(!uid(target)||/^(?:f|c|t):/.test(target)||!Array.isArray(save?.mons)||!uids(save.team)||
        typeof game?.getMon!=='function'||typeof game?.tastesOpen!=='function'||game.tastesOpen()!==true||
        typeof game?.bagOk!=='function'||typeof forms?.baseOf!=='function')return null;
      const matches=save.mons.filter(m=>m?.uid===target),mon=matches[0];
      if(matches.length!==1||!mon||mon.lent||!int(mon.id)||mon.id===0||!game.DEX?.[mon.id]||game.getMon(target)!==mon||game.bagOk(mon)!==null)return null;
      const baseId=forms.baseOf(mon.id);if(!int(baseId)||baseId===0||baseId===676||mon.id===676)return null;
      // 当前配队只是显示位置；实际原生 getMon/bagOk 与外出名单决定能否喂食。
      const occupied=root.PCG_NATURE_FORECAST?.occupiedUids(save);
      if(!occupied)return null;
      const location=save.team.includes(target)?'team':occupied.has(target)?'reserved':'pc';
      if(save.pension?.mons!=null&&(!Array.isArray(save.pension.mons)||save.pension.mons.some(x=>!uid(x?.mon?.uid)||x.mon.uid===target)))return null;
      // 空槽或只保留任务/奖励的地下通道槽位没有外出成员；实际成员仍按 UID 排除。
      if(save.under?.slots!=null&&(!Array.isArray(save.under.slots)||save.under.slots.some(x=>x!=null&&(!object(x)||x.mons!=null&&(!Array.isArray(x.mons)||x.mons.some(m=>!uid(m?.uid??m)||(m?.uid??m)===target))))))return null;
      for(const k of ['worldOuts','mktOut'])if(save[k]!=null&&(!Array.isArray(save[k])||save[k].some(x=>x?.mon?.uid===target)))return null;
      if([save.tradeIn,save.tradeOut].some(x=>x?.mon?.uid===target))return null;
      const taste=P()?.normalizeTaste(mon.taste??null),td=mon.td??0;
      if(taste===undefined||!int(td))return null;
      return {mon,baseId,taste,td,location};
    }
    function stock(e){
      if(typeof e?.game?.itemCount!=='function')return null;
      return P()?.normalizeStock(Object.fromEntries(P().ITEMS.map(k=>[k,e.game.itemCount(k)])))||null;
    }
    function localShopOpen(ns,doc=root.document){
      const rows=Array.from(doc.querySelectorAll('#screen-tower.active [data-tw-tab="shop"].on'));
      return ns.App.current==='tower'&&rows.length===1&&rows[0].isConnected!==false&&!rows[0].hidden&&!rows[0].disabled&&rows[0].classList.contains('on');
    }
    function shop(e){
      const ns=e?.namespace,g=e?.game,t=e?.save?.tower,rows=e?.config?.TOWER?.SHOP;
      if(!int(t?.bp)||!Array.isArray(rows)||typeof ns?.Tower?.unlocked!=='function'||typeof ns.STORY?.regionUnlocked!=='function'||typeof g.regionDone!=='function'||typeof ns.App?.show!=='function')return null;
      const p=P().prices,prices={};let reason='对战塔尚未解锁所需方块';
      // 原生塔商店购买回调本身会 App.refresh()，即使商店已打开也不是无干扰接口。
      if(!e.backgroundPurchase&&root.PCG_PAGE_POLICY?.strict()===true)return {bp:t.bp,prices,reason:'保持当前页面：请手动补买方块，现有方块可直接喂食'};
      if(!e.backgroundPurchase&&['nature-local-v1','nature-640-local-v1'].includes(e.build)&&!localShopOpen(ns))return {bp:t.bp,prices,reason:'当前仅支持已打开的原生对战塔商店，请先打开商店后继续'};
      if(e.save.link&&e.save.link.side!=='from')return {bp:t.bp,prices,reason:'对战塔购买进入原区域背包，请先回到原区域'};
      if(e.backgroundPurchase&&(('prev' in t)||('claimed' in t)||!towerLedgerReady(t)||!g.regionDone('hoenn')&&!t.bpSince))return {bp:t.bp,prices,reason:'对战塔旧账本待核实，请先查看原生对战塔'};
      if(ns.Tower.unlocked()!==true)return {bp:t.bp,prices,reason};
      // 旧 UI 路径需防止渲染触发塔奖励结算。后台直接购买不调用 catchUp/render。
      if(!e.backgroundPurchase){
      const week=ns.Tower.weekKey?.();
      // Rendering the native shop also invokes Tower.catchUp(). Never initiate
      // that unrelated reward mutation through the buying flow.
      if(t.eggs?.length)return {bp:t.bp,prices,reason:Array.isArray(t.eggs)
        ?'对战塔有 '+t.eggs.length+' 颗蛋待领取，请先前往对战塔领蛋'
        :'对战塔的蛋状态待核实，请先查看对战塔'};
      if(t.gift)return {bp:t.bp,prices,reason:'请先前往对战塔查看未确认的奖励'};
      if(t.best&&!week)return {bp:t.bp,prices,reason:'无法核实对战塔周次，请先查看对战塔'};
      if(t.best&&t.best.week===week&&t.best.floor>(t.paid?.[week]||0))
        return {bp:t.bp,prices,reason:'对战塔本周楼层进度待结算，请先打开对战塔'};
      if(week&&e.config.TOWER.STEPS?.TOP?.catchup===week&&!t.paid?.[week+':r'])
        return {bp:t.bp,prices,reason:'对战塔补发奖励待核实，请先打开对战塔'};
      }
      for(const [id,price] of Object.entries(p)){
        const match=rows.filter(r=>r?.id===id),r=match[0];
        if(match.length===1&&r.price===price&&r.region==='unova'&&r.league===(id===P().RAINBOW?'unova':undefined)&&
          !r.once&&!r.minFloor&&!r.ship&&!r.roam&&ns.STORY.regionUnlocked(r.region,e.save.adv)&&(!r.league||g.regionDone(r.league)))prices[id]=price;
      }
      return {bp:t.bp,prices,reason,...(e.backgroundPurchase?{inPlace:true}:{})};
    }
    function draw(e,target,td,taste){
      if(typeof e?.tastes?.draw!=='function'||typeof e?.game?.fixedRoll!=='function'||!int(td+1))return undefined;
      let sub=0;
      const result=e.tastes.draw(clone(taste),()=>{if(sub>=2)throw Error('原生彩虹抽取次数已变化');const r=e.game.fixedRoll('taste',`${target}:${td}`,sub++);if(!Number.isFinite(r)||r<0||r>=1)throw Error('原生彩虹结果无效');return r;});
      return sub===2?P().normalizeTaste(result):undefined;
    }
    function status(request,c=context()){
      const e=env(c),target=request?.uid,horizon=request?.horizon??15;
      if(!e||request?.scope!=null&&request.scope!==e.scope||!int(horizon)||horizon>64)return null;
      const out={scope:e.scope,observedAt:e.observedAt,sourceReady:e.sourceReady,safe:e.safe,unsafeReason:e.unsafeReason,mon:null,stock:null,forecast:[]};
      if(!e.sourceReady)return {...out,reason:'游戏实时数据待核实'};
      if(!rules(e))return {...out,reason:'原生性格规则待核实'};
      const current=resolve(e,target),s=stock(e);if(!current)return {...out,selectionUnavailable:true,reason:'目标位置或原生喂食资格暂不可核实'};if(!s)return {...out,reason:'当前方块库存待核实'};
      out.mon={uid:target,id:current.mon.id,baseId:current.baseId,td:current.td,taste:current.taste,location:current.location,eligible:!!e.build};out.stock=s;
      if(!e.readVerified)return {...out,readOnly:true,compatibilityUnknown:true,reason:e.unsafeReason||'性格预测规则待核实'};
      if(!e.build){out.readOnly=true;out.reason='只读性格预测已核实；自动培养规则待核实';}
      if(e.purchaseVerified)try{out.shop=shop(e);}catch{out.shop=null;}
      if(request?.recommendation===true)try{out.recommendation=root.PCG_NATURE_RECOMMENDATION?.recommend(e,clone(current.mon))??null;}catch{out.recommendation=null;}
      let taste=current.taste;
      for(let i=0;i<horizon;i++){taste=draw(e,target,current.td+i,taste);if(!taste)return {...out,forecast:null,reason:'原生性格预测结果待核实'};out.forecast.push({td:current.td+i+1,taste});}
      return out;
    }
    const fail=(reason,retryable=false)=>({available:true,called:false,ok:false,reason,...(retryable?{retryable:true}:{})});
    const revoke=reason=>{grant=null;return {available:true,called:true,ok:false,reason};};
    function liveLock(){const lock=getNamespace()?.TabLock;return lock?.lost===false&&typeof lock.mine==='function'&&lock.mine()===true;}
    function identity(request,e){return grant&&request?.grant===grant.id&&e?.scope===grant.cfg.scope&&now()<grant.expires&&liveLock();}
    function arm(request,c=context()){
      const t=now(),raw=request?.config;
      if(!int(request?.arm)||request.arm<=lastArm||!int(request.deadline)||request.deadline<t||request.deadline-t>500)return fail('性格授权请求无效或已过期');
      lastArm=request.arm;grant=null;
      if(!P()||raw?.spentRainbow!==0||raw?.spentFlavor!==0||typeof raw.allowRainbow!=='boolean'||typeof raw.allowFlavor!=='boolean'||
        !['maxRainbow','maxFlavor','reserveRainbow','reserveFlavor'].every(k=>int(raw[k])))return fail('方块预算或授权无效');
      const cfg=P().config(raw),e=env(c);
      if(raw.purchaseCaps!=null&&(!P().validCaps(raw.purchaseCaps)||Object.keys(raw.purchaseCaps).some(k=>k!==P().RAINBOW&&k!==P().ITEM[cfg?.target?.up])))return fail('购买授权无效');if(!cfg||!e||!rules(e)||cfg.scope!==e.scope)return fail('当前账号或原生规则未确认');
      if(!e.build)return fail(e.unsafeReason||'性格培养尚未核实当前游戏版本');
      const purchasePaused=Object.keys(raw.purchaseCaps||{}).length>0&&!e.purchaseVerified;
      if(purchasePaused&&!['nature-local-v1','nature-640-local-v1','nature-native-feed'].includes(e.build))return fail('原生方块购买规则待核实；现有库存仍可培养');
      if(!e.writeReady||!liveLock())return fail(e.unsafeReason||'等待游戏同步',true);
      const current=resolve(e,cfg.uid);if(!current||!stock(e)||cfg.id!=null&&cfg.id!==current.mon.id||cfg.target.topUpStat&&cfg.allowRainbow)return fail('目标须为当前自有可喂食精灵');
      grant={id:request.arm,expires:t+8*3600000,cfg:{enabled:true,scope:cfg.scope,uid:cfg.uid,id:current.mon.id,target:clone(cfg.target),
        allowRainbow:cfg.allowRainbow,allowFlavor:cfg.allowFlavor,maxRainbow:cfg.maxRainbow,maxFlavor:cfg.maxFlavor,
        reserveRainbow:cfg.reserveRainbow,reserveFlavor:cfg.reserveFlavor,spentRainbow:0,spentFlavor:0,...(cfg.purchaseCaps&&e.purchaseVerified?{purchaseCaps:clone(cfg.purchaseCaps)}:{})}};
      return {available:true,ok:true,grant:grant.id,expires:grant.expires,...(purchasePaused?{purchasePaused:true}:{})};
    }
    function disarm(request){if(grant?.id===request?.grant)grant=null;return {available:true,ok:true};}
    const routeProof=c=>JSON.stringify([c?.save?.wildN,c?.adv,c?.save?.team,c?.save?.road,c?.adv?.tower&&c.save[c.adv.tower.kind??'tower']?.run]);
    function proof(s){const m=s?.mon;return m?.eligible===true&&s.stock?{id:m.id,baseId:m.baseId,td:m.td,taste:m.taste,stock:s.stock}:null;}
    // 现场后效不足以证明本地落盘；读取实际原生存档，仅投影本次精灵/全部方块库存及购买 BP。
    // 不要求 savedAt 严格增长：同一毫秒实际落盘仍可凭磁盘与实时同值确认。
    function localReceipt(e,target,purchase=false,background=false){
      return root.PCG_NATIVE_EXECUTION_COMPAT?.localReceipt(e.namespace,e.save,scopeOf,s=>{
        if(!Array.isArray(s.mons)||!object(s.items))return null;
        const matches=s.mons.filter(m=>m?.uid===target),m=matches[0];
        if(matches.length!==1||!m||m.lent||!int(m.id)||m.id<1)return null;
        const taste=P()?.normalizeTaste(m.taste??null),td=m.td??0,
          stock=P()?.normalizeStock(Object.fromEntries(P().ITEMS.map(k=>[k,s.items[k]??0])));
        if(taste===undefined||!int(td)||!stock||purchase&&!int(s.tower?.bp))return null;
        return [m.uid,m.id,td,taste,stock,...(purchase?[s.tower.bp]:[]),...(background?[stable(s.items),stable(s.tower),stable(s.link?.stash?.items??null)]:[])];
      })===true;
    }
    // 对已核验的新原包，只复用原生商店的三步交易调用，不调用商店渲染或其它奖励入口。
    function towerLedgerReady(t){
      return !!t&&int(t.bp)&&(!t.bpSince||object(t.bpSince)&&int(t.bpSince.at)&&int(t.bpSince.bp)&&int(t.bpIn??0)&&int(t.bpOut??0))&&
        (t.bpSeen==null||int(t.bpSeen))&&!Object.hasOwn(t,'prev')&&!Object.hasOwn(t,'claimed');
    }
    const towerRest=t=>stable(Object.fromEntries(Object.entries(t).filter(([k])=>!['bp','bpSince','bpIn','bpOut','bpSeen'].includes(k))));
    function buyInPlace(request,c,e,intent,cfg,valid){
      const ns=e.namespace,g=e.game,s=e.save,t=s.tower,item=intent.item,n=intent.quantity,q=intent.cost,route=routeProof(c);
      const view=root.PCG_NATIVE_PADDING_CONTRACT?.interaction?.(ns.App.current),page=ns.App.current;
      if(!view||typeof g.save!=='function'||g.saveFailed!==false||!towerLedgerReady(t)||!valid()||!e.backgroundPurchase||!object(s.items)||!int(s.items[item]??0)||!int((s.items[item]??0)+n)||!int((t.bpOut??0)+q)||!object(s.stats)||s.itemSince&&(s.stats.itemIn!=null&&!object(s.stats.itemIn)||!int(s.stats.itemIn?.[item]??0)||!int((s.stats.itemIn?.[item]??0)+n)))return fail('等待原生购买账本、页面或存档核实',true);
      const rest=towerRest(t),ledger=t.bpSince?{since:stable(t.bpSince),incoming:t.bpIn??0,out:t.bpOut??0}:null;
      const items={...s.items,[item]:(s.items[item]??0)+n},stash=stable(s.link?.stash?.items??null);
      let called=false;
      try{
        // 价格与数量从同一已验证原生 SHOP 和已确认计划取得；唯一原生消费入口，不补偿或重发。
        called=true;
        if(ns.Tower.bpOut(q)!==true)return revoke('原生对战点购买结果待核实，已撤销授权');
        g.withWallet(s.link&&'from',()=>g.addItem(item,n));g.save();
        const afterContext=context(),afterEnv=env(afterContext),after=status({uid:cfg.uid,scope:cfg.scope,horizon:0},afterContext);
        const actual=after&&{...proof(after),shop:P().shopProof(after.shop)},a=s.tower;
        if(!identity(request,afterEnv)||afterEnv.save!==s||afterEnv.game!==g||!afterEnv.backgroundPurchase||!eq(actual,intent.expected)||
          !towerLedgerReady(a)||!a.bpSince||a.bpSeen!==a.bp||a.bpOut!==(ledger?.out??0)+q||a.bpIn!==(ledger?.incoming??0)||
          ledger&&stable(a.bpSince)!==ledger.since||towerRest(a)!==rest||stable(s.items)!==stable(items)||stable(s.link?.stash?.items??null)!==stash||
          routeProof(afterContext)!==route||ns.App.current!==page||!view()||hasModal())return revoke('后台购买后库存、对战点或页面结果未确认，已撤销授权');
        if(!localReceipt(e,cfg.uid,true,true))return revoke('方块购买本地保存结果未确认，已撤销授权');
        cfg.purchaseCaps[item]-=n;
        return {available:true,called:true,ok:true,uid:cfg.uid,item,after,spentRainbow:cfg.spentRainbow,spentFlavor:cfg.spentFlavor};
      }catch{return called?revoke('后台方块购买结果未知，已撤销授权'):fail('原生方块购买入口未确认');}
    }
    // 历史已验证商店保留原按钮流程；未知后台交易绝不借用新的原生入口。
    function purchase(request,c,e,before,intent,cfg){
      if(!e.purchaseVerified)return fail('原生方块购买规则待核实；现有库存仍可培养');
      const ns=e.namespace,doc=root.document,original=ns.App.current,route=routeProof(c);
      const local=['nature-local-v1','nature-640-local-v1'].includes(e.build),control=(kind,b)=>!local||root.PCG_NATIVE_EXECUTION_COMPAT?.naturePurchaseControl(ns,kind,b)===true;
      if(!e.backgroundPurchase&&root.PCG_PAGE_POLICY?.strict()===true)return fail('保持当前页面，不自动打开或重绘对战塔商店',true);
      if(!e.backgroundPurchase&&root.PCG_NATIVE_EXECUTION_COMPAT?.playerEditing?.())return fail('玩家正在输入，等待结束后再使用原生对战塔商店',true);
      if(!e.backgroundPurchase&&local&&!localShopOpen(ns,doc))return fail('请先打开原生对战塔商店，不自动切换页面',true);
      const item=intent.item,n=intent.quantity,q=intent.cost,shopBefore=P().shopProof(before.shop);
      if(!shopBefore||!['1','10'].includes(String(n))||cfg.purchaseCaps?.[item]<n||
         !cfg.purchaseCaps?.[item]||q!==shopBefore.prices[item]*n||!P().ITEMS.includes(item))return fail('购买授权或商店规则未确认');
      // 购买与喂食共用真实可见弹窗判断；隐藏 DOM/退场浮窗不得阻止购买。
      const modal=()=>typeof hasModal!=='function'||hasModal();
      const one=selector=>{const rows=Array.from(doc.querySelectorAll(selector));return rows.length===1?rows[0]:null;};
      const usable=b=>!!b&&b.isConnected!==false&&!b.disabled&&!b.hidden&&typeof b.click==='function'&&typeof b.onclick==='function';
      const currentProof=()=>{const live=status({uid:cfg.uid,scope:cfg.scope,horizon:0});return {live,proof:live?{...proof(live),shop:P().shopProof(live.shop)}:null};};
      const valid=()=>{const f=context(),fe=env(f),v=currentProof();return identity(request,fe)&&fe.save===e.save&&fe.game===e.game&&fe.safe&&fe.purchaseVerified&&!modal()&&routeProof(f)===route&&eq(v.proof,intent.before);};
      let called=false;
      function restore(){
        if(root.PCG_PAGE_POLICY?.strict()!==true&&ns.App.current==='tower'&&original!=='tower'&&!modal()&&identity(request,env(context()))&&routeProof(context())===route)ns.App.show(original);
      }
      if(c.adv?.pending||c.adv?.reward)return fail('请先在原生活动完成当前选择，再自动购买方块',true);
      if(modal())return fail('请关闭游戏中已打开的精灵详情，再自动购买方块',true);
      if(e.backgroundPurchase)return buyInPlace(request,c,e,intent,cfg,valid);
      try{
        if(ns.App.current!=='tower')ns.App.show('tower');
        if(ns.App.current!=='tower'||!valid()){restore();return fail('对战塔页面或奖励待核实，请手动查看后重试');}
        const tab=one('#screen-tower.active [data-tw-tab="shop"]');
        if(!usable(tab)){restore();return fail('对战塔商店入口未确认');}
        if(!tab.classList.contains('on'))tab.click();
        if(!valid()){restore();return fail('对战塔状态变化，请重新预演');}
        const qtySel='#screen-tower.active [data-tw-q="'+item+'"]';
        if(local){
          // 当前已打开的商店也可能残留旧 DOM。先核现有处理器，再由已证原生 render
          // 重新绑定每个真实 item/数量，不沿用其它脚本或上次渲染留下的回调。
          const oldQty=one(qtySel+'[data-n="'+n+'"]'),oldBuy=one('#screen-tower.active [data-tw-buy="'+item+'"]');
          if(!usable(oldQty)||!oldBuy||!control('qty',oldQty)||!control('buy',oldBuy))return fail('原生商店回调已变化，请手动刷新后继续');
          ns.Screens.tower.render();
          if(!valid())return fail('原生商店刷新后状态变化，请重新核对');
        }
        const quantity=one(qtySel+'[data-n="'+n+'"]');
        if(!usable(quantity)||!control('qty',quantity)){restore();return fail('原生商店数量未确认');}
        if(!quantity.classList.contains('on'))quantity.click();
        const selected=one(qtySel+'.on'),button=one('#screen-tower.active [data-tw-buy="'+item+'"]');
        if(!valid()||!selected||selected.dataset.n!==String(n)||!usable(button)||!control('buy',button)||button.dataset.twBuy!==item||
            typeof ns.UI?.fmt!=='function'||button.textContent.trim()!==String(ns.UI.fmt(q)).trim()){restore();return fail('原生商店价钱或数量变化，请重新预演');}
        called=true;button.click();
        const after=status({uid:cfg.uid,scope:cfg.scope,horizon:0});
        const actual=after&&{...proof(after),shop:P().shopProof(after.shop)};
        if(!identity(request,env(context()))||!eq(actual,intent.expected)||routeProof(context())!==route){restore();return revoke('方块购买结果未确认，已撤销授权');}
        if(!localReceipt(e,cfg.uid,true)){restore();return revoke('方块购买本地保存结果未确认，已撤销授权');}
        cfg.purchaseCaps[item]-=n;
        restore();
        if(routeProof(context())!==route)return revoke('购买后路线状态变化，已停止');
        return {available:true,called:true,ok:true,uid:cfg.uid,item,after,spentRainbow:cfg.spentRainbow,spentFlavor:cfg.spentFlavor};
      }catch{try{restore();}catch{}return called?revoke('方块购买结果未知，已撤销授权'):fail('原生商店页面未确认');}
    }
    function act(request,c=context()){
      const t=now(),intent=request?.intent,e=env(c);
      if(!int(request?.action)||request.action<=lastAction||!int(request.deadline)||request.deadline<t||request.deadline-t>500)return fail('方块动作请求无效或已过期');
      lastAction=request.action;
      if(!identity(request,e)||!intent||intent.scope!==grant.cfg.scope||intent.uid!==grant.cfg.uid){grant=null;return fail('账号或个体授权已变化');}
      if(!e.sourceReady||!e.safe)return fail(e.unsafeReason||'等待游戏操作',true);
      if(!int(intent.observedAt)||intent.observedAt>t||t-intent.observedAt>1500){grant=null;return fail('方块预测已过期，请重新授权');}
      const cfg=grant.cfg,budget=cfg.allowRainbow?cfg.maxRainbow-cfg.spentRainbow:0;
      const before=status({uid:cfg.uid,scope:cfg.scope,horizon:budget},c);
      if(!before?.sourceReady||!before.safe)return fail(before?.unsafeReason||'等待游戏操作',true);
      const plan=P().plan(cfg,before,{now:now()});
      if(!['rainbow','flavor','purchase'].includes(plan.kind)||!P().sameAction(plan.intent,intent)){grant=null;return fail('当前方块计划或库存已变化，请重新预演');}
      if(intent.kind==='purchase')return e.purchaseVerified?purchase(request,c,e,before,intent,cfg):fail('原生方块购买规则待核实；现有库存仍可培养');
      const p=proof(before),current=resolve(e,cfg.uid);if(!p||!current){grant=null;return fail('当前精灵已变化');}
      const item=intent.item,kind=intent.kind,isRainbow=kind==='rainbow';
      const spent=isRainbow?'spentRainbow':'spentFlavor',max=isRainbow?'maxRainbow':'maxFlavor',reserve=isRainbow?'reserveRainbow':'reserveFlavor';
      if(cfg[spent]>=cfg[max]||p.stock[item]<=cfg[reserve]||isRainbow&&(!cfg.allowRainbow||item!==P().RAINBOW)||
        !isRainbow&&(!cfg.allowFlavor||intent.stat!==(cfg.target.topUpStat??cfg.target.up)||item!==P().ITEM[intent.stat])){grant=null;return fail('方块预算或保底不足');}
      let expectedTaste;
      try{
        if(isRainbow)expectedTaste=draw(e,cfg.uid,p.td,p.taste);
        else {const next=e.tastes?.feed?.(clone(p.taste),intent.stat);if(next&&!next.no)expectedTaste=P().normalizeTaste(next.t);}
      }catch{grant=null;return fail('原生方块规则无法复核');}
      if(!expectedTaste||!eq(expectedTaste,intent.expected?.taste)||!eq(p,intent.before)||
        !isRainbow&&(expectedTaste.h!==p.taste?.h||expectedTaste.h!==cfg.target.dn)||
        isRainbow&&cfg.target.topUpStat!=null){grant=null;return fail('实际原生方块结果与预演不符');}
      const method=isRainbow?'useMystery':'feedTaste';if(typeof e.game[method]!=='function'){grant=null;return fail('原生方块入口不可用');}
      // 最后一遍同一个同步任务核对，不调用其它道具/队伍操作。
      const fresh=context(),freshEnv=env(fresh),freshStatus=status({uid:cfg.uid,scope:cfg.scope,horizon:0},fresh);
      if(!identity(request,freshEnv)){grant=null;return fail('账号或个体授权已变化');}
      if(!freshEnv.sourceReady||!freshEnv.safe||!freshStatus?.safe)return fail(freshEnv.unsafeReason||freshStatus?.unsafeReason||'等待游戏操作',true);
      if(!eq(proof(freshStatus),p)){grant=null;return fail('原生动作前状态变化');}
      let result;
      try{
        const route=routeProof(fresh),view=root.PCG_NATIVE_EXECUTION_COMPAT?.growthView?.(freshEnv.namespace);
        if(!view||!view.unchanged()){grant=null;return fail('原生页面状态待核实');}
        result=isRainbow?freshEnv.game.useMystery(cfg.uid):freshEnv.game.feedTaste(cfg.uid,intent.stat);
        const afterContext=context(),after=status({uid:cfg.uid,scope:cfg.scope,horizon:0},afterContext),actual=proof(after);
        const reported=P().normalizeTaste(isRainbow?result?.taste:result?.t);
        if(!result||result.no||result.error||result.trim!=null||!view.unchanged()||route!==routeProof(afterContext)||!after||after.scope!==cfg.scope||after.mon?.uid!==cfg.uid||
          !eq(reported,expectedTaste)||isRainbow&&!eq(P().normalizeTaste(result.before??null),p.taste)||!eq(actual,intent.expected))return revoke('方块原生消费或结果未确认，已撤销授权');
        if(!identity(request,env(afterContext))||!localReceipt(freshEnv,cfg.uid))return revoke('方块消费本地保存结果未确认，已撤销授权');
        cfg[spent]++;
        return {available:true,called:true,ok:true,uid:cfg.uid,item,after,spentRainbow:cfg.spentRainbow,spentFlavor:cfg.spentFlavor};
      }catch{return revoke('方块原生动作结果未知，已撤销授权');}
    }
    return {env,status,arm,act,disarm,reset(){grant=null;}};
  }
  const api={create,idleReason,nativeActivity};root.PCG_NATURE_NATIVE=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
