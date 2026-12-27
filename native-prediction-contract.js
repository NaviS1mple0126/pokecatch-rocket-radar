// 只读预测合同：检查最小原生调用链，而非构建文件名。占位符仅匹配 JS 标识符，
// 同一绑定严格相等；属性、常量、运算、参数、随机域及调用顺序不允许变化。不执行源码。
(function(root){
'use strict';
const ident='[A-Za-z_$][\\w$]*',escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function shape(text,template,{bindings={},whole=false,prefix=false}={}){
 const keys=new Set(),tokens=template.split(/(@[A-Za-z][A-Za-z0-9]*)/);
 const pattern=tokens.map(x=>{
  if(!x.startsWith('@'))return escape(x);
  const key=x.slice(1);
  if(Object.hasOwn(bindings,key))return escape(bindings[key]);
  if(keys.has(key))return '\\k<'+key+'>';
  keys.add(key);return '(?<'+key+'>'+ident+')';
 }).join('');
 const matches=[...text.matchAll(new RegExp(whole?'^'+pattern+'$':prefix?'^'+pattern:pattern,'g'))];
 if(matches.length!==1)return null;
 return {...bindings,...matches[0].groups};
}
const src=fn=>typeof fn==='function'?Function.prototype.toString.call(fn):'';
const name=fn=>typeof fn==='function'&&new RegExp('^'+ident+'$').test(fn.name)?fn.name:null;
const plain=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const TASTE_WRITE='function @fn(@uid){const @mon=@get(@uid);if(!@mon||!@open()||@count("mystery-candy")<=0||@bag(@mon))return null;const @old=@mon.taste||null,@td=Math.max(0,Math.floor(+@mon.td||0));let @sub=0;@mon.taste=@ns.TASTES.draw(@old,()=>@rng("taste",`${@mon.uid}:${@td}`,@sub++)),@mon.td=@td+1';
const TASTE_DRAW='function @fn(@old,@roll=Math.random){const @possible=@order.filter(@k=>@k!==@old?.h),@down=@possible[Math.floor(@roll()*@possible.length)],@others=@order.filter(@k=>@k!==@down),@up=@others[Math.floor(@roll()*@others.length)];return{h:@down,up:{[@up]:Math.round(@base()*1e6)/1e6},sw:{},n:0}}';
const RNG='(@domain,@index,@sub=0)=>@hash(`${@key()}|${@domain}|${@index}|${@sub}`)';
const tasteCache=new WeakMap();
function taste(ns){
 try{
  const g=ns?.Game,t=ns?.TASTES,c=ns?.CONFIG?.TASTES,P=root.PCG_NATURE_PLANNER;
  if(!g||!t||!c||!P)return false;
  const refs=[g,t,c,g.fixedRoll,g.useMystery,g.getMon,t.draw,t.BASE,t.ORDER,t.ITEM,t.valid,t.feed,t.mult,t.natureOf];
  if(!Object.entries({MAX:25,CAP:.2,LIN:.4,LIKE0:.1,DIS0:.2,RAISED:2}).every(([k,v])=>c[k]===v)||
    plain(t.ORDER)!==plain(P.ORDER)||!P.ORDER.every(k=>t.ITEM?.[k]===P.ITEM[k]))return false;
  const old=tasteCache.get(ns);
  if(old&&refs.every((x,i)=>x===old.refs[i]))return old.ok;
  // 模块替换须重新核实；失败不保留旧证明。
  const finish=ok=>(tasteCache.set(ns,{refs,ok}),ok);
  const rng=name(g.fixedRoll),get=name(g.getMon),base=name(t.BASE);
  if(!rng||!get||!base||!src(g.useMystery).startsWith('function ')||!shape(src(g.fixedRoll),RNG,{whole:true})||
    !shape(src(g.useMystery),TASTE_WRITE,{prefix:true,bindings:{rng,get}})||
    !shape(src(t.draw),TASTE_DRAW,{whole:true,bindings:{base}})||
    ![t.valid,t.feed,t.mult,t.natureOf].every(x=>typeof x==='function'))return finish(false);
  // 仅合成口味和固定测试抽取，不使用实际账号/个体、不改游戏字段。
  const cases=[null,...P.ORDER.map((h,i)=>({h,up:{[P.ORDER[(i+1)%5]]:9.0377},sw:{},n:0}))];
  for(const input of cases)for(const rolls of [[0,0],[.21,.49],[.499999,.75],[.999999,.999999]]){
   let count=0;const detached=input===null?null:JSON.parse(JSON.stringify(input));
   const actual=t.draw(detached,()=>{if(count>=2)throw Error('抽取次数异常');return rolls[count++];});
   const expected=P.forecast({uid:'contract',td:0,taste:input},(_,i)=>rolls[i],1)[0]?.taste;
   if(count!==2||!expected||plain(actual)!==plain(expected)||plain(detached)!==plain(input))return finish(false);
  }
  for(const input of cases.slice(1)){
   const copy=JSON.parse(JSON.stringify(input)),expectedNature=P.natureOf(input),actualNature=t.natureOf(copy),multipliers=P.multipliers(input);
   if(t.valid(copy)!==true||actualNature?.up!==expectedNature?.up||actualNature?.dn!==expectedNature?.dn||plain(copy)!==plain(input))return finish(false);
   for(const color of P.ORDER){
    if(!Number.isFinite(t.mult(copy,color))||Math.abs(t.mult(copy,color)-multipliers[color])>1e-9||plain(copy)!==plain(input))return finish(false);
    const detached=JSON.parse(JSON.stringify(input)),result=t.feed(detached,color),expected=P.feed(input,color);
    if(plain(detached)!==plain(input)||plain(result?.t??null)!==plain(expected))return finish(false);
   }
  }
  return finish(true);
 }catch{return false;}
}
// 家族余量是当前原生只读查询的交叉核对。真实余量还由 family() 对每个家族的
// 原生重复判定、虚拟池及容量做逐项核验，不把这个接口合同当作自动繁育授权。
function family(ns,save){
 const g=ns?.Game,c=ns?.CONFIG?.PENSION,f=ns?.FORMS,s=ns?.SPECIALS,p=save?.pension;
 return !!(g&&g.S===save&&Array.isArray(save.mons)&&Array.isArray(p?.mons)&&Array.isArray(p?.eggs)&&p.mons.length<=4&&p.eggs.length<=4&&
  c&&c.LAYS&&typeof c.LAYS==='object'&&!Array.isArray(c.LAYS)&&Array.isArray(c.SHINY_LOCK)&&c.SHINY_LOCK.length<=256&&
  c.SHINY_LOCK.every(x=>Number.isSafeInteger(x)&&x>0)&&Array.isArray(f?.LIST)&&
  ['canLay','famHead','famPool','famRoot','famPlaces','famFree','unplaced','isDup','homeKey','groupOf','regOf'].every(k=>typeof g[k]==='function')&&
  ['eggOf','regionOf'].every(k=>typeof f[k]==='function')&&typeof s?.noShiny==='function');
}
// 产蛋合同只匹配具体已核实结构。显式连接 Game 导出的固定随机数、
 // eggRate、pensionLayers、pensionTick 和 hatchEgg；防止碰到无关同形函数。
const LAY='function @lay(@layers,@time=@now()){const @ticket=@next(),@mon=@layers[Math.floor(@ticket.roll(0)*@layers.length)].mon;let @id=@cfg.LAYS?.[@mon.id]??@ns.FORMS?.eggOf?.(@mon.id)??@head(@mon.id);const @spike=@cfg.SPIKY_PICHU;@spike&&@id===@spike.egg&&@spike.parents.includes(@mon.id)&&@ticket.roll(1)<@spike.rate&&(@id=@spike.form);const @p=@pen(),@boost=@p.bx?{bx:1}:{};return+@p.bx>1?@p.bx=+@p.bx-1:delete @p.bx,{uid:@ticket.uid,k:@ticket.k,id:@id,reg:@reg(@mon),...@mon.shiny?{sp:2}:{},...@boost,pa:@parent(@mon),laidAt:@time,hatchAt:@time+@cfg.HATCH_MIN*6e4}}';
const NEXT='function @next(){const @p=@pen();Number.isFinite(@p.laid)||(@p.laid=(+@save.stats?.hatched||0)+(Array.isArray(@p.eggs)?@p.eggs.length:0));const @k=@p.laid++;return{k:@k,uid:@uid(),roll:@sub=>@rng("egg",@k,@sub+1)}}';
const OUTCOME='function @result(@egg){return"shiny"in @egg?!!@egg.shiny:@cfg.SHINY_LOCK?.includes(+@egg.id)?!1:(Number.isInteger(@egg.k)?@rng("egg",@egg.k):@hash(String(@egg.uid??@egg.laidAt)))<@rate(@egg)}';
const TICK='for(@p.egg=(@p.egg||0)+@delta;@p.egg>=@goal&&@p.eggs.length<@slots("eggs");){@p.egg-=@goal;const @egg=@lay(@layers(),@when-Math.min(@p.egg,@delta));@p.eggs.push(@egg),@events.push({type:"egg",egg:@egg})}return @p.egg=Math.min(@p.egg,@goal),@events}';
const HATCH='@egg.id=@ns.FORMS?.hatchForm(@egg.id)??@egg.id,@egg.id=@ns.FORMS?.femaleHere?.(@egg.id,"h"+@egg.uid)??@egg.id;const @shiny=Number.isInteger(@egg.so)&&!@cfg.SHINY_LOCK?.includes(+@egg.id)?@egg.so===1:@result(@egg)';
function exportsOf(s,keys=['fixedRoll','eggRate','pensionLayers','pensionTick','hatchEgg','famHead','regOf']){
 const anchor='.Game={get S(){return',i=s.indexOf(anchor);
 if(i<0||s.indexOf(anchor,i+1)>=0)return null;
 const tail=s.slice(i,i+20000).match(/,useMystery:[A-Za-z_$][\w$]*\}\}\(\),/);if(!tail)return null;const end=i+tail.index+tail[0].length;
 const body=s.slice(i,end),out={};
 for(const k of keys){
  const m=[...body.matchAll(new RegExp('(?:^|,)'+k+':('+ident+')(?:,|$)','g'))];
  if(m.length!==1)return null;out[k]=m[0][1];
 }
 return out;
}
function eggDetails(source){
 try{
  if(typeof source!=='string'||source.length>12000000)return null;
  const e=exportsOf(source);if(!e)return null;
  const gameAt=source.indexOf('.Game={get S(){return'),body=source.slice(Math.max(0,gameAt-100000),gameAt);
  const lay=shape(body,LAY,{bindings:{head:e.famHead,reg:e.regOf}});
  const next=lay&&shape(body,NEXT,{bindings:{next:lay.next,pen:lay.pen,rng:e.fixedRoll}});if(!next)return null;
  const outcome=shape(body,OUTCOME,{bindings:{cfg:lay.cfg,rng:e.fixedRoll,rate:e.eggRate}});
  if(!outcome)return null;
  // Require the matching clauses inside the corresponding actual function definitions,
  // not merely anywhere in a source file. Their syntax is minified and bounded.
  const block=(fn,max)=>{const start=source.lastIndexOf('function '+fn+'(',gameAt);if(start<0||gameAt-start>100000)return '';const end=source.indexOf('function ',start+9);
   if(end<0||end-start>max)return '';return source.slice(start,end);};
  if(!shape(block(e.pensionTick,12000),TICK,{bindings:{lay:lay.lay,layers:e.pensionLayers}})||
    !shape(block(e.hatchEgg,10000),HATCH,{bindings:{cfg:lay.cfg,result:outcome.result,ns:lay.ns}}))return null;
  return {exports:e,lay,next,outcome,body,block};
 }catch{return null;}
}
function egg(source){const result=eggDetails(source);return result?Object.freeze(result.exports):null;}
const api=Object.freeze({taste,family,egg});root.PCG_NATIVE_PREDICTION_CONTRACT=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis==='undefined'?this:globalThis);
