'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createHash,webcrypto}=require('node:crypto'),{nurseryHarness,advancedEggHarness}=require('./native-navigation-harness.cjs');
const code=fs.readFileSync(require.resolve('../nursery-target-prediction.js'),'utf8'),origin='https://pokecatch-online.app';
const hash=x=>createHash('sha256').update(x).digest('hex'),latest='9cd34683c1',asObj=x=>JSON.parse(JSON.stringify(x));
const fixture=[
 't.SPECIALS=function(){special}t.KALOS={t.FORMS=function(){forms}t.CONFIG={PENSION:{pension},BERRY_BADGES:',
 'Object.values(a.PENSION.LAYS||{})family+a.DUP_XP_MARGIN)','{kanto2:"johto"}roster?.KALOS_PREVIEW)||',
 '=a.PENSION,breeding=a.ONLINE_TRADE;','get eggServer(){local},async eggOpen(',
 '.pension().mons.every(nurse});function other(){}NURSE_EGGS:','t.Clock=function(){clock}t.DayFile=',
 'WORLD_TRADE:{fees},MARKET:{','t.WorldTrade={exports}t.MarketFx=function(){',
 'function(){const a=()=>t.CONFIG.WORLD_TRADE,demand.SHINY_WAIT/1.2/abc>>>0}',
 'function mood(){}function speed(){}function atmosphere(){.SHINY_GOLDEN?.includes(temperature)}function tail(){}',
 'const{$:helper}=ui;market?.ON&&t.WorldTrade||null,matcher.worldOuts:[]',
 'function create(){posting.SHINY_TICK_FIRST};const result=order.roll>=Math.min(.95,judge);async function settle(){"world-back";receipt}function finish(){}',
 'async function cancel(){fee;"world-withdraw";return}async function after(){}','unrelated screen',
 'MAX_LEVEL:100,LEVEL_CAP_MARGIN:limits TIME_WEIGHTS:', 'XP_GROWTH_FROM:curve XP_SCALE:3 EXP_CANDY_MULT:.6 DUP_XP_MARGIN:',
 'EXP_CANDIES:{items},SHOP_QTY:', 'RANK_XP:1.5,MILESTONES:', 'levelCap(a){cap}regionCap(a,r){region}gymTeam(a,r){other}',
 'const candyBase=Math.floor(.8*Math.pow(2,3)),curve=a.OFFLINE_MAX_LEVELS:1/0;function level(){addXP}function afterLevel(){}',
 'function region(){}function shop(){}function candy(){a.EXP_CANDY_MULT??1;if(x==="rare-candy"){feed}}function afterCandy(){}'
].join('\n');
// Compile a synthetic reviewed baseline in an isolated realm: only test pins differ from
// production. Do not vendor the proprietary game or make CI fetch any external content.
function fixtureCode(){
 const f={};vm.runInNewContext(code.replace('{bind,inspect});','{bind,inspect,spans,section});'),f);
 const C=f.PCG_GAME_COMPAT,pins=Object.fromEntries(Object.keys(C.spans).map(k=>{
  const s=C.section(fixture,k);assert.ok(s,k);return [k,['no-fixture',hash(s)]];}));
 return code.replace(/const pins=\{[\s\S]*?\};\nconst needs=/,'const pins='+JSON.stringify(pins)+';\nconst needs=');
}
const synthetic=fixtureCode();
function env(source=fixture,{responseUrl,worker=false,cacheMiss=false}={}){
 const build=hash(source).slice(0,10),url=origin+'/bundle/app.'+build+'.js',fetches=[],data=Buffer.from(source);
 const res=()=>({ok:true,status:200,url:responseUrl??url,headers:{get:()=>null},body:new Blob([data]).stream()});
 const e={URL,TextEncoder,TextDecoder,crypto:webcrypto,location:{origin},navigator:worker?{serviceWorker:{controller:{}}}:{},
  async fetch(u,o){assert.equal(u,url);fetches.push(o);return cacheMiss?{status:504}:res();}};
 if(worker)e.caches={match:async()=>cacheMiss?undefined:res()};
 vm.runInNewContext(synthetic,e);return {e,build,url,data,fetches,C:e.PCG_GAME_COMPAT};
}
const n=()=>{};function modules(){return {Game:{pensionTick:n,hatchEgg:n,eggRate:n,fixedRoll:n,canLay:n,pensionLayers:n,isDup:n,walletMoney:n,tierIndex:n,getMon:n,bagOk:n,useItem:n,expCandyXp:n,xpForNext:n,capFor:n,capped:n,rankOf:n,itemCount:n,currentRegion:n},
 CONFIG:{PENSION:{},WORLD_TRADE:{},EXP_CANDIES:{},UNDERGROUND:{}},STORY:{},FORMS:{},SPECIALS:{},Cloud:{},Clock:{},WorldTrade:{mood:n,speed:n,moodLevel:n,delayMin:n,shinyDemand:n},Screens:{trade:{}}};}
