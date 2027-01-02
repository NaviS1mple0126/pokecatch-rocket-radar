// 记录真实原包导出的 App.show、Screen.enter/leave 和 UI.modal 调用；
// 隔离合成账号、不加载玩家资料。DOM 是历史回放替身，实际光标由 Chrome 脚本另测。
'use strict';
const fs=require('node:fs'),{attach}=require('./historical-bridge-harness.cjs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const file=process.argv[2],raw=fs.readFileSync(file),now=Date.parse('2027-01-01T07:00:00Z'),s=fixture();
const mon=(id,uid,level=100,rank=0,shiny=false)=>({id,uid,level,rank,reg:'kanto',xp:0,shiny,caughtAt:now-86400000});
s.lastTick=now;s.adv.unlocked=100;s.adv.badges=['Maître'];s.pension={pts:50000,tick:now,laid:0,bx:0,egg:0,eggGoal:240*60000,eggs:[],prep:{wishes:0},mons:[
 {mon:mon(25,'train',20),candy:0},{mon:mon(132,'ditto',100,0,true),sup:1,at:1,candy:0},{mon:mon(531,'old-xp'),sup:1,at:1,candy:0}]};
s.mons.push(mon(200,'electric-xp',100,5),mon(531,'generic-xp',100,4),mon(385,'jirachi',100,5),mon(494,'lift',100,5));
const lab=openHistoricalGame(file,s,{originalBusiness:true,fullModules:true,clockFixture:true,modules:['sandbox/nursery-support.js','nursery-strategy-plan.js']});
attach(lab,raw,{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','cloud-account-epoch.js','nursery-strategy-session.js','native-nursery-strategy.js','native-nursery-support-plan.js','native-nursery-auto-exec.js'],
 probeExpression:'({view:PCG_NATIVE_NAVIGATION.nurseryCycle([]),strategy:PCG_NATIVE_NURSERY_STRATEGY.runtimeProof(T),wish:PCG_NATIVE_NAVIGATION.nurseryStatus({summary:true,supportQuery:true})?.nurseryRuleBuild})',ready:x=>x?.view?.guestReady===true&&x.strategy===true&&x.wish===lab.sha});
const result=lab.runJSON(`(()=>{
 const g=T.Game,N=PCG_NATIVE_NAVIGATION,F=PCG_NURSERY_FEED,C=PCG_NURSERY_CYCLE,initial=JSON.stringify(g.S),out=[],trace=[];
 const originalShow=T.App.show;
 const hook=(obj,key,type,page=null,evenAbsent=false)=>{
  const original=obj[key];if(typeof original!=='function'&&!evenAbsent)return false;
  obj[key]=function(...args){trace.push({type,page:page??T.App.current,target:key==='show'?String(args[0]):null});
    return typeof original==='function'?Reflect.apply(original,this,args):undefined;};return obj[key]!==original;
 };
 if(!hook(T.App,'show','show')||!hook(T.UI,'modal','modal'))throw Error('原生导航/弹窗统计接口不可监测');
 const tracked=[];for(const [name,screen] of Object.entries(T.Screens))for(const k of ['enter','leave'])if(hook(screen,k,k,name,true))tracked.push(name+':'+k);
 const cfg=()=>({scope:N.liveScope(),enabled:true,queue:[{uid:'train',target:100}],parents:[{uid:'ditto',manualDitto:true}],mode:'train',collectEggs:false,feed:F.normalize({supportAuto:{enabled:true,locked:[]}})});
 const read=()=>({...N.nurseryCycle(['train','ditto','old-xp','electric-xp'],false,false,{supportFresh:true}),operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true});
 for(const page of ['map','pokedex','pension']){
   runtime.restore(initial);g.S.pension.tick=g.time();g.save();
   // 测试者主动选择页面只作为场景准备；不计入插件操作导航。
   try{Reflect.apply(originalShow,T.App,[page]);}catch{/* 隔离DOM不实现完整页面渲染 */}
   if(T.App.current!==page)throw Error('原生页面夹具未能切入 '+page);
   trace.length=0;
   const before=JSON.stringify(g.S),frame=N.nurseryStatus({summary:true}),forecast=N.nurseryFuture(['train'],12),wish=(()=>{try{return nurserySupportPreview(T,{uid:'jirachi',horizon:100,now:g.time()})}catch(e){throw Error('祈愿夹具失败 '+JSON.stringify({page,rank:typeof g.wishMon==='function'?g.wishRank(g.wishMon()):null,gifts:typeof g.wishMon==='function'?g.wishGifts(g.wishRank(g.wishMon())):null,cooldown:g.wishLeft?.()??g.penWish?.(),error:e.message}))}})();
   if(!frame?.complete||forecast?.known!==true||!wish.variants.some(v=>v.calendar?.length===100))throw Error('只读预测证据缺失 '+JSON.stringify({frame,forecast,wish}));
   if(typeof g.wishMon==='function'&&g.wishGifts(g.wishRank(g.wishMon())).some(x=>x.key==='geode'&&x.t===4)&&!wish.variants.some(v=>v.calendar?.some(row=>row.prize.key==='geode'&&row.prize.t===4)))throw Error('至尊晶洞未在已核实日历显示');
   if(JSON.stringify(g.S)!==before||trace.length||T.App.current!==page)throw Error('只读预测改变存档或发生导航/弹窗 '+JSON.stringify({page,trace}));
   const c=cfg(),a=N.nurseryArm(c.scope,c.queue,false,c.parents,c.mode,c.feed),v=read(),plan=C.plan(c,v,v.observedAt);
   if(!a?.ok||plan.kind!=='supportAuto'||plan.uid!=='electric-xp')throw Error('辅助计划夹具失败 '+JSON.stringify({page,a,plan,v}));
   const r=N.nurseryAdd(plan,a.grant),redo=N.nurseryAdd(plan,a.grant),disk=runtime.savedCopy();
   if(!r.ok||redo.called!==false||disk.pension.mons.filter(row=>row.mon.uid==='electric-xp'&&row.sup).length!==1||
      !disk.mons.some(m=>m.uid==='old-xp')||disk.pension.prep.wishes!==0||disk.pension.eggs.length!==0||
      disk.pension.bx!==0||trace.length||T.App.current!==page)throw Error('辅助换位、导航或回执异常 '+JSON.stringify({page,r,redo,trace}));
   N.nurseryDisarm(a.grant);
   const autoTrace=trace.slice();
   // 手动策略是一次独立确认，不借用自动托管；在确认前只准备步骤和读回执。
   runtime.restore(initial);g.S.pension.tick=g.time();g.save();
   try{Reflect.apply(originalShow,T.App,[page]);}catch{/* 场景初始化 */}
   if(T.App.current!==page)throw Error('手动辅助场景未能选择原生页');
   trace.length=0;
   const manual={scope:N.liveScope(),beforeGuests:['train'],beforeSupports:['ditto','old-xp'],guests:['train'],supports:['ditto','electric-xp'],training:['train'],parents:['train'],replaceSupports:['old-xp']};
   const beforeManual=JSON.stringify(g.S),ticket=N.nurseryStrategyArm(manual);
   if(!ticket?.ok||ticket.steps?.length!==1||trace.length||JSON.stringify(g.S)!==beforeManual)throw Error('手动确认前不应改名单或导航 '+JSON.stringify({ticket,trace}));
   const record={v:1,scope:manual.scope,token:'trace-'+page,at:Date.now(),step:ticket.steps[0]};
   if(N.nurseryStrategyReceipt(record).kind!=='before')throw Error('手动操作前回执不明');
   const confirmed=N.nurseryStrategyAct(ticket.grant,0,ticket.steps[0]),old=N.nurseryStrategyAct(ticket.grant,0,ticket.steps[0]),receipt=N.nurseryStrategyReceipt(record);
   if(!confirmed.ok||confirmed.called!==true||old.called!==false||receipt.kind!=='after'||trace.length||T.App.current!==page||
      runtime.savedCopy().pension.mons.filter(row=>row.mon.uid==='electric-xp'&&row.sup).length!==1)throw Error('手动确认、回执或导航异常 '+JSON.stringify({confirmed,old,receipt,trace,page}));
   N.nurseryStrategyDisarm(ticket.grant);
   out.push({page,readOnly:{eggRows:forecast.rows.length,wishRows:100,supremeGeode:wish.variants.some(v=>v.calendar?.some(row=>row.prize.key==='geode'&&row.prize.t===4)),storeUnchanged:true},nativeAction:{called:r.called,verified:r.ok,replay:redo.called},manualAction:{prepareWrites:0,called:confirmed.called,replay:old.called,receipt:receipt.kind},navigationAndModalCalls:{automatic:autoTrace,manual:trace.slice()},screenStillCurrent:T.App.current});
 }
 return {tracked,results:out};
})()`);
console.log(JSON.stringify({sha:lab.sha,...result,uiFocus:'待真实浏览器'}));
