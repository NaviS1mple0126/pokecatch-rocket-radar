// Pure nature block planning. Native forecast is limited to the selected owned UID;
// no native calls, save mutations, generalized RNG access or level candies.
(function(root){
  'use strict';
  const ORDER=Object.freeze(['atk','def','spa','spd','spe']);
  const ITEM=Object.freeze({atk:'taste-spicy',def:'taste-sour',spa:'taste-dry',spd:'taste-bitter',spe:'taste-sweet'});
  const RAINBOW='mystery-candy', ITEMS=Object.freeze([RAINBOW,...ORDER.map(s=>ITEM[s])]);
  const MAX=25,CAP=.2,LIN=.4,LIKE0=.1,DIS0=.2,RAISED=2,MAX_DRAWS=64,MAX_FEEDS=128,EPS=1e-9,BOOST_EPS=1e-7;
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  const integer=x=>Number.isSafeInteger(x)&&x>=0;
  const positive=x=>integer(x)&&x>0;
  const uid=x=>typeof x==='string'&&x.length>0&&x.length<=128;
  const stat=x=>ORDER.includes(x);
  const stable=x=>JSON.stringify(x,(_,v)=>object(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  const same=(a,b)=>stable(a)===stable(b);
  const round=x=>Math.round(x*1e6)/1e6;
  const wait=reason=>({kind:'wait',reason}),stop=reason=>({kind:'stop',reason});
  // app.84d26a2ecc.js native TASTES configuration/effect curve.
  function eff(x){const u=Math.min(Math.max(+x||0,0),MAX)/MAX;return CAP*((1-LIN)*(1-(1-u)**2)+LIN*u);}
  function inv(x){let lo=0,hi=MAX;for(let i=0;i<50;i++){const mid=(lo+hi)/2;if(eff(mid)<x)lo=mid;else hi=mid;}return (lo+hi)/2;}
  function normalizeTaste(t){
    if(t===null)return null;
    if(!object(t)||!stat(t.h)||!object(t.up)||Object.keys(t.up).length>RAISED||
       Object.keys(t).some(k=>!['h','up','sw','n'].includes(k)))return undefined;
    const up={},sw={},n=t.n??0;
    if(!integer(n)||t.sw!=null&&!object(t.sw))return undefined;
    for(const k of Object.keys(t.up)){
      const x=t.up[k];if(!stat(k)||k===t.h||!Number.isFinite(x)||x<=0||x>MAX+1e-6)return undefined;
      up[k]=x;
    }
    if(Object.values(up).reduce((a,b)=>a+eff(b),0)>CAP+1e-6)return undefined;
    for(const [k,v] of Object.entries(t.sw||{})){
      if(!own(up,k)||!object(v)||Object.keys(v).some(x=>!['e0','n','i'].includes(x))||!Number.isFinite(v.e0)||v.e0<0||v.e0>CAP+EPS||
        !positive(v.n)||v.n>Math.ceil(MAX)||!integer(v.i)||v.i>=v.n)return undefined;
      sw[k]={e0:v.e0,n:v.n,i:v.i};
    }
    return {h:t.h,up,sw,n};
  }
  const ups=t=>ORDER.filter(k=>t?.up?.[k]>0).sort((a,b)=>t.up[b]-t.up[a]);
  function natureOf(raw){const t=normalizeTaste(raw);if(!t)return null;const up=ups(t);return {up:up[0]||null,dn:t.h,ups:up};}
  const totalBoost=t=>t?ORDER.reduce((n,k)=>n+eff(t.up?.[k]||0),0):0;
  function multipliers(raw){
    const t=normalizeTaste(raw);if(t===undefined)return null;
    return Object.fromEntries(ORDER.map(k=>[k,t?1+eff(t.up[k]||0)-(k===t.h?DIS0:0):1]));
  }
  function drawForTest(raw,rollA,rollB){
    const t=normalizeTaste(raw);
    if(t===undefined||![rollA,rollB].every(x=>Number.isFinite(x)&&x>=0&&x<1))return undefined;
    const possible=ORDER.filter(k=>k!==t?.h),h=possible[Math.floor(rollA*possible.length)],up=ORDER.filter(k=>k!==h);
    return {h,up:{[up[Math.floor(rollB*up.length)]]:round(inv(LIKE0))},sw:{},n:0};
  }
  // For synthetic tests with a bounded roll adapter only. Production consumes
  // the native bridge's sequential [{td,taste}] forecast for the selected UID.
  function forecast(mon,roll,count=15){
    if(!uid(mon?.uid)||!integer(mon.td)||!integer(count)||count>MAX_DRAWS||typeof roll!=='function')return [];
    let taste=normalizeTaste(mon.taste);if(taste===undefined)return [];
    const rows=[];
    for(let i=0;i<count;i++){
      const td=mon.td+i;if(!integer(td+1))return [];
      taste=drawForTest(taste,roll(td,0),roll(td,1));if(!taste)return [];
      rows.push({td:td+1,taste});
    }
    return rows;
  }
  // Exact discrete colored-block step from the native feed function. All
  // projections operate on copies; MAIN independently recomputes before acting.
  function feed(raw,k){
    const t=normalizeTaste(raw);
    if(!t||!stat(k)||t.h===k||!integer(t.n+1))return null;
    const up={...t.up},sw={...t.sw},ranked=ups(t);
    if(!(up[k]>0)&&ranked.length>=RAISED){const least=ranked[ranked.length-1];up[least]=0;delete sw[least];}
    const other=ORDER.filter(v=>v!==k&&up[v]>0).sort((a,b)=>up[b]-up[a])[0];
    if(other){
      const before=sw[other]||{e0:eff(up[other]),n:Math.max(1,Math.ceil(up[other]-EPS)),i:0},i=before.i+1;
      if(i>=before.n){up[other]=0;delete sw[other];}
      else {sw[other]={...before,i};up[other]=inv(before.e0*(1-i/before.n)**2);}
      const free=CAP-ORDER.filter(v=>v!==k).reduce((a,v)=>a+eff(up[v]||0),0);
      up[k]=Math.min(MAX,(up[k]||0)+1,inv(Math.max(0,free)));
    }else {
      if((up[k]||0)>=MAX-EPS)return null;
      up[k]=Math.min(MAX,(up[k]||0)+1);
    }
    delete sw[k];
    for(const v of ORDER){if(up[v]>EPS)up[v]=round(up[v]);else delete up[v];}
    const next=normalizeTaste({h:t.h,up,sw,n:t.n+1});
    return next===undefined?null:next;
  }
  function normalizeStock(stock){
    if(!object(stock)||!ITEMS.every(k=>integer(stock[k])))return null;
    return Object.fromEntries(ITEMS.map(k=>[k,stock[k]]));
  }
  function snapshot(s){
    const m=s?.mon,t=normalizeTaste(m?.taste),stock=normalizeStock(s?.stock);
    if(!uid(s?.scope)||!integer(s.observedAt)||s.sourceReady!==true||!m||!uid(m.uid)||!positive(m.id)||!positive(m.baseId)||
      m.baseId===676||m.id===676||m.eligible!==true||!integer(m.td)||t===undefined||!stock)return null;
    return {scope:s.scope,observedAt:s.observedAt,safe:s.safe===true,uid:m.uid,id:m.id,baseId:m.baseId,td:m.td,taste:t,stock};
  }
  function config(cfg){
    const t=cfg?.target;
    if(cfg?.enabled!==true||!uid(cfg.scope)||!uid(cfg.uid)||!object(t)||!stat(t.up)||!stat(t.dn)||t.up===t.dn||
       t.boost!=null&&(!Number.isFinite(t.boost)||t.boost<0||t.boost>CAP)||
       t.td!=null&&!integer(t.td)||cfg.id!=null&&!positive(cfg.id))return null;
    const topUp=t.topUpStat!=null||t.totalBoost!=null;
    if(t.allowTradeoff!=null&&typeof t.allowTradeoff!=='boolean')return null;
    if(topUp&&(!stat(t.topUpStat??t.up)||(t.topUpStat??t.up)!==t.up||cfg.allowRainbow===true||
      t.totalBoost!=null&&(!Number.isFinite(t.totalBoost)||t.totalBoost<=0||t.totalBoost>CAP)))return null;
    const keys=['maxRainbow','maxFlavor','reserveRainbow','reserveFlavor','spentRainbow','spentFlavor'];
    if(!keys.every(k=>integer(cfg[k]??0)))return null;
    const maxRainbow=cfg.maxRainbow??0,maxFlavor=cfg.maxFlavor??0,spentRainbow=cfg.spentRainbow??0,spentFlavor=cfg.spentFlavor??0;
    if(maxRainbow>MAX_DRAWS||maxFlavor>MAX_FEEDS||spentRainbow>maxRainbow||spentFlavor>maxFlavor)return null;
    return {...cfg,target:{up:t.up,dn:t.dn,boost:CAP,td:t.td??null,allowTradeoff:t.allowTradeoff===true,...(topUp?{topUpStat:t.topUpStat??t.up,totalBoost:CAP}:{})},maxRainbow,maxFlavor,spentRainbow,spentFlavor,
      reserveRainbow:cfg.reserveRainbow??0,reserveFlavor:cfg.reserveFlavor??0};
  }
  function nativeRows(raw,mon){
    if(!Array.isArray(raw)||raw.length>MAX_DRAWS)return null;
    let previous=mon.taste;
    const result=[];
    for(let i=0;i<raw.length;i++){
      const row=raw[i],taste=normalizeTaste(row?.taste),td=mon.td+i+1;
      if(row?.td!==td||!integer(td)||!taste||taste.h===previous?.h||taste.n!==0||Object.keys(taste.sw).length!==0||
        Object.keys(taste.up).length!==1||Math.abs(Object.values(taste.up)[0]-round(inv(LIKE0)))>1e-6)return null;
      result.push({td,taste});previous=taste;
    }
    return result;
  }
  function sameNature(taste,target){const n=natureOf(taste);return !!n&&n.up===target.up&&n.dn===target.dn;}
  function goal(taste,target){
    return sameNature(taste,target)&&eff(taste.up[target.up])>=CAP-EPS;
  }
  // Shared by the read-only quote and each verified feed step. The boost limit is on
  // the requested stat, not the sum of two different positive tastes.
  function projectFlavor(start,target,budget){
    if(!start||start.h!==target.dn||start.h===target.up)return null;
    let taste=start,flavor=0;
    while(!goal(taste,target)&&flavor<budget){taste=feed(taste,target.up);if(!taste)return null;flavor++;}
    return goal(taste,target)?{taste,flavor}:null;
  }
  function changes(before,after,stat){
    return ORDER.filter(k=>k!==stat&&before?.up?.[k]>0&&eff(after?.up?.[k]||0)<eff(before.up[k])-BOOST_EPS)
      .map(k=>({stat:k,from:eff(before.up[k]),to:eff(after?.up?.[k]||0),lost:!(after?.up?.[k]>0)}));
  }
  function proof(s){return {id:s.id,baseId:s.baseId,td:s.td,taste:s.taste,stock:s.stock};}
  function feedPlan(raw,s,options={}){
    const cfg=config(raw),now=options.now??Date.now();
    if(!cfg)return stop('目标或方块授权无效，未执行');
    if(s?.scope&&s.scope!==cfg.scope)return stop('账号或背包已变化');
    if(s?.mon?.uid&&s.mon.uid!==cfg.uid)return stop('所选个体已变化');
    const cur=snapshot(s);
    if(!cur)return wait('等待完整可信的所选自有个体与六项方块库存');
    if(!integer(now)||cur.observedAt>now||now-cur.observedAt>1500||!cur.safe)return wait('等待安全且实时的原生状态');
    if(cfg.id!=null&&cfg.id!==cur.id)return stop('所选个体形态或种类已变化');
    const target=cfg.target,topUp=target.topUpStat!=null,feedStat=target.topUpStat??target.up,flavor=ITEM[feedStat];
    if(topUp&&(!cur.taste||cur.taste.n===0||cur.taste.h!==target.dn||feedStat===cur.taste.h||
      target.td!==null&&target.td!==cur.td))return stop('口味补全只允许已投资个体，保留原讨厌口味与彩虹步次');
    if(target.td!==null&&target.td<cur.td)return stop('选定的彩虹重抽步次已过，需重新预演');
    const rainbowBudget=cfg.allowRainbow===true?Math.min(cfg.maxRainbow-cfg.spentRainbow,Math.max(0,cur.stock[RAINBOW]-cfg.reserveRainbow)):0;
    const flavorBudget=cfg.allowFlavor===true?Math.min(cfg.maxFlavor-cfg.spentFlavor,Math.max(0,cur.stock[flavor]-cfg.reserveFlavor)):0;
    if((target.td===null||target.td===cur.td)&&goal(cur.taste,target))return {kind:'done',reason:'已达到选定性格及口味目标，不再消耗方块',remaining:{rainbow:0,flavor:0}};
    const projected=s.forecast??(options.roll?forecast(cur,options.roll,rainbowBudget):[]);
    const rows=topUp?[]:nativeRows(projected,cur);
    if(!rows)return stop('原生彩虹序列不完整或不一致，未执行');
    let recipe=null;
    const steps=[{td:cur.td,taste:cur.taste},...rows.slice(0,rainbowBudget)];
    for(const [index,candidate] of steps.entries()){
      if(target.td!==null&&candidate.td!==target.td)continue;
      if(!candidate.taste||candidate.taste.h!==target.dn)continue;
      const projection=projectFlavor(candidate.taste,target,flavorBudget);
      if(projection){recipe={rainbow:index,td:candidate.td,...projection};break;}
    }
    if(!recipe)return wait(rainbowBudget>rows.length?'等待覆盖授权预算的原生彩虹预测':'当前授权预算或保底库存内没有可达成目标的方案，未消耗方块');
    const remaining={rainbow:recipe.rainbow,flavor:recipe.flavor},goalView={td:recipe.td,taste:recipe.taste,boost:eff(recipe.taste.up[feedStat]),totalBoost:totalBoost(recipe.taste)};
    const effectChanges=changes(cur.taste,recipe.taste,feedStat);
    // Existing invested flavor losses require explicit approval at the start; a selected rainbow
    // and authorized color may create intermediate taste.n while executing this exact same plan.
    // Do not ask for a second approval mid-plan solely because our verified first flavor was fed.
    if((topUp||cur.taste?.n>0&&cfg.spentRainbow===0&&cfg.spentFlavor===0)&&effectChanges.length&&target.allowTradeoff!==true)
      return {kind:'wait',reason:'选择的口味会减少或消除其它已有正向口味；请核对预计变化并明确确认，未消耗方块',needsConfirmation:true,remaining,goal:goalView,effectChanges};
    const before=proof(cur),kind=recipe.rainbow?'rainbow':'flavor',item=kind==='rainbow'?RAINBOW:flavor;
    const nextTaste=kind==='rainbow'?rows[0]?.taste:feed(cur.taste,feedStat);
    if(!nextTaste||cur.stock[item]<=0)return stop('单颗计划无法复核');
    const expected={...before,td:cur.td+(kind==='rainbow'?1:0),taste:nextTaste,stock:{...before.stock,[item]:before.stock[item]-1}};
    return {kind,reason:kind==='rainbow'?'下一颗彩虹方块已由原生序列确认':'下一颗口味方块已按目标复核',
      remaining,goal:goalView,effectChanges,
      intent:{kind,scope:cur.scope,uid:cur.uid,item,stat:kind==='flavor'?feedStat:null,observedAt:cur.observedAt,before,expected}};
  }
  // Quote the exact shortfall against the selected step, never buy a reserve alone.
  const prices=Object.freeze(Object.fromEntries(ITEMS.map(k=>[k,k===RAINBOW?150:20])));
  function validCaps(c){
    return object(c)&&Object.keys(c).length<=2&&Object.entries(c).every(([k,n])=>ITEMS.includes(k)&&integer(n)&&n<=(k===RAINBOW?MAX_DRAWS:MAX_FEEDS));
  }
  function shopProof(shop){
    if(!shop||!integer(shop.bp)||!object(shop.prices))return null;
    return {bp:shop.bp,prices:Object.fromEntries(ITEMS.filter(k=>shop.prices[k]===prices[k]).map(k=>[k,prices[k]]))};
  }
  function plan(raw,s,options={}){
    const actual=feedPlan(raw,s,options),cfg=config(raw);
    if(!cfg||actual.kind==='done'||actual.kind==='stop'||actual.kind!=='wait'||actual.needsConfirmation)return actual;
    if(!options.quotePurchase&&!validCaps(cfg.purchaseCaps))return actual;
    const cur=snapshot(s),shop=shopProof(s?.shop);
    if(!cur||!cur.safe||!shop)return actual;
    const flavor=ITEM[cfg.target.up],caps=options.quotePurchase?{[RAINBOW]:MAX_DRAWS,[flavor]:MAX_FEEDS}:cfg.purchaseCaps;
    if(Object.keys(caps).some(k=>k!==RAINBOW&&k!==flavor))return stop('方块购买授权无效');
    if(cur.stock[RAINBOW]<cfg.reserveRainbow&&cfg.allowRainbow||cur.stock[flavor]<cfg.reserveFlavor)return wait('当前库存低于保留数量，请调整保留数量后再购买');
    const virtual={...s,stock:{...cur.stock}};
    for(const [k,n] of Object.entries(caps))virtual.stock[k]+=n;
    const projected=feedPlan(cfg,virtual,options);
    if(!projected.remaining)return actual;
    const needs=Object.fromEntries([[RAINBOW,Math.max(0,projected.remaining.rainbow-Math.max(0,cur.stock[RAINBOW]-cfg.reserveRainbow))],
      [flavor,Math.max(0,projected.remaining.flavor-Math.max(0,cur.stock[flavor]-cfg.reserveFlavor))]].filter(([,n])=>n>0));
    const entries=Object.entries(needs),cost=entries.reduce((sum,[k,n])=>sum+(prices[k]??0)*n,0);
    if(!entries.length)return actual;
    if(entries.some(([k,n])=>n>(caps[k]??0)||shop.prices[k]!==prices[k]))return {...wait(s.shop.reason||'对战塔尚未解锁所需方块'),remaining:projected.remaining};
    if(shop.bp<cost)return {...wait('对战点不足：需要 '+cost+'，当前 '+shop.bp),remaining:projected.remaining};
    const purchase={items:needs,cost,bp:shop.bp,prices:Object.fromEntries(entries.map(([k])=>[k,prices[k]]))};
    if(projected.needsConfirmation)return {...projected,purchase};
    const [item,missing]=entries[0],quantity=missing>=10?10:1,before={...proof(cur),shop},expected={...before,stock:{...cur.stock,[item]:cur.stock[item]+quantity},shop:{...shop,bp:shop.bp-quantity*prices[item]}};
    return {...projected,kind:'purchase',purchase,reason:'先购买缺少的方块，再继续喂食',intent:{kind:'purchase',scope:cur.scope,uid:cur.uid,item,quantity,cost:quantity*prices[item],observedAt:cur.observedAt,before,expected}};
  }
  // Quote only. No native calls, no persistent state, and no spending authority for
  // inspecting a forecast. Session/native independently re-plan against a fresh snapshot.
  function proposals(s,target,opts={}){
    const blank=(status,reason)=>({status,reason,rows:[],keep:null,best:null});
    const up=target?.up,dn=target?.dn,horizon=opts.horizon??10,rR=opts.reserveRainbow??0,rF=opts.reserveFlavor??0;
    if(!stat(up)||!stat(dn)||up===dn)return blank('invalid','请选择不同的提高与降低属性');
    if(![10,15,30,64].includes(horizon)||![rR,rF].every(x=>integer(x)&&x<=999999))return blank('invalid','预测范围或库存保留数无效');
    const m=s?.mon,taste=normalizeTaste(m?.taste),stock=normalizeStock(s?.stock);
    if(s?.sourceReady!==true||!uid(s.scope)||!uid(m?.uid)||!integer(m.td)||!positive(m.id)||!positive(m.baseId)||taste===undefined)
      return blank('invalid','等待完整的个体与当前口味');
    const now=opts.now??Date.now(),fresh=integer(now)&&integer(s.observedAt)&&s.observedAt<=now&&now-s.observedAt<=1500;
    const forecast=nativeRows(s.forecast,{td:m.td,taste});
    const complete=forecast&&forecast.length>=horizon;
    // A missing forecast must never hide a verified, already-complete zero-action result.
    if(!complete&&!goal(taste,{up,dn}))return blank('invalid','原生彩虹序列不完整，请刷新后重新预览');
    const shop=shopProof(s.shop),item=ITEM[up],cache=new Map();
    const supply=(item,need,reserve)=>{
      const have=stock?.[item]??null,available=have==null?null:Math.max(0,have-reserve);
      const short=available==null?null:Math.max(0,need-available),price=shop?.prices[item]??null;
      return {item,need,stock:have,reserve,available,short,price,after:have==null?null:have+short-need};
    };
    const rows=[{td:m.td,taste},...(complete?forecast.slice(0,horizon):[])].map((step,i)=>{
      const hate=step.taste?.h,kind=i?'reroll':'keep',exact=up!==hate&&hate===dn;
      const row={up,dn:hate??null,td:step.td,kind,exact,rainbows:i,flavors:null,item,losses:[],final:null,
        needsReset:false,needsChoice:false,resources:null,executable:false,cfg:null,reason:null};
      if(!hate||hate===up)return {...row,reason:hate?'此步降低目标属性，无法培养':'当前尚无口味，需要先使用彩虹'};
      const key=JSON.stringify(step.taste);
      if(!cache.has(key))cache.set(key,projectFlavor(step.taste,{up,dn:hate},MAX_FEEDS));
      const projected=cache.get(key);
      if(!projected)return {...row,reason:'口味方块无法核实达到目标的用量'};
      const flavors=projected.flavor,final={...natureOf(projected.taste),boost:eff(projected.taste.up[up])};
      const losses=changes(taste,projected.taste,up),needsReset=!!(i&&taste?.n>0);
      const rainbow=supply(RAINBOW,i,rR),flavor=supply(item,flavors,rF),goods=[rainbow,flavor],bp=shop?.bp??null;
      const cost=goods.every(x=>x.short!==null&&(!x.short||x.price!==null))?goods.reduce((v,x)=>v+x.short*(x.price??0),0):null;
      const bpShort=cost===0?0:bp===null||cost===null?null:Math.max(0,cost-bp);
      const resources={rainbow,flavor,bp,cost,bpAfter:bp===null||cost===null||bpShort>0?null:bp-cost,bpShort};
      const done=i===0&&flavors===0;
      const reason=done?null:m.eligible!==true||s.readOnly===true||m.id===676||m.baseId===676?s.reason||m.reason||'当前位置仅供查看':
        !fresh?'预览已过期，请刷新':!stock?'库存未核实，请刷新':
        goods.some(x=>x.need>0&&x.stock<x.reserve)?'当前库存低于保留数量，请调整保留数量':
        cost===null?s.shop?.reason||'所需方块购买资格或价格待核实':bpShort>0?'对战点不足，还差 '+bpShort+' 点':null;
      const caps=Object.fromEntries(goods.filter(x=>x.short>0).map(x=>[x.item,x.short]));
      const cfg=!done&&!reason?{enabled:true,scope:s.scope,uid:m.uid,id:m.id,target:{up,dn:hate,td:step.td,boost:CAP,
        allowTradeoff:false,...(!i&&taste?.n>0?{topUpStat:up,totalBoost:CAP}:{})},
        allowRainbow:i>0,allowFlavor:true,maxRainbow:i,maxFlavor:flavors,reserveRainbow:rR,reserveFlavor:rF,
        spentRainbow:0,spentFlavor:0,...(cost>0?{purchaseCaps:caps}:{})}:null;
      return {...row,flavors,final,losses,needsReset,needsChoice:!exact||i>0||losses.length>0||cost>0,
        resources,done,executable:!!cfg,cfg,reason};
    });
    const keep=rows[0].final?rows[0]:null,hit=rows.filter(x=>x.exact&&x.final);
    const metric=x=>[Number(x.needsReset||x.losses.length>0),Number(x.resources.cost>0),x.resources.cost,x.rainbows,x.flavors];
    const compare=(a,b)=>{const aa=metric(a),bb=metric(b);for(let i=0;i<aa.length;i++)if(aa[i]!==bb[i])return aa[i]-bb[i];return 0;};
    const best=hit.filter(x=>x.done||x.executable).sort(compare)[0]||null;
    return {rows,keep,best,status:best?.done?'done':best?'ready':hit.length?'blocked':'no-match',
      reason:best?.done?'已达目标，无需消耗':best?null:hit.length?hit[0].reason:'未来 '+horizon+' 次没有符合目标的性格'};
  }
  function sameAction(a,b){
    return !!a&&!!b&&same({kind:a.kind,scope:a.scope,uid:a.uid,item:a.item,stat:a.stat,quantity:a.quantity,cost:a.cost,before:a.before,expected:a.expected},
      {kind:b.kind,scope:b.scope,uid:b.uid,item:b.item,stat:b.stat,quantity:b.quantity,cost:b.cost,before:b.before,expected:b.expected});
  }
  function verify(intent,before,after,now=Date.now()){
    const b=snapshot(before),a=snapshot(after);
    if(intent?.kind==='purchase'){
      if(!b||!a||!integer(now)||a.observedAt<=intent.observedAt||a.observedAt>now||now-a.observedAt>1500||b.observedAt!==intent.observedAt||
        b.scope!==intent.scope||a.scope!==intent.scope||b.uid!==intent.uid||a.uid!==intent.uid||!integer(intent.quantity)||intent.quantity<=0||
        !ITEMS.includes(intent.item)||intent.cost!==intent.quantity*prices[intent.item]||
        !same({...proof(b),shop:shopProof(before.shop)},intent.before)||!same({...proof(a),shop:shopProof(after.shop)},intent.expected)||
        !same(a.taste,b.taste)||a.td!==b.td||a.id!==b.id||a.baseId!==b.baseId||
        !ITEMS.every(k=>a.stock[k]===b.stock[k]+(k===intent.item?intent.quantity:0))||before.shop?.prices?.[intent.item]!==prices[intent.item]||
        after.shop?.bp!==before.shop?.bp-intent.cost)return stop('方块购买结果未确认，禁止重复购买');
      return {kind:'verified',uid:a.uid,item:intent.item};
    }
    if(!intent||!b||!a||!integer(now)||a.observedAt<=intent.observedAt||a.observedAt>now||now-a.observedAt>1500||
       b.observedAt!==intent.observedAt||!same(proof(b),intent.before)||!same(proof(a),intent.expected)||
       b.scope!==intent.scope||a.scope!==intent.scope||b.uid!==intent.uid||a.uid!==intent.uid||b.id!==a.id||b.baseId!==a.baseId||
       !ITEMS.includes(intent.item)||!ITEMS.every(k=>a.stock[k]===b.stock[k]-(k===intent.item?1:0))||
       intent.kind==='rainbow'&&(intent.item!==RAINBOW||a.td!==b.td+1||a.taste?.n!==0||a.taste?.h===b.taste?.h)||
       intent.kind==='flavor'&&(!stat(intent.stat)||intent.item!==ITEM[intent.stat]||a.td!==b.td||!same(a.taste,feed(b.taste,intent.stat)))||
       !['rainbow','flavor'].includes(intent.kind))return stop('方块消费或目标个体结果未确认，禁止重复执行');
    return {kind:'verified',uid:a.uid,item:intent.item};
  }
  const api={ORDER,ITEM,ITEMS,RAINBOW,MAX_DRAWS,MAX_FEEDS,eff,totalBoost,natureOf,multipliers,normalizeTaste,normalizeStock,forecast,feed,config,plan,proposals,sameAction,verify,validCaps,shopProof,prices};
  root.PCG_NATURE_PLANNER=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