test('速度学习仅在已审查版本缺缓存时核对运行函数，拒绝错误来源、内容变化和接口替换',async()=>{
 for(const mode of ['miss','worker','modern','modern-patch','unknown','wrong-url','wrong-body']){
  const build=mode==='unknown'?'0123456789':mode==='modern'?'279cf4dacc':mode==='modern-patch'?'95b6422fe0':'a1d85fb417',url=origin+'/bundle/app.'+build+'.js';
  const ns={Perf:{get:n,set:n,on:n,ANIM:[]},App:{show:n,get current(){return 'map';}}};
  let attempts=0;
  const e={URL,TextEncoder,TextDecoder,crypto:webcrypto,location:{origin},navigator:{},
   fetch:async()=>['miss','modern','modern-patch'].includes(mode)?{status:504}:{ok:true,status:200,url:mode==='wrong-url'?origin:url,body:new Blob(['changed']).stream()},
   PCG_NATIVE_PADDING_CONTRACT:{reviewedSpeedBuild:b=>['a1d85fb417','279cf4dacc','95b6422fe0'].includes(b),cachedSpeedFallback:async()=>{attempts++;return {functions:[n]};},speedRuntime:()=>true}};
  if(mode==='worker'){e.navigator.serviceWorker={controller:{}};e.caches={match:async()=>undefined};}
  vm.runInNewContext(code,e);
  const verify=e.PCG_GAME_COMPAT.bind(url,ns);
  assert.equal(verify('paddingSpeed',ns),null);
  await wait(()=>['cache','complete'].includes(verify.snapshot().phase));
  const allowed=['miss','worker','modern','modern-patch'].includes(mode);
  assert.equal(attempts,Number(allowed),mode);
  assert.equal(!!verify('paddingSpeed',ns),allowed,mode);
  ns.Perf.set=()=>{};
  assert.equal(verify('paddingSpeed',ns),null);
 }
});
async function wait(fn){const deadline=Date.now()+10000;while(Date.now()<deadline){if(fn())return;await new Promise(r=>setTimeout(r,10));}assert.fail('timed out waiting for local verification');}
test('离线能力证明：无关更新继续，相关更新只暂停对应功能，不把未知机制当成相同',async()=>{
 for(const [from,to,invalid] of [
 ['unrelated screen','new artwork',[]],['breeding','new egg rule',['egg']],['fee;"world-withdraw"','newFee;"world-withdraw"',['withdraw']],
 ['posting.SHINY_TICK_FIRST','newPosting.SHINY_TICK_FIRST',['timing']],['matcher.worldOuts','newMatcher.worldOuts',['trade','timing','withdraw']],
 ['temperature','different weather',['trade','timing','withdraw']],['PENSION:{pension}','PENSION:{changed}', ['egg']],['EXP_CANDY_MULT:.6','EXP_CANDY_MULT:.7',['candy']],['{feed}','{changedFeed}',['candy']]]){
  const x=env(fixture.replace(from,to)),got=await x.C.inspect(x.data,x.build);
  for(const cap of ['egg','trade','timing','withdraw','candy'])assert.equal(got[cap],invalid.includes(cap)?null:latest,from+' '+cap);
  assert.deepEqual(asObj(await x.C.inspect(x.data,'0123456789')),{});
 }
});
test('游戏缓存迟到时按需退避，读写能力共享核验，恢复无需刷新或联网',async()=>{
 const x=env(fixture,{worker:true}),ns=modules(),f=x.C.bind(x.url,ns);
 let now=1000,calls=0;
 const match=x.e.caches.match;
 x.e.Date={now:()=>now};
 x.e.caches.match=async()=>{calls++;if(calls===1)return undefined;if(calls===2)throw Error('cache busy');return match();};
 assert.equal(f('trade',ns),null);
 await wait(()=>/自动复查/.test(f.reason('trade')));
 now+=4999;for(let i=0;i<50;i++)assert.equal(f('egg',ns),null);
 assert.equal(calls,1);now++;
 assert.equal(f('egg',ns),null);await wait(()=>/自动复查/.test(f.reason('egg')));
 now+=29999;assert.equal(f('trade',ns),null);assert.equal(calls,2);
 now++;for(const cap of ['trade','timing','egg','withdraw'])assert.equal(f(cap,ns),null);
 await wait(()=>f('trade',ns)===latest);
 assert.equal(calls,3);assert.equal(f.reason('trade'),null);assert.equal(x.fetches.length,0);
 ns.WorldTrade.speed=()=>0.5;now+=600000;
 assert.equal(f('trade',ns),null);assert.match(f.reason('trade'),/模块已变化/);assert.equal(calls,3);
});
test('同一页面只异步核实一次；不跨命名空间/运行函数复用，缓存失败有明确诊断',async()=>{
 const x=env(),ns=modules(),f=x.C.bind(x.url,ns);
 assert.equal(f('trade',{}),null);assert.equal(f('timing',ns),null);
 assert.match(f.reason('timing'),/正在/);await wait(()=>!!f('timing',ns));
 assert.deepEqual(x.fetches.map(o=>[o.cache,o.mode,o.redirect]),[['only-if-cached','same-origin','error']]);
 for(let i=0;i<100;i++)assert.equal(f('withdraw',ns),latest);
 ns.WorldTrade.speed=()=>.6;assert.equal(f('withdraw',ns),null);assert.match(f.reason('withdraw'),/模块已变化/);
 assert.equal(f('timing',ns),null);ns.WorldTrade.speed=n;assert.equal(f('timing',ns),null);
 assert.equal(f('egg',ns),latest);assert.equal(f('candy',ns),latest);ns.Game.useItem=()=>false;assert.equal(f('candy',ns),null);assert.match(f.reason('candy'),/模块已变化/);assert.equal(x.fetches.length,1);
 const bad=env(fixture,{cacheMiss:true,worker:true});const g=bad.C.bind(bad.url,ns);g('egg',ns);await wait(()=>/缓存/.test(g.reason('egg')));
 assert.equal(g('egg',ns),null);assert.equal(bad.fetches.length,0,'Service Worker must not intercept a request');
 const moved=env(fixture,{responseUrl:'https://other.invalid'}),r=moved.C.bind(moved.url,ns);r('trade',ns);await wait(()=>/缓存/.test(r.reason('trade')));
 assert.equal(r('trade',ns),null);assert.equal(r('made-up',ns),null);
});
test('真实玩家入口：未来构建先不显示交易预测，单次本机核实后同一份只读订单恢复预测',async()=>{
 const x=env(fixture+'new patch'),h=nurseryHarness({build:x.build,beforeCapture(native){
  Object.assign(native,{crypto:webcrypto,TextEncoder,TextDecoder,fetch:x.e.fetch});vm.runInContext(synthetic,native);
 }});
 const ns=h.namespace,start=1798252740000;
 ns.App.current='trade';ns.CONFIG.WORLD_TRADE={ON:true};ns.WorldTrade={speed:()=>1,mood:()=>1};
 ns.Screens.trade={};const o={id:'world-'+start,at:start,expires:start+7200000,world:true,mon:{id:10,uid:'give',shiny:true},
  want:1,tx:10,tp:0,tf:0,sure:false,ready:0};h.set({...h.get(),worldOuts:[o],tradeLog:[]});const original=JSON.stringify(h.get());
 const read=()=>h.bridge.tradeNotice().offers[0];
 const pending=read();assert.equal(pending.forecast,undefined);assert.match(pending.forecastReason,/正在/);
 await wait(()=>read().forecast?.outcome==='return');assert.equal(read().verdict,'waiting');assert.equal(read().forecastReason,undefined);
 ns.WorldTrade.speed=()=>0.7;
 const changed=read();assert.equal(changed.forecast,undefined);assert.match(changed.forecastReason,/模块已变化/);
 assert.equal(JSON.stringify(h.get()),original);assert.deepEqual(h.calls,[]);assert.equal(x.fetches.length,1);
});

test('未核实构建不会用本地掷值猜已就绪蛋，更不会直接当作普通蛋领取',()=>{
 const h=advancedEggHarness({build:'0123456789'});h.namespace.Cloud.eggServer=false;
 assert.equal(h.bridge.nurseryCycle([],true).eggs[0].disposition,'unknown');assert.equal(h.rolls(),0);assert.deepEqual(h.calls,[]);
});

