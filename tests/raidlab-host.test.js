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
 const own='chrome-extension://test/raidlab-page.html',token='a'.repeat(36);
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
 vm.runInNewContext(fs.readFileSync(require.resolve('../raidlab-background.js'),'utf8'),{chrome,setTimeout,clearTimeout,crypto:{randomUUID:()=>String(next)}});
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
