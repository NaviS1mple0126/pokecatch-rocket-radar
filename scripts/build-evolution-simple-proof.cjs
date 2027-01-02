// 只离线生成完整 Game/FORMS 模块的词法作用域合同，不运行游戏或打包原版源码。
// 参考 443/a01；独立留出 a8d/a1d/ce02。候选只比较实际模块，不接受版本号签名。
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const acorn=require('internal/deps/acorn/acorn/dist/acorn'),C=require('../native-execution-compat.js');
const hash=t=>crypto.createHash('sha256').update(t).digest('hex');
const skip=new Set(['start','end','loc','range']);
const fn=n=>['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(n.type);
function children(n,visit){for(const [k,v] of Object.entries(n)){if(skip.has(k))continue;if(v?.type)visit(v,k);else if(Array.isArray(v))for(const x of v)if(x?.type)visit(x,k);}}
function metadata(source,aliases){
 const ast=acorn.parse(source,{ecmaVersion:'latest',sourceType:'script'}),scopeAt=new WeakMap(),declared=new WeakMap(),scopes=[];
 const scope=(parent,isFn=false)=>{const s={parent,isFn,binds:new Map()};scopes.push(s);return s;};
 const global=scope(null,true);let nextId=0;
 const bindName=(name,s)=>{if(!s.binds.has(name))s.binds.set(name,nextId++);return s.binds.get(name);};
 // 这两个外部别名已按原生实际模块赋值/定时器入口捕获。其他自由全局全部固定。
 for(const a of aliases)bindName(a,global);
 function bind(n,s){if(!n)return;switch(n.type){
  case 'Identifier':declared.set(n,bindName(n.name,s));break;
  case 'AssignmentPattern':bind(n.left,s);break;
  case 'RestElement':bind(n.argument,s);break;
  case 'ObjectPattern':for(const p of n.properties)bind(p.type==='RestElement'?p.argument:p.value,s);break;
  case 'ArrayPattern':for(const p of n.elements)bind(p,s);break;
  default:throw Error('未识别声明 '+n.type);
 }}
 function define(n,s){
  let q=s;
  if(fn(n)){
   if(n.type==='FunctionDeclaration'&&n.id)bind(n.id,s);
   const params=scope(s,true);if(n.type==='FunctionExpression'&&n.id)bind(n.id,params);for(const p of n.params)bind(p,params);
   scopeAt.set(n,params);if(n.id)define(n.id,params);for(const p of n.params)define(p,params);
   define(n.body,scope(params,true));return;
  }
  if(n.type==='SwitchStatement'){
   scopeAt.set(n,s);define(n.discriminant,s);const cases=scope(s);for(const c of n.cases)define(c,cases);return;
  }
  switch(n.type){
   case 'BlockStatement':case 'ForStatement':case 'ForInStatement':case 'ForOfStatement':q=scope(s);break;
   case 'CatchClause':q=scope(s);bind(n.param,q);break;
   case 'VariableDeclaration':{let owner=s;if(n.kind==='var')while(!owner.isFn)owner=owner.parent;for(const d of n.declarations)bind(d.id,owner);break;}
   case 'ClassDeclaration':case 'ClassExpression':case 'StaticBlock':case 'WithStatement':throw Error('未审作用域 '+n.type);
  }
  scopeAt.set(n,q);children(n,x=>define(x,q));
 }
 define(ast,global);
 const pos=new Map(),dual=new Set(),conflicts=new Set(),fixedFree=new Map();
 const conflict=(a,b)=>{if(a!==b)conflicts.add(Math.min(a,b)*nextId+Math.max(a,b));};
 const groups=scopes.map(s=>[...s.binds.values()].sort((a,b)=>a-b)).filter(ids=>ids.length>1);
 function resolve(n,p,k){
  if(n.type==='Identifier'){
   const fixed=p&&(p.type==='MemberExpression'&&k==='property'&&!p.computed||['Property','MethodDefinition','PropertyDefinition'].includes(p.type)&&k==='key'&&!p.computed||
     ['LabeledStatement','BreakStatement','ContinueStatement'].includes(p.type)&&k==='label'||p.type==='MetaProperty');
   if(fixed){if(p.shorthand)dual.add(n.start);return;}
   if(declared.has(n))pos.set(n.start,declared.get(n));
   else{
    let s=scopeAt.get(n);const seen=[];while(s&&!s.binds.has(n.name)){seen.push(s);s=s.parent;}
    if(s){const id=s.binds.get(n.name);pos.set(n.start,id);for(const q of seen)for(const other of q.binds.values())conflict(id,other);}
    else{if(!fixedFree.has(n.name))fixedFree.set(n.name,new Set());for(const q of seen)for(const other of q.binds.values())fixedFree.get(n.name).add(other);}
   }
  }
  if(['CallExpression','NewExpression'].includes(n.type)&&n.callee.type==='Identifier'&&['eval','Function'].includes(n.callee.name))throw Error('动态源码执行不支持');
  children(n,(v,k)=>resolve(v,n,k));
 }
 resolve(ast,null,'');
 const regex=new Set();for(const t of acorn.tokenizer(source,{ecmaVersion:'latest'}))if(t.type.label==='regexp')regex.add(t.start);
 const positions=[],bindings=[],dualTokens=[],regexTokens=[],canon=[];let count=0;
 for(const t of C.tokens(source,{regexStarts:regex})){
  if(t.kind==='gap'){canon.push('W'+t.raw.length+':'+t.raw);continue;}count++;
  if(t.kind==='regex')regexTokens.push(t.index);
  if(pos.has(t.start)){assert.equal(t.kind,'identifier');const id=pos.get(t.start);positions.push(t.index);bindings.push(id);
   if(dual.has(t.start)){dualTokens.push(t.index);canon.push('D'+t.raw.length+':'+t.raw+id+';');}
   else canon.push('I'+id+';');
  }else canon.push('X'+t.raw.length+':'+t.raw);
 }
 assert.equal(regexTokens.length,regex.size);assert.equal(positions.length,pos.size,'词法绑定未完全映射');
 return {count,slots:nextId,positions,bindings,dual:dualTokens,regex:regexTokens,
  groups,conflicts:[...conflicts].sort((a,b)=>a-b),fixedFree:[...fixedFree.entries()].map(([k,v])=>[k,[...v].sort((a,b)=>a-b)]),digest:hash(canon.join(''))};
}
function encode(nums,delta=false){let previous=0;const bytes=[];for(const n of nums){let v=delta?n-previous:n;previous=n;assert(v>=0);while(v>=128){bytes.push(v&127|128);v>>>=7;}bytes.push(v);}return Buffer.from(bytes).toString('base64');}
function build(file,key){
 const raw=fs.readFileSync(file,'utf8'),digest=hash(raw);
 assert(['5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e','f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47','443c0fff1a1908f1772dc05aaa6326f829a222e74a880a937e21078b7fc48682','a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4','95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336','b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9','279cf4daccc126b521cc522d9eab0b46a28fc6f61db3fe986e8ccc383f02138b'].includes(digest),'仅参考训练原包');
 const fragments=C.evolutionFragments(raw);assert(fragments,'实际原生模块边界缺失');
 const f=fragments[key],m=metadata(f.text,f.aliases);
 return {...m,positions:encode(m.positions,true),bindings:encode(m.bindings),dual:encode(m.dual,true),regex:encode(m.regex,true),
  groups:m.groups.map(g=>encode(g,true)),conflicts:encode(m.conflicts,true),fixedFree:m.fixedFree.map(([k,v])=>[k,encode(v,true)])};
}
if(require.main===module){
 const [first,second]=process.argv.slice(2);const out={forms:[build(first,'forms')],game:[build(first,'game'),build(second,'game')],day:[build(first,'day')],clock:[build(first,'clock')],story:[build(first,'story')],tastes:[build(second,'tastes')],tower:[build(second,'tower')]};
 console.log('词法合同元数据字节',JSON.stringify(out).length);fs.writeFileSync(require('node:path').join(__dirname,'../native-evolution-proof-data.js'),
  '// 由已审查原版 Game/FORMS、DAYTIME、Clock、STORY 上限、TASTES 和 Tower 闭包 离线生成：仅词法位置、冲突关系和摘要，不含游戏源码。\n(function(root){\'use strict\';root.PCG_NATIVE_EVOLUTION_DATA=Object.freeze('+JSON.stringify(out)+');})(globalThis);\n');
}
module.exports={metadata,build};
