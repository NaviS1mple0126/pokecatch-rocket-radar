// A lane accepts one command at a time. Snapshot reuse is local to this worker.
let runtime,currentSave,loaded,currentSource,currentDayfile,used=false
async function dispatch({name,args,source,save,dayfile}){
  if(name==='init'){
    loaded=null;used=false;currentSource=source;currentDayfile=dayfile
    runtime=boot(source,save,dayfile)
    currentSave=save
    return true
  }
  if(!runtime)throw Error('模拟线程尚未就绪')
  if(save!==undefined)currentSave=save
  // Native Adventure owns a closure-local last live step/away RNG anchor.
  // Game.load() alone cannot reset it: a prior task may have stepped the zone.
  // Every subsequent away task gets a genuinely fresh isolated game instance.
  if((name==='away'||name==='bossPadPace')&&used){runtime=boot(currentSource,currentSave,currentDayfile);loaded=null}
  used=true
  runtime.clock.raidTime=null
  // Load once per identical batch context. Rewind the full save before
  // constructing a new team, never the trimmed previous fight. An independent
  // load is mandatory for live preflight, account changes and all read tasks.
  const reusable=name==='zone'&&!args.preflight&&runtime.clock.knownStats
  const context=reusable&&JSON.stringify([args.id,args.mode,args.mega,args.tier,args.capture,Math.floor(Date.now()/60000)])
  if(reusable&&loaded?.reset&&loaded.context===context&&loaded.save===currentSave&&loaded.state===T.Game.S){
    loaded.reset()
    T.Game.setClock?.(null)
    T.Game.isMine?.({uid:'raid:reload'})
  }else{
    loaded=null
    runtime.restore(currentSave)
    if(reusable)loaded={save:currentSave,context,state:T.Game.S,reset:snapshotReader(T.Game.S)}
  }
  // 超级团战按快照所在日加载已缓存的每周规则，不能用主机当前日替代。
  if(name==='away'||name==='catchableList'||name==='catchStage'||name==='sweepBox'||name==='sweepVerify'||name==='bossForecast'||name==='bossPadPace')await T.MegaRaid?.loadWeek?.()
  if(name==='nurserySupport'){if(!Number.isSafeInteger(args?.now)||args.now<=0)throw Error('原生时钟待核实');runtime.clock.raidTime=args.now;return nurserySupportPreview(T,args)}
  if(name==='bossForecast')return bossForecast(args)
  if(name==='bossPadPace')return bossPadPace(args)
  if(name==='verifyAway')return captured(args.target)
  if(name==='away'){
    let t=args.target||{kind:'zone',id:Number(args.id)}
    /* v4.5.3：自动任务未带 target 时按当前存档推断——无 elite / 无 chroma 的传说区域战斗
     * 就是普通神兽捕获战（普通模式，每次击倒扔精灵球）。 */
    if(t.kind==='zone'&&!t.normal&&!t.chroma&&!t.mega){const zz=T.Game.S?.adv?.zone;if(zz&&!zz.elite&&!zz.chroma&&!zz.mcap&&!zz.mega)t={kind:'zone',id:+zz.id,normal:true,foe:+zz.foe||+zz.id}}
    const s=T.Game.S,tick=s.lastTick
    if(t.kind==='raid'&&typeof currentSource==='string'&&currentSource.includes('"bosscatch"')){
      await T.Raids.sync?.();const actual=T.Raids.bossOn?.(t.reg,t.date);
      if(actual!=null&&actual!==t.id)throw Error('当日团战对手已变化');
    }
    const {end,label}=windowOf(t,s)
    const dayEnd=T.DayFile?.on?.()?nextParisDay(tick):Infinity
    const span=Math.min(28800000,T.CONFIG.OFFLINE_MAX_MS||28800000,end?end-tick-1000:Infinity,dayEnd-tick-1000)
    if(!Number.isFinite(tick)||!(span>15000)||captured(t))throw Error('已捕获或剩余活动时间不足')
    const mega=t.kind==='zone'&&isMegaZone(t.id),nativeOdds=mega&&T.MegaRaid?.odds;
    const initial=s.stats?.throws||0,sequence=bossCaptureSequence(currentSource,s);
    // 普通神兽保底和捕获果效由当前原生概率入口直接回读；固定序列预测仍以实际投球结果为准。
    const nativeNormal=sequence!==null&&t.normal?T.Adventure.catchProb(T.Adventure.catchCtx({id:t.foe||t.id,level:s.adv?.zone?.level,shiny:false})):null;
    const prob=t.kind==='raid'?(sequence!==null&&T.Raids.pityReady?.(t.reg,t.date)===true?1:T.CONFIG.RAID.CATCH):t.kind==='world'?T.CONFIG.WORLDBOSS.CATCH:t.normal?(nativeNormal??((T.CONFIG.LEGENDARY_CAPTURE_RATE||3)/255)):
      typeof nativeOdds==='function'?nativeOdds.call(T.MegaRaid,t.id,t.chroma===true):T.CONFIG.ELITE.CHROMA.CATCH
    if(!Number.isFinite(prob)||prob<=0||prob>1||mega&&T.CONFIG.MEGA_RAID?.PITY&&typeof nativeOdds!=='function')throw Error('当前捕获概率规则待核实')
    const pity=t.kind==='raid'?Math.max(1,T.CONFIG.RAID.PITY-T.Raids.pity(t.reg,t.date)):null
    const received=zoneCaptureReceipt(t,s,tick,span),ordinaryReceived=normalReceipt(t,s,tick,span)
    let attempts=0,first=0,last=0
    function forecast(ms,checkedMs){
      // Exclude the possibly partial first battle from the repeat interval.
      const interval=attempts>1?(last-first)/(attempts-1):first
      const mean=n=>interval&&prob>0?first+interval*(n-1):null
      return {ms,checkedMs,span,end,label,prob,attempts,baseline:mean(1/prob),
        adjusted:pity?mean((1-(1-prob)**pity)/prob):null,pity,
        ...(sequence===null?{}:{sequence:{start:sequence,end:bossCounter(s),lastThrowMs:last}})}
    }
    runtime.clock.raidTime=tick+span
    try{
      if(T.Game.time()!==tick+span)throw Error('离线模拟时钟未对齐存档，无法确认预测')
      const sim=T.Adventure.offline(span)
      for(let i=0;i<210000;i++){
        sim.run(0)
        if(sim.failed)throw Error('离线模拟失败')
        const ms=elapsedFromProgress(span,sim.progress)
        const n=(s.stats?.throws||0)-initial
        if(n>attempts){if(!attempts)first=ms;last=ms;attempts=n}
        if(sequence!==null&&bossCounter(s)!==sequence+n)throw Error('神兽投球序号与实际投球次数不一致，停止预测')
        const done=t.kind==='raid'?sim.sum.raid?.caught:t.kind==='world'?s.wb?.caught===t.edition:sim.sum.legend?.caught
        if(received){
          if(received(sim.sum))return forecast(ms,ms)
          if(done||!s.adv?.zone)throw Error('神兽副本已退出或完成，但缺少本次目标入包证据；不能据此判定活动结束或已捕获，请上线核对')
        }else if(ordinaryReceived?.(sim.sum)||done&&captured(t))return forecast(ms,ms)
        if(sim.done||args.cut&&ms>args.cut)return forecast(null,ms)
        if(t.kind==='raid'?!s.adv?.event?.raid:!s.adv?.zone)throw Error('离线副本已退出目标战斗，未确认捕获；请核对活动开放时间与当前捕获阶段')
      }
      throw Error('模拟步数超限')
    }finally{runtime.clock.raidTime=null}
  }
  if(name==='teamBonuses')return Object.fromEntries(T.Game.S.mons.filter(m=>m.shiny).map(m=>[m.uid,T.Game.shinyStat(m)]))
  if(name==='catchStage'){
    const target=args?.target
    if(target?.kind==='raid'){
      if(captured(target))return 3
      const r=T.Game.S.adv?.event
      return r?.raid&&!r.fete&&+r.id===+target.id&&r.reg===target.reg&&r.date===target.date?2:0
    }
    if(target?.kind==='world'){
      if(captured(target))return 3
      const f=T.Game.S.wb?.fight,z=T.Game.S.adv?.zone
      return +z?.id===493&&f?.n===target.edition&&f?.fallAt===target.fall?2:0
    }
    /* v4.5.3：普通神兽捕获战 → 3=已捕获（图鉴已有 / 区域已完成），2=尚未捕获 */
    if(args&&args.mega)return captured({kind:'zone',id:Number(args.id),mega:true,foe:Number(args.foe)||Number(args.id)})?3:2
    if(args&&args.normal)return captured({kind:'zone',id:Number(args.id),normal:true,foe:Number(args.foe)||Number(args.id)})?3:2
    return T.LegendZones.chromaStage(Number(args.id),args.target?.foe||args.foe||undefined)
  }
  if(args?.mega&&!args.preflight){
    const key=Number(args.zone??args.id)
    if(!T.LegendZones.MEGA_ZONES?.some(z=>+z.id===key))throw Error('当前版本没有这个传说 Mega 关卡')
    // Start the virtual calendar only after loading the unmodified snapshot.
    const date=new Date()
    date.setUTCHours(11,0,0,0)
    date.setUTCDate(date.getUTCDate()+(9-date.getUTCDay())%7)
    runtime.clock.raidTime=date.getTime()
    T.Game.setClock?.(runtime.clock.raidTime)
  }
  switch(name){
    case 'tasteOptions':return tasteOptions(args)
    case 'statusOptions':prepareLab(args);return statusOptions(args.team)
    case 'catalog':return Object.keys(T.Game.DEX).map(Number).filter(id=>id>0&&T.Game.DEX[id])
    case 'rcEliteList':return rcEliteList()
    case 'catchableList':return catchableList()
    case 'sweepBox':return sweepBox(args)
    case 'sweepVerify':return sweepVerify(args,runtime)
    case 'legendZonesInfo':return legendZonesInfo()
    case 'sweepSim':return sweepSim(args)
    case 'counterTeam':return candidates(args)
    case 'zone':return simulate(args,runtime,currentSave)
    default:throw Error('未知模拟任务')
  }
}
// The native progress fraction is calculated as 1 - remaining/span.
// Its floating-point roundoff must not add a spurious millisecond depending on
// which horizon was requested; still round genuinely fractional milliseconds up.
function elapsedFromProgress(span,progress){
  if(!Number.isFinite(span)||!Number.isFinite(progress)||progress<0||progress>1)throw Error('离线模拟进度无法核实')
  return Math.max(0,Math.ceil(span*progress-1e-6))
}
function nextParisDay(tick){
  const format=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'})
  const day=format.format(tick)
  let lo=tick,hi=tick+27*3600000
  while(hi-lo>1){const mid=Math.floor((lo+hi)/2);if(format.format(mid)===day)lo=mid;else hi=mid}
  return hi
}
self.onmessage=async ({data})=>{
  try{self.postMessage({result:await dispatch(data)})}
  catch(e){
    const stage={init:'加载引擎',catalog:'读取图鉴',rcEliteList:'加载关卡',counterTeam:'组建候选队',tasteOptions:'口味试算',statusOptions:'变化技核对',zone:'战斗模拟'}[data.name]||'本地模拟'
    const id=Number(data.args?.zone??data.args?.id)
    const mode={box:'当前 BOX',train:'培养',dex:'全图鉴'}[data.args?.mode]
    // Expose code locations only. Never include save data or full stack URLs.
    const points=Array.from(String(e?.stack||'').matchAll(/:(\d+):(\d+)\)?\s*$/gm),m=>m[1]+':'+m[2]).slice(0,5)
    const context=[stage,id?'#'+id:'',mode,points.join(' / ')].filter(Boolean).join(' · ')
    self.postMessage({error:context+' · '+(e?.message||String(e))})
  }
}

