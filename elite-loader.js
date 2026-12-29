// 配队计算通过扩展自己的非活动宿主页；游戏页不嵌入 iframe 或创建 Worker。
(function(root){
  'use strict';
  if(root.__PCG_WASM_ENGINE__)return;
  root.__PCG_WASM_ENGINE__=true;
  let pending=0, nextId=0, queue=Promise.resolve();
  function execute(op,options,onProgress,signal){
    return new Promise((resolve,reject)=>{
      if(signal?.aborted){reject(Error('配队已停止'));return;}
      if(!['list','run'].includes(op)){reject(Error('配队操作不支持'));return;}
      let port;try{port=chrome.runtime.connect({name:'pcg-elite-client'});}catch(e){reject(e);return;}
      const token=crypto.randomUUID(),id=++nextId;let closed=false;
      pending++;
      const abort=()=>finish('配队已停止');
      const finish=(error,result)=>{
        if(closed)return;closed=true;pending--;signal?.removeEventListener('abort',abort);clearTimeout(timer);clearInterval(heartbeat);try{port.disconnect();}catch{}
        if(error)reject(Error(error));else resolve(result);
      };
      const timer=setTimeout(()=>finish('配队引擎超时'),op==='list'?55000:300000);
      const heartbeat=setInterval(()=>{try{port.postMessage({ping:true});}catch{finish('配队宿主连接中断');}},15000);
      signal?.addEventListener('abort',abort,{once:true});
      port.onDisconnect.addListener(()=>finish('配队宿主已关闭或不可用'));
      let sent=false;
      port.onMessage.addListener(data=>{
        if(closed)return;
        if(data?.ready===true&&!sent){sent=true;try{port.postMessage({name:'elite',op,id,token,options});}catch{finish('配队请求传输失败');}return;}
        if(data?.id!==id||data.token!==token)return;
        if(data.type==='progress'){try{onProgress?.(data.progress);}catch{}}
        else if(data.type==='result')finish(null,data.result);
        else if(data.type==='error')finish(data.error||'配队失败');
      });
    });
  }
  root.PCG_WASM_ENGINE={call(op,options,onProgress,signal){const task=queue.then(()=>execute(op,options,onProgress,signal));queue=task.catch(()=>{});return task;},get ready(){return pending===0;}};
})(typeof window!=='undefined'?window:globalThis);
