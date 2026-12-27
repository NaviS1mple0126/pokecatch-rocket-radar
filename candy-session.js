// Explicit one-individual authorization. Persist pending intent before native call;
// any unresolved result blocks future cooking until the player reviews in-game.
(function(root){
  'use strict';
  function create({read,arm,act,disarm,storage,guard=()=>false,waitReason=()=>'',lock=()=>false,unlock=()=>{},clock=Date.now,status=()=>{},planner=root.PCG_CANDY_PLANNER}){
    let phase='off',cfg=null,grant=null,working=false,stopped=false,pending=null,blocked=null,nextAt=0,reviewId=0;
    const key=s=>'pcg.candy.pending.v1:'+encodeURIComponent(s),P=planner,copy=x=>JSON.parse(JSON.stringify(x));
    const emit=text=>status({phase,text,working,blocked,spent:cfg?.spent??{}});
    const fresh=s=>P.valid(s)&&s.sourceReady===true&&Number.isSafeInteger(s.observedAt)&&s.observedAt<=clock()&&clock()-s.observedAt<=1500;
    const readNow=()=>{try{return read({scope:cfg.scope,uid:cfg.uid});}catch{return null;}};
    async function get(scope){if(!storage?.get)throw Error('本地记录不可用');return (await storage.get(key(scope)))?.[key(scope)]??null;}
    async function put(scope,v){if(!storage?.set)throw Error('本地记录不可用');await storage.set({[key(scope)]:v});if(!P.eq(await get(scope),v))throw Error('本地记录核验失败');}
    function revoke(){const g=grant;grant=null;if(g)try{disarm(g.id);}catch{}}
    function end(text,kind='stopped'){revoke();phase=kind;emit(text);}
    async function review(scope){
      if(working||phase==='running')return blocked;
      const id=++reviewId;try{const old=await get(scope);if(id!==reviewId)return blocked;blocked=old?{scope,record:old}:null;emit(old?'上次糖果操作待核实，请先在游戏中确认':'');}
      catch{if(id!==reviewId)return blocked;blocked={scope,record:null};emit('本地操作记录不可读，暂不能开始');}
      return blocked;
    }
    async function clear(scope,confirmed){
      if(!confirmed||!blocked||blocked.scope!==scope||working||phase==='running')return false;
      try{const found=await get(scope);if(!P.eq(found,blocked.record))return false;await put(scope,null);blocked=null;end('已解除待核实保护，请重新选择方案','off');return true;}catch{return false;}
    }
    async function start(snapshot,options,recipe){
      if(working||phase==='running'||!fresh(snapshot)||!snapshot.safe||!guard(false)||!P.eq(P.plan(snapshot,options)?.use,recipe)||!Object.values(recipe).some(n=>n>0))return false;
      working=true;stopped=false;let ok=false;++reviewId;
      cfg={scope:snapshot.scope,uid:snapshot.mon.uid,before:copy(snapshot),options:copy(options),remaining:copy(recipe),spent:Object.fromEntries(P.ITEMS.map(k=>[k,0]))};
      try{
        const old=await get(cfg.scope);if(old){blocked={scope:cfg.scope,record:old};end('上次结果待核实，未开始');return false;}
        blocked=null;const s=readNow();
        if(stopped||!fresh(s)||!s.safe||!guard(false)||!P.same(s,snapshot)){end('方案或现场已变化，请重新确认');return false;}
        const reply=arm({scope:cfg.scope,uid:cfg.uid,snapshot:s,options:cfg.options,use:cfg.remaining});
        if(!reply?.ok||!Number.isSafeInteger(reply.grant)||!Number.isSafeInteger(reply.expires)||reply.expires<=clock()){end(reply?.reason||'原生糖果授权未确认');return false;}
        grant={id:reply.grant,expires:reply.expires};cfg.before=s;phase='running';nextAt=0;ok=true;emit('已确认，开始培养');
      }catch{end('授权或存储核验失败，未喂食');}
      finally{working=false;}
      return ok;
    }
    function stop(){
      stopped=true;
      if(!working)end('已暂停；已确认消耗保留','paused');
      else emit('等待本次核实后暂停');
    }
    async function pulse(){
      if(phase!=='running'||working||clock()<nextAt)return;
      const key=P.ITEMS.find(k=>cfg.remaining[k]>0);
      if(stopped||!key||!grant||grant.expires<=clock())return end(stopped?'已暂停':!key?'本次培养完成':'授权已过期，请重新确认',!key?'done':'paused');
      const s=readNow();
      if(!fresh(s)||!P.same(s,cfg.before))return end('账号、精灵、经验、等级上限或库存已变化；请重新确认');
      if(!guard(false)||!s.safe){nextAt=clock()+500;emit(s.reason||waitReason(false)||'等待安全时机');return;}
      working=true;let held=false,sent=false;
      try{
        const previous=await get(cfg.scope);if(previous){blocked={scope:cfg.scope,record:previous};end('存在待确认糖果记录，停止');return;}
        if(stopped||!guard(false)){if(stopped)end('已暂停','paused');return;}
        pending={v:1,scope:cfg.scope,uid:cfg.uid,key,before:P.proof(s),at:clock()};
        await put(cfg.scope,pending);
        if(stopped||!guard(false)||!lock()){await put(cfg.scope,null);pending=null;if(stopped)end('已暂停','paused');return;}
        held=true;
        const live=readNow();
        if(stopped||!fresh(live)||!P.same(live,s)||!live.safe||!guard(true)){await put(cfg.scope,null);pending=null;end('原生条件已变化，未喂食');return;}
        sent=true;
        const reply=act({scope:cfg.scope,uid:cfg.uid,key,before:live},grant.id);
        if(reply?.called===false&&reply.available===true){await put(cfg.scope,null);pending=null;end(reply.reason||'明确未调用，请重新确认');return;}
        if(reply?.called!==true||reply.ok!==true||!fresh(reply.after)||!P.verified(live,reply.after,key)){blocked={scope:cfg.scope,record:pending};end('喂食结果待核实，禁止重试');return;}
        cfg.remaining[key]--;cfg.spent[key]++;cfg.before=reply.after;
        await put(cfg.scope,null);pending=null;
        if(reply.evolution){end('已核实喂食；有进化条件，请在游戏中处理后重新培养','paused');return;}
        if(stopped||!Object.values(cfg.remaining).some(n=>n>0)||reply.finished)end(stopped?'已暂停，已确认消耗保留':'本次培养完成',stopped?'paused':'done');
        else emit('已核实 Lv.'+reply.after.mon.level+'，继续培养');
      }catch{if(pending){blocked={scope:cfg.scope,record:pending};}end(sent?'操作结果或记录未确认，禁止重试':'存储核验失败，未喂食');}
      finally{if(held)unlock();working=false;nextAt=clock()+100;}
    }
    return {start,stop,pulse,review,clear,state:()=>({phase,working,blocked,spent:cfg?.spent??{},before:cfg?.before??null,scope:cfg?.scope??null})};
  }
  const api={create};root.PCG_CANDY_SESSION=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