for(const build of ['cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417'])test('原生构建 '+build+' 已核实的独立能力不依赖本地缓存，运行对象改变仅暂停对应能力',()=>{
 const ns=modules(),x=env();
 ns.Adventure={setChapter:n,buildChapter:n};ns.Screens.adventure={goChapter:n,restartChapter:n};
 Object.assign(ns.Game,{healTeam:n,save:n,holdSave:n,writeSave:n,stampMoney:n,moneyHeld:n,coinsHeld:n,itemsHeld:n,tastesOpen:n,feedTaste:n,useMystery:n,evoScan:n,levelEvolution:n,itemEvolutions:n,shinyDexIds:n,shinyGot:n,evoBlocked:n,reached:n,shopUnlocked:n,shopPrice:n});
 Object.assign(ns,{CandyRun:{},Tower:{},App:{refresh:n,refreshHeader:n,show:n},TASTES:{feed:n,draw:n},EVOLUTIONS:{},DAYTIME:{matches:n}});
 Object.assign(ns.CONFIG,{TASTES:{},TOWER:{},TIME_EVOLUTIONS:{}});ns.FORMS.baseOf=n;ns.Screens.bloc={};ns.STORY.CHAPTERS=[];
 Object.assign(ns.Game,{tradeFee:n,tradeBlock:n,tradePreview:n,questTrade:n,shinyTradeOk:n,regOf:n,groupOf:n,onSideWild:n,takeOutMon:n,putInMon:n,withWallet:n,addItem:n,keyHeld:n,regionDone:n});
 Object.assign(ns.WorldTrade,{board:n,caps:n,tier:n});ns.CONFIG.ONLINE_TRADE={};ns.CONFIG.TOWER.SHOP=[];ns.Screens.tower={render:n};ns.UI={fmt:n};ns.STORY.regionUnlocked=n;Object.assign(ns.Tower,{bpOut:n,top:n,catchUp:n,unlocked:n,weekKey:n});
 const g=x.C.bind(origin+'/bundle/app.'+build+'.js',ns);
 for(const cap of ['egg','eggRead','trade','tradeExecute','timing','withdraw','padding','candy','growth','nature','naturePurchase','evolution'])assert.equal(g(cap,ns),build,cap);
 ns.Game.tradeFee=()=>1;assert.equal(g('tradeExecute',ns),null);assert.equal(g('trade',ns),build);
 ns.Tower.bpOut=()=>false;assert.equal(g('naturePurchase',ns),null);assert.equal(g('nature',ns),build);
 assert.equal(g('egg',{}),null);assert.equal(x.fetches.length,0);
 ns.Game.eggRate=()=>1;
 assert.equal(g('egg',ns),null);assert.match(g.reason('egg'),/模块已变化/);
 for(const cap of ['trade','timing','withdraw','padding'])assert.equal(g(cap,ns),build,cap);
 ns.Adventure.setChapter=()=>false;assert.equal(g('padding',ns),null);
 ns.Game.useItem=()=>false;assert.equal(g('growth',ns),null);assert.equal(g('candy',ns),null);
 assert.equal(g('nature',ns),build);assert.equal(g('evolution',ns),build);
 ns.Game.feedTaste=()=>false;assert.equal(g('nature',ns),null);assert.equal(g('evolution',ns),build);
 ns.Game.evoScan=()=>false;assert.equal(g('evolution',ns),null);
 assert.equal(g('trade',ns),build);
});

test('未知构建先恢复独立已核实读取；全包等价完成后才开放额外执行能力，弱垫步签名不放行',async()=>{
 const x=env(fixture+'updated public build'),ns=modules();
 Object.assign(ns.Game,{tradeFee:n,tradeBlock:n,tradePreview:n,questTrade:n,shinyTradeOk:n,reached:n,regOf:n,groupOf:n,onSideWild:n,takeOutMon:n,putInMon:n,save:n});
 Object.assign(ns.WorldTrade,{board:n,caps:n,tier:n});ns.App={show:n};ns.CONFIG.ONLINE_TRADE={};
 let finish,started=0;x.e.PCG_NATIVE_EXECUTION_COMPAT={inspect:()=>{started++;return new Promise(r=>{finish=r;});}};
 const f=x.C.bind(x.url,ns);assert.equal(f('tradeExecute',ns),null);
 await wait(()=>f('egg',ns)===latest&&started===1);
 assert.equal(f('tradeExecute',ns),null);assert.match(f.reason('tradeExecute'),/正在/);
 assert.equal(f('trade',ns),latest);
 finish('60316f0bbb');await wait(()=>f('tradeExecute',ns)==='60316f0bbb');
 assert.equal(f('padding',ns),null,'没有实际原生截图入口与函数关联证明，仍禁止重开');
 ns.Game.tradeFee=()=>1;assert.equal(f('tradeExecute',ns),null);assert.match(f.reason('tradeExecute'),/模块已变化/);
 assert.equal(f('trade',ns),latest);assert.equal(started,1);assert.equal(x.fetches.length,1);
});

test('同摘要请求共享规则扫描而非账户或运行授权；单个订阅异常、篡改结果或撤销不污染其他请求',async()=>{
 const x=env(fixture+'parallel'),{C}=x,counts={owned:0,xp:0},source=Buffer.from(x.data);
 let finish,heavy=0;x.e.PCG_NATIVE_CAPABILITIES={ownedProof:()=>{counts.owned++;return {get:'readonly'};},xpProof:()=>{counts.xp++;return null;}};
 x.e.PCG_NATIVE_EXECUTION_COMPAT={inspect:()=>{heavy++;return new Promise(r=>{finish=r;});}};
 const partial=[];const requests=Array.from({length:5},(_,i)=>C.inspect(source,x.build,p=>{
  if(p.ownedRoster){partial.push(i);p.ownedRoster.get='tampered';}if(i===0)throw Error('确认订阅互不干扰');
 }));
 await wait(()=>finish&&partial.length>=5);assert.deepEqual(counts,{owned:1,xp:1});assert.equal(heavy,1);
 finish(null);const results=await Promise.all(requests);results[0].ownedRoster.get='reset';
 for(const p of results.slice(1))assert.equal(p.ownedRoster.get,'readonly');
 assert.equal((await C.inspect(source,x.build)).ownedRoster.get,'readonly');assert.equal(heavy,1);
 source[0]^=1;assert.deepEqual(asObj(await C.inspect(source,x.build)),{});
});

