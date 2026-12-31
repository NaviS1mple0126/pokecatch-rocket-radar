const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('专用隔离宿主仅接受绑定扩展父页面及单次通道，拒绝跨账号请求',async()=>{
 const parent={},sent=[],calls=[];let connect;
 const c={parent,location:{protocol:'chrome-extension:',host:'test'},addEventListener:(name,fn)=>{connect=fn;},dispatch:async d=>{calls.push(d.name);return d.name;}};
 c.self=c;vm.createContext(c);vm.runInContext(fs.readFileSync(require.resolve('../sandbox/raidlab-host.js'),'utf8'),c);
 const token='a'.repeat(36),port={postMessage:x=>sent.push(x)},req={source:parent,origin:'chrome-extension://test',data:{type:'pcg-raid-connect',token},ports:[port]};
 connect({...req,origin:'https://pokecatch-online.app'});assert.equal(sent.length,0);
 connect(req);assert.equal(sent[0].ready,true);
 await port.onmessage({data:{token:'wrong',id:1,name:'init'}});assert.deepEqual(calls,[]);
 const save=JSON.stringify({trainer:{id:1,since:2}});
 await port.onmessage({data:{token,id:2,name:'init',source:'new Proxy(Object.create(null)',save}});
 await port.onmessage({data:{token,id:3,name:'away',args:{}}});
 await port.onmessage({data:{token,id:4,name:'away',save:'{"trainer":{"id":2,"since":2}}'}});
 await port.onmessage({data:{token,id:5,name:'sweepVerify',save}});
 assert.equal(sent.at(-1).result,'sweepVerify');
 await port.onmessage({data:{token,id:6,name:'sweepVerify',save:'{"trainer":{"id":2,"since":2}}'}});
 assert.deepEqual(calls,['init','away','sweepVerify']);assert.match(sent.at(-1).error,/账号已变化/);
});
test('站点文档禁止 Worker 与 iframe：客户端仍仅使用扩展 runtime port',()=>{
 const code=fs.readFileSync(require.resolve('../raid-pool.js'),'utf8');
 assert.equal(code.includes('new Worker'),false);assert.equal(code.includes('createElement'),false);
 assert.match(code,/chrome\.runtime\.connect/);
 const manifest=require('../manifest.json');assert.ok(manifest.sandbox.pages.includes('sandbox/raidlab.html'));assert.match(manifest.content_security_policy.sandbox,/connect-src 'none'/);
 assert.ok(!JSON.stringify(manifest.web_accessible_resources).includes('raidlab-page.html'));
});
test('后台只为游戏顶层客户端开启非活动自有页，绑定后转发，取消仅关闭其本人标签',async()=>{
 let connect,created=[],removed=[];
 const own='chrome-extension://test/raidlab-page.html',token='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const event=()=>{let listeners=[];return {addListener:f=>listeners.push(f),fire:(...args)=>listeners.forEach(f=>f(...args))};};
 function port(name,url,id,frameId=0){return {name,sender:{id:'test',url,frameId,tab:{id}},onMessage:event(),onDisconnect:event(),messages:[],postMessage(x){this.messages.push(x)},disconnect(){if(!this.dead){this.dead=true;this.onDisconnect.fire();}}};}
 const chrome={runtime:{id:'test',getURL:()=>own,onConnect:{addListener:f=>{connect=f;}}},tabs:{create:async opts=>{created.push(opts);return {id:99}},get:async id=>({id,url:own+'#raid:'+token}),remove:async id=>removed.push(id)}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../raidlab-background.js'),'utf8'),{chrome,setTimeout,clearTimeout,crypto:{randomUUID:()=>token}});
 connect(port('pcg-raid-client','https://unknown.test/',2));assert.equal(created.length,0);
 const client=port('pcg-raid-client','https://pokecatch-online.app/',1);
 connect(client);await new Promise(setImmediate);assert.deepEqual(JSON.parse(JSON.stringify(created)),[{url:own+'#raid:'+token,active:false}]);
 const unbound=port('pcg-raid-host',own+'#wrong',88);connect(unbound);assert.equal(client.messages.length,0);
 const host=port('pcg-raid-host',own+'#raid:'+token,99);connect(host);assert.equal(client.messages[0].ready,true);
 client.onMessage.fire({id:1,name:'init',token:'clientToken'});
 assert.equal(host.messages[0].name,'init');
 host.onMessage.fire({id:1,result:true});assert.equal(client.messages[1].result,true);
 client.onMessage.fire({id:2,name:'sweepVerify',token:'clientToken'});assert.equal(host.messages[1].name,'sweepVerify');
 host.onMessage.fire({id:2,result:{native:true}});assert.equal(client.messages[2].result.native,true);
 client.disconnect();await new Promise(setImmediate);assert.deepEqual(removed,[99]);assert.equal(host.dead,true);
});
test('配队客户端不在游戏页创建 iframe，串行目录和配队并在结果后关闭端口',async()=>{
 const calls=[],closed=[],ports=[];
 const chrome={runtime:{connect({name}){assert.equal(name,'pcg-elite-client');let listener,disconnect;
  const port={onMessage:{addListener(fn){listener=fn;queueMicrotask(()=>fn({ready:true}));}},onDisconnect:{addListener(fn){disconnect=fn;}},postMessage(d){calls.push(d.op);queueMicrotask(()=>listener({id:d.id,token:d.token,type:'result',result:d.op}));},disconnect(){closed.push(1);disconnect?.();}};ports.push(port);return port;}}};
 const ctx={chrome,crypto:require('node:crypto').webcrypto,setTimeout,clearTimeout,setInterval,clearInterval};
 ctx.window=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync(require.resolve('../elite-loader.js'),'utf8'),ctx);
 assert.deepEqual(await Promise.all([ctx.PCG_WASM_ENGINE.call('list'),ctx.PCG_WASM_ENGINE.call('run',{})]),['list','run']);
 assert.deepEqual(calls,['list','run']);assert.equal(closed.length,2);
});
test('旧端口延迟断开、标签延迟关闭时 raid→elite→raid 顺序交接且不抢占/不重叠',async()=>{
 let connect,next=0;const tabs=new Map(),created=[],removers=[];
 const own='chrome-extension://test/raidlab-page.html',tick=()=>new Promise(setImmediate);
 const event=()=>{let listeners=[];return {addListener:f=>listeners.push(f),fire:(...args)=>listeners.forEach(f=>f(...args))};};
 function port(name,url,id){return {name,sender:{id:'test',url,frameId:0,tab:{id}},onMessage:event(),onDisconnect:event(),messages:[],postMessage(x){this.messages.push(x)},disconnect(){if(!this.dead){this.dead=true;this.onDisconnect.fire();}}};}
 const chrome={runtime:{id:'test',getURL:()=>own,onConnect:{addListener:f=>{connect=f;}}},tabs:{
   async create(opts){assert.equal(tabs.size,0,'不能与上一个宿主重叠');const id=++next;tabs.set(id,opts);created.push(id);return {id};},
   async get(id){return {...tabs.get(id),id};},
   remove(id){return new Promise(resolve=>removers.push(()=>{tabs.delete(id);resolve();}));}
 }};
 vm.runInNewContext(fs.readFileSync(require.resolve('../raidlab-background.js'),'utf8'),{chrome,setTimeout,clearTimeout,crypto:{randomUUID:()=>('aaaaaaaa-aaaa-4aaa-8aaa-'+String(next).padStart(12,'0'))}});
 const game='https://pokecatch-online.app/';
 const a=port('pcg-raid-client',game,42),b=port('pcg-elite-client',game,42),c=port('pcg-raid-client',game,42);
 connect(a);await tick();
 const hostA=port('pcg-raid-host',tabs.get(1).url,1);connect(hostA);assert.equal(a.messages[0].ready,true);
 connect(b);await tick();assert.deepEqual(created,[1]);assert.equal(a.dead,undefined);assert.equal(b.messages.length,0);
 a.disconnect();await tick();assert.equal(hostA.dead,true);assert.equal(removers.length,1);assert.deepEqual(created,[1]);
 removers.shift()();await tick();assert.deepEqual(created,[1,2]);
 const hostB=port('pcg-raid-host',tabs.get(2).url,2);connect(hostB);assert.equal(b.messages[0].ready,true);
 connect(c);await tick();assert.deepEqual(created,[1,2]);assert.equal(b.dead,undefined);
 b.disconnect();await tick();assert.equal(removers.length,1);removers.shift()();await tick();assert.deepEqual(created,[1,2,3]);
 const hostC=port('pcg-raid-host',tabs.get(3).url,3);connect(hostC);assert.equal(c.messages[0].ready,true);
 c.disconnect();await tick();assert.equal(removers.length,1);removers.shift()();await tick();assert.equal(tabs.size,0);
});

