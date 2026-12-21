  function prepareLab(args) {
    const g=T.Game, S=g.S;
    S.buffs={};
    const changes=new Map();
    if(args.mode==='box')return changes;
    const LZ=typeof T==='undefined'?null:T.LegendZones;
    const ownedShiny=new Set(S.mons.filter(m=>m.shiny).map(m=>+m.id));
    const available=args.plan?ownedShiny:new Set(ownedShiny);
    const allow=z=>{
      if(!z||z.wb||z.noElite)return;
      for(const id of z.forms?.length?z.forms:[z.id])available.add(+id);
    };
    if(!args.plan&&(LZ?.chromaOn?.()??T.CONFIG.ELITE?.CHROMA?.ON)){
      for(const z of [...(LZ?.ZONES||[]),...(LZ?.ROAM_ZONES||[])])allow(z);
    }
    // A previewable raid does not establish that its shiny reward is obtainable.
    const raidForms=args.mode==='dex'&&!args.plan?new Set((LZ?.MEGA_ZONES||[]).flatMap(z=>[+z.id,...(z.forms||[]).map(Number)])):null
    const targetId=+(args.zone??args.id)
    const zone=raidZone(LZ,targetId,args.mega)
    const rank=Math.min(5,args.tier||5)
    const foe={id:(zone&&LZ.eliteFoe?.(zone))||targetId,boss:true,level:T.CONFIG.MAX_LEVEL||100,rank,elite:rank}
    const weather=T.CONFIG.WEATHER?.TYPES?.[zone?.weather]?.damage
    function buildTaste(m,pair){
      if(!pair){
        const hit=matchupHits(m,foe,weather)
        const up=hit.atk>=hit.spa?'atk':'spa'
        pair=[up,up==='atk'?'spa':'atk']
      }
      const [up,h]=pair,valid=['atk','spa','def','spd','spe']
      if(up===h||!valid.includes(up)||!valid.includes(h))throw Error('方块属性无效')
      return {h,up:{[up]:25},sw:{},n:25}
    }
    const profile=id=>{
        if(raidForms?.has(+id)&&!ownedShiny.has(+id))return null
        const base=T.FORMS?.isMega?.(+id)?T.FORMS.baseOf(+id):g.speciesOf({id})||id;
        if((g.isLegend(id)||g.isLegend(base))&&!(args.plan?ownedShiny:available).has(+id))return null;
        const m=g.makeMon(id,100,{shiny:true});
        if(!m.shiny)return null;
        m.rank=5;
        delete m.ban;
        delete m.taste;
        return m;
    };
    if(args.mode==='dex'){
      const ids=args.team ? args.team.map(u=>Number(u.slice(4))) : Object.keys(g.DEX).map(Number).filter(id=>id>0 && g.DEX[id]);
      // The game caches owned UIDs by roster length. Invalidate even if both rosters have six.
      S.mons=[];
      g.isMine?.({uid:'dex:reset'});
      S.mons=ids.map((id,i)=>{
        const m=profile(id);
        if(!m)return null;
        m.uid='dex:'+id;
        return m;
      }).filter(Boolean);
      if(args.team && S.mons.length!==ids.length)throw Error('该形态没有可用的闪光获取途径');
      for(const [i,m] of S.mons.entries()){
        if(g.isMine&&!g.isMine(m))throw Error('虚拟队员未能使用 BOX 闪光加成');
        m.taste=buildTaste(m,args.tastes?.[i])
        m.hp=g.maxHp(m);
      }
    }else if(args.mode==='train'){
      const selected=new Set([].concat(args.train??[]));
      const profiles=new Map();
      for(const m of S.mons){
        if(args.team&&(!selected.has(m.uid)||!args.team.includes(m.uid)))continue;
        // All non-shiny members fight only as saved.
        if(!m.shiny)continue;
        if(!profiles.has(m.id))profiles.set(m.id,profile(m.id));
        const goal=profiles.get(m.id);
        if(!goal)continue;
        const pair=args.tastes?.[args.team?.indexOf(m.uid)]
        const candidate={...goal,uid:m.uid,ban:m.ban}
        const target=buildTaste(candidate,pair)
        const stat=Object.keys(target.up)[0],t=m.taste;
        const matches=t?.h===target.h&&t?.up?.[stat]===25&&t.n===25&&!Object.keys(t.sw||{}).length;
        if(m.level===100&&m.rank===5&&m.shiny&&matches)continue;
        changes.set(m.uid,stat);
        Object.assign(m,{level:100,rank:5,taste:structuredClone(target)});
        m.hp=g.maxHp(m);
      }
    }
    return changes;
  }

  function raidZones(l){
    const unique=new Map()
    for(const z of [...(l.ZONES||[]),...(l.ROAM_ZONES||[])]){
      if(!z?.id)continue
      const prior=unique.get(+z.id)
      if(!prior||((prior.noElite||prior.wb)&&!z.noElite&&!z.wb))unique.set(+z.id,z)
    }
    return [...unique.values()]
  }

  function raidZone(l,id,mega){
    return mega?l.MEGA_ZONES?.find(z=>+z.id===+id):
      l.get?.(+id)||l.ROAM_ZONES?.find(z=>+z.id===+id)||l.ZONES?.find(z=>+z.id===+id)
  }

  async function rcEliteList() {

    const G = T.Game, S = G.S, LZ = T.LegendZones, C = T.CONFIG;
    if (!LZ) return { error: '这个版本的游戏里找不到神兽区域模块（LegendZones）' };
    const tiers = ((C.ELITE && C.ELITE.TIERS) || []).slice();
    const list = [];
    const megaZones=LZ.MEGA_ZONES||[]
    for (const z of [...raidZones(LZ),...megaZones]) {
      const mega=megaZones.includes(z)
      const id = z && z.id;
      if (!id) continue;
      let state = null; try { state = LZ.state ? LZ.state(z) : null; } catch (e) { /* 忽略 */ }
      const saved = (S.elite && S.elite[id]) || null;
      const stage = saved ? (+saved.t || 0) : 0;
      let open = false; try { open = !!LZ.eliteOpen(z); } catch (e) { /* 忽略 */ }
      let foe = null; try { foe = LZ.eliteFoe ? LZ.eliteFoe(z) : null; } catch (e) { /* 忽略 */ }
      let best = null; try { best = LZ.eliteBest ? LZ.eliteBest(id) : null; } catch (e) { /* 忽略 */ }
      let chroma = 0; try { chroma = LZ.chromaStage ? LZ.chromaStage(id) : 0; } catch (e) { /* 忽略 */ }
      let shown = false; try { shown = !!(LZ.eliteShown && LZ.eliteShown(z)); } catch (e) { /* 忽略 */ }
      const canTiers = tiers.filter((t) => { try { return !!LZ.eliteCan(z, t); } catch (e) { return false; } });
      const team = ((saved && saved.team) || []).map((m) => m && m.uid).filter(Boolean);
      list.push({
        ...(mega?{mega:true}:{}),id, noElite:!!(z.noElite||z.wb), fixedWeather:z.weather, weatherDamage:C.WEATHER?.TYPES?.[z.weather]?.damage||{}, region: z.region || null, name: z.name || null, zone: z.zone || null,
        level: z.level || C.MAX_LEVEL, state, stage, open, eliteShown: shown, eliteFoe: foe, eliteBest: best, chroma, canTiers,
        team, teamCount: team.length,
      });
    }
    return { zones: list, tiers, elite: C.ELITE || null, chapter: (S.adv && S.adv.chapter) || 0 };
  }

