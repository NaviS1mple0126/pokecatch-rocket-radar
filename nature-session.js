// Explicit one-individual flavor-block authorization. Local journal precedes any native action.
(function(root){
  'use strict';
  const clone=x=>JSON.parse(JSON.stringify(x));
  const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  const same=(a,b)=>stable(a)===stable(b);
  const validScope=s=>typeof s==='string'&&s.length>0&&s.length<=128;
  const validUid=s=>typeof s==='string'&&s.length>0&&s.length<=128;
  const flowKinds=['rainbow','flavor','purchase'];
  const validRecord=(r,s)=>r&&r.v===1&&r.scope===s&&validUid(r.uid)&&r.intent?.scope===s&&r.intent?.uid===r.uid&&flowKinds.includes(r.intent.kind)&&r.before?.scope===s&&r.before?.mon?.uid===r.uid&&['prepared','sent'].includes(r.stage);
  function create({read,arm,act,disarm,planner,storage,coordinate=null,guard=()=>false,waitReason=()=>'',lock=()=>false,unlock=()=>{},now=Date.now,status=()=>{}}){
    let spentBP=0,startProof=null,result=null,authorizedForecast=[];
    let phase='off',cfg=null,grant=null,pending=null,working=false,cancelled=false,blocked=null,retryAt=0,refusals=0,authorizedSnapshot=null;
    const key=s=>'pcg.nature.pending.v1:'+encodeURIComponent(s);
    // Read-only receipts are separate from the authorization journal. They can never arm a plan.
    const historyKey=s=>'pcg.nature.history.v1:'+encodeURIComponent(s),historyLimit=20;
    const natural=n=>Number.isSafeInteger(n)&&n>=0;
    const goodRecord=r=>r&&validUid(r.uid)&&natural(r.at)&&natural(r.id)&&r.id>0&&natural(r.baseId)&&r.baseId>0&&natural(r.td)&&
      natural(r.spentBP)&&natural(r.quantity?.rainbow)&&natural(r.quantity?.flavor)&&r.quantity.rainbow+r.quantity.flavor>0&&
      planner.ORDER.includes(r.nature?.up)&&planner.ORDER.includes(r.nature?.dn)&&r.nature.up!==r.nature.dn&&
      [r.beforeMultipliers,r.afterMultipliers].every(v=>planner.ORDER.every(k=>Number.isFinite(v?.[k])&&v[k]>=0&&v[k]<=2));
    async function history(scope){
      if(!validScope(scope)||!storage?.get)return [];
      const k=historyKey(scope),data=(await storage.get(k))?.[k];
      return data?.v===1&&data.scope===scope&&Array.isArray(data.rows)?data.rows.slice(0,historyLimit).filter(goodRecord).map(clone):[];
    }
    async function complete(after){
      const actual=planner.natureOf(after.mon.taste);
      if(!actual||!spent()||!startProof||after.scope!==cfg.scope||after.mon.uid!==cfg.uid){finish('已达目标，无新增培养记录','done');return;}
      result={at:after.observedAt,uid:cfg.uid,id:after.mon.id,baseId:after.mon.baseId,td:after.mon.td,nature:{up:actual.up,dn:actual.dn},
        beforeMultipliers:planner.multipliers(startProof.mon.taste),afterMultipliers:planner.multipliers(after.mon.taste),
        quantity:{rainbow:cfg.spentRainbow,flavor:cfg.spentFlavor},spentBP};
      // History is informational. Its failure must not resurrect a confirmed native action.
      try{const rows=await history(cfg.scope);
        await storage.set({[historyKey(cfg.scope)]:{v:1,scope:cfg.scope,rows:[result,...rows].slice(0,historyLimit)}});
      }catch{finish('培养已完成，本地历史未保存','done');return;}
      finish('已喂食完成','done');
    }
    function emit(text){status({phase,text,working,blocked,spentRainbow:cfg?.spentRainbow??0,spentFlavor:cfg?.spentFlavor??0});}
    async function get(scope){if(coordinate?.alive(scope))return coordinate.load(scope);if(!validScope(scope)||!storage?.get)throw Error('授权存储不可用');return (await storage.get(key(scope)))?.[key(scope)]??null;}
    async function put(scope,value){if(coordinate){await coordinate.save(scope,value);return;}if(!storage?.set)throw Error('授权存储不可用');await storage.set({[key(scope)]:value});if(!same(await get(scope),value))throw Error('操作记录写入核验失败');}
    async function transaction(scope,fn,wait){
      if(!coordinate)return fn();let entered=false;
      const r=await coordinate.run(scope,async()=>{entered=true;return fn();});
      if(r.acquired)return r.value;if(entered)throw Error(r.reason);return wait?.(r.reason);
    }
    function revoke(){const g=grant;grant=null;if(g)try{disarm(g.id);}catch{}}
    function finish(text,kind='stopped'){phase=kind;revoke();emit(text);}
    function snapshot(uid){try{return read(uid,Math.min(64,Math.max(0,(cfg?.maxRainbow??15)-(cfg?.spentRainbow??0))));}catch{return null;}}
    const readable=s=>s&&validScope(s.scope)&&s.sourceReady===true&&s.mon?.eligible===true&&Number.isSafeInteger(s.observedAt)&&s.observedAt<=now()&&now()-s.observedAt<=1500;
    const fresh=s=>readable(s)&&s.safe===true;
    const total=()=>((cfg?.maxRainbow??0)+(cfg?.maxFlavor??0));
    const spent=()=>((cfg?.spentRainbow??0)+(cfg?.spentFlavor??0));
    function waitText(s,own=false,lease){
      if(!s?.sourceReady)return s?.unsafeReason||s?.reason||'等待游戏同步';
      if(!s.safe)return s.unsafeReason||'等待游戏操作完成';
      return waitReason(own,lease)||'等待实时核对';
    }
    function pauseFor(s,text){retryAt=Math.max(retryAt,now()+250);emit(text||waitText(s));}
    const proof=s=>({scope:s.scope,observedAt:s.observedAt,sourceReady:s.sourceReady,safe:s.safe,mon:{uid:s.mon.uid,id:s.mon.id,baseId:s.mon.baseId,td:s.mon.td,...(s.mon.location?{location:s.mon.location}:{}),taste:clone(s.mon.taste),eligible:s.mon.eligible},stock:clone(s.stock),...(s.shop?{shop:clone(s.shop)}:{})});
    const sameIndividual=(a,b)=>readable(a)&&a.scope===b?.scope&&a.mon.uid===b.mon?.uid&&a.mon.id===b.mon.id&&a.mon.baseId===b.mon.baseId&&a.mon.td===b.mon.td&&a.mon.location===b.mon.location&&same(a.mon.taste,b.mon.taste);
    const sameState=(a,b)=>sameIndividual(a,b)&&same(a.stock,b.stock);
    // Bind stocks that determine the agreed recipe even when no purchase was required.
    // External changes to a different color cannot change that recipe. Own proved steps
    // update authorizedSnapshot; anything else affecting its remaining cost requires consent again.
    const sameQuote=(a,b)=>{
      const items=[];
      if(cfg.allowRainbow&&cfg.spentRainbow<cfg.maxRainbow)items.push(planner.RAINBOW);
      if(cfg.allowFlavor&&cfg.spentFlavor<cfg.maxFlavor)items.push(planner.ITEM[cfg.target?.topUpStat??cfg.target?.up]);
      return items.every(k=>a?.stock?.[k]===b?.stock?.[k])&&Object.keys(cfg?.purchaseCaps||{}).filter(k=>cfg.purchaseCaps[k]>0).every(k=>
        a?.shop?.bp===b?.shop?.bp&&a?.shop?.prices?.[k]===b?.shop?.prices?.[k]);
    };
    // Retain the exact displayed forecast, not merely the first action or the final disliked stat.
    // Native post-action snapshots carry horizon=0, so never replace this authorization with them.
    function sameForecast(s,expected,remaining){
      if(remaining===0)return true;
      return Number.isSafeInteger(remaining)&&remaining>0&&Array.isArray(expected)&&Array.isArray(s?.forecast)&&
        expected.length>=remaining&&s.forecast.length>=remaining&&same(s.forecast.slice(0,remaining),expected.slice(0,remaining));
    }
    const authorizedSequence=s=>sameForecast(s,authorizedForecast.slice(cfg.spentRainbow),cfg.maxRainbow-cfg.spentRainbow);
    // Identity or the protected quote can invalidate an armed offer even while awaiting storage.
    // Generic source outages wait; a live signal that this UID left its eligible location cannot later re-arm itself.
    const invalidated=s=>s?.scope&&s.scope!==cfg.scope||s?.sourceReady===true&&s.selectionUnavailable===true||
      readable(s)&&(!sameIndividual(s,authorizedSnapshot)||!sameQuote(s,authorizedSnapshot)||!authorizedSequence(s));
    const changed='个体、位置、库存、预测或购买费用已变化，请重新预演';
    const verified=(intent,before,after)=>{try{const verdict=planner.verify(intent,before,after,now());return verdict===true||verdict?.kind==='verified';}catch{return false;}};
    let reviewSeq=0;
    function readBlock(r,scope){
      if(!r)return null;
      if(!validRecord(r,scope))return {scope,kind:'corrupt'};
      return {scope,uid:r.uid,kind:'pending',record:r};
    }
    async function inspect(scope){
      blocked=readBlock(await get(scope),scope);return !blocked;
    }
    // UI may check a newly visible account for a stale journal. Read-only:
    // neither a verified-looking result nor opening the screen clears the old record.
    async function review(scope){
      const seq=++reviewSeq;if(!validScope(scope)||working||['waiting','running'].includes(phase))return false;
      try{const r=await get(scope);if(seq!==reviewSeq||working||['waiting','running'].includes(phase))return false;
        blocked=readBlock(r,scope);return true;
      }catch{return false;}
    }
    async function acknowledge(scope,confirmed){
      if(working||['running','waiting'].includes(phase)||confirmed!==true||blocked?.scope!==scope||blocked.kind!=='pending')return false;
      working=true;
      try{return await transaction(scope,async()=>{const current=await get(scope);if(!validRecord(current,scope)||!same(current,blocked.record))return false;
        const live=snapshot(current.uid);if(!fresh(live)||live.scope!==scope||!guard())return false;
        await put(scope,null);blocked=null;phase='off';emit('已解除记录保护，未补做任何操作；请重新选择计划');return true;},()=>false);
      }catch{emit('记录尚未解除，请核实扩展存储');return false;}
      finally{working=false;}
    }
    async function start(config,preview){
      if(working||['running','waiting'].includes(phase)||!validScope(config?.scope)||!validUid(config?.uid))return false;
      ++reviewSeq;working=true;spentBP=0;startProof=result=null;authorizedForecast=[];cancelled=false;blocked=null;refusals=0;retryAt=0;cfg=clone({...config,spentRainbow:0,spentFlavor:0,enabled:true});
      try{
        if(!await inspect(cfg.scope)){finish('上次方块操作待核实，禁止自动重试');return false;}
        const s=snapshot(cfg.uid);
        if(cancelled||!sameState(s,preview)||!sameQuote(s,preview)||!sameForecast(s,preview?.forecast,cfg.maxRainbow)){finish('性格、库存、预测或购买费用已变化，请重新预演');return false;}
        cfg.id=s.mon.id;
        const proposal=planner.plan(cfg,{...s,safe:true},{now:now()}); // purely validate the displayed plan, not execution
        if(proposal?.kind==='done'){finish('已达目标，无需消耗方块','done');return true;}
        if(!flowKinds.includes(proposal?.kind)||!proposal.intent){finish(proposal?.reason||'当前计划未通过核实');return false;}
        startProof=authorizedSnapshot=proof(s);
        authorizedForecast=cfg.maxRainbow>0?clone(preview.forecast.slice(0,cfg.maxRainbow)):[];
        phase='waiting';
        if(fresh(s)&&guard(false))return activate(s);
        pauseFor(s);return true;
      }catch{finish('无法确认方块授权或持久记录，未自动喂食');return false;}
      finally{working=false;}
    }
    function activate(s){
      if(cancelled||!sameIndividual(s,authorizedSnapshot)||!sameQuote(s,authorizedSnapshot)||!authorizedSequence(s)){finish(changed);return false;}
      const a=arm(cfg);
      if(a?.retryable===true&&a?.called===false){pauseFor(s,a.reason||'等待原生授权');return true;}
      if(a?.ok!==true||!Number.isSafeInteger(a.grant)||!Number.isFinite(a.expires)||a.expires<=now()){finish(a?.reason||'原生授权未确认，未消耗方块');return false;}
      grant={id:a.grant,expires:a.expires};phase='running';retryAt=0;emit('开始喂食 '+spent()+'/'+total());return true;
    }
    async function clearUncalled(text,stopNow=false){
      // This branch has conclusive knowledge that the native action was not entered.
      await put(cfg.scope,null);pending=null;
      if(cancelled){finish('已暂停，本次未喂食','off');return;}
      if(stopNow){finish(text);return;}pauseFor(null,text);
    }
    async function pulse(){
      if(working||!['running','waiting'].includes(phase)||cancelled||now()<retryAt)return;
      working=true;let locked=false;
      try{
        if(phase==='waiting'){
          const s=snapshot(cfg.uid);if(s?.scope&&s.scope!==cfg.scope){finish('账号变化，已停止');return;}
          if(invalidated(s)){finish(changed);return;}
          if(!fresh(s)||!guard(false)){pauseFor(s);return;}
          if(!activate(s)||phase!=='running')return;
        }
        if(!grant||grant.expires<=now()){finish('授权已过期，请重新确认');return;}
        const first=snapshot(cfg.uid);
        if(first?.scope&&first.scope!==cfg.scope){finish('账号已变化，已停止');return;}
        if(invalidated(first)){finish(changed);return;}
        if(!fresh(first)||!guard(false)){pauseFor(first);return;}
        // Unrelated-color inventory changes between verified steps do not alter authorization.
        const proposal=planner.plan(cfg,first,{now:now()});
        if(proposal.kind==='done'){finish('已达成目标，停止喂食','done');return;}
        if(proposal.kind==='wait'){pauseFor(first,proposal.reason||'等待核实');return;}
        if(!flowKinds.includes(proposal.kind)||!proposal.intent){finish(proposal.reason||'计划无法核实');return;}
        // Hold the shared lock for this one verified operation only, never the whole plan.
        await transaction(cfg.scope,async()=>{
        if(!guard(false)||!(locked=lock(cfg.scope))){pauseFor(first,waitReason()||'等待其他操作');return;}
        const old=await get(cfg.scope);if(old){blocked={scope:cfg.scope,kind:'pending',record:old};finish('发现未确认的方块操作，已停止');return;}
        if(cancelled){finish('已暂停，本次未喂食','off');return;}
        const current=snapshot(cfg.uid);if(invalidated(current)){finish(changed);return;}
        const check=planner.plan(cfg,current,{now:now()});
        if(!fresh(current)||!guard(true,locked)||current.scope!==cfg.scope||!planner.sameAction(check.intent,proposal.intent)) {pauseFor(current,!fresh(current)||!guard(true,locked)?waitText(current,true,locked):'状态变化，重新核对');return;}
        const intent=check.intent;
        pending={v:1,scope:cfg.scope,uid:cfg.uid,stage:'prepared',intent:clone(intent),before:proof(current)};
        await put(cfg.scope,pending);
        if(cancelled||!guard(true,locked)){await clearUncalled(waitReason(true,locked)||'等待其他操作');return;}
        const live=snapshot(cfg.uid);if(invalidated(live)){await clearUncalled(changed,true);return;}
        // Re-read the exact pre-action state after the storage await; no action on stale inventory/monster.
        if(!fresh(live)||!sameState(live,current)||!sameQuote(live,current)||now()-intent.observedAt>1500){
          await clearUncalled('实时数据变化，重新核对');return;
        }
        pending={...pending,stage:'sent'};
        await put(cfg.scope,pending);
        if(cancelled||!guard(true,locked)){await clearUncalled(waitReason(true,locked)||'等待其他操作');return;}
        const last=snapshot(cfg.uid);if(invalidated(last)){await clearUncalled(changed,true);return;}if(!fresh(last)||!sameState(last,current)||!sameQuote(last,current)||now()-intent.observedAt>1500){await clearUncalled('实时数据变化，重新核对');return;}
        if(coordinate&&!coordinate.alive(cfg.scope))throw Error('后台凭证失效');
        const response=act(intent,grant.id);
        if(response?.called===false){
          // Native explicitly attests zero mutation; never retry uncertain outcomes.
          await put(cfg.scope,null);pending=null;
          if(cancelled){finish('已暂停，本次未喂食','off');return;}
          if(response.retryable===true){refusals=Math.min(3,refusals+1);retryAt=now()+(refusals<3?250:1200);emit(response.reason||'等待游戏操作');return;}
          finish(response.reason||'原生操作未执行，已停止');return;
        }
        let after=response?.after||snapshot(cfg.uid);
        if(response?.called===true&&response.ok===true&&after?.observedAt<=intent.observedAt){await new Promise(resolve=>setTimeout(resolve,10));after=snapshot(cfg.uid);}
        if(response?.called!==true||response.ok!==true||response.uid!==intent.uid||response.item!==intent.item||!verified(intent,current,after)){
          blocked={scope:cfg.scope,uid:cfg.uid,kind:'pending',record:pending};finish(intent.kind==='purchase'?'方块购买结果无法确认，已停止，禁止重复购买':'方块消耗或性格结果无法确认，已停止，禁止重复喂食');return;
        }
        await put(cfg.scope,null);pending=null;authorizedSnapshot=proof(after);refusals=0;retryAt=now()+150;
        if(proposal.kind==='purchase'){spentBP+=intent.cost;cfg.purchaseCaps[intent.item]-=intent.quantity;emit('已购买缺少的方块，继续喂食');}else if(proposal.kind==='rainbow')cfg.spentRainbow++;else cfg.spentFlavor++;
        // Exact single-step proof already establishes the final state; don't wait for the next poll to mark done.
        if(planner.plan(cfg,{...after,safe:true},{now:now()}).kind==='done'){await complete(after);return;}
        if(cancelled){finish('已暂停','off');return;}
        emit(proposal.kind==='purchase'?'已购买方块，继续核对缺口':'正在喂食 '+spent()+'/'+total());
        },reason=>pauseFor(null,reason));
      }catch{
        if(pending){blocked={scope:cfg.scope,uid:cfg.uid,kind:'pending',record:pending};}
        finish('操作记录或结果待核实，已停止，禁止重复喂食');
      }finally{if(locked)unlock(locked);working=false;}
    }
    function stop(){cancelled=true;if(!working)finish('已暂停','off');else emit('等待本次记录核实后暂停');}
    return {start,pulse,stop,inspect:review,review,acknowledge,history,state:()=>({phase,working,blocked,result:result&&clone(result),spentBP,spentRainbow:cfg?.spentRainbow??0,spentFlavor:cfg?.spentFlavor??0,cfg})};
  }
  root.PCG_NATURE_SESSION={create,validRecord};if(typeof module==='object'&&module.exports)module.exports=root.PCG_NATURE_SESSION;
})(typeof window==='undefined'?globalThis:window);
