// Independent per-account standing permissions; every generated job still requires an exact native grant.
(function(root){
  'use strict';
  const patch=(node,html,keep)=>root.PCG_MON_VISUALS?.patchHTML?.(node,html,keep)??(node.innerHTML=html);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString('zh-CN')+' ₽':'—';
  const name=id=>esc(root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n||('#'+id));
  const mon=id=>'<span class="pc-trade-mon">'+(root.PCG_MON_VISUALS?.thumb?.(id,true,true)||'')+'<b class="pc-trade-mon-name">'+name(id)+'</b></span>';
  const stepLabel=k=>k==='instant'?'即时交换':'挂单';
  const stages={ready:'待执行',queued:'待执行',pending:'核实中',sent:'核实中',open:'等待成交',success:'已成交',failed:'失败',refunded:'已退费',returned:'已退费',stopped:'已停止',unknown:'结果待确认',cancelled:'已撤单'};
  const defaults=()=>({v:1,accept:false,post:false,speed:false,loss:150000,budget:null,attempts:3,timing:'smart'});
  const validAttempts=n=>Number.isSafeInteger(n)&&n>=1&&n<=20;
  function checkedPrefs(p){if(p==null)return defaults();if(p.v!==1||p.timing!==undefined&&!['now','smart','active'].includes(p.timing)||!['accept','post','speed'].every(k=>typeof p[k]==='boolean')||!Number.isSafeInteger(p.loss)||p.loss<1||!(p.budget===null||Number.isSafeInteger(p.budget)&&p.budget>=0)||!validAttempts(p.attempts))throw Error('设置无法核实，请重新保存');return {...defaults(),...p};}
  const quotaDone=s=>s?.quotas?.length===3&&s.quotas.every(q=>Number.isSafeInteger(q.cap)&&q.cap>=0&&Number.isSafeInteger(q.used)&&q.used>=q.cap);
  const modeRow=(key,label)=>`<label class="pc-trade-switch"><b>${label}</b><input type="checkbox" role="switch" id="pc-trade-mode-${key}" aria-label="自动${label}"></label>
    <p class="pc-trade-mode-state" role="status" id="pc-trade-mode-${key}-state" hidden></p>`;
  function markup(){
    return `<section class="pc-trade-auto">
      <div class="pc-trade-head"><strong>自动托管</strong><button type="button" id="pc-trade-config" aria-controls="pc-trade-settings" aria-expanded="false" aria-label="高级设置 · 费用与重试">⚙ 设置</button></div>
      <div class="pc-trade-settings" id="pc-trade-settings" hidden>
        <div class="pc-trade-budget">
          <label>每日总费用上限 (₽)<input id="pc-trade-budget" type="number" min="0" step="1" placeholder="不限总额"></label>
          <label id="pc-trade-loss-row">每日额外损失上限 (₽)<input id="pc-trade-loss" type="number" min="1" step="1" value="150000"></label>
          <label>挂单最多尝试 (1–20 次)<input id="pc-trade-attempts" type="number" min="1" max="20" step="1" value="3" inputmode="numeric" aria-describedby="pc-trade-attempts-note"></label>
        </div>
        <p id="pc-trade-attempts-note">次数调整也会重新评估当前托管的常见、少见失败挂单；手动挂单、稀有或未核实订单不会增加次数。</p>
        <p>择时只影响自动推荐的新挂单。高需求、保底或距重置不足 10 分钟时不等；不会为等行情撤单。</p>
        <p>省时挂单仅处理常见、少见的失败单，撤单重试可能产生额外损失。</p>
      </div>
      <div id="pc-trade-daily" class="pc-trade-costs" hidden></div>
      <div class="pc-trade-modes">
        ${modeRow('accept','即时交换')}${modeRow('post','推荐挂单')}
        <label class="pc-trade-timing" title="只影响自动推荐新挂单。高需求、保底、重置前 10 分钟不等。">新挂单时机<select id="pc-trade-timing"><option value="smart">智能择时</option><option value="now">立即挂单</option><option value="active">活跃以上</option></select></label>
        <label class="pc-trade-switch"><b>省时挂单 <small>常见 / 少见失败单</small></b><input id="pc-trade-speed" type="checkbox" role="switch"></label>
        <p class="pc-trade-mode-state" id="pc-trade-speed-state" role="status" hidden></p>
      </div>
      <p id="pc-trade-notice" class="pc-trade-auto-state" role="status" hidden></p>
      <button type="button" id="pc-trade-resume-once" hidden disabled>继续原单次任务</button>
      <button type="button" id="pc-trade-pause" hidden disabled>暂停</button>
      <details class="pc-trade-settings pc-trade-once" id="pc-trade-once">
        <summary>手动交换与推荐 <span id="pc-trade-counts"></span></summary>
        <div id="pc-trade-instant"><div class="pc-trade-head"><strong>NPC 即时交换</strong><button id="pc-trade-open-native" type="button">扫描 NPC 订单</button></div>
          <div id="pc-trade-auto-summary" class="pc-trade-auto-summary"></div>
          <button type="button" id="pc-trade-start" disabled>一键交换</button>
          <div id="pc-trade-auto-plan"></div>
        </div>
        <section class="pc-trade-advice" id="pc-trade-post"><strong>推荐挂单</strong><p id="pc-trade-post-summary"></p>
          <button id="pc-trade-post-start" type="button" disabled>一键推荐挂单</button><div id="pc-trade-advice"></div>
        </section>
      </details>
      <details class="pc-trade-history-jobs" id="pc-trade-history" hidden>
        <summary>订单记录 <span id="pc-trade-history-count"></span></summary>
        <div id="pc-trade-job" class="pc-trade-job"></div>
      </details>
    </section>`;
  }
  function cards(steps){
    return steps.map((s,i)=>'<article class="pc-trade-card pc-trade-step" data-kind="'+esc(s.kind)+'" data-pcg-key="step:'+esc(s.uid??s.give)+':'+esc(s.want)+':'+esc(s.kind)+'"><div class="pc-trade-step-head"><b>'+stepLabel(s.kind)+'</b><span>'+money(s.fee)+'</span></div><div class="pc-trade-pair-names">'+mon(s.give)+'<span class="pc-trade-arrow">→</span>'+mon(s.want)+'</div><div class="pc-trade-step-meta">补图鉴 '+esc(s.gain)+' 项 · 加成 +'+esc(s.bonusGain)+(s.valueLabel?' · '+esc(s.valueLabel):'')+(s.kind==='post'?(s.matchSure?' · 高需求·保底匹配':s.demand?' · 需求 '+esc(['','低','中','高'][s.demand]||'未知'):''):'')+(s.receive!==s.want?' · 实际接收 '+name(s.receive):'')+'</div></article>').join('');
  }
  function jobMarkup(state){
    if(!state||!state.scope)return '';
    const c=state.counts||{},f=state.fees||{},rows=Array.isArray(state.jobs)?state.jobs:[];
    return '<div class="pc-trade-head"><strong>本批明细</strong><span>已成交 '+esc(c.success??0)+' / '+esc(c.total??rows.length)+'</span></div>'+
      '<div class="pc-trade-costs"><span>成交费用<b>'+money(f.success)+'</b></span><span>额外损失<b class="pc-trade-loss-value">'+money(f.loss)+'</b></span><span>挂单占用<b>'+money(f.locked)+'</b></span><span>已退费<b>'+money(f.refunded)+'</b></span></div>'+
      '<p class="pc-trade-auto-state">'+esc(state.text||'等待原生结果')+(state.speedMode?' · 省时模式（剩余损失额度 '+money(state.dailyRemaining??Math.max(0,(state.speedLimit??150000)-(f.loss??0)))+'）':'')+'</p>'+
      rows.map(r=>{const j=r.step||r.job||r;return '<div class="pc-trade-history-row" title="'+esc(r.skipReason||'')+'"><span>'+name(j.give)+' → '+name(j.want)+'</span><b>'+esc(r.skipReason?'已跳过':r.tries?.at(-1)?.result?.outcome==='withdrawn'?(r.state==='queued'?'已撤单 · 待重试':'已撤单'):r.state==='queued'&&r.tries?.at(-1)?.result?.refunded>0?'已退费 · 待重试':r.state==='failed'&&r.tries?.at(-1)?.result?.refunded>0?'已退费 · 已结束':stages[r.phase||r.state||r.status]||'待核实')+'</b></div>';}).join('');
  }
  function bind($,{session,readPlan,readStatus,readFresh,scopeRead,open,visible=()=>true,clock=Date.now,refresh=()=>{},prefs,waitStore,guard=()=>true}={}){
    const get=id=>$('pc-trade-'+id);
    if(!session||!['post-start','post-summary','advice','auto-summary','auto-plan','open-native','budget','attempts','speed','loss','loss-row','start','pause','job'].every(k=>get(k)))return {render(){},tick(){}};
    let managedSpeed=false,managedLimit=null,current=null,posting=null,currentKey='',postKey='',postPressed=null,latestStatus=null,scope='',loading=false,restoring=false,starting=false,at=0,pressed=null,lastPlan='',scanScope='',scanUntil=0,scanOpened=false,scanReason='',scanMessage='',feedback='',feedbackUntil=0;
    let cfg=null,writing=false,generation=0,lastScan=-Infinity,lastOpen=-Infinity,hints={},prefError='';
    let lastAutoPlan=null;let anchor=null,nextScan=0,clockStoreOK=true,statusAt=-Infinity,boardAt=-Infinity,readBoard=false,manualCache=null;
    const timeLabel=at=>new Date(at).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hour12:false});
    const manualBlock=(st,day)=>st?.jobs?.some(j=>!j.recurring&&(j.state==='open'||j.state==='queued'&&st.day===day));
    const recoveryKey=(st,n)=>scope&&scope===n?.scope&&scope===st?.scope&&n.day===st.day&&st.resumeAvailable&&!st.active&&!st.pending&&!st.blocked&&manualBlock(st,n.day)?JSON.stringify([scope,st.day,st.maxCost,st.speedLimit,st.jobs]):'';
    let shownRecovery='';
    function modeText(k,n,st){
      if(prefError)return prefError;
      if(!cfg||!scope||restoring)return '等待读取当前账号';
      if(!cfg[k])return '已关闭';
      if(st?.blocked)return st.blocked;
      if(st?.pending&&st.jobs?.[st.pending.index]?.kind===k)return '正在核实上笔结果';
      if(!n||n.scope!==scope||!n.day)return '已开启 · 等待游戏数据';
      if(quotaDone(n))return '今日完成 · 游戏重置后自动继续';
      if(manualBlock(st,n.day))return st.active?'已开启 · 等待原单次任务结束':st.day!==n.day?'等待旧挂单原生结算':'原单次任务已暂停，自动托管正在等待';
      const job=st?.jobs?.find(j=>j.kind===k&&['queued','open'].includes(j.state));
      if(n.executionReady===false&&job?.state!=='open')return '新交换规则待核实 · 现有订单继续结算';
      if(job?.state==='queued')return '已开启 · 正在执行';
      if(!n.ready)return '已开启 · '+(n.reason||'等待游戏可操作');
      if(n.quotas?.length&&n.quotas.every(q=>q.available===0))return '已开启 · 等待挂单结算释放额度';
      if(k==='post'&&n.slots===0)return '已开启 · 等待空挂单位';
      if(k==='post'&&n.slots>0&&hints.post?.includes('复核'))return hints.post;
      if(job?.state==='open')return '已挂出 · 等待游戏结算';
      if(cfg.budget!=null&&session.daily?.(n.day)?.net>=cfg.budget)return '已开启 · 已达每日总费用上限';
      return hints[k]||(k==='accept'?'已开启 · 等待合适的 NPC 订单':'已开启 · 等待合适的挂单');
    }
    function interfaceIssue(){
      const s=readPlan?.();
      if(s?.scope===scope&&s?.reason?.startsWith('交换接口未核实'))return s.reason;
      const n=latestStatus;if(n?.scope===scope&&n.interfaceIssue?.length)return '当前游戏版本无法核实交换资格，已暂停新交易（'+(n.build||'未知构建')+' · '+n.interfaceIssue.join(', ')+'）';return '';
    }
    function paintModes(n,st){
      const seen=new Set();
      for(const k of ['accept','post']){
        const el=get('mode-'+k),hint=get('mode-'+k+'-state');
        el.checked=!!cfg?.[k];el.disabled=!prefs||!scope||restoring||writing||!!prefError;
        const msg=modeText(k,n,st);
        if(hint.textContent!==msg)hint.textContent=msg;
        hint.hidden=!!interfaceIssue()||!el.checked||!!st?.blocked||!!st?.pending||quotaDone(n)||seen.has(msg);
        seen.add(msg);
      }
    }
    get('config').onclick=()=>{
      const panel=get('settings');
      panel.hidden=!panel.hidden;
      get('config').setAttribute('aria-expanded',String(!panel.hidden));
    };
    function installPrefs(next){cfg=next;prefs?.use(scope,cfg);if(cfg){if(get('timing'))get('timing').value=cfg.timing;get('speed').checked=cfg.speed;get('loss').value=String(cfg.loss);get('budget').value=cfg.budget===null?'':String(cfg.budget);get('attempts').value=String(cfg.attempts);}}
    async function savePrefs(patch){
      if(!prefs||writing||!cfg||!scope||restoring||scopeRead?.()!==scope)return false;
      const key=scope,next=checkedPrefs({...cfg,...patch});writing=true;
      // Turn OFF in memory before any awaiting operation; turning ON requires a
      // successful durable write and read-back first. A storage fault fails closed.
      if(patch.accept===false||patch.post===false||patch.speed===false)prefs.use(key,{...cfg,...Object.fromEntries(Object.entries(patch).filter(([,v])=>v===false))});
      try{await prefs.write(key,next);if(scope!==key||scopeRead?.()!==key)return false;cfg=next;prefs.use(key,next);hints={};nextScan=0;lastScan=-Infinity;return true;}
      catch{cfg=null;prefs.use(key,null);prefError='设置未能保存，自动操作已停止';return false;}
      finally{writing=false;paintModes(latestStatus,session.state());}
    }
    const scanNeeded=n=>n?.boardReady!==true&&n?.boardState!=='partial'&&n?.boardState!=='error';
    const active=()=>{const s=session.state();return !!(s?.active||s?.working);};
    const number=(input,fallback)=>input===''?fallback:(/^\d+$/.test(String(input))&&Number.isSafeInteger(Number(input))?Number(input):null);
    function proposal(s,native,post=false,auto=false){
      if(interfaceIssue())return {ready:false,reason:interfaceIssue()};
      if(!native)return {ready:false,reason:'原生交换状态未读取，可扫描游戏市场重试'};
      if(native.executionReady===false)return {ready:false,reason:'新交换规则待核实，暂不执行新交易'};
      if(!post&&native.boardReady!==true)return {ready:false,reason:native.boardReason||native.reason||'等待游戏市场就绪，可扫描原生市场'};
      if(!s?.complete)return {ready:false,reason:native.reason||s?.reason||'等待库存与图鉴数据核实，可重新扫描'};
      if(native.scope!==s.scope||native.day!==s.day)return {ready:false,reason:'游戏账号或今日日期待同步，请重新扫描'};
      const daily=auto?session.daily(native.day):null;
      const budget=auto?Math.max(0,(cfg.budget??Number.MAX_SAFE_INTEGER)-daily.net):number(get('budget').value,Number.MAX_SAFE_INTEGER),maxAttempts=post?(auto?cfg.attempts:number(get('attempts').value,null)):1;
      if(auto&&budget===0)return {ready:false,reason:'已达每日总费用上限'};
      if(!validAttempts(maxAttempts))return {ready:false,reason:'挂单次数请输入 1–20 的整数'};
      if(budget==null)return {ready:false,reason:'请检查费用上限'};
      const speed=post&&(auto?cfg.speed:get('speed').checked)&&native.withdrawSupported===true&&maxAttempts>1,loss=speed?(auto?cfg.loss:number(get('loss').value,150000)):0;
      if(speed&&(!Number.isSafeInteger(loss)||loss<=0))return {ready:false,reason:'请填写有效的额外损失上限'};
      const old=session.state(),retained=old?.scope===s.scope?(old.jobs||[]).filter(j=>j.state==='open'||j.state==='queued'&&(j.issueDay||old.day)===native.day):[];
      if(!auto&&post&&old?.scope===s.scope&&old.day===native.day&&old.speedMode&&old.counts?.open>0)return {ready:false,reason:'省时挂单进行中，结算后可添加新挂单'};
      const replan=(o,want)=>!!(auto&&post&&daily.replacements?.some(r=>r.want===want&&r.uid===o.uid&&r.give===o.give&&r.receive===o.receive&&r.fee===o.fee&&r.walletKey===o.walletKey));
      const unused=(o,want)=> (!auto||!daily.keys.includes(post?'p:'+want:'a:'+o.offerId)||replan(o,want))&&!retained.some(j=>j.uid===o.uid||j.want===want||j.offerId&&j.offerId===o.offerId);
      const snap={...s,offers:native.offers||s.offers,quotas:native.quotas||s.quotas,slots:native.slots??s.slots,wallets:{...s.wallets,...native.wallets},immediate:post?[]:(native.board||[]).filter(o=>unused(o,o.want)),targets:post?s.targets.filter(t=>!retained.some(j=>j.want===t.want)).map(t=>({...t,options:t.options.filter(o=>unused(o,t.want))})):[]};
      const batch=root.PCG_TRADE_PLAN?.batch?.(snap,{budget,allDex:!auto,automatic:auto,...(auto?{maxSteps:1}:{})});
      if(!batch?.ready||!batch.steps?.length)return {ready:false,reason:!post&&!snap.immediate.length?(native.boardReason||'暂无匹配的 NPC 订单'):post&&s.quoteFailures>0?'部分挂单资格或报价待核实，暂无可安全挂出的订单':batch?.reason||(post?'暂无安全挂单':'暂无即时单')};
      const maxCost=budget===Number.MAX_SAFE_INTEGER?batch.cost+loss:budget;
      if(!Number.isSafeInteger(maxCost))return {ready:false,reason:'费用超出有效范围'};
      const plan={scope:s.scope,day:native.day,resetAt:native.resetAt,maxCost,maxLoss:loss,maxAttempts,allowCancel:speed,...(speed?{speedMode:true}:{}),jobs:batch.steps};
      const key=JSON.stringify([plan.scope,plan.day,plan.resetAt,plan.maxCost,plan.maxLoss,plan.maxAttempts,plan.allowCancel,plan.speedMode===true,plan.jobs.map(j=>[j.kind,j.uid,j.give,j.want,j.receive,j.tier,j.fee,j.walletKey,j.offerId||null,j.stockMode||'duplicate'])]);
      return {ready:true,batch,plan,key};
    }
    async function restore(native){
      const next=native?.scope||'';
      if(!next||next===scope||restoring||starting)return;
      restoring=true;const seq=++generation;prefs?.use('',null);cfg=null;prefError='';hints={};anchor=null;lastAutoPlan=null;manualCache=null;nextScan=0;clockStoreOK=true;lastScan=-Infinity;lastOpen=-Infinity;
      // A busy session has not restored the new account yet. Retry on the next
      // read instead of permanently marking that account as loaded.
      try{const setting=prefs?checkedPrefs(await prefs.read(next)):null;let saved=null;try{saved=await waitStore?.read(next);}catch{clockStoreOK=false;}if(seq!==generation||scopeRead&&scopeRead()!==next)return;if(await session.restore(next)!==null){scope=next;anchor=saved&&Number.isSafeInteger(saved.at)&&saved.at>0&&typeof saved.day==='string'?saved:null;get('speed').checked=false;get('loss').value='150000';managedSpeed=false;managedLimit=null;installPrefs(setting);}}catch{scope=next;cfg=null;prefError='自动设置读取失败，未执行';}finally{restoring=false;if(visible())render();}
    }
    function render(){
      const state=session.state(),isActive=!!(state?.active||state?.working),native=latestStatus,source=readPlan?.();
      paintModes(native,state);
      const canResume=!!(state?.resumeAvailable&&native?.scope===state.scope&&native.day===state.day);
      const hasManaged=!!(state?.scope&&state.scope===native?.scope&&(isActive||canResume)&&(state.jobs||[]).some(j=>j.kind==='post'&&['open','queued'].includes(j.state)));
      if(hasManaged&&!cfg?.post){get('speed').checked=state.speedMode===true;const limit=state.speedMode?state.speedLimit:managedLimit??150000;if(managedLimit!==limit){get('loss').value=String(limit);managedLimit=limit;}managedSpeed=true;}else if(managedSpeed&&!cfg?.post){get('speed').checked=false;get('loss').value='150000';managedSpeed=false;managedLimit=null;}
      const standing=!!(cfg?.accept||cfg?.post),available=!isActive||state?.appendAvailable;
      // Stable manual recommendations only matter when manual controls can be used.
      // Never use these UI-only results for an actual click (handlers re-quote).
      const manual=available&&!standing&&!quotaDone(native)&&!state?.pending&&!state?.blocked;
      const stamp=manual?JSON.stringify([native?.scope,native?.day,native?.board,native?.boardReady,native?.boardReason,native?.reason,native?.quotas,native?.offers,native?.wallets,native?.slots,native?.withdrawSupported,native?.executionReady,state?.jobs,canResume,get('budget').value,get('attempts').value,get('loss').value,get('speed').checked]):'';
      if(!manualCache||manualCache.source!==source||manualCache.stamp!==stamp){manualCache={source,stamp,current:manual&&(!canResume||state?.appendAvailable)?proposal(source,native):{ready:false},posting:manual&&(!canResume||state?.appendAvailable)?proposal(source,native,true):{ready:false}};}
      current=manualCache.current;currentKey=canResume&&!state?.appendAvailable?'resume':current.key||'';posting=manualCache.posting;postKey=posting.key||'';
      const batch=current.batch,wait=state?.blocked||(state?.pending?(state.text||'上一笔交易正在核实'):null);
      const advice=get('advice');if(advice){const html=cards(posting.batch?.steps||[]);patch(advice,html);}
      const currentScope=!!native?.scope&&state?.scope===native.scope;
      const daily=currentScope&&native.day&&session.daily?.(native.day);
      const jobs=currentScope?jobMarkup(daily&&cfg&&state.jobs?.some(j=>j.recurring)?{...state,dailyRemaining:Math.max(0,cfg.loss-daily.loss)}:state):'';
      const costs=get('daily'),limit=cfg?.loss;
      const totals=daily?'<span>今日成交费用<b>'+money(daily.success)+'</b></span><span>今日额外损失<b class="pc-trade-loss-value">'+money(daily.loss)+(limit?' / '+money(limit):'')+'</b></span>':'';
      if(costs.innerHTML!==totals)costs.innerHTML=totals;
      costs.hidden=!totals;
      get('history').hidden=!jobs;
      get('history-count').textContent=jobs?String(state.jobs?.length??0):'';
      if(get('job').innerHTML!==jobs)get('job').innerHTML=jobs;
      const show=available&&!starting&&!restoring&&!standing;
      get('post-summary').textContent=interfaceIssue()&&!wait?'新挂单暂停':wait?(wait+(/持久交换记录核对失败|读取作业失败|storage/i.test(wait)?'。请刷新游戏重新核对，勿重复提交。':'')):(feedback&&clock()<feedbackUntil?feedback:posting.ready?posting.batch.steps.length+' 笔 · 预计 '+money(posting.batch.cost)+' · 退费后最多尝试 '+posting.plan.maxAttempts+' 次'+(posting.plan.speedMode?' · 省时额外最多 '+money(posting.plan.maxLoss):''):posting.reason||(canResume?'上次交易已暂停，可点继续交换':'正在执行其他交易'));
      get('post-start').disabled=!show||!posting.ready||!!wait;
      get('auto-summary').innerHTML=available&&current.ready&&!wait&&!scanScope&&!scanMessage&&!(feedback&&clock()<feedbackUntil)?'<strong>'+esc(batch.steps.length)+' 笔可立即交换</strong><span>预计费用 '+money(batch.cost)+(current.plan.maxCost!==batch.cost?' · 上限 '+money(current.plan.maxCost):'')+'</span>':
        '<span>'+esc(interfaceIssue()&&!wait?'新交易暂停':scanScope||scanMessage?scanMessage:feedback&&clock()<feedbackUntil?feedback:wait||isActive?wait||state.text||'交换进行中':restoring?'读取上次交易':canResume?'已暂停，可继续交换':state?.blocked||current.reason||'等待操作')+'</span>';
      const html=available&&current.ready?cards(batch.steps):'';
      if(html!==lastPlan){patch(get('auto-plan'),html);lastPlan=html;}
      get('start').textContent=currentKey==='resume'?'继续交换':batch?.steps?.length?'一键即时交换 '+batch.steps.length+' 笔':'一键即时交换';
      get('start').disabled=!show||(!current.ready&&currentKey!=='resume')||!!state?.blocked||!!state?.pending;
      shownRecovery=standing&&!starting&&!restoring&&!interfaceIssue()?recoveryKey(state,native):'';
      get('resume-once').hidden=get('resume-once').disabled=!shownRecovery;
      get('pause').disabled=!isActive||standing&&!manualBlock(state,native?.day);
      if(get('timing'))get('timing').disabled=!prefs||!cfg||writing||restoring||!!prefError;
      for(const id of ['budget','attempts'])get(id).disabled=!show;
      get('speed').disabled=hasManaged?starting||restoring||!state.canSetSpeed||native?.withdrawSupported!==true&&!state.speedMode:!show||native?.withdrawSupported!==true;
      if(standing&&!starting&&!restoring){get('speed').disabled=native?.withdrawSupported!==true&&!cfg.speed;for(const id of ['attempts','budget'])get(id).disabled=false;}get('loss-row').hidden=false;get('loss').disabled=get('speed').disabled;
      const speedState=get('speed-state');if(speedState){const reason=native?.scope&&native.withdrawSupported===false&&!restoring?(native.withdrawReason||'游戏省时撤单规则待核实，暂不付费撤单'):'';
        speedState.hidden=!reason;if(speedState.textContent!==reason)speedState.textContent=reason;}
      const exhausted=quotaDone(native),resume=currentKey==='resume',busy=isActive&&!available;
      const progress=state?.counts?.total?' · 已成交 '+state.counts.success+' / '+state.counts.total:'';
      const message=prefError||wait||interfaceIssue()||(clock()<feedbackUntil&&feedback)||
        (isActive&&currentScope?(state.text||'交换进行中')+progress:resume&&!standing?'已暂停，展开手动交换可继续':
          exhausted?'今日额度已用尽'+(standing?'，重置后自动继续':''):
          !standing&&native?.ready===false?native.reason:
          !standing&&!current.ready&&!posting.ready&&current.reason===posting.reason?current.reason:'');
      const notice=get('notice');
      if(notice.textContent!==message)notice.textContent=message||'';
      notice.hidden=!message;
      get('pause').hidden=get('pause').disabled;
      get('once').hidden=busy||exhausted&&!resume;
      get('counts').textContent=resume?'· 已暂停':standing?'· 关闭自动托管后可手动执行':
        [current.ready?'即时 '+batch.steps.length+' 笔':'',posting.ready?'挂单 '+posting.batch.steps.length+' 笔':''].filter(Boolean).join(' · ');
      get('open-native').hidden=!!interfaceIssue()||isActive||resume||!scanNeeded(native);
      get('start').hidden=get('start').disabled;
      get('post-start').hidden=get('post-start').disabled;
      get('instant').hidden=!resume&&!current.ready&&get('open-native').hidden&&posting.ready&&!current.reason;
      get('post').hidden=resume||!posting.ready&&(!!wait||current.reason===posting.reason);

      get('open-native').disabled=starting||restoring||!scanAccount();get('open-native').textContent=scanScope?'重新扫描 NPC 订单':'扫描 NPC 订单';
    }
    function scanAccount(){try{return (typeof scopeRead==='function'?scopeRead():readPlan?.()?.scope)||'';}catch{return '';}}
    function poll(board=true,force=false){
      const now=clock(),key=scopeRead?.()||scope;
      if(!force&&latestStatus?.scope===key&&now>=statusAt&&now-statusAt<1000&&(!board||readBoard&&now-boardAt<1000))return latestStatus;
      try{latestStatus=readStatus?.({settlementOnly:!board})||null;}catch{latestStatus=null;}
      statusAt=now;readBoard=board;if(board)boardAt=now;
      return latestStatus;
    }
    function read(board=true,force=true){
      poll(board||!!scanScope,force);
      if(latestStatus)void restore(latestStatus);
      if(scanScope){
        if(interfaceIssue()||active()||starting||!visible()){scanScope='';scanMessage='';}
        else if(scanAccount()!==scanScope||latestStatus?.scope&&latestStatus.scope!==scanScope){scanScope='';scanMessage='游戏账号已变化，请重新扫描';}
        else if(latestStatus?.scope===scanScope&&!scanNeeded(latestStatus)){scanScope='';scanMessage='';refresh();}
        else if(clock()>=scanUntil){scanScope='';scanMessage='扫描超时 · '+(scanReason||'游戏没有返回订单，请打开原生交换页重试');}
        else {
          let result;if(!scanOpened)try{result=open?.(scanScope);}catch{/* bridge may be temporarily unavailable */}
          if(result?.called&&result.phase==='opened')scanOpened=true;
          scanReason=latestStatus?.boardReason||latestStatus?.reason||result?.reason||(!latestStatus?'游戏交换数据未返回':scanOpened?'已打开市场，未取得订单':'等待原生市场响应');
          scanMessage='扫描中（剩余 '+Math.max(1,Math.ceil((scanUntil-clock())/1000))+' 秒） · '+scanReason;
        }
      }else if(latestStatus?.boardReady===true)scanMessage='';
    }
    async function autoScan(){
      if(!cfg||!scope||writing||starting||restoring||(!cfg.accept&&!cfg.post)||clock()-lastScan<15000||scopeRead?.()!==scope)return;
      if(!cfg.accept&&clock()<nextScan)return; // Post-only wait: no extra full market/native probe.
      lastScan=clock();const st=session.state();if(st.blocked||st.pending||st.scope&&st.scope!==scope||!guard(false))return;
      if(interfaceIssue())return;
      let n=poll(false);if(!n||n.scope!==scope||manualBlock(st,n.day))return;
      if(!n.ready||n.executionReady===false||quotaDone(n)||!n.quotas?.some(q=>q.available>0))return;
      if(interfaceIssue())return;
      if(cfg.accept){n=poll(true);if(!n?.ready||n.executionReady===false||n.scope!==scope)return;}
      if(cfg.accept&&scanNeeded(n)&&!st.active&&!st.pending&&clock()-lastOpen>=120000&&guard(false)){
        lastOpen=clock();const reply=open?.(scope);hints.accept=reply?.called?'已开启 · 正在读取游戏市场':'已开启 · 等待游戏市场可读取';
        if(reply?.called)return;
      }
      if(!cfg.accept&&(!n.slots||clock()<nextScan))return;
      const sch=readFresh?.({automatic:true});if(!sch||sch.scope!==scope||sch.day!==n.day)return;lastAutoPlan={plan:sch,at:clock()};
      const order=['accept','post'];
      for(const k of order){
        if(!cfg?.[k]||k==='post'&&(!n.slots||clock()<nextScan))continue;
        const candidate=proposal(sch,n,k==='post',true);
        if(!candidate.ready){hints[k]='已开启 · '+(candidate.reason||'等待合适的订单');continue;}
        if(k==='post'){
          const job=candidate.plan.jobs[0],seen=n.now??clock(),now=sch.market?.at??seen,policy=cfg.timing;
          let choice=root.PCG_TRADE_PLAN.listingTime({policy,job,market:sch.market,now,resetAt:n.resetAt,
            firstWait:anchor?.day===n.day&&anchor.at<=now?anchor.at:null,verified:sch.market?.listing?.verified===true&&Math.abs(sch.now-seen)<120000&&Math.abs(now-seen)<120000});
          if(cfg.timing==='smart'&&!clockStoreOK&&choice.wait)choice={wait:false,reason:'等待进度不可用，按原方式挂单'};
          if(choice.wait&&policy==='smart'&&(!anchor||anchor.day!==n.day||anchor.at>now)){
              const fresh={day:n.day,at:now};if(waitStore)try{await waitStore.write(scope,fresh);}catch{clockStoreOK=false;choice={wait:false,reason:'等待进度未能保存，按原方式挂单'};}
              if(scopeRead?.()!==scope||scope!==n.scope||!cfg?.post||writing||cfg.timing!==policy)return;if(choice.wait)anchor=fresh;
          }
          if(choice.wait){
            hints.post=choice.reason+(choice.at?' · '+timeLabel(choice.at)+'（北京时间）复核':' · 稍后复核');
            nextScan=clock()+Math.max(0,Math.min(3*60000,(choice.at??now+15000)-now));continue;
          }
          hints.post=choice.reason;
        }
        // Native module resolves the exact UID, trade grant and current conditions
        // again under the operation lock before each individual game click.
        const ok=await session.dispatch({...candidate.plan,jobs:[candidate.plan.jobs[0]]});
        if(ok){hints[k]=k==='post'?hints.post+' · 正在挂单':'已开启 · 正在执行';if(k==='post'&&anchor){anchor=null;try{await waitStore?.write(n.scope,null);}catch{/* An earlier deadline can only shorten future waits. */}}return;}
      }
    }
    function tick(){
      if(scanScope&&clock()>=scanUntil){scanScope='';scanMessage='扫描超时 · '+(scanReason||'游戏没有返回订单，请打开原生交换页重试');if(visible())render();}
      const live=visible(),state=session.watchState?.()||session.state(),isActive=!!(state?.active||state?.working);
      const follow=!!state?.pending||(state?.counts?.open??0)>0;
      if(loading||clock()-at<1000)return;at=clock();
      // Hidden HUD needs only account identity and the session's own pulse. Avoid
      // running a second full native market scan every second for open orders.
      if(!live&&typeof scopeRead==='function'){
        const next=scopeRead();if(!next)return;
        if(next!==scope){loading=true;Promise.resolve(restore({scope:next})).catch(()=>{}).finally(()=>{loading=false;});return;}
        if(!isActive&&!follow&&!cfg?.post&&!cfg?.accept)return;
        loading=true;Promise.resolve(isActive||follow?session.pulse():null).then(autoScan).catch(()=>{}).finally(()=>{loading=false;});return;
      }
      if(!live&&!isActive&&!follow&&scope)return;
      loading=true;
      const manual=!cfg?.accept&&!cfg?.post&&(!isActive||session.state().appendAvailable)&&!state.pending,needBoard=!!scanScope||manual&&(!readBoard||clock()-boardAt>=10000);
      if(needBoard||!latestStatus||scanAccount()!==scope||!manual&&clock()-statusAt>=3000)read(needBoard,false);
      Promise.resolve(isActive||follow?session.pulse():null).then(autoScan).catch(()=>{}).finally(()=>{loading=false;if(live)render();});
    }
    for(const k of ['accept','post'])if(get('mode-'+k))get('mode-'+k).onchange=async e=>{if(e?.isTrusted!==true||get('mode-'+k).disabled)return;const enabled=get('mode-'+k).checked;await savePrefs({[k]:enabled});render();};
    if(get('timing'))get('timing').onchange=async e=>{const timing=get('timing').value;if(e?.isTrusted===true&&!get('timing').disabled&&['now','smart','active'].includes(timing))await savePrefs({timing});render();};
    get('budget').onchange=async e=>{if(e?.isTrusted===true&&prefs){const value=number(get('budget').value,null);if(value!==null||get('budget').value==='')await savePrefs({budget:value});}render();};
    get('attempts').oninput=()=>{render();};
    get('attempts').onchange=async e=>{
      if(e?.isTrusted!==true){render();return;}
      const value=number(get('attempts').value,null);
      if(!validAttempts(value)){feedback='挂单次数须为 1–20 的整数'+(cfg?'，未保存，托管仍使用上次已确认的 '+cfg.attempts+' 次':'');feedbackUntil=clock()+5000;render();return;}
      if(prefs)await savePrefs({attempts:value});render();
    };
    const changeSpeed=async (e,fromLoss=false)=>{
      if(e?.isTrusted===false)return;
      if(fromLoss?get('loss').disabled:get('speed').disabled){if(managedSpeed)managedLimit=null;render();return;}
      const state=session.state(),enabled=get('speed').checked;
      if(prefs&&cfg){const limit=number(get('loss').value,150000);if(enabled&&(!Number.isSafeInteger(limit)||limit<=0)){feedback='请填写有效的每日额外损失上限';feedbackUntil=clock()+5000;render();return;}if(!await savePrefs({speed:enabled,...(limit>0?{loss:limit}:{})})){render();return;}}
      if(fromLoss&&!enabled){render();return;}
      if(cfg?.post){render();return;} // Standing changes reconcile their own persisted jobs via session pulse.
      if(state?.canSetSpeed&&state.scope===latestStatus?.scope){
        const budget=number(get('budget').value,null),limit=number(get('loss').value,150000);
        if(get('budget').value!==''&&budget==null){feedback='请核对总费用上限';feedbackUntil=clock()+5000;render();return;}
        if(enabled&&(!Number.isSafeInteger(limit)||limit<=0)){feedback='请填写有效的额外损失上限';feedbackUntil=clock()+5000;managedLimit=null;render();return;}
        starting=true;try{if(!await session.setSpeedMode?.(enabled,budget,limit)){feedback='省时设置未生效，请核对损失及费用上限';feedbackUntil=clock()+5000;managedLimit=null;}}
        catch{feedback='省时设置暂未生效';feedbackUntil=clock()+5000;managedLimit=null;}finally{starting=false;render();}return;
      }
      if(managedSpeed){feedback='正在核对当前挂单，稍后可修改省时设置';feedbackUntil=clock()+3000;managedLimit=null;}
      render();
    };
    get('speed').onchange=e=>changeSpeed(e);get('loss').onchange=e=>changeSpeed(e,true);
    get('resume-once').onclick=async e=>{
      if(e?.isTrusted!==true||!shownRecovery||starting||restoring||writing||scopeRead?.()!==scope)return;
      const n=poll(false),st=session.state();
      if(shownRecovery!==recoveryKey(st,n)||interfaceIssue()||!guard(false)){render();return;}
      starting=true;try{if(!await session.resume?.()){feedback='当前未能恢复，请核对游戏状态后重试';feedbackUntil=clock()+5000;}}finally{starting=false;render();}
    };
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
    get('pause').onclick=e=>{if(e?.isTrusted!==false&&!get('pause').disabled)void Promise.resolve(session.pause()).finally(render);};
    get('open-native').onclick=e=>{if(e?.isTrusted!==false&&!get('open-native').disabled&&!interfaceIssue()){scanScope=scanAccount();scanUntil=clock()+10000;scanOpened=false;scanReason='';scanMessage='';read();at=clock();render();}};
    function todaySummary(account){
      if(!account||scope!==account)return null;const st=session.state(),same=st.scope===account,review=same&&st.phase==='blocked'&&typeof st.blocked==='string'&&!!st.blocked;
      return {scope:account,enabled:!!(cfg?.accept||cfg?.post),active:same&&st.active===true,pending:same&&!!st.pending,needsReview:review,reason:review?st.blocked.slice(0,120):''};
    }
    return {render(force=true){const st=session.watchState?.()||session.state();read(!!scanScope||!cfg?.accept&&!cfg?.post&&!st?.pending&&(!st?.active||session.state().appendAvailable),force);render();},renderState(){if(!loading)render();},tick,todaySummary,needsFullPlan(){const st=session.watchState?.()||session.state();return !cfg?.accept&&!cfg?.post&&(!st?.active||session.state().appendAvailable)&&!st?.pending&&!st?.working;},latestPlan(){return lastAutoPlan;},externalPrefs(id,value){if(!prefs||scope!==id||writing)return;try{installPrefs(checkedPrefs(value));prefError='';}catch{installPrefs(null);prefError='设置无法核实，自动操作已停止';}hints={};nextScan=0;lastScan=-Infinity;if(visible())render();}};
  }
  function checkBenefit(job,native,readPlan,orderId=null){
    if(!job?.recurring)return {ok:true};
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
  function validateJob(job,native,readPlan,context){
    if(!job||!native?.ready)return {wait:true,reason:'等待游戏数据'};
    const p=readPlan?.(job);if(!p?.complete||p.scope!==native.scope||p.day!==native.day)return {wait:true,reason:'正在更新库存'};
    const exact=o=>o?.uid===job.uid&&o.give===job.give&&o.receive===job.receive&&o.tier===job.tier&&o.fee===job.fee&&o.walletKey===job.walletKey;
    const instant=job.kind==='accept'||job.kind==='instant';
    const targets=instant?[]:p.targets.filter(t=>t.want===job.want).map(t=>({...t,options:t.options.filter(exact)})).filter(t=>t.options.length);
    const immediate=instant?(native.board||[]).filter(o=>exact(o)&&o.offerId===job.offerId&&o.want===job.want):[];
    const snap={...p,targets,immediate,offers:native.offers||p.offers,quotas:native.quotas||p.quotas,slots:native.slots??p.slots,wallets:{...p.wallets,...native.wallets}};
    const checked=root.PCG_TRADE_PLAN?.batch?.(snap,{budget:job.fee,maxSteps:1,allDex:!job.recurring,automatic:!!job.recurring});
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
    const nav=root.PCG_NATIVE_NAVIGATION,storage=root.chrome?.storage?.local,sessionFactory=root.PCG_TRADE_SESSION;
    if(!sessionFactory||!storage||!nav)return null;
    const key=scope=>'pcg.trade.instant.v1:'+encodeURIComponent(scope),legacy=scope=>'pcg.trade.session.v1:'+encodeURIComponent(scope);
    let ui,policyScope='',policyValue=null;
    const prefKey=id=>'pcg.trade.switches.v1:'+encodeURIComponent(id);
    const prefs={use(id,p){policyScope=id;policyValue=p;},async read(id){const k=prefKey(id);return (await storage.get(k))?.[k];},async write(id,p){await storage.set({[prefKey(id)]:p});const raw=await this.read(id);if(!raw)throw Error('设置未保存');const v=checkedPrefs(raw);if(Object.keys(p).some(k=>v[k]!==p[k]))throw Error('未保存');}};
    const session=sessionFactory.create({readNative:request=>nav.tradeStatus(request),arm:r=>nav.tradeArm(r),act:r=>nav.tradeAct(r),disarm:r=>nav.tradeDisarm(r),
      policy:id=>id===policyScope?policyValue:null,lock:options.lock,unlock:options.unlock,guard:options.guard,validate:(job,snapshot,context)=>validateJob(job,snapshot,j=>nav.tradePlan(j?.uid&&j.kind==='post'?{...j,automatic:!!job.recurring}:j?.automatic===true?j:{automatic:!!job.recurring}),context),
      validateBenefit:(job,snapshot,orderId)=>checkBenefit(job,snapshot,req=>nav.tradePlan(req),orderId),
      validateWithdraw:(job,snapshot,orderId,context)=>reviewWithdraw(job,snapshot,orderId,req=>nav.tradePlan(req),context),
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
    const waitKey=id=>'pcg.trade.market-wait.v1:'+encodeURIComponent(id);
    const waitStore={async read(id){const k=waitKey(id);return (await storage.get(k))?.[k];},async write(id,v){await storage.set({[waitKey(id)]:v});}};
    ui=bind($,{...options,prefs,waitStore,session,readStatus:request=>nav.tradeStatus({scanView:true,...request}),readFresh:req=>nav.tradePlan(req),scopeRead:()=>nav.liveScope?.(),open:scope=>{if(options.guard?.(false)===false)return {called:false,reason:'等待游戏操作结束，再扫描 NPC 订单'};if(!options.lock?.())return {called:false,reason:'其他功能正在操作，稍后自动扫描'};try{return nav.tradeAct({scope,kind:'open'});}finally{options.unlock?.();}}});
    root.chrome?.storage?.onChanged?.addListener((changes,area)=>{if(area!=='local'||!policyScope)return;const id=policyScope,key=prefKey(id);if(Object.hasOwn(changes,key))ui?.externalPrefs?.(id,changes[key].newValue);});
    return ui;
  }
  root.PCG_TRADE_AUTO_UI={markup,cards,jobMarkup,validateJob,checkBenefit,reviewWithdraw,bind,mount};
})(typeof window==='undefined'?globalThis:window);