test('已核实进化读取依赖的本地商店、地区、形态或等级来源发生替换，仅停止该提示',()=>{
 const url=origin+'/bundle/app.443c0fff1a.js';
 for(const replace of [ns=>{ns.Game.DEX={};},ns=>{ns.STORY.regionUnlocked=()=>false;},ns=>{ns.FORMS.LIST=[];},ns=>{ns.CONFIG.SHOP=[];}]){
  const x=env(),ns=modules(),g=x.C.bind(url,ns);
  Object.assign(ns.Game,{DEX:{},evoScan:n,levelEvolution:n,itemEvolutions:n,shinyDexIds:n,shinyGot:n,evoBlocked:n,reached:n,shopUnlocked:n,shopPrice:n});
  Object.assign(ns,{EVOLUTIONS:{},DAYTIME:{matches:n}});Object.assign(ns.FORMS,{baseOf:n,LIST:[]});Object.assign(ns.CONFIG,{TIME_EVOLUTIONS:{},SHOP:[]});ns.STORY.regionUnlocked=n;
  assert.equal(g('evolution',ns),'443c0fff1a');replace(ns);assert.equal(g('evolution',ns),null);assert.equal(g('trade',ns),'443c0fff1a');assert.equal(x.fetches.length,0);
 }
});

test('同源缓存请求头变化后自动复查，成功后无需再次调用业务入口',async()=>{
 const x=env(fixture,{worker:true}),ns=modules(),match=x.e.caches.match;
 let ready=false,wake;
 x.e.setTimeout=fn=>{wake=fn;return 1;};
 x.e.clearTimeout=()=>{wake=null;};
 x.e.caches.match=async(url,options)=>ready&&url===x.url&&options?.ignoreVary?match():undefined;
 const f=x.C.bind(x.url,ns);
 f('egg',ns);
 await wait(()=>typeof wake==='function'&&f.snapshot().phase==='cache');
 assert.equal(f.snapshot().phase,'cache');
 ready=true;wake();
 await wait(()=>f.snapshot().phase==='complete');
 assert.equal(f('egg',ns),latest);
 assert.equal(x.fetches.length,0);
});

test('核验器并发已满只退避，不误报规则变化；诊断不会代为重新发起读取',async()=>{
 const x=env(fixture+'active'),ns=modules(),releases=[],f=x.C.bind(x.url,ns);
 let clock=1000,wake=null,serial=0,retryId=null;x.e.Date={now:()=>clock};x.e.setTimeout=(fn,ms)=>{const id=++serial;if(ms<60000){wake=fn;retryId=id;}return id;};x.e.clearTimeout=id=>{if(id===retryId){wake=null;retryId=null;}};
 x.e.PCG_NATIVE_CAPABILITIES={ownedProof:()=>null,xpProof:()=>null,registry:{egg:{kind:'read',nextStep:'显示'},padding:{kind:'write',nextStep:'重开'}}};
 x.e.PCG_NATIVE_EXECUTION_COMPAT={inspect:()=>new Promise(r=>{releases.push(r);})};
 const scans=[1,2,3].map(i=>{const b=Buffer.from(fixture+'busy'+i);return x.C.inspect(b,hash(b).slice(0,10));});
 await wait(()=>releases.length===3);
 assert.equal(f('egg',ns),null);await wait(()=>!!wake&&f.snapshot().phase==='busy');assert.equal(x.fetches.length,1);
 assert.equal(f.snapshot().phase,'busy');assert.equal(f.snapshot().capabilities[0].state,'busy');
 clock+=5000;f.snapshot();assert.equal(x.fetches.length,1);
 assert.equal(f.snapshot().capabilities[1].state,'idle');assert.equal(f.snapshot().capabilities[1].verifiedAt,null);
 releases.splice(0).forEach(finish=>finish(null));await Promise.all(scans);wake();
 await wait(()=>releases.length===1);releases[0](null);await wait(()=>f.snapshot().phase==='complete');
 assert.equal(f('egg',ns),latest);assert.equal(x.fetches.length,2);assert.equal(f.snapshot().capabilities[0].access,'read');assert.equal(f.snapshot().capabilities[1].access,undefined);
});

test('无关交易写核验尚未完成时，已有蛋结果和产蛋只读合同可先用，不继承培育屋执行权',async()=>{
 const x=env(),source=Buffer.from(x.data),C=x.e.PCG_GAME_COMPAT,partials=[];let finish;
 x.e.PCG_NATIVE_PREDICTION_CONTRACT={eggOutcome:()=>({hatch:'h'}),egg:()=>({pensionTick:'t'})};
 x.e.PCG_NATIVE_TRADE_CONTRACT={execution:()=>new Promise(r=>{finish=r;})};
 const pending=C.inspect(source,x.build,p=>partials.push(asObj(p)));
 await wait(()=>!!finish);const before=partials.slice();finish(null);await pending;
 assert.ok(before.some(p=>p.eggRead?.pensionTick==='t'&&p.eggOutcome?.hatch==='h'));
 assert.ok(before.every(p=>!p.egg&&!p.nurseryExecute&&!p.tradeExecute));
});

test('普通撮合合同优先显示，不等待无关执行核验、也不授权交易提交',async()=>{
 const x=env(),source=Buffer.from(x.data),C=x.e.PCG_GAME_COMPAT,partials=[];let finish;
 x.e.PCG_NATIVE_TRADE_CONTRACT={forecast:()=>({profile:'60316f0bbb',speed:'nativeSpeed'}),execution:()=>new Promise(r=>{finish=r;})};
 const pending=C.inspect(source,x.build,p=>partials.push(asObj(p)));
 await wait(()=>!!finish);const before=partials.slice();finish(null);await pending;
 assert.ok(before.some(p=>p.tradeRead?.speed==='nativeSpeed'));
 assert.ok(before.every(p=>!p.tradeExecute&&!p.withdraw&&!p.timing));
});

test('速度和进化按各自证据提前完成，另一项很慢或抛错不会阻断',async()=>{
 for(const [slow,fail] of [['evo',false],['speed',false],['evo',true],['speed',true]]){
  const x=env(fixture+'lanes'+slow+fail),p=[];let release,blocked=false;
  const proof=(which,result)=>which!==slow?result:fail?Promise.reject(Error('单项失败')):new Promise(r=>{blocked=true;release=()=>r(result);});
  x.e.PCG_NATIVE_PADDING_CONTRACT={scoped:()=>({owner:'fixture'}),speed:()=>proof('speed',{test:'speed'})};
  x.e.PCG_NATIVE_EXECUTION_COMPAT={evolutionModules:()=>proof('evo',{test:'evolution'})};
  const fastKey=slow==='evo'?'paddingSpeed':'evolutionSimpleRead';
  const result=x.C.inspect(x.data,x.build,q=>p.push(asObj(q))).catch(e=>({error:String(e)}));
  if(!fail){await wait(()=>blocked);await new Promise(r=>setTimeout(r,25));}
  else await result;
  const before=p.some(q=>q[fastKey]);release?.();const done=await result;
  assert.equal(before,true,'不能等待 '+slow+' 才给另一项证据');
  assert.ok(done[fastKey]);if(fail)assert.ok(!done[slow==='evo'?'evolutionSimpleRead':'paddingSpeed']);
 }
});
test('独立静态证明超时后拒绝迟到结果，已证另一项不回收',async()=>{
 const x=env(fixture+'lane-timeout'),timers=new Map(),p=[];let id=0,release;
 x.e.setTimeout=(fn,ms)=>{assert.equal(ms,60000);timers.set(++id,fn);return id;};x.e.clearTimeout=n=>timers.delete(n);
 x.e.PCG_NATIVE_PADDING_CONTRACT={scoped:()=>({owner:'fixture'}),speed:()=>({ok:true})};
 x.e.PCG_NATIVE_EXECUTION_COMPAT={evolutionModules:()=>new Promise(r=>{release=r;})};
 const result=x.C.inspect(x.data,x.build,q=>p.push(asObj(q)));
 await wait(()=>!!release&&p.some(q=>q.paddingSpeed));await new Promise(r=>setImmediate(r));assert.equal(timers.size,1);
 [...timers.values()][0]();const final=await result;release({late:true});await new Promise(r=>setImmediate(r));
 assert.equal(final.paddingSpeed.ok,true);assert.equal(timers.size,0);assert.ok(!p.some(q=>q.evolutionSimpleRead));
});

