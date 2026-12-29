// 诊断最小 rare-candy 原生分支及外部闭包。执行仅固定 SHA 原包、独立合成存档；绝不颁发未知写授权。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{analyze}=require('./audit-read-closures.cjs');
const SHA=['a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4','ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171'];
function fixture(){return {trainer:{id:42,since:1700000000,name:'synthetic-minimal-rare'},lastTick:1798000000000,money:100000,items:{'rare-candy':4},dex:{},seen:{},buffs:{},stats:{},pension:{mons:[],eggs:[]},mons:[{id:6,uid:'fixtureA',level:20,xp:3,rank:0,shiny:false,reg:'kanto'}],team:[],road:[],
 adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:true,loops:[],runs:0,kept:{},layout:6}}}
function cases(){
 const check=(v,m)=>{if(!v)throw Error(m)},g=T.Game,P=PCG_CANDY_PLANNER,uid='fixtureA',item='rare-candy',rows={};
 const get=()=>g.getMon(uid),restore=()=>{runtime.restore(save);runtime.clock.raidTime+=1000;return get()};
 const shape=()=>{const m=get();return {id:m.id,uid:m.uid,level:m.level,xp:m.xp,hp:m.hp??null,stock:g.itemCount(item),trainer:g.S.trainer.id,cap:g.capFor(m),rank:g.rankOf(m),scope:g.currentRegion()?.key}};
 const localReadback=()=>{const v=shape();g.load();check(JSON.stringify(shape())===JSON.stringify(v),'原生本地持久化回读异常');return v};
 for(const mode of ['normal','wounded','fainted','cap','lent','awayAnchor','evolution']){
  const m=restore();if(mode==='wounded')m.hp=Math.max(1,g.maxHp(m)-7);
  if(mode==='fainted')m.hp=0;
  if(mode==='cap')m.level=g.capFor(m);
  if(mode==='lent')m.lent=true;
  if(mode==='evolution'){m.id=1;m.level=15;T.STORY.REGIONS.find(r=>r.key==='kanto').open=true;}
  if(mode==='awayAnchor'){g.setAway({});m.level=2;g.capped(m);}
  const before=shape(),oldHP=g.maxHp(m),cloudBefore=T.Cloud.pushedAt,r=g.useItem(uid,item),now=shape();
  check(!T.Cloud.user&&T.Cloud.saveState==='off'&&T.Cloud.linked()===false&&T.Cloud.pushedAt===cloudBefore,'本地消费不应冒充云端确认');
  if(mode==='cap')check(r===null&&now.stock===before.stock,'封顶仍扣糖');
  else if(mode==='lent')check(r?.levels===0&&now.level===before.level&&now.stock===before.stock-1,'借用标记负例未复现');
  else {check(r?.levels===1&&now.level===before.level+1&&now.stock===before.stock-1&&now.id===before.id,'真实 rare-candy 一颗');
   if(mode==='wounded')check(now.hp===before.hp+(g.maxHp(m)-oldHP),'原生伤害差额不符');
   if(mode==='fainted')check(now.hp===0,'已倒下个体被错误恢复');
   if(mode==='evolution')check(r.evolve?.uid===uid&&r.evolve?.from===1&&r.evolve?.to===2&&now.id===1,'真实升级进化建议与实际进化混淆');
  }
  if(mode==='awayAnchor')g.setAway(null);
  rows[mode]={before,after:mode==='cap'||mode==='lent'||mode==='awayAnchor'?now:localReadback(),receipt:r?{levels:r.levels,evolve:r.evolve??null}:null,saved:!g.saveFailed,cloudState:T.Cloud.saveState,cloudLinked:T.Cloud.linked(),pushedAtUnchanged:T.Cloud.pushedAt===cloudBefore};
 }
 // 只在合成原包副本测试外部变异；官网保护必须先区分真正官方冻结与去启动状态。
 const external={},official=Object.isFrozen(T.CONFIG)&&Object.isFrozen(g.DEX);
 restore();const oldCap=T.STORY.levelCap,oldRegion=T.STORY.regionCap,oldUse=g.useItem,oldForms=T.FORMS,base=shape(),fake=()=>base.level;
 Reflect.set(T.STORY,'levelCap',fake);Reflect.set(T.STORY,'regionCap',fake);
 const replaced=T.STORY.levelCap===fake||T.STORY.regionCap===fake;
 if(official){
  check(!replaced&&g.capFor(get())===base.cap,'官方冻结后原生方法仍可替换');
  external.story={sameUse:g.useItem===oldUse,sameForms:T.FORMS===oldForms,methodReplacementBlocked:true,cap:g.capFor(get())};
  // Story 内部地区开放标记是实际动态数据，不在官方深冻结清单中。
  const region=T.STORY.REGIONS.find(r=>r.key==='kanto'),opened=region.open;region.open=false;const changed=g.capFor(get());region.open=opened;
  check(changed!==base.cap&&g.capFor(get())===base.cap&&g.useItem===oldUse,'官方冻结后可变进度未与 cap 隔离');
  external.regionProgress={sameUse:g.useItem===oldUse,oldCap:base.cap,modifiedCap:changed,restoredCap:g.capFor(get())};
 }else{
  const blocked=g.useItem(uid,item);
  external.story={sameUse:g.useItem===oldUse,sameForms:T.FORMS===oldForms,oldCap:base.cap,changedCap:g.capFor(get()),refused:blocked===null,stock:g.itemCount(item)};
  check(replaced&&external.story.sameUse&&external.story.sameForms&&external.story.refused&&external.story.stock===base.stock,'外部等级上限变异未命中');
  T.STORY.levelCap=oldCap;T.STORY.regionCap=oldRegion;
 }
 for(const [module,key] of [['FriendLend','keep'],['Cloud','touch']]){
  restore();const old=T[module][key],stamp=g.savedAt,before=shape();let invoked=0,thrown=false;
  const broken=()=>{invoked++;throw Error('synthetic external failure')};Reflect.set(T[module],key,broken);
  if(official){check(T[module][key]===old,'官方封闭未阻止 '+module);external[module]={sameUse:g.useItem===oldUse,methodReplacementBlocked:true};continue;}
  try{g.useItem(uid,item)}catch{thrown=true;}finally{Reflect.set(T[module],key,old)}
  const live=shape(),changedStamp=g.savedAt!==stamp;g.load();const disk=shape();
  external[module]={sameUse:g.useItem===oldUse,invoked,thrown,changedStamp,liveLevel:live.level,diskLevel:disk.level,liveStock:live.stock,diskStock:disk.stock};
  check(invoked===1&&thrown&&!changedStamp&&live.level===before.level+1&&live.stock===before.stock-1&&disk.level===before.level&&disk.stock===before.stock,'去启动外部回调故障负例未命中');
 }
 // 未知真实能力闸保持关闭：实际 Game 直接隔离实验不能变成生产授权。
 const addr='https://pokecatch-online.netlify.app/bundle/app.'+build+'.js',O=URL;
 globalThis.URL=class extends O{constructor(v){super(v);if(v===addr)this.pathname='/bundle/app.'+build+'.js'}};
 globalThis.location={origin:'https://pokecatch-online.netlify.app'};
 const resolve=PCG_GAME_COMPAT.bind(addr,T),grant=resolve('candyUse',T,true);
 check(build==='ce02d6d06a'?!grant:grant===build,'未知构建权限意外改变');
 return {rows,external,build,officialRuleFrozen:Object.isFrozen(T.CONFIG)&&Object.isFrozen(g.DEX),registeredUse:grant??null,scope:'原生直接动作诊断；不是未知构建生产授权或完整用户路径'};
}
function run(file,index){
 const officialPath=process.env.PCG_OFFICIAL_HISTORY_HARNESS,open=officialPath?require(officialPath).openHistoricalGame:openHistoricalGame;const lab=open(file,fixture(),{originalBusiness:true,fullModules:true,...(officialPath?{officialEvolutionFreeze:true}:{}),modules:['native-execution-compat.js','native-capabilities.js','nursery-target-prediction.js','candy-planner.js']});assert.equal(lab.sha,SHA[index]);if(officialPath)assert.equal(lab.runJSON('(T.App.__historyFreeze(),Object.isFrozen(T.CONFIG)&&Object.isFrozen(T.Game.DEX))'),true);
 const raw=fs.readFileSync(file,'utf8'),r=analyze(raw,{rare:['getMon','bagOk','itemCount','capped','levelUp','addItem','save'],use:['useItem'],level:['levelUp'],persist:['save','writeSave']},{compareSlots:true});
 return {sha:lab.sha,native:lab.runJSON('('+cases.toString()+')()'),closure:Object.fromEntries(Object.entries(r).map(([k,v])=>[k,{defs:v.nodes,externalPaths:v.externalPaths,unresolved:v.unresolved,shapeDigest:v.shapeDigest,slotDigest:v.slotDiagnostics.digest,slotInitial:v.slotDiagnostics.slots}]))};
}
if(require.main===module){const inputs=process.argv.slice(2);assert.equal(inputs.length,2);const rows=inputs.map(run);
 for(const r of rows)console.log(JSON.stringify(r));
 const p=rows[0].native,q=rows[1].native;assert.deepEqual(p.rows,q.rows);assert.deepEqual(p.external,q.external);
}