const HOST='chrome-extension://test/raidlab-page.html', OFF='chrome-extension://test/raidlab-offscreen.html', GAME='https://pokecatch-online.app/';
const LEASE='pcg.raidHost.lease.v1', uuid=n=>'aaaaaaaa-aaaa-4aaa-8aaa-'+String(n).padStart(12,'0');
const old=n=>HOST+'#raid:'+uuid(n), tick=()=>new Promise(setImmediate);
function event(){const listeners=[];return{addListener:f=>listeners.push(f),fire:(...args)=>listeners.forEach(f=>f(...args))};}
function port(name,url,id){return {name,sender:{id:'test',url,frameId:0,tab:{id}},onMessage:event(),onDisconnect:event(),messages:[],postMessage(x){this.messages.push(x);},disconnect(){if(!this.dead){this.dead=true;this.onDisconnect.fire();}}};}
function browser({initial=[],journal={},limited=false,noquery=false,offscreen=false,documents=[],createError=null,queryError=null,queryPause=false}={}){
 const tabs=new Map(initial.map(t=>[t.id,{...t}])), calls=[], removed=[], pending=[], failures=new Set(), timers=new Map(), ctxs=new Map();
 let next=100,seq=0,nonce=100,connect=null,paused=false,offPaused=false,closeError=false,closePaused=false,queryPaused=queryPause;
 const offCreates=[],offPending=[],offClosed=[],closing=[],queries=[];let docs=[...documents],closeAttempts=0;
 const chrome={runtime:{id:'test',getURL:file=>file==='raidlab-offscreen.html'?OFF:HOST,onConnect:{addListener:f=>connect=f},
   ...(limited?{}:{getContexts:async filter=>{
    if(filter?.contextTypes?.includes('OFFSCREEN_DOCUMENT')){if(queryError)throw Error(queryError);if(queryPaused)return new Promise(resolve=>queries.push(()=>resolve(docs)));return docs;}
    return [...ctxs].map(([tabId,documentUrl])=>({tabId,documentUrl}));
   }})},
  storage:{session:{get:async k=>({[k]:journal[k]}),set:async values=>Object.assign(journal,values),remove:async k=>{delete journal[k];}}},
  tabs:{onRemoved:event(),query:async()=>{if(noquery)throw Error('Tabs query unavailable');return [...tabs.values()];},get:async id=>{
    if(!tabs.has(id))throw Error('No tab with id: '+id);
    return {...tabs.get(id)};
  },create:opts=>{
    const id=++next;
    calls.push({id,url:opts.url});tabs.set(id,{id,url:opts.url});
    return paused?new Promise(resolve=>pending.push(()=>resolve({id}))):Promise.resolve({id});
  },remove:async id=>{
    if(failures.has(id))throw Error('暂时无法关闭标签');
    removed.push(id);tabs.delete(id);ctxs.delete(id);chrome.tabs.onRemoved.fire(id);
  }}};
 if(offscreen)chrome.offscreen={
   createDocument:opts=>{
     offCreates.push(opts);if(createError)return Promise.reject(Error(createError));
     if(docs.length)throw Error('Only a single offscreen document may be created');
     const context={documentUrl:OFF,documentId:'off-'+offCreates.length,contextType:'OFFSCREEN_DOCUMENT'};
     if(offPaused)return new Promise(resolve=>offPending.push(()=>{docs=[context];resolve();}));
     docs=[context];return Promise.resolve();
   },closeDocument:async()=>{
     closeAttempts++;if(closeError)throw Error('temporary close failure');
     const finish=()=>{offClosed.push(...docs);docs=[];};
     if(closePaused)return new Promise(resolve=>closing.push(()=>{finish();resolve();}));
     finish();
   }
 };
 const restart=()=>vm.runInNewContext(fs.readFileSync(require.resolve('../raidlab-background.js'),'utf8'),
  {chrome,setTimeout:(f,ms)=>{const id=++seq;timers.set(id,{f,ms});return id;},clearTimeout:id=>timers.delete(id),crypto:{randomUUID:()=>uuid(++nonce)}});
 restart();
 return{tabs,calls,removed,pending,failures,ctxs,journal,restart,send:p=>connect(p),
   offCreates,offPending,offClosed,get docs(){return docs;},
   offPause:()=>{offPaused=true;},offResume:()=>{offPaused=false;for(const f of offPending.splice(0))f();},
   blockClose:value=>{closeError=value;},get closeAttempts(){return closeAttempts;},
   pauseClose:()=>{closePaused=true;},resumeClose:()=>{closePaused=false;for(const f of closing.splice(0))f();},
   pauseQuery:()=>{queryPaused=true;},resumeQuery:()=>{queryPaused=false;for(const f of queries.splice(0))f();},
   async expire(ms){for(const [id,t] of [...timers])if(t.ms===ms){timers.delete(id);t.f();}await tick();},
   pause:()=>{paused=true;},resume:()=>{paused=false;for(const f of pending.splice(0))f();},
   async retry(){for(const [id,t] of [...timers])if(t.ms===1000){timers.delete(id);t.f();}await tick();},
   closeTab(id){tabs.delete(id);ctxs.delete(id);chrome.tabs.onRemoved.fire(id);}
 };
}