test('路闪已审查构建缓存缺失可恢复，只读合同不跨版本或覆盖错误缓存',async()=>{
 const P=require('../native-prediction-contract.js');
 for(const mode of ['miss','worker','unknown','wrong-url','wrong-body']){
  const build=mode==='unknown'?'0123456789':'a1d85fb417',url=origin+'/bundle/app.'+build+'.js';
  const ns={Game:{get S(){return {}},fixedRoll:n,nextWild:n,shinyRate:n,shinyDone:n},Adventure:{step:n,tick:n},CONFIG:{SHINY_RATE:1/2048,STAGE_ODDS:[70,25,5]}};
  let fetches=0,proofs=0;
  const e={URL,TextEncoder,TextDecoder,crypto:webcrypto,location:{origin},navigator:{},
   fetch:async(_url,options)=>{fetches++;assert.equal(options.cache,'only-if-cached');return ['miss','worker','unknown'].includes(mode)?{status:504}:{ok:true,status:200,url:mode==='wrong-url'?origin:url,body:new Blob(['changed']).stream()};},
   PCG_NATIVE_PREDICTION_CONTRACT:{reviewedRoad:b=>{proofs++;return P.reviewedRoad(b);},roadRngRuntime:()=>true,roadRateRead:()=>({base:1/2048,capture:{bonus:.6}}),readStage:()=>[70,25,5],boundStage:()=>true,baselineStage:()=>true}};
  if(mode==='worker'){e.navigator.serviceWorker={controller:{}};e.caches={match:async()=>undefined};}
  vm.runInNewContext(code,e);
  const verify=e.PCG_GAME_COMPAT.bind(url,ns);
  verify.roadRate();
  await wait(()=>['cache','complete'].includes(verify.snapshot().phase));
  const allowed=['miss','worker'].includes(mode);
  assert.equal(!!verify.roadRate()?.capture,allowed,mode);
  assert.equal(!!verify('roadRngRead',ns),allowed,mode);
  assert.equal(verify('roadQuiet',ns),null,mode);
  assert.equal(verify('berryRenew',ns),null,mode);
  assert.equal(fetches,mode==='worker'?0:1,mode);
  assert.equal(proofs,['miss','worker','unknown'].includes(mode)?1:0,mode);
  ns.Game.fixedRoll=()=>1;assert.equal(!!verify.roadRate()?.capture,false,'变更运行函数');
 }
});

test('缓存缺失自动安全恢复同源公开构建，包括 Service Worker 控制页面',async()=>{
 for(const worker of [false,true]){
  const x=env(fixture,{worker,cacheMiss:true}),ns=modules();
  Object.assign(x.e,{AbortController,setTimeout,clearTimeout});
  const fetch=x.e.fetch;x.e.fetch=async(u,o)=>{
   if(o.cache==='only-if-cached')return fetch(u,o);
   assert.equal(u,x.url);assert.equal(o.credentials,'omit');assert.equal(o.referrerPolicy,'no-referrer');assert.equal(o.redirect,'error');
   assert.equal(o.mode,'same-origin');assert.ok(o.signal);x.fetches.push(o);
   return {ok:true,status:200,url:u,headers:{get:()=>null},body:new Blob([x.data]).stream()};
  };
  const f=x.C.bind(x.url,ns);assert.equal(f('egg',ns),null);
  await wait(()=>f('egg',ns)===latest);
  assert.equal(f('trade',ns),latest);assert.equal(x.fetches.filter(o=>o.cache==='default').length,1);
  assert.equal(x.fetches.filter(o=>o.cache==='only-if-cached').length,worker?0:1);
 }
});
test('公开缓存恢复拒绝错误构建正文，且不会授权原生写入',async()=>{
 const x=env(fixture,{worker:true,cacheMiss:true}),ns=modules();
 Object.assign(x.e,{AbortController,setTimeout,clearTimeout});
 let calls=0;x.e.fetch=async(u,o)=>{calls++;return {ok:true,status:200,url:u,headers:{get:()=>null},body:new Blob([fixture+'different build']).stream()}};
 const f=x.C.bind(x.url,ns);f('egg',ns);await wait(()=>/摘要/.test(f.reason('egg')));
 assert.equal(f('egg',ns),null);assert.equal(f('candy',ns),null);assert.equal(calls,1);f.dispose();
});

test('匿名源码恢复进行中卸载页面，不继承迟到的静态授权',async()=>{
 const x=env(fixture,{worker:true,cacheMiss:true}),ns=modules();Object.assign(x.e,{AbortController,setTimeout,clearTimeout});
 let respond;x.e.fetch=()=>new Promise(r=>{respond=r});
 const f=x.C.bind(x.url,ns);f('egg',ns);await wait(()=>!!respond);f.dispose();
 respond({ok:true,status:200,url:x.url,headers:{get:()=>null},body:new Blob([x.data]).stream()});
 await new Promise(r=>setTimeout(r,40));assert.equal(f('egg',ns),null);assert.equal(f('candy',ns),null);assert.equal(f.snapshot().phase,'disposed');
});

