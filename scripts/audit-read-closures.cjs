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
function analyze(source,spec=groups,{compareSlots=false}={}){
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
  // 诊断专用：对同一整组导出中重复出现的可变绑定分配一致序号。仍保留原来的严格摘要；
  // 不把“绑定换名后相似”当作可变存档状态的等价证明，不改变任何生产合同。
  let slotDiagnostics=null;
  if(compareSlots){
   const slots=new Map(),init=n=>{
    if(!n)return '未初始化';
    if(n.type==='Literal'&&['boolean','number','string','object'].includes(typeof n.value))return n.regex?'正则':JSON.stringify(n.value);
    if(n.type==='UnaryExpression'&&['!','-','+'].includes(n.operator)&&n.argument.type==='Literal')return n.operator+JSON.stringify(n.argument.value);
    if(n.type==='ObjectExpression'&&!n.properties.length)return '{}';
    if(n.type==='ArrayExpression'&&!n.elements.length)return '[]';
    return '未证明:'+n.type;
   };
   // 仅重命名 tree() 为真正的 Identifier lookup 产生的槽位。绝不重命名属性、字符串、键或其他自由名。
   // 将槽位初值另列，便于定位 0 / null / 惰性缓存等差别；未核实初值不参与授权。
   const change=x=>{
    if(!Array.isArray(x))return x;
    if(x.length===2&&x[0]==='Identifier'&&typeof x[1]==='string'&&x[1].startsWith('state:')){
     const name=x[1].slice(6);
     if(!slots.has(name))slots.set(name,{id:slots.size,initial:init(defs.get(name)?.node)});
     return ['Identifier','mutable:'+slots.get(name).id];
    }
    return x.map(change);
   };
   const digest=hash(JSON.stringify([roots,change(trees)]));
   slotDiagnostics={digest,slots:[...slots.values()]};
  }
  return {shapeDigest:hash(JSON.stringify([roots,trees])),...(slotDiagnostics?{slotDiagnostics}:{}),nodes:trees.length,boundNames:boundCount,externals:[...external].sort(),externalPaths:[...paths].sort(),unresolved:[...blocks].sort(),grants:[]};
 }
 return Object.fromEntries(Object.entries(spec).map(([k,v])=>[k,one(v)]));
}
// 粗定位整包真正超出标识符拼写的差异，不是 alpha 等价或权限证明。
// 只接受两份固定审查原包。字段、字面值、运算与树形均保留；普通 Identifier 统一占位。
function bundleSections(src){
 const program=acorn.parse(src,{ecmaVersion:'latest',sourceType:'script'}),body=program.body[0]?.expression?.callee?.body;
 assert.equal(program.body.length,1);assert.equal(body?.type,'BlockStatement');
 const sections=[];let cloud=null;
 function tag(n,i,j){
  const names=new Set();
  function scan(x){
   if(!x)return;
   if(x.type==='AssignmentExpression'&&x.left?.type==='MemberExpression'&&!x.left.computed){
    const o=x.left.object,p=x.left.property.name;
    if(o.type==='Identifier'&&['t','Os'].includes(o.name)||o.type==='MemberExpression'&&['Screens','App'].includes(o.property?.name))names.add((o.property?.name?o.property.name+'.':'')+p);
    if(p==='Cloud'&&o.type==='Identifier')cloud=x;
   }else if(x.type==='CallExpression'&&Array.isArray(x.callee?.body?.body)){
    for(const st of x.callee.body.body)if(st.type==='ExpressionStatement')scan(st.expression);
   }else if(x.type==='SequenceExpression')x.expressions.forEach(scan);
   else if(x.type==='UnaryExpression')scan(x.argument);
  }scan(n);return [...names].join(',')||('section:'+i+'.'+j);
 }
 function digest(n){
  const out=[];
  function visit(x,p,k){
   if(x.type==='Identifier'){const staticKey=k==='property'&&p?.type==='MemberExpression'&&!p.computed||
    k==='key'&&['Property','PropertyDefinition','MethodDefinition'].includes(p?.type)&&!p.computed;
    out.push(staticKey?'property:'+x.name:'identifier');return;}
   if(x.type==='Literal'){out.push('literal:'+typeof x.value+':'+(x.regex?x.regex.pattern+'/'+x.regex.flags:JSON.stringify(x.value)));return;}
   out.push('('+x.type);
   for(const [key,v] of Object.entries(x)){if(omit.has(key)||['raw','type'].includes(key))continue;
    if(v?.type){out.push(key);visit(v,x,key);}
    else if(Array.isArray(v)){out.push(key+'[');for(const e of v)if(e?.type)visit(e,x,key);else out.push(JSON.stringify(e));out.push(']');}
    else out.push(key+':'+JSON.stringify(v));
   }out.push(')');
  }visit(n,null,null);return hash(out.join('\0'));
 }
 for(const [i,s] of body.body.entries()){
  const pieces=s.expression?.type==='SequenceExpression'?s.expression.expressions:[s];
  for(const [j,n] of pieces.entries())sections.push({position:i+'.'+j,name:tag(n,i,j),digest:digest(n)});
 }
 assert.ok(cloud,'缺少 Cloud 模块');const funcs=[];
 walk(cloud,n=>{if(n.type!=='FunctionDeclaration')return;
  const props=new Set();let moved=false,code503=false,owner=false;
  walk(n,v=>{if(v!==n&&fn(v))return false;
   if(v.type==='MemberExpression'&&!v.computed)props.add(v.property.name);
   if(v.type==='BinaryExpression'&&v.operator==='!=='){
    const left=v.left.type==='ChainExpression'?v.left.expression:v.left,key=left?.property?.name;if(key==='message'&&v.right.value==='moved')moved=true;
    if(key==='status'&&v.right.value===503)code503=true;if(key==='id'&&v.right.type==='Identifier')owner=true;
   }
  });
  if(moved&&code503&&owner&&['SAVE_SLIM','unpack','wire','pushId'].every(k=>props.has(k)))funcs.push(n.id.name);
 });
 let calls=0;walk(cloud,n=>{if(n.type==='CallExpression'&&n.callee.type==='Identifier'&&funcs.includes(n.callee.name))calls++;});
 return {sections,cloudRecovery:{namedHelpers:funcs.length,callSites:calls}};
}
function compareSections(files){
 const known=['a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4','ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171'];
 assert.equal(files.length,2);const [l,r]=files.map((f,i)=>{const b=fs.readFileSync(f);assert.equal(hash(b),known[i]);return bundleSections(new TextDecoder('utf-8',{fatal:true}).decode(b));});
 assert.deepEqual(l.sections.map(x=>[x.position,x.name]),r.sections.map(x=>[x.position,x.name]),'边界变化，须人工重新定位');
 const changes=l.sections.flatMap((x,i)=>x.digest===r.sections[i].digest?[]:[{position:x.position,name:x.name}]);
 console.log(JSON.stringify({hashes:known,count:l.sections.length,changed:changes,cloudMoved503SameOwnerRepack:[l.cloudRecovery,r.cloudRecovery],
  grants:[],basis:'不执行游戏。忽略普通标识符，以相同位置/导出锚点定位其他语法差异。相同不能证明绑定、回调和外部行为相同。'}));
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
if(require.main===module)try{process.argv[2]==='--sections'?compareSections(process.argv.slice(3)):run(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=1;}
module.exports={analyze};
