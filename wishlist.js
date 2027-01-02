// 路闪与蛋闪独立愿望名单，依据图鉴/原生家族投影只读匹配；只保存玩家显式操作，不创建执行授权。
(function(root){
'use strict';
const PREFIX='pcg.wishlist.v1.',LIMIT=60;
const kindOK=k=>k==='road'||k==='egg',scopeOK=s=>typeof s==='string'&&s.length<=128&&/^[^:|\s]+:[^:|\s]+\|[^|\s]+$/.test(s);
const idOK=id=>Number.isSafeInteger(id)&&id>0&&id<=1000000;
function scope(save){const t=save?.trainer,l=save?.link;if(t?.since==null||t?.id==null)return null;const s=t.since+':'+t.id+'|'+(l?l.from+'>'+l.to+':'+l.side:'all');return scopeOK(s)?s:null;}
function entry(x){if(!x||!['mon','fam'].includes(x.mode)||!idOK(x.id))return null;const name=typeof x.name==='string'?x.name.replace(/[\u0000-\u001f\u007f]/g,'').slice(0,40):'';return {mode:x.mode,id:x.id,name:name||'#'+x.id,...(x.origin==='dex'?{origin:'dex'}:{})};}
const identity=x=>x.mode+':'+x.id;
const key=(kind,s)=>PREFIX+kind+'.'+encodeURIComponent(s);
function parse(raw,kind,s){
 if(raw===undefined)return {v:1,kind,scope:s,revision:0,items:[]};
 if(raw?.v!==1||!Number.isSafeInteger(raw.revision??0)||(raw.revision??0)<0||raw.kind!==kind||raw.scope!==s||!Array.isArray(raw.items)||raw.items.length>LIMIT)return null;
 const rows=raw.items.map(entry);if(rows.some(x=>!x)||new Set(rows.map(identity)).size!==rows.length)return null;
 return {v:1,kind,scope:s,revision:raw.revision??0,items:rows};
}
function priority(items,id,familyRoot){const list=Array.isArray(items)?items:[];const found=list.findIndex(w=>w?.mode==='mon'&&w.id===id||w?.mode==='fam'&&idOK(familyRoot)&&w.id===familyRoot);return found<0?Infinity:found;}
let graphCache=null;
// 实际原生家族根优先；离线的谱系数据只用于愿望标签或只读匹配，不替代执行前的原生容量核验。
function familyRoot(save,id){
 if(!idOK(id))return null;
 const roots=save?.adv?.roadFamily?.roots;if(roots)return idOK(roots[id])?roots[id]:null;
 if(!root.PC_DATA?.[id]||!root.PCG_SHINY_INVENTORY?.graph||!root.PC_CATCH?.prevo)return null;
 try{
  const anchor=root.PC_CATCH.prevo,forms=root.PC_FORM_DATA;
  if(!graphCache||graphCache.anchor!==anchor||graphCache.forms!==forms)graphCache={anchor,forms,parent:root.PCG_SHINY_INVENTORY.graph().parent};
  const seen=new Set();let x=id;
  while(graphCache.parent.has(x)){if(seen.has(x))return null;seen.add(x);x=graphCache.parent.get(x);if(!idOK(x))return null;}
  return x;
 }catch{return null;}
}
function registered(save,id){return save?.dex&&typeof save.dex==='object'&&!Array.isArray(save.dex)?!!save.dex[id]?.shiny:null;}
const rootGroups=new WeakMap();
function completion(save,wish){
 const w=entry(wish);if(!w||!save?.dex)return 'unknown';
 if(w.mode==='mon'){const done=registered(save,w.id);return done===true?'complete':done===false?'pending':'unknown';}
 const roots=save.adv?.roadFamily?.roots;
 if(!roots||typeof roots!=='object'||!root.PC_DATA)return 'unknown';
 // Native roots are detached snapshots; index a family once per snapshot instead of walking the full dex per wish.
 let groups=rootGroups.get(roots);
 if(!groups){groups=new Map();for(const [key,head] of Object.entries(roots)){const id=Number(key);if(!idOK(id)||!idOK(head)||!root.PC_DATA[id])continue;if(!groups.has(head))groups.set(head,[]);groups.get(head).push(id);}rootGroups.set(roots,groups);}
 const ids=groups.get(w.id);if(!ids?.length)return 'unknown';
 return ids.every(id=>registered(save,id)===true)?'complete':ids.some(id=>registered(save,id)===false)?'pending':'unknown';
}
function mutate(record,action,value,delta){
 const w=entry(value);if(!w)return null;const items=record.items.slice();const i=items.findIndex(x=>identity(x)===identity(w));
 if(action==='add'){
  if(i>=0)return record;
  if(items.length>=LIMIT)return null;items.push(w);
 }else if(action==='remove'){if(i>=0)items.splice(i,1);}
 else if(action==='move'){
  if(![-1,1].includes(delta)||i<0)return null;const j=i+delta;if(j>=0&&j<items.length)[items[i],items[j]]=[items[j],items[i]];
 }else return null;
 return {...record,revision:record.revision+1,items};
}
function createService(storage){
 let tail=Promise.resolve();
 return (kind,s,action,w,delta)=>{
  const work=tail.then(async()=>{
   if(!kindOK(kind)||!scopeOK(s))return {ok:false,reason:'愿望清单账号或类别未核实'};
   const k=key(kind,s),old=parse((await storage.get(k))[k],kind,s);
   if(!old)return {ok:false,reason:'旧愿望清单待核实，未覆盖'};
   const next=mutate(old,action,w,delta);if(!next)return {ok:false,reason:'无效愿望或已达60项上限'};
   await storage.set({[k]:next});
   const saved=parse((await storage.get(k))[k],kind,s);
   if(!saved||JSON.stringify(saved)!==JSON.stringify(next))return {ok:false,reason:'愿望清单保存待核实'};
   return {ok:true,record:saved};
  });tail=work.catch(()=>{});return work;
 };
}
function bindBackground(chrome){
 const service=createService(chrome.storage.local);
 const origins=new Set(['https://pokecatch-online.app','https://pokecatch-online.netlify.app','https://pokecatch-online.pages.dev']);
 chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  if(m?.type!=='pcg-wishlist-edit'||sender.id!==chrome.runtime.id||sender.frameId!==0||!sender.tab)return;
  try{if(!origins.has(new URL(sender.url).origin)||!origins.has(new URL(sender.tab.url).origin))return;}catch{return;}
  service(m.kind,m.scope,m.action,m.entry,m.delta).then(reply,()=>reply({ok:false,reason:'愿望清单暂无法保存'}));return true;
 });
}
function createClient(chrome,now=Date.now){
 const states=new Map(),listeners=new Set();
 const stateKey=(kind,s)=>key(kind,s);
 function notify(kind,s){for(const fn of listeners)try{fn({kind,scope:s});}catch{}}
 function update(kind,s,raw){
  const k=stateKey(kind,s),record=parse(raw,kind,s),old=states.get(k);
  if(raw!==undefined&&record&&old?.ready&&old.revision>record.revision)return;
  states.set(k,{ready:!!record,revision:record?.revision??0,items:record?.items||[],retryAt:record?0:now()+3000});notify(kind,s);
 }
 function get(kind,s){
  if(!kindOK(kind)||!scopeOK(s))return {ready:false,items:[]};
  if(!chrome?.storage?.local?.get)return {ready:false,unavailable:true,items:[]};
  const k=stateKey(kind,s);let v=states.get(k);
  if(!v||!v.ready&&!v.loading&&now()>=v.retryAt){
   v={ready:false,items:[],loading:true,retryAt:now()+3000};states.set(k,v);
   chrome.storage.local.get(k).then(obj=>{if(states.get(k)===v)update(kind,s,obj[k]);},()=>{if(states.get(k)===v)states.set(k,{...v,loading:false});});
  }
  return {ready:v.ready,unavailable:!v.ready&&!v.loading,items:v.items.map(x=>({...x}))};
 }
 async function edit(kind,s,action,value,delta){
  const w=entry(value);if(!kindOK(kind)||!scopeOK(s)||!w||!chrome?.runtime?.sendMessage)return {ok:false,reason:'愿望清单未就绪'};
  try{const result=await chrome.runtime.sendMessage({type:'pcg-wishlist-edit',kind,scope:s,action,entry:w,delta});if(result?.ok&&parse(result.record,kind,s)){update(kind,s,result.record);return {ok:true};}return {ok:false,reason:result?.reason||'愿望清单保存待核实'};}
  catch{return {ok:false,reason:'愿望清单保存待核实'};}
 }
 chrome?.storage?.onChanged?.addListener?.((changes,area)=>{
  if(area!=='local')return;
  for(const [k,v] of Object.entries(changes)){
   const m=/^pcg\.wishlist\.v1\.(road|egg)\.(.+)$/.exec(k);if(!m)continue;
   try{const s=decodeURIComponent(m[2]);if(scopeOK(s))update(m[1],s,v.newValue);}catch{}
  }
 });
 return {get,add:(kind,s,w)=>edit(kind,s,'add',w),remove:(kind,s,w)=>edit(kind,s,'remove',w),move:(kind,s,w,delta)=>edit(kind,s,'move',w,delta),
 subscribe(fn){if(typeof fn!=='function')return ()=>{};listeners.add(fn);return ()=>listeners.delete(fn);}};
}
const api={scope,entry,priority,familyRoot,completion,createService,createClient,bindBackground,LIMIT,...createClient(root.chrome)};
root.PCG_WISHLIST=Object.freeze(api);if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
