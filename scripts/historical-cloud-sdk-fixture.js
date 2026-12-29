// 只供完整历史 VM：真实 auth SDK，假的 URL/HTTP/Storage/BroadcastChannel 输入。
// 禁止链接真实服务端；合成用户、令牌与事件只存内存。
'use strict';
const sdkGameTimers=new Map();let sdkTimerSeq=0;
const sdkTimer=(fn,ms,...args)=>{const id=++sdkTimerSeq;sdkGameTimers.set(id,{ms,fn:()=>fn(...args)});return id;};
globalThis.document={currentScript:{src:'https://fixture.invalid/vendor.js',tagName:'SCRIPT'},visibilityState:'visible'};
globalThis.navigator={};
globalThis.location={href:'https://fixture.invalid/',search:'',hash:''};
globalThis.console={warn(){},error(){},log(){}};
globalThis.addEventListener=()=>{};globalThis.removeEventListener=()=>{};
globalThis.fetch=()=>{throw Error('SDK 禁联网')};
globalThis.setTimeout=(fn,ms,...args)=>{if(ms===0)Promise.resolve().then(()=>fn(...args));return 1};
globalThis.clearTimeout=()=>{};globalThis.setInterval=()=>1;globalThis.clearInterval=()=>{};
globalThis.TextEncoder=class{encode(text){return Uint8Array.from(unescape(encodeURIComponent(String(text))),s=>s.charCodeAt(0))}};
globalThis.TextDecoder=class{decode(bytes){const chunks=[];for(let i=0;i<bytes.length;i+=16384)chunks.push(String.fromCharCode(...bytes.slice(i,i+16384)));return decodeURIComponent(escape(chunks.join('')))}};
const sdkChars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
globalThis.btoa=s=>{let z='';for(let i=0;i<s.length;i+=3){let n=(s.charCodeAt(i)<<16)|(s.charCodeAt(i+1)<<8)|s.charCodeAt(i+2);z+=sdkChars[n>>>18]+sdkChars[n>>>12&63]+(i+1<s.length?sdkChars[n>>>6&63]:'=')+(i+2<s.length?sdkChars[n&63]:'=')}return z};
globalThis.atob=s=>{let z='',n=0,b=0;for(const c of s){if(c==='=')break;n=n*64+sdkChars.indexOf(c);b+=6;if(b>=8){b-=8;z+=String.fromCharCode(n>>>b&255);n&=(1<<b)-1}}return z};
const sdkStorage=memoryStorage(new Map());
globalThis.localStorage=sdkStorage;
const sdkChannels=[];let sdkBroadcasts=0;
globalThis.BroadcastChannel=class{
 constructor(name){this.name=name;this.listeners=[];sdkChannels.push(this)}
 addEventListener(kind,fn){if(kind==='message')this.listeners.push(fn)}
 postMessage(data){sdkBroadcasts++;for(const c of sdkChannels.filter(c=>c!==this&&c.name===this.name&&!c.closed))for(const fn of c.listeners)Promise.resolve().then(()=>fn({data:structuredClone(data)}))}
 close(){this.closed=true}
};
function initSdk(vendor){
 (0,eval)(vendor);if(typeof supabase.AuthClient!=='function')throw Error('真实 SDK AuthClient 缺失');
 const clone=x=>JSON.parse(JSON.stringify(x)),authCalls=[],events=[],otherEvents=[],writes=[];
 let waitOld=false,waitBlob=false,oldRelease=null,blobRelease=null;
 const makeAuth=()=>new supabase.AuthClient({url:'https://fixture.invalid/auth/v1',storageKey:'synthetic-auth',storage:sdkStorage,autoRefreshToken:false,detectSessionInUrl:false,persistSession:true,fetch:async(u,o)=>{
  if(typeof u!=='string'||!u.startsWith('https://fixture.invalid/auth/v1/'))throw Error('禁止真实请求');
  const route=u.slice('https://fixture.invalid/auth/v1/'.length);authCalls.push(route);
  const body=JSON.parse(o.body||'{}');
  let payload={};if(route==='token?grant_type=password'){
   if(!['synthetic-A','synthetic-B'].includes(body.email))throw Error('非合成账号');
   payload={access_token:'fixture_access',refresh_token:'fixture_refresh:'+body.email,expires_in:3600,token_type:'bearer',user:{id:body.email}};}
  else if(route==='token?grant_type=refresh_token'){
   const id=String(body.refresh_token).split(':')[1];if(!['synthetic-A','synthetic-B'].includes(id))throw Error('非合成刷新');
   payload={access_token:'fixture_access_renewed',refresh_token:'fixture_refresh:'+id,expires_in:3600,token_type:'bearer',user:{id}};
  }
  else if(!route.startsWith('logout?scope=local'))throw Error('禁止非测试认证路径 '+route);
  return {ok:true,status:200,headers:{get:()=>null},json:async()=>clone(payload)};
 }});
 const auth=makeAuth();auth.onAuthStateChange((e,s)=>events.push({e,id:s?.user?.id??null}));
 const other=makeAuth();other.onAuthStateChange((e,s)=>otherEvents.push({e,id:s?.user?.id??null}));
 const ok={data:{head:{},wrote:{updated_at:'2026-12-29T00:00:00.000Z'},blob:true},status:200},moved={error:{message:'moved'},status:503};
 const channel={on(){return channel},subscribe(){return channel},unsubscribe(){return Promise.resolve('ok')}};
 const client={auth,realtime:null,channel:()=>channel,removeChannel:()=>Promise.resolve('ok'),from(table){if(table!=='saves')throw Error('非测试表');
   return {upsert(payload){writes.push({kind:'old',owner:payload.user_id,id:payload.data.pushId});return {select(){return waitOld?new Promise(r=>oldRelease=r):Promise.resolve(clone(moved))}}}}},rpc(name,p){
   if(name!=='blob_sync')throw Error('未配置的非测试 RPC '+name);const packet=JSON.parse(T.SaveBlob.openNow(p.z));writes.push({kind:'blob',id:p.id,packetOwner:packet.trainer?.id});
   return waitBlob?new Promise(r=>blobRelease=r):Promise.resolve(clone(ok));
 }};
 globalThis.sdkFacade={createClient(){return client}};
 globalThis.sdkProbe={auth,other,events,otherEvents,writes,authCalls,reset(){writes.length=0;waitOld=waitBlob=false;oldRelease=blobRelease=null},
   pauseBlob(){waitBlob=true},inBlob:()=>!!blobRelease,releaseBlob:()=>blobRelease(clone(ok)),
   refresh:()=>auth.refreshSession(),signin:(which,id)=>(which===1?auth:other).signInWithPassword({email:id,password:'synthetic-only'}),
   signout:which=>(which===1?auth:other).signOut({scope:'local'}),
   timerCursor:()=>sdkTimerSeq,fireDelay:(after,ms)=>{const hits=[...sdkGameTimers].filter(([i,x])=>i>after&&x.ms===ms);if(hits.length!==1)throw Error('未找到唯一真实游戏定时器 '+ms+':'+hits.length);const [i,x]=hits[0];sdkGameTimers.delete(i);x.fn()},broadcastCount:()=>sdkBroadcasts};
}
