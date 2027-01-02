'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const A=require('../native-capabilities'),{nurseryHarness}=require('./native-navigation-harness.cjs');
const contents=f=>fs.readFileSync(require.resolve('../'+f),'utf8'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const delay=async fn=>{for(let i=0;i<400;i++){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,10));}throw Error('等待本机核验超时');};
// 此夹具仅拼接规则识别所需的假数据，不执行游戏字节。代码主动选择与正式样本不同的变量名称。
function fixture(s){
 const pick=key=>{const kind=typeof key=="string"&&key[1]===":"?key[0]:"";return kind==="t"?t.Tower?.runMon(key):kind==="c"?t.CandyRun?.runMon(key):kind==="f"?sim&&find(key)||t.FriendLend?.mon(key):find(key)||t.Raids?.allyMon(key)};
 const inventory=k=>s.items[k]||0;
 const g={get S(){return s},getMon:pick,itemCount:inventory};
 const source='function(){const cfg=t.CONFIG,dex={};for(const row of t.POKEDEX)dex[row.id]=row;for(items){};const inventory='+inventory+',end=nothing;const pick='+pick+
  ',cache=new Map;function find(key){const at=cache.get(key),mon=at===void 0?void 0:s.mons[at];if(mon!==void 0&&mon.uid===key)return mon;const pos=s.mons.findIndex(each=>each.uid===key);if(pos<0){cache.delete(key);return}return cache.size>5e3&&cache.clear(),cache.set(key,pos),s.mons[pos]}'+
  'lib.Game={get S(){return s},get savedAt(){return time},getMon:pick,itemCount:inventory,after:unused,useMystery:myst}}(),';
 return {g,source};
}
test('自有个体静态合同：绑定导出/索引/道具账本；自有 UID 不能被替换为种属、借用或重复观察',()=>{
 const {g,source}=fixture({}),proof=A.ownedProof(source);assert.ok(proof);assert.ok(A.ownedRuntime({Game:g},proof));
 for(const changed of [source.replace('mon.uid===key','mon.id===key'),source.replace('s.items[k]','another.items[k]'),
  source.replace('getMon:pick','getMon:unused'),source+'lib.Game={get S(){return second},get savedAt',source.replace('find(key)||t.Raids','t.Raids')])assert.equal(A.ownedProof(changed),null);
 assert.ok(A.ownedProof(source.replace('sim&&find(key)||t.FriendLend','t.FriendLend')));assert.ok(A.ownedProof(source+'/* 新文案 */'));
 const same={...g,getMon:k=>g.getMon(k)};assert.equal(A.ownedRuntime({Game:same},proof),false);
});
function setup({defer=false,deferFull=false}={}){
 const account={trainer:{id:1,since:20},adv:{chapter:0},wildN:0,team:['own'],pension:{mons:[],eggs:[]},mons:[
  {uid:'own',id:4,level:5,shiny:true},{uid:'clone',id:1,level:6,shiny:false},{uid:'clone',id:2,level:6,shiny:false},
  {uid:'f:own',id:3,level:7,shiny:false},{uid:'away',id:5,level:8,shiny:false}],under:{slots:[{mons:['away']}]},items:{'rare-candy':7}};
 const {g,source}=fixture(account),bytes=Buffer.from(source),build=hash(bytes).slice(0,10);
 let savedRelease,fullRelease,reads=0;
 const h=nurseryHarness({build,beforeCapture(n){
  for(const [k,v] of Object.entries({crypto:crypto.webcrypto,TextEncoder,TextDecoder}))n[k]=v;
  n.fetch=async url=>{reads++;if(defer)await new Promise(r=>{savedRelease=r;});return {ok:true,status:200,url,headers:{get:()=>null},body:new Blob([bytes]).stream()};};
  for(const f of ['native-capabilities.js','nursery-target-prediction.js','candy-planner.js','candy-native.js'])vm.runInContext(contents(f),n);
  if(deferFull)n.PCG_NATIVE_EXECUTION_COMPAT={inspect:()=>new Promise(resolve=>{fullRelease=resolve;})};
 }});
 const ns=h.namespace;Object.defineProperties(ns.Game,Object.getOwnPropertyDescriptors(g));
 return {h,ns,account,build,reads:()=>reads,release:()=>savedRelease?.(),releaseFull:()=>fullRelease?.(null),fullPending:()=>!!fullRelease};
}
test('未登记构建的真实 MAIN 桥：只恢复糖果页唯一自有库存和数量，隔离冲突，拒绝消费与寄放',async()=>{
 const x=setup(),{h}=x,scope=h.bridge.liveScope();
 const snap=()=>h.bridge.compatStatus();assert.equal(snap().build,x.build);
 assert.ok(snap().capabilities.every(c=>c.state==='idle'&&c.verifiedAt===null));assert.equal(x.reads(),0);
 h.bridge.candyInventory({scope,offset:0});
 await delay(()=>snap().capabilities.find(c=>c.capability==='ownedRoster').state==='verified');
 const inventory=h.bridge.candyInventory({scope,offset:0});assert.ok(inventory.readOnly);assert.deepEqual(Array.from(inventory.rows,x=>x.uid),['own']);
 assert.equal(inventory.stock['rare-candy'],7);assert.equal(inventory.rows[0].rank,null);assert.equal(inventory.rows[0].eligible,false);
 assert.equal(h.bridge.candyArm({scope,uid:'own'}).ok,false);assert.equal(h.bridge.nurseryArm(scope,[],true).readOnly,true);
 assert.equal(h.bridge.candyAct({scope,uid:'own'},1234).called,false);assert.equal(h.calls.length,0);assert.equal(x.reads(),1);
 const display=h.bridge.compatRecheck();assert.equal(x.reads(),1);assert.ok(!JSON.stringify(display).includes('rare-candy'));
 x.ns.Game.getMon=()=>null;assert.notEqual(snap().capabilities.find(c=>c.capability==='ownedRoster').state,'verified');
 assert.equal(h.bridge.candyInventory({scope,offset:0}),null);
});
test('正式 MAIN 桥验证器缺失时即使 URL 是审查版本也不能授权；未知读取不转为写权限',()=>{
 const h=nurseryHarness({build:'a01ad7ce1a',beforeCapture(n){delete n.PCG_GAME_COMPAT;}});
 assert.equal(h.bridge.compatStatus(),null);assert.equal(h.bridge.bootstrapStatus(),'waiting-compat');assert.equal(h.bridge.nurseryArm(h.bridge.liveScope(),[],true).ok,false);assert.deepEqual(h.calls,[]);
});
test('撤销核验轮次后晚回包不可恢复授权，展示不泄漏原始存档',async()=>{
 const {g,source}=fixture({}),b=Buffer.from(source),build=hash(b).slice(0,10),origin='https://pokecatch-online.app',url=origin+'/bundle/app.'+build+'.js';
 let done;const n={URL,TextEncoder,TextDecoder,crypto:crypto.webcrypto,location:{origin},fetch:async()=>{await new Promise(r=>{done=r;});return {ok:true,status:200,url,body:new Blob([b]).stream()};}};
 vm.createContext(n);for(const f of ['native-capabilities.js','nursery-target-prediction.js'])vm.runInContext(contents(f),n);
 const ns={Game:g},f=n.PCG_GAME_COMPAT.bind(url,ns);assert.equal(f('ownedRoster',ns),null);
 await delay(()=>done);f.dispose();done();await new Promise(r=>setTimeout(r,30));
 assert.equal(f('ownedRoster',ns),null);assert.ok(f.snapshot().capabilities.every(c=>c.state==='paused'));
});
test('缓存读取时已有运行接口被替换，晚到的旧字节不能核准新接口，独立未变的能力单独判断',async()=>{
 const x=setup({defer:true}),h=x.h;h.bridge.candyInventory({scope:h.bridge.liveScope(),offset:0});await delay(()=>x.release);
 const previous=x.ns.Game.getMon;x.ns.Game.getMon=()=>null;x.release();
 await delay(()=>h.bridge.compatStatus().capabilities.some(c=>c.capability==='ownedRoster'&&c.state==='paused'));
 x.ns.Game.getMon=previous;
 const after=h.bridge.compatStatus().capabilities.find(c=>c.capability==='ownedRoster');
 assert.equal(after.state,'paused');assert.match(after.reason,/模块已变化/);assert.deepEqual(h.calls,[]);
});
test('原生命中回读：同账号同构建同输入冲突一次；正常、跨日时段变更、换号、随机、重复和没有回读一律不计',()=>{
 const c={SHINY_MOOD:[[.15,.3,.6],[.6,1,1],[.2,2,1.6],[.05,3,2.5]]},
  o={id:'world-1000',at:1000,expires:3601000,world:true,mon:{uid:'owned',id:3,shiny:true},want:2,sure:true,tp:.1,tx:4},
  p={id:o.id,verdict:'waiting',marketNow:2000,forecast:{outcome:'match',at:181000}},
  q={id:o.id,verdict:'accepted',marketNow:3301000,ready:181001};
 for(const [scope,b,change,expected] of [['A','b',{},true],['B','b',{},false],['A','other',{},false],['A','b',{tf:.5},false],['A','b',{myst:true},false],['A','b',{ask:.5},false]]){
  const obs=A.marketObservations();assert.equal(obs.read('A','b',[o],[p],c),false);
  assert.equal(obs.read(scope,b,[{...o,...change}],[q],c),expected);
  assert.equal(obs.read(scope,b,[{...o,...change}],[q],c),false);
 }
 for(const variant of ['confirmed','gone','noReceiver','duplicates','marketChanged']){
  const obs=A.marketObservations();obs.read('A','b',[o],[p],c);
  if(variant==='gone')obs.read('A','b',[],[],c);if(variant==='duplicates')obs.read('A','b',[o,o],[q,q],c);
  const ready=variant==='confirmed'?p.forecast.at:q.ready,view=variant==='noReceiver'?{...q,verdict:'world-none'}:{...q,ready};
  assert.equal(obs.read('A','b',[o],[view],variant==='marketChanged'?{...c,SHINY_GOLDEN:['2026-12-20T11']}:c),false);
 }
});
test('当前原生配置回读冲突只冻结交易预测、择时及依赖写，不停无关培育；本轮不能被重核按钮复活',()=>{
 const n={URL,location:{origin:'https://pokecatch-online.app'},setTimeout},g={},ns={Game:g,CONFIG:{WORLD_TRADE:{},PENSION:{}},
  Screens:{trade:{}},Clock:{},WorldTrade:{speed(){},mood(){}},Cloud:{},FORMS:{},SPECIALS:{}};
 for(const k of ['pensionTick','hatchEgg','eggRate','fixedRoll','canLay','pensionLayers','isDup'])g[k]=()=>0;
 vm.createContext(n);for(const f of ['native-capabilities.js','nursery-target-prediction.js'])vm.runInContext(contents(f),n);
 const build='a01ad7ce1a',f=n.PCG_GAME_COMPAT.bind(n.location.origin+'/bundle/app.'+build+'.js',ns);
 const cfg={SHINY_MOOD:[[.15,.3,.6],[.6,1,1],[.2,2,1.6],[.05,3,2.5]]};
 const offer={id:'world-1000',at:1000,expires:3601000,world:true,mon:{uid:'local',id:3,shiny:true},want:2,sure:true,tp:.1,tx:4};
 assert.equal(f('trade',ns),build);assert.equal(f.observeTrade('A',[offer],[{id:offer.id,verdict:'waiting',marketNow:2000,forecast:{outcome:'match',at:181000}}],cfg),false);
 assert.equal(f.observeTrade('A',[offer],[{id:offer.id,verdict:'accepted',marketNow:3301000,ready:181001}],cfg),true);
 const snap=f.recheck();
 for(const cap of ['trade','tradeExecute','timing','withdraw']){assert.equal(f(cap,ns),null);assert.match(f.reason(cap),/回读不符/);assert.equal(snap.capabilities.find(c=>c.capability===cap).state,'paused');}
 assert.equal(f('eggRead',ns),build);
});
// 用假 REGION、道具和个体执行两个独立实现：审查模板的合成原生计算 vs 只读投影。
// 不载入或执行任何原版游戏源码；还检查手算边界，避免只比较同一函数。
function xpFixture(){
 const lib={},meta=vm.createContext({});vm.runInContext(contents('native-capabilities.js').replace('const api=','root.fixture={baseCurve,growthFn,xpFns,currentRegion,byChapter,regionCache,pace};const api='),meta);
 const p=Object.fromEntries(Object.entries(meta.fixture).map(([k,v])=>[k,v.replace(/@([A-Za-z]+)/g,(_,id)=>({ns:'t',save:'s'}[id]||id))]));
 const funcs='const '+p.baseCurve+p.growthFn+p.xpFns+'unused=0;'+p.currentRegion,root={REGIONS:[
  {key:'kanto',ace:[14,8],open:true},{key:'johto',ace:[5,4],base:20,open:true},{key:'kalos',ace:[4,2],base:50,open:false},{key:'unopened'}],CHAPTERS:[{reg:'kanto'},{reg:'johto'},{reg:'kalos'}]},
  s={adv:{unlocked:2}},cfg={PACE:{firstMin:10,lastMin:400,chapters:14},UNDERGROUND:{RANK_MAX:5,RANK_XP:1.5},
   XP_SCALE:3,XP_GROWTH_FROM:10,XP_GROWTH_EXTRA:1,REGION_XP:{johto:1.25,hoenn:1.25,sinnoh:1.35,unova:1.35,kalos:1.35}};
 const n=vm.createContext({s,t:{STORY:root,CONFIG:cfg},cfg});vm.runInContext('let record;'+p.regionCache+'Object.assign(t.STORY,{'+p.byChapter+'});Object.defineProperties(cfg,Object.getOwnPropertyDescriptors({'+p.pace+'}));'+funcs+'t.Game={get S(){return s},xpForNext:xp,rankOf:rank,currentRegion:region};',n);
 const config='XP_GROWTH_FROM:10,XP_SCALE:3,REGION_XP:{johto:1.25,hoenn:1.25,sinnoh:1.35,unova:1.35,kalos:1.35},XP_GROWTH_EXTRA:1,RANK_MAX:5,RANK_STAT:1.15,RANK_XP:1.5,PACE:{firstMin:10,lastMin:400,chapters:14},'+p.pace;
 const base=fixture(s),source=base.source.replace('const inventory=',funcs+'const inventory=').replace('getMon:pick,','getMon:pick,xpForNext:xp,rankOf:rank,currentRegion:region,')+';lib.CONFIG={'+config+'};'+p.regionCache+p.byChapter;
 return {s,ns:n.t,source};
}
test('经验独立合同：两个地区、多段成长、全阶级和上限、无效/更改参数；非执行真实数值回放',()=>{
 const {s,ns,source}=xpFixture(),proof=A.xpProof(source);assert.ok(proof);assert.ok(A.xpRuntime(ns,proof));
 const reader=A.xpReader(ns,s);
 for(const l of [1,9,10,11,19,20,21,49,50,51,99])for(const rank of [0,1,2,3,4,5]){
  const m=Object.freeze({rank,level:l,xp:0}),actual=reader(m);
  assert.equal(actual.threshold,ns.Game.xpForNext(l,m));assert.equal(actual.remaining,actual.threshold);
 }
 s.link={side:'from',from:'kanto'};const home=A.xpReader(ns,s);assert.deepEqual(home({level:1,xp:3}),{rank:0,xp:3,threshold:30,remaining:27});
 for(const m of [{level:0,xp:0},{level:100,xp:0},{level:1,xp:30},{level:1,xp:0,rank:6}])assert.equal(home(m),null);
 ns.STORY.REGIONS[1].base=4;const overlapping=A.xpReader(ns,s),early={level:12,xp:0};assert.equal(overlapping(early).threshold,ns.Game.xpForNext(12,early));
 assert.equal(A.xpReader(ns,{}),null);ns.CONFIG.XP_SCALE=4;assert.equal(A.xpReader(ns,s),null);
 for(const [a,b] of [['.8*Math.pow(','.9*Math.pow('],['key===s.link.from','key===s.link.to'],['.RANK_XP**','.RANK_STAT**']]){
  assert.ok(source.includes(a));const changed=source.replace(a,b);assert.equal(A.xpProof(changed),null);assert.ok(A.ownedProof(changed));
 }
 const adapt=A.xpProof(source.replace('XP_SCALE:3','XP_SCALE:4'));assert.ok(adapt);assert.ok(A.xpRuntime(ns,adapt));
 const changedReader=A.xpReader(ns,s);assert.equal(changedReader({level:1,xp:3}).threshold,40);
 assert.equal(A.xpRuntime(ns,proof),false);assert.equal(A.xpReader(ns,s),null);
 for(const bad of ['XP_SCALE:0','XP_SCALE:-1','XP_SCALE:3+1','XP_SCALE:NaN'])assert.equal(A.xpProof(source.replace('XP_SCALE:3',bad)),null);
 const other=source.replace('sim&&find(key)||t.FriendLend','t.FriendLend');assert.ok(A.xpProof(other));assert.equal(A.ownedProof(source.replace('mon.uid===key','mon.id===key')),null);
});
test('原生地区表尾部的未开放世代只是装饰：不抹去糖果经验；异常条目仍不可用',()=>{
 const {s,ns}=xpFixture(),rows=ns.STORY.REGIONS,placeholder={name:'Alola',gen:'VII',color:'#ee8130'};
 const expected=A.xpReader(ns,s)({level:11,rank:0,xp:5});
 rows.push(placeholder);assert.deepEqual(A.xpReader(ns,s)({level:11,rank:0,xp:5}),expected);
 for(const malformed of [{...placeholder,base:20},{...placeholder,open:true},{...placeholder,xp:2},{...placeholder,ace:[1,2]},
  Object.assign(Object.create({base:20}),placeholder),{},null]){
  rows.push(malformed);assert.equal(A.xpReader(ns,s),null);rows.pop();
 }
 s.link={from:'Alola',side:'from'};assert.equal(A.xpReader(ns,s),null);
});
test('玩家的糖果名单：只读经验进度接入实际库存入口；没有培养授权，等级和道具维持原样',()=>{
 const {ns,s}=xpFixture(),model=fixture(s),mon={uid:'synthetic',id:4,rank:0,level:1,xp:3,shiny:false};
 Object.assign(s,{mons:[mon],team:[mon.uid],items:{'rare-candy':4},link:{side:'from',from:'kanto'}});
 const n=vm.createContext({});for(const f of ['native-capabilities.js','candy-planner.js','candy-native.js'])vm.runInContext(contents(f),n);
 const p=n.PCG_CANDY_NATIVE.create({getNamespace:()=>ns,getBuild:()=>null,getUseBuild:()=>null,getOwnedRead:()=>true,getXpRead:()=>true,context:()=>({save:s}),scopeOf:()=> 'fixture',sourceReady:()=>true,idleReason:()=>null});
 const before=JSON.stringify(s),v=p.inventory({scope:'fixture'},{save:s});
 assert.equal(v.rows[0].threshold,30);assert.equal(v.rows[0].remaining,27);assert.equal(v.rows[0].rank,0);assert.equal(v.rows[0].eligible,false);
 assert.equal(p.arm({arm:1,deadline:Date.now()+350},{save:s}).called,false);assert.equal(JSON.stringify(s),before);
});
test('合成未登记构建经真实桥恢复独立经验：整包和消费均不匹配，替换经验方法仅撤销经验，库存仍可读',async()=>{
 const {s,ns,source}=xpFixture(),base=fixture(s),mon={uid:'owned',id:4,shiny:true,level:1,xp:3};
 Object.assign(s,{trainer:{id:7,since:15},wildN:0,team:['owned'],mons:[mon],items:{'rare-candy':1},pension:{mons:[],eggs:[]},link:{from:'kanto',to:'johto',side:'from'}});
 const bytes=Buffer.from(source),build=hash(bytes).slice(0,10),h=nurseryHarness({build,beforeCapture(n){
  Object.assign(n,{crypto:crypto.webcrypto,TextEncoder,TextDecoder,fetch:async url=>({ok:true,status:200,url,body:new Blob([bytes]).stream()})});
  for(const f of ['native-capabilities.js','nursery-target-prediction.js','candy-planner.js','candy-native.js'])vm.runInContext(contents(f),n);
 }});
 Object.assign(h.namespace,{STORY:ns.STORY,CONFIG:ns.CONFIG});Object.defineProperties(h.namespace.Game,Object.getOwnPropertyDescriptors(ns.Game));
 Object.assign(h.namespace.Game,{getMon:base.g.getMon,itemCount:base.g.itemCount});
 const scope=h.bridge.liveScope(),read=()=>h.bridge.candyInventory({scope,offset:0}),before=JSON.stringify(s);
 read();await delay(()=>{read();return h.bridge.compatStatus().capabilities.find(c=>c.capability==='xpRead')?.state==='verified';});
 assert.equal(read().rows[0].threshold,30);assert.equal(read().rows[0].remaining,27);
 const budget=target=>h.bridge.candyStatus({scope,uid:'owned',target});
 for(const target of [2,10,100]){
  const quote=budget(target);assert.equal(quote.cap,null);assert.equal(quote.safe,false);assert.equal(quote.readOnly,true);
  let want=-mon.xp;for(let l=1;l<target;l++)want+=ns.Game.xpForNext(l,mon);
  assert.equal(quote.requiredXp,want);assert.equal(quote.target,target);
 }
 assert.equal(budget(101),null);assert.equal(budget(1),null);assert.equal(h.bridge.candyArm({uid:'owned',scope}).ok,false);
 h.namespace.Game.xpForNext=()=>1;assert.equal(budget(2),null);assert.ok(!('threshold' in read().rows[0]));assert.equal(read().stock['rare-candy'],1);
 assert.deepEqual(h.calls,[]);assert.equal(JSON.stringify(s),before);
});

