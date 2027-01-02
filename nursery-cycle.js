// 培育屋托管纯策略：默认关闭，只产生待验证意图，不调用任何游戏动作。
(function (root) {
  'use strict';
  const F=root.PCG_NURSERY_FEED||(typeof require==='function'?require('./nursery-feed.js'):null);
  const int = n => Number.isSafeInteger(n) && n >= 0;
  const uid = x => typeof x === 'string' && x.length > 0 && x.length <= 128;
  const level = n => int(n) && n > 0;
  const array = (x, max = 128) => Array.isArray(x) && x.length <= max;
  const unique = xs => new Set(xs).size === xs.length;
  const stop = reason => ({kind:'stop',reason}), wait = reason => ({kind:'wait',reason});
  const rowsOk = (a,max) => array(a,max) && a.every(m=>m && uid(m.uid) && level(m.level) && typeof m.ditto === 'boolean' && (m.singleGroup===null || uid(m.singleGroup))) && unique(a.map(m=>m.uid));
  const eggRows = a => array(a,4) && a.every(e=>e && uid(e.uid) && typeof e.ready==='boolean' && (e.disposition===undefined||['collect','skip','resolve','unknown'].includes(e.disposition))) && unique(a.map(e=>e.uid));
  const same = (a,b) => a.length===b.length && a.every(x=>b.includes(x));
  const flags = ['online','activeTab','sourceReady','clockSure','operationIdle','trackingIdle','offlineIdle','modalIdle','userIdle','snapshotComplete'];
  // 塔内使用独立副本，来源可以是培育中的个体，但战斗标识必须与原个体分离。
  function independentTower({adv,save},pensionConfig=null){
    const kind=adv.tower?.kind??'tower',node=adv.nodes?.[adv.node],battle=adv.battle;
    if(!adv.tower||!['candy','tower'].includes(kind)||node?.type!=='trainer')return false;
    const candy=kind==='candy',run=save[kind]?.run,prefix=candy?'c:':'t:';
    if(!level(run?.floor)||node.tower!==run.floor||candy!==(node.candy===true)||
      battle&&(battle.kind!=='trainer'||battle.tower!==run.floor)||
      !Array.isArray(run.mons)||!run.mons.length||!(pensionConfig?.SUPPORT===2?root.PCG_NURSERY_ETA?.supportLayout(save.pension,pensionConfig):array(save.pension?.mons,4)))return false;
    const residents=new Set(save.pension.mons.map(r=>r?.mon?.uid));
    return run.mons.every(m=>uid(m?.src)&&m.uid===prefix+m.src&&!residents.has(m.uid));
  }
  // 原生孵化允许自动补进原始队伍，塔内实际战斗仍使用独立副本。
  // 只确认本次原生返回的新成员追加；不接受其它队伍、顺序或战斗变化。
  // 原生可能把普通重复蛋转经验；只有实际新增同一成员或原生明确重复、且库存符合该分支，才确认。
  function hatchReceipt(oldUids,save,egg,result){
    const roster=save?.mons,mon=result?.mon;
    if(!Array.isArray(roster)||!Array.isArray(oldUids)||!mon||!uid(mon.uid)||mon.id!==egg.id||typeof mon.shiny!=='boolean')return false;
    const old=new Set(oldUids),now=new Set(roster.map(m=>m?.uid));
    if(old.size!==oldUids.length||now.size!==roster.length||!oldUids.every(u=>uid(u)&&now.has(u))||old.has(mon.uid))return false;
    // 若蛋 UID 已被其他库存个体占用，原生会保留新个体创建时生成的另一 UID。
    if(!old.has(egg.uid)&&mon.uid!==egg.uid)return false;
    if(result.duplicate===true)return mon.shiny===false&&result.id===mon.id&&now.size===old.size&&!now.has(mon.uid);
    return result.duplicate==null&&now.size===old.size+1&&roster.includes(mon);
  }
  function hatchTowerRosterIntact(before,after,c,result,oldUids){
    if(!before||!after||!c||!independentTower(c)||!Array.isArray(oldUids)||!result?.mon||result.duplicate)return false;
    const mon=result.mon,id=mon.uid;
    if(!uid(id)||oldUids.includes(id)||!/^(?![cft]:)/.test(id)||c.save.mons.filter(m=>m?.uid===id).length!==1||!c.save.mons.includes(mon))return false;
    const a=JSON.parse(before),b=JSON.parse(after),eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
    if(a.length!==8||b.length!==8||!a[6]||!b[6]||!a[7]||!b[7]||
      !a.every((v,i)=>i===4||i===5||eq(v,b[i])))return false;
    const appended=(old,next)=>Array.isArray(old)&&old.length<6&&!old.includes(id)&&eq([...old,id],next);
    return appended(a[4],b[4])&&(eq(a[5],b[5])||appended(a[5],b[5]));
  }
  function spikyEgg(cfg,s){
    const p=cfg?.feed?.breeding?.spiky,row=s?.breeding?.spiky?.find(x=>x.uid===p?.uid);
    if(p?.enabled!==true||!row||!Array.isArray(row.pending)||(p.shiny?row.shinyOwned:row.normalOwned)!==false)return null;
    return s.eggs?.find(e=>e.ready&&e.disposition==='collect'&&row.pending.some(x=>x.uid===e.uid&&x.shiny===p.shiny))||s.eggs?.find(e=>p.bridge===true&&e.ready&&e.disposition==='collect'&&row.bridgeUids?.includes(e.uid))||null;
  }
  function eggKind(cfg,s){
    if(!int(s?.hatched)||!eggRows(s.eggs))return null;
    return (cfg?.collectEggs===true?s.eggs.find(e=>e.ready&&['collect','resolve'].includes(e.disposition)):spikyEgg(cfg,s))?.disposition||null;
  }
  function actionIdle(s,kind){
    if(!s)return false;
    // Legacy snapshots lacking both fields retain the stricter old guard; partial or
    // false evidence can never authorize a collection during ordinary battle.
    if(['collect','resolve'].includes(kind)&&('eggActionIdle' in s||'eggSettlementIdle' in s))
      return s.eggActionIdle===true&&s.eggSettlementIdle===true;
    return s.nativeActionIdle===true&&s.settlementIdle===true;
  }
  function guard(cfg,s,now,kind=null) {
    if(cfg?.enabled!==true)return '托管未开启';
    if(!uid(cfg.scope)||s?.scope!==cfg.scope)return '账号变化或未知';
    if(!int(now)||!int(s.observedAt)||now<s.observedAt||now-s.observedAt>1500)return '数据过期';
    if(flags.some(k=>s[k]!==true)||!actionIdle(s,kind))return '现场不安全或状态待核实';
    if(!int(s.cap)||s.cap<1||s.cap>4||!rowsOk(s.residents,4)||s.residents.length>s.cap||!rowsOk(s.candidates,128))return '成员数据不完整';
    if(!unique([...s.residents,...s.candidates].map(x=>x.uid)))return '成员身份冲突';
    if(!array(cfg.queue,128)||!cfg.queue.every(x=>x&&uid(x.uid)&&level(x.target)&&x.target<=100&&(!x.retireOnly||x.retireOnly===true))||!unique(cfg.queue.map(x=>x.uid)))return '训练名单无效';
    const parents=cfg.parents??[],mode=cfg.mode??'train';
    if(!array(parents,128)||!parents.every(x=>x&&uid(x.uid))||!unique(parents.map(x=>x.uid))||!['auto','train','breed'].includes(mode))return '繁育名单或托管方式无效';
    if(cfg.queue.some(q=>q.retireOnly&&parents.some(p=>p.uid===q.uid))||new Set([...cfg.queue.map(x=>x.uid),...parents.map(x=>x.uid)]).size>128)return '名单总人数超出安全范围';
    return null;
  }
  function roster(cfg,s){
    const queue=cfg.queue||[],parents=cfg.parents||[],active=new Map(queue.filter(x=>!x.retireOnly).map(x=>[x.uid,x.target]));
    const owned=[...s.residents,...s.candidates.filter(m=>m.eligible===true)],byUid=new Map(owned.map(m=>[m.uid,m]));
    const parentIds=new Set(parents.filter(x=>!(x.autoDitto||x.manualDitto||x.retireOnly)||byUid.get(x.uid)?.ditto===true).map(x=>x.uid)),authorized=new Set([...queue.map(x=>x.uid),...parentIds]);
    const fixed=s.residents.filter(m=>!authorized.has(m.uid)),room=s.cap-fixed.length;
    const groupConflict=(m,rows)=>m.groupKnown!==true||rows.some(o=>o.groupKnown!==true||m.singleGroup!==null&&m.singleGroup===o.singleGroup);
    const choose=(source,capacity,base=fixed)=>{const picked=[];for(const m of source){
      if(!m||picked.length>=capacity||picked.some(x=>x.uid===m.uid)||groupConflict(m,[...base,...picked]))continue;
      picked.push(m);
    }return picked;};
    const opts=cfg.feed?.breeding,targets=Array.isArray(opts?.targets)?opts.targets:[],preference=cfg.mode??'train';
    const directedOnly=new Set(targets.flatMap(t=>t.parents||[]));
    for(const t of targets)if(t.allowNormal===true)for(const u of t.parents||[])directedOnly.delete(u);
    const seated=new Set(s.residents.map(m=>m.uid)),available=m=>m&&(seated.has(m.uid)||m.canAdd===true);
    const trainPool=queue.filter(q=>!q.retireOnly).map(q=>byUid.get(q.uid)).filter(m=>m&&!m.ditto&&m.level<active.get(m.uid));
    const incubKnown=eggRows(s.eggs)&&int(s.eggCap)&&s.eggCap>=1&&s.eggCap<=4&&s.eggs.length<=s.eggCap;
    const full=incubKnown&&s.eggs.length===s.eggCap;
    // A full, stable training roster normally stays seated. An evolved/promoted
    // member can become unfinished again; its original queue position still applies.
    // Only a proven eligible candidate may displace a strictly lower-ranked training
    // resident, and never an explicit parent, Ditto, or a member outside the queue.
    const pureFull=preference!=='breed'&&s.residents.length===s.cap&&!s.residents.some(m=>m.ditto)&&
      s.residents.every(m=>fixed.includes(m)||trainPool.some(t=>t.uid===m.uid));
    const retain=pureFull||opts&&full&&preference==='auto';
    const train=choose(retain?
      [...trainPool.filter(m=>seated.has(m.uid)),...trainPool.filter(m=>!seated.has(m.uid)&&available(m))]:trainPool.filter(available),room);
    if(pureFull&&s.switchSafe===true&&train.length===room&&train.every(m=>seated.has(m.uid))){
      const priority=new Map(queue.map((q,i)=>[q.uid,i])),explicitParents=new Set(parents.map(p=>p.uid));
      const victims=train.filter(m=>!explicitParents.has(m.uid)).sort((a,b)=>priority.get(b.uid)-priority.get(a.uid));
      for(const incoming of trainPool){
        if(seated.has(incoming.uid)||!available(incoming))continue;
        const victim=victims.find(m=>priority.get(incoming.uid)<priority.get(m.uid)&&!groupConflict(incoming,s.residents.filter(r=>r.uid!==m.uid)));
        if(victim){train.splice(train.indexOf(victim),1,incoming);break;}
      }
    }
    const d=parents.filter(p=>!p.retireOnly).map(p=>byUid.get(p.uid)).filter(m=>m?.ditto&&available(m));
    const ditto=choose(d,1)[0];
    const layer=m=>m&&!m.ditto&&m.breedingEligible===true&&available(m)&&!groupConflict(m,[...fixed,...(ditto?[ditto]:[])]);
    const targetPool=parents.filter(p=>!p.retireOnly&&!p.autoDitto&&!p.manualDitto).map(p=>byUid.get(p.uid)).filter(layer);
    const regularPool=targetPool.filter(m=>!directedOnly.has(m.uid)&&m.familyState!=='full'&&opts?.spiky?.uid!==m.uid);
    const trainingPool=opts?.trainingParents===true?trainPool.filter(layer):[];
    // Absence of the prediction module cannot assume an ordinary slot for a
    // configured target. No new consent => preserve the legacy ordinary policy.
    const judge=root.PCG_NURSERY_TARGETS;
    let decision={kind:'ordinary'};
    if(opts&&preference!=='train'&&incubKnown&&!full){
      try{decision=judge?.choose?.(cfg,s,{ditto,trainingPool,regularPool,targetPool})??{kind:'unknown'};}
      catch{decision={kind:'unknown'};}
    }
    const parentSource=decision?.kind==='ordinary'?[...trainingPool,...regularPool]:
      decision?.kind==='parent'?[...targetPool,...trainingPool].filter(m=>m.uid===decision.uid):[];
    const breeders=ditto?choose(parentSource,Math.min(1,room-1),[...fixed,ditto]):[];
    const breedingPossible=incubKnown&&!full&&room>=2&&!!ditto&&breeders.length>0&&!fixed.some(m=>m.ditto||m.breedingEligible!==false);
    const mode=(preference==='breed'||preference==='auto')&&breedingPossible?'breed':'train';
    const target=mode==='breed'?[ditto,...breeders]:(preference==='breed'?[]:train);
    return {mode,preference,target,authorized,active,parentIds,train,decision,breedingPossible,incubKnown,fixed,hasDitto:d.length>0,hasBreeder:parentSource.length>0,fullParents:regularPool.length?0:targetPool.filter(m=>!directedOnly.has(m.uid)&&m.familyState==='full').length};
  }
  // 自动轮换仅释放确实挡住已授权训练/繁育任务的名单外满级成员。
  // 未满级、原亲代、百变怪和无实际候补的情况均不授予取回权。
  function completedBlocker(cfg,s,current=roster(cfg,s)){
    if(cfg.mode!=='auto'||!rowsOk(s.residents,4)||!rowsOk(s.candidates,128)||!eggRows(s.eggs))return null;
    const finished=current.fixed.filter(m=>m.level===100&&!m.ditto&&!cfg.parents?.some(p=>p.uid===m.uid)&&!cfg.queue?.some(q=>q.uid===m.uid));
    if(!finished.length||!current.incubKnown||current.mode==='breed')return null;
    const without=xs=>roster(cfg,{...s,residents:s.residents.filter(m=>!xs.some(x=>x.uid===m.uid))});
    const next=without(finished);
    if(next.mode==='breed'&&next.breedingPossible)return finished.find(m=>m.breedingEligible!==false)||finished[0];
    if(s.residents.length<s.cap)return null;
    const wanted=new Set(current.target.map(m=>m.uid)),seated=new Set(s.residents.map(m=>m.uid));
    return finished.find(m=>without([m]).target.some(t=>!wanted.has(t.uid)&&!seated.has(t.uid)&&t.canAdd===true))||null;
  }
  // In automatic breeding/training rotation, full incubators and an explicitly empty
  // training list mean the resident slots should be empty, not silently fixed.
  // A collect-only or train-only authorization does not grant this exception.
  function idleClear(cfg,s){
    if(cfg?.mode!=='auto'||!cfg.parents?.some(p=>!p.retireOnly&&!p.autoDitto&&!p.manualDitto)||cfg.queue?.some(q=>!q.retireOnly)||
      !eggRows(s?.eggs)||!int(s.eggCap)||s.eggCap<1||s.eggCap>4||s.eggs.length!==s.eggCap||!rowsOk(s.residents,4))return null;
    const allowed=new Set([...cfg.queue||[],...cfg.parents||[]].map(r=>r.uid));
    const residents=cfg.feed?.breeding?s.residents.filter(m=>allowed.has(m.uid)):s.residents;
    return residents.find(m=>m.ditto)||residents[0]||null;
  }
  // Pure no-work observations only. They can explain waiting during battle; never manufacture action proof.
  function passiveReason(cfg,s){
    if(!s||cfg?.scope!==s.scope||!s.sourceReady||!s.snapshotComplete||!rowsOk(s.residents,4)||!rowsOk(s.candidates,128)||!eggRows(s.eggs))return '';
    if(s.collectOnly===true){
      // 新版 collectOnly 是布局版本标记；训练与繁育已有各自独立原生证据后，必须继续进入完整计划器。
      if(s.guestReady===true)return '';
      return cfg.collectEggs===true&&s.eggs.some(e=>e.ready&&e.disposition==='collect')?'':'新版收蛋规则已恢复；辅助繁育与训练轮换仍待核实';
    }
    if(cfg.collectEggs===true&&s.eggs.some(e=>e.ready&&e.disposition!=='skip')||idleClear(cfg,s))return '';
    if(!cfg.queue?.length){
      if(cfg.parents?.length&&['auto','breed'].includes(cfg.mode)&&!roster(cfg,s).hasDitto)return '未找到可用百变怪，暂停后重新开始托管或手动指定百变怪'+(cfg.collectEggs===true?'；现有就绪蛋仍会照常收取':'');
      if(!cfg.parents?.length&&cfg.collectEggs===true)return s.eggs.some(e=>e.ready)?'当前就绪蛋为明确跳过的重复异色蛋，等待其他蛋':'暂无可收取的就绪蛋';
    }
    return '';
  }
  function primaryPlan(cfg,s,now=Date.now()) {
    const readyKind=eggKind(cfg,s),deferEgg=!!readyKind&&!actionIdle(s,readyKind)&&actionIdle(s,null);
    const bad=guard(cfg,s,now,deferEgg?null:readyKind);if(bad)return stop(bad);
    // Only extend new roster/feed intents; ordinary egg collection remains an
    // independent authorization even if the projection or target ledger is unknown.
    const b=s.breeding,opts=cfg.feed?.breeding;
    const decisionProof=opts&&cfg.mode!=='train'&&(opts.trainingParents===true||opts.targets?.length||opts.spiky?.enabled===true||cfg.feed?.shinyPolicy==='smart')?{...(int(b?.eggIndex)?{eggIndex:b.eggIndex}:{}),
      ...(root.PCG_NURSERY_TARGETS?.validProgress?.(b?.progress,opts)?{breedingProgress:b.progress.map(x=>({...x}))}:{})}:{};
    const action=(kind,u,extra={})=>({kind,uid:u,scope:s.scope,observedAt:s.observedAt,residentUids:s.residents.map(x=>x.uid),hatched:s.hatched,eggUids:eggRows(s.eggs)?s.eggs.map(x=>x.uid):null,...(['add','remove','parentSwap'].includes(kind)?decisionProof:{}),...extra});
    if(cfg.collectEggs===true||spikyEgg(cfg,s)){
      if(!int(s.hatched)||!eggRows(s.eggs))return stop('蛋位记录不完整');
      const ready=s.eggs.filter(e=>e.ready),enabled=cfg.collectEggs===true?ready.filter(e=>e.disposition==='collect'||e.disposition==='resolve'):[spikyEgg(cfg,s)].filter(Boolean);
      if(enabled.length&&!deferEgg){
        const egg=enabled[0];
        if(s.collectOnly===true&&(!array(s.supportUids,2)||!s.supportUids.every(uid)||!unique([...s.residents.map(m=>m.uid),...s.supportUids])||egg.disposition!=='collect'||egg.twinUid!==null&&(!uid(egg.twinUid)||s.eggs.some(e=>e.uid===egg.twinUid))))return wait('辅助位或双胞胎待核实');
        return action(egg.disposition==='resolve'?'resolve':'collect',egg.uid,{eggState:egg.disposition,...(s.collectOnly===true?{supportUids:[...s.supportUids],twinUid:egg.twinUid}:{})});
      }
      // Missing read-only egg evidence is not an ambiguous native call. Leave this egg alone, while allowing independent authorized training, and wait for proof.
      // 明确跳过的蛋不占操作队列；按实际孵化槽余量切换训练名单。
    }
    if(s.collectOnly===true){
      if(!s.guestReady||!s.switchSafe)return wait('新版收蛋规则已恢复；等待训练位原生结算或核实');
      const groups=s.supportGroups;if(!array(s.supportUids,2)||!array(groups,2)||groups.length!==s.supportUids.length||!groups.every((m,i)=>m?.uid===s.supportUids[i]&&m.groupKnown===true)||!unique([...s.residents,...s.candidates,...groups].map(m=>m.uid)))return wait('辅助/训练身份待核实');
      const retiringSupport=groups.find(m=>m.ditto&&cfg.parents?.some(x=>x.uid===m.uid&&x.retireOnly)),replacementSupport=retiringSupport&&cfg.parents?.find(x=>x.manualDitto&&!x.retireOnly&&s.candidates.some(m=>m.uid===x.uid&&m.canReplaceSupport===retiringSupport.uid));
      if(retiringSupport&&replacementSupport&&cfg.mode!=='train')return s.pcSpaceKnown===true&&s.pcFree>0?action('remove',retiringSupport.uid,{mode:'breed',reason:'retire',role:'support',replacement:replacementSupport.uid,supportUids:[...s.supportUids],twinUid:null}):wait('电脑满，等待辅助百变怪取回');
      if(retiringSupport&&!replacementSupport&&cfg.mode!=='train')return wait('等待辅助位原生可替换时机');
      const queue=cfg.queue,parents=new Set((cfg.parents||[]).map(x=>x.uid)),current=new Map(s.residents.map(m=>[m.uid,m])),candidates=new Map(s.candidates.map(m=>[m.uid,m]));
      const trainingProof={mode:'train',supportUids:[...s.supportUids],twinUid:null};
      // 达标训练成员优先释放空槽；明确列为亲代的成员继续按繁育目标处理。
      const completed=queue.find(q=>{const m=current.get(q.uid);return m&&!m.ditto&&!parents.has(q.uid)&&(q.retireOnly||m.level>=q.target);});
      if(completed&&(cfg.mode!=='breed'||cfg.feed?.breeding?.trainingParents===true))return s.pcSpaceKnown===true&&s.pcFree>0?action('remove',completed.uid,{...trainingProof,reason:completed.retireOnly?'retire':'done'}):wait('电脑满了，等待空位取回');
      const parentsList=(cfg.parents||[]).filter(p=>!p.retireOnly&&!p.autoDitto&&!p.manualDitto&&![...s.candidates,...groups].some(m=>m.uid===p.uid&&m.ditto));
      // 仅在玩家显式允许训练兼任且目标尚未完成时，纳入已授权训练成员；仍核实原生家族余量。
      if(cfg.feed?.breeding?.trainingParents===true)parentsList.unshift(...queue.filter(q=>{const m=current.get(q.uid)||candidates.get(q.uid);return !q.retireOnly&&!parents.has(q.uid)&&m&&!m.ditto&&m.level<q.target;}));
      const hasDitto=!!s.layerDitto||groups.some(m=>m.ditto),canDitto=int(s.supportSlots)&&(cfg.parents||[]).some(p=>!p.retireOnly&&s.candidates.some(m=>m.uid===p.uid&&m.ditto&&m.canSupport===true&&(m.layerOnly||groups.length<s.supportSlots)));
      const breeding=(cfg.mode==='breed'||cfg.mode==='auto'&&cfg.parents?.length&&(hasDitto||canDitto))&&s.eggs.length<s.eggCap;
      if(breeding){
        if(!parentsList.length)return wait('暂无已授权繁育亲代');
        const existing=s.layerDitto||groups.find(m=>m.ditto);
        if(!existing){
          if(!int(s.supportSlots)||s.supportSlots>2)return wait('辅助位已满，保留现有辅助成员');
          const d=(cfg.parents||[]).filter(p=>!p.retireOnly).map(p=>s.candidates.find(m=>m.uid===p.uid&&m.ditto&&m.canSupport===true)).find(Boolean);
          if(!d)return wait('等待已授权可入驻的百变怪');
          if(!d.layerOnly&&groups.length>=s.supportSlots)return wait('辅助位已满，保留现有辅助成员');
          const layer=s.layerUids;if(!array(layer,4)||!layer.every(uid)||!unique(layer))return wait('现有可产蛋亲代待核实');
          // 不因放入百变怪而意外启动未获授权亲代的繁育；定向目标需另行核对剩余进度。
          if(layer.length){const goals=cfg.feed?.breeding?.targets||[],b=s.breeding,T=root.PCG_NURSERY_TARGETS||(typeof require==='function'?require('./nursery-targets.js'):null);
            if(layer.some(u=>!parentsList.some(p=>p.uid===u)||!b?.opportunities?.some(o=>o.uid===u&&o.capacity?.known&&o.capacity.remaining>0)))return wait('现有训练位可能产出非授权蛋，先保留辅助位不变');
            if(goals.length&&(layer.length!==1||!int(s.eggWindowMs)||s.eggWindowMs<=60000||!T?.validProgress(b?.progress,cfg.feed.breeding)||!goals.some(t=>t.parents.includes(layer[0])&&b.progress.some(p=>p.id===t.id&&!p.unknown&&!p.mismatch&&p.remaining>0)&&T.capacityForGoal(t,b)?.actualAvailable>0)))return wait('定向目标或产蛋余量待核实，先保留辅助位不变');}

          return action('add',d.uid,{mode:'breed',reason:'fill',role:'support',...(d.layerOnly?{layerOnly:true}:{}),supportUids:[...s.supportUids],twinUid:null});
        }
        const layer=s.layerUids;
        if(!array(layer,4)||!layer.every(uid)||!unique(layer))return wait('原生可产蛋亲代待核实');
        const b=s.breeding,T=root.PCG_NURSERY_TARGETS||(typeof require==='function'?require('./nursery-targets.js'):null),opts=cfg.feed?.breeding,wanted=T?.orderedGoals?.(opts)??opts?.targets??[];
        const current=layer.length===1&&parentsList.some(p=>p.uid===layer[0])?layer[0]:null,canReturn=s.pcSpaceKnown===true&&s.pcFree>0;
        const available=parentsList.map(x=>s.candidates.find(m=>m.uid===x.uid&&!m.ditto&&m.canAdd===true&&m.groupKnown===true&&[...s.residents.filter(y=>y.uid!==current),...groups].every(y=>y.groupKnown===true&&(m.singleGroup===null||m.singleGroup!==y.singleGroup)))).filter(Boolean);
        const opFor=u=>b?.opportunities?.find(o=>o.uid===u),proof={mode:'breed',supportUids:[...s.supportUids],twinUid:null},parentAction=p=>action('add',p.uid,{...proof,reason:'fill',role:'parent'});
        const spiky=opts?.spiky,sp=b?.spiky?.find(x=>x.uid===spiky?.uid);
        if(spiky?.enabled===true){
          if(!sp||!Array.isArray(sp.pending)||sp.eggIndex!==b?.eggIndex)return wait('刺刺耳目标原生蛋序或亲代待核实');
          const done=spiky.shiny?sp.shinyOwned:sp.normalOwned;
          if(done===false){
            const pending=sp.pending.some(e=>e.shiny===spiky.shiny),selected=available.find(m=>m.uid===spiky.uid),actual=opFor(current);
            if(pending){
              // 精确目标已入槽；不为下一颗继续推进本计划，暂停唯一已授权亲代以保留下一 K。
              if(current===spiky.uid&&canReturn&&s.eggWindowMs>60000&&b.boostQueued===0)return action('remove',current,{...proof,reason:'spiky-hold'});
              return wait('目标刺刺耳蛋已入槽，等待孵化与回执');
            }
            if(current===spiky.uid)return wait(sp.actual===spiky.shiny?'下一颗为指定刺刺耳，等待原生产蛋':'保留指定亲代，自然推进至刺刺耳机会（不喂果）');
            if(selected&&sp.known===true&&b.boostQueued===0){
              if(!layer.length&&s.residents.length<s.cap)return parentAction(selected);
              if(current&&actual?.deterministic===true&&actual.selectedNow===true&&actual.eventShinyCount===0&&s.eggWindowMs>60000&&canReturn)return action('remove',current,{...proof,reason:'switch',replacement:selected.uid});
            }
            return wait('等待指定刺刺耳亲代；不移动当前未授权或可能闪光的亲代');
          }
          if(done!==true)return wait('刺刺耳收藏状态待核实');
          if(current===spiky.uid&&!wanted.some(t=>t.parents.includes(current))&&canReturn&&s.eggWindowMs>60000&&b.boostQueued===0)return action('remove',current,{...proof,reason:'spiky-hold'});
        }
        let natural=null,boost=null,bridge=null,bridgeDistance=Infinity,ordinary=null;const berryReady=int(cfg.feed?.shinyReserve)&&int(b?.berryStock)&&b.berryStock>cfg.feed.shinyReserve&&b.boostQueued===0,fruitWindow=int(s.eggWindowMs)&&s.eggWindowMs>60000;
        if(wanted.length&&b?.modernForecast===true&&b.known===true&&int(b.eggIndex)&&T?.validProgress(b.progress,opts)){
          for(const t of wanted){const progress=b.progress.find(x=>x.id===t.id),room=T.capacityForGoal(t,b)?.actualAvailable;
            if(progress?.unknown||progress?.mismatch||!int(room)||room<=0||!int(progress.remaining)||progress.remaining<=0)continue;
            const fit=m=>{const o=opFor(m.uid);return t.parents.includes(m.uid)&&o?.deterministic===true&&o.conditional===true&&o.eggId===t.id&&o.capacity?.known===true&&int(o.eventShinyCount)&&o.eventShinyCount<=Math.min(room,progress.remaining);};
            natural??=available.find(m=>fit(m)&&opFor(m.uid).eventShinyCount>0)??null;
            if(berryReady&&fruitWindow)boost??=available.find(m=>fit(m)&&opFor(m.uid).eventShinyCount===0&&opFor(m.uid).withBerry===true)??null;
            if(cfg.mode==='auto'&&b.boostQueued===0&&Array.isArray(b.bridges))for(const m of available.filter(m=>fit(m)&&opFor(m.uid).eventShinyCount===0)){const row=b.bridges.find(x=>x.uid===m.uid&&x.eggId===t.id&&x.eggIndex===b.eggIndex),dist=Math.min(...[row?.natural,berryReady?row?.berry:null].filter(n=>int(n)&&n>=1&&n<=11));if(dist<bridgeDistance){bridge=m;bridgeDistance=dist;}}
            if(t.allowNormal===true)ordinary??=available.find(m=>fit(m)&&opFor(m.uid).eventShinyCount===0)??null;
          }
          const autoMode=opts?.autoParents===true,ap=opts?.temporaryParents,currentOp=opFor(current),position=s.residents.findIndex(m=>m.uid===current),order=u=>wanted.findIndex(t=>t.parents.includes(u));
          // 自动模式只挑已有明确定向亲代，先保存原槽和两 UID；后续使用原生单步 swap，不留中间空位。
          const capturePair=change=>({...wait('先持久化临时亲代原槽与精确配对'),parentPair:change});
          if(autoMode&&ap?.auto===true&&ap.enabled){
            if(position!==ap.homeIndex||![ap.home,ap.borrow].includes(current))return wait('临时亲代位置已变化，保留归还方案待核实');
            if(current===ap.borrow&&ap.phase==='planned')return capturePair({...ap,phase:'borrowed'});
            if(current===ap.home&&(ap.phase==='borrowed'||ap.k!==b.eggIndex))return capturePair({clear:true,k:ap.k});
            const other=current===ap.home?ap.borrow:ap.home,m=available.find(x=>x.uid===other),o=opFor(other),goal=wanted.find(t=>t.parents.includes(other)),progress=goal&&b.progress.find(x=>x.id===goal.id),room=goal&&T.capacityForGoal(goal,b)?.actualAvailable;
            const fit=fruitWindow&&b.boostQueued===0&&currentOp?.deterministic===true&&currentOp.selectedNow===true&&b.actualParentKnown===true&&b.actualParentUid===current&&m&&o?.deterministic===true&&o.conditional===true&&o.eggId===goal?.id&&o.capacity?.known===true&&int(room)&&room>0&&progress&&!progress.unknown&&!progress.mismatch&&int(progress.remaining)&&progress.remaining>0&&int(o.eventShinyCount)&&o.eventShinyCount<=Math.min(room,progress.remaining)&&o.eventTwin===currentOp.eventTwin;
            if(fit&&(current===ap.home?ap.k===b.eggIndex&&o.eventShinyCount>0&&o.eventShinyCount>=currentOp.eventShinyCount:currentOp.eventShinyCount<=o.eventShinyCount&&(o.eventShinyCount>0||goal.allowNormal===true)))return action('parentSwap',other,{...proof,reason:'parent-pair',role:'parent',replacement:current});
            return wait('临时亲代配对仍保留，等待可安全原生借用或归还');
          }
          if(autoMode&&!ap&&current&&natural&&position>=0&&b.actualParentKnown===true&&b.actualParentUid===current&&currentOp?.deterministic===true&&currentOp.selectedNow===true&&fruitWindow&&b.boostQueued===0&&
             (!int(opts.autoParentLastK)||b.eggIndex>opts.autoParentLastK)&&order(current)>=0&&order(natural.uid)>=0&&opFor(natural.uid)?.eventTwin===currentOp.eventTwin&&opFor(natural.uid).eventShinyCount>=currentOp.eventShinyCount&&(currentOp.eventShinyCount===0||order(natural.uid)<order(current)))return capturePair({enabled:true,auto:true,home:current,borrow:natural.uid,k:b.eggIndex,homeIndex:position,phase:'planned'});
          // 当前名单内亲代已达标或家族满，取回后仍保留授权名单；不动其他训练/辅助成员。
          const done=layer.find(u=>{
            if(!parentsList.some(p=>p.uid===u))return false;
            const goal=wanted.find(t=>t.parents.includes(u)),progress=b.progress.find(x=>x.id===goal?.id),room=goal&&T.capacityForGoal(goal,b)?.actualAvailable;
            return !!goal&&!!progress&&!progress.unknown&&!progress.mismatch&&int(room)&&(progress.remaining===0||room===0);
          }),actual=opFor(current);
          // 多亲代同时产蛋也只取回已授权且确切达标的一个；之后重新读取原生亲代序列与蛋序。
          if(done)return canReturn?action('remove',done,{...proof,reason:'done'}):wait('电脑满了，等待亲代取回');
          // 可选电脑亲代配对：原亲代保留用户普通产蛋授权；临时亲代只在原生无果闪机会更好时借用。
          const pair=opts?.temporaryParents,paired=pair?.enabled===true&&[pair.home,pair.borrow].includes(current);
          if(paired&&actual?.selectedNow===true&&actual.deterministic===true&&b.actualParentKnown===true&&b.actualParentUid===current&&fruitWindow&&b.boostQueued===0){
            const other=current===pair.home?pair.borrow:pair.home,m=available.find(x=>x.uid===other),o=opFor(other),goal=wanted.find(t=>t.parents.includes(other)),progress=goal&&b.progress.find(x=>x.id===goal.id),room=goal&&T.capacityForGoal(goal,b)?.actualAvailable;
            const fit=m&&o?.deterministic===true&&o.conditional===true&&o.eggId===goal?.id&&o.capacity?.known===true&&int(room)&&room>0&&progress&&!progress.unknown&&!progress.mismatch&&int(progress.remaining)&&progress.remaining>0&&int(o.eventShinyCount)&&o.eventShinyCount<=Math.min(room,progress.remaining)&&o.eventTwin===actual.eventTwin;
            if(fit&&(current===pair.home?o.eventShinyCount>actual.eventShinyCount:actual.eventShinyCount<=o.eventShinyCount&&(o.eventShinyCount>0||goal.allowNormal===true)))return canReturn?action('remove',current,{...proof,reason:'switch',replacement:other}):wait('电脑满了，等待亲代取回');
          }
          // 当前仅一名授权产蛋亲代时才切换到本次已核实的其他自然闪亲代；每次重新读取蛋序。
          if(!autoMode&&!paired&&current&&natural&&actual?.selectedNow===true&&actual.eventShinyCount===0)return canReturn?action('remove',current,{...proof,reason:'switch',replacement:natural.uid}):wait('电脑满了，等待亲代取回');
          if(!autoMode&&!paired&&current&&actual?.selectedNow===true&&actual.deterministic===true&&b.actualParentKnown===true&&b.actualParentUid===current&&fruitWindow&&b.boostQueued===0){
            const ix=u=>wanted.findIndex(t=>t.parents.includes(u)),currentIndex=ix(current),naturalIndex=natural?ix(natural.uid):-1;
            // 只调整已授权的两个定向亲代；机会相同按手动/愿望整理后的目标顺序，不能牺牲已有双闪。
            const preferred=natural&&naturalIndex>=0&&currentIndex>naturalIndex&&actual.eventShinyCount>0&&
              opFor(natural.uid).eventShinyCount>=actual.eventShinyCount&&opFor(natural.uid).eventTwin===actual.eventTwin;
            // 仅在原亲代即便用果也无法闪、目标已批准用果且实际库存足够时，换给可闪的已配置目标。
            const fruitTarget=!natural&&boost&&currentIndex>=0&&actual.eventShinyCount===0&&actual.withBerry===false;
            const next=preferred?natural:fruitTarget?boost:null;
            if(next)return canReturn?action('remove',current,{...proof,reason:'switch',replacement:next.uid}):wait('电脑满了，等待亲代取回');
          }
        }
        if(layer.length){if(F.active(cfg.feed)){const fruit=F.planModern(cfg,s,now);if(fruit.kind==='feed')return fruit;}return wait(b?.actualParentKnown&&parentsList.some(p=>p.uid===b.actualParentUid)?'辅助百变怪与亲代已就位，等待原生产蛋':'当前原生亲代并非授权目标，保留现有训练位');}
        if(s.residents.length>=s.cap)return wait('训练位已满，暂无可用亲代位');
        if(natural||boost||bridge||ordinary)return parentAction(natural||boost||bridge||ordinary);
        const bound=new Set([...wanted.flatMap(t=>t.parents),...(opts?.spiky?[opts.spiky.uid]:[])]),p=available.find(m=>!bound.has(m.uid)&&opFor(m.uid)?.capacity?.known&&opFor(m.uid).capacity.remaining>0);
        return p?parentAction(p):wait('定向闪光或亲代家族余量待核实，暂不更换');
      }
      const fit=m=>m&&!m.ditto&&m.canAdd===true&&m.groupKnown===true&&[...s.residents,...groups].every(x=>x.groupKnown===true&&(m.singleGroup===null||m.singleGroup!==x.singleGroup));
      const waiting=queue.find(q=>!q.retireOnly&&!current.has(q.uid)&&fit(candidates.get(q.uid))&&candidates.get(q.uid).level<q.target);
      if(waiting&&s.residents.length<s.cap)return action('add',waiting.uid,{...trainingProof,reason:'fill'});
      return wait('训练位按授权名单运行；辅助位保持不变');
    }
    const retiring=s.residents.find(m=>!m.ditto&&cfg.queue.some(q=>q.uid===m.uid&&q.retireOnly)&&!(cfg.parents||[]).some(p=>p.uid===m.uid));
    if(retiring){if(s.switchSafe===false||!actionIdle(s,null))return wait('等待培养结算后取回已移除成员');if(!int(s.pcFree)||s.pcFree===0||s.pcSpaceKnown!==true)return wait('电脑满了，等待空位取回');return action('remove',retiring.uid,{mode:cfg.mode==='breed'?'breed':'train',reason:'retire'});}
    const clear=idleClear(cfg,s);
    if(clear){
      if(!actionIdle(s,null)||s.switchSafe!==true)return wait('蛋位已满，无训练成员，等待安全取回');
      if(!int(s.pcFree)||s.pcFree===0||s.pcSpaceKnown!==true)return wait('电脑满了，等待空位取回');
      return action('remove',clear.uid,{mode:'train',reason:'idle-clear'});
    }
    const selection=roster(cfg,s),{mode,preference,target,authorized,active}=selection;
    // Unknown isn't a prediction that a normal egg is next. Without independent
    // training work, leave already seated individuals alone rather than cycling Ditto.
    if(selection.decision?.kind==='unknown'&&!target.length)return wait(selection.decision.reason||'下一颗蛋待核实，暂停定向繁育和用果');
    if((preference==='auto'||preference==='breed')&&(cfg.parents||[]).length&&!selection.incubKnown)return wait('孵化槽状态待核实');
    if(mode==='train'&&['train','auto'].includes(preference)&&!s.residents.some(m=>m.ditto)){
      const done=s.residents.find(m=>active.has(m.uid)&&m.level>=active.get(m.uid));
      if(done){
        if(s.switchSafe===false)return wait('等待原生培养结算后取回达标成员');
        if(!int(s.pcFree)||s.pcFree===0||s.pcSpaceKnown!==true)return wait('等待电脑有可用空位后取回');
        return action('remove',done.uid,{mode,reason:'done'});}
    }
    const blocker=completedBlocker(cfg,s,selection);
    if(blocker){if(s.switchSafe!==true||!actionIdle(s,null))return wait('名单外满级成员占位，等待培养结算后取回');if(!int(s.pcFree)||s.pcFree===0||s.pcSpaceKnown!==true)return wait('名单外满级成员占位，等待电脑空位');
      return action('remove',blocker.uid,{mode:'train',reason:'completed-blocker'});}
    const here=new Set(s.residents.map(m=>m.uid)),want=new Set(target.map(m=>m.uid));
    const missing=target.filter(m=>!here.has(m.uid));
    // Native egg production can tick between each operation: establish the exact
    // ordinary breeding roster before Ditto enters. If a mixed roster already has
    // our Ditto, temporarily isolate that exact authorized individual first.
    const dittoHere=s.residents.find(m=>m.ditto&&selection.parentIds.has(m.uid)&&!cfg.parents?.some(p=>p.uid===m.uid&&p.retireOnly));
    const plannedDitto=target.find(m=>m.ditto),mixed=s.residents.some(m=>!m.ditto&&!want.has(m.uid)&&m.breedingEligible!==false);
    const idleMixed=selection.incubKnown&&!selection.breedingPossible&&s.eggs.length<s.eggCap&&s.residents.some(m=>!m.ditto&&m.breedingEligible===true);
    const isolation=dittoHere&&(idleMixed||target.length>0&&(mode==='train'||mode==='breed'&&want.has(dittoHere.uid)&&(mixed||missing.some(m=>!m.ditto))));
    if(isolation){
      if(!actionIdle(s,null)||s.switchSafe===false)return wait('等待安全时机暂退百变怪，避免混养产蛋');
      if(!int(s.pcFree)||s.pcFree===0||s.pcSpaceKnown!==true)return wait('等待电脑有可用空位后暂退百变怪，避免混养产蛋');
      return action('remove',dittoHere.uid,{mode:preference==='breed'?'breed':mode,reason:'isolate'});
    }
    const retiredDitto=mode==='breed'&&plannedDitto?.canAdd===true&&missing.some(m=>m.uid===plannedDitto.uid)?s.residents.find(m=>m.ditto&&cfg.parents?.some(p=>p.uid===m.uid&&p.retireOnly)):null;
    if(retiredDitto){
      if(s.switchSafe===false)return wait('等待原生培养结算后替换旧百变怪');
      if(!int(s.pcFree)||s.pcFree===0||s.pcSpaceKnown!==true)return wait('等待电脑有可用空位后替换百变怪');
      return action('remove',retiredDitto.uid,{mode,reason:'switch',replacement:plannedDitto.uid});
    }
    // Before admitting Ditto, remove all authorized non-target egg layers; an
    // unlisted layer stays in place and must block the breeding operation.
    if(mode==='breed'&&plannedDitto&&!here.has(plannedDitto.uid)&&!missing.some(m=>!m.ditto)){
      const extra=s.residents.find(m=>!m.ditto&&!want.has(m.uid)&&m.breedingEligible!==false);
      if(extra){
        if(!authorized.has(extra.uid))return wait('名单外可产蛋成员占位，暂停繁育，避免混养产蛋');
        if(s.switchSafe===false)return wait('等待原生培养结算后清理非目标成员');
        if(!int(s.pcFree)||s.pcFree===0||s.pcSpaceKnown!==true)return wait('等待电脑有可用空位后清理非目标成员');
        return action('remove',extra.uid,{mode,reason:'switch',replacement:plannedDitto.uid});
      }
    }
    // 不移除任何未知或名单外居民。满员时只能先取回经授权且不属于当前目标队伍的成员，再确认空位入驻。
    const incoming=mode==='breed'?missing.find(m=>!m.ditto&&m.canAdd===true)||(!missing.some(m=>!m.ditto)?missing.find(m=>m.ditto&&m.canAdd===true):null):missing.find(m=>m.canAdd===true);
    const unwanted=s.residents.filter(m=>authorized.has(m.uid)&&!want.has(m.uid)&&(!cfg.parents?.some(p=>p.uid===m.uid&&p.retireOnly)||mode==='breed'&&(incoming?.ditto||target.some(t=>t.ditto&&here.has(t.uid)))));
    if(s.residents.some(m=>m.ditto&&(!selection.parentIds.has(m.uid)||cfg.parents?.some(p=>p.uid===m.uid&&p.retireOnly))))return wait('名单外或待替换百变怪占位，暂停轮换，避免混养产蛋');
    if(incoming){
      const incompatible=unwanted.find(m=>mode==='train'&&m.ditto||incoming.singleGroup!==null&&incoming.singleGroup===m.singleGroup);
      const reduceToMode=mode==='train'?unwanted.find(m=>selection.parentIds.has(m.uid)&&!want.has(m.uid)):unwanted.find(m=>!selection.parentIds.has(m.uid)&&(!cfg.feed?.breeding||m.breedingEligible!==false));
      const completed=mode==='breed'?unwanted.find(m=>m.familyState==='full'&&(!cfg.feed?.breeding||m.breedingEligible!==false)):null;
      const retired=mode==='breed'&&incoming.ditto?unwanted.find(m=>m.ditto&&cfg.parents?.some(p=>p.uid===m.uid&&p.retireOnly)):null;
      const replacement=retired||incompatible||reduceToMode||completed||(s.residents.length>=s.cap?unwanted[0]:null);
      if(replacement){
        if(s.switchSafe===false)return wait('等待原生培养结算后切换名单');
        if(!int(s.pcFree)||s.pcFree===0||s.pcSpaceKnown!==true)return wait('等待电脑有可用空位后取回');
        return action('remove',replacement.uid,{mode,reason:'switch',replacement:incoming.uid});
      }
      if(s.residents.length<s.cap&&incoming.groupKnown===true&&!s.residents.some(m=>m.groupKnown!==true||incoming.singleGroup!==null&&incoming.singleGroup===m.singleGroup))
        return s.switchSafe===false?wait('等待原生培养结算后入驻名单'):action('add',incoming.uid,{mode,reason:'fill'});
      return wait('训练位已满或名单外成员占位');
    }
    if(missing.length)return wait('等待名单个体回到可用电脑');
    // 有已就位目标才能清理另一份已授权名单的成员，不无谓清空培育屋。
    if(target.length){
      // 已就位的训练目标若被明确授权的繁育成员混入，只移除不在目标名单且有在位训练目标的繁育成员。
      const extra=unwanted.find(m=>mode==='train'?selection.parentIds.has(m.uid)&&!want.has(m.uid):
        ((!cfg.feed?.breeding||m.breedingEligible!==false)&&(!selection.parentIds.has(m.uid)||m.familyState==='full'))||m.ditto&&cfg.parents?.some(p=>p.uid===m.uid&&p.retireOnly));
      if(extra){
        if(s.switchSafe===false)return wait('等待原生培养结算后切换名单');
          if(!int(s.pcFree)||s.pcFree===0||s.pcSpaceKnown!==true)return wait('等待电脑有可用空位后取回');
        return action('remove',extra.uid,{mode,reason:'switch',replacement:target[0].uid});
      }
    }
    if(cfg.collectEggs===true&&s.eggs.some(e=>e.ready&&!['skip','collect','resolve'].includes(e.disposition)))return wait('就绪蛋实际结果暂不可核实，不收此蛋；继续监测');
    if(deferEgg&&!missing.length&&!target.length)return wait(s.eggActionReason||'等待可安全收蛋，继续监测训练');
    if(preference==='breed'&&!selection.breedingPossible){
      if(selection.incubKnown&&s.eggs.length===s.eggCap)return wait(cfg.collectEggs===true?'孵化槽已满，等待可收取的蛋位':'孵化槽已满，等待手动收蛋');
      if(selection.decision?.kind==='unknown')return wait(selection.decision.reason||'下一颗蛋待核实，暂停定向繁育和用果');
      if(!selection.hasDitto)return wait('未找到可用百变怪，暂停后重新开始托管或手动指定百变怪');
      if(!selection.hasBreeder)return wait(selection.fullParents?'授权亲代的闪光家族已满或暂不可用，等待其他亲代':'繁育授权名单暂无符合条件的亲代');
      return wait(selection.fixed.length?'名单外成员占位，保留其培养，等待可用位置':'等待合规亲代与独立空位');
    }
    if(mode==='breed'&&mixed)return wait('名单外可产蛋成员占位，暂停繁育，避免混养产蛋');
    if(mode==='breed'&&selection.breedingPossible&&F.active(cfg.feed)){
      const proposal=F.plan(cfg,s,now,target,selection.decision);
      return proposal.kind==='feed'?{...proposal,...decisionProof}:proposal;
    }
    if(cfg.feed?.breeding&&preference==='auto'&&mode==='train'&&cfg.collectEggs!==true&&selection.incubKnown&&s.eggs.length===s.eggCap)
      return wait(target.length?'蛋位已满，继续训练；就绪后请手动收蛋':'蛋位已满，暂无待训练成员；就绪后请手动收蛋');
    if(mode==='train'&&!target.length){
      if(preference==='auto'&&(cfg.parents||[]).length&&!selection.hasDitto)return wait('待训练成员暂无，未找到可用百变怪，暂停后重新开始托管或手动指定百变怪');
      if(preference==='auto'&&selection.fullParents&&!selection.hasBreeder)return wait('授权亲代的闪光家族已满或暂不可用，等待其他亲代');
      if((cfg.queue||[]).length)return wait('暂无符合授权的待训练成员');
      if(cfg.collectEggs===true){
        if(s.eggs.some(e=>e.ready&&e.disposition==='skip'))return wait('当前就绪蛋为明确跳过的重复异色蛋，等待其他蛋');
        return wait('暂无可收取的就绪蛋');
      }
    }
    return wait(mode==='breed'?'繁育名单已就位，等待原生产蛋':'训练名单已就位，等待等级变化或替补');
  }
  // 智能用果与蛋序协同均已开启时，优先尝试同一颗无果可闪的辅助方案。其余收蛋、训练及催产仍保持原优先级。
  function preferFreeEgg(cfg,s,primary){
    const b=s?.breeding,a=cfg?.feed?.supportAuto;
    return primary?.kind==='feed'&&primary.berry===F.BELUE&&a?.enabled===true&&a.eggAware===true&&
      cfg.feed.shinyPolicy==='smart'&&s.switchSafe===true&&s.eggWindowMs>60000&&b?.modernForecast===true&&
      b.actualParentKnown===true&&int(b.eggIndex)&&b.eggIndex===primary.eggIndex&&b.boostQueued===0;
  }

  function nursePlan(cfg,s,primary,now){
    const n=cfg.feed?.nurse,p=s?.nurse,l=n?.loan;
    if(!n||!n.enabled&&!l||!p?.opened||!cfg.collectEggs&&!l||['resolve','stop'].includes(primary.kind)||guard(cfg,s,now)||!s.guestReady||!s.switchSafe||!Array.isArray(s.layerUids)||!s.layerUids.length||!Array.isArray(p.variants)||!Array.isArray(p.nurses)||!Array.isArray(p.available)||!int(p.laid))return null;
    const v=p.variants.find(x=>x.shiny===n.shiny),guests=s.residents.map(m=>m.uid),seated=p.nurses.some(x=>x.uid===n.uid&&x.shiny===n.shiny),opts=cfg.feed?.breeding;
    if(!v||typeof v.found!=='boolean'||!int(v.n)||v.need!==25||!eggRows(s.eggs))return null;
    const directed=opts?.spiky?.enabled===true||opts?.targets?.length>0||!!opts?.temporaryParents||!!cfg.feed?.supportAuto?.temporary;
    const defer=reason=>wait(reason),save=(policy)=>({...wait('先保存护士精确原槽及归还证据'),nurseChange:policy});
    const action=(kind,u,reason,replacement=null)=>({kind,uid:u,reason,mode:'train',...(kind==='parentSwap'?{role:'parent',replacement}:{}),scope:s.scope,observedAt:s.observedAt,residentUids:guests,supportUids:[...s.supportUids],hatched:s.hatched,eggUids:s.eggs.map(e=>e.uid),twinUid:null,eggIndex:p.laid});
    const available=u=>s.candidates.find(m=>m.uid===u&&m.canAdd===true&&m.eligible===true&&m.groupKnown===true);
    if(l){
      const borrowed=l.home===null?[...l.guests,n.uid]:l.guests.map(u=>u===l.home?n.uid:u),original=JSON.stringify(guests)===JSON.stringify(l.guests),present=JSON.stringify(guests)===JSON.stringify(borrowed)&&seated;
      if(original&&l.phase==='borrowed'||original&&(!n.enabled||!cfg.collectEggs||v.found||directed||p.laid!==l.k||JSON.stringify(s.layerUids)!==JSON.stringify(l.layers)))return save({...n,loan:undefined});
      if(present&&l.phase==='planned')return save({...n,loan:{...l,phase:'borrowed'}});
      if(!original&&!present)return defer('护士原槽变化，停止新增操作，保留原始归还记录');
      if(present){
        if(!n.enabled||v.found||directed||!cfg.collectEggs){
          if(s.eggWindowMs<=60000||!int(s.eggWindowMs)||JSON.stringify(s.layerUids.filter(u=>u!==n.uid))!==JSON.stringify(l.layers))return defer('等待当前蛋安全窗口后归还护士');
          return l.home===null?s.pcSpaceKnown===true&&s.pcFree>0?action('remove',n.uid,'nurse-return'):defer('等待电脑空位归还护士'):available(l.home)?action('parentSwap',l.home,'nurse-return',n.uid):defer('护士原训练成员不可用，保留归还记录');
        }
        // 第25次孵化会立即解除原生护士禁产，预留归还窗口，避免其意外加入下一颗的亲代池。
        if(v.n===24&&primary.kind==='collect'&&(!int(s.eggWindowMs)||s.eggWindowMs<=60000))return defer('第25次孵化后护士可能重新成为亲代，等待至少60秒安全归还窗口；满槽时请核对当前蛋');
        // 保留原槽；原已授权喂果/孵化照常，护士不会新增消耗或产蛋次数。
        return ['feed','wait','collect'].includes(primary.kind)?primary:defer('护士累计 '+v.n+'/25，等待已授权孵化；锁定原槽以归还');
      }
      if(s.eggWindowMs<=60000||!int(s.eggWindowMs)||p.laid!==l.k||!available(n.uid)||!p.available.some(x=>x.uid===n.uid&&x.shiny===n.shiny&&x.waiting)||directed)return defer('等待当前蛋/护士资格核实');
      return l.home===null?action('add',n.uid,'nurse-in'):action('parentSwap',n.uid,'nurse-in',l.home);
    }
    if(n.enabled&&!v.found&&seated&&(['remove','parentSwap'].includes(primary.kind)&&(primary.uid===n.uid||primary.replacement===n.uid)||s.supportAuto?.kind==='action'&&(s.supportAuto.replaceUid===n.uid||s.supportAuto.action==='remove'&&s.supportAuto.candidateUid===n.uid)))return defer('原驻护士累计 '+v.n+'/25，保留当前成员');
    if(!n.enabled||v.found||seated||p.nurses.some(x=>x.shiny===n.shiny)||directed||!int(s.eggWindowMs)||s.eggWindowMs<=60000||!available(n.uid)||!p.available.some(x=>x.uid===n.uid&&x.shiny===n.shiny&&x.waiting)||cfg.parents.some(x=>x.uid===n.uid)||cfg.queue.some(x=>x.uid===n.uid))return null;
    const old=guests.length<s.cap?null:s.residents.slice().reverse().find(m=>!s.layerUids.includes(m.uid)&&!cfg.parents.some(x=>x.uid===m.uid)&&cfg.queue.some(q=>q.uid===m.uid&&!q.retireOnly))?.uid;
    if(old===undefined)return null;
    return save({...n,loan:{home:old,index:old===null?guests.length:guests.indexOf(old),guests,layers:[...s.layerUids],k:p.laid,phase:'planned'}});
  }
  function plan(cfg,s,now=Date.now()){
    const primary=primaryPlan(cfg,s,now),a=s?.supportAuto,policy=cfg?.feed?.supportAuto;const nurse=nursePlan(cfg,s,primary,now);if(nurse)return nurse;if(primary.parentPair)return primary;
    const canSaveBerry=preferFreeEgg(cfg,s,primary),event=a?.benefit?.event,proof=primary.feedProof?.event;
    const free=canSaveBerry&&!!proof&&a?.mode==='breed'&&event?.before?.k===primary.eggIndex&&event?.after?.k===primary.eggIndex&&
      event.before.eggId===proof?.id&&event.after.eggId===proof?.id&&event.before.twin===proof?.twin&&event.after.twin===proof?.twin&&
      proof.parent===s.breeding.actualParentUid&&event.before.count===0&&int(event.after.count)&&event.after.count>0&&event.after.count<=1+Number(proof.twin);
    if(policy?.autoPair===true&&['pair-proposal','pair-status'].includes(a?.kind)&&(primary.kind==='wait'||free||primary.kind==='add'&&primary.role==='parent'))return wait(a.reason||'先核实临时辅助原位授权');
    const exactHold=policy?.temporary?.enabled===true&&a?.kind==='hold'&&a.eggIndex===s?.breeding?.eggIndex&&a.benefit?.event?.before?.count===0&&a.benefit?.event?.after?.count>0&&s.switchSafe===true&&s.guestReady===true&&s.collectOnly===true&&(a.parentSeated===false||s.eggWindowMs>60000);
    if(exactHold&&a.parentSeated===true&&s.layerUids?.length===1&&s.layerUids[0]===a.parentUid&&(primary.kind==='wait'||free)&&s.pcSpaceKnown===true&&s.pcFree>0)return {kind:'remove',uid:a.parentUid,scope:s.scope,observedAt:s.observedAt,residentUids:s.residents.map(m=>m.uid),supportUids:[...s.supportUids],hatched:s.hatched,eggUids:s.eggs.map(e=>e.uid),twinUid:null,mode:'breed',reason:'support-hold',eggIndex:a.eggIndex,breedingProgress:s.breeding.progress};
    if(exactHold&&a.parentSeated===false&&primary.kind==='add'&&primary.uid===a.parentUid)return wait(a.reason);
    const beforeParent=policy?.temporary?.enabled===true&&a?.awaitParentUid&&primary.kind==='add'&&primary.role==='parent'&&primary.uid===a.awaitParentUid&&s.layerUids?.length===0;
    if(primary.kind!=='wait'&&!free&&!beforeParent||policy?.enabled!==true||s?.collectOnly!==true||s.guestReady!==true||s.switchSafe!==true||a?.ok!==true||a.kind!=='action'||!['train','breed'].includes(a.mode)||!uid(a.candidateUid)||!int(s.hatched)||!eggRows(s.eggs))return primary;
    if(a.action==='remove'&&policy.autoPair===true&&policy.temporary?.home===null&&policy.temporary.phase==='borrowed'&&a.candidateUid===policy.temporary.borrow&&s.pcSpaceKnown===true&&s.pcFree>0&&JSON.stringify(s.supportUids)===JSON.stringify([...policy.temporary.baselineSupports,a.candidateUid])&&JSON.stringify(a.after?.supports)===JSON.stringify(policy.temporary.baselineSupports)&&JSON.stringify(a.before?.guests)===JSON.stringify(s.residents.map(m=>m.uid))&&JSON.stringify(a.after?.guests)===JSON.stringify(a.before?.guests))return {kind:'supportLoanReturn',uid:a.candidateUid,scope:s.scope,observedAt:s.observedAt,residentUids:s.residents.map(r=>r.uid),supportUids:[...s.supportUids],hatched:s.hatched,eggUids:s.eggs.map(e=>e.uid),twinUid:null,mode:a.mode,reason:'auto-support-return',role:'support',replacement:null,...(s.breeding?.progress?{breedingProgress:s.breeding.progress,eggIndex:s.breeding.eggIndex}:{})};
    const supports=s.supportUids,guests=s.residents.map(r=>r.uid),old=a.replaceUid??null;
    if(!array(supports,2)||!supports.every(uid)||!unique(supports)||supports.includes(a.candidateUid)||guests.includes(a.candidateUid)||
      !Array.isArray(policy.locked)||policy.locked.includes(a.candidateUid)||old!==null&&(!uid(old)||!supports.includes(old)||policy.locked.includes(old))||
      old===null&&(!int(s.supportSlots)||supports.length>=s.supportSlots)||
      JSON.stringify(a.before?.guests)!==JSON.stringify(guests)||JSON.stringify(a.before?.supports)!==JSON.stringify(supports)||
      JSON.stringify(a.after?.guests)!==JSON.stringify(guests)||JSON.stringify(a.after?.supports)!==JSON.stringify(old===null?[...supports,a.candidateUid]:supports.map(u=>u===old?a.candidateUid:u)))return primary;
    return {kind:'supportAuto',uid:a.candidateUid,scope:s.scope,observedAt:s.observedAt,residentUids:guests,supportUids:[...supports],hatched:s.hatched,eggUids:s.eggs.map(e=>e.uid),twinUid:null,mode:a.mode,reason:'auto-support',role:'support',replacement:old,...(a.mode==='breed'&&cfg.feed?.breeding?.targets?.length&&s.breeding?.progress?{breedingProgress:s.breeding.progress,eggIndex:s.breeding.eggIndex}:{})};
  }
  function verify(intent,before,after,now=Date.now()) {
    if(!intent||!uid(intent.uid)||before?.scope!==intent.scope||after?.scope!==intent.scope||before.observedAt!==intent.observedAt||
      !int(now)||!int(after.observedAt)||after.observedAt<=intent.observedAt||now-after.observedAt>1500||after.observedAt>now||
      !rowsOk(before.residents,4)||!rowsOk(after.residents,4)||!rowsOk(after.candidates,128)||!array(intent.residentUids,4)||
      !same(before.residents.map(x=>x.uid),intent.residentUids)||after.snapshotComplete!==true||after.sourceReady!==true||after.activeTab!==true||after.online!==true)return stop('无法复核操作结果');
    const next=after.residents.map(x=>x.uid),old=intent.residentUids;
    if(['nurse-in','nurse-return'].includes(intent.reason)){
      const expected=intent.kind==='parentSwap'?old.map(u=>u===intent.replacement?intent.uid:u):intent.kind==='add'?[...old,intent.uid]:old.filter(u=>u!==intent.uid);
      return JSON.stringify(next)===JSON.stringify(expected)&&JSON.stringify(before.supportUids)===JSON.stringify(after.supportUids)&&after.nurse?.laid===intent.eggIndex&&after.hatched===intent.hatched&&eggRows(after.eggs)&&JSON.stringify(after.eggs.map(e=>e.uid))===JSON.stringify(intent.eggUids)&&(intent.kind==='remove'?after.candidates.some(m=>m.uid===intent.uid):!after.candidates.some(m=>m.uid===intent.uid))&&(intent.kind!=='parentSwap'||after.candidates.some(m=>m.uid===intent.replacement))?{kind:'verified'}:stop('护士原槽回执待核实');
    }
    if(intent.kind==='feed')return F.verify(intent,before,after,now);
    if(intent.kind==='supportLoanReturn'){
      const pc=[...(after.supportAuto?.stockUids||[]),...after.candidates.map(m=>m.uid)];
      return array(intent.supportUids,2)&&eggRows(after.eggs)&&intent.supportUids.includes(intent.uid)&&JSON.stringify(before.supportUids)===JSON.stringify(intent.supportUids)&&JSON.stringify(after.supportUids)===JSON.stringify(intent.supportUids.filter(u=>u!==intent.uid))&&same(next,old)&&pc.includes(intent.uid)&&after.hatched===intent.hatched&&JSON.stringify(after.eggs.map(e=>e.uid))===JSON.stringify(intent.eggUids)?{kind:'verified'}:stop('临时辅助空位恢复结果待核实');
    }
    if(intent.kind==='parentSwap'){
      const out=intent.replacement,expected=old.map(u=>u===out?intent.uid:u);
      return eggRows(after.eggs)&&uid(out)&&old.includes(out)&&!old.includes(intent.uid)&&JSON.stringify(next)===JSON.stringify(expected)&&JSON.stringify(before.supportUids)===JSON.stringify(after.supportUids)&&after.candidates.some(m=>m.uid===out)&&!after.candidates.some(m=>m.uid===intent.uid)&&after.breeding?.eggIndex===intent.eggIndex&&after.hatched===intent.hatched&&JSON.stringify(after.eggs.map(e=>e.uid))===JSON.stringify(intent.eggUids)?{kind:'verified'}:stop('临时亲代原位回执待核实');
    }
    if(intent.kind==='supportAuto'){
      if(!array(intent.supportUids,2)||!intent.supportUids.every(uid)||!unique(intent.supportUids)||intent.supportUids.includes(intent.uid)||intent.replacement!=null&&!intent.supportUids.includes(intent.replacement))return stop('辅助自动安排证明缺失');
      const out=intent.replacement??null,expected=out===null?[...intent.supportUids,intent.uid]:intent.supportUids.map(u=>u===out?intent.uid:u);
      const pc=[...(after.supportAuto?.stockUids||[]),...after.candidates.map(m=>m.uid)];
      return before.guestReady===true&&after.guestReady===true&&JSON.stringify(before.supportUids)===JSON.stringify(intent.supportUids)&&JSON.stringify(after.supportUids)===JSON.stringify(expected)&&same(next,old)&&!pc.includes(intent.uid)&&(out===null||pc.includes(out))&&after.hatched===intent.hatched&&eggRows(after.eggs)&&JSON.stringify(after.eggs.map(r=>r.uid))===JSON.stringify(intent.eggUids)?{kind:'verified'}:stop('辅助自动换位结果待核实');
    }
    if(['add','remove'].includes(intent.kind)&&intent.role==='support'){if(!array(intent.supportUids,2)||!intent.supportUids.every(uid)||!unique(intent.supportUids))return stop('辅助位证明缺失');const adding=intent.kind==='add',expected=intent.layerOnly?intent.supportUids:adding?[...intent.supportUids,intent.uid]:intent.supportUids.filter(u=>u!==intent.uid);return (!intent.layerOnly||adding&&!before.layerDitto&&after.layerDitto===intent.uid)&&before.guestReady===true&&after.guestReady===true&&JSON.stringify(before.supportUids)===JSON.stringify(intent.supportUids)&&JSON.stringify(after.supportUids)===JSON.stringify(expected)&&same(next,old)&&(adding?!after.candidates.some(x=>x.uid===intent.uid):after.candidates.some(x=>x.uid===intent.uid))?{kind:'verified'}:stop('辅助位结果待核实');}
    if(['add','remove'].includes(intent.kind)&&'supportUids' in intent&&(!before.guestReady||!after.guestReady||JSON.stringify(before.supportUids)!==JSON.stringify(intent.supportUids)||JSON.stringify(after.supportUids)!==JSON.stringify(intent.supportUids)))return stop('辅助位结果变化，停止托管');
    if(intent.kind==='add'&&!old.includes(intent.uid)&&same(next,[...old,intent.uid])&&!after.candidates.some(x=>x.uid===intent.uid))return {kind:'verified'};
    if(intent.kind==='remove'&&old.includes(intent.uid)&&same(next,old.filter(u=>u!==intent.uid))&&after.candidates.some(x=>x.uid===intent.uid))return {kind:'verified'};
    if(intent.kind==='resolve'&&same(next,old)&&int(intent.hatched)&&after.hatched===intent.hatched&&eggRows(after.eggs)&&array(intent.eggUids,4)&&unique(intent.eggUids)&&intent.eggUids.includes(intent.uid)&&intent.eggUids.every(u=>after.eggs.some(e=>e.uid===u))){
      const egg=after.eggs.find(e=>e.uid===intent.uid&&e.ready);
      if(egg?.resolution==='confirmed'||['collect','skip'].includes(egg?.disposition))return {kind:'verified'};
      // Native openEgg explicitly replied wait and proved no local mutation or item/egg consumption; unlike an ambiguous hatch, this can safely retry.
      if(egg?.resolution==='unperformed'&&int(egg.resolutionAt)&&egg.resolutionAt>=intent.observedAt&&egg.resolutionAt<=after.observedAt)return {kind:'not-performed'};
    }
    if(intent.kind==='collect'&&(!('supportUids' in intent)||before.collectOnly===true&&after.collectOnly===true&&JSON.stringify(before.supportUids)===JSON.stringify(intent.supportUids)&&JSON.stringify(after.supportUids)===JSON.stringify(intent.supportUids)&&(intent.twinUid===null||after.eggs?.[intent.eggUids.indexOf(intent.uid)]?.uid===intent.twinUid))&&same(next,old)&&int(intent.hatched)&&array(intent.eggUids,4)&&unique(intent.eggUids)&&intent.eggUids.includes(intent.uid)&&after.hatched===intent.hatched+1&&eggRows(after.eggs)&&!after.eggs.some(e=>e.uid===intent.uid)&&intent.eggUids.filter(u=>u!==intent.uid).every(u=>after.eggs.some(e=>e.uid===u)))return {kind:'verified'};
    return stop('结果未确认；停止，不自动重试');
  }
  function reduce(state={phase:'off'},event){
    if(!event||event.type==='disable')return {phase:'off'};
    if(event.type==='enable')return event.explicit===true&&uid(event.scope)?{phase:'armed',scope:event.scope}:{phase:'off'};
    if(state.phase==='off'||state.phase==='stopped'||state.phase==='paused')return state;
    if(event.scope!==state.scope)return {phase:'stopped',reason:'账号变化'};
    if(event.type==='plan'&&state.phase==='armed'){
      const result=plan(event.config,event.snapshot,event.now);
      return result.kind==='stop'?{phase:'stopped',reason:result.reason}:{phase:'armed',scope:state.scope,intent:result};
    }
    if(event.type==='begin'&&state.phase==='armed'&&state.intent&&event.confirmed===true&&['add','remove','resolve','collect','feed','supportAuto'].includes(state.intent.kind)&&
      event.uid===state.intent.uid&&event.kind===state.intent.kind&&event.observedAt===state.intent.observedAt){
      const fresh=plan(event.config,event.snapshot,event.now);
      if(fresh.kind!==event.kind||fresh.uid!==event.uid||fresh.observedAt!==event.observedAt||fresh.kind==='feed'&&!F.sameAction(fresh,state.intent))return {phase:'stopped',reason:'动作前条件变化'};
      return {phase:'verifying',scope:state.scope,intent:fresh,before:event.snapshot};
    }
    if(event.type==='verify'&&state.phase==='verifying'){
      const result=verify(state.intent,state.before,event.snapshot,event.now);
      return result.kind==='verified'||result.kind==='not-performed'?{phase:result.pause?'paused':'armed',scope:state.scope}:{phase:'stopped',reason:result.reason};
    }
    return {phase:'stopped',reason:'无法确认操作顺序'};
  }
  const api={independentTower,hatchReceipt,hatchTowerRosterIntact,guard,eggKind,actionIdle,passiveReason,roster,idleClear,completedBlocker,primaryPlan,preferFreeEgg,plan,verify,reduce};root.PCG_NURSERY_CYCLE=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
