// 历史原生 Game 的树果消费、实际计时、原生保存重载与生产计划/回读。
// 独立内存账号；保留原生业务，不使用真实账号、网络或库存。
'use strict';
const assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs');
const fixture={trainer:{id:42,since:1700000000},lastTick:1798000000000,money:100000,items:{},dex:{},seen:{},buffs:{},stats:{},
 pension:{mons:[],eggs:[]},mons:[],team:[],adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}};
function verify(file){
 const h=openHistoricalGame(file,fixture,{originalBusiness:true,fullModules:true,modules:['encounter-data.js','road-shiny.js','berries.js']});
 const result=h.runJSON(`(()=>{
 const g=T.Game,P=PCG_BERRIES,check=(b,m)=>{if(!b)throw Error(m)},keys=Object.keys(T.CONFIG.BUFF_BERRIES);
 check(keys.length===11&&keys.every(k=>P.catalog[k]?.automatic),'果子目录未覆盖原版');
 let consumed=0,blocked=0;const nativeResults=[];
 for(const key of keys){
  const family=T.CONFIG.BUFF_BERRIES[key].family;
  for(const [stock,minutes,reserve,allowed] of [[2,0,1,true],[2,420,1,true],[2,425,1,true],[2,426,1,false],[2,480,1,false],[1,0,1,false]]){
   runtime.restore(save);const s=g.S,now=g.time();s.items[key]=stock;
   if(minutes)s.buffs[family]={key,until:now+minutes*60000};
   const plan=P.plan(s,key,{duration:480,reserve},now),before=P.proof(s,key,now),snapshot=JSON.stringify(s);
   check(!!plan===allowed,key+' '+minutes+' 计划偏差');
   if(!allowed){check(JSON.stringify(s)===snapshot,'拒绝时不应更动实际原生状态');blocked++;continue;}
   const native=g.useBuffBerry(key);
   check(!!native&&g.itemCount(key)===stock-1&&native.until===now+Math.min(minutes+60,480)*60000,key+' 真实消费或时长错误');
   check(P.verified(before,g.S,now),'真实消费回读不通过 '+key);g.save();g.load();
   check(g.itemCount(key)===stock-1&&g.S.buffs[family].until===native.until&&!g.saveFailed,'原生重载不一致 '+key);
   consumed++;nativeResults.push({key,minutes,until:native.until-now,stacked:!!native.stacked});
  }
 }
 return {consumed,blocked,cases:consumed+blocked,keys:keys.length,nativeResults};
 })()`);
 return {sha256:h.sha,...result,basis:'完整历史原生 Game、实际树果消费/保存/重载与生产计划、库存回执；非真实浏览器按钮或真实玩家账号'};
}
if(require.main===module)try{assert.equal(process.argv.length,7);for(const file of process.argv.slice(2))console.log(JSON.stringify(verify(file)));}catch(e){console.error(e.stack);process.exitCode=1;}
module.exports={verify};
