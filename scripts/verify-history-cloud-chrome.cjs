// 真实 Chrome 双标签历史 SDK/原生云回执验证。仅固定完整摘要，独立扩展/用户数据目录，禁止真实连接。
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
require('../sandbox/offline-compat.js');
const {fixture}=require('./verify-historical-nursery.cjs');
const root=path.resolve(__dirname,'..'),digest=b=>crypto.createHash('sha256').update(b).digest('hex'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const vendorHash='8596965fe918e656600a1b568d3a168f5c0d3d22a600886bb6f44a6555db01e7',reviewed=new Set(['a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f','ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171']);
function fixed(file,allowed){const b=fs.readFileSync(file),sha=digest(b);assert(b.length<12000000&&allowed.has(sha),'拒绝运行未审核历史文件');return {sha,text:new TextDecoder('utf-8',{fatal:true}).decode(b)};}
function nativeGame(raw,sha){
 const ce=sha.startsWith('ce02'),at=raw.indexOf('.Cloud=function(){'),end=raw.indexOf(ce?'return Gi}()':'return xl}()',at);
 assert(at>=0&&end>at&&end-at<100000);
 const tag=ce?'function un(Me,da,Ha,Bs,yn,Un,u){if(Me.error?.message!=="moved"||Me.status!==503||X?.id!==u)return Me;':'function Mn(xe,ca,o,z,Pe,ot,Qt){if(!Wa("moved",xe.error,xe.status)||j?.id!==Qt)return xe;';
 assert(raw.slice(at,end).includes(tag));
 // 与 Node 历史隔离测试同一最小探针，仅初始化合成旧云准备状态，调用/观察原生闭包，不替换其业务。
 const probe=ce?'Gi.__migrationFixture={readySDK:()=>{if(!X||!T)throw Error("SDK 尚未真实登入");Oo=X.id;rt=!0;St=!0;Et=!1;dt(!1);Ma()},submit:dn,binding:()=>({owner:X?.id??null,baseOwner:$t()?.user??null,base:$t()?.base??null})};':
 'xl.__migrationFixture={readySDK:()=>{if(!j||!C)throw Error("SDK 尚未真实登入");En=j.id;at=!0;yt=!0;Et=!1;ra(!1);wa()},submit:po,binding:()=>({owner:j?.id??null,baseOwner:St()?.user??null,base:St()?.base??null})};';
 const hooked=raw.slice(0,end)+probe+raw.slice(end);
 const marker=/([\w$]+\s*=\s*)(?=new Proxy\(Object\.create\(null\),\s*\{get:)/g;
 const matches=[...hooked.matchAll(marker)];assert.equal(matches.length,1,'原生命名空间锚点变化');
 const source=globalThis.PCG_OFFLINE_COMPAT.sourceWithoutStartup(hooked.replace(marker,'$1__raidGame='));
 const rt=fs.readFileSync(path.join(root,'sandbox/raidlab-runtime.js'),'utf8');
 let environment=rt.slice(rt.indexOf('function memoryStorage('),rt.indexOf('// Only specialize'));
 assert(environment.includes('function environment(data,clock)'));
 environment=environment.replace('console:blank,supabase:blank','console:blank,supabase:window.historyCloudSdkFacade')
  .replace('localStorage:memoryStorage(data),sessionStorage:memoryStorage(new Map())','localStorage:window.localStorage,sessionStorage:window.sessionStorage')
  .replace('  const scope=new Proxy(world','  world.setTimeout=window.historyCloudTimer;world.clearTimeout=window.historyCloudClearTimer;\n  const scope=new Proxy(world');
 // 外部 JS 文件由 Chrome 执行，不使用 eval/unsafe-eval。游戏内部用同一隔离惰性 DOM 与原样业务。
 const seed=fixture();seed.mons[0].level=4;seed.adv.paused=true;
 return environment+'\nwindow.historyCloudClock={time:0,raidTime:'+seed.lastTick+'};localStorage.setItem("gachamon-save-v1",'+JSON.stringify(JSON.stringify(seed))+');\n'+
 'window.historyNativeReady=false;const historyGameScope=environment(new Map(),window.historyCloudClock);\ntry{(function(scope){with(scope){\n'+source+
 '\n}})(historyGameScope);\nconst nativeNamespace=historyGameScope.__raidGame;nativeNamespace.Clock.now=()=>window.historyCloudClock.raidTime;nativeNamespace.Clock.steady=()=>window.historyCloudClock.raidTime;window.historyCloud.initGame(nativeNamespace);window.historyNativeReady=true; }catch(error){window.historyNativeError=String(error?.stack||error)}\n';
}
function prepare(temp,appPath,vendorPath){
 const app=fixed(appPath,reviewed),vendor=fixed(vendorPath,new Set([vendorHash])),extension=path.join(temp,'extension');fs.mkdirSync(extension,{recursive:true});
 const write=(name,src)=>fs.writeFileSync(path.join(extension,name),src);
 const manifest={manifest_version:3,name:'Rocket isolated SDK history check',version:'1.0.0',
  content_security_policy:{extension_pages:"script-src 'self'; object-src 'none'; connect-src 'none'; img-src 'self' data:; frame-src 'none'; form-action 'none'; base-uri 'none'"}};
 write('manifest.json',JSON.stringify(manifest));write('vendor.js',vendor.text);
 write('epoch.js',fs.readFileSync(path.join(root,'cloud-account-epoch.js'),'utf8'));write('page.js',fs.readFileSync(path.join(root,'scripts/history-cloud-chrome-page.js'),'utf8'));
 write('game.js',nativeGame(app.text,app.sha));
 const html='<!doctype html><meta charset="utf-8"><title>Isolated SDK test</title><script defer src="vendor.js"></script><script defer src="epoch.js"></script><script defer src="page.js"></script>';
 write('primary.html',html+'<script defer src="game.js"></script>');write('secondary.html',html);
 return {sha:app.sha,vendorSha:vendor.sha,extension,temp};
}
async function verify(prepared,exe){
 const browser=spawn(exe,['--headless=new','--enable-unsafe-extension-debugging','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+path.join(prepared.temp,'profile'),'--load-extension='+prepared.extension,'about:blank'],{windowsHide:true,stdio:'ignore'});
 let ws;
 try{
  const portFile=path.join(prepared.temp,'profile','DevToolsActivePort');
  for(let n=0;n<100&&!fs.existsSync(portFile);n++)await wait(100);assert(fs.existsSync(portFile),'Chrome 调试端口未启动');
  const [port,endpoint]=fs.readFileSync(portFile,'utf8').trim().split(/\r?\n/);ws=new WebSocket('ws://127.0.0.1:'+port+endpoint);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
  const pending=new Map(),unexpected=new Set();let next=0;
  ws.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){clearTimeout(p.timer);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}
   if(m.method==='Network.requestWillBeSent'){const url=m.params?.request?.url||'';if(/^https?:/i.test(url))unexpected.add(new URL(url).origin);}};
  const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++next,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP 超时 '+method))},60000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,sessionId}));});
  const ext=await call('Extensions.loadUnpacked',{path:prepared.extension});assert(ext.id);
  const open=async name=>{const {targetId}=await call('Target.createTarget',{url:'chrome-extension://'+ext.id+'/'+name,background:false}),{sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
   await call('Network.enable',{},sessionId);const run=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},sessionId);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
   return {targetId,run};};
  const a=await open('primary.html'),b=await open('secondary.html');assert.notEqual(a.targetId,b.targetId);
  const focus=t=>call('Target.activateTarget',{targetId:t.targetId});
  const until=async(fn,label)=>{for(let i=0;i<200;i++){const v=await fn();if(v)return v;await wait(50)}throw Error('等待 '+label+' 超时')};
  await until(async()=>{const s=await a.run('({ready:window.historyNativeReady===true,error:window.historyNativeError??null})');if(s.error)throw Error('真实原生 Cloud 初始化 '+s.error);return s.ready},'真实游戏初始化');
  await until(()=>b.run('typeof historyCloud==="object"'),'第二标签初始化');
  const A=(x)=>a.run('historyCloud.'+x),B=(x)=>b.run('historyCloud.'+x),status=()=>A('status()');
  const owner=id=>until(async()=>{const x=await status();return x.owner===id&&x.sdkUser===id?x:null},'主标签真实 SDK/Cloud owner '+id);
  const sign=async(t,id)=>{await t('signin('+JSON.stringify(id)+')');return owner(id)};
  // SDK 的 INITIAL_SESSION 异步读取存储会重新建立同 ID 对象，先等两边初始通知结束。
  await until(async()=>(await status()).events.some(e=>e.event==='INITIAL_SESSION'),'主标签初始 SDK 会话');
  await until(async()=>(await B('status()')).events.some(e=>e.event==='INITIAL_SESSION'),'第二标签初始 SDK 会话');
  await sign(A,'synthetic-A');await until(async()=>(await B('status()')).sdkUser==='synthetic-A','第二标签真实广播');
  const sa=await status(),sb=await B('status()');assert(sa.realBroadcast&&sb.realBroadcast&&sa.origin===sb.origin);
  await A('localInit()');
  const rows={},base=await A('current()');await A('refresh()');const renewed=await A('current()'),refreshSignals=(await status()).signals;
  assert.equal(renewed.owner,base.owner);assert.equal(renewed.epoch,base.epoch+1);assert.equal(refreshSignals.at(-1).ownerChanged,false);assert.equal(refreshSignals.at(-1).sessionRefChanged,true);
  const start=()=>A('start()'),finish=()=>A('finish()');
  let s=await start();rows.sameAccount={start:s,end:await finish()};assert.equal(rows.sameAccount.end.after.epoch,s.before.epoch);
  s=await start();await sign(A,'synthetic-B');rows.sameTabSwitch={start:s,end:await finish()};
  await sign(A,'synthetic-A');s=await start();await sign(B,'synthetic-B');rows.crossTabSwitch={start:s,end:await finish()};
  await sign(A,'synthetic-A');s=await start();await B('signout()');await owner(null);rows.crossTabLogout={start:s,end:await finish()};
  await sign(A,'synthetic-A');s=await start();await focus(a);const timeout=await A('beginLogout()');rows.timeoutLogout={start:s,timeout,end:await finish()};
  await sign(A,'synthetic-A');s=await start();await focus(a);const timeoutReauth=await A('beginLogout()');await sign(B,'synthetic-B');rows.timeoutReauth={start:s,timeout:timeoutReauth,end:await finish()};
  await sign(A,'synthetic-A');s=await start();await B('signout()');await owner(null);await sign(B,'synthetic-A');rows.sameAccountRoundTrip={start:s,end:await finish()};
  await sign(A,'synthetic-A');s=await start();await A('reloadGame()');rows.sameAccountReload={start:s,end:await finish()};
  for(const [k,v] of Object.entries(rows)){assert.equal(v.end.wire.length,2,k);assert.equal(v.end.wire[0].id,v.end.wire[1].id,k);assert.deepEqual(v.end.local,{level:5,stock:1});
   if(k==='sameAccount')assert(v.end.result&&v.end.after.epoch===v.start.before.epoch,k);
   else assert(v.end.after.epoch>v.start.before.epoch,k);
   if(k.includes('Logout'))assert(!v.end.result&&v.end.error&&v.end.after.owner===null,k);
   if(['sameTabSwitch','crossTabSwitch','timeoutReauth','sameAccountRoundTrip','sameAccountReload'].includes(k))assert(v.end.result,k);
   if(['sameTabSwitch','crossTabSwitch','timeoutReauth'].includes(k))assert(v.end.after.binding.baseOwner==='synthetic-B'&&v.end.after.owner==='synthetic-B',k);
  }
  const finalA=await status(),finalB=await B('status()');assert(finalA.storageEvents.length>0&&finalB.storageEvents.length>0,'缺真实跨标签 storage 事件');assert.equal(unexpected.size,0,'检测到非隔离 HTTP 请求');
  const report={sha:prepared.sha,vendorSha:prepared.vendorSha,trueSeparateChromeTabs:true,realBroadcast:true,realStorage:true,locks:sa.locks&&sb.locks,tokenRefresh:{before:base.epoch,after:renewed.epoch,signal:refreshSignals.at(-1)},rows,primary:finalA,secondary:finalB,networkRequests:0,strict:true,
   scope:'真实 Chrome 同源独立标签与 SDK 广播/Storage/锁；原生 Game/Cloud 业务，仅惰性游戏 DOM、合成时钟和初始云就绪、假认证/云结果；原生登出5秒实际计时，后续数据拉取未运行'};
  await call('Browser.close');return report;
 }finally{ws?.close();browser.kill();}
}
async function main(){
 const [vendor,...apps]=process.argv.slice(2);assert(vendor&&apps.length,'传入固定 vendor 及至少一个历史 app');
 const exe=process.env.PCG_BROWSER_EXE||[path.join(process.env.LOCALAPPDATA||'','Google/Chrome/Application/chrome.exe'),'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(f=>fs.existsSync(f));
 for(const app of apps){const temp=fs.mkdtempSync(path.join(os.tmpdir(),'pcg-history-cloud-')),prepared=prepare(temp,app,vendor);console.log('HISTORY_CLOUD_CHROME_PREPARED',JSON.stringify(prepared));
  if(process.env.PCG_HISTORY_PREPARE_ONLY==='1')continue;assert(exe&&!/msedge/i.test(exe),'请设置 PCG_BROWSER_EXE 为 Chrome for Testing');
  const result=await verify(prepared,exe);fs.writeFileSync(path.join(temp,'cloud-chrome-report.json'),JSON.stringify(result,null,2));console.log('HISTORY_CLOUD_CHROME_REPORT',JSON.stringify(result));}
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});module.exports={prepare};
