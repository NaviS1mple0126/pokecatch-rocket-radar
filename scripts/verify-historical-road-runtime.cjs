'use strict';
// 维护者隔离回放：实际历史 Game、Adventure、Screens，与正式路闪 MAIN/隔离桥、候选及预约入口。
// 使用原生游戏数据和合成账号，绝不加载玩家凭据/存档，不调用真实服务或授权未知写入。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {openHistoricalGame}=require('./historical-game-harness.cjs');
const builds=['443c0fff1a','a01ad7ce1a','a1d85fb417','a8d6877e98','ce02d6d06a'];
const root=path.resolve(__dirname,'..'),manifest=require('../manifest.json');
const modules=[...new Set(['data.js','catch-data.js','prevoLevel.js','habitats.js','encounter-data.js','save-store.js','road-shiny.js','encounters.js','routing.js','berries.js','actual-odds.js','shiny-bonus.js','shiny-inventory.js','capture-outcome.js','tracking-controller.js','tracking-recovery.js','tracking.js','tracking-runner.js','map-actions.js','hud-ui.js','road-display-plan.js','road-reservation.js','target-berries.js','padding-strategy.js',...manifest.content_scripts.find(c=>c.world==='MAIN').js.filter(f=>f!=='navigation-main.js')])];
function fixture(){const t=1700000000000;return {v:2,trainer:{id:42,since:1700000000,name:'synthetic-road-history'},lastTick:t,stats:{battles:100},wildN:100,mons:[{id:10,uid:'starter',level:60,xp:0,rank:0,reg:'kanto',shiny:false,caughtAt:t-86400000}],team:['starter'],road:['starter'],items:{},money:100000,dex:{},seen:{},adv:{chapter:0,unlocked:3,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6,capture:{on:true,shiny:true}}};}
function env(){
 const listeners=new Map(),events=()=>({addEventListener:(name,fn)=>{let a=listeners.get(name);if(!a)listeners.set(name,a=[]);a.push(fn);},dispatchEvent:e=>{for(const fn of listeners.get(e.type)||[])fn(e);return true;}});
 globalThis.top=globalThis.window;globalThis.location={origin:'https://pokecatch-online.netlify.app'};globalThis.navigator={onLine:true};
 globalThis.document={...events(),hidden:false,prerendering:false,hasFocus:()=>true,querySelectorAll:()=>[],querySelector:()=>null,currentScript:{src:location.origin+'/bundle/app.'+build+'.js'}};
 globalThis.roadTrace=[];const dispatch=document.dispatchEvent;document.dispatchEvent=e=>{if(e.type==='pcg-native-navigation-request-v1'){const r=JSON.parse(e.detail);roadTrace.push({command:r.command,paddingPolicy:r.paddingPolicy||null});}return dispatch(e);};
 globalThis.CustomEvent=class{constructor(type,init){this.type=type;this.detail=init.detail;}};globalThis.addEventListener=()=>{};globalThis.setTimeout=()=>0;globalThis.clearTimeout=()=>{};
 // 精确构建 URL 只用于 test document 的 namespace capture；不从 URL 取身份/权限。
 globalThis.URL=class{constructor(href){const m=/^(https:\/\/[^/]+)(\/[^?#]*)([^#]*)(#.*)?$/.exec(href);this.href=href;this.origin=m?.[1];this.pathname=m?.[2];this.search=m?.[3]||'';this.hash=m?.[4]||'';}};
 return Object.getPrototypeOf(T)===null;
}
function attach(){
 new Proxy(T,{get:Reflect.get,set:Reflect.set,has:Reflect.has,deleteProperty:Reflect.deleteProperty});document.currentScript=null;
 // 持久化读取槽返回同一隔离副本的结构化拷贝；生产实时桥仍负责原生读取、范围与跨世界投影。
 PCG_SAVE.read=()=>JSON.parse(JSON.stringify(T.Game.S));
 return {available:PCG_NATIVE_NAVIGATION.available(),scope:PCG_NATIVE_NAVIGATION.liveScope(),read:PCG_NATIVE_NAVIGATION.read(true)?.wildN};
}
function queryFixed(projection,K,row){
 const M=PCG_ROAD_DISPLAY_PLAN,engine=PCG_ENCOUNTERS.create(projection,T.Game.now()),odds=PCG_ACTUAL_ODDS.create(projection,T.Game.now()),scope=PCG_BERRIES.scope(projection),scan=PCG_ROAD_SHINY.scan(projection,100),inventory=PCG_SHINY_INVENTORY.create(projection),cache=new Map(),elements=new Map();
 const get=id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id);};let result;
 const routeFor=hit=>M.buildRouting(cache,projection,K,K+hit.gap,engine,odds,hit.tier),plan=M.planNext({save:projection,base:K,scan,odds,includeNonBonusForms:'all',inventoryFor:()=>inventory,routingFor:routeFor}),display=M.create();
 const enrich=v=>({...v,collection:inventory.inspect(v.id),shinyGain:inventory.gain(v.id),shinyBonusGain:inventory.bonusGain(v.id),captureOutcome:PCG_CAPTURE_OUTCOME.evaluate(projection,v,v.K??K,odds)});
 const update=()=>{result=browser.update({base:K,scan,odds,K:K,scope,routeFor,enrich,includeNonBonusForms:'all',candidateName:'',candidateTier:'all',showAll:false,lookupContext:engine.cacheKey(),lookupPreview:()=>[],findPreview:()=>[],choose:browsing=>display.choose(projection,K,odds,null,plan,()=>plan,browsing)});};
 const browser=M.browser({get,changed:update,remember(){},visible:()=>true});browser.localInput(String(row.id),scope);browser.selectExact(row.id,scope,{allowRandom:row.probability<1});update();
 const ok=result?.exact===true&&result.view.K===K&&result.view.raw.some(r=>r.id===row.id)&&result.matches({id:row.id})&&!result.matches({id:-1});if(!ok)throw Error('精确查询 '+JSON.stringify({target:row.id,K,exact:result?.exact,viewK:result?.view?.K,status:result?.status,raw:result?.view?.raw?.map(r=>r.id),match:result?.matches?.({id:row.id})}));return ok;
}
function scenario(){
 const must=(ok,reason)=>{if(!ok)throw Error(build+' '+reason);};
 const g=T.Game,R=PCG_ROUTING,S=PCG_ROAD_SHINY,N=PCG_NATIVE_NAVIGATION,U=PCG_HUD_UI,B=PCG_BERRIES,now=g.now();
 const rawProof=PCG_NATIVE_PREDICTION_CONTRACT.roadRng(raw);
 must(rawProof&&PCG_NATIVE_PREDICTION_CONTRACT.roadRngRuntime(T,rawProof),'原生随机读取合同不匹配');
 const actual=[],outcomes=[];let cases=0;
 // 真正调用历史 buildChapter/setChapter，得到真实 (含随机训练家/道具布局) 节点。
 for(const chapter of [0,1,2,3]){
  runtime.restore(save);must(T.Adventure.setChapter(chapter)===true,'正常章节无法进入');
  const native=g.S,rawNodes=native.adv.nodes,normal=rawNodes.map((n,i)=>({n,i})).filter(({n})=>n.type==='wild'&&!n.phenom&&!n.special&&!n.veil);
  must(rawNodes.length&&normal.length&&native.wildN===100,'原生地图无普通草或计数变化');
  actual.push({chapter,nodes:rawNodes.length,wild:normal.length});
  // 为每张实地图的前两个不同遭遇节点重新装入独立合成战斗起始状态。
  const sampled=normal.filter(({n},i)=>i===0||n.name!==normal[i-1].n.name).slice(0,2);
  const hits=PCG_ROAD_SHINY.scan(native,100).merged.filter(h=>h.tier===0);must(hits.length,'真实扫描没有基础档闪点');
  for(const {i,n} of sampled){
   // 只从原生真实扫描的可捕获候选里挑选，避免测试回调把明知脱球的行当授权。
   let choice=null;for(const hit of hits){const K=hit.k,snap=JSON.parse(JSON.stringify(native));snap.wildN=K;snap.adv.node=i;snap.adv.battle=null;runtime.restore(JSON.stringify(snap));
    const before=g.S,projection=N.read(true),engine=PCG_ENCOUNTERS.create(projection,g.now()),odds=PCG_ACTUAL_ODDS.create(projection,g.now());
    must(projection?.wildN===K&&projection?.adv.chapter===chapter,'实时快照未对准真实历史存档');
    const forecast=R.natural(projection,K,K,engine,ch=>odds.eligible(ch,0));must(forecast?.index===i&&forecast.routeName===n.name&&forecast.candidates.length,'真实节点无法匹配 '+chapter+'/'+n.name);
    const stateBefore=JSON.stringify(before),routing=PCG_ROAD_DISPLAY_PLAN.buildRouting(new Map(),projection,K,K,engine,odds,0);
    const eligible=routing.species.filter(r=>r.natural&&forecast.candidates.some(c=>c.id===r.id)).map(r=>({...r,captureOutcome:PCG_CAPTURE_OUTCOME.evaluate(projection,r,K,odds)})).filter(r=>U.actionable(r,K)).sort((x,y)=>y.probability-x.probability);
    must(JSON.stringify(g.S)===stateBefore,'真实候选预览改动存档');if(eligible.length){choice={K,before,projection,engine,odds,forecast,stateBefore,row:eligible[0]};break;}
   }
   must(choice,'真实节点未找到可捕获候选 '+chapter+'/'+n.name);const {K,projection,engine,odds,forecast,stateBefore,row}=choice,oldId=row.id;
   must(row.natural&&row.entryK===K&&row.captureOutcome.state==='catch','候选必须真实可追踪');
   must(queryFixed(projection,K,row)&&JSON.stringify(g.S)===stateBefore,'实际精确查询入口漏同目标或更改游戏');
   // 已选定的预约仍对准实际 K；候选只读浏览/错误物种/错误 K 不可能凭空授权执行。
   const elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id);};let track;
   const reserve=PCG_ROAD_RESERVATION.create({get,remember(){},changed(){},clearTrack(){track=null;},view(){},current:()=>({save:N.read(),base:K}),canChange:()=>true});
   const picked=row;
   if(cases===0){const originalRead=PCG_SAVE.read;PCG_SAVE.read=()=>({...JSON.parse(JSON.stringify(g.S)),mons:null});const partial={...projection,mons:null};
    must(queryFixed(partial,K,row),'名单暂缺不应拦只读精确查询');
    must(!reserve.activateOrdinary(picked,K,engine.cacheKey(),0,partial,K,()=>{throw Error('库存基线缺失仍调用执行');},true,true,2,row.probability!==1),'缺失库存基线不能授权旧目标执行');
    PCG_SAVE.read=originalRead;must(JSON.stringify(g.S)===stateBefore,'部分只读改存档');
   }
   must(reserve.activateOrdinary(picked,K,engine.cacheKey(),0,projection,K,(r,k,ctx,t)=>{track={...r,K:k,contextKey:ctx,tier:t,scope:B.scope(projection),lastBase:K};return true;},true,true,2,row.probability!==1),'真实候选无法创建定向预约');
   must(reserve.record.id===oldId&&reserve.record.K===K&&reserve.canRun(projection,track)&&!reserve.canRun(projection,{...track,K:K+1})&&!reserve.canRun(projection,{...track,id:-1}),'预约与原 K/形态隔离失效');
   must(JSON.stringify(g.S)===stateBefore,'预约改游戏存档');
   T.Adventure.step();const fresh=g.S,b=fresh.adv.battle,e=b?.enemies?.find(m=>m.shiny);
   must(fresh.wildN===K+1&&b?.wk===K&&b.kind==='wild'&&e,'真实野战序号/异色属性不一致');
   must(forecast.candidates.some(x=>x.id===e.id&&x.probability>0),'真实原生异色物种不在候选 '+chapter+'/'+n.name+'/'+e.id);
   const projectedCapture=PCG_CAPTURE_OUTCOME.evaluate(N.read(true),{id:e.id,rate:T.Game.DEX[e.id].captureRate,probability:1},K,odds),nativeProb=T.Adventure.catchProb(T.Adventure.catchCtx(e));
   must(Math.abs(projectedCapture.probability-nativeProb)<1e-12,'原生真实战斗投球概率和候选不同');
   const after=N.read(true);must(after.adv.battle?.wk===K&&after.wildN===K+1,'实际战斗投影不一致');
   // 普通进章保护在真实野战期间阻止原生回退，保留当前战斗。
   const blocked=N.commit(chapter,()=>true,()=>true);must(blocked.clicked===false&&g.S.wildN===K+1&&g.S.adv.battle===b,'插件在真实野战重开回退');
   // 原生本身的 setChapter 会回退正在打的同一野遇；此调用仅在合成副本作为独立反例。
   must(T.Adventure.setChapter(chapter)===true&&g.S.wildN===K&&!g.S.adv.battle,'原生野战重开实际回退语义不同');
   outcomes.push({chapter,node:n.name,K,id:e.id,level:e.level,normal:true,locked:true,exactQuery:true,captureProbMatched:true,liveCaptureGuard:true,nativeRollback:true});cases++;
  }
 }
 // 在同一历史 Game 装入完整合成异色图鉴，核对真实原生已登记与正式推荐筛选的区别。
 runtime.restore(save);const complete=JSON.parse(JSON.stringify(g.S)),dexTarget=outcomes[0].id;
 complete.dex=Object.fromEntries(Object.keys(g.DEX).map(id=>[id,{shiny:true,regs:{kanto:true}}]));runtime.restore(JSON.stringify(complete));
 const completed=N.read(true),inventory=PCG_SHINY_INVENTORY.create(completed),dexRow={id:dexTarget,collection:inventory.inspect(dexTarget),shinyBonusGain:inventory.bonusGain(dexTarget)};
 must(g.shinyGot(dexTarget)&&dexRow.collection.registered&&!U.displayDexCandidates([dexRow],'bonus').length&&!U.displayDexCandidates([dexRow],'missing').length&&U.displayDexCandidates([dexRow],'all').length===1,'真实图鉴已登记与范围筛选不一致');
 // 读取保护仍允许展示，未知的写合同不能借普通重开取得垫步权限。
 runtime.restore(save);T.Adventure.setChapter(1);const s=g.S,chapter=s.adv.chapter;
 const pad=N.commit(chapter,()=>true,()=>true,'grass');
 const padUnknown=build==='ce02d6d06a';
 if(padUnknown)must(pad.clicked===false&&s.adv.chapter===chapter&&s.wildN===100,'未知构建误授权加速重开');
 else must(pad.clicked===true&&pad.ok===false&&s.adv.chapter===chapter&&s.wildN===100,'实际 Screen DOM 未完成时应返回已调用/待核实');
 // 用真实原生训练家/馆主开战检验垫步截点；不伪造战斗对象，不跳过未核实构建的许可。
 runtime.restore(save);T.Adventure.setChapter(1);const generated=JSON.parse(JSON.stringify(g.S)),lastWild=generated.adv.nodes.map(n=>n.type).lastIndexOf('wild'),trainer=generated.adv.nodes.findIndex((n,i)=>n.type==='trainer'&&i<lastWild),gym=generated.adv.nodes.map(n=>n.type).lastIndexOf('gym');
 must(trainer>=0&&gym>lastWild,'原生地图未生成所需截点');
 function fightAt(i,kind){const next=JSON.parse(JSON.stringify(generated));next.adv.node=i;next.adv.battle=null;runtime.restore(JSON.stringify(next));T.Adventure.step();must(g.S.adv.battle?.kind===kind&&g.S.wildN===100,'真实非野战未生成 '+kind);return g.S.adv.battle;}
 const mid=fightAt(trainer,'trainer'),midBlocked=N.commit(1,()=>true,()=>true,'grass');must(midBlocked.clicked===false&&g.S.adv.battle===mid&&g.S.wildN===100,'未刷完草位不能截断训练家');
 const tail=fightAt(gym,'gym'),plainBlocked=N.commit(1,()=>true,()=>true);must(plainBlocked.clicked===false&&g.S.adv.battle===tail,'普通导航不能截断尾馆主');
 const tailResult=N.commit(1,()=>true,()=>true,'grass');
 if(padUnknown)must(tailResult.clicked===false&&g.S.adv.battle===tail&&g.S.wildN===100,'未知构建尾馆主不能取得垫步执行权');
 else must(tailResult.clicked===true&&tailResult.ok===false&&!g.S.adv.battle&&g.S.adv.node===0&&g.S.wildN===100,'已核实尾馆主截点原生重开/待核实不符合');
 return {build,cases,actual,outcomes,dexFilter:true,partialPreview:true,padding:{unknown:padUnknown,clicked:pad.clicked,ok:pad.ok,reason:pad.reason??null,midTrainerRefused:true,ordinaryGymRefused:true,tailGymClicked:tailResult.clicked,tailGymOk:tailResult.ok??null,kUnchanged:g.S.wildN===100},strictPath6:false,limitations:['真实原生模块与正式候选/预约/导航桥；合成账号、惰性游戏 DOM','Screen 进章后 DOM 回执不完整；已调用结果不可重发，本轮不宣称完整路径6']};
}
function targetBerryScenario(){
 const must=(x,m)=>{if(!x)throw Error(build+' 目标用果 '+m);},g=T.Game,B=PCG_BERRIES,P=PCG_TARGET_BERRIES,N=PCG_NATIVE_NAVIGATION;
 const model=JSON.parse(save);model.items={'enigma-berry':2};model.buffs={};model.dex=Object.fromEntries([1,4,7,10,13,16,19,21,25,27,29,32,35,39,41,43,46,48,50,52,54,56,58,60].map(id=>[id,{regs:{kanto:true}}]));
 runtime.restore(JSON.stringify(model));T.Adventure.setChapter(1);
 const initial=g.S,now=g.now(),candidates=PCG_ROAD_SHINY.scan(initial,100).merged.filter(h=>h.tier===0);let proposal=null,redundantRefused=false;
 // 只在可核对的原生基础档近点中比较一个授权果，不假设任何未来路线或资源效果。
 // 发现器只评估原投影窗口；预约会跨同K的实际路线复核，无需用果即确认也应测试。
 for(const hit of candidates){const start=JSON.parse(JSON.stringify(initial));start.wildN=hit.k-40;runtime.restore(JSON.stringify(start));const s=N.read(true),scan={...PCG_ROAD_SHINY.scan(s,20),merged:[{...hit,gap:40}]},base=s.wildN,engine=PCG_ENCOUNTERS.create(s,now),odds=PCG_ACTUAL_ODDS.create(s,now),rows=PCG_ROUTING.build(s,base,hit.k,engine,ch=>odds.eligible(ch,0));
  const options={now,base,selected:['enigma-berry'],includeNonBonusForms:'all',etaFor:()=>[10000,20000],mode:'dex',lead:5,canSpend:(snapshot,key)=>B.count(snapshot,key)>1};
  const discovered=P.discover(s,scan,options),previews=P.createPreview()(s,scan.merged[0],rows,options).proposals;
  for(const p of [...(discovered?[discovered]:[]),...previews])if(p?.keys?.length===1&&p.keys[0]==='enigma-berry'&&p.track.probability===1){
   const q={id:p.track.id,K:p.track.K,tier:p.track.tier,scope:B.scope(s),base,lastBase:base,keys:p.keys},check=P.rebuildReservation(q,s,options);
   if(check.confirmed)redundantRefused=true;
   if(check.ready&&check.key==='enigma-berry'){proposal=p;break;}
  }
  if(proposal)break;
 }
 must(proposal,'真实固定K没有找到可证实的图鉴果目标');const s=N.read(true),track=proposal.track,id=track.id,K=track.K,scope=B.scope(s),stock=g.itemCount('enigma-berry');
 const record={id,K,tier:track.tier,scope,base:s.wildN,lastBase:s.wildN,keys:['enigma-berry']};
 const options={now,etaFor:()=>[10000,20000],lead:5,selected:['enigma-berry'],canSpend:(snapshot,key)=>B.count(snapshot,key)>1};
 const before=JSON.stringify(g.S),choice=P.choose(track,s,{now,selected:['enigma-berry'],allowCapture:false,allowShiny:false,eta:[10000,20000]});
 const plan=P.rebuildReservation(record,s,options);must(choice.keys.includes('enigma-berry')&&plan.ready&&plan.key==='enigma-berry'&&plan.track.id===id&&plan.track.K===K,'计划未绑定同账号同目标同K '+JSON.stringify({id,K,scope,stock,choice:choice.keys,choiceReason:choice.reason,plan:{state:plan.state,reason:plan.reason,key:plan.key,trackId:plan.track?.id,trackK:plan.track?.K}}));
 must(JSON.stringify(g.S)===before,'目标比较误写真实游戏');
 const denied=[P.rebuildReservation({...record,scope:'other'},s,options),P.rebuildReservation({...record,id:999999},s,options),P.rebuildReservation(record,s,{...options,canSpend:()=>false}),P.rebuildReservation({...record,K:K+1},s,options)];
 must(denied.every(p=>!p.ready)&&g.itemCount('enigma-berry')===stock,'错账号/错目标/库存保留/错误K仍允许用果');
 // 明确绑定的真实计划就绪后在合成 Game 内消费，实际读取果效及剩余库存重新规划。
 const consumed=g.useBuffBerry(plan.key);must(consumed&&g.itemCount('enigma-berry')===stock-1&&g.itemCount('enigma-berry')===1,'真实原生消耗或库存留存不符');
 const actual=N.read(true),active=g.buff('dex'),again=P.rebuildReservation(record,actual,options),evaluated=P.choose(track,actual,{now,selected:['enigma-berry'],allowCapture:false,allowShiny:false,eta:[10000,20000]});
 must(active?.key==='enigma-berry'&&again.confirmed&&again.row?.id===id&&again.row.K===K&&!evaluated.keys.length&&g.itemCount('enigma-berry')===1,'实际果效未确认目标或重复消费推荐');
 return {id,K,tier:track.tier,redundantRefused,ready:true,readOnlyBefore:true,wrongAccountRefused:true,wrongTargetRefused:true,wrongKRefused:true,reserveFloorRefused:true,actualFruit:active.key,stockBefore:stock,stockAfter:g.itemCount('enigma-berry'),confirmedSameK:true,noRepeat:true};
}
function startRunner(){
 const must=(x,m)=>{if(!x)throw Error(build+' '+m);},g=T.Game,N=PCG_NATIVE_NAVIGATION,R=PCG_ROUTING,B=PCG_BERRIES;
 runtime.restore(save);T.Adventure.setChapter(0);const original=g.S,projection=N.read(true),engine=PCG_ENCOUNTERS.create(projection,g.now()),odds=PCG_ACTUAL_ODDS.create(projection,g.now());
 let chosen=null;
 for(const h of PCG_ROAD_SHINY.scan(projection,100).merged.filter(h=>h.tier===0)){
  for(const row of R.build(projection,projection.wildN,h.k,engine,ch=>odds.eligible(ch,0))){const target={...row,K:h.k,captureOutcome:PCG_CAPTURE_OUTCOME.evaluate(projection,row,h.k,odds)},routes=row.routes.filter(r=>r.chId===1&&r.probability===1);
   const plan=R.selectRoute({...target,routes},projection.wildN,true);if(plan&&target.captureOutcome.state==='catch'){chosen={...target,...plan,routes,tier:0};break;}}
  if(chosen)break;
 }
 must(chosen,'无实际合法精准进图窗口');const initial=JSON.parse(JSON.stringify(original));initial.wildN=chosen.entryK;initial.adv.node=initial.adv.nodes.length-1;initial.adv.battle=null;runtime.restore(JSON.stringify(initial));
 const fresh=N.read(true),e=PCG_ENCOUNTERS.create(fresh,g.now());let track={...chosen,entryPool:chosen.entries,scope:B.scope(fresh),manual:true,fixedTarget:true,restarted:false,lastBase:fresh.wildN,contextKey:e.cacheKey()};
 const NativeDate=Date;globalThis.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[g.now()]));}static now(){return g.now();}};
 const els=new Map(),get=k=>{if(!els.has(k))els.set(k,{});return els.get(k);};
 const reservation=PCG_ROAD_RESERVATION.create({get,remember(){},changed(){},clearTrack(){},view(){},current:()=>({save:N.read(),base:fresh.wildN}),canChange:()=>true});
 must(reservation.activateOrdinary(chosen,chosen.K,e.cacheKey(),0,fresh,fresh.wildN,()=>true,true,true,1,false),'执行前真实固定身份未建立');
 const runner=PCG_TRACKING_RUNNER.create({getTrack:()=>track,enabled:()=>reservation.canRun(N.read(),track),busy:()=>false,lock:()=>true,collapse(){},refresh(){},clock:()=>g.now()});
 const initialRequests=roadTrace.filter(x=>x.command==='enter').length;runner.pulse();
 globalThis.roadRuntimeTrial={track,runner,reservation,initialRequests,entry:fresh.wildN};return {K:track.K,id:track.id,entry:track.entryK,initialRequests};
}
function finishRunner(){const q=roadRuntimeTrial,before=roadTrace.filter(x=>x.command==='enter').length;
 if(!q.track.failure||before!==q.initialRequests+1)throw Error(build+' 真实原生回调失败未硬停止或未提交唯一请求：'+JSON.stringify({failure:q.track.failure,before,busy:q.runner.busy,critical:q.runner.critical,message:q.runner.message}));
 for(let i=0;i<8;i++)q.runner.pulse();const after=roadTrace.filter(x=>x.command==='enter').length;
 if(after!==before||T.Game.S.adv.chapter!==1||T.Game.S.wildN!==q.entry)throw Error(build+' 原生未知回调后重复提交或改计数');
 return {calledOnce:true,hardStop:true,notReplayed:true,chapter:T.Game.S.adv.chapter,K:T.Game.S.wildN,reason:q.track.failure};
}
function run(dir,selected=builds){for(const build of selected){assert.ok(builds.includes(build));const lab=openHistoricalGame(path.join(dir,'app.'+build+'.js'),fixture(),{fullModules:true,originalBusiness:true,modules});
 assert.equal(lab.runJSON('('+env.toString()+')()'),true,'原生 namespace 非预期结构');
 for(const f of ['navigation-main.js','navigation-bridge.js'])assert.equal(lab.runJSON(`(()=>{(0,eval)(${JSON.stringify(fs.readFileSync(path.join(root,f),'utf8'))});return true;})()`),true);
 const connection=lab.runJSON('('+attach.toString()+')()');assert.ok(connection.available&&connection.scope&&connection.read===100,'原生桥无真实数据');
 assert.equal(lab.runJSON(`(()=>{globalThis.queryFixed=${queryFixed.toString()};return true;})()`),true);
 const result=lab.runJSON('('+scenario.toString()+')()'),start=lab.runJSON('('+startRunner.toString()+')()'),runner=lab.runJSON('('+finishRunner.toString()+')()'),targetBerry=lab.runJSON('('+targetBerryScenario.toString()+')()');console.log(JSON.stringify({sha256:lab.sha,connection,...result,runner:{start,...runner},targetBerry}));
}}
if(require.main===module){assert.ok(process.argv[2]);run(process.argv[2],process.argv.length>3?process.argv.slice(3):builds);}

module.exports={fixture,env,attach,modules};
