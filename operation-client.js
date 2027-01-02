// 一个短事务持有一个后台端口，断开后旧凭证、旧回应均不能授予新的原生操作。
(function(root){
  'use strict';
  const PORT='pcg-operation-v1';
  // 原生账号与既有路闪/果子哈希的映射只接受同一实时快照和原生账号。
  function verifiedScope(save,nativeScope,hash,legacyScope){
    const t=save?.trainer,link=save?.link;
    if(t?.since==null||t?.id==null||typeof hash!=='function')return null;
    const scope=t.since+':'+t.id+'|'+(link?link.from+'>'+link.to+':'+link.side:'all');
    if(scope!==nativeScope||scope.length>128||!/^([^:|\s]+):([^:|\s]+)\|[^|\s]+$/.test(scope))return null;
    const split=scope.indexOf('|'),legacy=String(hash(scope.slice(0,split)))+scope.slice(split);
    return legacy===legacyScope?scope:null;
  }
  function create(runtime=root.chrome?.runtime,{timeout=5000,module='trade'}={}){
    let active=null;
    function disconnect(h){
      if(h.closed)return;
      h.closed=true;h.ready=false;
      for(const p of h.pending.values()){clearTimeout(p.timer);p.reject(Error('后台操作凭证已失效'));}
      h.pending.clear();h.onLost?.();
      try{h.port.disconnect();}catch{}
    }
    function ask(h,kind,data={}){
      if(h.closed)return Promise.reject(Error('后台操作凭证已失效'));
      return new Promise((resolve,reject)=>{
        const id=++h.seq;
        const timer=setTimeout(()=>{disconnect(h);},timeout);
        h.pending.set(id,{resolve,reject,timer});
        try{h.port.postMessage({id,kind,scope:h.scope,...data});}
        catch{disconnect(h);}
      });
    }
    async function run(scope,fn){
      if(active)return {acquired:false,reason:'当前操作正在核实'};
      if(typeof runtime?.connect!=='function')return {acquired:false,reason:'等待扩展后台操作协调恢复'};
      let port;
      try{port=runtime.connect({name:PORT});}catch{return {acquired:false,reason:'等待扩展后台操作协调恢复'};}
      const h={scope,port,closed:false,ready:false,seq:0,pending:new Map(),done:null};active=h;
      let finish;h.done=new Promise(resolve=>{finish=resolve;});
      port.onMessage.addListener(m=>{
        if(h.closed)return;const p=h.pending.get(m?.id);if(!p)return;
        h.pending.delete(m.id);clearTimeout(p.timer);p.resolve(m);
      });
      port.onDisconnect.addListener(()=>disconnect(h));
      try{
        const reply=await ask(h,'acquire',{module});
        if(h.closed||reply?.ok!==true)return {acquired:false,busy:reply?.busy===true,holderBusy:reply?.holderBusy===true,reason:reply?.reason||'等待后台协调'};
        // 更新瞬间仍可能存活旧页的实际 WebLock。只让正在持有的旧事务结束，
        // 不检查历史队列、等待锁或旧配置，避免升级后永久误锁。
        const locks=await root.navigator?.locks?.query?.();
        if(h.closed)return {acquired:false,reason:'后台操作凭证已失效'};
        if(locks?.held?.some(l=>['pcg.offline.catch','pcg.legend.sweep'].includes(l.name)))return {acquired:false,busy:true,reason:'旧离线事务尚未退出，请稍候'};
        h.ready=true;
        const value=await fn();
        // 页面关闭、后台重启、主动取消后迟到的任务回调不能继续宣称取得许可。
        // 业务回执已写入的仍由各账本核对；不能用这次旧 Port 的恢复值授权新写入。
        if(h.closed||active!==h)return {acquired:false,reason:'后台操作凭证已失效'};
        return {acquired:true,value};
      }catch(error){return {acquired:false,reason:error?.message||'等待后台操作核实'};}
      finally{disconnect(h);if(active===h)active=null;finish();}
    }
    // 长事务仅用于须跨多轮原生核验的动作；断开立即结束等待，旧释放凭证不影响新会话。
    function hold(scope){
      let announce,granted=false;const ready=new Promise(r=>announce=r);
      const task=run(scope,()=>new Promise(resolve=>{
        const h=active;granted=true;
        const release=()=>{if(h.onLost){h.onLost=null;resolve();}};h.onLost=release;
        announce({acquired:true,alive:()=>active===h&&!h.closed&&h.ready,release:()=>{release();return task;}});
      }));
      task.then(r=>{if(!granted)announce(r);});return ready;
    }
    async function longRun(scope,fn){
      return run(scope,async()=>{
        const h=active;
        // MV3 的普通 Port 建立本身不会持续保活；只在实际跨页面任务运行时发轻量心跳。
        const timer=setInterval(()=>{if(!h.closed)void ask(h,'ping').then(r=>{if(r?.ok!==true)disconnect(h);},()=>disconnect(h));},15000);
        try{return await fn();}finally{clearInterval(timer);}
      });
    }
    // 一次性通知端口与操作端口独立。后台断开/旧版本不支持时，由调用方的低频兜底负责。
    function watchRelease(scope,wake){
      let port,closed=false;
      const close=()=>{if(closed)return;closed=true;try{port?.disconnect();}catch{}};
      try{port=runtime.connect({name:PORT});port.onMessage.addListener(m=>{
        if(!closed&&m?.id===1){if(m.released===true){close();wake();}else if(m.ok===false)close();}
      });port.onDisconnect.addListener(close);port.postMessage({id:1,kind:'watch-release',scope,module});}catch{close();}
      return close;
    }
    const alive=scope=>!!active?.ready&&!active.closed&&active.scope===scope;
    async function access(kind,scope,data){
      const h=active;if(!alive(scope))throw Error('后台操作凭证已失效');
      const r=await ask(h,kind,data);if(!alive(scope)||r?.ok!==true)throw Error(r?.reason||'持久操作记录暂不可核实');
      return r;
    }
    return {run,longRun,hold,alive,watchRelease,get busy(){return active!==null;},async cancel(){const h=active;if(h){disconnect(h);await h.done;}},async load(scope){return (await access('read',scope)).record??null;},
      async save(scope,record){await access('write',scope,{record});}};
  }
  root.PCG_OPERATION_CLIENT={create,verifiedScope};
  if(typeof module==='object'&&module.exports)module.exports={create,verifiedScope};
})(typeof window!=='undefined'?window:globalThis);
