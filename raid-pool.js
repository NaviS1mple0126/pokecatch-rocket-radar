// 离线神兽自动版隔离计算池：扩展自有 sandbox 页面加载 raidlab 引擎，
// 优先读取缓存，缓存缺失时匿名读取页面当前版本的同源公开脚本。
(function () {
  'use strict';
  if (window.__PCG_RAID_POOL__) return;
  window.__PCG_RAID_POOL__ = true;

  const SANDBOX = 'sandbox/';
  const count = 1; // 单一隔离计算副本，不在游戏页面创建 Worker。
  const pattern = /^\/bundle\/app\.([a-f0-9]{10})\.js$/;
  let cachedGame;
  const origins=['https://pokecatch-online.app','https://pokecatch-online.netlify.app','https://pokecatch-online.pages.dev'];
  function currentSource() {
    const proof=window.PCG_NATIVE_NAVIGATION?.gameSource?.(),candidates=new Map();
    const consider=raw=>{
      if(typeof raw!=='string'||!raw.includes('/bundle/app.'))return;
      let u;try{u=new URL(raw);}catch{return;}if(!/^\/bundle\/app\.[^/]+\.js$/.test(u.pathname))return;
      const allowed=u.origin===location.origin||u.origin===origins[0],canonical=u.origin+u.pathname;
      // 重试参数是游戏启动器的 BUILD，而非 app 的短摘要；值在 MAIN 世界以实际启动器核实。
      if(!origins.includes(location.origin)||!origins.includes(u.origin)||!allowed||!pattern.test(u.pathname)||u.hash||u.username||u.password||u.search&&(!/^\?r=[a-f0-9]{10}$/.test(u.search)||proof?.url!==raw))throw Error('当前游戏构建地址无法核实');
      if(!candidates.has(canonical))candidates.set(canonical,new Set());
      candidates.get(canonical).add(raw);
    };
    for(const s of document.scripts)if(!s.noModule&&/^(?:|module|(?:text|application)\/(?:java|ecma)script)$/i.test(s.type||''))consider(s.src);
    for(const e of performance.getEntriesByType('resource'))if(e.initiatorType==='script')consider(e.name);
    if(candidates.size>1)throw Error('当前页面同时存在多个游戏构建，已停止模拟');
    if(!candidates.size)return null;
    const [canonical,seen]=[...candidates][0];
    if(!proof)return null;
    if(!seen.has(proof.url))throw Error('当前游戏构建已变化，运行来源无法核实');
    if(!proof.sha){if(new URL(canonical).origin!==location.origin)throw Error('镜像原包缺少完整摘要');return null;}
    if(!/^[a-f0-9]{64}$/.test(proof.sha)||!proof.sha.startsWith(pattern.exec(new URL(canonical).pathname)[1]))throw Error('当前游戏构建完整摘要无法核实');
    return {url:proof.url,sha:proof.sha,identity:canonical+'|'+proof.sha,mirror:new URL(canonical).origin!==location.origin};
  }
  function currentIdentity() {
    try{const id=currentSource()?.identity;return id&&cachedGame?.identity===id?id:null;}catch{return null;}
  }
  function assertIdentity(expected){if(!expected||currentIdentity()!==expected)throw Error('当前游戏构建已变化，停止旧预测');}
  let flight=null;
  const MAX=12000000;
  // 只使用已验证的当前脚本路径。镜像回退不改变原生构建身份。
  async function download(src,signal) {
    const {url,identity,mirror}=src;
    const verify=async (res,requested)=>{
      if(res.redirected||res.url&&res.url!==requested)throw Object.assign(Error('原包地址已变动'),{unsafeSource:true});
      if(!res.ok)throw Object.assign(Error('HTTP '+res.status),{unavailable:true});
      if(Number(res.headers?.get?.('content-length'))>MAX)throw Error('当前游戏脚本大小异常');
      let bytes,reader=res.body?.getReader?.();
      if(reader){
        const chunks=[];let size=0;
        const cancel=()=>{void reader.cancel().catch(()=>{});};signal.addEventListener('abort',cancel,{once:true});
        try{while(true){signal.throwIfAborted();const {done,value}=await reader.read();if(done)break;if(!value?.byteLength||(size+=value.byteLength)>MAX){cancel();throw Error('当前游戏脚本大小异常');}chunks.push(value);}
          const data=new Uint8Array(size);let pos=0;for(const chunk of chunks){data.set(chunk,pos);pos+=chunk.length;}bytes=data;
        }finally{signal.removeEventListener('abort',cancel);reader.releaseLock();}
      }else bytes=await res.arrayBuffer();
      signal.throwIfAborted();
      if(!bytes?.byteLength||bytes.byteLength>MAX)throw Error('当前游戏脚本大小异常');
      const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
      signal.throwIfAborted();if(sha!==src.sha)throw Error('当前游戏脚本 SHA-256 与地址不一致');
      return bytes;
    };
    const request=async (requested,mode,cache)=>{
      signal.throwIfAborted();let res;
      try{res=await fetch(requested,{signal,credentials:'omit',mode,cache,redirect:'error',referrerPolicy:'no-referrer'});}
      catch(error){signal.throwIfAborted();throw Object.assign(Error(String(error?.message||error)),{unavailable:true});}
      return verify(res,requested);
    };
    let bytes;
    if(!mirror){try{bytes=await request(url,'same-origin','only-if-cached');}catch(e){signal.throwIfAborted();if(e?.unsafeSource)throw e;}}
    if(!bytes)try{bytes=await request(url,mirror?'cors':'same-origin','no-store');}
    catch(error){
      signal.throwIfAborted();
      if(!error.unavailable)throw error;
      if(!mirror)throw error;
      // 主站不可达或 CORS 拒绝时，镜像只试本域完全相同的合法资源地址一次。
      // 成功返回但摘要或响应地址冲突不是网络故障，不允许掩盖证据。
      const u=new URL(url),local=location.origin+u.pathname+u.search;
      bytes=await request(local,'same-origin','no-store');
    }
    const source=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    if(!source.includes('new Proxy(Object.create(null)'))throw Error('当前游戏脚本格式不兼容');
    signal.throwIfAborted();
    if(currentSource()?.identity!==identity)throw Error('当前游戏构建已变化，停止旧预测');
    return {url,source,identity};
  }
  function cancelFlight(f,reason=Error('预测已停止')){if(flight===f)flight=null;f.abort.abort(reason);}
  // 短暂断网只恢复同一次只读查询，次数有限；不重试任何摘要、身份或响应冲突。
  const pause=(signal,ms)=>new Promise((resolve,reject)=>{
    const wake=()=>{clearTimeout(t);signal.removeEventListener('abort',abort);resolve();};
    const abort=()=>{clearTimeout(t);signal.removeEventListener('abort',abort);reject(signal.reason);};
    const t=setTimeout(wake,ms);signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
  });
  async function recover(src,signal){
    for(const delay of [0,1000,3000]){if(delay)await pause(signal,delay);if(currentSource()?.identity!==src.identity)throw Error('当前游戏构建已变化，停止旧预测');
      try{return await download(src,signal);}catch(error){if(!error?.unavailable||delay===3000)throw error;}}
  }
  function acquire(src,signal){
    if(flight&&flight.identity!==src.identity)cancelFlight(flight,Error('当前游戏构建已变化，停止旧预测'));
    if(!flight){
      const f={identity:src.identity,abort:new AbortController(),users:0};flight=f;
      const timer=setTimeout(()=>f.abort.abort(Error('原包读取超时，请稍后重试')),30000);
      f.promise=recover(src,f.abort.signal).then(value=>{
        if(flight!==f||f.abort.signal.aborted||currentSource()?.identity!==src.identity)throw Error('当前游戏构建已变化，停止旧预测');
        return cachedGame=value;
      }).finally(()=>{clearTimeout(timer);if(flight===f)flight=null;});
    }
    const f=flight;f.users++;
    return new Promise((resolve,reject)=>{
      const finish=()=>{signal.removeEventListener('abort',abort);f.abort.signal.removeEventListener('abort',sharedAbort);f.users--;if(!f.users&&flight===f)cancelFlight(f);};
      let done=false;const abort=()=>{if(done)return;done=true;finish();reject(signal.reason||Error('预测已取消'));};
      const sharedAbort=()=>{if(done)return;done=true;finish();reject(f.abort.signal.reason||Error('预测已停止'));};
      signal.addEventListener('abort',abort,{once:true});f.abort.signal.addEventListener('abort',sharedAbort,{once:true});
      f.promise.then(value=>{if(done)return;done=true;finish();try{signal.throwIfAborted();if(currentSource()?.identity!==src.identity)throw Error('当前游戏构建已变化，停止旧预测');resolve(value);}catch(e){reject(e);}},error=>{if(done)return;done=true;finish();reject(error);});
      if(signal.aborted)abort();else if(f.abort.signal.aborted)sharedAbort();
    });
  }
  async function game(signal) {
    let src;
    for(let i=0;i<40&&!src;i++){signal.throwIfAborted();src=currentSource();if(!src)await new Promise(resolve=>setTimeout(resolve,500));}
    if(!src)throw Error('当前页尚未核实原生游戏脚本完整摘要，请稍后重试');
    signal.throwIfAborted();
    if(cachedGame?.identity===src.identity)return cachedGame;
    return acquire(src,signal);
  }

  class Lane {
    queue = Promise.resolve();
    constructor() {
      this.port = chrome.runtime.connect({name:'pcg-raid-client'});
      this.token = crypto.randomUUID(); this.serial = 0;
      this.heartbeat = setInterval(()=>{try{this.port?.postMessage({ping:true});}catch{this.dispose('模拟宿主连接已中断');}},15000);
      this.ready = new Promise((resolve,reject)=>{
        this.rejectReady=reject;
        this.port.onMessage.addListener(data=>{
          if(typeof data?.hostError==='string'){this.dispose(data.hostError);return;}
          if(data?.ready===true){this.rejectReady=null;resolve();}
          else if(data?.token===this.token&&data.id===this.serial)this.finish?.(data);
        });
        this.port.onDisconnect.addListener(()=>{if(!this.port)return;const detail=chrome.runtime.lastError?.message;this.dispose(detail?'模拟宿主连接中断：'+String(detail).slice(0,200):'模拟宿主已关闭或不可用（'+(this.rejectReady?'尚未完成握手':'计算连接中断')+'）');});
      });
    }
    request(payload) {
      return new Promise((resolve, reject) => {
        if (!this.port) throw Error('模拟已停止');
        const timer = setTimeout(() => this.dispose(payload.name==='init'?'模拟引擎初始化超时':'离线计算超时'), (payload.name === 'init' ? 90 : 300)*1000);
        this.finish = ({result,error}) => {
          clearTimeout(timer); this.finish = null;
          if(error) reject(Error(error)); else resolve(result);
        };
        const id = ++this.serial;
        this.ready.then(() => {
          if (!this.port || id !== this.serial) return;
          try { this.port.postMessage({...payload,id,token:this.token}); } catch { this.dispose('模拟请求传输失败'); }
        }, e => this.finish?.({error:e.message}));
      });
    }
    task(name, args, save) {
      const execute = async () => {
        assertIdentity(this.identity);const send = save !== this.lastSave;
        try {
          const result = await this.request({ name, args, ...(send ? { save } : {}) });
          assertIdentity(this.identity);this.lastSave = save;
          return result;
        } catch (e) { this.lastSave = null; throw e; }
      };
      const result = this.queue.then(execute);
      this.queue = result.catch(() => {});
      return result;
    }
    dispose(error = '模拟已停止') {
      this.rejectReady?.(Error(error)); this.rejectReady = null;
      clearInterval(this.heartbeat);
      const port=this.port;this.port=null;try{port?.disconnect();}catch{}
      this.finish?.({ error });
      this.lastSave = null;
    }
  }

  let active;
  function disposePool() {
    const pool = active;
    active = null;
    closeSession(pool);
  }
  function closeSession(pool) {
    pool?.abort.abort();
    pool?.lanes.forEach(lane => lane.dispose());
  }
  async function build(pool, save) {
    const signal = pool.abort.signal;
    const verified = await game(signal);
    signal.throwIfAborted();
    pool.source = verified.source;pool.identity=verified.identity;
    pool.url = chrome.runtime.getURL(SANDBOX + 'raidlab.html');
    return resize(pool, save, pool.single ? 1 : count);
  }
  async function resize(pool, save, size) {
    while (pool.lanes.length > size) pool.lanes.pop().dispose();
    const original = pool.lanes.length, added = [];
    try {
      while (pool.lanes.length < size) {
        assertIdentity(pool.identity);const lane = new Lane(pool.url);lane.identity=pool.identity;
        added.push(lane);
        pool.lanes.push(lane);
      }
      const dayfile = window.PCG_SAVE?.publicDayRaw?.() || null;
      await Promise.all(added.map(l => l.request({ name: 'init', source: pool.source, save, dayfile })));
    } catch (e) {
      for (const lane of added) lane.dispose();
      pool.lanes.splice(original);
      if (!pool.lanes.length || pool !== active) throw e;
    }
    assertIdentity(pool.identity);return pool.lanes;
  }
  function openReader(save) {
    const session = { single: true, abort: new AbortController(), lanes: [] };
    return { ready: build(session, save), close: () => closeSession(session) };
  }
  async function configure(save) {
    const session = active;
    if (!session) throw Error('请先同步 BOX');
    await session.ready;
    session.abort.signal.throwIfAborted();
    return resize(session, save, count);
  }
  function pool(save, single = false) {
    if(active?.identity&&active.identity!==currentIdentity())disposePool();
    if (!active) {
      const session = active = { single, abort: new AbortController(), lanes: [] };
      session.ready = build(session, save).catch(e => {
        if (session === active) disposePool();
        throw e;
      });
    }
    return active.ready;
  }
  window.PCG_RAID_POOL = { source: () => active?.identity===currentIdentity()?active?.source:undefined, identity: currentIdentity, verify:async(signal=new AbortController().signal)=>(await game(signal)).identity, pool, openReader, disposePool, configure, count };
})();
