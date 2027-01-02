'use strict';
// 原生现象专项：每个独立合成账户只生成一次路线，不改原生 RNG/地图，不访问玩家存档。
// 在同一已生成地图副本中选择一个真实预测闪点，调用原生 step 直至捕获回执。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs');
const {fixture}=require('./verify-historical-road-runtime.cjs');
const modules=['data.js','catch-data.js','prevoLevel.js','habitats.js','encounter-data.js','save-store.js','road-shiny.js','encounters.js','routing.js','berries.js','actual-odds.js','shiny-bonus.js','shiny-inventory.js','capture-outcome.js','tracking-controller.js','tracking-recovery.js','tracking.js','map-actions.js','hud-ui.js','wishlist.js','road-display-plan.js'];
function trial(kind,route1=false){
 const G=T.Game,N=PCG_NATIVE_NAVIGATION,R=PCG_ROUTING,C=PCG_CAPTURE_OUTCOME,S=PCG_ROAD_SHINY,must=(ok,msg)=>{if(!ok)throw Error(msg)};
 const rule=T.CONFIG.PHENOMENA.KINDS[kind],eligible=T.STORY.CHAPTERS.flatMap((c,i)=>T.CONFIG.PHENOMENA.REGIONS.includes(T.STORY.regionOf(i)?.key)?c.steps.filter(x=>x.kind==='route'&&x.wild&&rule.bg.includes(x.bg)).map(x=>({i,chapter:c.name,route:x.name,bg:x.bg,wild:x.wild})):[]);
 const attempts=[],tested=[],withheld=[];
 for(let seed=1;seed<=(route1?160:72)&&!tested.length;seed++){
   const model=JSON.parse(save);model.trainer.id=420000+seed;model.trainer.since+=seed*86400;
   model.mons=[{...model.mons[0],id:150,level:100,rank:5}];model.team=['starter'];model.road=['starter'];
   model.dex=Object.fromEntries(Object.keys(G.DEX).map(id=>[id,{shiny:true,regs:{unova:true}}]));model.adv.unlocked=T.STORY.CHAPTERS.length-1;
   runtime.restore(JSON.stringify(model));for(const r of T.STORY.REGIONS)if(r.dex&&!r.wip)r.open=true;
   const choices=route1?[66]:[...new Set(eligible.map(x=>x.i))],chapter=choices[(seed-1)%choices.length];must(T.Adventure.setChapter(chapter),'原生不能进章节 '+chapter);
   const raw=G.S.adv.nodes,indices=raw.map((n,i)=>n.type==='wild'&&n.phenom===kind&&(!route1||n.name==='Route 1')?i:-1).filter(i=>i>=0);
   attempts.push({seed,chapter,phenomena:indices.length});
   for(const index of indices){
      const snap=JSON.parse(JSON.stringify(G.S));snap.adv.node=index;runtime.restore(JSON.stringify(snap));
      const projection=N.read(true),engine=PCG_ENCOUNTERS.create(projection,G.now()),proof=projection?.adv?.nodes?.[index]?.phenomenon,n=R.natural(projection,100,100,engine,()=>true);
      if(!n?.phenomenon){const p=projection?.adv?.nodes?.[index],identity=projection?.adv?.routeIdentities?.[p?.routeId],match=engine.nodes(chapter).filter(r=>r.name===(identity||p)?.name);withheld.push({seed,chapter,index,proof,node:p,identity,match});continue;}
      // 只选择本合成账户原生实际预测的闪点与无额外树果的成功投球。不是线上设置K。
      const scan=S.scan(projection,30000);must(scan.ready,'原生扫描未就绪');
      let picked;
      for(const hit of scan.merged.filter(h=>h.tier===0)){
         const k=hit.k,fixture={...snap,wildN:k};runtime.restore(JSON.stringify(fixture));
         const live=N.read(true),e=PCG_ENCOUNTERS.create(live,G.now()),odds=PCG_ACTUAL_ODDS.create(live,G.now()),beforeState=JSON.stringify(G.S);
         const next=R.natural(live,k,k,e,ch=>odds.eligible(ch,0));
         if(!next?.phenomenon)continue;
         const candidates=next.candidates.filter(c=>c.probability>0).map(c=>({...c,K:k,rate:G.DEX[c.id]?.captureRate,chId:chapter}));
         // 数字分支专属物种验证：证明不只使用各现象共有的普通 local 分支。
         const branches=proof.branches;let remainder=G.fixedRoll('wildsp',k,2)*branches.reduce((n,[,w])=>n+w,0);
         const branch=branches.find(([,w])=>(remainder-=w)<=0)?.[0];
         if(!route1&&(!/^\d+$/.test(branch||'')||!candidates.some(c=>c.id===Number(branch))))continue;
         if(!candidates.length||!candidates.every(c=>C.evaluate(live,c,k,odds).state==='catch'))continue;
         must(JSON.stringify(G.S)===beforeState,'预测改存档');
         const base=R.build(live,k,k,e,()=>true),withLive=R.withNatural({species:base},live,k,k,e,()=>true);
         must(!base.some(r=>r.routes?.some(x=>x.phenomenon))&&candidates.every(c=>withLive.species.find(x=>x.id===c.id)?.routes.some(x=>x.natural&&x.phenomenon)),'真实现象和未来重开隔离错误');
         picked={k,candidates,odds,live,branch};break;
      }
      if(!picked)continue;
      const {k,candidates,odds,live,branch}=picked;
      const baselines=candidates.map(row=>C.snapshot(live,row));
      const trace=[...T.Adventure.step()],enemy=G.S.adv.battle?.enemies?.find(m=>m.shiny),battle=G.S.adv.battle;
      must(enemy&&battle.wk===k&&G.S.wildN===k+1&&candidates.some(c=>c.id===enemy.id),'原生实际现象闪物种或K不匹配 '+JSON.stringify({kind,k,enemy,battle,candidates}));
      const actualProb=T.Adventure.catchProb(T.Adventure.catchCtx(enemy)),row=candidates.find(c=>c.id===enemy.id);
      must(Math.abs(C.evaluate(N.read(true),row,k,odds).probability-actualProb)<1e-12&&[0,1,2,3].every(i=>G.fixedRoll('wildcatch',k,i)<Math.pow(actualProb,.25)),'真实投球概率和四次判定不一致');
      for(let i=0;i<100&&G.S.adv.battle;i++)trace.push(...T.Adventure.step());
      const event=trace.find(e=>e.type==='capture'&&e.enemy?.id===enemy.id),before=baselines.find(x=>x.id===enemy.id),caught=C.confirmed(before,N.read(true),N.evidence({...row,K:k,scope:before.scope}));
      must(event?.success&&caught?.id===enemy.id&&caught.wk===k,'原生真实捕获/回执失败 '+JSON.stringify({kind,k,id:enemy.id,event,trace:trace.slice(-8).map(x=>x.type),battle:G.S.adv.battle?.kind}));
      G.save();const disk=runtime.savedCopy();must(disk.mons.some(m=>m.uid===caught.uid&&m.id===enemy.id&&m.wk===k),'原生保存无准确K捕获回执');
      tested.push({kind,seed,chapter,index,route:raw[index].name,weather:proof.wx,k,branch,candidates,actual:enemy.id,actualProb,captured:true,persisted:true,extraFruit:0,readOnly:true});break;
   }
 }
 return {kind,rule,eligible,attempts,tested,withheld};
}

