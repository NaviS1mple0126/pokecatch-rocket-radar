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
  const forms=only(/([A-Za-z_$][\w$]*)\.FORMS=function\(\)\{/g),game=only(/function\(\)\{const ([\w$]+)=([\w$]+)\.CONFIG,([\w$]+)=\{\};for\(const ([\w$]+) of \2\.POKEDEX\)\3\[\4\.id\]=\4(?:,\1\.BASE_STATS\?\.\[\4\.id\]&&\(\4\.stats=\{\.\.\.\4\.stats,\.\.\.\1\.BASE_STATS\[\4\.id\]\}\))?;for\(/g),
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
  const result={forms:{aliases:[owner],text:'('+owner+','+fSlice.slice(0,fTail+3)+')'},game:{start:game.index,end:gEnd,aliases:[owner,timer[1]],text:'('+owner+','+timer[1]+','+source.slice(game.index,gEnd)+')'}};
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
  const tower=only(new RegExp(ownerRx+'\\.Tower=function\\(\\)\\{','g'));
  if(tower){
   const stop=source.indexOf('}(),'+owner+'.CandyRun=function(){',tower.index);
   const begin=tower.index+owner.length+7;
   if(stop>begin&&stop-begin<30000)result.tower={aliases:[owner,game[2]],text:'('+owner+','+game[2]+','+source.slice(begin,stop+3)+')'};
  }
  // 扩展能力独立提取；不匹配时不影响原有普通等级/已持有石头提示。
  const day=only(new RegExp(ownerRx+'\\.DAYTIME=function\\(\\)\\{','g')),dayEnd=day&&source.indexOf('}(),'+owner+'.WEATHER=',day.index),
   timerInterval=only(new RegExp('(?:var|let|const) [\\w$]+={setTimeout:'+escape(timer[1])+',setInterval:([\\w$]+),requestAnimationFrame:','g'));
  if(day&&dayEnd>day.index&&dayEnd-day.index<10000&&timerInterval){
   const aliases=[owner,game[2],timerInterval[1]],body=source.slice(day.index+owner.length+9,dayEnd+3);
   result.day={aliases,text:'('+aliases.join(',')+','+body+')'};
  }
  // 自然时段独立绑定实际原生 Clock IIFE 和已确认的原生定时器/performance 捕获。
  const clock=only(new RegExp(ownerRx+'\\.Clock=function\\(\\)\\{','g')),clockEnd=clock&&source.indexOf('}(),'+owner+'.DayFile=',clock.index),
    clockCapture=only(/const ([\w$]+)=([\w$]+)\.setTimeout\.bind\(\2\),([\w$]+)=\2\.setInterval\.bind\(\2\),([\w$]+)=\2\.requestAnimationFrame\.bind\(\2\),([\w$]+)=Object\.freeze\(\{now:\2\.performance\.now\.bind\(\2\.performance\)\}\);/g);
  if(clock&&clockEnd>clock.index&&clockEnd-clock.index<10000&&clockCapture&&timerInterval&&clockCapture[1]===timer[1]&&clockCapture[3]===timerInterval[1]&&
    only(new RegExp('(?:var|let|const)\\s+'+escape(clockCapture[2])+'=globalThis[,;]|,'+escape(clockCapture[2])+'=globalThis[,;]','g'))){
   const aliases=[owner,game[2],timer[1],timerInterval[1],clockCapture[5]],body=source.slice(clock.index+owner.length+7,clockEnd+3);
   if(new Set(aliases).size===aliases.length)result.clock={aliases,text:'('+aliases.join(',')+','+body+')'};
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
   const getter=ts[begin].raw==='get'&&ts[begin+2]?.raw==='(',key=getter?ts[begin+1]?.raw:ts[begin].raw;
   if(wanted.has(key)){
    if(Object.hasOwn(fields,key))return null;
    if(getter)fields[key]=fragment.slice(ts[begin].start,ts[end-1].end);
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
const evoTimeGameKeys=['now','time','setClock'];
const evoClockKeys=['now','steady','ready','retry','sure','skew','kept'];
// 培育写只复用已经核实的原生 Game/FORMS；不继承整包、塔、交易或异步云结算权限。
const nurseryGameKeys=['S','inSandbox','savedAt','saveFailed','getMon','save','writeSave','holdSave','stampMoney','moneyHeld','coinsHeld','itemsHeld','pensionUnlocked','penOpen','storageFull','pensionTick','toPension','fromPension','hatchEgg','feedDittoBerry','usePensionBerry','itemCount','time','myrteWaiting','pensionEggGoal','pensionDitto','pensionLayers','canLay','famHead','regOf','eggRate','fixedRoll','isDup','homeHere','homeKey','rankOf','capFor','xpForNext'];
const nurseryFormsKeys=['single','eggOf','baseOf','hatchForm','femaleHere','regionOf'];
const nurseryGetters=new Set(['S','savedAt','saveFailed']);
const natureGameKeys=['S','savedAt','saveFailed','inSandbox','getMon','save','writeSave','holdSave','stampMoney','moneyHeld','coinsHeld','itemsHeld','itemCount','tastesOpen','bagOk','fixedRoll','useMystery','feedTaste','rankOf'];
const natureFormsKeys=['baseOf'];
const natureTasteKeys=['eff','finv','ups','topLv','mult','natureOf','feed','draw','valid'];
const purchaseGameKeys=['S','savedAt','saveFailed','inSandbox','getMon','save','writeSave','holdSave','stampMoney','moneyHeld','coinsHeld','itemsHeld','itemCount','withWallet','addItem','keyHeld','regionDone'];
const purchaseTowerKeys=['bpOut','top','catchUp','unlocked','weekKey','gift','eggsWaiting'];



const evoStoryKeys=['regionOf','chaptersOf','leagueOf','aceOf','aceRead','capOf','capRead','gymsOf','nextGymOf','topOf','levelCap'];
// 独立原生塔商店交易处理器：只按真实源码词法绑定 item/qty/BP/wallet 和实际按钮注册。
// 不要求无关塔 UI 舍入、动效或其它页面分支等价；实际 render 和回调必须来自当前已验原包。
function towerPurchaseUi(source,ns){
 try{
  const nx=escape(ns),exported=[...source.matchAll(new RegExp(nx+'\\.Screens\\.tower=\\{render:('+ident+'),recap:('+ident+')\\}','g'))];
  if(exported.length!==1)return null;const [entry,render,recap]=exported[0],end=exported[0].index,start=source.lastIndexOf('function(){const{$:',end);
  if(start<0||end-start>30000)return null;
  const body=source.slice(start,end),towerEnd=body.indexOf('.Tower,');
  if(towerEnd<0||towerEnd>400)return null;
  const prefix=shape(body.slice(0,towerEnd+6),'function(){const{$:@query,esc:@esc,typeBadge:@badge}=@ns.UI,@fmt=@p=>@ns.UI.fmt(@p),@game=@ns.Game,@cfg=@ns.CONFIG,@tower=()=>@ns.Tower',{ns});
  if(!prefix)return null;
  const at=body.indexOf('dataset.twBuy');if(at<0||body.indexOf('dataset.twBuy',at+1)>=0)return null;
  const buyStart=body.lastIndexOf('function ',at),buyEnd=body.indexOf('}const ',at);
  if(buyStart<0||buyEnd<=at)return null;
  const buy=shape(body.slice(buyStart,buyEnd+1),'function @buy(@btn){const @row=@cfg.TOWER.SHOP.find(@candidate=>@candidate.id===@btn.dataset.twBuy),@n=@row&&!@row.once?@qty(@row):1;if(!@row||!@allowed(@row)||@league(@row)||@row.minFloor&&@tower().top()<@row.minFloor||@row.once&&@game.keyHeld(@row.id)>0||@cash()<@row.price*@n||!@tower().bpOut(@row.price*@n)){@ns.Sfx.error();return}@game.withWallet(@game.S.link&&"from",()=>@game.addItem(@row.id,@n)),@game.save(),@ns.Sfx.buy(),@ns.UI.tween(@btn.closest(".sh-item").querySelector(".sh-ic"),[{transform:"scale(1)"},{transform:"scale(1.2) rotate(-6deg)"},{transform:"scale(1)"}],{duration:320,easing:"cubic-bezier(.3,1.6,.5,1)"});const @label=@esc(@ns.UI.itemName(@row.id));@ns.UI.toast(@game.S.link?.side==="to"?e("{item} rangé dans le Sac des régions liées.",{item:@label}):@n>1?e("{n} × {item} achetés !",{n:@n,item:@label}):e("{item} acheté !",{item:@label}),@ns.UI.itemSrc(@row.id)),@ns.App.refresh()}',{ns,game:prefix.game,cfg:prefix.cfg,tower:prefix.tower,esc:prefix.esc});
  if(!buy)return null;
  const names=[prefix.game,prefix.cfg,prefix.tower,buy.buy,buy.qty,buy.allowed,buy.league,buy.cash,render];
  if(new Set(names).size!==names.length)return null;
  // 额度、原生地区禁止与数量闭包均为同一 const 声明组。
  const ruleStart=body.indexOf('const '+buy.cash+'=()=>'),ruleEnd=body.indexOf(';function ',ruleStart);
  if(ruleStart<0||ruleEnd<=ruleStart||ruleEnd>=buyStart)return null;
  const rule=shape(body.slice(ruleStart,ruleEnd),'const @cash=()=>@game.S.tower?.bp||0,@allowed=@p=>(!@p.region||@ns.STORY.regionUnlocked(@p.region,@game.S.adv))&&(!@p.ship||!@ns.STORY.REGIONS.find(@q=>@q.key===@p.ship)?.wip)&&(!@p.roam||!!@ns.Roaming?.unlocked()),@league=@p=>@p.league&&!@game.regionDone(@p.league),@regionText=@p=>e(@ns.STORY.REGIONS.find(@q=>@q.key===@p)?.name||@p),@selection={},@qty=@p=>(@q=>@q==="max"?Math.max(1,Math.floor(@cash()/@p.price)):@q)(@selection[@p.id]||1)',{ns,game:prefix.game,cash:buy.cash,allowed:buy.allowed,league:buy.league,qty:buy.qty});
  if(!rule)return null;
  // 购买按钮价格用相同数量闭包，且显示值绑定同一原生物品。
  const cardAt=body.indexOf('data-tw-buy="${'),cardEnd=body.indexOf('</button>`',cardAt);
  const cardHead=body.slice(Math.max(ruleEnd,cardAt-380),cardAt),cardMatches=[...cardHead.matchAll(/,[\w$]+=![\w$]+\.once&&![\w$]+,/g)];
  if(cardAt<0||cardEnd<cardAt||cardMatches.length!==1)return null;
  const cardStart=Math.max(ruleEnd,cardAt-380)+cardMatches[0].index;
  const card=shape(body.slice(cardStart,cardEnd+10),',@can=!@row.once&&!@locked,@amount=@can?@qty(@row):1,@selected=@selection[@row.id]||1,@html=`<button class="btn gold buy" data-tw-buy="${@row.id}" ${@locked||@cash()<@row.price*@amount?"disabled":""}><img src="${@ns.UI.itemSrc("point-card")}" alt="">${@fmt(@row.price*@amount)}</button>`',{ns,qty:buy.qty,selection:rule.selection,cash:buy.cash,fmt:prefix.fmt});
  if(!card||cardEnd>=buyStart)return null;
  const buyBind='querySelectorAll("[data-tw-buy]")',qBind='querySelectorAll("[data-tw-q]")',a=body.indexOf(buyBind),q=body.indexOf(qBind);
  if(a<0||q<=a||body.indexOf(buyBind,a+1)>=0||body.indexOf(qBind,q+1)>=0)return null;
  const loopStart=body.lastIndexOf('for(const ',a),loopEnd=body.indexOf(';for(const ',q);
  if(loopStart<=buyEnd||loopEnd<=q)return null;
  const bind=shape(body.slice(loopStart,loopEnd),'for(const @cell of @root.querySelectorAll("[data-tw-buy]"))@cell.onclick=()=>@buy(@cell);for(const @cell of @root.querySelectorAll("[data-tw-q]"))@cell.onclick=()=>{@selection[@cell.dataset.twQ]=@cell.dataset.n==="max"?"max":+@cell.dataset.n,@render()}',{buy:buy.buy,render,selection:rule.selection});
  if(!bind)return null;
  const renderStart=body.indexOf('function '+render+'(){'),renderTail=ns+'.Screens.adventure.leaveTower(),'+render+'(),'+recap+'())})}',renderEnd=body.indexOf(renderTail,loopEnd);
  if(renderStart<buyEnd||renderStart>=loopStart||renderEnd<=loopEnd||body.indexOf('function '+render+'(){',renderStart+1)>=0)return null;
  if([buy.buy,render].some(k=>new RegExp('(?<![\\w$.])'+escape(k)+'=(?!=|>)').test(body)))return null;
  if([...body.matchAll(new RegExp('(?<![\\w$.])'+escape(rule.selection)+'\\[','g'))].length!==3)return null;
  return {render:body.slice(renderStart,renderEnd+renderTail.length),buyClick:'()=>'+buy.buy+'('+bind.cell+')',
   qtyClick:'()=>{'+rule.selection+'['+bind.cell+'.dataset.twQ]='+bind.cell+'.dataset.n==="max"?"max":+'+bind.cell+'.dataset.n,'+render+'()}'};
 }catch{return null;}
}
async function evolutionModules(source,{yielding=true,onNursery,onNature,onNaturePurchase,onBerryGame,onCandyGame}={}){
 try{
  if(!Array.isArray(evolutionData?.game)||!Array.isArray(evolutionData?.forms)||!root.crypto?.subtle)return null;
  const f=evolutionFragments(source);if(!f)return null;
  const encoder=new TextEncoder(),out={},nursery={},nature={},purchase={};
  for(const key of ['forms','game']){
   if(!Array.isArray(evolutionData[key]))return null;
   let passed=false;
   for(const p of evolutionData[key]){
    const canonical=await evolutionLexical(f[key].text,p,{yielding});
    if(canonical&&hex(await root.crypto.subtle.digest('SHA-256',encoder.encode(canonical)))===p.digest){
     const berryKeys=['useBuffBerry','itemCount','buff','buffFull','time','save','S','addItem'];
     const fields=evolutionExports(f[key].text,p,key==='game'?'.Game={':'return{',key==='game'?[...evoGameKeys,...evoGrowthKeys,...evoTimeGameKeys]:evoFormsKeys);
     if(!fields)return null;
     // 仅对实际匹配的同一组件提取全部培育调用，任一缺项不影响其它能力。
     if(!p.readOnly&&typeof onNursery==='function')nursery[key]=evolutionExports(f[key].text,p,key==='game'?'.Game={':'return{',key==='game'?nurseryGameKeys:nurseryFormsKeys);
     if(!p.readOnly&&typeof onNature==='function')nature[key]=evolutionExports(f[key].text,p,key==='game'?'.Game={':'return{',key==='game'?natureGameKeys:natureFormsKeys);
     if(!p.readOnly&&typeof onNaturePurchase==='function'&&key==='game')purchase.game=evolutionExports(f[key].text,p,'.Game={',purchaseGameKeys);
     if(key==='game'){
      if(!p.readOnly&&typeof onCandyGame==='function'){
       const b=evolutionExports(f.game.text,p,'.Game={',candyGameKeys);
       if(b)try{await onCandyGame(f.game,p.digest,b);}catch{/* 单项未核实，不影响其它模块 */}
      }
      if(!p.readOnly&&typeof onBerryGame==='function'){
       const b=evolutionExports(f.game.text,p,'.Game={',berryKeys);
       if(b)try{await onBerryGame(f.game,p.digest,berryKeys.map(k=>b[k]));}catch{/* 单项未核实，不影响其它模块 */}
      }
      out.game=Object.fromEntries(evoGameKeys.map(k=>[k,fields[k]]));
      out.growthGame=Object.fromEntries(evoGrowthKeys.map(k=>[k,fields[k]]));
      out.timeGame=Object.fromEntries(evoTimeGameKeys.map(k=>[k,fields[k]]));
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

  if(purchase.game&&f.tower&&Array.isArray(evolutionData.tower)&&typeof onNaturePurchase==='function'){
   for(const p of evolutionData.tower){
    const canonical=await evolutionLexical(f.tower.text,p,{yielding});
    if(canonical&&hex(await root.crypto.subtle.digest('SHA-256',encoder.encode(canonical)))===p.digest){
     const fields=evolutionExports(f.tower.text,p,'return{TYPES:',purchaseTowerKeys),ui=f.tastes&&towerPurchaseUi(source,f.tastes.aliases[1]);
     if(fields&&ui){purchase.tower=fields;purchase.ui=ui;onNaturePurchase(purchase);}break;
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
  for(const [key,keys] of [['day',['forced','matches','index','indexAt','phase']],['story',evoStoryKeys],['clock',evoClockKeys]]){
   if(!f[key]||!Array.isArray(evolutionData[key]))continue;
   for(const p of evolutionData[key]){
    const canonical=await evolutionLexical(f[key].text,p,{yielding});
    if(canonical&&hex(await root.crypto.subtle.digest('SHA-256',encoder.encode(canonical)))===p.digest){
     out[key]=evolutionExports(f[key].text,p,key==='clock'?',{now:':'return{',keys);break;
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
// 两个已审查新版的支付钱包、塔结算及原生保存函数。按钮价格/数量合同仍按当前真实源码解析。
const purchase640Spans={"6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e":{"game":[[1191349,17],[1191367,24],[1191392,27],[1123328,6],[1149069,182],[1123349,136],[1122761,378],[1123175,9],[1117675,225],[1117484,42],[1117617,54],[1117322,153],[1157896,16],[1153246,281],[1157955,45],[1157916,38],[1165588,100]],"tower":[[1425502,138],[1436947,45],[1431100,115],[1425672,34],[1422240,182],[1436032,19],[1434164,47]]},"f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47":{"game":[[1190456,17],[1190474,24],[1190499,27],[1122926,6],[1148381,182],[1122947,137],[1122355,375],[1122768,9],[1117295,224],[1117105,42],[1117237,54],[1116943,153],[1157168,16],[1152530,281],[1157227,45],[1157188,38],[1164816,100]],"tower":[[1423385,138],[1434836,45],[1428979,115],[1423555,34],[1420125,182],[1433922,19],[1432054,47]]},"5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e":{"game":[[1190670,17],[1190688,24],[1190713,27],[1123144,6],[1148597,182],[1123165,137],[1122573,375],[1122986,9],[1117514,224],[1117324,42],[1117456,54],[1117162,153],[1157383,16],[1152746,281],[1157442,45],[1157403,38],[1165030,100]],"tower":[[1422836,139],[1434288,45],[1428430,115],[1423007,34],[1419574,182],[1433373,19],[1431505,47]]},"279cf4daccc126b521cc522d9eab0b46a28fc6f61db3fe986e8ccc383f02138b":{"game":[[1186070,17],[1186088,24],[1186113,27],[1121623,6],[1146964,182],[1121644,136],[1121056,375],[1121468,9],[1115993,226],[1115802,42],[1115935,54],[1115639,154],[1155417,16],[1151111,281],[1155476,44],[1155437,38],[1162941,100]],"tower":[[1413982,138],[1425377,45],[1419578,115],[1414153,34],[1410721,182],[1424474,19],[1422605,47]]},"b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9":{"game":[[1190165,17],[1190183,24],[1190208,27],[1123099,6],[1148593,182],[1123120,136],[1122529,378],[1122944,9],[1117440,226],[1117249,42],[1117382,54],[1117086,154],[1157088,16],[1152769,281],[1157147,44],[1157108,38],[1164835,100]],"tower":[[1418070,138],[1429468,45],[1423668,115],[1418241,34],[1414807,182],[1428564,19],[1426695,47]]},"95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336":{"game":[[1188317,17],[1188335,24],[1188360,27],[1122509,6],[1148006,182],[1122530,136],[1121939,378],[1122354,9],[1116853,226],[1116662,42],[1116795,54],[1116499,154],[1156500,16],[1152181,281],[1156559,44],[1156520,38],[1164160,100]],"tower":[[1415772,138],[1427167,45],[1421368,115],[1415943,34],[1412511,182],[1426264,19],[1424395,47]]}};
function purchase640Proof(source,sha){
 const spans=purchase640Spans[sha];if(!spans||typeof source!=='string')return null;
 const owner=source.slice(0,source.indexOf('.FORMS=function(){')).match(/([\w$]+)$/)?.[1],ui=sha==='6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e'?Object.fromEntries(Object.entries({"render":[3215324,3732],"buyClick":[3217954,9],"qtyClick":[3218026,70]}).map(([k,[at,n]])=>[k,source.slice(at,at+n)])):sha==='f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47'?Object.fromEntries(Object.entries({"render":[3212336,3731],"buyClick":[3214967,9],"qtyClick":[3215039,70]}).map(([k,[at,n]])=>[k,source.slice(at,at+n)])):sha==='5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e'?Object.fromEntries(Object.entries({"render":[3208740,3731],"buyClick":[3211371,9],"qtyClick":[3211443,70]}).map(([k,[at,n]])=>[k,source.slice(at,at+n)])):towerPurchaseUi(source,['b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9','5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e'].includes(sha)?'a':'t');if(!owner||!evolutionFreezeAnchor(source,owner)||!ui)return null;
 const parts=(keys,rows)=>Object.fromEntries(keys.map((k,i)=>[k,source.slice(rows[i][0],rows[i][0]+rows[i][1])]));
 return {game:parts(purchaseGameKeys,spans.game),tower:parts(purchaseTowerKeys,spans.tower),ui,background:sha==='95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336'||sha==='b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9'||sha==='5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e'||sha==='f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47'||sha==='6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e'};
}
const purchaseValidated=new WeakMap();
function naturePurchaseRuntime(ns,proof){
 try{
  const g=ns?.Game,tower=ns?.Tower,screen=ns?.Screens?.tower,c=ns?.CONFIG;
  if(!g||!tower||!screen||!proof?.game||!proof.tower||!proof.ui||
    ![c,c?.TOWER,c?.TOWER?.SHOP].every(x=>x&&Object.isFrozen(x))||
    !Array.isArray(c.TOWER.SHOP)||typeof g.inSandbox!=='function'||g.inSandbox()!==false||
    typeof ns.SaveWire?.unpack!=='function'||typeof ns.TabLock?.mine!=='function'||typeof ns.UI?.fmt!=='function')return false;
  const grefs=purchaseGameKeys.map(k=>nurseryGetters.has(k)?Object.getOwnPropertyDescriptor(g,k)?.get:g[k]);
  const refs=[g,tower,screen,c,c.TOWER,c.TOWER.SHOP,ns.UI,ns.UI.fmt,ns.SaveWire,ns.SaveWire.unpack,ns.STORY,ns.STORY?.regionUnlocked,ns.TabLock,ns.TabLock.mine,ns.Cloud,screen.render,...grefs,...purchaseTowerKeys.map(k=>tower[k])];
  if(grefs.some(x=>typeof x!=='function')||purchaseTowerKeys.some(k=>typeof tower[k]!=='function'))return false;
  const prior=purchaseValidated.get(ns);
  if(prior){if(prior.refs.some((v,i)=>refs[i]!==v))return false;if(prior.proof===proof)return true;}
  if(purchaseGameKeys.some((k,i)=>evoSource(grefs[i])!==proof.game[k])||purchaseTowerKeys.some(k=>evoSource(tower[k])!==proof.tower[k])||
     evoSource(screen.render)!==proof.ui.render||!saveHooks(g))return false;
  purchaseValidated.set(ns,{refs,proof});return true;
 }catch{return false;}
}
// 仅在实际审查过后台支付链的原包与当前原生引用均一致时允许。
function naturePurchaseBackground(ns){const p=purchaseValidated.get(ns)?.proof;return p?.background===true&&naturePurchaseRuntime(ns,p);}
function naturePurchaseControl(ns,kind,button){
 try{const data=purchaseValidated.get(ns);return !!data&&['buy','qty'].includes(kind)&&evoSource(button?.onclick)===data.proof.ui[kind+'Click'];}
 catch{return false;}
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
// 自然昼夜是独立只读能力。完整 Clock + Game.now/time＋DAYTIME 实际运行引用同时匹配后，
// 正常状态下读取同一同步任务的 Game.now 与 Clock.steady，再调用原生 indexAt；不使用本地 Date.now 推算。
const evoTimeValidated=new WeakMap();
function naturalTimeReady(ns,s,p){
 try{
  const g=ns.Game,clock=ns.Clock,day=ns.DAYTIME,a=ns.Adventure,catchUp=ns.CatchUp;
  if(!p?.clock||!p.timeGame||g.S!==s||g.inSandbox()!==false||g.saveFailed===true||ns.TabLock?.lost!==false||a?.simulating!==false||
   catchUp?.held!==false||catchUp?.busy!==false||catchUp?.pending!==false||catchUp?.launching!==false)return false;
  const getters=new Set(['sure','skew','kept']),runtime=evoClockKeys.map(k=>getters.has(k)?Object.getOwnPropertyDescriptor(clock,k)?.get:clock[k]);
  if(runtime.some(f=>typeof f!=='function')||evoClockKeys.some(k=>getters.has(k)&&Object.getOwnPropertyDescriptor(clock,k)?.set)||clock.sure!==true)return false;
  const refs=[g,clock,day,a,catchUp,day.PHASES,day.index,day.indexAt,day.matches,day.phase,...evoTimeGameKeys.map(k=>g[k]),...runtime],old=evoTimeValidated.get(ns);
  if(old){if(old.refs.some((v,i)=>refs[i]!==v))return false;if(old.proof===p)return clock.ready()!==clock.ready();}
  if(evoClockKeys.some((k,i)=>evoSource(runtime[i])!==p.clock[k])||evoTimeGameKeys.some(k=>evoSource(g[k])!==p.timeGame[k]))return false;
  evoTimeValidated.set(ns,{proof:p,refs});
  // 已证明实际 ready() 原生表达式为 pendingPromise || Promise.resolve()；同一引用意味着仍在校时。
  // 仅观察这个公开只读接口的两次引用，不执行 retry、不等待或触发原生业务。
  return clock.ready()!==clock.ready();
 }catch{return false;}
}
function evolutionPeriod(ns,s){
 try{
  const proof=evoValidated.get(ns)?.proof,p=proof?.day,d=ns.DAYTIME,forced=Object.getOwnPropertyDescriptor(d,'forced');
  if(!p||!forced?.get||forced.set||evoSource(forced.get)!==p.forced||['matches','index','phase'].some(k=>evoSource(d[k])!==p[k]))return null;
  if(!Array.isArray(d.PHASES)||d.PHASES.length!==3||d.PHASES.some((x,i)=>x?.key!==['morning','day','night'][i]))return null;
  const data=(o,k)=>{const x=Object.getOwnPropertyDescriptor(o,k);return x&&'value' in x?x.value:undefined;};
  const f=forced.get.call(d),adv=data(s,'adv');if(f!=null&&!['morning','day','night'].includes(f))return null;
  if(f!=null)return d.index()===2?'night':'day'; // 实际原生 forced 短路不会进入 Clock。
  const chapter=adv&&data(adv,'chapter'),unlocked=adv&&data(adv,'unlocked'),chapters=data(ns.STORY,'CHAPTERS'),ch=chapters&&data(chapters,chapter);
  if(!Number.isSafeInteger(chapter)||chapter<0||!Number.isSafeInteger(unlocked)||!ch)return null;
  if(unlocked<=chapter&&data(ch,'day')===true)return d.index()===2?'night':'day';
  if(!naturalTimeReady(ns,s,proof)||evoSource(d.indexAt)!==p.indexAt||d.PHASES.some((x,i)=>data(x,'from')!==[8,10,20][i]))return null;
  // Game.now 还可能携带离线/第三方临时战斗时间；与同轮官方 Clock.steady 一致才作为自然时间。
  // Clock 的普通读数仅在实际墙钟漂移时自行发起必要校时；检测到校时偏移或跨昼夜边界，本轮不提示。
  const skew=ns.Clock.skew,at=ns.Game.now(),steady=ns.Clock.steady();
  if(!Number.isSafeInteger(skew)||!Number.isSafeInteger(at)||!Number.isSafeInteger(steady)||at<=0||steady<=0||Math.abs(at-steady)>250||ns.Clock.skew!==skew||!naturalTimeReady(ns,s,proof)||forced.get.call(d)!=null)return null;
  // 使用游戏刚刚返回的实际时间戳，以及实际原生本地时区算法；不是从设备时钟估计游戏时间。
  const atDate=new Date(at),steadyDate=new Date(steady);if(!Number.isFinite(atDate.getTime())||!Number.isFinite(steadyDate.getTime()))return null;
  const i=d.indexAt(atDate),j=d.indexAt(steadyDate);return [0,1,2].includes(i)&&[0,1,2].includes(j)&&(i===2)===(j===2)?(i===2?'night':'day'):null;
 }catch{return null;}
}
function evolutionTime(ns,s,when){return ['day','night'].includes(when)&&evolutionPeriod(ns,s)===when;}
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
// 只复用四类保存函数的纯文本匹配结果。源码、闭包绑定任一不同即重验；不缓存运行授权。
const saveTextCache=new Map();
function saveShape(text,template,bindings={}){
 const last=saveTextCache.get(template),key=JSON.stringify(bindings);
 if(last&&last.text===text&&last.key===key)return last.match;
 const match=shape(text,template,bindings);if(match)saveTextCache.set(template,{text,key,match});
 return match;
}
function saveHooks(g){
 try{
  const {holdSave:nativeHold,save:nativeSave,writeSave,stampMoney,moneyHeld,coinsHeld,itemsHeld}=g||{};
  const funcs=[nativeHold,nativeSave,writeSave,stampMoney,moneyHeld,coinsHeld,itemsHeld];
  if(funcs.some(fn=>typeof fn!=='function'||!new RegExp('^'+ident+'$').test(fn.name)))return null;
  const hold=saveShape(functionText(nativeHold),HOLD);if(!hold)return null;
  const save=saveShape(functionText(nativeSave),SAVE,{held:hold.held,fn:nativeSave.name,write:writeSave.name,stamp:stampMoney.name});
  if(!save||new Set([save.held,save.stopped,save.sandbox,save.failed,save.saved,save.save]).size!==6)return null;
  if(!saveShape(functionText(writeSave),WRITE,{fn:writeSave.name,ns:save.ns})||
    !saveShape(functionText(stampMoney),STAMP,{save:save.save,money:moneyHeld.name,coins:coinsHeld.name,items:itemsHeld.name}))return null;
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
// 独立小模块词法合同只返回源码证据，不自行授权任何原生调用。
async function lexicalExports(fragment,profiles,keys){
 try{
  if(typeof fragment!=='string'||fragment.length>20000||!Array.isArray(profiles)||!root.crypto?.subtle)return null;
  for(const profile of profiles){
   const canonical=await evolutionLexical(fragment,profile);
   if(canonical&&hex(await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical)))===profile.digest)return evolutionExports(fragment,profile,'return{',keys);
  }
 }catch{/* 独立模块不匹配 */}
 return null;
}
// 续果只复用 Game 词法证据；外围写链另按同一参考的摘要核对，不能跨参考拼接。
async function berryGameExports(fragment,digest){
 try{
  const p=evolutionData?.game?.find(row=>row.digest===digest);if(!p||!fragment||!root.crypto?.subtle)return null;
  const text=await evolutionLexical(fragment.text,p);if(!text||hex(await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))!==digest)return null;
  const keys=['useBuffBerry','itemCount','buff','buffFull','time','save','S','addItem'];
  const fields=evolutionExports(fragment.text,p,'.Game={',keys);return fields&&keys.map(k=>fields[k]);
 }catch{return null;}
}
// 糖果独立授权：只继承已审查版本的 candy/growth 两份权限，外围活动、保存、锁和配置保持原样。
const candyGameKeys=['S','savedAt','saveFailed','inSandbox','getMon','bagOk','useItem','expCandyXp','xpForNext','capFor','capped','rankOf','itemCount','currentRegion','save','holdSave','writeSave','stampMoney','moneyHeld','coinsHeld','itemsHeld'];
const candyContexts=Object.freeze({"54a51497aabb9ce767feb6d4f2a4636549a11c0d1ce9aea108ca2f9199f729c3":["a01ad7ce1a","d353f8192cd1db94ffc57e49332ef5fe3c4fa5e9dbb112fb5b246e891de7defd"],"be1ea6adf92fe7399516dc40e0190d255276caaacc7bacc7e18524a67adf62b6":["a1d85fb417","d353f8192cd1db94ffc57e49332ef5fe3c4fa5e9dbb112fb5b246e891de7defd"],"87acc1275c12fdbfd558eb61a70c10931c1b4b626a577db58ff012d141823999":["a8d6877e98","d353f8192cd1db94ffc57e49332ef5fe3c4fa5e9dbb112fb5b246e891de7defd"]});
function candyContext(source,f){
 if(!f||f.start<0||f.end<=f.start||f.end>source.length||f.aliases.length!==2)return null;
 return root.PCG_NATIVE_PADDING_CONTRACT?.cosmeticSource?.(source.slice(0,f.start)+'<PCG_GROWTH_GAME:'+f.aliases.join(',')+'>'+source.slice(f.end));
}
async function candyLocal(source,game,digest,fields){
 try{
  const context=candyContext(source,game);if(!context||!fields)return null;
  const key=hex(await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(context))),spec=candyContexts[key];
  return spec&&spec[1]===digest&&candyGameKeys.every(k=>typeof fields[k]==='string')?{profile:spec[0],game:fields}:null;
 }catch{return null;}
}
function candyLocalRuntime(ns,proof){
 try{
  const g=ns?.Game;if(!g||!proof?.game)return false;
  return candyGameKeys.every(k=>evoSource(['S','savedAt','saveFailed'].includes(k)?Object.getOwnPropertyDescriptor(g,k)?.get:g[k])===proof.game[k]);
 }catch{return false;}
}
// 当前页面的小型能力摘要：只验证该操作用到的原生入口及其依赖，不要求下载同一份 app。
// 方法替换立即作废；异步摘要不会将旧对象的结论带回新对象。配置、目标、背包、账号及落盘仍由每次操作核对。
const growthSurfaces={
 candy:{Game:[...candyGameKeys,'fixedRoll','levelUp','gainXp','levelEvolution','itemEvolutions','evolveMon','addItem','baseXp','levelXp','levelCap'],STORY:['regionOf','levelCap']},
 berry:{Game:['useBuffBerry','itemCount','buff','buffFull','time','save','S','addItem'],Roaming:['boost']},
 shop:{Game:purchaseGameKeys,Tower:purchaseTowerKeys,'Screens.tower':['render'],STORY:['regionUnlocked']},
 evolution:{Game:[...evoGameKeys,'levelEvolutions','capFor','shinyDexIds','shinyGot'],FORMS:evoFormsKeys,DAYTIME:['matches']}
};
const growthSums={"candy":["f782dfe316e9db02a9aab5a79137c87ec8f07f3e5910b5c271044a67cc0ffe81","a86731b80871a3a78057831b4b4dcca365474ec35e0d7e1433ff32d5c052b650","83b515effd24b5ea11166abf693649c7919b4d0737c8a278571163520f292de2","40fe20e1d48f51eb4e42d042abc1a4f4474cd422beebf9c206439cd802fe8de5","bd83cf4ecefb0406b977a08999ca66736268f887df60ae2d6a7709010f2c3881"],"berry":["252e08bf4b7ff30b4fd14ce1e2d59c91c36dad935d46a49c8e7922b76383fe23","1484b5ab0ea04ab2738cc9fc97eeaea04dd3f18d9f2972afe63c6066c6afee1e","6e5e419ca509abc806c9a6069d3378451115824ceaf794b07232506aa4ebcc49","861fb3e328a823051a44eaf35d44770bf6895fc36aeafc46206fc473167221bd"],"shop":["d693ef0a48c20da99274d73077c196369a67eff058fa08e087b423158efc3a5a","375bbfce1f2b41129db04c0e2278cc69535f85161d78d308ee7113861a213035","fd3843504dceb165ac342038383be29254f8ad0ae23f08b877238a4a1e1d7bda","01f71482bbf1267f6bfcfa0731cd035a6575abbb1a4a16716a4328bb6bb51e6a"],"evolution":["1b19e438e92826edef640c12784d210903e2192f30dacf10ed150facb83752c7","a6724ba866364d8c6b4769711310cbef1be568a2a812bcaa109133409befb064","7deffc3cd8ef53472429d73fcd81e3d5a87aee5773a6f665c7599c59f70ce18b","3c6f9bab2e57a0fbc4fec8247f567a7d5656e6413ae28fe78a3e2e33b5a03abb"]};
function growthSurface(ns,key){
 if(!Object.hasOwn(growthSurfaces,key))return null;
 const out=[];
 for(const [owner,fields] of Object.entries(growthSurfaces[key])){
  const api=owner==='Screens.tower'?ns?.Screens?.tower:ns?.[owner];if(!api)return null;
  for(const k of fields){const fn=nurseryGetters.has(k)?Object.getOwnPropertyDescriptor(api,k)?.get:api[k];if(typeof fn!=='function')return null;out.push(fn);}
 }
 return out;
}
const liveGrowth=new WeakMap();
function growthLive(ns,key){
 try{
  const g=ns?.Game;if(!g||g.inSandbox?.()!==false||g.saveFailed!==false||typeof root.crypto?.subtle?.digest!=='function')return null;
  if(key==='shop'&&(!Object.isFrozen(ns.CONFIG?.TOWER?.SHOP)||!Array.isArray(ns.CONFIG?.TOWER?.SHOP)))return null;
  const refs=growthSurface(ns,key);if(!refs)return null;
  let byKey=liveGrowth.get(ns);if(!byKey)liveGrowth.set(ns,byKey=new Map());
  const old=byKey.get(key);
  if(old&&refs.length===old.refs.length&&refs.every((f,i)=>f===old.refs[i])&&(!old.retryAt||Date.now()<old.retryAt))return old.state;
  const row={refs,state:'checking'};byKey.set(key,row);
  const text=JSON.stringify(refs.map(evoSource));
  if(text.length>131072){row.state=null;return null;}
  root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)).then(b=>{row.state=growthSums[key]?.includes(hex(b))?'ready':null;},()=>{row.state=null;row.retryAt=Date.now()+2000;});
  return row.state;
 }catch{return null;}
}
// 诊断只观察业务入口实际用过的能力，不触发未打开模块的昂贵检查。
function growthObserved(ns,cap){
 const k={berryRenew:'berry',candy:'candy',growth:'candy',candyUse:'candy',naturePurchase:'shop',evolution:'evolution'}[cap];
 try{const row=liveGrowth.get(ns)?.get(k),refs=k&&growthSurface(ns,k);
  return row?.state==='ready'&&!!refs&&refs.length===row.refs.length&&refs.every((f,i)=>f===row.refs[i]);
 }catch{return false;}
}
// 独立活体合同不得覆盖镜像完整摘要、明确来源异常、禁用或已撤销权限。
// 已有静态合同的运行时失败必须保留；没有对应旧整包合同才走独立能力。
const liveCaps=Object.freeze({candy:'candy',growth:'candy',candyUse:'candy',berryRenew:'berry',naturePurchase:'shop',evolution:'evolution',nature:'taste'});
const liveSupported=cap=>Object.hasOwn(liveCaps,cap);
function createGrowthGate({blocked,rejected,stale,hasStatic,verify,getRefs,revoke,observed}){
 const liveRefs=new Map();
 function allowLive(cap,observe=false){
  if(!liveSupported(cap))return false;
  // candyUse 由原生糖果及批量培养共同证明；购买亦不得由只读授权继承。
  const dependencies=cap==='candyUse'?['candy','growth']:cap==='naturePurchase'?['nature']:[];
  for(const k of [cap,...dependencies]){
   if(blocked(k)||rejected(k))return false;
   if(stale(k)){revoke(k);return false;}
   if(k!=='candyUse'&&hasStatic(k)&&!verify(k,observe))return false;
   const own=getRefs(liveCaps[k]),old=liveRefs.get(k);
   if(old&&(!own||old.length!==own.length||old.some((v,i)=>v!==own[i]))){revoke(k);return false;}
   if(!observe&&!old&&own)liveRefs.set(k,own);
  }
  return true;
 }
 // 诊断仅回读当前已观测结果；不启用新权限、不主动重新计算。
 return Object.freeze({allowLive,supports:liveSupported,used:cap=>liveRefs.has(cap),observed:cap=>allowLive(cap,true)&&observed(cap)});
}
// 原生消费不得借页面重绘打断玩家输入；记录原生 UI 的实际状态，不主动恢复或伪造焦点。
function playerEditing(){
 try{
  const f=root.document?.activeElement,tag=String(f?.tagName||'').toUpperCase();
  return root.PCG_PAGE_POLICY?.composing?.()===true||f?.isContentEditable===true||
   ['TEXTAREA','SELECT'].includes(tag)||tag==='INPUT'&&!['button','submit','reset','checkbox','radio','image'].includes(String(f.type||'').toLowerCase());
 }catch{return true;}
}
function growthView(ns){
 try{
  const doc=root.document,page=ns?.App?.current;if(!doc||typeof page!=='string'||!page)return null;
  const focus=doc.activeElement,stamp=()=>[doc.activeElement,focus?.value,focus?.selectionStart,focus?.selectionEnd,focus?.selectionDirection,doc.hasFocus?.()],
    before=stamp(),check=root.PCG_NATIVE_PADDING_CONTRACT?.interaction?.(page);
  return {page,editing:playerEditing(),unchanged:()=>ns.App?.current===page&&stamp().every((v,i)=>v===before[i])&&(!check||check())};
 }catch{return null;}
}
const api=Object.freeze({growthView,playerEditing,createGrowthGate,growthObserved,growthLive,growthRefs:growthSurface,inspect,saveHooks,localReceipt,nurseryLocalRuntime,natureLocalRuntime,naturePurchaseRuntime,naturePurchaseBackground,naturePurchaseControl,purchase640Proof,evolutionModules,evolutionRuntime,evolutionReady,evolutionRule,evolutionTime,evolutionPeriod,evolutionGrowth,lexicalExports,berryGameFragment:source=>evolutionFragments(source)?.game,berryGameExports,candyLocal,candyLocalRuntime});root.PCG_NATIVE_EXECUTION_COMPAT=api;
// 生成脚本离线读取词法 token；浏览器不暴露内部生成接口。
if(typeof module==='object'&&module.exports)module.exports={...api,growthSurface,growthSurfaces,tokens,normalize,fixedToken,evolutionFragments,evolutionLexical,evolutionExports,evolutionFreezeAnchor,towerPurchaseUi,candyContext,candyGameKeys};
})(globalThis);
