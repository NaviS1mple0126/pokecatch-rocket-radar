// 新版每日计数/地下通道/实际对战塔异色蛋回执：完整原生 Game + 生产桥、合成账号，不联网交易。
'use strict';
const fs=require('node:fs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-nursery.cjs');
function verify(file){
 const m=fixture();m.lastTick=Date.now();m.pension.tick=m.lastTick;m.adv.unlocked=100;m.adv.badges=['Maître Hoenn','Forêt','Maître Johto','Maître Sinnoh'];m.tower={bp:200,eggs:[]};m.under={day:'2000-01-01',sent:0,extra:0,slots:[]};
 const lab=openHistoricalGame(file,m,{fullModules:true,originalBusiness:true,clockFixture:true,modules:['today-tasks.js','today-harvest-native.js','today-friend-gifts.js','trade-native.js']});
 const transport=attach(lab,fs.readFileSync(file),{holdout:false,modules:['today-tasks.js','today-harvest-native.js','today-friend-gifts.js','trade-native.js'],probeExpression:'PCG_NATIVE_NAVIGATION.dailyStatus()',ready:x=>!!x?.scope});
 const counts=lab.runJSON(`(()=>{const N=PCG_NATIVE_NAVIGATION,g=T.Game,s=g.S,U=T.Underground,W=T.WorldTrade,TASK=PCG_TODAY_TASKS,day=U.dayKey(),rows=[];
 const read=()=>{const before=JSON.stringify(s),d=N.dailyStatus();if(JSON.stringify(s)!==before)throw Error('每日只读快照改动存档');return {daily:d,task:TASK.compute(d,d.observedAt)}};
 for(let extra=0;extra<=3;extra++){s.under={day,sent:0,extra,slots:[]};const cap=U.perDay();for(const used of [0,cap-1,cap]){s.under.sent=used;const result=read(),p=result.task.tasks.find(x=>x.id==='under');if(p.progress?.value!==used||p.progress?.limit!==cap||cap-used!==U.left())throw Error('地下真实派队额度不符 '+JSON.stringify({extra,used,p,cap,left:U.left()}));rows.push({extra,used,limit:cap,left:U.left()});}}
 s.under.day='2000-01-01';s.under.sent=U.perDay();let d=read().task.tasks.find(x=>x.id==='under');if(d.progress?.value!==0||U.left()!==U.perDay())throw Error('地下跨日计数不符');
 const now=g.time(),slot=(id,start,end,recalled)=>({id,start,end,res:{at:[1,2],floors:2},mons:[],...(recalled!=null?{recalled}:{})});s.under.slots=[slot('running',now-1000,now+500000),slot('done',now-500000,now-1000),slot('recalled',now-100000,now+500000,now-50),slot('previous',now-86400000,now+500000)];
 d=read().task.tasks.find(x=>x.id==='under');const finished=s.under.slots.filter(x=>U.progress(x,now).done).length,ongoing=s.under.slots.length-finished;if(d.details.running+d.details.previousRunning!==ongoing||d.details.waitingRewards+d.details.previousRewards!==finished)throw Error('地下实际槽位进行/领取不符 '+JSON.stringify(d));
 const daily=read().daily;if(daily.limits.candy!==T.CandyRun.perDay()||daily.limits.bloc!==T.BlocBoss.perDay()||daily.unlocked.under!==U.unlocked()||daily.unlocked.candy!==T.CandyRun.unlocked())throw Error('实际工厂和地下原生额度或解锁不符');
 const tierIds=[1,2,3].map((_,i)=>T.POKEDEX.find(p=>W.tier(p.id)===i)?.id),caps=W.caps(),td=TASK.dayKey(daily.observedAt);s.worldReset1912=1;s.worldDay={d:td,ns:[1,1,0]};s.worldOuts=[{id:'pending',day:td,mon:{id:tierIds[0],uid:'pending-a',shiny:true}},{id:'other-day',day:'2000-01-01',mon:{id:tierIds[1],uid:'pending-b',shiny:true}}];
 const tr=read().task.tasks.find(x=>x.id==='trade');if(!tr.breakdown||tr.breakdown.some((x,i)=>x.limit!==caps[i]||x.remaining!==Math.max(0,W.shinyLeft(tierIds[i])-(i===0?1:0)))||tr.details.postSlots!==Math.max(0,T.CONFIG.WORLD_TRADE.SHINY_OFFERS-2))throw Error('交换真实额度/预留和挂单槽不符 '+JSON.stringify({tr,caps,tierIds}));
 s.worldOuts=[];s.under.slots=[];g.save();return {rows,under:{finished,ongoing},candyCap:daily.limits.candy,blocCap:daily.limits.bloc,trade:tr.breakdown,postSlots:tr.details.postSlots,clock:{day,td},readOnly:true};
 })()`);
 const towerBefore=lab.runJSON(`(()=>{const g=T.Game,s=g.S; s.tower.eggs=[{w:T.Tower.weekKey(),f:15}];g.save();const h=PCG_NATIVE_NAVIGATION.harvestStatus();if(!h)throw Error('当前真实合成账号时钟待核实');return {count:h.recent.length,known:h.dexIds.length,week:s.tower.eggs[0].w};})()`);
 lab.startAsync('T.Tower.openEgg()');const egg=lab.finishAsync();if(!egg?.mon)throw Error('塔蛋原生实际领取失败 '+JSON.stringify(egg));
 const harvested=lab.runJSON(`(()=>{const g=T.Game,N=PCG_NATIVE_NAVIGATION,uid=${JSON.stringify(egg.mon.uid)},before=JSON.stringify(g.S),h=N.harvestStatus(),r=h?.recent?.find(x=>x.uid===uid),disk=runtime.savedCopy();if(!r||r.source!=='tower'||r.speciesId!==g.getMon(uid).id||!disk.mons.some(m=>m.uid===uid&&m.shiny)||JSON.stringify(g.S)!==before)throw Error('对战塔异色蛋实际入库未计入今日收获 '+JSON.stringify({r,h,uid}));return {receipt:r,dex:h.dexIds.includes(r.speciesId),nativeWhere:g.getMon(uid).where};})()`);
 return {sha:lab.sha,transport,counts,towerBefore,harvested};
}
if(require.main===module)for(const f of process.argv.slice(2))console.log(JSON.stringify(verify(f)));
module.exports={verify};