test('移动浏览器 URL 权限缺失不放行重复创建；宿主消失后跨游戏标签也仅开一个',async()=>{
 const h=browser({limited:true});await tick();
 const a=port('pcg-raid-client',GAME,1),b=port('pcg-elite-client',GAME,2);
 h.send(a);await tick();const {id}=h.calls[0];
 h.tabs.set(id,{id,status:'loading'});h.send(b);a.disconnect();await tick();
 assert.equal(h.calls.length,1);assert.deepEqual(h.removed,[]);
 await h.retry();assert.equal(h.calls.length,1);
 h.closeTab(id);await h.retry();
 assert.equal(h.calls.length,2);assert.equal(h.tabs.size,1);
 b.disconnect();await tick();assert.equal(h.tabs.size,0);
});
test('创建未返回时取消：已创建的 pendingUrl 宿主确认关闭后，下一位才启动',async()=>{
 const h=browser();await tick();h.pause();
 const a=port('pcg-raid-client',GAME,1),b=port('pcg-elite-client',GAME,1);
 h.send(a);await tick();const {id,url}=h.calls[0];
 h.tabs.set(id,{id,url:'about:blank',pendingUrl:url,status:'loading'});
 h.send(b);a.disconnect();await tick();assert.equal(h.calls.length,1);
 h.resume();await tick();assert.deepEqual(h.removed,[id]);assert.equal(h.calls.length,2);
 b.disconnect();await tick();assert.equal(h.tabs.size,0);
});
test('tabs.remove 失败时保留租约，不再开新页；重试成功释放下一位',async()=>{
 const h=browser();await tick();const a=port('pcg-raid-client',GAME,1),b=port('pcg-elite-client',GAME,1);
 h.send(a);await tick();const {id}=h.calls[0];h.failures.add(id);
 h.send(b);a.disconnect();await tick();assert.equal(h.calls.length,1);assert.equal(h.journal[LEASE].tab,id);
 h.failures.delete(id);await h.retry();assert.equal(h.calls.length,2);
 b.disconnect();await tick();assert.equal(h.tabs.size,0);assert.equal(h.journal[LEASE],undefined);
});
test('MV3 重启清理旧版精确宿主、pendingUrl 和扩展真实上下文；游戏页、普通扩展页、跳转中的用户页不动',async()=>{
 const journal={[LEASE]:{token:'raid:'+uuid(3),tab:3}};
 const h=browser({journal,initial:[{id:1,url:old(1)},{id:2,pendingUrl:old(2)},{id:3},{id:4,url:GAME},
  {id:5,url:HOST},{id:6,url:HOST+'#unrelated'},{id:7,url:old(7),pendingUrl:GAME}]});
 h.ctxs.set(3,old(3));await tick();
 assert.deepEqual(h.removed.sort(),[1,2,3]);assert.deepEqual([...h.tabs.keys()].sort(),[4,5,6,7]);
 assert.equal(journal[LEASE],undefined);
 const a=port('pcg-raid-client',GAME,4);h.send(a);await tick();const {id}=h.calls[0];
 // 进程失去内存但会话租约保留；重启再收回该宿主。
 h.restart();await tick();assert.ok(h.removed.includes(id));assert.ok(h.tabs.has(4));
});
test('宿主页面端口断开时只关闭自身标签；即使 Tab.url 未授权也能从自身文档证明身份',async()=>{
 const href=HOST+'#elite:'+uuid(1), code=fs.readFileSync(require.resolve('../raidlab-page.js'),'utf8');
 for(const mode of ['normal','nourl','navigated','pagehide','notmanaged','invalidtab']){
  const removed=[],disconnects=event(),events={};
  const loc={href:mode==='notmanaged'?HOST:href,hash:mode==='notmanaged'?'':'#elite:'+uuid(1),origin:'chrome-extension://test'};
  const frame={remove(){},contentWindow:{postMessage(){}}};
  const ctx={location:loc,crypto:{randomUUID:()=>uuid(9)},document:{createElement:()=>frame,body:{appendChild(){}}},
    chrome:{runtime:{getURL:file=>file==='raidlab-page.html'?HOST:'chrome-extension://test/'+file,connect:()=>({onMessage:event(),onDisconnect:disconnects})},
      tabs:{getCurrent:async()=>({id:mode==='invalidtab'?undefined:77,...(mode==='nourl'?{}:{url:mode==='navigated'?GAME:href})}),remove:async id=>removed.push(id)}},
    addEventListener:(name,fn)=>events[name]=fn};
  ctx.window=ctx;vm.runInNewContext(code,ctx);
  if(mode==='pagehide')events.pagehide();
  disconnects.fire();await tick();
  assert.deepEqual(removed,['normal','nourl'].includes(mode)?[77]:[],mode);
 }
});
test('没有绑定的旧宿主连接时关闭其本身，不影响同标签 ID 已跳转的网页',async()=>{
 const h=browser();await tick();
 h.tabs.set(81,{id:81,url:old(81)});h.tabs.set(82,{id:82,url:GAME});
 const a=port('pcg-raid-host',old(81),81),b=port('pcg-raid-host',old(82),82);
 h.send(a);h.send(b);await tick();
 assert.equal(a.dead,true);assert.equal(b.dead,true);assert.deepEqual(h.removed,[81]);assert.ok(h.tabs.has(82));
});

