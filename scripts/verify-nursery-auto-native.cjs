'use strict';
// 真实游戏原包与正式跨世界桥；仅隔离合成账号。
const fs=require('node:fs'),{attach}=require('./historical-bridge-harness.cjs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const file=process.argv[2],raw=fs.readFileSync(file),now=Date.parse('2026-12-31T07:00:00Z'),s=fixture();
const mon=(id,uid,level=100,rank=0,shiny=false)=>({id,uid,level,rank,reg:'kanto',xp:0,shiny,caughtAt:now-86400000});
s.lastTick=now;s.adv.unlocked=100;s.adv.badges=['Maître'];s.pension={pts:50000,tick:now,laid:0,bx:0,egg:0,eggGoal:240*60000,eggs:[],prep:{wishes:0},mons:[{mon:mon(25,'train',20),candy:0},{mon:mon(132,'ditto',100,0,true),sup:1,at:1,candy:0},{mon:mon(531,'old-xp'),sup:1,at:1,candy:0}]};
s.mons.push(mon(200,'electric-xp',100,5),mon(531,'generic-xp',100,4),mon(385,'jirachi',100,5),mon(492,'spare',100,5),mon(113,'hatch',100,5));
const lab=openHistoricalGame(file,s,{originalBusiness:true,fullModules:true,clockFixture:true});
attach(lab,raw,{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','cloud-account-epoch.js','nursery-strategy-session.js','native-nursery-strategy.js','native-nursery-support-plan.js','native-nursery-auto-exec.js'],probeExpression:'({view:PCG_NATIVE_NAVIGATION.nurseryCycle([]),strategy:PCG_NATIVE_NURSERY_STRATEGY.runtimeProof(T),wish:PCG_NATIVE_NAVIGATION.nurseryStatus({summary:true,supportQuery:true})?.nurseryRuleBuild})',ready:x=>x?.view?.guestReady===true&&x.strategy===true&&x.wish===lab.sha});
const result=lab.runJSON(`(()=>{
 const N=PCG_NATIVE_NAVIGATION,g=T.Game,C=PCG_NURSERY_CYCLE,F=PCG_NURSERY_FEED,out=[],initial=JSON.stringify(g.S);
 const reset=(change)=>{runtime.restore(initial);change?.(g.S);g.S.pension.tick=g.time();g.save();try{T.App.show('pokedex')}catch{};};
 const config=(enabled=true,locked=[])=>({scope:N.liveScope(),enabled:true,queue:[{uid:'train',target:100}],parents:[{uid:'ditto',manualDitto:true}],mode:'train',collectEggs:false,feed:F.normalize({supportAuto:{enabled,locked}})});
 const arm=c=>N.nurseryArm(c.scope,c.queue,false,c.parents,c.mode,c.feed);
 const view=supportProgress=>({...N.nurseryCycle(['train','ditto','old-xp','electric-xp'],false,false,{supportFresh:true,supportProgress}),operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true});
 const plan=c=>{const v=view();return {v,i:C.plan(c,v,v.observedAt)};};
 const ready=c=>{const a=arm(c),d=plan(c);if(!a.ok||d.i.kind!=='supportAuto')throw Error('准备失败 '+JSON.stringify({a,d}));return {...d,grant:a.grant};};
 reset();let c=config(),a=ready(c);if(a.i.uid!=='electric-xp'||a.i.replacement!=='old-xp')throw Error('不正确的选择 '+JSON.stringify(a));
 let r=N.nurseryAdd(a.i,a.grant),v=view(),disk=runtime.savedCopy();
 if(!r.ok||disk.pension.mons.map(x=>x.mon.uid).join(',')!=='train,ditto,electric-xp'||!disk.mons.some(x=>x.uid==='old-xp')||disk.pension.prep.wishes!==0||T.App.current!=='pokedex')throw Error('真实原生换位失败 '+JSON.stringify({r,a,v,p:disk.pension}));
 if(C.verify(a.i,a.v,{...v,observedAt:a.v.observedAt+1},a.v.observedAt+1).kind!=='verified')throw Error('隔离层回执失败 '+JSON.stringify({a,v}));
 let replay=N.nurseryAdd(a.i,a.grant);if(replay.called!==false)throw Error('旧建议重复发出');out.push({case:'当前托管原生换位及回执',r,replay:replay.called,page:T.App.current,actual:disk.pension.mons.map(x=>x.mon.uid)});N.nurseryDisarm(a.grant);
 reset(s=>{s.mons.push(s.pension.mons.pop().mon)});c=config();a=ready(c);if(a.i.replacement!==null)throw Error('空位误替换');r=N.nurseryAdd(a.i,a.grant);if(!r.ok)throw Error('空位原生入驻失败 '+JSON.stringify({a,r}));out.push({case:'原生空位入驻',r,page:T.App.current});N.nurseryDisarm(a.grant);
 reset();c=config(false);a=arm(c);if(!a.ok||plan(c).i.kind==='supportAuto')throw Error('关闭仍规划');N.nurseryDisarm(a.grant);out.push({case:'关闭不规划'});
 reset();c=config(true,['old-xp']);a=arm(c);if(!a.ok||plan(c).i.kind==='supportAuto')throw Error('锁定仍计划');N.nurseryDisarm(a.grant);out.push({case:'当前辅助锁定'});
 reset();c=config();a=ready(c);g.S.pension.mons.find(x=>x.mon.uid==='old-xp').at=g.time();g.save();r=N.nurseryAdd(a.i,a.grant);if(typeof g.wishMon==='function'){if(!r.ok)throw Error('无留置经验辅助应允许原生取回 '+JSON.stringify(r));}
 else if(r.called!==false)throw Error('原生留置变化未拒绝');N.nurseryDisarm(a.grant);out.push({case:'原生留置即时重核',r});
 reset();c=config();a=ready(c);r=N.nurseryAdd({...a.i,uid:'generic-xp'},a.grant);if(r.called!==false)throw Error('不同UID不能执行');N.nurseryDisarm(a.grant);out.push({case:'篡改目标UID拒绝',r});
 reset();c=config();a=ready(c);const disabled=arm(config(false));if(!disabled.ok)throw Error('短期授权不能续接');r=N.nurseryAdd(a.i,a.grant);if(r.called!==false)throw Error('旧已关闭授权仍执行');N.nurseryDisarm(disabled.grant);out.push({case:'原托管授权原地刷新，旧授权作废',r});
 reset(s=>{s.mons.push(s.pension.mons.pop().mon);s.pension.mons[0].mon.id=1;});
 c={...config(),mode:'breed',queue:[],parents:[{uid:'ditto',manualDitto:true},{uid:'train'}]};a=ready(c);
 if(a.i.uid!=='hatch'||a.i.mode!=='breed'||a.i.replacement!==null)throw Error('繁育辅助目标错误 '+JSON.stringify(a));
 r=N.nurseryAdd(a.i,a.grant);if(!r.ok||runtime.savedCopy().pension.mons.map(x=>x.mon.uid).join(',')!=='train,ditto,hatch'||T.App.current!=='pokedex')throw Error('繁育辅助入驻失败 '+JSON.stringify({a,r}));
 out.push({case:'普通繁育原地安排孵化辅助，既有亲代百变怪保留',r,page:T.App.current});N.nurseryDisarm(a.grant);
 const directed=qty=>{
  reset(s=>{s.mons.push(s.pension.mons.pop().mon);s.pension.mons[0].mon.id=1;});
  const T=PCG_NURSERY_TARGETS,feed=F.normalize({supportAuto:{enabled:true,locked:[]},breeding:{trainingParents:false,targets:[{id:1,quantity:qty,parents:['train'],allowNormal:false}]}});
  const c={...config(),mode:'breed',queue:[],parents:[{uid:'ditto',manualDitto:true},{uid:'train'}],feed},a=arm(c),before=view();
  if(!a.ok||!before.breeding?.known)throw Error('定向繁育原生预测场景不可用 '+JSON.stringify({a,b:before.breeding}));
  const record=T.reconcile(T.state(c.scope),feed.breeding,before.breeding),rows=T.progress(record,feed.breeding,before.breeding,true);
  if(!T.validProgress(rows,feed.breeding)||rows.some(x=>x.unknown||x.mismatch))throw Error('真实投影不能产出定向账本余量 '+JSON.stringify({rows,b:before.breeding}));
  const proof={scope:c.scope,observedAt:before.observedAt,eggIndex:before.breeding.eggIndex,residentUids:before.residents.map(x=>x.uid),supportUids:before.supportUids,eggUids:before.eggs.map(x=>x.uid),rows};
  return {c,a,proof,before};
 };
 let d=directed(2);if(C.plan(d.c,d.before,d.before.observedAt).kind==='supportAuto')throw Error('没有定向进度证明仍规划');
 for(const proof of [{...d.proof,observedAt:d.proof.observedAt-2000},{...d.proof,eggIndex:d.proof.eggIndex+1},{...d.proof,residentUids:['wrong']},{...d.proof,supportUids:['wrong']},{...d.proof,eggUids:['wrong']},{...d.proof,scope:'wrong'}]){
  const q=view(proof);if(C.plan(d.c,q,q.observedAt).kind==='supportAuto')throw Error('过期或现场错误的定向余量仍规划 '+JSON.stringify(proof));
 }
 let fresh=view(d.proof),i=C.plan(d.c,fresh,fresh.observedAt);
 if(i.kind!=='supportAuto'||i.uid!=='hatch'||i.breedingProgress?.[0]?.remaining!==2)throw Error('真实账本证明无定向计划 '+JSON.stringify({i,proof:d.proof,projection:fresh.supportAuto,b:fresh.breeding}));
 r=N.nurseryAdd(i,d.a.grant);if(!r.ok||runtime.savedCopy().pension.mons.map(x=>x.mon.uid).join(',')!=='train,ditto,hatch')throw Error('定向孵化辅助原生执行失败 '+JSON.stringify({r,i}));
 out.push({case:'真实定向账本余量2、正确蛋序/UID授权，6种过期或错误证明拒绝',r,rows:d.proof.rows});N.nurseryDisarm(d.a.grant);
 d=directed(1);fresh=view(d.proof);i=C.plan(d.c,fresh,fresh.observedAt);if(i.kind==='supportAuto'&&i.uid==='hatch')throw Error('真实余量仅1仍提高双胎');out.push({case:'定向余量1不自动提高双胎',reason:fresh.supportAuto?.reason});N.nurseryDisarm(d.a.grant);
 reset();c=config();a=ready(c);runtime.clock.saveDenied=true;r=N.nurseryAdd(a.i,a.grant);replay=N.nurseryAdd(a.i,a.grant);if(r.called!==true||r.ok!==false||replay.called!==false)throw Error('未知保存结果误确认或重试 '+JSON.stringify({r,replay}));runtime.clock.saveDenied=false;g.save();disk=runtime.savedCopy();
 if(disk.pension.mons.filter(x=>x.mon.uid==='electric-xp').length!==1)throw Error('恢复保存后原生入驻次数异常');out.push({case:'原生保存失败只核对、不重发',r,replay:replay.called});
 return out;
})()`);
console.log(JSON.stringify({sha:lab.sha,checks:result.length,result}));
// 大库存完整跨世界快照压力，不是浏览器帧率测试。
const prepare=lab.runJSON(`(()=>{const g=T.Game,N=PCG_NATIVE_NAVIGATION;runtime.restore(${JSON.stringify(JSON.stringify(s))});
 g.S.pension.tick=g.time();g.S.mons.push(...Array.from({length:1000},(_,i)=>({id:531,uid:'bench-'+i,level:100,rank:0,reg:'kanto',xp:0,shiny:false})));g.save();
 return N.nurseryArm(N.liveScope(),[{uid:'train',target:100}],false,[{uid:'ditto',manualDitto:true}],'train',{enabled:false,fruits:{},fullOnly:false,supportAuto:{enabled:true,locked:[]}});})()`);
if(!prepare.ok)throw Error('压力测试授权失败 '+JSON.stringify(prepare));
const timings=[];let bytes=0;for(let i=0;i<100;i++){const start=process.hrtime.bigint(),r=lab.runJSON(`PCG_NATIVE_NAVIGATION.nurseryCycle(['train','ditto'],false,false,{supportFresh:true})`);timings.push(Number(process.hrtime.bigint()-start)/1e6);if(i===0){bytes=Buffer.byteLength(JSON.stringify(r.supportAuto));if(r.supportAuto?.kind!=='action')throw Error('压力场景没有原生规划');}}
timings.sort((a,b)=>a-b);console.log(JSON.stringify({benchmark:{inventory:'1000+',snapshots:100,p50Ms:timings[49],p95Ms:timings[94],projectionBytes:bytes}}));
const quiet=[];let quietBytes=0;for(let i=0;i<100;i++){const start=process.hrtime.bigint(),r=lab.runJSON(`PCG_NATIVE_NAVIGATION.nurseryCycle(['train','ditto'],false,false,{supportProbe:false})`);quiet.push(Number(process.hrtime.bigint()-start)/1e6);if(r.supportAuto?.kind!=='wait'||r.supportAuto.candidateUid)throw Error('展示读取不能复用旧行动');if(i===0)quietBytes=Buffer.byteLength(JSON.stringify(r.supportAuto));}
quiet.sort((a,b)=>a-b);console.log(JSON.stringify({displayBenchmark:{inventory:'1000+',snapshots:100,p50Ms:quiet[49],p95Ms:quiet[94],projectionBytes:quietBytes}}));
