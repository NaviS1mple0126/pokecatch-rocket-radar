// 今日神兽仅核实现有原生捕获入口；不加载规则、不创建缺失的原生状态、不运行离线引擎。
(function(root){
  'use strict';
  const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  const positive=x=>Number.isSafeInteger(x)&&x>0;
  const count=x=>Number.isSafeInteger(x)&&x>=0;
  const states=new Set(['open','done','wait','locked','closed','sealed']);
  const condKinds=new Set(['type','dex','league','types','door','owns','item','count','tally','eggs','stat','items','elite','all']);
  function conditionsReady(c,save,depth=0){
    if(depth>4||!object(c)||!condKinds.has(c.kind))return false;
    if(c.kind==='all')return Array.isArray(c.list)&&c.list.length>0&&c.list.length<=20&&c.list.every(x=>conditionsReady(x,save,depth+1));
    // 原生 doors() 会初始化 zoneDoors，questEggs() 会写 questFrom。缺少真实基线时禁止调用。
    if(c.kind==='door')return object(save.zoneDoors);
    if(c.kind==='eggs')return typeof c.badge==='string'&&typeof c.key==='string'&&
      (!save.adv.badges.includes(c.badge)||object(save.adv.questFrom)&&count(save.adv.questFrom[c.key]));
    return true;
  }
  // 与现有 sandbox/raidlab-roster.js 同一目录去重策略，不加载其网络/规则通道。
  function zonesOf(L){
    if(!Array.isArray(L?.ZONES)||!L.ZONES.length||!Array.isArray(L.ROAM_ZONES)||!Array.isArray(L.MEGA_ZONES)||
      L.ZONES.length+L.ROAM_ZONES.length+L.MEGA_ZONES.length>500)return null;
    const unique=new Map();
    for(const z of [...L.ZONES,...L.ROAM_ZONES]){
      if(!object(z)||!positive(z.id))return null;
      const prior=unique.get(z.id);
      if(!prior||((prior.noElite||prior.wb)&&!z.noElite&&!z.wb))unique.set(z.id,z);
    }
    for(const z of L.MEGA_ZONES){
      if(!object(z)||!positive(z.id)||!z.mega||unique.has(z.id))return null;
      unique.set(z.id,z);
    }
    return [...unique.values()].filter(z=>!z.wb&&!z.mch);
  }
  function legendCounts(ns,save,scope,observedAt,rows){
    const unavailable=()=>({scope,observedAt,normal:null,chroma:null,normalUnknown:true,chromaUnknown:true});
    const G=ns?.Game,L=ns?.LegendZones,M=ns?.MegaRaid;
    // 原生 owns() 会懒创建 pension；只在真实已初始化背包上调用。
    if(typeof scope!=='string'||!scope||!count(observedAt)||ns?.TabLock?.lost!==false||ns?.Clock?.sure!==true||
      G?.S!==save||!object(save?.dex)||!object(save.adv)||!Array.isArray(save.adv.badges)||!object(save.pension)||
      !Array.isArray(save.pension.mons)||!Array.isArray(save.mons)||
      !['state','foe','eliteFoe','chromaStage','eliteOpen'].every(k=>typeof L?.[k]==='function')||typeof G.owns!=='function'||
      typeof G.regionDone!=='function')return unavailable();
    const zones=zonesOf(L);if(!zones?.length)return unavailable();
    let normal=0,chroma=0,knownNormal=0,knownChroma=0,normalUnknown=false,chromaUnknown=false;
    function add(n,c,row){
      if(rows&&row&&(n===true||c===true))rows.push({...row,normal:n===true,chroma:c===true});
      if(typeof n==='boolean'){knownNormal++;if(n)normal++;}else normalUnknown=true;
      if(typeof c==='boolean'){knownChroma++;if(c)chroma++;}else chromaUnknown=true;
    }
    function formReady(z){
      if(!Object.hasOwn(z,'forms'))return true;
      if(!Array.isArray(z.forms)||!z.forms.length||z.forms.length>20||z.forms.some(id=>!positive(id))||
        typeof ns.Tower?.weekKey!=='function')return false;
      // 当前周未初始化时，原生 foe()/state() 的 Aurora 选择会写入存档甚至消耗随机数。
      const week=ns.Tower.weekKey();
      if(typeof week!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(week))return false;
      if(save.aurora?.week===week)return z.forms.includes(save.aurora.id);
      return z.forms.every(id=>!!save.dex[id]);
    }
    function stateReady(z){
      if(!formReady(z))return false;
      if(z.roam)return true;
      // 原生无轮换区域先核对该形态图鉴与仍持有个体，成功即 done，不进入条件初始化。
      if(!z.forms&&save.dex[z.id]&&G.owns(z.id)===true)return true;
      return conditionsReady(z.cond,save);
    }
    // MegaRaid.boss() 只消费已加载的周规则；绝不调用 loadWeek/gone（后者可主动联网）。
    let megaBosses=[],megaKnown=false;
    if(zones.some(z=>z.mega)){
      try{
        if(typeof M?.on==='function'&&M.on()===false){megaKnown=true;}
        else if(typeof M?.on==='function'&&M.on()===true&&typeof M.today==='function'){
          const today=M.today();
          if(today===false)megaKnown=true;
          else if(today===true&&typeof M.boss==='function'){
            if(G.regionDone('kalos')===false&&!save.megaRaid&&!ns.STORY?.KALOS_PREVIEW)megaKnown=true;
            else{
              const ids=typeof M.bosses==='function'?M.bosses():[M.boss()];
              if(Array.isArray(ids)&&ids.length&&new Set(ids).size===ids.length&&ids.every(id=>positive(id)&&zones.some(z=>z.mega&&z.id===id))){megaKnown=true;megaBosses=ids;}
            }
          }
        }
      }catch{/* 本周规则待同步 */}
    }
    const byId=new Map(zones.map(z=>[z.id,z]));
    for(const z of zones){
      try{
        if(z.mega){
          if(!megaKnown){add(null,null);continue;}
          if(!megaBosses.includes(z.id)){add(false,false);continue;}
          // 原生 Mega unlocked() 在未解锁时可能创建 megaRaid；只走已初始化/已通关短路。
          if(!object(save.megaRaid)&&G.regionDone('kalos')!==true){add(null,null);continue;}
          if(typeof M.nextStep!=='function'){add(null,null);continue;}
          const eligible=L.eliteOpen(z);
          if(eligible===false){add(false,false);continue;}
          const elite=L.eliteFoe(z),step=M.nextStep(z.id),stage=L.chromaStage(z.id,elite);
          if(eligible!==true||!positive(elite)||!count(step)||!count(stage)||stage>3){add(null,null);continue;}
          const shiny=stage===2&&step===6;
          add(!shiny&&step===7,shiny,{id:z.id,foe:elite,megaZone:true,state:'open',chromaStage:stage,region:z.region});continue;
        }
        // 卡带的原生 chromaStage 会递归核对母形态；只调用已证实的基础区，防止不明规则递归。
        const parent=z.chromaOf?byId.get(z.chromaOf):null;
        const ready=stateReady(z),stageReady=!z.chromaOf||!!parent&&!parent.mega&&!parent.chromaOf&&stateReady(parent);
        const elite=typeof L.eliteFoe==='function'?L.eliteFoe(z):null;
        let stage=null;
        if(positive(elite)&&stageReady&&(!z.chromaOf||ready)){
          const s=L.chromaStage(z.id,elite);if(count(s)&&s<=3)stage=s;
        }
        if(!ready){
          add(null,stage!==null&&stage!==2?false:null);continue;
        }
        const state=L.state(z),ordinary=L.foe(z);
        if(!states.has(state)||!positive(ordinary)){add(null,stage!==null&&stage!==2?false:null);continue;}
        let shiny=null;
        if(stage!==null){
          if(stage!==2)shiny=false;
          else if(z.chromaOf)shiny=state==='done';
          else{const open=L.eliteOpen(z);if(typeof open==='boolean')shiny=open;}
        }
        const eligible=state==='open'&&!save.dex[ordinary];
        add(eligible?shiny===null?null:!shiny:false,shiny,{id:z.id,foe:shiny?elite:ordinary,megaZone:false,state,chromaStage:stage,region:z.region});
      }catch{add(null,null);}
    }
    // 未知不能显示为 0：已有确证部分保留最低数，其余明确待同步。
    return {scope,observedAt,normal:knownNormal?normal:null,chroma:knownChroma?chroma:null,normalUnknown,chromaUnknown};
  }
  // WorldBoss.mine/left initialize or roll over personal state; project its existing fields without calling them.
  // MegaRaid.loadWeek/gone can fetch the weekly boss. Missing data is not a completed raid.
  // 庆典资格来自当前原生地区和存档。尚未打开过庆典时，state()/ready() 会创建 got，预览不能触发它。
  function trainerFestival(ns,save,now){
    const F=ns.Fete,G=ns.Game;
    if(F?.open?.(now)!==true)return null;
    const left=F.msLeft(now);if(!positive(left)||!Number.isSafeInteger(now+left))return null;
    const event={kind:'fete200',phase:'sync',until:now+left};
    const regions=F.regions?.(),got=save.fete200?.got;
    if(!Array.isArray(regions)||regions.length<1||regions.length>50||typeof F.state!=='function'||
      (save.fete200!=null&&!object(save.fete200))||(got!=null&&!object(got)))return event;
    const keys=regions.map(r=>r?.key);
    if(keys.some(k=>typeof k!=='string'||!k)||new Set(keys).size!==keys.length)return event;
    let ready=0,claimed=0;
    for(const key of keys){
      let state;
      if(got)state=F.state(key);
      else{
        const cleared=G.regionDone(key);
        if(typeof cleared!=='boolean')return event;
        state=cleared?'ready':'locked';
      }
      if(!['ready','got','locked','hidden'].includes(state))return event;
      if(state==='ready')ready++;if(state==='got')claimed++;
    }
    return {...event,ready,claimed,total:keys.length,phase:ready?'eligible':claimed===keys.length?'done':'locked'};
  }
  function weeklyEvents(ns,save,scope){
    const events=[],G=ns?.Game,W=ns?.WorldBoss,M=ns?.MegaRaid;
    if(!scope||!save||G?.S!==save||ns?.TabLock?.lost!==false||ns?.Clock?.sure!==true||typeof G.time!=='function')return events;
    let now;try{now=G.time();}catch{return events;}if(!positive(now))return events;
    try{const fete=trainerFestival(ns,save,now);if(fete)events.push(fete);}catch{/* 原生不支持时保留其他活动 */}
    try{
      const st=W?.state?.(now);
      if(positive(st?.n)&&positive(st.start)&&st.start<=now&&W.open()===true){
        if(st.phase==='shield'&&count(st.day)&&positive(st.dayEnd)&&st.dayEnd>now&&positive(st.shieldEnd)&&st.shieldEnd>=st.dayEnd){
          // Native mine() resets the personal count when either edition or shield day changes.
          // Mirror its read-only projection, without initializing or modifying the save.
          const limit=ns.CONFIG?.WORLDBOSS?.PER_DAY,own=save.wb,used=own?.ed===st.n&&own.day===st.day?(own.n??0):0;
          const remaining=positive(limit)&&count(used)&&used<=limit?limit-used:null;
          const phase=ns.Cloud?.hold?'held':!ns.Cloud?.user?'sign-in':!positive(st.hp)?'shield-sync':remaining===0?'spent':'shield';
          events.push({kind:'arceus',boss:493,phase,remaining,until:st.dayEnd});
        }else if(st.phase==='capture'&&positive(st.fallAt)&&st.fallAt<=now&&positive(st.captureEnd)&&st.captureEnd>now){
          const L=ns.LegendZones,eligible=W.caught(st)===true||!!st.second&&L?.wbFull?.()===true;
          let phase=eligible?'caught':W.catchable(st)===true?'capture':ns.Cloud?.hold?'held':null,boss=493,remaining=null,until=st.captureEnd,types=null,reset=false;
          // 同原生阶段：本期捕获或原生认定形态齐全方可进第二阶段；尚未同步不是完成。
          if(eligible&&typeof W.second==='function'){
            const second=W.second(now);
            if(!st.second)phase='secondWait';
            else if(!positive(st.second.fallAt)){
              types=Array.isArray(second?.types)?second.types.filter(x=>typeof x==='string').slice(0,3):null;
              const limit=ns.CONFIG?.WORLDBOSS?.PER_DAY,own=save.wb?.s2;
              if(second?.phase==='shield'&&second.two===true&&second.n===st.n&&count(second.day)&&positive(second.dayEnd)){
                const used=own?.ed===st.n&&own.day===second.day?(own.n??0):0;
                remaining=positive(limit)&&count(used)&&used<=limit?limit-used:null;
                until=Math.min(second.dayEnd,st.captureEnd);reset=second.dayEnd<st.captureEnd;
              }
              phase=ns.Cloud?.hold?'held':!ns.Cloud?.user?'sign-in':remaining===0?'secondSpent':remaining!==null?'secondShield':'shield-sync';
            }else{
              const foe=W.shinyId?.(st),stage=positive(foe)?L?.chromaStage?.(493,foe):null;
              if(positive(foe))boss=foe;
              phase=stage===3?'caught':stage===2?'worldChroma':stage===0||stage===1?'worldElite':'shield-sync';
            }
          }else if(eligible&&st.second){ // 旧原生仅有 state 时继续只读显示。
            if(!positive(st.second.fallAt))phase='secondShield';
            else{const foe=W.shinyId?.(st),stage=positive(foe)?L?.chromaStage?.(493,foe):null;if(positive(foe))boss=foe;phase=stage===3?'caught':stage===2?'worldChroma':stage===0||stage===1?'worldElite':'shield-sync';}
          }
          if(phase)events.push({kind:'arceus',boss,phase,until,...remaining!==null?{remaining}:{},...types?.length?{types}:{},...reset?{reset:true}:{}});
        }
      }
    }catch{/* unsupported rules: do not guess from weekday */}
    try{
      // unlocked() initializes megaRaid when the Kalos league isn't cleared; never call it on an uninitialized locked save.
      if(M?.on?.()!==true||M.today(now)!==true||(!object(save.megaRaid)&&G.regionDone('kalos')!==true)||M.unlocked()!==true)return events;
      const until=M.weekEnds(now);if(!positive(until)||until<=now)return events;
      const ids=typeof M.bosses==='function'?M.bosses():[M.boss()];
      const event={kind:'mega',phase:'sync',boss:null,until};
      if(Array.isArray(ids)&&ids.length&&new Set(ids).size===ids.length&&Array.isArray(M.BOSSES)&&ids.every(id=>positive(id)&&M.BOSSES.includes(id))){
        const boss=ids.length===1?ids[0]:typeof M.chosen==='function'?M.chosen():null;
        if(boss==null){events.push({...event,phase:'choose'});return events;}
        if(!ids.includes(boss)){events.push(event);return events;}
        event.boss=boss;
        if(object(save.pension)&&Array.isArray(save.pension.mons)&&Array.isArray(save.mons)){
          const ready=M.ready(boss);
          if(ready===false)event.phase='base';
          else if(ready===true){
            const step=M.nextStep(boss);
            if(count(step)&&step<=7){event.phase=step===0?'done':step===7?'challenge':step===6?'chroma':'elite';if(event.phase==='elite')event.step=step;}
          }
        }
      }
      events.push(event);
    }catch{/* no network fallback */}
    return events;
  }
  function summarize(ns,save,scope,observedAt=Date.now()){
    const v=legendCounts(ns,save,scope,observedAt);
    const events=weeklyEvents(ns,save,scope);
    if(events.length)v.events=events;
    return v;
  }
  function project(ns,save,scope,observedAt=Date.now()){
    const rows=[];
    const summary=legendCounts(ns,save,scope,observedAt,rows),native=ns.CONFIG?.PENSION?.SUPPORT===2&&typeof ns.Adventure?.counterParts==='function'&&typeof ns.Adventure?.counterTeam==='function';
    return {...summary,rows:native?rows.map(r=>({...r,nativeAdvice:!!ns.Game?.DEX?.[r.foe]})):rows};
  }
  root.PCG_TODAY_LEGENDS={summarize,project};
  if(typeof module==='object'&&module.exports)module.exports={summarize,project};
})(typeof window==='undefined'?globalThis:window);
