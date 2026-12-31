// 辅助策略只记录一次明确确认的名单安排，不保存自动授权；未决记录只能核对、不能重发。
(function(root){
'use strict';
const uid=x=>typeof x==='string'&&x.length>0&&x.length<=128;
const scope=x=>uid(x)&&/^[^:|\s]+:[^:|\s]+\|[^|\s]+$/.test(x);
const ints=x=>Number.isSafeInteger(x)&&x>=0;
const list=(x,max)=>Array.isArray(x)&&x.length<=max&&x.every(uid)&&new Set(x).size===x.length;
const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>x===b[i]);
const setEq=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every(x=>b.includes(x));
const diff=(a,b)=>a.filter(x=>!b.includes(x));
const roster=x=>x&&list(x.guests,4)&&list(x.supports,2)&&list([...x.guests,...x.supports],6);
const member=x=>x&&uid(x.uid)&&ints(x.id)&&x.id>0&&(x.shiny===undefined||typeof x.shiny==='boolean')&&(x.rank===undefined||ints(x.rank)&&x.rank<=6);
function validPlan(p){
 if(!p||!scope(p.scope)||!roster(p)||!roster({guests:p.beforeGuests,supports:p.beforeSupports})||!list(p.training,128)||!list(p.parents,128)||!list(p.replaceSupports,2))return false;
 if(!setEq(diff(p.beforeSupports,p.supports),p.replaceSupports)||diff(p.beforeSupports,p.supports).length>1||diff(p.supports,p.beforeSupports).length>1||
  diff(p.beforeGuests,p.guests).some(u=>!p.training.includes(u)||p.parents.includes(u))||diff(p.guests,p.beforeGuests).some(u=>!p.training.includes(u)||p.beforeSupports.includes(u))||p.supports.some(u=>p.beforeGuests.includes(u)))return false;
 if(p.wishProof!==undefined&&(!p.wishProof||!ints(p.wishProof.wishes)||!ints(p.wishProof.wishAt)))return false;
 if(p.allowBreedingRisk!==undefined&&typeof p.allowBreedingRisk!=='boolean')return false;
 if(p.members!==undefined&&(!Array.isArray(p.members)||p.members.length>12||!p.members.every(member)||!list(p.members.map(m=>m.uid),12)||p.members.some(m=>![...p.guests,...p.supports,...p.beforeGuests,...p.beforeSupports].includes(m.uid))))return false;
 return true;
}
function validStep(s){
 if(!s||!['add','remove','swap'].includes(s.kind)||!['guest','support'].includes(s.role)||!uid(s.uid)||(s.kind==='swap'?!uid(s.out)||s.out===s.uid:s.out!=null)||!roster(s.before)||!roster(s.after))return false;
 const k=s.role==='guest'?'guests':'supports',other=k==='guests'?'supports':'guests',before=s.before[k],after=s.after[k];
 if(!same(s.before[other],s.after[other]))return false;
 return s.kind==='add'?!before.includes(s.uid)&&!s.before[other].includes(s.uid)&&same(after,[...before,s.uid]):
  s.kind==='remove'?before.includes(s.uid)&&same(after,before.filter(u=>u!==s.uid)):
   before.includes(s.out)&&!before.includes(s.uid)&&!s.before[other].includes(s.uid)&&same(after,before.map(u=>u===s.out?s.uid:u));
}
// 持久未决记录不含存档正文；每一步先落本地账本，再只允许调用一次原生入口。
function validRecord(r,s){
 return !!r&&r.v===1&&scope(s)&&r.scope===s&&uid(r.token)&&ints(r.at)&&validStep(r.step);
}
const api={uid,scope,list,roster,validPlan,validStep,validRecord,same,setEq,diff,key:s=>'pcg.nurseryStrategy.pending.v1:'+encodeURIComponent(s)};
root.PCG_NURSERY_STRATEGY_SESSION=Object.freeze(api);
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