test('手动重新核验在缓存等待期间立即复查，不必刷新页面，连续点击仍受限',async()=>{
 const x=env(fixture,{worker:true}),ns=modules(),match=x.e.caches.match;
 let now=1000,calls=0,ready=false,wake=null;
 x.e.Date={now:()=>now};x.e.setTimeout=fn=>(wake=fn,1);x.e.clearTimeout=()=>{wake=null;};
 x.e.caches.match=async()=>{calls++;return ready?match():undefined;};
 const f=x.C.bind(x.url,ns);
 assert.equal(f('egg',ns),null);await wait(()=>f.snapshot().phase==='cache');assert.equal(calls,1);
 // 第一次人工复查不受后台退避限制。连续点击不能形成高频读取。
 f.recheck();await wait(()=>f.snapshot().phase==='cache'&&calls===2);
 ready=true;for(let i=0;i<20;i++)f.recheck();assert.equal(calls,2);
 now+=1500;f.recheck();await wait(()=>f.snapshot().phase==='complete');
 assert.equal(f('egg',ns),latest);assert.equal(calls,3);assert.equal(wake,null);
 ns.Game.eggRate=()=>1;assert.equal(f('egg',ns),null);f.recheck();
 assert.equal(calls,3);assert.match(f.reason('egg'),/模块已变化/);
});

test('旧正文、HTML错误页、空正文或不匹配响应均不授予旧合同，原页匿名重取后恢复',async()=>{
 for(const mode of ['stale','html','empty','redirect']){
  const x=env(fixture,{worker:true}),ns=modules(),make=(text,extra={})=>({url:x.url,ok:true,status:200,body:new Blob([text]).stream(),...extra});
  Object.assign(x.e,{AbortController,setTimeout,clearTimeout});
  x.e.caches.match=async()=>make(mode==='html'?'<html>offline</html>':mode==='empty'?'':'old',mode==='redirect'?{redirected:true}:{});
  let respond,calls=0;x.e.fetch=async(u,o)=>{calls++;assert.equal(u,x.url);assert.equal(o.cache,'reload');assert.equal(o.credentials,'omit');assert.equal(o.mode,'same-origin');return new Promise(r=>{respond=r;});};
  const f=x.C.bind(x.url,ns);assert.equal(f('egg',ns),null);await wait(()=>!!respond);
  for(let i=0;i<30;i++){assert.equal(f('trade',ns),null);assert.equal(f('candy',ns),null);f.recheck();}assert.equal(calls,1);
  respond(make(x.data));await wait(()=>f.snapshot().phase==='complete');assert.equal(f('egg',ns),latest);assert.equal(f('trade',ns),latest);f.dispose();
 }
});

test('缓存和公开源都给错构建时，恢复网络只唤醒一次只读重查；卸载后移除监听',async()=>{
 const x=env(fixture,{worker:true}),ns=modules(),hooks=new Map(),events=new Map();
 Object.assign(x.e,{AbortController,setTimeout,clearTimeout,addEventListener:(k,f)=>hooks.set(k,f),removeEventListener:k=>hooks.delete(k),document:{hidden:false,addEventListener:(k,f)=>events.set(k,f),removeEventListener:k=>events.delete(k)}});
 const make=s=>({url:x.url,ok:true,status:200,body:new Blob([s]).stream()});x.e.caches.match=async()=>make('stale');
 let ready=false,count=0;x.e.fetch=async()=>{count++;return make(ready?x.data:'wrong');};
 const f=x.C.bind(x.url,ns);f('trade',ns);await wait(()=>f.snapshot().phase==='cache');assert.match(f.reason('trade'),/摘要/);assert.equal(f('trade',ns),null);
 ready=true;x.e.document.hidden=true;events.get('visibilitychange')();assert.equal(count,1);x.e.document.hidden=false;
 for(let i=0;i<20;i++)hooks.get('online')();await wait(()=>f.snapshot().phase==='complete');assert.equal(f('trade',ns),latest);assert.equal(count,2);f.dispose();assert.equal(hooks.size+events.size,0);
});

test('仅接受本页原生 boot 第二次加载的有限参数；不转发未知参数、异源、凭据或过期构建',async()=>{
 const x=env(),ns=modules();x.e.BUILD='7f173c6f82';const retry=x.url+'?r='+x.e.BUILD,requests=[];
 x.e.fetch=async u=>{requests.push(u);assert.equal(u,retry);return {ok:true,status:200,url:retry,body:new Blob([x.data]).stream()};};
 for(const url of [x.url+'?r=1234567890',retry+'&x=1',retry+'#x',x.url+'?other=1',retry.replace('https://','https://u:p@'),retry.replace('.app/','.invalid/'),x.url+'?r='+x.e.BUILD.toUpperCase()]){assert.equal(x.C.bind(url,ns)('egg',ns),null);}
 assert.deepEqual(requests,[]);const f=x.C.bind(retry,ns);assert.equal(f('trade',ns),null);await wait(()=>f('trade',ns)===latest);assert.deepEqual(requests,[retry]);f.dispose();
});

test('两个官方镜像仅向 canonical 公共脚本匿名 CORS；完整 SRI 和本地独立规则都通过才返回能力',async()=>{
 for(const host of ['https://pokecatch-online.netlify.app','https://pokecatch-online.pages.dev']){
  for(const corsAvailable of [true,false]){
   const x=env(),ns=modules(),boot='7f173c6f82',canonical=x.url+'?r='+boot,local=canonical.replace(origin,host),calls=[];
   Object.assign(x.e,{BUILD:boot,location:{origin:host},AbortController,setTimeout,clearTimeout,atob,document:{currentScript:{src:canonical,integrity:'sha256-'+createHash('sha256').update(x.data).digest('base64')}}});
   vm.runInNewContext(fs.readFileSync(require.resolve('../native-capabilities.js'),'utf8'),x.e);
   x.e.fetch=async(u,o)=>{calls.push(u);assert.equal(o.credentials,'omit');assert.equal(o.referrerPolicy,'no-referrer');assert.equal(o.redirect,'error');assert.equal(o.mode,u===canonical?'cors':'same-origin');
    if(!corsAvailable&&u===canonical)throw Error('unavailable');assert.ok(u===canonical||u===local);return {ok:true,status:200,url:u,body:new Blob([x.data]).stream()};};
   const f=x.C.bind(canonical,ns);assert.equal(f('trade',ns),null);await wait(()=>f('trade',ns)===latest);
   assert.deepEqual(calls,corsAvailable?[canonical]:[canonical,local]);f.dispose();
  }
 }
});

