// 各业务只读摘要的公共视图。定位任务不会新建授权、改变追踪或提交原生动作。
(function(root){
  'use strict';
  const clean=v=>typeof v==='string'?v.slice(0,160):'';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const titles={road:'路闪追踪',berry:'果子续吃',nursery:'培育屋',candy:'糖果培养',nature:'性格培养',offline:'离线神兽',settings:'设置保存'};
  const states={running:'运行中',waiting:'等待条件',verify:'等待核验',paused:'已暂停'};
  function project(input){
    if(!input?.scope)return [];
    const rows=[],add=(id,state,reason)=>rows.push({id,title:titles[id],state,label:states[state],reason:clean(reason)});
    if(input.settings)add('settings','verify',input.settings);
    const road=input.road;
    if(road&&(road.enabled||road.target))add('road',road.issue?'verify':!road.enabled?'paused':road.waiting?'waiting':'running',road.issue||road.reason||'');
    for(const id of ['berry','nursery','candy','nature','offline']){
      const s=input[id];if(!s||s.scope&&s.scope!==input.scope)continue;
      if(!s.enabled&&!s.active&&!s.pending&&!s.needsReview&&!s.blocked&&!s.target&&!['running','waiting','paused'].includes(s.phase))continue;
      const state=s.needsReview||s.pending||s.blocked?'verify':s.phase==='paused'?'paused':s.phase==='waiting'||s.waiting?'waiting':s.enabled||s.active||s.phase==='running'?'running':'paused';
      add(id,state,s.reason||s.blocked||'');
    }
    return rows.sort((a,b)=>['verify','running','waiting','paused'].indexOf(a.state)-['verify','running','waiting','paused'].indexOf(b.state));
  }
  const markup=()=>'<details class="pc-task-status" id="pc-tasks" hidden><summary aria-label="查看全部任务"><span>当前任务</span><b id="pc-tasks-summary">暂无运行任务</b><small id="pc-tasks-next"></small></summary><div id="pc-tasks-list" class="pc-task-status-list"></div></details>';
  function bind($,{read,open,visible=()=>true}={}){
    const host=$('pc-tasks'),summary=$('pc-tasks-summary'),list=$('pc-tasks-list'),lead=$('pc-tasks-next');
    if(!host||!summary||!list)return {pulse(){}};
    let shown=[],signature='';
    list.onclick=e=>{const node=e.target?.closest?.('[data-task-open]'),id=node?.getAttribute('data-task-open');
      if(!shown.some(x=>x.id===id)||!list.contains?.(node))return;
      host.open=false;open?.(id);
    };
    host.onkeydown=e=>{if(e.key==='Escape'&&host.open){e.preventDefault();e.stopPropagation();host.open=false;host.querySelector?.('summary')?.focus?.();}};
    return {pulse(save){
      if(!visible())return;
      let rows;try{rows=project(read(save));}catch{rows=[];}
      const next=JSON.stringify(rows);if(next===signature)return;signature=next;shown=rows;
      host.hidden=rows.length===0;
      if(lead){lead.textContent=rows[0]?[rows[0].title,rows[0].reason].filter(Boolean).join(' · '):'';lead.title=lead.textContent;}
      summary.textContent=rows.length?['verify','running','waiting','paused'].map(s=>{const n=rows.filter(x=>x.state===s).length;return n?states[s]+' '+n:'';}).filter(Boolean).join(' · '):'暂无运行任务';
      const html=rows.length?rows.map(r=>'<button type="button" data-pcg-key="'+r.id+'" data-task-open="'+r.id+'" data-state="'+r.state+'"><span><b>'+r.title+'</b><small>'+esc(r.reason||'查看任务详情')+'</small></span><strong>'+r.label+'</strong></button>').join(''):'<p>当前账号没有运行或暂停的任务</p>';
      if(root.PCG_MON_VISUALS?.patchHTML)root.PCG_MON_VISUALS.patchHTML(list,html);else list.innerHTML=html;
    }};
  }
  const api={project,markup,bind};root.PCG_TASK_STATUS=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);

// 展示函数只接收实际计算结果，不访问或修改游戏状态。
(function (root) {
  'use strict';
  const patch=(node,html,keep)=>root.PCG_MON_VISUALS?.patchHTML?.(node,html,keep)??(node.innerHTML=html);
  const defaults = Object.freeze({ autoTrack: true, filterDex: true, includeNonBonusForms: false, candidateScope: 'bonus' });
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const number = value => Number(value).toLocaleString('en-US');
  const rarityLabels = { common: '常见', uncommon: '少见', rare: '稀有', legendary: '传说／幻兽', unknown: '未分类' };
  const rarityRank = Object.freeze({ legendary: 4, rare: 3, uncommon: 2, common: 1 });
  function rarity(id) {
    const tiers = root.PC_ENCOUNTER_DATA?.tiers || {};
    const key = tiers[id] || tiers[root.PCG_ENCOUNTERS?.baseOf(id)];
    return rarityLabels[key] ? key : 'unknown';
  }
  const routeFor=(row,base)=>row.routePlanBase===base?row.routePlan:root.PCG_ROUTING.selectRoute(row,base,true);
  const actionable=(row,base)=>row.captureOutcome?.state==='catch'&&!!routeFor(row,base);
  function prioritizeReachable(rows,base){const rank=row=>{const p=routeFor(row,base);return !actionable(row,base)?0:p.natural?3:p.normal?2:1;};return rows.map(row=>({row,rank:rank(row)})).sort((a,b)=>b.rank-a.rank).map(x=>x.row);}
  function filterCandidates(rows, { name = '', tier = 'all', capturableOnly = false } = {}) {
    const query = String(name).normalize('NFKC').trim().toLocaleLowerCase();
    return rows.filter(row => (!capturableOnly || row.captureOutcome?.state === 'catch') && (tier === 'all' || rarity(row.id) === tier) &&
      (!query || String(row.name || '').normalize('NFKC').toLocaleLowerCase().includes(query)));
  }
  const normalizeScope = value => value === "all" ? "all" : value === "missing" || value === true ? "missing" : "bonus";
  const byForm = value => normalizeScope(value) !== "bonus";
  function displayDexPass(row, includeNonBonusForms = false) {
    const scope = normalizeScope(includeNonBonusForms);
    if (scope === "all") return true;
    const includeMissing = scope === "missing";
    // 已登记祖形仍可能通过捕获后进化，补上尚不能由库存补齐的图鉴。
    const c = row.collection;
    if (c?.registered === false) return includeMissing || row.shinyBonusGain > 0;
    return c?.registered === true && c.gain > 0 && (includeMissing || row.shinyBonusGain > 0);
  }
  function displayDexCandidates(rows, includeNonBonusForms = false) {
    const priority = row => row.shinyBonusGain > 0 ? 2 : row.shinyBonusGain === null ? 1 : 0;
    return rows.filter(row => displayDexPass(row, includeNonBonusForms)).sort((a, b) => priority(b) - priority(a));
  }
  // 属性图鉴基础编号沿用已核实的原生映射；真实遭遇行 ID、路线、收益均保持原值。
  const displayBaseId = row => root.PCG_SHINY_BONUS.baseOf(row.id);
  function displayGroupCount(rows, includeNonBonusForms = false) {
    return byForm(includeNonBonusForms) ? rows.length : new Set(rows.map(displayBaseId)).size;
  }
  function groupCandidates(rows, includeNonBonusForms, base, sameTarget = () => false) {
    if (byForm(includeNonBonusForms)) return rows.map(row => ({ id: row.id, rows: [row] }));
    const groups = new Map();
    for (const row of rows) {
      const id = displayBaseId(row);
      if (!groups.has(id)) groups.set(id, { id, rows: [] });
      groups.get(id).rows.push(row);
    }
    // 同一基础编号中优先当前真实锁定形态，否则按可执行性、原排序顺序挑代表。
    // 排序只影响显示；自动推荐仍消费原来的实际形态列表。
    const score = row => {
      if (row.captureOutcome?.state === 'catch') {
        if (routeFor(row, base)?.normal) return 4;
        return routeFor(row, base) ? 3 : 2;
      }
      return routeFor(row, base) ? 1 : 0;
    };
    return [...groups.values()].map(group => {
      const ranked = group.rows.length < 2 ? group.rows : group.rows.map(row => ({ row, priority: score(row) }))
        .sort((a, b) => Number(sameTarget(b.row)) - Number(sameTarget(a.row)) || b.priority - a.priority).map(item => item.row);
      return { id: group.id, rows: ranked };
    });
  }
  // Projected encounter fruit stays separate from the actual routing/recommendation data.
  // A real candidate always wins, and experimental capture/replacement paths are read-only.
  function fruitCandidates({proposals=[],experiments=[],actual=[],save,base,authorized,globalEnabled=false,canSpend,selected=[],lead=5,reserves={}}){
    const rules=root.PCG_BERRIES,real=new Set(actual.filter(row=>actionable(row,base)).map(row=>row.id)),normal=new Map(proposals.map(p=>[p.track.id,p])),out=new Map();
    for(const p of [...proposals,...experiments]){
      const id=p.track.id;if(real.has(id)||out.has(id))continue;
      const standard=normal.get(id),chosen=standard||p,keys=chosen.keys,track=chosen.track;
      const managed=keys.some(k=>selected.some(x=>rules.catalog[x]?.family===rules.catalog[k]?.family&&x!==k));
      const active=keys.some(k=>{const a=rules.active(save,rules.catalog[k]?.family);return a&&a.key!==k;});
      const capture=keys.some(k=>!['rare','dex'].includes(rules.catalog[k]?.family));
      const scarce=keys.some(k=>!rules.count(save,k)||!canSpend?.(save,k));
      const narrow=track.precise&&Math.max(...(track.entries||[track.entryK]))-base<=Math.max(1,lead);
      const cost=keys.map(key=>({key,stock:save?.items?rules.count(save,key):null,reserve:Number.isSafeInteger(reserves[key])?reserves[key]:null}));
      const reason=capture?'捕获果条件 · 仅试算':managed||active?'同类果效冲突 · 不覆盖':scarce?'库存、保留或果效待核实':narrow?'入图窗口不足':!standard?'路线或授权条件待核实':!authorized?'仅查看 · 当前不能开始':globalEnabled?'追踪时自动准备 · 生效后核实路线':'仅预演 · 可本次用果并追踪';
      out.set(id,{...track,fruitPlan:chosen,fruitCost:cost,fruitReason:reason,fruitAvailable:!!(standard&&authorized&&!capture&&!managed&&!active&&!scarce&&!narrow)});
    }
    return [...out.values()].slice(0,60);
  }
  function renderCandidateGroups(list, groups, { sameTarget, selectedHtml, enrich, rowOptions, focusedId, focusedGroup, viewKey, unavailable=[], fruitRows=[], openUnavailable=false }) {
    // 每次重绘前记住展开状态；暂时因过滤消失的组也保留其展开状态。
    const opened = list.formGroupsOpen ||= new Set();
    for (const details of list.querySelectorAll('details[data-form-group]')) {
      const key = details.dataset?.formGroup;
      if (key == null) continue;
      if (details.open) opened.add(key); else opened.delete(key);
    }
    // summary 是纯浏览入口；只有展开后另行点击原操作按钮，才走原有保护与授权。
    function inspect(row,options){
      if(options.active||options.pinned||Number.isSafeInteger(options.distance))return candidate(row,options);
      const key=[viewKey,'preview',row.id,row.fruitPlan?'fruit':'route'].join(':');
      const need=Number.isSafeInteger(options.distance)?options.distance:options.need;
      const hint=[options.chapter,Number.isSafeInteger(need)&&need>=0?'距 '+need+' 场':'',row.fruitPlan?'需用果':''].filter(Boolean).join(' · ');
      return '<details class="pc-candidate-peek" data-pcg-key="'+escape(key)+'"><summary aria-label="预览 '+escape(row.name)+'">'+
        (root.PCG_MON_VISUALS?.thumb?.(row.id,true,true)||'')+'<span><strong>'+escape(row.name)+'</strong><small>'+escape(hint)+'</small></span><b>详情 ›</b></summary>'+
        '<div class="pc-candidate-decision"><small>仅预览，当前目标不变</small>'+candidate(row,{...options,omitThumb:true})+'</div></details>';
    }
    const rowHtml = row => {
      const selected = sameTarget(row);
      if (selected && selectedHtml) return selectedHtml;
      const actual = selected ? enrich(row) : row;
      return inspect(actual, rowOptions(actual));
    };
    const selectedGrouped = groups.some(group => group.rows.some(sameTarget));
    const closed=list.querySelector?.('details.pc-unreachable'); if(list.formGroupsViewKey!==viewKey)list.unreachableOpen=!!openUnavailable;else if(closed)list.unreachableOpen=closed.open;
    const html = ((selectedGrouped ? '' : selectedHtml) + groups.map(group => {
      const [first, ...others] = group.rows;
      const primary = rowHtml(first);
      if (!others.length) return primary;
      const key = String(group.id);
      return `<div class="pc-candidate-group" data-pcg-key="group:${escape(key)}">${primary}<details class="pc-other-forms" data-form-group="${escape(key)}">
        <summary>同基础图鉴 #${escape(key)} · 查看其他 ${others.length} 个实际形态</summary>
        <div class="pc-other-form-rows">${others.map(rowHtml).join('')}</div></details></div>`;
    }).join('') + (fruitRows.length?'<div class="pc-fruit-candidate-heading">需用果（'+fruitRows.length+'）</div>'+fruitRows.map(row=>inspect(row,{...rowOptions(row),readOnly:!row.fruitAvailable})).join(''):'') || '<div class="pc-empty">暂无可追踪候选</div>')+(unavailable.length?'<details class="pc-unreachable"><summary>暂不可追踪（'+unavailable.length+'）</summary>'+unavailable.slice(0,60).map(row=>candidate(row,{...rowOptions(row),readOnly:true})).join('')+'</details>':'');
    // 缓存只比较实际内容，不比较浏览器对布尔属性的序列化或用户原生展开动作。
    const sameView = list.formGroupsViewKey === viewKey;
    if (!sameView || list.formGroupsMarkup !== html) {
      const scrollTop = list.scrollTop;
      patch(list,html); list.formGroupsMarkup = html; list.formGroupsViewKey = viewKey;
      for (const details of list.querySelectorAll('details[data-form-group]')) {
        const key = details.dataset?.formGroup;
        if (key == null) continue;
        details.open = opened.has(key);
        if (sameView && key === focusedGroup) details.querySelector('summary')?.focus({ preventScroll: true });
      }
      const collapsed=list.querySelector?.('details.pc-unreachable');if(collapsed)collapsed.open=!!list.unreachableOpen;
      list.scrollTop = scrollTop;
      if (sameView && focusedId) list.querySelector(`.pc-row[data-id="${Number(focusedId)}"]`)?.focus({ preventScroll: true });
    }
  }
  function bonusLabel(gain) {
    return gain === null ? '属性加成进度待核实' : gain > 0 ? '属性加成进度 +' + gain + ' 项' : '无新增属性加成进度';
  }
  function sortCandidates(rows, mode = 'dex') {
    const byDex = (a, b) =>
      b.shinyPriority - a.shinyPriority ||
      b.shinyGain - a.shinyGain ||
      b.captureChance - a.captureChance ||
      a.entryK - b.entryK ||
      a.id - b.id;
    const rank = row => rarityRank[rarity(row.id)] || 0;
    const byRarity = (a, b) =>
      rank(b) - rank(a) ||
      (b.captureOutcome?.weight || 0) - (a.captureOutcome?.weight || 0) ||
      a.captureChance - b.captureChance ||
      a.entryK - b.entryK ||
      a.id - b.id;
    return [...rows].sort(mode === 'entry' ? (a,b)=>a.entryK-b.entryK||byDex(a,b) : mode === 'rarity' ? byRarity : byDex);
  }
  // 同一原创 16×16 火箭队像素徽章用于标题、侧边开关与浏览器图标；无渐变/抗锯齿外轮廓。
  const pixelBadge = [
    '.aaaaaaaaaaaaaa.',
    'adddddddddddddda',
    'adddddddddddddda',
    'addrrrrrrrrdddda',
    'addrrrrrrrrrddda',
    'addrrrddddrrrdda',
    'addrrrddddrrrdda',
    'addrrrrrrrrrddda',
    'addrrrrrrrrdddda',
    'addrrrdrrrddddda',
    'addrrrddrrrdddda',
    'addrrrdddrrrddda',
    'addrrrddddrrrdda',
    'adddddddddddddda',
    'adddddddddddddda',
    '.aaaaaaaaaaaaaa.'
  ];
  const badgeColors = { a:'#8b3043', d:'#17171e', r:'#ff4b64' };
  const badgeTiles = Object.entries(badgeColors).map(([key,fill]) => {
    let runs = '';
    pixelBadge.forEach((row,y) => {
      for(let x=0;x<16;){
        if(row[x]!==key){x++;continue;}
        let end=x+1;while(row[end]===key)end++;
        runs+=`M${x} ${y}h${end-x}v1H${x}z`;x=end;
      }
    });
    return `<path fill="${fill}" d="${runs}"/>`;
  }).join('');
  const emblem = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges" data-pc-pixel-brand="r16" aria-hidden="true" focusable="false">${badgeTiles}</svg>`;
  const navFallbacks = {
    today: '<svg class="pc-nav-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="4" width="14" height="13" rx="2"/><path d="M6 2v4m8-4v4M3 8h14m-11 4 2 2 4-4"/></svg>',
    road: '<svg class="pc-nav-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="M10 1v4m0 10v4M1 10h4m10 0h4"/><circle cx="10" cy="10" r="1.5"/></svg>',
    berry: '<svg class="pc-nav-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 7c-6-4-9 6-4 9 3 2 4 1 4 1s1 1 4-1c5-3 2-13-4-9Z"/><path d="M10 8c-1-4 1-6 5-6-1 4-3 5-5 5Z"/></svg>',
    dex: '<svg class="pc-nav-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="2.5" width="14" height="15" rx="2"/><path d="M7 2.5v15M10 7h4m-4 3h4m-4 3h3"/></svg>',
    offline: '<svg class="pc-nav-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m10 2 2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-5 2.6 1-5.5-4-3.9 5.5-.8L10 2Z"/><path d="M2 18h16"/></svg>',
    growth: '<svg class="pc-nav-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 13h12l-1 4H5Zm6 0V9M10 9C5 9 3 6 3 3c4 0 6 2 7 6Zm0 0c0-4 3-6 7-6-1 4-3 6-7 6Z"/></svg>',
  };
  // 同一张路由表用于五个主入口；详情保留原 ID，旧跳转不改变业务对象。
  const primaryRoutes=[
    ['today','今日行动','今日','pc-today-panel','today'],['road','路闪追踪','追踪','pc-road-panel','road'],
    ['offline','神兽抓捕','神兽','pc-offline-panel','offline'],['growth','养成基地','培养','pc-growth-panel','growth'],
    ['more','更多工具','更多','pc-more-panel','more']
  ];
  navFallbacks.more='<svg class="pc-nav-icon" viewBox="0 0 20 20" aria-hidden="true"><g fill="currentColor"><circle cx="4" cy="10" r="2"/><circle cx="10" cy="10" r="2"/><circle cx="16" cy="10" r="2"/></g></svg>';
  function renderOfflineFocus($,{target,stage,name,challenge,auto,sweep,cutMs,limit,ready}){
    const set=(key,val)=>{const e=$('pc-offline-'+key);if(e&&e.textContent!==val)e.textContent=val;};
    const task=auto?.active?auto:sweep?.active?sweep:null,queue=sweep?.active&&Number.isInteger(sweep.index)&&Number.isInteger(sweep.total);
    const phase=auto?.active?({away:Number.isFinite(auto.returnAt)&&auto.returnAt>0?'已锁定返回时间':'正在核验离线预测',settle:'等待原生结算',return:'正在核对入包',confirmed:'已核实入包',failed:'已暂停',recheck:'等待重新核对'}[auto.phase]||'任务进行中'):queue?'正在扫荡':'';
    const who=task?.name||(!task&&name)||'离线神兽';
    const details=[];
    if(task){
      if(queue)details.push('队列 '+sweep.index+'/'+sweep.total);
      if(Number.isInteger(task.attempt)&&Number.isInteger(task.limit))details.push('重抽 '+task.attempt+'/'+task.limit+' 次');
      if(Number.isFinite(task.cutMs)&&task.cutMs>0)details.push('阈值 '+Math.round(task.cutMs/60000)+' 分钟');
      if(Number.isFinite(task.returnAt)&&task.returnAt>0)details.push('预计返回 '+new Date(task.returnAt).toLocaleTimeString('zh-CN',{hour12:false}));
      if(task.reason)details.push(task.reason);
      else if(!details.length)details.push('以游戏存档结算为准');
    }else if(challenge)details.push('先完成挑战，进入捕获阶段后再启动自动抓取。');
    else if(target)details.push('可先打开独立预测窗，不会开始抓取。');
    else details.push('先在游戏进入神兽捕获战，或在自动抓取中选择扫荡目标。');
    set('focus-name',who);set('focus-phase',task?.needsReview?'等待核对':phase||stage||'尚未就绪');
    set('focus-detail',details.join(' · '));
    set('param-summary',ready?'离线设置 · '+Math.round(cutMs/60000)+' 分钟 / 上限 '+limit+' 次':'离线设置 · 正在读取');
    return !!task;
  }
  function showPage($,tab) {
    const primary=tab==='dex'?'more':tab;
    for(const [key] of primaryRoutes)$('pc-tab-'+key).setAttribute('aria-selected',String(primary===key));
    for(const name of ['today','road','growth','more','offline','dex'])$('pc-'+name+'-panel').hidden=name!==tab;
    $('pc-collection-panel').hidden=tab!=='dex';
    $('pc-tab-more').setAttribute('aria-controls','pc-'+(primary==='more'?tab:'more')+'-panel');
  }
  const dexOverviewIcon=root.PCG_MON_VISUALS?.gameIcon?.('dex-overview',navFallbacks.dex,'pc-nav-icon')||navFallbacks.dex;
  const navIcons=Object.fromEntries(Object.entries(navFallbacks).map(([key,svg])=>[key,root.PCG_MON_VISUALS?.gameIcon?.(key,svg,'pc-nav-icon')||svg]));
  const berryPanel = `<section id="pc-berry-panel" role="tabpanel" aria-labelledby="pc-growth-berry" hidden>
          <div class="pc-page-heading"><div><strong>果子与自动续吃</strong><p>当前背包库存与生效状态</p></div><span class="pc-count" id="pc-berry-count">未选择</span></div>
          <p class="pc-berry-note">默认到期续吃；可自定义同种补时和保留库存，不覆盖同类在用效果。</p>
          <div class="pc-berry-footer"><span id="pc-berry-message">读取背包中…</span><button type="button" id="pc-berry-go-bag" hidden>前往背包</button><button type="button" id="pc-berry-stop">全部暂停</button></div>
          <div class="pc-berry-list" id="pc-berry-list"></div>
        </section>`;
  const markup = `
    <button type="button" id="pc-launcher" class="pc-launcher" aria-label="打开火箭队" aria-expanded="false" aria-controls="pc-panel" title="火箭队｜点击展开，拖动贴边">${emblem('launcher')}<span class="pc-launcher-dot" id="pc-launcher-dot"></span></button>
    <section class="pc-widget" id="pc-panel" aria-label="火箭队" hidden>
      <header class="pc-header" id="pc-header">
        <svg class="pc-city" viewBox="0 0 96 28" preserveAspectRatio="xMidYMax slice" shape-rendering="crispEdges" data-pc-pixel-banner="hq" aria-hidden="true" focusable="false">
          <path fill="#231721" d="M0 0h96v28H0z"/>
          <path fill="#4b1c2b" d="M32 2h24v2h5v3h4v4h2v8h-2v5h-4v4H28v-4h-3v-5h-2v-8h2V7h3V4h4z"/>
          <path fill="#783042" d="M35 4h19v2h5v4h3v8h-3v4h-5v2H35v-2h-4v-4h-3v-8h3V6h4z"/>
          <path class="pc-sweep" fill="#9e4152" d="M9 4h8v1H9zM74 5h11v1H74zM81 8h5v1h-5zM18 8h4v1h-4z"/>
          <path fill="#39202c" d="M0 28V17h7v-5h8v4h6v-7h5v8h9v-4h5v15zM60 28V11h7v7h7v-5h7v-4h5v6h6v4h4v9z"/>
          <path fill="#14141c" d="M0 28V22h6v-3h6v3h6V15h10v4h5v-6h7v15zM59 28V18h8v4h7V14h11v5h5v3h6v6z"/>
          <path fill="#1b1922" d="M36 28V17h5V9h4V5h4V1h2v4h4v4h4v8h5v11z"/>
          <path fill="#8f3646" d="M48 7h4v2h-4zM42 11h3v1h-3zM55 11h3v1h-3zM42 24h16v1H42zM48 26h4v2h-4z"/>
          <path fill="#723140" d="M43 15h3v2h-3zM53 15h3v2h-3zM46 20h2v2h-2zM52 20h2v2h-2z"/>
          <path fill="#7c3a48" d="M8 23h2v2H8zM20 17h2v2h-2zM25 20h2v2h-2zM35 16h2v2h-2zM67 23h2v2h-2zM76 16h2v2h-2zM81 21h2v2h-2zM91 24h2v2h-2z"/>
          <rect class="pc-beacon" x="49" y="0" width="2" height="2" fill="#ff9eaa"/>
        </svg>
        <span class="pc-brand-icon">${emblem('header')}</span>
        <div class="pc-brand"><strong>火箭队</strong><span class="pc-brand-caption">作者 清明上河笑</span></div>
        <span class="pc-version">${escape(root.chrome?.runtime?.getManifest?.().version || '')}</span>
        <button type="button" id="pc-panel-move" class="pc-panel-lock" title="按住拖动面板，双击恢复贴边" aria-label="移动面板，方向键微调，双击或按 Home 恢复贴边">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4"/></svg>
        </button>
        <button type="button" class="pc-panel-lock" id="pc-panel-lock" aria-pressed="true" aria-label="锁定面板" title="已锁定：点击外部保持展开，点击解锁">
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="pc-lock-shackle" d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3"/><path class="pc-unlock-shackle" d="M7.5 10V7a4.5 4.5 0 0 1 8.7-1.6"/><rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M12 14.5v2.5"/></svg>
        </button>
        <button type="button" class="pc-panel-lock" id="pc-general-open" title="通用设置" aria-label="通用设置" aria-controls="pc-general-settings" aria-expanded="false">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M10 3h4l.8 3 2.6 1.5 3-.8 2 3.5-2.2 2.3v3l2.2 2.3-2 3.5-3-.8-2.6 1.5-.8 3h-4l-.8-3-2.6-1.5-3 .8-2-3.5 2.2-2.3v-3L1.6 10l2-3.5 3 .8L9.2 6z" transform="translate(1 0) scale(.91)"/><circle cx="12" cy="12" r="3.5"/></svg>
        </button>
        <button type="button" id="pc-update-open" aria-controls="pc-release" aria-expanded="false" aria-label="插件更新" title="插件更新">
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 10a9 9 0 0 1 15-5l3 3m0-5v5h-5M21 14a9 9 0 0 1-15 5l-3-3m0 5v-5h5"/>
          </svg>
        </button>
        <button type="button" class="pc-close" id="pc-close" aria-label="收起到侧边" title="收起到侧边">×</button>
      </header>
      <nav class="pc-nav" id="pc-nav" role="tablist" aria-label="助手功能">
        ${primaryRoutes.map(([id,label,short,controls,icon])=>`<button type="button" id="pc-tab-${id}" role="tab" aria-selected="${id==='today'}" aria-controls="${controls}" aria-label="${label}">${navIcons[icon]}<span class="pc-nav-long">${label}</span><span class="pc-nav-short" aria-hidden="true">${short}</span></button>`).join('')}
      </nav>
      ${root.PCG_TASK_STATUS?.markup?.()||''}
      <button type="button" id="pc-panel-scale" aria-label="调整面板宽高，方向键微调，双击或按 Home 恢复默认大小" title="拖动自由调整宽度和高度，双击恢复默认大小">
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6l14 14M4 12l8 8M5 19l1 1"/></svg>
      </button>
      <span id="pc-scale-value" hidden></span>
      <section id="pc-general-settings" role="dialog" aria-label="通用设置" hidden>
        <div class="pc-general-heading"><strong>通用设置</strong><button type="button" id="pc-general-close" title="关闭通用设置" aria-label="关闭通用设置">×</button></div>
        <h3 class="pc-general-group">游戏启动</h3><label class="pc-general-toggle"><input id="pc-title-continue" type="checkbox" disabled> 自动继续游戏</label>
        <p id="pc-title-continue-note" role="status">仅点标题页的「继续」。离线神兽操作时暂停。</p>
        <h3 class="pc-general-group">后台操作</h3><label class="pc-general-toggle">页面策略 <select id="pc-page-mode" aria-label="自动任务页面策略"><option value="compatible">兼容模式</option><option value="strict">保持当前页面</option></select></label>
        <p id="pc-page-mode-note" role="status">优先原地，未提交且安全时可使用旧界面路径。</p>
        <h3 class="pc-general-group">核验与排查</h3><details id="pc-compat-details"><summary>能力诊断</summary>
          <p id="pc-compat-build" role="status">等待兼容状态</p><ul id="pc-compat-list"></ul>
          <div class="pc-compat-actions"><button id="pc-compat-refresh" type="button">重新核验</button><button id="pc-compat-copy" type="button">复制脱敏摘要</button></div>
          <span id="pc-compat-feedback" role="status"></span>
        </details>
      </section>
      <div id="pc-release" hidden>
        <section class="pc-update-card" role="dialog" aria-modal="true" aria-labelledby="pc-release-title">
          <div class="pc-update-head">
            <strong id="pc-release-title">插件更新</strong>
            <button type="button" id="pc-release-close" aria-label="关闭更新窗口">×</button>
          </div>
          <div id="pc-update-free-notice" class="pc-free-notice"><strong>本插件完全免费 · 请勿花钱购买</strong><span>作者声明：本插件由 清明上河笑 制作并免费发布。</span></div>
          <div id="pc-update-controls" class="pc-update-actions" hidden>
            <button id="pc-update-check" type="button">检查更新</button>
            <button id="pc-release-go" type="button" class="pc-primary" disabled>一键安装</button>
          </div>
          <div class="pc-update-scroll">
            <div id="pc-risk-box" hidden>
              <div class="pc-risk-alert"><strong>⚠ 自动化操作存在风险</strong><p>路闪追踪、离线抓取、托管培育和自动喂食等功能会模拟或调用游戏操作。</p></div>
              <ul><li>游戏规则和检测机制可能变化，自动化可能导致账号限制或封禁。</li><li>自动化可能消耗精灵、树果、游戏币等资源，请核对配置与结果。</li><li>请谨慎启用；出现异常及时暂停。插件不保证自动化安全或成功。</li></ul>
              <label class="pc-risk-acknowledge"><input id="pc-risk-ack" type="checkbox"> <span>我已了解上述风险</span></label>
              <p id="pc-risk-error" role="alert" hidden>风险确认未能保存，请重试。</p>
            </div>
            <div id="pc-update-info">
              <div class="pc-update-versions">
                <div>当前版本<strong id="pc-update-current"></strong></div><span aria-hidden="true">→</span>
                <div>最新版本<strong id="pc-update-latest">待检查</strong></div>
              </div>
              <div id="pc-update-status" role="status"></div>
              <div id="pc-update-time"></div>
              <p id="pc-update-tip" hidden>请先结束离线预测。首次需选择插件目录，授权有效时直接安装。成功后会自动重载扩展并刷新本页。</p>
            </div>
            <div id="pc-update-reminder" hidden></div>
            <div id="pc-update-notes">
              <strong id="pc-notes-heading">本版更新内容</strong>
              <div id="pc-release-text"></div>
            </div>
          </div>
          <div class="pc-update-actions pc-update-foot">
            <a id="pc-update-download" target="_blank" rel="noopener noreferrer">发布页下载</a>
            <button type="button" id="pc-update-log">本版日志</button>
            <button type="button" id="pc-update-later" hidden>稍后提醒</button>
            <button type="button" id="pc-update-next" class="pc-primary">知道了</button>
          </div>
        </section>
      </div>
      <div id="pc-offline-guide" class="pc-guide-overlay" hidden>
        <section class="pc-guide-card" role="dialog" aria-labelledby="pc-offline-guide-title" aria-describedby="pc-offline-guide-summary">
          <header class="pc-guide-head"><div><span>火箭队 · 操作手册</span><h2 id="pc-offline-guide-title">神兽抓捕怎么用</h2></div><button type="button" id="pc-offline-guide-close" aria-label="关闭使用手册">×</button></header>
          <div class="pc-guide-scroll" id="pc-offline-guide-scroll">
            <p class="pc-guide-summary" id="pc-offline-guide-summary">定向抓捕先选神兽，单独垫刀先选停止 K，已在捕获战可直接离线结算。</p>
            <ol class="pc-guide-steps">
              <li><strong>定向抓捕</strong><p>选择已核实的具体神兽，核对最近命中 K 与垫刀来源，开启离线自动抓取后点击开始。每次提前抓到团闪会重新核对剩余 K；到目标前一 K 才进入指定抓捕战。</p></li>
              <li><strong>单独垫刀</strong><p>按类别或自定 K 停止，只推进至目标前一 K；到点不会自动抓目标。没有可用团闪时只监测。</p></li>
              <li><strong>自动抓取：抓当前这一只</strong><p>进入“自动抓取”，设置单轮等待和上限，开启“启用自动抓取”。保持这个游戏标签打开，插件会自动离线预测、推进并继续游戏。到达上限或报错会停止。</p></li>
              <li><strong>批量扫荡：按列表依次抓</strong><p>点击“刷新列表” → 勾选目标 → 设置最低配队胜率 → 点击扫荡。只列当前可抓的目标，第一只确认捕获后自动继续下一只，刷新后保留队列。无需重复点击开始。</p></li>
              <li><strong>手动预测：自己决定重进时间</strong><p>打开独立预测窗，等提示“规则已准备”，再手动关闭游戏标签、保留预测窗。快照稳定 15 秒后计算，到建议时间后手动重进游戏结算。不需要禁用网络，也不要在其他设备玩同一存档。</p></li>
            </ol>
            <section class="pc-guide-details" aria-label="停止与常见问题">
              <h3>停止与排错</h3>
              <details><summary>怎么停止、恢复正常挂机？</summary><p>“停止扫荡”取消后续队列；关闭“启用自动抓取”同时停止队列和当前自动任务。已经点击的游戏按钮无法撤回。手动模式可关闭预测窗，或点击“恢复在线操作”；仍需保留预测窗时不要恢复真实游戏推进。“停止预测”只停止副本，“重新计算”会重新核对规则。</p></details>
              <details><summary>报错、白屏或没有捕获怎么办？</summary><p>按提示手动继续游戏，先检查队伍、捕获开关、容量、奖励弹窗与网络。异色挑战与异色捕获不同，须进入捕获阶段。白屏时允许弹窗，重新加载扩展、刷新游戏后重试；未提示“规则已准备”前不要关闭游戏。</p></details>
              <details><summary>预测时间和“2/2”是什么意思？</summary><p>时间是建议离线等待的时长，不是计算耗时。2/2 是样本记录，不代表 100% 成功；以游戏实际结算为准。预测最多 8 小时，受活动结束和已缓存的巴黎日期限制，跨日或存档变化后需重新计算。</p></details>
            </section>
          </div>
          <footer class="pc-guide-foot"><span>以游戏实际结算为准</span><button type="button" id="pc-offline-guide-done">我知道了</button></footer>
        </section>
      </div>
      <div class="pc-body" id="pc-body">
        <section id="pc-today-panel" role="tabpanel" aria-labelledby="pc-tab-today"><p role="status">正在读取今日数据…</p></section>
        <section id="pc-more-panel" role="tabpanel" aria-labelledby="pc-tab-more" hidden>
          <h3>图鉴与工具</h3><div class="pc-hub-links">
            <button id="pc-tab-dex" type="button" aria-controls="pc-dex-panel">${navIcons.dex}<span><strong>图鉴总览</strong><small>查登记、属性加成与进化缺口</small></span></button>
          </div><h3>维护</h3><div class="pc-hub-links">
            <button id="pc-more-settings" type="button"><strong>通用设置</strong></button>
            <button id="pc-more-update" type="button"><strong>版本与更新</strong></button>
          </div>
        </section>
        <section id="pc-growth-panel" role="tabpanel" aria-labelledby="pc-tab-growth" hidden>${root.PCG_NURSERY_MONITOR?.centerMarkup(berryPanel,navIcons.berry) || ''}</section>
        <section id="pc-collection-panel" role="tabpanel" aria-labelledby="pc-tab-dex" hidden>
          <section id="pc-dex-panel" role="tabpanel" aria-labelledby="pc-tab-dex">
          <h3>图鉴总览</h3>
          <section class="pc-dex-regions" aria-labelledby="pc-dex-region-title"><strong id="pc-dex-region-title">各地区登记与属性加成</strong><div id="pc-dex-summary"></div></section>
          <div class="pc-dex-query"><input type="search" id="pc-dex-search" aria-label="查找图鉴" placeholder="搜索名称 / 编号"><button id="pc-dex-filter-reset" type="button" hidden>清除筛选</button></div>
          <div id="pc-dex-stock-choices" class="pc-dex-choices" role="group" aria-label="登记与库存" hidden>
            <button type="button" data-dex-stock="missing" aria-pressed="true">未登记</button><button type="button" data-dex-stock="evolve" aria-pressed="false">库存可进化</button><button type="button" data-dex-stock="registered" aria-pressed="false">已登记</button><button type="button" data-dex-stock="all" aria-pressed="false">全部</button>
          </div><div class="pc-dex-filters"><select aria-label="图鉴类别" id="pc-dex-mode"><option value="bonus">异色属性加成</option><option value="ordinary">普通图鉴</option><option value="forms">全部异色形态</option></select>
          <select aria-label="地区" id="pc-dex-region"><option value="all">全部地区</option><option value="kanto">关都</option><option value="johto">城都</option><option value="hoenn">丰缘</option><option value="sinnoh">神奥</option><option value="unova">合众</option><option value="kalos">卡洛斯</option><option value="other">特殊</option></select>
          <select aria-label="登记状态" id="pc-dex-stock"><option value="missing" selected>未登记</option><option value="registered">已登记</option><option value="evolve">库存可进化</option><option value="all">全部</option></select>
          </div>
          <div class="pc-dex-list-head"><p id="pc-dex-status" role="status"></p><div class="pc-dex-pagination"><button id="pc-dex-prev" type="button" aria-label="上一页">‹</button><span id="pc-dex-page" aria-live="polite">1 / 1</span><button id="pc-dex-next" type="button" aria-label="下一页">›</button></div></div>
          <div id="pc-dex-rows"></div>
          </section>
        </section>
        <div id="pc-road-panel" role="tabpanel" aria-labelledby="pc-tab-road" hidden>
            <div id="pc-road-replace-banner" hidden><strong id="pc-road-replace-label"></strong><button type="button" id="pc-road-replace-back">返回当前任务</button></div>
          <section id="pc-road-current" class="pc-road-current" aria-label="当前追踪目标">
            <div class="pc-road-current-head"><strong id="pc-road-current-label">当前目标</strong></div>
            <div id="pc-track" aria-live="polite"></div>
            <p id="pc-road-task-hint" class="pc-capture-last" role="status" hidden></p><p id="pc-road-task-eta" class="pc-capture-last" hidden></p>
            <p id="pc-arrival-risk" class="pc-capture-last" role="status"></p>
            <p id="pc-selection-note" class="pc-capture-last" role="status"></p>
            <p id="pc-capture-last" class="pc-capture-last" role="status"></p>
            <div id="pc-road-execution-recovery" class="pc-candidate-filters" hidden><small id="pc-road-execution-reason" role="status"></small><button type="button" id="pc-road-execution-reset">核对后解除保护</button></div>
            <div id="pc-road-task-actions" class="pc-road-task-actions" role="group" aria-label="当前追踪操作" hidden><div id="pc-road-task-summary" class="pc-road-task-summary" hidden><strong id="pc-road-settings-target"></strong><small id="pc-road-settings-state"></small></div><button type="button" id="pc-road-task-pause" title="暂停保留目标，继续后仍追当前目标">暂停</button><button type="button" id="pc-road-task-change">换一只</button><button type="button" id="pc-road-task-more" aria-expanded="false" aria-controls="pc-road-task-menu">停止追踪</button><div id="pc-road-task-menu" class="pc-road-task-menu" hidden><button type="button" id="pc-road-task-settings">追踪设置</button><small id="pc-road-task-confirm-message">取消会移除当前目标并停止追踪。</small><button type="button" id="pc-road-task-keep">返回</button><button type="button" id="pc-road-task-stop">确认取消</button></div></div>
            <small id="pc-road-switch-reason" class="pc-capture-last" role="status" hidden></small>
          </section>
          <section id="pc-road-controls" aria-label="追踪控制与状态">
            <div id="pc-home-padding" role="group" aria-label="垫步快捷设置"><button type="button" id="pc-road-task-detail" aria-expanded="false" aria-controls="pc-road-detail">速度与详情 ▾</button></div>
            <button type="button" id="pc-road-stop-record" hidden>查看本轮追踪记录 ›</button>
                        <p id="pc-road-task-k" class="pc-capture-last" hidden></p><p id="pc-pace" class="pc-capture-last">正在采样实际遭遇速度</p>
          <div class="pc-road-metrics"><details class="pc-metrics-details">
            <summary title="进度与实际加成" aria-label="最近闪点，展开或收起进度与实际加成"><span class="pc-status-box" id="pc-status">正在读取预测…</span><button type="button" id="pc-road-near" hidden>看近点</button><button id="pc-road-comparison" type="button" hidden></button><span class="pc-more">详情</span></summary>
            <div id="pc-status-details"></div>
          </details>
            <details id="pc-nearest-diagnostic" class="pc-nearest-diagnostic">
              <summary><span id="pc-nearest-summary">最近闪点诊断 · 正在计算…</span></summary>
              <div id="pc-nearest-details"></div>
              <p id="pc-road-rng-status" hidden></p>
            </details>
          </div>
          <details id="pc-road-near-plans" hidden><summary>查看近点用果及范围外详情</summary><div id="pc-road-near-plan-rows"></div></details>
          <div id="pc-reservation-actions" class="pc-candidate-filters" hidden><button type="button" id="pc-reservation-view" title="仅切换候选浏览到目标K，不改变目标或自动操作" aria-label="查看目标闪点：仅切换候选浏览到目标K，不改变目标或自动操作">查看目标闪点</button><button type="button" id="pc-reservation-cancel" hidden>取消目标</button></div>
          </section>
          <section id="pc-road-detail" class="pc-road-view" aria-label="运行详情" hidden>
            <div class="pc-road-view-head pc-road-back-head"><button type="button" id="pc-road-detail-back">收起 ▴</button><strong>进度与速度</strong></div>
          <div class="pc-road-progress">
            <details class="pc-padding-options" id="pc-padding-options" hidden><summary>运行详情</summary>
              <div class="pc-run-info" role="region" aria-label="垫步运行详情">
                <div class="pc-road-popover-head"><strong>垫步测速</strong><button type="button" id="pc-road-run-close" aria-label="关闭运行详情">×</button></div>
                <div id="pc-speed-tools"><button type="button" id="pc-speed-test">智能测速</button> <button type="button" id="pc-speed-clear">清除测速记录</button></div>
                <div class="pc-run-section"><strong>运行状态</strong><p id="pc-padding-status" role="status"></p><p id="pc-padding-brief"></p></div>
                <div class="pc-run-section"><strong>实际速度</strong><p id="pc-padding-measure"></p><p id="pc-padding-compare"></p></div>
                <details class="pc-run-diagnostic"><summary>详细诊断</summary><p id="pc-padding-tip"></p><p id="pc-padding-diagnostic"></p></details>
              </div>
            </details>
          </div>
          </section>
          <div id="pc-road-view-tabs" class="pc-road-view-tabs" role="tablist" aria-label="路闪查找方式"><button type="button" id="pc-road-browser-back" role="tab" aria-selected="true" aria-controls="pc-road-home">找一只</button><button type="button" id="pc-road-browse-all" role="tab" aria-selected="false" aria-controls="pc-road-browser">看全部机会</button><button type="button" id="pc-road-settings-open" aria-label="路闪设置">追踪设置</button><button type="button" id="pc-road-browser-settings" aria-label="路闪设置" hidden>设置</button></div>
          <section id="pc-road-home" class="pc-road-view" aria-label="闪光追踪">
            <header class="pc-road-welcome"><strong>你想找哪只闪光精灵？</strong><p>按当前进度预测闪光遇敌机会。点击追踪才会开始，遇到不代表一定捕获。</p></header>
            <section id="pc-road-pick" aria-label="推荐一只" hidden><strong>推荐一只</strong><div id="pc-road-pick-card"></div></section>
            <div class="pc-road-searchbar" role="search">
              <input id="pc-road-search" type="search" maxlength="80" placeholder="输入名字或编号，可查形态" aria-label="查找想抓的精灵" autocomplete="off" aria-controls="pc-road-suggestions pc-road-target-results">
              <button type="button" id="pc-road-filter-clear" aria-label="清空精灵名称">×</button>
              <button type="button" id="pc-road-find" class="pc-road-primary">找这只</button>
            </div>
            <div id="pc-road-suggestions" class="pc-road-choices" hidden></div>
            <div id="pc-road-recent" class="pc-road-choices pc-road-recent" aria-label="近期搜索" hidden></div>
            <div id="pc-road-near-preview" class="pc-road-choices" aria-label="最近可抓闪光" hidden></div>
            <div class="pc-road-query-buttons" role="group" aria-label="当前查询的可选方案">
              <button id="pc-road-query-random" type="button" hidden>查看更近的概率路线</button>
              <button id="pc-road-query-direct" type="button" hidden>无需额外用果</button>
              <button id="pc-road-query-fruit" type="button" hidden>查看用果方案</button>
              <button id="pc-road-query-save" type="button" hidden>收藏这只（不授权）</button>
            </div>
            <div class="pc-road-query-tools"><label id="pc-road-query-count-label" hidden>目标数量 <input id="pc-road-query-count" type="number" min="1" max="99" value="1" step="1" aria-label="目标数量"></label><p id="pc-road-query-status" role="status"></p></div>
            <div id="pc-road-target-results" class="pc-road-target-results" aria-live="polite" hidden></div>
          </section>
          <section id="pc-road-browser" class="pc-road-view" aria-label="全部闪点" hidden>
          <details id="pc-outside-filter-target" class="pc-outside-filter-target" hidden><summary>当前追踪目标</summary><div id="pc-pinned-target"></div></details>
            <section class="pc-candidates" aria-label="闪光候选">
              <div class="pc-road-overview">
                <div class="pc-candidate-filters pc-road-scope-filters" aria-label="稀有度及名称">
              <select id="pc-road-rarity" aria-label="按稀有度筛选"><option value="all">全部</option><option value="common">常见</option><option value="uncommon">少见</option><option value="rare">稀有</option></select>
                  <input id="pc-road-browse-search" type="search" maxlength="80" placeholder="筛当前列表" aria-label="筛选当前闪点的精灵" autocomplete="off">
                </div>
              <div class="pc-road-browse-prefs" aria-label="仅浏览偏好"><select id="pc-road-browse-scope" aria-label="仅列表范围"><option value="all">全部闪光</option><option value="bonus">补加成图鉴</option><option value="missing">全部未登记</option></select><select id="pc-road-browse-sort" aria-label="仅列表排序"><option value="dex">补图鉴优先</option><option value="rarity">稀有度优先</option><option value="near">较早入图</option></select></div>

              </div>
            <div class="pc-list-title"><div><strong>可追踪候选</strong><span id="pc-road-sort-label">属性加成优先 · 同类补图鉴收益优先</span></div><div class="pc-candidate-filters pc-road-browse-controls" aria-label="未来闪点浏览">
              <button type="button" id="pc-road-prev">‹ 上个</button>
              <button type="button" id="pc-road-next">下个 ›</button>
              <button type="button" id="pc-road-default">推荐</button>
            </div><div class="pc-candidate-filters pc-road-search-filters" aria-label="按批找点与重置">
                  <button type="button" id="pc-road-browse-find" title="仅预览下一批匹配当前筛选的闪点，不启动追踪">按批找点</button>
                  <button type="button" id="pc-road-browse-clear">重置</button>
                </div><span class="pc-count" id="pc-count" title="当前筛选 / 当前范围可追踪总数">—</span><button type="button" id="pc-road-top" aria-label="返回路闪状态顶部">↑ 顶部</button></div>
            <div class="pc-candidate-notices"><p id="pc-road-browse-status" class="pc-capture-last" role="status" title="查看闪点不会自动切换追踪目标"></p>
            <p id="pc-target-berry-status" class="pc-capture-last" role="status"></p>
            <div class="pc-preview" id="pc-preview"></div></div>
            <div class="pc-list" id="pc-list">正在计算…</div>
          </section>

          </section>
          <section id="pc-road-settings-page" class="pc-road-view" aria-label="路闪设置" hidden>
            <details id="pc-road-settings" class="pc-road-settings" open><summary class="pc-road-settings-native">设置</summary>
              <div class="pc-settings-body" role="region" aria-label="路闪设置">
                <header class="pc-road-view-head pc-road-back-head pc-road-settings-head"><button type="button" id="pc-road-settings-close" aria-label="返回上一页">‹ 返回</button><strong id="pc-road-settings-title">路闪设置</strong><select id="pc-road-group-switch" aria-label="切换设置分类" hidden></select><button type="button" id="pc-road-settings-done" hidden>完成</button></header>
                <section id="pc-road-settings-menu" class="pc-road-settings-menu" aria-label="设置分类">
                  <p id="pc-road-settings-fixed-note" class="pc-road-settings-note" hidden>指定目标模式：仅追这只精灵。下列补图鉴偏好不会改变当前目标。</p>
                  <div class="pc-road-settings-group">
                    <button type="button" id="pc-road-pref-dex" aria-controls="pc-road-pref-dex-page"><span><strong>自动补图鉴</strong><small id="pc-road-pref-dex-value">读取偏好…</small></span><b aria-hidden="true">›</b></button>
                    <button type="button" id="pc-road-pref-route" aria-controls="pc-road-pref-route-page"><span><strong>赶路方式</strong><small id="pc-road-pref-route-value">读取偏好…</small></span><b aria-hidden="true">›</b></button>
                    <button type="button" id="pc-road-pref-fruit" aria-controls="pc-road-pref-fruit-page"><span><strong>自动用果</strong><small id="pc-road-pref-fruit-value">读取偏好…</small></span><b aria-hidden="true">›</b></button>
                    <button type="button" id="pc-road-pref-interrupt" aria-controls="pc-road-pref-interrupt-page"><span><strong>中断处理</strong><small id="pc-road-pref-interrupt-value">读取偏好…</small></span><b aria-hidden="true">›</b></button>
                    <button type="button" id="pc-road-pref-display" aria-controls="pc-road-pref-display-page"><span><strong>候选显示</strong><small id="pc-road-pref-display-value">读取偏好…</small></span><b aria-hidden="true">›</b></button>
                  </div>
                  <div class="pc-road-settings-group">
                    <button type="button" id="pc-road-pref-journal" aria-controls="pc-road-pref-journal-page"><span><strong>追踪记录与排查</strong><small>已记录状态与脱敏导出</small></span><b aria-hidden="true">›</b></button>
                    <button type="button" id="pc-road-pref-help" aria-controls="pc-road-pref-help-page"><span><strong>使用说明</strong><small>抓捕、赶路及用果规则</small></span><b aria-hidden="true">›</b></button>
                  </div>
                </section>
                <section id="pc-road-pref-dex-page" class="pc-road-pref-page" aria-label="自动补图鉴" hidden>
                  <p class="pc-road-settings-note">仅在自动补图鉴模式中生效，不会变更已经指定的追踪目标。</p>
                  <div class="pc-settings-common pc-road-dex-prefs">
                    <label class="pc-road-pref">优先抓哪些<select id="pc-road-scope" aria-label="候选范围"><option value="bonus">属性加成优先</option><option value="missing">全部未登记闪光</option><option value="all">全部闪光（含重复）</option></select></label>
                    <label class="pc-road-pref">先抓哪只<select id="pc-road-sort" aria-label="候选排序方式"><option value="dex">补图鉴优先</option><option value="near">优先近点</option><option value="rarity">稀有度优先</option></select></label>
                  </div>
                  <details class="pc-road-auto-filter"><summary>可选：限定自动追踪范围</summary><div class="pc-road-dex-prefs"><label class="pc-road-pref">名称限制<input id="pc-road-auto-name" type="text" maxlength="80" placeholder="不限名称"></label><label class="pc-road-pref">稀有度<select id="pc-road-auto-tier"><option value="all">全部</option><option value="common">常见</option><option value="uncommon">少见</option><option value="rare">稀有</option></select></label></div><small>用于首页推荐、自动补图鉴及中断重选，与全部闪点浏览筛选分开。</small></details>
                  <div class="pc-road-pref-explain"><strong>当前范围说明</strong><p id="pc-road-pref-scope-explain">补加成图鉴，含可进化补齐的已登记精灵。</p><strong>当前排序说明</strong><p id="pc-road-pref-sort-explain">优先按图鉴和属性加成收益。</p></div>
                </section>
                <section id="pc-road-pref-route-page" class="pc-road-pref-page" aria-label="赶路方式" hidden>
                  <p class="pc-road-settings-note">垫步决定抵达目标闪点前在哪里刷，临近目标仍须核实安全入图窗口。</p>
                  <div id="pc-route-controls">
                  <div class="pc-road-route-prefs">
                    <label class="pc-road-pref">加速赶路（垫步）<select id="pc-padding-mode" aria-label="自动垫步"><option value="off">正常遇敌</option><option value="speed">速度优先</option><option value="giant">巨人优先</option><option value="custom">指定地图</option></select></label>
                    <label class="pc-road-pref" id="pc-padding-cutoff-field" hidden>刷法<select id="pc-padding-cutoff"><option value="opening">前段草</option><option value="grass">全部草</option><option value="items">含道具</option></select></label>
                  </div>
                  <div class="pc-padding-fields" id="pc-padding-fields" hidden><label id="pc-padding-chapter-field" hidden>地图<select id="pc-padding-chapter"><option value="-1">请选择已解锁地图</option></select></label>
                  <label class="pc-label"><input type="checkbox" id="pc-padding-speed-learning"><span class="pc-control-name">不看战斗打得快</span></label><p id="pc-padding-speed-status" class="pc-road-settings-note" role="status">默认关闭。临时关闭原生战斗动画，停手后学习速度，退出垫步恢复原设置。</p></div>
                  </div>
                  <div class="pc-road-pref-explain"><p id="pc-road-pref-route-explain">关闭：留在当前路线。</p></div>
                </section>
                <section id="pc-road-pref-fruit-page" class="pc-road-pref-page" aria-label="自动用果" hidden>
                  <div class="pc-settings-common"><section class="pc-fruit-controls" aria-label="智能树果设置"><strong>智能用果</strong><div class="pc-fruit-mode" role="group" aria-label="智能树果"><div class="pc-mode-buttons"><button type="button" id="pc-track-berry" aria-pressed="false" title="长期授权临近自动使用有收益的遭遇果。关闭时仍可单次明确授权所选目标。">智能用果：关</button></div></div>
                  <div id="pc-extra-fruit" hidden><span>额外授权</span><label class="pc-label" title="允许使用蔓莓果和金色蔓莓果"><input type="checkbox" id="pc-target-capture">捕获果（蔓莓果、金色蔓莓果）</label><label class="pc-label"><input type="checkbox" id="pc-target-shiny">星桃果（异色）</label></div>
                  <small class="pc-fruit-note">默认遭遇果：樱子果、墨莓果、蕉香果、谜芝果。关闭时仍展示用果候选；单次确认仅授权本目标，不扩大长期授权。</small></section></div>
                </section>
                <section id="pc-road-pref-interrupt-page" class="pc-road-pref-page" aria-label="中断处理" hidden>
                  <div class="pc-settings-common"><label class="pc-label"><input type="checkbox" id="pc-auto-reselect"><span class="pc-control-name">中断后自动重选</span></label><label class="pc-reselect-delay" id="pc-road-reselect-delay">中断等待 <input type="number" id="pc-reselect-seconds" min="5" max="300" step="1" value="30"> 秒</label></div><p class="pc-road-settings-note">自动补图鉴可按当前偏好重选；指定追踪只会寻找同一目标。手动暂停或结果未知不会自动恢复。</p>
                </section>
                <section id="pc-road-pref-display-page" class="pc-road-pref-page" aria-label="候选显示" hidden><div class="pc-settings-common"><label class="pc-label"><input type="checkbox" id="pc-show-all"><span class="pc-control-name">查看不可捕获的候选</span></label><label class="pc-label"><input type="checkbox" id="pc-show-details"><span class="pc-control-name">候选详细信息</span></label></div><p class="pc-road-settings-note">只改变浏览列表的信息显示，不改变指定目标的捕获条件或用果授权。</p></section>
                <section id="pc-road-pref-help-page" class="pc-road-pref-page" hidden><details class="pc-help"><summary>使用说明</summary><div class="pc-help-body"><p><b>选择目标：</b>找这只并选定抓捕方案才启动追踪。最近闪点和推荐目标可能不同；随机进化形态需明确允许。</p><p><b>自动追踪：</b>垫步可选速度或地图，临近目标按真实落点进图；当前地图已对准时无需重开。战斗、奖励、弹窗和果效变化会自动复核，未确认进图或存档回退需手动核对。</p><p><b>智能树果：</b>普通浏览仅预演；开启智能用果可持续辅助追踪，关闭时可单次授权目标所需树果。捕获果、星桃果仍需额外授权。收起面板不停止已开启的功能。</p></div></details></section>
                <section id="pc-road-pref-journal-page" class="pc-road-pref-page" hidden><details id="pc-road-journal" class="pc-road-journal"><summary>追踪记录与排查</summary><div class="pc-journal-body"><p role="status"></p><div><button type="button" data-journal="all" hidden>查看全部记录</button><button type="button" data-journal="export">导出脱敏记录</button><button type="button" data-journal="clear">清空记录</button></div><ol></ol></div></details></section>
              </div>
            </details>
            <label hidden><input type="checkbox" id="pc-auto-track"${defaults.autoTrack ? ' checked' : ''}><span id="pc-auto-track-label">自动追踪</span></label>
          </section>
          <section id="pc-road-auto-section" class="pc-road-entry-grid" aria-label="自动补图鉴">
            <details id="pc-road-auto-intent"><summary>自动补图鉴</summary><p id="pc-road-auto-intent-note">正在读取本账号的追踪范围与用果权限。</p><button type="button" id="pc-road-auto-recommend" class="pc-road-entry"><strong>开始自动补图鉴</strong><small>优先未持有的家族，跳过已满家族；无补图鉴目标时追预计必出的可捕获候选，不额外用果。</small><span aria-hidden="true">›</span></button></details>
          </section>
        </div>
        <section id="pc-offline-panel" role="tabpanel" aria-labelledby="pc-tab-offline" hidden>
          <div class="pc-page-heading"><div><strong>神兽抓捕</strong><p>定向抓捕、单独垫刀、离线结算</p></div><button type="button" id="pc-offline-guide-open" aria-haspopup="dialog" aria-controls="pc-offline-guide" aria-expanded="false">使用手册</button></div>
          <div class="pc-offline-tabs pc-boss-tabs" role="tablist" aria-label="神兽抓捕模式">
            <button type="button" id="pc-boss-k-tab-target" class="pc-offline-tab on" role="tab" aria-selected="true" aria-controls="pc-boss-k">定向抓捕</button>
            <button type="button" id="pc-boss-k-tab-pad" class="pc-offline-tab" role="tab" aria-selected="false" aria-controls="pc-boss-k">单独垫刀</button>
            <button type="button" id="pc-boss-k-tab-offline" class="pc-offline-tab" role="tab" aria-selected="false" aria-controls="pc-boss-k-offline">离线结算</button>
          </div>
          <section class="pc-auto-card pc-boss-card" id="pc-boss-k" role="tabpanel" aria-labelledby="pc-boss-k-tab-target">
            <div class="pc-auto-heading"><strong id="pc-boss-k-heading">指定神兽</strong><span id="pc-boss-k-current" class="pc-auto-state">等待核实 K</span></div>
            <div id="pc-boss-k-config">
              <div class="pc-boss-target-field"><label for="pc-boss-k-target" id="pc-boss-k-target-caption">选择目标神兽</label><select id="pc-boss-k-target"><option value="">等待核实真实目标</option></select></div>
              <div class="pc-boss-manual-field" id="pc-boss-k-manual-field" hidden><label for="pc-boss-k-manual">停止 K</label><input id="pc-boss-k-manual" type="number" min="1" step="1" inputmode="numeric" placeholder="输入目标 K"><button type="button" id="pc-boss-k-manual-set">确定</button></div>
              <div class="pc-boss-plan" id="pc-boss-k-plan" hidden>
                <div class="pc-boss-plan-head"><strong id="pc-boss-k-plan-name"></strong><span id="pc-boss-k-plan-k"></span></div>
                <div class="pc-boss-plan-metrics"><div><small>还需垫刀</small><b id="pc-boss-k-gap">—</b></div><div><small>垫刀来源</small><b id="pc-boss-k-plan-source">—</b></div></div>
                <p id="pc-boss-k-plan-note" class="pc-auto-help"></p>
              </div>
            </div>
            <p id="pc-boss-k-monitor" class="pc-boss-monitor" role="status"></p>
            <div class="pc-boss-actions">
              <button type="button" id="pc-boss-k-auto-stop" class="pc-boss-primary" hidden>开始定向抓捕</button>
              <button type="button" id="pc-boss-k-readonly" hidden>仅监测</button>
              <button type="button" id="pc-boss-k-go-offline" hidden>去开启自动抓取</button>
              <button type="button" id="pc-boss-k-stop" class="pc-boss-primary" hidden>停止任务</button>
              <button type="button" id="pc-boss-k-refresh">刷新预测</button>
            </div>
            <details id="pc-boss-k-advanced" class="pc-boss-advanced"><summary>其他捕获机会与垫刀设置</summary>
              <p id="pc-boss-k-status" class="pc-auto-help">仅读取预测，不消耗资源。</p>
              <label id="pc-boss-k-source-row" hidden>垫刀来源<select id="pc-boss-k-source" aria-label="每日团闪垫刀来源"></select></label>
              <div id="pc-boss-k-rows" class="pc-offline-catchable-list"></div>
              <div class="pc-offline-catchable-head pc-boss-pagination"><button type="button" id="pc-boss-k-prev" disabled>上页</button><span id="pc-boss-k-page"></span><button type="button" id="pc-boss-k-next" disabled>下页</button></div>
            </details>
          </section>
          <div id="pc-boss-k-offline" role="tabpanel" aria-labelledby="pc-boss-k-tab-offline" hidden>
          <section class="pc-offline-focus" aria-label="当前神兽任务"><div><strong id="pc-offline-focus-name">神兽抓捕</strong><span id="pc-offline-focus-phase">正在核对</span></div><p id="pc-offline-focus-detail">正在读取当前账号的目标与进度。</p></section>
          <div class="pc-offline-mode-head">
            <div class="pc-offline-tabs" role="tablist" aria-label="离线模式">
              <button type="button" id="pc-offline-tab-manual" class="pc-offline-tab" role="tab" aria-selected="false">手动预测</button>
              <button type="button" id="pc-offline-tab-auto" class="pc-offline-tab on" role="tab" aria-selected="true">自动抓取</button>
            </div>
            <div class="pc-offline-mode-hint"><span class="pc-offline-hint-icon" aria-hidden="true">ⓘ</span><span class="pc-offline-hint-manual">预测窗开启时暂停在线追踪和续吃；关闭或刷新后恢复。</span><span class="pc-offline-hint-auto">自动抓取期间暂停在线追踪和续吃，结束后恢复。</span></div>
            <p id="pc-offline-message" class="pc-offline-note" role="status"></p>
          </div>
          <div id="pc-offline-manual-view" hidden><h4 class="pc-section-name">单次预测</h4>
            <p class="pc-offline-note">规则准备好后关闭游戏标签，保留预测窗，到点重进结算。</p>
            <div class="pc-offline-actions"><button type="button" id="pc-offline-open">打开独立预测窗</button><button type="button" id="pc-offline-resume">恢复在线操作</button></div>
          </div>
          <div id="pc-offline-auto-view">
            <div class="pc-offline-risk" role="note" aria-label="自动抓取风险提示"><span class="pc-risk-icon" aria-hidden="true">⚠</span><div><strong>自动抓取风险提示</strong><p>自动抓取会模拟点击游戏按钮、频繁刷新与结算，可能被游戏判定为异常操作，风险请自行承担。</p></div></div>
            <section class="pc-auto-card pc-offline-mode" aria-label="自动抓取控制">
              <div class="pc-auto-heading"><strong>当前神兽自动抓取</strong><span id="pc-auto-state" class="pc-auto-state">未启用</span></div>
              <p class="pc-auto-copy">先进入神兽捕获战，再开启自动抓取。自动预测、等待并继续结算。</p>
              <label class="pc-label" title="自动版使用 Worker 引擎，检测到神兽捕获战后自动离开、离线模拟、到点自动点击原生“继续”结算；新版按固定投球序列推进；旧版按旧重抽规则"><input type="checkbox" id="pc-offline-auto-v2"><span class="pc-control-name">启用自动抓取</span></label>
              <details id="pc-offline-parameters"><summary id="pc-offline-param-summary">离线设置 · 正在读取</summary><div class="pc-offline-auto-fields">
                <label><span>单轮等待</span><span class="pc-auto-input"><input type="number" id="pc-offline-auto-cut" min="1" max="120" step="1" value="8"> 分钟</span></label>
                <label><span>自动轮次上限</span><span class="pc-auto-input"><input type="number" id="pc-offline-auto-limit" min="0" max="500" step="1" value="100"> 次</span></label>
              </div>
              <p class="pc-auto-help">新版神兽按固定投球序列推进，旧版按重抽规则；达到轮次上限后停止。</p></details>
            </section>
            <section class="pc-auto-card pc-offline-catchable" aria-label="批量扫荡">
              <div class="pc-auto-heading"><strong>批量扫荡</strong><span id="pc-sweep-count" class="pc-auto-state">未选择目标</span></div>
              <p class="pc-auto-copy">先用自有队伍复测 300 场，达到最低胜率再进图。</p>
              <div class="pc-offline-catchable-head">
                <strong>扫荡目标</strong>
                <button type="button" id="pc-offline-sweep-all">全选</button>
                <button type="button" id="pc-offline-sweep-clear">清空</button>
                <button type="button" id="pc-offline-list-refresh">刷新列表</button>
              </div>
              <div class="pc-auto-action"><button type="button" id="pc-offline-sweep" class="primary" disabled>请先勾选扫荡目标</button></div>
              <div id="pc-offline-catchable-list" class="pc-offline-catchable-list">先刷新列表，再选择当前可抓的目标。</div>
              <div class="pc-offline-winrate-row" id="pc-offline-winrate-group" role="radiogroup" aria-label="最低胜率阈值">
                <span class="pc-offline-winrate-label">配队最低胜率</span>
                <button type="button" class="pc-winrate-btn" data-winrate="50" aria-pressed="false">≥ 50%</button>
                <button type="button" class="pc-winrate-btn" data-winrate="75" aria-pressed="true">≥ 75%</button>
                <button type="button" class="pc-winrate-btn" data-winrate="90" aria-pressed="false">≥ 90%</button>
              </div>
              <label class="pc-label"><input type="checkbox" id="pc-sweep-ban" checked><span class="pc-control-name">胜率提高时临时禁用变化技</span></label>
              <label class="pc-label"><input type="checkbox" id="pc-sweep-borrow" checked><span class="pc-control-name">胜率不足时借用 1 只好友精灵</span></label>
              <p class="pc-auto-help">结算或停止后恢复临时禁招。助战获得友情点后，当天不能再借。</p>

              <details id="pc-sweep-skips" class="pc-auto-help" hidden><summary>跳过记录</summary><ol></ol></details>
            </section>
          </div>
          </div>
        </section>
      </div>
    </section>`;
  function status({ base, gap, targetK, phase, tier, actual, nearestGap = gap }) {
    const phaseLabel = { morning: '早晨', day: '白天', night: '夜晚' }[phase] || '';
    const nearest = Number.isFinite(nearestGap) ? `<strong>+${number(nearestGap)}</strong><span>场</span>` : '<span>暂无可核对闪点</span>';
    return `<span class="pc-summary-top"><span class="pc-next" title="普通野怪K全地图共用；此处按当前地区图鉴和实际树果加成显示最近普通野外闪点，与候选目标分别计算"><span>最近闪点</span>${nearest}</span><span class="pc-phase"><i></i>${phaseLabel}</span></span>`;
  }
  function statusDetails({ base, gap, targetK, actual }) {
    const bonus = actual ? `<span>${escape(actual.regionLabel)} · 当前路闪率 1/${number(actual.denominator)}（非捕获率）</span><span>${escape(actual.shinyLabel)} · 地区图鉴 ×${actual.dexMult}</span><span>捕获：${escape(actual.captureLabel)}</span>` : '';
    return `      <div class="pc-k-values"><span>当前 k <b>${number(base)}</b></span><span title="下方候选列表对应的目标，可能跳过途中其他闪光">候选目标 k <b>${number(targetK)}</b>（+${number(gap)} 场）</span></div>
      <div class="pc-tier" aria-label="当前实际加成">${bonus}</div>`;
  }
  function renderNearestDiagnostic(get, result) {
    const summary = get('pc-nearest-summary'), body = get('pc-nearest-details');
    const title = result ? `最近闪点诊断 · ${result.short}` : '最近闪点诊断 · 暂不可用';
    if (summary.textContent !== title) summary.textContent = title;
    const hint = result ? `最近闪点 +${number(result.gap)} 场` : '暂不可用';
    if (summary.title !== hint) summary.title = hint;
    const html = !result ? '<p>等待当前地区实时闪点数据。</p>' :
      `<p class="pc-diag-reason"><strong>${escape(result.reason)}</strong> · 最近闪点 +${number(result.gap)} 场</p>
        <div class="pc-diag-stats" aria-label="最近闪点统计">${[
          ['预计可捕获', result.catches], ['可补图鉴', result.gain], ['属性加成', result.bonusGain], ['安全候选', result.eligible]
        ].map(([label, value]) => `<div class="pc-diag-stat"><span>${label}</span><strong>${number(value)}</strong></div>`).join('')}</div>
        <p class="pc-diag-line">预测 ${result.items.length} 种 · 会脱球 ${result.flee} 种 · 待核对 ${result.unknown} 种</p>
        <p class="pc-diag-line">当前筛选：${byForm(result.includeNonBonusForms) ? result.visible + ' 个实际形态' : result.visibleGroups + ' 个基础图鉴组（' + result.visible + ' 个实际形态）'}（不含保留目标）</p>
        <details class="pc-diag-more"><summary>更多统计</summary><p>${result.reasons ? [
          ['投球未通过',result.reasons.flee],['判定待核实',result.reasons.unknown],['入图窗口不可用',result.reasons.unsafe],
          ['仅重复闪光',result.reasons.duplicate],['图鉴加成待核实',result.reasons.bonusUnknown],['不属于候选范围',result.reasons.scope],
          ['名称／稀有度过滤',result.reasons.filter],['符合当前筛选',result.reasons.current]
        ].filter(([,n])=>n>0).map(([label,n])=>label+' '+number(n)+' 种').join(' · ')+'<br>' : ''}有效遭遇路线 ${result.routes} 条 · 未登记闪光 ${result.unregistered} 种<br>已登记可进化补图鉴 ${result.evolutionGain} 种 · 无新增属性加成 ${result.nonBonus} 种（仅补图鉴 ${result.dexOnly} 种） · 加成待核实 ${result.bonusUnknown} 种</p></details>`;
    if (body.diagnosticMarkup !== html) {
      const open = body.querySelector?.('.pc-diag-more')?.open;
      body.innerHTML = html;
      const more = body.querySelector?.('.pc-diag-more');
      if (more && open) more.open = true;
      body.diagnosticMarkup = html;
    }
  }
  function renderNearPlans(get, { plans, outside, save, authorized, allowCapture, scope, filter, active, selected=[], readOnlyLookup=false } = {}) {
    const panel=get('pc-road-near-plans'), body=get('pc-road-near-plan-rows');
    if (!panel || !body) return;
    const shown = !!(plans?.length || outside?.length);
    if (!shown) { panel.hidden=true;panel.open=false;if(body.nearMarkup){body.innerHTML='';body.nearMarkup='';}return; }
    panel.hidden=false;
    const rules=root.PCG_BERRIES, permitted=row=>displayDexPass(row,scope)&&filterCandidates([row],filter).length;
    const rows = (plans || []).slice(0,12).map(({track,keys}) => {
      const fruit = keys.map(key=>rules.catalog[key].name+' ×1（库存 '+rules.count(save,key)+'）').join(' ＋ ');
      const replacement=readOnlyLookup?keys.map(key=>({key,active:rules.active(save,rules.catalog[key].family)}))
        .filter(v=>v.active&&v.active.key!==v.key).map(v=>rules.catalog[v.active.key]?.name).filter(Boolean):[];
      const shortage=keys.some(key=>rules.count(save,key)<1), capture=keys.some(key=>rules.catalog[key].family==='capture');
      const conflict=keys.some(key=>selected.some(k=>rules.catalog[k]?.family===rules.catalog[key].family&&k!==key));
      const label=!save?.items?'库存待核实':shortage?'库存不足':conflict?'同类果管理冲突 · 仅查看':!permitted(track)?'范围外 · 仅查看':capture?'捕获果方案 · '+(!allowCapture?'缺少额外授权 · ':'')+'仅试算（手动生效后重选）':
        readOnlyLookup?'图鉴查阅 · 手动生效后重选':!authorized?'仅预演 · 未授权自动预约':'下方树果预演可预约';
      return `<div class="pc-near-plan" data-pcg-key="fruit:${track.id}:${escape(keys.join(','))}"><strong>${root.PCG_MON_VISUALS?.thumb?.(track.id,true,true)||''}${escape(track.name)}</strong><span>${escape(label)}</span>
        <small>需${escape(fruit)}${replacement.length?' · 需替换当前'+escape(replacement.join('、')):''} · 图鉴 +${number(track.shinyGain ?? track.collection?.gain ?? 0)}${track.shinyBonusGain!=null?' · 加成 +'+number(track.shinyBonusGain):''}</small></div>`;
    });
    for (const row of (outside || []).slice(0,12)) rows.push(`<div class="pc-near-plan" data-pcg-key="outside:${row.id}"><strong>${root.PCG_MON_VISUALS?.thumb?.(row.id,true,true)||''}${escape(row.name)}</strong><span>仅查看 · ${escape(row.exclusion==='duplicate'?'已登记无新增收益':row.exclusion==='filter'?'名称／稀有度过滤':row.exclusion==='bonusUnknown'?'属性加成待核实':'不属于当前候选范围')}</span><small>预计投球通过 · 图鉴 +${number(row.collection?.gain ?? 0)}${row.shinyBonusGain!=null?' · 加成 +'+number(row.shinyBonusGain):''}</small></div>`);
    const html = '<p>按当前路线、果效与投球试算，不保证实际捕获，不消耗物品或切换目标。</p>'+
      (active?' <p>当前生效：'+escape(active)+'</p>':'')+rows.join('')+
      ((plans?.length||0)>12||(outside?.length||0)>12?'<small>仅列出前12种用果和前12种范围外候选；上方为全部统计。</small>':'');
    if (body.nearMarkup!==html) {patch(body,html);body.nearMarkup=html;}
  }
  function bindBerryMode(get, changed) {
    const toggle=get('pc-track-berry');let enabled=false;
    toggle.onclick = () => {
      const auto=toggle.getAttribute?.('aria-pressed')==='true'?false:toggle.getAttribute?true:!enabled;enabled=auto;
      toggle.setAttribute('aria-pressed',String(auto));toggle.textContent=auto?'智能用果：开':'智能用果：关';
      get('pc-extra-fruit').hidden=!auto;
      if(!auto)get('pc-target-capture').checked=get('pc-target-shiny').checked=false;
      changed(auto,!auto);
    };
  }
  function renderPreview(box, proposals, enabled, choose, unified=false) {
    if(unified){box.hidden=true;if(box.innerHTML)box.innerHTML='';box.previewMarkup='';return;}box.hidden=false;
    const details = box.querySelector?.('details');
    const html = proposals ? berryPreview(proposals, enabled) : '';
    if (box.previewMarkup !== html) {
      const scroll = box.scrollTop;
      patch(box,html);
      if (details?.open && proposals?.length) box.querySelector('details').open = true;
      box.previewMarkup = html;
      box.scrollTop = scroll;
    }
    box.querySelectorAll('[data-preview]').forEach(button => {
      button.onclick = () => choose(proposals[Number(button.dataset.preview)]);
    });
  }
  function berryPreview(proposals, enabled) {
    if (!proposals.length) return '<div class="pc-preview-empty">树果预演：无新增安全候选（已计入果效）</div>';
    const labels = { 'cheri-berry': '只遇常见', 'nanab-berry': '稀有 ×2', 'bluk-berry': '少见 ×2', 'enigma-berry': '未收录 ×3' };
    const rows = proposals.map(({ track, keys }, i) => {
      const berries = keys.map(key => root.PCG_BERRIES.catalog[key].name + ' ×1 · ' + labels[key]).join(' ＋ ');
      const chance = track.probability < 1 ? ' · 阶段 ' + +(track.probability * 100).toFixed(1) + '%' : '';
      return `<button type="button" data-pcg-key="preview:${track.id}:${escape(keys.join(','))}" data-preview="${i}" ${enabled ? '' : 'disabled'}>
        <strong class="pc-preview-mon">${root.PCG_MON_VISUALS?.thumb?.(track.id,true,true)||''}<span>${escape(track.name)} · ${rarityLabels[rarity(track.id)]}</span></strong><span>${enabled ? '预约追踪' : '仅预演'}</span>
        <small>目标 K ${number(track.K)} · 剩余 ${number(Math.max(0,track.K - (track.lastBase ?? track.K)))} 场 · 需${escape(berries)}</small><small>预计投球通过 · 可补图鉴 ${track.shinyGain} 项${chance}</small></button>`;
    }).join('');
    return `<details><summary>树果预演 · 可新增 ${proposals.length} 种</summary>
      <p>${enabled ? '展开时暂停自动选果。点击预约精灵，临近目标再使用必要树果。' : '仅试算。开启自动追踪并选择自动吃果后可预约。'}</p>${rows}</details>`;
  }
  function candidate(s, { hasShiny, chapter, need, active, pinned = false, state, readOnly=false, actionLabel='', distance=null, omitThumb=false }) {
    const outcome = s.captureOutcome || { state: 'unknown', label: '待核对', reason: '单次捕获条件尚未核对' };
    const provisional = pinned && state === 'deferred';
    const route=s.routePlan||s;
    const fruit=s.fruitPlan,fruitName=fruit?.keys.map(k=>root.PCG_BERRIES.catalog[k]?.name||k).join(' ＋ ');
    const narrow = !fruit && !pinned && readOnly && outcome.state === 'catch';
    const rateClass = fruit || provisional || narrow ? 'mid' : outcome.state === 'catch' ? 'hi' : outcome.state === 'flee' ? 'lo' : 'mid';
    const dexLabel = hasShiny ? '闪光图鉴已收录' : '闪光图鉴未收录';
    const gain = s.shinyGain > 0 ? `<span class="pc-shiny-gain" title="抓到此精灵后，沿最佳进化路径可新增 ${s.shinyGain} 项闪光图鉴；不是需要捕获的只数">${s.collection?.registered ? '进化补图鉴' : '可补图鉴'} ${s.shinyGain} 项</span>` : s.collection?.registered ? '<span class="pc-probability">已登记 · 可重复追踪</span>' : '';
    const bonus = s.shinyBonusGain === undefined ? '' : `<span class="pc-probability" title="沿进化路径可新增的闪光属性图鉴进度，已扣可进化库存；并非立即提高路闪概率">${bonusLabel(s.shinyBonusGain)}</span>`;
    const probability = s.probability < 1 ? `<span class="pc-probability" title="游戏随机决定进化阶段，此处为该阶段概率">遇到本形态 ${(s.probability * 100).toFixed(1)}%</span>` : '';
    const stages = (s.stageCandidates || []).filter(p => p.probability > 0);
    const familyText = stages.length > 1 ? stages.map(p => `${root.PC_DATA[p.id]?.n || '#' + p.id} ${(p.probability * 100).toFixed(1)}%${p.veiled ? '（暂不可捕获）' : ''}`).join(' / ') : '';
    const family = familyText ? `<span class="pc-row-family" title="当前路线家族候选：${escape(familyText)}。进化阶段随机，捕获结论仅对实际出现的阶段适用。">${s.deferred ? '当前家族候选（临近复核）' : '家族候选'}：${escape(familyText)}</span>` : '';
    const shiny = s.denominator ? `<span class="pc-shiny-odds" title="根据路线树果与地区图鉴">${fruit?'预演':'路线'}闪率 1/${number(s.denominator)}</span>` : '';
    const rarityBadge = `<span class="pc-probability">${rarityLabels[rarity(s.id)]}</span>`;
    const windowLabel = pinned && state === 'deferred' ? '<span class="pc-probability" title="接近目标时根据届时的时段与天气重新计算">临近核对路线</span>'
      : route.natural && s.natural ? '<span class="pc-probability">当前地图 · 无需重开</span>' : route.safe && route.precise ? '<span class="pc-probability">精准入图</span>' : route.safe ? `<span class="pc-probability" title="已逐点验证入图序号，提交前仍实时复核">多落点 ${route.window ? route.window.end - route.window.start + 1 : route.entries?.length || 0} 场</span>`
      : '<span class="pc-probability" title="当前不可追踪">暂不可追踪</span>';
    const explicitAction=!readOnly&&!active&&!pinned&&actionLabel;const noExtraFruit=explicitAction&&!fruit;
    const time = fruit ? (readOnly?'仅查看':explicitAction?(actionLabel.startsWith('改追')?'本次用果并改追':'本次用果并追踪'):s.fruitReason.startsWith('仅预演')?'本次用果并追踪':'开始追踪') : readOnly ? '仅查看' : s.natural && !pinned?'继续当前地图':pinned ? ({ paused: '追踪已暂停', holding: '等待自动恢复', completed: '本次已结束', missed: '已错过进图', waiting: '已进图等待', settling: '等待战斗结算' }[state] || (state === 'deferred' ? '距闪点 ' + number(need) + ' 场' : '本次已选')) : need === 0 ? '现在进图' : '再遇 ' + number(need) + ' 场';
    // 指定查询只比较距离、消耗与风险，列表浏览仍保留图鉴收益等数据。
    if (Number.isSafeInteger(distance) && !pinned) {
      const cost = fruit ? '需' + fruit.keys.map(k => {
        const item = root.PCG_BERRIES.catalog[k];
        const detail=s.fruitCost?.find(x=>x.key===k),budget=detail?' · 库存 '+(detail.stock??'待核实')+' / 保留 '+(detail.reserve??'待核实'):'';
        return (item?.name || k) + ' ×1' + budget + (item?.effect ? '（' + (item.minutes || 60) + ' 分钟，' + item.effect + '）' : '');
      }).join('、') : '无需额外用果';
      const action = readOnly ? '暂不可追踪' : active ? actionLabel || '当前目标' : fruit ? time : actionLabel || '开始追踪';
      const hint = fruit ? s.fruitReason : readOnly ? (narrow ? '入图窗口不足' : outcome.reason || outcome.label) :
        [outcome.label, outcome.note && !outcome.note.startsWith('无需捕获果') && outcome.note].filter(Boolean).join(' · ');
      return `<article class="pc-quick-plan" data-pcg-key="exact:${s.id}:${escape(s.K??'')}:${escape(fruit?.keys.join(',')||'route')}" data-active="${!!active}">
        <details class="pc-quick-details"><summary class="pc-quick-title" aria-label="查看${escape(s.name)}路线详情">${omitThumb?'':(root.PCG_MON_VISUALS?.thumb?.(s.id,true,true)||'')}<strong class="pc-row-name-text">${escape(s.name)}</strong><b>${number(Math.max(0,distance))} 场后</b></summary>
        <small>${escape(dexLabel)} · ${escape(outcome.reason||outcome.label)}</small>${probability}${family}</details>
        <span class="${fruit?'pc-quick-cost':'pc-road-no-extra-fruit'}">${escape(cost)}</span><span class="pc-quick-info">${escape([chapter,probability?'遇到本形态 '+(s.probability*100).toFixed(1)+'%（可能遇到同族）':'',hint].filter(Boolean).join(' · '))}</span>
        <button type="button" class="pc-row pc-quick-start" data-id="${s.id}" aria-pressed="${!!active}" data-outcome="${escape(fruit?'fruit':outcome.state)}"
          ${fruit?'data-fruit-plan="1"':''} ${readOnly||active?'disabled aria-disabled="true"':''}><span class="pc-row-start">${escape(action)}</span></button></article>`;
    }
    return `<button type="button" ${readOnly?'disabled aria-disabled="true"':''} class="pc-row${active ? ' active' : ''}" data-id="${s.id}" aria-pressed="${!!active}" data-pinned="${pinned}"${fruit?' data-fruit-plan="1"':''} data-outcome="${escape(fruit?'fruit':provisional ? 'unknown' : narrow ? 'narrow' : outcome.state)}" aria-label="${escape(s.name)}，${fruit?'需用果，'+escape(s.fruitReason):narrow?'暂不可追踪，'+escape(outcome.label):escape(outcome.label)}，${dexLabel}${familyText ? '，家族候选：' + escape(familyText) + '，进化阶段随机' : ''}${explicitAction?'，'+escape(fruit?time:actionLabel):''}">
      <span class="pc-row-main"><span class="pc-row-identity"><span class="pc-rate pc-capture-result ${rateClass}" title="${escape(fruit?s.fruitReason:outcome.reason)}"><strong>${fruit?'需用果':narrow ? '暂不可追踪' : escape(outcome.label)}</strong><span>${fruit?'未实际生效':provisional ? '临近复核' : narrow ? '预计投球通过' : '本次预计'}</span></span><span class="pc-row-name" title="${escape(s.name)}">${omitThumb?'':(root.PCG_MON_VISUALS?.thumb?.(s.id,true,true)||'')}<span class="pc-row-name-text">${escape(s.name)}</span></span>
      <span class="pc-row-badges">${gain}${bonus}${pinned ? '<span class="pc-probability">已选目标保留</span>' : ''}${probability}${rarityBadge}${noExtraFruit?'<span class="pc-probability pc-road-no-extra-fruit">当前果效 · 无需额外用果</span>':''}</span>${shiny?'<span class="pc-row-route-probability">'+shiny+'</span>':''}</span>${family}${fruit?'<span class="pc-row-capture-note pc-fruit-candidate-note">需'+escape(fruitName)+' ×1 · '+escape(s.fruitReason)+'</span>':''}
      ${s.collection ? `<span class="pc-row-collection" title="${escape(s.collection.note)}">${escape(s.collection.label)}${s.collection.coveredByStock ? ' · 库存可补此形态' : ''} · ${s.collection.familyNeed ? '家族需抓 ' + s.collection.familyNeed + ' 只' : '已有库存可补齐'}</span>` : ''}
      ${!fruit && outcome.note && !outcome.note.startsWith('无需捕获果') ? `<span class="pc-row-capture-note">${escape(outcome.note)}${provisional ? ' · 按当前加成' : ''}</span>` : ''}
      <span class="pc-row-meta"><span class="pc-row-location"><span class="pc-row-route-window">${windowLabel}</span><span class="pc-row-place" title="${escape(chapter)}">${escape(chapter)}</span></span><span class="pc-row-action"><span class="pc-row-time">${time}</span>${!fruit&&!readOnly&&!active&&!pinned?'<span class="pc-row-start">'+escape(explicitAction||'开始追踪')+'</span>':''}</span></span></span>
      <span class="pc-row-indicators"><span class="pc-choice" title="${active ? '当前追踪目标' : '点击选择追踪'}" aria-hidden="true">${active ? '✓' : ''}</span><span class="pc-dex-icon ${hasShiny ? 'have' : 'missing'}" title="${dexLabel}" aria-hidden="true">${hasShiny ? '✓' : '◇'}</span></span></button>`;
  }
  // 只解释能够从当前任务和同账号快照直接确认的等待；不改执行策略。
  function roadTaskHint({target,currentScope,running,offline,save,manualCheck,paddingMessage}){
    if(!target&&!running)return '';
    if(!currentScope||(target&&target.scope!==currentScope))return '等待核对当前账号与目标。';
    if(manualCheck)return '上次操作结果待核实，请先核对，不能重做该步骤。';
    if(!running||target?.paused||target?.failure||target?.restarted||target?.entered||target?.armed)return '';
    if(offline)return '离线神兽任务占用中。'+(target?'目标已保留，':'')+'离线操作结束后会复查。';
    if(save?.adv?.zone||save?.adv?.tower||save?.adv?.league)return '等待离开特殊地图。'+(target?'目标已保留，':'')+'回到普通地图后会复查。';
    if(save?.adv?.reward||save?.adv?.pending)return '等待游戏完成当前结算，随后复查。';
    if(save?.adv?.event)return '等待游戏当前活动结束，随后复查。';
    if(!target)return '自动补图鉴已开启，正在按当前偏好查找。可随时暂停或停止。';
    return paddingMessage?.includes('加速赶路待核验')?paddingMessage:'';
  }
  const trackId = target => Number.isSafeInteger(target.id)&&target.id>0 ? String(target.id) : '';
  const trackFailure = target => /^垫步来源核对未通过/.test(target.message);
  const trackWarning = target => /未通过|未能核对|待核实|不一致|进度回退|已停止|预计会脱球|捕获开关已关闭|已离开目标/.test(target.message);
  const trackStates = { pending: '追踪中', ready: '准备进图', deferred: '目标暂存', reserved: '等待时机', preparingFruit:'正在用果', holding: '等待恢复', waiting: '已进图', settling: '等待结算', missed: '已错过', paused: '已暂停', completed: '已结束' };
  const trackMessage = (target, failure) => failure?'赶路进度与预期不符，已停止。请重新查找这只精灵，核对方案后再追踪。':String(target.message??'');
  const trackRemaining = target => number(Math.max(0,target.remaining));
  const trackK = target => '目标 K '+number(target.K);
  const trackDistance = target => '<div class="pc-mission-distance"><span class="pc-mission-count"><span>距目标</span> <strong>'+trackRemaining(target)+'</strong> 场</span><small>'+trackK(target)+'</small></div>';
  const trackDiagnostics = target => '<details><summary>停止原因</summary><span>'+escape(target.message)+'</span></details>';
  function tracking(target) {
    if (!target) return '<div class="pc-track-idle"><span class="pc-track-symbol" aria-hidden="true">◎</span><div><strong>选择一只精灵，开始追踪</strong><span>选定目标后查看抓捕方案</span></div></div>';
    const sourceFailure=trackFailure(target), id=trackId(target);
    return `<div class="pc-track-card" data-target-id="${id}" data-state="${escape(target.state)}" data-warning="${trackWarning(target)}"><div class="pc-track-heading">${id?'<span class="pc-road-track-thumb">'+(root.PCG_MON_VISUALS?.thumb?.(target.id,true,true)||'')+'</span>':'<span class="pc-mission-insignia" aria-hidden="true">R</span>'}<strong title="${escape(target.name)}">${escape(target.name)}</strong><span class="pc-track-state">${trackStates[target.state] || '追踪中'}</span></div>${Number.isFinite(target.remaining)?trackDistance(target):''}<p>${escape(trackMessage(target,sourceFailure))}</p>${sourceFailure?trackDiagnostics(target):''}</div>`;
  }
  function renderTracking(box,target) {
    const card=box.querySelector?.('.pc-track-card');
    if(!target && box.querySelector?.('.pc-track-idle'))return;
    if(!target||!card||card.dataset.targetId!==trackId(target)){
      const html=tracking(target);patch(box,html);return;
    }
    // 距离、阶段和提示独立刷新；保留当前精灵已解码的图片、原生稀有度光效和失败降级状态。
    const text=(node,value)=>{const next=String(value??'');if(node.textContent!==next)node.textContent=next;};
    const heading=card.querySelector('.pc-track-heading'), name=heading.querySelector('strong');
    text(name,target.name);if(name.title!==String(target.name??''))name.title=String(target.name??'');
    const state=String(target.state??''), warning=String(trackWarning(target)), failure=trackFailure(target);
    if(card.dataset.state!==state)card.dataset.state=state;
    if(card.dataset.warning!==warning)card.dataset.warning=warning;
    text(heading.querySelector('.pc-track-state'),trackStates[target.state]||'追踪中');
    const distance=card.querySelector('.pc-mission-distance');
    if(Number.isFinite(target.remaining)){
      if(distance){text(distance.querySelector('strong'),trackRemaining(target));text(distance.querySelector('small'),trackK(target));}
      else heading.insertAdjacentHTML('afterend',trackDistance(target));
    }else distance?.remove();
    text(card.querySelector('p'),trackMessage(target,failure));
    const diagnostic=card.querySelector('details');
    if(failure){if(diagnostic)text(diagnostic.querySelector('span'),target.message);else card.insertAdjacentHTML('beforeend',trackDiagnostics(target));}
    else diagnostic?.remove();
  }
  root.PCG_HUD_UI = { roadTaskHint, renderOfflineFocus, showPage, normalizeScope, byForm, actionable, prioritizeReachable, displayGroupCount, groupCandidates, renderCandidateGroups, fruitCandidates, displayDexPass, displayDexCandidates, renderNearestDiagnostic, renderNearPlans, statusDetails, defaults, emblem, markup, status, candidate, bindBerryMode, renderPreview, berryPreview, tracking, renderTracking, rarity, rarityRank, filterCandidates, sortCandidates };
})(typeof window !== 'undefined' ? window : globalThis);
