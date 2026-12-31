// 五份真实历史原包，留出本身的已登记规则。运行真实 MAIN + native Game 副本，合成存档、假缓存，无联网。
// node scripts/verify-simple-evolution.cjs <5 个原包>; 不执行变异代码，只核对源证据。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
require('../native-evolution-proof-data.js');
const C=require('../native-execution-compat.js'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs');
function fixture(){return {trainer:{id:42,since:1700000000,name:'synthetic-evolution'},lastTick:1798000000000,wildN:0,money:10000,items:{'thunder-stone':1},dex:{},seen:{},buffs:{},stats:{},
 pension:{mons:[],eggs:[]},mons:[{id:258,uid:'fixtureA',level:20,xp:3,rank:0,shiny:true}],team:['fixtureA'],
 adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}};}
function compareNative(){
 const check=(b,m)=>{if(!b)throw Error(m)},g=T.Game,s=g.S,own=g.getMon('fixtureA'),read=()=>PCG_NATIVE_NAVIGATION.evolutionSummary();
 const excluded=new Set([201,666,...T.FORMS.LIST.flatMap(f=>[f.id,f.base]),...T.POKEDEX.filter(d=>d.num).flatMap(d=>[d.id,d.num])]);
 const ids=Object.keys(T.EVOLUTIONS).map(Number).filter(id=>{const rs=T.EVOLUTIONS[id],e=rs?.[0];return rs?.length===1&&Object.keys(e).sort().join(',')==='level,to'&&Number.isInteger(e.level)&&e.level>1&&e.level<100&&
  !excluded.has(id)&&!excluded.has(e.to)&&!T.CONFIG.FLIP_EVOLUTIONS[e.to]&&!T.CONFIG.TIME_EVOLUTIONS[e.to]&&g.DEX[id]&&g.DEX[e.to]&&
  T.STORY.REGIONS.some(r=>r.key&&r.dex&&e.to>=r.dex[0]&&e.to<=r.dex[1]);});
 let cases=0,positives=0,itemCases=0,itemPositives=0;
 for(const id of ids){
  const e=T.EVOLUTIONS[id][0];own.id=id;
  const region=T.STORY.REGIONS.find(r=>r.key&&r.dex&&e.to>=r.dex[0]&&e.to<=r.dex[1]);
  for(const open of [true,false])for(const level of [e.level-1,e.level,e.level+1]){
   region.open=open;own.level=level;const before=JSON.stringify(s),v=read(),native=g.levelEvolution(own)?.to??null,plugin=v?.entries?.find(x=>x.ready)?.to??null;
   check(v?.partial===true&&native===plugin&&JSON.stringify(s)===before,'真实 MAIN 读取不匹配 '+JSON.stringify({id,open,level,native,plugin,v}));
   if(plugin!==null){check(v.entries[0].bonus===false&&v.entries[0].kind==='level'&&v.entries[0].ready,'误标属性收益或培养');positives++;}cases++;
  }
 }
 const stones=new Set(['fire-stone','water-stone','thunder-stone','leaf-stone','moon-stone','sun-stone','shiny-stone','dusk-stone','dawn-stone','ice-stone']);
 for(const [id,rs] of Object.entries(T.EVOLUTIONS)){
  const e=rs?.[0];if(rs?.length!==1||Object.keys(e).sort().join(',')!=='item,to'||!stones.has(e.item)||excluded.has(+id)||excluded.has(e.to)||T.CONFIG.TIME_EVOLUTIONS[e.to]!=null||T.CONFIG.FLIP_EVOLUTIONS[e.to]!=null)continue;
  const region=T.STORY.REGIONS.find(r=>r.key&&r.dex&&e.to>=r.dex[0]&&e.to<=r.dex[1]);if(!region)continue;
  own.id=+id;own.level=20;const inventory=s.items[e.item];
  for(const open of [true,false])for(const amount of [0,1]){
   region.open=open;s.items[e.item]=amount;const before=JSON.stringify(s),actual=amount>0&&g.bagOk(own)===null&&g.itemEvolutions(own).some(x=>x.item===e.item&&x.to===e.to);
   const v=read(),r=v?.entries?.[0];check(v?.partial===true&&!!r===actual&&(!r||r.to===e.to&&r.kind==='item'&&r.item===e.item&&r.ready===true&&r.bonus===false)&&JSON.stringify(s)===before,'原生普通进化石差分失败 '+JSON.stringify({id,open,amount,actual,r}));
   itemCases++;if(actual)itemPositives++;
  }
  if(inventory===undefined)delete s.items[e.item];else s.items[e.item]=inventory;
 }
 own.id=258;own.level=20;T.STORY.REGIONS.find(r=>r.key==='hoenn').open=true;
 const dup={id:259,uid:'fixtureB',level:30,shiny:true},negative=[];
 for(const [key,source] of [['mons',[own,dup]],['pension',{mons:[{mon:dup}],eggs:[]}],['under',{slots:[{mons:[dup]}]}],['tradeOut',{mon:dup}],['tradeIn',{mon:dup}],['worldOuts',[{mon:dup}]],['mktOut',[{mon:dup}]]]){
  const old=s[key];s[key]=source;check(read()?.count===0,'同目标库存未拒绝 '+key);negative.push(key);
  if(old===undefined)delete s[key];else s[key]=old;
 }
 // 被借出、重复 UID 和有图鉴不进入任何狭义提示。
 for(const [label,edit,undo] of [['lent',()=>own.lent=true,()=>delete own.lent],['uid',()=>s.mons.push({...own}),()=>s.mons.pop()],
  ['dex',()=>s.dex[259]={shiny:true},()=>delete s.dex[259]],['rank',()=>own.rank=1,()=>own.rank=0]]){
  edit();check(read()?.count===0,label+' 未拒绝');undo();negative.push(label);
 }
 // 生产要求真实官方数据冻结；这些源于同一公开对象的原位修改现在被原生规则锁拒绝。
 const rule=T.EVOLUTIONS[258][0];
 check(Object.isFrozen(rule)&&!Reflect.set(rule,'level',30)&&!Reflect.set(rule,'level',10)&&g.levelEvolution(own)?.to===259&&read()?.entries?.[0]?.to===259,'原生 EVOLUTIONS 数据未锁定');negative.push('native-evolution-freeze');
 check(Object.isFrozen(T.CONFIG.TIME_EVOLUTIONS)&&!Reflect.deleteProperty(T.CONFIG.TIME_EVOLUTIONS,'675'),'原生 TIME 数据未锁定');negative.push('native-time-freeze');
 check(Object.isFrozen(T.CONFIG.FLIP_EVOLUTIONS)&&!Reflect.set(T.CONFIG.FLIP_EVOLUTIONS,259,true),'原生 FLIP 数据未锁定');negative.push('native-flip-freeze');
 for(const k of ['party','weather']){
  const candidate=Object.entries(T.EVOLUTIONS).find(([id,rs])=>rs.some(r=>r[k]!=null));
  check(!!candidate,'缺实际复杂等级规则 '+k);own.id=+candidate[0];own.level=100;
  for(const r of T.STORY.REGIONS)if(r.dex)r.open=true;
  check(read()?.count===0,k+' 未拒绝');negative.push(k);
 }
 own.id=686;own.level=100;check(read()?.count===0,'实际 FLIP 复杂演化未拒绝');negative.push('flip');
 T.STORY.REGIONS.find(r=>r.key==='kalos').open=true;own.id=674;own.level=40;
 check(read()?.count===0,'昼夜条件应待核实');negative.push('daytime');
 own.id=25;own.level=40;check(read()?.count===0,'道具条件应待核实');negative.push('special-item');
 own.id=520;own.level=40;T.STORY.REGIONS.find(r=>r.key==='unova').open=true;check(read()?.count===0,'特殊形态应待核实');
 const forms=T.FORMS.LIST,at=forms.findIndex(f=>f.base===521&&f.female),form=forms[at];check(at>=0,'缺少原生雌性形态反例');
 forms.splice(at,1);check(read()===null,'公表原位变异未拒绝，私有形态映射过期');forms.splice(at,0,form);negative.push('private-form-map');
 own.id=258;own.level=20;check(read()?.entries?.[0]?.to===259,'私有索引恢复后不应卡住');

 // 真实 MAIN 点击入口：只替换惰性 DOM 的两个原生展示边界，保持真实资格复核和 UID。
 const approved=read(),row={...approved.entries[0],scope:approved.scope},calls=globalThis.__evoClicks;calls.length=0;
 const beforeClick=JSON.stringify(s),opened=PCG_NATIVE_NAVIGATION.openEvolution(row);
 check(opened.ok===true&&JSON.stringify(calls)===JSON.stringify([['show','team'],['detail','fixtureA']])&&JSON.stringify(s)===beforeClick,
  '真实 MAIN 精确 UID 详情点击失败 '+JSON.stringify(opened));
 calls.length=0;own.level=15;check(PCG_NATIVE_NAVIGATION.openEvolution(row).ok===false&&calls.length===0,'等级变化仍打开旧提示');own.level=20;
 check(PCG_NATIVE_NAVIGATION.openEvolution({...row,scope:'wrong|all'}).ok===false&&calls.length===0,'跨账号仍打开提示');
 const old=g.levelEvolution;check(!Reflect.set(g,'levelEvolution',()=>({to:259,level:16}))&&g.levelEvolution===old,'原生函数未锁定');negative.push('native-function-freeze');
 return {cases,positives,itemCases,itemPositives,negative,partial:true,write:false,openDexMon:{exactUid:true,staleLevelRejected:true,wrongScopeRejected:true,uiBoundary:'惰性 DOM 展示替身'}};
}
async function mutate(raw,proof){
 const one=(from,to)=>{assert.equal(raw.split(from).length,2,from);return raw.replace(from,to);};
 const changed=[];
 async function test(label,s,ok){assert.notEqual(s,raw);assert.equal(!!await C.evolutionModules(s),ok,label);changed.push({label,expected:ok});}
 const m=proof.game.getMon,arg=m.match(/^([\w$]+)=>/)[1],renamed=m.replace(new RegExp(String.raw`(?<![\w$])${arg}(?![\w$])`,'g'),'evoOwnedFixture');
 await test('实际完整词法局部改名',one(m,renamed),true);
 await test('UID 读取变异',one(m,m.replace('==="t"','==="x"')),false);
 await test('无同目标分支变异',one(proof.game.evoBlocked,proof.game.evoBlocked.replace(/if\(![\w$]+\.length\)return!1/,'if(false)return!1')),false);
 await test('雌性映射变异',one(proof.forms.femaleHere,proof.forms.femaleHere.replace('<.5','<.6')),false);
 await test('时段短路变异',one(proof.daytime,proof.daytime.replace('=>!','=>!!')),false);
 const updated=one('258:[{to:259,level:16}]','258:[{to:259,level:17}]'),newProof=await C.evolutionModules(updated);
 assert.equal(newProof?.rules?.[258]?.level,17,'真实源码新等级的数据合同应该自动更新');
 changed.push({label:'真实源码等级数据变化重新核实',expected:true});
 const f=C.evolutionFragments(raw),gameOwner=f.game.aliases[0],at=raw.indexOf('.Game={get S(){return');
 await test('CONFIG 重绑定变异',raw.slice(0,at).replace(/([;,])$/,'$1')+raw.slice(at).replace('.Game={get S(){return','.CONFIG={},'+gameOwner+'.Game={get S(){return'),false);

 const cloudAt=raw.indexOf('.Cloud=function(){'),moved=raw.indexOf('status!==503',cloudAt);
 if(moved>cloudAt&&moved-cloudAt<100000)await test('其他 Cloud 模块规则变化',raw.slice(0,moved)+raw.slice(moved).replace('status!==503','status!==504'),true);
 return changed;
}
function prebindMismatch(file,proof){
 const open=()=>openHistoricalGame(file,fixture(),{fullModules:true,originalBusiness:true,officialEvolutionFreeze:true,modules:['native-execution-compat.js','native-prediction-contract.js','today-evolution-native.js']});
 const prepare=`const g=T.Game,s=g.S,ns=new Proxy(T,{get(t,k){return k==='Clock'?{sure:true}:t[k]}}),own=g.getMon('fixtureA'),scope=s.trainer.since+':'+s.trainer.id+'|all';
  T.STORY.REGIONS.find(r=>r.key==='hoenn').open=true;T.STORY.REGIONS.find(r=>r.key==='kalos').open=true;
  const prove=()=>PCG_NATIVE_EXECUTION_COMPAT.evolutionRuntime(ns,${JSON.stringify(proof)}),view=()=>PCG_TODAY_EVOLUTION_NATIVE.read(ns,s,scope,'evolution-simple-v1',1798000000000);
  const day=()=>{for(let i=0;i<26&&!T.DAYTIME.matches('day');i++)runtime.clock.raidTime+=3600000;if(!T.DAYTIME.matches('day'))throw Error('本地白天未建立')};`;
 const cfg=open().runJSON('(()=>{'+prepare+`own.id=674;own.level=40;day();const original=T.CONFIG,times={...original.TIME_EVOLUTIONS};delete times[675];T.CONFIG={...original,TIME_EVOLUTIONS:times};
  T.App.__historyFreeze();
  if(!Object.isFrozen(T.CONFIG)||T.CONFIG===original||g.levelEvolution(own)!==null||prove()||view()!==null)throw Error('冻结前公开 CFG 替换后，源字段未拒绝');
  return true;})()`);
 const rules=open().runJSON('(()=>{'+prepare+`own.level=12;T.EVOLUTIONS={...T.EVOLUTIONS,258:[{to:259,level:10}]};T.App.__historyFreeze();
  if(!Object.isFrozen(T.EVOLUTIONS)||g.levelEvolution(own)?.to!==259||!prove()||view()?.count!==0)throw Error('冻结前 EVOLUTIONS 替换与本次源码字面量不符未拒绝');return true;})()`);
 const unsealed=open().runJSON('(()=>{'+prepare+`day();const original=T.CONFIG,copy={...original,TIME_EVOLUTIONS:{...original.TIME_EVOLUTIONS}};original.TIME_EVOLUTIONS[259]='night';T.CONFIG=copy;
  if(Object.isFrozen(T.CONFIG)||g.levelEvolution(own)!==null||prove()||view()!==null)throw Error('私有旧表与公开表双改的未冻结异常未拒绝');return true;})()`);
 return {frozenPublicReplacementRejected:cfg,frozenRuleReplacementRejected:rules,unsealedDoubleMutationRejected:unsealed,write:false};
}
(async()=>{
 const modern=process.argv.includes('--modern'),paths=process.argv.slice(2).filter(x=>x!=='--modern');assert.equal(paths.length,modern?2:5,'请提供两份新版或五份历史原包');
 for(const file of paths){
  const bytes=fs.readFileSync(file),raw=bytes.toString('utf8'),begin=performance.now(),proof=await C.evolutionModules(raw);assert.ok(proof,'源合同未核实');const staticMs=Math.round(performance.now()-begin);
  const lab=openHistoricalGame(file,fixture(),{fullModules:true,originalBusiness:true,officialEvolutionFreeze:true});
  lab.runJSON('(()=>{Object.defineProperty(T.Clock,"sure",{configurable:true,get:()=>true});T.STORY.REGIONS.find(r=>r.key==="hoenn").open=true;globalThis.__evoClicks=[];let screen="adventure";Object.defineProperty(T.App,"current",{configurable:true,get:()=>screen});T.App.show=k=>{__evoClicks.push(["show",k]);screen=k;};T.UI.monDetail=uid=>__evoClicks.push(["detail",uid]);T.App.__historyFreeze();return Object.isFrozen(T.CONFIG)&&Object.isFrozen(T.EVOLUTIONS)&&Object.isFrozen(T.Game.DEX)})()');
  const attachBegin=performance.now(),bridge=attach(lab,bytes,{holdout:!modern,modules:['today-evolution-native.js'],probeExpression:'PCG_NATIVE_NAVIGATION.evolutionSummary()',ready:v=>v?.partial===true&&v.readyCount===1});
  const firstReadyMs=Math.round(performance.now()-attachBegin),warm=[];for(let i=0;i<5;i++){const t=performance.now();assert.ok(lab.runJSON('PCG_NATIVE_NAVIGATION.evolutionSummary()')?.partial);warm.push(Math.round((performance.now()-t)*100)/100);}
  const v=lab.runJSON('('+compareNative.toString()+')()');
  const sourceMutations=lab.sha.startsWith('ce02d6d06a')?await mutate(raw,proof):[],beforeBinding=lab.sha.startsWith('ce02d6d06a')?prebindMismatch(file,proof):null;
  console.log(JSON.stringify({sha:lab.sha,bridge,timing:{staticMs,syntheticAttachMs:firstReadyMs,warmReadMs:warm},sourceMutations,beforeBinding,...v,grants:[],basis:modern?'两份0.6.40原生 Game + MAIN 独立只读合同；非真实 Chrome':'原生 GAME + 真实 MAIN 只读入口，版本专用权限留出；不是真实 Chrome 或完整进化路径'}));
 }
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
