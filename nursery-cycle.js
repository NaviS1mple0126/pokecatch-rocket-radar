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
  function independentTower({adv,save}){
    const kind=adv.tower?.kind??'tower',node=adv.nodes?.[adv.node],battle=adv.battle;
    if(!adv.tower||!['candy','tower'].includes(kind)||node?.type!=='trainer')return false;
    const candy=kind==='candy',run=save[kind]?.run,prefix=candy?'c:':'t:';
    if(!level(run?.floor)||node.tower!==run.floor||candy!==(node.candy===true)||
      battle&&(battle.kind!=='trainer'||battle.tower!==run.floor)||
      !Array.isArray(run.mons)||!run.mons.length||!array(save.pension?.mons,4))return false;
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
  function eggKind(cfg,s){
    if(cfg?.collectEggs!==true||!int(s?.hatched)||!eggRows(s.eggs))return null;
    return s.eggs.find(e=>e.ready&&['collect','resolve'].includes(e.disposition))?.disposition||null;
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
    const regularPool=targetPool.filter(m=>!directedOnly.has(m.uid)&&m.familyState!=='full');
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
    if(cfg.collectEggs===true&&s.eggs.some(e=>e.ready&&e.disposition!=='skip')||idleClear(cfg,s))return '';
    if(!cfg.queue?.length){
      if(cfg.parents?.length&&['auto','breed'].includes(cfg.mode)&&!roster(cfg,s).hasDitto)return '未找到可用百变怪，暂停后重新开始托管或手动指定百变怪'+(cfg.collectEggs===true?'；现有就绪蛋仍会照常收取':'');
      if(!cfg.parents?.length&&cfg.collectEggs===true)return s.eggs.some(e=>e.ready)?'当前就绪蛋为明确跳过的重复异色蛋，等待其他蛋':'暂无可收取的就绪蛋';
    }
    return '';
  }
  function plan(cfg,s,now=Date.now()) {
    const readyKind=eggKind(cfg,s),deferEgg=!!readyKind&&!actionIdle(s,readyKind)&&actionIdle(s,null);
    const bad=guard(cfg,s,now,deferEgg?null:readyKind);if(bad)return stop(bad);
    // Only extend new roster/feed intents; ordinary egg collection remains an
    // independent authorization even if the projection or target ledger is unknown.
    const b=s.breeding,opts=cfg.feed?.breeding;
    const decisionProof=opts&&cfg.mode!=='train'&&(opts.trainingParents===true||opts.targets?.length||cfg.feed?.shinyPolicy==='smart')?{...(int(b?.eggIndex)?{eggIndex:b.eggIndex}:{}),
      ...(root.PCG_NURSERY_TARGETS?.validProgress?.(b?.progress,opts)?{breedingProgress:b.progress.map(x=>({...x}))}:{})}:{};
    const action=(kind,u,extra={})=>({kind,uid:u,scope:s.scope,observedAt:s.observedAt,residentUids:s.residents.map(x=>x.uid),hatched:s.hatched,eggUids:eggRows(s.eggs)?s.eggs.map(x=>x.uid):null,...(['add','remove'].includes(kind)?decisionProof:{}),...extra});
    if(cfg.collectEggs===true){
      if(!int(s.hatched)||!eggRows(s.eggs))return stop('蛋位记录不完整');
      const ready=s.eggs.filter(e=>e.ready),enabled=ready.filter(e=>e.disposition==='collect'||e.disposition==='resolve');
      if(enabled.length&&!deferEgg){
        const egg=enabled[0];
        return action(egg.disposition==='resolve'?'resolve':'collect',egg.uid,{eggState:egg.disposition});
      }
      // Missing read-only egg evidence is not an ambiguous native call. Leave this egg alone, while allowing independent authorized training, and wait for proof.
      // 明确跳过的蛋不占操作队列；按实际孵化槽余量切换训练名单。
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
  function verify(intent,before,after,now=Date.now()) {
    if(!intent||!uid(intent.uid)||before?.scope!==intent.scope||after?.scope!==intent.scope||before.observedAt!==intent.observedAt||
      !int(now)||!int(after.observedAt)||after.observedAt<=intent.observedAt||now-after.observedAt>1500||after.observedAt>now||
      !rowsOk(before.residents,4)||!rowsOk(after.residents,4)||!rowsOk(after.candidates,128)||!array(intent.residentUids,4)||
      !same(before.residents.map(x=>x.uid),intent.residentUids)||after.snapshotComplete!==true||after.sourceReady!==true||after.activeTab!==true||after.online!==true)return stop('无法复核操作结果');
    const next=after.residents.map(x=>x.uid),old=intent.residentUids;
    if(intent.kind==='feed')return F.verify(intent,before,after,now);
    if(intent.kind==='add'&&!old.includes(intent.uid)&&same(next,[...old,intent.uid])&&!after.candidates.some(x=>x.uid===intent.uid))return {kind:'verified'};
    if(intent.kind==='remove'&&old.includes(intent.uid)&&same(next,old.filter(u=>u!==intent.uid))&&after.candidates.some(x=>x.uid===intent.uid))return {kind:'verified'};
    if(intent.kind==='resolve'&&same(next,old)&&int(intent.hatched)&&after.hatched===intent.hatched&&eggRows(after.eggs)&&array(intent.eggUids,4)&&unique(intent.eggUids)&&intent.eggUids.includes(intent.uid)&&intent.eggUids.every(u=>after.eggs.some(e=>e.uid===u))){
      const egg=after.eggs.find(e=>e.uid===intent.uid&&e.ready);
      if(egg?.resolution==='confirmed'||['collect','skip'].includes(egg?.disposition))return {kind:'verified'};
      // Native openEgg explicitly replied wait and proved no local mutation or item/egg consumption; unlike an ambiguous hatch, this can safely retry.
      if(egg?.resolution==='unperformed'&&int(egg.resolutionAt)&&egg.resolutionAt>=intent.observedAt&&egg.resolutionAt<=after.observedAt)return {kind:'not-performed'};
    }
    if(intent.kind==='collect'&&same(next,old)&&int(intent.hatched)&&array(intent.eggUids,4)&&unique(intent.eggUids)&&intent.eggUids.includes(intent.uid)&&after.hatched===intent.hatched+1&&eggRows(after.eggs)&&!after.eggs.some(e=>e.uid===intent.uid)&&intent.eggUids.filter(u=>u!==intent.uid).every(u=>after.eggs.some(e=>e.uid===u)))return {kind:'verified'};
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
    if(event.type==='begin'&&state.phase==='armed'&&state.intent&&event.confirmed===true&&['add','remove','resolve','collect','feed'].includes(state.intent.kind)&&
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
  const api={independentTower,hatchReceipt,hatchTowerRosterIntact,guard,eggKind,actionIdle,passiveReason,roster,idleClear,completedBlocker,plan,verify,reduce};root.PCG_NURSERY_CYCLE=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