// Score each eligible individual once. Preserve duplicates for training comparisons.
function candidates(args){
  const {Game:g,Adventure:a,CONFIG:c,LegendZones:l,STATUS,FORMS}=T
  const changes=prepareLab(args)
  const zone=raidZone(l,args.zone,args.mega)
  const id=(zone&&l.eliteFoe?.(zone))||+args.zone
  if(!g.DEX[id])throw Error('未找到对应神兽')
  const foe={id,level:args.level||c.MAX_LEVEL,boss:true,rank:args.tier,elite:args.tier}
  const weather=c.WEATHER?.TYPES?.[zone?.weather]?.damage
  const mons=g.allMons(), apart=[...(c.TEAM_APART||[])]
  if(args.megaLimit){
    if(!FORMS?.isMega||!FORMS.baseOf)throw Error('当前游戏无法识别 Mega 对应本体')
    for(const form of new Set(mons.map(m=>+m.id))){
      if(FORMS.isMega(form))apart.push([+FORMS.baseOf(form),[form]])
    }
  }
  const root=id=>FORMS?.isMega?.(+id)?+FORMS.baseOf(+id):+id
  if(args.mega){
    const forms=[...new Set(mons.map(m=>+m.id))].filter(x=>FORMS.isMega(x))
    for(let i=0;i<forms.length;i++)apart.push([forms[i],forms.slice(i+1)])
  }
  const rows=[],parts=new Map(),legends=args.mega?1:c.ELITE?.LEGENDS||1
  for(const m of mons){
    if(args.mega&&root(m.id)===root(id))continue
    if(g.can?.(m,'zone',+args.zone))continue
    if(!args.liveBox)applyStatus(m)
    const types=g.DEX[m.id].types||[]
    const response=g.bestMoveAgainst?.(foe,types)
    const p={...a.counterParts(m,foe)}
    if(weather&&g.bestMoveAgainst){
      const attack=g.bestMoveAgainst(m,g.DEX[id].types)
      const factor=weather[response?.type]??1
      p.value=p.value*(weather[attack?.type]??1)/factor
      p.dot/=factor
      p.para/=factor
    }
    p.para=0
    const effects=new Set(), statusKeys={poison:new Set(),burn:new Set()}
    if(STATUS?.MOVES){
      for(const [level,key] of g.learnOf(m)){
        if(level>m.level||m.ban?.includes?.(key)||c.MOVE_BLACKLIST?.includes(key))continue
        const tag=STATUS.MOVES[key]?.[0]
        if(['poison','burn'].includes(tag)&&STATUS.canGet(foe,tag)){
          if(p.dot>0)effects.add(tag)
          if(T.MOVES?.[key]&&g.movePower(key,m)<=0)statusKeys[tag].add(key)
        }
      }
    }
    const legend=!!g.isLegend(m.id)||!!g.isLegend(root(m.id))
    parts.set(m.uid,{uid:m.uid,...p,legend})
    rows.push({...(args.deep?attackRanks(m,foe,weather):{}),types:[...types],uid:m.uid,id:m.id,level:m.level,rank:m.rank||0,shiny:!!m.shiny,
      mega:!!FORMS?.isMega?.(+m.id),species:g.speciesOf(m)||m.id,legend,bonus:m.shiny?g.shinyStat(m):0,
      tastePct:Math.round(100*(c.TASTES?.CAP??.2)),
      recommended:args.mode==='dex'?Object.keys(m.taste.up)[0]:changes.get(m.uid),
      score:p.value,bossCat:(response||g.mainMove(foe))?.cat,effects:[...effects],statusCount:{poison:statusKeys.poison.size,burn:statusKeys.burn.size},dot:p.dot,para:p.para})
  }
  rows.sort((x,y)=>y.score-x.score)
  const unique=new Map()
  for(const row of rows)if(!unique.has(row.species))unique.set(row.species,parts.get(row.uid))
  let pool=[...unique.values()],team=[]
  function conflicts(x,y){
    return g.teamApart?.(x,y)||apart.some(([base,forms])=>
      (base===+x.id&&forms.includes(+y.id))||(base===+y.id&&forms.includes(+x.id)))
  }
  while(pool.length){
    const picked=a.counterTeam(pool,args.size,legends)
    const members=picked.map(uid=>g.getMon(uid))
    const bad=members.find((x,i)=>members.slice(0,i).some(y=>conflicts(x,y)))
    if(!bad){team=picked;break}
    const next=pool.filter(x=>x.uid!==bad.uid)
    if(next.length===pool.length)break
    pool=next
  }
  return {rows,team,legends,apart,foeHp:g.maxHp(foe),weights:c.STATUS_TEAM,penalty:c.STATUS_PARA_COST}
}

