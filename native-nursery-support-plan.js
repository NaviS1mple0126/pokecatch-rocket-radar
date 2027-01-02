// 已核实新版原生辅助效果的只读单步规划。不得在此模块入驻、取回、消耗或写存档。
(function(root){
'use strict';
const safe=new Set(['xp','typexp','hatch','eggs','lift','copy','money','sweet','candy','seek','find','geode']);
const objective=new Set(['xp','typexp','hatch','lift','copy']);
const uid=x=>typeof x==='string'&&x.length>0&&x.length<=128;
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const num=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const round=x=>Math.round(x*1e9)/1e9;
const roster=(guests,supports)=>({guests:guests.map(r=>r.mon.uid),supports:supports.map(r=>r.mon.uid)});
const cmp=(a,b)=>{for(let i=0;i<Math.max(a.length,b.length);i++){const d=(a[i]||0)-(b[i]||0);if(Math.abs(d)>1e-9)return d>0?1:-1;}return 0;};
function plan(ns,cfg,view,options={}){
  let before=null,locks=[],mode=null,stockUids=null;
  const wait=reason=>({ok:true,kind:'wait',mode,reason,locks,before,after:before,candidateUid:null,replaceUid:null,stockUids});
  const unavailable=reason=>({...wait(reason),ok:false});
  try{
    const g=ns?.Game,s=g?.S,p=s?.pension,C=ns?.CONFIG?.PENSION,A=cfg?.feed?.supportAuto;
    if(A?.enabled!==true)return wait('辅助自动轮换未开启');
    if(!Array.isArray(A.locked)||A.locked.length>128||!A.locked.every(uid)||new Set(A.locked).size!==A.locked.length||
      !Array.isArray(cfg.queue)||!Array.isArray(cfg.parents)||!['train','breed','auto'].includes(cfg.mode))return unavailable('辅助授权或名单待核实');
    if(options.verified!==true||typeof options.protected!=='function'||!view?.sourceReady||!view.snapshotComplete||!view.guestReady||!view.switchSafe||cfg.scope!==view.scope||
      C?.SUPPORT!==2||!Array.isArray(p?.mons)||!Array.isArray(p.eggs)||!Array.isArray(s.mons)||!Array.isArray(s.team)||
      !['supportKey','supportRank','supportFor','supportAim','supportBlock','supportLeft','supportHeld','supportXp','rankOf','twinRate','penOpen','pensionLayers','getMon','godOut','canLay'].every(k=>typeof g?.[k]==='function')||
      typeof ns.FORMS?.single!=='function')return unavailable('原生辅助能力、现场或授权未核实');
    const guests=p.mons.filter(r=>!r.sup),supports=p.mons.filter(r=>r.sup&&!r.lay),supportSlots=g.penOpen('support'),eggCap=g.penOpen('eggs'),slots=g.penOpen('slots');
    before=roster(guests,supports);
    if(!int(supportSlots,0,2)||!int(slots,1,4)||!int(eggCap,1,4)||supports.length>supportSlots||guests.length>slots||p.eggs.length>eggCap||
      !equal(before.supports,view.supportUids)||!equal(before.guests,view.residents?.map(m=>m.uid))||view.supportSlots!==supportSlots||view.eggCap!==eggCap||
      !equal(p.eggs.map(e=>e.uid),view.eggs?.map(e=>e.uid)))return unavailable('辅助、训练或蛋位实时记录已变化');
    const mons=[...s.mons,...p.mons.map(r=>r.mon)];
    if(mons.some(m=>!m||!uid(m.uid)||!int(m.id,1,100000)||!int(m.level,1,100))||new Set(mons.map(m=>m.uid)).size!==mons.length)
      return unavailable('库存个体身份待核实');
    const keyCache=new Map(),groupCache=new Map(),aimCache=new Map();
    const key=m=>{if(!keyCache.has(m.id))keyCache.set(m.id,g.supportKey(m.id));return keyCache.get(m.id);};
    const group=m=>{if(!groupCache.has(m.id))groupCache.set(m.id,ns.FORMS.single(m.id));return groupCache.get(m.id);};
    const aim=id=>{if(!aimCache.has(id))aimCache.set(id,g.supportAim(id));return aimCache.get(id);};
    const monIndex=new Map(mons.map(m=>[m.uid,m])),pcIndex=new Map(s.mons.map(m=>[m.uid,m])),teamSet=new Set(s.team);
    const allGroups=p.mons.map(r=>group(r.mon));
    // 一次原生库存身份核验，后续候补复用相同对象；实际执行前仍由 MAIN 重算和核验。
    const stockRows=s.mons.filter(m=>safe.has(key(m))&&key(m)!=='eggs'&&g.getMon(m.uid)===m);
    stockUids=stockRows.map(m=>m.uid);
    if(stockUids.length>1024){stockUids=null;return unavailable('辅助库存规模超出安全核对范围');}
    if(allGroups.some(x=>x!==null&&!int(x,1,1000000)))return unavailable('原生唯一形态规则待核实');
    const protectedUids=new Set(A.locked),parents=new Set(cfg.parents.map(x=>x.uid)),training=new Set(cfg.queue.map(x=>x.uid));
    const locked=new Set(),keep=(m,reason)=>{if(!locked.has(m.uid)){locked.add(m.uid);locks.push({uid:m.uid,id:m.id,reason});}};
    for(const {mon:m} of supports){
      if(protectedUids.has(m.uid))keep(m,'用户锁定');
      if(parents.has(m.uid)||training.has(m.uid))keep(m,'已授权训练或繁育名单');
      if(key(m)==='eggs')keep(m,'保留现有百变怪');
      if(!safe.has(key(m)))keep(m,'当前效果未授权自动替换');
      if(m.lent||options.protected(m.uid)||teamSet.has(m.uid))keep(m,'原生个体受保护');
      const left=g.supportLeft(m.uid);
      if(!num(left))return unavailable('原生辅助留置待核实');
      if(left>0||g.supportHeld(m.uid))keep(m,'原生留置中');
    }
    if(supports.some(r=>key(r.mon)==='wish')){
      for(const {mon:m} of supports)keep(m,'保留基拉祈完整祈愿组合');
      return wait('当前祈愿组合保留，不自动改变辅助');
    }
    if(supports.some(r=>key(r.mon)==='spare'))return wait('目前辅助会自动消耗果子，不自动变动该组合');
    const temp=A.temporary,autoMode=A.autoPair===true,spiky=cfg.feed?.breeding?.spiky,sp=view.breeding?.spiky?.find(x=>x.uid===spiky?.uid);
    if(autoMode&&!temp&&spiky?.enabled===true&&(spiky.shiny?sp?.shinyOwned:sp?.normalOwned)!==true)return wait('优先完成已授权刺耳目标，不启动其它临时辅助配对');
    if(autoMode&&!A.eggAware)return wait('自动临时辅助仅在明确开启蛋序协同时运行');
    if(autoMode&&temp&&temp.auto!==true)return wait('请先结束手工临时配对，再使用自动选优');
    if(autoMode&&temp?.auto===true&&temp.enabled){
      const position=before.supports[temp.homeIndex],pcHome=pcIndex.get(temp.home),pcBorrow=pcIndex.get(temp.borrow),empty=temp.home===null,status=(phase)=>({ok:true,kind:'pair-status',phase,home:temp.home,borrow:temp.borrow,eggIndex:p.laid,homeIndex:temp.homeIndex,before,stockUids,reason:phase==='borrowed'?'已原生核实借用个体在位，先保存归还状态':'原位已恢复或尚未借用且K变化，结束旧临时授权'});
      if(empty){
        const closed=equal(before.supports,temp.baselineSupports),loaned=equal(before.supports,[...temp.baselineSupports,temp.borrow]);
        if(loaned&&!pcBorrow&&temp.phase==='planned')return status('borrowed');
        if(closed&&pcBorrow&&(temp.phase==='borrowed'||p.laid!==temp.k))return status('complete');
        if(!closed&&!loaned)return wait('自动临时辅助空位布局已变化，保留归还方案');
      }else{
        if(position===temp.borrow&&pcHome&&!pcBorrow&&temp.phase==='planned')return status('borrowed');
        if(position===temp.home&&pcBorrow&&!pcHome&&(temp.phase==='borrowed'||p.laid!==temp.k))return status('complete');
        if(position!==temp.home&&position!==temp.borrow)return wait('自动临时辅助原位已变化，保留归还状态，等待玩家核对');
      }
    }
    if(autoMode&&!temp&&int(A.autoLastK,0,Number.MAX_SAFE_INTEGER)&&p.laid<=A.autoLastK)return wait('本K的临时辅助方案已结束，不重复借用');
    let returning=null;
    if(temp){
      const original=supports.find(r=>r.mon.uid===temp.home),loan=supports.find(r=>r.mon.uid===temp.borrow);
      if(!temp.enabled)return wait('临时辅助已关闭，保留原配对供手动核对／重新授权');
      if(!A.eggAware||temp.home!==null&&!uid(temp.home)||!uid(temp.borrow)||temp.home===temp.borrow||original&&loan||!original&&!loan&&temp.home!==null)return wait('临时辅助原位与借用对象待核对');
      if(loan&&temp.home===null){
        if(locked.has(temp.borrow)||g.storageFull()!==false)return wait('临时辅助仍留置或电脑无空位，等待归还');
        returning={home:null,loan};
      }else if(loan){
        const home=pcIndex.get(temp.home);
        if(!home||locked.has(temp.borrow)||protectedUids.has(temp.home)||parents.has(temp.home)||training.has(temp.home)||home.lent||teamSet.has(temp.home)||g.godOut(home)||options.protected(home.uid)||!safe.has(key(home))||g.supportBlock(home,loan)!=null)return wait('临时辅助仍留置，或原辅助当前不能归还');
        const k=group(home);if(k!==null&&(!int(k,1,1000000)||p.mons.some(r=>r!==loan&&group(r.mon)===k)))return wait('原生同族归还会移动其他成员');
        returning={home,loan};
      }else if(!pcIndex.has(temp.borrow))return wait('指定借用辅助暂不可用');
    }
    const restore=()=>({ok:true,kind:'action',action:returning.home?'swap':'remove',mode:mode||'breed',reason:'临时辅助已完成，归还原位',candidateUid:returning.home?.uid??returning.loan.mon.uid,replaceUid:returning.home?returning.loan.mon.uid:null,before,after:roster(guests,returning.home?supports.map(r=>r===returning.loan?{mon:returning.home,sup:true}:r):supports.filter(r=>r!==returning.loan)),locks,stockUids});
    const availableParents=cfg.parents.filter(x=>!x.retireOnly&&!x.manualDitto&&!x.autoDitto).map(x=>x.uid);
    const desiredParents=new Set(availableParents);
    if(cfg.feed?.breeding?.trainingParents===true)for(const q of cfg.queue){
      const m=monIndex.get(q.uid);
      if(!q.retireOnly&&m&&m.id!==g.DITTO&&m.level<q.target)desiredParents.add(q.uid);
    }
    const hasDitto=!!g.penLay?.()||supports.some(r=>key(r.mon)==='eggs'),canDitto=supports.length<supportSlots&&cfg.parents.some(a=>!a.retireOnly&&view.candidates?.some(m=>m.uid===a.uid&&m.ditto&&m.canSupport===true));
    const reservedDitto=cfg.mode!=='train'&&!hasDitto&&cfg.parents.some(x=>!x.retireOnly&&(x.manualDitto===true||x.autoDitto===true||monIndex.get(x.uid)?.id===g.DITTO));
    const wantsBreed=(cfg.mode==='breed'||cfg.mode==='auto'&&cfg.parents.length&&(hasDitto||canDitto))&&p.eggs.length<eggCap;
    mode=wantsBreed?'breed':cfg.mode==='breed'?'breed':'train';
    if(returning&&p.eggs.length===eggCap&&(p.bx??0)===0)return restore();
    if(cfg.mode==='auto'&&A.eggAware===true&&!wantsBreed&&(cfg.feed?.breeding?.targets||[]).some(goal=>{
      const progress=view.breeding?.progress?.find(x=>x.id===goal.id);
      return !progress||progress.unknown||progress.mismatch||!int(progress.remaining,0,100000)||progress.remaining>0;
    }))return wait('定向目标尚未完成，暂时满蛋槽或等待亲代；现有辅助留位，训练照常');
    if(cfg.mode==='breed'&&!wantsBreed)return wait('孵化器已满；辅助不会加速已经在槽的蛋');
    if(reservedDitto&&p.eggs.length<eggCap)return wait('为现有已授权百变怪保留辅助位置');
    let targets=[],breedingLayers=[],room=Infinity,nextEgg=null,conditionalParent=null;
    if(mode==='train'){
      // 实际训练中的明确目标优先；空位才参考原生已核实可入驻的候补。不是经验到账时间预测。
      const active=new Map(guests.map(r=>[r.mon.uid,r.mon])),rows=new Map((view.candidates||[]).map(m=>[m.uid,m]));
      const queue=cfg.queue.filter(q=>!q.retireOnly&&uid(q.uid)&&int(q.target,1,100));
      const used=new Set(),add=m=>{if(m&&!used.has(m.uid)){used.add(m.uid);targets.push(m);}};
      for(const q of queue){const m=active.get(q.uid);if(m&&m.id!==g.DITTO&&m.level<q.target)add(m);}
      const vacancy=Math.max(0,slots-guests.length),targetLimit=Math.min(slots,targets.length+vacancy);
      for(const q of queue){
        if(targets.length>=targetLimit)break;
        const r=rows.get(q.uid),m=pcIndex.get(q.uid);
        if(r?.canAdd===true&&m&&m.id!==g.DITTO&&!m.lent&&m.level<q.target)add(m);
      }
      if(!targets.length)return wait('暂无实际待训练目标，保留辅助空位');
    }else{
      if(!hasDitto)return wait('等待既有繁育托管安排明确授权的百变怪');
      const native=g.pensionLayers();
      if(!Array.isArray(native)||!equal(native.map(r=>r.mon.uid),view.layerUids)||native.some(r=>!guests.includes(r)||!desiredParents.has(r.mon.uid)))
        return wait('现有可产蛋亲代不全在明确授权名单内');
      breedingLayers=native.map(r=>r.mon);
      const b=view.breeding,goals=cfg.feed?.breeding?.targets||[];
      if(!breedingLayers.length&&temp?.enabled===true&&A.eggAware===true&&goals.length===1&&goals[0].parents.length===1&&!cfg.feed?.breeding?.spiky?.enabled){
        const u=goals[0].parents[0],m=pcIndex.get(u),op=b?.opportunities?.find(x=>x.uid===u);
        if(m&&desiredParents.has(u)&&view.candidates?.some(x=>x.uid===u&&x.canAdd===true)&&op?.conditional===true&&op?.deterministic===true&&!m.lent&&!teamSet.has(u)&&!options.protected(u)){breedingLayers=[m];conditionalParent=u;}
      }
      if(!breedingLayers.length)return wait('等待已授权的繁育亲代入驻');
      if((p.bx??0)!==0||!int(view.eggWindowMs,conditionalParent?0:60001,Number.MAX_SAFE_INTEGER))return wait('已有果效或临近产蛋，保留当前辅助以免改变蛋序');
      for(const m of breedingLayers){
        const op=b?.opportunities?.find(x=>x.uid===m.uid);
        if(!op?.capacity?.known||!int(op.capacity.remaining,1,100000))return wait('原生繁育家族容量待核实');
        room=Math.min(room,op.capacity.remaining);
        if(goals.length){
          const goal=goals.find(x=>x.parents?.includes(m.uid)),progress=b.progress?.find(x=>x.id===goal?.id);
          if(b.modernForecast!==true||b.known!==true||breedingLayers.length!==1||!goal||!progress||progress.unknown||progress.mismatch||!int(progress.remaining,1,100000))
            return wait('定向繁育目标或实际余量待核实');
          room=Math.min(room,progress.remaining);
        }
      }
      if(A.eggAware===true){
        // 开启定向蛋序协同后，只有实际在位、已授权的唯一亲代及具体下一蛋结果才允许自动改善。
        const m=breedingLayers[0],op=b?.opportunities?.find(o=>o.uid===m?.uid),goal=goals.find(t=>t.parents?.includes(m?.uid));
        if(!goals.length||breedingLayers.length!==1||!goal||b?.source!=='native-local'||(conditionalParent!==m.uid&&(b.actualParentKnown!==true||b.actualParentUid!==m.uid))||
          !int(p.laid,0,Number.MAX_SAFE_INTEGER-2)||b.eggIndex!==p.laid||b.boostQueued!==0||op?.eggId!==goal.id||op.deterministic!==true||
          typeof op.eventTwin!=='boolean'||!int(op.eventShinyCount,0,2)||op.eventShinyCount>1+Number(op.eventTwin)||
          !Array.isArray(C.ONE_ONLY)||!Array.isArray(C.SHINY_LOCK)||!['fixedRoll','eggRate','regOf'].every(k=>typeof g[k]==='function'))
          return wait('定向蛋序待核实；保留现有辅助与亲代');
        nextEgg={mon:m,op,k:p.laid};
      }
    }
    const makeEffects=rows=>{
      const entries=rows.map(r=>({m:r.mon,key:key(r.mon)}));
      const mapped=[];
      for(const e of entries){
        // 原生 copy 仅复制 each/add 效果；wish/spare 等未授权效果不参与或触发自动选择。
        const o=e.key==='copy'?entries.find(x=>x!==e&&(C.SUPPORTS[x.key]?.each||C.SUPPORTS[x.key]?.add)):e;
        if(!o||!C.SUPPORTS[o.key])continue;
        const base=o.m.rank==null?0:g.rankOf(o.m);
        const lift=entries.find(x=>x!==o&&x.key==='lift'),boost=lift&&safe.has(o.key)?g.supportFor(lift.m.id,g.rankOf(lift.m)):0;
        const rank=base+(boost||0),v=g.supportFor(o.m.id,rank);
        if(!int(rank,0,6)||!num(v))throw Error('原生辅助阶数或数值待核实');
        mapped.push({uid:e.m.uid,id:o.m.id,key:o.key,rank,value:v,mon:o.m});
      }
      return mapped;
    };
    const score=rows=>{
      const effects=makeEffects(rows),perTarget=targets.map(m=>{
        const bonus=effects.filter(e=>e.key==='xp'||e.key==='typexp'&&Array.isArray(aim(e.id))&&g.DEX[m.id]?.types?.some(x=>aim(e.id).includes(x))).reduce((n,e)=>n+e.value,0);
        const weight=m.shiny?C.SHINY_CANDY_MULT:1;if(!num(weight)||weight<=0)throw Error('训练收益权重待核实');
        return {uid:m.uid,bonus:round(bonus),weighted:round(bonus*weight)};
      });
      const xp=round(perTarget.reduce((n,m)=>n+m.weighted,0)),ditto=effects.find(e=>e.key==='eggs'),hatch=effects.find(e=>e.key==='hatch');
      const twin=hatch?g.twinRate(hatch.rank):0,hatchMinutes=Math.min(hatch?.value??C.HATCH_MIN,C.HATCH_MIN),shinyMultiplier=ditto?.mon.shiny?ditto.value:1;
      if(!num(twin)||twin>100||!num(hatchMinutes)||!num(shinyMultiplier))throw Error('繁育支持数值待核实');
      const primary=mode==='train'?[xp,0]:[round(shinyMultiplier*(1+twin/100)),round(C.HATCH_MIN-hatchMinutes)];
      return {primary,perTarget,xp,twin,hatchMinutes,shinyMultiplier,effects:effects.map(({mon,...r})=>r)};
    };
    const base=score(supports);
    // 至少用当前真实原生经验函数复核加成；未知构建或实际效果不一致绝不生成动作。
    if(base.perTarget.some(r=>Math.abs(g.supportXp(monIndex.get(r.uid))-r.bonus)>1e-7))return unavailable('训练经验加成与原生结果不一致');
    if(supports.some(r=>safe.has(key(r.mon))&&key(r.mon)!=='copy'&&base.effects.find(e=>e.uid===r.mon.uid)?.rank!==g.supportRank(r.mon)))return unavailable('当前辅助有效阶与原生结果不一致');
    // 原生固定蛋序的条件预览：同一亲代、蛋种和序号，只比较无果时的具体结果。
    // 不改实际队列、果效、成员或已有蛋，也不调用孵化、产蛋、沙盒写入。
    const eventMemo=new Map(),between=x=>num(x)&&x<1;
    const sequence=nextEgg?{reg:g.regOf(nextEgg.mon),twin:g.fixedRoll('two',nextEgg.k,0),rolls:[g.fixedRoll('egg',nextEgg.k,0),g.fixedRoll('egg',nextEgg.k+1,0)]}:null;
    const event=(value)=>{
      if(!nextEgg)return null;
      const cacheKey=JSON.stringify([value.shinyMultiplier,value.twin]);if(eventMemo.has(cacheKey))return eventMemo.get(cacheKey);
      const {mon,op,k}=nextEgg,reg=sequence.reg,eggId=op.eggId;
      const spec={id:eggId,reg,...(mon.shiny?{sp:2}:{}),...(value.shinyMultiplier!==1?{sd:value.shinyMultiplier}:{})};
      const rate=g.eggRate(spec),berryRate=g.eggRate({...spec,bx:1});
      if(!uid(reg)||!between(sequence.twin)||!sequence.rolls.every(between)||!num(rate)||rate>1||!num(berryRate)||berryRate>1||berryRate<rate||value.shinyMultiplier<1||value.shinyMultiplier>2)return null;
      const twin=!C.ONE_ONLY.includes(eggId)&&sequence.twin*100<value.twin,allowed=!C.SHINY_LOCK.includes(eggId);
      const rolls=sequence.rolls.slice(0,1+Number(twin)),shiny=rolls.map(r=>allowed&&r<rate),withBerry=rolls.map(r=>allowed&&r<berryRate);
      const out={k,eggId,twin,shiny,withBerry,count:shiny.filter(Boolean).length};eventMemo.set(cacheKey,out);return out;
    };
    const beforeEvent=event(base);
    if(nextEgg&&(!beforeEvent||beforeEvent.count!==nextEgg.op.eventShinyCount||beforeEvent.twin!==nextEgg.op.eventTwin||beforeEvent.shiny[0]!==nextEgg.op.shiny||beforeEvent.withBerry[0]!==nextEgg.op.withBerry))
      return unavailable('当前定向蛋序结果与原生复核不一致');
    if(returning){
      if(!beforeEvent)return wait('下一蛋尚未核实，原辅助留待归还');
      const revised=score(returning.home?supports.map(r=>r===returning.loan?{mon:returning.home,sup:true}:r):supports.filter(r=>r!==returning.loan)),next=event(revised);
      if(!next||beforeEvent.twin!==next.twin||beforeEvent.shiny.some((v,i)=>v&&!next.shiny[i])||beforeEvent.withBerry.some((v,i)=>v&&!next.withBerry[i]))return wait('当前蛋仍依赖临时辅助，继续监测并等待原生安全归还');
      return restore();
    }
    if((temp||autoMode)&&!nextEgg)return wait('临时辅助仅用于已核实的定向下一蛋');
    const candidates=stockRows.filter(m=>objective.has(key(m))&&!protectedUids.has(m.uid)&&!parents.has(m.uid)&&!training.has(m.uid)&&!m.lent&&!teamSet.has(m.uid)&&!g.godOut(m)&&!options.protected(m.uid));
    let best=null;
    for(const mon of candidates){
      // 当前首阶段只开放已实测的强化辅助（比克提尼类）给现有授权异色百变怪，避免泛用复制等改变未来原生机制。
      if(nextEgg&&key(mon)!=='lift'||temp&&mon.uid!==temp.borrow)continue;
      const heldHomes=(temp?.enabled===true||autoMode)&&nextEgg&&cfg.feed?.breeding?.targets?.length===1&&cfg.feed.breeding.targets[0].parents.length===1?supports.filter(r=>(!temp||r.mon.uid===temp.home)&&locks.find(x=>x.uid===r.mon.uid)?.reason==='原生留置中'):[];
      const outs=[...(supports.length<supportSlots-Number(reservedDitto)?[null]:[]),...supports.filter(r=>!locked.has(r.mon.uid)||heldHomes.includes(r))];
      for(const old of outs){
        if(temp&&(old?.mon.uid??null)!==temp.home)continue;
        const blocked=g.supportBlock(mon,old),waitMs=heldHomes.includes(old)?g.supportLeft(old.mon.uid):0;
        if(blocked!=null&&!(waitMs>0&&blocked===g.supportHeld(old.mon.uid)))continue;
        const k=group(mon);
        if(k!==null&&(!int(k,1,1000000)||p.mons.some(r=>r!==old&&group(r.mon)===k)))continue;
        const afterRows=old?supports.map(r=>r===old?{mon,sup:true}:r):[...supports,{mon,sup:true}];
        const next=score(afterRows),primary=cmp(next.primary,base.primary);
        if(mode==='breed'&&next.twin>base.twin&&room<2)continue;
        if(primary<=0&&!((temp?.enabled===true||autoMode)&&nextEgg))continue;
        const nextEvent=nextEgg?event(next):null;
        if(nextEgg){
          // 不为期望概率换位；同一次双胎结构、原有闪/用果机会均保留，目标无果闪蛋必须严格增加。
          if(!nextEvent||next.shinyMultiplier<=base.shinyMultiplier||(!temp&&!autoMode&&(next.twin<base.twin||next.hatchMinutes>base.hatchMinutes))||nextEvent.twin!==beforeEvent.twin||nextEvent.count<=beforeEvent.count||nextEvent.count>room||
            beforeEvent.shiny.some((v,i)=>v&&!nextEvent.shiny[i])||beforeEvent.withBerry.some((v,i)=>v&&!nextEvent.withBerry[i]))continue;
        }
        // 无目标改善一律不换；同目标分数只优先空位，再按稳定身份。
        const choice={mon,old,afterRows,next,nextEvent,waitMs};
        if(!best)best=choice;
        else{
          const delta=nextEgg?cmp([nextEvent.count,...next.primary],[best.nextEvent.count,...best.next.primary]):cmp(next.primary,best.next.primary);
          const preferAdd=!old&&!!best.old;
          if(delta>0||delta===0&&(preferAdd||!!old===!!best.old&&mon.uid.localeCompare(best.mon.uid)<0))best=choice;
        }
      }
    }
    if(!best)return {...wait(nextEgg?'K='+nextEgg.k+' 无可核实的无果增闪收益，保留现有辅助':'当前已无原生严格更优的安全辅助'),benefit:{before:base,after:base,...(beforeEvent?{event:{before:beforeEvent,after:beforeEvent}}:{})},score:{before:[...base.primary,0],after:[...base.primary,0]}};
    const next=best.next;
    if(autoMode&&!temp)return {ok:true,kind:'pair-proposal',candidateUid:best.mon.uid,replaceUid:best.old?.mon.uid??null,eggIndex:nextEgg.k,homeIndex:best.old?before.supports.indexOf(best.old.mon.uid):before.supports.length,before,stockUids,reason:'已找到同K非消费临时辅助，需先保存精确归还配对',benefit:{event:{before:beforeEvent,after:best.nextEvent}}};
    if(best.waitMs>0){
      if(conditionalParent||best.waitMs+60000>=view.eggWindowMs)return {ok:true,kind:'hold',mode:'breed',reason:'指定辅助原生留置中，暂保留这一颗无果闪 K='+nextEgg.k,parentUid:nextEgg.mon.uid,parentSeated:!conditionalParent,eggIndex:nextEgg.k,before,stockUids,waitMs:best.waitMs,benefit:{event:{before:beforeEvent,after:best.nextEvent}}};
      return {...wait('指定辅助留置中，可在下一蛋之前更换'),waitMs:best.waitMs};
    }
    return {ok:true,kind:'action',action:best.old?'swap':'add',mode,reason:nextEgg?'K='+nextEgg.k+' 目标无果闪蛋 '+beforeEvent.count+' → '+best.nextEvent.count+'（双胎序列不变）':mode==='train'?'提高当前或候补训练经验加成':'提升未来繁育机会或新蛋孵化速度',
      ...(conditionalParent?{awaitParentUid:conditionalParent}:{}),candidateUid:best.mon.uid,replaceUid:best.old?.mon.uid??null,before,after:roster(guests,best.afterRows),locks,stockUids,
      score:{before:[...base.primary,0],after:[...next.primary,0]},benefit:{before:base,after:next,...(beforeEvent?{event:{before:beforeEvent,after:best.nextEvent}}:{})}};
  }catch{return unavailable('原生辅助效果或名单待核实');}
}
const api={plan};root.PCG_NATIVE_NURSERY_SUPPORT_AUTO_PLAN=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
