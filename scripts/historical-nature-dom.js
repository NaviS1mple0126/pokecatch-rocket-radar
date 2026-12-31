// 历史塔商店 DOM 夹具：仅将原生 render 输出内的真实按钮投影到惰性 DOM。
// onclick 由原生 render 注册；不构造支付处理器、不替换 Game/Tower/商城网络或 App 导航。
'use strict';
const natureDOM=(()=>{
 const prior=inertDocument;let rows=[],root=null,active=false;
 function select(q){
  const find=[...q.matchAll(/\[data-([a-z-]+)(?:="([^"]+)")?\]/g)];
  if(!find.length)return [];
  if(q.includes('#screen-tower.active')&&T.App.current!=='tower')return [];
  return rows.filter(row=>find.every(([,k,v])=>Object.hasOwn(row.dataset,k.replace(/-([a-z])/g,(_,c)=>c.toUpperCase()))&&(v===undefined||row.dataset[k.replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]===v))&&(!q.endsWith('.on')||row.classList.contains('on')));
 }
 inertDocument=()=>{
  const blank=prior();root={querySelectorAll:select,querySelector:()=>null,scrollLeft:0};
  const visual=new Proxy(blank,{get:(t,k)=>k==='querySelector'?(q=>q==='#tower-root'?root:q==='.modal'?null:visual):['parentElement','lastChild','firstChild','firstElementChild','lastElementChild'].includes(k)?visual:t[k]});return visual;
 };
 function activate(){
  if(active)return;active=true;const morph=T.UI.morph;
  T.UI.morph=(node,html,...rest)=>{
   if(node!==root)return morph(node,html,...rest);
   rows=[];for(const m of html.matchAll(/<button\b([^>]+)>([\s\S]*?)<\/button>/g)){
    const attrs=m[1],dataset={};
    for(const [,k,v] of attrs.matchAll(/\bdata-([a-z-]+)="([^"]*)"/g))dataset[k.replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=v;
    if(!Object.keys(dataset).some(k=>['twTab','twQ','twBuy'].includes(k)))continue;
    const classes=(attrs.match(/\bclass="([^"]*)"/)?.[1]||'').split(/\s+/);
    const el={dataset,textContent:m[2].replace(/<[^>]*>/g,'').trim(),isConnected:true,hidden:false,disabled:/\bdisabled\b/.test(attrs),classList:{contains:k=>classes.includes(k)},click(){try{this.onclick()}catch(e){globalThis.natureClickError=e.stack;throw e}},closest:()=>({querySelector:()=>null})};
    rows.push(el);
   }
  };
  // 视觉效果无 DOM；保留 App.refresh、实际原生 render 及钱包/保存。
  T.Screens.adventure.refreshTeam=()=>{};for(const k of ['lbBind','toast','tween'])T.UI[k]=()=>{};
  const base=document.querySelectorAll;document.querySelectorAll=q=>q.includes('#screen-tower.active')?select(q):base(q);
 }
 return {activate,select};
})();
