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
    return '<section class="pc-candy" aria-label="糖果培养"><div id="pc-candy-top" class="pc-candy-top"><b>糖果库存</b><button type="button" id="pc-candy-refresh">↻ 刷新</button></div>'+
      '<div id="pc-candy-stock" class="pc-candy-stock"></div><div id="pc-candy-recovery" hidden><p>上次操作结果待核实，请先在游戏中检查该精灵与库存。</p><label><input id="pc-candy-ack" type="checkbox"> 已核对</label><button id="pc-candy-clear" type="button">解除保护（保持暂停）</button></div>'+
      '<div id="pc-candy-picker"><div class="pc-candy-list-tabs" role="group" aria-label="培养名单范围"><button id="pc-candy-list-team" type="button" aria-pressed="false">我的队伍</button><button id="pc-candy-list-all" type="button" aria-pressed="true">全部精灵</button><button id="pc-candy-list-recent" type="button" aria-pressed="false">最近培养</button></div>'+
      '<div class="pc-candy-picker-tools"><input type="search" id="pc-candy-search" placeholder="名称 / 图鉴编号 / 个体ID" aria-label="搜索宝可梦"><div class="pc-candy-filters"><label><input id="pc-candy-ranked" type="checkbox" checked> 已升阶</label><label><input id="pc-candy-shiny" type="checkbox" checked> 异色</label><label><input id="pc-candy-legend" type="checkbox"> 仅传说</label></div></div><div class="pc-candy-page"><span id="pc-candy-page" role="status"></span><div class="pc-candy-pagination"><button type="button" id="pc-candy-prev" aria-label="上一页">‹</button><button type="button" id="pc-candy-next" aria-label="下一页">›</button></div></div><div id="pc-candy-list"></div></div>'+
      '<div id="pc-candy-detail" hidden><div id="pc-candy-decision"><div class="pc-candy-head"><button type="button" id="pc-candy-back">‹ 名单</button><div class="pc-candy-head-tools"><button type="button" id="pc-candy-reload">重新核实</button><button type="button" id="pc-candy-settings" aria-label="培养高级设置">⚙</button></div></div><div id="pc-candy-member" class="pc-candy-member"></div>'+
      '<div class="pc-candy-fields"><label>目标等级 <input id="pc-candy-target" type="number" min="2" max="100" step="1"></label><button type="button" id="pc-candy-max">当前上限</button></div>'+
      '<div class="pc-candy-strategy"><span>用糖方式</span><select id="pc-candy-policy" hidden aria-hidden="true" tabindex="-1">'+policyOpts()+'</select><button type="button" id="pc-candy-policy-open" aria-expanded="false" aria-controls="pc-candy-policy-panel">省神奇糖果 ▾</button><div id="pc-candy-policy-panel" role="dialog" aria-label="比较用糖策略" hidden><div id="pc-candy-policy-main"></div><details id="pc-candy-policy-more"><summary>更多策略</summary><div id="pc-candy-policy-extra"></div></details><button type="button" id="pc-candy-policy-close">返回方案</button></div></div>'+
      '<div id="pc-candy-budget"></div><button id="pc-candy-reserve-impact" type="button" hidden>保留设置影响方案 · 查看 ›</button><p id="pc-candy-availability" class="pc-candy-hint" role="status"></p>'+
      '<div class="pc-candy-checkout"><p id="pc-candy-run-status" role="status" hidden></p><div id="pc-candy-receipt" hidden></div><div class="pc-candy-actions"><button type="button" id="pc-candy-start" disabled>确认培养</button><button type="button" id="pc-candy-stop" hidden>暂停</button><button type="button" id="pc-candy-next-mon" hidden>培养下一只</button></div></div>'+
      '<details id="pc-candy-breakdown"><summary>各规格用量与剩余 · 升阶材料（仅预览）</summary><div id="pc-candy-breakdown-body"></div><div id="pc-candy-rank" class="pc-candy-hint"></div></details>'+
      '<p class="pc-candy-hint">仅升级所选个体，不自动买糖、升阶或进化。实际变化须重新核实。</p></div><div id="pc-candy-settings-view" hidden><div class="pc-candy-head"><button id="pc-candy-settings-back" type="button">‹ 返回培养</button><b>高级设置</b></div><div id="pc-candy-settings-member" class="pc-candy-hint"></div><div id="pc-candy-reserve"><label>默认用糖方式<select id="pc-candy-default-policy">'+policyOpts()+'</select></label>'+keys.map(k=>'<label>'+labels[k]+' 保留 <input type="number" min="0" step="1" max="999999999" value="0" id="pc-candy-reserve-'+k+'" aria-label="'+labels[k]+'保留"></label>').join('')+'<label id="pc-candy-value-row" hidden>神奇糖果估值（万经验）<input type="number" min="0.0001" step="0.0001" value="400" id="pc-candy-value"></label><small>保留始终生效，智能均衡按估值权衡消耗。</small><button type="button" id="pc-candy-reset-settings">恢复默认设置</button></div></div></div><p id="pc-candy-status" role="status"></p></section>';
  }
  function mount($,{visible=()=>true,guard=()=>false,waitReason=()=>'',lock=()=>false,unlock=()=>{}}={}){
    const get=k=>$('pc-candy-'+k),native=root.PCG_NATIVE_NAVIGATION,storage=root.chrome?.storage?.local;
    if(!get('list'))return {pulse(){},tick(){},canOpen:()=>false};
    let scope='',rows=[],offset=0,total=null,complete=false,selected=null,snapshot=null,bill=null,bag=null,page=0,lastScan=0,lastRead=0,lastScopeCheck=0,reviewing=false,lastList='',requested=false,lastStock='',reviewScope='',offerKey=null,pressedKey=null,scanId=null,checked=0,unreadable=0,failures=0,scanError='',planKey=null;
    let settingsOpen=false,settingsScroll=0,pickerScroll=0,pickerOuterScroll=0,recent=[],recentOwner='',prefsLoading=false,showReceipt=false,impact=false,lastReceipt='',lastMember='',listMode='all',defaultPolicy='saveRare',lastRunBill='';
    const PAGE=30,session=root.PCG_CANDY_SESSION.create({read:r=>native.candyStatus(r),arm:c=>native.candyArm(c),act:(i,g)=>native.candyAct(i,g),disarm:g=>native.candyDisarm(g),storage,guard,waitReason,lock,unlock,status:s=>{if(s.text){get('status').textContent=s.text;get('run-status').textContent=s.text;}requested=true;}});
    const busy=()=>{const s=session.state();return s.working||['running','waiting'].includes(s.phase);};
    const num=k=>String(get(k).value??'').trim()===''?NaN:Number(get(k).value);
    function options(){const policy=get('policy').value,value=Math.round(num('value')*10000);return {target:num('target'),policy,rareValue:P.nat(value)&&value>0?value:policy==='balanced'?NaN:4000000,reserve:Object.fromEntries(keys.map(k=>[k,num('reserve-'+k)]))};}
    function defaultSettings(){defaultPolicy='saveRare';get('default-policy').value=get('policy').value=defaultPolicy;get('value').value='400';for(const k of keys)get('reserve-'+k).value='0';}
    function saveSettings(){
      if(!scope||busy())return;const o=options(),value=Math.round(num('value')*10000);
      if(!P.nat(value)||value<=0||!keys.every(k=>P.nat(o.reserve[k]))||!Object.prototype.hasOwnProperty.call(policies,defaultPolicy))return;
      try{void Promise.resolve(storage?.set({['pcg.candy.settings.v1:'+encodeURIComponent(scope)]:{policy:defaultPolicy,rareValue:value,reserve:o.reserve}})).catch(()=>{});}catch{}
    }
    function resetList(){rows=[];offset=0;total=null;scanId=null;checked=unreadable=failures=0;scanError='';complete=false;lastList='';page=0;lastScan=0;}
    function layout(){get('picker').hidden=!!selected;get('detail').hidden=!selected;get('top').hidden=!!selected;get('stock').hidden=!!selected;get('decision').hidden=settingsOpen;get('settings-view').hidden=!settingsOpen;}
    const syncScope=next=>{
      if(scope===next)return;if(scope&&busy())session.stop();scope=next;recent=[];recentOwner='';prefsLoading=false;showReceipt=false;pickerScroll=pickerOuterScroll=0;listMode='all';settingsOpen=false;settingsScroll=0;defaultSettings();
      get('status').textContent='';get('run-status').textContent='';reviewScope='';selected=snapshot=bill=null;planKey=offerKey=null;resetList();bag=null;layout();stock();list();actionState();if(next&&!busy())reviewAccount();
    };
    function reviewAccount(){
      const owner=scope;if(!owner||reviewing||busy())return;reviewing=true;void session.review(owner).finally(()=>{reviewing=false;if(owner===scope)reviewScope=owner;requested=true;});
      if(recentOwner===owner)return;recentOwner=owner;prefsLoading=true;
      const k='pcg.candy.recent.v1:'+encodeURIComponent(owner),pref='pcg.candy.settings.v1:'+encodeURIComponent(owner);
      void Promise.all([Promise.resolve(storage?.get(k)),Promise.resolve(storage?.get(pref))]).then(([v,p])=>{
        if(owner!==scope)return;
        if(Array.isArray(v?.[k]))recent=v[k].filter(x=>typeof x==='string').slice(0,20);
        const cfg=p?.[pref];if(cfg&&Object.prototype.hasOwnProperty.call(policies,cfg.policy)&&P.nat(cfg.rareValue)&&cfg.rareValue>0&&P.ITEMS.every(k=>P.nat(cfg.reserve?.[k]))){
          defaultPolicy=cfg.policy;get('policy').value=get('default-policy').value=defaultPolicy;get('value').value=String(cfg.rareValue/10000);for(const k of keys)get('reserve-'+k).value=String(cfg.reserve[k]);
        }
        if(!selected)list();
      }).catch(()=>{}).finally(()=>{if(owner===scope){prefsLoading=false;requested=true;}});
    }
    function recordRecent(state){
      const uid=state.before?.mon?.uid;if(state.scope!==scope||!uid||!keys.some(k=>state.spent?.[k]>0)||recent[0]===uid)return;
      recent=[uid,...recent.filter(x=>x!==uid)].slice(0,20);const k='pcg.candy.recent.v1:'+encodeURIComponent(scope);try{void Promise.resolve(storage?.set({[k]:recent})).catch(()=>{});}catch{}
    }
    function stock(){const v=snapshot?.stock??bag?.stock,values=snapshot?.values??bag?.values;const html=keys.map(k=>'<div class="pc-candy-stock-item" title="'+esc(labels[k])+'">'+(root.PCG_MON_VISUALS?.gameIcon?.(k,'','pc-candy-icon')||'')+'<span>'+esc(labels[k])+'</span><b>'+fmt(v?.[k])+'</b>'+(k===P.RARE?'<small>+1 级</small>':'<small>+'+fmt(values?.[k])+' XP</small>')+'</div>').join('');if(html!==lastStock){lastStock=html;get('stock').innerHTML=html;}}
    function shortUid(m,counts){const tail=String(m.uid).slice(-8);return (counts?counts.get(tail)>1:rows.some(x=>x.uid!==m.uid&&String(x.uid).slice(-8)===tail))?m.uid:(m.uid.length>8?'…'+tail:tail);}
    function list(){
      const query=String(get('search').value??'').trim().toLowerCase(),recency=new Map(recent.map((u,i)=>[u,i])),order=m=>recency.get(m.uid)??999;
      const filtered=rows.filter(m=>(listMode==='all'||listMode==='team'&&m.location==='team'||listMode==='recent'&&recency.has(m.uid))&&(!get('ranked').checked||m.rank>0)&&(!get('shiny').checked||m.shiny)&&(!get('legend').checked||m.legendary)&&(!query||name(m.id).toLowerCase().includes(query)||String(m.id).includes(query)||String(m.uid).toLowerCase().includes(query))).sort((a,b)=>Number(!!a.unavailable)-Number(!!b.unavailable)||Number(b.location==='team')-Number(a.location==='team')||order(a)-order(b)||b.rank-a.rank||b.level-a.level||a.id-b.id||a.uid.localeCompare(b.uid));
      const tails=new Map();for(const m of rows){const k=String(m.uid).slice(-8);tails.set(k,(tails.get(k)||0)+1);}const pages=Math.max(1,Math.ceil(filtered.length/PAGE));page=Math.max(0,Math.min(page,pages-1));
      const html=filtered.slice(page*PAGE,(page+1)*PAGE).map(m=>'<button type="button" class="pc-candy-row'+(m.unavailable?' pc-candy-unavailable':'')+'" data-uid="'+esc(m.uid)+'" title="个体编号 '+esc(m.uid)+'"'+(m.unavailable?' disabled aria-disabled="true"':'')+'>'+thumb(m)+'<span><b>'+esc(name(m.id))+(m.shiny?' ✦':'')+' <small class="pc-candy-inline">#'+m.id+'</small></b><small>'+m.rank+'阶 · Lv.'+m.level+(m.unavailable?' · '+esc(m.unavailable):' / '+m.cap+' · '+(m.location==='team'?'队伍':'电脑')+(recency.has(m.uid)?' · 最近培养':''))+' · ID '+esc(shortUid(m,tails))+'</small></span>'+(m.unavailable?'':'›')+'</button>').join('')||'<p>'+(scanError?esc(scanError):!complete?'正在读取培养名单…':'无符合当前筛选的宝可梦')+'</p>';
      if(html!==lastList){lastList=html;get('list').innerHTML=html;}
      const count=filtered.length,unavailable=filtered.filter(m=>!!m.unavailable).length;
      get('page').textContent=(complete?count+' 只（'+(count-unavailable)+' 可培养） · '+(page+1)+' / '+pages:scanError?'名单待核实':count?count+' 只已加载（'+(count-unavailable)+' 可培养） · '+(page+1)+' / '+pages:'读取名单…')+(!complete&&total!==null?' · '+rows.length+'/'+total:'')+(complete&&unreadable?' · '+unreadable+' 只状态待核实':'');
      get('prev').disabled=page===0;get('next').disabled=page>=pages-1;for(const mode of ['team','all','recent'])get('list-'+mode).setAttribute?.('aria-pressed',String(listMode===mode));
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
      if(!selected||!snapshot){planKey=offerKey=bill=null;impact=false;get('reserve-impact').hidden=true;get('budget').textContent='该成员暂不可核实为可培养个体，请重新核实或返回名单';get('breakdown-body').textContent='';availabilityView();return;}
      const m=snapshot.mon,o=options(),state=session.state(),key=JSON.stringify([P.proof(snapshot),o]);
      const member=thumb(m)+'<span><b>'+esc(name(m.id))+(m.shiny?' ✦':'')+' <small class="pc-candy-inline">#'+m.id+'</small></b><small>'+m.rank+'阶 · Lv.'+m.level+' / '+m.cap+' · ID '+esc(shortUid(m))+'</small></span>';
      if(lastMember!==member){lastMember=member;get('member').innerHTML=member;}get('member').title='个体编号 '+m.uid;get('settings-member').textContent=name(m.id)+(m.shiny?' ✦':'')+' · Lv.'+m.level+' · ID '+shortUid(m);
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
      if(!P.valid(live)||live.scope!==scope){snapshot=null;replan();return;}
      if(reset||!String(get('target').value??'').trim())get('target').value=String(live.mon.cap);
      get('target').min=String(Math.min(live.mon.cap,live.mon.level+1));get('target').max=String(live.mon.cap);
      const changed=!snapshot||!P.same(snapshot,live)||snapshot.safe!==live.safe||snapshot.waitable!==live.waitable||snapshot.reason!==live.reason;snapshot=live;
      if(reset||changed){stock();replan();}else actionState();
    }
    const outer=()=>get('detail').closest?.('#pc-body,.pc-body,.pc-panel-body')||$('pc-body');
    function pick(id){
      if(busy()||!rows.some(m=>m.uid===id&&!m.unavailable))return;pickerScroll=get('list').scrollTop||0;const scroller=outer();pickerOuterScroll=scroller?.scrollTop||0;if(scroller)scroller.scrollTop=0;
      get('policy').value=defaultPolicy;showReceipt=false;settingsOpen=false;settingsScroll=0;get('run-status').textContent='';closePolicy();selected=id;snapshot=bill=planKey=offerKey=null;layout();readSelected(true);
    }
    get('list').onclick=e=>{const uid=e.target?.closest?.('[data-uid]')?.dataset.uid||e.target?.dataset?.uid;if(uid)pick(uid);};
    for(const mode of ['team','all','recent'])get('list-'+mode).onclick=()=>{listMode=mode;page=0;list();get('list').scrollTop=0;};
    for(const k of ['search','ranked','shiny','legend'])get(k)[k==='search'?'oninput':'onchange']=()=>{page=0;list();get('list').scrollTop=0;};
    get('prev').onclick=()=>{page--;list();get('list').scrollTop=0;};get('next').onclick=()=>{page++;list();get('list').scrollTop=0;};
    function back(){
      if(busy())return;recordRecent(session.state());
      if(snapshot?.mon?.uid===selected){const i=rows.findIndex(m=>m.uid===selected),m=snapshot.mon;if(i>=0)rows[i]={...rows[i],...m,unavailable:m.level>=m.cap?(m.level>=100?'已满级':'已达当前等级上限'):undefined};}
      const focus=selected;selected=snapshot=bill=planKey=offerKey=null;showReceipt=false;settingsOpen=false;settingsScroll=0;closePolicy();layout();list();get('list').scrollTop=pickerScroll;const scroller=outer();if(scroller)scroller.scrollTop=pickerOuterScroll;
      if(focus)Array.from(get('list').querySelectorAll?.('[data-uid]')||[]).find(el=>el.dataset.uid===focus)?.focus?.({preventScroll:true});actionState();
    }
    get('back').onclick=get('next-mon').onclick=back;get('refresh').onclick=()=>{if(!busy()){resetList();list();pulse();}};get('reload').onclick=()=>{if(!busy())readSelected();};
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
      if(scanError)get('status').textContent='';scanError='';total=r.total;scanId=r.scanId;checked=r.checked;unreadable=r.unreadable;rows.push(...r.rows);
      if(r.nextOffset===null){complete=true;failures=0;get('status').textContent='已核实 '+checked+' 只自有成员'+(unreadable?'；'+unreadable+' 只暂不可核实':'');}else offset=r.nextOffset;stock();list();actionState();
    }
    return {pulse,tick(){if(visible()&&busy()){void session.pulse();if(requested){requested=false;pulse();}}else if(busy())session.stop();else if(visible()&&(requested||!selected&&!complete&&offset>0&&failures<3&&Date.now()-lastScan>=400))pulse();},canOpen:()=>!busy()};
  }
  root.PCG_CANDY_UI={markup,mount};
})(typeof window==='undefined'?globalThis:window);
