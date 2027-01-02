'use strict';
// 维护者离线历史构建对照。仅使用已经提供的原始构建，解析不启动整包。
// 从唯一原生导出所在闭包提取被审查的纯计算片段；所有动作仅作用于合成计数或本地记录。
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const acorn=require('internal/deps/acorn/acorn/dist/acorn');
const {load,save,oracle,freeze}=require('../tests/helpers.cjs');
const Prediction=require('../native-prediction-contract.js'),Padding=require('../native-padding-contract.js');
const PINS=new Set([
 '5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e','f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47',
 'b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9',
 '443c0fff1a1908f1772dc05aaa6326f829a222e74a880a937e21078b7fc48682','a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4',
 'a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f','a8d6877e98abb0276c9a0520c0fdcd29f847709432fad74938eeda8596b06623',
 'ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171'
]);
function children(n,fn){for(const [k,v] of Object.entries(n))if(k!=='start'&&k!=='end'){if(Array.isArray(v))for(const x of v)if(x?.type)fn(x,k);if(v?.type)fn(v,k);}}
function walk(n,fn){fn(n);children(n,c=>walk(c,fn));}
const key=p=>p?.name??p?.value;
function declarations(body){const defs=new Map();for(const st of body.body){
 if(st.type==='VariableDeclaration')for(const d of st.declarations)if(d.id.type==='Identifier'&&d.init){assert.ok(!defs.has(d.id.name));defs.set(d.id.name,{node:d.init,kind:st.kind});}
 if(st.type==='FunctionDeclaration'){assert.ok(!defs.has(st.id.name));defs.set(st.id.name,{node:st,kind:'fn'});}
}return defs;}
function bindings(n,s){if(!n)return;switch(n.type){
 case 'Identifier':s.add(n.name);break;case 'ObjectPattern':for(const p of n.properties)bindings(p.value||p.argument,s);break;
 case 'ArrayPattern':for(const p of n.elements)bindings(p,s);break;case 'AssignmentPattern':bindings(n.left,s);break;case 'RestElement':bindings(n.argument,s);break;
 default:throw Error('未知绑定 '+n.type);
}}
function free(node){const out=new Set();function visit(n,stack,k,parent){
 if(n.type==='Identifier'){
  if(parent?.type==='MemberExpression'&&k==='property'&&!parent.computed||parent?.type==='Property'&&k==='key'&&!parent.computed||['LabeledStatement','BreakStatement','ContinueStatement'].includes(parent?.type)&&k==='label')return;
  if(!stack.some(s=>s.has(n.name)))out.add(n.name);return;
 }
 if(['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(n.type)){
  const scope=new Set();if(n.id)scope.add(n.id.name);for(const p of n.params)bindings(p,scope);
  for(const p of n.params)visit(p,[scope,...stack],'params',n);visit(n.body,[scope,...stack],'body',n);return;
 }
 if(['BlockStatement','ForStatement','ForOfStatement','ForInStatement','CatchClause'].includes(n.type)){
  const scope=new Set();for(const st of Array.isArray(n.body)?n.body:[n.init,n.left].filter(Boolean)){
   if(st.type==='VariableDeclaration')for(const d of st.declarations)bindings(d.id,scope);if(st.type==='FunctionDeclaration')scope.add(st.id.name);
  }if(n.param)bindings(n.param,scope);children(n,(c,k)=>visit(c,[scope,...stack],k,n));return;
 }children(n,(c,k)=>visit(c,stack,k,n));
}visit(node,[],null,null);return out;}
function extract(source){const ast=acorn.parse(source,{ecmaVersion:'latest'}),assignments=new Map(),modules=new Map(),merges=new Map();
 walk(ast,n=>{
  if(n.type==='AssignmentExpression'&&n.left.type==='MemberExpression'&&!n.left.computed&&n.operator==='='){
   const k=n.left.property.name;if(['CONFIG','STORY','POKEDEX','ENCOUNTERS','HABITATS','EVOLUTIONS','DAYTIME','WEATHER','FORMS','UNOWN','KALOS'].includes(k)){
    assert.ok(!assignments.has(k),'重复模块 '+k);assignments.set(k,n.right);
   }
  }
  if(n.type==='CallExpression'&&n.callee.type==='MemberExpression'&&n.callee.object.name==='Object'&&n.callee.property.name==='assign'&&n.arguments[0]?.type==='MemberExpression'&&['ENCOUNTERS','HABITATS','EVOLUTIONS'].includes(n.arguments[0].property.name)){const k=n.arguments[0].property.name;merges.set(k,[...(merges.get(k)||[]),...n.arguments.slice(1)]);}
  if(n.type==='CallExpression'&&n.callee.body?.type==='BlockStatement')for(const st of n.callee.body.body){
   if(st.type!=='ExpressionStatement')continue;for(const e of st.expression.type==='SequenceExpression'?st.expression.expressions:[st.expression]){
    const k=e.left?.property?.name;if(e.type==='AssignmentExpression'&&['Game','Adventure'].includes(k)&&e.right.type==='ObjectExpression'){
     assert.ok(!modules.has(k),'重复原生导出 '+k);modules.set(k,{defs:declarations(n.callee.body),props:e.right.properties,ns:e.left.object.name});
    }
   }
  }
 });return {assignments,modules,merges};}
let unownIds=null;
function literal(n){switch(n.type){
 case 'Literal':assert.ok(!n.regex);return n.value;
 case 'ArrayExpression':return n.elements.flatMap(v=>v.type==='SpreadElement'?[...literal(v.argument)]:[literal(v)]);
 case 'ObjectExpression':{const out=Object.create(null);for(const p of n.properties){if(p.type==='SpreadElement'){Object.assign(out,literal(p.argument));continue;}assert.ok(p.type==='Property'&&p.kind==='init'&&!p.computed&&!p.method,'未支持数据属性');const k=key(p.key);assert.ok(!Object.hasOwn(out,k)&&k!=='__proto__');out[k]=literal(p.value);}return out;}
 case 'MemberExpression':if(!n.computed&&n.property.name==='ids'&&n.object.type==='MemberExpression'&&!n.object.computed&&n.object.property.name==='UNOWN'&&unownIds)return unownIds;break;
 case 'UnaryExpression':{const v=literal(n.argument);if(n.operator==='!')return !v;if(n.operator==='-')return -v;if(n.operator==='+')return +v;break;}
 case 'BinaryExpression':{const a=literal(n.left),b=literal(n.right);if(n.operator==='/')return a/b;if(n.operator==='*')return a*b;if(n.operator==='+')return a+b;break;}
 }throw Error('非静态数据 '+n.type+' @'+n.start+(n.type==='MemberExpression'?' '+n.object?.name+'.'+n.property?.name:''));}
function propsData(node,keys){return Object.fromEntries(keys.map(k=>{const p=node.properties.find(p=>key(p.key)===k);assert.ok(p,'缺配置 '+k);return [k,literal(p.value)];}));}
function partial(node,keys){assert.equal(node.type,'ObjectExpression');return Object.fromEntries(node.properties.filter(p=>keys.includes(key(p.key))).map(p=>[key(p.key),literal(p.value)]));}
function actualChapters(story){const chapters=story.properties.find(p=>key(p.key)==='CHAPTERS').value;assert.equal(chapters.type,'ArrayExpression');return chapters.elements.map(ch=>{
 const row=partial(ch,['reg','name','day','lv','weather','region','tide','tides','ace','aceUp','league']);const steps=ch.properties.find(p=>key(p.key)==='steps')?.value;
 assert.equal(steps.type,'ArrayExpression');row.steps=steps.elements.map(n=>{const part=partial(n,['kind','name','bg','scene','climate','indoor','habitat','species','areas','wild','trainers','lv','tide','tides','day','night','veil','special','dex','weather','ch','type']);const p=n.properties.find(p=>key(p.key)==='pool');if(part.wild>0&&p)part.pool=literal(p.value);return part;});return row;
 });}
const SAFE_GLOBALS=new Set(['Object','Math','Set','Map','Array','Date','Number','String','Boolean','Intl','undefined','Infinity','NaN']);
function makeClosure(source,module,roots,inputs){const txt=n=>source.slice(n.start,n.end),seen=new Set(),external=new Set(),todo=[...Object.values(roots)];
 while(todo.length){const name=todo.shift();if(seen.has(name)||Object.hasOwn(inputs,name))continue;const def=module.defs.get(name);assert.ok(def,'缺少闭包定义 '+name);seen.add(name);
  for(const dep of free(def.node)){if(Object.hasOwn(inputs,dep)||SAFE_GLOBALS.has(dep))continue;if(module.defs.has(dep))todo.push(dep);else external.add(dep);}
  assert.ok(seen.size<=90,'闭包超出审查范围');
  walk(def.node,n=>{if(n.type==='ImportExpression'||n.type==='WithStatement'||n.type==='AwaitExpression')throw Error('不支持执行片段 '+n.type);if(n.type==='Identifier'&&['eval','Function','fetch','XMLHttpRequest','WebSocket','localStorage','sessionStorage','indexedDB','document','process','require','globalThis'].includes(n.name))throw Error('拒绝外部资源 '+n.name);});
 }
 assert.deepEqual([...external],[],'缺少独立闭包输入');const selected=[...module.defs].filter(([k])=>seen.has(k));
 const code=selected.map(([k,d])=>d.kind==='fn'?txt(d.node):d.kind+' '+k+'='+txt(d.node)+';').join('\n')+'\n({'+Object.entries(roots).map(([k,n])=>`${k}:${n}`).join(',')+'})';
 const context=vm.createContext(Object.assign(Object.create(null),inputs),{codeGeneration:{strings:false,wasm:false}});
 return {context,api:vm.runInContext(code,context,{timeout:2000}),bindings:seen.size};
}
function exported(module,k){const n=module.props.find(p=>key(p.key)===k)?.value;assert.equal(n?.type,'Identifier');return n.name;}
function rngCheck(source,game,pc){const proof=Prediction.roadRng(source);assert.ok(proof,'原生 RNG/nextWild 源码合同未通过');const getter=game.props.find(p=>key(p.key)==='S').value,saveName=getter.body.body[0].argument.name;
 const model={trainer:{id:'history-fixture',since:1700000000},wildN:100};
 const fn=makeClosure(source,game,{roll:exported(game,'fixedRoll'),next:exported(game,'nextWild')},{[saveName]:model});
 let checks=0;for(const id of ['history-fixture',51])for(const since of [1700000000,123456])for(const k of [0,1,100,193831,Number.MAX_SAFE_INTEGER-1]){
  model.trainer={id,since};for(const domain of ['wild','wildsp','wildcatch','female','vivillon'])for(const sub of [0,1,2,3]){assert.equal(fn.api.roll(domain,k,sub),pc.PCG_ROAD_SHINY.fixedRoll(model,domain,k,sub));checks++;}
 }
 model.wildN=100;assert.equal(fn.api.next(),100);assert.equal(model.wildN,101);assert.equal(fn.api.next(),101);assert.equal(model.wildN,102);
 // 用真正原生 roll 独立枚举路闪档位，不复用插件扫描输出作为参考。
 model.trainer={id:'history-fixture',since:1700000000};model.wildN=102;
 const observed=pc.PCG_ROAD_SHINY.scan({...save(),...model},20).merged;let expected=[];
 for(let k=model.wildN;k<model.wildN+65536&&expected.length<observed.length;k++){
  const r=fn.api.roll('wild',k,0);if(r<4/2048)expected.push({k,tier:r<1/2048?0:r<2/2048?1:2});
 }
 assert.deepEqual(JSON.parse(JSON.stringify(observed.map(({k,tier})=>({k,tier})))),expected);
 return {rollCases:checks,nextWildCases:2,firstScanMatches:expected.length,bindings:fn.bindings};
}
// 仅初始化原生时段/天气模块；间隔回调不运行，原生存档和网络对象不注入。
function liveReadModule(source,node,native){
 const ext=free(node),inputs=Object.create(null),aliases=new Set(),timers=new Set(),translate=new Set();
 walk(node,n=>{
  if(n.type==='MemberExpression'&&n.object.type==='Identifier'&&['CONFIG','Game','Clock','STORY','Adventure','DAYTIME','WEATHER','Roaming','SCENES','MegaChapters','dispatchEvent'].includes(n.property.name))aliases.add(n.object.name);
  if(n.type==='CallExpression'&&n.callee.type==='Identifier'&&n.arguments[1]?.type==='Literal'&&n.arguments[1].value===30000)timers.add(n.callee.name);
  if(n.type==='CallExpression'&&n.callee.type==='Identifier'&&n.arguments[0]?.value==='Matin')translate.add(n.callee.name);
  if(n.type==='Identifier'&&['eval','Function','fetch','XMLHttpRequest','WebSocket','localStorage','sessionStorage','indexedDB','document','process','require','globalThis'].includes(n.name))throw Error('拒绝外部资源 '+n.name);
 });
 for(const k of ext){if(SAFE_GLOBALS.has(k))continue;if(aliases.has(k))inputs[k]=native;else if(timers.has(k))inputs[k]=()=>{};else if(translate.has(k))inputs[k]=s=>s;
  else if(k==='CustomEvent')inputs[k]=function Event(){};else throw Error('未审查原生天气依赖 '+k);
 }
 return vm.runInNewContext('('+source.slice(node.start,node.end)+')',inputs,{timeout:2000,contextCodeGeneration:{strings:false,wasm:false}});
}
function nativeStoryMethods(source,node,native){
 const wanted=['regionOf','chaptersOf','firstChapterOf','aceOf','aceRead','bandOf','routeBand','levelAt'];
 const props=wanted.map(k=>{const p=node.properties.find(p=>key(p.key)===k);assert.ok(p?.method,k);return p;});
 const cacheFn=[...free(props[0].value)].filter(k=>!SAFE_GLOBALS.has(k));assert.equal(cacheFn.length,1);
 const namespace=[...free(props.at(-1).value)].filter(k=>!SAFE_GLOBALS.has(k));assert.equal(namespace.length,1);
 const cache={region:new Map(),chapters:new Map(),ace:new Map()},input={[cacheFn[0]]:()=>cache,[namespace[0]]:native};
 const code='({'+props.map(p=>source.slice(p.start,p.end)).join(',')+'})';
 return vm.runInNewContext(code,input,{timeout:2000,contextCodeGeneration:{strings:false,wasm:false}});
}
function stageRoots(source,mod){
 const txt=n=>source.slice(n.start,n.end),find=(label,f)=>{const defs=[...mod.defs].filter(([,d])=>f(txt(d.node),d));assert.equal(defs.length,1,label+' 不唯一');return defs[0][0];};
 // 从实际开战表达式中的三层调用定位：原生路线过滤→加权→按固定 roll 选物种和等级。
 const battles=[...mod.defs.values()].map(d=>txt(d.node)).filter(x=>x.includes('.MEW_CHANCE?')&&x.includes('.nextWild()'));
 assert.equal(battles.length,1,'实际野战入口不唯一');
 const m=battles[0].match(/\.MEW_CHANCE\?([\w$]+)=\{[^{}]{1,180}\}:\1=([\w$]+)\(([\w$]+)\(([\w$]+)\(([\w$]+),([\w$]+)\.chapter\),\6\.chapter\),([\w$]+)\)/);
 assert.ok(m,'开战选物种调用形态待核实');
 const chain=find('阶段链',x=>x.includes('.EVOLUTIONS[')&&x.includes('.length<3')&&x.includes('.TRAINER_ITEM_EVO_LEVEL'));
 const odds=find('阶段加权',x=>x.includes('.p*')&&x.includes('p:')&&x.includes('.p/')&&x.includes('.map(')&&x.includes('.reduce('));
 const rand=mod.defs.get(m[2]).node.params[1]?.right?.name;assert.ok(rand,'原生 pick 随机默认依赖不明');
 return {roots:{pick:m[2],weighted:m[3],route:m[4],chain,odds},rand};
}
function poolCheck(source,parsed,pc){const {assignments:a,modules}=parsed,mod=modules.get('Adventure');
 const pick=[...mod.defs].filter(([,d])=>d.node.type==='ArrowFunctionExpression'&&source.slice(d.node.start,d.node.end).includes('.special&&')&&source.slice(d.node.start,d.node.end).includes('.pool'));
 assert.equal(pick.length,1,'原生遭遇池入口不唯一');
 const unown=a.get('UNOWN'),ids=[];walk(unown,n=>{if(n.type==='Property'&&key(n.key)==='ids'&&n.value.type==='Identifier')ids.push(n.value.name);});assert.equal(ids.length,1);
 unownIds=makeClosure(source,{defs:declarations(unown.callee.body)},{ids:ids[0]},{}).api.ids;assert.equal(unownIds.length,28);
 const config=propsData(a.get('CONFIG'),['WEATHER','TIME_WEIGHTS','MAX_LEVEL','WILD_EVOLVED_LEVELS','STAGE_ODDS','DAILY_SPOTS','ZONE_EXTRAS','SAFARI_DAYS','BUFF_BERRIES','CONDITIONAL_WILD','TRAINER_ITEM_EVO_LEVEL']);
 const story=propsData(a.get('STORY'),['REGIONS','RARE_SHARE','RARE_WILD','MEW_CHANCE','TIDE_MS','TIDES']);story.CHAPTERS=actualChapters(a.get('STORY'));
 const merged=k=>Object.assign(literal(a.get(k)),...(parsed.merges.get(k)||[]).map(literal));
 const encounters=merged('ENCOUNTERS'),habitats=merged('HABITATS'),evolutions=merged('EVOLUTIONS');
 const dex=Object.fromEntries(a.get('POKEDEX').elements.map(n=>partial(n,['id','num','types','baby','legend','legendary','form'])).map(row=>[row.id,row]));
 const formModule={defs:declarations(a.get('FORMS').callee.body)},formExports=[];walk(a.get('FORMS'),n=>{if(n.type==='ObjectExpression'&&n.properties.some(p=>key(p.key)==='femaleHere')&&n.properties.some(p=>key(p.key)==='vivillonHere'))formExports.push(n.properties);});assert.equal(formExports.length,1);formModule.props=formExports[0];const tables=[...formModule.defs].filter(([,d])=>d.node.type==='ArrayExpression'&&source.slice(d.node.start,d.node.end).includes('id:42201')&&source.slice(d.node.start,d.node.end).includes('.KALOS?.forms'));
 assert.equal(tables.length,1,'原生形态表不唯一');const formAlias=[...free(tables[0][1].node)].filter(n=>source.slice(tables[0][1].node.start,tables[0][1].node.end).includes(n+'.KALOS'));assert.equal(formAlias.length,1);
 const kalos=propsData(a.get('KALOS'),['forms','megas']),forms=makeClosure(source,formModule,{forms:tables[0][0]},{[formAlias[0]]:{KALOS:kalos,POKEDEX:Object.values(dex)}}).api.forms;
 for(const form of forms){if(form.evo)evolutions[form.id]=form.evo;const base=dex[form.base];if(base)dex[form.id]={...base,...form,id:form.id,types:form.types||base.types};}
 const prevo={};for(const [from,evos] of Object.entries(evolutions))for(const evo of evos)if(!(evo.to in prevo))prevo[evo.to]={...evo,from:+from};
 let checks=0,matched=0,errors=0,mismatch=0,weatherMatch=0,weatherMismatch=0,stageMatch=0,stageMismatch=0,stageSkipped=0,nodeLevelMatch=0,nodeLevelMismatch=0,buffStageMatch=0,buffStageMismatch=0,buffStageSkipped=0,buffCases=0,failures=[],bindings=0;
 const stage=stageRoots(source,mod),game=modules.get('Game'),saveName=game.props.find(p=>key(p.key)==='S').value.body.body[0].argument.name;

 for(const [hour,berry] of [[7,false],[12,false],[20,false],[12,true]]){
  const now=new Date(2026,11,18,hour).getTime(),caughtDex=berry?Object.fromEntries([1,10,16,25,41,60,187,315,580,585,666].map(id=>[id,{regs:Object.fromEntries(story.REGIONS.filter(r=>r.key).map(r=>[r.key,true]))}])):{};
  const snapshot=freeze(save({dex:caughtDex,buffs:berry?{dex:{key:'enigma-berry',until:now+3600000}}:{}})),native=oracle(pc,snapshot,now).a;
  // 旧辅助适配仅提供未抽取的动态 Game/FORM/SCENES/MEGA 方法；数据与遭遇池均来自本次原生整包。
  Object.assign(native,{CONFIG:{...native.CONFIG,...config},ENCOUNTERS:encounters,HABITATS:habitats,EVOLUTIONS:evolutions});
  Object.assign(native.STORY,story,nativeStoryMethods(source,a.get('STORY'),native));Object.assign(native.Game.DEX,dex);Object.assign(native.Game.PREVO,prevo);const formMap=new Map(forms.map(f=>[f.id,f]));native.FORMS.baseOf=id=>formMap.get(id)?.base??(id>20100&&id<=20127?201:id);
  native.DAYTIME=liveReadModule(source,a.get('DAYTIME'),native);native.WEATHER=liveReadModule(source,a.get('WEATHER'),native);
  const aliases=[...new Set([...mod.defs.values()].filter(d=>d.node.type==='MemberExpression'&&d.node.property.name==='CONFIG').map(d=>d.node.object.name))];assert.equal(aliases.length,1);
  const raw=[...mod.defs].filter(([,d])=>d.kind==='fn'&&source.slice(d.node.start,d.node.end).includes('.ENCOUNTERS[')&&source.slice(d.node.start,d.node.end).includes('.RARE_WILD['));assert.equal(raw.length,1);
  const extracted=makeClosure(source,mod,{pool:pick[0][0],raw:raw[0][0],...stage.roots},{[aliases[0]]:native,[stage.rand]:()=>{throw Error('未授权的随机选择');}});bindings=extracted.bindings;
  const rng=makeClosure(source,game,{roll:exported(game,'fixedRoll')},{[saveName]:snapshot}).api.roll;
  const buffName=exported(game,'buff'),buff=game.defs.get(buffName).node,clock=buff.params[1]?.right?.callee?.name;
  const configAlias=[...free(buff)].filter(n=>source.slice(buff.start,buff.end).includes(n+'.BUFF_BERRIES'));assert.equal(configAlias.length,1);assert.ok(clock);
  const buffApi=makeClosure(source,game,{buff:buffName,mult:exported(game,'buffMult')},{[saveName]:snapshot,[clock]:()=>now,[configAlias[0]]:config}).api;
  const caughtName=exported(game,'caughtHere'),regionGetter=[...free(game.defs.get(caughtName).node)].filter(x=>x!==saveName);assert.equal(regionGetter.length,1);let regionKey=snapshot.adv.chapter;
  const caught=makeClosure(source,game,{caught:caughtName},{[saveName]:snapshot,[regionGetter[0]]:()=>regionKey}).api.caught;
  Object.assign(native.Game,{buff:buffApi.buff,buffMult:buffApi.mult,caughtHere:caught});
  const formSave={trainer:{...snapshot.trainer},vivz:null};const nativeForms=makeClosure(source,formModule,{female:exported(formModule,'femaleHere'),vivillon:exported(formModule,'vivillonHere')},{[tables[0][0]]:forms,[formAlias[0]]:{Game:{S:formSave,time:()=>now,fixedRoll:rng}}}).api;
  const engine=pc.PCG_ENCOUNTERS.create(snapshot,now);
  for(let ch=0;ch<story.CHAPTERS.length;ch++)for(const node of story.CHAPTERS[ch].steps||[])if(node.kind==='route'&&node.wild>0){
   const normalized=pc.PC_ENCOUNTER_DATA.chapters[ch]?.routes.find(r=>r.name===node.name&&r.bg===node.bg&&r.wild===node.wild&&JSON.stringify(r.areas||[])===JSON.stringify(node.areas||[]));
   const chapterRoutes=story.CHAPTERS[ch].steps.filter(r=>r.kind==='route');const nativeLv=node.lv||native.STORY.routeBand(ch,chapterRoutes.indexOf(node),chapterRoutes.length);if(!berry){if(JSON.stringify(nativeLv)===JSON.stringify(normalized?.lv))nodeLevelMatch++;else{nodeLevelMismatch++;if(failures.length<12)failures.push({hour,ch,place:node.name,nativeLv,pluginLv:normalized?.lv});}}
   const n={...node,ch,lv:nativeLv};regionKey=story.CHAPTERS[ch].reg||'kanto';if(berry)buffCases++;else checks++;
   try{const weather=engine.weather(n,ch),nativeWeather=native.WEATHER.current(n);if(weather===nativeWeather){if(!berry)weatherMatch++;}else{weatherMismatch++;if(failures.length<12)failures.push({hour,ch,place:n.name,weather,nativeWeather});}
    const rows=extracted.api.pool(n,ch),actual=engine.pool(n,ch);
    const clean=rows=>JSON.stringify(rows.filter(r=>r.w>0).map(({id,min,max,w})=>[id,min,max,w]));
    if(clean(rows)===clean(actual)){if(!berry)matched++;}else{mismatch++;if(failures.length<12)failures.push({hour,ch,place:n.name,expected:rows.map(r=>r.id),actual:actual.map(r=>r.id),nativeRaw:extracted.api.raw(n.areas,ch,n.lv).map(r=>r.id),lv:n.lv||null,areaRows:n.areas?.map(k=>[k,native.ENCOUNTERS[k]?.length]),duck:n.name==='Pont Yoneuve'?{row:native.ENCOUNTERS[n.areas[0]],weight:native.DAYTIME.weight(580,20,undefined,n.areas[0]),legend:native.Game.isLegend(580),baby:native.Game.DEX[580]?.baby}:undefined});}
    for(const k of [200,123456]){
     const predicted=engine.predict(n,ch,k),region=story.REGIONS.find(r=>r.key===(story.CHAPTERS[ch].reg||'kanto')),myth=region?.mythical;
     let sub=0;const roll=()=>rng('wildsp',k,sub++);
     if(myth&&roll()<story.MEW_CHANCE){if(predicted?.mythical&&predicted.id===myth.id){if(berry)buffStageMatch++;else stageMatch++;}else {if(berry)buffStageMismatch++;else stageMismatch++;}continue;}
     const rawPool=extracted.api.route(n,ch);if(!rawPool.length){if(berry)buffStageSkipped++;else stageSkipped++;continue;}
     const selected=extracted.api.pick(extracted.api.weighted(rawPool,ch),roll),odds=extracted.api.odds(extracted.api.chain(selected.id,selected.level,ch));
     const expected=odds.filter(o=>o.p>0).map(o=>({...o,id:nativeForms.female(nativeForms.vivillon(o.id,k),k)})),got=predicted?.candidates||[];
     const same=predicted?.level===selected.level&&expected.length===got.length&&expected.every((o,i)=>o.id===got[i].id&&Math.abs(o.p-got[i].probability)<1e-12);
     if(same){if(berry)buffStageMatch++;else stageMatch++;}else{if(berry)buffStageMismatch++;else stageMismatch++;if(failures.length<12)failures.push({hour,ch,place:n.name,k,expected:expected.map(o=>o.id),actual:got.map(o=>o.id),expectedLevel:selected.level,actualLevel:predicted?.level});}
    }
   }catch(e){errors++;if(failures.length<12)failures.push({hour,ch,place:n.name,error:e.message});}
  }
 }
 return {bindings,nativeFormRows:forms.length,poolCases:checks,matched,mismatch,errors,nodeLevelMatch,nodeLevelMismatch,weatherMatch,weatherMismatch,stageMatch,stageMismatch,stageSkipped,buffCases,buffStageMatch,buffStageMismatch,buffStageSkipped,mismatchesSample:failures,limitations:['原生数据、时段、天气及原生遭遇池；原生形态表与 femaleHere/vivillonHere，原生图鉴果 buff/caughtHere；Game/SCENES/MEGA/生成节点仍部分采用合成测试适配器','不计完整路闪路径']};
}
function paddingCheck(source,mod){
 const proof=Padding.extract(source);assert.ok(proof,'原生 setChapter/restart 功能合同未核实');
 const set=exported(mod,'setChapter'),ensure=exported(mod,'ensure'),build=exported(mod,'buildChapter');
 const aliases=[...new Set([...mod.defs.values()].filter(d=>d.node.type==='MemberExpression'&&d.node.property.name==='Game').map(d=>d.node.object.name))];assert.equal(aliases.length,1);
 let checked=0;for(const [kind,wk,to,expectedK,accepted] of [['wild',100,1,100,true],['wild',99,1,101,true],['trainer',100,1,101,true],['gym',100,1,101,true],[null,null,1,101,true],['wild',100,-1,101,false],['wild',100,3,101,false]]){
  const state={wildN:101,adv:{chapter:0,unlocked:2,node:2,battle:kind?{kind,wk}:null,event:{id:'fixture'}}},trace=[];
  const inputs={[aliases[0]]:{Game:{S:state,healTeam:()=>trace.push('heal'),save:()=>trace.push('save')},STORY:{CHAPTERS:[{},{},{}]}},
   [ensure]:()=>state.adv,[build]:ch=>{trace.push('build');state.adv.chapter=ch;state.adv.node=0;}};
  const before=JSON.stringify(state),actual=makeClosure(source,mod,{set},inputs).api.set(to);
  assert.equal(actual,accepted);assert.equal(state.wildN,expectedK);
  if(accepted){assert.deepEqual(trace,['build','heal','save']);assert.equal(state.adv.battle,null);assert.equal(state.adv.event,null);assert.equal(state.adv.chapter,to);}
  else{assert.deepEqual(trace,[]);assert.equal(JSON.stringify(state),before);}checked++;
 }
 return {staticContract:true,actualSetAndResetCases:checked,limitations:['真实原生 setChapter 与 reset 函数；ensure/build/heal/save 仅合成副作用记录','不证明真实地图生成、界面回调或跨标签写授权；不计完整垫步路径']};
}
function run(file){const bytes=fs.readFileSync(file),sum=crypto.createHash('sha256').update(bytes).digest('hex');assert.ok(PINS.has(sum),'仅允许本次审查的原始历史构建；不可据此授权生产写入');const source=bytes.toString('utf8'),parsed=extract(source),pc=load(),output={build:sum.slice(0,10),sha256:sum};
 for(const [label,work] of [['rng',()=>rngCheck(source,parsed.modules.get('Game'),pc)],['pool',()=>poolCheck(source,parsed,pc)],['padding',()=>paddingCheck(source,parsed.modules.get('Adventure'))]])try{output[label]=work();}catch(e){output[label]={unverified:e.message};}
 console.log(JSON.stringify(output));return output;
}
if(require.main===module){assert.ok(process.argv[2]);for(const file of process.argv.slice(2)){const r=run(file);if(r.rng.unverified||r.pool.unverified||r.padding.unverified||r.pool.errors||r.pool.mismatch||r.pool.weatherMismatch||r.pool.nodeLevelMismatch||r.pool.stageMismatch||r.pool.buffStageMismatch)process.exitCode=1;}}
// 仅供离线审查复用。
module.exports = {PINS, extract, makeClosure, exported, propsData};
