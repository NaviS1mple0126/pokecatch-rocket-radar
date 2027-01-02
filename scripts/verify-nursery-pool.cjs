// 原生原包 + 正式 raid-pool 入口的三站传输复验；宿主端口和网络响应为测试替身。
// 仅固定已审查原包在 VM 内运行，不接触游戏服务或任意输入源码。
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {fixture}=require('./verify-historical-road-runtime.cjs'),{openHistoricalGame}=require('./historical-game-harness.cjs');
const file=process.argv[2],root=path.resolve(process.argv[3]||path.join(__dirname,'..'));
const buffer=fs.readFileSync(file),raw=buffer.toString(),sha=crypto.createHash('sha256').update(buffer).digest('hex'),build=sha.slice(0,10);
const s=fixture(),now=Date.parse('2027-01-01T07:00:00Z'),mon=(id,uid,level,rank=0)=>({id,uid,level,rank,reg:'kanto',xp:0,caughtAt:now-1e7});
s.lastTick=now;s.adv.unlocked=100;s.adv.badges=['Maître'];s.pension={pts:50000,tick:now,eggs:[],mons:[{mon:mon(4,'training',35),candy:0}],prep:{wishes:7}};
s.mons.push(mon(385,'jirachi',100,5),{...mon(385,'shiny',100,1),shiny:true});
const save=JSON.stringify(s),args={uid:'jirachi',training:[],now,horizon:100},main='https://pokecatch-online.app';
const app=origin=>origin+'/bundle/app.'+build+'.js',integrity='sha256-'+Buffer.from(sha,'hex').toString('base64');
function harness({origin=main,script=app(origin),query=false,local=true,badBytes=false,sri=integrity,redirect=false,proofSha=sha,omitProof=false,corsFail=false}={}){
 const hits=[],payloads=[];let opened=0,closed=0;
 const host=openHistoricalGame(file,s,{modules:['nursery-strategy-plan.js','sandbox/nursery-support.js']});
 const engine=fs.readFileSync(path.join(__dirname,'../sandbox/raidlab-engine.js'),'utf8');
 host.runJSON('(()=>{'+engine+';globalThis.command=dispatch;return true})()');
 const run=input=>{
  // 端口不执行传入的 source 字符串；已核实为原始字节后，由固定摘要 harness 加载。
  if(input.name==='init')assert.equal(input.source,raw,'传给原生副本的必须是当前原始字节');
  const obj=JSON.stringify({name:input.name,args:input.args,...(input.save===undefined?{}:{save:input.save})});
  host.startAsync('(()=>{const cmd='+obj+';if(cmd.name==="init")cmd.source=raw;return command(cmd);})()');
  return host.finishAsync();
 };
 function connect(){
  opened++;let receive,disconnect;
  return {onMessage:{addListener(fn){receive=fn;queueMicrotask(()=>fn({ready:true}));}},onDisconnect:{addListener(fn){disconnect=fn;}},
   postMessage(input){if(input.ping)return;payloads.push(input.name);
    queueMicrotask(()=>{try{receive({token:input.token,id:input.id,result:run(input)});}catch(e){receive({token:input.token,id:input.id,error:e.message});}});},
   disconnect(){closed++;const fn=disconnect;disconnect=null;fn?.();}};
 }
 const bootId='fedcba0987';
 const bootScript={src:script+(query?'?r='+bootId:''),integrity:sri,crossOrigin:'anonymous'};
 const response=url=>({url,status:200,redirected:redirect,ok:true,headers:{get:()=>null},arrayBuffer:async()=>Buffer.from(badBytes?[0xff]:buffer),
  body:{getReader(){let done=false;return {read:async()=>done?{done:true}:(done=true,{done:false,value:Buffer.from(badBytes?[0xff]:buffer)}),cancel:async()=>{},releaseLock(){}}}}});
 const ctx={URL,URLSearchParams,TextEncoder,TextDecoder,AbortController,crypto:crypto.webcrypto,atob,setTimeout,clearTimeout,setInterval,clearInterval,
  navigator:{onLine:true},BUILD:bootId,PCG_NATIVE_NAVIGATION:{gameSource:()=>omitProof?null:{url:bootScript.src,sha:proofSha}},location:{origin},document:{scripts:[bootScript]},performance:{getEntriesByType:()=>[]},
  chrome:{runtime:{getURL:p=>'chrome-extension://test/'+p,connect}},caches:{match:async()=>undefined},
  fetch:async(url,o)=>{
   hits.push({url,o});if(corsFail&&o.mode==='cors')throw Error('合成 CORS 拒绝');if(local===false&&o.cache==='only-if-cached')return {status:504,ok:false,url};
   return response(url);
  }};
 ctx.window=ctx;vm.createContext(ctx);
 for(const f of ['native-capabilities.js','raid-pool.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx);
 return {ctx,hits,payloads,api:ctx.PCG_RAID_POOL,get opened(){return opened;},get closed(){return closed;}};
}
(async()=>{
 const paths=[['主站常规',{}],['主站重试',{query:true,local:false}],
  ['netlify 镜像正式 CDN',{origin:'https://pokecatch-online.netlify.app',script:app(main),local:false}],
  ['pages 镜像正式 CDN 重试',{origin:'https://pokecatch-online.pages.dev',script:app(main),query:true,local:false}],
  ['镜像同源路径',{origin:'https://pokecatch-online.netlify.app',local:false}],['镜像跨域失败回退同路径',{origin:'https://pokecatch-online.netlify.app',script:app(main),query:true,corsFail:true}],['另一镜像跨域失败回退',{origin:'https://pokecatch-online.pages.dev',script:app(main),corsFail:true}]];
 let reference;
 for(const [name,opts] of paths){
  const h=harness(opts),reader=h.api.openReader(save);
  try{
   const [lane]=await reader.ready,identity=h.api.identity(),model=await lane.task('nurserySupport',args,save);
   assert(identity.endsWith('|'+sha));assert(model.variants[0].daily&&model.variants[0].calendar.length===100);
   if(reference)assert.deepEqual(model,reference);else reference=model;
   const again=h.api.openReader(save);
   try{const [other]=await again.ready;assert.equal(h.api.identity(),identity);assert.deepEqual(await other.task('nurserySupport',args,save),reference);}finally{again.close();}
   assert.ok(h.hits.every(x=>x.o.credentials==='omit'&&x.o.redirect==='error'));
   console.log(name,'100 项一致',identity,h.hits.map(x=>x.url+' '+x.o.mode+' '+x.o.cache).join(' ; '));
  }finally{reader.close();}
  assert.equal(h.closed,h.opened);
 }
 // 错查询/外域/冲突完整 SRI/错误响应不能建沙箱。
 for(const opts of [{script:app(main)+'?x=1',omitProof:true},{script:app('https://example.invalid')},
  {origin:'https://pokecatch-online.netlify.app',script:app(main),proofSha:null,sri:'sha256-'+Buffer.alloc(32,7).toString('base64')},
  {origin:'https://pokecatch-online.pages.dev',script:app(main),badBytes:true},
  {origin:'https://pokecatch-online.pages.dev',script:app(main),proofSha:build+'0'.repeat(54),sri:'sha256-'+Buffer.from(build+'0'.repeat(54),'hex').toString('base64')},
  {redirect:true}]){
  const h=harness(opts),reader=h.api.openReader(save);
  try{await assert.rejects(reader.ready);assert.equal(h.opened,0);assert.equal(h.api.identity(),null);}finally{reader.close();}
 }
 console.log('6 组非法来源、完整摘要错误（含仅短摘要相同）及重定向均无原生调用');
})().catch(e=>{console.error(e);process.exitCode=1});
