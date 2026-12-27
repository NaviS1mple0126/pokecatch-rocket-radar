// MAIN: native useItem only, exact ownership/quote/action proof, no purchases or rank actions.
(function(root){
  'use strict';
  const P=root.PCG_CANDY_PLANNER,nat=P.nat,uid=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/^(?:c|t|f):/.test(x);
  function create({getNamespace,getBuild=()=>null,getActualBuild=()=>null,compatReason=()=>null,context,scopeOf,sourceReady,idleReason,now=Date.now}){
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
    function awayUids(s){
      const away=new Set(),mark=m=>{const u=m?.mon?.uid??m?.uid??m;if(!uid(u))return false;away.add(u);return true;};
      if(!Array.isArray(s.mons)||s.mons.length>20000||!Array.isArray(s.team)||s.team.some(x=>!uid(x))||
        s.pension?.mons!=null&&!Array.isArray(s.pension.mons)||s.under?.slots!=null&&!Array.isArray(s.under.slots))return null;
      for(const x of s.pension?.mons||[])if(!mark(x))return null;
      for(const slot of s.under?.slots||[]){if(slot==null)continue;if(!Array.isArray(slot.mons))return null;for(const x of slot.mons)if(!mark(x))return null;}
      for(const k of ['worldOuts','mktOut']){if(s[k]!=null&&!Array.isArray(s[k]))return null;for(const x of s[k]||[])if(x?.mon&&!mark(x.mon))return null;}
      for(const x of [s.tradeIn,s.tradeOut])if(x?.mon&&!mark(x.mon))return null;
      return away;
    }
    function ownRows(e){
      const s=e.s,away=awayUids(s),counts=new Map();if(!away)return null;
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
        // Single roster ordering is independent of team/PC location.
        rows.sort((a,b)=>Number(b.eligible)-Number(a.eligible)||b.rank-a.rank||b.level-a.level||a.id-b.id||a.uid.localeCompare(b.uid));
        listScan={id:++listId,scope:e.scope,at,rows,checked:raw.length,unreadable,teamCount:rows.filter(m=>m.location==='team').length};
      }
      const scan=listScan;
      if(!scan||scan.scope!==e.scope||offset!==0&&req.scanId!==scan.id||at<scan.at||at-scan.at>300000||offset>scan.rows.length)return failure('名单快照已过期，请重新读取');
      const rows=scan.rows.slice(offset,offset+limit),total=scan.rows.length;
      return {scope:e.scope,complete:true,scanId:scan.id,checked:scan.checked,unreadable:scan.unreadable,teamCount:scan.teamCount,total,offset,nextOffset:offset+limit<total?offset+limit:null,rows,...items};
    }
    // 独立活动只允许未参与的电脑原体。不能调用 activeTeam()，因为原生会改写 road。
    const uidList=xs=>Array.isArray(xs)&&xs.every(v=>typeof v==='string'&&v.length>0&&v.length<=128)&&new Set(xs).size===xs.length;
    function independentPc(e,target,occupied,b,node){
      const {adv,save}=e.c;
      if(!occupied||occupied.has(target)||adv.pending||adv.reward||adv.zone)return false;
      const allies=b?.allies;
      if(b&&(!['trainer','gym'].includes(b.kind)||node?.type!==b.kind||!uidList(allies)||!allies.length||
        !Array.isArray(b.enemies)||!b.enemies.length||!b.enemies.every(m=>m&&P.nat(m.id)&&m.id>0&&m.shiny===false&&e.g.DEX?.[m.id]&&!m.veiled&&!m.mask&&!m.spirit&&!m.boss)))return false;
      if(adv.tower){
        if(adv.event||adv.league||!root.PCG_NURSERY_CYCLE?.independentTower(e.c))return false;
        const kind=adv.tower.kind??'tower',run=save[kind]?.run,prefix=kind==='candy'?'c:':'t:';
        const copies=run.mons.map(m=>m.uid),sources=run.mons.map(m=>m.src);
        return uidList(copies)&&uidList(sources)&&sources.every(uid)&&!sources.includes(target)&&
          run.mons.every(m=>m.uid===prefix+m.src)&&(!b||allies.every(id=>copies.includes(id)&&e.g.getMon(id)?.uid===id));
      }
      if(!b||!allies.every(id=>e.g.getMon(id)?.uid===id))return false;
      if(adv.league){
        const l=adv.league;
        return !adv.event&&typeof l.reg==='string'&&!!l.reg&&uidList(l.team)&&l.team.length>0&&allies.every(id=>l.team.includes(id)||save.road?.includes(id))&&
          (b.kind==='trainer'&&node.league===true&&b.league===true||b.kind==='gym'&&P.nat(node.leagueElite)&&node.leagueElite>0&&b.elite===node.leagueElite);
      }
      if(adv.event)return !adv.event.raid&&!adv.event.fete&&P.nat(adv.event.id)&&adv.event.id>0&&node.event===true&&!node.raidRun;
      // 某些馆主/训练家可能带传说个体；只有确实普通训练战且与原体无关才放行。
      return !['roam','roamer','megaRaid','boss','raid','special','phenom','way','static','zone','elite','league','leagueElite','chapterBoss','tower','event','reward','nocatch','spirit','chroma'].some(k=>b[k]||node[k]);
    }
    function blocPlayback(e){
      if(e.ns.App?.current!=='bloc')return false;
      try{return e.ns.Screens?.bloc?.playing?.();}catch{return null;}
    }
    // Lightweight wait-only gate (never used as transaction evidence). It reads
    // scope, compatibility, battle/modal and current active identities, not the PC.
    function availability(e,target){
      const occupied=root.PCG_NATURE_FORECAST?.occupiedUids?.(e.s),build=getBuild()||null,b=e.c.adv?.battle;
      const adv=e.c.adv,normalKinds=['wild','trainer','gym'],node=Array.isArray(adv.nodes)&&P.nat(adv.node)?adv.nodes[adv.node]:null;
      const special=['roam','roamer','megaRaid','boss','raid','special','phenom','static','event','zone','tower','league','shiny','mask','veiled','spirit','elite','leagueElite','legendary','mythical','mega','unique'];
      // 9cd34683c1 官方个体详情的糖果/Max按钮不限制普通战斗，原生 useItem 自行处理升级、HP及库存。
      // 只有已静态核实的实际构建允许在普通战斗内操作；等价/历史构建仍沿用安全间隙模式。
      const protectedStage=['pending','reward','event','zone','league','tower'].some(k=>adv[k]);
      const ordinary=!!b&&normalKinds.includes(b.kind)&&node?.type===b.kind&&!special.some(k=>b[k]||node[k])&&!protectedStage&&
        Array.isArray(b.enemies)&&b.enemies.length>0&&b.enemies.every(m=>m&&P.nat(m.id)&&m.id>0&&m.shiny===false&&!special.some(k=>m[k])&&e.g.DEX?.[m.id]&&
          !['legendary','mythical','mega','unique'].some(k=>e.g.DEX[m.id][k]));
      const knownBuild=build==='9cd34683c1'&&getActualBuild()==='9cd34683c1',inBattle=!!(b&&occupied?.has(target)),verifiedOrdinary=ordinary&&knownBuild;
      const independent=knownBuild&&independentPc(e,target,occupied,b,node),playing=blocPlayback(e);
      // 方块工厂已先保存战斗结果，随后只播放动画；原生记录的参战UID仍需核实。
      const blocTeam=e.s.bloc?.last?.team,blocAllowed=playing===false||playing===true&&knownBuild&&uidList(blocTeam)&&blocTeam.length>0&&!blocTeam.includes(target)&&!occupied?.has(target);
      const other=e.reason||(!build?(compatReason()||'糖果培养尚未核实当前游戏版本'):null)||(!occupied?'等待队伍身份核实':null)||
        (adv.pending||adv.reward?'等待捕获或奖励结算':'')||(!blocAllowed?'等待方块工厂参战成员或动画核实':'')||
        ((protectedStage||b&&!ordinary)&&!independent?'等待特殊战斗结算（仅无关电脑成员可培养）':'');
      const waiting=inBattle&&!verifiedOrdinary,reason=other||(waiting?'队伍成员正在战斗，等待结算':'');
      return {build,safe:!reason,waitable:!other&&waiting,reason,headerOnly:independent&&e.ns.App?.current==='adventure'||playing===true};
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
      // Special/unknown encounters still fail closed; the verified ordinary
      // battle path uses the same native item entry point as the game detail UI.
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
      const maxRecipe=cfg.wholeRecipe===true&&live.build==='9cd34683c1'&&getActualBuild()==='9cd34683c1'?P.RECIPE_LIMIT:0;
      grant={id:req.arm,expires:now()+30*60*1000,scope:cfg.scope,uid:cfg.uid,target:computed.end,remaining:{...computed.use},before:live,maxRecipe};
      return {available:true,ok:true,grant:grant.id,expires:grant.expires,maxBatch:P.BATCH_LIMIT,maxRecipe};
    }
    // A whole recipe is one synchronous event. Before/after the event require
    // full ownership proof, inside it recheck the original native individual,
    // scope, inventory, status and next native XP cost without rescanning the PC.
    // 9cd34683c1 native Max/Spider transaction: prove save unheld via the
    // official savedAt/saveFailed getters, synchronize item calls, restore only
    // the acquired hold in finally, then flush via native save. No storage writes.
    function saveHooks(g){
      const nativeHold=g.holdSave,nativeSave=g.save,source=Function.prototype.toString;
      if(typeof nativeHold!=='function'||typeof nativeSave!=='function')return null;
      try{
        if(source.call(nativeHold)!=='m=>{ct=m}'||source.call(nativeSave)!=='function Oe(m){ct||Me||T||t.TabLock?.mine()===!1||(me(),t.FriendLend?.keep(),t.Cloud?.touch(m?.idle===!0),et=!Le(p),et||(It=Date.now()))}')return null;
      }catch{return null;}
      return {nativeHold,nativeSave};
    }
    function actRecipe(x,b,c){
      const recipe=P.counts(x.recipe),count=recipe&&P.totalUse(recipe);
      if(!b.maxRecipe||getActualBuild()!=='9cd34683c1'||!count||count>b.maxRecipe||!P.eq(recipe,P.recipePrefix(b.remaining,count))){grant=null;return fail('批量配方超过确认授权');}
      const live=status(x,c),e=env(c);
      if(!e||e.g.saveFailed===true||!live?.safe||!P.same(live,b.before)||!P.same(live,x.before)){grant=null;return fail('现场状态、保存、名单或剩余授权已变化');}
      const g=e.g,hooks=saveHooks(g),stamp=g.savedAt,at=now();
      if(!hooks||!P.nat(stamp)||stamp>at||g.saveFailed!==false||e.ns.TabLock?.mine?.()!==true){grant=null;return fail('原生批量保存入口或存档状态未核实，请刷新游戏');}
      if(stamp===at)return {...fail('刚完成原生保存，等待下一次核实'),retryable:true};
      const {nativeHold,nativeSave}=hooks;
      // Native save only sets savedAt after a successful local write. If the
      // native/third-party holder still has ct=true it is a no-op: never unlock it.
      try{nativeSave.call(g);}catch{grant=null;return fail('原生保存预检失败，未喂食');}
      const saved=g.savedAt,verified=status(x,context());
      if(!P.nat(saved)||saved<=stamp||g.saveFailed!==false||!verified?.safe||!P.same(live,verified)||g.holdSave!==nativeHold||g.save!==nativeSave){grant=null;return fail('当前原生保存仍被占用或状态变化，未喂食');}
      const raw=g.getMon(b.uid),roster=e.s.mons,index=roster.indexOf(raw),items=Object.fromEntries(P.ITEMS.map(k=>[k,0])),start=now(),entry=g.useItem;
      if(index<0){grant=null;return fail('所选个体不在已核实名单');}
      let before=verified,evolution=false,ambiguous=false,reason='',yielded=false,held=false,attempted=false,saveConfirmed=false,refreshFailed=false;
      const length=roster.length,known=()=>P.totalUse(items)>0;
      function fast(expected){
        const current=env();if(!current||current.g!==e.g||current.s!==e.s||current.scope!==b.scope||current.s.mons!==roster||roster.length!==length||roster[index]!==raw||raw.uid!==b.uid||raw.lent||current.g.useItem!==entry)return null;
        const away=awayUids(current.s);if(!away||away.has(b.uid))return null;
        const m=identity(current,raw),v=stock(current),gate=availability(current,b.uid),region=current.g.currentRegion()?.key;
        if(!m?.eligible||!v||!uid(region)||region!==expected.region||(gate.build??null)!==(expected.build??null))return null;
        const {eligible,...mon}=m,costs=expected.costs;
        if(!['uid','id','shiny','location','rank','level','cap','xp'].every(k=>mon[k]===expected.mon[k])||
          !P.ITEMS.every(k=>v.stock[k]===expected.stock[k])||!P.EXP.every(k=>v.values[k]===expected.values[k])||
          mon.level<mon.cap&&current.g.xpForNext(mon.level,raw)!==costs[mon.level])return null;
        return {scope:current.scope,observedAt:now(),sourceReady:current.ready,...gate,mon,region,costs,...v};
      }
      // No await, bridge, storage, refresh or external action while held.
      try{
        held=true;nativeHold.call(g,true);
        outer:for(const key of P.ITEMS)for(let i=0;i<recipe[key];i++){
        const n=P.next(before,key);if(!n||n.level>b.target){reason='喂食可能超过确认目标';break outer;}
        if(!before.safe){reason=before.reason||'批次内现场条件已变化';break outer;}
        const expected={...before,mon:{...before.mon,...n},stock:{...before.stock,[key]:before.stock[key]-1},costs:before.costs.map((value,j)=>j<n.level?0:value)};
        try{
          attempted=true;const value=g.useItem(b.uid,key),after=fast(expected);
          if(e.g.saveFailed===true){ambiguous=true;reason='原生保存失败，喂食结果待核实';break outer;}
          if(!value||!after){ambiguous=true;reason='原生喂食结果待核实，禁止重试';break outer;}
          b.remaining[key]--;items[key]++;b.before=before=after;
          evolution=!!value.evolve;
          if(evolution||!P.totalUse(b.remaining))break outer;
          if(P.totalUse(items)<count&&now()-start>=180){yielded=true;break outer;}
        }catch{ambiguous=true;reason='原生结果待核实，禁止重试';break outer;}
        }
      }catch{ambiguous=true;reason='原生批量保存操作异常，禁止重试';}
      finally{
        // We acquired the hold only after the successful preflight. Restore
        // the exact captured native setter even when a native item throws.
        if(held)try{nativeHold.call(g,false);held=false;}catch{ambiguous=true;reason='原生保存暂停无法确认解除，禁止重试';}
        if(attempted&&!held){
          try{
            const current=env();
            if(!current?.ready||current.g!==g||current.s!==e.s||current.scope!==b.scope||current.ns.TabLock?.mine?.()!==true||g.save!==nativeSave||g.holdSave!==nativeHold)throw Error('原生存档身份变更');
            const flushAt=now();nativeSave.call(g);
            // The same synchronous native setter was restored. savedAt is only
            // advanced by native successful writes; a final same-ms value is
            // acceptable only after a proved, strictly advancing preflight.
            saveConfirmed=g.saveFailed===false&&P.nat(g.savedAt)&&g.savedAt>=saved&&g.savedAt>=flushAt;
            if(!saveConfirmed)throw Error('原生保存未确认');
          }catch{ambiguous=true;reason='原生批量保存结果待核实，禁止重试';}
        }
      }
      // After durable native save, verify the exact full snapshot once, then
      // refresh the actual game screen/header/team just as its native UI does.
      if(!ambiguous&&known()&&saveConfirmed){
        const final=status(x,context());
        if(!final||!P.same(before,final)){ambiguous=true;reason='批次结束原生身份或库存待核实，禁止重试';}
        else{
          b.before=before=final;
          listScan=null;
          if(final.safe)try{
            // 独立活动/方块动画中不重建整个战斗场景；仅刷新原生头部，插件自身结果照常即时刷新。
            if(final.headerOnly){if(typeof e.ns.App?.refreshHeader!=='function')throw Error('原生头部刷新不可用');e.ns.App.refreshHeader();}
            else{if(typeof e.ns.App?.refresh!=='function')throw Error('原生刷新不可用');e.ns.App.refresh();}
          }catch{refreshFailed=true;}else refreshFailed=true;
        }
      }
      const finished=evolution||!P.totalUse(b.remaining)||!!reason||ambiguous;
      if(finished)grant=null;
      if(!known()&&!ambiguous)return fail(reason||'无可执行配方');
      return {available:true,called:true,ok:!ambiguous,after:before,evolution,finished,yielded,unknown:ambiguous,verifiedUse:items,reason,refreshFailed};
    }
    function act(req,c){
      if(!nat(req.action)||req.action<=lastAction||!nat(req.deadline)||req.deadline<now()||req.deadline-now()>500)return fail('操作已过期');
      lastAction=req.action;const x=req.intent,b=grant;
      if(!b||req.grant!==b.id||b.expires<=now()||x?.scope!==b.scope||x.uid!==b.uid)return fail('无有效糖果授权');
      if(x.recipe!==undefined)return actRecipe(x,b,c);
      if(!P.ITEMS.includes(x.key))return fail('无有效糖果授权');
      const live=status(x,c),key=P.ITEMS.find(k=>b.remaining[k]>0);
      if(!live?.safe||!P.same(live,b.before)||!P.same(live,x.before)||x.key!==key||!b.remaining[key]){grant=null;return fail('现场状态、名单或剩余授权已变化');}
      const count=x.count??1;if(!P.nat(count)||count<1||count>P.BATCH_LIMIT||count>b.remaining[key]){grant=null;return fail('批量数量超过确认授权');}
      let before=live,verifiedCount=0;const started=now();
      const partial=(reason,ambiguous=false)=>{grant=null;return verifiedCount||ambiguous?{available:true,called:true,ok:!ambiguous,finished:true,unknown:ambiguous,after:before,verifiedCount,reason}:fail(reason);};
      for(let i=0;i<count;i++){
        // Each native call has its own exact before/after evidence. No native save
        // suppression, raw XP edits, or quantity-as-evolution argument.
        const next=P.next(before,key);if(!next||next.level>b.target)return partial('喂食可能超过确认目标');
        try{
          const e=env(),current=status(x,context());if(!e||!current?.safe||!P.same(before,current))return partial('批次内现场条件已变化');
          const value=e.g.useItem(b.uid,key),after=status(x,context());
          if(!value||!after||!P.verified(before,after,key))return partial('原生喂食结果待核实，禁止重试',true);
          b.remaining[key]--;b.before=before=after;verifiedCount++;
          const evolution=!!value.evolve,finished=evolution||!Object.values(b.remaining).some(n=>n>0);
          if(finished){grant=null;return {available:true,called:true,ok:true,after,evolution,finished,verifiedCount};}
          if(i+1<count&&now()-started>=60)return {available:true,called:true,ok:true,after,evolution:false,finished:false,yielded:true,verifiedCount};
        }catch{return partial('原生结果待核实，禁止重试',true);}
      }
      return {available:true,called:true,ok:true,after:before,evolution:false,finished:false,verifiedCount};
    }
    function disarm(req){if(!req||grant?.id===req.grant)grant=null;return {available:true,ok:true};}
    return {inventory,status,arm,act,disarm};
  }
  root.PCG_CANDY_NATIVE={create};if(typeof module==='object'&&module.exports)module.exports={create};
})(typeof window==='undefined'?globalThis:window);
