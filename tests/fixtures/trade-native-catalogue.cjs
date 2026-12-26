// Reviewed native .332 catalogue subset only: no game state or game code execution.
const raw=require('./trade-native-catalogue-0332.json');
function install(ns){
 const data=JSON.parse(JSON.stringify(raw)),g=ns.Game||={};
 g.DEX={...(g.DEX||{}),...Object.fromEntries(data.mons.map(m=>[m.id,m]))};
 Object.assign(ns,{EVOLUTIONS:data.evolutions,FORMS:{LIST:data.forms},MOVES:data.moves,STATUS:{MOVES:data.status}});
 ns.CONFIG={...(ns.CONFIG||{}),MAX_LEVEL:100,MOVE_BLACKLIST:data.blacklist,PENSION:{...(ns.CONFIG?.PENSION||{}),ONE_ONLY:data.oneOnly,QUEST_EGG:data.questEgg}};
 g.reached??=()=>true;g.questTrade??=()=>true;g.shinyTradeOk??=()=>true;
 g.movePower=key=>data.moves[key]?.power;g.moveAcc=key=>data.moves[key]?.acc;
 return ns;
}
module.exports={install,raw};
