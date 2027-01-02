// 果子卡片只负责展示，开关继续使用原生 checkbox 触发已有授权流程。
(function (root) {
  'use strict';
  const patch=(node,html,keep)=>root.PCG_MON_VISUALS?.patchHTML?.(node,html,keep)??(node.innerHTML=html);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const berryMark='<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M10 7c-6-4-9 6-4 9 3 2 4 1 4 1s1 1 4-1c5-3 2-13-4-9Z"/><path d="M10 8c-1-4 1-6 5-6-1 4-3 5-5 5Z"/></svg>';
  const berryIcon=key=>{const html=root.PCG_MON_VISUALS?.gameIcon?.(key,berryMark,'pc-berry-item-icon');return html&&html!==berryMark?html:'';};
  const rendered=new WeakMap();
  const sections=['待处理','当前生效','已启用续吃','可用果子'];
  const priority=r=>r.blocked||r.selected&&!r.amount?0:r.remaining>0?1:r.selected?2:3;
  const quantity = value => Number(value || 0).toLocaleString('zh-CN');
  function remaining(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(sec / 3600) + ':' + String(Math.floor(sec / 60) % 60).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  }
  function controls(row,state) {
    if(!row.automatic)return '';
    const cfg=row.config||{duration:60,reserve:0}, off=!state.loaded||!state.scope||state.busy?' disabled':'';
    return `${row.blocked?`<div class="pc-berry-blocked"><button type="button" data-berry-reset="${escape(row.key)}" title="已确认实际库存与果效，解除暂停；30秒后才重新检查"${off}>核实后解除暂停</button></div>`:''}<details class="pc-berry-settings" data-pcg-key="berry-settings:${escape(row.key)}"><summary>${cfg.duration===60?'到期续吃':'保持 '+cfg.duration/60+' 小时'} · 保留 ×${quantity(cfg.reserve)}<span>设置</span></summary><div class="pc-berry-config"><label>续吃时长<select data-berry-duration="${escape(row.key)}" aria-label="${escape(row.name)}续吃时长"${off}>${Array.from({length:8},(_,i)=>{const v=(i+1)*60;return `<option value="${v}"${cfg.duration===v?' selected':''}>${i===0?'到期续吃':'保持 '+(i+1)+' 小时'}</option>`;}).join('')}</select></label><label>保留<input type="number" data-berry-reserve="${escape(row.key)}" aria-label="${escape(row.name)}保底库存" min="0" max="999999999" step="1" value="${cfg.reserve}"${off}></label></div></details>`;
  }
  function render(state) {
    const ordered=state.rows.slice().sort((a,b)=>priority(a)-priority(b)||String(a.family||'').localeCompare(String(b.family||'')));
    let section=-1;
    return ordered.map(row => {const p=priority(row),heading=p!==section?`<h3 class="pc-berry-group" data-pcg-key="berry-group:${p}">${sections[p]}</h3>`:'';section=p;return heading+`<article data-pcg-key="berry:${escape(row.key)}" class="pc-berry-row${row.selected ? ' selected' : ''}">
      <input class="pc-berry-switch" type="checkbox" data-berry="${escape(row.key)}"${row.selected ? ' checked' : ''}${!row.automatic || !state.loaded || !state.scope ? ' disabled' : ''} aria-label="自动续吃${escape(row.name)}" role="switch">
      <span class="pc-berry-info"><span class="pc-berry-heading"><span class="pc-berry-title">${berryIcon(row.key)}<strong>${escape(row.name)}</strong></span><span class="pc-berry-stock" title="当前背包库存">×${quantity(row.amount)}</span></span>
      <span class="pc-berry-effect">${escape(row.effect)}</span>
      ${row.other ? `<span class="pc-berry-other">另一背包 ×${quantity(row.other)}（仅展示）</span>` : ''}
      <span class="pc-berry-meta"><span class="pc-berry-state" data-active="${!!row.remaining}">${escape(row.status)}</span>
      ${row.remaining ? `<span class="pc-berry-timer">剩余 ${remaining(row.remaining)}</span>` : row.minutes ? `<span class="pc-berry-duration">每颗 ${row.minutes} 分钟</span>` : ''}</span></span>
      ${controls(row,state)}</article>`;}).join('') || '<div class="pc-berry-empty">暂无可用于路闪的果子，获得后会自动显示。</div>';
  }
  function update(list,state){
    // 续吃检测独立运行；不可见的卡片不逐秒生成图标、配置选项和倒计时 DOM。
    if(root.document?.hidden||list.closest?.('[hidden]'))return;
    const html=render(state), focused=root.document?.activeElement;
    if (focused && (focused.dataset?.berryDuration || focused.dataset?.berryReserve) && list.contains?.(focused)) return;
    if(rendered.get(list)===html||list.innerHTML===html)return;
    const scroll=list.scrollTop,key=focused?.dataset?.berry;patch(list,html);rendered.set(list,html);list.scrollTop=scroll;
    if(key&&root.PCG_BERRIES.catalog[key])list.querySelector?.(`input[data-berry="${key}"]`)?.focus?.({preventScroll:true});
  }
  function bind($, auto, changed) {
    $('pc-berry-list').onchange=e=>{
      const d=e.target?.dataset||{}, v=e.target?.value;
      if(d.berry&&auto.select(d.berry,e.target.checked)||d.berryDuration&&auto.configure(d.berryDuration,{duration:Number(v)})||
        d.berryReserve&&v!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=0&&auto.configure(d.berryReserve,{reserve:Number(v)}))changed();
    };
    $('pc-berry-list').onclick=e=>{const key=e.target?.dataset?.berryReset;if(key){const result=auto.reset(key,e.isTrusted===true);if(result&&typeof result.then==='function')result.then(()=>changed());else if(result)changed();}};
    const go=$('pc-berry-go-bag');if(go)go.onclick=e=>{
      if(!e.isTrusted||go.hidden||root.PCG_MAP_ACTIONS?.hasModal?.())return;
      const doc=root.document,ready=el=>el&&!el.disabled&&!el.hidden&&el.getClientRects().length;
      if(!doc.querySelector('#screen-adventure.active')){
        const side=doc.querySelector('#side [data-screen="adventure"]'),link=ready(side)?side:doc.querySelector('#tabs [data-screen="adventure"]');if(ready(link))link.click();
      }
      if(doc.querySelector('#screen-adventure.active')){const fold=doc.querySelector('#bag-panel.folded .zone-head');if(ready(fold))fold.click();}
    };
    $('pc-berry-stop').onclick=()=>{auto.clear();changed();};
  }
  root.PCG_BERRY_UI = { render, remaining, update, bind };
})(typeof window !== 'undefined' ? window : globalThis);
