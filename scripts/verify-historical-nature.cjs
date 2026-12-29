// 仅运行完整 SHA 校验、已审查的口味/塔商店片段。所有库存、BP、UI 和保存均为内存夹具。
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {hashes,sha,one,exact,def,data,context,evaluate}=require('./verify-historical-read.cjs');
const P=require('../nature-planner.js'),E=require('../native-prediction-contract.js');
const {nurseryHarness}=require('../tests/native-navigation-harness.cjs');
const plain=x=>JSON.parse(JSON.stringify(x));
function compile(raw){
 const cfg=data(raw,'TASTES',['MAX','CAP','LIN','LIKE0','DIS0','RAISED','FLAVORS']);
 const i=exact(raw,'=t.CONFIG.TASTES,'),start=raw.lastIndexOf('(()=>{',i),end=raw.indexOf('})()',exact(raw,'.TASTES={ORDER:'))+4;
 const taste=raw.slice(start,end),ns=one(taste,/([\w$]+)\.TASTES=\{ORDER:/)[1];assert.ok(taste.length<3500);
 const ga=one(raw,/feedTaste:([\w$]+),useMystery:([\w$]+)\}\}\(\)/),[feed,use]=ga.slice(1);
 const feedSrc=def(raw,raw.lastIndexOf('function '+feed+'(',ga.index)),useSrc=def(raw,raw.lastIndexOf('function '+use+'(',ga.index));
 const get=one(useSrc,/const [\w$]+=([\w$]+)\([\w$]+\);if/)[1];
 const [,open,count,bag]=one(useSrc,/\|\|!([\w$]+)\(\)\|\|([\w$]+)\("mystery-candy"\)<=0\|\|([\w$]+)\(/);
 const [,delta,tidy,save]=one(useSrc,/,([\w$]+)\("mystery-candy",-1\);const [\w$]+=([\w$]+)\([\w$]+\);return ([\w$]+)\(\),/);
 const rngProof=E.eggOutcome(raw);assert.ok(rngProof);const sname=one(rngProof.save,/return ([\w$]+)/)[1];
 const ri=one(raw,/,([\w$]+)=\[24348,41597,15337,49222\];function /),rend=exact(raw,rngProof.rng)+rngProof.rng.length;
 const rngSrc='const '+raw.slice(ri.index+1,rend)+';',rng=one(useSrc,/=>(([\w$]+))\("taste",/)[1];assert.ok(rngSrc.length<1400);
 // 已核实的原生库存记录与钱包；保留 itemIn/itemOut、bpOut/bpSeen，不用测试代码代算余额。
 const gexp=raw.slice(raw.lastIndexOf('get S(){return ',ga.index),ga.index);
 const role=k=>one(gexp,new RegExp('(?:^|,)'+k+':([\\w$]+),'))[1],walletName=role('withWallet'),held=role('keyHeld');
 assert.equal(role('itemCount'),count);assert.equal(role('addItem'),delta);
 const di=raw.lastIndexOf('function '+delta+'(',ga.index),wi=raw.lastIndexOf('function '+walletName+'(',ga.index),ci=raw.lastIndexOf('const '+count+'=',di);
 const deltaFn=def(raw,di),statFn=def(raw,di+deltaFn.length),invCode=raw.slice(ci,di)+deltaFn+';'+statFn+';'+def(raw,wi)+';';
 assert.ok(ci>0&&invCode.length<1300&&invCode.includes('itemOut')&&invCode.includes('itemIn')&&invCode.includes('finally'));
 const bo=one(raw,/,bpOut:([\w$]+),catchUp:/),bpi=raw.lastIndexOf('function '+bo[1]+'(',bo.index),bpSrc=def(raw,bpi),bpGet=one(bpSrc,/const [\w$]+=([\w$]+)\(\);return/)[1];
 assert.ok(bpSrc.length<250&&bpSrc.includes('.bpOut=')&&bpSrc.includes('.bpSeen='));
 const shopSrc=def(raw,exact(raw,'TOWER:{')+raw.slice(exact(raw,'TOWER:{')).indexOf('SHOP:[')+5);
 assert.ok(shopSrc.startsWith('[{id:"golden-razz-berry"')&&shopSrc.length<1400);
 const click=one(raw,/querySelectorAll\("\[data-tw-buy\]"\)\)([\w$]+)\.onclick=\(\)=>([\w$]+)\(\1\)/)[2];
 const cn=exact(raw,'dataset.twBuy)'),shopFn=def(raw,raw.lastIndexOf('function '+click+'(',cn));
 const pg=(re)=>one(shopFn,re)[1];assert.ok(shopFn.length<1200);
 const shopRole={
  [pg(/=([\w$]+)\.TOWER\.SHOP/) ]:'{TOWER:{SHOP:items}}',
  [pg(/\.once\?([\w$]+)\(/)]:'()=>quantity',
  [pg(/\|\|!([\w$]+)\([\w$]+\)\|\|/)]:'()=>unlocked',
  [pg(/\([\w$]+\)\|\|([\w$]+)\([\w$]+\)\|\|/) ]:'()=>blocked',
  [pg(/&&([\w$]+)\(\)\.top\(\)/)]:'()=>tower',
  [pg(/&&([\w$]+)\.keyHeld/)]:'wallet',
  [pg(/\|\|([\w$]+)\(\)<[\w$]+\.price/)]:'()=>state.tower.bp',
  [pg(/=([\w$]+)\(t\.UI\.itemName/) ]:'x=>x',
  [pg(/==="to"\?([\w$]+)\(/)]:'x=>x'
 };
 return function bind(state){
  const c=context();c.state=state;c.saves=0;c.buys=0;c.refused=0;c.quantity=1;c.unlocked=true;c.blocked=false;c.saved=JSON.stringify(state);c.loss=false;c.denyUse=false;
  evaluate(c,'const ns={CONFIG:{TASTES:'+JSON.stringify(cfg)+'},Sfx:{buy:()=>buys++,error:()=>refused++},UI:{tween(){},toast(){},itemName:x=>x,itemSrc:x=>x},App:{refresh(){}}};const t=ns;'+(ns==='t'?'':'const '+ns+'=t;')+taste+';');
  const native=evaluate(c,'(()=>{const '+sname+'=state;'+rngSrc+'function '+get+'(uid){return state.mons.find(m=>m.uid===uid);}const '+open+'=()=>!denyUse,'+bag+'=()=>null,'+tidy+'=()=>null,'+save+'=()=>{saves++;saved=JSON.stringify(state)};'+invCode+feedSrc+';'+useSrc+';return {itemCount:'+count+',addItem:'+delta+',keyHeld:'+held+',withWallet:'+walletName+',getMon:'+get+',feedTaste:'+feed+',useMystery:'+use+',fixedRoll:'+rng+'};})()');
  c.bag=native;
  evaluate(c,'const items='+shopSrc+';const bpOut=(()=>{const '+bpGet+'=()=>state.tower;'+bpSrc+';return '+bo[1]+';})();const tower={top:()=>100,bpOut},wallet={S:state,keyHeld:bag.keyHeld,withWallet:bag.withWallet,addItem:(id,n)=>{if(!loss)bag.addItem(id,n);},save:()=>{saves++;saved=JSON.stringify(state)}};');
  const purchase=evaluate(c,'(()=>{'+Object.entries(shopRole).map(([n,v])=>'const '+n+'='+v+';').join('')+shopFn+';return '+click+';})()');
  return {c,native,purchase,tastes:evaluate(c,'ns.TASTES'),cfg,items:plain(evaluate(c,'items'))};
 };
}
async function runFixtures(raw,build){
 const make=compile(raw),shopRoles=P.ITEMS,scenarios=[];
 function bridge(testBuild,real=false){
  const h=nurseryHarness({build:testBuild,beforeCapture:real?n=>{
   n.setTimeout=(fn,delay)=>setTimeout(fn,delay).unref();n.clearTimeout=clearTimeout;n.crypto=require('node:crypto').webcrypto;n.TextEncoder=TextEncoder;n.TextDecoder=TextDecoder;n.atob=atob;
   n.fetch=async url=>{assert.equal(url,'https://pokecatch-online.app/bundle/app.'+testBuild+'.js');return {ok:true,status:200,url,headers:{get:()=>null},body:new Blob([raw]).stream()};};
   for(const file of ['native-capabilities.js','native-execution-compat-data.js','native-execution-compat.js','native-prediction-contract.js','native-padding-contract.js','native-trade-contract.js','nursery-target-prediction.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),n);
  }:undefined}),ns=h.namespace,g=ns.Game,s=h.get();s.tower={bp:200};s.itemSince=1;s.items=Object.fromEntries(shopRoles.map(k=>[k,36]));s.mons[0].td=0;s.mons[0].taste=null;
  const o=make(s);for(const f of ['native-prediction-contract.js','nature-planner.js','nature-forecast.js','native-execution-compat.js','nature-native.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+f),'utf8'),h.native);
  h.native.localStorage.getItem=k=>k==='synthetic-save'?o.c.saved:null;
  Object.assign(g,o.native,{DEX:{4:{}},tastesOpen:()=>true,bagOk:()=>null,regionDone:()=>true});
  Object.assign(ns,{TASTES:o.tastes,Tower:{unlocked:()=>true},UI:{fmt:String}});ns.FORMS.baseOf=id=>id;ns.CONFIG.TASTES=o.cfg;ns.CONFIG.TOWER={SHOP:o.items};ns.STORY.regionUnlocked=()=>true;ns.App.show=page=>ns.App.current=page;
  const status=()=>h.bridge.natureStatus({uid:'y',horizon:10});
  const init=status();assert.equal(init.forecast.length,10);const target=P.natureOf(init.forecast[0].taste);
  const cfg={enabled:true,scope:init.scope,uid:'y',target:{up:target.up,dn:target.dn,td:1},allowRainbow:true,allowFlavor:true,maxRainbow:1,maxFlavor:128,reserveRainbow:0,reserveFlavor:0,spentRainbow:0,spentFlavor:0};
  let tab=false;const oldAll=h.document.querySelectorAll,el=(dataset,on,action,text='')=>({dataset,isConnected:true,disabled:false,hidden:false,textContent:text,classList:{contains:k=>on&&k==='on'},onclick:action,click:action,closest:()=>({querySelector:()=>({})})});
  h.document.querySelectorAll=sel=>{if(!sel.startsWith('#screen-tower.active'))return oldAll(sel);if(ns.App.current!=='tower')return [];
   if(sel.includes('data-tw-tab'))return [el({twTab:'shop'},tab,()=>{tab=true;})];if(!tab)return [];
   if(sel.includes('data-tw-q'))return [el({twQ:P.ITEM.atk,n:'1'},true,()=>{})];
   const b=el({twBuy:P.ITEM.atk},false,()=>{o.purchase(b);h.advance(1);},'20');return [b];};
  return {h,s,o,status,cfg,plan:c=>P.plan(c,status(),{now:h.native.Date.now()})};
 }
 // 五版均执行真实只读计算；独立测试兼容未获写证明时，入口不能使用材料。
 const real=build.startsWith('ce02d6d06a'),locked=real?bridge(build.slice(0,10),true):bridge('0123456789');
 if(real){
  const deadline=Date.now()+180000;
  while(locked.h.bridge.compatStatus()?.phase!=='complete'&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,40));
  const checked=locked.h.bridge.compatStatus();assert.equal(checked.phase,'complete');assert.equal(checked.build,build.slice(0,10));
  const state=checked.capabilities.find(x=>x.capability==='nature');assert.equal(state.state,'paused');
 }
 const s0=JSON.stringify(locked.s);assert.equal(locked.status().safe,false);assert.equal(locked.h.bridge.natureArm(locked.cfg).ok,false);
 assert.equal(locked.s.mons[0].td,0);assert.equal(JSON.stringify(locked.s),s0);
 const expected=P.forecast({uid:'y',td:0,taste:null},(td,slot)=>locked.o.native.fixedRoll('taste','y:'+td,slot),10);
 assert.deepEqual(plain(locked.status().forecast),plain(expected));
 // 同一个原包的同文原生函数、不同合成账户种子；不得沿用已缓存的读取证明。
 const other=make({...locked.s,trainer:{since:2,id:'other'}}),g=locked.h.namespace.Game,original=g.fixedRoll;
 g.fixedRoll=other.native.fixedRoll;const stale=locked.status();assert.ok(!stale?.forecast?.length);g.fixedRoll=original;
 assert.deepEqual(plain(locked.status().forecast),plain(expected));scenarios.push('同文异账号闭包拒绝且正确种子恢复');
 // 下面仅替代写能力授予，以独立测试业务动作；不证明历史版本能获得真实运行时写授权。
 const b=bridge('c66a5bfb29'),p=b.plan(b.cfg),grant=b.h.bridge.natureArm(b.cfg);assert.equal(p.kind,'rainbow');assert.equal(grant.ok,true);
 const out=b.h.bridge.natureAct(p.intent,grant.grant);assert.equal(out.ok,true,out.reason);assert.deepEqual(plain(out.after.mon.taste),plain(expected[0].taste));assert.equal(b.s.items[P.RAINBOW],35);assert.equal(b.s.mons[0].td,1);assert.equal(b.o.c.saves,1);
 assert.equal(b.h.bridge.natureAct(p.intent,grant.grant).called,false);scenarios.push('原生重抽与生产预测一致；重放无副作用');
 for(const mode of ['normal','loss','deniedAfterBuy']){const lost=mode==='loss';
  const a=bridge('c66a5bfb29'),{h,o,s}=a;s.mons[0].taste={h:'def',up:{atk:24},sw:{},n:0};s.mons[0].td=7;s.items[P.ITEM.atk]=0;
  for(const id of shopRoles){const item=o.items.find(x=>x.id===id);assert.equal(item.price,P.prices[id]);assert.equal(item.region,'unova');}
  s.tower.eggs=[{}];const c={...a.cfg,target:{up:'atk',dn:'def',td:7},allowRainbow:false,maxRainbow:0,maxFlavor:1,purchaseCaps:{[P.ITEM.atk]:1}};assert.notEqual(a.plan(c).kind,'purchase');assert.equal(o.c.saves,0);
  s.tower.eggs=[];o.c.loss=lost;const q=a.plan(c),g=h.bridge.natureArm(c);assert.equal(q.kind,'purchase');assert.equal(g.ok,true);
  const res=h.bridge.natureAct(q.intent,g.grant);assert.equal(res.called,true,res.reason);assert.equal(res.ok,!lost,res.reason);assert.equal(o.c.buys,1);assert.equal(s.tower.bp,180);assert.equal(s.tower.bpOut,20);assert.equal(s.tower.bpSeen,180);assert.equal(s.stats.itemIn?.[P.ITEM.atk]??0,lost?0:1);assert.equal(s.items[P.ITEM.atk],lost?0:1);assert.equal(h.bridge.natureAct(q.intent,g.grant).called,false);
  if(!lost){const f={...c,purchaseCaps:undefined},intent=a.plan(f),fg=h.bridge.natureArm(f);assert.equal(intent.kind,'flavor');o.c.denyUse=mode==='deniedAfterBuy';const fed=h.bridge.natureAct(intent.intent,fg.grant);
   if(o.c.denyUse){assert.equal(fed.ok,false);assert.equal(fed.called,true);assert.equal(s.items[P.ITEM.atk],1);assert.equal(s.tower.bp,180);assert.equal(s.tower.bpOut,20);assert.equal(s.stats.itemOut?.[P.ITEM.atk]??0,0);assert.equal(h.bridge.natureAct(intent.intent,fg.grant).called,false);assert.equal(o.c.saves,1);continue;}
   assert.equal(fed.ok,true,fed.reason);assert.equal(s.stats.itemOut[P.ITEM.atk],1);assert.equal(s.mons[0].taste.up.atk,25);assert.equal(s.items[P.ITEM.atk],0);assert.equal(s.tower.bp,180);assert.equal(o.c.saves,2);}
 }
 scenarios.push('待领塔蛋不购买；六类价格','按钮原生扣费→到货→原生喂食并核账','扣费未入包不重发','购买成功后原生拒绝使用，保留到货不重复扣款');
 return {build,forecastRows:10,scenarios,unknownWrites:0,gate:real?'实际未知构建、真实兼容门及缓存原包':'历史原包隔离，模拟未知构建',scope:'锁 SHA 历史原生局部函数+真实业务桥；内存钱包/页面与合成写授权，不计完整历史路径'};
}
(async()=>{const inputs=process.argv.slice(2);assert.equal(inputs.length,5,'按 443/a01/a8d/a1d/ce02 传入五个原包路径');
for(const [i,f] of inputs.entries()){const bytes=fs.readFileSync(path.resolve(f));assert.equal(sha(bytes),hashes[i]);console.log(JSON.stringify(await runFixtures(new TextDecoder('utf8',{fatal:true}).decode(bytes),hashes[i])));}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
