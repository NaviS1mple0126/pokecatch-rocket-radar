// Native current individual detail card -> exact species/form theoretical ranking.
// Rendered art proves exact form; only a trusted native roster click and new card can prove its origin UID.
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
  // 直接使用原生属性徽章色；按 WCAG 对比度选文字色，不统一压暗原生底色。
  function rankPalette(color){
    const accent=/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(color||'')?color:'#aab5c9';
    const luminance=hex=>{let raw=hex.slice(1);if(raw.length===3)raw=[...raw].map(x=>x+x).join('');
      const rgb=raw.match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
      return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
    const l=luminance(accent),contrast=x=>{const y=luminance(x);return (Math.max(l,y)+.05)/(Math.min(l,y)+.05);};
    const ink=contrast('#211a2c')>=4.5?'#211a2c':contrast('#ffffff')>=4.5?'#ffffff':'#000000';
    const highlight=['#ffe2a0','#360c31',ink,'#ffffff','#000000'].find(x=>contrast(x)>=4.5)||ink;
    return {accent,ink,highlight};
  }
  function markup(species,reason='当前形态暂无可核实榜单',colors=new Map()){
    if(!species||!species.types?.length)return '<span class="pcg-rank-detail-note" role="status">'+esc(reason)+'</span>';
    const rank=(r,mode)=>{const n=mode==='power'?r.powerRank:r.combinedRank,score=mode==='power'?r.powerScore:r.combinedScore,name=mode==='power'?'威力':'综合',label=esc(r.label+'系'+name);
      const metric='<span class="pcg-rank-detail-metric">'+name+'</span>';
      if(!Number.isSafeInteger(n)||n<1||!Number.isFinite(score))return '<span class="pcg-rank-detail-missing" aria-label="'+label+'暂无">'+metric+'<span>暂无</span></span>';
      return '<button type="button" class="pcg-rank-detail-chip" data-rank-mode="'+mode+'" data-rank-type="'+esc(r.type)+'" title="'+label+'第'+n+'名 · 理论分 '+score.toFixed(1)+' · 点击打开实力榜" aria-label="'+label+'第'+n+'名，打开理论实力榜">'+metric+'<b>第'+n+'名</b></button>';};
    // 仅当原生属性徽章颜色齐全且互异，才按上方徽章顺序省略重复属性名。
    const colorOf=r=>{let v=colors.get(r.type);if(!/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(v||''))return null;
      v=v.toLowerCase();return v.length===4?'#'+[...v.slice(1)].map(c=>c+c).join(''):v;};
    const nativeOrder=[...colors.keys()],colorsReady=species.types.every(r=>colorOf(r)&&nativeOrder.includes(r.type));
    const compact=colorsReady&&new Set(species.types.map(colorOf)).size===species.types.length;
    const ordered=compact?[...species.types].sort((a,b)=>nativeOrder.indexOf(a.type)-nativeOrder.indexOf(b.type)):species.types;
    const row=r=>{const {accent,ink,highlight}=rankPalette(colors.get(r.type)),style=' style="--pcg-rank-accent:'+accent+';--pcg-rank-ink:'+ink+';--pcg-rank-highlight:'+highlight+'"';
      return '<div class="pcg-rank-detail-row" role="group" aria-label="'+esc(r.label)+'属性排名"'+style+'>'+(compact?'':'<span class="pcg-rank-detail-type">'+esc(r.label)+'</span>')+rank(r,'power')+rank(r,'combined')+'</div>';};
    const typeWidth=Math.min(5.2,Math.max(2.1,...species.types.map(r=>Array.from(String(r.label??'')).length+.8))).toFixed(1);
    return '<div class="pcg-rank-detail-matrix" role="group" aria-label="理论属性排名" data-compact="'+compact+'" style="--pcg-rank-type-width:'+typeWidth+'em">'+ordered.map(row).join('')+'</div>';
  }
  function bind(openRank,{doc=root.document,scopeReader=readScope,origin=root.location?.origin,openNature}={}){
    let panel=null,active=null,observer=null,observed=null,timer=null,last='',disposed=false,originProof=null,clickSeq=0,note='';
    const forget=()=>{panel?.remove?.();panel=active=null;last='';note='';};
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
    // Game's PC/team handlers call UI.monDetail(data-uid); its modal queue mounts
    // on a promise turn after the native event handler.
    // No function wrapping and no guessing UID from sprite/name. A swipe or other
    // opening path with no trustworthy new-card provenance falls back to the exact form picker.
    function rosterClick(e){
      if(typeof openNature!=='function'||e?.isTrusted!==true||e.button!==0)return;
      const seq=++clickSeq,cell=e.target?.closest?.('#pc-grid .pc-cell[data-uid]:not(.ug-out), #team-slots .slot.filled[data-uid], #team-mini .slot.filled[data-uid]');
      if(!cell||cell.isConnected===false||e.target?.closest?.('.tip-host'))return;
      originProof=null;
      const uid=cell.getAttribute?.('data-uid')??cell.dataset?.uid,scope=scopeReader()||'',before=current(doc,origin)?.card;
      if(typeof uid!=='string'||!uid||uid.length>128||!scope||before)return;
      // Chromium may drain microtasks between capture and target listeners on a
      // trusted event. A single next task permits the game's modal Promise to mount.
      // Never keep trying, and invalidate the pending proof on any intervening click.
      const bindNewCard=()=>{
        if(disposed||seq!==clickSeq||scopeReader()!==scope)return;
        const found=current(doc,origin);
        if(found&&found.id!==null&&found.card!==before){originProof={card:found.card,scope,id:found.id,uid};pulse();}
      };
      if(typeof root.setTimeout==='function')root.setTimeout(bindNewCard,0);
      else Promise.resolve().then(()=>Promise.resolve()).then(bindNewCard);
    }
    function pulse(){
      if(disposed)return;
      observe();
      const found=current(doc,origin);
      if(!found){forget();originProof=null;return;}
      const scope=scopeReader()||'',id=found.id,rank=scope&&id!==null?root.PCG_RANKING?.speciesRanks?.(id):null;
      if(active&&(active.card!==found.card||active.id!==id||active.scope!==scope))note='';
      if(originProof&&(originProof.card!==found.card||originProof.id!==id||originProof.scope!==scope))originProof=null;
      if(!panel||active?.card!==found.card||active?.badges!==found.badges||panel.isConnected!==true){
        forget();
        if(typeof doc.createElement!=='function'||typeof found.badges.after!=='function')return;
        // Remove only stale copies of our own section in this exact card.
        for(const stale of found.card.querySelectorAll(':scope > .dc-top > .dc-id > .'+blockClass))stale.remove?.();
        panel=doc.createElement('div');panel.className=blockClass;
        panel.setAttribute('role','group');panel.setAttribute('aria-label','火箭队理论实力榜');
        found.badges.after(panel);
        panel.onclick=click;
        panel.onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&(e.target.closest?.('.pcg-rank-detail-chip')||e.target.closest?.('.pcg-rank-nature-chip')))e.stopPropagation?.();};
      }
      active={...found,scope};
      const next=markup(rank,!scope?'实时账号待核实':id===null?'当前形态待核实':'该形态暂无可核实榜单',typeColors(found.badges))+
        (typeof openNature==='function'&&scope&&id!==null?'<button type="button" class="pcg-rank-nature-chip" data-nature-source="'+(originProof?.card===found.card&&originProof.scope===scope&&originProof.id===id?'uid':'species')+'" title="查看性格建议，不消耗方块">性格预测 ›</button>':'')+
        (note?'<small class="pcg-rank-nature-note" role="status">'+esc(note)+'</small>':'');
      if(next!==last){panel.innerHTML=next;last=next;}
    }
    function click(e){
      if(e?.isTrusted===false)return;
      const nature=e.target?.closest?.('.pcg-rank-nature-chip'),button=nature||e.target?.closest?.('.pcg-rank-detail-chip');
      if(!button||!panel?.contains?.(button))return;
      e.preventDefault?.();e.stopPropagation?.();
      const found=current(doc,origin),scope=scopeReader()||'',type=button.dataset?.rankType,mode=button.dataset?.rankMode;
      if(!found||!active||found.card!==active.card||found.badges!==active.badges||found.id!==active.id||!scope||active.scope!==scope){pulse();if(nature&&panel){note='个体或账号已变化，请重新点击。';pulse();}return;}
      if(nature){
        const uid=originProof?.card===found.card&&originProof.scope===scope&&originProof.id===found.id?originProof.uid:undefined;
        const r=root.PCG_RANKING?.natureTarget?.({scope,id:found.id,uid});
        if(!r?.target){note=r?.reason||'当前个体暂不可读取';pulse();return;}
        // Re-check the exact card after the bridge read. Never dismiss or open a different modal.
        if(current(doc,origin)?.card!==found.card||scopeReader()!==scope){note='个体或账号已变化，请重新点击。';pulse();return;}
        if(openNature?.(r.target)!==true){note='性格培养正在运行或页面未就绪，请稍后重试。';pulse();return;}
        note='';
        // Native detail's own close button only dismisses this read-only card.
        // Leave any other modal untouched, including dialogs opened after the click.
        if(current(doc,origin)?.card===found.card){
          const modal=found.card.closest?.('.modal.dexcard-modal.mon-modal'),parent=modal?.parentElement;
          const only=parent?.id==='modal-root'&&Array.from(parent.children||[]).filter(x=>x.classList?.contains('modal')).length===1;
          const buttons=found.card.querySelectorAll?.(':scope > .dc-head > .dc-sum > .dc-x')||[];
          if(only&&buttons.length===1&&typeof buttons[0].click==='function')buttons[0].click();
          else {note='已打开性格预测；若详情挡住侧栏，请关闭精灵详情。';pulse();}
        }
        return;
      }
      if(!['power','combined'].includes(mode))return;
      const rank=root.PCG_RANKING?.speciesRanks?.(found.id)?.types.find(r=>r.type===type);
      if(!rank||!Number.isSafeInteger(mode==='power'?rank.powerRank:rank.combinedRank)){pulse();return;}
      if(typeof openRank==='function')openRank({id:found.id,type,mode,scope});
    }
    function dispose(){
      disposed=true;observer?.disconnect();if(timer!==null)root.clearTimeout?.(timer);timer=null;forget();
      doc?.removeEventListener?.('visibilitychange',schedule);doc?.removeEventListener?.('click',rosterClick,true);
    }
    doc?.addEventListener?.('visibilitychange',schedule);doc?.addEventListener?.('click',rosterClick,true);
    pulse();return {pulse,dispose};
  }
  const api={artId,current,markup,rankPalette,bind};root.PCG_RANK_DETAIL=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
