'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const P=require('../nature-planner.js'),C=require('../native-prediction-contract.js');
const config={MAX:25,CAP:.2,LIN:.4,LIKE0:.1,DIS0:.2,RAISED:2,FLAVORS:{atk:'spicy',def:'sour',spa:'dry',spd:'bitter',spe:'sweet'}};
function tasteFixture(change=value=>value,state={trainer:{since:7,id:41}}){
 // Deliberately synthetic functions; only draw/feed run, never the consuming handler.
 // 与生产模块独立的原生种子夹具（同文件的已审查合成样本）。不共享预期结果。
 const algo=outcomeFixture(),hash=algo.slice(algo.indexOf('salts=['),algo.indexOf('const seed='));
 const realm={P,config,state},code='const order=P.ORDER,base=()=>P.forecast({uid:"test",td:0,taste:null},()=>0,1)[0].taste.up.def;'+
 'function draw(old,r=Math.random){const valid=order.filter(k=>k!==old?.h),down=valid[Math.floor(r()*valid.length)],other=order.filter(k=>k!==down),up=other[Math.floor(r()*other.length)];return{h:down,up:{[up]:Math.round(base()*1e6)/1e6},sw:{},n:0}}'+
 'const '+hash+'const seed=()=>state.trainer.since+":"+state.trainer.id,rng=(domain,index,sub=0)=>hash(`${seed()}|${domain}|${index}|${sub}`);'+
 'function get(uid){throw Error("must not consume");}function use(uid){const mon=get(uid);if(!mon||!open()||count("mystery-candy")<=0||bag(mon))return null;const old=mon.taste||null,td=Math.max(0,Math.floor(+mon.td||0));let sub=0;mon.taste=ns.TASTES.draw(old,()=>rng("taste",`${mon.uid}:${td}`,sub++)),mon.td=td+1,spend("mystery-candy",-1);const trim=tidy(mon);return save(),{taste:mon.taste,before:old,trim:trim}}'+
 'const ns={CONFIG:{TASTES:config},Game:{S:state,getMon:get,fixedRoll:rng,useMystery:use},TASTES:{ORDER:order,ITEM:P.ITEM,BASE:base,draw,feed:(t,k)=>({t:P.feed(t,k)}),valid:()=>true,mult:(t,k)=>P.multipliers(t)[k],natureOf:P.natureOf}};ns';
 return vm.runInNewContext(change(code),realm);
}
test('未知构建性格仅验证原生抽取合同；改名仍有效，抽取域/次数、算法/配置改变拒绝',()=>{
 const a=tasteFixture();assert.equal(C.taste(a),true);
 // 缓存已命中后，Game.S 切换但随机源捕获了旧存档；旧写法只查函数文本。
 const old=a.Game.S;a.Game.S={trainer:{since:3,id:'new'}};assert.equal(C.taste(a),false);
 a.Game.S=old;assert.equal(C.taste(a),true);
 assert.equal(C.taste(tasteFixture(s=>s.replace('hash(`${seed()}|','hash(`wrong|'))),false);
 assert.equal(C.taste(tasteFixture(s=>s.replace('seed=()=>state.trainer.since+":"+state.trainer.id','seed=()=>"old:account"'))),false);
 assert.equal(C.taste(tasteFixture(s=>s.replaceAll('mon','individual').replaceAll('rng','dice'))),true);
 assert.equal(C.taste(tasteFixture(s=>s.replace('spend("mystery-candy",-1)','anotherSpend("mystery-candy",-1)'))),true,'与预测无关的消费处理变化不阻断只读');
 for(const [from,to] of [['"taste",`${mon.uid}','"egg",`${mon.uid}'],['sub++','++sub'],['r()*other.length','r()*valid.length'],['},sw:{},n:0','},sw:{},n:1']]){
   assert.equal(C.taste(tasteFixture(s=>s.replace(from,to))),false,from);
 }
 // 同一对象内部配置变化不得靠缓存继续放行。
 a.CONFIG.TASTES.MAX=26;assert.equal(C.taste(a),false);a.CONFIG.TASTES.MAX=25;
 a.Game.useMystery=()=>{throw Error('must not call');};assert.equal(C.taste(a),false);
});
function eggFixture(){
 // Source-shaped synthetic module for static matching; never eval or use it as a game.
 return 'function next(){const p=pen();Number.isFinite(p.laid)||(p.laid=(+s.stats?.hatched||0)+(Array.isArray(p.eggs)?p.eggs.length:0));const k=p.laid++;return{k:k,uid:uid(),roll:n=>rng("egg",k,n+1)}}'+
 'function lay(ls,at=time()){const ticket=next(),mon=ls[Math.floor(ticket.roll(0)*ls.length)].mon;let id=cfg.LAYS?.[mon.id]??ns.FORMS?.eggOf?.(mon.id)??head(mon.id);const spiky=cfg.SPIKY_PICHU;spiky&&id===spiky.egg&&spiky.parents.includes(mon.id)&&ticket.roll(1)<spiky.rate&&(id=spiky.form);const p=pen(),boost=p.bx?{bx:1}:{};return+p.bx>1?p.bx=+p.bx-1:delete p.bx,{uid:ticket.uid,k:ticket.k,id:id,reg:reg(mon),...mon.shiny?{sp:2}:{},...boost,pa:parent(mon),laidAt:at,hatchAt:at+cfg.HATCH_MIN*6e4}}'+
 'function outcome(egg){return"shiny"in egg?!!egg.shiny:cfg.SHINY_LOCK?.includes(+egg.id)?!1:(Number.isInteger(egg.k)?rng("egg",egg.k):hash(String(egg.uid??egg.laidAt)))<rate(egg)}'+
 'function tick(at){for(p.egg=(p.egg||0)+delta;p.egg>=goal&&p.eggs.length<slots("eggs");){p.egg-=goal;const egg=lay(layers(),at-Math.min(p.egg,delta));p.eggs.push(egg),events.push({type:"egg",egg:egg})}return p.egg=Math.min(p.egg,goal),events}'+
 'function hatch(egg){egg.id=ns.FORMS?.hatchForm(egg.id)??egg.id,egg.id=ns.FORMS?.femaleHere?.(egg.id,"h"+egg.uid)??egg.id;const shiny=Number.isInteger(egg.so)&&!cfg.SHINY_LOCK?.includes(+egg.id)?egg.so===1:outcome(egg);return shiny}'+
 'ns.Game={get S(){return s},fixedRoll:rng,eggRate:rate,pensionLayers:layers,pensionTick:tick,hatchEgg:hatch,famHead:head,regOf:reg,useMystery:use}}(),ns.Mega=function(){};function nextModule(){}';
}
test('蛋闪源码合同关联实际导出，随机槽、锁闪、物种、队列规则变化逐项拒绝',()=>{
 const s=eggFixture();assert.ok(C.egg(s));
 const renamed=s.replaceAll('ticket','serial').replaceAll('outcome','isShiny').replaceAll('rng','dice').replaceAll('layers','parents');assert.ok(C.egg(renamed));
 for(const [from,to] of [['ticket.roll(0)','ticket.roll(1)'],['ticket.roll(1)','ticket.roll(2)'],['k,n+1','k,n+2'],['sp:2','sp:1'],['p.bx-1','p.bx-2'],['fixedRoll:rng','fixedRoll:other'],['<rate(egg)','<=rate(egg)'],['!cfg.SHINY_LOCK','cfg.SHINY_LOCK'],['lay(layers()','lay(other()']]){
   assert.equal(C.egg(s.replace(from,to)),null,from);
 }
});
test('未知构建仅有产蛋结构与同名空函数，不冒充运行证明或继承自动操作许可',async()=>{
 const source=eggFixture(),data=Buffer.from(source),build=crypto.createHash('sha256').update(data).digest('hex').slice(0,10),origin='https://pokecatch-online.app',url=origin+'/bundle/app.'+build+'.js';
 const realm={URL,TextEncoder,TextDecoder,crypto:crypto.webcrypto,location:{origin},navigator:{},fetch:async()=>({ok:true,status:200,url,headers:{get:()=>null},body:new Blob([data]).stream()})};
 for(const file of ['native-prediction-contract.js','nursery-target-prediction.js'])vm.runInNewContext(fs.readFileSync(require.resolve('../'+file),'utf8'),realm);
 const ns={Game:{fixedRoll:function rng(){},eggRate:function rate(){},pensionLayers:function layers(){},pensionTick:function tick(){},hatchEgg:function hatch(){},famHead:function head(){},regOf:function reg(){},canLay:()=>true,isDup:()=>false},CONFIG:{PENSION:{}},FORMS:{},SPECIALS:{},Cloud:{}};
 const bind=realm.PCG_GAME_COMPAT.bind(url,ns);assert.equal(bind('eggRead',ns),null);
 for(let i=0;i<100&&bind.snapshot().phase!=='complete';i++)await new Promise(r=>setTimeout(r,5));
 assert.equal(bind('eggRead',ns),null);assert.equal(bind('egg',ns),null);
 ns.Game.fixedRoll=function other(){};assert.equal(bind('eggRead',ns),null);
});
// Optional native differential: only the pure TASTES module and function declarations
// are extracted in an isolated synthetic realm. The consuming function is never invoked.
if(process.env.PCG_NURSERY_NATIVE_BUNDLE)test('真实审核游戏构建蛋闪与性格结构合同及纯函数探针',()=>{
 const s=fs.readFileSync(process.env.PCG_NURSERY_NATIVE_BUNDLE,'utf8'),sum=crypto.createHash('sha256').update(s).digest('hex');
 assert.ok(['9cd34683c1bceb74f19f53de068e52e0629d502dc4a2f80499b1b9dacac8727b','cd5ebdd3b78b6384e06f3e8f38a896509d54ea5cdfa9539d42524a17f7c6ebba','60316f0bbbfb54a4055c3838bc220d561f2c3987e4f12ed3c17f07c5f5166fc9'].includes(sum));
 assert.ok(C.egg(s));assert.equal(C.egg(s.replace('.roll(0)*','.roll(1)*')),null);
 const sys={CONFIG:{TASTES:config}},realm={t:sys,Rs:sys};
 const i=s.indexOf('=t.CONFIG.TASTES'),a=s.lastIndexOf('(()=>{const a',i),end=s.indexOf('.SaveWire=function(){',i),j=s.lastIndexOf('})()',end);vm.runInNewContext(s.slice(a,j+4),realm,{timeout:500});
 const start=s.indexOf('.Game={get S(){return'),q=k=>s.slice(start,start+4500).match(new RegExp('(?:^|,)'+k+':([\\w$]+)'))[1],rng=q('fixedRoll'),use=q('useMystery'),get=q('getMon'),ri=s.lastIndexOf(rng+'=(',start),re=s.indexOf(';function ',ri),ui=s.lastIndexOf('function '+use+'(',start),ue=s.indexOf('const ',s.indexOf('trim:',ui)+5);
 const root=s.slice(start,start+100).match(/get S\(\)\{return ([\w$]+)\}/)[1],salt=s.lastIndexOf('=[24348,41597,15337,49222];',ri),rs=s.lastIndexOf(',',salt-1);
 const state={trainer:{id:'fixture',since:7}};realm[root]=state;realm.fixtureSave=state;
 sys.Game=vm.runInNewContext('const '+s.slice(rs+1,re)+';'+s.slice(ui,ue)+';({S:fixtureSave,fixedRoll:'+rng+',useMystery:'+use+',getMon:function '+get+'(){}})',realm,{timeout:500});
 assert.equal(C.taste(sys),true);
});