test('兼容移动端枚举不可用：允许首个任务；URL未知时仍不再建，等自关闭',async()=>{
 const h=browser({limited:true,noquery:true});await tick();
 const a=port('pcg-raid-client',GAME,1),b=port('pcg-elite-client',GAME,1);
 h.send(a);await tick();const {id}=h.calls[0];assert.ok(id);
 h.tabs.set(id,{id,status:'loading'});h.send(b);a.disconnect();await tick();
 assert.equal(h.calls.length,1);h.closeTab(id);await h.retry();
 assert.equal(h.calls.length,2);b.disconnect();await tick();assert.equal(h.tabs.size,0);
});


function offPort(id,overrides={}){
 const p=port('pcg-raid-offscreen',OFF,-1);
 p.sender={id:'test',url:OFF,documentId:id,...overrides};return p;
}
test('Chrome 官方隐藏宿主：游戏入口请求配队/模拟都不创建新标签，严格离屏文档握手后才分发',async()=>{
 const h=browser({offscreen:true});await tick();
 const a=port('pcg-raid-client',GAME,1),b=port('pcg-elite-client',GAME,2);
 h.send(a);await tick();assert.equal(h.offCreates.length,1);assert.equal(h.calls.length,0);
 assert.equal(h.offCreates[0].url,'raidlab-offscreen.html');assert.ok(h.offCreates[0].reasons.includes('IFRAME_SCRIPTING'));
 const wrong=offPort('made-up');h.send(wrong);await tick();assert.equal(wrong.dead,true);
 const tabSpoof=offPort(h.docs[0].documentId,{tab:{id:99},frameId:0});h.send(tabSpoof);await tick();assert.notEqual(tabSpoof.messages.length,1);
 const host=offPort(h.docs[0].documentId);h.send(host);await tick();const token=host.messages[0].hostSetup;
 assert.ok(token.startsWith('raid:'));assert.equal(a.messages.length,0);
 host.onMessage.fire({hostReady:'wrong'});assert.equal(a.messages.length,0);
 host.onMessage.fire({hostReady:token});assert.equal(a.messages[0].ready,true);
 a.onMessage.fire({name:'away',id:1,token:'request'});assert.equal(host.messages.at(-1).name,'away');
 host.onMessage.fire({id:1,token:'request',result:true});assert.equal(a.messages.at(-1).result,true);
 h.send(b);a.disconnect();await tick();assert.equal(h.offClosed.length,1);assert.equal(h.offCreates.length,2);
 assert.equal(h.calls.length,0);const elite=offPort(h.docs[0].documentId);h.send(elite);await tick();
 assert.ok(elite.messages[0].hostSetup.startsWith('elite:'));b.disconnect();await tick();assert.equal(h.docs.length,0);
});
test('隐藏宿主创建延迟取消、关闭失败时都不回退开标签或创建第二个',async()=>{
 const h=browser({offscreen:true});await tick();h.offPause();
 const a=port('pcg-raid-client',GAME,1),b=port('pcg-elite-client',GAME,1);
 h.send(a);await tick();assert.equal(h.offCreates.length,1);
 h.send(b);a.disconnect();await tick();assert.equal(h.calls.length,0);assert.equal(h.offCreates.length,1);
 h.blockClose(true);h.offResume();await tick();assert.equal(h.docs.length,1);assert.equal(h.offCreates.length,1);
 h.blockClose(false);await h.retry();assert.equal(h.offCreates.length,2);assert.equal(h.calls.length,0);
 b.disconnect();await tick();assert.equal(h.docs.length,0);
});
test('离屏创建明确结束且证明没有文档才回退单标签；暂时创建失败也可安全回退',async()=>{
 for(const [error,fallback] of [['Offscreen is not supported on this platform',true],['internal create error',true]]){
  const h=browser({offscreen:true,createError:error});await tick();const a=port('pcg-raid-client',GAME,1);
  h.send(a);await tick();assert.equal(h.offCreates.length,1);
  assert.equal(h.calls.length,fallback?1:0);
  if(fallback){a.disconnect();await tick();assert.equal(h.tabs.size,0);}else assert.equal(a.dead,true);
 }
 const h=browser({offscreen:true,queryError:'API unavailable'});await tick();
 const a=port('pcg-raid-client',GAME,1);h.send(a);await tick();assert.equal(h.calls.length,1);assert.equal(h.offCreates.length,0);
 a.disconnect();await tick();
});
test('MV3重启收掉准确的旧离屏文档和旧临时宿主；不关闭其他扩展业务离屏文档',async()=>{
 const oldDoc={contextType:'OFFSCREEN_DOCUMENT',documentUrl:OFF,documentId:'old'};
 const h=browser({offscreen:true,documents:[oldDoc],initial:[{id:1,url:old(1)},{id:2,url:GAME}]});
 await tick();assert.equal(h.offClosed.length,1);assert.deepEqual(h.removed,[1]);assert.ok(h.tabs.has(2));
 const a=port('pcg-raid-client',GAME,2);h.send(a);await tick();assert.equal(h.docs.length,1);
 h.restart();await tick();assert.equal(h.docs.length,0);assert.equal(h.offClosed.length,2);assert.equal(h.calls.length,0);
 const foreign={contextType:'OFFSCREEN_DOCUMENT',documentUrl:'chrome-extension://test/other.html',documentId:'other'};
 const other=browser({offscreen:true,documents:[foreign]});await tick();const b=port('pcg-raid-client',GAME,2);
 other.send(b);await tick();assert.equal(b.dead,true);assert.equal(other.offClosed.length,0);assert.equal(other.calls.length,0);
 assert.deepEqual(other.docs,[foreign]);
});
test('隐藏宿主页仅在后台握手后构建同一沙箱 iframe，断开后卸载并用 runtime 唤醒清理',async()=>{
 const frames=[],out=[],runtimeCalls=[],events={};let channel;
 const p={onMessage:event(),onDisconnect:event(),postMessage:d=>out.push(d)};
 class Channel {constructor(){this.port1={close(){}};this.port2={};channel=this;}}
 const frame={setAttribute(k,v){this[k]=v;},addEventListener(){},contentWindow:{postMessage(){}},remove(){this.removed=true;}};
 const ctx={location:{href:OFF,hash:'',origin:'chrome-extension://test'},crypto:{randomUUID:()=>uuid(99)},MessageChannel:Channel,
  document:{createElement:()=>frame,body:{appendChild(f){frames.push(f);}}},
  chrome:{runtime:{getURL:file=>'chrome-extension://test/'+file,connect:({name})=>{assert.equal(name,'pcg-raid-offscreen');return p;},
    sendMessage:async d=>runtimeCalls.push(d)}},addEventListener:(name,fn)=>events[name]=fn};
 ctx.window=ctx;vm.runInNewContext(fs.readFileSync(require.resolve('../raidlab-page.js'),'utf8'),ctx);
 assert.equal(frames.length,0);p.onMessage.fire({hostSetup:'invalid'});assert.equal(frames.length,0);
 const token='raid:'+uuid(2);p.onMessage.fire({hostSetup:token});
 assert.equal(frames.length,1);assert.equal(frame.sandbox,'allow-scripts');assert.equal(frame.src,'chrome-extension://test/sandbox/raidlab.html');
 assert.equal(out.length,0,'outer iframe creation is not engine readiness');channel.port1.onmessage({data:{token:'wrong',ready:true}});assert.equal(out.length,0);channel.port1.onmessage({data:{token:uuid(99),ready:true}});assert.equal(out[0].hostReady,token);p.onDisconnect.fire();await tick();assert.equal(frame.removed,true);
 assert.equal(runtimeCalls[0].type,'pcg-raid-offscreen-disconnected');
 const manifest=require('../manifest.json');assert.ok(manifest.permissions.includes('offscreen'));
 assert.ok(!JSON.stringify(manifest.web_accessible_resources).includes('raidlab-offscreen.html'));
 assert.ok(require('../scripts/package.cjs').files().includes('raidlab-offscreen.html'));
});

