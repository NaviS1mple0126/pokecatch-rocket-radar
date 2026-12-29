// 离线审查：从实际 Game 导出追踪词法依赖。只解析数据，不运行 bundle，不输出任何原文。
// 使用 Node 自带 Acorn：node --expose-internals scripts/audit-read-closures.cjs <参考> <候选...>
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const acorn=require('internal/deps/acorn/acorn/dist/acorn');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const groups=Object.freeze({
 candyPlan:['rankOf','capFor','capped','getMon','bagOk','itemCount','xpForNext','expCandyXp','currentRegion'],
 evolutionHint:['getMon','rankOf','evoScan','levelEvolution','itemEvolutions','itemCount','bagOk','shinyDexIds','shinyGot','evoBlocked','reached','capFor','shopUnlocked','shopPrice']
});
const omit=new Set(['start','end','loc','range']);
function each(node,fn){
 for(const [key,value] of Object.entries(node)){
  if(omit.has(key))continue;
  if(value?.type)fn(value,key);else if(Array.isArray(value))for(const child of value)if(child?.type)fn(child,key);
 }
}
function walk(node,fn){if(fn(node)!==false)each(node,child=>walk(child,fn));}
const id=n=>n?.type==='Identifier',fn=n=>['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(n?.type);
function analyze(source,spec=groups){
 assert.ok(Buffer.byteLength(source)>0&&Buffer.byteLength(source)<=12*1024*1024);
 const ast=acorn.parse(source,{ecmaVersion:'latest',sourceType:'script'}),objects=[];
 // 仅接受立即执行闭包中唯一的 Game 对象字面量；不因碰见字符串/注释或任意同名函数而命中。
 walk(ast,node=>{
  if(node.type!=='CallExpression'||!fn(node.callee)||node.callee.body.type!=='BlockStatement')return;
  for(const st of node.callee.body.body){
   if(st.type!=='ExpressionStatement')continue;
   const es=st.expression.type==='SequenceExpression'?st.expression.expressions:[st.expression];
   for(const e of es)if(e.type==='AssignmentExpression'&&e.operator==='='&&e.left.type==='MemberExpression'&&!e.left.computed&&
    e.left.property.name==='Game'&&e.right.type==='ObjectExpression')objects.push({body:node.callee.body,exports:e.right});
  }
 });
 assert.equal(objects.length,1,'Game 导出锚点缺失或重复');const {body,exports}=objects[0],defs=new Map(),props=new Map();
 const add=(map,name,value)=>map.set(name,map.has(name)?null:value);
 for(const prop of exports.properties){assert.ok(prop.type==='Property'&&!prop.computed,'未知 Game 导出形态');add(props,prop.key.name||prop.key.value,prop);}
 for(const st of body.body){
  if(st.type==='FunctionDeclaration')add(defs,st.id.name,{kind:'fn',node:st});
  if(st.type==='VariableDeclaration')for(const d of st.declarations)if(id(d.id))add(defs,d.id.name,{kind:st.kind,node:d.init});
 }
 const save=props.get('S')?.value?.body.body;
 const saveName=save?.length===1&&save[0].type==='ReturnStatement'&&id(save[0].argument)?save[0].argument.name:null;
 const fixedGlobal=new Set(['Math','Number','Array','Object','Map','Set','Boolean','String','undefined','Infinity','Date','JSON']);
 function one(rootKeys){
  const labels=new Map(),pending=[],external=new Set(),paths=new Set(),blocks=new Set(),trees=[];
  let boundCount=0;
  // 词法坐标由 AST 声明位置分配，不将同名不同作用域或自由变量合并；支持不足的语法直接保留阻断。
  const frame=up=>({up,locals:new Map()});
  function bind(s,name){if(s.locals.has(name))return blocks.add('重复本地声明'),s.locals.get(name);
   const value='L'+boundCount++;s.locals.set(name,value);return value;}
  function local(s,name){for(let p=s;p;p=p.up)if(p.locals.has(name))return p.locals.get(name);}
  function declare(s,n){
   if(!n)return;if(id(n)){bind(s,n.name);return;}
   if(n.type==='AssignmentPattern')return declare(s,n.left);
   if(n.type==='RestElement')return declare(s,n.argument);
   if(n.type==='ArrayPattern'){for(const p of n.elements)declare(s,p);return;}
   if(n.type==='ObjectPattern'){for(const p of n.properties)declare(s,p.type==='RestElement'?p.argument:p.value);return;}
   blocks.add('复杂声明');
  }
  function lookup(s,name){
   const binding=local(s,name);if(binding)return binding;
   if(name===saveName){external.add('Game.S');return 'input:Game.S';}
   if(defs.has(name)){
    const d=defs.get(name);if(!d){blocks.add('冲突模块绑定');return 'ambiguous';}
    if(d.kind!=='const'&&d.kind!=='fn'){blocks.add('可变闭包状态');return 'state:'+name;}
    if(!labels.has(name)){labels.set(name,'M'+labels.size);pending.push(name);}return labels.get(name);
   }
   external.add(name);if(!fixedGlobal.has(name))blocks.add('包外绑定');
   return 'external:'+name;
  }
  function tree(n,s){
   if(!n)return null;
   if(id(n))return ['Identifier',lookup(s,n.name)];
   if(n.type==='Literal')return ['Literal',n.raw];
   if(fn(n)){
    const t=frame(s);
    const self=n.id?(n.type==='FunctionDeclaration'?local(s,n.id.name)||lookup(s,n.id.name):bind(t,n.id.name)):null;
    for(const p of n.params)declare(t,p);
    return [n.type,self,n.async,n.generator,n.expression,n.params.map(p=>tree(p,t)),tree(n.body,t)];
   }
   if(n.type==='BlockStatement'){
    const t=frame(s);
    for(const st of n.body){
     if(st.type==='VariableDeclaration')for(const d of st.declarations)declare(t,d.id);
     if(st.type==='FunctionDeclaration')declare(t,st.id);
    }
    return [n.type,n.body.map(e=>tree(e,t))];
   }
   if(['ForStatement','ForOfStatement','ForInStatement','CatchClause'].includes(n.type)){
    // 循环声明、catch 参数不能泄漏到后续同名引用。var 回退到待核实，不假设它是 let。
    const t=frame(s),declaration=n.init||n.left;
    if(declaration?.type==='VariableDeclaration')for(const d of declaration.declarations)declare(t,d.id);
    if(n.param)declare(t,n.param);
    return [n.type,...Object.keys(n).filter(k=>!omit.has(k)&&k!=='type').sort().map(k=>[k,n[k]?.type?tree(n[k],t):n[k]])];
   }
   if(n.type==='MemberExpression'){
    const name=!n.computed?n.property.name:null;if(n.computed)blocks.add('动态索引待核');
    let obj=n;const chain=[];
    while(obj.type==='MemberExpression'){chain.unshift(obj.computed?'[*]':obj.property.name);obj=obj.object;}
    if(id(obj)&&!local(s,obj.name)&&(obj.name===saveName||!defs.has(obj.name)&&!fixedGlobal.has(obj.name))){
     paths.add([obj.name===saveName?'Game.S':obj.name,...chain].join('.'));
    }
    return [n.type,!!n.optional,n.computed,tree(n.object,s),name??tree(n.property,s)];
   }
   if(n.type==='Property'){
    if(n.computed)blocks.add('动态属性待核');
    const key=n.computed?tree(n.key,s):n.key.name??n.key.raw;
    return [n.type,n.kind,n.method,n.shorthand,n.computed,key,tree(n.value,s)];
   }
   if(n.type==='VariableDeclaration'&&n.kind==='var'||['WithStatement','ClassDeclaration','ClassExpression','TryStatement','CatchClause','SwitchStatement','ForStatement','ForOfStatement','ForInStatement','ImportExpression','TaggedTemplateExpression'].includes(n.type))blocks.add('需专审作用域:'+n.type);
   if(['AssignmentExpression','UpdateExpression','NewExpression','AwaitExpression','ThisExpression'].includes(n.type))blocks.add('需专审副作用:'+n.type);
   const vals=[n.type];for(const k of Object.keys(n).sort()){
    if(omit.has(k)||k==='type')continue;const v=n[k];
    vals.push([k,v?.type?tree(v,s):Array.isArray(v)?v.map(x=>x?.type?tree(x,s):x):v]);
   }return vals;
  }
  const roots=rootKeys.map(k=>{const p=props.get(k);if(!p||p.kind!=='init'||!id(p.value)){blocks.add('导出不唯一或不可解析:'+k);return null;}return lookup(null,p.value.name);});
  for(let i=0;i<pending.length;i++){
   if(i>=450){blocks.add('依赖数量超界');break;}
   const name=pending[i],d=defs.get(name);trees.push([labels.get(name),d.kind,tree(d.node,null)]);
  }
  return {shapeDigest:hash(JSON.stringify([roots,trees])),nodes:trees.length,boundNames:boundCount,externals:[...external].sort(),externalPaths:[...paths].sort(),unresolved:[...blocks].sort(),grants:[]};
 }
 return Object.fromEntries(Object.entries(spec).map(([k,v])=>[k,one(v)]));
}
const trainingHash='60316f0bbbfb54a4055c3838bc220d561f2c3987e4f12ed3c17f07c5f5166fc9';
function run(paths){
 assert.ok(paths.length>=2);
 let reference;
 for(const [i,file] of paths.entries()){
  const bytes=fs.readFileSync(file),digest=hash(bytes);if(!i)assert.equal(digest,trainingHash,'参考样本须使用早于三份留出的已审查原版');
  const out=analyze(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  reference||=out;
  for(const [feature,proof] of Object.entries(out))console.log(JSON.stringify({sha256:digest,reference:trainingHash,feature,
   matchedShape:proof.shapeDigest===reference[feature].shapeDigest,...proof,basis:'只读 AST 形状及依赖清单；外部模块和动态调用未审查，不授权读写，不计路径得分'}));
 }
}
if(require.main===module)try{run(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=1;}
module.exports={analyze};
