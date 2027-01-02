const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('预计0.7分钟时倒计时加结算余量，设备时钟跳变不提前点击继续', async () => {
  let now = 100000, wallJump=0, serial = 0, clickedAt = null, title = true;
  const timers = new Map(), elements = new Map(), samples = [];
  class Clock extends Date { static now() { return now + wallJump; } }
  const get = id => {
    if (!elements.has(id)) elements.set(id, { hidden: true, textContent: '', innerHTML: '' });
    return elements.get(id);
  };
  const save = { trainer: { id: 42, since: 17 }, lastTick: now - 1000, adv: { zone: { id: 145, chroma: 2 } } };
  const data = { 'pcg.offlineAutoCfg.v1': { on: true, cutMs: 600000 },
    'pcg.offlineAutoJob.v2': { id: 145, name: '异色雷鸟', owner: JSON.stringify([42, 17]),
      at: now, phase: 'away', target: { kind: 'zone', id: 145, chroma: true }, cutMs: 600000, limit: 50 } };
  const button = { disabled: false, textContent: '继续', getClientRects: () => [1], click() {
    clickedAt = now; title = false; save.lastTick = now;
  } };
  const context = { Date: Clock, performance:{now:()=>now-100000}, setInterval() {},
    setTimeout: (fn, ms) => { timers.set(++serial, { fn, due: now + ms }); return serial; },
    clearTimeout: id => timers.delete(id),
    localStorage: { getItem: () => JSON.stringify(save) },
    chrome: { storage: { local: { get: async key => Object.fromEntries((Array.isArray(key)?key:[key]).map(k=>[k,data[k]])), set: async value => Object.assign(data, value) } } },
    navigator: { locks: { request: async (_, options, run) => run({}) } },
    PCG_RAID_POOL: {verify:async()=> 'fixture-build',identity:()=> 'fixture-build', pool: async () => [{ task: async name => name === 'away' ? { ms: 42000, span: 3600000 } : 3 }], disposePool() {} },
    document: { documentElement: { appendChild() {} }, createElement: () => ({ style: {}, isConnected: true,
      remove() {}, attachShadow: () => ({ innerHTML: '', querySelector: get }) }),
      querySelectorAll: selector => selector === 'button.ti-go' && title ? [button] : [],
      querySelector: selector => !title && selector.includes('button[data-screen]') ? {} : null }
  };
  context.window = context;
  vm.createContext(context);
  context.PCG_OFFLINE_PREFS=require('../offline-preferences.js');
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../offline-auto-v2.js'), 'utf8'), context);
  let done = false;
  const run = context.PCG_OFFLINE_AUTO_V2_API.tick().then(() => { done = true; });
  for (let n = 0; n < 150 && !done; n++) {
    await new Promise(resolve => setImmediate(resolve));
    if (get('#time').textContent && clickedAt === null) samples.push({ time: get('#time').textContent,
      value: get('#bar').value, max: get('#bar').max });
    const next = [...timers.entries()].sort((a, b) => a[1].due - b[1].due)[0];
    if (next) { now = next[1].due; if(now>=110000)wallJump=300000; timers.delete(next[0]); next[1].fn(); }
  }
  assert.equal(done, true);
  await run;
  assert.equal(samples[0].time, '00:01:12', '42秒预测加30秒结算余量，显示真实剩余时间');
  assert.ok(samples.some(s => s.time === '00:01:11'));
  assert.ok(samples[0].value < 1000 && samples[0].max === 72000, '开始时进度不能接近走满');
  assert.ok(clickedAt >= 172000 && clickedAt < 173000, '到点后下一次每秒检查才继续，不能提前点击');
});

test('自动版关闭且未持有任务时，不解除手动预测的暂停', async () => {
  const events = [];
  const context = { setInterval() {}, setTimeout, clearTimeout,
    chrome: { storage: { local: { get: async key => Object.fromEntries((Array.isArray(key)?key:[key]).map(k=>[k,null])) } } },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    dispatchEvent: event => events.push(event) };
  context.window = context;
  vm.createContext(context);
  context.PCG_OFFLINE_PREFS=require('../offline-preferences.js');
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../offline-auto-v2.js'), 'utf8'), context);
  await context.PCG_OFFLINE_AUTO_V2_API.tick();
  assert.equal(events.length, 0, '未拥有暂停权时不能发送解除暂停事件');
});