test('空闲清理与新客户端竞争时共享同一清理航班，不会把刚刚创建的隐藏宿主清掉',async()=>{
 const stale={contextType:'OFFSCREEN_DOCUMENT',documentUrl:OFF,documentId:'old'};
 const h=browser({offscreen:true,documents:[stale],queryPause:true});
 await tick(); // 首次上下文查询未返回
 await h.expire(8000);await tick(); // 启动清理超时，预定空闲清理
 await h.retry(); // 空闲清理正在查询
 const a=port('pcg-raid-client',GAME,1);h.send(a);await tick();assert.equal(h.offCreates.length,0);
 h.resumeQuery();await tick();assert.equal(h.offClosed.length,1);assert.equal(h.offCreates.length,1);
 assert.equal(h.docs.length,1);assert.notEqual(h.docs[0].documentId,'old');
 a.disconnect();await tick();assert.equal(h.docs.length,0);
});
test('离屏创建 API 没响应时任务有终态，但迟到的创建未核实结束前不再新建',async()=>{
 const h=browser({offscreen:true});await tick();h.offPause();
 const a=port('pcg-raid-client',GAME,1),b=port('pcg-raid-client',GAME,2);
 h.send(a);await tick();assert.equal(h.offCreates.length,1);await h.expire(8000);
 assert.equal(a.dead,true);h.send(b);await h.retry();assert.equal(h.offCreates.length,1);assert.equal(h.calls.length,0);
 h.offResume();await tick();await h.retry();assert.equal(h.offClosed.length,1);assert.equal(h.offCreates.length,2);
 b.disconnect();await tick();assert.equal(h.docs.length,0);
});
test('离屏关闭 API 没响应时不重复调用关闭或创建；原调用真正完成后再启动下一任务',async()=>{
 const h=browser({offscreen:true});await tick();const a=port('pcg-raid-client',GAME,1),b=port('pcg-raid-client',GAME,2);
 h.send(a);await tick();h.pauseClose();h.send(b);a.disconnect();await tick();assert.equal(h.closeAttempts,1);
 await h.expire(8000);await h.retry();assert.equal(h.offCreates.length,1);assert.equal(h.closeAttempts,1);assert.equal(h.calls.length,0);
 h.resumeClose();await tick();await h.retry();assert.equal(h.offCreates.length,2);
 b.disconnect();await tick();assert.equal(h.docs.length,0);
});

