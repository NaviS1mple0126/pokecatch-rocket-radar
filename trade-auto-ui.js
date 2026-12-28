// 只展示推荐，并在玩家明确应用本批方案后才调用原生会话。
(function(root){
  'use strict';
  const patch=(node,html,keep)=>root.PCG_MON_VISUALS?.patchHTML?.(node,html,keep)??(node.innerHTML=html);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString('zh-CN')+' ₽':'—';
  const name=id=>esc(root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n||('#'+id));
  const mon=id=>'<span class="pc-trade-mon">'+(root.PCG_MON_VISUALS?.thumb?.(id,true,true)||'')+'<b class="pc-trade-mon-name">'+name(id)+'</b></span>';
  const stepLabel=k=>k==='instant'?'即时交换':'挂单';
  const stages={ready:'待执行',queued:'待执行',pending:'核实中',sent:'核实中',open:'等待成交',success:'已成交',failed:'失败',refunded:'已退费',returned:'已退费',stopped:'已停止',unknown:'结果待确认',cancelled:'已撤单'};
  function markup(){
    return `<section class="pc-trade-auto">
      <p id="pc-trade-notice" class="pc-trade-auto-state" role="status" hidden></p>
      <button type="button" id="pc-trade-pause" hidden disabled>停止剩余方案</button>
      <div class="pc-trade-head"><strong>推荐方案</strong><button id="pc-trade-open-native" type="button">扫描 NPC 订单</button></div>
      <div id="pc-trade-daily" class="pc-trade-costs" hidden></div>
      <div id="pc-trade-auto-summary" class="pc-trade-auto-summary" aria-live="polite"></div>
      <div id="pc-trade-auto-plan"></div>
      <details class="pc-trade-settings"><summary>费用限制</summary>
        <label>本批费用上限 (₽)<input id="pc-trade-budget" type="number" min="0" step="1" placeholder="不限"></label>
        <p>只提交本批明确选择的交换，每笔一次，不自动撤单或重挂。</p>
      </details>
      <button type="button" id="pc-trade-start" disabled>一键应用推荐</button>
      <details class="pc-trade-history-jobs" id="pc-trade-history" hidden>
        <summary>订单记录 <span id="pc-trade-history-count"></span></summary>
        <div id="pc-trade-job" class="pc-trade-job"></div>
      </details>
    </section>`;
  }
  function cards(steps){
    return steps.map((s,i)=>'<article class="pc-trade-card pc-trade-step" data-kind="'+esc(s.kind)+'" data-pcg-key="step:'+esc(s.uid??s.give)+':'+esc(s.want)+':'+esc(s.kind)+'"><div class="pc-trade-step-head"><b>'+stepLabel(s.kind)+'</b><span>'+money(s.fee)+'</span></div><div class="pc-trade-pair-names">'+mon(s.give)+'<span class="pc-trade-arrow">→</span>'+mon(s.want)+'</div><div class="pc-trade-step-meta">补图鉴 '+esc(s.gain)+' 项 · 属性加成 +'+esc(s.bonusGain)+(s.valueLabel?' · '+esc(s.valueLabel):'')+(s.kind==='post'?(s.matchSure?' · 保底匹配':s.demand?' · 需求 '+esc(['','低','中','高'][s.demand]||'未知'):'')+(s.opportunity&&!s.matchSure?' · 机会估算 '+Math.round(s.opportunity.chanceLow*100)+'–'+Math.round(s.opportunity.chanceHigh*100)+'%（非原生实测）':''):'')+(s.receive!==s.want?' · 实际接收 '+name(s.receive):'')+'</div></article>').join('');
  }
  function jobMarkup(state){
    if(!state||!state.scope)return '';
    const c=state.counts||{},f=state.fees||{},rows=Array.isArray(state.jobs)?state.jobs:[];
    return '<div class="pc-trade-head"><strong>本批明细</strong><span>已成交 '+esc(c.success??0)+' / '+esc(c.total??rows.length)+'</span></div>'+
      '<div class="pc-trade-costs"><span>成交费用<b>'+money(f.success)+'</b></span><span>额外损失<b class="pc-trade-loss-value">'+money(f.loss)+'</b></span><span>挂单占用<b>'+money(f.locked)+'</b></span><span>已退费<b>'+money(f.refunded)+'</b></span></div>'+
      '<p class="pc-trade-auto-state">'+esc(state.text||'等待原生结果')+'</p>'+
      rows.map(r=>{const j=r.step||r.job||r;return '<div class="pc-trade-history-row" title="'+esc(r.skipReason||'')+'"><span>'+name(j.give)+' → '+name(j.want)+'</span><b>'+esc(r.skipReason?'已跳过':r.tries?.at(-1)?.result?.outcome==='withdrawn'?(r.state==='queued'?'已撤单':'已撤单'):r.state==='queued'&&r.tries?.at(-1)?.result?.refunded>0?'已退费':r.state==='failed'&&r.tries?.at(-1)?.result?.refunded>0?'已退费 · 已结束':stages[r.phase||r.state||r.status]||'待核实')+'</b></div>';}).join('');
  }
  function bind($,{session,readPlan,readStatus,readFresh,scopeRead,open,visible=()=>true,clock=Date.now,refresh=()=>{},guard=()=>true}={}){
    const get=id=>$('pc-trade-'+id);
    if(!session||!['auto-summary','auto-plan','open-native','budget','start','pause','job'].every(k=>get(k)))return {render(){},tick(){}};
    let scope='',restoring=false,starting=false,loading=false,at=-Infinity,latest=null,statusAt=-Infinity,boardAt=-Infinity,
      scanScope='',scanUntil=0,scanOpened=false,scanNote='',feedback='',feedbackUntil=0,restoreRetryAt=0,restoreOwner='',shown=null,pressed=null,cache=null;
    const account=()=>{try{return (typeof scopeRead==='function'?scopeRead()||'':readPlan?.()?.scope||'');}catch{return ''; }};
    const interfaceIssue=()=>{const p=readPlan?.();return p?.scope===scope&&p.reason?.startsWith('交换接口未核实')?p.reason:
      latest?.scope===scope&&latest.interfaceIssue?.length?'交换接口未核实，暂停新方案':'';};
    const scanNeeded=n=>n?.boardReady!==true&&!['partial','error'].includes(n?.boardState);
    const stillBusy=st=>!!(st?.pending||st?.working||st?.foreignActive||st?.active&&!st?.appendAvailable);
    const budget=()=>{const v=String(get('budget').value||'');return v===''?Number.MAX_SAFE_INTEGER:/^\d+$/.test(v)&&Number.isSafeInteger(Number(v))?Number(v):null;};
    function proposal(p,n,st){
      if(interfaceIssue())return {reason:interfaceIssue()};
      if(!n||n.scope!==scope||p?.scope!==scope||n.day!==p?.day||!p?.complete)return {reason:'等待游戏库存与交换数据核实'};
      if(n.executionReady===false)return {reason:'新交换规则待核实，暂不执行'};
      if(st?.blocked||st?.pending)return {reason:st.blocked||'上笔结果待核实，不重复执行'};
      const cap=budget();if(cap===null)return {reason:'请核对本批费用上限'};
      const old=st?.scope===scope?(st.jobs||[]).filter(j=>j.state==='open'):[];
      const unused=(o,want)=>!old.some(j=>j.uid===o.uid||j.want===want||j.offerId&&j.offerId===o.offerId);
      const snap={...p,offers:n.offers||p.offers,quotas:n.quotas||p.quotas,slots:n.slots??p.slots,wallets:{...p.wallets,...n.wallets},
        immediate:n.boardReady===true?(n.board||[]).filter(o=>unused(o,o.want)):[],
        targets:(p.targets||[]).filter(t=>!old.some(j=>j.want===t.want)).map(t=>({...t,options:t.options.filter(o=>unused(o,t.want))}))};
      const batch=root.PCG_TRADE_PLAN.batch(snap,{budget:cap,allDex:false,recommendation:true});
      if(!batch?.ready||!batch.steps?.length)return {reason:scanNeeded(n)?'暂无安全挂单推荐，可扫描原生市场查看即时单':batch?.reason||'暂无安全推荐'};
      const plan={scope,day:n.day,resetAt:n.resetAt,maxCost:batch.cost,maxLoss:0,maxAttempts:1,allowCancel:false,jobs:batch.steps};
      const key=JSON.stringify([scope,plan.day,plan.resetAt,plan.maxCost,plan.jobs.map(j=>[j.kind,j.uid,j.give,j.want,j.receive,j.tier,j.fee,j.walletKey,j.offerId||null,j.stockMode||'duplicate'])]);
      return {ready:true,batch,plan,key};
    }
    async function restore(next){
      if(!next||next===scope||restoring||starting||next===restoreOwner&&clock()<restoreRetryAt)return;
      restoreOwner=next;restoring=true;shown=null;cache=null;pressed=null;
      try{if(await session.restore(next)!==null&&account()===next){scope=next;restoreRetryAt=0;}else restoreRetryAt=clock()+1500;}
      catch{feedback='交换记录暂不可核实';feedbackUntil=clock()+5000;restoreRetryAt=clock()+1500;}
      finally{restoring=false;if(visible())render();}
    }
    function render(){
      const st=session.state(),n=latest,p=readPlan?.(),liveAccount=account(),here=scope&&liveAccount===scope,same=here&&st?.scope===scope,available=here&&!restoring&&!starting&&!stillBusy(same?st:null)&&!st?.blocked;
      const stamp=available?JSON.stringify([n?.scope,n?.day,n?.board,n?.boardReady,n?.quotas,n?.wallets,n?.offers,n?.slots,n?.executionReady,n?.interfaceIssue,st?.jobs,get('budget').value]):'';
      if(!cache||cache.source!==p||cache.stamp!==stamp){cache={source:p,stamp,value:available?proposal(p,n,st):null};}
      shown=available?cache.value:null;
      const batch=shown?.batch,wait=same&&(st.blocked||st.pending&&'上笔交换结果等待核实'||st.foreignActive&&'另一页面或上次会话仍有方案，可停止剩余项目'||stillBusy(st)&&(st.text||'本批交换执行中'));
      let message=interfaceIssue()||wait||(clock()<feedbackUntil?feedback:'')||scanNote||(!here||restoring?'正在读取当前账号记录':shown?.reason||'');
      get('notice').hidden=!message;get('notice').textContent=message||'';
      get('auto-summary').innerHTML=batch?'<strong>'+batch.steps.length+' 笔推荐 · '+money(batch.cost)+'</strong><span>仅初始阶段 · 属性补全优先 · 每笔一次</span>':
        '<span>'+esc(available?(shown?.reason||'等待推荐'):(starting?'正在核实本批方案':wait||'等待当前交换结束'))+'</span>';
      patch(get('auto-plan'),batch?cards(batch.steps):'');
      const apply=get('start');apply.textContent=batch?'一键应用 '+batch.steps.length+' 笔 · '+money(batch.cost):'一键应用推荐';apply.disabled=!available||!shown?.ready||n?.ready!==true||!guard(false);
      const stop=get('pause');stop.hidden=stop.disabled=!(same&&(st.active||st.foreignActive||st.working)&&!starting);
      get('budget').disabled=!!starting||!!restoring;
      get('open-native').disabled=starting||restoring||!liveAccount||!!interfaceIssue()||!!(same&&stillBusy(st));get('open-native').hidden=!!interfaceIssue();
      const daily=same&&n?.day&&session.daily?.(n.day);
      const totals=daily?'<span>今日成交费用<b>'+money(daily.success)+'</b></span><span>今日额外损失<b>'+money(daily.loss)+'</b></span>':'';
      if(get('daily').innerHTML!==totals)get('daily').innerHTML=totals;get('daily').hidden=!totals;
      const jobs=same?jobMarkup(st):'';get('history').hidden=!jobs;get('history-count').textContent=jobs?String(st.jobs?.length??0):'';
      if(get('job').innerHTML!==jobs)get('job').innerHTML=jobs;
    }
    function poll(board=true,force=false){
      const t=clock(),next=account();
      if(force||!latest||latest.scope!==next||t-statusAt>=1000||board&&t-boardAt>=10000){
        try{latest=readStatus?.({settlementOnly:!board})||null;}catch{latest=null;}
        statusAt=t;if(board)boardAt=t;
      }
      if(next&&next!==scope)void restore(next);
      if(scanScope){
        if(next!==scanScope||!visible()||interfaceIssue()){scanScope='';scanNote='';}
        else if(latest?.scope===scanScope&&!scanNeeded(latest)){scanScope='';scanNote='';refresh();}
        else if(t>=scanUntil){scanScope='';scanNote='扫描超时，请打开原生交换页重试';}
        else{
          if(!scanOpened){let r;try{r=open?.(scanScope);}catch{}if(r?.called&&r.phase==='opened')scanOpened=true;}
          scanNote='扫描中 · '+Math.max(1,Math.ceil((scanUntil-t)/1000))+' 秒';
        }
      }
    }
    function tick(){
      if(loading||clock()-at<1000)return;at=clock();
      const next=account(),st=session.watchState?.()||session.state(),follow=!!st?.pending||(st?.counts?.open??0)>0||st?.active;
      if(next&&next!==scope){void restore(next);return;}
      if(!visible()&&!follow)return;
      loading=true;
      if(visible())poll(!stillBusy(st)||!!scanScope,false);
      // 仅执行已明确应用的批次，或查询既有结算；完全没有背景推荐下单路径。
      Promise.resolve(follow?session.pulse():null).catch(()=>{}).finally(()=>{loading=false;if(visible())render();});
    }
    get('budget').oninput=render;
    const start=get('start');
    start.onpointerdown=e=>{if(e.button===0)pressed=shown?.key;};start.onpointercancel=()=>{pressed=null;};
    start.onkeydown=e=>{if(['Enter',' '].includes(e.key)&&!e.repeat)pressed=shown?.key;};
    start.onclick=async e=>{
      if(e?.isTrusted!==true||start.disabled||starting||!shown?.key)return;
      const selected=pressed??shown.key;pressed=null;
      if(selected!==shown.key){feedback='推荐已更新，请重新查看';feedbackUntil=clock()+5000;render();return;}
      starting=true;
      try{
        const freshN=readStatus?.({settlementOnly:false}),fresh=proposal(readFresh?.()||readPlan?.(),freshN,session.state());
        if(!fresh.ready||fresh.key!==selected||freshN?.ready!==true){feedback='方案或库存已变化，请重新确认';feedbackUntil=clock()+5000;refresh();return;}
        if(!await session.start(fresh.plan)){feedback=session.state()?.text||'本批未开始，请核对后重试';feedbackUntil=clock()+5000;}
        else get('history').open=true;
      }catch{feedback='未确认本批提交，请核对后重试';feedbackUntil=clock()+5000;}
      finally{starting=false;cache=null;render();}
    };
    get('pause').onclick=async e=>{if(e?.isTrusted===true&&!get('pause').disabled){await session.pause();cache=null;render();}};
    get('open-native').onclick=e=>{if(e?.isTrusted!==true||get('open-native').disabled)return;scanScope=account();scanUntil=clock()+10000;scanOpened=false;scanNote='';poll(true,true);render();};
    return {render(force=true){poll(!stillBusy(session.state())||!!scanScope,force);render();},renderState(){if(!loading)render();},tick,
      todaySummary(id){if(!id||id!==scope)return null;const st=session.state();return {scope:id,enabled:false,recommendationOnly:true,
        active:st.scope===id&&st.active===true,pending:st.scope===id&&!!st.pending,needsReview:st.scope===id&&!!st.blocked,reason:st.blocked||''};},
      needsFullPlan(){return !stillBusy(session.state());}};
  }
  function checkBenefit(job,native,readPlan,orderId=null,required=false){
    if(!job?.recurring&&!required)return {ok:true};
    if(!native?.ready||!Array.isArray(native.offers))return {wait:true,reason:'等待游戏数据'};
    const p=readPlan?.({benefitOnly:true});
    if(!p?.benefitOnly||p.scope!==native.scope||p.day!==native.day||!p.stock||!Array.isArray(p.stock.mons)||!p.stock.dex)return {wait:true,reason:'属性收益待核实'};
    try{
      const mons=[...p.stock.mons],seen=new Set(mons.map(m=>m.uid));if(seen.size!==mons.length)return {wait:true,reason:'库存身份待核实'};
      let serial=0,matched=!orderId;
      for(const o of native.offers||[]){
        if(orderId&&(o.id===orderId||o.orderId===orderId)&&o.uid===job.uid&&o.want===job.want&&o.give===job.give){matched=true;continue;}
        if(o.shiny===false||o.no===true||o.phase==='returning')continue;
        if(o.shiny!==true||!Number.isSafeInteger(o.receive)||o.receive<=0)return {wait:true,reason:'其他在途异色接收目标待核实'};
        let uid;do{uid='pcg-preview-benefit:'+serial++;}while(seen.has(uid));seen.add(uid);mons.push({uid,id:o.receive,shiny:true});
      }
      if(!matched)return {wait:true,reason:'原挂单身份待核实'};
      const gain=root.PCG_SHINY_INVENTORY?.create({...p.stock,mons}).bonusGain(job.receive);
      return Number.isSafeInteger(gain)?gain>0?{ok:true,gain}:{reason:'目标已无属性加成收益，等待自然结算或跳过本笔'}:{wait:true,reason:'属性收益待核实'};
    }catch{return {wait:true,reason:'属性收益待核实'};}
  }
  function alternativePlan(p,native,job,context,review=false){
    const keys=new Set(context?.keys||[]),other=context?.jobs||[],unused=(o,want)=>!other.some(j=>j.uid===o.uid||j.want===want)&&(!keys.has('p:'+want)||want===job.want);
    const targets=p.targets?.filter(t=>!keys.has('p:'+t.want)||t.want===job.want).map(t=>({...t,options:t.options.filter(o=>unused(o,t.want)&&o.uid!==job.uid)}))||[];
    const snap={...p,targets,immediate:[],offers:(native.offers||[]).filter(o=>!review||o.id!==p.review?.orderId),quotas:review?p.quotas:native.quotas,slots:review?p.slots:native.slots,wallets:{...p.wallets,...native.wallets}};
    const limit=context?.remaining??job.fee;
    const batch=root.PCG_TRADE_PLAN.batch(snap,{budget:Math.min(Number.MAX_SAFE_INTEGER,Math.max(job.fee,limit)),allDex:false,automatic:true,maxSteps:1});return batch;
  }
  function reviewWithdraw(job,native,orderId,readPlan,context){
    if(!job?.recurring)return {ok:true};
    const benefit=checkBenefit(job,native,readPlan,orderId);if(!benefit.ok)return {...benefit,wait:false};
    const order=native.offers?.find(o=>o.id===orderId&&o.uid===job.uid);
    if(!order||order.demand!==2)return {reason:order?.demand===1?'低需求挂单等待免费退回，不再付费重试':'原挂单需求或预期结果待核实，等待免费结算'};
    const p=readPlan?.({automatic:true,reviewOrder:{orderId,uid:job.uid,want:job.want}});
    if(!p?.complete||p.scope!==native.scope||p.day!==native.day||p.review?.orderId!==orderId)return {reason:'安全替代方案待核实，等待免费结算'};
    const old={...p.review,bonusGain:benefit.gain};old.opportunity=root.PCG_TRADE_PLAN.listingOpportunity(old,p.market,p.marketNow??p.now);
    if(p.review.demand<2||!old.opportunity||old.opportunity.chanceLow<.35||old.opportunity.occupied>150)return {reason:'重挂的匹配机会不足，等待免费退回'};
    const next=alternativePlan(p,native,job,context,true);
    if(!next?.ready)return {reason:'安全替代方案待核实，等待免费结算'};
    if(next.steps.some(row=>root.PCG_TRADE_PLAN.compareOpportunity(old,row)>0))return {reason:'已有更优安全交换方案，原单等待免费退回'};
    return {ok:true};
  }
  function validateJob(job,native,readPlan,context,recommendation=false){
    if(!job||!native?.ready)return {wait:true,reason:'等待游戏数据'};
    const p=readPlan?.(job);if(!p?.complete||p.scope!==native.scope||p.day!==native.day)return {wait:true,reason:'正在更新库存'};
    const exact=o=>o?.uid===job.uid&&o.give===job.give&&o.receive===job.receive&&o.tier===job.tier&&o.fee===job.fee&&o.walletKey===job.walletKey;
    const instant=job.kind==='accept'||job.kind==='instant';
    const targets=instant?[]:p.targets.filter(t=>t.want===job.want).map(t=>({...t,options:t.options.filter(exact)})).filter(t=>t.options.length);
    const immediate=instant?(native.board||[]).filter(o=>exact(o)&&o.offerId===job.offerId&&o.want===job.want):[];
    const snap={...p,targets,immediate,offers:native.offers||p.offers,quotas:native.quotas||p.quotas,slots:native.slots??p.slots,wallets:{...p.wallets,...native.wallets}};
    const checked=root.PCG_TRADE_PLAN?.batch?.(snap,{budget:job.fee,maxSteps:1,allDex:!job.recurring&&!recommendation,automatic:!!job.recurring,recommendation});
    const ok=checked?.ready===true&&checked.steps?.length===1&&exact(checked.steps[0])&&checked.steps[0].want===job.want&&(checked.steps[0].stockMode||'duplicate')===(job.stockMode||'duplicate');
    if(!ok)return job.recurring?{reason:'目标属性收益、库存或原生报价已变化，跳过本笔'}:false;
    if(job.recurring&&job.kind==='post'&&job.tries?.length){
      const fresh=readPlan?.({automatic:true});
      if(!fresh?.complete||fresh.scope!==native.scope||fresh.day!==native.day)return {wait:true,reason:'重挂前等待安全替代方案核实'};
      const alternative=alternativePlan(fresh,native,job,context),original=checked.steps[0];
      if(!alternative?.ready)return {wait:true,reason:'安全替代方案待核实'};
      const better=alternative.steps.find(row=>root.PCG_TRADE_PLAN.compareOpportunity(original,row)>0);if(better)return {reason:'本单已退回，优先其他更合适的属性交换',...(better.want===job.want?{replacement:better}:{})};
    }
    return true;
  }
  function mount($,options={}){
    const nav=root.PCG_NATIVE_NAVIGATION,sessionFactory=root.PCG_TRADE_SESSION,client=root.PCG_OPERATION_CLIENT?.create();
    if(!sessionFactory||!nav||!client||!root.chrome?.storage?.local)return null;
    const actor=root.crypto?.randomUUID?.()||'page-'+Date.now()+'-'+Math.random().toString(36).slice(2);
    let ui;
    const fail=()=>({called:false,ok:false,reason:'后台操作凭证已失效'});
    const session=sessionFactory.create({manualOnly:true,actor,coordinate:client,
      readNative:request=>nav.tradeStatus(request),arm:r=>client.alive(r.scope)?nav.tradeArm(r):fail(),
      act:r=>client.alive(r.scope)?nav.tradeAct(r):fail(),disarm:r=>nav.tradeDisarm(r),
      lock:options.lock,unlock:options.unlock,guard:options.guard,
      validate:(job,native,context)=>validateJob(job,native,j=>nav.tradePlan(j?.uid&&j.kind==='post'?{...j,automatic:true}:{automatic:true}),context,true),
      validateBenefit:(job,native,orderId)=>checkBenefit(job,native,req=>nav.tradePlan(req),orderId,true),
      load:scope=>client.load(scope),save:(scope,record)=>client.save(scope,record),
      refresh:()=>options.refresh?.(),status:()=>{if(options.visible?.())ui?.renderState?.();}});
    ui=bind($,{...options,session,readStatus:request=>nav.tradeStatus({scanView:true,...request}),readFresh:()=>nav.tradePlan({automatic:true}),scopeRead:()=>nav.liveScope?.(),
      open:scope=>{if(options.guard?.(false)===false)return {called:false};const lease=options.lock?.(scope);if(!lease)return {called:false};try{return nav.tradeAct({scope,kind:'open'});}finally{options.unlock?.(lease);}}});
    return ui;
  }
  root.PCG_TRADE_AUTO_UI={markup,cards,jobMarkup,validateJob,checkBenefit,reviewWithdraw,bind,mount};
})(typeof window==='undefined'?globalThis:window);
