  function damageMeter(team){
    const totals=team.map(()=>0),sources=new Map(),seen=new WeakSet()
    const entered=team.map(()=>0),fallen=team.map(()=>0)
    function mark(uid,ko=false){
      const i=team.indexOf(uid)
      if(i<0)return
      entered[i]=1
      if(ko)fallen[i]=1
    }
    let dotDamage=0
    function record(events){
      for(const e of events){
        if(!e||typeof e!=='object'||seen.has(e))continue
        seen.add(e)
        if(e.type==='allyKo')mark(e.uid,true)
        if(e.side==='ally'&&['send','attack','status'].includes(e.type))mark(e.uid)
        if(e.type==='attack'&&e.side==='enemy')mark(e.target)
        if(e.type==='battleStart'&&Array.isArray(e.allies))for(const x of e.allies)mark(x?.uid??x)
        let slot
        if(e.type==='battleStart')sources.clear()
        if(e.type==='attack'&&e.side==='ally'){
          slot=team.indexOf(e.uid)
          if(e.inflict==='burn'||e.inflict==='poison')sources.set(e.target,slot)
        }else if(e.type==='status'&&e.what==='hurt'&&e.side==='enemy'){
          slot=sources.get(e.uid)
          if(slot>=0&&Number.isFinite(e.damage)&&e.damage>0)dotDamage+=e.damage
        }
        if(slot>=0&&Number.isFinite(e.damage)&&e.damage>0)totals[slot]+=e.damage
      }
    }
    return {record,totals,entered,fallen,get dotDamage(){return dotDamage}}
  }

// Temporary eligibility applies only to the worker's game instance.
function trialRules(id,tier,mega,capture){
  const l=T.LegendZones, stage=l.chromaStage
  if(tier===6&&typeof stage!=='function')throw Error('游戏版本没有异色关卡接口')
  const allowed=(_,tier)=>T.CONFIG.ELITE?.TIERS?.includes(tier)??false
  const rules={eliteOpen:Boolean,eliteCan:allowed,leagueOpen:()=>true,leagueCan:allowed,
    chromaStage(key,...rest){
      const actual=stage.call(this,key,...rest)
      return +key===id&&![1,2].includes(actual)?1:actual
    }}
  if(tier!==6)delete rules.chromaStage
  if(mega){
    rules.eliteCan=(z,t)=>+t===tier||allowed(z,t)
    if(tier===6)rules.chromaStage=function(key,...rest){
      return +key===id?1:stage.call(this,key,...rest)
    }
  }
  if(tier===6&&capture!=null)rules.chromaStage=function(key,...rest){
    return +key===id?(capture?2:1):stage.call(this,key,...rest)
  }
  if(l.shut)rules.shut=()=>false
  const previous=Object.getOwnPropertyDescriptors(l)
  // The new game requires the initial capture before Mega tiers 1–6.
  // Only the isolated worker sees this assumption, and only for this raid.
  const raid=mega&&T.MegaRaid
  const original=raid&&Object.getOwnPropertyDescriptor(raid,'capDone')
  // New Mega raids keep tier 6 open only during the shiny capture stage.
  // The scoring objective (clear vs capture) remains independent.
  if(tier===6&&typeof original?.value==='function'){
    rules.chromaStage=function(key,...rest){
      return +key===id?2:stage.call(this,key,...rest)
    }
  }
  let simulated=false
  const restore=()=>{
    if(simulated)Object.defineProperty(raid,'capDone',original)
    for(const k of Object.keys(rules)){
      if(previous[k])Object.defineProperty(l,k,previous[k])
      else delete l[k]
    }
  }
  try{
    Object.assign(l,rules)
    if(typeof original?.value==='function'&&!raid.capDone(id)){
      raid.capDone=function(key,...rest){
        return +key===id||original.value.call(this,key,...rest)
      }
      simulated=true
    }
  }catch(e){restore();throw e}
  return restore
}