test('离屏已创建却没有 port/engine ready：在同一配队客户端上严格关旧宿主，再启单一非活动回退标签，真实客户端仅提交一次',async()=>{
 const h=browser({offscreen:true});await tick();let server,client,requests=0;
 const chrome={runtime:{connect({name}){
  client={onMessage:event(),onDisconnect:event(),postMessage(d){server.onMessage.fire(d);},disconnect(){server.disconnect();}};
  server=port(name,GAME,1);const stop=server.disconnect.bind(server);server.disconnect=()=>{if(!server.dead){stop();client.onDisconnect.fire();}};
  server.postMessage=d=>client.onMessage.fire(d);h.send(server);return client;
 }}};
 const ctx={chrome,crypto:require('node:crypto').webcrypto,setTimeout,clearTimeout,setInterval,clearInterval};ctx.window=ctx;vm.runInNewContext(fs.readFileSync(require.resolve('../elite-loader.js'),'utf8'),ctx);
 const result=ctx.PCG_WASM_ENGINE.call('list');await tick();assert.equal(h.offCreates.length,1);assert.equal(h.calls.length,0);
 const off=offPort(h.docs[0].documentId);h.send(off);await tick();const oldToken=off.messages[0].hostSetup;
 assert.equal(server.dead,undefined);assert.equal(requests,0);await h.expire(6000);assert.equal(h.offClosed.length,1);assert.equal(h.docs.length,0);assert.equal(h.calls.length,1);assert.equal(server.dead,undefined);
 off.onMessage.fire({hostReady:oldToken});const {id,url}=h.calls[0];const host=port('pcg-raid-host',url,id);host.postMessage=d=>{requests++;host.onMessage.fire({id:d.id,token:d.token,type:'result',result:['目录']});};h.send(host);
 assert.deepEqual(await result,['目录']);await tick();assert.equal(requests,1);assert.equal(h.tabs.size,0);
});
test('离屏已验证端口 ready 前断开可降级；发送过模拟请求后断线永不重发或降级',async()=>{
 const h=browser({offscreen:true});await tick();const a=port('pcg-raid-client',GAME,1);h.send(a);await tick();const off=offPort(h.docs[0].documentId);h.send(off);await tick();off.disconnect();await tick();
 assert.equal(h.offClosed.length,1);assert.equal(h.calls.length,1);assert.equal(a.dead,undefined);a.disconnect();await tick();
 const b=browser({offscreen:true});await tick();const c=port('pcg-raid-client',GAME,1);b.send(c);await tick();const p=offPort(b.docs[0].documentId);b.send(p);await tick();
 p.onMessage.fire({hostReady:p.messages[0].hostSetup});c.onMessage.fire({name:'away',id:1,token:'request'});p.disconnect();await tick();assert.equal(c.dead,true);assert.equal(b.calls.length,0);assert.equal(b.docs.length,0);
});
test('握手超时但离屏关闭未确认时绝不建标签；关闭成功后才建；期间用户取消则不建',async()=>{
 for(const cancel of [false,true]){
  const h=browser({offscreen:true});await tick();const a=port('pcg-raid-client',GAME,1);h.send(a);await tick();h.pauseClose();
  await h.expire(6000);assert.equal(h.closeAttempts,1);assert.equal(h.calls.length,0);assert.equal(h.docs.length,1);
  if(cancel)a.disconnect();await h.retry();assert.equal(h.calls.length,0);assert.equal(h.closeAttempts,1);h.resumeClose();await tick();
  assert.equal(h.docs.length,0);assert.equal(h.calls.length,cancel?0:1);if(!cancel)a.disconnect();await tick();assert.equal(h.tabs.size,0);
 }
});
test('离屏可选字段省略：documentId+真实 sender URL 可核验；若无法核验只能在当前独立成功租约下关闭并降级',async()=>{
 const h=browser({offscreen:true});await tick();const a=port('pcg-raid-client',GAME,1);h.send(a);await tick();const id=h.docs[0].documentId;delete h.docs[0].documentUrl;
 const p=offPort(id,{frameId:-1});h.send(p);await tick();assert.ok(p.messages[0].hostSetup);p.onMessage.fire({hostReady:p.messages[0].hostSetup});assert.equal(a.messages[0].ready,true);a.disconnect();await tick();assert.equal(h.docs.length,0);assert.equal(h.calls.length,0);
 const b=browser({offscreen:true});await tick();const c=port('pcg-elite-client',GAME,1);b.send(c);await tick();delete b.docs[0].documentUrl;delete b.docs[0].documentId;
 await b.expire(6000);assert.equal(b.offClosed.length,1);assert.equal(b.calls.length,1);c.disconnect();await tick();assert.equal(b.tabs.size,0);
});
test('无法确认关闭最终超时：保留离屏租约，后台不会自动开任何另一个宿主',async()=>{
 const h=browser({offscreen:true});await tick();const a=port('pcg-raid-client',GAME,1);h.send(a);await tick();h.pauseClose();await h.expire(6000);await h.expire(8000);
 assert.equal(a.dead,true);await h.retry();assert.equal(h.calls.length,0);assert.equal(h.closeAttempts,1);assert.equal(h.journal[LEASE].kind,'offscreen');
 h.resumeClose();await tick();await h.retry();assert.equal(h.docs.length,0);assert.equal(h.journal[LEASE],undefined);assert.equal(h.calls.length,0);
});

