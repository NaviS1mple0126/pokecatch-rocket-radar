// 培育屋策略的共享纯计算：沙盒核实资格及上限，界面可按同一基准即时更新等级，不写游戏存档。
(function(root){
'use strict';
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const valid=r=>r&&typeof r.uid==='string'&&r.uid&&int(r.level,1,100)&&int(r.cap,1,100)&&int(r.after,1,100)&&r.gain===r.after-r.level&&r.gain>=0&&
  (r.target===null||int(r.target,1,100))&&typeof r.current==='boolean'&&typeof r.protected==='boolean';
function recommend(basis,slots,parentKnown,dittoActive,method,amount) {
  if(!Array.isArray(basis)||!int(slots,1,4)||!['graduate','gain'].includes(method)||basis.some(r=>!valid(r))||new Set(basis.map(r=>r.uid)).size!==basis.length)return null;
  const current=basis.filter(r=>r.current);
  if(current.length>slots)return null;
  const tally=members=>{
    const selected=new Set(members.map(m=>m.uid));
    return {members,graduates:members.filter(m=>m.graduates).length,gain:members.reduce((n,m)=>n+m.gain,0),
      swaps:current.filter(m=>!selected.has(m.uid)).length,additions:members.filter(m=>!m.current).length,
      keep:current.filter(m=>selected.has(m.uid)).map(m=>m.uid),
      breedingRisk:{dittoActive,added:dittoActive===true?members.filter(m=>!m.current&&!m.declaredParent&&m.canLay!==false).map(m=>m.uid):[],
        existing:dittoActive===true?members.filter(m=>m.current&&!m.declaredParent&&m.canLay!==false).map(m=>m.uid):[],
        unknown:dittoActive===null||members.some(m=>m.canLay===null)}};
  };
  if(parentKnown!==true||!(amount===undefined?basis.some(r=>r.gain>0):amount>0))return tally(current);
  // 当前唯一形态冲突本应由原生保证，一旦存档异常不建议任何撤换。
  const currentGroups=current.map(r=>r.singleGroup).filter(Boolean);
  if(new Set(currentGroups).size!==currentGroups.length)return tally(current);
  const fixed=current.filter(r=>r.protected);
  const pool=basis.filter(r=>r.current?!r.protected:r.eligible===true&&!r.protected&&r.target!==null&&r.level<r.target&&r.gain>0);
  const byOrder=(a,b)=>(a.order??128)-(b.order??128)||a.uid.localeCompare(b.uid);
  pool.sort((a,b)=>method==='graduate'?
    Number(b.graduates)-Number(a.graduates)||Number(b.current)-Number(a.current)||b.gain-a.gain||byOrder(a,b):
    b.gain-a.gain||Number(b.current)-Number(a.current)||Number(b.graduates)-Number(a.graduates)||byOrder(a,b));
  const chosen=fixed.slice(),groups=new Set(fixed.map(r=>r.singleGroup).filter(Boolean));
  for(const r of pool){
    if(chosen.length>=slots)break;
    if(r.singleGroup&&groups.has(r.singleGroup))continue;
    chosen.push(r);if(r.singleGroup)groups.add(r.singleGroup);
  }
  return tally([...current.filter(r=>chosen.some(c=>c.uid===r.uid)),...chosen.filter(r=>!r.current)]);
}
// levels 是完整的 UID -> 实时等级/成员快照映射，不接受身份改变或缺失；资格变化须重新核对原生。
function refreshBasis(basis,levels,amount){
  if(!Array.isArray(basis)||!int(amount,0,100)||basis.some(r=>!valid(r)))return null;
  const map=levels&&typeof levels.get==='function'&&typeof levels.has==='function'?levels:Array.isArray(levels)?new Map(levels.map(r=>[r.uid,r])):levels&&typeof levels==='object'?new Map(Object.entries(levels)):null;
  if(!map)return null;
  const updated=basis.map(r=>{
    const source=map.get(r.uid),level=typeof source==='number'?source:source?.level;
    if(!int(level,1,100)||source&&typeof source==='object'&&(['id','reg','rank','lent'].some(k=>Object.hasOwn(source,k)&&source[k]!==r[k])))return null;
    const after=r.lent?level:Math.max(level,Math.min(r.cap,level+amount));
    return {...r,level,after,gain:after-level,graduates:r.target!==null&&level<r.target&&after>=r.target};
  });
  return updated.some(r=>!r)?null:updated;
}
const api={recommend,refreshBasis};root.PCG_NURSERY_STRATEGY_PLAN=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
