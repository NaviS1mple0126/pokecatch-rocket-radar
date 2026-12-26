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
    return '<section class="pc-trade-auto"><div class="pc-trade-head"><strong>NPC 即时交换</strong><button id="pc-trade-open-native" type="button">扫描 NPC 订单</button></div>'+
      '<div id="pc-trade-auto-summary" class="pc-trade-auto-summary" role="status"></div>'+
      '<div class="pc-trade-commands"><button type="button" id="pc-trade-start" disabled>一键交换</button><button type="button" id="pc-trade-pause" disabled>暂停</button></div>'+
      '<div id="pc-trade-auto-plan"></div>'+
      '<section class="pc-trade-advice"><strong>推荐挂单</strong><p id="pc-trade-post-summary"></p><button id="pc-trade-post-start" type="button" disabled>一键推荐挂单</button><div id="pc-trade-advice"></div></section><details class="pc-trade-settings"><summary>高级设置</summary><div class="pc-trade-budget"><label>总费用上限<input id="pc-trade-budget" type="number" min="0" step="1" placeholder="按本批费用"></label><label>挂单最多尝试<select id="pc-trade-attempts"><option value="1">1次</option><option value="2">2次</option><option value="3" selected>3次</option></select></label></div>'+
      '<label class="pc-trade-speed" hidden><input id="pc-trade-speed" type="checkbox">主动撤单提速（有损失）</label><label class="pc-trade-loss" hidden>最大额外损失<input id="pc-trade-loss" type="number" min="0" step="1" value="0" disabled></label></details>'+
      '<div id="pc-trade-job" class="pc-trade-job" hidden></div></section>';
  }
  function cards(steps){
    return steps.map((s,i)=>'<article class="pc-trade-card pc-trade-step" data-kind="'+esc(s.kind)+'"><div class="pc-trade-step-head"><b>'+stepLabel(s.kind)+'</b><span>'+money(s.fee)+'</span></div><div class="pc-trade-pair-names">'+mon(s.give)+'<span class="pc-trade-arrow">→</span>'+mon(s.want)+'</div><div class="pc-trade-step-meta">补图鉴 '+esc(s.gain)+' 项 · 加成 +'+esc(s.bonusGain)+(s.valueLabel?' · '+esc(s.valueLabel):'')+(s.kind==='post'?(s.matchSure?' · 高需求·保底匹配':s.demand?' · 需求 '+esc(['','低','中','高'][s.demand]||'未知'):''):'')+(s.receive!==s.want?' · 实际接收 '+name(s.receive):'')+'</div></article>').join('');
  }
  function jobMarkup(state){
    if(!state||!state.scope)return '';
    const c=state.counts||{},f=state.fees||{},rows=Array.isArray(state.jobs)?state.jobs:[];
    return '<div class="pc-trade-head"><strong>执行跟进</strong><span>已成交 '+esc(c.success??0)+' / '+esc(c.total??rows.length)+'</span></div>'+
      '<div class="pc-trade-costs"><span>成交费用<b>'+money(f.success)+'</b></span><span>额外损失<b class="pc-trade-loss-value">'+money(f.loss)+'</b></span><span>挂单占用<b>'+money(f.locked)+'</b></span><span>已退费<b>'+money(f.refunded)+'</b></span></div>'+
      '<p class="pc-trade-auto-state">'+esc(state.text||'等待原生结果')+'</p>'+
      (rows.length?'<details class="pc-trade-history-jobs"><summary>订单记录</summary>'+rows.map(r=>{const j=r.step||r.job||r;return '<div class="pc-trade-history-row" title="'+esc(r.skipReason||'')+'"><span>'+name(j.give)+' → '+name(j.want)+'</span><b>'+esc(r.skipReason?'已跳过':r.tries?.at(-1)?.result?.outcome==='withdrawn'?(r.state==='queued'?'已撤单 · 待重试':'已撤单'):r.state==='queued'&&r.tries?.at(-1)?.result?.refunded>0?'已退费 · 待重试':r.state==='failed'&&r.tries?.at(-1)?.result?.refunded>0?'已退费 · 已结束':stages[r.phase||r.state||r.status]||'待核实')+'</b></div>';}).join('')+'</details>':'');
  }
  function bind($,{session,readPlan,readStatus,readFresh,scopeRead,open,visible=()=>true,clock=Date.now,refresh=()=>{}}={}){
    const get=id=>$('pc-trade-'+id);
    if(!session||!['post-start','post-summary','advice','auto-summary','auto-plan','open-native','budget','attempts','speed','loss','start','pause','job'].every(k=>get(k)))return {render(){},tick(){}};
    let current=null,posting=null,currentKey='',postKey='',postPressed=null,latestStatus=null,scope='',loading=false,restoring=false,starting=false,at=0,pressed=null,lastPlan='',scanScope='',scanUntil=0,feedback='',feedbackUntil=0;
    const active=()=>{const s=session.state();return !!(s?.active||s?.working);};
    const number=(input,fallback)=>input===''?fallback:(/^\d+$/.test(String(input))&&Number.isSafeInteger(Number(input))?Number(input):null);
    function proposal(s,native,post=false){
      if(!s?.complete||!native||native.scope!==s.scope||native.day!==s.day)return {ready:false,reason:'等待读取游戏交换数据'};
      const budget=number(get('budget').value,Number.MAX_SAFE_INTEGER),loss=0,maxAttempts=post?number(get('attempts').value,3):1;
      if(budget==null||maxAttempts==null||maxAttempts<1||maxAttempts>3)return {ready:false,reason:'请检查费用上限'};
      const old=session.state(),retained=old?.counts?.open>0?old.jobs||[]:[];
      const unused=o=>!retained.some(j=>j.uid===o.uid||j.want===o.want||j.offerId&&j.offerId===o.offerId);
      const snap={...s,offers:native.offers||s.offers,quotas:native.quotas||s.quotas,slots:native.slots??s.slots,wallets:{...s.wallets,...native.wallets},immediate:post?[]:(native.board||[]).filter(unused),targets:post?s.targets.filter(t=>!retained.some(j=>j.want===t.want)).map(t=>({...t,options:t.options.filter(unused)})):[]};
      const batch=root.PCG_TRADE_PLAN?.batch?.(snap,{budget});
      if(!batch?.ready||!batch.steps?.length)return {ready:false,reason:!post&&native.boardReady!==true?'暂未读到 NPC 订单，可扫描原生市场':!post&&!snap.immediate.length?'暂无匹配的 NPC 订单':batch?.reason||(post?'暂无安全挂单':'暂无即时单')};
      const maxCost=budget===Number.MAX_SAFE_INTEGER?batch.cost:budget;
      if(!Number.isSafeInteger(maxCost))return {ready:false,reason:'费用超出有效范围'};
      const plan={scope:s.scope,day:native.day,resetAt:native.resetAt,maxCost,maxLoss:loss,maxAttempts,allowCancel:false,jobs:batch.steps};
      const key=JSON.stringify([plan.scope,plan.day,plan.resetAt,plan.maxCost,plan.maxLoss,plan.maxAttempts,plan.allowCancel,plan.jobs.map(j=>[j.kind,j.uid,j.give,j.want,j.receive,j.tier,j.fee,j.walletKey,j.offerId||null,j.stockMode||'duplicate'])]);
      return {ready:true,batch,plan,key};
    }
    async function restore(native){
      const next=native?.scope||'';
      if(!next||next===scope||restoring||starting)return;
      restoring=true;
      // A busy session has not restored the new account yet. Retry on the next
      // read instead of permanently marking that account as loaded.
      try{if(await session.restore(next)!==null)scope=next;}finally{restoring=false;if(visible())render();}
    }
    function render(){
      const state=session.state(),isActive=!!(state?.active||state?.working),native=latestStatus,source=readPlan?.();
      const canResume=!!(state?.resumeAvailable&&native?.scope===state.scope&&native.day===state.day);
      const available=!isActive||state?.appendAvailable;current=!available||canResume&&!state?.appendAvailable?{ready:false}:proposal(source,native);currentKey=canResume&&!state?.appendAvailable?'resume':current.key||'';posting=available&&(!canResume||state?.appendAvailable)?proposal(source,native,true):{ready:false};postKey=posting.key||'';
      const batch=current.batch,wait=state?.blocked||(state?.pending?(state.text||'上一笔交易正在核实'):null);
      const advice=get('advice');if(advice){const html=cards(posting.batch?.steps||[])||'暂无建议';if(advice.innerHTML!==html)advice.innerHTML=html;}
      const currentScope=!!native?.scope&&state?.scope===native.scope;
      const jobs=currentScope?jobMarkup(state):'';
      if(get('job').innerHTML!==jobs)get('job').innerHTML=jobs;
      get('job').hidden=!jobs;
      const show=available&&!starting&&!restoring;
      get('post-summary').textContent=wait?(wait+(/持久交换记录核对失败|读取作业失败|storage/i.test(wait)?'。请刷新游戏重新核对，勿重复提交。':'')):(feedback&&clock()<feedbackUntil?feedback:posting.ready?posting.batch.steps.length+' 笔 · 预计 '+money(posting.batch.cost)+' · 退费后最多尝试 '+posting.plan.maxAttempts+' 次':posting.reason||(canResume?'上次交易已暂停，可点继续交换':'正在执行其他交易'));
      get('post-start').disabled=!show||!posting.ready||!!wait;
      get('auto-summary').innerHTML=show&&current.ready&&!wait&&!(feedback&&clock()<feedbackUntil)?'<strong>'+esc(batch.steps.length)+' 笔可立即交换</strong><span>预计费用 '+money(batch.cost)+(current.plan.maxCost!==batch.cost?' · 上限 '+money(current.plan.maxCost):'')+'</span>':
        '<span>'+esc(feedback&&clock()<feedbackUntil?feedback:wait||isActive?wait||state.text||'交换进行中':restoring?'读取上次交易':canResume?'已暂停，可继续交换':state?.blocked||current.reason||'等待操作')+'</span>';
      const html=show&&current.ready?cards(batch.steps):'';
      if(html!==lastPlan){get('auto-plan').innerHTML=html;lastPlan=html;}
      get('start').textContent=currentKey==='resume'?'继续交换':batch?.steps?.length?'一键即时交换 '+batch.steps.length+' 笔':'一键即时交换';
      get('start').disabled=!show||(!current.ready&&currentKey!=='resume')||!!state?.blocked||!!state?.pending;
      get('pause').disabled=!isActive;
      for(const id of ['budget','attempts','speed'])get(id).disabled=!show;
      get('speed').disabled=!show||native?.withdrawSupported!==true;get('loss').disabled=!show||native?.withdrawSupported!==true||!get('speed').checked;
      get('open-native').hidden=isActive||native?.boardReady===true;get('start').hidden=!isActive&&!canResume&&native?.boardReady!==true;
      get('open-native').disabled=starting||restoring||!source?.scope;
    }
    function read(){
      try{latestStatus=readStatus?.()||null;}catch{latestStatus=null;}
      if(latestStatus)void restore(latestStatus);
      if(scanScope){
        if(active()||starting||!visible()||latestStatus?.scope!==scanScope||clock()>scanUntil||latestStatus?.boardReady===true){scanScope='';feedback='';}
        else {const result=open?.(scanScope);feedback=result?.called?'正在读取 NPC 订单':result?.reason||latestStatus?.reason||'等待游戏可操作，再扫描订单';feedbackUntil=clock()+2500;}
      }
    }
    function tick(){
      const live=visible(),state=session.watchState?.()||session.state(),isActive=!!(state?.active||state?.working);
      const follow=!!state?.pending||(state?.counts?.open??0)>0;
      if(loading||clock()-at<1000)return;at=clock();
      // Hidden HUD needs only account identity and the session's own pulse. Avoid
      // running a second full native market scan every second for open orders.
      if(!live&&typeof scopeRead==='function'){
        const next=scopeRead();if(!next)return;
        if(next!==scope){loading=true;Promise.resolve(restore({scope:next})).catch(()=>{}).finally(()=>{loading=false;});return;}
        if(!isActive&&!follow)return;
        loading=true;Promise.resolve(session.pulse()).catch(()=>{}).finally(()=>{loading=false;});return;
      }
      if(!live&&!isActive&&!follow&&scope)return;
      loading=true;read();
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
    get('post-start').onpointerdown=e=>{if(e.button===0)postPressed=postKey;};
    get('post-start').onpointercancel=()=>{postPressed=null;};
    get('post-start').onkeydown=e=>{if(['Enter',' '].includes(e.key)&&!e.repeat)postPressed=postKey;};
    get('post-start').onclick=async e=>{
      if(e?.isTrusted===false||get('post-start').disabled||starting||!postKey)return;
      const saved=postPressed??postKey;postPressed=null;starting=true;
      try{read();const fresh=proposal(readFresh?.()||readPlan?.(),latestStatus,true);
        if(fresh.ready&&fresh.key===saved){if(!await session.start(fresh.plan)){feedback=session.state()?.text||'暂时无法挂单';feedbackUntil=clock()+5000;}}else{feedback='挂单推荐已更新，请重新确认';feedbackUntil=clock()+5000;refresh();}
      }catch{feedback='暂时无法挂单，请刷新再试';feedbackUntil=clock()+5000;}finally{starting=false;render();}
    };
    get('pause').onclick=e=>{if(e?.isTrusted!==false)void Promise.resolve(session.pause()).finally(render);};
    get('open-native').onclick=e=>{if(e?.isTrusted!==false&&!get('open-native').disabled){scanScope=readPlan?.()?.scope||'';scanUntil=clock()+120000;read();at=clock();render();}};
    return {render(){read();render();},renderState:render,tick};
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
    return checked?.ready===true&&checked.steps?.length===1&&exact(checked.steps[0])&&checked.steps[0].want===job.want&&(checked.steps[0].stockMode||'duplicate')===(job.stockMode||'duplicate');
  }
  function mount($,options={}){
    const nav=root.PCG_NATIVE_NAVIGATION,storage=root.chrome?.storage?.local,sessionFactory=root.PCG_TRADE_SESSION;
    if(!sessionFactory||!storage||!nav)return null;
    const key=scope=>'pcg.trade.instant.v1:'+encodeURIComponent(scope),legacy=scope=>'pcg.trade.session.v1:'+encodeURIComponent(scope);
    let ui;
    const session=sessionFactory.create({readNative:request=>nav.tradeStatus(request),arm:r=>nav.tradeArm(r),act:r=>nav.tradeAct(r),disarm:r=>nav.tradeDisarm(r),
      lock:options.lock,unlock:options.unlock,guard:options.guard,validate:(job,snapshot)=>validateJob(job,snapshot,()=>nav.tradePlan()),
      load:async scope=>{
        const current=(await storage.get(key(scope)))?.[key(scope)];if(current!=null)return current;
        const old=(await storage.get(legacy(scope)))?.[legacy(scope)];
        if(old==null)return null;
        // Known open offers are already represented by native reserves. Never resume a legacy posting batch.
        // Only import an unconfirmed submission to reconcile its evidence, inactive and without retries.
        if(old.v!==1||!Array.isArray(old.jobs)||!old.plan||!Array.isArray(old.plan.jobs)||old.pending&&!['prepared','sent'].includes(old.pending.phase))return old;
        if(old.pending?.phase==='sent')return {...old,active:false};
        return null;
      },
      save:async(scope,record)=>storage.set({[key(scope)]:record}),
      refresh:()=>options.refresh?.(),status:()=>{if(options.visible?.())ui?.renderState?.();}});
    ui=bind($,{...options,session,readStatus:()=>nav.tradeStatus(),readFresh:()=>nav.tradePlan(),scopeRead:()=>nav.liveScope?.(),open:scope=>{if(options.guard?.(false)===false)return {called:false,reason:'等待游戏操作结束，再扫描 NPC 订单'};if(!options.lock?.())return {called:false,reason:'其他功能正在操作，稍后自动扫描'};try{return nav.tradeAct({scope,kind:'open'});}finally{options.unlock?.();}}});
    return ui;
  }
  root.PCG_TRADE_AUTO_UI={markup,cards,jobMarkup,validateJob,bind,mount};
})(typeof window==='undefined'?globalThis:window);
