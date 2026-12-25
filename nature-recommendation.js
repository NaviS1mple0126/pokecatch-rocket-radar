// Read-only role suggestions based on the game's own learnset, moves and neutral stats.
(function(root){
  'use strict';
  const positive=n=>Number.isFinite(n)&&n>0;
  const roleStats=['atk','spa','def','spd'],panelStats=['hp','atk','def','spa','spd','spe'];
  const copy=mon=>JSON.parse(JSON.stringify(mon));
  // Match the native PC card and native current best move, not theoretical LV100 stats.
  // mainMove uses the actual learn level, bans, power, accuracy, attack type and STAB.
  function individualDetail(env,mon){
    const game=env?.game,species=game?.DEX?.[mon?.id];let stats=null,move=null;
    try{
      const values=game?.cardStats?.(copy(mon));
      if(panelStats.every(k=>positive(values?.[k])))stats=Object.fromEntries(panelStats.map(k=>[k,values[k]]));
    }catch{}
    try{
      const v=game?.mainMove?.(copy(mon));
      if(typeof v?.key==='string'&&v.key.length>0&&v.key.length<=128&&['phys','spec'].includes(v.cat)&&
        positive(v.power)&&positive(v.acc)&&v.acc<=100){
        move={key:v.key,category:v.cat,power:v.power,accuracy:v.acc,
          stab:Array.isArray(species?.types)&&species.types.includes(v.type)};
      }
    }catch{}
    return stats||move?{stats,move}:null;
  }
  function recommend(env,mon){
    const game=env?.game,config=env?.config,species=game?.DEX?.[mon?.id],moves=env?.namespace?.MOVES??env?.moves;
    if(!mon||!species)return null;
    // Native shiny-stat lookup may lazily create the pension container. On a
    // real incomplete save, omit the suggestion instead of initializing it.
    if(mon.shiny===true&&env.save&&!Array.isArray(env.save.pension?.mons))return null;
    const detail=individualDetail(env,mon),finish=(output=null,support=null)=>detail?{output,support,detail}:output||support?{output,support}:null;
    if(!Array.isArray(species.types)||!species.types.length||
      !moves||!Number.isSafeInteger(config?.MAX_LEVEL)||config.MAX_LEVEL<1||
      !Array.isArray(config.MOVE_BLACKLIST)||typeof game.statsOf!=='function'||
      typeof game.learnOf!=='function'&&typeof game.learnAllOf!=='function'||
      typeof game.movePower!=='function'||typeof game.moveAcc!=='function')return finish();
    try{
      // Neutralize only a detached individual, never the live saved nature or moves.
      const neutral={...copy(mon),taste:null};
      const stats=game.statsOf(neutral),levels=game.learnAllOf?.(neutral)??game.learnOf?.(neutral);
      if(!roleStats.every(k=>positive(stats?.[k]))||!Array.isArray(levels)||!levels.length||levels.length>2000)return finish();
      const scores={atk:0,spa:0};
      let support=false,complete=true;
      for(const row of levels){
        if(!Array.isArray(row)||!Number.isFinite(row[0])||typeof row[1]!=='string'){complete=false;continue;}
        const [level,key]=row;if(level>config.MAX_LEVEL||config.MOVE_BLACKLIST.includes(key))continue;
        const move=moves[key];if(!move){complete=false;continue;}
        if(move.cat==='status'){support=true;continue;}
        const stat=move.cat==='phys'?'atk':move.cat==='spec'?'spa':null;if(!stat)continue;
        const power=game.movePower(key,neutral),acc=game.moveAcc(key,neutral);
        if(!Number.isFinite(power)||!Number.isFinite(acc)||power<0||acc<0||acc>100){complete=false;continue;}
        const estimate=power*acc*stats[stat]*(species.types.includes(move.type)?1.5:1);
        if(Number.isFinite(estimate))scores[stat]=Math.max(scores[stat],estimate);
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
      return finish(output,supportRole);
    }catch{return finish();}
  }
  const api={recommend};root.PCG_NATURE_RECOMMENDATION=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