test('镜像域名、路径、参数、重定向和完整摘要均不可放宽；SHA 短前缀相同不能授予能力',async()=>{
 const x=env(),ns=modules(),host='https://pokecatch-online.pages.dev',canonical=x.url;
 Object.assign(x.e,{location:{origin:host},AbortController,setTimeout,clearTimeout,atob,document:{currentScript:{src:canonical,integrity:''}}});
 vm.runInNewContext(fs.readFileSync(require.resolve('../native-capabilities.js'),'utf8'),x.e);
 let calls=0;x.e.fetch=async(u,o)=>{calls++;assert.equal(u,canonical);assert.equal(o.mode,'cors');return {ok:true,status:200,url:u,body:new Blob([x.data]).stream()};};
 const unconfirmed=x.C.bind(canonical,ns);assert.equal(unconfirmed('egg',ns),null);assert.equal(unconfirmed.snapshot().phase,'mirror-proof');assert.equal(calls,0,'非预登记版本须有原生 SRI');
 const actual=hash(x.data),wrong=actual.slice(0,10)+('0'.repeat(54));
 x.e.document.currentScript.integrity='sha256-'+Buffer.from(wrong,'hex').toString('base64');
 for(const u of [canonical.replace(origin,'https://other.invalid'),canonical.replace(origin,'https://pokecatch-online.netlify.app'),canonical.replace('https','http'),canonical+'?x=1',canonical.replace('/bundle/','/other/'),canonical+'#x']){
   assert.equal(x.C.bind(u,ns)('egg',ns),null);
 }
 assert.equal(calls,0);const f=x.C.bind(canonical,ns);assert.equal(f('trade',ns),null);await wait(()=>f.snapshot().phase==='cache');assert.equal(f('trade',ns),null);assert.match(f.reason('trade'),/摘要/);f.dispose();
 x.e.document.currentScript.integrity='sha256-'+Buffer.from(actual,'hex').toString('base64');x.e.fetch=async()=>({ok:true,status:200,url:canonical,redirected:true,body:new Blob([x.data]).stream()});
 const g=x.C.bind(canonical,ns);g('trade',ns);await wait(()=>g.snapshot().phase==='cache');assert.equal(g('trade',ns),null);g.dispose();
});

test('独立养成合同只能补空缓存，不能覆盖运行对象更换、禁用、已销毁或依赖撤销',async()=>{
 const x=env(fixture,{cacheMiss:true}),ns=modules(),caps=['candy','growth','candyUse','nature','naturePurchase','berryRenew','evolution'];
 const refs={candy:[ns.Game.useItem],berry:[n],shop:[n],evolution:[n]},taste=[n],registry=Object.fromEntries(caps.map(k=>[k,{kind:k==='evolution'?'read':'write'}]));
 let observations=0;
 x.e.PCG_NATIVE_CAPABILITIES={registry,rollout:{},marketObservations:()=>null};
 x.e.PCG_NATIVE_EXECUTION_COMPAT={createGrowthGate:require('../native-execution-compat.js').createGrowthGate,growthRefs:(ns,k)=>refs[k],growthObserved:()=>{observations++;return true;}};
 x.e.PCG_NATIVE_PREDICTION_CONTRACT={tasteFeedRefs:()=>taste,tasteFeedObserved:()=>true};
 const f=x.C.bind(x.url,ns),record=k=>f.snapshot().capabilities.find(c=>c.capability===k);
 for(const cap of caps){assert.equal(f(cap,ns),null);assert.equal(f.allowLive(cap),true,cap);}
 await wait(()=>f.snapshot().phase==='cache');
 for(const cap of caps)assert.equal(record(cap).state,'verified',cap);
 ns.Game.useItem=()=>{};refs.candy=[ns.Game.useItem];
 assert.equal(f.allowLive('candy'),false);assert.equal(f.allowLive('candyUse'),false);
 assert.equal(record('candyUse').state,'paused');
 refs.candy=[n];ns.Game.useItem=n;assert.equal(f.allowLive('candy'),false,'撤销不可通过换回旧引用解除');
 x.e.PCG_NATIVE_CAPABILITIES.rollout.nature=false;
 assert.equal(f.allowLive('naturePurchase'),false);assert.equal(record('naturePurchase').state,'paused');
 x.e.PCG_NATIVE_CAPABILITIES.rollout.berryRenew=false;
 assert.equal(f.allowLive('berryRenew'),false);assert.equal(record('berryRenew').state,'paused');
 assert.equal(f.allowLive('evolution'),true);
 f.dispose();observations=0;
 assert.equal(f.allowLive('evolution'),false);assert.equal(record('evolution').state,'paused');assert.equal(observations,0);
});

test('镜像未获完整摘要及实际原包不符时，独立养成证据同样不可授权',async()=>{
 const x=env(fixture,{worker:true}),ns=modules(),host='https://pokecatch-online.pages.dev',canonical=x.url;
 Object.assign(x.e,{location:{origin:host},AbortController,setTimeout,clearTimeout,atob,document:{currentScript:{src:canonical,integrity:''}}});
 vm.runInNewContext(fs.readFileSync(require.resolve('../native-capabilities.js'),'utf8'),x.e);
 let observations=0;
 x.e.PCG_NATIVE_EXECUTION_COMPAT={createGrowthGate:require('../native-execution-compat.js').createGrowthGate,growthRefs:()=>[n],growthObserved:()=>{observations++;return true;}};
 x.e.PCG_NATIVE_PREDICTION_CONTRACT={tasteFeedRefs:()=>[n],tasteFeedObserved:()=>true};
 const missing=x.C.bind(canonical,ns);assert.notEqual(missing.allowLive?.('nature'),true);
 const bad=hash(x.data).slice(0,10)+'0'.repeat(54);
 x.e.document.currentScript.integrity='sha256-'+Buffer.from(bad,'hex').toString('base64');
 x.e.fetch=async u=>({ok:true,status:200,url:u,body:new Blob([x.data]).stream()});
 const f=x.C.bind(canonical,ns);
 for(const cap of ['candy','growth','candyUse','berryRenew','nature','naturePurchase','evolution']){f(cap,ns);assert.equal(f.allowLive(cap),false);}
 await wait(()=>f.snapshot().phase==='cache');
 for(const cap of ['candy','growth','candyUse','berryRenew','nature','naturePurchase','evolution'])assert.equal(f.allowLive(cap),false);
 assert.equal(f.snapshot().capabilities.some(c=>c.state==='verified'),false);assert.equal(observations,0);f.dispose();
});

test('隔离预测的来源来自实际绑定脚本，未持有原包时按需校核，卸载即撤销',async()=>{
 const x=env(),ns=modules();x.e.BUILD='7f173c6f82';
 const url=x.url+'?r='+x.e.BUILD;let count=0;
 x.e.fetch=async u=>{count++;return {ok:true,status:200,url:u,body:new Blob([x.data]).stream()};};
 const f=x.C.bind(url,ns);assert.equal(f.gameSource().url,url);assert.equal(f.gameSource().sha,null);
 await wait(()=>f.gameSource().sha===hash(x.data));assert.equal(count,1);
 assert.equal(x.C.bind(url+'0',ns).gameSource,undefined);
 f.dispose();assert.equal(f.gameSource(),null);
});