// Attack estimates only seed the search. Actual battles determine the ranking.
function matchupHits(source,target,weather,stats=T.Game.statsOf(source),guard=T.Game.statsOf(target)){
  const {Game:g,Adventure:a,MOVES,CONFIG:c}=T
  const types=g.DEX[source.id].types||[],against=g.DEX[target.id].types||[]
  const score={atk:0,spa:0,moveName:'',power:0,physicalHit:false,specialHit:false}
  for(const [lv,k] of g.learnOf(source)){
    const move=MOVES[k]
    if(!move||lv>source.level||source.ban?.includes(k)||c.MOVE_BLACKLIST?.includes(k))continue
    const phys=move.cat==='phys'
    if(!phys&&move.cat!=='spec')continue
    const stat=phys?'atk':'spa',def=phys?'def':'spd'
    const power=g.movePower(k,source)
    if(!(power>0))continue
    const mult=a.effectiveness(move.type,against)
    const hit=((.4*source.level+2)*power*stats[stat]/Math.max(1,guard[def])/50+2)*
      (g.moveAcc(k,source)/100)*(types.includes(move.type)?1.5:1)*mult*(weather?.[move.type]??1)*
      (c.LEVEL_GAP??1)**(source.level-target.level)
    if(!(hit>0))continue
    score[stat]=Math.max(score[stat],hit)
    if(mult>1)score[phys?'physicalHit':'specialHit']=true
    if(hit>score.power){score.power=hit;score.moveName=move.name||k}
  }
  return score
}

