// 五个历史原包：真实日志函数、真实 putInMon/内存保存与生产交易回执。
// 不启动线上挂单、无真实账号、无网络；原生市场最后的线上撮合不在此测试中。
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {openHistoricalGame}=require('./historical-game-harness.cjs');
const {one,def}=require('./verify-historical-read.cjs');
const {forecast}=require('../native-trade-contract.js');
const fixture={trainer:{id:42,since:1700000000},lastTick:1798000000000,wildN:100,money:100000,items:{},dex:{},seen:{},buffs:{},stats:{trades:2,caught:0},pension:{mons:[],eggs:[]},
 mons:[],team:[],adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}};
function verify(file,{holdout=true}={}){
 const h=openHistoricalGame(file,fixture,{fullModules:true,originalBusiness:true,modules:['trade-native.js']});
 const raw=fs.readFileSync(file,'utf8');assert.ok(forecast(raw));
 const marker=raw.search(/\?\.ON&&[ta]\.WorldTrade\|\|null,/),tail=raw.slice(marker,marker+160000);
 const log=one(tail,/function ([\w$]+)\([\w$]+,[\w$]+,[\w$]+\)\{const [\w$]+=\(([\w$]+)\.S\.tradeLog\|\|\[\]\)\.slice\(-7\);/);
 const logger=def(tail,log.index);assert.ok(logger.length<1000&&logger.includes('.S.tradeLog=')&&logger.includes('.save()'));
 const run=`(()=>{const ${log[2]}=T.Game,Date={now:()=>T.Game.time()};${logger}
 const log=(step,tid,mon)=>${log[1]}(step,{tid,mon});
 const g=T.Game,s=g.S,at=g.time(),native=PCG_TRADE_NATIVE,npc='Synthetic NPC',given={uid:'given',id:10,level:25,shiny:true};
 const data=()=>({uid:given.uid,want:25,level:25,shiny:true,npc,beforeOwned:s.mons.map(m=>m.uid),beforeDex:native.targetCounts(T,s,{want:25}),beforeTrades:s.stats.trades});
 const check=(x,m)=>{if(!x)throw Error(m)};
 const results=[];
 for(let n=0;n<5;n++){
  const w=data(),id='world-'+(at+n),before=s.mons.length;
  log('world-done',id,given);const l={...s.tradeLog.at(-1),id};
  check(!native.postReceived(T,s,w,l),'日志在入库前不能证明成交');
  const result=g.putInMon(g.makeMon(25,25,{shiny:true}),{traded:true,from:npc,level:25,reg:'kanto'});
  check(!!result&&native.postReceived(T,s,w,l),'真实入库未得到正确回执');
  check(s.stats.trades===w.beforeTrades+1&&s.dex[25].caught===w.beforeDex[25]+1,'交易统计或精确图鉴账本不一致');
  const copy=JSON.parse(JSON.stringify(s));copy.stats.trades=w.beforeTrades;
  if(result.duplicate)check(!native.postReceived(T,copy,w,l),'重复转经验必须核实实际交易统计');
  else check(s.mons.length===before+1&&result.mon.ot===npc,'新个体证据无效');
  results.push({duplicate:!!result.duplicate,stock:s.mons.length,paidTradeCount:s.stats.trades,dex:s.dex[25].caught});
 }
 // 原生失败/退回日志先行，随后 putInMon 把原 UID 安全返回；并非新交换。
 const id='world-'+(at+8),w=data();log('world-fail',id,given);
 check(!native.postReceived(T,s,w,{...s.tradeLog.at(-1),id}),'失败不能当成交');
 const ret=g.putInMon(given);check(ret?.mon.uid===given.uid&&s.mons.some(m=>m.uid===given.uid),'原生退回未保留原 UID');
 const after={trades:s.stats.trades,stock:s.mons.length,dex:s.dex[25].caught};g.load();
 check(g.S.stats.trades===after.trades&&g.S.mons.length===after.stock&&g.S.dex[25].caught===after.dex&&!g.saveFailed,'原生内存存档重载账目不符');
 return {results,returnConfirmed:true,logBeforeReceiptRejected:true,persisted:true,stats:after};
 })()`;
 const out=h.runJSON(run);assert.ok(out.results.some(r=>r.duplicate)&&out.results.some(r=>!r.duplicate));
 // 真实历史 Game/WorldTrade 与生产双世界读桥，剥离所有目标及后续专用登记。
 const lab=openHistoricalGame(file,fixture,{fullModules:true,originalBusiness:true,modules:['trade-native.js','trade-forecast.js']});
 const order=lab.runJSON(`(()=>{
 const now=Date.now()-60000,g=T.Game,s=g.S,id='world-'+now,m=g.makeMon(10,25,{shiny:true});
 const o={id,at:now,expires:now+180*60000,world:true,mon:m,want:25,npc:{name:'Synthetic NPC'},tx:8,tp:.8,sure:false,ready:0};
 s.worldOuts=[o];let screenError=null;try{T.App.show('trade')}catch(e){screenError=e.message}
 if(T.App.current!=='trade')throw Error('未进入原生交换屏幕');
 return {id,screenError,expected:PCG_TRADE_FORECAST.estimate(o,T.WorldTrade,'60316f0bbb')};
 })()`);
 const bridge=require('./historical-bridge-harness.cjs').attach(lab,Buffer.from(raw),{holdout,
  modules:['trade-native.js','trade-forecast.js'],probeExpression:'PCG_NATIVE_NAVIGATION.tradeNotice()',ready:v=>!!v?.offers?.[0]?.forecast});
 const before=lab.runJSON('({view:PCG_NATIVE_NAVIGATION.tradeNotice().offers[0],stats:T.Game.S.stats.trades})');
 assert.deepEqual(before.view.forecast,order.expected);assert.equal(before.view.verdict,'waiting');
 const settlement=lab.runJSON(`(()=>{const ${log[2]}=T.Game,Date={now:()=>T.Game.time()};${logger}
 const g=T.Game,s=g.S,o=s.worldOuts[0];runtime.clock.raidTime=globalThis.Date.now();
 ${log[1]}('world-done',{tid:o.id,mon:o.mon});s.worldOuts=[];
 const pending=PCG_NATIVE_NAVIGATION.tradeNotice().recent.find(x=>x.id===o.id);
 const result=g.putInMon(g.makeMon(o.want,o.mon.level,{shiny:true}),{traded:true,from:o.npc.name,level:o.mon.level,reg:'kanto'});
 const final=PCG_NATIVE_NAVIGATION.tradeNotice().recent.find(x=>x.id===o.id);
 return {pending:pending?.outcome,final:final?.outcome,trades:s.stats.trades,receipt:!!result?.mon};
 })()`);
 assert.equal(settlement.pending,'unknown');assert.equal(settlement.final,'success');assert.ok(settlement.receipt&&settlement.trades===before.stats+1);
 return {sha256:h.sha,...out,bridge:{...bridge,forecast:before.view.forecast,settlement,screenError:order.screenError},basis:'真实历史原生日志+实际 putInMon 与内存重载、生产读桥（历史留出与新版已审查原包）；人工订单/惰性 DOM，不调用线上成交或修改真实账号'};
}
if(require.main===module)try{const modern=process.argv.includes('--reviewed-modern'),files=process.argv.slice(2).filter(x=>x!=='--reviewed-modern');assert.equal(files.length,modern?2:5);for(const file of files)console.log(JSON.stringify(verify(file,{holdout:!modern})));}catch(e){console.error(e.stack);process.exitCode=1;}
module.exports={verify};