function sweepSim(args){
  // 一键扫荡的配队模拟：先选队，再模拟胜率。普通神兽捕获战 tier=0。
  try{
    const zone=Number(args.zone)
    const tier=Number(args.tier||0)
    const cand=candidates({zone,tier,mode:'box',size:6,level:Number(args.level)||100})
    if(!cand||!Array.isArray(cand.team)||!cand.team.length)return {winRate:0,team:[],reason:'没有可用队伍'}
    const sim=simulate({id:zone,team:cand.team.slice(0,6),tier,mega:false,runs:Number(args.runs||20),mode:'box',summary:true,preflight:true,capture:true})
    return {winRate:sim.winRate,team:cand.team.slice(0,6),attempts:sim.attempts,reason:''}
  }catch(e){return {winRate:0,team:[],reason:String(e&&e.message||e)}}
}
function legendZonesInfo(){
  // 返回神兽区域列表的浅拷贝字段，供进图导航使用
  const LZ=T.LegendZones
  if(!LZ)return []
  const out=[]
  for(const z of [...(typeof raidZones==='function'?raidZones(LZ):[]),...(LZ.MEGA_ZONES||[])]){
    const id=+(z&&z.id);if(!id)continue
    const info={id,foe:+(z.foe||id)}
    for(const k of ['name','region','group','when','moon','tier']){
      const v=z[k]
      if(typeof v==='string'||typeof v==='number')info[k]=v
    }
    out.push(info)
  }
  return out
}
function catchableList(){
  // 列出当前账号可抓的普通神兽 + 可抓异色的神兽区域
  const G=T.Game,S=G.S,LZ=T.LegendZones
  if(!LZ)return []
  const dex=S.dex||{},list=[],mega=T.MegaRaid
  for(const z of [...raidZones(LZ),...(LZ.MEGA_ZONES||[])]){
    const id=+z?.id
    if(!id||z.wb||z.mch)continue
    const state=LZ.state(z)
    const megaZone=!!z.mega
    // 普通形态轮换与异色对手可能不同，先按实际对手核对阶段。
    const ordinary=+(LZ.foe?.(z)||z.foe||id)
    const elite=+(LZ.eliteFoe?.(z)||ordinary)
    const chromaStage=LZ.chromaStage?.(id,elite)||0
    const open=megaZone&&mega?.today?.()&&megaMember(id)&&LZ.eliteOpen?.(z)===true
    const step=open?mega.nextStep(id):0
    const chroma=chromaStage===2&&(megaZone?step===6:z.chromaOf?state==='done':LZ.eliteOpen?.(z)===true)
    const normal=!chroma&&(megaZone?step===7:state==='open'&&(!dex[ordinary]||G.owns?.(ordinary)===false))
    const foe=chroma||megaZone?elite:ordinary
    list.push({id,foe,normal,chroma,megaZone,state,chromaStage,region:z.region,...typeof currentSource==='string'&&currentSource.includes('"bosscatch"')&&typeof T.Adventure?.counterParts==='function'&&typeof T.Adventure?.counterTeam==='function'?{nativeAdvice:true}:{}})
  }
  return list
}
// 以同一份游戏副本核对开放阶段、上阵限制和属性加成，不在真实账号上调用游戏方法。
// 只在自有模拟副本核对敌方属性。旧/新构建分别是通用异色、指定 chroma 敌人的独立 sb。
let checkedFoeSource,foeModel
function chromaFoeBonus(id){
  if(typeof currentSource!=='string')throw Error('无法核实当前异色精英属性规则')
  if(checkedFoeSource!==currentSource){
    checkedFoeSource=currentSource
    const rule=/type==="static"\)\{const ([\w$]+)=[\w$]+\(([\w$]+)\.raid\?[\w$]+\.Raids\.formOf\(\2\.id,[\w$]+\.event\?\.reg,[\w$]+\.event\?\.date\):\2\.id,\2\.level,!!\2\.shiny\);(\2\.chroma&&\(\1\.sb=[\w$]+\.ELITE\.CHROMA\.STAT\*100,\1\.hp=[\w$]+\.maxHp\(\1\)\),)?\2\.uid&&\(\1\.uid=\2\.uid\)/g
    const matches=[...currentSource.matchAll(rule)]
    foeModel=matches.length===1?(matches[0][3]?'chroma':'base'):null
  }
  const cfg=T.CONFIG,stat=cfg.ELITE?.CHROMA?.STAT,bonus=foeModel==='chroma'?stat:foeModel==='base'&&stat===undefined?cfg.SHINY_STAT_BONUS:null
  if(typeof bonus!=='number'||!Number.isFinite(bonus)||bonus<0||bonus>1||typeof T.Game.shinyStat!=='function')
    throw Error('异色精英属性待核实，不使用旧胜率进图')
  const foe={id,level:cfg.MAX_LEVEL,foe:true,shiny:true,...foeModel==='chroma'?{sb:bonus*100}:{}}
  if(T.Game.shinyStat(foe)!==bonus||T.Game.shinyStat({...foe,shiny:false})!==0)
    throw Error('异色精英属性回读不一致，不使用旧胜率进图')
  return bonus
}
function sweepBox({target,offers,advice=true}){
  const row=catchableList().find(z=>z.id===target.id&&z.foe===target.foe)
  if(!row||!!row.megaZone!==!!target.megaZone||!(target.chroma?row.chroma:row.normal))return null
  const g=T.Game,s=g.S,zone=T.LegendZones.get(row.id)
  const bonus=Object.fromEntries(['kanto','johto','hoenn','sinnoh','unova','kalos'].map(key=>{
    const value=g.shinyDex(key)?.bonus
    if(!Number.isFinite(value))throw Error('无法核对地区闪光加成')
    return [key,value]
  }))
  const used=new Set((s.under?.slots||[]).flatMap(slot=>(slot?.mons||[]).map(m=>m?.uid)))
  for(const m of s.candy?.run?.mons||[])used.add(m?.src)
  const mons=[],friends=[],nativeScores=[],scoreCache=new Map(),nativeRetest=typeof currentSource==='string'&&currentSource.includes('"bosscatch"')
  // 0.6.42 将精英配队移入 FightSim，原生 stageBoss 负责实际敌方形态、天气、异色和阶级。
  // 仅在隔离副本中使用原生竞技场读取；不靠旧版猜测敌方属性，不触碰真实账号。
  const sim=T.FightSim,modern=typeof T.Adventure?.stageBoss==='function'&&['arena','ready','strengthOf','paper'].every(k=>typeof sim?.[k]==='function');
  let arena=null;
  if(modern){const spec={zone:row.id,foe:row.foe,...row.chroma?{elite:5,chroma:true}:row.megaZone?{elite:7}:{}};
    const before=s.adv;arena=sim.arena(spec);
    if(s.adv!==before||arena?.boss?.id!==row.foe||Boolean(arena.boss.shiny)!==Boolean(row.chroma)||!Number.isFinite(arena.lvl))throw Error('原生首领竞技场与当前目标不一致');
  }
  const enemyShinyBonus=row.chroma?(modern?g.shinyStat(arena.boss):chromaFoeBonus(row.foe)):null,level=modern?arena.lvl:Number(zone?.level),tier=row.chroma?6:row.megaZone?7:0;
  if(row.chroma&&(!Number.isFinite(enemyShinyBonus)||enemyShinyBonus<0||enemyShinyBonus>1||modern&&enemyShinyBonus!==T.CONFIG.ELITE?.CHROMA?.STAT))throw Error('原生异色精英属性待核实');
  const nativeReady=advice&&nativeRetest&&Number.isInteger(level)&&level>0&&g.DEX[row.foe]&&typeof T.Adventure?.counterParts==='function'&&typeof T.Adventure?.counterTeam==='function'&&typeof g.teamApart==='function'
  const foe={id:row.foe,level,boss:!zone?.noBoss,...tier?{rank:tier,elite:tier}:{},...row.chroma?{shiny:true,sb:enemyShinyBonus*100}:{}}
  function add(mon,list){
    if(!mon?.uid||used.has(mon.uid)||!g.DEX[mon.id]||g.can(mon,'zone',row.id))return
    used.add(mon.uid)
    list.push({uid:mon.uid,id:mon.id,level:mon.level,rank:g.rankOf(mon),shiny:!!mon.shiny,
      ban:Array.isArray(mon.ban)?[...mon.ban]:[],...(mon.lent?{shinyBonus:g.shinyStat(mon)}:{}),
      taste:mon.taste?{h:mon.taste.h,up:mon.taste.up,n:mon.taste.n}:null})
    if(nativeReady)try{
      const k=JSON.stringify([mon.id,mon.level,g.rankOf(mon),mon.shiny,g.regOf(mon),mon.sb,mon.taste,mon.ban,mon.statMult,mon.hpMult,mon.lent?g.shinyStat(mon):null]);
      if(!scoreCache.has(k)){
        const elite=tier>0&&T.EliteTeam?.has?.(foe.id,false)===true?T.EliteTeam.worth(mon,foe.id,tier):null;
        // 原生第六/七阶 counterParts 的 dot/para 可能未定义；优先使用游戏自己的精英配队分数。
        let parts;
        if(modern){const before=s.adv,prepared=sim.ready(arena,[mon]),strength=sim.strengthOf(arena,[mon]);
          if(prepared.length!==1||s.adv!==before)throw Error('原生候选竞技场发生变化');
          parts={value:sim.paper(arena,prepared[0],strength),dot:0,para:0};
          if(s.adv!==before)throw Error('原生评分未恢复原状态');
        }else parts=Number.isFinite(elite)?{value:elite,dot:0,para:0,elite:true}:T.Adventure.counterParts(mon,foe,level);
        scoreCache.set(k,parts)
      }const score=scoreCache.get(k)
      if(['value','dot','para'].every(key=>Number.isFinite(score?.[key])))nativeScores.push({uid:mon.uid,...score,legend:g.isLegend(mon.id),friend:list===friends,mon})
    }catch{/* 未核实的推荐仅跳过，不授予捕获权限 */}
  }
  for(const m of s.mons)if(m&&!m.lent&&!String(m.uid).startsWith('f:'))add(m,mons)
  const lend=T.FriendLend
  if(offers?.length&&zone?.region&&!zone.wb&&lend&&!lend.hereLock(zone.region)){
    for(const offer of offers){
      const parts=offer.uid.split(':')
      if(parts.length!==3||parts[0]!=='f'||!parts[1]||!parts[2]||!g.DEX[offer.id]||g.isLegend(offer.id))continue
      const m={...offer,level:Math.max(1,Math.min(T.CONFIG.MAX_LEVEL,offer.level)),lent:{from:parts[1],u:parts[2]}};
      if(Number.isFinite(offer.sb)&&offer.sb>=0&&Number.isFinite(T.CONFIG.SHINY_DEX?.MAX))m.sb=Math.min(Math.trunc(offer.sb),Math.round(T.CONFIG.SHINY_DEX.MAX*100));else delete m.sb;
      if(!m.taste||!T.TASTES?.valid?.(m.taste))m.taste=null
      if(!lend.lock(m))add(m,friends)
    }
  }
  const legends=(row.chroma||row.megaZone)?[...new Set(mons.filter(m=>g.isLegend(m.id)).map(m=>m.id))]:[]
  // 游戏自带配队评分随实际招式、种族值、辅助及战斗改动更新。只作为候选，60场原生复测仍为最终门槛。
  const recommend=rows=>{try{if(!rows.length)return null;const byUid=new Map(rows.map(x=>[x.uid,x])),limit=target.chroma||target.megaZone?1:Infinity;
    const size=Math.min(6,T.CONFIG.TEAM_SIZE||6),elite=rows.every(x=>x.elite===true)&&typeof T.EliteTeam?.team==='function';
    const topFriend=elite?rows.filter(x=>x.friend).sort((a,b)=>b.value-a.value)[0]:null;
    const selected=elite?T.EliteTeam.team(rows.filter(x=>!x.friend||x===topFriend).map(x=>({m:x.mon,w:x.value})),size,false).map(x=>x.m.uid):T.Adventure.counterTeam(rows,size,limit,(old,next)=>!old.some(x=>x.friend&&next.friend||g.teamApart(x.mon,next.mon)||T.FORMS?.single?.(x.mon.id)!=null&&T.FORMS.single(x.mon.id)===T.FORMS.single(next.mon.id)));
    return Array.isArray(selected)&&selected.length>0&&selected.length<=6&&new Set(selected).size===selected.length&&selected.every(u=>byUid.has(u))?selected:null;
  }catch{return null}}
  const own=recommend(nativeScores.filter(x=>!x.friend)),borrowed=friends.length?recommend(nativeScores):null;
  return {mons,bonus,friends,legends,...nativeRetest?{nativeRetest:true}:{},...row.chroma?{enemyShinyBonus}:{},...own?{nativePreferred:own}:{},...borrowed?.some(u=>friends.some(f=>f.uid===u))?{nativeBorrowed:borrowed}:{}}
}
function sweepVerify({target,offers,team,runs=60},runtime){
 const g=T.Game,s=g.S,box=sweepBox({target,offers,advice:false});
 if(!box?.nativeRetest||!Array.isArray(team)||!team.length||team.length>6||new Set(team.map(m=>m.uid)).size!==team.length||typeof g.sandbox!=='function')throw Error('当前原生扫荡阵容待核实')
 const owned=new Map(box.mons.map(m=>[m.uid,m])),friends=new Map(box.friends.map(m=>[m.uid,m]));
 if(team.filter(m=>friends.has(m.uid)).length>1||team.filter(m=>box.legends.includes(m.id)).length>1)throw Error('上阵限制变化')
 const copy=JSON.parse(JSON.stringify(s)),uids=team.map(m=>m.uid),tier=target.chroma?6:target.megaZone?7:0;
 for(const wanted of team){
  const own=owned.get(wanted.uid),friend=friends.get(wanted.uid),row=own||friend;
  if(!row||row.id!==wanted.id||row.level!==wanted.level||row.rank!==wanted.rank||row.shiny!==wanted.shiny||JSON.stringify(row.taste)!==JSON.stringify(wanted.taste)||JSON.stringify(row.ban)!==JSON.stringify(wanted.ban))throw Error('阵容成员已变化')
  let m=copy.mons.find(x=>x.uid===wanted.uid);
  if(friend){if(!Number.isFinite(friend.shinyBonus))throw Error('助战加成待核实');if(m&&!m.lent)throw Error('助战 UID 与自有个体冲突');if(m)copy.mons=copy.mons.filter(x=>x.uid!==friend.uid);const [,from,u]=friend.uid.split(':');m={uid:friend.uid,id:friend.id,level:friend.level,rank:friend.rank,shiny:friend.shiny,taste:friend.taste,ban:friend.ban,xp:0,sb:Math.round(friend.shinyBonus*100),lent:{from,u}};copy.mons.push(m)}
  if(!m)throw Error('阵容个体不在实际仓库')
 }
 const attempts=Math.max(4,Math.min(100,Number.isSafeInteger(runs)?runs:60));let wins=0,elapsed=0;
 const originalTime=runtime.clock.time,originalRaidTime=runtime.clock.raidTime;
 try{for(let i=0;i<attempts;i++){
  const snapshot=JSON.parse(JSON.stringify(copy));
  const result=g.sandbox(snapshot,()=>{
    for(const wanted of team){
      const m=g.getMon(wanted.uid);if(!m||m.id!==wanted.id||g.can(m,'zone',target.id))throw Error('原生复测上阵资格变化')
      const extra=wanted.extra??[];if(!Array.isArray(extra)||extra.length>128||extra.some(k=>typeof k!=='string'||T.MOVES[k]?.cat!=='status'||!g.learnOf(m).some(([level,key])=>level<=m.level&&key===k)))throw Error('临时禁招无法按原生招式核实')
      if(extra.length)m.ban=[...new Set([...(m.ban||[]),...extra])]
    }
    return fight(target.id,uids,runtime.clock,tier,false,true)
  });
  if(g.S!==s||!Number.isFinite(result.elapsed)||typeof result.won!=='boolean')throw Error('隔离复测未恢复原存档')
  wins+=Number(result.won);elapsed+=result.elapsed;
 }}finally{runtime.clock.time=originalTime;runtime.clock.raidTime=originalRaidTime;g.setClock?.(null);}
 return {winRate:wins/attempts,attempts,avgMs:elapsed/attempts,native:true}
}
// 原生普通异色和超级团战的 mc / cx、cxf 均可能先写入背包，随后结算，尚未发出 zoneDone。
// 仅用于副本预测。实际成功仍由上线后的存档回读判定。
// 较早原生离线循环在 capture 成功时只记 level，下一个 zoneDone 才置 caught。
// 捕获摘要与实际新入包同时成立时，普通神兽不必再耗费一个结算步；缺证据仍走原 zoneDone 路径。
function normalReceipt(t,s,tick,span){
  if(t.kind!=='zone'||!t.normal||t.chroma||t.mega||!Array.isArray(s.mons)||!Number.isSafeInteger(s.stats?.caught))return null
  const foe=+(t.foe||t.id),nodes=s.adv?.nodes
  if(!Array.isArray(nodes))return null
  const matching=nodes.filter(n=>n?.type==='static'&&+n.zone===t.id&&+n.id===foe&&!n.elite&&!n.chroma&&!n.shiny)
  if(matching.length!==1)return null
  const where=matching[0].where||matching[0].name
  if(typeof where!=='string'||!where.trim())return null
  const pension=s.pension?.mons??[],slots=s.under?.slots??[]
  if(!Array.isArray(pension)||!Array.isArray(slots)||slots.some(row=>row?.mons!=null&&!Array.isArray(row.mons)))return null
  const before=new Set([...s.mons,...pension.map(row=>row?.mon),...slots.flatMap(row=>row?.mons||[])].map(m=>m?.uid))
  const caughtCount=s.stats.caught
  return sum=>{
    const legend=sum.legend
    if(+legend?.id!==foe||+legend.zone!==t.id||legend.over||!Number.isSafeInteger(s.stats?.caught)||s.stats.caught<=caughtCount||s.legTries?.[foe]!=null||!Array.isArray(s.mons)||!Array.isArray(sum.captures)||!captured(t))return false
    const rows=s.mons.filter(m=>m?.id===foe&&typeof m.uid==='string'&&m.uid&&!before.has(m.uid)&&m.where===where&&
      Number.isFinite(m.caughtAt)&&m.caughtAt>tick&&m.caughtAt<=tick+span&&Number.isSafeInteger(m.tries)&&m.tries>0&&
      typeof m.shiny==='boolean'&&!m.lent&&!m.ot&&!m.orig&&!m.egg&&(!m.how||m.how==='wild'))
    return rows.length===1&&s.mons.filter(m=>m.uid===rows[0].uid).length===1&&
      !!sum.captures?.some(m=>+m.id===foe&&m.where===where&&m.shiny===rows[0].shiny)
  }
}
function zoneCaptureReceipt(t,s,tick,span){
  const chroma=t.chroma===true
  if(t.kind!=='zone'||!t.mega&&!chroma)return null
  const zone=s.adv?.zone,foe=+(t.foe||t.id)
  if(+zone?.id!==t.id||+(zone.foe||zone.id)!==foe||zone.won||
    (chroma?+zone.chroma!==2:!zone.mcap||zone.chroma))throw Error('未进入异色或超级团战捕获阶段')
  const prior=new Set([...(s.mons||[]),...(s.pension?.mons||[]).map(row=>row?.mon)].map(m=>m?.uid))
  // 原生按区域是否存在轮换形态分别写 cx / cxf，不能拿其他形态的记录替代。
  const forms=chroma&&!!T.LegendZones.get?.(t.id)?.forms
  const receipt=()=>{if(t.worldChroma)return worldChromaRecord(t,s);const elite=s.elite?.[t.id];return chroma?(forms?elite?.cxf?.[foe]:elite?.cx):elite?.mc}
  const previous=receipt()?.uid
  return sum=>{
    const record=receipt(),legend=sum.legend
    if(!record?.uid||record.uid===previous||prior.has(record.uid)||!Number.isFinite(record.caught)
      ||record.caught<=tick||record.caught>tick+span)return false
    if(t.worldChroma&&record.ed!==t.edition)return false
    if(+legend?.zone!==t.id||+legend.id!==foe||legend.over||!sum.captures?.some(m=>+m.id===foe&&(!chroma||m.shiny===true)))return false
    const matches=s.mons?.filter(m=>m.uid===record.uid)
    return matches?.length===1&&+matches[0].id===foe&&(!chroma||matches[0].shiny===true)&&(!t.worldChroma||worldChromaMon(t,matches[0]))
  }
}
function bossCounter(s){const n=s.bossN??0;if(!Number.isSafeInteger(n)||n<0)throw Error('神兽投球序号不可核实');return n}
// 0.6.40 将特殊战投球绑定账号固定 RNG 域及 bossN。只接受真实 tryCapture 的确切分支和同源随机流，不把旧随机重抽沿用。
function bossCaptureSequence(source,s){
 if(typeof source!=='string'||!source.includes('"bosscatch"'))return null
 const fn=Function.prototype.toString.call(T.Adventure.tryCapture);
 const match=fn.match(/const ([\w$]+)=([\w$]+)\.wk!=null&&!([\w$]+)\?([\w$]+)\(\2\.wk,"wildcatch"\):([\w$]+)\|\|([\w$]+)\(\)\.battle\?\.kind==="static"\?\4\(([\w$]+)\.S\.bossN=\(\+\7\.S\.bossN\|\|0\)\+1,"bosscatch"\):[\w$]+;for\(;/)
 if(!match||!source.includes(fn))throw Error('新版神兽投球序列待核实')
 const esc=x=>x.replace(/[$]/g,'\\$')
 const stream=new RegExp(esc(match[4])+'=\\(([\\w$]+),([\\w$]+)="wildsp"\\)=>\\{let ([\\w$]+)=0;return\\(\\)=>'+esc(match[7])+'\\.fixedRoll\\(\\2,\\1,\\3\\+\\+\\)\\}')
 if(!stream.test(source))throw Error('新版神兽随机域待核实')
 return bossCounter(s)
}
// 首领 K 日历只读：同一 K 的四次固定随机值，需全部低于原生概率的四次方根。
// 类别基准与可核实具体目标分别投影；保底、果效变化或活动切换后必须重新计算。
async function bossForecast(args={}){
 const g=T.Game,s=g.S,c=T.CONFIG,K=bossCaptureSequence(currentSource,s),horizon=args.horizon??3000;
 if(K===null||!Number.isSafeInteger(horizon)||horizon<1||horizon>3000||!Number.isSafeInteger(K+horizon))throw Error('固定首领序列不可预测');
 const captureText=Function.prototype.toString.call(T.Adventure.tryCapture),rngText=Function.prototype.toString.call(g.fixedRoll);
 const threshold=captureText.match(/const ([\w$]+)=[\w$]+\?\.prob\?\?[\w$]+\([\w$]+\),([\w$]+)=Math\.pow\(\1,\.25\);let ([\w$]+)=0;const ([\w$]+)=[\s\S]*?;for\(;\3<4&&\4\(\)<\2;\)\3\+\+;const [\w$]+=\3===4,/);
 if(!threshold||!currentSource.includes(rngText))throw Error('首领四球判定合同待核实');
 const probability=v=>typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=1;
 const buff=g.buffMult('capture'),baseNormal=Math.min(c.CAPTURE_MAX*buff,c.LEGENDARY_CAPTURE_RATE/255*buff),roam=Math.min(1,c.ROAMING.CATCH*buff);
 const rotomForms={479:'rotom-tv',47901:'rotom-heat',47902:'rotom-wash',47903:'rotom-frost',47904:'rotom-fan',47905:'rotom-mow'};
 const rotom=(T.STORY.CHAPTERS||[]).flatMap((ch,chapter)=>(ch.steps||[]).filter(x=>x.kind==='static'&&rotomForms[x.id]===x.once).map(x=>({chapter,step:x})));
 const tv=rotom.filter(x=>x.step.id===479),r=tv.length===1?tv[0]:null,baseRotom=r?Math.min(c.CAPTURE_MAX*buff,r.step.rate/255*buff):null;
 const phase=T.DAYTIME?.phase?.().key;
 function rotomAvailability({chapter,step:x}){
  const unlocked=s.adv?.unlocked>=chapter&&T.STORY.regionOf(chapter)?.open===true&&!s.link,onceUsed=!!s.adv?.gifts?.[x.once],caught=!x.caught||x.caught.every(id=>s.dex?.[id]);
  let weather=null;try{if(x.skies)weather=T.WEATHER?.current?.({name:x.name,bg:x.bg,fallback:x.fallback,scene:x.scene,indoor:x.indoor,climate:x.climate,habitat:x.habitat,loot:x.loot,ch:chapter});}catch{}
  const eligible=unlocked&&!onceUsed&&caught&&(!x.night||phase==='night')&&(!x.day||phase!=='night')&&(!x.skies||x.skies.includes(weather))&&!x.needs&&!x.after;
  return {unlocked,onceUsed,night:phase==='night',eligible:!!eligible,weather,chance:x.chance??1};
 }
 const options=[],add=(key,label,prob,extra={})=>{if(probability(prob))options.push({key,label,prob,...extra});};
 add('daily','每日团闪',c.RAID.CATCH,{base:true});add('mega','Mega团',c.ELITE.CHROMA.CATCH,{base:true});add('world','阿尔宙斯',c.WORLDBOSS.CATCH,{base:true});add('elite','精英异色',c.ELITE.CHROMA.CATCH,{base:true});add('normal','普通神兽',baseNormal,{base:true});add('roam','游走神兽',roam,{base:true,masterBall:g.itemCount('master-ball')>0});add('rotom','洛托姆静态',baseRotom,{base:true,chapter:r?.chapter,id:479,once:'rotom-tv',...(r?rotomAvailability(r):{})});
 for(const item of rotom){const x=item.step;if(x.id===479||rotom.filter(o=>o.step.id===x.id).length!==1)continue;add('rotom:'+x.once,'固定遭遇',Math.min(c.CAPTURE_MAX*buff,x.rate/255*buff),{id:x.id,foe:x.id,chapter:item.chapter,once:x.once,...rotomAvailability(item)});}
 if(options.length<6)throw Error('原生捕获率待核实');
 // 额外神兽仅作手选只读垫刀规划：真实概率、保底增量和活动截止，绝不授予自动出发。
 const padRisk=(id,foe,chroma,mega,p,world=null)=>{try{
   const z=T.LegendZones.get(id),tries=mega?(chroma?s.elite?.[id]?.cx?.tries:s.elite?.[id]?.mc?.tries):!chroma&&!world?s.legTries?.[foe]:0,pity=mega?c.MEGA_RAID?.PITY:!chroma&&!world&&(g.DEX[foe]?.legendary||g.DEX[foe]?.mythical)?c.LEGEND_PITY:null;
   const growth=pity?Math.max(0,pity.STEP*(mega?1:buff)):0,from=pity?.FROM??0,cap=mega||chroma||world?1:Math.min(1,c.CAPTURE_MAX*buff),count=Number.isSafeInteger(tries)&&tries>=0?tries:0;
   const stage=chroma?6:mega?7:0,team=s.eventTeams?.['zone:'+id],history=(T.LegendZones.histOf?.(id,stage)||[]).map(x=>x.t).filter(x=>Number.isFinite(x)&&x>0),end=world?.captureEnd??(mega?T.MegaRaid.weekEnds?.():null);
   const selected=!(mega&&T.MegaRaid.chosen()!==id),open=!!z&&T.STORY.regionUnlocked(z.region,s.adv)===true;
   const ownTeam=Array.isArray(team)&&team.length>0&&team.length<=6&&new Set(team).size===team.length&&team.every(uid=>typeof uid==='string'&&!/^[fct]:/.test(uid)&&s.mons.some(m=>m.uid===uid&&!m.lent&&g.can(m,'zone',id)===null))&&!s.teamAway?.['zone:'+id]?.length;
   const ready=selected&&open&&ownTeam&&g.hasRoom()&&s.adv?.capture?.on!==false&&!s.link;
   return {kind:world?'world':mega?'mega':chroma?'elite':'normal',p,tries:count,from,growth,cap,stage,ready,historyMs:history.length?Math.min(...history):null,end:Number.isFinite(end)?end:null,reason:!open?'原生地区未开放':!selected?'不是已选择的本周 Mega':!ownTeam?'未保存合格自有队伍':!ready?'原生条件待核对':''};
 }catch{return null;}};
 const categories=options.filter(o=>o.base);
 // 只使用当前可核实的真实目标；不可用或未同步的活动不伪造具体捕获率。
 try{for(const row of catchableList()){
   if(!(row.chroma||row.normal)||!Number.isSafeInteger(row.foe)||!g.DEX[row.foe])continue;
   let p;
   if(row.megaZone)p=T.MegaRaid.odds(row.id,row.chroma);
   else if(row.chroma)p=c.ELITE.CHROMA.CATCH;
   else {
     const copy=JSON.parse(JSON.stringify(s)),z=T.LegendZones.get(row.id);
     if(!z||!Number.isFinite(z.level))continue;
     copy.adv={...copy.adv,zone:{id:row.id,foe:row.foe,level:z.level},battle:null,event:null,league:null,tower:null};
     p=g.sandbox(copy,()=>T.Adventure.catchProb(T.Adventure.catchCtx({id:row.foe,level:z.level,shiny:false})));
   }
   add('zone:'+row.id+':'+row.foe+':'+Number(row.chroma),row.chroma?'精英异色':row.megaZone?'Mega团':'普通神兽',p,{id:row.id,foe:row.foe,chroma:row.chroma,megaZone:row.megaZone,region:row.region,padRisk:padRisk(row.id,row.foe,row.chroma,row.megaZone,p)});
 }}catch{/* 具体目标独立核验失败，保留已核实类别 */}
 try{await T.Raids.sync?.();if(T.Raids.ready?.()===true&&T.Raids.unlocked?.()===true){const date=T.Raids.dateKey(),regs=T.Raids.regions?.()||[];for(const value of regs){const reg=typeof value==='string'?value:value?.key;if(!reg)continue;const id=T.Raids.bossOn(reg,date);if(!Number.isSafeInteger(id)||id<=0||T.Raids.done(reg,date,id))continue;add('raid:'+reg+':'+date+':'+id,'每日团闪',T.Raids.pityReady(reg,date)===true?1:c.RAID.CATCH,{id,foe:T.Raids.formOf(id,reg,date)||id,region:reg,date,pity:T.Raids.pity(reg,date),pityLimit:c.RAID.PITY});}}}catch{}
 // 普通游走只能等待自然遭遇：不调用会重新随机生成位置的 Roaming.update/here。
 try{const snapshot=JSON.parse(currentSave),originalRoam=snapshot?.roam,masterBall=Number.isSafeInteger(snapshot?.items?.['master-ball'])&&snapshot.items['master-ball']>0;for(const z of T.LegendZones.ROAM_ZONES||[]){const id=z.id,at=originalRoam?.at?.[id],cap=s.adv?.capture||{};
   if(T.LegendZones.state(z)!=='done'&&T.Roaming.free(id)===true&&cap.on!==false&&g.hasRoom()&&(!['new','missing'].includes(cap.target)||!g.ownsHere(id)||g.fitsFamily({id},z.region))){
    const spot=Number.isSafeInteger(at?.ch)&&at.until>g.time()&&at.ch<=s.adv?.unlocked&&T.STORY.regionOf(at.ch)?.key===z.region?{chapter:at.ch,chapterName:T.STORY.CHAPTERS[at.ch]?.name||null,until:at.until}:{};
    add('roam:'+id,'游走神兽（自然遭遇）',masterBall?1:roam,{id,foe:id,region:z.region,roaming:true,masterBall,...spot});
   }
   const foe=T.LegendZones.chromaFoe(z);if(Number.isSafeInteger(foe)&&foe>0&&T.LegendZones.eliteOpen(z)===true&&T.LegendZones.chromaStage(id,foe)===2&&!options.some(o=>o.key==='zone:'+id+':'+foe+':1'))add('zone:'+id+':'+foe+':1','游走神兽异色挑战',c.ELITE.CHROMA.CATCH,{id,foe,chroma:true,region:z.region,padRisk:padRisk(id,foe,true,false,c.ELITE.CHROMA.CATCH)});
 }}catch{}
 try{const w=T.WorldBoss.state();if(T.WorldBoss.catchable(w)===true)add('world:'+w.n,'阿尔宙斯',c.WORLDBOSS.CATCH,{id:493,foe:493,edition:w.n,padRisk:padRisk(493,493,false,false,c.WORLDBOSS.CATCH,w)});if(w.phase==='capture'&&w.second?.fallAt&&T.LegendZones.eliteOpen(T.LegendZones.get(493))===true&&T.LegendZones.chromaStage(493)===2){const foe=T.WorldBoss.shinyId(w);if(Number.isSafeInteger(foe)&&foe>0)add('world:'+w.n+':shiny:'+foe,'阿尔宙斯异色',c.ELITE.CHROMA.CATCH,{id:493,foe,chroma:true,edition:w.n,padRisk:padRisk(493,foe,true,false,c.ELITE.CHROMA.CATCH,w)});}}catch{}
 try{const a=s.adv,z=a?.zone;if(z&&!z.won&&!z.riddle&&!z.mch&&(!z.elite||z.chroma===2||z.mcap===true)&&g.DEX[z.foe||z.id]){
  const foe=z.foe||z.id,mega=isMegaZone(z.id),world=z.id===493;
  const p=mega?T.MegaRaid.odds(z.id,!!z.chroma):world?c.WORLDBOSS.CATCH:z.chroma?c.ELITE.CHROMA.CATCH:T.Adventure.catchProb(T.Adventure.catchCtx({id:foe,level:z.level,shiny:false}));
  add('active:'+z.id+':'+foe,'当前捕获战',p,{id:z.id,foe,active:true,megaZone:mega,chroma:!!z.chroma});
 }}catch{}
 if(g.S!==s||bossCounter(s)!==K)throw Error('只读捕获预测改变了原生依据');
 const draws=[];for(let k=K+1;k<=K+horizon;k++){const rolls=[0,1,2,3].map(i=>g.fixedRoll('bosscatch',k,i));if(rolls.some(r=>!Number.isFinite(r)||r<0||r>=1))throw Error('首领固定随机流待核实');draws.push(Math.max(...rolls));}
 return {start:K,next:K+1,horizon,options,draws,counts:Object.fromEntries(categories.map(o=>[o.key,draws.filter(r=>r<Math.pow(o.prob,.25)).length])),masterBall:g.itemCount('master-ball')>0};
}
// 只在独立模拟线程按已保存阵容测少量原生实际首领投球，绝不执行玩家游戏的动作。
async function bossPadPace({key}={}){
 const forecast=await bossForecast({horizon:1}),o=forecast.options.find(x=>x.key===key),g=T.Game,s=g.S,tick=s.lastTick;
 if(!o||!Number.isSafeInteger(tick)||!Number.isSafeInteger(s.stats?.throws)||s.link||s.adv?.zone||s.adv?.event||s.adv?.tower||s.adv?.league)throw Error('当前快照无法安全试算来源');
 const raid=key.startsWith('raid:'),rotom=key==='rotom'||key.startsWith('rotom:');
 if(raid){const team=s.eventTeams?.['raid:'+o.region];if(!Array.isArray(team)||!team.length||!team.every(uid=>s.mons.some(m=>m.uid===uid&&!m.lent))||T.Raids.lentOf(o.region)?.length||T.Raids.block(o.region)!=null)throw Error('没有可核实自有团闪队伍');}
 else if(rotom){if(o.eligible!==true||!s.team?.length||!s.team.every(uid=>s.mons.some(m=>m.uid===uid&&!m.lent)))throw Error('洛托姆条件或自有队伍未核实');}
 else if(!o.padRisk?.ready)throw Error('没有可核实自有神兽队伍');
 const start=forecast.start,throws=s.stats.throws,deadline=o.padRisk?.end,span=Math.min(900000,Number.isFinite(deadline)?deadline-tick-1000:Infinity,nextParisDay(tick)-tick-1000),begun=Date.now();
 if(!(span>15000))throw Error('原生剩余时间不足');
 const entry=raid?T.Adventure.startRaid(o.region):rotom?T.Adventure.setChapter(o.chapter):T.Adventure.startZone(o.id,o.chroma?6:o.megaZone?7:undefined);
 if(entry!==true||bossCounter(s)!==start||s.stats.throws!==throws)throw Error('原生隔离试算出发无法核实');
 if(rotom){const nodes=s.adv.nodes||[];if(!nodes.some(n=>n.type==='static'&&n.id===o.id&&n.once===o.once)||nodes.some(n=>n.type==='static'&&(n.id!==o.id||n.once!==o.once)||n.roamer))throw Error('本次洛托姆副本包含其他固定/游走遭遇');}
 else if(raid?!(s.adv.event?.raid&&s.adv.event.reg===o.region&&s.adv.event.id===o.id):s.adv.zone?.id!==o.id||s.adv.zone?.foe!==o.foe)throw Error('原生试算目标与预测不符');
 runtime.clock.raidTime=tick+span;
 try{
  const sim=T.Adventure.offline(span),times=[];let failed=0,steps=0,priorDefeats=0;
  for(;steps<15000&&Date.now()-begun<1500&&!sim.done&&!sim.failed;steps++){
   const bossFight=s.adv?.battle?.enemies?.some(m=>m.id===(o.foe||o.id)),beforeRetries=s.adv?.zone?.tries||1;sim.run(0);const n=bossCounter(s)-start,elapsed=elapsedFromProgress(span,sim.progress),defeats=sim.sum?.defeats||0;
   if(n!==s.stats.throws-throws&&!rotom||n<times.length||n>times.length+1)throw Error('首领投球序号与试算实际投球不一致');
   if(defeats>priorDefeats&&bossFight)failed+=defeats-priorDefeats;else if(!raid&&!rotom&&n===times.length&&(s.adv?.zone?.tries||1)>beforeRetries)failed+=(s.adv.zone.tries||1)-beforeRetries;priorDefeats=defeats;
   if(n>times.length)times.push(elapsed);
   if(times.length>=3||raid&&!s.adv.event||!raid&&!rotom&&!s.adv.zone||rotom&&s.adv.gifts?.[o.once])break;
  }
  if(sim.failed)throw Error('原生来源副本试算失败');
  const interval=times.length>1?(times.at(-1)-times[0])/(times.length-1):times[0],samples=times.length+failed;
  return {key,K:start,samples:times.length,msPerK:Number.isFinite(interval)&&interval>0?interval:null,failedFights:failed,bossSamples:samples,failureRate:samples?failed/samples:null,firstMs:times[0]??null,steps,elapsedMs:elapsedFromProgress(span,sim.progress),complete:times.length>=3||sim.done,simulated:true};
 }finally{runtime.clock.raidTime=null;}
}
function isMegaZone(id){return !!T.LegendZones.MEGA_ZONES?.some(x=>+x.id===id)}
// 新版本 boss() 是每周组代表；以实际可选组和原生已选择目标核对，不自动代选。
function megaMember(id){
 const m=T.MegaRaid;
 if(typeof m?.bosses==='function'){
   const ids=m.bosses();return Array.isArray(ids)&&ids.length>0&&ids.every(x=>Number.isSafeInteger(x)&&isMegaZone(x))&&new Set(ids).size===ids.length&&ids.includes(id)
 }
 return m?.boss?.()===id
}
function megaSelected(id){return megaMember(id)&&(typeof T.MegaRaid.chosen!=='function'||T.MegaRaid.chosen()===id)}
function worldChromaRecord(t,s){
 return s.elite?.[t.foe]?.cx
}
function worldChromaContext(t,s,tick){
 const f=s.wb?.fight,w=T.WorldBoss?.state?.(tick),z=s.adv?.zone;
 if(t.worldChroma!==true||t.kind!=='zone'||t.id!==493||!t.chroma||!Number.isSafeInteger(t.edition)||t.edition<=0||
   !Number.isSafeInteger(t.secondFall)||t.secondFall<=0||f?.n!==t.edition||f.s2!==t.secondFall||
   w?.phase!=='capture'||w.n!==t.edition||w.second?.fallAt!==t.secondFall||
   T.WorldBoss.shinyId?.(w)!==t.foe||z?.id!==493||z.foe!==t.foe||z.chroma!==2||!w.captureEnd||
   JSON.stringify(f.types??null)!==JSON.stringify(t.types??null)||JSON.stringify(w.second.types??null)!==JSON.stringify(t.types??null))
   throw Error('阿尔宙斯后续异色场次或形态待核实')
 return w
}
function worldChromaMon(t,m){
 return m?.id===t.foe&&m.shiny===true&&
   (Array.isArray(t.types)?JSON.stringify(m.wbt)===JSON.stringify(t.types):m.wbt==null)
}
function captured(t){
 if(t.kind==='raid')return !!T.Raids.done(t.reg,t.date,t.id)
 if(t.kind==='world')return T.Game.S.wb?.caught===t.edition
 if(t.id===493&&t.chroma){
   const s=T.Game.S,r=worldChromaRecord(t,s);
   return t.worldChroma===true&&r?.ed===t.edition&&Number.isFinite(r.caught)&&typeof r.uid==='string'&&
     s.mons?.filter(m=>m.uid===r.uid).length===1&&s.mons.some(m=>m.uid===r.uid&&worldChromaMon(t,m))
 }
 if(t.mega){const L=T.Game.S?.elite?.[t.id];return !!(L?.mc?.caught||L?.got?.[1]==="capture")}
 // 原生普通神兽按确切形态的图鉴及真实持有判定，旧图鉴或其他形态的区域完成不等于本次捕获。
 if(t.normal||(!t.chroma&&!t.elite)){
   const S=T.Game.S||{},foe=+(t.foe||t.id)
   if(!S.dex?.[foe])return false
   if(typeof T.Game.owns!=='function')throw Error('当前版本无法核对普通神兽实际持有状态')
   return T.Game.owns(foe)===true
 }
 return T.LegendZones.chromaStage(t.id,t.foe||undefined)===3
}
function windowOf(t,s){
 const tick=s.lastTick,z=s.adv?.zone,r=s.adv?.event
 if(t.kind==='raid'){
   if(!r?.raid||r.fete||+r.id!==t.id||r.reg!==t.reg||r.date!==t.date||T.Raids.dateKey(tick)!==t.date)throw Error('每日团体战已变化或跨日')
   return {end:T.Raids.nextDay(tick),label:'每日异色团体战 · '+t.reg}
 }
 if(t.kind==='zone'&&[t.normal,t.mega,t.chroma].filter(Boolean).length>1)throw Error('捕获目标阶段矛盾，请重新核对')
 if(+z?.id!==t.id)throw Error('关卡已变化')
 if(t.foe&&+(z.foe||z.id)!==+t.foe)throw Error('神兽形态已变化')
 if(t.kind==='world'){
   const f=s.wb?.fight,w=T.WorldBoss.state(tick)
   if(t.id!==493||f?.n!==t.edition||f.fallAt!==t.fall||w.phase!=='capture'||w.n!==t.edition||!w.captureEnd)throw Error('未确认阿尔宙斯捕获窗口')
   return {end:w.captureEnd,label:'阿尔宙斯 · 第 '+t.edition+' 期'}
 }
 /* v4.5.3：普通神兽捕获战（无 elite / 无 chroma）——每次击倒扔精灵球，次数不限，只捕获一次 */
 if(t.normal||(!t.mega&&!t.chroma&&!z.mcap&&!z.elite&&!z.chroma)){
   if(z.elite||z.chroma||z.mcap||z.mega||z.mch||z.riddle||z.won)throw Error('已离开普通神兽捕获阶段，请重新核对')
   return {end:null,label:'传说神兽捕获'}
 }
 if(t.mega||z.mcap){
   if(t.chroma||z.chroma||!z.mcap||z.won)throw Error('未进入超级团战捕获阶段')
   if(!T.LegendZones.MEGA_ZONES?.some(x=>+x.id===t.id))throw Error('不是传说超级团体战')
   if(!T.MegaRaid.today(tick))throw Error('传说超级团体战当前未开放')
   if(!megaSelected(t.id))throw Error('本周超级团战规则缺失或目标已轮换，请返回游戏加载规则后重试')
   return {end:T.MegaRaid.weekEnds(tick),label:'传说超级团体战 · 普通'}
 }
 if(+z.chroma!==2)throw Error('未进入异色捕获阶段')
 if(t.id===493){
   const w=worldChromaContext(t,s,tick)
   return {end:w.captureEnd,label:'阿尔宙斯后续异色 · 第 '+t.edition+' 期'}
 }
 if(T.LegendZones.MEGA_ZONES?.some(x=>+x.id===t.id)){
   if(!T.MegaRaid.today(tick))throw Error('传说超级团体战当前未开放')
   if(!megaSelected(t.id))throw Error('本周超级团战规则缺失或目标已轮换，请返回游戏加载规则后重试')
   return {end:T.MegaRaid.weekEnds(tick),label:'传说超级团体战 · 异色'}
 }
 return {end:null,label:'异色神兽'}
}
