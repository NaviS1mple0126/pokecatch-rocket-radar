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
  function create({read,arm,act,disarm,planner,storage,guard=()=>false,waitReason=()=>'',lock=()=>false,unlock=()=>{},now=Date.now,status=()=>{}}){
    let spentBP=0;
    let phase='off',cfg=null,grant=null,pending=null,working=false,cancelled=false,blocked=null,retryAt=0,refusals=0,authorizedSnapshot=null;
    const key=s=>'pcg.nature.pending.v1:'+encodeURIComponent(s);
    function emit(text){status({phase,text,working,blocked,spentRainbow:cfg?.spentRainbow??0,spentFlavor:cfg?.spentFlavor??0});}
    async function get(scope){if(!validScope(scope)||!storage?.get)throw Error('授权存储不可用');return (await storage.get(key(scope)))?.[key(scope)]??null;}
    async function put(scope,value){if(!storage?.set)throw Error('授权存储不可用');await storage.set({[key(scope)]:value});if(!same(await get(scope),value))throw Error('操作记录写入核验失败');}
    function revoke(){const g=grant;grant=null;if(g)try{disarm(g.id);}catch{}}
    function finish(text,kind='stopped'){phase=kind;revoke();emit(text);}
    function snapshot(uid){try{return read(uid,Math.min(64,Math.max(0,(cfg?.maxRainbow??15)-(cfg?.spentRainbow??0))));}catch{return null;}}
    const readable=s=>s&&validScope(s.scope)&&s.sourceReady===true&&s.mon?.eligible===true&&Number.isSafeInteger(s.observedAt)&&s.observedAt<=now()&&now()-s.observedAt<=1500;
    const fresh=s=>readable(s)&&s.safe===true;
    const total=()=>((cfg?.maxRainbow??0)+(cfg?.maxFlavor??0));
    const spent=()=>((cfg?.spentRainbow??0)+(cfg?.spentFlavor??0));
    function waitText(s,own=false){
      if(!s?.sourceReady)return s?.unsafeReason||s?.reason||'等待游戏同步';
      if(!s.safe)return s.unsafeReason||'等待游戏操作完成';
      return waitReason(own)||'等待实时核对';
    }
    function pauseFor(s,text){retryAt=Math.max(retryAt,now()+250);emit(text||waitText(s));}
    const proof=s=>({scope:s.scope,observedAt:s.observedAt,sourceReady:s.sourceReady,safe:s.safe,mon:{uid:s.mon.uid,id:s.mon.id,baseId:s.mon.baseId,td:s.mon.td,taste:clone(s.mon.taste),eligible:s.mon.eligible},stock:clone(s.stock),...(s.shop?{shop:clone(s.shop)}:{})});
    const sameIndividual=(a,b)=>readable(a)&&a.scope===b?.scope&&a.mon.uid===b.mon?.uid&&a.mon.id===b.mon.id&&a.mon.baseId===b.mon.baseId&&a.mon.td===b.mon.td&&same(a.mon.taste,b.mon.taste);
    const sameState=(a,b)=>sameIndividual(a,b)&&same(a.stock,b.stock);
    const verified=(intent,before,after)=>{try{const verdict=planner.verify(intent,before,after,now());return verdict===true||verdict?.kind==='verified';}catch{return false;}};
    async function inspect(scope){
      const r=await get(scope);
      if(!r){blocked=null;return true;}
      if(!validRecord(r,scope)){blocked={scope,kind:'corrupt'};return false;}
      // After refresh never resume a prepared or sent action. A sent result may be
      // read-only verified; a prepared record could have been interrupted at commit.
      const after=snapshot(r.uid);
      if(r.stage==='sent'&&readable(after)&&verified(r.intent,r.before,after)){
        await put(scope,null);blocked=null;return true;
      }
      blocked={scope,uid:r.uid,kind:'pending',record:r};return false;
    }
    async function acknowledge(scope,confirmed){
      if(working||['running','waiting'].includes(phase)||confirmed!==true||blocked?.scope!==scope||blocked.kind!=='pending')return false;
      working=true;
      try{const current=await get(scope);if(!validRecord(current,scope)||!same(current,blocked.record))return false;
        const live=snapshot(current.uid);if(!fresh(live)||live.scope!==scope||!guard())return false;
        await put(scope,null);blocked=null;phase='off';emit('已解除记录保护，未补做任何操作；请重新选择计划');return true;
      }catch{emit('记录尚未解除，请核实扩展存储');return false;}
      finally{working=false;}
    }
    async function start(config,preview){
      if(working||['running','waiting'].includes(phase)||!validScope(config?.scope)||!validUid(config?.uid))return false;
      working=true;spentBP=0;cancelled=false;blocked=null;refusals=0;retryAt=0;cfg=clone({...config,spentRainbow:0,spentFlavor:0,enabled:true});
      try{
        if(!await inspect(cfg.scope)){finish('上次方块操作待核实，禁止自动重试');return false;}
        const s=snapshot(cfg.uid);
        if(cancelled||!sameState(s,preview)){finish('性格或库存已变化，请重新预演');return false;}
        cfg.id=s.mon.id;
        const proposal=planner.plan(cfg,{...s,safe:true},{now:now()}); // purely validate the displayed plan, not execution
        if(proposal?.kind==='done'){finish('已达目标，无需消耗方块','done');return true;}
        if(!flowKinds.includes(proposal?.kind)||!proposal.intent){finish(proposal?.reason||'当前计划未通过核实');return false;}
        authorizedSnapshot=proof(s);
        phase='waiting';
        if(fresh(s)&&guard(false))return activate(s);
        pauseFor(s);return true;
      }catch{finish('无法确认方块授权或持久记录，未自动喂食');return false;}
      finally{working=false;}
    }
    function activate(s){
      if(cancelled||!sameIndividual(s,authorizedSnapshot)){finish('精灵性格已变化，请重新预演');return false;}
      const a=arm(cfg);
      if(a?.retryable===true&&a?.called===false){pauseFor(s,a.reason||'等待原生授权');return true;}
      if(a?.ok!==true||!Number.isSafeInteger(a.grant)||!Number.isFinite(a.expires)||a.expires<=now()){finish(a?.reason||'原生授权未确认，未消耗方块');return false;}
      grant={id:a.grant,expires:a.expires};phase='running';retryAt=0;emit('开始喂食 '+spent()+'/'+total());return true;
    }
    async function clearUncalled(text){
      // This branch has conclusive knowledge that the native action was not entered.
      await put(cfg.scope,null);pending=null;
      if(cancelled){finish('已暂停，本次未喂食','off');return;}
      pauseFor(null,text);
    }
    async function pulse(){
      if(working||!['running','waiting'].includes(phase)||cancelled||now()<retryAt)return;
      working=true;let locked=false;
      try{
        if(phase==='waiting'){
          const s=snapshot(cfg.uid);if(s?.scope&&s.scope!==cfg.scope){finish('账号变化，已停止');return;}
          if(!fresh(s)||!guard(false)){pauseFor(s);return;}
          if(!activate(s)||phase!=='running')return;
        }
        if(!grant||grant.expires<=now()){finish('授权已过期，请重新确认');return;}
        const first=snapshot(cfg.uid);
        if(first?.scope&&first.scope!==cfg.scope){finish('账号已变化，已停止');return;}
        if(!fresh(first)||!guard(false)){pauseFor(first);return;}
        // Inventory gains/losses between verified actions are normal; replan with the
        // actual stock under the unchanged agreed budget and reserves.
        if(!sameIndividual(first,authorizedSnapshot)){finish('精灵性格已变化，请重新预演');return;}
        const proposal=planner.plan(cfg,first,{now:now()});
        if(proposal.kind==='done'){finish('已达成目标，停止喂食','done');return;}
        if(proposal.kind==='wait'){pauseFor(first,proposal.reason||'等待核实');return;}
        if(!flowKinds.includes(proposal.kind)||!proposal.intent){finish(proposal.reason||'计划无法核实');return;}
        // Hold the shared lock for this one verified operation only, never the whole plan.
        if(!guard(false)||!lock()){pauseFor(first,waitReason()||'等待其他操作');return;}locked=true;
        const old=await get(cfg.scope);if(old){blocked={scope:cfg.scope,kind:'pending',record:old};finish('发现未确认的方块操作，已停止');return;}
        if(cancelled){finish('已暂停，本次未喂食','off');return;}
        const current=snapshot(cfg.uid),check=planner.plan(cfg,current,{now:now()});
        if(!fresh(current)||!guard(true)||current.scope!==cfg.scope||!planner.sameAction(check.intent,proposal.intent)) {pauseFor(current,!fresh(current)||!guard(true)?waitText(current,true):'状态变化，重新核对');return;}
        const intent=check.intent;
        pending={v:1,scope:cfg.scope,uid:cfg.uid,stage:'prepared',intent:clone(intent),before:proof(current)};
        await put(cfg.scope,pending);
        if(cancelled||!guard(true)){await clearUncalled(waitReason(true)||'等待其他操作');return;}
        const live=snapshot(cfg.uid);
        // Re-read the exact pre-action state after the storage await; no action on stale inventory/monster.
        if(!fresh(live)||!sameState(live,current)||now()-intent.observedAt>1500){
          await clearUncalled('实时数据变化，重新核对');return;
        }
        pending={...pending,stage:'sent'};
        await put(cfg.scope,pending);
        if(cancelled||!guard(true)){await clearUncalled(waitReason(true)||'等待其他操作');return;}
        const last=snapshot(cfg.uid);if(!fresh(last)||!sameState(last,current)||now()-intent.observedAt>1500){await clearUncalled('实时数据变化，重新核对');return;}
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
        if(cancelled){finish('已暂停','off');return;}
        // Exact single-step proof already establishes the final state; don't wait for the next poll to mark done.
        if(planner.plan(cfg,{...after,safe:true},{now:now()}).kind==='done'){finish('已喂食完成','done');return;}
        emit(proposal.kind==='purchase'?'已购买方块，继续核对缺口':'正在喂食 '+spent()+'/'+total());
      }catch{
        if(pending){blocked={scope:cfg.scope,uid:cfg.uid,kind:'pending',record:pending};}
        finish('操作记录或结果待核实，已停止，禁止重复喂食');
      }finally{if(locked)unlock();working=false;}
    }
    function stop(){cancelled=true;if(!working)finish('已暂停','off');else emit('等待本次记录核实后暂停');}
    return {start,pulse,stop,inspect,acknowledge,state:()=>({phase,working,blocked,spentBP,spentRainbow:cfg?.spentRainbow??0,spentFlavor:cfg?.spentFlavor??0,cfg})};
  }
  root.PCG_NATURE_SESSION={create};if(typeof module==='object'&&module.exports)module.exports=root.PCG_NATURE_SESSION;
})(typeof window==='undefined'?globalThis:window);
