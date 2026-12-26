// Read-only role suggestions based on the game's own learnset, moves and neutral stats.
(function(root){
  'use strict';
  const positive=n=>Number.isFinite(n)&&n>0;
  const roleStats=['atk','spa','def','spd'],panelStats=['hp','atk','def','spa','spd','spe'];
  const copy=mon=>JSON.parse(JSON.stringify(mon));
  // Keep the displayed individual stats current; score the full learnset at max level.
  function individualStats(env,mon){
    try{
      const values=env?.game?.cardStats?.(copy(mon));
      if(panelStats.every(k=>positive(values?.[k])))return Object.fromEntries(panelStats.map(k=>[k,values[k]]));
    }catch{}
    return null;
  }
  function recommend(env,mon){
    const game=env?.game,config=env?.config,species=game?.DEX?.[mon?.id],moves=env?.namespace?.MOVES??env?.moves;
    if(!mon||!species)return null;
    // Native shiny-stat lookup may lazily create the pension container. On a
    // real incomplete save, omit the suggestion instead of initializing it.
    if(mon.shiny===true&&env.save&&!Array.isArray(env.save.pension?.mons))return null;
    const current=individualStats(env,mon);
    const finish=(output=null,support=null,move=null,mixedMoves=null)=>{
      const detail=current||move?{stats:current,move,...(mixedMoves?{moves:mixedMoves}:{})}:null;
      return detail?{output,support,detail}:output||support?{output,support}:null;
    };
    if(!Array.isArray(species.types)||!species.types.length||
      !moves||!Number.isSafeInteger(config?.MAX_LEVEL)||config.MAX_LEVEL<1||
      !Array.isArray(config.MOVE_BLACKLIST)||typeof game.statsOf!=='function'||
      typeof game.learnAllOf!=='function'&&!Array.isArray(species.learnAll)||
      typeof game.movePower!=='function'||typeof game.moveAcc!=='function')return finish();
    try{
      // Neutralize only a detached individual, never the live saved nature or moves.
      const neutral={...copy(mon),level:config.MAX_LEVEL,taste:null,ban:[]};
      // Native statsOf(mon,true) ignores event/elite level caps, like the PC card.
      const stats=game.statsOf(neutral,true),levels=game.learnAllOf?.(neutral)??species.learnAll;
      if(!roleStats.every(k=>positive(stats?.[k]))||!Array.isArray(levels)||!levels.length||levels.length>2000)return finish();
      const scores={atk:0,spa:0},best={atk:null,spa:null};
      let support=false,complete=true;
      for(const row of levels){
        if(!Array.isArray(row)||!Number.isFinite(row[0])||row[0]<0||typeof row[1]!=='string'){complete=false;continue;}
        const [level,key]=row;if(level>config.MAX_LEVEL||config.MOVE_BLACKLIST.includes(key))continue;
        const move=moves[key];if(!move){complete=false;continue;}
        if(move.cat==='status'){support=true;continue;}
        const stat=move.cat==='phys'?'atk':move.cat==='spec'?'spa':null;if(!stat)continue;
        const power=game.movePower(key,neutral),acc=game.moveAcc(key,neutral);
        if(!Number.isFinite(power)||!Number.isFinite(acc)||power<0||acc<0||acc>100){complete=false;continue;}
        const stab=species.types.includes(move.type),estimate=power*acc*stats[stat]*(stab?1.5:1);
        if(Number.isFinite(estimate)&&estimate>0&&(estimate>scores[stat]||estimate===scores[stat]&&level<best[stat]?.level)){
          scores[stat]=estimate;
          const localized=root.I18N_DATA?.['zh-Hans']?.moves?.[key];
          best[stat]={key,category:move.cat,power,accuracy:acc,stab,level,maxLevel:config.MAX_LEVEL,
            ...(typeof localized==='string'&&localized.length<=128?{name:localized}:{})};
        }
      }
      const base=species.stats;
      if(!complete||!positive(base?.atk)||!positive(base?.spa))return finish();
      const strongestBase=Math.max(base.atk,base.spa);
      for(const stat of ['atk','spa'])scores[stat]*=Math.sqrt(base[stat]/strongestBase);
      const strongest=Math.max(scores.atk,scores.spa),weakest=Math.min(scores.atk,scores.spa);
      const supportRole=support?{up:stats.def<=stats.spd?'def':'spd',dn:'spe'}:null;
      let output=null;
      if(strongest>0){
        const up=scores.atk>scores.spa?'atk':'spa';
        output=weakest>=strongest*.8?{kind:'mixed'}:{kind:'single',up,dn:up==='atk'?'spa':'atk'};
      }
      return finish(output,supportRole,best[scores.atk>scores.spa?'atk':'spa'],output?.kind==='mixed'?best:null);
    }catch{return finish();}
  }
  const api={recommend};root.PCG_NATURE_RECOMMENDATION=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
