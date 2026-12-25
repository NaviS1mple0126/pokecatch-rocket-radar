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
  // 普通野怪、训练家和馆主战斗不阻断喂食；真正的异色/特殊捕获和事务结算仍优先。
  function natureDetailOnly(doc){
    // The original team/PC detail modal is a view, not the native flavor-block confirmation modal.
    const card=doc.querySelector('#modal-root.open > .modal.dexcard-modal.mon-modal'),parent=card?.parentElement;
    if(!parent||parent.id!=='modal-root'||!parent.children||!card.contains)return false;
    const dialogs=Array.from(parent.children).filter(x=>x.classList?.contains('modal'));
    if(dialogs.length!==1||dialogs[0]!==card)return false;
    return Array.from(doc.querySelectorAll?.('#modal-root.open, :is(dialog:modal), [aria-modal="true"]')||[]).every(x=>x===parent||x===card||card.contains(x));
  }
  function idleReason(c,{namespace,sourceReady,hasModal,pointers}){
    const doc=root.document,{adv}=c;
    if(!sourceReady())return '等待游戏同步';
    if(adv.pending||adv.reward)return '等待捕获或奖励结算';
    const b=adv.battle;
    if(b){
      const special=['roam','roamer','megaRaid','boss','raid','special','phenom','static'];
      const node=Array.isArray(adv.nodes)&&int(adv.node)?adv.nodes[adv.node]:null;
      if(!Array.isArray(b.enemies)||!b.enemies.length||b.enemies.some(m=>!int(m?.id)||m.id<1||m.shiny===true||m.boss||m.veiled||m.mask||m.spirit)||
        ['boss','static','raid','megaRaid','roam'].includes(b.kind)||special.some(k=>b[k])||
        b.kind==='wild'&&(special.some(k=>node?.[k])||b.enemies.some(m=>{const dex=namespace.Game.DEX?.[m.id];return !dex||dex.legendary===true||dex.mythical===true||dex.unique||dex.mega;})))return '等待异色或特殊捕获结算';
    }
    if(pointers.size)return '等待手动游戏操作';
    if(hasModal()&&!natureDetailOnly(doc))return '等待游戏弹窗关闭';
    if(Array.from(doc.querySelectorAll?.('.mon-sorting,.lk-fx')||[]).some(el=>!el.hidden&&el.isConnected!==false&&(!el.getClientRects||el.getClientRects().length)))return '等待精灵调整完成';
    // 地下通道、活动入口及其他不涉及交易的浏览页不妨碍独立喂食。
    return ['adventure','team','pension','pokedex','map','shop','achievements','gems','underground','event','raid','tower','friends'].includes(namespace.App?.current)?'':'等待交易或特殊页面操作结束';
  }
  function create({getNamespace,context,scopeOf,sourceReady,idleReason,now=Date.now}){
    let grant=null,lastArm=0,lastAction=0;
    const P=()=>root.PCG_NATURE_PLANNER;
    function env(c=context()){
      const ns=getNamespace(),save=c?.save;
      if(!save||!ns?.Game)return null;
      const ready=sourceReady(c)===true,reason=idleReason(c);
      return {game:ns.Game,tastes:ns.TASTES,forms:ns.FORMS,config:ns.CONFIG,moves:ns.MOVES,namespace:ns,save,scope:scopeOf(save),observedAt:now(),
        sourceReady:ready,safe:ready&&!reason,unsafeReason:reason||(!ready?'等待游戏同步':null)};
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
      if(save.under?.slots!=null&&(!Array.isArray(save.under.slots)||save.under.slots.some(x=>!Array.isArray(x?.mons)||x.mons.some(m=>!uid(m?.uid??m)||(m?.uid??m)===target))))return null;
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
      const current=resolve(e,target),s=stock(e);if(!current)return {...out,reason:'目标位置或原生喂食资格暂不可核实'};if(!s)return {...out,reason:'当前方块库存待核实'};
      out.mon={uid:target,id:current.mon.id,baseId:current.baseId,td:current.td,taste:current.taste,location:current.location,eligible:true};out.stock=s;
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
      const cfg=P().config(raw),e=env(c);if(!cfg||!e||!rules(e)||cfg.scope!==e.scope)return fail('当前账号或原生规则未确认');
      if(!e.sourceReady||!liveLock())return fail(e.unsafeReason||'等待游戏同步',true);
      const current=resolve(e,cfg.uid);if(!current||!stock(e)||cfg.id!=null&&cfg.id!==current.mon.id||cfg.target.topUpStat&&cfg.allowRainbow)return fail('目标须为当前自有可喂食精灵');
      grant={id:request.arm,expires:t+8*3600000,cfg:{enabled:true,scope:cfg.scope,uid:cfg.uid,id:current.mon.id,target:clone(cfg.target),
        allowRainbow:cfg.allowRainbow,allowFlavor:cfg.allowFlavor,maxRainbow:cfg.maxRainbow,maxFlavor:cfg.maxFlavor,
        reserveRainbow:cfg.reserveRainbow,reserveFlavor:cfg.reserveFlavor,spentRainbow:0,spentFlavor:0}};
      return {available:true,ok:true,grant:grant.id,expires:grant.expires};
    }
    function disarm(request){if(grant?.id===request?.grant)grant=null;return {available:true,ok:true};}
    const routeProof=c=>JSON.stringify([c?.save?.wildN,c?.adv,c?.save?.team,c?.save?.road]);
    function proof(s){const m=s?.mon;return m?.eligible===true&&s.stock?{id:m.id,baseId:m.baseId,td:m.td,taste:m.taste,stock:s.stock}:null;}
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
      if(!['rainbow','flavor'].includes(plan.kind)||!P().sameAction(plan.intent,intent)){grant=null;return fail('当前方块计划或库存已变化，请重新预演');}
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
        const route=routeProof(fresh);
        result=isRainbow?freshEnv.game.useMystery(cfg.uid):freshEnv.game.feedTaste(cfg.uid,intent.stat);
        const afterContext=context(),after=status({uid:cfg.uid,scope:cfg.scope,horizon:0},afterContext),actual=proof(after);
        const reported=P().normalizeTaste(isRainbow?result?.taste:result?.t);
        if(!result||result.no||result.error||result.trim!=null||route!==routeProof(afterContext)||!after||after.scope!==cfg.scope||after.mon?.uid!==cfg.uid||
          !eq(reported,expectedTaste)||isRainbow&&!eq(P().normalizeTaste(result.before??null),p.taste)||!eq(actual,intent.expected))return revoke('方块原生消费或结果未确认，已撤销授权');
        cfg[spent]++;
        return {available:true,called:true,ok:true,uid:cfg.uid,item,after,spentRainbow:cfg.spentRainbow,spentFlavor:cfg.spentFlavor};
      }catch{return revoke('方块原生动作结果未知，已撤销授权');}
    }
    return {env,status,arm,act,disarm,reset(){grant=null;}};
  }
  const api={create,idleReason};root.PCG_NATURE_NATIVE=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
