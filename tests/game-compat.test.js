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
 await wait(()=>typeof wake==='function');
 assert.equal(f.snapshot().phase,'cache');
 ready=true;wake();
 await wait(()=>f.snapshot().phase==='complete');
 assert.equal(f('egg',ns),latest);
 assert.equal(x.fetches.length,0);
});

test('核验器并发已满只退避，不误报规则变化；诊断不会代为重新发起读取',async()=>{
 const x=env(fixture+'active'),ns=modules(),releases=[],f=x.C.bind(x.url,ns);
 let clock=1000,wake=null;x.e.Date={now:()=>clock};x.e.setTimeout=fn=>(wake=fn,1);x.e.clearTimeout=()=>{wake=null;};
 x.e.PCG_NATIVE_CAPABILITIES={ownedProof:()=>null,xpProof:()=>null,registry:{egg:{kind:'read',nextStep:'显示'},padding:{kind:'write',nextStep:'重开'}}};
 x.e.PCG_NATIVE_EXECUTION_COMPAT={inspect:()=>new Promise(r=>{releases.push(r);})};
 const scans=[1,2,3].map(i=>{const b=Buffer.from(fixture+'busy'+i);return x.C.inspect(b,hash(b).slice(0,10));});
 await wait(()=>releases.length===3);
 assert.equal(f('egg',ns),null);await wait(()=>!!wake);assert.equal(x.fetches.length,1);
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
 assert.equal(f('egg',ns),null);assert.equal(f('candy',ns),null);assert.equal(calls,1);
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
