// 原生执行兼容兜底：完整 game bundle 的保守 alpha 等价证明。
// 仅处理已加载的同源字节，不执行脚本。字面量、属性、自由全局及语法均保持一致；
// 同一全局标识符映射双向唯一，任一完整调用路径或私有依赖变化均不能通过。
(function(root){
'use strict';
const LIMIT=12000000,TOKEN_LIMIT=2200000;
const keywords=new Set(('break case catch class const continue debugger default delete do else export extends finally for function if import in instanceof let new return super switch this throw try typeof var void while with yield await async true false null of from as get set static enum implements interface package private protected public arguments eval undefined Infinity NaN').split(' '));
const idStart=/[$_\p{ID_Start}]/u,idPart=/[$_\u200c\u200d\p{ID_Continue}]/u,space=/\s/;
const number=/^(?:0[xX][\da-fA-F](?:[\da-fA-F_]*[\da-fA-F])?n?|0[bB][01](?:[01_]*[01])?n?|0[oO][0-7](?:[0-7_]*[0-7])?n?|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?n?)/;
const ops=['...','>>>=','!==','===','**=','&&=','||=','??=','>>>','<<=','>>=','=>','==','!=','<=','>=','++','--','+=','-=','*=','/=','%=','&=','|=','^=','<<','>>','&&','||','??','?.','**'];
const punctuation='{}[]().,;:?~!+-*/%&|^<>=@',opsByFirst=Object.fromEntries([...new Set(ops.map(k=>k[0]))].map(c=>[c,ops.filter(k=>k[0]===c)]));
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
function decode(data){
 let value=0,shift=0,previous=0;const out=new Set();
 for(const c of atob(data||'')){const n=c.charCodeAt(0);value|=(n&127)<<shift;if(n&128){shift+=7;if(shift>21)throw Error('合同索引异常');}else{previous+=value;out.add(previous);value=shift=0;}}
 if(shift)throw Error('合同索引不完整');return out;
}
// 正则区分表来自离线解析已审查 bundle；候选在相同 token 索引必须为完整正则文本。
// 模板字符串的原始文本保持精确，仅对 ${...} 内普通 JS 绑定进行词法扫描。
function* tokens(source,{regexIndices=new Set(),regexStarts=null}={}){
 let i=0,index=0,previous=null;const stack=[];
 const push=(start,end,kind)=>({start,end,raw:source.slice(start,end),kind,index:kind==='gap'?-1:index++});
 const quoted=(start,q)=>{let j=start+1;for(;j<source.length;j++){const c=source[j];if(c==='\\'){j++;continue;}if(c===q)return j+1;if(c==='\n'||c==='\r')throw Error('字符串换行');}throw Error('字符串未结束');};
 const regexEnd=start=>{if(source[start]!=='/'||source[start+1]==='/'||source[start+1]==='*')throw Error('正则位置变化');let j=start+1,inClass=false;
  for(;j<source.length;j++){const c=source[j];if(c==='\\'){j++;continue;}if(c==='\n'||c==='\r')throw Error('正则换行');if(c==='[')inClass=true;else if(c===']')inClass=false;else if(c==='/'&&!inClass){j++;while(idPart.test(source[j]||''))j++;return j;}}throw Error('正则未结束');};
 while(i<source.length){
  if(index>TOKEN_LIMIT)throw Error('规则数据过长');
  const mode=stack.at(-1),start=i,c=source[i];let end,kind;
  if(mode?.template){
   if(c==='`'){end=i+1;kind='punct';stack.pop();}
   else if(c==='$'&&source[i+1]==='{'){end=i+2;kind='punct';stack.push({template:false,depth:0});}
   else{let j=i;for(;j<source.length;j++){if(source[j]==='\\'){j++;continue;}if(source[j]==='`'||source[j]==='$'&&source[j+1]==='{')break;}if(j===i||j>=source.length)throw Error('模板未结束');end=j;kind='template';}
  }else if(space.test(c)){let j=i+1;while(j<source.length&&space.test(source[j]))j++;end=j;kind='gap';}
  else if(c==='/'&&source[i+1]==='/'){let j=i+2;while(j<source.length&&!['\n','\r'].includes(source[j]))j++;end=j;kind='gap';}
  else if(c==='/'&&source[i+1]==='*'){const j=source.indexOf('*/',i+2);if(j<0)throw Error('注释未结束');end=j+2;kind='gap';}
  else if(regexStarts?.has(i)||regexIndices.has(index)){end=regexEnd(i);kind='regex';}
  else if(c==='"'||c==="'"){end=quoted(i,c);kind='string';}
  else if(c==='`'){end=i+1;kind='punct';stack.push({template:true});}
  else if(c==='{'&&mode){mode.depth++;end=i+1;kind='punct';}
  else if(c==='}'&&mode){if(mode.depth===0)stack.pop();else mode.depth--;end=i+1;kind='punct';}
  else if(idStart.test(c)){let j=i+1;while(j<source.length&&idPart.test(source[j]))j++;end=j;kind='identifier';}
  else if(/[0-9]/.test(c)||c==='.'&&/[0-9]/.test(source[i+1]||'')){const m=number.exec(source.slice(i,i+160));if(!m)throw Error('数字变化');end=i+m[0].length;kind='number';}
  else if(c==='#'&&idStart.test(source[i+1]||'')){let j=i+2;while(j<source.length&&idPart.test(source[j]))j++;end=j;kind='private';}
  else{const op=opsByFirst[c]?.find(k=>source.startsWith(k,i));if(op){end=i+op.length;kind='punct';}else if(punctuation.includes(c)){end=i+1;kind='punct';}else throw Error('未知源码字符 '+i+' '+c.charCodeAt(0));}
  const t=push(start,end,kind);t.previous=previous;if(kind!=='gap')previous=t.raw;i=end;yield t;
 }
 if(stack.length)throw Error('模板状态未结束');
}
function fixedToken(t,meta){
 if(t.kind!=='identifier')return 'literal';
 if(keywords.has(t.raw)||meta.free.has(t.raw))return 'fixed';
 if(meta.dual.has(t.index))return 'dual';
 if(meta.fixed.has(t.index)||t.previous==='.'||t.previous==='?.')return 'fixed';
 return 'binding';
}
const fixed=(tag,value)=>tag+value.length+':'+value;
async function normalize(source,meta,{yielding=true}={}){
 const binding=new Map(),chunks=[];let buf='',count=0,seenRegex=0,seenFixed=0,seenDual=0;
 for(const t of tokens(source,meta)){
  if(t.kind==='gap'){buf+=fixed('W',t.raw);continue;}
  count++;
  if(t.kind==='regex')seenRegex++;
  if(meta.fixed.has(t.index)){if(t.kind!=='identifier')throw Error('属性索引变化');seenFixed++;}
  if(meta.dual.has(t.index)){if(t.kind!=='identifier')throw Error('简写属性索引变化');seenDual++;}
  const mode=fixedToken(t,meta);
  if(mode==='binding'||mode==='dual'){
   let key=binding.get(t.raw);if(key===undefined){key=binding.size;binding.set(t.raw,key);}
   buf+=(mode==='dual'?fixed('D',t.raw):'I')+key.toString(36)+';';
  }else buf+=fixed(mode==='fixed'?'F':t.kind==='regex'?'R':t.kind==='template'?'T':t.kind==='string'?'S':t.kind==='number'?'N':'P',t.raw);
  if(buf.length>=131072){chunks.push(buf);buf='';if(yielding)await new Promise(resolve=>root.setTimeout(resolve,0));}
 }
 if(count!==meta.count||seenRegex!==meta.regexIndices.size||seenFixed!==meta.fixed.size||seenDual!==meta.dual.size)return null;
 chunks.push(buf);return chunks.join('');
}
// 数据先于本脚本注入，冻结闭包内副本，页面不能改写合同数组。
const reviewed=Object.freeze((Array.isArray(root.PCG_NATIVE_EXECUTION_DATA)?root.PCG_NATIVE_EXECUTION_DATA:[]).map(p=>Object.freeze({...p,free:Object.freeze([...p.free])})));
const cache=new Map();
async function inspect(source,sha,{profiles=reviewed,yielding=true}={}){
 try{
  if(typeof source!=='string'||!source.length||source.length>LIMIT||!Array.isArray(profiles)||!root.crypto?.subtle||!/^[a-f0-9]{64}$/.test(sha||''))return null;
  // 调用者已经校验原始字节的内容寻址；此处再次核对，避免任何外部缓存 key 伪造。
  const encoding=new TextEncoder();if(hex(await root.crypto.subtle.digest('SHA-256',encoding.encode(source)))!==sha)return null;
  if(cache.has(sha)&&profiles===reviewed)return cache.get(sha);
  const run=async()=>{
   for(const p of profiles){
    try{
     if(!/^[a-f0-9]{10}$/.test(p.build)||!Number.isInteger(p.count)||p.count<1||p.count>TOKEN_LIMIT||!Array.isArray(p.free)||!/^[a-f0-9]{64}$/.test(p.digest))continue;
     const meta={count:p.count,free:new Set(p.free),regexIndices:decode(p.regex),fixed:decode(p.fixed),dual:decode(p.dual)};
     const canonical=await normalize(source,meta,{yielding});
     if(canonical!==null&&hex(await root.crypto.subtle.digest('SHA-256',encoding.encode(canonical)))===p.digest)return p.build;
    }catch{/* 任何不明语法/绑定不视为等价。 */}
   }
   return null;
  };
  if(profiles!==reviewed)return await run();
  if(cache.size>4)cache.clear();const pending=run();cache.set(sha,pending);return await pending;
 }catch{return null;}
}
// 进化提示只读的模块级闭包合同。Game/FORMS IIFE 在源中唯一定位，外层命名空间及
// 定时器别名作为显式绑定。词法槽允许作用域内更名，但不允许变量捕获、绑定分裂、
// 属性/自由全局/字面量变化或任何额外语句。组件词法证明本身不授权；各能力另行核对当前运行接口、范围与回执。
// 官方启动的规则冻结步骤。只辨认源码，不调用冻结函数；实际运行若尚未
// 冻结数据，则不开放未知读取（不把测试副本省略启动当成真机证据）。
function evolutionFreezeAnchor(source,owner){
 try{
  const list='=["CONFIG","TYPES","TYPE_CHART","POKEDEX","EVOLUTIONS","MOVES","ENCOUNTERS","HABITATS","BASE_EXP","LEAGUE_TEAMS","SPECIALS","UNOWN","RAID_SWAPS","ITEM_NAMES"]';
  const at=source.indexOf(list),start=source.lastIndexOf('const ',at),tail=owner+'.__seal?.()}',end=source.indexOf(tail,at);
  if(at<0||source.indexOf(list,at+1)>=0||start<0||at-start>40||end<=at||end-at>1200)return null;
  const text=source.slice(start,end+tail.length);
  const template='const @list'+list+';function @lock(){if(/^(localhost|127\\.0\\.0\\.1)$/.test(location.hostname))return;const @deep=@value=>{if(@value&&typeof @value=="object"&&!Object.isFrozen(@value)){Object.freeze(@value);for(const @child of Object.values(@value))@deep(@child)}};for(const @value of @list)@deep(@owner[@value]);@deep(@game.DEX),Object.freeze(Math),Object.defineProperty(globalThis,"Math",{value:Math,writable:!1,configurable:!1}),@owner.__seal?.()}';
  const m=shape(text,template,{owner});return m?{owner,lock:m.lock}:null;
 }catch{return null;}
}
function evolutionFragments(source){
 try{
  if(typeof source!=='string'||source.length>LIMIT)return null;
  const only=re=>{const m=[...source.matchAll(re)];return m.length===1?m[0]:null;};
  const forms=only(/([A-Za-z_$][\w$]*)\.FORMS=function\(\)\{/g),game=only(/function\(\)\{const ([\w$]+)=([\w$]+)\.CONFIG,([\w$]+)=\{\};for\(const ([\w$]+) of \2\.POKEDEX\)\3\[\4\.id\]=\4;for\(/g),
    gameExport=only(/([\w$]+)\.Game=\{get S\(\)\{return ([\w$]+)\},get savedAt/g),
    timer=only(/\b(?:var|let|const) [\w$]+=\{setTimeout:([\w$]+),setInterval:[\w$]+,requestAnimationFrame:[\w$]+,performance:[\w$]+\},([\w$]+)=new Proxy\(Object\.create\(null\),\{get:/g);
  if(!forms||!game||!gameExport||!timer||forms[1]!==gameExport[1]||forms[1]!==timer[2]||forms[1]===timer[1])return null;
  const ownerRx=escape(forms[1]),nsRx=escape(game[2]);
  const proxy=only(new RegExp(ownerRx+'=new Proxy\\(Object\\.create\\(null\\),\\{get:function\\([\\w$]+,([\\w$]+)\\)\\{if\\(([\\w$]+)\\(\\1\\)\\)return '+nsRx+'\\[\\1\\];','g'));
  if(!proxy||!only(new RegExp(escape(proxy[2])+'=function\\(([\\w$]+)\\)\\{return Object\\.prototype\\.hasOwnProperty\\.call\\('+nsRx+',\\1\\)\\}','g')))return null;
  const owner=forms[1];if(!evolutionFreezeAnchor(source,owner))return null;
  // Game 初始化捕获 CONFIG，而 EVOLUTIONS 每次经同一命名空间读取。拒绝后续公开表整体重绑定。
  for(const key of ['CONFIG','EVOLUTIONS','POKEDEX','FORMS','Game']){
   const assignment=only(new RegExp('([\\w$]+)\\.'+key+'=(?!=)','g'));
   if(!assignment||assignment[1]!==owner)return null;
   if(new RegExp('(?:'+ownerRx+'|'+nsRx+')\\[[\'\" ]*'+key+'[\'\" ]*\\]=(?![=])','g').test(source))return null;
  }
  const fStart=forms.index+owner.length+7,fEnd=source.indexOf('.CONFIG={',fStart),
    fSlice=source.slice(fStart,fEnd),fTail=fSlice.lastIndexOf('}(),');
  if(fEnd<fStart||fSlice.length>20000||fTail<0||fSlice.slice(fTail+4)!==owner)return null;
  const tail=source.slice(gameExport.index,gameExport.index+24000).match(/,useMystery:[\w$]+\}\}\(\),/);
  if(!tail||gameExport.index<=game.index||gameExport.index-game.index>150000)return null;
  const gEnd=gameExport.index+tail.index+tail[0].length-1;
  const result={forms:{aliases:[owner],text:'('+owner+','+fSlice.slice(0,fTail+3)+')'},game:{aliases:[owner,timer[1]],text:'('+owner+','+timer[1]+','+source.slice(game.index,gEnd)+')'}};
  // 性格独立模块：由同一实际原生命名空间构造并导出，绑定 CONFIG.TASTES。
  // 只提取原生算法闭包，不引入塔商城或整块云代码。
  const tasteStart=only(new RegExp('\\(\\(\\)=>\\{const [\\w$]+='+nsRx+'\\.CONFIG\\.TASTES,','g')),
    tasteExport=only(new RegExp(ownerRx+'\\.TASTES=\\{ORDER:','g'));
  const tasteAssignment=only(/([\w$]+)\.TASTES=(?!=)/g);
  if(tasteStart&&tasteExport&&tasteAssignment?.[1]===owner&&tasteAssignment.index===tasteExport.index&&
    !new RegExp('(?:'+ownerRx+'|'+nsRx+')\\[[\'" ]*TASTES[\'" ]*\\]=(?![=])','g').test(source)&&tasteExport.index>tasteStart.index){
   const stop=source.indexOf('}})(),'+owner+'.SaveWire=function(){',tasteExport.index);
   if(stop>tasteExport.index&&stop-tasteStart.index<10000){
    const text=source.slice(tasteStart.index,stop+5);
    result.tastes={aliases:[owner,game[2]],text:'('+owner+','+game[2]+','+text+')'};
   }
  }
  // 扩展能力独立提取；不匹配时不影响原有普通等级/已持有石头提示。
  const day=only(new RegExp(ownerRx+'\\.DAYTIME=function\\(\\)\\{','g')),dayEnd=day&&source.indexOf('}(),'+owner+'.WEATHER=',day.index),
   timerInterval=only(new RegExp('(?:var|let|const) [\\w$]+={setTimeout:'+escape(timer[1])+',setInterval:([\\w$]+),requestAnimationFrame:','g'));
  if(day&&dayEnd>day.index&&dayEnd-day.index<10000&&timerInterval){
   const aliases=[owner,game[2],timerInterval[1]],body=source.slice(day.index+owner.length+9,dayEnd+3);
   result.day={aliases,text:'('+aliases.join(',')+','+body+')'};
  }
  const story=only(new RegExp(ownerRx+'\\.STORY=\\{','g'));
  if(story){
   const cache=[...source.slice(Math.max(0,story.index-400),story.index).matchAll(/let ([\w$]+)=null;const ([\w$]+)=([\w$]+)=>[^;]+;$/g)];
   const start=source.indexOf(',regionOf(',story.index),end=source.indexOf(',gymTeam(',start);
   if(cache.length===1&&start>story.index&&start-story.index<30000&&end>start&&end-start<10000&&source.indexOf(',regionOf(',start+1)===-1){
    const aliases=[game[2]];result.story={aliases,text:'('+aliases.join(',')+',function(){'+cache[0][0]+'return{'+source.slice(start+1,end)+'}}())'};
   }
  }
  return result;
 }catch{return null;}
}
function readInts(encoded,delta=false){
 let value=0,shift=0,previous=0;const result=[];
 for(const ch of atob(encoded||'')){
  const b=ch.charCodeAt(0);value|=(b&127)<<shift;
  if(b&128){shift+=7;if(shift>28)throw Error('词法槽编码异常');}
  else{if(delta){value+=previous;previous=value;}if(value<0)throw Error('词法槽越界');result.push(value);value=shift=0;}
  if(result.length>3000000)throw Error('词法槽过多');
 }
 if(shift)throw Error('词法槽编码不完整');return result;
}
async function evolutionLexical(source,profile,{yielding=true}={}){
 const positions=readInts(profile.positions,true),bindings=readInts(profile.bindings),dual=new Set(readInts(profile.dual,true)),regexIndices=new Set(readInts(profile.regex,true));
 if(positions.length!==bindings.length||profile.slots<1||profile.slots>5000||profile.count>100000)return null;
 const names=Array(profile.slots),chunks=[];let next=0,count=0;
 for(const t of tokens(source,{regexIndices})){
  if(t.kind==='gap'){chunks.push('W'+t.raw.length+':'+t.raw);continue;}
  count++;if(yielding&&count%8192===0)await new Promise(resolve=>root.setTimeout(resolve,0));
  if(t.index===positions[next]){
   const id=bindings[next++];
   if(id>=names.length||t.kind!=='identifier'||keywords.has(t.raw)&&t.raw!=='as'||names[id]!==undefined&&names[id]!==t.raw)return null;
   names[id]=t.raw;chunks.push(dual.has(t.index)?'D'+t.raw.length+':'+t.raw+id+';':'I'+id+';');
  }else chunks.push('X'+t.raw.length+':'+t.raw);
 }
 if(count!==profile.count||next!==positions.length||names.includes(undefined))return null;
 // 不能在同一作用域重名，也不能把一个引用捕获到中间作用域的另一个绑定。
 for(const encoded of profile.groups){const ids=readInts(encoded,true);if(ids.some(i=>i>=names.length)||new Set(ids.map(i=>names[i])).size!==ids.length)return null;}
 for(const v of readInts(profile.conflicts,true)){
  const a=Math.floor(v/profile.slots),b=v%profile.slots;
  if(a>=names.length||b>=names.length||names[a]===names[b])return null;
 }
 for(const [name,encoded] of profile.fixedFree)
  for(const id of readInts(encoded,true))if(id>=names.length||names[id]===name)return null;
 return chunks.join('');
}
// 数据表不假定永远同值：从本次真实源码解析有限字面量，核对与运行数据一致。
// 对其他规则项不执行、不求值；公开表原位改值不得伪装成已核验当前规则。
function evolutionRuleData(source){
 try{
  const start=source.indexOf('.EVOLUTIONS={'),owner=source.slice(0,start).match(/([\w$]+)$/)?.[1],
   end=source.indexOf('},'+owner+'.MOVES={',start);
  if(start<0||!owner||end<=start||end-start>100000)return null;
  const table=source.slice(start+12,end+1),ts=[...tokens(table)].filter(t=>t.kind!=='gap'),rules={},seen=new Set();
  if(ts[0]?.raw!=='{'||ts.at(-1)?.raw!=='}')return null;
  let depth=0,at=1;
  for(let i=0;i<ts.length;i++){
   const t=ts[i];if(t.kind!=='punct')continue;
   if(t.raw==='{'||t.raw==='[')depth++;
   if((t.raw===','||t.raw==='}')&&depth===1&&i>at){
    const row=table.slice(ts[at].start,ts[i-1].end),id=row.match(/^(\d+):/)?.[1];
    if(!id||seen.has(id)||!Number.isSafeInteger(+id)||+id<1)return null;seen.add(id);
    const m=row.match(/^\d+:\[\{to:(\d+),(?:level:(\d+)|item:"([\w-]{1,64})")\}\]$/);
    if(m){if(!Number.isSafeInteger(+m[1])||+m[1]<1)return null;rules[id]=m[2]?{to:+m[1],level:+m[2]}:{to:+m[1],item:m[3]};}
    at=i+1;
   }
   if(t.raw==='}'||t.raw===']')depth--;
   if(depth<0)return null;
  }
  if(depth!==0||seen.size<1)return null;
  const cfg=source.indexOf('.CONFIG={'),game=source.indexOf('.Game={get S(){return');
  if(cfg<0||game<=cfg)return null;
  const body=source.slice(cfg,game);
  function map(name,value){
   const m=[...body.matchAll(new RegExp('(?:^|,)'+name+':\\{([^{}]*)\\},','g'))];
   if(m.length!==1||m[0][1].length>8000)return null;
   const out={};if(m[0][1])for(const row of m[0][1].split(',')){
    const v=row.match(value);if(!v||Object.hasOwn(out,v[1])||!Number.isSafeInteger(+v[1])||+v[1]<1)return null;
    out[v[1]]=name==='TIME_EVOLUTIONS'?v[2]:true;
   }
   return out;
  }
  const time=map('TIME_EVOLUTIONS',/^(\d+):"(day|night)"$/),flip=map('FLIP_EVOLUTIONS',/^(\d+):!0$/);
  return time&&flip?{rules,time,flip}:null;
 }catch{return null;}
}
function sameRuleMap(actual,expected){
 try{
  if(!actual||!expected||typeof actual!=='object'||Array.isArray(actual))return false;
  const keys=Object.keys(expected);if(Object.keys(actual).length!==keys.length)return false;
  return keys.every(k=>{const d=Object.getOwnPropertyDescriptor(actual,k);return !!d&&'value' in d&&d.value===expected[k];});
 }catch{return false;}
}
const evolutionData=(()=>{try{return JSON.parse(JSON.stringify(root.PCG_NATIVE_EVOLUTION_DATA||{}));}catch{return {};}})();
// 仅在完整词法模块已核实后提取真实导出的函数文本。按括号层级定位，不在整个
// bundle 里碰撞同名局部函数；开始/结束及声明/导出位置均由已匹配合同限定。
function evolutionExports(fragment,profile,anchor,keys){
 const ts=[...tokens(fragment,{regexIndices:new Set(readInts(profile.regex,true))})].filter(t=>t.kind!=='gap'),levels=[];
 let curly=0,paren=0,bracket=0;
 for(const t of ts){
  levels.push([curly,paren,bracket]);
  if(t.kind!=='punct')continue;
  if(t.raw==='{'||t.raw==='${')curly++;else if(t.raw==='}')curly--;
  else if(t.raw==='(')paren++;else if(t.raw===')')paren--;else if(t.raw==='[')bracket++;else if(t.raw===']')bracket--;
 }
 const at=fragment.indexOf(anchor);if(at<0||fragment.indexOf(anchor,at+1)>=0)return null;
 const open=ts.findIndex(t=>t.start===at+anchor.lastIndexOf('{'));if(open<0)return null;
 const body=ts.findIndex((t,i)=>anchor==='.TASTES={'?
  t.raw==='('&&ts[i+1]?.raw===')'&&ts[i+2]?.raw==='=>'&&ts[i+3]?.raw==='{':
  t.raw==='function'&&ts[i+1]?.raw==='('&&ts[i+2]?.raw===')'&&ts[i+3]?.raw==='{')+3;
 if(body<3||ts[body]?.raw!=='{')return null;
 const top=[levels[body][0]+1,levels[body][1],levels[body][2]],same=(i,v)=>levels[i]?.every((x,j)=>x===v[j]);
 const fields={},wanted=new Set(keys),inner=[levels[open][0]+1,levels[open][1],levels[open][2]];
 let begin=open+1,end=open+1;
 function declared(name){
  const matches=[];
  for(let i=body+1;i<open;i++){
   if(!same(i,top))continue;
   if(ts[i].raw==='function'&&ts[i+1]?.raw===name&&ts[i+2]?.raw==='('){
    const block=ts.findIndex((t,j)=>j>i+2&&t.raw==='{'&&same(j,top));if(block<0)return null;
    const finish=ts.findIndex((t,j)=>j>block&&t.raw==='}'&&same(j,[top[0]+1,top[1],top[2]]));if(finish<0)return null;
    matches.push(fragment.slice(ts[i].start,ts[finish].end));
   }else if(ts[i].raw===name&&ts[i+1]?.raw==='='){
    // 仅声明位置的赋值表达式；整个 IIFE 已精确核对，不接受后续同名写入。
    const prev=ts[i-1]?.raw;if(!['const','let','var',','].includes(prev))continue;
    const stop=ts.findIndex((t,j)=>j>i+2&&same(j,top)&&[',',';'].includes(t.raw));if(stop<0)return null;
    matches.push(fragment.slice(ts[i+2].start,ts[stop-1].end));
   }
  }
  return matches.length===1?matches[0]:null;
 }
 while(end<ts.length){
  if(same(end,inner)&&[',','}'].includes(ts[end].raw)){
   const key=ts[begin].raw==='get'?ts[begin+1]?.raw:ts[begin].raw;
   if(wanted.has(key)){
    if(Object.hasOwn(fields,key))return null;
    if(ts[begin].raw==='get')fields[key]=fragment.slice(ts[begin].start,ts[end-1].end);
    else if(ts[begin+1]?.raw===':'&&end===begin+3&&ts[begin+2].kind==='identifier')fields[key]=declared(ts[begin+2].raw);
    else if(ts[begin+1]?.raw===':')fields[key]=fragment.slice(ts[begin+2].start,ts[end-1].end);
    else if(ts[begin+1]?.raw==='(')fields[key]=fragment.slice(ts[begin].start,ts[end-1].end);
    else return null;
    if(!fields[key])return null;
   }
   if(ts[end].raw==='}')break;
   begin=end+1;
  }
  end++;
 }
 return keys.every(k=>fields[k])?fields:null;
}
const evoGameKeys=['S','inSandbox','getMon','rankOf','levelEvolution','itemEvolutions','itemCount','bagOk','evoBlocked','evoScan','reached','fixedRoll'];
const evoFormsKeys=['baseOf','femaleHere','vivillonHere'];
const evoGrowthKeys=['capFor','shinyDexIds','shinyGot'];
// 培育写只复用已经核实的原生 Game/FORMS；不继承整包、塔、交易或异步云结算权限。
const nurseryGameKeys=['S','inSandbox','savedAt','saveFailed','getMon','save','writeSave','holdSave','stampMoney','moneyHeld','coinsHeld','itemsHeld','pensionUnlocked','penOpen','storageFull','pensionTick','toPension','fromPension','hatchEgg','feedDittoBerry','usePensionBerry','itemCount','time','myrteWaiting','pensionEggGoal','pensionDitto','pensionLayers','canLay','famHead','regOf','eggRate','fixedRoll','isDup','homeHere','homeKey','rankOf','capFor','xpForNext'];
const nurseryFormsKeys=['single','eggOf','baseOf','hatchForm','femaleHere','regionOf'];
const nurseryGetters=new Set(['S','savedAt','saveFailed']);
const natureGameKeys=['S','savedAt','saveFailed','inSandbox','getMon','save','writeSave','holdSave','stampMoney','moneyHeld','coinsHeld','itemsHeld','itemCount','tastesOpen','bagOk','fixedRoll','useMystery','feedTaste','rankOf'];
const natureFormsKeys=['baseOf'];
const natureTasteKeys=['eff','finv','ups','topLv','mult','natureOf','feed','draw','valid'];


const evoStoryKeys=['regionOf','chaptersOf','leagueOf','aceOf','aceRead','capOf','capRead','gymsOf','nextGymOf','topOf','levelCap'];
async function evolutionModules(source,{yielding=true,onNursery,onNature}={}){
 try{
  if(!Array.isArray(evolutionData?.game)||!Array.isArray(evolutionData?.forms)||!root.crypto?.subtle)return null;
  const f=evolutionFragments(source);if(!f)return null;
  const encoder=new TextEncoder(),out={},nursery={},nature={};
  for(const key of ['forms','game']){
   if(!Array.isArray(evolutionData[key]))return null;
   let passed=false;
   for(const p of evolutionData[key]){
    const canonical=await evolutionLexical(f[key].text,p,{yielding});
    if(canonical&&hex(await root.crypto.subtle.digest('SHA-256',encoder.encode(canonical)))===p.digest){
     const fields=evolutionExports(f[key].text,p,key==='game'?'.Game={':'return{',key==='game'?[...evoGameKeys,...evoGrowthKeys]:evoFormsKeys);
     if(!fields)return null;
     // 仅对实际匹配的同一组件提取全部培育调用，任一缺项不影响其它能力。
     if(typeof onNursery==='function')nursery[key]=evolutionExports(f[key].text,p,key==='game'?'.Game={':'return{',key==='game'?nurseryGameKeys:nurseryFormsKeys);
     if(typeof onNature==='function')nature[key]=evolutionExports(f[key].text,p,key==='game'?'.Game={':'return{',key==='game'?natureGameKeys:natureFormsKeys);
     if(key==='game'){
      out.game=Object.fromEntries(evoGameKeys.map(k=>[k,fields[k]]));
      out.growthGame=Object.fromEntries(evoGrowthKeys.map(k=>[k,fields[k]]));
     }else out[key]=fields;
     passed=true;break;
    }
   }
   if(!passed)return null;
  }
  if(nursery.game&&nursery.forms&&typeof onNursery==='function')onNursery(nursery);
  if(nature.game&&nature.forms&&f.tastes&&Array.isArray(evolutionData.tastes)&&typeof onNature==='function'){
   for(const p of evolutionData.tastes){
    const canonical=await evolutionLexical(f.tastes.text,p,{yielding});
    if(canonical&&hex(await root.crypto.subtle.digest('SHA-256',encoder.encode(canonical)))===p.digest){
     const fields=evolutionExports(f.tastes.text,p,'.TASTES={',natureTasteKeys);
     if(fields){nature.tastes=fields;onNature(nature);}break;
    }
   }
  }

  // 仅无时段条件；matches 的首个短路分支也是实际原生规则，拒绝未核实的实现。
  const dayAt=source.indexOf('.DAYTIME=function(){'),dayEnd=source.indexOf('.WEATHER=',dayAt);
  if(dayAt<0||dayEnd<=dayAt||dayEnd-dayAt>10000)return null;
  const day=source.slice(dayAt,dayEnd),entry=[...day.matchAll(/,matches:([\w$]+),/g)];if(entry.length!==1)return null;
  const binding=entry[0][1],daytime=[...day.matchAll(/([\w$]+)=(([\w$]+)=>!\3\|\|\3==="night"==\(([\w$]+)\(\)===2\))[,;]/g)];
  if(daytime.length!==1||daytime[0][1]!==binding)return null;
  out.daytime=daytime[0][2];const data=evolutionRuleData(source);if(!data)return null;
  for(const [key,keys] of [['day',['forced','matches','index','phase']],['story',evoStoryKeys]]){
   if(!f[key]||!Array.isArray(evolutionData[key]))continue;
   for(const p of evolutionData[key]){
    const canonical=await evolutionLexical(f[key].text,p,{yielding});
    if(canonical&&hex(await root.crypto.subtle.digest('SHA-256',encoder.encode(canonical)))===p.digest){
     out[key]=evolutionExports(f[key].text,p,'return{',keys);break;
    }
   }
  }
  return {...out,...data};
 }catch{return null;}
}
const evoValidated=new WeakMap(),evoSource=fn=>typeof fn==='function'?Function.prototype.toString.call(fn):'';
const nurseryValidated=new WeakMap();
function nurseryLocalRuntime(ns,proof){
 try{
  const g=ns?.Game,forms=ns?.FORMS,c=ns?.CONFIG;
  if(!g||!forms||!proof?.game||!proof.forms||!c?.PENSION||
    ![c,c.PENSION,ns.POKEDEX,g.DEX].every(x=>x&&Object.isFrozen(x))||
    typeof g.inSandbox!=='function'||g.inSandbox()!==false||typeof ns.SaveWire?.unpack!=='function'||typeof ns.TabLock?.mine!=='function')return false;
  const descriptors=nurseryGameKeys.map(k=>nurseryGetters.has(k)?Object.getOwnPropertyDescriptor(g,k)?.get:g[k]);
  const refs=[g,forms,c,c.PENSION,ns.POKEDEX,g.DEX,forms.LIST,ns.SaveWire,ns.SaveWire.unpack,ns.TabLock,ns.TabLock.mine,ns.Cloud,ns.Cloud?.touch,...descriptors,...nurseryFormsKeys.map(k=>forms[k])];
  if(descriptors.some(x=>typeof x!=='function')||nurseryFormsKeys.some(k=>typeof forms[k]!=='function')||
     nurseryGameKeys.some(k=>nurseryGetters.has(k)&&Object.getOwnPropertyDescriptor(g,k)?.set))return false;
  const prior=nurseryValidated.get(ns);
  if(prior){
   if(prior.refs.some((v,i)=>refs[i]!==v))return false;
   if(prior.proof===proof)return true;
  }
  if(nurseryGameKeys.some((k,i)=>evoSource(descriptors[i])!==proof.game[k])||nurseryFormsKeys.some(k=>evoSource(forms[k])!==proof.forms[k])||!saveHooks(g))return false;
  nurseryValidated.set(ns,{refs,proof});return true;
 }catch{return false;}
}

const natureValidated=new WeakMap();
function natureLocalRuntime(ns,proof){
 try{
  const g=ns?.Game,forms=ns?.FORMS,tastes=ns?.TASTES,c=ns?.CONFIG;
  if(!g||!forms||!tastes||!proof?.game||!proof.forms||!proof.tastes||
    ![c,c?.TASTES,ns.POKEDEX,g.DEX].every(x=>x&&Object.isFrozen(x))||
    typeof g.inSandbox!=='function'||g.inSandbox()!==false||typeof ns.SaveWire?.unpack!=='function'||typeof ns.TabLock?.mine!=='function')return false;
  const descriptors=natureGameKeys.map(k=>nurseryGetters.has(k)?Object.getOwnPropertyDescriptor(g,k)?.get:g[k]);
  const refs=[g,forms,tastes,c,c.TASTES,g.DEX,ns.POKEDEX,tastes.ORDER,tastes.ITEM,ns.SaveWire,ns.SaveWire.unpack,ns.TabLock,ns.TabLock.mine,ns.Cloud,ns.Cloud?.touch,...descriptors,...natureFormsKeys.map(k=>forms[k]),...natureTasteKeys.map(k=>tastes[k])];
  if(descriptors.some(x=>typeof x!=='function')||natureFormsKeys.some(k=>typeof forms[k]!=='function')||natureTasteKeys.some(k=>typeof tastes[k]!=='function')||
     natureGameKeys.some(k=>nurseryGetters.has(k)&&Object.getOwnPropertyDescriptor(g,k)?.set))return false;
  const prior=natureValidated.get(ns);
  if(prior){if(prior.refs.some((v,i)=>refs[i]!==v))return false;if(prior.proof===proof)return true;}
  if(natureGameKeys.some((k,i)=>evoSource(descriptors[i])!==proof.game[k])||natureFormsKeys.some(k=>evoSource(forms[k])!==proof.forms[k])||
     natureTasteKeys.some(k=>evoSource(tastes[k])!==proof.tastes[k])||!saveHooks(g))return false;
  natureValidated.set(ns,{refs,proof});return true;
 }catch{return false;}
}
function evolutionRuntime(ns,proof){
 try{
  if(!ns||!proof||!ns.Game||!ns.FORMS||!ns.DAYTIME)return false;
  const g=ns.Game,forms=ns.FORMS,descriptor=Object.getOwnPropertyDescriptor(g,'S');
  if(!descriptor?.get||descriptor.set||![ns.CONFIG,ns.CONFIG?.TIME_EVOLUTIONS,ns.CONFIG?.FLIP_EVOLUTIONS,ns.EVOLUTIONS,ns.POKEDEX,g.DEX].every(x=>x&&Object.isFrozen(x))||!sameRuleMap(ns.CONFIG?.TIME_EVOLUTIONS,proof.time)||!sameRuleMap(ns.CONFIG?.FLIP_EVOLUTIONS,proof.flip))return false;
  const refs=[g,forms,ns.DAYTIME,ns.STORY,ns.STORY?.REGIONS,g.DEX,ns.POKEDEX,ns.EVOLUTIONS,forms.LIST,ns.CONFIG,ns.CONFIG?.TIME_EVOLUTIONS,ns.CONFIG?.FLIP_EVOLUTIONS,
   descriptor.get,...evoGameKeys.filter(k=>k!=='S').map(k=>g[k]),...evoFormsKeys.map(k=>forms[k]),ns.DAYTIME.matches];
  if(refs.some(x=>x==null))return false;
  const before=evoValidated.get(ns);
  if(before){
   if(before.refs.some((v,i)=>refs[i]!==v))return false;
   // 已核实函数对象无变化，不在每次 30 秒读取重扫源码；库存、账号、形态/地区数据仍实时核对。
   if(before.proof===proof)return true;
  }
  if(evoSource(descriptor.get)!==proof.game?.S||
   evoGameKeys.filter(k=>k!=='S').some(k=>evoSource(g[k])!==proof.game?.[k])||
   evoFormsKeys.some(k=>evoSource(forms[k])!==proof.forms?.[k])||evoSource(ns.DAYTIME.matches)!==proof.daytime)return false;
  evoValidated.set(ns,{proof,refs});return true;
 }catch{return false;}
}
function evolutionReady(ns){const p=evoValidated.get(ns);return !!p&&evolutionRuntime(ns,p.proof);}
function evolutionRule(ns,id,actual){
 const expected=evoValidated.get(ns)?.proof?.rules?.[id];if(!expected||!actual||!Object.isFrozen(actual))return false;
 const keys=Object.keys(expected);return Object.keys(actual).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(actual,k);return !!d&&'value' in d&&d.value===expected[k];});
}
// 扩展只读条件不扩大基础授权。当前原生时段由已核实的 forced 或章节强制状态决定；
// 自然时钟仍不能调用 Clock.now（会校时/落盘），也不能用本地 Date 代替。
function evolutionTime(ns,s,when){
 try{
  const p=evoValidated.get(ns)?.proof?.day,d=ns.DAYTIME,forced=Object.getOwnPropertyDescriptor(d,'forced');
  if(!p||!['day','night'].includes(when)||!forced?.get||forced.set||evoSource(forced.get)!==p.forced||
   ['matches','index','phase'].some(k=>evoSource(d[k])!==p[k]))return false;
  if(!Array.isArray(d.PHASES)||d.PHASES.length!==3||d.PHASES.some((x,i)=>x?.key!==['morning','day','night'][i]))return false;
  const data=(o,k)=>{const x=Object.getOwnPropertyDescriptor(o,k);return x&&'value' in x?x.value:undefined;};
  const f=forced.get.call(d),adv=data(s,'adv');
  if(f!=null&&!['morning','day','night'].includes(f))return false;
  if(f==null){
   const chapter=adv&&data(adv,'chapter'),unlocked=adv&&data(adv,'unlocked'),chapters=data(ns.STORY,'CHAPTERS'),ch=chapters&&data(chapters,chapter);
   if(!Number.isSafeInteger(chapter)||chapter<0||!Number.isSafeInteger(unlocked)||unlocked>chapter||!ch||data(ch,'day')!==true)return false;
  }
  // 上述两条原生 V() 短路路径不会进入 o()/Game.now/Clock.now。
  return d.matches(when)===true;
 }catch{return false;}
}
function evolutionGrowth(ns){
 try{
  const p=evoValidated.get(ns)?.proof;
  return !!(p?.growthGame&&p.story&&ns.Game&&ns.STORY&&
   evoGrowthKeys.every(k=>evoSource(ns.Game[k])===p.growthGame[k])&&
   evoStoryKeys.every(k=>evoSource(ns.STORY[k])===p.story[k]));
 }catch{return false;}
}
// 保存钩子另做运行身份和闭包绑定复核。只在已经获得完整 growth 能力时使用，
// 绝不从方法存在、预测合同或本函数单独授予消费权限。
const ident='[A-Za-z_$][\\w$]*',escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function shape(text,template,bindings={}){
 const keys=new Set(),pattern=template.split(/(@[A-Za-z][A-Za-z0-9]*)/).map(x=>{
  if(!x.startsWith('@'))return escape(x);const key=x.slice(1);
  if(Object.hasOwn(bindings,key))return escape(bindings[key]);
if(keys.has(key))return '\\k<'+key+'>';keys.add(key);return "(?<"+key+">"+ident+")";
 }).join('');
 const m=new RegExp('^'+pattern+'$').exec(text);return m?{...bindings,...m.groups}:null;
}
const functionText=fn=>typeof fn==='function'?Function.prototype.toString.call(fn):'';
const HOLD='@arg=>{@held=@arg}';
const SAVE='function @fn(@opts){@held||@stopped||@sandbox||@ns.TabLock?.mine()===!1||(@stamp(),@ns.FriendLend?.keep(),@ns.Cloud?.touch(@opts?.idle===!0),@failed=!@write(@save),@failed||(@saved=Date.now()))}';
// 这是原生保存 writer 的完整文本模板，仅供匹配，不获取或执行存储接口。
const storageName='localStorage';
const WRITE='function @fn(@data){const @store=@raw=>{try{return '+storageName+'.setItem(@cfg.SAVE_KEY,@raw),!0}catch(@err){return console.warn("Save not written",@err?.name||@err),!1}};if(!@compressed&&@store(JSON.stringify(@data)))return!0;const @packed=JSON.stringify(@ns.SaveWire?@ns.SaveWire.pack(@data):@data);if(@store(@packed))return @compressed=!0;try{Object.keys('+storageName+').filter(@raw=>@cleanup.test(@raw)).forEach(@raw=>'+storageName+'.removeItem(@raw))}catch{}return @store(@packed)&&(@compressed=!0)}';
const STAMP='()=>{@save.earnSince&&(@save.stats.moneySeen=@money()),@save.coinSince&&(@save.stats.coinSeen=@coins()),@save.itemSince&&(@save.stats.itemSeen=@items()),@save.under?.geoSince&&(@save.stats.geoSeen=[0,1,2,3,4].map(@i=>(+@save.under.geodes?.[@i]||0)+(+@save.under.opened?.[@i]||0)))}';
function saveHooks(g){
 try{
  const {holdSave:nativeHold,save:nativeSave,writeSave,stampMoney,moneyHeld,coinsHeld,itemsHeld}=g||{};
  const funcs=[nativeHold,nativeSave,writeSave,stampMoney,moneyHeld,coinsHeld,itemsHeld];
  if(funcs.some(fn=>typeof fn!=='function'||!new RegExp('^'+ident+'$').test(fn.name)))return null;
  const hold=shape(functionText(nativeHold),HOLD);if(!hold)return null;
  const save=shape(functionText(nativeSave),SAVE,{held:hold.held,fn:nativeSave.name,write:writeSave.name,stamp:stampMoney.name});
  if(!save||new Set([save.held,save.stopped,save.sandbox,save.failed,save.saved,save.save]).size!==6)return null;
  if(!shape(functionText(writeSave),WRITE,{fn:writeSave.name,ns:save.ns})||
    !shape(functionText(stampMoney),STAMP,{save:save.save,money:moneyHeld.name,coins:coinsHeld.name,items:itemsHeld.name}))return null;
  for(const [key,binding] of [['S','save'],['savedAt','saved'],['saveFailed','failed']]){
   const descriptor=Object.getOwnPropertyDescriptor(g,key);
   if(!descriptor?.get||descriptor.set||functionText(descriptor.get)!=='get '+key+'(){return '+save[binding]+'}')return null;
  }
  return {nativeHold,nativeSave};
 }catch{return null;}
}
// 本地落盘回执与云结算是两件事。只在业务实际调用后使用；不返回完整存档，不修改 Storage。
function localReceipt(ns,save,scopeOf,project){
 try{
  const game=ns?.Game,key=ns?.CONFIG?.SAVE_KEY,lock=ns?.TabLock;
  if(game?.S!==save||game.saveFailed!==false||(typeof game.inSandbox!=='function'||game.inSandbox()!==false)||
     typeof key!=='string'||!key||lock?.lost!==false||lock?.mine?.()!==true)return false;
  const scope=scopeOf(save);if(typeof scope!=='string'||!scope)return false;
  const raw=root.localStorage.getItem(key);if(typeof raw!=='string'||!raw.length||raw.length>32*1024*1024)return false;
  const packed=JSON.parse(raw),stored=packed?.fmt===2?ns.SaveWire?.unpack(packed):packed;
  if(!stored||scopeOf(stored)!==scope)return false;
  const live=project(save),disk=project(stored);
  return live!=null&&disk!=null&&JSON.stringify(live)===JSON.stringify(disk)&&game.S===save&&game.saveFailed===false&&
    game.inSandbox()===false&&scopeOf(save)===scope&&lock.lost===false&&lock.mine()===true;
 }catch{return false;}
}
const api=Object.freeze({inspect,saveHooks,localReceipt,nurseryLocalRuntime,natureLocalRuntime,evolutionModules,evolutionRuntime,evolutionReady,evolutionRule,evolutionTime,evolutionGrowth});root.PCG_NATIVE_EXECUTION_COMPAT=api;
// 生成脚本离线读取词法 token；浏览器不暴露内部生成接口。
if(typeof module==='object'&&module.exports)module.exports={...api,tokens,normalize,fixedToken,evolutionFragments,evolutionLexical,evolutionExports,evolutionFreezeAnchor};
})(globalThis);
