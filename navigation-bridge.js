// 隔离世界同步桥：只传有限动作与只读投影，未识别接口时由原按钮流程接管。
(function (root) {
  'use strict';
  const doc = root.document;
  let sequence = 0, action = 0, cached = null, signature = '', bucket = -1, response = null, saved = null, dexRevision = null, dexScope = null;
  let connected = false, parked = false, gone = false;
  const frames = new Map();
  let habitatFrame=null;
  // 快照只携带稳定修订号；原生地图表仅在实际修订变化时读取一次。
  function withHabitat(save){
    const stamp=save?.adv?.habitatStamp;if(!stamp)return save;
    const key=JSON.stringify(stamp);
    if(!habitatFrame||habitatFrame.key!==key){
      const h=request('roadHabitatTable')?.habitat;
      if(!h||JSON.stringify(h.stamp)!==key)return {...save,nativeHabitats:null,nativeEncounterData:null};
      const freeze=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};habitatFrame={key,table:freeze(h.table),encounters:freeze(h.encounters??null)};
    }
    return {...save,nativeHabitats:habitatFrame.table,nativeEncounterData:habitatFrame.encounters};
  }
  const clearFrame=()=>{habitatFrame=null;cached=null;signature='';bucket=-1;dexRevision=null;dexScope=null;saved=null;frames.clear();};
  root.addEventListener?.('pagehide',event=>{parked=true;if(event.persisted!==true)gone=true;clearFrame();});
  root.addEventListener?.('pageshow',event=>{if(event.persisted===true&&!gone){clearFrame();parked=false;}});
  doc?.addEventListener?.('pcg-native-navigation-reply-v1', event => {
    try { if (typeof event.detail === 'string' && event.detail.length <= 2097152) response = JSON.parse(event.detail); }
    catch { response = null; }
  });
  function request(command, fields = {}) {
    if (parked || !doc?.dispatchEvent || !root.CustomEvent) return null;
    const id = ++sequence;
    response = null;
    doc.dispatchEvent(new root.CustomEvent('pcg-native-navigation-request-v1', {
      detail: JSON.stringify({ ...fields, command, id })
    }));
    const result = response?.id === id ? response.result : null; response = null; return result;
  }
  function read(force = false) {
    if (parked) return null;
    const status = request('probe'), nextBucket = Math.floor(Date.now() / 1000);
    if (!status?.available || status.state?.lost) {
      cached = null; signature = ''; dexRevision = null; dexScope = null; frames.clear();
      return connected || status?.state?.lost ? null : root.PCG_SAVE.read(true);
    }
    const key = JSON.stringify(status.state);
    if (force || !cached || key !== signature || bucket !== nextBucket) {
      saved = root.PCG_SAVE.read(true);
      const scope=status.state.scope,revision=!force&&cached&&dexScope===scope?dexRevision:null;
      const result = request('snapshot',force?{}:{delta:true,dexRevision:revision});
      // 接通过实时来源后，暂缺快照只能等待；旧落盘数据不能证明进度发生了回退。
      if (!result?.available || !result.save) { cached = null; dexRevision=null; dexScope=null; frames.clear(); return connected ? null : saved; }
      if(!Object.hasOwn(result.save,'dex')){
        if(!cached||dexScope!==scope||revision===null||revision!==result.dexRevision||!cached.dex){cached=null;dexRevision=null;dexScope=null;frames.clear();return null;}
        result.save.dex=cached.dex;
      }else if(Number.isSafeInteger(result.dexRevision)){
        // The detached projection is shared between frames; do not let a UI
        // consumer accidentally change the reused data. Full action snapshots
        // still come directly from MAIN.
        for(const row of Object.values(result.save.dex)){if(row.regs&&typeof row.regs==='object')Object.freeze(row.regs);Object.freeze(row);}
        Object.freeze(result.save.dex);
      }
      dexRevision=Number.isSafeInteger(result.dexRevision)?result.dexRevision:null;dexScope=scope;
      connected = true;
      cached = withHabitat(result.save);
      signature = key;
      bucket = nextBucket;
      frames.clear();
    }
    // 大快照最多随轻量状态或每秒刷新；每帧不解包整份游戏存档。
    if (!frames.has(saved)) {
      frames.clear();
      frames.set(saved, { ...saved, ...cached, adv: { ...saved?.adv, ...cached.adv } });
    }
    return frames.get(saved);
  }
  // Read the exact live scope used by MAIN; the independently hashed road/berry key is not interchangeable.
  // 仅投影首领序号及原生状态；不授予任何垫刀写操作。
  function bossState(){const r=request('probe'),v=r?.state;if(!r?.available||!v||v.lost!==false||!Number.isSafeInteger(v.bossN)||v.bossN<0||typeof v.scope!=='string'||!v.captureSync?.lockKnown||v.captureSync.cloud||v.captureSync.catchup||v.captureSync.simulating)return null;return {scope:v.scope,revision:v.accountRevision,K:v.bossN,throws:v.bossThrows,raid:v.bossRaid??null,chapter:v.chapter,node:v.node};}
  function liveScope(){const r=request('probe');return r?.available===true&&r.state?.lost===false&&typeof r.state.scope==='string'?r.state.scope:'';}
  function available() { return !!request('probe')?.available; }
  function captureStatus(){const s=request('probe')?.state;return s?{scope:s.scope,lost:s.lost,...s.captureSync}:null;}
  function commit(chId, validate, confirm, paddingPolicy = null) {
    if (parked) return {clicked:false,reason:'等待页面恢复，暂不切图'};
    const checkedMinute = Math.floor(Date.now() / 60000);
    const result = request('snapshot');
    if (!result?.available || !result.save) return connected
      ? { clicked: false, reason: '等待实时进度恢复，暂不切图' } : { unavailable: true, clicked: false };
    const proof=JSON.stringify(result.save),fresh = withHabitat(result.save);
    if (!validate(fresh)) return { clicked: false, reason: '实时落点未通过路线复核' };
    const entered = request('enter', { chapter: chId, fromChapter: fresh.adv.chapter, entryK: fresh.wildN,
      scope: fresh.trainer.since + ':' + fresh.trainer.id + '|' + (fresh.link ?
        fresh.link.from + '>' + fresh.link.to + ':' + fresh.link.side : 'all'),
      proof, paddingPolicy, strict:root.PCG_PAGE_POLICY?.strict()===true, minute: checkedMinute, action: ++action, deadline: Date.now() + 500 });
    if (!entered) return { clicked: true, ok: false };
    if (entered.called !== true && entered.called !== false) return { clicked: true, ok: false };
    if (!entered.called) return { clicked: false, ...(entered.wait===true?{wait:true}:{}), reason: entered.reason || '原生入口尚未就绪' };
    connected = true;
    cached = null;
    const current = withHabitat(entered.save), adv = current?.adv, battle = adv?.battle;
    if (!adv || adv.chapter !== chId || adv.node !== 0 || root.PCG_MAP_ACTIONS.settling(adv) ||
      current.accountRevision!==fresh.accountRevision||root.PCG_BERRIES.scope(current) !== root.PCG_BERRIES.scope(fresh)) return { clicked: true, ok: false };
    if (battle && (battle.kind !== 'wild' || !Number.isInteger(battle.wk) ||
      battle.wk !== fresh.wildN || current.wildN !== battle.wk + 1)) return { clicked: true, ok: false };
    const plan = confirm(current, battle?.wk);
    return { clicked: true, ok: !!plan, plan };
  }
  function evidence(track) {
    if (!track) return null;
    const current = request('snapshot')?.save;
    if (!current || root.PCG_BERRIES.scope(current) !== track.scope) return null;
    const scope = current.trainer.since + ':' + current.trainer.id + '|' + (current.link
      ? current.link.from + '>' + current.link.to + ':' + current.link.side : 'all');
    const proof = request('evidence', { target: track.id, K: track.K, scope })?.evidence;
    return proof?.id === track.id && proof.K === track.K && proof.scope === scope
      ? { ...proof, scope: track.scope } : null;
  }
  function openDexMon(target) {
    const current=request('snapshot')?.save;
    if(!current||!target||root.PCG_BERRIES.scope(current)!==target.scope)return {ok:false,reason:'实时账号未确认'};
    const scope=current.trainer.since+':'+current.trainer.id+'|'+(current.link?current.link.from+'>'+current.link.to+':'+current.link.side:'all');
    return request('openDexMon',{scope,uid:target.uid,species:target.id,shiny:target.shiny,action:++action,deadline:Date.now()+500})||{ok:false,reason:'原生详情入口未确认'};
  }
  function evolutionSummary(){return request('evolutionSummary')?.evolution??null;}
  function openEvolution(target){
    if(!target||typeof target.scope!=='string'||!target.uid||!Number.isSafeInteger(target.id)||!Number.isSafeInteger(target.to)||request('probe')?.state?.scope!==target.scope)return {ok:false,reason:'实时账号或进化对象未确认'};
    return request('openDexMon',{scope:target.scope,uid:target.uid,species:target.id,shiny:true,evolutionTo:target.to,evolutionReady:target.ready,evolutionBuyable:target.buyable,...(target.kind==='training'?{evolutionKind:'training',evolutionLevel:target.level,evolutionRequired:target.required,evolutionWhen:target.when}:{}),action:++action,deadline:Date.now()+500})||{ok:false,reason:'原生进化详情未确认'};
  }
  function friendOffers(save) {
    const state = request('probe')?.state;
    if (!state || state.lost || !save?.trainer) return null;
    const scope = save.trainer.since + ':' + save.trainer.id + '|' + (save.link
      ? save.link.from + '>' + save.link.to + ':' + save.link.side : 'all');
    if (state.scope !== scope) return null;
    return request('friendOffers', { scope })?.offers ?? null;
  }
  function harvestStatus(){return request('harvestStatus')?.harvest??null;}
  function dailyStatus() { return request('dailyStatus')?.daily ?? null; }
  function dailyCounters() { return request('dailyCounters')?.daily ?? null; }
  function legendProjection() { return request('legendProjection')?.legends ?? null; }
  function legendSummary() { return request('legendSummary')?.legends ?? null; }
  function tradeNotice() { return request('tradeNotice')?.tradeNotice ?? null; }
  function nurseryStatus(input={}) { return request('nurseryStatus',{summary:input.summary===true,supportQuery:input.supportQuery===true})?.nursery ?? null; }
  function nurseryInventory({offset=0,limit=100,ids=[],uids=[]}={}) { return request('nurseryInventory',{offset,limit,ids,uids})?.inventory ?? null; }
  function nurseryFuture(uids=[],horizon=12){return request('nurseryFuture',{uids,horizon})?.forecast??null;}
  function nurseryCycle(uids = [], collectEggs = false, feed=false, options={}) { return request('nurseryCycle', {uids,collectEggs,feed,preview:options.preview===true,watchUids:options.watchUids||[],supportProgress:options.supportProgress,supportProbe:options.supportProbe,supportFresh:options.supportFresh===true,spikyUid:options.spikyUid})?.nursery ?? null; }
  function nurseryArm(scope,queue,collectEggs,parents=[],mode='train',feed) { return request('nurseryArm',{scope,queue,collectEggs,parents,mode,feed,arm:++action}); }
  function nurseryDisarm(grant) { return request('nurseryDisarm',{grant}); }
  function nurseryReturn(intent,target,grant) { return request('nurseryReturn',{grant,scope:intent.scope,uid:intent.uid,target,mode:intent.mode??'train',reason:intent.reason??'done',supportProgress:intent.reason==='support-hold'?{scope:intent.scope,observedAt:intent.observedAt,eggIndex:intent.eggIndex,residentUids:intent.residentUids,supportUids:intent.supportUids,eggUids:intent.eggUids,rows:intent.breedingProgress}:undefined,role:intent.role,replacement:intent.replacement??null,proof:intent.residentUids,supportProof:intent.supportUids,eggUids:intent.eggUids,hatched:intent.hatched,breedingProgress:intent.breedingProgress,eggIndex:intent.eggIndex,action:++action,deadline:Date.now()+500}); }
  function nurseryAdd(intent,grant){return request('nurseryAdd',{grant,kind:intent.kind,replacement:intent.replacement??null,supportProgress:['supportAuto','supportLoanReturn'].includes(intent.kind)&&intent.breedingProgress?{scope:intent.scope,observedAt:intent.observedAt,eggIndex:intent.eggIndex,residentUids:intent.residentUids,supportUids:intent.supportUids,eggUids:intent.eggUids,rows:intent.breedingProgress}:undefined,scope:intent.scope,uid:intent.uid,mode:intent.mode,reason:intent.reason,role:intent.role,proof:intent.residentUids,supportProof:intent.supportUids,eggUids:intent.eggUids,hatched:intent.hatched,breedingProgress:intent.breedingProgress,eggIndex:intent.eggIndex,action:++action,deadline:Date.now()+500});}
  function nurseryEggAction(intent,grant){return request('nurseryEggAction',{grant,scope:intent.scope,uid:intent.uid,kind:intent.kind,proof:intent.residentUids,eggUids:intent.eggUids,hatched:intent.hatched,supportProof:intent.supportUids,twinUid:intent.twinUid,action:++action,deadline:Date.now()+500});}
  function nurseryFeed(intent,grant){return request('nurseryFeed',{grant,scope:intent.scope,uid:intent.uid,berry:intent.berry,intent,action:++action,deadline:Date.now()+500});}
  function nurseryDismiss(intent,grant){return request('nurseryDismiss',{grant,scope:intent.scope,uid:intent.uid});}
  function natureInventory({offset=0,limit=100,scope,filter='topup',shinyOnly=false,ids=[],scanPage=false,signalOnly=false}={}) {return request('natureInventory',{offset,limit,scope,filter,shinyOnly,ids,scanPage:scanPage===true,signalOnly:signalOnly===true})?.inventory??null;}
  function natureForecast({uid,scope,horizon=15,target,readOnly=false,recommendation=false}={}) {return request('natureForecast',{uid,scope,horizon,target,readOnly,recommendation})?.forecast??null;}
  function natureStatus(input,scope,horizon=15){return request('natureStatus',typeof input==='string'?{uid:input,scope,horizon}:input||{})?.status??null;}
  function natureArm(config){return request('natureArm',{config,arm:++action,deadline:Date.now()+500});}
  function natureAct(intent,grant){return request('natureAct',{intent,grant,action:++action,deadline:Date.now()+500});}
  function natureDisarm(grant){return request('natureDisarm',{grant});}
  function candyInventory(input={}){return request('candyInventory',input)?.inventory??null;}
  function candyStatus(input={}){return request('candyStatus',input)?.status??null;}
  function candyArm(config){return request('candyArm',{config,arm:++action,deadline:Date.now()+500});}
  function candyAct(intent,grant){return request('candyAct',{intent,grant,action:++action,deadline:Date.now()+500});}
  const candyUi=(phase,input={})=>['Begin','Step','Commit','Poll','Cancel'].includes(phase)?request('candyUi'+phase,{...input,action:++action,deadline:Date.now()+500}):null;
  function candyDisarm(grant){return request('candyDisarm',{grant});}
  function berryCommand(consume,fields){return request(consume?'berryRenew':'berryCheck',{...fields,action:++action,deadline:Date.now()+500});}
  function legendDepart(zone,foe,team,valid){const p=request('probe')?.state;if(!p||p.lost||typeof p.scope!=='string')return {available:false,called:false};const fields={zone,foe,team,scope:p.scope,revision:p.accountRevision};const check=request('legendDepartCheck',fields);if(!check?.ok)return check||{available:false,called:false};if(!valid()||root.PCG_PAGE_POLICY?.strict?.()===true)return {available:true,called:false,wait:true,reason:'扫荡已停止或当前页面策略变化'};const result=request('legendDepartEnter',{...fields,grant:check.grant});return result?.called===true||result?.called===false&&result?.wait===true?result:{available:true,called:true,ok:false,reason:'神兽出发回执未收到，不重发'};}
  root.PCG_NATIVE_NAVIGATION = {keep:(command,fields={})=>request(command,fields),roadWishCatalog:ids=>request('roadWishCatalog',{ids})?.catalog||null,gameSource:()=>request('gameSource')?.source||null,bossState,bossPad:(command,fields)=>request(command,fields),legendDepart,berryCommand,paddingSpeed:(command,fields)=>request(command,fields),bootstrapStatus:()=>request('compatStatus')?.bootstrap||'waiting-bridge',compatStatus:()=>request('compatStatus')?.compat??null,compatRecheck:()=>request('compatRecheck')?.compat??null,roadRuleStatus:(quiet=false)=>request('roadRuleStatus',{quiet:quiet===true})?.roadRule??null,candyUi,candyInventory,candyStatus,candyArm,candyAct,candyDisarm, read, liveScope, available, captureStatus, commit, evidence, openDexMon, openEvolution, evolutionSummary, friendOffers, dailyStatus, dailyCounters, harvestStatus, legendSummary, legendProjection, tradeNotice, nurseryStrategyStatus:()=>request('nurseryStrategyStatus'),nurseryStrategyArm:plan=>request('nurseryStrategyArm',{plan,action:++action,deadline:Date.now()+500}),nurseryStrategyAct:(grant,index,step)=>request('nurseryStrategyAct',{grant,index,step,action:++action,deadline:Date.now()+500}),nurseryStrategyDisarm:grant=>request('nurseryStrategyDisarm',{grant}),nurseryStrategyReceipt:record=>request('nurseryStrategyReceipt',{record}),nurseryStatus, nurseryInventory, nurseryFuture, nurseryCycle, nurseryArm, nurseryDisarm, nurseryReturn, nurseryAdd, nurseryEggAction, nurseryDismiss, nurseryFeed, natureInventory, natureForecast, natureStatus, natureArm, natureAct, natureDisarm };
})(typeof window !== 'undefined' ? window : globalThis);