test('真实 MAIN 诊断：切号放弃旧缓存回包，页面预览不能启动新核验，重新操作才取得本账本的证据',async()=>{
 const x=setup({defer:true}),h=x.h;let scope=h.bridge.liveScope();
 const view=()=>h.bridge.compatStatus(),row=()=>view().capabilities.find(c=>c.capability==='ownedRoster');
 h.bridge.candyInventory({scope,offset:0});await delay(()=>x.reads()===1);
 assert.equal(row().state,'checking');const done=x.release;
 x.account.trainer.id=777;scope=h.bridge.liveScope();assert.equal(row().state,'idle');done();
 await new Promise(r=>setTimeout(r,30));assert.equal(row().state,'idle');assert.equal(row().verifiedAt,null);
 h.bridge.candyInventory({scope,offset:0});await delay(()=>x.reads()===2);x.release();await delay(()=>row().state==='verified');
 assert.equal(h.bridge.candyInventory({scope,offset:0}).rows[0].uid,'own');assert.deepEqual(h.calls,[]);
 const old=x.ns.Game.getMon;x.ns.Game.getMon=()=>null;assert.equal(row().state,'paused');x.account.trainer.id=1;
 scope=h.bridge.liveScope();x.ns.Game.getMon=old;h.bridge.candyInventory({scope,offset:0});assert.equal(row().state,'paused');
});

