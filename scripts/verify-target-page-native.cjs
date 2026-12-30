'use strict';
// 原生业务 + 正式 MAIN/隔离桥 + 目标用果协调器。合成账号与惰性 DOM，不是 Chrome 视觉验收。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const modules=['data.js','catch-data.js','prevoLevel.js','habitats.js','encounter-data.js','save-store.js','road-shiny.js','encounters.js','routing.js','berries.js','actual-odds.js','shiny-bonus.js','shiny-inventory.js','capture-outcome.js','tracking-controller.js','tracking-recovery.js','tracking.js','map-actions.js','hud-ui.js','road-display-plan.js','target-berries.js','berry-native.js','cloud-account-epoch.js'];
function setup(){
 const G=T.Game,B=PCG_BERRIES,P=PCG_TARGET_BERRIES,N=PCG_NATIVE_NAVIGATION;
 const check=(ok,msg)=>{if(!ok)throw Error(msg);};
 const model=JSON.parse(save);model.items={'enigma-berry':2};model.buffs={};model.adv.gifts={...model.adv.gifts,magikarp:true,fossil:true}; // 合成账号此前已经领取该路线一次性赠礼；不在测试中跳过真实弹窗。
 model.dex=Object.fromEntries([1,4,7,10,13,16,19,21,25,27,29,32,35,39,41,43,46,48,50,52,54,56,58,60].map(id=>[id,{regs:{kanto:true}}]));
 runtime.restore(JSON.stringify(model));T.Adventure.setChapter(1);
 const initial=JSON.parse(JSON.stringify(G.S)),now=G.now(),hits=PCG_ROAD_SHINY.scan(N.read(true),100).merged.filter(h=>h.tier===0);
 const options={now,etaFor:()=>[10000,20000],lead:5,selected:['enigma-berry'],includeNonBonusForms:'all',canSpend:(s,key)=>B.count(s,key)>1,mode:'dex'};
 let record=null;
 for(const hit of hits){
  const s={...initial,wildN:hit.k-40};runtime.restore(JSON.stringify(s));
  const live=N.read(true),base=live.wildN,scan={...PCG_ROAD_SHINY.scan(live,20),merged:[{...hit,gap:40}]},engine=PCG_ENCOUNTERS.create(live,now),odds=PCG_ACTUAL_ODDS.create(live,now),rows=PCG_ROUTING.build(live,base,hit.k,engine,ch=>odds.eligible(ch,hit.tier));
  const discovered=P.discover(live,scan,options),previews=P.createPreview()(live,scan.merged[0],rows,{...options,base}).proposals;
  for(const p of [...(discovered?[discovered]:[]),...previews])if(p.keys?.length===1&&p.keys[0]==='enigma-berry'&&p.track.probability===1){
   const candidate={id:p.track.id,K:p.track.K,tier:p.track.tier,scope:B.scope(live),base,lastBase:base,keys:p.keys};
   const ready=P.rebuildReservation(candidate,live,options);
   if(ready.ready&&Number.isSafeInteger(ready.track?.entryK)){
    const entry=ready.track.entryK,model=JSON.parse(JSON.stringify(G.S));model.wildN=entry;runtime.restore(JSON.stringify(model));
    const atEntry=P.rebuildReservation(candidate,N.read(true),options);
    if(atEntry.ready&&atEntry.track?.entries?.includes(entry)){record=candidate;break;}
    runtime.restore(JSON.stringify(s));
   }
  }
  if(record)break;
 }
 check(record,'实际图鉴果方案未找到');G.save();
 try{T.App.show('pokedex');}catch(e){if(!(e instanceof TypeError)||!String(e).includes('null'))throw e;}
 check(T.App.current==='pokedex','图鉴原生栏目未进入');
 const field={value:'异色宝可梦',selectionStart:1,selectionEnd:3,selectionDirection:'forward',scrollTop:10,tagName:'INPUT'};
 document.activeElement=field;document.scrollingElement={scrollTop:40,scrollLeft:0};globalThis.scrollY=20;globalThis.scrollX=0;
 const get=document.getElementById;document.getElementById=id=>id==='pc-page-mode'?{value:'strict'}:get?.call(document,id)||null;
 globalThis.targetState={record,options,field,check,readPlan:()=>P.rebuildReservation(record,N.read(true),options),view:()=>[T.App.current,document.activeElement===field,field.value,field.selectionStart,field.selectionEnd,field.selectionDirection,document.scrollingElement.scrollTop,scrollY]};
 return {record,time:G.time(),before:targetState.view(),scope:N.liveScope(),revision:N.read(true).accountRevision};
}
function finish(){
 const {record,options,check,view,readPlan}=targetState,G=T.Game,N=PCG_NATIVE_NAVIGATION,R=PCG_ROUTING;
 const p=readPlan();check(p.confirmed&&p.row?.id===record.id&&p.row.K===record.K,'实际果效未确认同一目标 '+JSON.stringify({state:p.state,reason:p.reason}));
 const row=p.row,entry=G.S.wildN;check(row.entries?.includes(entry),'当前合法入口在消费后改变');
 // 用果到入图不重新加载、不改变游戏状态；只有进入前的合成夹具定位了合法 K。
 const base=N.read(true),engine=PCG_ENCOUNTERS.create(base,G.now()),track={...row,K:record.K,tier:record.tier,scope:record.scope,entryPool:row.entries,contextKey:engine.cacheKey(),lastBase:entry};
 const planned=PCG_TRACKING.landing(track,base,entry,engine);check(planned,'合成入口没有合法落点 '+JSON.stringify({entry,K:record.K,id:record.id,row:{ch:row.chId,j:row.j,entries:row.entries},base:base.wildN,prediction:engine.predict(engine.nodes(row.chId)[record.K-entry],row.chId,record.K)}));const enter=N.commit(row.chId,f=>f.wildN===entry&&!!PCG_TRACKING.landing(track,f,entry,PCG_ENCOUNTERS.create(f,G.now())), (f,k)=>PCG_TRACKING.landed(track,f,k??f.wildN,PCG_ENCOUNTERS.create(f,G.now())));
 check(enter.ok&&enter.clicked&&!enter.plan?.landingUnverified&&Number.isInteger(enter.plan?.landingIndex),'真实原生进图或落点回执失败 '+JSON.stringify(enter));check(T.App.current==='pokedex','进图抢占图鉴');
 // 已由真实原生入图生成并核验实际落点。合成夹具将中间普通进度定位到该真实节点，单独执行实际遭遇与捕获。
 const map=JSON.parse(JSON.stringify(runtime.savedCopy()));map.wildN=record.K;map.adv.node=enter.plan.landingIndex;map.adv.battle=null;runtime.restore(JSON.stringify(map));G.save();
 const beforeCapture=PCG_CAPTURE_OUTCOME.snapshot(N.read(true),track);
 const events=[...T.Adventure.step()];for(let i=0;i<500&&G.S.adv.battle;i++)events.push(...T.Adventure.step());
 const e=events.find(x=>x.type==='capture'&&x.enemy?.id===record.id&&x.enemy.shiny===true&&x.success),caught=PCG_CAPTURE_OUTCOME.confirmed(beforeCapture,N.read(true),N.evidence(track));
 check(e&&caught,'实际捕获缺少入包回执 '+JSON.stringify({K:record.K,id:record.id,liveK:G.S.wildN,events:events.slice(-8),state:{ch:G.S.adv.chapter,node:G.S.adv.node,paused:G.S.adv.paused,step:G.S.adv.nodes[G.S.adv.node],battle:G.S.adv.battle?.kind,team:G.S.team,road:G.S.road}}));
 G.save();const disk=runtime.savedCopy();
 check(disk.mons.some(m=>m.uid===caught.uid&&m.wk===record.K&&m.id===record.id)&&disk.items['enigma-berry']===1,'真实存档捕获或果数量不符');
 return {target:record.id,K:record.K,entry,capture:true,syntheticProgress:true,landingIndex:enter.plan.landingIndex,stock:disk.items['enigma-berry'],view:view(),receipt:true};
}
async function run(file){
 const raw=fs.readFileSync(file),lab=openHistoricalGame(file,fixture(),{fullModules:true,originalBusiness:true,clockFixture:true});
 attach(lab,raw,{holdout:false,modules,probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION,s=n.read(true);return {rule:n.roadRuleStatus(true),rate:s?.adv.roadRate,habitat:s?.adv.habitatStamp}})()',ready:r=>r?.rule?.quiet&&r.rule.verified&&r.rate?.base&&r.habitat?.verified});
 const init=lab.runJSON('('+setup.toString()+')()'),memory={},storage={async get(k){return {[k]:structuredClone(memory[k])};},async set(v){Object.assign(memory,structuredClone(v));}};
 class Clock extends Date{static now(){return init.time;}}
 const app=require('../tests/helpers.cjs').load({Date:Clock,document:{hidden:false,querySelector:()=>null,querySelectorAll:()=>[]},setTimeout:fn=>fn(),clearTimeout});
 const read=()=>lab.runJSON('PCG_NATIVE_NAVIGATION.read(true)'),disk=()=>lab.runJSON('runtime.savedCopy()'),nativeScope=()=>lab.runJSON('PCG_NATIVE_NAVIGATION.liveScope()');
 app.PCG_SAVE.read=disk;app.PCG_NATIVE_NAVIGATION.read=read;app.PCG_NATIVE_NAVIGATION.liveScope=nativeScope;
 app.PCG_PAGE_POLICY={strict:()=>true,ticket:()=>({alive:()=>true})};
 let calls=0;app.PCG_NATIVE_NAVIGATION.berryCommand=(consume,args)=>{
  if(consume){assert(memory[app.PCG_BERRY_ACTIONS.journalKey(init.scope)]?.proof,'真实提交前扩展消费账本缺失');calls++;}
  return lab.runJSON('PCG_NATIVE_NAVIGATION.berryCommand('+consume+','+JSON.stringify(args)+')');
 };
 const coord=app.PCG_BERRY_ACTIONS.createCoordinator({coordinate:require('../operation-client.js').create(require('../tests/operation-port-fixture.cjs').runtime(storage),{module:'berry'}),storage,read,readSaved:disk,nativeScope,clock:()=>init.time});
 const rec=init.record,target={id:rec.id,K:rec.K,tier:rec.tier,key:'enigma-berry',count:1,round:[rec.K,rec.id,rec.tier,rec.base].join(':')};
 const valid=()=>lab.runJSON('targetState.readPlan().ready');
 const r=await app.PCG_BERRY_ACTIONS.eat('enigma-berry',valid,{reserve:1,stack:false,target,coordination:coord});
 assert(r.ok&&calls===1&&disk().items['enigma-berry']===1,JSON.stringify({r,calls}));
 assert.deepEqual(lab.runJSON('targetState.view()'),init.before);assert.equal(await coord.peek(),null);
 assert.equal((await app.PCG_BERRY_ACTIONS.eat('enigma-berry',valid,{reserve:1,stack:false,target,coordination:coord})).clicked,false);assert.equal(calls,1);
 const result=lab.runJSON('('+finish.toString()+')()');assert.deepEqual(result.view,init.before);
 console.log(JSON.stringify({sha:lab.sha,syntheticDom:true,base:rec.base,before: init.before,consumptions:calls,...result}));
}
(async()=>{for(const f of process.argv.slice(2))await run(f);})().catch(e=>{console.error(e.stack);process.exitCode=1});
