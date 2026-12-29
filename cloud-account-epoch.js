// MAIN 内的短命授权世代；只观察原生公开对象/回调，不调用认证或云保存。
// Cloud.on 不提供认证事件类型，普通状态通知不等于换号。同 ID 新对象单独分类。
(function(root){
'use strict';
function create({getNamespace,onChange=()=>{}}){
 let last=null,cloud=null,unsubscribe=null,epoch=0,disposed=false;
 const primitive=x=>typeof x==='string'||typeof x==='number'&&Number.isFinite(x)?x:null;
 function read(){
  try{
   const ns=getNamespace(),game=ns?.Game,c=ns?.Cloud??null,save=game?.S??null,u=c?.user??null;
   return {cloud:c,user:u,owner:primitive(u?.id),save,trainer:primitive(save?.trainer?.id),since:primitive(save?.trainer?.since)};
  }catch{return {cloud:null,user:null,owner:null,save:null,trainer:null,since:null};}
 }
 function watch(c){
  if(c===cloud)return;
  try{unsubscribe?.();}catch{}unsubscribe=null;cloud=c;
  if(typeof c?.on!=='function')return;
  const target=c;
  try{const off=c.on(()=>{if(!disposed&&cloud===target)sync()});if(typeof off==='function')unsubscribe=off;}catch{}
 }
 function sync(){
  if(disposed)return epoch;
  const next=read(),previous=last;last=next;
  const change=previous&&{
   cloudChanged:previous.cloud!==next.cloud,
   ownerChanged:previous.owner!==next.owner,
   sessionRefChanged:previous.user!==next.user,
   saveChanged:previous.save!==next.save||previous.trainer!==next.trainer||previous.since!==next.since
  };
  if(change&&Object.values(change).some(Boolean)){
   epoch++;
   // 只传布尔变化类别/整数世代。具体云 ID、用户对象与存档引用不离开本闭包。
   try{onChange(Object.freeze({...change,epoch}));}catch{}
  }
  watch(next.cloud);return epoch;
 }
 function dispose(){
  if(disposed)return;disposed=true;
  try{unsubscribe?.();}catch{}unsubscribe=null;cloud=last=null;
 }
 return Object.freeze({sync,dispose,get epoch(){return epoch;}});
}
const api=Object.freeze({create});root.PCG_CLOUD_ACCOUNT_EPOCH=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis==='undefined'?this:globalThis);
