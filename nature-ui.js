// Nature forecast and explicit per-Pokémon flavor-block plan. No level-candy actions.
(function(root){
  'use strict';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const stats={atk:'攻击',def:'防御',spa:'特攻',spd:'特防',spe:'速度'};
  const colors={atk:'红色',def:'绿色',spa:'蓝色',spd:'黄色',spe:'粉红色'};
  const natureNames={atk:{def:'怕寂寞',spa:'固执',spd:'顽皮',spe:'勇敢'},def:{atk:'大胆',spa:'淘气',spd:'乐天',spe:'悠闲'},spa:{atk:'内敛',def:'慢吞吞',spd:'马虎',spe:'冷静'},spd:{atk:'温和',def:'温顺',spa:'慎重',spe:'自大'},spe:{atk:'胆小',def:'急躁',spa:'爽朗',spd:'天真'}};
  const label=(up,dn)=>natureNames[up]?.[dn]?natureNames[up][dn]+' · ＋'+stats[up]+'／－'+stats[dn]:'未确定性格';
  const name=id=>root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n||'#'+id;
  const pct=n=>Number.isFinite(n)?(n*100).toFixed(1).replace(/\.0$/,'')+'%':'—';
  const uid=x=>typeof x==='string'&&x.length>0&&x.length<=128;
  const int=x=>Number.isSafeInteger(x)&&x>=0;
  const pageSize=12;
  function markup(){
    return '<section class="pc-nature-wrap"><div class="pc-nature-header"><strong>性格预测</strong><button type="button" id="pc-nature-refresh">重新读取</button></div>'+
      '<div class="pc-nature-filters"><input type="search" id="pc-nature-search" placeholder="搜索精灵名称 / 编号" aria-label="搜索精灵"><select id="pc-nature-filter" aria-label="精灵筛选"><option value="all">全部自有电脑精灵</option><option value="topup">口味待补全</option><option value="shiny">仅异色</option></select></div>'+
      '<div id="pc-nature-inventory-note" class="pc-nature-muted" role="status">等待读取自有精灵</div><div id="pc-nature-list" class="pc-nature-list"></div>'+
      '<div class="pc-nature-pager"><button id="pc-nature-prev" type="button">上一页</button><span id="pc-nature-page">1 / 1</span><button id="pc-nature-next" type="button">下一页</button></div>'+
      '<article id="pc-nature-selected" class="pc-nature-selected" hidden><div id="pc-nature-current"></div>'+
      '<div class="pc-nature-target"><label>培养方式<select id="pc-nature-mode"><option value="predict">彩虹预测</option><option value="topup">补全口味（不吃彩虹）</option></select></label><label>要拉满的口味<select id="pc-nature-flavor"><option value="">请选择颜色</option>'+Object.keys(stats).map(k=>'<option value="'+k+'">'+colors[k]+' · '+stats[k]+'</option>').join('')+'</select></label></div>'+
      '<div class="pc-nature-target"><label>预测范围<select id="pc-nature-horizon"><option value="15">未来15次</option><option value="30">未来30次</option><option value="64">未来64次</option></select></label><span id="pc-nature-target-label" class="pc-nature-muted">请先选择要拉满的口味</span></div>'+
      '<div id="pc-nature-forecast" class="pc-nature-forecast"></div>'+
      '<div id="pc-nature-stock" class="pc-nature-stock"></div><div class="pc-nature-target"><label>彩虹保留<input id="pc-nature-reserve-rainbow" type="number" min="0" max="999999" value="0"></label><label>所选口味保留<input id="pc-nature-reserve-flavor" type="number" min="0" max="999999" value="0"></label></div>'+
      '<label class="pc-nature-check"><input id="pc-nature-tradeoff" type="checkbox">确认允许原有正向口味减少或被替换</label><div id="pc-nature-plan" class="pc-nature-plan" role="status"></div>'+
      '<label class="pc-nature-check"><input type="checkbox" id="pc-nature-confirm">确认本次目标及预计方块消耗</label>'+
      '<div class="pc-nature-actions"><button id="pc-nature-start" type="button" disabled>开始自动喂食</button><button id="pc-nature-stop" type="button" disabled>暂停</button></div></article>'+
      '<div id="pc-nature-recovery" class="pc-nature-recovery" hidden><p>上次操作未核实，请先核对游戏中的实际性格与库存。</p><label class="pc-nature-check"><input type="checkbox" id="pc-nature-ack">已核对，不重复执行上次操作</label><button id="pc-nature-clear" type="button">解除保护（保持暂停）</button></div>'+
      '<p id="pc-nature-status" role="status" class="pc-nature-status">尚未启用自动喂食</p><p class="pc-nature-muted">彩虹方块重抽减项并清空已有口味；补全模式不吃彩虹。仅操作明确选择的自有精灵与方块。</p></section>';
  }
  function bind($,{inventoryRead,statusRead,session,planner=root.PCG_NATURE_PLANNER,scopeRead,visible=()=>true,clock=Date.now}={}){
    const get=id=>$('pc-nature-'+id),ids=['refresh','search','filter','inventory-note','list','prev','next','page','selected','current','mode','flavor','horizon','target-label','forecast','stock','reserve-rainbow','reserve-flavor','tradeoff','plan','confirm','start','stop','recovery','ack','clear','status'];
    if(!ids.every(id=>get(id)))return {pulse(){}};
    let scope='',rows=new Map(),offset=0,complete=false,total=null,page=0,selected=null,snapshot=null,targetTd=null,lastScan=0,lastStatus=0,lastRows='',lastForecast='',latestPlan=null,readIssue='',skipped=0;
    const busy=()=>{const s=session.state();return s.working||['waiting','running'].includes(s.phase);};
    const clearConsent=()=>{get('confirm').checked=false;get('tradeoff').checked=false;};
    function resetScope(next){if(scope&&scope!==next)session.stop();scope=next;rows=new Map();offset=0;complete=false;total=null;page=0;selected=snapshot=targetTd=null;latestPlan=null;lastRows=lastForecast='';get('selected').hidden=true;skipped=0;readIssue=next?'':'等待游戏账号或背包就绪';clearConsent();renderList();}
    function chooseConfig(){
      const up=get('flavor').value;if(!snapshot?.mon||!stats[up])return null;
      const topup=get('mode').value==='topup',m=snapshot.mon,fore=Array.isArray(snapshot.forecast)?snapshot.forecast:[];
      const step=topup?{td:m.td,taste:m.taste}:targetTd===m.td?{td:m.td,taste:m.taste}:fore.find(r=>r.td===targetTd);
      const dn=step?.taste?.h;if(!stats[dn]||dn===up||!int(step.td)||step.td<m.td)return null;
      const reserveRainbow=Number(get('reserve-rainbow').value),reserveFlavor=Number(get('reserve-flavor').value);
      if(!int(reserveRainbow)||!int(reserveFlavor)||reserveRainbow>999999||reserveFlavor>999999)return null;
      return {enabled:true,scope,uid:selected,id:m.id,target:{up,dn,boost:.2,td:step.td,allowTradeoff:get('tradeoff').checked===true,...(topup?{topUpStat:up,totalBoost:.2}:{} )},
        allowRainbow:!topup&&step.td>m.td,allowFlavor:true,maxRainbow:topup?0:step.td-m.td,maxFlavor:128,reserveRainbow,reserveFlavor,spentRainbow:0,spentFlavor:0};
    }
    function renderList(){
      const q=String(get('search').value||'').trim().toLowerCase(),filter=get('filter').value||'all';
      const all=[...rows.values()].filter(m=>(filter==='all'||filter==='topup'&&m.needsTopUp===true||filter==='shiny'&&m.shiny===true)&&(!q||String(m.id).includes(q)||name(m.id).toLowerCase().includes(q)));
      const pages=Math.max(1,Math.ceil(all.length/pageSize));page=Math.max(0,Math.min(page,pages-1));
      const html=all.slice(page*pageSize,page*pageSize+pageSize).map(m=>{
        const n=m.nature||{},boost=m.boostTotal??n.boostTotal,selectedAttr=m.uid===selected?' aria-pressed="true"':' aria-pressed="false"';
        return '<button type="button" class="pc-nature-mon" data-nature-uid="'+esc(m.uid)+'"'+selectedAttr+'><span class="pc-nature-mon-img">'+(root.PCG_MON_VISUALS?.thumb?.(m.id,m.shiny===true,true)||'')+'</span><span><b>'+esc(name(m.id))+(m.shiny?' ✦':'')+'</b><small>Lv.'+esc(m.level??'—')+' · '+esc(label(n.up,n.dn))+'</small></span><span class="pc-nature-mon-boost">'+pct(boost)+(m.needsTopUp?' · 待补全':'')+'</span></button>';
      }).join('')||'<p class="pc-nature-muted">'+(readIssue?'库存尚未读完整。':!complete?'正在读取电脑库存…':skipped?'已核实的库存中没有匹配项。':'暂无符合条件的精灵。')+'</p>';
      if(html!==lastRows){lastRows=html;get('list').innerHTML=html;}
      get('inventory-note').textContent=readIssue?'暂未读完：'+readIssue:(complete?'已读取 ':'正在读取 ')+rows.size+(total!=null?' / '+total:'')+' 只 · 符合筛选 '+all.length+' 只'+(skipped?' · '+skipped+' 只数据待核实':'');
      get('page').textContent=(page+1)+' / '+pages;get('prev').disabled=page===0;get('next').disabled=page>=pages-1;
    }
    function renderCurrent(){
      get('selected').hidden=!selected;if(!selected||!snapshot?.mon)return;
      const m=snapshot.mon,info=rows.get(m.uid),n=m.nature||planner.natureOf(m.taste)||{},up=get('flavor').value,topup=get('mode').value==='topup';
      const mult=m.nature?.multipliers||planner.multipliers?.(m.taste)||{},positives=Object.keys(stats).filter(k=>Number(mult[k])>1.000001);
      get('current').innerHTML='<div class="pc-nature-current"><span>'+(root.PCG_MON_VISUALS?.thumb?.(m.id,(m.shiny??info?.shiny)===true,true)||'')+'</span><div><b>'+esc(name(m.id))+((m.shiny??info?.shiny)?' ✦':'')+'</b><p>'+esc(label(n.up,n.dn))+'</p><small>'+(positives.map(k=>stats[k]+' ＋'+pct(mult[k]-1)).join(' · ')||'尚未形成口味')+'</small></div></div>';
      const forecastRows=Array.isArray(snapshot.forecast)?snapshot.forecast.slice(0,Number(get('horizon').value)||15):[];
      const options=[{td:m.td,taste:m.taste},...forecastRows];
      if(topup)targetTd=m.td;
      const html=topup?'<p class="pc-nature-muted">保留当前减项：'+esc(stats[m.taste?.h]||'待核实')+'。选择目标口味后按需补满，不消耗彩虹。</p>':
        options.map((r,i)=>{const dn=r.taste?.h,disabled=!(stats[dn]&&up&&dn!==up);return '<button type="button" class="pc-nature-pred" data-nature-td="'+r.td+'" aria-pressed="'+(targetTd===r.td)+'"'+(disabled?' disabled':'')+'><b>'+(i?'彩虹 '+i+' 颗':'当前')+'</b><span>－'+esc(stats[dn]||'待核实')+'</span><strong>'+esc(up&&up!==dn?natureNames[up]?.[dn]||'':'')+'</strong></button>';}).join('');
      if(html!==lastForecast){lastForecast=html;get('forecast').innerHTML=html;}
      get('forecast').hidden=false;
      const cfg=chooseConfig();get('target-label').textContent=cfg?label(cfg.target.up,cfg.target.dn):'请选择正向口味与目标减项';
      const P=planner,stock=snapshot.stock||{};get('stock').innerHTML='<span>彩虹方块 <b>'+esc(stock[P.RAINBOW]??'—')+'</b></span>'+Object.keys(stats).map(k=>'<span data-flavor="'+k+'">'+colors[k]+' <b>'+esc(stock[P.ITEM?.[k]]??'—')+'</b></span>').join('');
      latestPlan=cfg?P.plan(cfg,{...snapshot,safe:true},{now:clock()}):null;
      const result=latestPlan,change=result?.effectChanges||[],remaining=result?.remaining,can=!!result?.intent&&['rainbow','flavor'].includes(result.kind);
      const cost=remaining?'预计彩虹 '+remaining.rainbow+' 颗 · '+(cfg?colors[cfg.target.up]:'口味')+' '+remaining.flavor+' 颗。':'';
      const resetWarning=remaining?.rainbow>0&&m.taste?.n>0?'彩虹将清空此前口味培养。':'';
      const notes=change.length?'<br>原有正项变化：'+change.map(x=>esc(stats[x.stat]||x.stat)+' '+pct(x.from)+' → '+pct(x.to)).join('；'):'';
      get('plan').innerHTML=esc(cost+resetWarning+(result?.reason||'选择后显示完整消耗。'))+notes;
      get('tradeoff').disabled=busy()||!(change.length||result?.needsConfirmation);
      get('start').disabled=busy()||!can||!get('confirm').checked||!!session.state().blocked;
      get('stop').disabled=!busy();
      for(const id of ['refresh','search','filter','mode','flavor','horizon','reserve-rainbow','reserve-flavor','confirm'])get(id).disabled=busy();
    }
    function renderStatus(text){if(text!==undefined)get('status').textContent=text;const state=session.state();get('recovery').hidden=!state.blocked;get('clear').disabled=busy()||!get('ack').checked||state.blocked?.kind!=='pending';get('start').disabled=busy()||!latestPlan?.intent||!get('confirm').checked||!!state.blocked;get('stop').disabled=!busy();}
    function scan(){
      if(!scope||complete||busy())return;
      const r=inventoryRead({scope,offset,limit:100});
      if(!r||r.scope!==scope||r.complete!==true||!Array.isArray(r.rows)||!int(r.total)||r.total>20000||r.offset!==offset||r.rows.some(m=>!uid(m?.uid)||!int(m.id)||rows.has(m.uid))){
        readIssue=!r?'游戏数据暂不可用':r.scope!==scope?'账号或背包已变化':r.reason||'库存分页待核实，请重新读取';renderList();return;
      }
      readIssue='';skipped+=int(r.skipped)?r.skipped:0;
      for(const m of r.rows)rows.set(m.uid,m);total=r.total;
      if(r.nextOffset==null)complete=true;else if(int(r.nextOffset)&&r.nextOffset>offset&&r.nextOffset<=total)offset=r.nextOffset;else complete=true;
      renderList();
    }
    function readSelected(){if(!selected)return;const horizon=Number(get('horizon').value)||15,s=statusRead({uid:selected,scope,horizon});if(s?.scope!==scope||s.sourceReady!==true||s.mon?.uid!==selected||s.mon?.id!==rows.get(selected)?.id||!Array.isArray(s.forecast)||!s.stock){
        snapshot=latestPlan=targetTd=null;lastForecast='';clearConsent();get('current').textContent='所选精灵暂不可核实';get('start').disabled=true;
        for(const id of ['forecast','stock','plan','target-label'])get(id).textContent='';return;
      }if(snapshot&&(!samePreview(snapshot,s)))clearConsent();snapshot=s;renderCurrent();}
    const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
    function samePreview(a,b){return a.mon?.id===b.mon?.id&&a.mon?.td===b.mon?.td&&stable(a.mon?.taste)===stable(b.mon?.taste)&&stable(a.stock)===stable(b.stock);}
    function pulse(force=false){
      const now=clock(),next=scopeRead?.()||'';if(next!==scope)resetScope(next);
      void session.pulse();renderStatus();
      if(!visible()||busy())return;
      if(!scope){readIssue='等待游戏账号或背包就绪';renderList();return;}
      if(force||now-lastScan>=500){lastScan=now;scan();}
      if(force||now-lastStatus>=1000){lastStatus=now;readSelected();}
    }
    get('refresh').onclick=()=>{if(busy())return;resetScope(scope);pulse(true);};
    get('search').oninput=get('filter').onchange=()=>{page=0;renderList();};
    get('prev').onclick=()=>{page--;renderList();};get('next').onclick=()=>{page++;renderList();};
    get('list').onclick=e=>{if(busy())return;const id=e.target?.closest?.('[data-nature-uid]')?.dataset?.natureUid;if(!rows.has(id))return;selected=id;snapshot=null;targetTd=null;get('mode').value=get('filter').value==='topup'?'topup':'predict';get('flavor').value='';clearConsent();renderList();readSelected();};
    get('forecast').onclick=e=>{if(busy())return;const td=Number(e.target?.closest?.('[data-nature-td]')?.dataset?.natureTd);if(!int(td))return;targetTd=td;clearConsent();renderCurrent();};
    for(const id of ['mode','flavor','horizon','reserve-rainbow','reserve-flavor'])get(id).onchange=()=>{clearConsent();if(id==='mode'||id==='flavor')targetTd=null;if(id==='horizon'){snapshot=null;readSelected();}else renderCurrent();};
    get('tradeoff').onchange=()=>{get('confirm').checked=false;renderCurrent();};get('confirm').onchange=()=>renderStatus();
    get('start').onclick=async()=>{if(busy()||!get('confirm').checked||!snapshot)return;const cfg=chooseConfig(),p=latestPlan;if(!cfg||!p?.intent||!p.remaining)return;cfg.maxRainbow=p.remaining.rainbow;cfg.maxFlavor=p.remaining.flavor;get('confirm').checked=false;await session.start(cfg,snapshot);renderStatus();renderCurrent();};
    get('stop').onclick=()=>session.stop();
    get('ack').onchange=()=>renderStatus();
    get('clear').onclick=async()=>{await session.acknowledge(scope,get('ack').checked);get('ack').checked=false;renderStatus();};
    return {pulse,status:renderStatus};
  }
  function mount($,options={}){
    const nav=root.PCG_NATIVE_NAVIGATION,storage=root.chrome?.storage?.local,scopeRead=()=>nav?.liveScope?.()||'';
    let ui;const session=root.PCG_NATURE_SESSION.create({planner:root.PCG_NATURE_PLANNER,storage,guard:options.guard,lock:options.lock,unlock:options.unlock,
      read:(uid,horizon)=>nav?.natureStatus({uid,scope:scopeRead(),horizon}),
      arm:cfg=>nav?.natureArm(cfg),act:(intent,grant)=>nav?.natureAct(intent,grant),disarm:grant=>nav?.natureDisarm(grant),
      status:s=>ui?.status(s.text)});
    ui=bind($,{session,scopeRead,visible:options.visible,inventoryRead:input=>nav?.natureInventory(input),statusRead:input=>nav?.natureStatus(input)});
    return ui;
  }
  root.PCG_NATURE_UI={markup,bind,mount,label,stats,colors};if(typeof module==='object'&&module.exports)module.exports=root.PCG_NATURE_UI;
})(typeof window==='undefined'?globalThis:window);
