// Native current individual detail card -> exact species/form theoretical ranking.
// Read only the rendered hero sprite, never the base-number header, localized name or private roster.
(function(root){
  'use strict';
  const origins=new Set(['https://pokecatch-online.app','https://pokecatch-online.netlify.app','https://pokecatch-online.pages.dev']);
  const selector='#modal-root.open > .modal.dexcard-modal.mon-modal > .modal-body > .dexcard.v2.mon-card';
  // Native individual card markup: .dc-id contains .genus, .badges, then .dc-facts.
  const badgesSelector=':scope > .dc-top > .dc-id > .badges';
  const artSelector=':scope > .dc-top > .dc-hero > .w > img.art';
  const blockClass='pcg-rank-detail-link';
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function artId(src,base,origin){
    if(typeof src!=='string'||!src||!origins.has(origin))return null;
    try{
      const baseUrl=new URL(base),url=new URL(src,baseUrl);
      // The game sets its canonical CDN as document base on the authorized mirrors.
      if(!origins.has(url.origin)||url.origin!==origin&&(url.origin!=='https://pokecatch-online.app'||baseUrl.origin!==url.origin)||
        url.username||url.password||url.hash||url.search&&!/^\?(?:i|r)=\d+$/.test(url.search))return null;
      const m=/^\/assets\/pokemon\/(?:[1-9]\d*\.png|shiny\/[1-9]\d*\.png|art\/(?:shiny\/)?(?:still\/[1-9]\d*\.png|[1-9]\d*\.gif)|anim\/[1-9]\d*\.gif)$/.exec(url.pathname);
      if(!m)return null;
      const id=Number(url.pathname.match(/\/(\d+)\.(?:gif|png)$/)?.[1]);
      return Number.isSafeInteger(id)&&id>0?id:null;
    }catch{return null;}
  }
  function current(doc=root.document,origin=root.location?.origin){
    if(!doc?.querySelectorAll||doc.hidden===true||!origins.has(origin))return null;
    const cards=[...doc.querySelectorAll(selector)];
    if(cards.length!==1)return null;
    const card=cards[0],top=card.querySelector?.(':scope > .dc-top');
    if(card.hidden||card.isConnected!==true||!card.getClientRects?.().length||!top)return null;
    const badgeRows=[...card.querySelectorAll(badgesSelector)];
    if(badgeRows.length!==1)return null;
    const badges=badgeRows[0],images=[...card.querySelectorAll(artSelector)];
    if(images.length!==1)return {card,badges,id:null};
    const img=images[0],base=doc.baseURI||origin+'/';
    let id=img.getAttribute?.('srcset')?null:artId(img.getAttribute?.('src'),base,origin);
    // Native art is not srcset-based; if the resolved resource disagrees, fail closed.
    if(id!==null&&img.currentSrc&&artId(img.currentSrc,base,origin)!==id)id=null;
    // Native family tree can additionally expose exact current form; reject inconsistencies.
    const active=[...card.querySelectorAll(':scope > .fam-sec .evo.cur[data-evo]')];
    if(id!==null&&active.some(el=>el.getAttribute?.('data-evo')!==String(id)))id=null;
    return {card,badges,id};
  }
  function readScope(){
    try{
      const nav=root.PCG_NATIVE_NAVIGATION;
      if(nav?.available?.()!==true)return '';
      const live=root.PCG_BERRIES?.scope(nav.read()),saved=root.PCG_BERRIES?.scope(root.PCG_SAVE?.read());
      return live&&saved===live?live:'';
    }catch{return '';}
  }
  function typeColors(badges){
    const colors=new Map();
    for(const badge of badges.querySelectorAll?.(':scope > .type[data-type]')||[]){
      const type=badge.getAttribute?.('data-type'),color=badge.style?.getPropertyValue?.('--tc')?.trim();
      if(type&&/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(color||''))colors.set(type,color);
    }
    return colors;
  }
  function markup(species,reason='当前形态暂无可核实榜单',colors=new Map()){
    const title='<small class="pcg-rank-detail-title" title="使用已打包历史游戏资料；不是当前个体实战数值">理论 Lv.100</small>';
    if(!species||!species.types?.length)return title+'<span class="pcg-rank-detail-note" role="status">'+esc(reason)+'</span>';
    const rank=(r,mode)=>{const n=mode==='power'?r.powerRank:r.combinedRank,score=mode==='power'?r.powerScore:r.combinedScore,name=mode==='power'?'威力':'综合',label=esc(r.label+'系'+name);
      if(!Number.isSafeInteger(n)||n<1||!Number.isFinite(score))return '<span class="pcg-rank-detail-missing">'+label+' 暂无</span>';
      const color=colors.get(r.type),style=/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(color||'')?' style="--pcg-rank-accent:'+color+'"':'';
      return '<button type="button" class="pcg-rank-detail-chip"'+style+' data-rank-mode="'+mode+'" data-rank-type="'+esc(r.type)+'" title="'+label+'第'+n+'名 · 理论分 '+score.toFixed(1)+' · 点击打开实力榜" aria-label="'+label+'第'+n+'名，打开理论实力榜">'+label+' <b>#'+n+'</b></button>';};
    return title+species.types.map(r=>'<span class="pcg-rank-detail-row">'+rank(r,'power')+rank(r,'combined')+'</span>').join('');
  }
  function bind(openRank,{doc=root.document,scopeReader=readScope,origin=root.location?.origin}={}){
    let panel=null,active=null,observer=null,observed=null,timer=null,last='',disposed=false;
    const forget=()=>{panel?.remove?.();panel=active=null;last='';};
    function observe(){
      if(!root.MutationObserver||!doc?.getElementById)return;
      const modal=doc.getElementById('modal-root');
      if(modal===observed)return;
      observer?.disconnect();observed=modal;
      if(!modal)return;
      observer=new root.MutationObserver(records=>{
        if(records.some(r=>r.target===modal||r.type==='childList'&&!panel?.contains?.(r.target)||
          r.type==='attributes'&&(r.target===active?.card||r.attributeName==='src'&&r.target.matches?.('img.art'))))schedule();
      });
      observer.observe(modal,{subtree:true,childList:true,attributes:true,attributeFilter:['class','src','hidden']});
    }
    function schedule(){
      if(disposed||timer!==null)return;
      if(typeof root.setTimeout!=='function'){pulse();return;}
      timer=root.setTimeout(()=>{timer=null;pulse();},20);
    }
    function pulse(){
      if(disposed)return;
      observe();
      const found=current(doc,origin);
      if(!found){forget();return;}
      const scope=scopeReader()||'',id=found.id,rank=scope&&id!==null?root.PCG_RANKING?.speciesRanks?.(id):null;
      if(!panel||active?.card!==found.card||active?.badges!==found.badges||panel.isConnected!==true){
        forget();
        if(typeof doc.createElement!=='function'||typeof found.badges.after!=='function')return;
        // Remove only stale copies of our own section in this exact card.
        for(const stale of found.card.querySelectorAll(':scope > .dc-top > .dc-id > .'+blockClass))stale.remove?.();
        panel=doc.createElement('div');panel.className=blockClass;
        panel.setAttribute('role','group');panel.setAttribute('aria-label','火箭队理论实力榜');
        found.badges.after(panel);
        panel.onclick=click;
        panel.onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target.closest?.('.pcg-rank-detail-chip'))e.stopPropagation?.();};
      }
      active={...found,scope};
      const next=markup(rank,!scope?'实时账号待核实':id===null?'当前形态待核实':'该形态暂无可核实榜单',typeColors(found.badges));
      if(next!==last){panel.innerHTML=next;last=next;}
    }
    function click(e){
      const button=e.target?.closest?.('.pcg-rank-detail-chip');
      if(!button||!panel?.contains?.(button))return;
      e.preventDefault?.();e.stopPropagation?.();
      // Recheck both the exact current native card/form and account at the time of the click.
      const found=current(doc,origin),scope=scopeReader()||'',type=button.dataset?.rankType,mode=button.dataset?.rankMode;
      if(!found||!active||found.card!==active.card||found.badges!==active.badges||found.id!==active.id||!scope||active.scope!==scope||!['power','combined'].includes(mode)){pulse();return;}
      const rank=root.PCG_RANKING?.speciesRanks?.(found.id)?.types.find(r=>r.type===type);
      if(!rank||!Number.isSafeInteger(mode==='power'?rank.powerRank:rank.combinedRank)){pulse();return;}
      if(typeof openRank==='function')openRank({id:found.id,type,mode,scope});
    }
    function dispose(){
      disposed=true;observer?.disconnect();if(timer!==null)root.clearTimeout?.(timer);timer=null;forget();
      doc?.removeEventListener?.('visibilitychange',schedule);
    }
    doc?.addEventListener?.('visibilitychange',schedule);
    pulse();return {pulse,dispose};
  }
  const api={artId,current,markup,bind};root.PCG_RANK_DETAIL=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
