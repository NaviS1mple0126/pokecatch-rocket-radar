(function(root){
  'use strict';
  const patch=(node,html,keep)=>root.PCG_MON_VISUALS?.patchHTML?.(node,html,keep)??(node.innerHTML=html);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const names=['常见','少见','稀有'],moods=['冷清','平稳','活跃','火爆'],phases={sending:'发布中',returning:'待原生退回',due:'等待原生结算',accepted:'已匹配',pending:'匹配中'};
  const mon=id=>esc(id==null?'任意闪光':root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n||('#'+id));
  const species=(id,shiny)=>'<span class="pc-trade-mon">'+(Number.isSafeInteger(id)?root.PCG_MON_VISUALS?.thumb?.(id,shiny,true)||'':'')+'<span class="pc-trade-mon-name">'+mon(id)+'</span></span>';
  const pair=(give,want,shiny)=>species(give,shiny)+'<span class="pc-trade-arrow" aria-hidden="true">→</span>'+species(want,shiny);
  const time=at=>Number.isFinite(at)&&at>0?new Date(at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):'待核对';
  function markup(){
    return '<section class="pc-trade-wrap"><div class="pc-trade-head"><strong>今日交换</strong><button id="pc-trade-refresh" type="button">刷新</button></div>'+
      '<details class="pc-trade-offer-box" open><summary>我的挂单 <span id="pc-trade-offer-count"></span></summary><div id="pc-trade-offers"></div></details>'+
      '<div id="pc-trade-summary" class="pc-trade-summary" aria-live="polite"></div>'+
      (root.PCG_TRADE_AUTO_UI?.markup?.()||'')+
      '<details id="pc-trade-manual" class="pc-trade-manual"><summary>其他补图鉴方案</summary><div class="pc-trade-head pc-trade-plan-title"><strong>手动参考</strong><span id="pc-trade-count"></span></div>'+
      '<div class="pc-trade-filters"><select id="pc-trade-tier" aria-label="交换稀有度"><option value="all">全部稀有度</option><option value="0">常见</option><option value="1">少见</option><option value="2">稀有</option></select><input id="pc-trade-query" type="search" placeholder="搜索精灵名称" aria-label="搜索精灵"></div>'+
      '<div class="pc-trade-checks"><label><input id="pc-trade-all" type="checkbox">全部补图鉴</label><label><input id="pc-trade-unique" type="checkbox">可换唯一闪（谨慎）</label></div>'+
      '<div id="pc-trade-rows" class="pc-trade-rows"></div><div class="pc-trade-pagination"><button id="pc-trade-prev" type="button">上一页</button><span id="pc-trade-page"></span><button id="pc-trade-next" type="button">下一页</button></div>'+
      '</details><details class="pc-trade-help"><summary>交换说明</summary><p class="pc-trade-muted">原生市场需求比较值并非实际成交概率。保护仍可进化补图鉴的库存、收藏、队伍及已培养个体；以下手动参考列表不自动挂单或撤回。</p></details></section>';
  }
  function marketForecast(market,now){
    if(!market)return '';
    const label=at=>{const day=stamp=>Math.floor((stamp+8*3600000)/86400000),hh=new Date(at+8*3600000).toISOString().slice(11,16);return (day(at)>day(now)?'次日 ':'')+hh;};
    const valid=row=>row&&Number.isFinite(row.start)&&Number.isInteger(row.level)&&row.level>=0&&row.level<4&&Number.isFinite(row.speed)&&row.speed>0;
    if(!Number.isFinite(now)||!valid(market)||market.end!==market.start+3600000||Math.abs(market.end)>8.63e15)return '';
    const heading='<div class="pc-trade-forecast-head"><strong>未来6小时 · 北京时间</strong><span>当前 '+esc(label(market.start))+'–'+esc(label(market.end))+'</span></div>';
    if(!Array.isArray(market.future)||market.future.length!==6)return heading+'<div class="pc-trade-muted">游戏时间待核实，暂不预报。</div>';
    return heading+'<div class="pc-trade-forecast">'+market.future.map((row,i)=>valid(row)&&row.start===market.end+i*3600000?'<div data-level="'+row.level+'"><span>'+esc(label(row.start))+'</span><b>'+esc(moods[row.level])+(row.golden?' · 黄金':'')+'</b><small>×'+esc(row.speed)+'</small></div>':'<div><span>'+esc(label(market.end+i*3600000))+'</span><b>待核实</b></div>').join('')+'</div>';
  }
  function summary(s){
    if(!s)return '<span class="pc-trade-muted">等待原生交换数据…</span>';
    if(s.mode==='online')return '<span class="pc-trade-muted">当前原生市场模式不是 NPC 模拟交换；不读取其他玩家的私有信息。</span>';
    if(s.mode!=='world')return '<span class="pc-trade-muted">原生市场数据待核实。</span>';
    const market=s.market,quotas=Array.isArray(s.quotas)?s.quotas:[],known=quotas.length===3&&quotas.every(q=>Number.isSafeInteger(q.used)&&Number.isSafeInteger(q.cap)&&q.cap>0),used=known?quotas.reduce((a,q)=>a+q.used,0):null,cap=known?quotas.reduce((a,q)=>a+q.cap,0):null;
    return '<div class="pc-trade-progress"><span>今日成交</span><strong>'+esc(used??'—')+' / '+esc(cap??'—')+'</strong></div>'+
      (known?'<div class="pc-trade-progress-track" role="progressbar" aria-label="今日交换进度" aria-valuenow="'+used+'" aria-valuemax="'+cap+'"><i style="width:'+Math.min(100,Math.max(0,used/cap*100))+'%"></i></div>':'')+'<div class="pc-trade-mode" data-market-level="'+(Number.isInteger(market?.level)&&market.level>=0&&market.level<4?market.level:'unknown')+'">NPC 模拟市场 <b>'+esc(market?moods[market.level]:'待核实')+'</b><span>匹配速度 '+(market?'×'+esc(market.speed):'—')+'</span></div>'+'<details class="pc-trade-market"><summary>未来6小时市场</summary>'+marketForecast(market,s.now)+'</details>'+
      '<div class="pc-trade-quotas">'+names.map((name,i)=>{const q=quotas.find(x=>x.tier===i),postable=Number.isSafeInteger(q?.available)&&Number.isSafeInteger(s.slots)?Math.min(q.available,s.slots):null;return '<div data-tier="'+i+'" data-quota="'+(postable===0?'empty':postable>0?'open':'unknown')+'"><span>'+name+'</span><b>'+esc(postable??'—')+'</b><small>当前可新挂</small><small>剩余额度 '+esc(q?.available??'—')+' · 已成交 '+esc(q?.used??'—')+'/'+esc(q?.cap??'—')+'</small><small>预留 '+esc(q?.reserved??'—')+'</small></div>';}).join('')+'</div>'+
      '<div class="pc-trade-meta"><span>异色挂单空位 '+esc(s.slots??'—')+'</span><span>可换 '+esc(s.giveCount??'—')+' 只</span><span>重置 '+esc(time(s.resetAt))+' 北京时间</span></div>'+
      (quotas.some(q=>q.available==null)?'<small class="pc-trade-note">额度待核实，先打开原生交换页等待更新。</small>':'');
  }
  function offers(s){
    const rows=Array.isArray(s?.offers)?s.offers:[];
    const forecast=o=>o.phase==='pending'||o.phase==='due'?o.forecast?.outcome==='match'?(Number.isFinite(s.marketNow)&&s.marketNow>=o.forecast.at?'预计匹配时刻已到，待游戏结算':'预计匹配'):o.forecast?.outcome==='return'?'预计到期退回':null:null;
    return rows.length?rows.map(o=>'<div class="pc-trade-offer" data-pcg-key="offer:'+esc(o.id??(o.give+':'+o.want))+'"><strong class="pc-trade-pair-names">'+pair(o.give,o.want,o.shiny===true)+'</strong><span>'+esc(forecast(o)||(o.mystery&&o.phase==='pending'?'神秘挂单，等待游戏判定':phases[o.phase])||'待核实')+'</span><small>'+(o.shiny?'异色 · ':'')+(forecast(o)?esc(time(o.forecast.at))+' · 实际换入以游戏结算为准':'到期 '+esc(time(o.expires))+(o.ready?' · 已记录匹配时间 '+esc(time(o.ready)):''))+'</small></div>').join(''):'<div class="pc-trade-muted">'+(s?.mode==='world'&&s?.slots!=null?'暂无挂单':'挂单待核实')+'</div>';
  }
  function card(row){
    const demands=['暂无','较低','中等','较高'];
    return '<article class="pc-trade-card" data-pcg-key="plan:'+esc(row.uid??row.give)+':'+esc(row.want)+'"><div class="pc-trade-pair"><strong class="pc-trade-pair-names">'+pair(row.give,row.want,true)+'</strong><span class="pc-trade-demand">需求 '+esc(demands[row.demand]??'待核实')+(row.matchSure?' · 保底匹配':'')+'</span></div>'+
      (row.receive!==row.want?'<small class="pc-trade-muted">游戏预演接收：'+mon(row.receive)+'</small>':'')+
      (Number.isInteger(row.alternativeCount)&&row.alternativeCount>0?'<small class="pc-trade-muted">同一换出精灵还有 '+esc(row.alternativeCount)+' 个备选目标，可搜索查看。</small>':'')+
      '<div class="pc-trade-tags"><span>'+names[row.tier]+'</span><span>'+(row.evolutionOnly?'进化可补 ':'可补图鉴 ')+esc(row.gain)+'</span><span>属性进度 '+esc(row.bonusGain??'待核实')+'</span><span>'+esc(row.unique?'唯一闪':row.valueLabel||'有保留副本')+'</span></div>'+
      '<div class="pc-trade-meta"><span>发布费 '+esc(row.fee.toLocaleString('zh-CN'))+' ₽</span><span>'+esc(row.canPost?'可挂单':'余额待核对或不足')+'</span></div></article>';
  }
  function bind($,readNative,readStock,options={}){
    const get=id=>$('pc-trade-'+id); // 与 HUD 现有 $ 按 id 的约定一致
    const keys=['summary','offers','offer-count','count','rows','tier','query','all','unique','prev','page','next','refresh'];
    if(!keys.every(key=>get(key)))return {pulse(){}};
    let cached=null,projected=null,at=0,page=0,orderKey=null; const auto=root.PCG_TRADE_AUTO_UI?.mount?.($,{...options,readPlan:()=>cached,refresh:()=>{at=0;pulse(true);}});
    function render(){
      const nextSummary=summary(cached),nextOffers=offers(cached);
      if(get('summary').innerHTML!==nextSummary)get('summary').innerHTML=nextSummary;
      patch(get('offers'),nextOffers);get('offer-count').textContent=cached?.mode==='world'?String(cached?.offers?.length??'—'):'';
      if(auto&&get('manual')?.hidden===true)return;
      const rows=root.PCG_TRADE_PLAN.filter(projected,{tier:get('tier').value,unique:get('unique').checked,allDex:get('all').checked,query:get('query').value});
      const pages=Math.max(1,Math.ceil(rows.length/12));page=Math.max(0,Math.min(page,pages-1));
      const selected=get('tier').value,quotas=cached?.quotas?.filter(q=>selected==='all'||String(q.tier)===selected)||[];
      const exhausted=quotas.length>0&&quotas.every(q=>Number.isSafeInteger(q.used)&&Number.isSafeInteger(q.cap)&&q.used>=q.cap);
      const reserved=!exhausted&&quotas.length>0&&quotas.every(q=>q.available===0);
      const noSlots=cached?.slots===0;
      const empty=projected?.ready?(exhausted?'今日该稀有度交换额度已用尽，重置后恢复推荐。':reserved?'剩余额度已被挂单占用，结算释放后恢复推荐。':noSlots?'当前挂单已满，结算后恢复推荐。':'暂无符合条件的方案；可调整补图鉴范围或谨慎查看唯一闪。'):'等待原生交换资格及真实库存核实。';
      get('count').textContent=rows.length+' 个方案';patch(get('rows'),rows.slice(page*12,page*12+12).map(card).join('')||
        '<div class="pc-trade-empty">'+empty+'</div>');
      if(cached?.limited)get('count').textContent+='（部分换出候选）';
      get('page').textContent=(page+1)+' / '+pages;get('prev').disabled=page===0;get('next').disabled=page===pages-1;
    }
    function pulse(force=false){
      let source=null;
      try{source=readStock?.()||null;}catch{}
      const scope=root.PCG_TRADE_PLAN.account(source?.live||source);
      if(typeof readStock==='function'&&!scope){if(cached||projected){cached=null;projected=null;at=0;page=0;}render();return;}
      if(cached&&scope&&scope!==cached.scope){cached=null;projected=null;at=0;page=0;render();}
      // Only invalidate the heavy plan cache on an actual native-order change or when a
      // previously future checkpoint crosses. Never turn the saved snapshot into a receipt.
      const live=[source?.live,source?.stock,source].find(x=>x&&(Array.isArray(x.worldOuts)||Object.hasOwn(x,'tradeOut')));
      const sig=live&&(Array.isArray(live.worldOuts)||Object.hasOwn(live,'tradeOut'))?JSON.stringify([live.tradeOut,...(Array.isArray(live.worldOuts)?live.worldOuts.slice(0,20):[])].filter(Boolean).slice(0,20).map(o=>[o.id,o.mon?.uid,o.want,o.no,o.ready,o.sending,o.expires])):null;
      const elapsed=Date.now()-(cached?.wallObservedAt??at),crossed=Number.isFinite(cached?.marketNow)&&elapsed>=0&&cached?.offers?.some(o=>[o.forecast?.at,o.ready,o.expires].some(t=>t>cached.marketNow&&t<=cached.marketNow+elapsed));
      const sameOrders=sig===orderKey,full=!auto||auto.needsFullPlan?.()!==false||get('manual')?.open===true;
      if(!force&&sig===orderKey&&!crossed&&Date.now()>=at&&Date.now()-at<15000&&(!full||cached?.summaryOnly!==true))return;orderKey=sig;
      at=Date.now();
      try{
        const recent=auto?.latestPlan?.();
        cached=(!full&&!force&&recent?.plan?.scope===scope&&Date.now()>=recent.at&&Date.now()-recent.at<1500&&recent.plan.complete&&sameOrders&&!crossed)?recent.plan:readNative?.(full?{automatic:true}:{summaryOnly:true})||null;
        projected=!auto||get('manual')?.hidden!==true?root.PCG_TRADE_PLAN.project(cached,source):null;
      }catch{cached=null;projected=null;}
      if(cached&&scope&&cached.scope!==scope){cached=null;projected=null;}
      render();auto?.render?.(force);
    }
    for(const key of ['tier','query','all','unique'])get(key)[key==='query'?'oninput':'onchange']=()=>{page=0;render();};
    get('prev').onclick=()=>{page--;render();};get('next').onclick=()=>{page++;render();};
    get('refresh').onclick=()=>{page=0;pulse(true);};
    return {pulse,tick:()=>auto?.tick?.(),todaySummary:account=>auto?.todaySummary?.(account)||null};
  }
  root.PCG_TRADE_PLAN_UI={markup,bind,summary,offers,card,marketForecast};
})(typeof window==='undefined'?globalThis:window);