test('培育辅助及素材探测超时独立重试，路闪/垫步/糖果/性格已核实合同不等待、不撤回',async()=>{
 const x=env(fixture+'independent-modern-lanes'),timers=new Map(),partials=[],nursery=[],cosmetic=[];let id=0,habitatDone;
 x.e.setTimeout=(fn,ms)=>{assert.equal(ms,60000);timers.set(++id,fn);return id;};x.e.clearTimeout=n=>timers.delete(n);
 x.e.PCG_NATIVE_CAPABILITIES={ownedProof:()=>({own:true}),xpProof:()=>({xp:true}),candy640Proof:()=>({candy:true}),nature640Proof:()=>({nature:true})};
 x.e.PCG_NATIVE_PREDICTION_CONTRACT={eggOutcome:()=>({supportRate:true}),egg:()=>({parent:true}),roadRng:()=>({road:true}),roadRateSource:()=>({rate:true}),stageSource:()=>({stage:true}),habitatSource:()=>new Promise(r=>{habitatDone=r;})};
 x.e.PCG_NATIVE_NURSERY_GUEST={compatibleSource:()=>new Promise(r=>nursery.push(r))};
 x.e.PCG_NATIVE_PADDING_CONTRACT={scoped:()=>({padding:true}),cosmeticProfile:()=>new Promise(r=>cosmetic.push(r)),quietProfile:()=>({quiet:true}),quietProof:()=>({quiet:true}),speed:()=>({speed:true})};
 const pending=x.C.inspect(x.data,x.build,p=>partials.push(asObj(p)));
 const completeCore=p=>p.roadRngRead?.road&&p.roadRate?.rate&&p.paddingPath?.padding&&p.roadQuiet?.quiet&&p.paddingSpeed?.speed&&p.candy640?.candy&&p.nature640?.nature;
 await wait(()=>nursery.length===1&&cosmetic.length===1&&typeof habitatDone==='function'&&partials.some(completeCore));
 const early=partials.find(completeCore);assert.equal(early.nurseryGuest,undefined);assert.equal(early.roadHabitat,undefined);
 habitatDone({habitat:true});await wait(()=>partials.some(p=>p.roadHabitat?.habitat));
 await new Promise(r=>setImmediate(r));assert.equal(timers.size,2);
 [...timers.values()].forEach(fn=>fn());await wait(()=>nursery.length===2&&cosmetic.length===2);
 nursery[0]({guest:{late:true},collect:true});cosmetic[0](latest);await new Promise(r=>setImmediate(r));
 assert.ok(!partials.some(p=>p.nurseryGuest?.late));
 [...timers.values()].forEach(fn=>fn());const final=await pending;
 assert.ok(completeCore(final));assert.ok(final.roadHabitat.habitat);assert.equal(final.nurseryGuest,undefined);assert.equal(timers.size,0);
});
test('培育辅助/路线栖息地探测异常只重试自身，成功后补充独立证据',async()=>{
 const x=env(fixture+'lane-throw-retry'),partials=[];let nurseryCalls=0,habitatCalls=0;
 x.e.PCG_NATIVE_PREDICTION_CONTRACT={eggOutcome:()=>({supportRate:true}),roadRng:()=>({valid:true}),habitatSource:async()=>{if(++habitatCalls===1)throw Error('habitat');return {ready:true};}};
 x.e.PCG_NATIVE_NURSERY_GUEST={compatibleSource:async()=>{if(++nurseryCalls===1)throw Error('nursery');return {guest:{ready:true}};}};
 const result=await x.C.inspect(x.data,x.build,p=>partials.push(asObj(p)));
 assert.equal(nurseryCalls,2);assert.equal(habitatCalls,2);assert.ok(partials.some(p=>p.roadRngRead?.valid&&!p.nurseryGuest));
 assert.ok(result.roadRngRead.valid&&result.roadHabitat.ready&&result.nurseryGuest.ready);
 assert.ok(!result.nurseryExecute);
});

test('本机缓存 Promise/正文无响应超过5秒，匿名取当前构建，迟到旧正文不影响新核验',async()=>{
 const x=env(fixture+'cache timeout',{worker:true}),ns=modules(),timers=new Map();let id=0,release,fetches=0;
 Object.assign(x.e,{AbortController,setTimeout:(fn,ms)=>(timers.set(++id,{fn,ms}),id),clearTimeout:n=>timers.delete(n)});
 x.e.caches.match=()=>new Promise(r=>{release=r;});
 const response=text=>({ok:true,status:200,url:x.url,body:new Blob([text]).stream()});
 x.e.fetch=async(u,o)=>{fetches++;assert.equal(u,x.url);assert.equal(o.credentials,'omit');assert.equal(o.cache,'default');return response(x.data);};
 const f=x.C.bind(x.url,ns);assert.equal(f('trade',ns),null);
 await wait(()=>!!release&&[...timers.values()].some(t=>t.ms===5000));
 [...timers.values()].find(t=>t.ms===5000).fn();await wait(()=>f.snapshot().phase==='complete');assert.equal(f('trade',ns),latest);assert.equal(fetches,1);
 release(response('old-build'));await new Promise(r=>setImmediate(r));assert.equal(f('trade',ns),latest);assert.equal(f.snapshot().source,'public');f.dispose();
});

test('公开原包正文卡住超过30秒也退出重试，恢复同构建后不硬刷新，未核实时零授权',async()=>{
 const x=env(fixture+'public timeout',{worker:true,cacheMiss:true}),ns=modules(),timers=new Map();let id=0,read,fetches=0,signal,ready=false,clock=1000;x.e.Date={now:()=>clock};
 Object.assign(x.e,{AbortController,setTimeout:(fn,ms)=>(timers.set(++id,{fn,ms}),id),clearTimeout:n=>timers.delete(n)});
 x.e.fetch=async(u,o)=>{fetches++;assert.equal(u,x.url);assert.equal(o.credentials,'omit');signal=o.signal;
  return ready?{ok:true,status:200,url:x.url,body:new Blob([x.data]).stream()}:{ok:true,status:200,url:x.url,body:{getReader:()=>({read:()=>new Promise(r=>{read=r;}),releaseLock(){}})}}};
 const f=x.C.bind(x.url,ns);assert.equal(f('trade',ns),null);await wait(()=>!!read&&[...timers.values()].some(t=>t.ms===30000));
 clock+=30000;[...timers.values()].find(t=>t.ms===30000).fn();await wait(()=>f.snapshot().phase==='cache'&&[...timers.values()].some(t=>t.ms===5000));assert(signal.aborted);assert.equal(f('trade',ns),null);assert.equal(fetches,1);
 ready=true;clock+=5000;[...timers.values()].find(t=>t.ms===5000).fn();await wait(()=>f.snapshot().phase==='complete');assert.equal(f('trade',ns),latest);assert.equal(fetches,2);
 read({done:true});await new Promise(r=>setImmediate(r));assert.equal(f('trade',ns),latest);f.dispose();
});
