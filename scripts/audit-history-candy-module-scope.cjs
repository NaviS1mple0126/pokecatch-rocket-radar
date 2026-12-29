// 外部模块完整词法对照与运行时对象冻结状态诊断。不是生产合同，不产生权限。
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const acorn=require('internal/deps/acorn/acorn/dist/acorn');
const checked=['a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4','ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171'];
const names=['Game','FORMS','CONFIG','STORY','FriendLend','SaveWire','Cloud','TabLock','POKEDEX','EVOLUTIONS','DAYTIME','WEATHER','UNOWN','CandyRun','Raids','LegendZones','Tower'];
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function scopes(source,metadata){
 const ast=acorn.parse(source,{ecmaVersion:'latest'}),found=new Map();
 const timer=[...source.matchAll(/const\s+([\w$]+)=([\w$]+)\.setTimeout\.bind\(\2\),([\w$]+)=\2\.setInterval\.bind\(\2\),([\w$]+)=\2\.requestAnimationFrame\.bind\(\2\)/g)];assert.equal(timer.length,1,'原生计时器别名锚点');
 const stableTimer=timer[0][3];
 function visit(n,parents=[]){
  if(n.type==='AssignmentExpression'&&n.left?.type==='MemberExpression'&&!n.left.computed&&names.includes(n.left.property.name)){
   const key=n.left.property.name,owner=n.left.object.name;
   assert(owner&&!found.has(key),'原生模块导出缺失/冲突 '+key);
   const enclosing=['Game','LegendZones'].includes(key)?parents.slice().reverse().find(x=>x.type==='CallExpression'&&['FunctionExpression','ArrowFunctionExpression'].includes(x.callee.type)):n.right;
   assert(enclosing,'模块边界未核实 '+key);const fragment=source.slice(enclosing.start,enclosing.end);
   // 外部别名不能粗暴改名；只固定真实共同全局名，记录其余自由依赖。
   try{const m=metadata('('+fragment+')',[]);found.set(key,{length:fragment.length,raw:sha(fragment),lexical:m.digest,slots:m.slots,externalFree:m.fixedFree.map(x=>x[0]),timerLexical:['DAYTIME','WEATHER','Cloud'].includes(key)?metadata('('+fragment+')',[stableTimer]).digest:null});}
   catch(e){found.set(key,{length:fragment.length,raw:sha(fragment),error:String(e.message)});}
  }
  for(const v of Object.values(n)){if(v?.type)visit(v,[...parents,n]);else if(Array.isArray(v))for(const x of v)if(x?.type)visit(x,[...parents,n]);}
 }
 visit(ast);assert.equal(found.size,names.length);return Object.fromEntries(found);
}
function fixture(){return {trainer:{id:42,since:1700000000,name:'synthetic-candy-modules'},lastTick:1798000000000,money:0,items:{},dex:{},seen:{},buffs:{},stats:{},pension:{mons:[],eggs:[]},mons:[{id:6,uid:'fixtureA',level:20,xp:3,rank:0,shiny:false}],team:[],road:[],adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:true,loops:[],runs:0,kept:{},layout:6}}}
function live(){
 const d=(o,key)=>{const x=Object.getOwnPropertyDescriptor(o,key);return x?{get:!!x.get,set:!!x.set,writable:x.writable??null,configurable:x.configurable}:null;};
 return {sealedNamespace:Object.isSealed(T),mathFrozen:Object.isFrozen(Math),frozen:Object.fromEntries(['Game','CONFIG','STORY','FORMS','FriendLend','Cloud','SaveWire','TabLock','POKEDEX','EVOLUTIONS'].map(k=>[k,Object.isFrozen(T[k])])),
  nestedFrozen:{dex:Object.isFrozen(T.Game.DEX),regions:Object.isFrozen(T.STORY.REGIONS),region:Object.isFrozen(T.STORY.REGIONS[0]),candies:Object.isFrozen(T.CONFIG.EXP_CANDIES),rareTarget:Object.isFrozen(T.Game.DEX[6])},
  descriptors:{GSave:d(T.Game,'save'),GUse:d(T.Game,'useItem'),GS:d(T.Game,'S'),GSavedAt:d(T.Game,'savedAt'),GSaveFailed:d(T.Game,'saveFailed'),Cap:d(T.STORY,'regionCap'),CloudTouch:d(T.Cloud,'touch'),Keep:d(T.FriendLend,'keep'),Pack:d(T.SaveWire,'pack')},
  config:{MAX_LEVEL:T.CONFIG.MAX_LEVEL,OFFLINE_MAX_LEVELS:String(T.CONFIG.OFFLINE_MAX_LEVELS),SAVE_KEY:T.CONFIG.SAVE_KEY,exp:T.CONFIG.EXP_CANDIES},region:T.Game.currentRegion()?.key,cloudState:T.Cloud.saveState};
}
function freezeAndProbe(){
 T.App.__historyFreeze();
 const cfg=T.CONFIG,region=T.STORY.REGIONS[0],cv=T.CONFIG.MAX_LEVEL,cap=T.STORY.regionCap;
 const attempt=(o,k,original,mutated)=>{let threw=false;try{Reflect.set(o,k,mutated)}catch{threw=true}const changed=o[k]===mutated;if(changed)Reflect.set(o,k,original);return {changed,threw};};
 return {state:live(),replacements:{namespaceConfig:attempt(T,'CONFIG',cfg,{...cfg}),configValue:attempt(cfg,'MAX_LEVEL',cv,cv+1),
  storyCap:attempt(T.STORY,'regionCap',cap,()=>1),friendKeep:attempt(T.FriendLend,'keep',T.FriendLend.keep,()=>{}),
  cloudTouch:attempt(T.Cloud,'touch',T.Cloud.touch,()=>{}),gameUse:attempt(T.Game,'useItem',T.Game.useItem,()=>null),regionTable:attempt(region,'open',region.open,!region.open)}};
}
module.exports={scopes};
if(require.main===module){
 const files=process.argv.slice(2);assert.equal(files.length,2);
 // 复用进化专项已审查的词法作用域工具；本阶段其生成器可由独立 worktree 路径提供。
 const proofTool=process.env.PCG_LEXICAL_PROOF_TOOL||path.join(__dirname,'build-evolution-simple-proof.cjs'),{metadata}=require(proofTool);
 const officialHarness=require(path.join(path.dirname(proofTool),'historical-game-harness.cjs'));
 const rows=files.map((file,index)=>{const data=fs.readFileSync(file);assert.equal(sha(data),checked[index]);const lab=officialHarness.openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,officialEvolutionFreeze:true});
  const before=lab.runJSON('('+live.toString()+')()'),frozen=lab.runJSON('(()=>{const live='+live.toString()+';return ('+freezeAndProbe.toString()+')()})()');
  assert(frozen.state.frozen.CONFIG&&frozen.state.frozen.POKEDEX&&frozen.state.frozen.EVOLUTIONS&&frozen.state.nestedFrozen.dex&&!frozen.replacements.namespaceConfig.changed&&!frozen.replacements.configValue.changed,'官方规则冻结必须生效');
  return {sha:lab.sha,static:scopes(new TextDecoder('utf-8',{fatal:true}).decode(data),metadata),beforeOfficialFreeze:before,afterOfficialFreeze:frozen};});
 const compare=Object.fromEntries(names.map(k=>{const a=rows[0].static[k],b=rows[1].static[k];return [k,{rawEqual:a.raw===b.raw,lexicalEqual:a.lexical&&b.lexical?a.lexical===b.lexical:null,provenTimerAliasEqual:a.timerLexical&&b.timerLexical?a.timerLexical===b.timerLexical:null,freeA:a.externalFree??null,freeB:b.externalFree??null,error:a.error??b.error??null}]}));
 console.log(JSON.stringify({rows,compare,grants:[],basis:'两历史原包原生完整 RHS/IIFE 的词法作用域摘要（固定外部自由符号）与隔离运行时描述符；不证明可变槽的当前实例、外部回调或完整执行安全'}));
}
