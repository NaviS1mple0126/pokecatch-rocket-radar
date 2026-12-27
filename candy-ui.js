// One exact selected individual; compact quote, optional strategy comparison and advanced reserves.
(function(root){
  'use strict';
  const P=root.PCG_CANDY_PLANNER,labels={'exp-candy-s':'经验糖 S','exp-candy-m':'经验糖 M','exp-candy-xl':'经验糖 XL','exp-candy-big':'特大经验糖','rare-candy':'神奇糖果'},keys=[...P.EXP].reverse().concat(P.RARE);
  const policies={saveRare:'省神奇糖果',balanced:'智能均衡',expOnly:'不用神奇糖果',saveExp:'省经验糖果'};
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const name=id=>root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n||'#'+id,thumb=m=>root.PCG_MON_VISUALS?.thumb?.(m.id,m.shiny,true)||'';
  const gemLabel=k=>{const [type,level]=String(k).split(':');return ({normal:'一般',fire:'火',water:'水',electric:'电',grass:'草',ice:'冰',fighting:'格斗',poison:'毒',ground:'地面',flying:'飞行',psychic:'超能力',bug:'虫',rock:'岩石',ghost:'幽灵',dragon:'龙',dark:'恶',steel:'钢',fairy:'妖精'}[type]||type)+'·'+(['常见','少见','稀有','传说','至尊'][Number(level)]||'未知')+'宝石';};
  const fmt=n=>Number.isSafeInteger(n)?n.toLocaleString('zh-CN'):'—',sum=(bag,items)=>items.reduce((n,k)=>n+(bag?.[k]||0),0);
  const policyOpts=()=>Object.entries(policies).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('');
  function markup(){
    return '<section class="pc-candy" aria-label="糖果培养"><div id="pc-candy-top" class="pc-candy-top"><b>糖果库存</b><button type="button" id="pc-candy-refresh">刷新</button><button type="button" id="pc-candy-inventory-open" aria-expanded="true">收起</button></div>'+
      '<div id="pc-candy-inventory-panel" hidden><div id="pc-candy-stock" class="pc-candy-stock"></div></div><div id="pc-candy-recovery" hidden><p>上次操作结果待核实，请先在游戏中检查该精灵与库存。</p><label><input id="pc-candy-ack" type="checkbox"> 已核对</label><button id="pc-candy-clear" type="button">解除保护（保持暂停）</button></div>'+
      '<div id="pc-candy-picker"><div class="pc-candy-list-tabs" role="group" aria-label="培养名单范围"><button id="pc-candy-list-team" type="button" aria-pressed="false">我的队伍</button><button id="pc-candy-list-all" type="button" aria-pressed="true">全部精灵</button></div>'+
      '<div class="pc-candy-picker-tools"><input type="search" id="pc-candy-search" placeholder="名称 / 图鉴编号" aria-label="搜索宝可梦"><button type="button" id="pc-candy-filter-open" aria-expanded="false">高级</button></div><div class="pc-candy-filters"><label><input id="pc-candy-ranked" type="checkbox"> 已升阶未满级</label><label><input id="pc-candy-shiny" type="checkbox"> 异色</label><label><input id="pc-candy-legend" type="checkbox"> 传说</label><button type="button" id="pc-candy-filter-clear">重置</button></div><div id="pc-candy-filter-panel" hidden><label class="pc-candy-uid-label">按完整个体编号<input type="search" id="pc-candy-uid-search" aria-label="按完整个体编号搜索" placeholder="完整编号，非图鉴号"></label></div>'+
      '<div id="pc-candy-sort-wrap" hidden><span id="pc-candy-match-count"></span><label>排序 <select id="pc-candy-sort"><option value="default">异色、传说优先</option><option value="level">等级从高到低</option><option value="rank">阶级从高到低</option><option value="team">队伍优先</option><option value="recent" id="pc-candy-sort-recent">最近喂过糖</option></select></label></div><button type="button" id="pc-candy-search-all" hidden>在全部精灵中查看 ›</button><div class="pc-candy-page" id="pc-candy-page-wrap" hidden><span id="pc-candy-page" role="status"></span><div class="pc-candy-pagination" id="pc-candy-pagination" hidden><button type="button" id="pc-candy-prev" aria-label="上一页">‹</button><button type="button" id="pc-candy-next" aria-label="下一页">›</button></div></div><div id="pc-candy-list"></div><button type="button" id="pc-candy-roster-retry" hidden>重新读取名单</button><details id="pc-candy-roster-details" hidden><summary>名单读取详情</summary><small id="pc-candy-roster-proof"></small></details></div>'+
      '<div id="pc-candy-detail" hidden><div id="pc-candy-decision"><div class="pc-candy-head"><button type="button" id="pc-candy-back">‹ 名单</button><div class="pc-candy-head-tools"><button type="button" id="pc-candy-reload">重新核实</button><button type="button" id="pc-candy-settings" aria-label="培养高级设置">⚙</button></div></div><div id="pc-candy-member" class="pc-candy-member"></div>'+
      '<div class="pc-candy-fields"><label>目标等级 <input id="pc-candy-target" type="number" min="2" max="100" step="1"></label><button type="button" id="pc-candy-max">当前上限</button></div>'+
      '<div class="pc-candy-strategy"><span>用糖方式</span><select id="pc-candy-policy" hidden aria-hidden="true" tabindex="-1">'+policyOpts()+'</select><button type="button" id="pc-candy-policy-open" aria-expanded="false" aria-controls="pc-candy-policy-panel">省神奇糖果 ▾</button><div id="pc-candy-policy-panel" role="dialog" aria-label="比较用糖策略" hidden><div id="pc-candy-policy-main"></div><details id="pc-candy-policy-more"><summary>更多策略</summary><div id="pc-candy-policy-extra"></div></details><button type="button" id="pc-candy-policy-close">返回方案</button></div></div>'+
      '<div id="pc-candy-budget"></div><button id="pc-candy-reserve-impact" type="button" hidden>保留设置影响方案 · 查看 ›</button><p id="pc-candy-availability" class="pc-candy-hint" role="status"></p>'+
      '<div class="pc-candy-checkout"><p id="pc-candy-run-status" role="status" hidden></p><div id="pc-candy-receipt" hidden></div><div class="pc-candy-actions"><button type="button" id="pc-candy-start" disabled>确认培养</button><button type="button" id="pc-candy-stop" hidden>暂停</button><button type="button" id="pc-candy-next-mon" hidden>培养下一只</button></div></div>'+
      '<details id="pc-candy-breakdown"><summary>各规格用量与剩余 · 升阶材料（仅预览）</summary><div id="pc-candy-breakdown-body"></div><div id="pc-candy-rank" class="pc-candy-hint"></div></details><details id="pc-candy-member-identity"><summary>个体身份</summary><div id="pc-candy-member-uid"></div></details>'+
      '<p class="pc-candy-hint">仅升级所选个体，不自动买糖、升阶或进化。实际变化须重新核实。</p></div><div id="pc-candy-settings-view" hidden><div class="pc-candy-head"><button id="pc-candy-settings-back" type="button">‹ 返回培养</button><b>高级设置</b></div><div id="pc-candy-settings-member" class="pc-candy-hint"></div><div id="pc-candy-reserve"><label>默认用糖方式<select id="pc-candy-default-policy">'+policyOpts()+'</select></label>'+keys.map(k=>'<label>'+labels[k]+' 保留 <input type="number" min="0" step="1" max="999999999" value="0" id="pc-candy-reserve-'+k+'" aria-label="'+labels[k]+'保留"></label>').join('')+'<label id="pc-candy-value-row" hidden>神奇糖果估值（万经验）<input type="number" min="0.0001" step="0.0001" value="400" id="pc-candy-value"></label><small>保留始终生效，智能均衡按估值权衡消耗。</small><button type="button" id="pc-candy-reset-settings">恢复默认设置</button></div></div></div><p id="pc-candy-status" role="status"></p></section>';
  }
  function mount($,{visible=()=>true,guard=()=>false,waitReason=()=>'',lock=()=>false,unlock=()=>{}}={}){
    const get=k=>$('pc-candy-'+k),native=root.PCG_NATIVE_NAVIGATION,storage=root.chrome?.storage?.local;
    if(!get('list'))return {pulse(){},tick(){},canOpen:()=>false};
    let scope='',rows=[],offset=0,total=null,complete=false,selected=null,snapshot=null,bill=null,bag=null,page=0,lastScan=0,lastRead=0,lastScopeCheck=0,reviewing=false,lastList='',requested=false,lastStock='',reviewScope='',offerKey=null,pressedKey=null,scanId=null,checked=0,unreadable=0,failures=0,scanError='',planKey=null;
    let settingsOpen=false,settingsScroll=0,pickerScroll=0,pickerOuterScroll=0,recent=[],recentOwner='',prefsLoading=false,showReceipt=false,impact=false,lastReceipt='',lastMember='',listMode='all',modeChosen=false,teamCount=0,sortMode='default',fullOpen=false,fullPage=0,inventoryOpen=true,filterOpen=false,filterTouched=false,lastSelected='',defaultPolicy='saveRare',lastRunBill='';
    let rosterLabels=new Map(),rosterRows=new Map();
    const PAGE=30,session=root.PCG_CANDY_SESSION.create({read:r=>native.candyStatus(r),arm:c=>native.candyArm(c),act:(i,g)=>native.candyAct(i,g),disarm:g=>native.candyDisarm(g),storage,guard,waitReason,lock,unlock,batchSize:16,status:s=>{if(s.text){get('status').textContent=s.text;get('run-status').textContent=s.text;}requested=true;}});
    const busy=()=>{const s=session.state();return s.working||['running','waiting'].includes(s.phase);};
    const num=k=>String(get(k).value??'').trim()===''?NaN:Number(get(k).value);
    function options(){const policy=get('policy').value,value=Math.round(num('value')*10000);return {target:num('target'),policy,rareValue:P.nat(value)&&value>0?value:policy==='balanced'?NaN:4000000,reserve:Object.fromEntries(keys.map(k=>[k,num('reserve-'+k)]))};}
    function defaultSettings(){defaultPolicy='saveRare';get('default-policy').value=get('policy').value=defaultPolicy;get('value').value='400';for(const k of keys)get('reserve-'+k).value='0';}
    function saveSettings(){
      if(!scope||busy())return;const o=options(),value=Math.round(num('value')*10000);
      if(!P.nat(value)||value<=0||!keys.every(k=>P.nat(o.reserve[k]))||!Object.prototype.hasOwnProperty.call(policies,defaultPolicy))return;
      try{void Promise.resolve(storage?.set({['pcg.candy.settings.v1:'+encodeURIComponent(scope)]:{policy:defaultPolicy,rareValue:value,reserve:o.reserve}})).catch(()=>{});}catch{}
    }
    function resetList(){rows=[];rosterLabels=new Map();rosterRows=new Map();teamCount=0;fullPage=0;offset=0;total=null;scanId=null;checked=unreadable=failures=0;scanError='';complete=false;lastList='';page=0;lastScan=0;}
    function layout(){get('picker').hidden=!!selected;get('detail').hidden=!selected;get('top').hidden=!!selected;get('inventory-panel').hidden=!!selected||!inventoryOpen;get('stock').hidden=!!selected||!inventoryOpen;get('decision').hidden=settingsOpen;get('settings-view').hidden=!settingsOpen;}
    const syncScope=next=>{
      if(scope===next)return;if(scope&&busy())session.stop();scope=next;recent=[];recentOwner='';prefsLoading=false;showReceipt=false;pickerScroll=pickerOuterScroll=0;listMode='all';modeChosen=false;teamCount=0;sortMode='default';fullOpen=false;fullPage=0;inventoryOpen=true;filterOpen=false;filterTouched=false;lastSelected='';get('filter-panel').hidden=true;get('inventory-open').setAttribute?.('aria-expanded','true');get('inventory-open').textContent='收起';get('filter-open').setAttribute?.('aria-expanded','false');get('search').value='';get('uid-search').value='';get('ranked').checked=get('shiny').checked=get('legend').checked=false;get('sort').value='default';settingsOpen=false;settingsScroll=0;defaultSettings();
      get('status').textContent='';get('run-status').textContent='';reviewScope='';selected=snapshot=bill=null;planKey=offerKey=null;resetList();bag=null;layout();stock();list();actionState();if(next&&!busy())reviewAccount();
    };
    function reviewAccount(){
      const owner=scope;if(!owner||reviewing||busy())return;reviewing=true;void session.review(owner).finally(()=>{reviewing=false;if(owner===scope)reviewScope=owner;requested=true;});
      if(recentOwner===owner)return;recentOwner=owner;prefsLoading=true;
      const k='pcg.candy.recent.v1:'+encodeURIComponent(owner),pref='pcg.candy.settings.v1:'+encodeURIComponent(owner),filterKey='pcg.candy.filters.v1:'+encodeURIComponent(owner);
      void Promise.all([Promise.resolve(storage?.get(k)),Promise.resolve(storage?.get(pref)),Promise.resolve(storage?.get(filterKey))]).then(([v,p,f])=>{
        if(owner!==scope)return;
        if(Array.isArray(v?.[k]))recent=v[k].filter(x=>typeof x==='string').slice(0,20);
        const cfg=p?.[pref];if(cfg&&Object.prototype.hasOwnProperty.call(policies,cfg.policy)&&P.nat(cfg.rareValue)&&cfg.rareValue>0&&P.ITEMS.every(k=>P.nat(cfg.reserve?.[k]))){
          defaultPolicy=cfg.policy;get('policy').value=get('default-policy').value=defaultPolicy;get('value').value=String(cfg.rareValue/10000);for(const k of keys)get('reserve-'+k).value=String(cfg.reserve[k]);
        }
        const saved=f?.[filterKey]??cfg?.filters;
        if(!filterTouched&&saved&&['ranked','shiny','legend'].every(k=>typeof saved[k]==='boolean'))for(const k of ['ranked','shiny','legend'])get(k).checked=saved[k];
        if(!selected)list();
      }).catch(()=>{}).finally(()=>{if(owner===scope){prefsLoading=false;requested=true;}});
    }
    function recordRecent(state){
      const uid=state.before?.mon?.uid;if(state.scope!==scope||!uid||!keys.some(k=>state.spent?.[k]>0)||recent[0]===uid)return;
      recent=[uid,...recent.filter(x=>x!==uid)].slice(0,20);const k='pcg.candy.recent.v1:'+encodeURIComponent(scope);try{void Promise.resolve(storage?.set({[k]:recent})).catch(()=>{});}catch{}
    }
    function stock(){const v=snapshot?.stock??bag?.stock,values=snapshot?.values??bag?.values;const html=keys.map(k=>'<div class="pc-candy-stock-item" title="'+esc(labels[k])+'">'+(root.PCG_MON_VISUALS?.gameIcon?.(k,'','pc-candy-icon')||'')+'<span>'+esc(labels[k])+'</span><b>'+fmt(v?.[k])+'</b>'+(k===P.RARE?'<small>+1 级</small>':'<small>+'+fmt(values?.[k])+' XP</small>')+'</div>').join('');if(html!==lastStock){lastStock=html;get('stock').innerHTML=html;}}
    const teamOrder=(a,b)=>(a.teamSlot??999)-(b.teamSlot??999),recOrder=(a,b)=>(recent.indexOf(a.uid)<0?999:recent.indexOf(a.uid))-(recent.indexOf(b.uid)<0?999:recent.indexOf(b.uid));
    const groupKey=m=>JSON.stringify([name(m.id),m.level,m.rank,m.shiny,m.location]);
    function identityLabels(){
      const groups=new Map(),labels=new Map();
      for(const m of rows){const k=groupKey(m);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(m);}
      for(const group of groups.values()){
        if(group.length<2)continue;
        const ordered=[...group].sort((a,b)=>a.uid.localeCompare(b.uid)),tails=new Map(),prefixes=new Map();
        for(const m of ordered){const tail=m.uid.slice(-8);tails.set(tail,(tails.get(tail)||0)+1);const combo=tail+'\0'+m.uid.slice(0,4);prefixes.set(combo,(prefixes.get(combo)||0)+1);}
        for(const [index,m] of ordered.entries()){
          if(m.location==='team'&&Number.isSafeInteger(m.teamSlot)&&m.teamSlot>0){labels.set(m.uid,'队伍槽位 '+m.teamSlot);continue;}
          const tail=m.uid.slice(-8),same=tails.get(tail),prefix=m.uid.slice(0,4),prefixUnique=prefixes.get(tail+'\0'+prefix)===1;
          labels.set(m.uid,same===1?'尾号 '+tail:prefixUnique?'编号 '+prefix+'…'+tail:'个体 '+(index+1)+' · '+tail);
        }
      }return labels;
    }
    function identityLabel(m){const saved=rosterRows.get(m.uid),current=saved?{...saved,...m}:m;return rosterLabels.get(m.uid)||(current.location==='team'&&current.teamSlot?'队伍槽位 '+current.teamSlot:current.location==='team'?'队伍':'电脑');}
    function saveFilters(){if(!scope)return;filterTouched=true;try{void Promise.resolve(storage?.set({['pcg.candy.filters.v1:'+encodeURIComponent(scope)]:Object.fromEntries(['ranked','shiny','legend'].map(k=>[k,!!get(k).checked]))})).catch(()=>{});}catch{}}
    function list(anchor=null){
      const query=String(get('search').value??'').trim().toLowerCase().replace(/^#(?=\d)/,''),exactUid=String(get('uid-search').value??'').trim();
      const matches=m=>(!get('ranked').checked||(m.rank>0&&m.level<m.cap&&!m.unavailable))&&(!get('shiny').checked||m.shiny)&&(!get('legend').checked||m.legendary)&&(!query||(/^\d+$/.test(query)?String(m.id)===query:name(m.id).toLowerCase().includes(query)))&&(!exactUid||m.uid===exactUid);
      const all=rows.filter(matches),team=all.filter(m=>m.location==='team'),filtered=(listMode==='team'?team:all).slice();
      const defaultOrder=(a,b)=>Number(b.location==='team')-Number(a.location==='team')||(a.location==='team'&&b.location==='team'?teamOrder(a,b):0)||b.rank-a.rank||b.level-a.level||a.id-b.id||a.uid.localeCompare(b.uid);
      const priority=(a,b)=>Number(b.shiny)-Number(a.shiny)||Number(b.legendary)-Number(a.legendary);
      const orders={default:priority,level:(a,b)=>b.level-a.level,rank:(a,b)=>b.rank-a.rank,recent:recOrder};
      filtered.sort(listMode==='team'?teamOrder:(a,b)=>orders[sortMode]?.(a,b)||defaultOrder(a,b));
      rosterLabels=identityLabels();rosterRows=new Map(rows.map(m=>[m.uid,m]));const labels=rosterLabels,eligible=filtered.filter(m=>!m.unavailable),full=filtered.filter(m=>!!m.unavailable),pages=Math.max(1,Math.ceil(eligible.length/PAGE)),fullPages=Math.max(1,Math.ceil(full.length/PAGE));
      if(anchor){const i=eligible.findIndex(m=>m.uid===anchor),j=full.findIndex(m=>m.uid===anchor);if(i>=0)page=Math.floor(i/PAGE);if(j>=0){fullOpen=true;fullPage=Math.floor(j/PAGE);}}
      page=Math.max(0,Math.min(page,pages-1));fullPage=Math.max(0,Math.min(fullPage,fullPages-1));
      const row=m=>'<button type="button" class="pc-candy-row'+(m.unavailable?' pc-candy-unavailable':'')+(lastSelected===m.uid?' pc-candy-selected':'')+'" data-uid="'+esc(m.uid)+'"'+(m.unavailable?' disabled aria-disabled="true"':'')+'>'+thumb(m)+'<span class="pc-candy-row-main"><b>'+esc(name(m.id))+(m.shiny?' ✦':'')+(m.legendary?' · 传说':'')+'</b><small>'+m.rank+'阶'+(listMode==='all'?' · '+(m.location==='team'?'队伍':'电脑'):'')+(labels.has(m.uid)?' · '+esc(labels.get(m.uid)):'')+'</small></span><span class="pc-candy-row-level">Lv.'+m.level+(m.unavailable?'<small>'+esc(m.unavailable)+'</small>':' <small>/ '+m.cap+'</small>')+'</span>'+(m.unavailable?'':'<span class="pc-candy-arrow" aria-hidden="true">›</span>')+'</button>';
      const fullHtml=full.length?'<section class="pc-candy-full"><button type="button" class="pc-candy-full-toggle" data-list-action="toggle-full" aria-expanded="'+fullOpen+'">'+(full.some(m=>m.level<100)?'已达等级上限 ':'已满级 ')+full.length+'只 <span>'+(fullOpen?'收起 ⌃':'展开 ⌄')+'</span></button>'+(fullOpen?full.slice(fullPage*PAGE,(fullPage+1)*PAGE).map(row).join('')+(fullPages>1?'<div class="pc-candy-page"><button type="button" data-list-action="prev-full" '+(fullPage===0?'disabled':'')+'>‹</button><span>'+(fullPage+1)+' / '+fullPages+'</span><button type="button" data-list-action="next-full" '+(fullPage===fullPages-1?'disabled':'')+'>›</button></div>':''):'')+'</section>':'';
      const html=(eligible.slice(page*PAGE,(page+1)*PAGE).map(row).join('')||(!full.length?'<p>'+(scanError?esc(scanError):!complete?'正在读取培养名单…':'没有符合条件的精灵，可重置筛选或切换范围')+'</p>':''))+fullHtml;
      if(html!==lastList){lastList=html;get('list').innerHTML=html;}
      get('list-team').textContent='我的队伍'+(teamCount?' '+teamCount:'');get('list-all').textContent='全部精灵';
      for(const mode of ['team','all'])get('list-'+mode).setAttribute?.('aria-pressed',String(listMode===mode));
      const hasRecent=recent.length>0&&(!complete||rows.some(m=>recent.includes(m.uid)));
      get('sort-wrap').hidden=listMode!=='all';get('sort-recent').hidden=!hasRecent;get('sort-recent').disabled=!hasRecent;if(!hasRecent&&sortMode==='recent'){sortMode='default';get('sort').value='default';}
      get('search-all').hidden=listMode!=='team'||team.length!==0||all.length===0||!complete;
      get('filter-open').textContent=exactUid?'编号已筛选':'高级';
      get('match-count').textContent='可培养 '+eligible.length+' 只';
      get('search-all').textContent='在全部精灵中查看（'+all.length+' 只）';
      get('page-wrap').hidden=complete&&pages===1;get('pagination').hidden=pages===1;
      get('page').textContent=!complete?(scanError?'名单待核实':'读取名单…'+(total!==null?' '+rows.length+'/'+total:'')):(page+1)+' / '+pages;
      get('prev').disabled=page===0;get('next').disabled=page>=pages-1;
      get('roster-retry').hidden=!scanError&&!(complete&&unreadable);
      get('roster-details').hidden=!complete;get('roster-proof').textContent=complete?'已核实 '+checked+' 条'+(unreadable?' · '+unreadable+' 条暂未核实':''):'';
      if(complete&&unreadable&&!selected)get('status').textContent=unreadable+' 只成员状态暂不可核实，可重新读取';
    }
    function closePolicy(){get('policy-panel').hidden=true;get('policy-open').setAttribute?.('aria-expanded','false');}
    function actionState(){
      const state=session.state(),run=busy(),same=state.scope===scope&&state.before?.mon?.uid===selected,receipt=showReceipt&&same&&(keys.some(k=>state.spent?.[k]>0)||state.phase==='done'),done=showReceipt&&same&&state.phase==='done';
      recordRecent(state);const stock=state.before?.stock,spent=state.spent??{},exp=sum(spent,P.EXP),rare=spent[P.RARE]??0;
      get('receipt').hidden=!receipt;
      const receiptHtml=receipt?'<b>'+esc(done?'本次已核实完成':'已核实的实际消耗')+' · Lv.'+fmt(state.before.mon.level)+'</b><small>经验糖 '+fmt(exp)+' 颗 / 剩 '+fmt(sum(stock,P.EXP))+' · 神奇糖果 '+fmt(rare)+' 颗 / 剩 '+fmt(stock?.[P.RARE])+'</small>':'';if(receiptHtml!==lastReceipt){lastReceipt=receiptHtml;get('receipt').innerHTML=receiptHtml;}
      get('run-status').hidden=!(showReceipt&&same&&(run||['done','stopped','paused'].includes(state.phase)));get('status').hidden=!!selected&&showReceipt&&same;
      get('recovery').hidden=state.blocked?.scope!==scope;get('clear').disabled=run||!get('ack').checked;
      get('start').hidden=run||done;get('start').disabled=run||done||settingsOpen||reviewing||state.blocked?.scope===scope||(!snapshot?.safe&&!snapshot?.waitable)||!bill||!offerKey||!Object.values(bill.use).some(n=>n>0);
      get('stop').hidden=!run;get('stop').textContent=state.phase==='waiting'?'取消等待':'暂停 · 核实当前一步';get('next-mon').hidden=!done;get('next-mon').disabled=run;
      for(const k of ['back','refresh','reload','target','max','policy','policy-open','settings','reset-settings','default-policy','value',...keys.map(k=>'reserve-'+k)])get(k).disabled=run;
      get('value-row').hidden=get('policy').value!=='balanced'&&defaultPolicy!=='balanced';if(run)closePolicy();
    }
    function availabilityView(){
      const text=!snapshot||snapshot.safe?'':snapshot.waitable?'可先确认，最多等待45秒；只在安全间隙执行。':'当前只读：'+(snapshot.reason||'等待原生条件核实');
      if(get('availability').textContent!==text)get('availability').textContent=text;
      const start=bill?(snapshot?.waitable?(bill.gap?'确认只升到 Lv.':'确认至 Lv.')+bill.end+' · 等待战斗间隙':bill.gap?'确认只升到 Lv.'+bill.end:'确认培养至 Lv.'+bill.end):'确认培养';
      if(get('start').textContent!==start)get('start').textContent=start;get('policy-open').textContent=(policies[get('policy').value]||policies.saveRare)+' ▾';actionState();
    }
    function strategyRow(k,active,o){
      const q=P.plan(snapshot,{...o,policy:k});if(!q)return '<p>'+policies[k]+' · 方案暂无可核实结果</p>';
      const same=bill&&P.eq(bill.use,q.use)&&bill.end===q.end;
      return '<button type="button" data-policy="'+k+'" class="pc-candy-strategy-option" aria-pressed="'+(active?'true':'false')+'"><b>'+policies[k]+(active?'（当前）':'')+'</b><small>Lv.'+q.end+' / '+o.target+' · 经验糖 '+fmt(sum(q.use,P.EXP))+' · 神奇 '+fmt(q.use[P.RARE])+(same&&!active?' · 配方相同':'')+'</small></button>';
    }
    function renderPolicy(){
      if(!snapshot||get('policy-panel').hidden)return;const o=options();get('policy-main').innerHTML=['saveRare','balanced','expOnly'].map(k=>strategyRow(k,o.policy===k,o)).join('');get('policy-extra').innerHTML=strategyRow('saveExp',o.policy==='saveExp',o);
    }
    function totals(m,target,end,use,remaining,desc){
      return '<div class="pc-candy-goal-line"><b>Lv.'+m.level+' → Lv.'+end+'</b><span>'+esc(desc||((end<target?'目标 Lv.'+target+' · 最多':'可达目标')+' Lv.'+end))+'</span></div>'+
        '<div class="pc-candy-totals"><div><small>经验糖总数（用 / 剩）</small><b>'+fmt(sum(use,P.EXP))+' / '+fmt(sum(remaining,P.EXP))+'</b><small>颗</small></div><div><small>神奇糖果（用 / 剩）</small><b>'+fmt(use[P.RARE])+' / '+fmt(remaining[P.RARE])+'</b><small>颗</small></div></div>';
    }
    function replan(){
      if(!selected||!snapshot){planKey=offerKey=bill=null;impact=false;lastMember='';get('member').textContent=selected?'所选个体待核实':'';get('member').title=selected?'个体编号 '+selected:'';get('member-uid').textContent=selected||'';get('settings-member').textContent='';get('rank').textContent='';closePolicy();get('reserve-impact').hidden=true;get('budget').textContent='该成员暂不可核实为可培养个体，请重新核实或返回名单';get('breakdown-body').textContent='';availabilityView();return;}
      const m=snapshot.mon,o=options(),state=session.state(),key=JSON.stringify([P.proof(snapshot),o]);
      const member=thumb(m)+'<span><b>'+esc(name(m.id))+(m.shiny?' ✦':'')+'</b><small>'+m.rank+'阶 · Lv.'+m.level+' / '+m.cap+' · '+esc(identityLabel(m))+'</small></span>';
      if(lastMember!==member){lastMember=member;get('member').innerHTML=member;}get('member').title='个体编号 '+m.uid;if(get('member-uid').textContent!==m.uid)get('member-uid').textContent=m.uid;get('settings-member').textContent=name(m.id)+(m.shiny?' ✦':'')+' · Lv.'+m.level+' · '+identityLabel(m);
      if(showReceipt&&state.scope===scope&&state.before?.mon?.uid===selected&&(busy()||state.phase==='done')){
        const use=state.phase==='done'?state.spent:state.remaining||{},remaining=Object.fromEntries(keys.map(k=>[k,state.before.stock[k]-(state.phase==='done'?0:use[k]||0)]));
        const html=totals(state.before.mon,state.requested,state.phase==='done'?state.before.mon.level:state.target,use,remaining,state.phase==='done'?'实际完成':'已确认目标 Lv.'+state.target+' · 剩余计划');
        if(lastRunBill!==html){lastRunBill=html;get('budget').innerHTML=html;}
        get('reserve-impact').hidden=true;offerKey=null;planKey=null;availabilityView();return;
      }
      if(planKey===key){availabilityView();return;}planKey=key;offerKey=null;lastRunBill='';
      const budget=snapshot.rankBudget;get('rank').textContent=budget?'下一阶：需 '+budget.need+' 颗属性宝石，现有 '+budget.have+'（'+budget.kinds.map(k=>gemLabel(k.key)+' ×'+k.have).join(' / ')+'）；升阶后 Lv.5（仅预览）':'';
      bill=P.plan(snapshot,o);impact=false;
      if(!bill){get('budget').textContent=m.level===m.cap?'已达到当前等级上限':'目标或保留数量无效，请调整';get('breakdown-body').textContent='';get('reserve-impact').hidden=true;renderPolicy();availabilityView();return;}
      if(keys.some(k=>o.reserve[k]>0)){const unrestricted=P.plan(snapshot,{...o,reserve:Object.fromEntries(keys.map(k=>[k,0]))});impact=!!unrestricted&&(unrestricted.end>bill.end||!P.eq(unrestricted.use,bill.use));}
      get('reserve-impact').hidden=!impact;get('budget').innerHTML=totals(m,bill.requested,bill.end,bill.use,bill.remaining)+(!bill.exact?'<small class="pc-candy-estimate">组合估算 · 不能保证最省糖；实际仅按确认配方执行</small>':'');
      get('breakdown-body').innerHTML='<div class="pc-candy-table"><span>糖果</span><span>库存</span><span>消耗</span><span>剩余</span>'+keys.map(k=>'<span>'+esc(labels[k])+'</span><span>'+fmt(snapshot.stock[k])+'</span><b>'+fmt(bill.use[k])+'</b><span>'+fmt(bill.remaining[k])+'</span>').join('')+'</div><small>经验糖 '+fmt(bill.amount)+' XP · 不保留的溢出 '+fmt(bill.waste)+' XP'+(bill.gap?' · 缺 '+fmt(bill.gapXp)+' XP 或 '+bill.gap+' 级':'')+(!bill.exact?' · 有界组合估算':'')+'</small>';
      offerKey=JSON.stringify([P.proof(snapshot),o,bill.use]);renderPolicy();availabilityView();
    }
    function readSelected(reset=false){
      if(!selected||busy())return;const live=native.candyStatus({scope,uid:selected});
      if(!P.valid(live)||live.scope!==scope||live.mon.uid!==selected){snapshot=null;replan();return;}
      if(reset||!String(get('target').value??'').trim())get('target').value=String(live.mon.cap);
      get('target').min=String(Math.min(live.mon.cap,live.mon.level+1));get('target').max=String(live.mon.cap);
      const changed=!snapshot||!P.same(snapshot,live)||snapshot.safe!==live.safe||snapshot.waitable!==live.waitable||snapshot.reason!==live.reason;snapshot=live;
      if(reset||changed){stock();replan();}else actionState();
    }
    const outer=()=>get('detail').closest?.('#pc-body,.pc-body,.pc-panel-body')||$('pc-body');
    function pick(id){
      if(busy()||!rows.some(m=>m.uid===id&&!m.unavailable))return;pickerScroll=get('list').scrollTop||0;const scroller=outer();pickerOuterScroll=scroller?.scrollTop||0;if(scroller)scroller.scrollTop=0;
      get('policy').value=defaultPolicy;showReceipt=false;settingsOpen=false;settingsScroll=0;get('run-status').textContent='';closePolicy();selected=id;get('target').value='';snapshot=bill=planKey=offerKey=null;layout();readSelected(true);
    }
    get('list').onclick=e=>{const action=e.target?.closest?.('[data-list-action]')?.dataset.listAction||e.target?.dataset?.listAction;if(action){if(action==='toggle-full'){fullOpen=!fullOpen;fullPage=0;}else if(action==='prev-full')fullPage--;else if(action==='next-full')fullPage++;list();return;}const uid=e.target?.closest?.('[data-uid]')?.dataset.uid||e.target?.dataset?.uid;if(uid)pick(uid);};
    function switchMode(mode){modeChosen=true;listMode=mode;page=fullPage=0;fullOpen=false;list();get('list').scrollTop=0;}
    for(const mode of ['team','all'])get('list-'+mode).onclick=()=>switchMode(mode);
    get('search-all').onclick=()=>switchMode('all');get('sort').onchange=()=>{sortMode=get('sort').value==='recent'&&get('sort-recent').disabled?'default':get('sort').value;page=fullPage=0;list();get('list').scrollTop=0;};
    get('inventory-open').onclick=()=>{inventoryOpen=!inventoryOpen;get('inventory-open').setAttribute?.('aria-expanded',String(inventoryOpen));get('inventory-open').textContent=inventoryOpen?'收起':'展开';layout();};
    get('filter-open').onclick=()=>{filterOpen=!filterOpen;get('filter-panel').hidden=!filterOpen;get('filter-open').setAttribute?.('aria-expanded',String(filterOpen));};
    get('filter-clear').onclick=()=>{for(const k of ['ranked','shiny','legend'])get(k).checked=false;get('uid-search').value='';get('search').value='';saveFilters();page=fullPage=0;list();get('list').scrollTop=0;};
    for(const k of ['search','uid-search','ranked','shiny','legend'])get(k)[k.includes('search')?'oninput':'onchange']=()=>{if(!k.includes('search'))saveFilters();page=fullPage=0;list();get('list').scrollTop=0;};
    get('prev').onclick=()=>{page--;list();get('list').scrollTop=0;};get('next').onclick=()=>{page++;list();get('list').scrollTop=0;};
    function back(){
      if(busy())return;recordRecent(session.state());
      const final=session.state().before,latest=snapshot?.mon?.uid===selected?snapshot.mon:final?.scope===scope&&final.mon?.uid===selected?final.mon:null;if(latest){const i=rows.findIndex(m=>m.uid===selected),m=latest;if(i>=0)rows[i]={...rows[i],...m,unavailable:m.level>=m.cap?(m.level>=100?'已满级':'已达当前等级上限'):undefined};}
      const focus=selected;lastSelected=focus;selected=snapshot=bill=planKey=offerKey=null;showReceipt=false;settingsOpen=false;settingsScroll=0;closePolicy();layout();list(focus);get('list').scrollTop=pickerScroll;const scroller=outer();if(scroller)scroller.scrollTop=pickerOuterScroll;
      if(focus)Array.from(get('list').querySelectorAll?.('[data-uid]')||[]).find(el=>el.dataset.uid===focus)?.focus?.({preventScroll:true});actionState();
    }
    get('back').onclick=get('next-mon').onclick=back;get('refresh').onclick=get('roster-retry').onclick=()=>{if(!busy()){resetList();list();pulse();}};get('reload').onclick=()=>{if(!busy())readSelected();};
    for(const k of ['target','value',...keys.map(k=>'reserve-'+k)])get(k).oninput=replan;
    get('policy').onchange=replan;get('max').onclick=()=>{if(snapshot){get('target').value=String(snapshot.mon.cap);replan();}};
    function openSettings(){
      if(!selected||busy()||settingsOpen)return;const scroller=outer();settingsScroll=scroller?.scrollTop||0;settingsOpen=true;closePolicy();layout();actionState();if(scroller)scroller.scrollTop=0;get('settings-back').focus?.({preventScroll:true});
    }
    function closeSettings(){
      if(!settingsOpen||busy())return;settingsOpen=false;layout();replan();const scroller=outer();if(scroller)scroller.scrollTop=settingsScroll;get('settings').focus?.({preventScroll:true});
    }
    get('settings').onclick=openSettings;get('settings-back').onclick=closeSettings;
    get('default-policy').onchange=()=>{if(!busy()&&Object.prototype.hasOwnProperty.call(policies,get('default-policy').value)){defaultPolicy=get('default-policy').value;saveSettings();actionState();}};
    for(const k of ['value',...keys.map(k=>'reserve-'+k)])get(k).onchange=saveSettings;
    get('reset-settings').onclick=()=>{if(!busy()&&settingsOpen){defaultSettings();saveSettings();replan();}};
    get('policy-open').onclick=()=>{if(busy())return;if(get('policy-panel').hidden){get('policy-panel').hidden=false;get('policy-open').setAttribute?.('aria-expanded','true');renderPolicy();}else closePolicy();};
    get('policy-close').onclick=closePolicy;for(const k of ['policy-main','policy-extra'])get(k).onclick=e=>{const id=e.target?.closest?.('[data-policy]')?.dataset.policy||e.target?.dataset?.policy;if(!busy()&&Object.prototype.hasOwnProperty.call(policies,id)){get('policy').value=id;closePolicy();replan();get('policy-open').focus?.();}};
    get('reserve-impact').onclick=()=>{if(impact)openSettings();};
    get('ack').onchange=actionState;get('clear').onclick=async e=>{if(e?.isTrusted===false||native.liveScope()!==scope)return;if(await session.clear(scope,get('ack').checked)){get('ack').checked=false;actionState();}};
    get('start').onpointerdown=e=>{if(e.button===0&&e.isTrusted!==false)pressedKey=offerKey??'';};get('start').onpointercancel=()=>{pressedKey=null;};get('start').onkeydown=e=>{if(['Enter',' '].includes(e.key)&&!e.repeat&&e.isTrusted!==false)pressedKey=offerKey??'';};
    get('start').onclick=async e=>{const pressed=pressedKey;pressedKey=null;if(e?.isTrusted===false||native.liveScope()!==scope||busy()||get('start').disabled||!snapshot||!bill||!offerKey)return;
      const seen=offerKey;if(pressed!==null&&pressed!==seen){get('status').textContent='方案已变化，请核对新消耗后再确认';return;}readSelected();replan();
      if(seen!==offerKey||(!snapshot?.safe&&!snapshot?.waitable)){get('status').textContent='方案已变化，请核对新消耗后再确认';return;}
      const s=snapshot,o=options(),use={...bill.use};get('start').disabled=true;showReceipt=true;closePolicy();await session.start(s,o,use);actionState();};
    get('stop').onclick=()=>{session.stop();pressedKey=null;
      // After the pending step settles, rebuild the actual quote before exposing
      // confirmation again. A visible enabled button must always own a quote.
      if(!busy()){readSelected();replan();}else actionState();
    };
    function pulse(){
      if(!visible()){if(busy())session.stop();return;}const now=Date.now();if(now-lastScopeCheck>=500){lastScopeCheck=now;const current=native.liveScope();if(current!==scope)syncScope(current||'');}
      if(busy()){const s=session.state();if(s.before&&P.valid(s.before)&&(!snapshot||!P.same(snapshot,s.before))){snapshot=s.before;stock();}replan();return;}
      if(scope&&reviewScope!==scope)reviewAccount();if(requested){requested=false;if(selected){readSelected();replan();}else actionState();}
      if(selected){if(now-lastRead>=700){lastRead=now;readSelected();}return;}
      if(!scope||prefsLoading||complete||failures>=3||now-lastScan<400)return;lastScan=now;
      const r=native.candyInventory({scope,offset,limit:100,scanId,recentUids:[...recent]});
      const validReply=r?.complete&&r.scope===scope&&r.offset===offset&&P.nat(r.scanId)&&Array.isArray(r.rows)&&r.rows.length<=100&&P.nat(r.total)&&r.total<=20000&&P.nat(r.checked)&&P.nat(r.unreadable)&&(!offset||r.scanId===scanId&&r.total===total)&&r.rows.every(m=>typeof m?.uid==='string'&&P.nat(m.id)&&P.nat(m.level)&&P.nat(m.rank));
      if(r?.scope===scope&&r.stock&&r.values)bag=r;
      const seen=new Set(rows.map(m=>m.uid)),duplicates=validReply&&(new Set(r.rows.map(m=>m.uid)).size!==r.rows.length||r.rows.some(m=>seen.has(m.uid)));
      if(!validReply||duplicates||r.nextOffset!==null&&(r.nextOffset!==offset+r.rows.length||r.nextOffset>=r.total)||r.nextOffset===null&&offset+r.rows.length!==r.total){
        rows=[];offset=0;total=null;scanId=null;complete=false;failures++;lastScan=now+1500;scanError=(r?.reason||'培养名单暂不可核实')+(failures>=3?'，请点击刷新':'，正在重新读取');get('status').textContent=scanError;stock();list();actionState();return;
      }
      if(scanError)get('status').textContent='';scanError='';total=r.total;scanId=r.scanId;checked=r.checked;unreadable=r.unreadable;rows.push(...r.rows);teamCount=P.nat(r.teamCount)?r.teamCount:rows.filter(m=>m.location==='team').length;if(!modeChosen&&teamCount>0)listMode='team';
      if(r.nextOffset===null){complete=true;failures=0;get('status').textContent=unreadable?unreadable+' 只成员状态暂不可核实，可重新读取':'';}else offset=r.nextOffset;stock();list();actionState();
    }
    return {pulse,tick(){if(visible()&&busy()){void session.pulse();if(requested){requested=false;pulse();}}else if(busy())session.stop();else if(visible()&&(requested||!selected&&!complete&&offset>0&&failures<3&&Date.now()-lastScan>=400))pulse();},canOpen:()=>!busy()};
  }
  root.PCG_CANDY_UI={markup,mount};
})(typeof window==='undefined'?globalThis:window);
