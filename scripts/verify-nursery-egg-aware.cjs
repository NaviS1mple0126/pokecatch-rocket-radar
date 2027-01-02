// 新版原生固定蛋序协同；合成账号、原包真实桥与隔离产蛋，无玩家存档。
'use strict';
const fs=require('node:fs'),{attach}=require('./historical-bridge-harness.cjs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const file=process.argv[2],raw=fs.readFileSync(file),now=Date.parse('2026-12-31T07:00:00Z'),s=fixture();
const mon=(id,uid,level,rank=0,shiny=true)=>({id,uid,level,rank,reg:'kanto',xp:0,shiny,caughtAt:now-86400000});
s.lastTick=now;s.adv.unlocked=100;s.adv.badges=['Maître'];
s.pension={pts:50000,tick:now,laid:0,bx:0,egg:0,eggGoal:240*60000,eggs:[],prep:{wishes:0},mons:[{mon:mon(4,'parent',20),candy:0},{mon:mon(132,'ditto',100,0),sup:1,at:1,candy:0}]};
s.mons.push(mon(494,'lift',100,5),mon(113,'hatch',100,5),mon(531,'xp',100,5));
const lab=openHistoricalGame(file,s,{originalBusiness:true,fullModules:true,clockFixture:true});
attach(lab,raw,{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','cloud-account-epoch.js','nursery-strategy-session.js','native-nursery-strategy.js','native-nursery-support-plan.js','native-nursery-auto-exec.js','nursery-support-ui.js'],probeExpression:'({view:PCG_NATIVE_NAVIGATION.nurseryCycle([]),strategy:PCG_NATIVE_NURSERY_STRATEGY.runtimeProof(T)})',ready:x=>x?.view?.guestReady===true&&x.strategy===true});
const result=lab.runJSON(`(()=>{
 const g=T.Game,N=PCG_NATIVE_NAVIGATION,C=PCG_NURSERY_CYCLE,F=PCG_NURSERY_FEED,TARGET=PCG_NURSERY_TARGETS,P=PCG_NATIVE_NURSERY_SUPPORT_AUTO_PLAN;
 const initial=JSON.stringify(g.S),parent=g.pensionLayers()[0].mon,ditto=g.pensionDitto(),reg=g.regOf(parent);
 const low=g.supportFor(ditto.id,g.supportRank(ditto)),high=g.sandbox(JSON.parse(initial),()=>{
  const result=g.toPension('lift',Infinity,true),d=g.pensionDitto();if(result?.error)throw Error('测试候选无法用原生辅助位');
  return g.supportFor(d.id,g.supportRank(d));
 });
 if(!(high>low))throw Error('原生辅助强化无效');
 const prob=sd=>g.eggRate({id:4,reg,sp:2,sd}),p0=prob(low),p1=prob(high);
 let k=0;while(k<100000&&(g.fixedRoll('egg',k,0)<p0||g.fixedRoll('egg',k,0)>=p1))k++;
 if(k>=100000)throw Error('不存在可实测增益蛋序');
 const cfg=(aware=true,locked=[])=>({scope:N.liveScope(),enabled:true,queue:[],parents:[{uid:'ditto',manualDitto:true},{uid:'parent'}],mode:'breed',collectEggs:false,feed:F.normalize({supportAuto:{enabled:true,locked,...(aware?{eggAware:true}:{})},breeding:{trainingParents:false,targets:[{id:4,quantity:2,parents:['parent'],allowNormal:false}]}})});
 const reset=(serial=k,change)=>{runtime.restore(initial);runtime.clock.raidTime=${now};g.S.pension.tick=g.time();g.S.pension.laid=serial;change?.(g.S);g.save();try{T.App.show('pokedex')}catch{}};
 const view=proof=>({...N.nurseryCycle(['ditto','parent'],false,false,{preview:true,supportFresh:true,supportProgress:proof}),operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true});
 const armed=(c)=>{
  const grant=N.nurseryArm(c.scope,c.queue,false,c.parents,c.mode,c.feed);if(!grant.ok)throw Error('原生授权夹具失败');
  const before=view(),record=TARGET.reconcile(TARGET.state(c.scope),c.feed.breeding,before.breeding),rows=TARGET.progress(record,c.feed.breeding,before.breeding,true);
  if(!TARGET.validProgress(rows,c.feed.breeding)||rows.some(x=>x.unknown||x.mismatch))throw Error('原生目标余量失败 '+JSON.stringify({rows,breeding:before.breeding,eggs:g.S.pension.eggs}));
  const proof={scope:c.scope,observedAt:before.observedAt,eggIndex:before.breeding.eggIndex,residentUids:before.residents.map(x=>x.uid),supportUids:before.supportUids,eggUids:before.eggs.map(x=>x.uid),rows};
  const v=view(proof),intent=C.plan(c,v,v.observedAt);return {grant:grant.grant,v,intent,proof};
 };
 reset();let config=cfg(),a=armed(config),prior=JSON.stringify(g.S);
 if(a.intent.kind!=='supportAuto'||a.intent.uid!=='lift'||a.v.supportAuto?.benefit?.event?.before.count!==0||a.v.supportAuto?.benefit?.event?.after.count!==1)
  throw Error('定向增闪没有选择比克提尼 '+JSON.stringify(a));
 if(JSON.stringify(g.S)!==prior)throw Error('预测修改实际存档');
 const actual=(copy)=>g.sandbox(JSON.parse(copy),()=>{runtime.clock.raidTime=g.time()+240*60000;g.pensionTick(runtime.clock.raidTime);const egg=g.S.pension.eggs[0];return {id:egg?.id,k:egg?.k,shiny:egg&&g.fixedRoll('egg',egg.k,0)<g.eggRate(egg),two:!!egg?.two,bx:egg?.bx??0};});
 const oldEgg=actual(prior);runtime.clock.raidTime=${now};
 const failed=N.nurseryAdd({...a.intent,eggIndex:k+1},a.grant);if(failed.called!==false)throw Error('旧蛋序被错误执行');
 const r=N.nurseryAdd(a.intent,a.grant);if(!r.ok||T.App.current!=='pokedex')throw Error('正式原生换位失败 '+JSON.stringify({r,a}));
 const replay=N.nurseryAdd(a.intent,a.grant);if(replay.called!==false)throw Error('成功后重复换位');
 const after=JSON.stringify(g.S),newEgg=actual(after);runtime.clock.raidTime=${now};
 if(oldEgg.shiny!==false||newEgg.shiny!==true||oldEgg.k!==k||newEgg.k!==k||oldEgg.id!==newEgg.id||oldEgg.two!==newEgg.two||newEgg.bx!==0)
  throw Error('无果增闪预测与原生产蛋不同 '+JSON.stringify({oldEgg,newEgg}));
 N.nurseryDisarm(a.grant);
 // 智能用果有独立授权但同颗可无果增闪，应先执行严格验证的无果组合。
 reset(k,save=>{save.items['belue-berry']=4;});config=cfg();config.feed=F.normalize({...config.feed,shinyPolicy:'smart',shinyReserve:2});
 a=armed(config);const observed=N.nurseryCycle(['ditto','parent'],false,true,{preview:true,supportFresh:true,supportProgress:a.proof});
 observed.breeding.progress=a.proof.rows;Object.assign(observed,{operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true});
 const paid=C.primaryPlan(config,observed,observed.observedAt),free=C.plan(config,observed,observed.observedAt);
 if(paid.kind!=='feed'||paid.berry!=='belue-berry'||free.kind!=='supportAuto'||free.uid!=='lift')throw Error('未保留有凭据的无果方案 '+JSON.stringify({paid,free,a:observed.supportAuto}));
 const beforeFree=JSON.stringify(g.S),rr=N.nurseryAdd(free,a.grant);if(!rr.ok||g.itemCount('belue-berry')!==4||N.nurseryAdd(free,a.grant).called!==false)throw Error('无果协同回执不符 '+JSON.stringify(rr));
 const produced=actual(JSON.stringify(g.S));runtime.clock.raidTime=${now};
 if(produced.k!==k||!produced.shiny||produced.bx!==0||JSON.parse(beforeFree).pension.laid!==g.S.pension.laid)throw Error('无果原生结果不符');
 N.nurseryDisarm(a.grant);
 // 使用真实原生产出的一颗更早普通蛋；升级辅助只作用于下一颗，不改这颗已有蛋。
 let priorK=k-1;while(priorK>=0&&g.fixedRoll('egg',priorK,0)<p0)priorK--;
 if(priorK<0)throw Error('找不到已有蛋夹具');
 reset(priorK);
 const residentEgg=g.sandbox(JSON.parse(JSON.stringify(g.S)),()=>{g.S.pension.tick=g.time()-240*60000;g.pensionTick(g.time());return JSON.parse(JSON.stringify(g.S.pension.eggs[0]))});
 runtime.clock.raidTime=${now};reset(k,s=>s.pension.eggs.push(residentEgg));
 config=cfg();a=armed(config);if(a.intent.kind!=='supportAuto')throw Error('已有非目标普通蛋不应阻止增闪 '+JSON.stringify(a));
 const eggBefore=JSON.stringify(g.S.pension.eggs),preserve=N.nurseryAdd(a.intent,a.grant);
 if(!preserve.ok||JSON.stringify(g.S.pension.eggs)!==eggBefore||g.S.pension.laid!==k||g.S.pension.bx!==0)throw Error('改变了已有蛋数据或蛋序');
 N.nurseryDisarm(a.grant);
 const cases=['已有蛋逐字保留'];
 const check=(label,serial,changeConfig,changeSave,mutateView)=>{
  reset(serial,changeSave);const conf=changeConfig?.(cfg())||cfg(),state=armed(conf),snap=JSON.stringify(g.S);
  if(mutateView){const modified=mutateView(state.v);const proposal=P.plan(T,conf,modified,{verified:true,protected:()=>false});if(proposal.kind==='action')throw Error(label+'错误获得辅助动作')}
  else if(state.intent.kind==='supportAuto')throw Error(label+'错误获得辅助动作 '+JSON.stringify(state));
  if(JSON.stringify(g.S)!==snap)throw Error(label+'修改存档');
  cases.push(label);N.nurseryDisarm(state.grant);
 };
 let natural=0;while(natural<100000&&g.fixedRoll('egg',natural,0)>=p0)natural++;
 check('已有自然闪蛋不换位',natural);
 check('靛莓果已有队列',k,null,s=>{s.pension.bx=1});
 check('目标蛋序与原生回读不符',k,null,null,v=>({...v,breeding:{...v.breeding,eggIndex:k+1}}));
 check('当前原生蛋闪结论被修改',k,null,null,v=>({...v,breeding:{...v.breeding,opportunities:v.breeding.opportunities.map(o=>({...o,eventShinyCount:1}))}}));
 check('临近原生产蛋',k,null,s=>{s.pension.egg=s.pension.eggGoal-1000});
 check('辅助个体锁定',k,c=>({...c,feed:F.normalize({...c.feed,supportAuto:{...c.feed.supportAuto,locked:['lift']}})}));
 reset();const twinRate=g.twinRate(g.rankOf(g.getMon('hatch')));let twinK=0;
 while(twinK<100000&&(g.fixedRoll('egg',twinK,0)<p0||g.fixedRoll('egg',twinK+1,0)>=p0||g.fixedRoll('two',twinK,0)*100>=twinRate))twinK++;
 if(twinK>=100000)throw Error('找不到双胎额外闪蛋机会');
 check('禁止为制造双胎而推进下一蛋序',twinK,c=>({...c,feed:F.normalize({...c.feed,supportAuto:{...c.feed.supportAuto,locked:['lift']}})}));
 reset();config=cfg();a=armed(config);
 const full=g.sandbox(JSON.parse(JSON.stringify(g.S)),()=>{
  g.S.pension.eggs=Array.from({length:a.v.eggCap},(_,i)=>({...residentEgg,uid:'already-held-'+i,k:Math.max(0,priorK-i)}));
  const frame={...a.v,eggs:g.S.pension.eggs.map(e=>({uid:e.uid})),switchSafe:true};
  return P.plan(T,{...config,mode:'auto',queue:[{uid:'parent',target:100}]},frame,{verified:true,protected:()=>false});
 });
 if(full.kind!=='wait'||!full.reason.includes('现有辅助留位'))throw Error('自动模式满蛋槽未保持定向辅助 '+JSON.stringify(full));
 cases.push('未完成目标时满蛋槽不改辅助，训练照常');
 N.nurseryDisarm(a.grant);
 // 明确锁定原辅助与借用强化辅助，验证原生留置和回执。
 reset(k,save=>{const i=save.mons.findIndex(m=>m.uid==='xp'),home=save.mons.splice(i,1)[0];save.pension.mons.push({mon:home,sup:1,at:1,candy:0});});
 const pair={enabled:true,home:'xp',borrow:'lift'};
 config=cfg();config.feed=F.normalize({...config.feed,supportAuto:{...config.feed.supportAuto,temporary:pair}});
 a=armed(config);if(a.intent.kind!=='supportAuto'||a.intent.uid!=='lift'||a.intent.replacement!=='xp')throw Error('临时配对未产生精确借用 '+JSON.stringify(a));
 const ungranted=N.nurseryAdd({...a.intent,uid:'hatch'},a.grant);if(ungranted.called!==false)throw Error('借用扩展到未授权对象');
 const borrowed=N.nurseryAdd(a.intent,a.grant);if(!borrowed.ok||g.S.pension.mons.every(r=>r.mon.uid!=='lift')||!g.S.mons.some(m=>m.uid==='xp'))throw Error('借用原生回执不符 '+JSON.stringify(borrowed));
 N.nurseryDisarm(a.grant);
 const held=g.supportLeft('lift'),locked=armed(config);if(held>0&&locked.intent.kind==='supportAuto')throw Error('留置期间错误归还');N.nurseryDisarm(locked.grant);
 const stockBefore=g.itemCount('belue-berry'),when=g.time()+Math.max(held,240*60000)+1000;runtime.clock.raidTime=when;g.pensionTick(when);g.save();
 const producedTemp=g.S.pension.eggs.map(e=>({k:e.k,id:e.id,shiny:g.fixedRoll('egg',e.k,0)<g.eggRate(e)}));
 const revoked={...config,feed:F.normalize({...config.feed,supportAuto:{...config.feed.supportAuto,temporary:{...pair,enabled:false}}})},stopped=armed(revoked);if(stopped.intent.kind==='supportAuto')throw Error('撤销后错误归还');N.nurseryDisarm(stopped.grant);
 const returned=armed(config);
 if(returned.intent.kind!=='supportAuto'||returned.intent.uid!=='xp'||returned.intent.replacement!=='lift')throw Error('留置结束未产生精准归还 '+JSON.stringify({returned,held,producedTemp,left:g.supportLeft('lift')}));
 const receipt=N.nurseryAdd(returned.intent,returned.grant),repeat=N.nurseryAdd(returned.intent,returned.grant);
 if(!receipt.ok||repeat.called!==false||!g.S.pension.mons.some(r=>r.mon.uid==='xp')||!g.S.mons.some(m=>m.uid==='lift')||g.itemCount('belue-berry')!==stockBefore||T.App.current!=='pokedex')throw Error('精准归还或库存不符 '+JSON.stringify({receipt,repeat}));
 N.nurseryDisarm(returned.grant);
 const temporary={borrowed:borrowed.ok,holdMs:held,returned:receipt.ok,repeat:repeat.called,producedTemp,denied:ungranted.called,page:T.App.current,revoked:stopped.intent.kind!=='supportAuto'};
 // 留置尚未结束的原辅助：在明确配对及唯一授权定向亲代时，原生暂退亲代保留同一蛋序。
 reset();const rateHatch=g.twinRate(g.rankOf(g.getMon('hatch')));let holdK=0;while(holdK<100000&&(g.fixedRoll('egg',holdK,0)<p0||g.fixedRoll('egg',holdK,0)>=p1||g.fixedRoll('two',holdK,0)*100<rateHatch))holdK++;if(holdK>=100000)throw Error('没有精确无双胎损失的保留K');
 reset(holdK,save=>{const i=save.mons.findIndex(m=>m.uid==='hatch'),home=save.mons.splice(i,1)[0];save.pension.mons.push({mon:home,sup:1,at:g.time(),candy:0});save.pension.egg=180*60000;});
 config=cfg();config.feed=F.normalize({...config.feed,supportAuto:{...config.feed.supportAuto,temporary:{enabled:true,home:'hatch',borrow:'lift'}}});
 a=armed(config);const left=g.supportLeft('hatch');
 if(a.intent.kind!=='remove'||a.intent.reason!=='support-hold'||a.intent.uid!=='parent')throw Error('同K留置保护未安排 '+JSON.stringify({a,left}));
 const heldOut=N.nurseryReturn(a.intent,null,a.grant);if(!heldOut.ok||g.S.pension.laid!==holdK||g.S.pension.mons.some(r=>r.mon.uid==='parent'))throw Error('暂退亲代回执异常 '+JSON.stringify(heldOut));
 N.nurseryDisarm(a.grant);let resume=armed(config);if(resume.intent.kind!=='wait'||resume.v.supportAuto?.kind!=='hold')throw Error('刷新后留置中错误恢复 '+JSON.stringify(resume));N.nurseryDisarm(resume.grant);
 runtime.clock.raidTime=g.time()+left+1000;g.pensionTick(runtime.clock.raidTime);g.save();if(g.S.pension.laid!==holdK)throw Error('等待留置时跳过原K');
 resume=armed(config);if(resume.intent.kind!=='supportAuto'||resume.intent.uid!=='lift'||resume.intent.replacement!=='hatch')throw Error('留置结束仍不能换辅助 '+JSON.stringify(resume));
 const heldSwap=N.nurseryAdd(resume.intent,resume.grant);if(!heldSwap.ok)throw Error('换入辅助回执不符 '+JSON.stringify(heldSwap));N.nurseryDisarm(resume.grant);
 resume=armed(config);if(resume.intent.kind!=='add'||resume.intent.uid!=='parent')throw Error('原亲代未恢复 '+JSON.stringify(resume));const heldIn=N.nurseryAdd(resume.intent,resume.grant);if(!heldIn.ok)throw Error('亲代归还回执不符 '+JSON.stringify(heldIn));
 runtime.clock.raidTime=g.time()+240*60000;g.pensionTick(runtime.clock.raidTime);const heldEgg=g.S.pension.eggs[0];if(heldEgg?.k!==holdK||g.fixedRoll('egg',holdK,0)>=g.eggRate(heldEgg)||T.App.current!=='pokedex')throw Error('留置等待后漏K或未出闪');
 N.nurseryDisarm(resume.grant);
 const hold={left,removed:heldOut.ok,swapped:heldSwap.ok,added:heldIn.ok,k:heldEgg.k,shiny:true,page:T.App.current};
 // 自动选优仅给出计划，确切原位和候补 UID 先形成持久配置，才可原生执行。
 reset(k,save=>{const i=save.mons.findIndex(m=>m.uid==='xp'),home=save.mons.splice(i,1)[0];save.pension.mons.push({mon:home,sup:1,at:1,candy:0});const source=save.mons.find(m=>m.uid==='lift');for(const uid of ['00-locked','01-team','02-free'])save.mons.push({...source,uid});save.team.push('01-team');});
 config=cfg();config.feed=F.normalize({...config.feed,supportAuto:{enabled:true,locked:['00-locked'],eggAware:true,autoPair:true}});
 a=armed(config);
 const helper=PCG_NURSERY_SUPPORT_UI.autoPairChange,proposed=a.v.supportAuto,derived=helper(config.feed.supportAuto,a.v,config.scope);
 if(proposed.kind!=='pair-proposal'||a.intent.kind!=='wait'||!derived||derived.temporary.borrow!=='02-free'||derived.temporary.home!=='xp'||derived.temporary.phase!=='planned')throw Error('自动候补原生筛选或先保存协议错误 '+JSON.stringify({a,derived}));
 if(helper({...config.feed.supportAuto,autoPair:false},a.v,config.scope)!==null||helper(config.feed.supportAuto,{...a.v,scope:'other'},config.scope)!==null)throw Error('默认关或跨账号错误配对');
 const invalid=N.nurseryAdd({...a.intent,kind:'supportAuto',uid:'02-free',replacement:'xp'},a.grant);if(invalid.called!==false)throw Error('未持久化配对就执行');
 N.nurseryDisarm(a.grant);config.feed=F.normalize({...config.feed,supportAuto:derived});a=armed(config);if(a.intent.uid!=='02-free'||a.intent.replacement!=='xp')throw Error('精确配对未恢复 '+JSON.stringify(a));
 const borrowedAuto=N.nurseryAdd(a.intent,a.grant);if(!borrowedAuto.ok)throw Error('自动配对借用回执不符');N.nurseryDisarm(a.grant);
 a=armed(config);const actualState=helper(config.feed.supportAuto,a.v,config.scope);if(actualState?.temporary.phase!=='borrowed'||a.intent.kind!=='wait')throw Error('刷新后未先确认已借状态 '+JSON.stringify({a,actualState}));N.nurseryDisarm(a.grant);
 config.feed=F.normalize({...config.feed,supportAuto:actualState});const end=g.time()+g.supportLeft('02-free')+1000;runtime.clock.raidTime=end;g.pensionTick(end);g.save();a=armed(config);
 if(a.intent.uid!=='xp'||a.intent.replacement!=='02-free')throw Error('自动配对归还对象错误 '+JSON.stringify(a));
 const autoBack=N.nurseryAdd(a.intent,a.grant);if(!autoBack.ok)throw Error('自动配对归还回执异常');N.nurseryDisarm(a.grant);
 a=armed(config);const finalState=helper(config.feed.supportAuto,a.v,config.scope);if(finalState?.temporary||finalState?.autoLastK!==k||!finalState.autoPair||a.intent.kind!=='wait')throw Error('原位归还后未清理持久配对 '+JSON.stringify({a,finalState}));N.nurseryDisarm(a.grant);
 const automatic={candidate:derived.temporary.borrow,home:derived.temporary.home,k,borrowed:borrowedAuto.ok,returned:autoBack.ok,defaultOff:true,denied:invalid.called,page:T.App.current};
 // 空辅助位自动临时添加：持久化原始空位和已有辅助顺序，结束后 fromPension 恢复空位。
 reset(k);config=cfg();config.feed=F.normalize({...config.feed,supportAuto:{enabled:true,locked:[],eggAware:true,autoPair:true}});
 a=armed(config);const emptyPair=helper(config.feed.supportAuto,a.v,config.scope);
 if(a.v.supportAuto.kind!=='pair-proposal'||emptyPair?.temporary.home!==null||emptyPair.temporary.baselineSupports.join(',')!=='ditto'||emptyPair.temporary.borrow!=='lift')throw Error('空辅助位自动配对错误 '+JSON.stringify({a,emptyPair}));
 N.nurseryDisarm(a.grant);config.feed=F.normalize({...config.feed,supportAuto:emptyPair});a=armed(config);
 if(a.intent.kind!=='supportAuto'||a.intent.uid!=='lift'||a.intent.replacement!==null)throw Error('空位授权不是原生添加 '+JSON.stringify(a));
 const emptyIn=N.nurseryAdd(a.intent,a.grant);if(!emptyIn.ok)throw Error('空位借用回执失败');N.nurseryDisarm(a.grant);
 a=armed(config);const emptyBorrow=helper(config.feed.supportAuto,a.v,config.scope);if(emptyBorrow?.temporary.phase!=='borrowed')throw Error('空位刷新未保存借用状态');N.nurseryDisarm(a.grant);
 config.feed=F.normalize({...config.feed,supportAuto:emptyBorrow});runtime.clock.raidTime=g.time()+g.supportLeft('lift')+1000;g.pensionTick(runtime.clock.raidTime);g.save();a=armed(config);
 if(a.intent.kind!=='supportLoanReturn'||a.intent.uid!=='lift')throw Error('空辅助位未安排原生取回 '+JSON.stringify(a));
 const emptyOut=N.nurseryAdd(a.intent,a.grant),emptyAgain=N.nurseryAdd(a.intent,a.grant);if(!emptyOut.ok||emptyAgain.called!==false||g.penSupports().map(x=>x.mon.uid).join(',')!=='ditto'||!g.S.mons.some(x=>x.uid==='lift'))throw Error('空位归还精确回执不符 '+JSON.stringify({emptyOut,emptyAgain}));N.nurseryDisarm(a.grant);
 a=armed(config);const emptyFinal=helper(config.feed.supportAuto,a.v,config.scope);if(emptyFinal?.temporary||emptyFinal?.autoLastK!==k)throw Error('空位归还后旧配对未清除');N.nurseryDisarm(a.grant);
 const emptySlot={k,borrow:emptyIn.ok,restored:emptyOut.ok,returned:emptyAgain.called,supports:g.penSupports().map(x=>x.mon.uid),page:T.App.current};
 return {emptySlot,automatic,hold,temporary,k,low,high,oldEgg,newEgg,smartBerrySaved:{fallback:paid.berry,used:0,egg:produced},replay:replay.called,wrongSerial:failed.called,page:T.App.current,negative:cases};
})()`);
console.log(JSON.stringify({sha:lab.sha,result}));
