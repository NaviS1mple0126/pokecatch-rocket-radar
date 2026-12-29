// 历史原生 Game 的树果消费、实际计时、原生保存重载与生产计划/回读。
// 独立内存账号；保留原生业务，不使用真实账号、网络或库存。
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{openHistoricalGame}=require('./historical-game-harness.cjs');
const fixture={trainer:{id:42,since:1700000000},lastTick:1798000000000,wildN:100,money:100000,items:{},dex:{},seen:{},buffs:{},stats:{},
 pension:{mons:[],eggs:[]},mons:[],team:[],adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}};
async function verify(file){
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
 // Actual MAIN/isolated save projection and production berry coordinator.
 const lab=openHistoricalGame(file,fixture,{originalBusiness:true,fullModules:true,clockFixture:true});
 const time=lab.runJSON('(()=>{T.Game.S.items["enigma-berry"]=2;T.Game.save();return T.Game.time()})()');
 const bridge=require('./historical-bridge-harness.cjs').attach(lab,fs.readFileSync(file),{holdout:true,modules:['save-store.js'],probeExpression:'PCG_NATIVE_NAVIGATION.read(true)',ready:x=>x?.items?.['enigma-berry']===2});
 const first=lab.runJSON('PCG_NATIVE_NAVIGATION.read(true)'),nativeScope=()=>lab.runJSON('PCG_NATIVE_NAVIGATION.liveScope()');
 let lag=false,clicks=0;const read=()=>lag?first:lab.runJSON('PCG_NATIVE_NAVIGATION.read(true)');
 const mem={},storage={async get(k){return {[k]:structuredClone(mem[k])};},async set(v){Object.assign(mem,structuredClone(v));}},
  runtime=require('../tests/operation-port-fixture.cjs').runtime(storage),client=require('../operation-client.js').create(runtime,{module:'berry'});
 const key='enigma-berry',cell={disabled:false,getClientRects:()=>[{}],click(){
  clicks++;assert.ok(mem[app.PCG_BERRY_ACTIONS.journalKey(nativeScope())]?.proof?.amount===2);
  const consumed=lab.runJSON('(()=>{const g=T.Game,r=g.useBuffBerry("enigma-berry");g.save();return {received:!!r,count:g.itemCount("enigma-berry")}})()');
  assert.ok(consumed.received&&consumed.count===1);
 }};
 class Clock extends Date{static now(){return time;}}
 const app=require('../tests/helpers.cjs').load({Date:Clock,document:{querySelector:s=>s.includes('bag-cell.berry')?cell:s==='#screen-adventure.active'?{}:null,querySelectorAll:()=>[]},setTimeout:fn=>fn(),clearTimeout});
 app.PCG_NATIVE_NAVIGATION.read=read;app.PCG_NATIVE_NAVIGATION.liveScope=nativeScope;app.PCG_SAVE.read=()=>lab.runJSON('T.SaveWire.unpack(runtime.savedCopy())');
 const coord=app.PCG_BERRY_ACTIONS.createCoordinator({coordinate:client,storage,read,nativeScope,clock:()=>time});
 const eat=valid=>app.PCG_BERRY_ACTIONS.eat(key,valid,{coordination:coord,reserve:1});
 assert.equal((await eat(()=>false)).clicked,false);
 lag=true;const pending=await eat(()=>true);assert.ok(pending.clicked&&!pending.ok&&pending.pending,'真实已消费但读回暂缺时必须保留凭证');
 const second=await eat(()=>true);assert.equal(second.clicked,false);assert.equal(clicks,1);
 lag=false;const recovered=await coord.peek();assert.equal(recovered,null,'真实新果效确认后清账');
 assert.equal((await eat(()=>true)).clicked,false);assert.equal(clicks,1);
 const after=lab.runJSON('(()=>{T.Game.load();return {amount:T.Game.S.items["enigma-berry"],until:T.Game.S.buffs.dex.until}})()');
 assert.equal(after.amount,1);assert.equal(after.until,time+3600000);
 return {sha256:h.sha,...result,productionBridge:{...bridge,clicks,unknownPreserved:true,verifiedCleared:true,stock:after.amount},
  basis:'完整历史原生 Game、实际树果消费/保存/重载，生产双世界桥与协调入口；合成 DOM 触发实际原生方法，不声称真实浏览器按钮或玩家账号'};
}
if(require.main===module)(async()=>{assert.equal(process.argv.length,7);for(const file of process.argv.slice(2))console.log(JSON.stringify(await verify(file)));})().catch(e=>{console.error(e.stack);process.exitCode=1;});
module.exports={verify};