test('未知构建性质预测通过实际双世界桥显示，保留个体库存且不授权自动培养',()=>{
 const {nurseryHarness}=require('./native-navigation-harness.cjs'),h=nurseryHarness({build:'13579abcde',beforeCapture:n=>{n.PCG_GAME_COMPAT={bind:()=>Object.assign(()=>null,{allowLive:cap=>cap==='nature'})};}}),ns=h.namespace,g=ns.Game,s=h.get(),fake=tasteFixture(undefined,s);
 for(const file of ['native-prediction-contract.js','nature-planner.js','nature-forecast.js','nature-native.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),h.native);
 ns.CONFIG.TASTES={...config};ns.TASTES=fake.TASTES;ns.FORMS.baseOf=id=>id;g.DEX={4:{}};g.tastesOpen=()=>true;g.bagOk=()=>null;g.itemCount=k=>s.items[k]??0;
 g.getMon=function get(u){return s.mons.find(m=>m.uid===u);};g.fixedRoll=fake.Game.fixedRoll;g.useMystery=fake.Game.useMystery;g.feedTaste=()=>{throw Error('must not feed');};
 const m=g.getMon('y');m.td=0;m.taste=null;s.items=Object.fromEntries(P.ITEMS.map(k=>[k,10]));
 const before=JSON.stringify(s),status=h.bridge.natureStatus({uid:'y',horizon:10}),forecast=h.bridge.natureForecast({uid:'y',horizon:10,readOnly:true});
 assert.equal(status.readOnly,true);assert.equal(status.safe,false);assert.equal(status.forecast.length,10);assert.equal(status.mon.uid,'y');assert.equal(status.mon.eligible,false);
 assert.equal(forecast.complete,true);assert.equal(forecast.forecast.length,10);assert.equal(forecast.readOnly,true);assert.equal(forecast.plan,null);
 const cfg={enabled:true,scope:status.scope,uid:'y',target:{up:'atk',dn:'def',td:1,boost:0.2},allowRainbow:true,allowFlavor:true,maxRainbow:1,maxFlavor:25,reserveRainbow:0,reserveFlavor:0,spentRainbow:0,spentFlavor:0};
 assert.equal(h.bridge.natureArm(cfg).ok,false);assert.deepEqual(h.calls,[]);assert.equal(JSON.stringify(s),before);
});

function outcomeFixture(){
 // 人工构造的独立确定性夹具，非原包执行；真实原包仅供静态检查。
 const source='const ns={POKEDEX:[]};ns.FORMS=function(){const list=[],index={},ids=[],isForm=value=>false,baseOf=value=>value;function hatchForm(egg){const weather=ns.WEATHER?.current(ns.WEATHER.parkNode?.());return list.find(form=>form.base===egg&&form.weather?.includes(weather))?.id??egg}const femaleMap=Object.fromEntries(list.filter(entry=>entry.female).map(entry=>[entry.base,entry.id]));function femaleHere(egg,key=null,parent=null){const variant=femaleMap[egg];return!variant||key==null||parent!=null&&(femaleMap[parent]||index[parent]?.female)?egg:(ns.Game?.fixedRoll?.("female",key,0)??1)<.5?variant:egg}return{LIST:list,ids:ids,isForm:isForm,baseOf:baseOf,eggOf:entry=>index[entry]?.egg??null,hatchForm:hatchForm,femaleHere:femaleHere,label:value=>""}}(),ns.CONFIG={PENSION:{SHINY_RATE:1/512,SHINY_PARENT_RATE:1/16,SHINY_PARENT_RATE_OLD:.1,SHINY_BERRY:"belue-berry",SHINY_BERRY_MULT:2,SHINY_LOCK:[490]},BERRY_BADGES:[],SOLO:true};'+
 'ns.Game=function(){const config=ns.CONFIG,dex={};for(const row of ns.POKEDEX)dex[row.id]=row;for(const noop of []){};'+
 'const save={trainer:{since:123,id:"test"},pension:{eggs:[]},items:{}};const ditto=132,cfg=config.PENSION,unused=0;'+
 'const base=reg=>cfg.SHINY_RATE,salts=[24348,41597,15337,49222];function hash(text){let a=1779033703^(salts[0]<<16|salts[1]),b=3144134277^(salts[2]<<16|salts[3]);for(let i=0;i<text.length;i++){const v=text.charCodeAt(i);a=Math.imul(a^v,2654435761),b=Math.imul(b^v,1597334677)}return a=Math.imul(a^a>>>16,2246822507)^Math.imul(b^b>>>13,3266489909),b=Math.imul(b^b>>>16,2246822507)^Math.imul(a^a>>>13,3266489909),(4294967296*(2097151&b)+(a>>>0))/9007199254740992}const seed=()=>`${save.trainer?.since??""}:${save.trainer?.id??""}`,rng=(domain,index,sub=0)=>hash(`${seed()}|${domain}|${index}|${sub}`);'+
 'function result(egg){return"shiny"in egg?!!egg.shiny:cfg.SHINY_LOCK?.includes(+egg.id)?!1:(Number.isInteger(egg.k)?rng("egg",egg.k):hash(String(egg.uid??egg.laidAt)))<rate(egg)}'+
 'const rate=egg=>{const r=base(egg.reg),p=egg.sp&&(+egg.sp==2?cfg.SHINY_PARENT_RATE:cfg.SHINY_PARENT_RATE_OLD);return(p?Math.max(p,r):r)*(egg.bx?cfg.SHINY_BERRY_MULT:1)},x=0;'+
 'function hatch(egg){egg.id=ns.FORMS?.hatchForm(egg.id)??egg.id,egg.id=ns.FORMS?.femaleHere?.(egg.id,"h"+egg.uid)??egg.id;const shiny=Number.isInteger(egg.so)&&!cfg.SHINY_LOCK?.includes(+egg.id)?egg.so===1:result(egg);return shiny}const trade=config.ONLINE_TRADE;function noop(){}'+
 'ns.Game={get S(){return save},fixedRoll:rng,eggRate:rate,hatchEgg:hatch,useMystery:noop};return ns.Game}(),ns.SPECIALS={};ns';
 // 实际导出形状在真实原包中位于 IIFE 最后；夹具提取 same export 的 source-only 尾部。
 return source.replace('ns.Game={get S(){return save},fixedRoll:rng,eggRate:rate,hatchEgg:hatch,useMystery:noop};return ns.Game}(),','return {get S(){return save},fixedRoll:rng,eggRate:rate,hatchEgg:hatch,useMystery:noop}}(),').replace('ns.Game=function(){','ns._unused=function(){').replace('ns._unused=function(){','ns.Game=function(){');
}
test('独立已入槽蛋：固定概率公式与原生账户域，替换 RNG/倍率/结果/绑定均拒绝',()=>{
 // source-only contract fixture has matching export anchor, runtime object produced independently.
 const source=outcomeFixture(),suffix=source.replace('return {get S(){return save}', 'ns.Game={get S(){return save}');
 const proof=C.eggOutcome(suffix);assert.ok(proof);
 for(const [a,b] of [['24348,41597','24349,41597'],['save.trainer?.since','save.trainer?.name'],['SHINY_PARENT_RATE:1/16','SHINY_PARENT_RATE:1/32'],['<rate(egg)','<=rate(egg)'],['egg.so===1','egg.so===0'],['cfg=config.PENSION','cfg=config.OTHER']]){
  assert.notEqual(suffix.replace(a,b),suffix);assert.equal(C.eggOutcome(suffix.replace(a,b)),null,a);
 }
 const ns=vm.runInNewContext(source);assert.equal(C.eggOutcomeRuntime(ns,proof),true);
 const save=ns.Game.S,before=JSON.stringify(save);
 for(let k=0;k<500;k++)for(const sp of [undefined,1,2])for(const bx of [undefined,1]){
  const e={id:1,k,sp,bx};assert.equal(C.eggOutcomeRead(save,ns.CONFIG,e),ns.Game.fixedRoll('egg',k,0)<ns.Game.eggRate(e));
 }
 assert.equal(JSON.stringify(save),before);
 ns.CONFIG.PENSION.SHINY_PARENT_RATE=.5;assert.equal(C.eggOutcomeRuntime(ns,proof),false);ns.CONFIG.PENSION.SHINY_PARENT_RATE=1/16;
 const good=ns.Game.fixedRoll,wrong=vm.runInNewContext('const seed=()=>"wrong",hash=()=>0,rng=(domain,index,sub=0)=>hash(`${seed()}|${domain}|${index}|${sub}`);rng');
 assert.equal(String(good),String(wrong));ns.Game.fixedRoll=wrong;assert.equal(C.eggOutcomeRuntime(ns,proof),false);ns.Game.fixedRoll=good;
 const originalRate=ns.Game.eggRate;
 ns.Game.eggRate=vm.runInNewContext('const base=reg=>.5,cfg={SHINY_PARENT_RATE:1/16,SHINY_PARENT_RATE_OLD:.1,SHINY_BERRY_MULT:2};'+String(originalRate));
 assert.equal(String(ns.Game.eggRate),String(originalRate));assert.equal(C.eggOutcomeRuntime(ns,proof),false);ns.Game.eggRate=originalRate;
 assert.equal(JSON.stringify(save),before);assert.equal(C.eggOutcomeRuntime(ns,proof),true);
 ns.Game.fixedRoll=function rng(){return 0;};assert.equal(C.eggOutcomeRuntime(ns,proof),false);
});

test('实际双世界培育屋：产蛋路径不明也可只读已有蛋，条件、换模块后禁用，零游戏操作',async()=>{
 const raw=outcomeFixture(),source=raw.replace('return {get S(){return save}','ns.Game={get S(){return save}'),data=Buffer.from(source),
  build=crypto.createHash('sha256').update(data).digest('hex').slice(0,10),origin='https://pokecatch-online.app',url=origin+'/bundle/app.'+build+'.js';
 const {nurseryHarness}=require('./native-navigation-harness.cjs'),fake=vm.runInNewContext(raw);
 const h=nurseryHarness({build,beforeCapture(native){
  Object.assign(native,{crypto:crypto.webcrypto,TextEncoder,TextDecoder,clearTimeout,fetch:async()=>({ok:true,status:200,url,headers:{get:()=>null},body:new Blob([data]).stream()})});
  for(const f of ['native-capabilities.js','native-prediction-contract.js','nursery-target-prediction.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+f),'utf8'),native);
 }});
 const ns=h.namespace,g=ns.Game,save=fake.Game.S;
 // 只共享夹具对象，不执行游戏原包。所有写入口由原桥夹具拒绝或记录。
 Object.assign(save,h.get());h.set(save);
 Object.defineProperty(g,'S',Object.getOwnPropertyDescriptor(fake.Game,'S'));
 g.fixedRoll=fake.Game.fixedRoll;g.eggRate=fake.Game.eggRate;g.hatchEgg=fake.Game.hatchEgg;g.DEX={25:{}};g.itemCount=k=>save.items?.[k]||0;
 ns.CONFIG.SOLO=true;Object.assign(ns.CONFIG.PENSION,fake.CONFIG.PENSION);ns.Cloud.eggServer=false;ns.FORMS={...ns.FORMS,...fake.FORMS};ns.SPECIALS={};
 const egg=save.pension.eggs[0];delete egg.shiny;egg.k=1;egg.sp=2;save.pension.laid=2;
 const before=JSON.stringify(save),read=()=>h.bridge.nurseryCycle([],false,false,{preview:true})?.breeding;
 for(let i=0;i<100&&!read()?.eggs?.[0]?.shinyState?.startsWith('predicted-');i++)await new Promise(r=>setTimeout(r,10));
 const result=read();assert.ok(result.eggs[0].shinyState.startsWith('predicted-'));assert.equal(result.known,false);assert.equal(result.executionVerified,false);
 assert.equal(h.bridge.nurseryFuture([],12)?.known,false);
 assert.equal(JSON.stringify(save),before);assert.deepEqual(h.calls,[]);
 ns.Cloud.eggServer=true;assert.equal(read().eggs[0].shinyState,'unknown');ns.Cloud.eggServer=false;
 g.fixedRoll=function rng(){throw Error('not allowed');};assert.equal(read().eggs[0].shinyState,'unknown');assert.deepEqual(h.calls,[]);
});

function roadFixture(){
 const raw=outcomeFixture().replace('ns.CONFIG={PENSION:', 'ns.CONFIG={SHINY_RATE:1/2048,SHINY_STAT_BONUS:.1,PENSION:')
  .replace('const save={trainer:', 'const save={wildN:7,adv:{chapter:0,node:0,nodes:[]},trainer:')
  .replace('function result(egg){','function nextWild(){return Number.isFinite(save.wildN)||(save.wildN=Math.max(0,Math.floor(+save.stats?.battles||0))),save.wildN++}const done=reg=>false,shinyDone=reg=>done(reg),shinyRate=reg=>Math.min(1,config.SHINY_RATE*(shinyDone(reg)?2:1)),tail=0;function result(egg){')
  .replace('fixedRoll:rng,eggRate:rate,','fixedRoll:rng,nextWild:nextWild,shinyDone:shinyDone,shinyRate:shinyRate,eggRate:rate,');
 return {raw,source:raw.replace('return {get S(){return save}','ns.Game={get S(){return save}')};
}
test('路闪独立基础合同：交叉核对实际固定随机、野遇K和基础闪率；不调用任何写函数且不依赖产蛋',()=>{
 const {raw,source}=roadFixture(),p=C.roadRng(source);assert.ok(p);const ns=vm.runInNewContext(raw);assert.equal(C.roadRngRuntime(ns,p),true);
 const before=JSON.stringify(ns.Game.S);assert.equal(C.roadRngRuntime(ns,p),true);assert.equal(JSON.stringify(ns.Game.S),before);
 assert.ok(C.roadRng(source.replace('SHINY_PARENT_RATE:1/16','SHINY_PARENT_RATE:1/32')),'蛋闪概率变化不影响基础路闪序列');
 assert.ok(C.roadRng(source.replaceAll('seed','anotherSeed').replaceAll('salts','anotherSalts')));
 for(const [a,b] of [['24348,41597','24349,41597'],['save.trainer?.since','save.trainer?.name'],['save.wildN++','++save.wildN'],['SHINY_RATE:1/2048','SHINY_RATE:1/4096'],['?2:1)),tail','?3:1)),tail'],['nextWild:nextWild','nextWild:other']]){
  assert.notEqual(source.replace(a,b),source);assert.equal(C.roadRng(source.replace(a,b)),null,a);
 }
 ns.CONFIG.SHINY_RATE=1/4096;assert.equal(C.roadRngRuntime(ns,p),false);ns.CONFIG.SHINY_RATE=1/2048;
 const saved=ns.Game.fixedRoll;ns.Game.fixedRoll=vm.runInNewContext('const seed=()=>"wrong",hash=()=>0,rng=(domain,index,sub=0)=>hash(`${seed()}|${domain}|${index}|${sub}`);rng');
 assert.equal(String(ns.Game.fixedRoll),String(saved));assert.equal(C.roadRngRuntime(ns,p),false);ns.Game.fixedRoll=saved;
 ns.Game.nextWild=function nextWild(){throw Error('不得调用');};assert.equal(C.roadRngRuntime(ns,p),false);
 assert.equal(JSON.stringify(ns.Game.S),before);
});
test('真实双世界路闪诊断：未知构建按需从本机字节核验，只返回布尔/说明，运行替换单独撤销',async()=>{
 const {raw,source}=roadFixture(),data=Buffer.from(source),build=crypto.createHash('sha256').update(data).digest('hex').slice(0,10),origin='https://pokecatch-online.app',url=origin+'/bundle/app.'+build+'.js';
 const {harness}=require('./native-navigation-harness.cjs'),fake=vm.runInNewContext(raw);let reads=0;
 const h=harness({build,beforeCapture(native){Object.assign(native,{crypto:crypto.webcrypto,TextEncoder,TextDecoder,clearTimeout,fetch:async()=>{reads++;return {ok:true,status:200,url,headers:{get:()=>null},body:new Blob([data]).stream()};}});
  for(const f of ['native-capabilities.js','native-prediction-contract.js','nursery-target-prediction.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+f),'utf8'),native);
 }});Object.defineProperties(h.namespace.Game,Object.getOwnPropertyDescriptors(fake.Game));h.namespace.CONFIG=fake.CONFIG;
 assert.equal(h.bridge.compatStatus().capabilities.find(c=>c.capability==='roadRngRead').state,'idle');assert.equal(reads,0);
 const before=JSON.stringify(fake.Game.S);assert.equal(h.bridge.roadRuleStatus().verified,false);
 let result;for(let i=0;i<250;i++){result=h.bridge.roadRuleStatus();if(result?.verified)break;await new Promise(resolve=>setTimeout(resolve,10));}
 assert.equal(result.verified,true);assert.deepEqual(Object.keys(result).sort(),['reason','verified']);assert.equal(reads,1);
 h.namespace.Game.fixedRoll=()=>0;assert.equal(h.bridge.roadRuleStatus().verified,false);assert.equal(h.bridge.compatStatus().capabilities.find(c=>c.capability==='roadRngRead').state,'paused');
 assert.equal(JSON.stringify(fake.Game.S),before);assert.deepEqual(h.calls,[]);
});
// 仅静态读取事先核实的真实原包；未执行任何游戏脚本。
if(process.env.PCG_ROAD_NATIVE_DIR)test('五份真实原包独立路闪基础静态合同，相关规则变异拒绝、无关变异继续',()=>{
 const hashes=['443c0fff1a1908f1772dc05aaa6326f829a222e74a880a937e21078b7fc48682','a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4','a8d6877e98abb0276c9a0520c0fdcd29f847709432fad74938eeda8596b06623','a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f','ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171'];
 for(const h of hashes){const bytes=fs.readFileSync(require('node:path').join(process.env.PCG_ROAD_NATIVE_DIR,'app.'+h.slice(0,10)+'.js'));assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),h);
  const s=bytes.toString('utf8');assert.ok(C.roadRng(s),h);
  for(const [a,b,ok] of [['24348,41597','24349,41597',false],['SHINY_RATE:1/2048','SHINY_RATE:1/4096',false],['.wildN++','++wildN',false],['SHINY_PARENT_RATE:1/16','SHINY_PARENT_RATE:1/32',true]]){
   const variant=s.replace(a,b);assert.notEqual(variant,s);assert.equal(!!C.roadRng(variant),ok,h+' '+a);
  }
 }
});

test('无本机原包的路闪只读证据仅属于已审查构建，返回独立副本',()=>{
 const P=require('../native-prediction-contract.js'),p=P.reviewedRoad('a1d85fb417');
 assert.ok(p?.roadRate?.capture&&p.roadRngRead&&p.roadStage&&p.roadHabitat);
 assert.deepEqual(p.roadRngRead,p.roadRate.rng);
 assert.equal(P.reviewedRoad('a1d85fb418'),null);
 assert.equal(P.reviewedRoad('ce02d6d06a'),null);
 p.roadRate.capture.act='changed';assert.notEqual(P.reviewedRoad('a1d85fb417').roadRate.capture.act,'changed');
});