const source='new Proxy(Object.create(null),{})',bytes=Buffer.from(source),hash=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
const url='https://pokecatch-online.app/bundle/app.'+hash.slice(0,10)+'.js';
const resp=(value=source)=>({ok:true,arrayBuffer:async()=>Buffer.from(value)});
function harness(fetcher, initialError=null) {
  const requests = [];
  function connect() {
    let onMessage, onDisconnect;
    const port = {onMessage:{addListener(fn){onMessage=fn;queueMicrotask(()=>fn(initialError?{hostError:initialError}:{ready:true}));}},
      onDisconnect:{addListener(fn){onDisconnect=fn;}},
      postMessage(data){if(!data.ping)queueMicrotask(()=>onMessage({id:data.id,token:data.token,result:true}));},
      disconnect(){const fn=onDisconnect;onDisconnect=null;fn?.();}};
    return port;
  }
  const context = { URL, Blob, TextDecoder, AbortController, setTimeout, clearTimeout,setInterval,clearInterval,
    crypto:require('node:crypto').webcrypto,
    navigator: { hardwareConcurrency: 2 }, matchMedia: () => ({ matches: true }),
    location: { origin: 'https://pokecatch-online.app' },
    PCG_NATIVE_NAVIGATION:{gameSource:()=>({url,sha:hash})},document: { scripts: [{ src: url }] },
    performance: { getEntriesByType: () => [] }, chrome: { runtime: { getURL: p => 'chrome-extension://test/' + p, connect } },
    fetch: async (url, options) => {
      requests.push({ url, options });
      if (url.startsWith('chrome-extension://')) return { ok: true, text: async () => '' };
      return fetcher(url, options);
    }
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../raid-pool.js'), 'utf8'), context);
  return { api: context.PCG_RAID_POOL, requests,context };
}

test('手机缓存缺失时匿名读取当前同源构建，成功后复用，不请求首页或账号接口', async () => {
  const h = harness(async (_, options) => {
    if (options.cache === 'only-if-cached') throw Error('手机缓存被回收');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    return resp();
  });
  await h.api.pool('{}', true);
  h.api.disposePool();
  await h.api.pool('{}', true);
  h.api.disposePool();
  const remote = h.requests.filter(r => r.url.startsWith('https:'));
  assert.equal(remote.length, 2);
  assert.ok(remote.every(r => r.url === url));
});

test('缓存命中时不联网；下载不兼容资源不创建可用模拟池', async () => {
  const cached = harness(async (_, options) => {
    assert.equal(options.cache, 'only-if-cached');
    return resp();
  });
  await cached.api.pool('{}', true);
  cached.api.disposePool();
  assert.equal(cached.requests.filter(r => r.url.startsWith('https:')).length, 1);
  const invalid = harness(async () => (resp('<html>错误页面</html>')));
  await assert.rejects(invalid.api.pool('{}', true), /SHA-256/);
});

test('缓存返回旧版本字节时按原地址匿名重取一次，不用刷新也不会装载旧字节',async()=>{
  const h=harness(async(_,o)=>o.cache==='only-if-cached'?resp('old bundle'):resp());
  try{await h.api.pool('{}',true);assert.deepEqual(h.requests.filter(r=>r.url===url).map(r=>r.options.cache),['only-if-cached','no-store']);}
  finally{h.api.disposePool();}
});

test('读取可抓列表使用独立线程，关闭或超时不终止自动捕捉', async () => {
  const { api } = harness(async () => (resp()));
  const [main] = await api.pool('{}', true);
  const reader = api.openReader('{}');
  const [separate] = await reader.ready;
  assert.notEqual(main, separate);
  reader.close();
  assert.equal(await main.task('away', {}, '{}'), true);
  await assert.rejects(separate.task('catchableList', {}, '{}'), /模拟已停止/);
  api.disposePool();
});


test('模拟宿主启动错误原样到达调用方，不被断开通用文案覆盖',async()=>{
 const h=harness(async()=>(resp()),'等待旧模拟宿主退出超时，未开始本次模拟');
 await assert.rejects(h.api.pool('{}',true),/等待旧模拟宿主退出超时/);
 h.api.disposePool();
});

test('真实字节哈希与 URL 一致才允许模拟，拒绝多个构建和跨源，不复用旧线程',async()=>{
 const h=harness(async()=>resp());
 const [old]=await h.api.pool('{}',true);assert.equal(h.api.identity(),url+'|'+hash);
 h.context.document.scripts.push({src:'https://pokecatch-online.app/bundle/app.0123456789.js'});
 await assert.rejects(old.task('away',{},'{}'),/构建已变化/);
 await assert.rejects(h.api.pool('{}',true),/多个游戏构建/);
 assert.equal(h.api.identity(),null);
 h.api.disposePool();
 const wrong=harness(async()=>resp());
 wrong.context.document.scripts=[{src:url.replace('pokecatch-online.app','example.org')}];
 await assert.rejects(wrong.api.pool('{}',true),/地址无法核实/);assert.equal(wrong.requests.length,0);
 const invalid=harness(async()=>({ok:true,arrayBuffer:async()=>Buffer.from([0xff])}));
 const badHash=require('node:crypto').createHash('sha256').update(Buffer.from([0xff])).digest('hex');
 invalid.context.document.scripts=[{src:'https://pokecatch-online.app/bundle/app.'+badHash.slice(0,10)+'.js'}];
 invalid.context.PCG_NATIVE_NAVIGATION.gameSource=()=>({url:invalid.context.document.scripts[0].src,sha:badHash});
 await assert.rejects(invalid.api.pool('{}',true),/UTF-8|encoded data/);
});

test('读取途中换构建，迟到响应不能建立旧缓存或 lane',async()=>{
 let release,loading=false;
 const h=harness(async()=>{loading=true;return new Promise(r=>release=r);});
 const pending=h.api.pool('{}',true);while(!loading)await new Promise(r=>setImmediate(r));
 h.context.document.scripts=[{src:'https://pokecatch-online.app/bundle/app.0123456789.js'}];
 release(resp());await assert.rejects(pending,/构建已变化/);assert.equal(h.api.identity(),null);assert.equal(h.api.source(),undefined);
});

test('并行插件只下载另一版规则不代表 game 在运行两版；只有脚本执行证据才支持无标签回退',async()=>{
 const h=harness(async()=>resp()),other=url.replace(hash.slice(0,10),'0123456789');
 h.context.document.scripts.push({src:other,type:'application/json'},{src:other,noModule:true});
 h.context.performance.getEntriesByType=()=>[{initiatorType:'script',name:url},{initiatorType:'fetch',name:other},{initiatorType:'xmlhttprequest',name:other},{initiatorType:'link',name:other}];
 assert.equal(await h.api.verify(),url+'|'+hash);
 assert.deepEqual(h.requests.map(r=>r.url),[url]);
 h.context.performance.getEntriesByType=()=>[{initiatorType:'script',name:other}];
 assert.equal(h.api.identity(),null);await assert.rejects(h.api.verify(),/多个游戏构建/);
 h.context.document.scripts=[];
 h.context.performance.getEntriesByType=()=>[{initiatorType:'script',name:url}];assert.equal(h.api.identity(),url+'|'+hash);
 h.context.performance.getEntriesByType=()=>[{initiatorType:'fetch',name:url}];assert.equal(h.api.identity(),null);
});

test('镜像跨域失败后，同路径同摘要原包继续查询且合法重试参数不丢失',async()=>{
 const origin='https://pokecatch-online.netlify.app',retry=url+'?r=1234567890',local=retry.replace('https://pokecatch-online.app',origin);
 const h=harness(async(u,o)=>{if(u===retry)throw Error('CORS unavailable');assert.equal(u,local);assert.equal(o.mode,'same-origin');return resp();});
 h.context.location.origin=origin;h.context.document.scripts=[{src:retry}];h.context.PCG_NATIVE_NAVIGATION.gameSource=()=>({url:retry,sha:hash});
 const reader=h.api.openReader('{}');
 try{const [lane]=await reader.ready;assert.equal(await lane.task('bossForecast',{},'{}'),true);assert.equal(h.api.identity(),url+'|'+hash);assert.deepEqual(h.requests.map(x=>x.url),[retry,local]);assert.ok(h.requests.every(x=>x.options.credentials==='omit'&&x.options.redirect==='error'));}finally{reader.close();}
});

test('并发预测共享原包传输，关闭一方不取消其他独立读取者',async()=>{
 let release;const h=harness(async()=>new Promise(r=>release=r));
 const first=h.api.openReader('{}'),second=h.api.openReader('{}'),pending=first.ready.catch(e=>e);
 try{
  while(!release)await new Promise(r=>setImmediate(r));
  assert.equal(h.requests.length,1);first.close();assert.equal(h.requests[0].options.signal.aborted,false);
  release(resp());assert.ok(await pending instanceof Error||String(await pending).includes('Abort'));
  const [lane]=await second.ready;assert.equal(await lane.task('nurserySupport',{},'{}'),true);assert.equal(h.requests.length,1);
 }finally{first.close();second.close();}
});

test('镜像错误摘要和重定向拒绝加载，不改变已绑定脚本证明',async()=>{
 const origin='https://pokecatch-online.pages.dev',local=url.replace('https://pokecatch-online.app',origin);
 for(const failure of [resp('stale bytes'),{...resp(),url:local,redirected:true}]){
  const h=harness(async(u)=>{if(u===url)throw Error('CORS unavailable');return failure;});
  h.context.location.origin=origin;
  const r=h.api.openReader('{}');try{await assert.rejects(r.ready,/SHA-256|地址已变动/);assert.equal(h.api.identity(),null);}finally{r.close();}
 }
});

test('全部读者取消后不会保留迟到缓存，下一次从新传输恢复',async()=>{
 const releases=[];const h=harness(async()=>new Promise(r=>releases.push(r)));
 const first=h.api.openReader('{}'),second=h.api.openReader('{}');
 const observed=[first.ready.catch(e=>e),second.ready.catch(e=>e)];
 while(!releases.length)await new Promise(r=>setImmediate(r));first.close();second.close();
 assert.equal(h.requests[0].options.signal.aborted,true);await Promise.all(observed);
 releases[0](resp());await new Promise(r=>setImmediate(r));assert.equal(h.api.identity(),null);
 const third=h.api.openReader('{}');try{while(releases.length<2)await new Promise(r=>setImmediate(r));releases[1](resp());await third.ready;assert.equal(h.api.identity(),url+'|'+hash);}finally{third.close();}
});

test('同一次只读预测短时断线后自行恢复，不需要手动重新查询',async()=>{
 const origin='https://pokecatch-online.netlify.app',local=url.replace('https://pokecatch-online.app',origin);
 let n=0;const h=harness(async(u)=>{n++;if(n<=2)throw Error('temporary offline');assert.equal(u,local);return resp();});
 // 首轮主站和镜像均断线；第二轮主站仍不可达，镜像恢复。
 h.context.location.origin=origin;h.context.fetch=async(u,o)=>{h.requests.push({url:u,options:o});if(u===url||n++===0)throw Error('temporary offline');return resp();};
 const reader=h.api.openReader('{}');try{await reader.ready;assert.deepEqual(h.requests.map(r=>r.url),[url,local,url,local]);}finally{reader.close();}
});

test('镜像跨域读取可信路径成功返回但摘要冲突，不用其他路径覆盖冲突',async()=>{
 const origin='https://pokecatch-online.pages.dev',h=harness(async()=>resp('different bytes'));h.context.location.origin=origin;
 const r=h.api.openReader('{}');try{await assert.rejects(r.ready,/SHA-256/);assert.equal(h.requests.length,1);assert.equal(h.api.identity(),null);}finally{r.close();}
});
