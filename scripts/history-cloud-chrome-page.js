// Chrome 正常扩展源：两个真实标签独立 AuthClient，原生 BroadcastChannel/storage/locks。
// 无真实网络；只使用已核实 vendor 对本地模拟 HTTP 的处理，认证数据全部为合成。
'use strict';
(function(root){
 const assert=(v,m)=>{if(!v)throw Error(m)},wait=ms=>new Promise(r=>setTimeout(r,ms));
 const events=[],storageEvents=[],authRequests=[],wire=[];
 const fakeOrigin='https://fixture.invalid/auth/v1/',ok={data:{head:{},wrote:{updated_at:'2026-12-29T00:00:00.000Z'},blob:true},status:200},moved={error:{message:'moved'},status:503};
 const clone=x=>JSON.parse(JSON.stringify(x)),storageKey='rocket-synthetic-history-auth';
 root.addEventListener('storage',e=>{if(e.key===storageKey)storageEvents.push({changed:true,removed:e.newValue===null})});
 const fakeFetch=async(url,opt)=>{
  assert(typeof url==='string'&&url.startsWith(fakeOrigin),'禁止真实认证请求');
  const route=url.slice(fakeOrigin.length),body=JSON.parse(opt.body||'{}');authRequests.push(route);
  if(route==='logout?scope=local')return new Response(null,{status:204});
  const id=route==='token?grant_type=password'?body.email:route==='token?grant_type=refresh_token'?String(body.refresh_token).split(':')[1]:null;
  assert(['synthetic-A','synthetic-B'].includes(id),'未知合成认证请求');
  return new Response(JSON.stringify({access_token:'fixture_access',refresh_token:'fixture_refresh:'+id,expires_in:3600,token_type:'bearer',user:{id}}),{status:200,headers:{'content-type':'application/json'}});
 };
 const auth=new root.supabase.AuthClient({url:'https://fixture.invalid/auth/v1',storageKey,storage:localStorage,persistSession:true,autoRefreshToken:false,detectSessionInUrl:false,fetch:fakeFetch});
 auth.onAuthStateChange((event,session)=>{events.push({event,id:session?.user?.id??null})});
 let pendingBlob=null,reply=null,ns=null,hook=null,obs=null,reportSignals=[],permitSignout=false,timeoutFiredAt=null,beginTimeoutAt=null;
 const channel={on(){return channel},subscribe(){return channel},unsubscribe(){return Promise.resolve('ok')}};
 const client={auth,realtime:null,channel:()=>channel,removeChannel:()=>Promise.resolve('ok'),
  from(table){assert(table==='saves','非测试表');return {upsert(payload){wire.push({kind:'old',owner:payload.user_id,id:payload.data.pushId});return {select:()=>Promise.resolve(clone(moved))}}}},
  rpc(name,p){assert(name==='blob_sync','未配置云 RPC '+name);const packet=JSON.parse(ns.SaveBlob.openNow(p.z));wire.push({kind:'blob',id:p.id,trainer:packet.trainer?.id});return new Promise(r=>{pendingBlob=r})}};
 root.historyCloudSdkFacade={createClient:()=>client};
 // 原生 Cloud 的私有 ms 闭包接到该测试定时器。除明确登出等待外不启动其它游戏任务；
 // 真正浏览器的 SDK 不经过此层，使用原生 timer、锁、广播。超时使用真实 5 秒，不人工触发。
 let tick=0;root.historyCloudTimer=(fn,ms,...args)=>{
  if(permitSignout&&ms===5000){permitSignout=false;beginTimeoutAt=performance.now();return setTimeout(()=>{timeoutFiredAt=performance.now();fn(...args)},ms);}
  return -(++tick);
 };
 root.historyCloudClearTimer=id=>{if(id>=0)clearTimeout(id)};
 const until=async(pred,label)=>{for(let i=0;i<400;i++){if(pred())return;await wait(25)}throw Error('等待 '+label+' 超时')};
 const current=()=>({owner:ns?.Cloud.user?.id??null,pushedAt:ns?.Cloud.pushedAt??null,saveState:ns?.Cloud.saveState??null,binding:hook?.binding()??null,epoch:obs?.sync()??null});
 const status=()=>({origin:location.origin,owner:current().owner,sdkUser:events.at(-1)?.id??null,events:events.slice(),storageEvents:storageEvents.slice(),authRequests:authRequests.slice(),realBroadcast:typeof BroadcastChannel==='function'&&/\[native code\]/.test(String(BroadcastChannel)),locks:!!navigator.locks,signals:reportSignals.slice()});
 const signin=async id=>{const r=await auth.signInWithPassword({email:id,password:'synthetic-only'});assert(!r.error,'模拟 auth 登录失败');return status()};
 const signout=async()=>{const r=await auth.signOut({scope:'local'});assert(!r.error,'模拟 auth 登出失败');return status()};
 const refresh=async()=>{const r=await auth.refreshSession();assert(!r.error,'模拟 SDK 续期失败');return status()};
 function initGame(game){ns=game;hook=ns.Cloud.__migrationFixture;assert(hook&&ns.Game&&ns.Cloud.on,'原生闭包未装载');
  ns.Game.load();Object.defineProperty(ns.Clock,'sure',{configurable:true,get:()=>true});
  ns.Cloud.init();obs=root.PCG_CLOUD_ACCOUNT_EPOCH.create({getNamespace:()=>ns,onChange:change=>reportSignals.push(change)});obs.sync();
  return status();
 }
 function localInit(){const g=ns.Game;g.S.items['rare-candy']=2;g.getMon('starter').level=4;
  assert(g.useItem('starter','rare-candy')&&!g.saveFailed,'真实 Game.useItem 本地失败');g.load();
  assert(g.getMon('starter').level===5&&g.itemCount('rare-candy')===1,'真实本地存档重载不符');
  return {level:g.getMon('starter').level,stock:g.itemCount('rare-candy')};}
 async function start(){
  hook.readySDK();wire.length=0;pendingBlob=null;reply=null;root.historyCloudClock.raidTime+=1000;
  const before=current();const sub=hook.submit(true,true,{why:'synthetic-chrome'});
  Promise.resolve(sub).then(v=>{reply={result:v===true,error:null}},e=>{reply={result:false,error:String(e?.message||e)}});
  await until(()=>pendingBlob||reply,'原生 blob 发送');assert(pendingBlob,'原生没有进入 blob '+JSON.stringify(reply));return {before,wire:wire.slice()};
 }
 async function finish(){
  const release=pendingBlob;pendingBlob=null;assert(release,'缺在途原生 blob');release(clone(ok));
  await until(()=>reply,'旧回执');
  const g=ns.Game,local={level:g.getMon('starter').level,stock:g.itemCount('rare-candy')};
  assert(local.level===5&&local.stock===1,'旧云回执重复消耗本地材料');
  return {...reply,after:current(),wire:wire.slice(),local};
 }
 async function beginLogout(){
  const before=current();permitSignout=true;timeoutFiredAt=beginTimeoutAt=null;
  let done=false;ns.Cloud.signOut().then(()=>{done=true},e=>{done=true;throw e});
  await wait(20);assert(!done&&ns.Cloud.user?.id==='synthetic-A','游戏没有等待原生在途提交');
  await until(()=>done&&!ns.Cloud.user,'真实 5 秒登出');assert(timeoutFiredAt!==null&&timeoutFiredAt-beginTimeoutAt>=4950,'5 秒超时非真实浏览器时间');
  return {before,after:current(),waitMs:timeoutFiredAt-beginTimeoutAt};
 }
 root.historyCloud={status,signin,signout,refresh,initGame,localInit,start,finish,beginLogout,current,reloadGame(){ns.Game.load();return current()}};
})(window);
