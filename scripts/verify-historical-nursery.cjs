// 使用五版完整原生 Game 和真实生产预测/收蛋回执，跨时间推进合成存档，不读取玩家信息。
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {openHistoricalGame}=require('./historical-game-harness.cjs');
const builds=['443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417','ce02d6d06a'],t=1700000000000;
function fixture(){
 const mon=(id,uid,shiny=false)=>({id,uid,level:40,xp:0,rank:0,reg:'kanto',shiny,caughtAt:t-86400000});
 return {v:2,trainer:{id:42,since:1700000000,name:'synthetic-history'},lastTick:t,stats:{hatched:0},mons:[mon(10,'starter'),mon(1,'bulb'),mon(7,'squirt',true),mon(132,'ditto')],team:['starter'],road:['starter'],items:{'belue-berry':4,'berry-oran':9},money:100000,dex:{},seen:{},
 pension:{laid:18,open:{slots:4,eggs:2},tick:t,egg:240*60000-300000,eggGoal:240*60000,eggs:[],mons:[]},adv:{chapter:0,unlocked:1,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}};
}
function scenario(){
 const must=(ok,detail)=>{if(!ok)throw Error(build+': '+detail);};
 const g=T.Game,P=PCG_NURSERY_TARGET_PREDICTION,E=PCG_NATIVE_PREDICTION_CONTRACT,C=PCG_NURSERY_CYCLE;
 const read=!!E.egg(raw),outproof=E.eggOutcome(raw);must(read&&outproof&&E.eggOutcomeRuntime(T,outproof),'历史原生闭包没有通过');
 const rows=[];
 for(const serial of [6,18])for(const reverse of [false,true])for(const queued of [false,true]){
  const fixture=JSON.parse(save);fixture.pension.laid=serial;runtime.restore(JSON.stringify(fixture));const s=g.S,p=s.pension,keys=reverse?['squirt','bulb']:['bulb','squirt'];
  const ctx={save:s,game:g,config:T.CONFIG,cloud:T.Cloud,forms:T.FORMS,specials:T.SPECIALS,scope:'synthetic-history',expectedBuild:null,readPrediction:read,readFamily:E.family(T,s),clockSure:T.Clock?.sure===true,parentUids:[...keys].reverse()};
  const empty=P.project(ctx);must(!empty.actualParentKnown&&p.eggs.length===0,'空培育位');
  const noParent=g.itemCount('berry-oran');must(g.usePensionBerry('berry-oran')===null&&g.itemCount('berry-oran')===noParent,'无亲代扣果');
  for(const who of ['ditto',...keys]){const m=g.getMon(who),r=g.toPension(who);must(r?.mon===m&&!s.mons.includes(m)&&p.mons.filter(x=>x.mon===m).length===1,'入驻回读 '+who);}
  const stock=g.itemCount('belue-berry');if(queued)must(g.feedDittoBerry()===true&&g.itemCount('belue-berry')===stock-1&&p.bx===1,'原生靛莓入队');
  const before=JSON.stringify(s),first=P.project(ctx),forecast=P.future(ctx,2);must(first.known&&first.actualParentKnown&&forecast.known&&!first.executionVerified&&before===JSON.stringify(s),'预测未证/写入/误授权');
  const result=g.usePensionBerry('berry-oran'),one=result?.eggs?.[0];
  must(one&&p.eggs[0]===one&&one.pa.uid===first.actualParentUid&&one.k===first.eggIndex&&g.itemCount('berry-oran')===noParent-1&&!p.bx,'首枚/选亲/消费不符');
  must((one.bx===1)===queued&&g.hatchEgg(one.uid)===null&&p.eggs.includes(one),'过早收蛋');
  const second=P.project(ctx);
  runtime.clock.raidTime=one.hatchAt;g.pensionTick();const two=p.eggs[1];
  must(two&&p.eggs.length===2&&two.k===one.k+1&&two.pa.uid===second.actualParentUid,'满槽/第二枚不同');
  const pre=g.itemCount('berry-oran');must(g.usePensionBerry('berry-oran')===null&&g.itemCount('berry-oran')===pre&&p.eggs.length===2,'满槽扣果');
  const actual=g.pensionLayers().map(x=>x.mon.uid);must(JSON.stringify(actual)===JSON.stringify(keys),'顺序不符');
  const results=[];
  for(const [i,egg] of [one,two].entries()){
   runtime.clock.raidTime=egg.hatchAt;const old=s.mons.map(m=>m.uid),n=s.stats.hatched,r=g.hatchEgg(egg.uid),f=forecast.rows[i].opportunities.find(o=>o.uid===egg.pa.uid);
   must(r?.mon&&C.hatchReceipt(old,s,egg,r)&&!p.eggs.some(x=>x.uid===egg.uid)&&s.stats.hatched===n+1,'确切入包或重复去向未证');
   must(f?.eggId===r.mon.id&&f.shiny===r.mon.shiny&&forecast.rows[i].eggIndex===egg.k,'预测和真实孵化不符');
   must(g.hatchEgg(egg.uid)===null&&s.stats.hatched===n+1,'同一 UID 再调用不应重发');
   results.push({parent:egg.pa.uid,eggId:r.mon.id,serial:egg.k,shiny:r.mon.shiny,duplicate:r.duplicate===true});
  }
  const retired=g.fromPension(keys[0]);must(retired?.mon?.uid===keys[0]&&s.mons.includes(retired.mon)&&!p.mons.some(x=>x.mon.uid===keys[0]),'取回库存未确认');
  rows.push({reverse,queued,slots:2,fullRefused:true,earlyRefused:true,repeatRefused:true,retired:true,results});
 }
 must(rows.some(r=>r.results.some(e=>e.shiny)),'未覆盖真实异色结果');
 runtime.restore(save);const s=g.S,p=s.pension,context={save:s,game:g,config:T.CONFIG,cloud:T.Cloud,forms:T.FORMS,specials:T.SPECIALS,scope:'synthetic-history',expectedBuild:null,readPrediction:read,readFamily:E.family(T,s),clockSure:T.Clock?.sure===true,parentUids:[]};
 const a=g.giftEgg(490),b=g.giftEgg(490,g.time(),null,false,true);must(a&&b&&a.uid!==b.uid,'真实原生锁闪赠礼未得');
 const states=P.project(context).eggs.map(x=>x.shinyState),pending=g.giftEgg(490,g.time(),null,true);
 must(states[0]==='ordinary'&&states[1]==='shiny'&&pending?.waiting&&P.future(context,2).known===false,'锁闪、显式赠礼、待入槽须分开');
 const gifts=[];for(const egg of [a,b]){runtime.clock.raidTime=egg.hatchAt;const old=s.mons.map(m=>m.uid),r=g.hatchEgg(egg.uid);
  must(r?.mon&&C.hatchReceipt(old,s,egg,r)&&r.mon.shiny===(egg===b)&&p.eggs.every(x=>x.uid!==egg.uid),'原生锁闪赠礼真实孵化不同');
  gifts.push(r.mon.shiny);}
 return {sha:build,rows,gifts,originalDocument:true};
}
function run(dir){
 assert(dir,'需传入公开历史原包目录');
 for(const b of builds){
  const lab=openHistoricalGame(path.join(dir,'app.'+b+'.js'),fixture(),{originalBusiness:true,fullModules:true,modules:['native-prediction-contract.js','nursery-target-prediction.js','nursery-cycle.js']});
  const result=lab.runJSON('('+scenario.toString()+')()');console.log(JSON.stringify({sha256:lab.sha,...result}));
 }
}
if(require.main===module)run(process.argv[2]);module.exports={fixture,scenario,run};