test('真实自有 URL 不要求可选 documentId：重启和当次创建皆能安全回收，不触及别的 URL',async()=>{
 const h=browser({offscreen:true,documents:[{contextType:'OFFSCREEN_DOCUMENT',documentUrl:OFF}]});await tick();assert.equal(h.offClosed.length,1);
 const a=port('pcg-elite-client',GAME,1);h.send(a);await tick();delete h.docs[0].documentId;await h.expire(6000);assert.equal(h.offClosed.length,2);assert.equal(h.calls.length,1);a.disconnect();await tick();
 const other=browser({offscreen:true,documents:[{contextType:'OFFSCREEN_DOCUMENT',documentUrl:HOST}]});await tick();assert.equal(other.offClosed.length,0);
});


test('离线客户端收到具体宿主错误；握手超时和已发送后中断均不重发',async()=>{
 const h=browser({offscreen:true});await tick();
 const a=port('pcg-raid-client',GAME,1);h.send(a);await tick();h.pauseClose();
 await h.expire(6000);await h.expire(8000);
 assert.match(a.messages.at(-1).hostError,/回退失败/);assert.equal(a.dead,true);assert.equal(h.calls.length,0);
 const b=browser({offscreen:true});await tick();
 const c=port('pcg-raid-client',GAME,1);b.send(c);await tick();
 const p=offPort(b.docs[0].documentId);b.send(p);await tick();
 p.onMessage.fire({hostReady:p.messages[0].hostSetup});
 c.onMessage.fire({name:'init',id:1,token:'client'});p.disconnect();await tick();
 assert.match(c.messages.at(-1).hostError,/计算连接中断.*未自动重发/);assert.equal(c.dead,true);
 assert.equal(p.messages.filter(d=>d.name==='init').length,1);assert.equal(b.calls.length,0);
});
