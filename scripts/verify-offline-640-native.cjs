'use strict';
const fs=require('node:fs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const engine=fs.readFileSync('sandbox/raidlab-engine.js','utf8');
const teamIds=[248,635,461,625,553,359];
const base=tick=>({...fixture(),lastTick:tick,wildN:100,mons:teamIds.map((id,i)=>({id,uid:'u'+i,level:100,rank:5,shiny:true,xp:0})),team:teamIds.map((_,i)=>'u'+i),road:teamIds.map((_,i)=>'u'+i),stats:{battles:100,throws:0,caught:0},dex:{},elite:{},adv:{...fixture().adv,unlocked:100,chapter:0,nodes:[],speed:1,paused:false}});
async function probeThrow(rr,t,prob,day){
 const G=T.Game,anchor=G.S.lastTick,span=60000;
 rr.clock.raidTime=anchor+span;const initial=T.Adventure.offline(span);initial.run(0);
 const seed=JSON.parse(JSON.stringify(G.S)),enemy=seed.adv.battle?.enemies?.[0];if(!enemy)throw Error('原生未建立实际敌人');
 // 合成最终低HP途中战斗；仅在隔离副本覆盖一次投球的原生分支。
 enemy.hp=1;
 if(enemy.trio){enemy.ph=enemy.trio.length-1;enemy.id=enemy.trio[enemy.ph]}
 seed.lastTick=anchor;
 const rolls=k=>[0,1,2,3].map(i=>G.fixedRoll('bosscatch',k,i)),good=k=>rolls(k).every(v=>v<Math.pow(prob,.25));
 const ks=[1,2,3];while(ks.length<1000)ks.push(ks.length+1);
 const samples=[ks.find(k=>!good(k)),ks.find(good)];if(samples.some(k=>!k))throw Error('未找到固定投球序号');
 const results=[];
 for(const k of samples){
   const snapshot={...seed,bossN:k-1},text=JSON.stringify(snapshot),trial=boot(PCG_OFFLINE_COMPAT.sourceWithoutStartup(raw),text,day?JSON.stringify(day):null);
   trial.restore(text);await T.MegaRaid?.loadWeek?.();const s=T.Game.S,proof=probeReceipt(t,s,anchor,span);
   trial.clock.raidTime=anchor+span;const sim=T.Adventure.offline(span);
   for(let i=0;i<60&&!sim.done&&!sim.failed;i++){sim.run(0);if(s.stats.throws>seed.stats.throws)break}
   const record=s.elite?.[t.worldChroma?t.foe:t.id]?.[t.mega?'mc':'cx'];
   const received=s.mons.find(x=>x.uid===record?.uid),checked=proof(sim.sum),plugin=PCG_OFFLINE_PREFS.captureProof({id:t.id,target:t,tick:anchor},s,()=>true);
   if(s.bossN!==k||checked!==good(k)||plugin!==good(k)||!!received!==good(k))throw Error('投球或回执不一致 '+JSON.stringify({k,good:good(k),checked,plugin,record,received,bossN:s.bossN,throws:s.stats.throws,summary:sim.sum}));
   results.push({k,success:good(k),checked,plugin,record,received:received&&{uid:received.uid,id:received.id,shiny:received.shiny,wbt:received.wbt},bossN:s.bossN});
 }
 return results
}
function exec(model,fn,day){
 const l=openHistoricalGame(process.argv[2],model,{originalBusiness:true,fullModules:true,modules:['offline-preferences.js','native-legend-depart.js']});
 l.runJSON('(()=>{'+engine+';globalThis.probeDispatch=dispatch;globalThis.probeWin=windowOf;globalThis.probeReceipt=zoneCaptureReceipt;globalThis.probeMember=megaMember;globalThis.probeSelected=megaSelected;globalThis.probeSequence=bossCaptureSequence;return true})()');
 l.runJSON('(()=>{globalThis.probeThrow='+probeThrow.toString()+';return true})()');
 l.startAsync('(async()=>{const rr=boot(PCG_OFFLINE_COMPAT.sourceWithoutStartup(raw),save,'+JSON.stringify(day&&JSON.stringify(day))+');rr.restore(save);return await ('+fn.toString()+')(rr)})()');return l.finishAsync();
}
const tick=Date.parse('2026-12-29T09:00:00Z'),day={v:1,day:'2026-12-29',mega:{week:'2026-12-29',boss:73821},raids:{}};
let m=base(tick);m.adv.zone={id:73831,foe:73831,level:100,back:0,elite:1,mcap:true};m.elite[73831]={mc:{tries:300}};m.megaRaid={ignoreLock:true,pick:{w:'2026-12-29',id:73831}};
try{console.log('mega',JSON.stringify(exec(m,async(rr)=>{await T.MegaRaid.loadWeek();const s=T.Game.S,t={kind:'zone',id:73831,foe:73831,mega:true};s.megaRaid={ignoreLock:true,pick:{w:'2026-12-29',id:73831}}; s.mons.push({id:383,uid:'own-groudon',level:100,rank:5,shiny:false,xp:0});s.elite[73831]={mc:{tries:300}};const started=T.Adventure.startZone(73831,7);if(!started||!probeMember(73831)||!probeSelected(73831))throw Error('原生周选目标未进入');return {week:T.MegaRaid.week(),boss:T.MegaRaid.boss(),bosses:T.MegaRaid.bosses(),chosen:T.MegaRaid.chosen(),odds:T.MegaRaid.odds(73831,false),member:probeMember(73831),selected:probeSelected(73831),started,zone:s.adv.zone,ready:T.MegaRaid.ready(73831),window:started?probeWin(t,s):null,raw:s.elite[73831],captures:started?await probeThrow(rr,t,T.MegaRaid.odds(73831,false),{v:1,day:'2026-12-29',mega:{week:'2026-12-29',boss:73821},raids:{}}):null};},day)))}catch(e){console.log('mega error',e.message);process.exitCode=1}
const wTick=Date.parse('2026-12-28T09:00:00Z'),first=Date.parse('2026-12-25T17:00:00Z'),fall=Date.parse('2026-12-27T10:00:00Z'),s2=Date.parse('2026-12-28T08:00:00Z');
for(const multi of [false,true]){
 const w=base(wTick);w.wb={caught:1,tryEd:1,fight:{first,n:1,fallAt:fall,s2,type:'dragon',...multi?{types:['dragon','fire','water']}:{} }};
 try {console.log('world',multi,JSON.stringify(exec(w,async(rr)=>{
 const s=T.Game.S,W=T.WorldBoss,L=T.LegendZones,st=W.state(),foe=W.shinyId(st);
 s.elite[foe]={ed:1,t:5,r:{t:5,ats:{}},cx:{won:s.lastTick-1000}};
 const open=L.eliteOpen(L.get(493)),stage=L.chromaStage(493),started=T.Adventure.startZone(493,6);
 const t=PCG_OFFLINE_PREFS.target(s);
 const live=PCG_NATIVE_LEGEND_DEPART.worldChromaPhase(T,s),scope='17:42|all';const resume=PCG_OFFLINE_PREFS.restartableChroma({id:493,target:t,tick:s.lastTick-1,roll:0,limit:1},s,{scope,lockKnown:true,lost:false,cloud:false,catchup:false,simulating:false,chromaCapture:live},scope);if(!live||!resume)throw Error('后续异色原生重进核对未通过 '+JSON.stringify({live,resume,t}));return {st,foe,open,stage,started,target:t,zone:s.adv.zone,nodes:s.adv.nodes,win:t?probeWin(t,s):null,wb:s.wb,elite:s.elite,live,resume,captures:t?await probeThrow(rr,t,T.CONFIG.ELITE.CHROMA.CATCH,null):null};
 },null)))}catch(e){console.log('world error',multi,e.message);process.exitCode=1}
}
// 真实普通神兽离线循环：从原生普通捕获战开始，预测直接使用实际 bossN 和真实保底概率。
for(const tries of [0,300]){
 const anchor=Date.parse('2026-12-31T01:00:00Z'),s=base(anchor);
 s.mons=[691,706,182,230,248,89].map((id,i)=>({id,uid:'u'+i,level:100,rank:5,shiny:true,xp:0}));
 s.legTries={150:tries};s.adv.zone={id:150,foe:150,level:100,back:0};s.adv.nodes=[{type:'static',id:150,level:100,zone:150,bg:'cave',ch:0,name:'Fixture zone'}];
 const l=openHistoricalGame(process.argv[2],s,{originalBusiness:true,modules:['offline-preferences.js']});
 l.runJSON('(()=>{'+engine+';globalThis.probeDispatch=dispatch;return true})()');
 l.startAsync('(async()=>{const originalSave=save,t={kind:"zone",id:150,foe:150,normal:true};await probeDispatch({name:"init",source:raw,save:originalSave,dayfile:JSON.stringify({v:1,day:"2026-12-31",raids:{}})});const result=await probeDispatch({name:"away",args:{target:t,cut:28800000},save:originalSave});const s=T.Game.S,received=s.mons.find(m=>m.id===150);return {result,received,bossN:s.bossN,throws:s.stats.throws}})()');
 const r=l.finishAsync(),q=r.result.sequence,expected=3/255+Math.max(0,tries-250+1)*.001;
 if(Math.abs(r.result.prob-expected)>1e-10||q.start!==0||q.end!==r.bossN||r.throws!==r.bossN||!r.received||!Number.isFinite(r.result.ms))throw Error('普通神兽固定序号、保底或原生入包核验不符 '+JSON.stringify(r));
 console.log('normal',tries,JSON.stringify(r));
}
// 每日异色团体战：按缓存日程建立真实原生场次，覆盖失败、普通成功与保底成功。
{
 const tick=Date.parse('2026-12-31T09:00:00Z'),day='2026-12-31',reg='kanto',id=132,calendar={v:1,day,raids:{from:day,days:{[day]:{[reg]:id}}}},model=base(tick);
 model.adv.badges=['Maître'];model.eventTeams={'raid:kanto':['u0','u1']};
 const result=exec(model,async rr=>{
   const g=T.Game,R=T.Raids,s=g.S,day='2026-12-31',reg='kanto',id=132,calendar={v:1,day,raids:{from:day,days:{[day]:{[reg]:id}}}};
   await R.sync();if(R.bossOn(reg)!==id||!T.Adventure.startRaid(reg))throw Error('每日团战原生开启失败');
   const t={kind:'raid',id,reg,date:day},span=60000,anchor=s.lastTick;
   rr.clock.raidTime=anchor+span;const initial=T.Adventure.offline(span);initial.run(0);
   const seed=JSON.parse(JSON.stringify(g.S)),enemy=seed.adv.battle?.enemies?.[0];
   if(!enemy||enemy.id!==id)throw Error('每日团战原生对手缺失');enemy.hp=1;seed.lastTick=anchor;
   const probability=T.CONFIG.RAID.CATCH,pity=T.CONFIG.RAID.PITY,good=k=>[0,1,2,3].every(i=>g.fixedRoll('bosscatch',k,i)<Math.pow(probability,.25));
   const ks=Array.from({length:1000},(_,i)=>i+1),bad=ks.find(k=>!good(k)),ok=ks.find(good),rows=[];
   for(const [k,n,success] of [[bad,0,false],[ok,0,true],[bad,pity-1,true]]){
     const copy={...seed,bossN:k-1,raids:{...seed.raids,pity:{[reg]:{n,whole:true,date:day}}}};
     const text=JSON.stringify(copy),trial=boot(PCG_OFFLINE_COMPAT.sourceWithoutStartup(raw),text,JSON.stringify(calendar));trial.restore(text);await T.Raids.sync();
     const ss=T.Game.S;trial.clock.raidTime=anchor+span;const sim=T.Adventure.offline(span);
     for(let i=0;i<60&&!sim.done&&!sim.failed;i++){sim.run(0);if(ss.stats.throws>seed.stats.throws)break;}
     const proof=PCG_OFFLINE_PREFS.captureProof({target:t,id,tick:anchor},ss,()=>true),caught=ss.mons.find(x=>x.id===id&&x.shiny);
     if(ss.bossN!==k||proof!==success||!!caught!==success||T.Raids.done(reg,day,id)!==success)throw Error('每日团战原生投球或回执不符 '+JSON.stringify({k,n,success,proof,caught,done:ss.raids?.done,bossN:ss.bossN}));
     rows.push({k,n,success,proof,caught:caught&&{uid:caught.uid,id:caught.id,tries:caught.tries},end:ss.bossN});
   }
   const input=JSON.stringify({...seed,bossN:bad-1,raids:{...seed.raids,pity:{[reg]:{n:pity-1,whole:true,date:day}}}});
   return {rows,input,anchor,bad};
 },calendar);
 const dl=openHistoricalGame(process.argv[2],JSON.parse(result.input),{originalBusiness:true,modules:['offline-preferences.js']});
 dl.runJSON('(()=>{'+engine+';globalThis.probeDispatch=dispatch;return true})()');
 dl.startAsync('(async()=>{const originalSave=save,t={kind:"raid",id:132,reg:"kanto",date:"2026-12-31"};await probeDispatch({name:"init",source:raw,save:originalSave,dayfile:'+JSON.stringify(JSON.stringify(calendar))+'});const forecast=await probeDispatch({name:"away",args:{target:t,cut:120000},save:originalSave});return {forecast,proof:PCG_OFFLINE_PREFS.captureProof({target:t,id:132,tick:'+result.anchor+'},T.Game.S,()=>true)}})()');
 const r=dl.finishAsync(),f=r.forecast;
 if(f.prob!==1||!Number.isFinite(f.ms)||f.sequence?.start!==result.bad-1||f.sequence?.end!==result.bad||f.attempts!==1||!r.proof)throw Error('每日团战原生离线保底预测未核实 '+JSON.stringify(r));
 console.log('daily',JSON.stringify({rows:result.rows,...r}));
}
// 首次阿尔宙斯的普通捕获与后续异色必须保持为不同的场次身份。
{
 const tick=Date.parse('2026-12-28T09:00:00Z'),first=Date.parse('2026-12-25T17:00:00Z'),fall=Date.parse('2026-12-27T10:00:00Z'),model=base(tick);
 model.wb={fight:{first,n:1,fallAt:fall}};
 const rows=exec(model,async rr=>{
   const g=T.Game,s=g.S,W=T.WorldBoss,st=W.state(),span=60000,anchor=s.lastTick;
   if(st.phase!=='capture'||!T.Adventure.startZone(493,0))throw Error('首次阿尔宙斯原生捕获场未开放');
   const t=PCG_OFFLINE_PREFS.target(s);if(t?.kind!=='world'||t.edition!==1)throw Error('首次阿尔宙斯被识别为后续异色');
   rr.clock.raidTime=anchor+span;const initial=T.Adventure.offline(span);initial.run(0);
   const seed=JSON.parse(JSON.stringify(g.S)),enemy=seed.adv.battle?.enemies?.[0];
   if(!enemy||enemy.id!==493)throw Error('首次阿尔宙斯原生敌人缺失');enemy.hp=1;seed.lastTick=anchor;
   const prob=T.CONFIG.WORLDBOSS.CATCH,good=k=>[0,1,2,3].every(i=>g.fixedRoll('bosscatch',k,i)<Math.pow(prob,.25)),ks=Array.from({length:1000},(_,i)=>i+1),out=[];
   for(const k of [ks.find(k=>!good(k)),ks.find(good)]){
      const text=JSON.stringify({...seed,bossN:k-1}),trial=boot(PCG_OFFLINE_COMPAT.sourceWithoutStartup(raw),text);trial.restore(text);
      const fresh=T.Game.S;trial.clock.raidTime=anchor+span;const sim=T.Adventure.offline(span);
      for(let i=0;i<60&&!sim.done&&!sim.failed;i++){sim.run(0);if(fresh.stats.throws>seed.stats.throws)break;}
      // 真实继续页只有落盘时间推进后才授权完成，途中副本的 wb.caught 不是玩家已经上线结算。
      const premature=PCG_OFFLINE_PREFS.captureProof({target:t,id:493,tick:anchor},fresh,()=>true);
      // 原生离线引擎负责战斗，真实继续页负责最终落盘时间戳；此处合成该时间戳单独核验控制器条件。
      const persisted={...fresh,lastTick:anchor+span};
      const proof=PCG_OFFLINE_PREFS.captureProof({target:t,id:493,tick:anchor},persisted,()=>true),caught=persisted.mons.find(m=>m.id===493&&!m.shiny);
      if(premature)throw Error('未推进保存时间不应确认首次阿尔宙斯结算');
      if(fresh.bossN!==k||proof!==good(k)||!!caught!==good(k))throw Error('首次阿尔宙斯固定投球与入包核验不符 '+JSON.stringify({k,proof,wb:fresh.wb,caught}));
      out.push({k,success:good(k),proof,bossN:fresh.bossN,caught:caught&&{uid:caught.uid,id:caught.id},edition:fresh.wb.caught});
   }
   return out;
 });
 console.log('worldBase',JSON.stringify(rows));
}
