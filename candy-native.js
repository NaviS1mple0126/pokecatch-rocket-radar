// MAIN: native useItem only, exact ownership/quote/action proof, no purchases or rank actions.
(function(root){
  'use strict';
  const P=root.PCG_CANDY_PLANNER,nat=P.nat,uid=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/^(?:c|t|f):/.test(x);
  function create({getNamespace,getBuild=()=>null,compatReason=()=>null,context,scopeOf,sourceReady,idleReason,now=Date.now}){
    let grant=null,lastArm=0,lastAction=0;
    function env(c=context()){
      const ns=getNamespace(),g=ns?.Game,s=c?.save;if(!s||!uid(scopeOf(s)))return null;
      const ready=sourceReady()===true,reason=!ready?'等待游戏同步':root.document?.hidden?'等待游戏可见':idleReason(c);
      if(!g||!['getMon','bagOk','capFor','capped','rankOf','xpForNext','expCandyXp','itemCount','useItem','currentRegion'].every(k=>typeof g[k]==='function')||
        !P.EXP.every(k=>ns.CONFIG?.EXP_CANDIES?.[k])||ns.CONFIG?.MAX_LEVEL!==100)return null;
      return {ns,g,s,c,scope:scopeOf(s),ready,reason};
    }
    // Ownership is verified independent of target selection. Exclude external/copy identities,
    // pension/underground/trade records even if a stale PC alias exists.
    function ownRows(e){
      const {s}=e,away=new Set(),counts=new Map(),mark=m=>{const u=m?.mon?.uid??m?.uid??m;if(!uid(u))return false;away.add(u);return true;};
      if(!Array.isArray(s.mons)||s.mons.length>20000||!Array.isArray(s.team)||s.team.some(x=>!uid(x))||
        s.pension?.mons!=null&&!Array.isArray(s.pension.mons)||s.under?.slots!=null&&!Array.isArray(s.under.slots))return null;
      for(const x of s.pension?.mons||[])if(!mark(x))return null;
      for(const slot of s.under?.slots||[]){if(!Array.isArray(slot?.mons))return null;for(const x of slot.mons)if(!mark(x))return null;}
      for(const k of ['worldOuts','mktOut']){if(s[k]!=null&&!Array.isArray(s[k]))return null;for(const x of s[k]||[])if(x?.mon&&!mark(x.mon))return null;}
      for(const x of [s.tradeIn,s.tradeOut])if(x?.mon&&!mark(x.mon))return null;
      for(const m of s.mons)if(uid(m?.uid))counts.set(m.uid,(counts.get(m.uid)||0)+1);
      return s.mons.filter(m=>uid(m?.uid)&&counts.get(m.uid)===1&&!away.has(m.uid)&&!m.lent&&nat(m.id)&&m.id>0&&nat(m.level)&&m.level>=1&&m.level<=100);
    }
    function identity(e,m,exact=true){
      const g=e.g,rank=g.rankOf(m),cap=g.capFor(m),xp=m.xp;
      if(!g.DEX?.[m.id]||!nat(cap)||cap<1||cap>100||m.level>cap||!nat(rank)||rank>5||!nat(xp))return null;
      const location=e.s.team.includes(m.uid)?'team':'pc',eligible=(!exact||g.getMon(m.uid)===m)&&g.bagOk(m)===null&&(m.level===cap||g.capped(m)===false);
      return {uid:m.uid,id:m.id,shiny:m.shiny===true,location,rank,level:m.level,cap,xp,eligible};
    }
    function stock(e){
      const g=e.g,stocks=P.counts(Object.fromEntries(P.ITEMS.map(k=>[k,g.itemCount(k)]))),values=Object.fromEntries(P.EXP.map(k=>[k,g.expCandyXp(k)]));
      return stocks&&P.EXP.every(k=>nat(values[k])&&values[k]>0)?{stock:stocks,values}:null;
    }
    function inventory(req,c){
      const e=env(c),offset=req.offset??0,limit=req.limit??100;if(!e?.ready||req.scope&&req.scope!==e.scope||!nat(offset)||!nat(limit)||limit<1||limit>100)return null;
      const raw=ownRows(e),items=stock(e);if(!raw||!items)return null;
      // Native snapshot never enumerates tower/raid copies or loaned members.
      const rows=raw.slice(offset,offset+limit).map(m=>identity(e,m,false)).filter(x=>x?.eligible&&x.level<x.cap).map(m=>({...m,legendary:!!(e.g.DEX[m.id].legendary||e.g.DEX[m.id].mythical)}));
      return {scope:e.scope,complete:true,total:raw.length,offset,nextOffset:offset+limit<raw.length?offset+limit:null,rows,...items};
    }
    function status(req,c){
      const e=env(c);if(!e?.ready||req.scope!==e.scope||!uid(req.uid))return null;
      const raw=ownRows(e)?.find(m=>m.uid===req.uid),m=raw&&identity(e,raw),values=stock(e),region=e.g.currentRegion()?.key;
      if(!m?.eligible||!values||!uid(region))return null;
      const mon={uid:m.uid,id:m.id,shiny:m.shiny,location:m.location,rank:m.rank,level:m.level,cap:m.cap,xp:m.xp};
      const costs=Array(mon.cap+1).fill(0);
      for(let l=mon.level;l<mon.cap;l++)costs[l]=e.g.xpForNext(l,raw);
      let rankBudget=null;
      try{const r=e.ns.Underground?.rankOf?.(raw);if(mon.rank<5&&r?.next===mon.rank+1&&r.need===r.next&&nat(r.have)&&Array.isArray(r.kinds)&&r.kinds.every(x=>typeof x.key==='string'&&/^[a-z]+:[0-4]$/.test(x.key)&&nat(x.have))&&r.kinds.reduce((n,x)=>n+x.have,0)===r.have)rankBudget={next:r.next,need:r.need,have:r.have,kinds:r.kinds.map(x=>({key:x.key,have:x.have}))};}catch{}
      // Avoid adjusting an active fighter's stats mid-battle. No useItem during a
      // special/unknown battle or any modal; PC-only members may safely be fed.
      const occupied=root.PCG_NATURE_FORECAST?.occupiedUids?.(e.s);
      const build=getBuild()||null,busy=e.reason||(!build?(compatReason()||'糖果培养尚未核实当前游戏版本'):null)||(!occupied?'等待队伍身份核实':e.c.adv?.battle&&occupied.has(mon.uid)?'队伍成员正在战斗，等待结算':'');
      const result={scope:e.scope,observedAt:now(),sourceReady:true,safe:!busy,reason:busy||'',build,mon,region,costs,...values,rankBudget};
      return P.valid(result)?result:null;
    }
    const fail=reason=>({available:true,called:false,ok:false,reason}),unknown=reason=>({available:true,called:true,ok:false,reason});
    function arm(req,c){
      if(!nat(req.arm)||req.arm<=lastArm||!nat(req.deadline)||req.deadline<now()||req.deadline-now()>500)return fail('授权已失效');
      lastArm=req.arm;grant=null;const cfg=req.config,live=cfg&&status({uid:cfg.uid,scope:cfg.scope},c);
      if(!live?.safe||!P.same(live,cfg.snapshot))return fail('当前精灵/库存或游戏状态已变化');
      const computed=P.plan(live,cfg.options);
      if(!computed||!P.eq(computed.use,cfg.use)||!Object.values(computed.use).some(n=>n>0))return fail('培养方案与当前原生证据不一致');
      grant={id:req.arm,expires:now()+30*60*1000,scope:cfg.scope,uid:cfg.uid,target:cfg.options.target,remaining:{...computed.use},before:live};
      return {available:true,ok:true,grant:grant.id,expires:grant.expires};
    }
    function act(req,c){
      if(!nat(req.action)||req.action<=lastAction||!nat(req.deadline)||req.deadline<now()||req.deadline-now()>500)return fail('操作已过期');
      lastAction=req.action;const x=req.intent,b=grant;
      if(!b||req.grant!==b.id||b.expires<=now()||x?.scope!==b.scope||x.uid!==b.uid||!P.ITEMS.includes(x.key))return fail('无有效糖果授权');
      const live=status(x,c),key=P.ITEMS.find(k=>b.remaining[k]>0);
      if(!live?.safe||!P.same(live,b.before)||!P.same(live,x.before)||x.key!==key||!b.remaining[key]){grant=null;return fail('现场状态、名单或剩余授权已变化');}
      const next=P.next(live,key);if(!next||next.level>b.target){grant=null;return fail('喂食可能超过确认目标');}
      try{
        const e=env(c),value=e.g.useItem(b.uid,key),after=status(x,context());
        if(!value||!after||!P.verified(live,after,key)){grant=null;return unknown('原生喂食结果待核实，禁止重试');}
        b.remaining[key]--;b.before=after;
        const evolution=!!value.evolve,finished=evolution||!Object.values(b.remaining).some(n=>n>0);
        if(finished)grant=null;
        return {available:true,called:true,ok:true,after,evolution,finished};
      }catch{grant=null;return unknown('原生结果待核实，禁止重试');}
    }
    function disarm(req){if(!req||grant?.id===req.grant)grant=null;return {available:true,ok:true};}
    return {inventory,status,arm,act,disarm};
  }
  root.PCG_CANDY_NATIVE={create};if(typeof module==='object'&&module.exports)module.exports={create};
})(typeof window==='undefined'?globalThis:window);