function starterProof(){
 const P=PCG_NATIVE_PREDICTION_CONTRACT,ids=[66,84,85,87,89,91,94,95],must=(ok,msg)=>{if(!ok)throw Error(msg)};
 const reader=P.createHabitatReader(),clone=row=>Object.defineProperties({},Object.getOwnPropertyDescriptors(row));
 const cs=[...T.STORY.CHAPTERS],ns={Game:T.Game,STORY:{...T.STORY,CHAPTERS:cs},HABITATS:T.HABITATS,ENCOUNTERS:T.ENCOUNTERS,EVOLUTIONS:T.EVOLUTIONS,CONFIG:T.CONFIG};
 const result=()=>reader.read(ns,null,true);
 const verified=ids.map(i=>[i,result().encounters.chapters[i]]);
 must(verified.every(([,ok])=>ok),'八个原生初始伙伴getter章节未恢复 '+JSON.stringify(verified));
 const original=cs[66],chapter=clone(original),steps=[...original.steps],gym=clone(steps[10]),route=clone(steps[1]);chapter.steps=steps;steps[10]=gym;steps[1]=route;cs[66]=chapter;
 // 同形的真实只读描述符，闭包一旦调用便报错；证明预测读取不执行已准许getter。
 let calls=0;
 const map={},state={STORY:{starterOf(){calls++;throw Error('只读不应调用getter')}}},game={},starter='unova',key='team',base={};
 const approved=()=>{const v=map[state.STORY.starterOf(game,starter)];return v&&key in v?v[key]:base[key]};
 Object.defineProperty(gym,'team',{get:approved,enumerable:true,configurable:true});
 must(result().encounters.chapters[66]===true&&calls===0,'已准许非野战getter被执行或标记不一致');
 // 热路径缓存必须重新检查路线的数据属性和未知非野战getter；其它章保持有效。
 const previous=route.lv;route.lv=[2,5];
 must(result().encounters.chapters[66]===false&&result().encounters.chapters[84]===true,'路线变化被错误放行');
 route.lv=previous;must(result().encounters.chapters[66]===true,'原字段恢复失败');
 const poison=()=>{calls++;throw Error('未知getter不应调用')};
 Object.defineProperty(route,'areas',{get:poison,enumerable:true,configurable:true});
 must(result().encounters.chapters[66]===false&&calls===0,'野遇getter被执行或放行');
 Object.defineProperty(route,'areas',{value:original.steps[1].areas,writable:true,enumerable:true,configurable:true});
 must(result().encounters.chapters[66]===true,'原野遇数据恢复失败');
 Object.defineProperty(gym,'team',{get:poison,enumerable:true,configurable:true});
 must(result().encounters.chapters[66]===false&&calls===0,'未知非野战getter被执行或放行');
 return {verified,calls,changedRouteRejected:true,wildGetterRejected:true,unknownStarterGetterRejected:true,unrelatedChapterKept:true};
}

const route1=process.argv.includes('--route1'),file=process.argv[2],raw=fs.readFileSync(file),batches={};let sha,reference;
let starterReport;
for(const kind of route1?['grass']:process.argv.includes('--all')?['grass','shadow','dust','ripple']:['grass','shadow']){
 const lab=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,clockFixture:true,randomSeed:20270102});
 attach(lab,raw,{holdout:false,modules,probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION;return {...n.roadRuleStatus(true),rate:n.read(true)?.adv?.roadRate,habitat:n.read(true)?.adv?.habitatStamp}})()',ready:r=>r?.verified&&r?.quiet&&r?.rate?.base&&r?.habitat?.verified});
 sha=lab.sha;reference=lab.referenceSha;
 if(route1)starterReport=lab.runJSON('('+starterProof.toString()+')()');
 batches[kind]=lab.runJSON('('+trial.toString()+')('+JSON.stringify(kind)+','+route1+')');
}
console.log(JSON.stringify({sha,reference,starterReport,batches},null,2));
for(const [kind,report] of Object.entries(batches))assert.ok(report.tested.length,kind+' 未取得原生专属数字分支捕获样本');
