// Today's NPC exchanges. A visible, exact batch is the only thing a click authorizes.
(function(root){
  'use strict';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString('zh-CN')+' ₽':'—';
  const name=id=>esc(root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n||('#'+id));
  const mon=id=>'<span class="pc-trade-mon">'+(root.PCG_MON_VISUALS?.thumb?.(id,true,true)||'')+'<b class="pc-trade-mon-name">'+name(id)+'</b></span>';
  const stepLabel=k=>k==='instant'?'即时交换':'挂单';
  const stages={ready:'待执行',queued:'待执行',pending:'核实中',sent:'核实中',open:'等待成交',success:'已成交',failed:'失败',refunded:'已退费',returned:'已退费',stopped:'已停止',unknown:'结果待确认',cancelled:'已撤单'};
  function markup(){
    return '<section class="pc-trade-auto"><div class="pc-trade-head"><strong>今日推荐</strong><button id="pc-trade-open-native" type="button">打开游戏市场</button></div>'+
      '<div id="pc-trade-auto-summary" class="pc-trade-auto-summary" role="status"></div>'+
      '<div class="pc-trade-commands"><button type="button" id="pc-trade-start" disabled>开始交换</button><button type="button" id="pc-trade-pause" disabled>暂停</button></div>'+
      '<div id="pc-trade-auto-plan"></div>'+
      '<details class="pc-trade-settings"><summary>高级设置</summary><div class="pc-trade-budget"><label>总费用上限<input id="pc-trade-budget" type="number" min="0" step="1" placeholder="按本批费用"></label><label>最多尝试<select id="pc-trade-attempts"><option value="1">1次</option><option value="2">2次</option><option value="3" selected>3次</option></select></label></div>'+
      '<label class="pc-trade-speed"><input id="pc-trade-speed" type="checkbox">主动撤单提速（有损失）</label><label class="pc-trade-loss">最大额外损失<input id="pc-trade-loss" type="number" min="0" step="1" value="0" disabled></label><p>默认自动重试退费订单，不主动撤单。</p></details>'+
      '<div id="pc-trade-job" class="pc-trade-job" hidden></div></section>';
  }
  function cards(steps){
    return steps.map((s,i)=>'<article class="pc-trade-card pc-trade-step" data-kind="'+esc(s.kind)+'"><div class="pc-trade-step-head"><b>'+stepLabel(s.kind)+'</b><span>'+money(s.fee)+'</span></div><div class="pc-trade-pair-names">'+mon(s.give)+'<span class="pc-trade-arrow">→</span>'+mon(s.want)+'</div><div class="pc-trade-step-meta">补图鉴 '+esc(s.gain)+' 项 · 加成 +'+esc(s.bonusGain)+(s.valueLabel?' · '+esc(s.valueLabel):'')+(s.receive!==s.want?' · 实际接收 '+name(s.receive):'')+'</div></article>').join('');
  }
  function jobMarkup(state){
    if(!state||!state.scope)return '';
    const c=state.counts||{},f=state.fees||{},rows=Array.isArray(state.jobs)?state.jobs:[];
    return '<div class="pc-trade-head"><strong>执行跟进</strong><span>已成交 '+esc(c.success??0)+' / '+esc(c.total??rows.length)+'</span></div>'+
      '<div class="pc-trade-costs"><span>成交费用<b>'+money(f.success)+'</b></span><span>额外损失<b class="pc-trade-loss-value">'+money(f.loss)+'</b></span><span>挂单占用<b>'+money(f.locked)+'</b></span><span>已退费<b>'+money(f.refunded)+'</b></span></div>'+
      '<p class="pc-trade-auto-state">'+esc(state.text||'等待原生结果')+'</p>'+
      (rows.length?'<details class="pc-trade-history-jobs"><summary>订单记录</summary>'+rows.map(r=>{const j=r.step||r.job||r;return '<div class="pc-trade-history-row" title="'+esc(r.skipReason||'')+'"><span>'+name(j.give)+' → '+name(j.want)+'</span><b>'+esc(r.skipReason?'已跳过':r.state==='queued'&&r.tries?.at(-1)?.result?.refunded>0?'已退费 · 待重试':r.state==='failed'&&r.tries?.at(-1)?.result?.refunded>0?'已退费 · 已结束':stages[r.phase||r.state||r.status]||'待核实')+'</b></div>';}).join('')+'</details>':'');
  }
  function bind($,{session,readPlan,readStatus,readFresh,scopeRead,open,visible=()=>true,clock=Date.now,refresh=()=>{}}={}){
    const get=id=>$('pc-trade-'+id);
    if(!session||!['auto-summary','auto-plan','open-native','budget','attempts','speed','loss','start','pause','job'].every(k=>get(k)))return {render(){},tick(){}};
    let current=null,currentKey='',latestStatus=null,scope='',loading=false,restoring=false,starting=false,at=0,pressed=null,lastPlan='',feedback='',feedbackUntil=0;
    const active=()=>{const s=session.state();return !!(s?.active||s?.working);};
    const number=(input,fallback)=>input===''?fallback:(/^\d+$/.test(String(input))&&Number.isSafeInteger(Number(input))?Number(input):null);
    function proposal(s,native){
      if(!s?.complete||!native||native.scope!==s.scope||native.day!==s.day)return {ready:false,reason:'等待读取游戏交换数据'};
      const budget=number(get('budget').value,Number.MAX_SAFE_INTEGER),loss=native.withdrawSupported===true&&get('speed').checked?number(get('loss').value,0):0,maxAttempts=number(get('attempts').value,3);
      if(budget==null||loss==null||maxAttempts==null||maxAttempts<1||maxAttempts>3||loss>budget)return {ready:false,reason:'请检查费用设置'};
      const snap={...s,offers:native.offers||s.offers,quotas:native.quotas||s.quotas,slots:native.slots??s.slots,wallets:{...s.wallets,...native.wallets},immediate:native.board||[]};
      // Reserve the explicit cancellation allowance inside the aggregate spending cap.
      const batch=root.PCG_TRADE_PLAN?.batch?.(snap,{budget:budget-loss});
      if(!batch?.ready||!batch.steps?.length)return {ready:false,reason:native.boardReady!==true?'打开游戏市场，查看可即时成交的订单':batch?.reason||'暂无可补图鉴的交换'};
      const maxCost=budget===Number.MAX_SAFE_INTEGER?batch.cost+loss:budget;
      if(!Number.isSafeInteger(maxCost))return {ready:false,reason:'费用超出有效范围'};
      const plan={scope:s.scope,day:native.day,resetAt:native.resetAt,maxCost,maxLoss:loss,maxAttempts,allowCancel:native.withdrawSupported===true&&get('speed').checked&&loss>0,jobs:batch.steps};
      const key=JSON.stringify([plan.scope,plan.day,plan.resetAt,plan.maxCost,plan.maxLoss,plan.maxAttempts,plan.allowCancel,plan.jobs.map(j=>[j.kind,j.uid,j.give,j.want,j.receive,j.tier,j.fee,j.walletKey,j.offerId||null])]);
      return {ready:true,batch,plan,key};
    }
    async function restore(native){
      const next=native?.scope||'';
      if(!next||next===scope||restoring||starting)return;
      scope=next;restoring=true;
      try{await session.restore(next);}finally{restoring=false;render();}
    }
    function render(){
      const state=session.state(),isActive=active(),native=latestStatus,source=readPlan?.();
      const canResume=!!(state?.resumeAvailable&&native?.scope===state.scope&&native.day===state.day);
      current=isActive||canResume?{ready:false}:proposal(source,native);currentKey=canResume?'resume':current.key||'';
      const batch=current.batch;
      const currentScope=!!native?.scope&&state?.scope===native.scope;
      const jobs=currentScope?jobMarkup(state):'';
      if(get('job').innerHTML!==jobs)get('job').innerHTML=jobs;
      get('job').hidden=!jobs;
      const show=!isActive&&!starting&&!restoring;
      get('auto-summary').innerHTML=show&&current.ready&&!(feedback&&clock()<feedbackUntil)?'<strong>'+esc(batch.steps.length)+' 笔推荐</strong><span>预计费用 '+money(batch.cost)+(current.plan.maxCost!==batch.cost?' · 上限 '+money(current.plan.maxCost):'')+'</span>':
        '<span>'+esc(feedback&&clock()<feedbackUntil?feedback:isActive?state.text||'交换进行中':restoring?'读取上次交易':canResume?'已暂停，可继续交换':state?.blocked||current.reason||'等待操作')+'</span>';
      const html=show&&current.ready?cards(batch.steps):'';
      if(html!==lastPlan){get('auto-plan').innerHTML=html;lastPlan=html;}
      get('start').textContent=canResume?'继续交换':'开始交换';
      get('start').disabled=!show||(!current.ready&&!canResume)||!!state?.blocked||!!state?.pending;
      get('pause').disabled=!isActive;
      for(const id of ['budget','attempts','speed'])get(id).disabled=!show;
      get('speed').disabled=!show||native?.withdrawSupported!==true;get('loss').disabled=!show||native?.withdrawSupported!==true||!get('speed').checked;
      get('open-native').hidden=isActive||native?.boardReady===true;
      get('open-native').disabled=starting||restoring||!source?.scope;
    }
    function read(){
      try{latestStatus=readStatus?.()||null;}catch{latestStatus=null;}
      if(latestStatus)void restore(latestStatus);
    }
    function tick(){
      const live=visible(),isActive=active();
      const state=session.state(),follow=!!state?.pending||(state?.counts?.open??0)>0;
      if(!live&&!isActive&&!follow&&scope){const next=scopeRead?.();if(!next||next===scope)return;}
      if(loading||clock()-at<1000)return;at=clock();loading=true;
      read();
      Promise.resolve(session.pulse()).catch(()=>{}).finally(()=>{loading=false;if(live)render();});
    }
    for(const id of ['budget','attempts','speed','loss'])get(id).onchange=render;
    get('start').onpointerdown=e=>{if(e.button===0)pressed=currentKey;};
    get('start').onpointercancel=()=>{pressed=null;};
    get('start').onkeydown=e=>{if(['Enter',' '].includes(e.key)&&!e.repeat)pressed=currentKey;};
    get('start').onclick=async e=>{
      if(e?.isTrusted===false||get('start').disabled||starting||!currentKey)return;
      const saved=pressed??currentKey;pressed=null;
      if(saved!==currentKey){feedback='推荐已更新，请查看后再开始';feedbackUntil=clock()+5000;render();return;}
      starting=true;
      try{
        if(saved==='resume'){await session.resume?.();return;}
        read();
        const fresh=proposal(readFresh?.()||readPlan?.(),latestStatus);
        if(!fresh.ready||fresh.key!==saved){feedback='推荐已更新，请查看后再开始';feedbackUntil=clock()+5000;refresh();return;}
        if(!await session.start(fresh.plan)&&!session.state()?.active){feedback=session.state()?.text||'暂时无法开始交换';feedbackUntil=clock()+5000;}
      }catch{feedback='交易暂时无法开始，请刷新后再试';feedbackUntil=clock()+5000;}finally{starting=false;render();}
    };
    get('pause').onclick=e=>{if(e?.isTrusted!==false)void Promise.resolve(session.pause()).finally(render);};
    get('open-native').onclick=e=>{if(e?.isTrusted!==false&&!get('open-native').disabled){open?.(readPlan?.()?.scope);at=0;tick();}};
    return {render(){read();render();},tick};
  }
  function validateJob(job,native,readPlan){
    if(!job||!native?.ready)return {wait:true,reason:'等待游戏数据'};
    const p=readPlan?.();if(!p?.complete||p.scope!==native.scope||p.day!==native.day)return {wait:true,reason:'正在更新库存'};
    const exact=o=>o?.uid===job.uid&&o.give===job.give&&o.receive===job.receive&&o.tier===job.tier&&o.fee===job.fee&&o.walletKey===job.walletKey;
    const instant=job.kind==='accept'||job.kind==='instant';
    const targets=instant?[]:p.targets.filter(t=>t.want===job.want).map(t=>({...t,options:t.options.filter(exact)})).filter(t=>t.options.length);
    const immediate=instant?(native.board||[]).filter(o=>exact(o)&&o.offerId===job.offerId&&o.want===job.want):[];
    const snap={...p,targets,immediate,offers:native.offers||p.offers,quotas:native.quotas||p.quotas,slots:native.slots??p.slots,wallets:{...p.wallets,...native.wallets}};
    const checked=root.PCG_TRADE_PLAN?.batch?.(snap,{budget:job.fee,maxSteps:1});
    return checked?.ready===true&&checked.steps?.length===1&&exact(checked.steps[0])&&checked.steps[0].want===job.want;
  }
  function mount($,options={}){
    const nav=root.PCG_NATIVE_NAVIGATION,storage=root.chrome?.storage?.local,sessionFactory=root.PCG_TRADE_SESSION;
    if(!sessionFactory||!storage||!nav)return null;
    const key=scope=>'pcg.trade.session.v1:'+encodeURIComponent(scope);
    let ui;
    const session=sessionFactory.create({readNative:request=>nav.tradeStatus(request),arm:r=>nav.tradeArm(r),act:r=>nav.tradeAct(r),disarm:r=>nav.tradeDisarm(r),
      lock:options.lock,unlock:options.unlock,guard:options.guard,validate:(job,snapshot)=>validateJob(job,snapshot,()=>nav.tradePlan()),
      load:async scope=>(await storage.get(key(scope)))?.[key(scope)]??null,
      save:async(scope,record)=>storage.set({[key(scope)]:record}),
      refresh:()=>options.refresh?.(),status:()=>{if(options.visible?.())ui?.render();}});
    ui=bind($,{...options,session,readStatus:()=>nav.tradeStatus(),readFresh:()=>nav.tradePlan(),scopeRead:()=>nav.liveScope?.(),open:scope=>{if(options.guard?.(false)===false||!options.lock?.())return;try{return nav.tradeAct({scope,kind:'open'});}finally{options.unlock?.();}}});
    return ui;
  }
  root.PCG_TRADE_AUTO_UI={markup,cards,jobMarkup,validateJob,bind,mount};
})(typeof window==='undefined'?globalThis:window);
