// Cloud.touch 的 rush 间隔计算：仅离线词法/语法诊断与官方冻结后的公开 Update getter。
// 不是未来构建许可；不能把源相似与整个 Cloud 服务相等混为一谈。
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict'),acorn=require('internal/deps/acorn/acorn/dist/acorn'),{openHistoricalGame}=require('./historical-game-harness.cjs');
const hashes=new Set(['60316f0bbbfb54a4055c3838bc220d561f2c3987e4f12ed3c17f07c5f5166fc9','cd5ebdd3b78b6384e06f3e8f38a896509d54ea5cdfa9539d42524a17f7c6ebba','443c0fff1a1908f1772dc05aaa6326f829a222e74a880a937e21078b7fc48682','a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4','a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f','a8d6877e98abb0276c9a0520c0fdcd29f847709432fad74938eeda8596b06623','ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171']);
const pattern=/touch\(([\w$]+)\)\{([\w$]+)\(\)\.S\.updatedAt=Date\.now\(\),([\w$]+)=!0,\1\|\|([\w$]+)\(\),([\w$]+)\(\)\}/,id=x=>x?.type==='Identifier',fun=x=>['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(x?.type);
const allowedCalls=new Set(['Date.now','JSON.parse','localStorage.getItem']);
function rootCall(raw,name){const at=raw.indexOf('.'+name+'=');assert(at>=0);let n=acorn.parseExpressionAt(raw,at+name.length+2,{ecmaVersion:'latest'});
 if(n.type==='SequenceExpression')n=n.expressions[0];assert(n.type==='CallExpression'&&fun(n.callee));return n;}
function audit(raw){
 const n=rootCall(raw,'Cloud'),text=raw.slice(n.start,n.end),touch=text.match(pattern);assert(touch);
 const rush=text.match(new RegExp('function '+touch[5]+'\\(\\)\\{([\\w$]+)&&([\\w$]+)&&Date\\.now\\(\\)-([\\w$]+)>=([\\w$]+)\\(\\)&&([\\w$]+)\\(!0,!1,\\{why:"rush"\\}\\)\\}'));assert(rush);
 const defs=new Map();for(const st of n.callee.body.body){
  if(st.type==='FunctionDeclaration')defs.set(st.id.name,{kind:'fn',node:st});
  if(st.type==='VariableDeclaration')for(const d of st.declarations)if(id(d.id))defs.set(d.id.name,{kind:st.kind,node:d.init});
 }
 const seen=new Set(),calls=new Set(),propertyReads=new Set(),rawScalar=new Set(),allMemberReads=new Set();
 const alias=text.match(/t\.Update\?\.leave\?\?\(typeof ([\w$]+)\.LEAVE/);assert(alias);
 function member(x){if(x?.type==='ChainExpression')return member(x.expression);if(id(x))return x.name;if(x?.type==='MemberExpression'&&!x.computed){const base=member(x.object);return base?base+'.'+x.property.name:null;}return null;}
 function traceHelper(name){if(seen.has(name))return;const v=defs.get(name);assert(fun(v?.node),'未核实本地 interval helper '+name);seen.add(name);walk(v.node);}
 function walk(x,parent=null,prop=null){
  if(['AssignmentExpression','UpdateExpression','NewExpression','AwaitExpression','YieldExpression','ImportExpression','ThrowStatement','WithStatement'].includes(x.type))throw Error('不允许间隔副作用 '+x.type);
  if(x.type==='CallExpression'){const f=x.callee;if(id(f)){assert(defs.has(f.name),'间隔出现未知直接调用 '+f.name);traceHelper(f.name);}else{const k=member(f);assert(allowedCalls.has(k),'间隔依赖外部调用 '+k);calls.add(k);}}
  if(x.type==='MemberExpression'){assert(!x.computed,'间隔出现动态属性');const k=member(x);allMemberReads.add(k);if(k?.startsWith('t.')||k?.startsWith(alias[1]+'.'))propertyReads.add(k);}
  if(id(x)&&!(parent?.type==='MemberExpression'&&prop==='property')&&!(parent?.type==='Property'&&prop==='key')&&defs.has(x.name)&&!fun(defs.get(x.name).node))rawScalar.add(x.name);
  for(const [k,v] of Object.entries(x)){if(v?.type)walk(v,x,k);else if(Array.isArray(v))for(const e of v)if(e?.type)walk(e,x,k);}
 }
 traceHelper(rush[4]);
 const update=rootCall(raw,'Update'),updateText=raw.slice(update.start,update.end),getters={};
 for(const k of ['leave','pushC']){const found=[...updateText.matchAll(new RegExp('get '+k+'\\(\\)\\{return ([\\w$]+)\\}','g'))];assert.equal(found.length,1,k);getters[k]=found[0][0];}
 const allowedProperties=['t.CONFIG','t.Update','t.Update.leave','t.Update.pushC',alias[1]+'.LEAVE',alias[1]+'.PUSHC'];
 assert([...propertyReads].every(k=>allowedProperties.includes(k)),'未知外部读');
 return {helperCount:seen.size,externalCalls:[...calls].sort(),externalReads:[...propertyReads].sort(),allMemberReads:[...allMemberReads].sort(),scalarSlots:rawScalar.size,getters};
}
function fixture(){return {trainer:{id:42,since:1700000000,name:'synthetic-cloud-interval'},lastTick:1798000000000,money:0,items:{},dex:{},seen:{},stats:{},pension:{mons:[],eggs:[]},mons:[{id:6,uid:'fixtureA',level:20,xp:3,rank:0,shiny:false}],team:[],road:[],adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},paused:true}}}
function live(getters){
 const check=(v,m)=>{if(!v)throw Error(m)};T.App.__historyFreeze();const u=T.Update;
 const out={};
 for(const k of ['leave','pushC']){
  const d=Object.getOwnPropertyDescriptor(u,k),old=u[k];
  check(typeof d?.get==='function'&&!d.set&&Function.prototype.toString.call(d.get)===getters[k]&&(old===null||Number.isFinite(old)),'原生 Update getter 与源码/数值不符 '+k);
  Reflect.set(u,k,321);check(u[k]===old,'官方封闭后 getter 可替换 '+k);
  out[k]={value:old,fallbackRequired:old===null,nativeGetter:true,noSetter:true,replaceBlocked:true};
 }
 return {officialFreeze:Object.isFrozen(T.CONFIG)&&Object.isFrozen(T.Game.DEX),update:out,
  config:{solo:T.CONFIG.SOLO,lean:T.CONFIG.LEAN_PUSH},signedOut:!T.Cloud.user,linked:T.Cloud.linked()};
}
if(require.main===module){
 for(const file of process.argv.slice(2)){const data=fs.readFileSync(file),sha=crypto.createHash('sha256').update(data).digest('hex');assert(hashes.has(sha));
  const proof=audit(new TextDecoder('utf-8',{fatal:true}).decode(data)),lab=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,officialEvolutionFreeze:true});
  console.log(JSON.stringify({sha,proof,runtime:lab.runJSON('('+live.toString()+')('+JSON.stringify(proof.getters)+')'),grants:[],scope:'已知历史附加组件对照，不宣称项目未见的盲测或未知写权限'}));
 }
}
