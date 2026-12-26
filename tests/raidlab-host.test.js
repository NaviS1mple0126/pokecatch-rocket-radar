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
 assert.deepEqual(calls,['init','away']);assert.match(sent.at(-1).error,/账号已变化/);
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

const HOST='chrome-extension://test/raidlab-page.html', GAME='https://pokecatch-online.app/';
const LEASE='pcg.raidHost.lease.v1', uuid=n=>'aaaaaaaa-aaaa-4aaa-8aaa-'+String(n).padStart(12,'0');
const old=n=>HOST+'#raid:'+uuid(n), tick=()=>new Promise(setImmediate);
function event(){const listeners=[];return{addListener:f=>listeners.push(f),fire:(...args)=>listeners.forEach(f=>f(...args))};}
function port(name,url,id){return {name,sender:{id:'test',url,frameId:0,tab:{id}},onMessage:event(),onDisconnect:event(),messages:[],postMessage(x){this.messages.push(x);},disconnect(){if(!this.dead){this.dead=true;this.onDisconnect.fire();}}};}
function browser({initial=[],journal={},limited=false,noquery=false}={}){
 const tabs=new Map(initial.map(t=>[t.id,{...t}])), calls=[], removed=[], pending=[], failures=new Set(), timers=new Map(), ctxs=new Map();
 let next=100,seq=0,nonce=100,connect=null,paused=false;
 const chrome={runtime:{id:'test',getURL:()=>HOST,onConnect:{addListener:f=>connect=f},
   ...(limited?{}:{getContexts:async()=>[...ctxs].map(([tabId,documentUrl])=>({tabId,documentUrl}))})},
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
 const restart=()=>vm.runInNewContext(fs.readFileSync(require.resolve('../raidlab-background.js'),'utf8'),
  {chrome,setTimeout:(f,ms)=>{const id=++seq;timers.set(id,{f,ms});return id;},clearTimeout:id=>timers.delete(id),crypto:{randomUUID:()=>uuid(++nonce)}});
 restart();
 return{tabs,calls,removed,pending,failures,ctxs,journal,restart,send:p=>connect(p),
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
