// 定向配置、下一蛋策略与独立账号任务进度。只读游戏投影；持久化仅在扩展存储。
(function(root){
  'use strict';
  const uid=x=>typeof x==='string'&&x.length>0&&x.length<=128;
  const int=x=>Number.isSafeInteger(x)&&x>=0,id=x=>int(x)&&x>0;
  const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  const equal=(a,b)=>stable(a)===stable(b);
  function normalize(value){
    if(value==null)return undefined;
    if(typeof value.trainingParents!=='boolean'||!Array.isArray(value.targets)||value.targets.length>128)return undefined;
    const targets=[],species=new Set(),used=new Set();
    for(const t of value.targets){
      if(!id(t?.id)||!int(t.quantity)||t.quantity<1||t.quantity>999||!Array.isArray(t.parents)||!t.parents.length||t.parents.length>128||
         t.parents.some(u=>!uid(u)||used.has(u))||new Set(t.parents).size!==t.parents.length||species.has(t.id)||typeof t.allowNormal!=='boolean'||t.task!==undefined&&!uid(t.task))return undefined;
      species.add(t.id);for(const u of t.parents)used.add(u);
      targets.push({id:t.id,quantity:t.quantity,parents:t.parents.slice(),allowNormal:t.allowNormal,...(t.task!==undefined?{task:t.task}:{})});
    }
    const temp=value.temporaryParents,temporaryParents=temp&&typeof temp.enabled==='boolean'&&temp.home!==temp.borrow&&used.has(temp.home)&&used.has(temp.borrow)?{enabled:temp.enabled,home:temp.home,borrow:temp.borrow,...(temp.auto===true&&int(temp.k)&&int(temp.homeIndex)&&temp.homeIndex<4&&['planned','borrowed'].includes(temp.phase)?{auto:true,k:temp.k,homeIndex:temp.homeIndex,phase:temp.phase}:{})}:null;
    const order=value.wishAuto===true&&Array.isArray(value.wishOrder)?[...new Set(value.wishOrder.filter(x=>species.has(x)))]:[];
    return {trainingParents:value.trainingParents,targets,...(value.wishAuto===true?{wishAuto:true,wishOrder:order}:{}),...(value.autoParents===true?{autoParents:true}:{}),...(int(value.autoParentLastK)?{autoParentLastK:value.autoParentLastK}:{}),...(temporaryParents?{temporaryParents}:{}),...(value.spiky&&typeof value.spiky.enabled==='boolean'&&uid(value.spiky.uid)&&typeof value.spiky.shiny==='boolean'?{spiky:{enabled:value.spiky.enabled,uid:value.spiky.uid,shiny:value.spiky.shiny,bridge:value.spiky.bridge===true}}:{})};
  }
  function validConfig(value,parents){
    if(value===undefined)return true;
    const n=normalize(value);if(!n||!equal(n,value)||!Array.isArray(parents))return false;
    const set=new Set(parents.filter(p=>!p.retireOnly&&!p.autoDitto&&!p.manualDitto).map(p=>p.uid));
    return n.targets.every(t=>t.parents.every(u=>set.has(u)))&&(!n.spiky||set.has(n.spiky.uid));
  }
  function orderedGoals(options){
    const goals=options?.targets||[],order=options?.wishAuto===true?options.wishOrder||[]:[],rank=new Map(order.map((id,i)=>[id,i]));
    return order.length?goals.slice().sort((a,b)=>(rank.get(a.id)??Infinity)-(rank.get(b.id)??Infinity)):goals;
  }
  const freshOp=o=>o&&o.deterministic===true&&uid(o.uid)&&id(o.eggId)&&typeof o.shiny==='boolean'&&typeof o.withBerry==='boolean';
  const unknown=reason=>({kind:'unknown',reason});
  const decision=(o,t,useBerry=false)=>({kind:'parent',uid:o.uid,targetId:t?.id??null,useBerry,eggIndex:o.eggIndex??null,opportunity:o.classification});
  function choose(cfg,s,{ditto,trainingPool=[],regularPool=[],targetPool=[]}={}){
    const options=cfg.feed?.breeding,b=s?.breeding;
    if(!options)return {kind:'ordinary'};
    const goals=orderedGoals(options),training=options.trainingParents===true?trainingPool:[],all=[...targetPool,...training];
    if(!ditto||!all.length)return {kind:'ordinary'};
    if(b?.executionVerified===false)return unknown('只读蛋闪预测已核实；自动繁育规则待核实');
    if(b?.known!==true||!int(b.eggIndex)||!Array.isArray(b.opportunities))return unknown(b?.reason||'下一枚蛋结果待核实');
    const eligible=new Map(all.map(m=>[m.uid,m])),ops=b.opportunities.filter(o=>eligible.has(o.uid)&&freshOp(o));
    const byUid=new Map(ops.map(o=>[o.uid,o])),progress=new Map((Array.isArray(b.progress)?b.progress:[]).map(p=>[p.id,p]));
    // 真实蛋闪失配可能说明规则变化，保持原有全局保护；单个亲代缺失只隔离该目标。
    if(goals.some(t=>progress.get(t.id)?.mismatch===true))return unknown('定向目标预测失配，暂停繁育和用果');
    const blocked=goals.filter(t=>{const p=progress.get(t.id);return !p||p.unknown!==false||!int(p.remaining)||!int(p.obtained)||!int(p.reserved);});
    if(goals.length&&blocked.length===goals.length)return unknown('定向目标进度或预测结果待核实');
    const blockedParents=new Set(blocked.flatMap(t=>t.parents));
    const demand=goals.filter(t=>!blocked.includes(t)&&progress.get(t.id).remaining>0);
    const fallback=[...training,...regularPool].filter(m=>!blockedParents.has(m.uid));
    const availableBerry=cfg.feed?.shinyReserve!==undefined&&b.boostQueued===0&&int(b.berryStock??s.feed?.belue?.stock)&&(b.berryStock??s.feed?.belue?.stock)>cfg.feed.shinyReserve;
    const matching=(t,pred)=>t.parents.map(u=>byUid.get(u)).filter(o=>o&&o.eggId===t.id&&o.capacity?.known===true&&o.capacity.remaining>0&&pred(o))
      .sort((a,b)=>Number(b.seated)-Number(a.seated));
    const ordinaryOnly=t=>t.parents.some(u=>eligible.has(u))&&t.parents.filter(u=>eligible.has(u)).every(u=>eligible.get(u).shiny===false);
    const wishes=new Set(options.wishAuto===true?options.wishOrder||[]:[]),matched=demand.filter(t=>wishes.has(t.id)),rest=demand.filter(t=>!wishes.has(t.id));
    for(const t of [...matched,...rest.filter(ordinaryOnly),...rest.filter(t=>!ordinaryOnly(t))]){
      const o=matching(t,o=>o.shiny)[0];if(o)return decision({...o,eggIndex:b.eggIndex},t,false);
    }
    if(availableBerry)for(const t of demand){const o=matching(t,o=>!o.shiny&&o.withBerry)[0];if(o)return decision({...o,eggIndex:b.eggIndex},t,true);}
    for(const m of [...regularPool,...training].filter(m=>!blockedParents.has(m.uid))){const o=byUid.get(m.uid);if(o?.shiny&&o.capacity?.known===true&&o.capacity.remaining>0)return decision({...o,eggIndex:b.eggIndex},null,false);}
    const plain=fallback.find(m=>byUid.get(m.uid)?.shiny===false&&byUid.get(m.uid)?.capacity?.known===true);
    if(plain){const o=byUid.get(plain.uid);return decision({...o,eggIndex:b.eggIndex},null,false);}
    // 自动轮换中的定向任务可推进到已经核实的未来闪蛋（最多 11 个普通过渡蛋）。
    // allowNormal=false 仍禁止无明确目的的普通繁育；训练兼任开关不变。
    if(cfg.mode==='auto'&&b.source==='native-local'&&b.boostQueued===0&&Array.isArray(b.bridges)){
      const plans=[];
      for(const t of demand){
        const p=progress.get(t.id);
        if(!int(p?.actualAvailable)||p.actualAvailable<=0||!(capacityForGoal(t,b)?.actualAvailable>0))continue;
        for(const o of matching(t,o=>!o.shiny)){
          const x=b.bridges.find(x=>x.uid===o.uid&&x.eggId===t.id&&x.eggIndex===b.eggIndex);
          if(!x)continue;
          const offsets=[x.natural,availableBerry?x.berry:null].filter(n=>int(n)&&n>=1&&n<=11);
          if(offsets.length)plans.push({o,t,distance:Math.min(...offsets)});
        }
      }
      plans.sort((a,b)=>a.distance-b.distance||Number(b.o.seated)-Number(a.o.seated));
      if(plans.length){const {o,t,distance}=plans[0];return {...decision({...o,eggIndex:b.eggIndex},t,false),opportunity:'bridge',distance};}
    }
    if(blocked.length||demand.some(t=>t.parents.some(u=>eligible.has(u)&&!byUid.has(u)))||all.some(m=>!byUid.has(m.uid)))return unknown('部分亲代或定向目标待核实，其他已核实任务继续监测');
    return unknown(demand.length?(cfg.mode==='auto'&&b.source==='native-local'?'当前未核实后续 12 枚内的可执行闪蛋；可在目标设置允许普通产蛋继续推进':'当前无匹配闪蛋，等待训练兼任或允许普通繁育'):'定向目标已完成，暂无训练亲代');
  }
  const state=(scope)=>({v:1,scope,goals:[]});
  const cleanRecord=(raw,scope)=>{
    if(raw===undefined)return state(scope);
    if(raw?.v!==1||raw.scope!==scope||!Array.isArray(raw.goals)||raw.goals.length>128)return null;
    const ids=new Set(),uids=new Set();
    for(const g of raw.goals){
      if(!id(g?.id)||ids.has(g.id)||g.task!==undefined&&!uid(g.task)||g.expected!=null&&(!int(g.expected.eggIndex)||!uid(g.expected.parentUid))||typeof g.mismatch!=='boolean'||!Array.isArray(g.acquired)||!Array.isArray(g.watch)||g.acquired.length>1024||g.watch.length>128)return null;
      ids.add(g.id);
      for(const u of g.acquired){if(!uid(u)||uids.has(u))return null;uids.add(u);}
      for(const w of g.watch){if(!uid(w?.uid)||uids.has(w.uid)||!int(w.eggIndex)||typeof w.predicted!=='boolean')return null;uids.add(w.uid);}
    }
    return JSON.parse(JSON.stringify(raw));
  };
  const isShiny=e=>e?.exactForm===true&&['shiny','predicted-shiny'].includes(e.shinyState);
  const isConfirmed=e=>e?.shinyState==='shiny'||e?.shinyState==='ordinary';
  // 双胞胎是同一物理蛋位内两个独立的个体/序号。余量和账本按逻辑蛋计数，蛋位容量仍按原生四槽。
  function logicalEggs(b){
    if(!Array.isArray(b?.eggs)||b.eggs.length>4)return null;
    const rows=[];for(const e of b.eggs){if(!uid(e?.uid)||!id(e.id))return null;rows.push(e);
      if(Object.hasOwn(e,'twin')){const t=e.twin;if(!uid(t?.uid)||!id(t.id)||!int(t.eggIndex)||t.uid===e.uid||t.eggIndex===e.eggIndex||Object.hasOwn(t,'twin'))return null;rows.push(t);}}
    return new Set(rows.map(e=>e.uid)).size===rows.length?rows:null;
  }
  const snapshotEggs=b=>logicalEggs(b)!==null;
  // Shared by the planner's initial quota and the actual ledger adoption; existing eggs count
  // towards a new task only when the ledger can watch that exact species/family/egg sequence.
  function watchableEgg(e,t,b){
    return !!t&&snapshotEggs(b)&&e?.id===t.id&&isShiny(e)&&int(e.eggIndex)&&uid(e.familyKey)&&
      Array.isArray(b.opportunities)&&b.opportunities.some(o=>t.parents.includes(o.uid)&&o.eggId===t.id&&o.capacity?.known===true&&o.capacity.familyKey===e.familyKey);
  }
  function reconcile(record,config,b){
    const next=JSON.parse(JSON.stringify(record)),goals=config?.targets||[];
    next.goals=goals.map(t=>next.goals.find(g=>g.id===t.id&&(g.task??null)===(t.task??null))||{id:t.id,...(t.task!==undefined?{task:t.task}:{}),acquired:[],watch:[],mismatch:false,expected:null});
    if(!snapshotEggs(b))return next;
    const eggs=logicalEggs(b),live=new Map(eggs.map(e=>[e.uid,e])),seen=new Set(next.goals.flatMap(g=>[...g.acquired,...g.watch.map(w=>w.uid)]));
    const owned=new Map((Array.isArray(b.ownedMatches)?b.ownedMatches:[]).filter(m=>uid(m?.uid)&&id(m.id)&&m.shiny===true).map(m=>[m.uid,m]));
    const checked=new Set(Array.isArray(b.watchedUids)?b.watchedUids:[]);
    for(const g of next.goals){
      const remain=[];
      for(const w of g.watch){
        const e=live.get(w.uid),m=owned.get(w.uid);
        if(e){if(isConfirmed(e)&&(e.shinyState==='ordinary'||e.exactForm&&e.id!==g.id)){if(w.predicted)g.mismatch=true;continue;}remain.push(w);continue;}
        if(m?.id===g.id){if(!g.acquired.includes(w.uid))g.acquired.push(w.uid);continue;}
        if(m&&w.predicted){g.mismatch=true;continue;}
        if(b.ownedMatchesKnown!==true||!checked.has(w.uid)){remain.push(w);continue;}
      }
      g.watch=remain;
      const t=goals.find(t=>t.id===g.id);
      if(g.expected){
        const actual=eggs.find(e=>e.eggIndex===g.expected.eggIndex);
        if(actual){if(actual.exactForm&&(actual.id!==g.id||['ordinary','predicted-ordinary'].includes(actual.shinyState)))g.mismatch=true;g.expected=null;}
        else if(int(b.eggIndex)&&b.eggIndex!==g.expected.eggIndex)g.expected=null;
      }
      const liveObtained=capacityForGoal(t,b,next)?.obtained??g.acquired.length;
      if(b.executionVerified!==false&&int(b.eggIndex)&&b.actualParentKnown===true&&t.parents.includes(b.actualParentUid)&&liveObtained+g.watch.length<t.quantity){
        const o=b.opportunities?.find(o=>o.uid===b.actualParentUid&&o.eggId===g.id&&freshOp(o)&&o.shiny===true);
        if(o)g.expected={eggIndex:b.eggIndex,parentUid:o.uid};
      }
      for(const e of eggs){if(liveObtained+g.watch.length>=t.quantity)break;
        if(!seen.has(e.uid)&&watchableEgg(e,t,b)){g.watch.push({uid:e.uid,eggIndex:e.eggIndex,predicted:e.shinyState==='predicted-shiny'});seen.add(e.uid);}
      }
    }
    return next;
  }
  // A family slot is occupied by any identified shiny egg, but only a strictly
  // watchable egg not already claimed by another task can count toward this task.
  // Cumulative goal ceiling can include such pending eggs; new production cannot.
  function capacityForGoal(t,b,record=null){
    if(!t||!snapshotEggs(b)||!Array.isArray(b.opportunities))return null;
    const caps=b.opportunities.filter(o=>t.parents.includes(o.uid)&&o.eggId===t.id&&o.capacity?.known===true&&int(o.capacity.remaining));
    if(!caps.length||!uid(caps[0].capacity.familyKey)||!caps.every(o=>o.capacity.familyKey===caps[0].capacity.familyKey&&o.capacity.remaining===caps[0].capacity.remaining))return null;
    const c=caps[0].capacity,g=record?.goals.find(x=>x.id===t.id&&(x.task??null)===(t.task??null));
    const own=new Set(g?.watch.map(w=>w.uid)||[]),seenAll=new Set(record?.goals.flatMap(x=>[...x.acquired,...x.watch.map(w=>w.uid)])||b.watchedUids||[]);
    const eggs=logicalEggs(b),shinyEggs=eggs.filter(e=>['shiny','predicted-shiny'].includes(e.shinyState));
    // A reported shiny without identifiable family may occupy this family. Never guess.
    if(shinyEggs.some(e=>!uid(e.familyKey))||eggs.some(e=>e.shinyState==='unknown'&&(!uid(e.familyKey)||e.familyKey===c.familyKey)))return null;
    const pending=shinyEggs.filter(e=>e.familyKey===c.familyKey),reserved=pending.filter(e=>own.has(e.uid)).length;
    const adoptable=pending.filter(e=>own.has(e.uid)||!seenAll.has(e.uid)&&watchableEgg(e,t,b)).length;
    // 原生家族池包含当前实际持有/在途占位的个体。历史获蛋记录不等于仍持有；
    // 进化后同 UID 仍在家族中继续计数，真正换出后自动释放任务进度。
    const ownedIds=c.ownedUids,hasIds=caps.some(o=>Array.isArray(o.capacity.ownedUids));
    if(hasIds&&(!Array.isArray(ownedIds)||!int(c.owned)||ownedIds.length!==c.owned||ownedIds.some(u=>!uid(u))||new Set(ownedIds).size!==ownedIds.length||
        !caps.every(o=>Array.isArray(o.capacity.ownedUids)&&o.capacity.ownedUids.length===ownedIds.length&&new Set(o.capacity.ownedUids).size===ownedIds.length&&o.capacity.ownedUids.every(u=>ownedIds.includes(u)))))return null;
    const actual=new Set(ownedIds||[]),obtained=hasIds?(g?.acquired||[]).filter(u=>actual.has(u)).length:g?.acquired.length??0,room=Math.max(0,c.remaining-(pending.length-adoptable));
    const familyOwned=int(c.owned)&&caps.every(o=>o.capacity.owned===c.owned)?c.owned:null;
    return {familyOwned,familyFree:c.remaining,familyPending:pending.length,adoptable,reserved,obtained,maxQuantity:obtained+room,actualAvailable:Math.max(0,c.remaining-pending.length)};
  }
  // One shared quota rule for the picker and final authorisation. Native family
  // slots are not interchangeable with the extra eggs still needing production.
  function newGoalCapacity(m,b){
    if(!id(m?.eggSpecies)||!int(m.familyRemaining)||!Array.isArray(b?.eggs))return null;
    const c=capacityForGoal({id:m.eggSpecies,parents:[m.uid]},b);
    const op=b.opportunities?.find(o=>o.uid===m.uid&&o.eggId===m.eggSpecies);
    return c&&c.familyFree===m.familyRemaining&&uid(op?.capacity?.familyKey)&&(!uid(m.eggFamily)||op.capacity.familyKey===m.eggFamily)?{...c,familyKey:op.capacity.familyKey}:null;
  }
  function quotaFor(m,b,target){
    if(!id(m?.eggSpecies)||!int(m.familyRemaining)||!Array.isArray(b?.eggs))return null;
    if(target){
      const stat=b.progress?.find(p=>p.id===m.eggSpecies),op=b.opportunities?.find(o=>o.uid===m.uid&&o.eggId===m.eggSpecies);
      const known=b.opportunities?.filter(o=>target.parents.includes(o.uid)&&o.eggId===m.eggSpecies&&o.capacity?.known===true)||[];
      if(!stat||stat.unknown||!int(stat.obtained)||!int(stat.reserved)||!int(stat.maxQuantity)||stat.familyFree!==m.familyRemaining||
         op?.capacity?.known!==true||op.capacity.remaining!==m.familyRemaining||!uid(op.capacity.familyKey)||!known.length||
         uid(m.eggFamily)&&m.eggFamily!==op.capacity.familyKey||known.some(o=>o.capacity.familyKey!==op.capacity.familyKey||o.capacity.remaining!==m.familyRemaining))return null;
      return Math.min(stat.obtained+m.familyRemaining,stat.maxQuantity);
    }
    return newGoalCapacity(m,b)?.maxQuantity??null;
  }
  // Read selected, not only already-authorised, parents. No game actions, ledger
  // writes or changes to the executor's snapshot. Re-read only while the picker
  // is visible and at most every two seconds for an unchanged selection.
  function createPickerProof(read){
    let key='',at=0,proof=null;
    return (scope,members,watch,now,visible)=>{
      if(!visible||!uid(scope)||!members.length||members.length>128){key='';proof=null;return null;}
      const uids=members.map(m=>m.uid),next=JSON.stringify([scope,members.map(m=>[m.uid,m.eggSpecies,m.familyRemaining,m.eggFamily]),watch]);
      if(uids.some(u=>!uid(u))||new Set(uids).size!==uids.length){key='';proof=null;return null;}
      if(key===next&&now>=at&&now-at<2000)return proof;
      key=next;at=now;proof=null;
      try{
        const s=read(uids,watch);
        if(s?.scope===scope&&s.snapshotComplete===true&&s.sourceReady===true&&int(s.observedAt)&&s.observedAt<=now+1000&&now-s.observedAt<=5000&&s.breeding)proof=s.breeding;
      }catch{}
      return proof;
    };
  }
  function pickerLimits(members,b){
    const result=new Map();
    for(const m of members){
      const c=newGoalCapacity(m,b),prior=result.get(m.eggSpecies);
      result.set(m.eggSpecies,!c||prior===null||prior&&prior.familyKey!==c.familyKey?null:{max:Math.min(999,c.maxQuantity,prior?.max??999),actual:Math.min(c.actualAvailable,prior?.actual??999),familyKey:c.familyKey});
    }
    return result;
  }
  function progress(record,config,b,known=true){
    const goals=config?.targets||[],eggs=logicalEggs(b)||[];
    return goals.map(t=>{
      const g=record?.goals.find(x=>x.id===t.id&&(x.task??null)===(t.task??null)),reserved=g?.watch.filter(w=>eggs.some(e=>e.uid===w.uid)).length??0;
      const cap=capacityForGoal(t,b,record),obtained=cap?.obtained??g?.acquired.length??0,maxQuantity=cap?.maxQuantity??null,remaining=Math.max(0,Math.min(t.quantity-obtained-reserved,cap?.actualAvailable??0));
      return {id:t.id,obtained,reserved,remaining,maxQuantity,actualAvailable:cap?.actualAvailable??null,familyOwned:cap?.familyOwned??null,familyFree:cap?.familyFree??null,familyPending:cap?.familyPending??null,
        unknown:!known||!g||!cap||g.watch.some(w=>!eggs.some(e=>e.uid===w.uid)),mismatch:g?.mismatch===true};
    });
  }
  function validProgress(rows,config){
    const goals=config?.targets||[];
    return Array.isArray(rows)&&rows.length===goals.length&&new Set(rows.map(p=>p?.id)).size===rows.length&&rows.every(p=>
      goals.some(t=>t.id===p.id&&int(p.remaining)&&p.remaining<=Math.max(0,t.quantity-(int(p.obtained)?p.obtained:0)-(int(p.reserved)?p.reserved:0)))&&int(p.obtained)&&int(p.reserved)&&p.reserved<=8&&
      (p.maxQuantity===null||int(p.maxQuantity))&&typeof p.unknown==='boolean'&&typeof p.mismatch==='boolean');
  }
  function createLedger(storage,keyFor){
    let scope='',record=null,ready=false,writing=false,failed=false,revision=0;
    function open(s){
      if(scope===s)return;
      scope=s;record=null;ready=false;writing=false;failed=false;const rev=++revision;
      if(!uid(s)||!storage?.get||!storage?.set){failed=true;return;}
      Promise.resolve(storage.get(keyFor(s))).then(v=>{
        if(rev!==revision)return;record=cleanRecord(v?.[keyFor(s)],s);ready=!!record;failed=!record;
      }).catch(()=>{if(rev===revision)failed=true;});
    }
    function watch(s){if(s!==scope||!record)return [];return record.goals.flatMap(g=>g.watch.map(w=>w.uid)).slice(0,128);}
    function observe(s,config,b){
      if(!config)return [];
      open(s);
      if(!ready||writing||failed)return progress(record,config,b,false);
      const next=reconcile(record,config,b);
      if(!equal(next,record)){
        writing=true;const rev=revision;
        Promise.resolve(storage.set({[keyFor(s)]:next})).then(()=>storage.get(keyFor(s))).then(row=>{
          if(rev!==revision)return;const value=cleanRecord(row?.[keyFor(s)],s);if(!value||!equal(value,next))throw Error('进度存储核验失败');record=value;writing=false;
        }).catch(()=>{if(rev===revision){failed=true;writing=false;}});
        return progress(record,config,b,false);
      }
      return progress(record,config,b,true);
    }
    return {watch,observe};
  }
  const api={normalize,validConfig,orderedGoals,choose,state,cleanRecord,watchableEgg,capacityForGoal,newGoalCapacity,quotaFor,createPickerProof,pickerLimits,reconcile,progress,validProgress,createLedger};
  root.PCG_NURSERY_TARGETS=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
