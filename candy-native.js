// MAIN: native useItem only, exact ownership/quote/action proof, no purchases or rank actions.
(function(root){
  'use strict';
  const P=root.PCG_CANDY_PLANNER,nat=P.nat,uid=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/^(?:c|t|f):/.test(x);
  function create({getNamespace,getBuild=()=>null,compatReason=()=>null,context,scopeOf,sourceReady,idleReason,now=Date.now}){
    let grant=null,lastArm=0,lastAction=0,listScan=null,listId=0;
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
      for(const slot of s.under?.slots||[]){if(slot==null)continue;if(!Array.isArray(slot.mons))return null;for(const x of slot.mons)if(!mark(x))return null;}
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
    // Freeze only the projected display rows for one explicit list scan, never
    // the native state used by status/arm/act. A new capture or nursery move must
    // not shift the later page or reset all previous pages.
    function inventory(req,c){
      const e=env(c),offset=req.offset??0,limit=req.limit??100,at=now();
      if(!e?.ready||req.scope&&req.scope!==e.scope||!nat(offset)||!nat(limit)||limit<1||limit>100){listScan=null;return null;}
      const items=stock(e);if(!items)return null;
      const failure=reason=>({scope:e.scope,complete:false,total:0,offset,nextOffset:null,rows:[],...items,reason});
      if(offset===0){
        listScan=null;const raw=ownRows(e);
        if(!raw)return failure('培育屋、地下通道或电脑的成员记录暂不可核实');
        const rows=[],slots=new Map(e.s.team.map((u,i)=>[u,i+1]));let unreadable=0;
        for(const m of raw){
          // MAX_LEVEL rows are read-only tail entries; no costly cap queries.
          try{
            if(m.level>=100){
              const rank=e.g.rankOf(m);if(!nat(rank)||rank>5||!e.g.DEX?.[m.id]){unreadable++;continue;}
              rows.push({uid:m.uid,id:m.id,shiny:m.shiny===true,location:slots.has(m.uid)?'team':'pc',teamSlot:slots.get(m.uid)??null,rank,level:m.level,cap:100,eligible:false,unavailable:'已满级',legendary:!!(e.g.DEX[m.id].legendary||e.g.DEX[m.id].mythical)});continue;
            }
            const x=identity(e,m,false);if(!x){unreadable++;continue;}
            if(x.eligible&&x.level<x.cap||x.level===x.cap)rows.push({...x,teamSlot:slots.get(m.uid)??null,eligible:x.eligible&&x.level<x.cap,...(x.level===x.cap?{unavailable:'已达当前等级上限'}:{}),legendary:!!(e.g.DEX[m.id].legendary||e.g.DEX[m.id].mythical)});
          }catch{unreadable++;}
        }
        // Place the default shiny ranked matches first so that large PCs have a
        // useful first page. The isolated UI still offers every independent filter.
        const prime=m=>Number(m.shiny&&m.rank>0),recent=Array.isArray(req.recentUids)&&req.recentUids.length<=20&&req.recentUids.every(uid)?new Map(req.recentUids.map((u,i)=>[u,i])):new Map(),order=m=>recent.get(m.uid)??999;
        rows.sort((a,b)=>Number(b.location==='team')-Number(a.location==='team')||(a.location==='team'&&b.location==='team'?a.teamSlot-b.teamSlot:0)||Number(b.eligible)-Number(a.eligible)||order(a)-order(b)||prime(b)-prime(a)||b.rank-a.rank||b.level-a.level||a.id-b.id||a.uid.localeCompare(b.uid));
        listScan={id:++listId,scope:e.scope,at,rows,checked:raw.length,unreadable,teamCount:rows.filter(m=>m.location==='team').length};
      }
      const scan=listScan;
      if(!scan||scan.scope!==e.scope||offset!==0&&req.scanId!==scan.id||at<scan.at||at-scan.at>300000||offset>scan.rows.length)return failure('名单快照已过期，请重新读取');
      const rows=scan.rows.slice(offset,offset+limit),total=scan.rows.length;
      return {scope:e.scope,complete:true,scanId:scan.id,checked:scan.checked,unreadable:scan.unreadable,teamCount:scan.teamCount,total,offset,nextOffset:offset+limit<total?offset+limit:null,rows,...items};
    }
    // Lightweight wait-only gate (never used as transaction evidence). It reads
    // scope, compatibility, battle/modal and current active identities, not the PC.
    function availability(e,target){
      const occupied=root.PCG_NATURE_FORECAST?.occupiedUids?.(e.s),build=getBuild()||null,b=e.c.adv?.battle;
      const inBattle=!!(b&&occupied?.has(target)),other=e.reason||(!build?(compatReason()||'糖果培养尚未核实当前游戏版本'):null)||(!occupied?'等待队伍身份核实':null);
      const reason=other||(inBattle?'队伍成员正在战斗，等待结算':'');
      return {build,safe:!reason,waitable:!other&&inBattle&&['wild','trainer','gym'].includes(b.kind),reason};
    }
    function status(req,c){
      const e=env(c);if(!e?.ready||req.scope!==e.scope||!uid(req.uid))return null;
      const gate=availability(e,req.uid);if(req.gateOnly===true)return {scope:e.scope,observedAt:now(),sourceReady:true,...gate};
      const raw=ownRows(e)?.find(m=>m.uid===req.uid),m=raw&&identity(e,raw),values=stock(e),region=e.g.currentRegion()?.key;
      if(!m?.eligible||!values||!uid(region))return null;
      const mon={uid:m.uid,id:m.id,shiny:m.shiny,location:m.location,rank:m.rank,level:m.level,cap:m.cap,xp:m.xp};
      const costs=Array(mon.cap+1).fill(0);
      for(let l=mon.level;l<mon.cap;l++)costs[l]=e.g.xpForNext(l,raw);
      let rankBudget=null;
      try{const r=e.ns.Underground?.rankOf?.(raw);if(mon.rank<5&&r?.next===mon.rank+1&&r.need===r.next&&nat(r.have)&&Array.isArray(r.kinds)&&r.kinds.every(x=>typeof x.key==='string'&&/^[a-z]+:[0-4]$/.test(x.key)&&nat(x.have))&&r.kinds.reduce((n,x)=>n+x.have,0)===r.have)rankBudget={next:r.next,need:r.need,have:r.have,kinds:r.kinds.map(x=>({key:x.key,have:x.have}))};}catch{}
      // Avoid adjusting an active fighter's stats mid-battle. No useItem during a
      // special/unknown battle or any modal; PC-only members may safely be fed.
      const result={scope:e.scope,observedAt:now(),sourceReady:true,...gate,mon,region,costs,...values,rankBudget};
      return P.valid(result)?result:null;
    }
    const fail=reason=>({available:true,called:false,ok:false,reason}),unknown=reason=>({available:true,called:true,ok:false,reason});
    function arm(req,c){
      if(!nat(req.arm)||req.arm<=lastArm||!nat(req.deadline)||req.deadline<now()||req.deadline-now()>500)return fail('授权已失效');
      lastArm=req.arm;grant=null;const cfg=req.config,live=cfg&&status({uid:cfg.uid,scope:cfg.scope},c);
      if(!live?.safe||!P.same(live,cfg.snapshot))return fail('当前精灵/库存或游戏状态已变化');
      const computed=P.plan(live,cfg.options);
      if(!computed||!P.eq(computed.use,cfg.use)||!Object.values(computed.use).some(n=>n>0))return fail('培养方案与当前原生证据不一致');
      grant={id:req.arm,expires:now()+30*60*1000,scope:cfg.scope,uid:cfg.uid,target:computed.end,remaining:{...computed.use},before:live};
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
