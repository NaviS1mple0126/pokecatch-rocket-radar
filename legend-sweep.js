// 离线神兽一键扫荡：自动进图到神兽区域 + 触发捕获战，配合自动版 v2 离线抓取。
// 只通过原生编队、招式和地图按钮执行，不写游戏存档。
(function (root) {
  'use strict';
  if (root.__PCG_LEGEND_SWEEP__) return;
  root.__PCG_LEGEND_SWEEP__ = true;

  let stopEpoch=0,wakeSleep=null,stopReader=null,teamAbort=null,stopSaving=null,nativeWaitUntil=0;
  function interrupt(){
    stopEpoch++;stopRequested=true;nativeWaitUntil=0;wakeSleep?.();stopReader?.();teamAbort?.abort();
  }

  const readSave = () => root.PCG_SAVE.read(true);
  const percent = rate => Number((rate * 100).toFixed(1)) + '%';

  // 游戏决定当前能打的形态；目录只补充名称和配队支持情况。
  function catalog(states, fights) {
    const names = new Map(fights.map(f => [f.zoneId + ':' + f.foeId, f]));
    const entries = new Map();
    for (const row of states) {
      if ((!row.normal && !row.chroma) || entries.has(row.id)) continue;
      const fight = names.get(row.id + ':' + row.foe);
      entries.set(row.id, { ...row, name: fight?.name || root.PCG_MON_VISUALS?.name?.(row.foe) || root.PC_DATA?.[row.foe]?.n || '#' + row.foe,
        region: row.region || fight?.region || '', unsupported: !fight&&!row.nativeAdvice });
    }
    return [...entries.values()];
  }

  // 好友候选和仓库只在本次计算中使用，不写入续接队列。
  async function inspect(item, borrow, advice=true) {
    const raw = root.PCG_SAVE.raw(true);
    if (!raw || scope(readSave()) !== queue.owner) throw Error('存档或账号已变化');
    const offers = borrow ? root.PCG_NATIVE_NAVIGATION?.friendOffers?.(readSave()) : [];
    const pool = root.PCG_RAID_POOL;
    const reader=pool.openReader?.(raw),close=reader?()=>reader.close():()=>pool.disposePool();
    stopReader=close;
    try {
      const [lane] = await (reader?reader.ready:pool.pool(raw,true));
      if(stopRequested)throw Error('扫荡已停止');
      const box = await lane.task('sweepBox', { target: item, offers, advice }, raw);
      if (!box) throw Error('当前未开放或捕获阶段已变化');
      if (!box.mons.length) throw Error('没有可上阵的自有精灵');
      return { ...box, offersLoaded: Array.isArray(offers), offers, build:pool.identity?.()||null };
    } finally { if(stopReader===close)stopReader=null;close(); }
  }

  async function simulate(item, box, friend, report) {
    const roster = friend ? [...box.mons, friend] : box.mons;
    // 真原生首选仅为推荐：当前实际原包的60场复测和进图前资格核对才是授权依据。
    let lane=null,close=null,nativePlan=null;
    const pack=(rate,team,baseRate=rate)=>({rate,team,bonus:box.bonus,enemyShinyBonus:box.enemyShinyBonus,baseRate,nativeRetest:box.nativeRetest===true,build:box.build});
    const verify=async(team,extra=false)=>{
      const raw=root.PCG_SAVE.raw(true),pool=root.PCG_RAID_POOL;
      if(!raw||scope(readSave())!==queue.owner)throw Error('原生复测账号已变化');
      if(!lane){const reader=pool.openReader?.(raw);close=reader?()=>reader.close():()=>pool.disposePool();stopReader=close;[lane]=await (reader?reader.ready:pool.pool(raw,true));}
      if(stopRequested||box.build&&pool.identity?.()!==box.build)throw Error('原生复测游戏构建已变化');
      report('当前游戏原生胜率复测 · 60 场');const r=await lane.task('sweepVerify',{target:item,offers:box.offers,team:team.map(t=>({...t.mon,extra:extra?t.extra:[]})),runs:60},raw);
      if(r?.native!==true||r.attempts!==60||!Number.isFinite(r.winRate)||r.winRate<0||r.winRate>1)throw Error('原生胜率未核实');return r.winRate;
    };
    const hint=friend?box.nativeBorrowed:box.nativePreferred,byUid=new Map(roster.map(m=>[m.uid,m]));
    try{
      if(box.nativeRetest&&Array.isArray(hint)&&hint.length>0&&hint.length<=6&&new Set(hint).size===hint.length&&hint.every(u=>byUid.has(u))&&(!friend||hint.includes(friend.uid))){
        const team=hint.map(u=>{const mon=byUid.get(u);return {mon,name:root.PCG_MON_VISUALS?.name?.(mon.id)||root.PC_DATA?.[mon.id]?.n||'#'+mon.id,borrowed:mon===friend,extra:[]};});
        if(team.filter(t=>box.legends?.includes(t.mon.id)).length<=1){report('原生队伍推荐 · 核实真实胜率');nativePlan=pack(await verify(team),team);if(nativePlan.rate>=queue.winRate/100)return nativePlan;}
      }
      // 旧WASM仍可寻找另一候选或临时变化技，但新构建不以其胜率决定进图。
      const mons=roster.map(({id,level,rank,shiny,taste,ban})=>({id,level,rank,shiny,taste,ban}));let result;
      try{result=await root.PCG_WASM_ENGINE.call('run',{mode:item.chroma?'legend_elite':'legend_capture',legendEliteTier:item.chroma?6:1,boss:item.id+':'+item.foe,mons,runs:300,bonus:box.bonus,friendBonus:friend?.shinyBonus,enemyShinyBonus:box.enemyShinyBonus,autoBan:queue.autoBan},report,teamAbort?.signal);}
      catch(e){if(nativePlan&&!stopRequested)return nativePlan;throw e;}
      let rate=result.winRate,baseRate=result.baseRate??rate;
      if(!Number.isFinite(rate)||rate<0||rate>1)throw Error('配队引擎未返回有效胜率');
      const team=(result.team||[]).map(t=>{const mon=Number.isInteger(t.boxIndex)&&roster[t.boxIndex];if(!mon?.uid||mon.id!==t.id)throw Error('推荐阵容无法匹配仓库');const extra=queue.autoBan&&mon!==friend&&rate>result.baseRate?t.extraBan||[]:[];return {mon,name:t.name||root.PC_DATA?.[t.id]?.n||'#'+t.id,borrowed:mon===friend,extra};});
      if(!team.length||team.length>6||new Set(team.map(t=>t.mon.uid)).size!==team.length)throw Error('推荐阵容不完整');
      if(team.filter(t=>box.legends?.includes(t.mon.id)).length>1)throw Error('精英战最多上阵一只传说或幻之精灵');
      if(box.nativeRetest){baseRate=rate=nativePlan&&JSON.stringify(team.map(t=>t.mon.uid))===JSON.stringify(nativePlan.team.map(t=>t.mon.uid))?nativePlan.rate:await verify(team);
        if(team.some(t=>t.extra.length)){const trial=await verify(team,true);if(trial>baseRate)rate=trial;else team.forEach(t=>{t.extra=[];});}}
      return nativePlan&&nativePlan.rate>rate?nativePlan:pack(rate,team,baseRate);
    }finally{if(close){if(stopReader===close)stopReader=null;close();}}
  }

  async function planTeam(item, report) {
    const threshold = queue.winRate / 100;
    const ownBox = await inspect(item, false);
    if (stopRequested) return null;
    const own = await simulate(item, ownBox, null, report);
    if (stopRequested || own.rate >= threshold) return own;
    const reason = '自有队 ' + percent(own.rate) + ' 低于 ' + queue.winRate + '%';
    if (!queue.borrow) throw Error(reason);
    report(reason + '，核对好友助战');
    const box = await inspect(item, true);
    if (!box.offersLoaded) throw Error(reason + '，好友列表尚未就绪');
    if (!box.friends.length) throw Error(reason + '，没有可借用的好友精灵');
    let best = null;
    const preferred=box.nativeBorrowed?.find(u=>box.friends.some(f=>f.uid===u)),friends=preferred?[...box.friends].sort((a,b)=>Number(b.uid===preferred)-Number(a.uid===preferred)):box.friends;
    for (const [i, friend] of friends.entries()) {
      if (stopRequested || scope(readSave()) !== queue.owner) return null;
      const prefix = '好友助战 ' + (i + 1) + '/' + box.friends.length + ' · ';
      const trial = await simulate(item, box, friend, msg => report(prefix + msg));
      if (!trial.team.some(m => m.borrowed)) continue;
      best = Math.max(best, trial.rate);
      if (trial.rate >= threshold) return trial;
    }
    throw Error(reason + (best === null ? '，未选出助战' : '，助战最高 ' + percent(best)));
  }

  async function confirmTeam(item, plan) {
    const loan = plan.team.find(m => m.borrowed);
    const current = await inspect(item, !!loan, false);
    const available = new Map([...current.mons, ...current.friends].map(m => [m.uid, m]));
    if((current.nativeRetest===true)!==plan.nativeRetest||((plan.build||current.build)&&current.build!==plan.build))throw Error('原生胜率复测构建已变化');
    if (item.chroma && current.enemyShinyBonus !== plan.enemyShinyBonus) throw Error('异色精英属性已变化，请重新计算胜率');
    if (JSON.stringify(current.bonus) !== JSON.stringify(plan.bonus) ||
        plan.team.some(({ mon }) => JSON.stringify(available.get(mon.uid)) !== JSON.stringify(mon))) {
      throw Error('上阵资格、助战或加成已变化');
    }
    return loan;
  }

  // 扫荡：遍历可抓神兽，逐个进图 + 等离线抓取完成
  let sweeping = false;
  let sweepList = [];
  let stopRequested = false;
  const QUEUE_KEY = 'pcg.legendSweepQueue.v1';
  const storage = root.chrome?.storage?.local;
  let coordinate=root.PCG_OPERATION_CLIENT?.create(undefined,{module:'sweep'});
  const coordRequired=!!root.PCG_OPERATION_CLIENT||!!root.chrome?.runtime?.connect;
  let executionScope=null,baseline=null;
  let restoreIdleUntil=0,queueChange=0;
  const events=root.chrome?.storage?.onChanged;
  const markIdle=()=>{restoreIdleUntil=Date.now()+(typeof events?.addListener==='function'?60000:5000);};
  const invalidateIdle=()=>{restoreIdleUntil=0;queueChange++;};
  events?.addListener?.((changes,area)=>{if(area!=='local')return;if(Object.hasOwn(changes,QUEUE_KEY))invalidateIdle();if(changes['pcg.offlineAutoCfg.v1']?.newValue?.on===false)interrupt();});
  const scope = save => root.PCG_BERRIES?.scope(save) || JSON.stringify([save?.trainer?.id, save?.trainer?.since, save?.link?.side]);
  const page = () => root.location.origin + root.location.pathname;
  const cloudConflict = () => [...root.document.querySelectorAll('.cl-modal')].some(el => el.getClientRects().length) || root.PCG_NATIVE_NAVIGATION?.captureStatus?.()?.lost === true;
  const blocked = () => root.PCG_BOSS_PAD_ACTIVE===true || root.document.hidden || cloudConflict() || [...root.document.querySelectorAll('.title-fx,.sleep-fx,.modal')]
    .some(el => el.getClientRects().length);
  let queue = null;
  let writes = Promise.resolve();
  const validQueueRecord=v=>v?.v===1&&Array.isArray(v.list)&&Number.isInteger(v.index)&&v.index>=0&&v.index<=v.list.length&&v.list.every(item=>Number.isFinite(item.id)&&Number.isFinite(item.foe))&&(v.preciseK===undefined||Number.isSafeInteger(v.preciseK)&&v.preciseK>0&&v.list.length===1);
  const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
  function rawScope(s){const t=s?.trainer,l=s?.link;return t?.since==null||t?.id==null?null:t.since+':'+t.id+'|'+(l?l.from+'>'+l.to+':'+l.side:'all');}
  function execScope(s){const raw=rawScope(s);if(!raw)return null;
    if(root.PCG_OFFLINE_AUTO_V2_API?.ownsExecution?.(raw))return raw;
    return root.PCG_OPERATION_CLIENT?.verifiedScope(s,root.PCG_NATIVE_NAVIGATION?.liveScope?.(),root.PCG_ROAD_SHINY?.hash,scope(s));
  }
  const ownsOffline=()=>root.PCG_OFFLINE_AUTO_V2_API?.ownsExecution?.(rawScope(readSave()))===true;
  const executionAlive=()=>!coordRequired||ownsOffline()||!!executionScope&&coordinate?.alive(executionScope)===true&&execScope(readSave())===executionScope;
  async function permit(saved){
    const r=root.PCG_OFFLINE_PREFS,s=rawScope(readSave());if(!r?.key(s))return {on:false};
    const d=await storage.get([r.CFG,r.QUEUE,r.key(s)]),q=d[r.QUEUE];
    if(s!==rawScope(readSave()))return {on:false};
    const proof=r.activeQueue(q)&&q.token===saved?.token&&q.url===page()&&q.owner===scope(readSave());
    return r.project(d[r.CFG],s,proof,d[r.key(s)]);
  }
  async function withSweep(fn){
    if(executionAlive())return fn();
    if(!coordinate&&root.PCG_OPERATION_CLIENT?.create)coordinate=root.PCG_OPERATION_CLIENT.create(undefined,{module:'sweep'});
    const s=execScope(readSave());if(!s||!coordinate)throw Error('实时账号或后台扫荡协调暂不可用');
    const r=await coordinate.longRun(s,async()=>{executionScope=s;try{return {value:await fn()};}catch(error){return {error};}finally{executionScope=null;}});
    if(!r.acquired)throw Object.assign(Error(r.reason||'等待后台扫荡协调'),{code:r.busy?'BUSY':'STORAGE',watchScope:r.holderBusy?s:null});
    if(r.value?.error)throw r.value.error;return r.value?.value;
  }
  function persist() {
    if (!storage?.set) return Promise.reject(Error('无法保存扫荡队列，未开始自动进图'));
    invalidateIdle();
    const snapshot = JSON.parse(JSON.stringify(queue)),expected=baseline??'null';
    const result = writes.then(()=>withSweep(async()=>{
      if(coordRequired){
        const current=(await storage.get(QUEUE_KEY))?.[QUEUE_KEY]??null;
        if(!validQueueRecord(snapshot)||current!==null&&!validQueueRecord(current))throw Error('扫荡持久记录损坏，不覆盖');
        if(current&&current.token!==snapshot.token&&(!['stopped','completed'].includes(current.phase)||current.bans?.length))throw Error('已有未决扫荡任务，不覆盖');
        if(!executionAlive()||snapshot?.owner!==scope(readSave())||snapshot?.url!==page()||stable(current)!==expected)throw Error('扫荡授权记录已变化，禁止覆盖');
        if(current?.owner&&current.owner!==snapshot.owner&&(!['stopped','completed'].includes(current.phase)||current.bans?.length))throw Error('另一账号的扫荡记录尚未核对');
      }
      await storage.set({[QUEUE_KEY]:snapshot});
      if(coordRequired){
        const found=(await storage.get(QUEUE_KEY))?.[QUEUE_KEY];
        if(!executionAlive()||stable(found)!==stable(snapshot))throw Error('扫荡操作记录写入未确认');
        baseline=stable(found);
      }
    }));
    writes = result.catch(() => {});
    return result;
  }
  async function loadQueue() {
    if (!storage?.get) return null;
    const value = (await storage.get(QUEUE_KEY))[QUEUE_KEY];
    if(coordRequired)baseline=stable(value??null);
    return validQueueRecord(value)?value:null;
  }
  const strict = () => root.PCG_PAGE_POLICY?.strict?.() === true;
  const pageWait = '保持当前页面：神兽出发需要原生地图，请手动处理或切换兼容模式';
  const sameOwner = () => queue?.owner === scope(readSave()) && queue.url === page();
  const preciseKMatches = q => {if(q?.preciseK===undefined)return true;const v=root.PCG_NATIVE_NAVIGATION?.bossState?.();return !!v&&v.scope===rawScope(readSave())&&v.K===q.preciseK-1;};
  const canPrepare = () => root.PCG_UPDATE_UI?.riskAccepted?.()!==false&&sameOwner() && preciseKMatches(queue) && !root.document.hidden && !cloudConflict() && !stopRequested;
  const canAct=()=>canPrepare()&&executionAlive();
  async function restoreMoves() {
    if (!queue?.bans?.length) return;
    if (!sameOwner() || blocked()) throw Error('等待原账号回到游戏后恢复临时禁招');
    await withSweep(async()=>{await root.PCG_LEGEND_TEAM_API.syncMoves(queue.bans, true, () => executionAlive()&&sameOwner() && !cloudConflict());
      delete queue.bans;await persist();});
  }
  async function applyMoves(plan, report) {
    const changes = plan.team.filter(t => t.extra.length).map(t =>
      ({ uid: t.mon.uid, id: t.mon.id, name: t.name, keys: t.extra }));
    if (!changes.length) return;
    report('临时禁招 ' + percent(plan.baseRate) + ' → ' + percent(plan.rate));
    queue.bans = changes;
    await persist();
    try {
      await root.PCG_LEGEND_TEAM_API.syncMoves(changes, false, canAct);
    } catch (e) {
      if (cloudConflict()) throw Error('检测到存档冲突，暂停扫荡，请先在游戏中手动处理');
      await restoreMoves();
      if (plan.baseRate < queue.winRate / 100) throw e;
      plan.rate = plan.baseRate;
      report('禁招未生效，按原招式胜率 ' + percent(plan.rate) + ' 出发');
    }
  }
  async function advance(caught) {
    if (stopRequested || queue.phase === 'stopped') return;
    if (caught) queue.done++; else queue.skipped++;
    queue.index++;
    queue.phase = 'ready';
    await persist();
  }
  async function entering() {
    if(!preciseKMatches(queue))throw Error('指定捕获 K 已变化，停止进图');
    if (stopRequested || scope(readSave()) !== queue.owner) throw Error('扫荡已停止或账号已变化');
    queue.phase = 'entering';
    await persist();
  }
  function matches(item, job) {
    return item && job && Number(item.id) === Number(job.id) && Number(item.foe) === Number(job.foe) &&
      !!item.chroma === !!job.target?.chroma && !!(item.megaZone && !item.chroma) === !!job.target?.mega;
  }
  async function bindJob(job) {
    const saved = queue || await loadQueue();
    if (!saved || !['entering', 'waiting'].includes(saved.phase) || saved.url !== page() ||
      saved.owner !== scope(readSave()) || !matches(saved.list[saved.index], job)) return null;
    queue = saved;
    if(saved.preciseK!==undefined)job.preciseK=saved.preciseK;
    queue.phase = 'waiting';
    await persist();
    return queue.token;
  }
  async function captured(job) {
    const saved = await loadQueue();
    if (!saved || saved.phase !== 'waiting' || saved.token !== job.sweepToken || saved.url !== page() ||
      saved.owner !== scope(readSave()) || !matches(saved.list[saved.index], job)||saved.preciseK!==undefined&&(job.preciseK!==saved.preciseK||!root.PCG_OFFLINE_PREFS?.preciseReceipt?.(job,readSave()))) return false;
    queue = saved;
    queue.lastCapture = { index: saved.index, id: Number(job.id), foe: Number(job.foe),
      target: job.target, tick: job.tick };
    await advance(true);
    return captureCommitted(job);
  }
  // 结算成功后若页面在清除离线任务前刷新，旧任务只能核对此次已推进的确切位置。
  async function captureCommitted(job) {
    const saved = await loadQueue();
    return !!saved && saved.token === job.sweepToken && saved.url === page() &&
      saved.owner === scope(readSave()) && saved.index > 0 &&
      saved.lastCapture?.index === saved.index - 1 && matches(saved.list[saved.index - 1], job) &&
      saved.lastCapture.tick === job.tick && (saved.preciseK===undefined||saved.preciseK===job.preciseK) && ['kind','id','foe','reg','date','chroma','mega','normal','edition','fall']
        .every(key => saved.lastCapture.target?.[key] === job.target?.[key]);
  }
  // 释放通知只结束本轮等待；下一轮重读任务与原生状态，不继承旧凭证。
  function waitCapturePulse(ms=500,watchScope=null){
    if(stopRequested)return Promise.resolve();
    return new Promise(resolve=>{
      let timer,unwatch,done=false;
      const wake=()=>{if(done)return;done=true;clearTimeout(timer);unwatch?.();
        root.removeEventListener?.('pcg-offline-capture-settled',wake);wakeSleep=null;resolve();};
      wakeSleep=wake;timer=setTimeout(wake,ms);
      if(root.removeEventListener)root.addEventListener?.('pcg-offline-capture-settled',wake);
      if(watchScope){unwatch=coordinate?.watchRelease?.(watchScope,wake);if(done)unwatch?.();}
    });
  }
  async function waitCaptured(onProgress, item, index, label) {
    const waiting = '等待离线抓取结算，刷新后自动续接';
    let previous = '';
    const report = status => { if (status !== previous) { previous = status; onProgress?.({ index, total: sweepList.length, label, status }); } };
    report(waiting);
    while (!stopRequested) {
      const saved = await loadQueue();
      if (!saved || saved.token !== queue.token || saved.phase === 'stopped') { stopRequested = true; break; }
      queue = saved;
      if (scope(readSave()) !== queue.owner) throw Error('账号或地区背包已切换，扫荡已停止');
      if (cloudConflict()) { report('存档冲突，等待手动处理'); await waitCapturePulse(); continue; }
      report(waiting);
      if (queue.index > index) {
        const pending = (await storage.get('pcg.offlineAutoJob.v2'))['pcg.offlineAutoJob.v2'];
        if (!pending || pending.sweepToken !== queue.token || !matches(item, pending)) return;
        // 旧目标确认交接后先等离线任务清除，防止同一页面在清理期间进入下一关。
        await waitCapturePulse(); continue;
      }
      const auto = root.PCG_OFFLINE_AUTO_V2_API;
      if (auto?.cfg?.on === false) throw Error('自动抓取已关闭，扫荡已停止');
      if (!blocked() && !auto?.busy) {
        const data = await storage.get('pcg.offlineAutoJob.v2');
        if (!data['pcg.offlineAutoJob.v2'] && !readSave()?.adv?.zone) throw Error('目标区域已退出但捕获未核实，扫荡已停止');
      }
      await waitCapturePulse();
    }
  }
  async function sweep(onProgress, winRate, cutMs, options = {}, restored = null) {
    if(root.PCG_UPDATE_UI?.riskAccepted?.()===false)return {ok:false,reason:'请先确认版本使用风险'};
    if(root.PCG_BOSS_PAD_ACTIVE===true)return {ok:false,reason:'固定 K 垫刀运行中，请先停止'};
    if (sweeping) return { ok: false, reason: '扫荡已在进行' };
    const epoch=stopEpoch;
    const run = async () => {
      const saved = await loadQueue();
      if(epoch!==stopEpoch)return {ok:false,reason:'扫荡已停止'};
      if(options.preciseK!==undefined&&(!Number.isSafeInteger(options.preciseK)||options.preciseK<1||sweepList.length!==1||!(['entering','waiting'].includes(restored?.phase)&&restored.preciseK===options.preciseK)&&!preciseKMatches(options)))return {ok:false,reason:'指定捕获 K 未核实，拒绝进图'};
      if(!(await permit(restored)).on)return {ok:false,reason:'此账号尚未启用自动抓取，请先确认授权'};
      if(coordRequired&&saved&&['ready','preparing','entering','waiting'].includes(saved.phase)&&(!restored||saved.token!==restored.token||saved.url!==page()))return {ok:false,reason:'已有扫荡队列，请在原页面继续或停止'};
      if(restored&&saved){
        if(saved.token!==restored.token||saved.index!==restored.index||saved.phase!==restored.phase)return {ok:false,reason:'扫荡进度已变化，请重新核对'};
        restored={...saved,borrow:saved.borrow===true&&restored.borrow!==false,autoBan:saved.autoBan===true&&restored.autoBan!==false};
      }
      if(strict() && saved?.bans?.length && (!restored || !['entering','waiting'].includes(saved.phase)))return {ok:false,waiting:true,reason:pageWait};
      if (saved?.bans?.length && (!restored || !['entering', 'waiting'].includes(saved.phase))) {
        queue = restored||saved;
        await restoreMoves();if(restored)restored=queue;
      }
      if(epoch!==stopEpoch)return {ok:false,reason:'扫荡已停止'};
      return runSweep(onProgress, winRate, cutMs, options, restored);
    };
    if (!root.navigator?.locks?.request) throw Error('浏览器不支持任务互斥，未开始扫荡');
    return root.navigator.locks.request('pcg.legend.sweep', { ifAvailable: true }, lock =>
      lock ? run() : { ok: false, reason: '其他页面正在扫荡' });
  }
  async function resume(onProgress) {
    if(root.PCG_BOSS_PAD_ACTIVE===true)return null;
    if(root.PCG_UPDATE_UI?.riskAccepted?.()===false)return null;
    if(Date.now()<Math.max(restoreIdleUntil,nativeWaitUntil))return null;
    if(nativeWaitUntil){const a=readSave()?.adv,field=root.document.activeElement;if(a?.battle||a?.pending||a?.reward||field?.matches?.('input,textarea,select,[contenteditable="true"]')||['INPUT','TEXTAREA','SELECT'].includes(field?.tagName)){nativeWaitUntil=Date.now()+5000;return null;}nativeWaitUntil=0;}
    const epoch=stopEpoch,revision=queueChange,saved = await loadQueue();
    if(epoch!==stopEpoch)return null;
    if (!saved || saved.url !== page()) {if(!sweeping)queue=null;if(revision===queueChange)markIdle();return null;}
    if(!sweeping&&saved.owner===scope(readSave()))queue=saved;
    if(strict() && saved.owner === scope(readSave()) && (saved.bans?.length || ['preparing','ready'].includes(saved.phase)))return null;
    if (saved.phase === 'stopped' && saved.bans?.length && saved.owner === scope(readSave()) && !blocked()) {
      await root.navigator.locks.request('pcg.legend.sweep', { ifAvailable: true }, async lock => {
        if (lock) { queue = saved; await restoreMoves(); }
      });
    }
    if (!['ready', 'preparing', 'entering', 'waiting'].includes(saved.phase)) {if(!saved.bans?.length&&revision===queueChange)markIdle();return null;}
    if (!readSave()?.trainer?.id) return null;
    if (saved.owner !== scope(readSave())) return null;
    const config=await permit(saved);
    if(config.explicitlyOff){queue=saved;await stop();return null;}
    if (epoch!==stopEpoch||config?.on !== true) return null;
    if (blocked() || root.PCG_OFFLINE_AUTO_V2_API?.busy) return null;
    sweepList = saved.list;
    saved.borrow = saved.borrow === true && config.borrow !== false;
    saved.autoBan = saved.autoBan === true && config.autoBan !== false;
    return sweep(onProgress, saved.winRate, saved.cutMs, saved, saved);
  }

  async function runSweep(onProgress, winRate = 75, cutMs = 8 * 60000, options, restored) {
    if (sweeping) return { ok: false, reason: '扫荡已在进行' };
    if (!sweepList.length) return { ok: false, reason: '请先刷新可抓列表' };
    sweeping = true;
    stopRequested = false;teamAbort=typeof AbortController==='function'?new AbortController():null;
    queue = restored || { v: 1, token: root.crypto.randomUUID(), owner: scope(readSave()), url: page(),
      list: sweepList.map(item => ({ ...item })), index: 0, done: 0, skipped: 0, phase: 'ready', winRate, cutMs,
      borrow: options.borrow === true, autoBan: options.autoBan === true, ...(options.preciseK!==undefined?{preciseK:options.preciseK}:{}) };
    try {
      await persist();
      let stopped = false;
      for (let i = queue.index; i < sweepList.length; i++) {
        let warningShown = false;
        while (!strict() && !stopRequested && (root.PCG_OFFLINE_AUTO_V2_API?.busy || blocked())) {
          if (cloudConflict() && !warningShown) {
            warningShown = true;
            onProgress?.({ index: i, total: sweepList.length, label: sweepList[i].name || root.PC_DATA?.[sweepList[i].foe]?.n || '#' + sweepList[i].foe, status: '存档冲突，等待手动处理' });
          }
          await waitCapturePulse(250);
        }
        if (stopRequested) { stopped = true; break; }
        const item = sweepList[i];
        if (scope(readSave()) !== queue.owner) throw Error('账号或地区背包已切换，扫荡已停止');
        const label = (item.chroma ? '异色' : '') + (item.name || root.PC_DATA?.[item.foe]?.n || ('#' + item.foe));
        if (queue.phase === 'waiting' || queue.phase === 'entering') {
          await waitCaptured(onProgress, item, i, label);
          continue;
        }
        if(!preciseKMatches(queue))throw Error('指定捕获 K 已变化，停止进图');
        if(strict()){
          onProgress?.({index:i,total:sweepList.length,label,status:pageWait});
          return {ok:false,waiting:true,reason:pageWait};
        }
        await restoreMoves();
        if(stopRequested){stopped=true;break;}
        queue.phase = 'preparing';
        await persist();
        const report = status => {
          if(stopRequested)return;
          if (status.startsWith('跳过：')) {
            queue.lastSkip = label + ' · ' + status;
            (queue.skips ||= []).push(queue.lastSkip);
          }
          onProgress?.({ index: i, total: sweepList.length, label, status });
        };
        report('核对当前目标与开放条件');
        let plan, loan, result, enteringIntent=false;
        try {
          if (!root.PCG_LEGEND_TEAM_API) throw Error('配队执行入口未就绪');
          plan = await planTeam(item, report);
          if (!plan || stopRequested) { stopped = true; break; }
          loan = await confirmTeam(item, plan);
          if (cloudConflict()) { i--; continue; }
          if (!canPrepare()) { stopped = true; break; }
          result=await withSweep(async()=>{
            if(!canAct()||!(await permit(queue)).on||!canAct())return {stopped:true};
            // 配队计算仍在锁外；实际禁招、编队、出发和结算返回在同一账号凭证内。
            if(coordRequired)loan=await confirmTeam(item,plan);
            if(strict())throw Object.assign(Error(pageWait),{code:'PAGE_WAIT'});
            await applyMoves(plan, report);
            if(!canAct())return {stopped:true};
            report((loan ? '借用' + loan.name + ' · ' : '自有队 · ') + '胜率 ' + percent(plan.rate)+'，配队进图中');
            enteringIntent=true;await entering();
            const team=plan.team.map(({mon,name,borrowed})=>{const extra=queue.bans?.find(b=>b.uid===mon.uid)?.keys||[];return {...mon,name,borrowed,ban:[...(mon.ban||[]),...extra]};});
            return root.PCG_LEGEND_TEAM_API.applyAndEnter(item.id,team,team.map(t=>t.uid),{chroma:!!item.chroma,megaZone:!!item.megaZone,foe:item.foe,valid:canAct});
          });
          if(result?.stopped||stopRequested){stopped=true;break;}
        } catch (e) {
          if(e.code==='PAGE_WAIT'){
            queue.phase='ready';await persist();report(pageWait);return {ok:false,waiting:true,reason:pageWait};
          }
          if(enteringIntent||queue.bans?.length)throw e;
          if(e.code==='BUSY'){report('等待同账号其他操作结束');await waitCapturePulse(500,e.watchScope);i--;continue;}
          if(cloudConflict()){i--;continue;}
          if(stopRequested){stopped=true;break;}
          report('跳过：'+(e.message||e));await advance(false);continue;
        }
        if (cloudConflict()) throw Error('编队过程中出现存档冲突，已暂停扫荡，请先手动处理');
        if(result.waiting){queue.phase='ready';await persist();nativeWaitUntil=Date.now()+5000;report(result.reason);return {ok:false,waiting:true,reason:result.reason};}
        if (!result.ok) {
          report('跳过：' + result.reason);
          await advance(false);
          continue;
        }
        await waitCaptured(onProgress, item, i, label);
      }
      if (stopRequested) stopped = true;
      if(stopSaving)await stopSaving;
      await restoreMoves();
      const result = { ok: true, done: queue.done, skipped: queue.skipped, total: sweepList.length, stopped,
        lastSkip: queue.lastSkip, skips: queue.skips || [] };
      queue.phase = stopped ? 'stopped' : 'completed';
      await persist();
      return result;
    } catch (error) {
      if (queue) { queue.phase = 'stopped';try{await persist();}catch{/* 旧凭证或记录已变化：保留原持久记录，不覆盖。 */} }
      throw error;
    } finally {
      sweeping = false;teamAbort=null;
      stopRequested = false;
    }
  }

  function setSweepList(list) { sweepList = Array.isArray(list) ? list : []; }
  root.addEventListener?.('pagehide',interrupt);
  async function stop() {
    interrupt();if(stopSaving)return stopSaving;
    stopSaving=(async()=>{
      const saved=coordRequired?await loadQueue():queue||await loadQueue();
      if(saved&&saved.url===page()&&(!coordRequired||saved.owner===scope(readSave()))){queue=saved;queue.phase='stopped';await persist();}
    })();
    try{await stopSaving;}finally{stopSaving=null;}
  }

  root.PCG_LEGEND_SWEEP_API = { catalog, sweep, resume, stop, setSweepList, bindJob, captured, captureCommitted,
    todaySummary(owner){if(!sweeping||!queue||queue.owner!==owner||queue.url!==page()||!Array.isArray(queue.list)||!Number.isSafeInteger(queue.index)||queue.index<0||queue.index>=queue.list.length)return null;const item=queue.list[queue.index],needsReview=cloudConflict();return {active:true,index:queue.index+1,total:queue.list.length,phase:queue.phase,name:String(item?.name||root.PC_DATA?.[item?.foe]?.n||'').slice(0,60),id:Number.isSafeInteger(item?.foe)?item.foe:null,needsReview,reason:needsReview?'存档冲突，等待手动处理':''};},
    get pending(){return !!queue&&sameOwner()&&['ready','preparing','entering','waiting'].includes(queue.phase);}, get restoreIdle(){return Date.now()<Math.max(restoreIdleUntil,nativeWaitUntil);}, get sweeping() { return sweeping; }, get preparing() { return sweeping && queue?.phase === 'preparing'; } };
})(typeof window !== 'undefined' ? window : globalThis);