function attackRanks(m,foe,weather){
  const g=T.Game,stats=g.statsOf(m),boss=g.statsOf(foe)
  const out=matchupHits(m,foe,weather,stats,boss)
  const incoming=matchupHits(foe,m,weather,boss,stats)
  const survival=g.maxHp(m)/Math.max(1,incoming.power)
  return {...out,survival,smart:out.power*survival}
}

// One fixed policy for every simulation. Never change damaging moves.
function statusChanges(mon){
  const {Game:g,MOVES,STATUS,CONFIG}=T
  const changes=new Map()
  // learnOf omits banned moves. Inspect the full learnset before restoring DOT.
  for(const [level,key] of g.learnOf(mon.ban?.length?{...mon,ban:[]}:mon)){
    const effect=STATUS?.MOVES?.[key]?.[0]
    if(!effect||level>mon.level||CONFIG.MOVE_BLACKLIST?.includes(key)||!MOVES?.[key]||!(g.movePower(key,mon)<=0))continue
    const enable=effect==='burn'||effect==='poison'
    if(enable===!!mon.ban?.includes(key))changes.set(key,{key,enable})
  }
  return [...changes.values()]
}
function statusOptions(team){
  const mons=new Map(T.Game.S.mons.map(m=>[m.uid,m]))
  return team.map(uid=>statusChanges(mons.get(uid)))
}
function applyStatus(mon){
  const changes=statusChanges(mon)
  if(!changes.length)return
  const ban=new Set(mon.ban||[])
  for(const {key,enable} of changes)if(enable)ban.delete(key);else ban.add(key)
  mon.ban=[...ban]
}
function prepareTrial(args){
  prepareLab(args)
  const selected=new Set(args.team)
  for(const m of T.Game.S.mons)if(!args.liveBox&&selected.has(m.uid))applyStatus(m)
}

// Rates are only for ordering hypotheses. Trials decide the actual recommendation.
function tasteOptions(args){
  prepareTrial(args)
  const {Game:g,LegendZones:l,CONFIG:c,Adventure:a,MOVES}=T
  if(!g.statsOf||!g.learnOf||!MOVES||!a.effectiveness)return []
  const z=raidZone(l,args.id,args.mega)
  const id=l.eliteFoe?.(z||{id:args.id})||args.id
  const tier=Math.min(5,args.tier)
  const foe={id,boss:true,level:c.MAX_LEVEL||100,rank:tier,elite:tier}
  const weather=c.WEATHER?.TYPES?.[z?.weather]?.damage
  const boss=g.statsOf(foe)
  return args.team.map((uid,i)=>{
    if(args.mode==='train'&&!args.train?.includes(uid))return null
    const m={...g.S.mons.find(x=>x.uid===uid)}
    delete m.taste
    const stats=g.statsOf(m),out=matchupHits(m,foe,weather,stats,boss),inc=matchupHits(foe,m,weather,boss,stats)
    const up=out.atk>=out.spa?'atk':'spa',down=up==='atk'?'spa':'atk'
    const cat=g.bestMoveAgainst?.(foe,g.DEX[m.id].types)?.cat
    const defense=cat==='phys'?'def':cat==='spec'?'spd':inc.atk>inc.spa?'def':'spd'
    if(args.offense){
      const dot=g.learnOf(m).some(([level,key])=>{
        if(level>m.level||m.ban?.includes(key)||c.MOVE_BLACKLIST?.includes(key))return false
        const effect=T.STATUS?.MOVES?.[key]?.[0]
        return ['burn','poison'].includes(effect)&&T.STATUS.canGet(foe,effect)
      })
      const choices=[[up,down],[up,'spe']]
      if(out[down]>0)choices.push([down,up],[down,'spe'])
      if(dot)choices.push([defense,down],[defense==='def'?'spd':'def',down])
      return {choices,up,defense,offense:!dot,dot}
    }
    const choices=[[up,down],[defense,down]]
    if(out[down]>0)choices.push([down,up])
    if(inc.atk&&inc.spa)choices.push([defense==='def'?'spd':'def',down])
    if(stats.spe<=boss.spe||out[down]>0)choices.push([up,'spe'],[defense,'spe'])
    if(stats.spe<=boss.spe&&stats.spe*1.2>=boss.spe)choices.push(['spe',down])
    return {choices,defense,up}
  })
}
