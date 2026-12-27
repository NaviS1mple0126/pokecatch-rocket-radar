// 仅离线生成已人工审查的公开 bundle 指纹。运行时不携带解析器或原始游戏源码。
// 用法：node --expose-internals scripts/build-native-execution-compat.cjs <app.<build>.js> ...
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const acorn=require('internal/deps/acorn/acorn/dist/acorn'),C=require('../native-execution-compat.js');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
function children(node,visit){for(const [k,v] of Object.entries(node)){if(k==='start'||k==='end'||k==='loc'||k==='range')continue;if(v?.type)visit(v,k);else if(Array.isArray(v))for(const x of v)if(x?.type)visit(x,k);}}
function metadata(source){
 const regexStarts=new Set();for(const t of acorn.tokenizer(source,{ecmaVersion:'latest'}))if(t.type.label==='regexp')regexStarts.add(t.start);
 const ast=acorn.parse(source,{ecmaVersion:'latest',sourceType:'script'}),scopeAt=new WeakMap(),declared=new WeakSet(),free=new Set(),fixedPositions=new Set(),dualPositions=new Set();
 const scope=(parent,fn=false)=>({parent,fn,names:new Set()});const global=scope(null,true);
 function bind(node,s){if(!node)return;switch(node.type){case 'Identifier':s.names.add(node.name);declared.add(node);break;case 'AssignmentPattern':bind(node.left,s);break;case 'RestElement':bind(node.argument,s);break;case 'ObjectPattern':for(const p of node.properties)bind(p.type==='RestElement'?p.argument:p.value,s);break;case 'ArrayPattern':for(const x of node.elements)bind(x,s);break;default:throw Error('未识别声明 '+node.type);}}
 function define(node,s){
  let next=s;
  if(['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(node.type)){
   if(node.type==='FunctionDeclaration'&&node.id)bind(node.id,s);
   const params=scope(s,true);if(node.type==='FunctionExpression'&&node.id)bind(node.id,params);for(const p of node.params)bind(p,params);
   scopeAt.set(node,params);if(node.id)define(node.id,params);for(const p of node.params)define(p,params);
   // 默认参数在函数体 var 初始化之前求值，不能把体内声明误当作参数的外部绑定。
   define(node.body,scope(params,true));return;
  }
  if(node.type==='SwitchStatement'){
   scopeAt.set(node,s);define(node.discriminant,s);const cases=scope(s);for(const c of node.cases)define(c,cases);return;
  }
  switch(node.type){
   case 'BlockStatement':case 'ForStatement':case 'ForInStatement':case 'ForOfStatement':next=scope(s);break;
   case 'StaticBlock':next=scope(s,true);break;
   case 'CatchClause':next=scope(s);bind(node.param,next);break;
   case 'ClassDeclaration':if(node.id)bind(node.id,s);next=scope(s);if(node.id)bind(node.id,next);break;
   case 'ClassExpression':next=scope(s);if(node.id)bind(node.id,next);break;
   case 'VariableDeclaration':{let owner=s;if(node.kind==='var')while(!owner.fn)owner=owner.parent;for(const d of node.declarations)bind(d.id,owner);break;}
   case 'WithStatement':throw Error('动态作用域不支持');
  }
  scopeAt.set(node,next);children(node,x=>define(x,next));
 }
 define(ast,global);
 function fixedKey(node,parent,key){if(!parent)return false;
  if((parent.type==='MemberExpression'||parent.type==='OptionalMemberExpression')&&key==='property'&&!parent.computed)return true;
  if(['Property','MethodDefinition','PropertyDefinition'].includes(parent.type)&&key==='key'&&!parent.computed){
   if(parent.shorthand){dualPositions.add(node.start);return true;}fixedPositions.add(node.start);return true;
  }
  if((parent.type==='LabeledStatement'||parent.type==='BreakStatement'||parent.type==='ContinueStatement')&&key==='label'){fixedPositions.add(node.start);return true;}
  if(parent.type==='MetaProperty'){fixedPositions.add(node.start);return true;}
  return false;
 }
 function resolve(node,parent,key){
  if(node.type==='Identifier'&&!fixedKey(node,parent,key)&&!declared.has(node)){
   let owner=scopeAt.get(node);while(owner&&!owner.names.has(node.name))owner=owner.parent;if(!owner)free.add(node.name);
  }
  if(['CallExpression','NewExpression'].includes(node.type)&&node.callee.type==='Identifier'&&['eval','Function'].includes(node.callee.name))throw Error('动态源码执行不支持');
  children(node,(x,k)=>resolve(x,node,k));
 }
 resolve(ast,null,'');
 // 全局脚本绑定名可能由其他原生脚本引用；不允许其参与局部重命名。
 for(const name of global.names)free.add(name);
 // 同一词法 token 同时是简写属性名和变量时，既固定名字也参与绑定一致性。
 for(const pos of dualPositions)fixedPositions.delete(pos);
 const regexIndices=new Set(),fixed=new Set(),dual=new Set();let count=0;
 for(const t of C.tokens(source,{regexStarts})){if(t.kind==='gap')continue;count++;if(t.kind==='regex')regexIndices.add(t.index);if(fixedPositions.has(t.start)){assert.equal(t.kind,'identifier');fixed.add(t.index);}if(dualPositions.has(t.start)){assert.equal(t.kind,'identifier');dual.add(t.index);}}
 assert.equal(regexIndices.size,regexStarts.size,'正则词法覆盖');assert.equal(fixed.size,fixedPositions.size,'属性词法覆盖');assert.equal(dual.size,dualPositions.size,'简写词法覆盖');
 return {count,free,regexIndices,fixed,dual};
}
function encode(values){let last=0;const bytes=[];for(const n of [...values].sort((a,b)=>a-b)){let d=n-last;last=n;while(d>=128){bytes.push((d&127)|128);d>>>=7;}bytes.push(d);}return Buffer.from(bytes).toString('base64');}
async function build(files){
 const results=[];for(const file of files){const source=fs.readFileSync(file,'utf8'),build=path.basename(file).match(/^app\.([a-f0-9]{10})\.js$/)?.[1];assert.ok(build&&sha(source).startsWith(build),'必须核实真实内容寻址');
  const meta=metadata(source),canonical=await C.normalize(source,meta,{yielding:false});assert.ok(canonical);const data={build,count:meta.count,free:[...meta.free].sort(),regex:encode(meta.regexIndices),fixed:encode(meta.fixed),dual:encode(meta.dual),digest:sha(canonical)};
  console.log(build,'tokens',meta.count,'free',meta.free.size,'regex',meta.regexIndices.size,'fixed',meta.fixed.size,'dual',meta.dual.size,'metadata',JSON.stringify(data).length,'canonical digest',data.digest);results.push(data);
 }
 return results;
}
if(require.main===module)build(process.argv.slice(2)).then(results=>{assert.ok(results.length);fs.writeFileSync(path.join(__dirname,'../native-execution-compat-data.js'),'// 由已审查原生 bundle 离线生成的词法合同（不含游戏源码）。\n(function(root){\'use strict\';root.PCG_NATIVE_EXECUTION_DATA=Object.freeze([\n'+results.map(x=>'Object.freeze('+JSON.stringify(x)+')').join(',\n')+'\n]);})(globalThis);\n');}).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={metadata,encode,build};
