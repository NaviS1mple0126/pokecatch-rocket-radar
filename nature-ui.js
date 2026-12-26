// Nature forecast and explicit per-Pokémon flavor-block plan. No level-candy actions.
(function(root){
  'use strict';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const stats={atk:'攻击',def:'防御',spa:'特攻',spd:'特防',spe:'速度'};
  const colors={atk:'红色',def:'绿色',spa:'蓝色',spd:'黄色',spe:'粉红色'};
  const natureNames={atk:{def:'怕寂寞',spa:'固执',spd:'顽皮',spe:'勇敢'},def:{atk:'大胆',spa:'淘气',spd:'乐天',spe:'悠闲'},spa:{atk:'内敛',def:'慢吞吞',spd:'马虎',spe:'冷静'},spd:{atk:'温和',def:'温顺',spa:'慎重',spe:'自大'},spe:{atk:'胆小',def:'急躁',spa:'爽朗',spd:'天真'}};
  const label=(up,dn)=>natureNames[up]?.[dn]?natureNames[up][dn]+' · ＋'+stats[up]+'／－'+stats[dn]:'未确定性格';
  function recommendationMarkup(rec,role='output'){
    if(!rec)return '';
    const output=rec.output,support=rec.support,detail=rec.detail,selected=role==='support'?'support':'output';
    let advice='暂无输出建议';
    if(selected==='support')advice=support&&['def','spd'].includes(support.up)&&support.dn==='spe'?label(support.up,support.dn):'暂无辅助建议';
    else if(output?.kind==='mixed')advice='双攻接近，按主力招式选择';
    else if(output?.kind==='single'&&natureNames[output.up]?.[output.dn])advice=label(output.up,output.dn);
    const tabs=['output','support'].map(k=>'<button type="button" data-nature-role="'+k+'" aria-pressed="'+String(k===selected)+'">'+(k==='output'?'输出':'辅助')+'</button>').join('');
    const names={hp:'HP',...stats},values=detail?.stats;
    const attributes=values&&Object.keys(names).every(k=>Number.isFinite(values[k])&&values[k]>0)?
      '<div class="pc-nature-attributes" aria-label="当前能力">'+Object.entries(names).map(([k,v])=>'<span><small>'+v+'</small><b>'+esc(Math.round(values[k]))+'</b></span>').join('')+'</div>':'';
    const m=detail?.move,isMove=m&&['phys','spec'].includes(m.category)&&Number.isFinite(m.power)&&m.power>0;
    const moveName=isMove&&typeof m.key==='string'?(typeof m.name==='string'&&m.name||root.PCG_RANKING_DATA?.moves?.find(row=>row[0]===m.key)?.[1]):null;
    const move=isMove?'<div class="pc-nature-best-move"><b>满级主力招式</b> '+(moveName?esc(moveName)+' · ':'')+(Number.isSafeInteger(m.level)&&m.level>=0&&m.level<=m.maxLevel?' <span>'+(m.level===0?'继承招式':'Lv.'+esc(m.level)+' 学会')+'</span> · ':'')+'<strong data-category="'+m.category+'">'+(m.category==='phys'?'物攻':'特攻')+'</strong>'+(m.stab===true?' <span class="pc-nature-stab">本系</span>':'')+' · 威力 '+esc(Math.round(m.power*10)/10)+(Number.isFinite(m.accuracy)&&m.accuracy>0&&m.accuracy<=100?' · 命中 '+esc(Math.round(m.accuracy*10)/10)+'%':'')+'</div>':'';
    return attributes+move+'<div class="pc-nature-recommendation" title="依据满级完整技能表、物特攻、有效威力、命中率和本系；能力值仍显示当前个体"><div class="pc-nature-role-toggle" role="group" aria-label="培养推荐">'+tabs+'</div><span>'+esc(advice)+'</span></div>';
  }
  const name=id=>root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n||'#'+id;
  const pct=n=>Number.isFinite(n)?(n*100).toFixed(1).replace(/\.0$/,'')+'%':'—';
  const uid=x=>typeof x==='string'&&x.length>0&&x.length<=128;
  const int=x=>Number.isSafeInteger(x)&&x>=0;
  const pageSize=10,defaultHorizon=10;
  function markup(){
    return '<section class="pc-nature-wrap"><div class="pc-nature-header"><strong>性格预测</strong><button type="button" id="pc-nature-refresh">重新读取</button></div>'+
      '<div class="pc-nature-filters"><input type="search" id="pc-nature-search" placeholder="搜索精灵名称 / 编号" aria-label="搜索精灵"><select id="pc-nature-filter" aria-label="精灵筛选"><option value="topup" selected>口味待补全</option><option value="ranked">已升阶无性格</option><option value="maxrank">满阶无性格</option><option value="search">按名称/编号查找</option></select><label class="pc-nature-check"><input id="pc-nature-shiny" type="checkbox">仅异色</label></div>'+
      '<div id="pc-nature-inventory-note" class="pc-nature-muted" role="status">等待读取自有精灵</div><div id="pc-nature-list" class="pc-nature-list"></div>'+
      '<div class="pc-nature-pager"><button id="pc-nature-prev" type="button">上一页</button><span id="pc-nature-page">1 / 1</span><button id="pc-nature-next" type="button">下一页</button></div>'+
      '<article id="pc-nature-selected" class="pc-nature-selected" hidden><div id="pc-nature-current"></div><div id="pc-nature-recommendation"></div>'+
      '<div class="pc-nature-target"><label>培养方式<select id="pc-nature-mode"><option value="predict">彩虹预测</option><option value="topup">补全口味（不吃彩虹）</option></select></label><label>要拉满的口味<select id="pc-nature-flavor"><option value="">请选择颜色</option>'+Object.keys(stats).map(k=>'<option value="'+k+'">'+colors[k]+' · '+stats[k]+'</option>').join('')+'</select></label></div>'+
      '<div class="pc-nature-target"><label>预测范围<select id="pc-nature-horizon"><option value="10" selected>未来10次</option><option value="15">未来15次</option><option value="30">未来30次</option><option value="64">未来64次</option></select></label><span id="pc-nature-target-label" class="pc-nature-muted">请先选择要拉满的口味</span></div>'+
      '<div id="pc-nature-forecast" class="pc-nature-forecast"></div>'+
      '<div id="pc-nature-stock" class="pc-nature-stock"></div><div class="pc-nature-target pc-nature-reserves"><label>彩虹保留<input id="pc-nature-reserve-rainbow" type="number" min="0" max="999999" value="0"></label><label>所选口味保留<input id="pc-nature-reserve-flavor" type="number" min="0" max="999999" value="0"></label></div>'+
      '<div id="pc-nature-plan" class="pc-nature-plan" role="status"></div>'+
      '<div class="pc-nature-actions"><button id="pc-nature-start" type="button" aria-describedby="pc-nature-plan" disabled>开始喂食</button><button id="pc-nature-stop" type="button" disabled hidden>暂停</button></div></article>'+
      '<div id="pc-nature-recovery" class="pc-nature-recovery" hidden><p>上次操作未核实，请先核对游戏中的实际性格与库存。</p><label class="pc-nature-check"><input type="checkbox" id="pc-nature-ack">已核对，不重复执行上次操作</label><button id="pc-nature-clear" type="button">解除保护（保持暂停）</button></div>'+
      '<p id="pc-nature-status" role="status" class="pc-nature-status">选择一只精灵和培养目标，本次喂完即停。</p><p class="pc-nature-muted">彩虹重抽减项并清空口味；补全不吃彩虹。</p></section>';
  }
  function bind($,{inventoryRead,statusRead,previewRead,session,planner=root.PCG_NATURE_PLANNER,scopeRead,visible=()=>true,clock=Date.now}={}){
    const get=id=>$('pc-nature-'+id),ids=['refresh','search','filter','shiny','inventory-note','list','prev','next','page','selected','current','recommendation','mode','flavor','horizon','target-label','forecast','stock','reserve-rainbow','reserve-flavor','plan','start','stop','recovery','ack','clear','status'];
    if(!ids.every(id=>get(id)))return {pulse(){},tick(){}};
    let scope='',rows=new Map(),offset=0,complete=false,total=null,page=0,selected=null,snapshot=null,targetTd=null,lastScan=0,lastStatus=0,lastRows='',lastForecast='',lastStock='',latestOffer=null,pressedOfferKey=null,starting=false,readIssue='',skipped=0,role='output',run=null,wantedPage=null,retainedInfo=null,finishedDetail=false,receipt=null,resultCaptured=false;
    const locations={pc:'电脑',team:'队伍',nursery:'培育屋',underground:'地下通道',reserved:'活动队伍'};
    const category=()=>['topup','ranked','maxrank','search'].includes(get('filter').value)?get('filter').value:'topup';
    const busy=()=>{const s=session.state();return starting||s.working||['waiting','running'].includes(s.phase);};
    function resetInventory(keepPage=false,keepDetail=false){
      wantedPage=keepPage?page:null;rows=new Map();offset=0;complete=false;total=null;page=0;
      latestOffer=pressedOfferKey=null;lastRows='';
      if(!keepDetail){retainedInfo=null;finishedDetail=false;receipt=null;resultCaptured=false;get('status').textContent='';selected=snapshot=targetTd=null;lastForecast=lastStock='';get('selected').hidden=true;
        get('recommendation').innerHTML='';get('flavor').value='';}
      skipped=0;readIssue=scope?'':'等待游戏账号或背包就绪';
      renderList();renderStatus();
    }
    function resetScope(next){if(scope!==next){if(scope)session.stop();role='output';}scope=next;run=null;resetInventory();}
    // Only refresh after a terminal result from this exact UI-started session, not per individual block.
    function refreshAfterRun(){
      if(!run||starting)return false;
      const state=session.state();if(state.working||['waiting','running'].includes(state.phase))return false;
      const completed=run;run=null;
      const live=scopeRead?.()||'';
      if(live!==scope){resetScope(live);return false;}
      if(completed.scope!==scope||state.cfg?.scope!==scope||state.cfg?.uid!==completed.uid)return false;
      if(state.phase!=='done'&&!(state.spentRainbow>0||state.spentFlavor>0||state.spentBP>0))return false;
      retainedInfo=rows.get(completed.uid)||retainedInfo||snapshot?.mon;finishedDetail=true;targetTd=null;resultCaptured=false;
      const color=colors[state.cfg.target?.topUpStat||state.cfg.target?.up]||'口味';
      receipt=(state.phase==='done'?'喂食完成':'本次已停止')+' · 已核实消耗：彩虹 '+(state.spentRainbow??0)+' 颗、'+color+' '+(state.spentFlavor??0)+' 颗 · 购买花费 '+(state.spentBP??0)+' 对战点';
      get('plan').textContent=receipt;
      resetInventory(true,true);readSelected();return true;
    }
    function chooseConfig(allowTradeoff=false){
      const up=get('flavor').value;if(finishedDetail||!snapshot?.mon||snapshot.readOnly===true||snapshot.mon.eligible!==true||!stats[up])return null;
      const topup=get('mode').value==='topup',m=snapshot.mon,fore=Array.isArray(snapshot.forecast)?snapshot.forecast:[];
      const step=topup?{td:m.td,taste:m.taste}:targetTd===m.td?{td:m.td,taste:m.taste}:fore.find(r=>r.td===targetTd);
      const dn=step?.taste?.h;if(!stats[dn]||dn===up||!int(step.td)||step.td<m.td)return null;
      const reserveRainbow=Number(get('reserve-rainbow').value),reserveFlavor=Number(get('reserve-flavor').value);
      if(!int(reserveRainbow)||!int(reserveFlavor)||reserveRainbow>999999||reserveFlavor>999999)return null;
      return {enabled:true,scope,uid:selected,id:m.id,target:{up,dn,boost:.2,td:step.td,allowTradeoff,...(topup?{topUpStat:up,totalBoost:.2}:{} )},
        allowRainbow:!topup&&step.td>m.td,allowFlavor:true,maxRainbow:topup?0:step.td-m.td,maxFlavor:128,reserveRainbow,reserveFlavor,spentRainbow:0,spentFlavor:0};
    }
    function renderList(){
      const q=String(get('search').value||'').trim().toLowerCase(),filter=category();
      const all=[...rows.values()].filter(m=>(filter!=='topup'||m.needsTopUp===true)&&(!q||String(m.id).includes(q)||name(m.id).toLowerCase().includes(q)));
      const pages=Math.max(1,Math.ceil(all.length/pageSize));page=Math.max(0,Math.min(wantedPage??page,pages-1));if(complete||page===wantedPage)wantedPage=null;
      const html=all.slice(page*pageSize,page*pageSize+pageSize).map(m=>{
        const n=m.nature||{},boost=m.boostTotal??n.boostTotal,selectedAttr=m.uid===selected?' aria-pressed="true"':' aria-pressed="false"';
        return '<button type="button" class="pc-nature-mon" data-nature-uid="'+esc(m.uid)+'"'+selectedAttr+(m.eligible===false?' aria-label="仅查看精灵详情"':'')+'><span class="pc-nature-mon-img">'+(root.PCG_MON_VISUALS?.thumb?.(m.id,m.shiny===true,true)||'')+'</span><span><b>'+esc(name(m.id))+(m.shiny?' ✦':'')+'</b><small>Lv.'+esc(m.level??'—')+(int(m.rank)&&m.rank>0?' · R'+m.rank:'')+' · '+esc(label(n.up,n.dn))+' · <span class="pc-nature-location">'+esc(locations[m.location]||'电脑')+(m.eligible===false?' · 仅查看':'')+'</span>'+'</small></span><span class="pc-nature-mon-boost">'+pct(boost)+(m.needsTopUp?' · 待补全':'')+'</span></button>';
      }).join('')||'<p class="pc-nature-muted">'+(readIssue?'自有精灵数据尚未读完整。':!complete?'正在读取符合筛选的自有精灵…':skipped?'已核实的自有精灵中没有匹配项。':'暂无符合条件的精灵。')+'</p>';
      if(html!==lastRows){lastRows=html;get('list').innerHTML=html;}
      get('inventory-note').textContent=readIssue?'暂未读完：'+readIssue:(complete?'已读取 ':'正在读取 ')+(complete?rows.size:offset)+(total!=null&&!complete?' / '+total:'')+' 只 · 符合筛选 '+all.length+' 只'+(skipped?' · '+skipped+' 只数据待核实':'');
      get('page').textContent=(page+1)+' / '+pages;get('prev').disabled=page===0;get('next').disabled=page>=pages-1;
    }
    function renderRecommendation(){const detail=recommendationMarkup(snapshot?.recommendation,role),html=finishedDetail&&!detail.includes('pc-nature-attributes')?'<p class="pc-nature-muted">游戏暂未返回六项能力数值。</p>':detail,el=get('recommendation');if(el.innerHTML!==html)el.innerHTML=html;}
    get('recommendation').onclick=e=>{const next=e.target?.closest?.('[data-nature-role]')?.dataset?.natureRole;if(!['output','support'].includes(next)||next===role)return;role=next;renderCurrent();};
    function renderCurrent(){
      get('selected').hidden=!selected;if(!selected||!snapshot?.mon)return;
      if(get('selected').dataset){get('selected').dataset.readOnly=String(snapshot.readOnly===true);get('selected').dataset.unavailable='false';get('selected').dataset.finished=String(finishedDetail);}
      const m=snapshot.mon,info=rows.get(m.uid)||retainedInfo,n=m.nature||planner.natureOf(m.taste)||{},up=get('flavor').value,topup=get('mode').value==='topup';
      const mult=m.nature?.multipliers||planner.multipliers?.(m.taste)||{},positives=Object.keys(stats).filter(k=>Number(mult[k])>1.000001);
      get('current').innerHTML='<div class="pc-nature-current"><span>'+(root.PCG_MON_VISUALS?.thumb?.(m.id,(m.shiny??info?.shiny)===true,true)||'')+'</span><div><b>'+esc(name(m.id))+((m.shiny??info?.shiny)?' ✦':'')+'</b><p>'+esc(label(n.up,n.dn))+(snapshot.readOnly===true?' · '+esc(locations[m.location]||locations[info?.location]||'仅查看')+' · 仅查看':'')+'</p><small>'+(positives.map(k=>stats[k]+' ＋'+pct(mult[k]-1)).join(' · ')||'尚未形成口味')+'</small></div></div>';renderRecommendation();
      const forecastRows=Array.isArray(snapshot.forecast)?snapshot.forecast.slice(0,Number(get('horizon').value)||defaultHorizon):[];
      const options=[{td:m.td,taste:m.taste},...forecastRows];
      const recommended=role==='support'?snapshot.recommendation?.support:snapshot.recommendation?.output?.kind==='single'?snapshot.recommendation.output:null;
      if(topup)targetTd=m.td;
      const html=topup?'<p class="pc-nature-muted">保留减项：'+esc(stats[m.taste?.h]||'待核实')+' · 不吃彩虹</p>':
        options.map((r,i)=>{const dn=r.taste?.h,disabled=!(stats[dn]&&up&&dn!==up),match=!!stats[dn]&&recommended?.dn===dn;
          return '<button type="button" class="pc-nature-pred" data-nature-td="'+r.td+'" aria-pressed="'+(targetTd===r.td)+'"'+(match?' data-recommended="true" title="符合当前培养推荐的减项"':'')+(disabled?' disabled':'')+'><b>'+(i?'彩虹 '+i+' 颗':'当前')+'</b><span>－'+esc(stats[dn]||'待核实')+(match?'<small class="pc-nature-recommended">推荐</small>':'')+'</span><strong>'+esc(up&&up!==dn?natureNames[up]?.[dn]||'':'')+'</strong></button>';}).join('');
      if(html!==lastForecast){lastForecast=html;get('forecast').innerHTML=html;}
      get('forecast').hidden=false;
      const cfg=chooseConfig();get('target-label').textContent=cfg?label(cfg.target.up,cfg.target.dn):'选择口味及减项';
      const P=planner,stock=snapshot.stock||{},icon=key=>root.PCG_MON_VISUALS?.gameIcon?.(key,'','pc-nature-item-icon')||'',stockHtml='<span>'+icon(P.RAINBOW)+'彩虹方块 <b>'+esc(stock[P.RAINBOW]??'—')+'</b></span>'+Object.keys(stats).map(k=>'<span data-flavor="'+k+'">'+icon(P.ITEM?.[k])+colors[k]+' <b>'+esc(stock[P.ITEM?.[k]]??'—')+'</b></span>').join('');if(stockHtml!==lastStock){lastStock=stockHtml;get('stock').innerHTML=stockHtml;}
      const preview=cfg?P.plan(cfg,{...snapshot,safe:true},{now:clock(),quotePurchase:true}):null;
      const reset=preview?.remaining?.rainbow>0&&m.taste?.n>0,risk=preview?.needsConfirmation===true||reset;
      // Plan with explicit tradeoff permission only to preview the exact costs.
      // The explicit warning and action label are shown before authorizing any risk.
      const authorized=risk&&cfg?chooseConfig(true):cfg;
      const result=risk&&authorized?P.plan(authorized,{...snapshot,safe:true},{now:clock(),quotePurchase:true}):preview;
      const change=result?.effectChanges||[],remaining=result?.remaining,can=!!result?.intent&&['rainbow','flavor','purchase'].includes(result.kind);
      latestOffer=can&&authorized&&remaining?{cfg:{...authorized,maxRainbow:remaining.rainbow,maxFlavor:remaining.flavor,...(result.purchase?{purchaseCaps:result.purchase.items}:{})},purchase:!!result.purchase,risk:!!risk,
        key:stable({cfg:authorized,before:result.intent.before,expected:result.intent.expected,remaining,goal:result.goal,change,purchase:result.purchase,risk:!!risk})}:null;
      const cost=remaining?'预计消耗：彩虹 '+remaining.rainbow+' 颗 · '+(cfg?colors[cfg.target.up]:'口味')+' '+remaining.flavor+' 颗':'';
      const buyNote=result?.purchase?'；缺少 '+Object.entries(result.purchase.items).map(([k,n])=>(k===P.RAINBOW?'彩虹':colors[cfg.target.up])+' '+n+' 颗（'+result.purchase.prices[k]+' 点/颗）').join('，')+' · 购买共 '+result.purchase.cost+' 对战点（现有 '+result.purchase.bp+'）':'';
      const resetWarning=reset?'<br>彩虹会清空已培养口味。':'';
      const notes=change.length?'<br>会覆盖原有口味。原有口味变化：'+change.map(x=>esc(stats[x.stat]||x.stat)+' '+pct(x.from)+' → '+pct(x.to)).join('；'):'';
      get('plan').innerHTML=finishedDetail?esc(receipt):snapshot.readOnly===true?esc(snapshot.reason||'当前仅可查看，暂不能喂食。'):
        esc(can?cost+buyNote:(result?.reason||'先选择培养目标。'))+(can?resetWarning+notes:'');
      for(const id of ['refresh','search','filter','shiny','mode','flavor','horizon','reserve-rainbow','reserve-flavor'])get(id).disabled=busy()||snapshot.readOnly===true&&['reserve-rainbow','reserve-flavor'].includes(id);
      renderStatus();
    }
    function renderStatus(text){
      if(text!==undefined)get('status').textContent=text;
      const state=session.state(),active=busy(),can=!!latestOffer&&!!snapshot&&!active&&!state.blocked,risk=can&&latestOffer.risk;
      get('recovery').hidden=!state.blocked;get('clear').disabled=active||!get('ack').checked||state.blocked?.kind!=='pending';
      for(const id of ['refresh','search','filter','shiny'])get(id).disabled=active;
      const start=get('start'),buy=can&&latestOffer.purchase,label=buy?'购买并喂食':'开始喂食';
      if(start.textContent!==label)start.textContent=label;
      if(start.dataset)start.dataset.risk=String(!!risk);
      start.title=risk?'将按上方方案减少或清空原有口味':'按上方预计消耗喂食';
      start.disabled=!can;start.hidden=active||finishedDetail;
      const executing=starting||['running','waiting'].includes(state.phase);
      get('stop').disabled=!executing;get('stop').hidden=!executing;
      get('status').hidden=!get('status').textContent||(finishedDetail&&state.phase==='done');
    }
    function scan(){
      if(!scope||complete||busy())return;
      const filter=category(),shinyOnly=get('shiny').checked===true,q=String(get('search').value||'').trim().toLowerCase();
      let ids=[];
      if(filter==='search'){
        if(!q){readIssue='请输入精灵名称或编号';renderList();return;}
        const known=new Set([...Object.keys(root.PC_DATA||{}).map(Number),...(root.PCG_RANKING_DATA?.mons||[]).map(m=>m[0])]);
        ids=/^\d+$/.test(q)?[Number(q)]:[...known].filter(id=>name(id).toLowerCase().includes(q));
        if(ids.length>128){readIssue='匹配种类较多，请输入更完整的名称';renderList();return;}
        if(!ids.length){readIssue='';total=0;complete=true;renderList();return;}
      }
      const r=inventoryRead({scope,offset,limit:100,filter,shinyOnly,ids,scanPage:true});
      if(!r||r.scope!==scope||r.filter!==filter||r.shinyOnly!==shinyOnly||r.complete!==true||!Array.isArray(r.rows)||!int(r.total)||r.total>20000||r.offset!==offset||r.rows.some(m=>!uid(m?.uid)||!int(m.id)||rows.has(m.uid))){
        readIssue=!r?'游戏数据暂不可用':r.scope!==scope?'账号或背包已变化':r.reason||'库存分页待核实，请重新读取';renderList();return;
      }
      if(r.scanPage===true&&offset>0&&r.total!==total){const keep=!!selected;resetInventory(true,keep);readIssue='候选已变化，正在重新读取';renderList();return;}
      readIssue='';skipped=(r.scanPage===true?skipped:0)+(int(r.skipped)?r.skipped:0);
      for(const m of r.rows)rows.set(m.uid,m);total=r.total;
      if(r.nextOffset==null)complete=true;else if(int(r.nextOffset)&&r.nextOffset>offset&&r.nextOffset<=total)offset=r.nextOffset;else complete=true;
      renderList();
    }
    function readSelected(){
      if(!selected||finishedDetail&&resultCaptured)return;
      const info=rows.get(selected)||retainedInfo,horizon=Number(get('horizon').value)||defaultHorizon,request={uid:selected,scope,horizon,recommendation:true};
      get('selected').hidden=false;
      let s=statusRead(request);
      const valid=x=>x?.scope===scope&&x.sourceReady===true&&x.mon?.uid===selected&&x.mon?.id===info?.id&&Array.isArray(x.forecast);
      if(!valid(s)||s.mon.eligible!==true||!s.stock){
        const failure=s?.reason,preview=previewRead?.({...request,readOnly:true});
        if(valid(preview)&&preview.complete===true){
          s={...preview,mon:{...preview.mon,eligible:false},readOnly:true,reason:preview.reason||failure||'当前仅可查看；原生喂食资格待核实'};
        }else{
          snapshot=latestOffer=targetTd=null;lastForecast='';if(get('selected').dataset)get('selected').dataset.unavailable='true';get('current').textContent=name(info?.id)+' · '+(preview?.reason||failure||'所选精灵暂不可核实');get('start').disabled=true;
          for(const id of ['forecast','stock','target-label','recommendation'])get(id).textContent='';
          get('plan').textContent=finishedDetail?receipt:'';if(get('selected').dataset)get('selected').dataset.finished=String(finishedDetail);renderStatus();return;
        }
      }
      snapshot=s;if(finishedDetail)resultCaptured=true;retainedInfo={...info,uid:s.mon.uid,id:s.mon.id};
      const location=s.readOnly===true?(s.mon.location||info?.location):['team','reserved'].includes(s.mon.location)?s.mon.location:'pc',eligible=s.readOnly!==true&&s.mon.eligible===true;
      if(rows.has(selected)&&info&&(info.location!==location||info.eligible!==eligible)){rows.set(selected,{...info,location,eligible});renderList();}
      renderCurrent();
    }
    const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
    // Fast scheduler only advances an already-authorized session. Inventory and
    // recommendation reads remain on the regular UI cadence.
    function tick(){if(['running','waiting'].includes(session.state().phase))void session.pulse();}
    function pulse(force=false){
      if(!force&&!visible()&&!busy()&&!run)return;
      const now=clock(),next=scopeRead?.()||'';if(next!==scope)resetScope(next);
      tick();const refreshed=refreshAfterRun();renderStatus();
      if(!visible()||busy())return;
      if(!scope){readIssue='等待游戏账号或背包就绪';renderList();return;}
      if(refreshed||force||now-lastScan>=500){lastScan=now;scan();}
      if(force||now-lastStatus>=1000){lastStatus=now;readSelected();}
    }
    get('refresh').onclick=()=>{if(busy())return;resetScope(scope);pulse(true);};
    get('search').oninput=()=>{if(category()==='search'){if(busy())return;resetScope(scope);pulse(true);}else{wantedPage=null;page=0;renderList();}};
    get('filter').onchange=get('shiny').onchange=()=>{if(busy())return;resetScope(scope);pulse(true);};
    get('prev').onclick=()=>{wantedPage=null;page--;renderList();};get('next').onclick=()=>{wantedPage=null;page++;renderList();};
    get('list').onclick=e=>{if(busy())return;const id=e.target?.closest?.('[data-nature-uid]')?.dataset?.natureUid;if(!rows.has(id))return;selected=id;retainedInfo=rows.get(id);finishedDetail=false;receipt=null;resultCaptured=false;get('status').textContent='';snapshot=null;targetTd=null;get('mode').value=category()==='topup'||category()==='search'&&rows.get(id).needsTopUp===true?'topup':'predict';get('flavor').value='';renderList();readSelected();};
    get('forecast').onclick=e=>{if(busy())return;const td=Number(e.target?.closest?.('[data-nature-td]')?.dataset?.natureTd);if(!int(td))return;targetTd=td;renderCurrent();};
    for(const id of ['mode','flavor','horizon','reserve-rainbow','reserve-flavor'])get(id).onchange=()=>{if(id==='mode'||id==='flavor')targetTd=null;if(id==='horizon'){snapshot=null;readSelected();}else renderCurrent();};
    async function startOffer(offer){
      if(!offer||offer!==latestOffer||!snapshot||busy()||session.state().blocked)return;
      run={scope:offer.cfg.scope,uid:offer.cfg.uid};starting=true;renderStatus();
      try{await session.start(offer.cfg,snapshot);}finally{
        starting=false;const refreshed=refreshAfterRun();
        if(refreshed&&scope&&visible()&&!busy()){lastScan=clock();scan();}
        renderStatus();renderCurrent();
      }
    }
    // If the visible plan changes during a pointer/keyboard activation, don't
    // treat the old button press as consent to a newly displayed risky plan.
    get('start').onpointerdown=e=>{if(e.button===0)pressedOfferKey=latestOffer?.key??'';};
    get('start').onpointercancel=()=>{pressedOfferKey=null;};
    get('start').onkeydown=e=>{if(['Enter',' '].includes(e.key)&&!e.repeat)pressedOfferKey=latestOffer?.key??'';};
    get('start').onclick=async e=>{
      const pressed=pressedOfferKey;pressedOfferKey=null;
      if(e?.isTrusted===false||get('start').disabled||!latestOffer||busy())return;
      if(pressed!=null&&pressed!==latestOffer.key){renderStatus('方案有变化，请核对新消耗后再开始。');return;}
      await startOffer(latestOffer);
    };
    get('stop').onclick=()=>{if(starting||['running','waiting'].includes(session.state().phase))session.stop();};
    get('ack').onchange=()=>renderStatus();
    get('clear').onclick=async()=>{await session.acknowledge(scope,get('ack').checked);get('ack').checked=false;renderStatus();};
    return {pulse,tick,status:renderStatus};
  }
  function mount($,options={}){
    const nav=root.PCG_NATIVE_NAVIGATION,storage=root.chrome?.storage?.local,scopeRead=()=>nav?.liveScope?.()||'';
    let ui;const session=root.PCG_NATURE_SESSION.create({planner:root.PCG_NATURE_PLANNER,storage,guard:options.guard,lock:options.lock,unlock:options.unlock,waitReason:options.waitReason,
      read:(uid,horizon)=>nav?.natureStatus({uid,scope:scopeRead(),horizon}),
      arm:cfg=>nav?.natureArm(cfg),act:(intent,grant)=>nav?.natureAct(intent,grant),disarm:grant=>nav?.natureDisarm(grant),
      status:s=>ui?.status(s.text)});
    ui=bind($,{session,scopeRead,visible:options.visible,inventoryRead:input=>nav?.natureInventory(input),statusRead:input=>nav?.natureStatus(input),previewRead:input=>nav?.natureForecast(input)});
    return ui;
  }
  root.PCG_NATURE_UI={markup,bind,mount,label,stats,colors,recommendationMarkup};if(typeof module==='object'&&module.exports)module.exports=root.PCG_NATURE_UI;
})(typeof window==='undefined'?globalThis:window);
