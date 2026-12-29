// Explicit one-individual authorization. Persist pending intent before native call;
// any unresolved result blocks future cooking until the player reviews in-game.
(function(root){
  'use strict';
  const P0=root.PCG_CANDY_PLANNER||(typeof module==='object'&&module.exports?require('./candy-planner.js'):null);
  function validNativeQuote(q,scope){
    const p=P0,m=q?.before?.mon,stock=p?.counts(q?.before?.stock),use=p?.counts(q?.use),reserve=p?.counts(q?.reserve);
    return !!(q&&q.scope===scope&&typeof q.uid==='string'&&q.uid.length>0&&q.uid.length<=128&&m?.uid===q.uid&&p.nat(m.id)&&m.id>0&&typeof m.shiny==='boolean'&&p.nat(m.level)&&m.level>=1&&m.level<100&&p.nat(m.xp)&&p.nat(q.target)&&q.target>m.level&&q.target<=100&&stock&&use&&reserve&&
      typeof q.policy?.bigFirst==='boolean'&&typeof q.policy?.rare==='boolean'&&p.totalUse(use)>0&&p.ITEMS.every(k=>use[k]<=999&&use[k]<=Math.max(0,stock[k]-reserve[k]))&&(q.policy.rare||use[p.RARE]===0));
  }
  function validRecord(r,scope){
    if(r?.v===3)return r.scope===scope&&r.uid===r.quote?.uid&&P0.nat(r.at)&&validNativeQuote(r.quote,scope);
    const p=P0,base=r&&p&&r.scope===scope&&r.before?.scope===scope&&r.uid===r.before?.mon?.uid&&p.valid(r.before)&&p.nat(r.at);
    if(!base)return false;
    if(r.v===1)return p.ITEMS.includes(r.key)&&p.nat(r.count)&&r.count>0&&r.count<=p.BATCH_LIMIT;
    const use=r.v===2&&p.counts(r.recipe);return !!use&&p.totalUse(use)>0&&p.totalUse(use)<=p.RECIPE_LIMIT;
  }
  function create({read,arm,act,disarm,storage,coordinate=null,guard=()=>false,waitReason=()=>'',lock=()=>false,unlock=()=>{},clock=Date.now,batchSize=1,wholeRecipe=false,status=()=>{},planner=root.PCG_CANDY_PLANNER}){
    const WAIT_MS=45000;let phase='off',cfg=null,grant=null,working=false,stopped=false,pending=null,blocked=null,nextAt=0,reviewId=0,lastNotice='',cancelApproval=null;
    const key=s=>'pcg.candy.pending.v1:'+encodeURIComponent(s),P=planner,copy=x=>JSON.parse(JSON.stringify(x));
    const emit=text=>{const k=JSON.stringify([phase,text,blocked?.scope,cfg?.spent]);if(k===lastNotice)return;lastNotice=k;status({phase,text,working,blocked,spent:cfg?.spent??{}});};
    const fresh=s=>P.valid(s)&&s.sourceReady===true&&Number.isSafeInteger(s.observedAt)&&s.observedAt<=clock()&&clock()-s.observedAt<=1500;
    const readNow=(gateOnly=false)=>{try{return read({scope:cfg.scope,uid:cfg.uid,...(gateOnly?{gateOnly:true}:{})});}catch{return null;}};
    async function get(scope){if(coordinate?.alive(scope))return coordinate.load(scope);if(!storage?.get)throw Error('本地记录不可用');return (await storage.get(key(scope)))?.[key(scope)]??null;}
    async function put(scope,v){if(coordinate){await coordinate.save(scope,v);return;}if(!storage?.set)throw Error('本地记录不可用');await storage.set({[key(scope)]:v});if(!P.eq(await get(scope),v))throw Error('本地记录核验失败');}
    async function transaction(scope,fn,wait){
      if(!coordinate)return fn();let entered=false;
      const r=await coordinate.run(scope,async()=>{entered=true;return fn();});
      if(r.acquired)return r.value;if(entered)throw Error(r.reason);return wait?.(r.reason);
    }
    function revoke(){const g=grant;grant=null;if(g)try{disarm(g.id);}catch{}}
    function end(text,kind='stopped'){revoke();phase=kind;emit(text);}
    async function review(scope){
      if(working||['running','waiting'].includes(phase))return blocked;
      const id=++reviewId;try{const old=await get(scope);if(id!==reviewId)return blocked;blocked=old?{scope,record:old}:null;emit(old?'上次糖果操作待核实，请先在游戏中确认':'');}
      catch{if(id!==reviewId)return blocked;blocked={scope,record:null};emit('本地操作记录不可读，暂不能开始');}
      return blocked;
    }
    async function clear(scope,confirmed){
      if(!confirmed||!blocked||blocked.scope!==scope||working||['running','waiting'].includes(phase))return false;
      working=true;try{return await transaction(scope,async()=>{const found=await get(scope);if(!P.eq(found,blocked.record))return false;await put(scope,null);blocked=null;end('已解除待核实保护，请重新选择方案','off');return true;},()=>false);}catch{return false;}finally{working=false;}
    }
    async function start(snapshot,options,recipe){
      if(working||['running','waiting'].includes(phase)||!fresh(snapshot)||(!snapshot.safe&&!snapshot.waitable))return false;const expected=P.plan(snapshot,options);if(!expected||!P.eq(expected.use,recipe)||!Object.values(recipe).some(n=>n>0))return false;
      working=true;stopped=false;let ok=false;++reviewId;
      cfg={scope:snapshot.scope,uid:snapshot.mon.uid,before:copy(snapshot),options:copy(options),armOptions:copy(options),remaining:copy(recipe),initialUse:copy(recipe),initialEnd:expected.end,adjusted:false,idleDeadline:clock()+WAIT_MS,spent:Object.fromEntries(P.ITEMS.map(k=>[k,0]))};
      try{
        const old=await get(cfg.scope);if(old){blocked={scope:cfg.scope,record:old};end('上次结果待核实，未开始');return false;}
        blocked=null;const s=readNow();
        if(stopped||!fresh(s)||(!s.safe&&!s.waitable)){end('方案或现场已变化，请重新确认');return false;}
        phase='waiting';if(!reconcileWaiting(s))return phase==='done';
        cfg.before=s;nextAt=0;ok=true;emit('已确认报价，等待安全时机（最多45秒）');
        if(s.safe&&guard(false))ok=tryArm(s);
      }catch{end('授权或存储核验失败，未喂食');}
      finally{working=false;}
      return ok;
    }
    // Before a grant or after a fully verified batch releases its old grant: natural progress may reduce the agreed cost.
    // Compare invariant identity/economy and overlapping level-cost table, then
    // re-run the unchanged strategy within the ORIGINAL per-item authorized caps.
    function reconcileWaiting(s){
      const before=cfg.before;if(P.same(s,before))return true;
      const a=before.mon,b=s?.mon;
      const compatible=phase==='waiting'&&!grant&&fresh(s)&&a.location==='team'&&s.scope===before.scope&&s.build===before.build&&s.region===before.region&&
        ['uid','id','rank','cap','location','shiny'].every(k=>a[k]===b?.[k])&&P.eq(before.stock,s.stock)&&P.eq(before.values,s.values)&&
        b.level>=a.level&&(b.level>a.level||b.xp>=a.xp)&&P.eq(before.costs.slice(b.level),s.costs.slice(b.level));
      if(!compatible){end('等待期间账号、精灵或库存已变化，请重新确认');return false;}
      if(b.level>=cfg.initialEnd){cfg.before=s;end(P.ITEMS.some(k=>cfg.spent[k]>0)?'战斗已自然达到确认目标，已核实用量保留，不再喂糖':'战斗已自然达到确认目标，本次没有消耗糖果','done');return false;}
      const constrained={...cfg.options,target:cfg.initialEnd},q=P.plan(s,constrained);
      if(!q||q.end!==cfg.initialEnd||!P.ITEMS.every(k=>P.nat(q.use[k])&&q.use[k]<=cfg.initialUse[k]-cfg.spent[k]&&q.use[k]<=cfg.remaining[k])||!Object.values(q.use).some(n=>n>0)){
        end('自然经验已变化，新的配方不在原确认用量内，请重新确认');return false;
      }
      cfg.adjusted=true;cfg.before=s;cfg.armOptions=constrained;cfg.remaining=copy(q.use);emit('已核实自然获得的经验，按原确认用量上限重新预算');return true;
    }
    function tryArm(s){
      if(stopped||clock()>=cfg.idleDeadline){end('等待已取消或超时，请重新确认','paused');return false;}
      if(!fresh(s)){end('实时状态暂不可核实，请重新确认');return false;}if(!reconcileWaiting(s))return false;
      if(!s.safe||!guard(false))return true;
      const reply=arm({scope:cfg.scope,uid:cfg.uid,snapshot:s,options:cfg.armOptions,use:cfg.remaining,wholeRecipe});
      if(!reply?.ok||!Number.isSafeInteger(reply.grant)||!Number.isSafeInteger(reply.expires)||reply.expires<=clock()){end(reply?.reason||'原生糖果授权未确认');return false;}
      grant={id:reply.grant,expires:reply.expires,maxRecipe:wholeRecipe&&P.nat(reply.maxRecipe)?Math.min(P.RECIPE_LIMIT,reply.maxRecipe):0,maxBatch:Math.max(1,Math.min(P.BATCH_LIMIT,Number.isSafeInteger(batchSize)?batchSize:1,Number.isSafeInteger(reply.maxBatch)?reply.maxBatch:1))};cfg.before=s;phase='running';nextAt=0;emit(cfg.adjusted?'已计入自然获得经验，使用不超过原确认数量的方案开始培养':'已确认，开始培养');return true;
    }
    function waitMore(reason){nextAt=clock()+150;emit((reason||'等待安全时机')+' · 可随时取消');}
    function stop(){
      stopped=true;cancelApproval?.();
      if(!working)end('已暂停；已确认消耗保留','paused');
      else emit('等待本次核实后暂停');
    }
    // 未知构建只批准明确的原生 UI 报价；复用原糖果协调、账本与恢复入口。
    // 旧直接调用及整配方保持同步逻辑，不改变既有验证和快速路径。
    async function runNative(input,api,approve,expected=null){
      if(working||['running','waiting'].includes(phase)||typeof api!=='function'||!input?.scope||!input.uid||!P.counts(input.reserve)||typeof approve!=='function')return false;
      working=true;stopped=false;++reviewId;let lease=false,token=null,sent=false,success=false;
      cfg={scope:input.scope,uid:input.uid,before:null,spent:Object.fromEntries(P.ITEMS.map(k=>[k,0]))};phase='waiting';emit('正在核实原生最大培养方案');
      const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      const alive=()=>!stopped&&guard(true,lease)&&(!coordinate||coordinate.alive(cfg.scope));
      try{await transaction(cfg.scope,async()=>{
        if(!guard(false)||!(lease=lock(cfg.scope))){end('等待其他操作完成，未喂食');return;}
        const old=await get(cfg.scope);if(old){blocked={scope:cfg.scope,record:old};end('上次糖果操作结果待核实');return;}
        blocked=null;if(!alive()){end('原生操作已取消');return;}
        const opened=api('Begin',{input});if(!opened?.ok||!P.nat(opened.token)){end(opened?.reason||'原生详情未核实，未喂食');return;}token=opened.token;
        let reply;for(let i=0;i<60&&alive();i++){reply=api('Step',{token});if(reply?.ok||reply?.called===false||!reply?.pending)break;await sleep(100);}
        const q=reply?.quote;if(!alive()||!reply?.ok||!validNativeQuote(q,cfg.scope)||q.uid!==cfg.uid||!P.eq(q.reserve,input.reserve)||!P.eq(q.policy,input.policy)){
          end(reply?.reason||'原生配方未精确核实，未喂食；可在游戏中手动查看');return;}
        cfg.nativeQuote=copy(q);cfg.before={scope:q.scope,...q.before};cfg.initialEnd=q.target;cfg.options={target:q.target};cfg.remaining={...q.use};
        // 原玩家已确认的完整目标/配方完全相同时，不重复确认。
        const same=expected&&expected.target===q.target&&P.eq(expected.use,q.use)&&P.eq(expected.before,q.before);
        if(!same){
          emit('请确认实际原生用糖数量与目标等级');let timer;
          try{const accepted=await Promise.race([Promise.resolve().then(()=>approve(q)),new Promise(resolve=>{cancelApproval=()=>resolve(false);timer=setTimeout(()=>resolve(false),30000);})]);
            if(accepted!==true||!alive()){end('已取消或原生方案已失效，未喂食','paused');return;}
          }finally{clearTimeout(timer);cancelApproval=null;}
        }
        if(!alive()){end('原生操作已取消，未喂食');return;}
        pending={v:3,scope:cfg.scope,uid:cfg.uid,quote:copy(q),at:clock()};await put(cfg.scope,pending);
        if(!alive()){await put(cfg.scope,null);pending=null;end('已取消，未调用原生培养','paused');return;}
        // commit 同步重查实际 DOM、目标、配方及本地保存，再点一次原生确认。
        phase='running';emit('正在确认实际原生培养与本地保存');sent=true;
        let result=api('Commit',{token,quote:q});
        if(result?.available===true&&result.called===false){await put(cfg.scope,null);pending=null;sent=false;end(result.reason||'明确未调用，请重新确认');return;}
        if(result?.called===true)for(let i=0;i<160&&result.pending;i++){await sleep(100);result=api('Poll',{token});}
        const after=result?.after,used=P.counts(result?.verifiedUse),mon=after?.mon,oldMon=q.before.mon;
        const verified=result?.called===true&&result.ok===true&&after?.scope===q.scope&&mon?.uid===q.uid&&mon.id===oldMon.id&&mon.shiny===oldMon.shiny&&mon.level===q.target&&P.nat(mon.xp)&&used&&P.eq(used,q.use)&&P.counts(after.stock)&&P.ITEMS.every(k=>q.before.stock[k]-after.stock[k]===used[k]);
        if(!verified||coordinate&&!coordinate.alive(cfg.scope)){blocked={scope:cfg.scope,record:pending};end(result?.reason||'原生培养结果待核实，禁止重试');return;}
        cfg.before=after;cfg.spent=used;cfg.remaining=Object.fromEntries(P.ITEMS.map(k=>[k,0]));await put(cfg.scope,null);pending=null;success=true;end('已核实原生培养及本地保存','done');
      },reason=>end(reason||'未取得原生操作协调，未喂食'));}catch{if(pending)blocked={scope:cfg.scope,record:pending};end(sent?'原生培养或记录结果待核实，禁止重试':'原生方案或记录无法核实，未喂食');}
      finally{cancelApproval=null;if(token!=null)try{api('Cancel',{token});}catch{}if(lease)unlock(lease);working=false;}
      return success;
    }
    async function pulse(){
      if(!['running','waiting'].includes(phase)||working||clock()<nextAt)return;
      if(stopped||clock()>=cfg.idleDeadline)return end(stopped?'已暂停':'等待安全时机超时，请重新确认','paused');
      // Waiting confers no native grant. Cheap gate polling can spot short battle
      // gaps; the exact quote is always re-read before any arm or action.
      if(phase==='waiting'){
        if(!guard(false)){waitMore(waitReason(false));return;}
        const gate=readNow(true);
        if(!gate?.sourceReady||gate.scope!==cfg.scope||gate.build!==cfg.before.build){end('等待期间账号或游戏版本已变化，请重新确认');return;}
        if(!gate.safe){if(gate.waitable){waitMore(gate.reason);return;}end(gate.reason||'现场条件已变化，请重新确认');return;}
        const live=readNow();if(!fresh(live)){end('实时状态暂不可核实，请重新确认');return;}if(!reconcileWaiting(live))return;
        if(!live.safe){if(live.waitable){waitMore(live.reason);return;}end(live.reason||'现场条件已变化，请重新确认');return;}
        if(!tryArm(live)||phase!=='running')return;
      }
      const key=P.ITEMS.find(k=>cfg.remaining[k]>0);
      if(stopped||!key||!grant||grant.expires<=clock())return end(stopped?'已暂停':!key?'本次培养完成':'授权已过期，请重新确认',!key?'done':'paused');
      if(!guard(false)){waitMore(waitReason(false));return;}
      const gate=readNow(true);
      if(!gate?.sourceReady||gate.scope!==cfg.scope||gate.build!==cfg.before.build)return end('账号或游戏版本已变化，请重新确认');
      if(!gate.safe){if(gate.waitable){waitMore(gate.reason);return;}return end(gate.reason||'现场条件已变化，请重新确认');}
      const s=readNow();
      if(!fresh(s))return end('实时状态暂不可核实；请重新确认');
      if(!P.same(s,cfg.before)){
        // Re-arm only after a proved batch was completely journaled and no
        // unresolved operation remains. Never extend per-item authority.
        if(pending||blocked||!grant.maxRecipe&&(grant.maxBatch<=1||!P.ITEMS.some(k=>cfg.spent[k]>0)))
          return end('账号、精灵、经验、等级上限或库存已变化；请重新确认');
        revoke();phase='waiting';
        if(!reconcileWaiting(s)||!tryArm(s)||phase!=='running')return;
        // Recomputed denomination/order may differ only within the narrower cap.
        // Enter the normal fresh read/lock path on the next pulse.
        return;
      }
      if(!s.safe||!guard(false)){if(s.waitable||s.safe){waitMore(s.reason||waitReason(false));return;}return end(s.reason||'现场条件已变化，请重新确认');}
      working=true;let held=false,sent=false;
      try{await transaction(cfg.scope,async()=>{
        if(stopped||!guard(false)||!(held=lock(cfg.scope))){if(stopped)end('已暂停','paused');else waitMore(waitReason(false));return;}
        const previous=await get(cfg.scope);if(previous){blocked={scope:cfg.scope,record:previous};end('存在待确认糖果记录，停止');return;}
        if(stopped||!guard(true,held)){if(stopped)end('已暂停','paused');return;}
        const recipe=grant.maxRecipe?P.recipePrefix(cfg.remaining,grant.maxRecipe):null,count=recipe?P.totalUse(recipe):Math.min(grant.maxBatch,cfg.remaining[key]);
        pending={v:recipe?2:1,scope:cfg.scope,uid:cfg.uid,...(recipe?{recipe}:{key,count}),before:P.proof(s),at:clock()};
        await put(cfg.scope,pending);
        if(stopped||!guard(true,held)){await put(cfg.scope,null);pending=null;if(stopped)end('已暂停','paused');return;}
        const live=readNow();
        if(stopped||!fresh(live)||!P.same(live,s)){
          await put(cfg.scope,null);pending=null;
          // This intent was durably cleared and the native call has not run.
          // Release the old grant, re-budget only proven natural XP and let
          // the next pulse arm after this lock has been released.
          if(!stopped&&fresh(live)&&live.safe&&guard(true,held)&&(grant.maxBatch>1||grant.maxRecipe)){
            revoke();phase='waiting';reconcileWaiting(live);return;
          }
          end('原生条件已变化，未喂食');return;
        }
        if(!live.safe||!guard(true,held)){await put(cfg.scope,null);pending=null;if(live.waitable||live.safe&&!guard(true,held)){waitMore(live.reason||waitReason(true,held));return;}end('原生条件已变化，未喂食');return;}
        if(coordinate&&!coordinate.alive(cfg.scope))throw Error('后台凭证失效');
        sent=true;
        const reply=act({scope:cfg.scope,uid:cfg.uid,...(recipe?{recipe}:{key,count}),before:live},grant.id);
        if(reply?.called===false&&reply.available===true){await put(cfg.scope,null);pending=null;if(reply.retryable===true&&!stopped&&grant){waitMore(reply.reason);return;}end(reply.reason||'明确未调用，请重新确认');return;}
        const used=recipe?P.counts(reply?.verifiedUse):null,n=recipe?(used?P.totalUse(used):-1):reply?.verifiedCount??(count===1&&reply?.ok===true?1:-1);
        const verified=reply?.called===true&&P.nat(n)&&n<=count&&fresh(reply.after)&&(recipe?P.verifiedRecipe(live,reply.after,recipe,used):n===1?P.verified(live,reply.after,key):P.verifiedBatch(live,reply.after,key,n));
        if(verified&&n>0){for(const k of P.ITEMS){const amount=recipe?used[k]:k===key?n:0;cfg.remaining[k]-=amount;cfg.spent[k]+=amount;}cfg.before=reply.after;cfg.idleDeadline=clock()+WAIT_MS;}
        if(!verified||reply.ok!==true||reply.unknown===true||n===0||n!==count&&!reply.finished&&reply.yielded!==true){blocked={scope:cfg.scope,record:pending};end(reply?.reason||'喂食结果待核实，禁止重试');return;}
        await put(cfg.scope,null);pending=null;
        if(reply.evolution){end('已核实喂食；有进化条件，请在游戏中处理后重新培养','paused');return;}
        const hasRemaining=Object.values(cfg.remaining).some(n=>n>0);
        if(stopped)end('已暂停，已确认消耗保留','paused');
        else if(!hasRemaining||reply.finished){
          if(!hasRemaining&&cfg.before.mon.level===cfg.initialEnd)end(reply.refreshFailed?'本次培养已核实并保存 · 游戏画面暂未刷新':'本次培养完成','done');
          else end('原生提前结束或实际等级未达确认等级，已核实消耗保留，请重新确认','paused');
        }else emit('已核实 Lv.'+reply.after.mon.level+'，继续培养');
      },reason=>waitMore(reason));}catch{if(pending){blocked={scope:cfg.scope,record:pending};}end(sent?'操作结果或记录未确认，禁止重试':'存储核验失败，未喂食');}
      finally{if(held)unlock(held);working=false;nextAt=Math.max(nextAt,clock()+(grant?.maxBatch>1||grant?.maxRecipe?0:100));}
    }
    return {start,runNative,stop,pulse,review,clear,state:()=>({phase,working,blocked,maxRecipe:grant?.maxRecipe??0,spent:cfg?.spent??{},before:cfg?.before??null,scope:cfg?.scope??null,target:cfg?.initialEnd??null,requested:cfg?.options?.target??null,remaining:cfg?.remaining??null,nativeQuote:cfg?.nativeQuote??null})};
  }
  const api={create,validRecord,validNativeQuote};root.PCG_CANDY_SESSION=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