// Reuse base stats only within one battle. Status stages, crits, weather
// and attack rolls remain in the game's damage routine.
function cacheBattleStats(g){
  const original=g.statsOf,descriptor=Object.getOwnPropertyDescriptor(g,'statsOf')
  if(!descriptor?.writable||typeof original!=='function')return null
  const memo=new WeakMap()
  g.statsOf=function(m,...args){
    if(!m||args.length||!g.S.adv?.zone||!g.S.adv.battle)return original.call(this,m,...args)
    const hit=memo.get(m)
    if(hit&&hit.id===m.id&&hit.level===m.level&&hit.rank===m.rank&&hit.shiny===m.shiny&&
       hit.mult===m.statMult&&hit.taste===m.taste&&hit.foe===m.foe)return {...hit.stats}
    const stats=original.call(this,m)
    memo.set(m,{id:m.id,level:m.level,rank:m.rank,shiny:m.shiny,mult:m.statMult,taste:m.taste,foe:m.foe,stats:{...stats}})
    return stats
  }
  return ()=>{g.statsOf=original}
}
function moveTable(g){
  const pairs=new WeakMap()
  let time,period
  return (m,other,mult)=>{
    const adv=g.S.adv
    if(!adv?.battle||!adv.zone||!m||!other)return
    const now=g.now()
    if(time!==now){
      time=now
      period=T.DAYTIME.phase().key+':'+T.WEATHER.slot()
    }
    const node=adv.nodes?.[adv.node]
    let plan=pairs.get(m)
    if(!plan||plan.other!==other||plan.status!==m.status||plan.defender!==other.status||
      plan.id!==m.id||plan.target!==other.id||plan.period!==period||plan.node!==node||
      plan.mult!==mult||plan.level!==m.level||plan.foeLevel!==other.level){
      plan={other,status:m.status,defender:other.status,id:m.id,target:other.id,period,node,mult,level:m.level,foeLevel:other.level}
      pairs.set(m,plan)
    }
    return plan
  }
}
function fight(id,team,clock,tier,fast,summary){
  const {Game:g,Adventure:a,CONFIG:c}=T
  g.S.eventTeams={...g.S.eventTeams,['zone:'+id]:team.slice()}
  if(clock.raidTime!=null)g.setClock?.(clock.raidTime)
  if(fast)clock.fastBattle=g.S.adv||true
  const start=()=>a.startZone(id,tier)
  if(!start())throw Error('模拟无法进入所选层级')
  const epoch=clock.raidTime??Date.now(),stepMs=c.ACTION_MS/Math.max(1,a.speed())
  // The public getter runs chapter setup. Use the live adventure only when
  // this game build exposes that same object. Re-read after each step.
  const direct=!!g.S.adv&&a.state===g.S.adv
  if(fast&&direct){
    clock.fastBattle=g.S.adv
    if(clock.knownStats&&T.DAYTIME?.phase&&T.WEATHER?.slot&&g.now)clock.moves=moveTable(g)
  }
  const state=()=>direct&&g.S.adv||a.state
  const meter=summary?null:damageMeter(team)
  const losses=summary?team.map(()=>0):meter.fallen
  let boss,maximum=0,hp,won=false,closures=0
  for(let turn=0;turn<400;turn++){
    const p=state().pending
    if(p?.type==='gift')a.chooseGift((p.gift?.items||p.gift?.choices||[])[0])
    if(p&&state().pending)throw Error('关卡等待手动选择，无法完成模拟')
    g.setClock?.(epoch+turn*stepMs)
    clock.time+=c.ACTION_MS
    a.addTime(c.ACTION_MS)
    const events=a.step()||[]
    meter?.record(events)
    for(const e of events){
      if(summary&&e.type==='allyKo'){
        const i=team.indexOf(e.uid)
        if(i>=0)losses[i]=1
      }
      if(e.type==='battleStart'&&(e.kind==='static'||e.enemy?.id===id)){
        boss=e.enemy||{}
        hp=boss.hp
        try{maximum=g.maxHp(boss)||hp}catch{maximum=hp}
      }
      const matches=boss&&(!boss.uid||boss.uid===(e.enemy?.uid??e.uid))
      if((boss&&e.type==='capture'&&e.zone)||e.type==='eliteWin'||(e.type==='enemyKo'&&matches))won=true
      if(e.type==='fled'&&matches&&e.enemy)hp=e.enemy.hp
      if(['zoneLoop','zoneDone','legendFled','eliteDone'].includes(e.type)){
        const fraction=maximum&&hp!=null?Math.min(1,Math.max(0,1-hp/maximum)):0
        return {won,elapsed:(turn+1)*stepMs,fraction:won?1:fraction,meter,losses}
      }
      if(['zoneShut','zoneOver'].includes(e.type)&&++closures>=3)throw Error('模拟关卡已关闭')
    }
    if(!state().zone&&!start())break
  }
  throw Error('模拟未能在 400 步内结束')
}

function simulate(args,runtime,save){
  const id=Number(args.id),team=args.team
  if(!(args.mega?[1,2,3,4,5,6]:[6]).includes(args.tier)||!team?.length||team.length>6)throw Error('层级或队伍无效')
  const attempts=Math.min(200,Math.max(4,Math.floor(args.runs||40)))
  prepareTrial(args)
  const g=T.Game, state=g.S
  // Only the worker's battle snapshot is reduced. Roster scoring, eligibility,
  // move choices and training use the complete BOX. Preserve dex and progress.
  if((args.mode==='box'||args.mode==='train')&&!args.preflight){
    const selected=new Set(team)
    const active=state.mons.filter(m=>selected.has(m.uid))
    if(active.length!==team.length)throw Error('缺少出场成员，请重新同步')
    state.mons=active
    for(const m of active)if(g.isMine&&!g.isMine(m))throw Error('出场成员状态无效')
  }
  const rewind=snapshotReader(state,!args.preflight&&runtime.clock.knownStats)
  let lastWins=0,wins=0,winMs=0,time=0,loss=0,dotDamage=0
  const damage=team.map(()=>0),entered=team.map(()=>0),fallen=team.map(()=>0)
  for(let i=0;i<attempts;i++){
    if(i){
      if(rewind&&g.S===state){
        rewind()
      }else{
        runtime.restore(save)
        prepareTrial(args)
      }
    }
    const restore=trialRules(id,args.tier,args.mega,args.capture)
    const resetStats=!args.preflight&&runtime.clock.knownStats&&cacheBattleStats(g)
    try{
      const {won,elapsed,fraction,meter,losses}=fight(id,team,runtime.clock,args.tier,!args.preflight,args.summary&&!args.preflight)
      wins+=Number(won)
      time+=elapsed
      if(won)winMs+=elapsed
      loss+=fraction
      let lost=0
      for(let j=0;j<losses.length;j++){fallen[j]+=losses[j];lost+=losses[j]}
      if(won&&team.length>1&&lost===team.length-1)lastWins++
      if(!meter)continue
      dotDamage+=meter.dotDamage
      meter.totals.forEach((v,j)=>{damage[j]+=v;entered[j]+=meter.entered[j]})
    }finally{
      if(resetStats)resetStats()
      runtime.clock.moves=null
      runtime.clock.fastBattle=null
      restore()
      g.setClock?.(null)
    }
  }
  const result={attempts,fallen,lastWins,winMs,winRate:wins/attempts,avgMs:time/attempts,bossDmg:loss/attempts}
  return args.summary&&!args.preflight?result:{...result,dotDamage,damage,entered}
}
