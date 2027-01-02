// 只读现有账号的彩虹/口味方块预览；调用游戏已加载的纯口味计算，不执行喂食、重抽或保存。
(function (root) {
  'use strict';
  const stats = ['atk','def','spa','spd','spe'];
  const item = Object.freeze({ atk:'taste-spicy', def:'taste-sour', spa:'taste-dry', spd:'taste-bitter', spe:'taste-sweet' });
  const rainbow = 'mystery-candy', items = [rainbow,...stats.map(k=>item[k])], cap = .2;
  const object = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const int = x => Number.isSafeInteger(x) && x >= 0;
  const stat = x => stats.includes(x);
  const uid = x => typeof x === 'string' && x.length > 0 && x.length <= 128 && !/^(?:t|c|f):/.test(x);
  const tdOf = mon => mon?.td == null ? 0 : int(mon.td) ? mon.td : null;
  const copy = value => value === null ? null : JSON.parse(JSON.stringify(value));
  const categories=['topup','ranked','maxrank','search','all'];
  const own = (a,k) => Object.prototype.hasOwnProperty.call(a,k);

  // 当前版本原生 taste 的唯一字段；旧数据缺少 sw/n 时沿用游戏自己的空值语义。
  function normalizeTaste(value,tastes) {
    if(value == null)return null;
    if(!object(value)||!stat(value.h)||!object(value.up)||Object.keys(value.up).length>2||
      Object.entries(value.up).some(([k,n])=>!stat(k)||k===value.h||!Number.isFinite(n)||n<=0||n>25+1e-6))return undefined;
    const sw=value.sw??{},n=value.n??0;
    if(!object(sw)||!int(n)||Object.entries(sw).some(([k,x])=>!own(value.up,k)||!object(x)||
      !Number.isFinite(x.e0)||x.e0<0||x.e0>cap+1e-8||!int(x.n)||!(x.n>0)||!int(x.i)||x.i>=x.n))return undefined;
    const result={h:value.h,up:Object.fromEntries(stats.filter(k=>own(value.up,k)).map(k=>[k,value.up[k]])),
      sw:Object.fromEntries(stats.filter(k=>own(sw,k)).map(k=>[k,{e0:sw[k].e0,n:sw[k].n,i:sw[k].i}])),n};
    return tastes?.valid?.(copy(result))===true ? result : undefined;
  }
  function projectedNature(value,tastes) {
    const reported=value===null?null:tastes.natureOf(copy(value));
    if(value!==null&&(!object(reported)||reported.dn!==value.h||reported.up!==null&&!stat(reported.up)||
      reported.up===reported.dn))return null;
    const multipliers={};
    for(const k of stats){
      const v=tastes.mult(copy(value),k);
      if(!Number.isFinite(v)||v<.8-1e-7||v>1.2+1e-7)return null;
      multipliers[k]=v;
    }
    const up=reported?.up??null,dn=reported?.dn??null;
    const positiveStats=stats.filter(k=>multipliers[k]>1+1e-9);
    const boostTotal=positiveStats.reduce((sum,k)=>sum+multipliers[k]-1,0);
    return {up,dn,key:typeof reported?.key==='string'?reported.key:up&&dn?up+dn:null,
      boost:up?Math.max(0,multipliers[up]-1):0,boostTotal,positiveStats,multipliers};
  }
  function validApi(env) {
    const {game,tastes,config,forms}=env||{},t=config?.TASTES;
    return !!game&&typeof game.getMon==='function'&&typeof game.fixedRoll==='function'&&typeof game.tastesOpen==='function'&&
      typeof game.itemCount==='function'&&typeof game.bagOk==='function'&&typeof forms?.baseOf==='function'&&
      ['draw','feed','valid','natureOf','mult'].every(k=>typeof tastes?.[k]==='function')&&
      t?.CAP===cap&&t?.MAX===25&&t?.RAISED===2&&t?.DIS0===cap&&
      stats.every(k=>tastes.ITEM?.[k]===item[k]);
  }
  // eventTeams 与 link.stash.team 保存历史/其他地区配队，并不等同当前在场。
  // Game.activeTeam() 会改写 road，因此仅按原生当前路线、战斗和活动的实际成员作只读核对。
  function occupiedUids(save) {
    // 原生送出槽位允许中间 null，非空 UID 仍严格核实。
    const adv=save?.adv,allies=adv?.battle?.allies,lists=[save?.team,save?.road,Array.isArray(allies)?allies.filter(u=>u!==null):allies,adv?.league?.team];
    const eventKeys=[];
    if(adv?.event&&!adv.event.raid&&adv.event.id!=null)eventKeys.push(String(adv.event.id));
    if(adv?.league?.reg!=null)eventKeys.push('league:'+adv.league.reg);
    if(adv?.zone?.id!=null&&(!adv.zone.riddle||adv.zone.elite))eventKeys.push('zone:'+adv.zone.id);
    if(eventKeys.length&&save.eventTeams!=null&&!object(save.eventTeams))return null;
    for(const key of eventKeys)lists.push(save.eventTeams?.[key]);
    if(!Array.isArray(save?.team)||lists.some(x=>x!=null&&(!Array.isArray(x)||x.some(u=>typeof u!=='string'||!u.length||u.length>128))))return null;
    return new Set(lists.flatMap(x=>x||[]));
  }
  // 自有且实际仍在 save.mons 的电脑/主队/路线活动成员可操作；外出、借用、交易与身份冲突仍不授权。
  function pcRows(save) {
    if(!Array.isArray(save?.mons)||save.mons.length>20000||!Array.isArray(save.team)||!occupiedUids(save))return null;
    const away=new Set();
    const mark=x=>{const u=typeof x==='string'?x:x?.mon?.uid??x?.uid;if(uid(u))away.add(u);};
    if(save.pension?.mons!=null&&!Array.isArray(save.pension.mons)||save.under?.slots!=null&&!Array.isArray(save.under.slots))return null;
    for(const x of save.pension?.mons||[])mark(x);
    for(const slot of save.under?.slots||[]){if(slot?.mons!=null&&!Array.isArray(slot.mons))return null;for(const x of slot?.mons||[])mark(x);}
    for(const k of ['worldOuts','mktOut'])if(save[k]!=null&&!Array.isArray(save[k]))return null;
    for(const x of [save.tradeOut,save.tradeIn,...(save.worldOuts||[]),...(save.mktOut||[])])mark(x);
    const counts=new Map();for(const mon of save.mons)if(uid(mon?.uid))counts.set(mon.uid,(counts.get(mon.uid)||0)+1);
    return save.mons.filter(mon=>uid(mon?.uid)&&counts.get(mon.uid)===1&&!away.has(mon.uid)&&!mon.lent&&
      int(mon.id)&&mon.id>0&&int(mon.level)&&mon.level>=1&&mon.level<=100&&tdOf(mon)!==null);
  }
  // Current own PC, team and activity parties are actionable; actual pension/underground storage is display-only.
  function ownedRows(save){
    const pc=pcRows(save);if(!pc)return null;
    const valid=m=>uid(m?.uid)&&!m.lent&&int(m.id)&&m.id>0&&int(m.level)&&m.level>=1&&m.level<=100&&tdOf(m)!==null;
    const away=new Set([save.tradeOut,save.tradeIn,...(save.worldOuts||[]),...(save.mktOut||[])].map(x=>x?.mon?.uid).filter(uid)),team=new Set(save.team);
    const reserved=occupiedUids(save);if(!reserved)return null;
    const raw=[...save.mons.map(m=>({m,location:team.has(m?.uid)?'team':reserved.has(m?.uid)?'reserved':'pc'})),
      ...(save.pension?.mons||[]).map(x=>({m:x?.mon,location:'nursery'})),
      ...(save.under?.slots||[]).flatMap(x=>(x?.mons||[]).map(m=>({m,location:'underground'})))];
    const counts=new Map();for(const {m} of raw)if(uid(m?.uid))counts.set(m.uid,(counts.get(m.uid)||0)+1);
    const pcIds=new Set(pc.map(m=>m.uid));
    return raw.filter(({m,location})=>valid(m)&&counts.get(m.uid)===1&&!away.has(m.uid)&&(!['pc','team','reserved'].includes(location)||pcIds.has(m.uid)));
  }
  function pcMon(env,mon,location='pc') {
    const {game,tastes,forms}=env;
    const taste=normalizeTaste(mon.taste,tastes),baseId=forms.baseOf(mon.id),local=['pc','team','reserved'].includes(location);
    if(local&&game.getMon(mon.uid)!==mon||!int(baseId)||baseId<1||taste===undefined)return null;
    const nature=projectedNature(taste,tastes);
    if(!nature)return null;
    const unlocked=game.tastesOpen()===true,bagBlocked=local&&game.bagOk(mon)!==null,trimRisk=baseId===676||mon.id===676;
    const unknown=Object.hasOwn(env,'build')&&!env.build,eligible=local&&unlocked&&!bagBlocked&&!trimRisk&&!unknown,tasteInvested=(taste?.n??0)>0,boostTotal=nature.boostTotal;
    return {uid:mon.uid,id:mon.id,baseId,level:mon.level,location,shiny:mon.shiny===true,td:tdOf(mon),taste,nature,
      eligible,tasteInvested,boostTotal,positiveStats:nature.positiveStats,allowedFlavorStats:taste?stats.filter(k=>k!==taste.h):[],needsTopUp:eligible&&tasteInvested&&boostTotal<cap-1e-7,
      reason:unknown?(env.unsafeReason||'性格培养尚未核实当前游戏版本'):!local?'此位置的精灵当前仅可查看':!unlocked?'尚未解锁口味方块':bagBlocked?'当前地区背包不能对该精灵喂食':trimRisk?'方块可能改变多丽米亚形态，自动喂食暂不开放':null};
  }
  function stockOf(env) {
    if(!object(env.save.items))return null;
    const out={};
    for(const k of items){
      const n=env.game.itemCount(k),saved=env.save.items[k]??0;
      if(!int(n)||!int(saved)||n!==saved)return null;
      out[k]=n;
    }
    return out;
  }
  const header=env=>({scope:typeof env?.scope==='string'?env.scope:null,observedAt:int(env?.observedAt)?env.observedAt:null,
    sourceReady:env?.sourceReady===true,safe:env?.safe===true});
  const sourceOK=(env,req)=>env?.sourceReady===true&&typeof env.scope==='string'&&!!env.scope&&int(env.observedAt)&&
    (req.scope===undefined||req.scope===env.scope);

  // 面板在可见时检查轻量名册标记，只有资料或能力变化才重读；不用定时遍历整份库存。
  const rosterRef=new WeakMap();let nextRoster=0;
  function signal(env,req){
    if(!sourceOK(env,req)||!Array.isArray(env.save?.mons))return null;
    const s=env.save,r=s.mons;if(!rosterRef.has(r))rosterRef.set(r,++nextRoster);
    const stamp=JSON.stringify([rosterRef.get(r),r.length,r.at(-1)?.uid,s.pension?.mons?.length,
      s.team,s.adv?.unlocked,env.readVerified===true,!!env.build,env.purchaseVerified===true]);
    return {scope:env.scope,stamp};
  }
  function inventory(env,req={}) {
    if(req.signalOnly===true)return signal(env,req);
    const head={...header(env),...signal(env,req)}, fail=reason=>({...head,complete:false,rows:[],total:null,offset:null,nextOffset:null,reason});
    const offset=req.offset??0,limit=req.limit??100,filter=req.filter??'topup',shinyOnly=req.shinyOnly===true,ids=req.ids??[];
    if(!Array.isArray(ids)||ids.length>128||ids.some(id=>!int(id)||id<1)||filter==='search'&&!ids.length||req.shinyOnly!=null&&typeof req.shinyOnly!=='boolean'||!categories.includes(filter)||!sourceOK(env,req)||!validApi(env)||!int(offset)||!int(limit)||limit<1||limit>100)return fail('当前账号、原生接口或筛选待核实');
    const rankMax=env.config?.UNDERGROUND?.RANK_MAX,rankKnown=int(rankMax)&&rankMax>0&&typeof env.game.rankOf==='function';
    if(['ranked','maxrank'].includes(filter)&&!rankKnown)return fail('游戏升阶上限暂不可核实');
    try{
      const rows=ownedRows(env.save);
      if(!rows)return fail('自有精灵数据未完整加载');
      const scanPage=req.scanPage===true,matches=[],candidates=[],wanted=new Set(ids);let skipped=0;
      const order=(a,b)=>a.id-b.id||Number(b.shiny===true)-Number(a.shiny===true)||a.uid.localeCompare(b.uid);
      // Look through current ownership and cheap category conditions for continuity. Expensive
      // per-individual projections on the picker path run only for the requested slice.
      const topup=filter==='topup',search=filter==='search',all=filter==='all';
      for(const {m:mon,location} of rows){
        if(shinyOnly&&mon.shiny!==true)continue;
        if(!all&&(search?!wanted.has(mon.id):topup?mon.taste==null||!(Number(mon.taste.n)>0):mon.taste!=null))continue;
        try{
          const rank=rankKnown?env.game.rankOf(mon):null;
          if(rankKnown&&(!int(rank)||rank>rankMax)){skipped++;continue;}
          if(!all&&!topup&&!search&&(filter==='ranked'?rank<1:rank!==rankMax))continue;
          candidates.push({mon,location,rank});
        }catch{skipped++;}
      }
      candidates.sort((a,b)=>order(a.mon,b.mon));
      if(scanPage&&offset>candidates.length)return fail('候选分页已变化，请重新读取');
      if(scanPage&&offset>0)skipped=0; // initial page already reported unverified ranks
      for(const {mon,location,rank} of (scanPage?candidates.slice(offset,offset+limit):candidates)){
        try{
          const row=pcMon(env,mon,location);
          if(!row){skipped++;continue;}
          if(topup&&(!row.tasteInvested||row.boostTotal>=cap-1e-7))continue;
          const {taste,...projected}=row;matches.push({...projected,rank,needsTopUp:row.tasteInvested&&row.boostTotal<cap-1e-7});
        }catch{skipped++;}
      }
      if(scanPage)return {...head,filter,shinyOnly,scanPage:true,complete:true,rows:matches,skipped,total:candidates.length,offset,
        nextOffset:offset+limit<candidates.length?offset+limit:null,reason:null};
      if(offset>matches.length)return fail('候选分页已变化，请重新读取');
      return {...head,filter,shinyOnly,complete:true,rows:matches.slice(offset,offset+limit),skipped,total:matches.length,offset,
        nextOffset:offset+limit<matches.length?offset+limit:null,reason:null};
    }catch{return fail('原生电脑库存读取失败');}
  }
  function targetOf(goal) {
    if(goal==null)return null;
    if(!object(goal)||!stat(goal.up)||!stat(goal.dn)||goal.up===goal.dn||
      goal.boost!=null&&(!Number.isFinite(goal.boost)||goal.boost<0||goal.boost>cap)||
      goal.td!=null&&!int(goal.td))return undefined;
    const topUp=goal.topUpStat!=null||goal.totalBoost!=null;
    if(topUp&&(goal.topUpStat!=null&&goal.topUpStat!==goal.up||goal.boost!=null||
      goal.totalBoost!=null&&(!Number.isFinite(goal.totalBoost)||goal.totalBoost<=0||goal.totalBoost>cap)||
      goal.allowTradeoff!=null&&typeof goal.allowTradeoff!=='boolean'))return undefined;
    return {up:goal.up,dn:goal.dn,boost:goal.boost??0,td:goal.td??null,topUp,
      totalBoost:topUp?(goal.totalBoost??cap):null,allowTradeoff:topUp&&goal.allowTradeoff===true};
  }
  // 每颗普通方块只喂副本中的指定喜好，不改变讨厌项或 td；原生无效果/达到上限立即停止。
  function flavorPlan(taste,goal,tastes) {
    if(taste===null||taste.h!==goal.dn)return null;
    let current=copy(taste);const before=projectedNature(current,tastes);if(!before)return null;
    for(let count=0;count<=200;count++){
      const n=projectedNature(current,tastes);
      if(!n)return null;
      if(n.up===goal.up&&n.dn===goal.dn&&n.boost+1e-7>=goal.boost&&
        (goal.totalBoost==null||n.boostTotal+1e-7>=goal.totalBoost)){
        const effectChanges=stats.filter(k=>k!==goal.up&&before.multipliers[k]>1+1e-7&&
          n.multipliers[k]<before.multipliers[k]-1e-7).map(k=>({stat:k,from:before.multipliers[k]-1,
          to:Math.max(0,n.multipliers[k]-1),lost:n.multipliers[k]<=1+1e-7}));
        return {stat:goal.up,item:item[goal.up],count,final:n,effectChanges};
      }
      if(count===200)return null;
      const next=tastes.feed(copy(current),goal.up);
      if(!next?.t||next.no)return null;
      const clean=normalizeTaste(next.t,tastes);
      if(!clean||clean.h!==current.h||JSON.stringify(clean)===JSON.stringify(current))return null;
      current=clean;
    }
    return null;
  }
  function preview(env,req={}) {
    const head=header(env), fail=reason=>({...head,complete:false,mon:null,stock:null,forecast:[],rows:[],plan:null,reason});
    const horizon=req.horizon??10,target=targetOf(req.target);
    if(!sourceOK(env,req)||!validApi(env)||!uid(req.uid)||!int(horizon)||horizon>64||target===undefined)
      return fail('当前账号、原生规则、目标或预测范围待核实');
    try{
      const readOnly=req.readOnly===true&&target===null;
      const own=readOnly?ownedRows(env.save)?.find(row=>row.m.uid===req.uid):null;
      const raw=readOnly?own?.m:pcRows(env.save)?.find(mon=>mon.uid===req.uid);
      const mon=raw&&pcMon(env,raw,own?.location??(env.save.team.includes(raw.uid)?'team':occupiedUids(env.save)?.has(raw.uid)?'reserved':'pc'));
      if(!mon||mon.td>Number.MAX_SAFE_INTEGER-horizon)return fail('当前选择已不在可核实的自有库存');
      const stock=stockOf(env);if(!stock&&!readOnly)return fail('当前背包方块库存待核实');
      if(Object.hasOwn(env,'build')&&!env.build&&env.readVerified!==true)return {...head,complete:true,mon:{...mon,eligible:false},stock,forecast:[],rows:[],plan:null,readOnly:true,compatibilityUnknown:true,reason:env.unsafeReason||'性格培养尚未核实当前游戏版本'};
      const predictionOnly=Object.hasOwn(env,'build')&&!env.build;
      if(readOnly||predictionOnly)mon.eligible=false;
      const forecast=[],rows=[];let current=copy(mon.taste),plan=null;
      for(let i=0;i<=horizon;i++){
        if(i>0){
          let draw=0;
          const next=env.tastes.draw(copy(current),()=>{
            if(draw>=2)throw Error('彩虹方块随机调用次数变化');
            const n=env.game.fixedRoll('taste',mon.uid+':'+(mon.td+i-1),draw++);
            if(!Number.isFinite(n)||n<0||n>=1)throw Error('原生固定随机值无效');
            return n;
          });
          if(draw!==2)throw Error('彩虹方块随机调用次数变化');
          current=normalizeTaste(next,env.tastes);
          if(!current)throw Error('原生口味结果不完整');
        }
        const nature=projectedNature(current,env.tastes);if(!nature)throw Error('原生性格结果不完整');
        if(i>0)forecast.push({td:mon.td+i,taste:copy(current)});
        const isTopUp=target?.topUp===true;
        const targetEligible=!isTopUp||(i===0&&mon.tasteInvested&&mon.eligible&&current?.h===target.dn);
        const flavor=target&&targetEligible&&(target.td===null||target.td===mon.td+i)?flavorPlan(current,target,env.tastes):null;
        const row={rainbows:i,td:mon.td+i,...nature,allowedFlavorStats:current?stats.filter(k=>k!==current.h):[],flavor};
        if(i>0)rows.push(row);
        // 以最少彩虹方块优先；同一讨厌项下再由确定性指定颜色的方块得到目标主提升项。
        if(!plan&&flavor)plan={rainbows:i,targetTd:row.td,flavorStat:flavor.stat,flavorItem:flavor.item,flavorCount:flavor.count,
          rainbowShort:Math.max(0,i-stock[rainbow]),flavorShort:Math.max(0,flavor.count-stock[flavor.item]),
          available:mon.eligible&&i<=stock[rainbow]&&flavor.count<=stock[flavor.item],final:flavor.final,
          effectChanges:flavor.effectChanges,needsConfirmation:isTopUp&&flavor.effectChanges.length>0&&!target.allowTradeoff};
      }
      let recommendation;
      if(req.recommendation===true)try{recommendation=root.PCG_NATURE_RECOMMENDATION?.recommend(env,copy(raw))??null;}catch{recommendation=null;}
      return {...head,complete:true,mon,stock,forecast,rows,plan:predictionOnly?null:plan,readOnly:readOnly||predictionOnly,reason:predictionOnly?'只读性格预测已核实；自动培养规则待核实':mon.reason,...(req.recommendation===true?{recommendation}:{})};
    }catch{return fail('原生口味预览无法核实，本次不显示预测');}
  }
  const api={inventory,preview,normalizeTaste,projectedNature,flavorPlan,occupiedUids};
  root.PCG_NATURE_FORECAST=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
