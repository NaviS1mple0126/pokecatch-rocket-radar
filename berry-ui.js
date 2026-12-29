// 果子卡片只负责展示，开关继续使用原生 checkbox 触发已有授权流程。
(function (root) {
  'use strict';
  const patch=(node,html,keep)=>root.PCG_MON_VISUALS?.patchHTML?.(node,html,keep)??(node.innerHTML=html);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const berryMark='<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M10 7c-6-4-9 6-4 9 3 2 4 1 4 1s1 1 4-1c5-3 2-13-4-9Z"/><path d="M10 8c-1-4 1-6 5-6-1 4-3 5-5 5Z"/></svg>';
  const berryIcon=key=>{const html=root.PCG_MON_VISUALS?.gameIcon?.(key,berryMark,'pc-berry-item-icon');return html&&html!==berryMark?html:'';};
  const rendered=new WeakMap(), views=new WeakMap();
  const matches=(r,filter)=>filter==='active'?r.remaining>0:filter==='soon'?r.remaining>0&&r.remaining<=1800000:filter==='selected'?r.selected:filter==='blocked'?r.blocked||(r.selected&&!r.amount):true;
  const visibleRows=(rows,view)=>rows.filter(row=>matches(row,view?.filter)&&(!view?.query||[row.name,row.effect,row.key].some(x=>String(x||'').toLowerCase().includes(view.query))));
  const priority=r=>r.blocked||r.selected&&!r.amount?0:r.selected?1:r.remaining>0?2:3;
  const quantity = value => Number(value || 0).toLocaleString('zh-CN');
  function remaining(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(sec / 3600) + ':' + String(Math.floor(sec / 60) % 60).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  }
  function controls(row,state) {
    if(!row.automatic)return '';
    const cfg=row.config||{duration:60,reserve:0}, off=!state.loaded||!state.scope||state.busy?' disabled':'';
    return `<div class="pc-berry-config"><label>续吃时长<select data-berry-duration="${escape(row.key)}" aria-label="${escape(row.name)}续吃时长"${off}>${Array.from({length:8},(_,i)=>{const v=(i+1)*60;return `<option value="${v}"${cfg.duration===v?' selected':''}>${i===0?'到期续吃':'保持 '+(i+1)+' 小时'}</option>`;}).join('')}</select></label><label>保留<input type="number" data-berry-reserve="${escape(row.key)}" aria-label="${escape(row.name)}保底库存" min="0" max="999999999" step="1" value="${cfg.reserve}"${off}></label>${row.blocked?`<button type="button" data-berry-reset="${escape(row.key)}" title="已确认实际库存与果效，解除暂停；30秒后才重新检查"${off}>核实后解除暂停</button>`:''}</div>`;
  }
  function render(state,view) {
    return visibleRows(state.rows,view).sort((a,b)=>priority(a)-priority(b)).map(row => `<article data-pcg-key="berry:${escape(row.key)}" class="pc-berry-row${row.selected ? ' selected' : ''}">
      <input class="pc-berry-switch" type="checkbox" data-berry="${escape(row.key)}"${row.selected ? ' checked' : ''}${!row.automatic || !state.loaded || !state.scope ? ' disabled' : ''} aria-label="自动续吃${escape(row.name)}" role="switch">
      <span class="pc-berry-info"><span class="pc-berry-heading"><span class="pc-berry-title">${berryIcon(row.key)}<strong>${escape(row.name)}</strong></span><span class="pc-berry-stock" title="当前背包库存">×${quantity(row.amount)}</span></span>
      <span class="pc-berry-effect">${escape(row.effect)}</span>
      ${row.other ? `<span class="pc-berry-other">另一背包 ×${quantity(row.other)}（仅展示）</span>` : ''}
      <span class="pc-berry-meta"><span class="pc-berry-state" data-active="${!!row.remaining}">${escape(row.status)}</span>
      ${row.remaining ? `<span class="pc-berry-timer">剩余 ${remaining(row.remaining)}</span>` : row.minutes ? `<span class="pc-berry-duration">每颗 ${row.minutes} 分钟</span>` : ''}</span></span>
      ${view?.batch&&row.automatic?`<label class="pc-berry-pick"><input type="checkbox" data-berry-pick="${escape(row.key)}"${view.picked.has(row.key)?' checked':''}> 批量设置保留量</label>`:''}
      ${controls(row,state)}</article>`).join('') || ((view?.query||view?.filter&&view.filter!=='all')?'<div class="pc-berry-empty">未找到符合条件的果子，清除搜索或切换到「全部果子」。</div>':'<div class="pc-berry-empty">暂无可用于路闪的果子，获得后会自动显示。</div>');
  }
  function update(list,state){
    // 续吃检测独立运行；不可见的卡片不逐秒生成图标、配置选项和倒计时 DOM。
    if(root.document?.hidden||list.closest?.('[hidden]'))return;
    const view=views.get(list);
    if(view){
      if(view.scope!==state.scope){view.revision++;view.saving=false;view.picked.clear();view.batch=false;view.scope=state.scope;}
      view.state=state;
      for(const key of view.picked)if(!state.rows.some(r=>r.automatic&&r.key===key))view.picked.delete(key);
      view.sync();
    }
    const html=render(state,view), focused=root.document?.activeElement;
    if (focused && (focused.dataset?.berryDuration || focused.dataset?.berryReserve) && list.contains?.(focused)) return;
    if(rendered.get(list)===html||list.innerHTML===html)return;
    const scroll=list.scrollTop,key=focused?.dataset?.berry;patch(list,html);rendered.set(list,html);list.scrollTop=scroll;
    if(key&&root.PCG_BERRIES.catalog[key])list.querySelector?.(`input[data-berry="${key}"]`)?.focus?.({preventScroll:true});
  }
  function bind($, auto, changed) {
    const list=$('pc-berry-list'),filter=$('pc-berry-filter'),batch=$('pc-berry-batch'),apply=$('pc-berry-batch-apply'),bar=$('pc-berry-batch-bar'),note=$('pc-berry-batch-note');
    const pick=$('pc-berry-pick-visible'),search=$('pc-berry-search');
    const write=(el,key,value)=>{if(el&&el[key]!==value)el[key]=value;};
    const view={filter:'all',query:'',batch:false,picked:new Set(),scope:null,state:null,revision:0,saving:false,
      sync(){if(!batch||!bar||!apply)return;if(batch.getAttribute?.('aria-expanded')!==String(this.batch))batch.setAttribute?.('aria-expanded',String(this.batch));
        write(bar,'hidden',!this.batch);write(batch,'disabled',this.saving);write(search,'disabled',this.saving);write(filter,'disabled',this.saving);
        if(pick&&this.batch){const n=visibleRows(this.state?.rows||[],this).filter(r=>r.automatic).length;
          write(pick,'disabled',this.saving||!this.state?.loaded||!n);write(pick,'textContent','选择当前 '+n+' 种');}
        write(apply,'disabled',this.saving||!this.state?.loaded||!this.batch||!this.picked.size);write(apply,'textContent',this.picked.size?'保存 '+this.picked.size+' 种保留量':'保存保留量');}};
    views.set(list,view);
    const paint=()=>{if(view.state)update(list,view.state);else view.sync();};
    if(search)search.oninput=()=>{if(view.saving)return;view.query=String(search.value||'').trim().toLowerCase();view.picked.clear();paint();};
    if(pick)pick.onclick=()=>{if(view.saving||!view.batch||!view.state?.loaded)return;
      view.picked=new Set(visibleRows(view.state.rows,view).filter(r=>r.automatic).map(r=>r.key));paint();};
    if(filter)filter.onchange=()=>{if(view.saving)return;view.filter=filter.value;view.picked.clear();paint();};
    if(batch)batch.onclick=()=>{view.batch=!view.batch;view.picked.clear();note.textContent='选择要配置的果子，不会开启续吃。';paint();};
    if(apply)apply.onclick=async()=>{if(view.saving)return;
      const input=$('pc-berry-batch-count'),n=input.value===''?NaN:Number(input.value);
      if(!view.state?.loaded||!view.batch||!view.picked.size||!Number.isSafeInteger(n)||n<0||n>999999999){note.textContent='请输入 0 到 999999999 的整数';return;}
      const rev=view.revision;view.saving=true;view.sync();note.textContent='正在保存并回读保留量…';
      let ok=false;try{ok=await auto.reserveBatch?.([...view.picked],n,view.scope)===true;}catch{}
      if(rev!==view.revision)return;
      view.saving=false;if(ok)view.picked.clear();
      note.textContent=ok?'已回读确认保留量；自动续吃开关未更改。':'未能核实保留量；请核对当前库存与账号后再保存。';paint();
    };
    $('pc-berry-list').onchange=e=>{
      const d=e.target?.dataset||{}, v=e.target?.value;
      if(d.berryPick){if(view.saving||!view.batch||!view.state?.rows.some(r=>r.key===d.berryPick&&r.automatic))return;
        if(e.target.checked)view.picked.add(d.berryPick);else view.picked.delete(d.berryPick);view.sync();return;}
      if(d.berry&&auto.select(d.berry,e.target.checked)||d.berryDuration&&auto.configure(d.berryDuration,{duration:Number(v)})||
        d.berryReserve&&v!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=0&&auto.configure(d.berryReserve,{reserve:Number(v)}))changed();
    };
    $('pc-berry-list').onclick=e=>{const key=e.target?.dataset?.berryReset;if(key){const result=auto.reset(key,e.isTrusted===true);if(result&&typeof result.then==='function')result.then(()=>changed());else if(result)changed();}};
    $('pc-berry-stop').onclick=()=>{auto.clear();changed();};
  }
  root.PCG_BERRY_UI = { render, remaining, update, bind };
})(typeof window !== 'undefined' ? window : globalThis);
