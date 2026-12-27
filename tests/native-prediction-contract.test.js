'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const P=require('../nature-planner.js'),C=require('../native-prediction-contract.js');
const config={MAX:25,CAP:.2,LIN:.4,LIKE0:.1,DIS0:.2,RAISED:2,FLAVORS:{atk:'spicy',def:'sour',spa:'dry',spd:'bitter',spe:'sweet'}};
function tasteFixture(change=value=>value){
 // Deliberately synthetic functions; only draw/feed run, never the consuming handler.
 const realm={P,config},code='const order=P.ORDER,base=()=>P.forecast({uid:"test",td:0,taste:null},()=>0,1)[0].taste.up.def;'+
 'function draw(old,r=Math.random){const valid=order.filter(k=>k!==old?.h),down=valid[Math.floor(r()*valid.length)],other=order.filter(k=>k!==down),up=other[Math.floor(r()*other.length)];return{h:down,up:{[up]:Math.round(base()*1e6)/1e6},sw:{},n:0}}'+
 'const hash=()=>.2,seed=()=>"fixture",rng=(domain,index,sub=0)=>hash(`${seed()}|${domain}|${index}|${sub}`);'+
 'function get(uid){throw Error("must not consume");}function use(uid){const mon=get(uid);if(!mon||!open()||count("mystery-candy")<=0||bag(mon))return null;const old=mon.taste||null,td=Math.max(0,Math.floor(+mon.td||0));let sub=0;mon.taste=ns.TASTES.draw(old,()=>rng("taste",`${mon.uid}:${td}`,sub++)),mon.td=td+1,spend("mystery-candy",-1);const trim=tidy(mon);return save(),{taste:mon.taste,before:old,trim:trim}}'+
 'const ns={CONFIG:{TASTES:config},Game:{getMon:get,fixedRoll:rng,useMystery:use},TASTES:{ORDER:order,ITEM:P.ITEM,BASE:base,draw,feed:(t,k)=>({t:P.feed(t,k)}),valid:()=>true,mult:(t,k)=>P.multipliers(t)[k],natureOf:P.natureOf}};ns';
 return vm.runInNewContext(change(code),realm);
}
test('未知构建性格仅验证原生抽取合同；改名仍有效，抽取域/次数、算法/配置改变拒绝',()=>{
 const a=tasteFixture();assert.equal(C.taste(a),true);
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
test('未知构建仅通过蛋闪读合同，不继承自动操作许可；替换原生函数后失效',async()=>{
 const source=eggFixture(),data=Buffer.from(source),build=crypto.createHash('sha256').update(data).digest('hex').slice(0,10),origin='https://pokecatch-online.app',url=origin+'/bundle/app.'+build+'.js';
 const realm={URL,TextEncoder,TextDecoder,crypto:crypto.webcrypto,location:{origin},navigator:{},fetch:async()=>({ok:true,status:200,url,headers:{get:()=>null},body:new Blob([data]).stream()})};
 for(const file of ['native-prediction-contract.js','nursery-target-prediction.js'])vm.runInNewContext(fs.readFileSync(require.resolve('../'+file),'utf8'),realm);
 const ns={Game:{fixedRoll:function rng(){},eggRate:function rate(){},pensionLayers:function layers(){},pensionTick:function tick(){},hatchEgg:function hatch(){},famHead:function head(){},regOf:function reg(){},canLay:()=>true,isDup:()=>false},CONFIG:{PENSION:{}},FORMS:{},SPECIALS:{},Cloud:{}};
 const bind=realm.PCG_GAME_COMPAT.bind(url,ns);assert.equal(bind('eggRead',ns),null);
 for(let i=0;i<100&&!bind('eggRead',ns);i++)await new Promise(r=>setTimeout(r,5));
 assert.equal(bind('eggRead',ns),'native-read-v1');assert.equal(bind('egg',ns),null);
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
 sys.Game=vm.runInNewContext('const '+s.slice(ri,re)+';'+s.slice(ui,ue)+';({fixedRoll:'+rng+',useMystery:'+use+',getMon:function '+get+'(){}})',realm,{timeout:500});
 assert.equal(C.taste(sys),true);
});

test('未知构建性质预测通过实际双世界桥显示，保留个体库存且不授权自动培养',()=>{
 const {nurseryHarness}=require('./native-navigation-harness.cjs'),h=nurseryHarness({build:'13579abcde'}),ns=h.namespace,g=ns.Game,s=h.get(),fake=tasteFixture();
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
