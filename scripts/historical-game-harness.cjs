// 固定摘要审查过的历史包仅在独立游戏副本初始化。开发者工具，不进入发布包。
/* openHistoricalGame(file, syntheticSave, {modules:['candy-planner.js']}) 返回 {sha,runJSON}。
 * runJSON 接收测试作者提供的表达式文本；回传结构化 JSON，不回传原生函数/引用。
 * fullModules:true 复用 sourceWithoutStartup 保留真实 App/Screens，仍使用惰性 DOM，不是视觉真机测试。
 * T.Game/S、runtime.restore(JSON.stringify(fixture))、runtime.clock.raidTime 在副本内部；
 * 宿主不应把用户存档/凭据传入。使用仓库的离线 Game 副本，非真实 DOM、云或网络。
 * 保留环境组装/接口定位，关闭战斗加速改写。vm 本身不是通用的不可信程序安全边界，
 * 只在无敏感权限的测试环境执行固定完整摘要的代码，绝不用于执行未知上传内容。 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const hashes=new Set([
 '6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e',
 '5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e','f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47',
 '95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336','b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9',
 '279cf4daccc126b521cc522d9eab0b46a28fc6f61db3fe986e8ccc383f02138b',
 '60316f0bbbfb54a4055c3838bc220d561f2c3987e4f12ed3c17f07c5f5166fc9',
 'cd5ebdd3b78b6384e06f3e8f38a896509d54ea5cdfa9539d42524a17f7c6ebba',
 '443c0fff1a1908f1772dc05aaa6326f829a222e74a880a937e21078b7fc48682',
 'a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4',
 'a8d6877e98abb0276c9a0520c0fdcd29f847709432fad74938eeda8596b06623',
 'a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f',
 'ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171']);
const root=path.resolve(__dirname,'..');
function openHistoricalGame(file,fixture,{modules=[],fullModules=false,originalBusiness=false,clockFixture=false,nativeClock=false,cloudMigration=false,sdkLifecycle=null,officialEvolutionFreeze=false,roadQuietHoldout=false,bossVisualFixture=false,berrySourceFixture=null,candySourceFixture=null,roadFamilyProbe=false,xpSourceFixture=false,roadHabitatProbe=false,dayfile=null,randomSeed=null}={}){
 assert(fs.statSync(file).size<12000000,'原包超过上限');
 const original=fs.readFileSync(file),referenceSha=crypto.createHash('sha256').update(original).digest('hex');assert(hashes.has(referenceSha),'非审查原包不执行');
 assert([candySourceFixture,berrySourceFixture,xpSourceFixture,bossVisualFixture].filter(Boolean).length<=1,'不得叠加原包执行变异');
 let raw=candySourceFixture?require('./candy-source-fixtures.cjs').fixtureBytes(original,candySourceFixture):berrySourceFixture?require('./berry-source-fixtures.cjs').fixtureBytes(original,berrySourceFixture):original;
 if(xpSourceFixture){assert.equal(xpSourceFixture,true);assert(!berrySourceFixture);let text=raw.toString('utf8');for(const [a,b] of [['XP_SCALE:3','XP_SCALE:4'],['RANK_XP:1.5','RANK_XP:2'],['johto:1.25,hoenn:1.25,sinnoh:1.35,unova:1.35,kalos:1.35','johto:1.5,hoenn:1.25,sinnoh:1.35,unova:1.35,kalos:1.35']]){assert.equal(text.split(a).length,2);text=text.replace(a,b);}raw=Buffer.from(text);}
 if(bossVisualFixture){assert.equal(bossVisualFixture,true);const text=original.toString('utf8'),a=/(\.ICON_REV="\?i=)\d+"/g,b=/(\.CHANGELOG=\[\{date:"\d{4}-\d\d-\d\d",title:")/g;
  assert.equal([...text.matchAll(a)].length,1);assert.equal([...text.matchAll(b)].length,1);raw=Buffer.from(text.replace(a,(_v,k)=>k+'999982"').replace(b,(_v,k)=>k+'UI · '));}
 const sha=candySourceFixture||berrySourceFixture||xpSourceFixture||bossVisualFixture?crypto.createHash('sha256').update(raw).digest('hex'):referenceSha;

 const c=vm.createContext(Object.create(null),{codeGeneration:{strings:true,wasm:false},microtaskMode:'afterEvaluate'});
 const run=(src)=>vm.runInContext(src,c,{timeout:60000,displayErrors:false});
 const read=f=>fs.readFileSync(path.join(root,f),'utf8');
 // 不传入任何宿主对象/函数；测试数据和脚本均通过字符串进入，不暴露 process、require、真实存储或联网能力。
 run(`globalThis.window=globalThis.self=globalThis;globalThis.AbortController=class{constructor(){this.signal={addEventListener(){}}}abort(){}};
 let nonce=0;globalThis.crypto={randomUUID:()=>"00000000-0000-4000-8000-"+String(++nonce).padStart(12,"0"),getRandomValues:a=>a.fill(1)};
 globalThis.URL=class{constructor(href){this.href=href;this.host=this.hostname='pokecatch-online.netlify.app';this.protocol='https:';this.origin=this.protocol+'//'+this.host;this.pathname='/';this.search=this.hash=''}};
 globalThis.structuredClone=x=>JSON.parse(JSON.stringify(x));`);
 if(fullModules)run(`globalThis.URLSearchParams=class{constructor(s){if(s)throw Error('此隔离验证不接受查询参数')}get(){return null}has(){return false}};
 globalThis.MessageChannel=class{constructor(){this.port1={postMessage(){},start(){},close(){}};this.port2={...this.port1}}};`);
 for(const f of ['sandbox/raidlab-runtime.js',...(fullModules?['sandbox/offline-compat.js']:[]),...modules]){
  assert.match(f,/^[a-z][a-zA-Z0-9/-]*\.js$/);let text=read(f);
  // 孵化/调时/待确认蛋会按页面或模拟运行走不同分支。此模式仅捕获命名空间，不改原生业务。
  if(originalBusiness&&f==='sandbox/raidlab-runtime.js'){
   const a=text.match(/const full=specializeRaid\([^\r\n]+/g);assert.equal(a?.length,1,'原生隔离适配锚点已变');
   text=text.replace(a[0],'const full=source.replace(marker,"$1__raidGame=")');
  }
  if(clockFixture&&f==='sandbox/raidlab-runtime.js'){
   // 仅用于合成已校时页面：给原生 Clock 自己发起的 HEAD 返回夹具时间。所有其它请求仍由 offline 拒绝。
   // 不指定 Clock.sure、TabLock 或授权；保存证据只从同一内存 Storage 读取，不手动触发保存。
   const fetchToken='fetch:async()=>offline(),',resultToken='return {clock,restore(text){',storageToken='localStorage:memoryStorage(data)';
   for(const k of [fetchToken,resultToken,storageToken])assert.equal(text.split(k).length,2,'历史时钟/内存读证锚点变化');
   text=text.replace(fetchToken,'fetch:async(url,o)=>{if(o?.method!=="HEAD"||o.cache!=="no-store"||typeof url!=="string"||!url.startsWith("https://pokecatch-online.netlify.app/?clock=")||!Number.isFinite(clock.raidTime))return offline();return {ok:true,status:200,headers:{get:k=>String(k).toLowerCase()==="date"?new Date(clock.raidTime).toUTCString():null}}},')
    .replace(storageToken,'localStorage:{...memoryStorage(data),setItem(k,v){if(k==="gachamon-save-v1"&&(clock.saveDenied||clock.saveFailuresLeft>0&&(clock.saveFailuresLeft--,true)))throw Error("synthetic quota denial");data.set(String(k),String(v))}}')
    .replace(resultToken,'return {clock,getSaveRaw:k=>k===key?(data.get(key)??null):null,savedCopy:()=>api.SaveWire?.unpack(JSON.parse(data.get(key)||"null"))??JSON.parse(data.get(key)||"null"),restore(text){');
  }
  if(nativeClock&&f==='sandbox/raidlab-runtime.js'){
   // 本专项保留真正原生 Clock.now/steady 和 Game.now，不使用模拟器固定时钟覆盖。
   assert(fullModules&&originalBusiness&&clockFixture,'实际原生时钟专项仅合成原包环境');
   const pin=/^\s*pinSimulationClock\(api,clock\)\s*$/m;assert(pin.test(text),'原生历史时钟探针定位失败');text=text.replace(pin,'');
   text=text.replace('return {ok:true,status:200,headers:{get:k=>String(k).toLowerCase()', 'clock.clockHeads=(clock.clockHeads||0)+1;'+(nativeClock==='offline'?'return offline();':'')+'return {ok:true,status:200,headers:{get:k=>String(k).toLowerCase()');
   text=text.replace('data.set(String(k),String(v))}}','if(k==="pokecatch.clock")clock.clockWrites=(clock.clockWrites||0)+1;if(k==="gachamon-save-v1")clock.saveWrites=(clock.saveWrites||0)+1;data.set(String(k),String(v))}}');
  }
  if(sdkLifecycle&&f==='sandbox/raidlab-runtime.js'){
   // 合成 SDK 传输和游戏定时器，仅测试真实 auth 回调/登出等待。不执行其它定时任务。
   text=text.replace('console:blank,supabase:blank','console:blank,supabase:globalThis.sdkFacade')
    .replace("  const scope=new Proxy(world", "  world.setTimeout=sdkTimer;world.clearTimeout=id=>sdkGameTimers.delete(id);\n  const scope=new Proxy(world");
  }
  if(fullModules&&f==='sandbox/raidlab-runtime.js'){
   const anchor='if(ui){';assert.equal(text.split(anchor).length,2,'UI 裁剪锚点变化');
   text=text.replace(anchor,'if(false){');
  }
  run(text);
 }

 c.raw=new TextDecoder('utf-8',{fatal:true}).decode(raw);c.save=JSON.stringify(fixture);c.build=sha.slice(0,10);
 if(roadQuietHoldout){
  assert(originalBusiness&&fullModules&&!cloudMigration,'静默进章仅允许固定原包的封闭变异');
  c.raw=roadQuietHoldoutSource(c.raw);
 }
 if(sdkLifecycle){
  assert(cloudMigration&&originalBusiness&&fullModules);
  const vendor=fs.readFileSync(sdkLifecycle);assert.equal(crypto.createHash('sha256').update(vendor).digest('hex'),'8596965fe918e656600a1b568d3a168f5c0d3d22a600886bb6f44a6555db01e7');
  c.vendor=new TextDecoder('utf-8',{fatal:true}).decode(vendor);
  run('initSdk(vendor)');
 }
 if(cloudMigration){
  // 只有固定 ce02 原包及原样业务副本允许该探针；本机合成账号/内存 fake client。
  // 不替换迁移、提交、回执或本地落盘逻辑。不执行实际登录或远程请求。
  const ce=sha.startsWith('ce02d6d06a'),later=sdkLifecycle&&sha.startsWith('a1d85fb417');
  assert((ce||later)&&originalBusiness&&fullModules,'Cloud 探针仅支持已定位原包');
  const at=c.raw.indexOf('.Cloud=function(){'),end=c.raw.indexOf(ce?'return Gi}()':'return xl}()',at);
  assert(at>=0&&end>at&&end-at<100000,'Cloud 私有闭包锚点变化');
  if(ce){
   assert(c.raw.slice(at,end).includes('function un(Me,da,Ha,Bs,yn,Un,u){if(Me.error?.message!=="moved"||Me.status!==503||X?.id!==u)return Me;'),'迁移函数锚点变化');
   c.raw=c.raw.slice(0,end)+
   'Gi.__migrationFixture={readySDK:()=>{if(!X||!T)throw Error("SDK 尚未真实登入");Oo=X.id;rt=!0;St=!0;Et=!1;dt(!1);Ma()},attach:(client,id)=>{T=client;X={id};Oo=id;rt=!0;St=!0;Et=!1;dt(!1)},switchOwner:id=>{X=id?{id}:null},mode:na,recover:un,submit:dn,active:()=>!!Pt,binding:()=>({owner:X?.id??null,baseOwner:$t()?.user??null,base:$t()?.base??null})};'+c.raw.slice(end);
  }else{
   assert(c.raw.slice(at,end).includes('function Mn(xe,ca,o,z,Pe,ot,Qt){if(!Wa("moved",xe.error,xe.status)||j?.id!==Qt)return xe;'),'a1d 迁移函数锚点变化');
   c.raw=c.raw.slice(0,end)+
   'xl.__migrationFixture={readySDK:()=>{if(!j||!C)throw Error("SDK 尚未真实登入");En=j.id;at=!0;yt=!0;Et=!1;ra(!1);wa()},mode:Kt,submit:po,active:()=>!!Ot,binding:()=>({owner:j?.id??null,baseOwner:St()?.user??null,base:St()?.base??null})};'+c.raw.slice(end);
  }
 }

 if(roadHabitatProbe){
  assert(originalBusiness&&fullModules);
  const at=c.raw.indexOf('.HABITATS?.[',900000),end=c.raw.indexOf('.Adventure={ensure:',at);
  assert(at>0&&end>at);
  const ex=c.raw.slice(end,end+18000).match(/zonePool:([\w$]+),condsNow:/),start=c.raw.indexOf('function '+ex[1]+'(',at),body=c.raw.slice(start,start+600);
  const m=body.match(/\{const ([\w$]+)=([\w$]+)\([\w$]+\),[\w$]+=![\w$]+.*?let [\w$]+=\1\?([\w$]+)\(\1,/);
  assert(m,'原生栖息地私有函数定位失败');const key='.Adventure={ensure:';assert.equal(c.raw.split(key).length,2);
  c.raw=c.raw.replace(key,'.Adventure={__habitatRaw:'+m[2]+',__habitatPool:'+m[3]+',ensure:');
 }
 if(roadFamilyProbe){
  assert(originalBusiness&&fullModules&&!officialEvolutionFreeze);
  const proof=require('../native-prediction-contract.js').stageSource(c.raw);assert(proof,'真实原包野遇阶段函数未定位');
  const a=c.raw.match(/const ([\w$]+)=\([\w$]+,[\w$]+\)=>\{const [\w$]+=[\w$]+\.STAGE_ODDS\.slice\(0,/),b=c.raw.slice(a.index,a.index+680).match(/const ([\w$]+)=([\w$]+)\([\w$]+,[\w$]+,[\w$]+\);return [\w$]+\(\1,!0,([\w$]+)\(\1\)\)/);
  assert(a&&b);const k='.Adventure={ensure:';assert.equal(c.raw.split(k).length,2);
  // 测试专用出口：两个未修改的原生私有函数，既不重写算法，也不替换原生 Game.random。
  c.raw=c.raw.replace(k,'.Adventure={__familyChain:'+b[2]+',__familyOdds:'+b[3]+',ensure:');
 }
 if(officialEvolutionFreeze){
  assert(originalBusiness&&fullModules&&!cloudMigration,'官方冻结仅用于原样独立副本');
  const C=require('../native-execution-compat.js'),f=C.evolutionFragments(c.raw),modernOwner=['5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e','f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47','6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e','279cf4daccc126b521cc522d9eab0b46a28fc6f61db3fe986e8ccc383f02138b','95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336','b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9'].includes(sha)?c.raw.slice(0,c.raw.indexOf('.FORMS=function(){')).match(/([\w$]+)$/)?.[1]:null,lock=C.evolutionFreezeAnchor(c.raw,f?.game.aliases[0]??modernOwner);
  assert(lock,'已审查原生冻结步骤无法定位');
  // 捕获实际 App 闭包内的原生冻结函数，测试作者在合成资料/展示替身设置后显式调用。
  // 不修改冻结函数或业务逻辑，不运行其余启动循环；真实玩家界面不可调用此钩子。
  c.officialFreezeHook=','+lock.owner+'.App.__historyFreeze='+lock.lock;
 }
 if(randomSeed!==null){
  assert(originalBusiness&&fullModules&&Number.isSafeInteger(randomSeed)&&randomSeed>0&&randomSeed<=0xffffffff,'随机夹具仅适用于已审查原包的隔离完整业务测试');
  // 只设置隔离 VM 的宿主随机源；原包地图生成、战斗决策、固定K随机函数均原样执行。
  run('(()=>{let seed='+String(randomSeed)+';Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}})()');
 }
 const startup=fullModules?(officialEvolutionFreeze?'(()=>{const x=PCG_OFFLINE_COMPAT.sourceWithoutStartup(raw);if(!x.endsWith("}()})();"))throw Error("冻结探针启动锚点变化");return x.slice(0,-8)+officialFreezeHook+x.slice(-8)})()':'PCG_OFFLINE_COMPAT.sourceWithoutStartup(raw)'):'raw';
 run('specializeRaid=x=>x;const runtime=boot('+startup+',save,'+JSON.stringify(dayfile===null?null:JSON.stringify(dayfile))+');runtime.restore(save);');
 if(clockFixture)run('globalThis.localStorage={getItem:key=>runtime.getSaveRaw(key)}');
 return {sha,referenceSha,runJSON(source){return JSON.parse(run('JSON.stringify(('+source+'))'))},
  // Promise jobs are drained by the same isolated VM. No host callbacks/objects are supplied.
  startAsync(source){run('globalThis.__historyAsync=null;Promise.resolve().then(()=>('+source+')).then(v=>{globalThis.__historyAsync=JSON.stringify({value:v})},e=>{globalThis.__historyAsync=JSON.stringify({error:String(e?.stack||e)})})');},
  finishAsync(){const answer=run('globalThis.__historyAsync');assert(answer,'隔离异步操作未完成');const r=JSON.parse(answer);assert(!r.error,r.error);return r.value;}};
}
// 单一固定生成器只改指定的原生形参/局部、图鉴展示句和市场费率/购买次数。调用者不可传入代码，
 // VM 仍先验证官方原始摘要。原生 Game、Adventure 和内存 Storage 回执均不使用玩家存档。
function roadQuietHoldoutSource(source){
 require('../native-prediction-contract.js');const contract=require('../native-padding-contract.js'),p=contract.quietProof(source);assert(p);
 const tail=p.path.Adventure.setChapter.tail,match=/^function [\w$]+\(([\w$]+)\)\{const ([\w$]+)=/.exec(tail);
 assert(match);const end=tail.indexOf('}function ')+1;assert(end>0&&end<1000);
 const original=tail.slice(0,end),[arg,state]=match.slice(1);
 assert(!source.includes('rocketQuietHoldout'));const re=id=>new RegExp('(?<![\\w$.])'+id.replace(/\$/g,'\\$')+'(?![\\w$])','g');
 const renamed=original.replace(re(arg),'rocketQuietHoldoutChapter').replace(re(state),'rocketQuietHoldoutState');
 const result=source.replace(original,renamed).replace(/,flavor:"[^"\\]{1,500}",learn:/,',flavor:"Pokédex – texte de vérification.",learn:').replace(',MARKET:{OPEN:!1,TAX:.3,FLAT:[5e4,15e4,5e5],SHINY_FLAT:[5e5,1e6,25e5],BUYS:3,',',MARKET:{OPEN:!1,TAX:.25,FLAT:[30000,120000,400000],SHINY_FLAT:[4e5,8e5,2e6],BUYS:4,');
 const changed=result.replace('STAGE_ODDS:[70,25,5]','STAGE_ODDS:[15,80,5]');
 assert.notEqual(changed,result);
 assert(result.includes('rocketQuietHoldoutChapter')&&result.includes('rocketQuietHoldoutState')&&result.includes('texte de vérification')&&result.includes('TAX:.25,'));return changed;
}
module.exports={openHistoricalGame,roadQuietHoldoutSource};
