// 五个已校验原包的合成浏览器传输。无外网权限；真 SHA 用 Node 内置实现，绝不伪造 hash 或 verifier 结果。
// 保留正式 MAIN 与隔离世界事件处理，模拟 DOM/URL/缓存、消息和摘要传输，不声称真实 Chrome UI。
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const chronology=[['443c0fff1a','latestPins'],['a01ad7ce1a','updatePins'],['a8d6877e98','pins353'],['a1d85fb417','reviewed354']];
function maskHistorical(s,f,index){
   // 全部目标版本专用入口和产物在隔离的插件夹具中去除，包括实际执行合同的逐片与整包签名。
   for(const [id,pins] of chronology.slice(index)){
    if(f==='nursery-target-prediction.js'){
     // 去掉实际规则体，不只是删分派入口。443 通过计算键登记，须单独处理。
     if(id==='a1d85fb417'){
      // 新记录是完整摘要继承以及素材摘要，不是旧版的 pins 表。
      s=s.replace(/const reviewed354='[a-f0-9]{64}';/,'const reviewed354=null;')
       .replace('const build354=reviewed354.slice(0,10);','const build354="disabled-for-holdout";');
     }else s=s.replace(new RegExp('const '+pins+'=\\{[\\s\\S]*?\\n\\};'),'');
     if(id==='443c0fff1a')s=s.replace(",[latestBuild]:{pins:latestPins,needs:currentNeeds}",'').replace("const latestBuild='443c0fff1a';",'');
     s=s.replace("'"+id+"':{pins:"+pins+",needs:currentNeeds},",'').replaceAll(",'"+id+"'",'');
     if(id!=='a1d85fb417')assert.ok(!s.includes('const '+pins+'='),'仍存在专用模板 '+id);
    }else if(f==='native-prediction-contract.js'&&id==='a1d85fb417'){
     s=s.replace(/^\/\/ 已审查原包 SHA-256: .*\n/m,'').replace(/^const reviewedRoadProof=.*\n/m,'')
      .replace(/^function reviewedRoad\(build\)\{.*\}$/m,'function reviewedRoad(){return null;}');
    }else if(['native-execution-compat-data.js','native-padding-contract.js','native-trade-contract.js'].includes(f)){
     s=s.split('\n').filter(line=>!line.includes('"'+id+'"')).join('\n');
    }
    assert.ok(!s.includes(id),'留出仍含目标专用记录：'+f);
   }
 return s;
}
function surface(){
 const mirror=cacheMode.startsWith('public-mirror-'),page=cacheMode==='public-mirror-pages'?'https://pokecatch-online.pages.dev':'https://pokecatch-online.netlify.app';globalThis.BUILD='7f173c6f82';const url=(mirror?'https://pokecatch-online.app':page)+'/bundle/app.'+build+'.js'+(mirror||cacheMode==='public-boot-stale'?'?r='+BUILD:''),listeners=new Map(),windowListeners=new Map();
 const watch=(map,n,fn)=>{const arr=map.get(n)||[];arr.push(fn);map.set(n,arr)};
 globalThis.top=globalThis;globalThis.location={href:page+'/',origin:page,pathname:'/'};
 globalThis.URL=class {constructor(h,base){h=String(h);if(!/^https?:\/\//.test(h)&&base!==undefined&&(typeof base!=='string'||base.startsWith(globalThis.location.origin+'/')))h=globalThis.location.origin+'/'+h.replace(/^\//,'');const m=/^(https?):\/\/([^/?#]+)([^?#]*)(\?[^#]*)?(#.*)?$/.exec(h);if(!m)throw Error('URL');this.href=h;this.protocol=m[1]+':';this.host=this.hostname=m[2];this.origin=m[1]+'://'+m[2];this.pathname=m[3]||'/';this.search=m[4]||'';this.hash=m[5]||''}toString(){return this.href}};
 globalThis.document={baseURI:globalThis.location.href,hidden:false,prerendering:false,currentScript:{src:url},hasFocus:()=>true,querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(n,fn)=>watch(listeners,n,fn),dispatchEvent:e=>{for(const fn of listeners.get(e.type)||[])fn(e);return true}};
 globalThis.CustomEvent=class{constructor(type,v){this.type=type;Object.assign(this,v)}};globalThis.addEventListener=(n,fn)=>watch(windowListeners,n,fn);
 globalThis.setTimeout=(fn,ms)=>{if(ms===0)Promise.resolve().then(fn);return 0};globalThis.clearTimeout=()=>{};globalThis.navigator={onLine:true};
 globalThis.TextEncoder=class {encode(s){return Uint8Array.from(unescape(encodeURIComponent(s)),x=>x.charCodeAt(0))}};
 globalThis.TextDecoder=class {decode(b){const chunks=[];for(let i=0;i<b.length;i+=16000)chunks.push(String.fromCharCode(...b.subarray(i,i+16000)));return decodeURIComponent(escape(chunks.join('')))}};
 const b64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';globalThis.atob=s=>{let z='',n=0,b=0;for(const c of s){if(c==='=')break;const i=b64.indexOf(c);if(i<0)throw Error('base64');n=n*64+i;b+=6;if(b>=8){b-=8;z+=String.fromCharCode(n>>>b&255);n&=(1<<b)-1}}return z};
 const src=new TextEncoder().encode(raw);globalThis.digestQ=[];let ix=0;
 crypto.subtle={digest(algo,b){if(algo!=='SHA-256'||b.byteLength>12000000)throw Error('unexpected digest');const bytes=b instanceof Uint8Array?b:new Uint8Array(b);return new Promise(resolve=>{digestQ.push({id:++ix,src:bytes.length===src.length&&bytes.every((v,i)=>src[i]===v),bytes,resolve});});}};
 globalThis.getDigests=()=>digestQ.map(({id,bytes,src})=>[id,src?null:[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('')]);
 globalThis.resolveDigests=rows=>{for(const [id,h] of rows){const i=digestQ.findIndex(o=>o.id===id);if(i<0||!/^[0-9a-f]{64}$/.test(h))throw Error('unknown request');const r=digestQ.splice(i,1)[0];r.resolve(Uint8Array.from(h.match(/../g),s=>parseInt(s,16)).buffer)}return true};
 const cachedResponse=(body=src)=>{let done=false;return {url,ok:true,status:200,headers:{get:()=>null},body:{getReader(){return {async read(){if(done)return {done:true};done=true;return {done:false,value:body}},releaseLock(){}}}}}};
 if(["worker-miss","public-worker-miss","public-worker-stale"].includes(cacheMode)){navigator.serviceWorker={controller:{}};globalThis.caches={match:async()=>cacheMode==='worker-hit'?cachedResponse():cacheMode==='public-worker-stale'?cachedResponse(Uint8Array.of(1,2,3)):undefined};}
 globalThis.restoreHistoricalCache=()=>{cacheMode=cacheMode==='worker-miss'?'worker-hit':'hit';return true;};
 globalThis.publicSourceFetchCount=0;globalThis.AbortController=class{constructor(){this.signal={aborted:false}}abort(){this.signal.aborted=true}};
 globalThis.fetch=async(h,o)=>{if(h!==url||o.mode!==(mirror?'cors':'same-origin'))throw Error('only exact historical bytes');
  if(o.cache===(cacheMode.endsWith('stale')?'reload':'default')&&cacheMode.startsWith('public-')){if(o.credentials!=='omit'||o.referrerPolicy!=='no-referrer'||o.redirect!=='error'||!o.signal)throw Error('anonymous source policy');publicSourceFetchCount++;return cachedResponse();}
  if(o.cache!=='only-if-cached'||cacheMode.includes('worker-'))throw Error('only local historical bytes');if(cacheMode==='miss'||cacheMode==='public-miss')return {status:504};return cacheMode.endsWith('stale')?cachedResponse(Uint8Array.of(1,2,3)):cachedResponse();};
 return true;
}
function attach(lab,bytes,{holdout=true,cacheMode='hit',modules=[],omitLocalPurchase=false,beforeProbeExpression=null,probeExpression='PCG_NATIVE_NAVIGATION.nurseryFuture([],2)',ready=x=>x?.known===true}={}){
 const sum=crypto.createHash('sha256').update(bytes).digest('hex');assert.equal(sum,lab.sha);
 const build=lab.sha.slice(0,10),index=[...chronology.map(x=>x[0]),'ce02d6d06a'].indexOf(build);assert(index>=0||!holdout&&(['6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e','5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e','f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47','279cf4daccc126b521cc522d9eab0b46a28fc6f61db3fe986e8ccc383f02138b','95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336','b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9'].includes(lab.referenceSha)||typeof lab.referenceSha==='string'&&[...chronology.map(x=>x[0]),'ce02d6d06a'].includes(lab.referenceSha.slice(0,10))&&lab.referenceSha!==lab.sha),'未授权的未知测试输入');
 lab.runJSON('(()=>{let cacheMode='+JSON.stringify(cacheMode)+';return ('+surface.toString()+')()})()');
 for(const n of [...modules,'native-capabilities.js','native-prediction-contract.js','native-trade-contract.js','native-padding-contract.js','native-execution-compat-data.js','native-evolution-proof-data.js','native-execution-compat.js','nursery-target-prediction.js','nursery-targets.js','nursery-feed.js','nursery-cycle.js','navigation-main.js','navigation-bridge.js']){
  let code=fs.readFileSync(path.join(root,n),'utf8');
  if(omitLocalPurchase&&n==='native-evolution-proof-data.js'){
   const marker='Object.freeze(',a=code.indexOf(marker)+marker.length,b=code.lastIndexOf(');})(globalThis)');
   assert(a>=marker.length&&b>a,'独立购买证据遮罩锚点缺失');
   const d=JSON.parse(code.slice(a,b));delete d.tower;code=code.slice(0,a)+JSON.stringify(d)+code.slice(b);
  }

  if(holdout&&!modules.includes(n)&&!['navigation-main.js','navigation-bridge.js','nursery-cycle.js','nursery-feed.js'].includes(n))code=maskHistorical(code,n,index);
  lab.runJSON('(()=>{(0,eval)('+JSON.stringify(code)+');return true})()');
 }
 lab.runJSON('(()=>{new Proxy(Object.create(null),{get:(_,key)=>T[key],set:()=>false,has:(_,k)=>k in T,deleteProperty:()=>false});return true})()');
 // 引发原生读取；测试副本只有这一个固定 app 可从本机缓存取到。
 if(beforeProbeExpression)assert.equal(lab.runJSON(beforeProbeExpression),true,'隔离原生初始化前置步骤失败');
 return settle(lab,bytes,{probeExpression,ready,build,holdout});
}
function settle(lab,bytes,{probeExpression,ready,build=lab.sha.slice(0,10),holdout=false}){
 const probe=()=>lab.runJSON(probeExpression);
 let digestCount=0;for(let i=0;i<1200;i++){
  if((i<=2||i%16===0)&&ready(probe()))return {build,holdout,digestCount};
  const q=lab.runJSON('getDigests()');if(!q.length){const last=probe();assert(ready(last),'完整历史 MAIN 未得到只读能力 '+build+' '+JSON.stringify(last)+' '+JSON.stringify(lab.runJSON('PCG_NATIVE_NAVIGATION.compatStatus()')));return {build,holdout,digestCount};}
  const answers=q.map(([id,hex])=>[id,crypto.createHash('sha256').update(hex==null?bytes:Buffer.from(hex,'hex')).digest('hex')]);digestCount+=answers.length;
  lab.runJSON('resolveDigests('+JSON.stringify(answers)+')');
 }
 throw Error('等待实际核验器超限: '+build);
}
module.exports={attach,settle,maskHistorical};