test('未登记的同作用域命名空间重命名仍可只读；配置、索引或实际查询引用分叉即局部拒绝',()=>{
 const {source}=xpFixture();
 const renamed=source.replaceAll(/\bt\./g,'newNamespace.');
 assert.ok(A.ownedProof(renamed));assert.ok(A.xpProof(renamed));
 for(const bad of [renamed.replace('newNamespace.POKEDEX','foreign.POKEDEX'),renamed.replace('dex[row.id]=row','dex[row.uid]=row'),renamed.replace('cfg=newNamespace.CONFIG','cfg=other.CONFIG')]){
  assert.equal(A.ownedProof(bad),null);assert.equal(A.xpProof(bad),null);
 }
 assert.equal(A.ownedProof(renamed.replace('newNamespace.CandyRun','other.CandyRun')),null);
 assert.equal(A.xpProof(renamed.replace('newNamespace.STORY.REGIONS[0]','other.STORY.REGIONS[0]')),null);
});

test('浏览器往返缓存：页面挂起不可操作；同构建同运行实例返回后按需恢复；真实模块替换保持拒绝',async()=>{
 const x=setup(),h=x.h,scope=h.bridge.liveScope(),read=()=>h.bridge.candyInventory({scope,offset:0});
 // 本例是整轮静态证明已完成；部分读证明提前可用不代表其余合同均完成。
 read();await delay(()=>h.bridge.compatStatus().phase==='complete'&&read()?.readOnly);assert.ok(h.bridge.read(true));
 h.pageEvent('pagehide',true);assert.equal(h.bridge.read(),null);assert.equal(h.bridge.compatStatus(),null);
 assert.equal(h.bridge.commit(0,()=>true,()=>true).clicked,false);assert.deepEqual(h.calls,[]);
 h.pageEvent('pageshow',true);assert.ok(read()?.readOnly);assert.equal(x.reads(),1,'同源静态证明可以复用');
 h.pageEvent('pagehide',true);assert.equal(h.bridge.read(),null);x.ns.Game.getMon=()=>null;
 h.pageEvent('pageshow',true);assert.equal(read(),null);assert.equal(h.bridge.compatStatus().capabilities.find(c=>c.capability==='ownedRoster').state,'paused');
 h.pageEvent('pagehide',false);h.pageEvent('pageshow',true);assert.equal(h.bridge.read(),null);assert.equal(h.bridge.compatStatus(),null);assert.deepEqual(h.calls,[]);
});

