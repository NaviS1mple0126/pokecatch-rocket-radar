// MAIN: native useItem only, exact ownership/quote/action proof, no purchases or rank actions.
(function(root){
  'use strict';
  const profiles=new Set(['9cd34683c1','cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417','279cf4dacc','95b6422fe0','b24eef4629','5af94fde34','f69a4c4cb9','candy-native-live']);
  const batchProfiles=profiles;
  const P=root.PCG_CANDY_PLANNER,nat=P.nat,refUid=x=>typeof x==='string'&&x.length>0&&x.length<=128,uid=x=>refUid(x)&&!/^(?:c|t|f):/.test(x);
  function create({getNamespace,getBuild=()=>null,getOwnedRead=null,getXpRead=()=>false,getUseBuild=getBuild,getUiCandidates=()=>null,getGrowthBuild=getBuild,compatReason=()=>null,context,scopeOf,sourceReady,idleReason,now=Date.now}){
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
    function awayUids(s,report=()=>{}){
      const away=new Set(),fail=reason=>{report(reason);return null;};
      // 位置记录可以引用借用/活动副本；它们不能成为喂糖目标，但不应让其他自有精灵全部不可读。
      const mark=m=>{const u=m?.mon?.uid??m?.uid??m?.mon??m;if(!refUid(u))return false;away.add(u);return true;};
      if(!Array.isArray(s.mons)||s.mons.length>20000||!Array.isArray(s.team)||s.team.some(x=>!refUid(x)))return fail('电脑或队伍');
      if(s.pension?.mons!=null&&!Array.isArray(s.pension.mons))return fail('培育屋');
      for(const x of s.pension?.mons||[])if(!mark(x))return fail('培育屋成员身份');
      if(s.under?.slots!=null&&!Array.isArray(s.under.slots))return fail('地下通道槽位');
      for(const slot of s.under?.slots||[]){
        if(slot==null)continue;
        // 已召回/待领奖的槽位可保留任务记录但不再携带成员，与原生只读库存路径一致。
        if(typeof slot!=='object'||Array.isArray(slot))return fail('地下通道槽位');
        if(slot.mons==null)continue;
        if(!Array.isArray(slot.mons))return fail('地下通道成员列表');
        for(const x of slot.mons)if(!mark(x))return fail('地下通道成员身份');
      }
      for(const k of ['worldOuts','mktOut']){if(s[k]!=null&&!Array.isArray(s[k]))return fail('交换记录');for(const x of s[k]||[])if(x?.mon&&!mark(x.mon))return fail('交换个体身份');}
      for(const x of [s.tradeIn,s.tradeOut])if(x?.mon&&!mark(x.mon))return fail('交换个体身份');
      return away;
    }
    function ownRows(e,report){
      const s=e.s,away=awayUids(s,report),counts=new Map();if(!away)return null;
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
      // 未知构建先证明“唯一自有个体 + 道具库存”。无经验/战斗/保存证明时仍可浏览，
      // 但绝不调用尚未核实的 capFor、bagOk、expCandyXp 等帮助函数，也不提供操作入口。
      const reviewed=getBuild(),partial=!reviewed&&getOwnedRead?.()===true;
      if(!reviewed&&!partial){listScan=null;return null;}
      const s=c?.save,partialScope=s&&scopeOf(s),nativeCandidates=partial&&s?getUiCandidates(s):null;
      const e=partial?s&&{s,scope:partialScope,ready:uid(partialScope)&&(sourceReady()===true||!!nativeCandidates)&&getNamespace()?.Game?.S===s}:env(c);
      const offset=req.offset??0,limit=req.limit??100,at=now();
      if(!e?.ready||req.scope&&req.scope!==e.scope||!nat(offset)||!nat(limit)||limit<1||limit>100){listScan=null;return null;}
      const counts=partial&&e.s.items&&typeof e.s.items==='object'&&!Array.isArray(e.s.items)?P.counts(Object.fromEntries(P.ITEMS.map(k=>[k,e.s.items[k]??0]))):null;
      const xp=partial&&getXpRead()?root.PCG_NATIVE_CAPABILITIES?.xpReader(getNamespace(),e.s):null;
      const items=partial?(counts?{stock:counts,values:{},readOnly:true}:null):stock(e);if(!items)return null;
      const failure=reason=>({scope:e.scope,complete:false,total:0,offset,nextOffset:null,rows:[],...items,reason});
      if(offset===0){
        listScan=null;let reason='当前库存';const raw=ownRows(e,text=>{reason=text;});
        if(!raw)return failure('成员记录暂不可核实：'+reason);
        const rows=[],uiCandidate=partial?nativeCandidates:getUiCandidates(e.s),slots=new Map(e.s.team.map((u,i)=>[u,i+1]));let unreadable=0;
        for(const m of raw){
          // MAX_LEVEL rows are read-only tail entries; no costly cap queries.
          try{
            if(partial){
              if(m.uid[1]===':'||typeof m.shiny!=='boolean'){unreadable++;continue;}
              const progress=xp?.(m);
              rows.push({uid:m.uid,id:m.id,shiny:m.shiny,location:slots.has(m.uid)?'team':'pc',teamSlot:slots.get(m.uid)??null,
                level:m.level,rank:null,...(progress||{}),cap:null,eligible:false,readOnly:true,
                ...(uiCandidate?.(m)?{nativeUi:true}:{unavailable:progress?'距下一级 '+progress.remaining+' XP · 上限待核':'培养规则待核实'})});continue;
            }
            if(m.level>=100){
              const rank=e.g.rankOf(m);if(!nat(rank)||rank>5||!e.g.DEX?.[m.id]){unreadable++;continue;}
              rows.push({uid:m.uid,id:m.id,shiny:m.shiny===true,location:slots.has(m.uid)?'team':'pc',teamSlot:slots.get(m.uid)??null,rank,level:m.level,cap:100,eligible:false,unavailable:'已满级',legendary:!!(e.g.DEX[m.id].legendary||e.g.DEX[m.id].mythical)});continue;
            }
            const x=identity(e,m,false);if(!x){unreadable++;continue;}
            if(x.eligible&&x.level<x.cap||x.level===x.cap)rows.push({...x,teamSlot:slots.get(m.uid)??null,eligible:x.eligible&&x.level<x.cap,...(uiCandidate?.(m)?{nativeUi:true}:{}),...(x.level===x.cap?{unavailable:'已达当前等级上限'}:{}),legendary:!!(e.g.DEX[m.id].legendary||e.g.DEX[m.id].mythical)});
          }catch{unreadable++;}
        }
        // Single roster ordering is independent of team/PC location.
        rows.sort((a,b)=>Number(b.eligible)-Number(a.eligible)||b.rank-a.rank||b.level-a.level||a.id-b.id||a.uid.localeCompare(b.uid));
        listScan={id:++listId,scope:e.scope,partial,xp:!!xp,at,rows,checked:raw.length,unreadable,teamCount:rows.filter(m=>m.location==='team').length};
      }
      const scan=listScan;
      if(!scan||scan.xp!==!!xp||scan.partial!==partial||scan.scope!==e.scope||offset!==0&&req.scanId!==scan.id||at<scan.at||at-scan.at>300000||offset>scan.rows.length)return failure('名单快照已过期，请重新读取');
      const rows=scan.rows.slice(offset,offset+limit),total=scan.rows.length;
      return {scope:e.scope,complete:true,scanId:scan.id,checked:scan.checked,unreadable:scan.unreadable,teamCount:scan.teamCount,total,offset,nextOffset:offset+limit<total?offset+limit:null,rows,...items};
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
      const knownBuild=profiles.has(build)&&getGrowthBuild()===build,inBattle=!!(b&&occupied?.has(target)),verifiedOrdinary=ordinary&&knownBuild;
      const verifiedActivity=knownBuild&&root.PCG_NATURE_NATIVE?.nativeActivity(e.c,e.ns),playing=blocPlayback(e);
      // 方块工厂先保存实际结算，随后只播放动画；无须阻止原生允许的队伍成员喂糖。
      const blocAllowed=playing===false||playing===true&&knownBuild;
      const other=e.reason||(!getUseBuild()?(compatReason()||'糖果培养尚未核实当前游戏版本'):null)||(!occupied?'等待队伍身份核实':null)||
        (adv.reward||adv.pending&&!knownBuild?'等待捕获或奖励结算':'')||(!blocAllowed?'等待方块工厂动画核实':'')||
        (knownBuild&&!verifiedActivity?'等待原生活动与队伍身份核实':'')||
        (!knownBuild&&(protectedStage||b&&!ordinary)?'等待特殊战斗结算':'');
      const waiting=inBattle&&!verifiedOrdinary&&!verifiedActivity,reason=other||(waiting?'队伍成员正在战斗，等待结算':'');
      return {build,safe:!reason,waitable:!other&&waiting,reason,headerOnly:verifiedActivity&&(!!adv.pending||(protectedStage||b&&!ordinary)&&e.ns.App?.current==='adventure')||playing===true||knownBuild&&['trade','market','casino'].includes(e.ns.App?.current)};
    }
    function status(req,c){
      // 即使是“只读计划”也不能调用未核实的原生函数；只读库存有自己的窄入口。
      if(!getBuild()){
        if(req.gateOnly||!getOwnedRead?.()||!getXpRead()||!P.nat(req.target)||req.target>100||!uid(req.uid)||req.uid[1]===':')return null;
        const s=c?.save,ns=getNamespace();if(!s||!uid(req.scope)||scopeOf(s)!==req.scope||ns?.Game?.S!==s||sourceReady()!==true)return null;
        const raw=ownRows({s})?.find(m=>m.uid===req.uid);if(!raw||typeof raw.shiny!=='boolean')return null;
        const budget=root.PCG_NATIVE_CAPABILITIES?.xpReader(ns,s)?.budget(raw,req.target);
        return budget?{scope:req.scope,uid:req.uid,level:raw.level,...budget,readOnly:true,safe:false,cap:null,reason:'仅核实经验需求，未核实等级上限和用糖配方'}:null;
      }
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
      lastArm=req.arm;grant=null;if(!getUseBuild())return fail('培养执行规则尚未核实');const cfg=req.config,live=cfg&&status({uid:cfg.uid,scope:cfg.scope},c);
      if(!live?.safe||!P.same(live,cfg.snapshot))return fail('当前精灵/库存或游戏状态已变化');
      const computed=P.plan(live,cfg.options);
      if(!computed||!P.eq(computed.use,cfg.use)||!Object.values(computed.use).some(n=>n>0))return fail('培养方案与当前原生证据不一致');
      const maxRecipe=cfg.wholeRecipe===true&&batchProfiles.has(live.build)&&getGrowthBuild()===live.build?P.RECIPE_LIMIT:0;
      grant={id:req.arm,expires:now()+30*60*1000,scope:cfg.scope,uid:cfg.uid,target:computed.end,remaining:{...computed.use},before:live,maxRecipe};
      return {available:true,ok:true,grant:grant.id,expires:grant.expires,maxBatch:P.BATCH_LIMIT,maxRecipe};
    }
    // A whole recipe is one synchronous event. Before/after the event require
    // full ownership proof, inside it recheck the original native individual,
    // scope, inventory, status and next native XP cost without rescanning the PC.
    // 9cd34683c1 native Max/Spider transaction: prove save unheld via the
    // official savedAt/saveFailed getters, synchronize item calls, restore only
    // the acquired hold in finally, then flush via native save. No storage writes.
    function saveHooks(g,build){
      const nativeHold=g.holdSave,nativeSave=g.save,source=Function.prototype.toString;
      if(typeof nativeHold!=='function'||typeof nativeSave!=='function')return null;
      try{
        const hooks=build==='9cd34683c1'?['m=>{ct=m}','function Oe(m){ct||Me||T||t.TabLock?.mine()===!1||(me(),t.FriendLend?.keep(),t.Cloud?.touch(m?.idle===!0),et=!Le(p),et||(It=Date.now()))}']:build==='cd5ebdd3b7'?['h=>{Ne=h}','function ze(h){Ne||N||pe||t.TabLock?.mine()===!1||(Ue(),t.FriendLend?.keep(),t.Cloud?.touch(h?.idle===!0),$t=!Ot(l),$t||(at=Date.now()))}']:build==='60316f0bbb'?['h=>{De=h}','function ze(h){De||N||ue||t.TabLock?.mine()===!1||(Ue(),t.FriendLend?.keep(),t.Cloud?.touch(h?.idle===!0),$t=!Pt(l),$t||(st=Date.now()))}']:null;
        if(!hooks||source.call(nativeHold)!==hooks[0]||source.call(nativeSave)!==hooks[1])return root.PCG_NATIVE_EXECUTION_COMPAT?.saveHooks(g)||null;
      }catch{return null;}
      return {nativeHold,nativeSave};
    }
    function actRecipe(x,b,c){
      const recipe=P.counts(x.recipe),count=recipe&&P.totalUse(recipe);
      if(!b.maxRecipe||!batchProfiles.has(getBuild())||getGrowthBuild()!==getBuild()||!count||count>b.maxRecipe||!P.eq(recipe,P.recipePrefix(b.remaining,count))){grant=null;return fail('批量配方超过确认授权');}
      const live=status(x,c),e=env(c);
      if(!e||e.g.saveFailed===true||!live?.safe||!P.same(live,b.before)||!P.same(live,x.before)){grant=null;return fail('现场状态、保存、名单或剩余授权已变化');}
      const g=e.g,hooks=saveHooks(g,live.build),stamp=g.savedAt,at=now(),view=root.PCG_NATIVE_EXECUTION_COMPAT?.growthView?.(e.ns);
      if(!view||!hooks||!P.nat(stamp)||stamp>at||g.saveFailed!==false||e.ns.TabLock?.mine?.()!==true){grant=null;return fail('原生批量保存入口或存档状态未核实，请刷新游戏');}
      if(stamp===at)return {...fail('刚完成原生保存，等待下一次核实'),retryable:true};
      const {nativeHold,nativeSave}=hooks;
      // Native save only sets savedAt after a successful local write. If the
      // native/third-party holder still has ct=true it is a no-op: never unlock it.
      try{nativeSave.call(g);}catch{grant=null;return fail('原生保存预检失败，未喂食');}
      const saved=g.savedAt,verified=status(x,context());
      if(!P.nat(saved)||saved<=stamp||g.saveFailed!==false||!verified?.safe||!P.same(live,verified)||g.holdSave!==nativeHold||g.save!==nativeSave||!view.unchanged()){grant=null;return fail('当前原生保存仍被占用或状态变化，未喂食');}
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
        if(!view.unchanged()||!before.safe){reason=before.reason||'批次内玩家页面或现场条件已变化';break outer;}
        const expected={...before,mon:{...before.mon,...n},stock:{...before.stock,[key]:before.stock[key]-1},costs:before.costs.map((value,j)=>j<n.level?0:value)};
        try{
          attempted=true;const value=g.useItem(b.uid,key),after=fast(expected);
          if(e.g.saveFailed===true){ambiguous=true;reason='原生保存失败，喂食结果待核实';break outer;}
          if(!value||!after){ambiguous=true;reason='原生喂食结果待核实，禁止重试';break outer;}
          b.remaining[key]--;items[key]++;b.before=before=after;
          evolution=!!value.evolve;
          if(evolution||!P.totalUse(b.remaining))break outer;
          if(!view.unchanged()){reason='玩家页面或输入已变化，已核实喂食保留，不继续';break outer;}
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
          if(!view.unchanged()){reason='玩家页面或输入已变化，已核实喂食保留，不继续';}
          else if(root.PCG_PAGE_POLICY?.strict()!==true&&!view.editing&&!root.PCG_NATIVE_EXECUTION_COMPAT?.playerEditing?.()){if(final.safe)try{
            // 地图、图鉴、培育屋或活动页面不重建正文；原地培养的插件报价已实时刷新。
            if(final.headerOnly||['map','pokedex','pension'].includes(view.page)){if(typeof e.ns.App?.refreshHeader!=='function')throw Error('原生头部刷新不可用');e.ns.App.refreshHeader();}
            else{if(typeof e.ns.App?.refresh!=='function')throw Error('原生刷新不可用');e.ns.App.refresh();}
            if(!view.unchanged()){refreshFailed=true;reason='原生画面已变化，已核实喂食保留，不继续';}
          }catch{refreshFailed=true;}else refreshFailed=true;}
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
      let before=live,verifiedCount=0;const started=now(),view=root.PCG_NATIVE_EXECUTION_COMPAT?.growthView?.(getNamespace());
      if(!view){grant=null;return fail('等待原生页面状态核实');}
      const partial=(reason,ambiguous=false)=>{grant=null;return verifiedCount||ambiguous?{available:true,called:true,ok:!ambiguous,finished:true,unknown:ambiguous,after:before,verifiedCount,reason}:fail(reason);};
      for(let i=0;i<count;i++){
        // Each native call has its own exact before/after evidence. No native save
        // suppression, raw XP edits, or quantity-as-evolution argument.
        const next=P.next(before,key);if(!next||next.level>b.target)return partial('喂食可能超过确认目标');
        try{
          const e=env(),current=status(x,context());if(grant!==b||!e||!view.unchanged()||!current?.safe||!P.same(before,current))return partial('批次内玩家页面或现场条件已变化');
          // 内存等级/扣量不是本地落盘。原生 writer 仅在成功后推进 savedAt；同一毫秒旧戳不能证明本次写入。
          const stamp=e.g.savedAt,calledAt=now();
          if(e.g.saveFailed!==false||!P.nat(stamp)||stamp>calledAt)return partial('原生存档状态未核实，未继续喂食');
          if(stamp===calledAt){
            // 不调用第二颗，先让原生毫秒时钟推进；保留本批已核实前缀与授权，不把等待当成异常。
            return verifiedCount?{available:true,called:true,ok:true,after:before,evolution:false,finished:false,yielded:true,verifiedCount}:
              {...fail('刚完成原生保存，等待下一次核实'),retryable:true};
          }
          const value=e.g.useItem(b.uid,key),afterContext=context(),after=status(x,afterContext),saved=e.g.savedAt;
          if(e.g.saveFailed!==false||!P.nat(saved)||saved<=stamp||saved<calledAt||
             grant!==b||afterContext?.save!==e.s||getNamespace()?.Game!==e.g||e.ns.TabLock?.mine?.()!==true)
            return partial('原生本地保存结果待核实，禁止重试',true);
          if(!value||!after||!P.verified(before,after,key))return partial('原生喂食结果待核实，禁止重试',true);
          b.remaining[key]--;b.before=before=after;verifiedCount++;
          const evolution=!!value.evolve,finished=evolution||!Object.values(b.remaining).some(n=>n>0);
          if(finished){grant=null;return {available:true,called:true,ok:true,after,evolution,finished,verifiedCount};}
          if(!view.unchanged())return partial('玩家页面或输入已变化，已核实喂食保留，不继续');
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
