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
const api=Object.freeze({inspect,saveHooks});root.PCG_NATIVE_EXECUTION_COMPAT=api;
// 生成脚本离线读取词法 token；浏览器不暴露内部生成接口。
if(typeof module==='object'&&module.exports)module.exports={...api,tokens,normalize,fixedToken};
})(globalThis);