test('往返缓存中旧异步核验回包不能自动授权，返回后重新取得本轮证据',async()=>{
 const x=setup({defer:true}),h=x.h,scope=h.bridge.liveScope(),read=()=>h.bridge.candyInventory({scope,offset:0});
 read();await delay(()=>x.reads()===1);
 h.pageEvent('pagehide',true);x.release();await new Promise(r=>setTimeout(r,30));
 // 绕过隔离桥直接发送请求，MAIN 也不能在挂起时执行。
 h.document.dispatchEvent(new h.native.CustomEvent('pcg-native-navigation-request-v1',{detail:JSON.stringify({id:999,command:'snapshot'})}));
 assert.equal(h.replies.at(-1).result.available,false);
 h.pageEvent('pageshow',true);assert.equal(h.bridge.compatStatus().capabilities.find(c=>c.capability==='ownedRoster').state,'idle');
 assert.equal(read(),null);await delay(()=>x.reads()===2);assert.equal(read(),null);x.release();
 await delay(()=>read()?.readOnly);assert.equal(x.reads(),2);assert.deepEqual(h.calls,[]);
});

test('已实际完成的独立静态证明在未完成整轮且页面恢复后可复用，旧回包仍不能授新权限',async()=>{
 const x=setup({deferFull:true}),h=x.h,scope=h.bridge.liveScope(),read=()=>h.bridge.candyInventory({scope,offset:0});
 read();await delay(()=>read()?.readOnly&&x.fullPending());assert.equal(h.bridge.compatStatus().phase,'checking');
 h.pageEvent('pagehide',true);assert.equal(h.bridge.read(),null);h.pageEvent('pageshow',true);
 assert.ok(read()?.readOnly,'已核实静态来源被无关页面状态错误丢弃');
 x.releaseFull();await delay(()=>h.bridge.compatStatus().phase==='complete');
 assert.equal(h.bridge.candyArm({scope,uid:'own'}).ok,false);assert.deepEqual(h.calls,[]);
});
