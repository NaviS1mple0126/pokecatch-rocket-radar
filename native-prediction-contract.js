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
// 只读抽取域同时依赖 trainer.since/id。函数文本相同不代表闭包仍属于当前账号。
// 两个合成索引只用于当前读取的身份复核，不读取个体、库存或实际抽取序号。
function tasteSeed(g){
 const state=g.S,who=state?.trainer,roll=g.fixedRoll;
 if(!who||!['number','string'].includes(typeof who.id)||!['number','string'].includes(typeof who.since))return false;
 const key=who.since+':'+who.id;
 for(const [index,sub] of [['compat:0',0],['compat:11',1]])
  if(roll('taste',index,sub)!==seedHash(key+'|taste|'+index+'|'+sub))return false;
 return g.S===state&&g.fixedRoll===roll&&who===state.trainer&&who.since+':'+who.id===key;
}
function taste(ns){
 try{
  const g=ns?.Game,t=ns?.TASTES,c=ns?.CONFIG?.TASTES,P=root.PCG_NATURE_PLANNER;
  if(!g||!t||!c||!P)return false;
  const refs=[g,t,c,g.fixedRoll,g.useMystery,g.getMon,t.draw,t.BASE,t.ORDER,t.ITEM,t.valid,t.feed,t.mult,t.natureOf];
  if(!Object.entries({MAX:25,CAP:.2,LIN:.4,LIKE0:.1,DIS0:.2,RAISED:2}).every(([k,v])=>c[k]===v)||
    plain(t.ORDER)!==plain(P.ORDER)||!P.ORDER.every(k=>t.ITEM?.[k]===P.ITEM[k]))return false;
  const old=tasteCache.get(ns);
  if(old&&refs.every((x,i)=>x===old.refs[i]))return old.ok&&tasteSeed(g);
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
  return finish(true)&&tasteSeed(g);
 }catch{return false;}
}
// 仅核实原生方块入口。本能力不授权购买、切页或写存档，不以缓存/构建号为前提。
const feedRuntimeCache=new WeakMap();
function tasteFeedRefs(ns){
 try{
  const g=ns?.Game,t=ns?.TASTES,c=ns?.CONFIG?.TASTES;if(!g||!t||!c)return null;
  const keys=['getMon','tastesOpen','itemCount','bagOk','fixedRoll','addItem','trimNow','save','useMystery','feedTaste'];
  const refs=[...keys.map(k=>g[k]),g.holdSave,g.writeSave,g.stampMoney,g.moneyHeld,g.coinsHeld,g.itemsHeld,
    ...['S','savedAt','saveFailed'].map(k=>Object.getOwnPropertyDescriptor(g,k)?.get),g,t,c,t.draw,t.BASE,t.ORDER,t.ITEM,t.valid,t.feed,t.mult,t.natureOf];
  return refs.every(v=>v!=null)?refs:null;
 }catch{return null;}
}
function tasteFeedObserved(ns){
 const refs=tasteFeedRefs(ns),old=feedRuntimeCache.get(ns?.Game);
 return old?.ok===true&&!!refs&&refs.length===old.refs.length&&refs.every((v,i)=>v===old.refs[i]);
}
function tasteFeed(ns){
 try{
  const g=ns?.Game;
  if(!g||g.inSandbox?.()!==false||g.saveFailed!==false||!taste(ns))return false;
  const refs=tasteFeedRefs(ns);if(!refs)return false;
  const old=feedRuntimeCache.get(g);
  if(old&&refs.every((v,i)=>v===old.refs[i]))return old.ok;
  const binding=Object.fromEntries(['get','open','count','bag','rng','spend','trim','save'].map((k,i)=>[k,name(refs[i])]));
  const r=Object.values(binding).every(Boolean)&&shape(src(g.useMystery),TASTE_WRITE+',@spend("mystery-candy",-1);const @result=@trim(@mon);return @save(),{taste:@mon.taste,before:@old,trim:@result}}',{whole:true,bindings:binding});
  const ok=!!(r&&shape(src(g.feedTaste),'function @fn(@uid,@color){const @mon=@get(@uid),@item=@ns.TASTES.ITEM[@color];if(!@mon||!@item||!@open()||@count(@item)<=0||@bag(@mon))return null;const @effect=@ns.TASTES.feed(@mon.taste,@color);return @effect.no||(@mon.taste=@effect.t,@spend(@item,-1),@effect.trim=@trim(@mon),@save()),@effect}',{whole:true,bindings:{...binding,ns:r.ns}})&&root.PCG_NATIVE_EXECUTION_COMPAT?.saveHooks(g));
  if(ok)feedRuntimeCache.set(g,{refs,ok});
  return ok;
 }catch{return false;}
}
// 家族余量是当前原生只读查询的交叉核对。真实余量还由 family() 对每个家族的
// 原生重复判定、虚拟池及容量做逐项核验，不把这个接口合同当作自动繁育授权。
function family(ns,save){
 const g=ns?.Game,c=ns?.CONFIG?.PENSION,f=ns?.FORMS,s=ns?.SPECIALS,p=save?.pension;
 return !!(g&&g.S===save&&Array.isArray(save.mons)&&Array.isArray(p?.mons)&&Array.isArray(p?.eggs)&&(p.mons.length<=4||c?.SUPPORT===2&&c.SLOTS===4&&p.mons.filter(x=>!x.sup).length<=4&&p.mons.filter(x=>x.sup&&!x.lay).length<=2&&p.mons.filter(x=>x.lay).length<=1)&&p.eggs.length<=4&&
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
// 已入槽蛋的随机域与概率读合同。不依赖产蛋、亲代列表或孵化写链。
// 仅核实原生结果表达式、实际 RNG 闭包、训练家种子及概率函数；完全不执行源码。
const EGG_RNG='const @base=@reg=>@cfg.SHINY_RATE,@salts=[24348,41597,15337,49222];function @hash(@text){let @a=1779033703^(@salts[0]<<16|@salts[1]),@b=3144134277^(@salts[2]<<16|@salts[3]);for(let @i=0;@i<@text.length;@i++){const @v=@text.charCodeAt(@i);@a=Math.imul(@a^@v,2654435761),@b=Math.imul(@b^@v,1597334677)}return @a=Math.imul(@a^@a>>>16,2246822507)^Math.imul(@b^@b>>>13,3266489909),@b=Math.imul(@b^@b>>>16,2246822507)^Math.imul(@a^@a>>>13,3266489909),(4294967296*(2097151&@b)+(@a>>>0))/9007199254740992}const @seed=()=>`${@save.trainer?.since??""}:${@save.trainer?.id??""}`,@rng=(@domain,@index,@sub=0)=>@hash(`${@seed()}|${@domain}|${@index}|${@sub}`);';
const EGG_RATE='const @rate=@egg=>{const @r=@base(@egg.reg),@p=@egg.sp&&(+@egg.sp==2?@cfg.SHINY_PARENT_RATE:@cfg.SHINY_PARENT_RATE_OLD);return(@p?Math.max(@p,@r):@r)*(@egg.bx?@cfg.SHINY_BERRY_MULT:1)},';
const EGG_RATE_SUPPORT=EGG_RATE.replace('SHINY_BERRY_MULT:1)},','SHINY_BERRY_MULT:1)*(@egg.sd||1)},');
const HATCH_FORM='function @hatchForm(@egg){const @weather=@ns.WEATHER?.current(@ns.WEATHER.parkNode?.());return @list.find(@form=>@form.base===@egg&&@form.weather?.includes(@weather))?.id??@egg}';
const FEMALE_FORM='const @femaleMap=Object.fromEntries(@list.filter(@entry=>@entry.female).map(@entry=>[@entry.base,@entry.id]));function @femaleHere(@egg,@key=null,@parent=null){const @variant=@femaleMap[@egg];return!@variant||@key==null||@parent!=null&&(@femaleMap[@parent]||@index[@parent]?.female)?@egg:(@ns.Game?.fixedRoll?.("female",@key,0)??1)<.5?@variant:@egg}';
const ROLL_TEXT='(@domain,@index,@sub=0)=>@hash(`${@seed()}|${@domain}|${@index}|${@sub}`)';
function render(t,env){return t.replace(/@([a-zA-Z][a-zA-Z0-9]*)/g,(_,k)=>env[k]);}
// 路闪仅核验固定随机域的底层序列、K 递增及基础闪率。地区加成实际完成值、
// 遭遇池、天气、投球和进图不属于此合同；不可据此授权任何原生动作。
const ROAD_RNG=EGG_RNG.slice(EGG_RNG.indexOf(',@salts='));
const WILD_NEXT='function @next(){return Number.isFinite(@save.wildN)||(@save.wildN=Math.max(0,Math.floor(+@save.stats?.battles||0))),@save.wildN++}';
const WILD_RATE=',@rate=@reg=>Math.min(1,@config.SHINY_RATE*(@done(@reg)?2:1)),';
function adventureExport(source,from=0){
 const marker='.Adventure={',at=source.indexOf(marker);
 return at>=from&&source.indexOf(marker,at+marker.length)<0?at:-1;
}
// 只读公开接口按属性名绑定，不依赖压缩器排列顺序或其他新增导出。
// 仅取导出对象开头连续的 name:identifier 属性；不进入 getter、函数或嵌套字面量。
function adventureAliases(source,end,keys){
 if(end<0)return null;
 const head=end+'.Adventure={'.length,list=source.slice(head,head+8192).match(/^(?:[A-Za-z_$][\w$]*:[A-Za-z_$][\w$]*,)+/)?.[0];
 if(!list)return null;
 const fields=new Map();
 for(const entry of list.slice(0,-1).split(',')){
  const [api,binding]=entry.split(':');if(fields.has(api))return null;
  fields.set(api,binding);
 }
 return keys.every(k=>fields.has(k))?keys.map(k=>fields.get(k)):null;
}
function roadRng(source,dynamic=false){
 try{
  if(typeof source!=='string'||source.length>12000000)return null;
  const ex=exportsOf(source,['fixedRoll','nextWild','shinyRate','shinyDone']);if(!ex)return null;
  const i=source.indexOf('.Game={get S(){return'),body=source.slice(Math.max(0,i-100000),i),save=source.slice(i,i+160).match(/^\.Game=\{get S\(\)\{return ([\w$]+)\}/)?.[1];
  const ns=shape(source,'function(){const @config=@ns.CONFIG,@dex={};for(const @row of @ns.POKEDEX)@dex[@row.id]=@row;for(')||
    shape(source,'function(){const @config=@ns.CONFIG,@dex={};for(const @row of @ns.POKEDEX)@dex[@row.id]=@row,@config.BASE_STATS?.[@row.id]&&(@row.stats={...@row.stats,...@config.BASE_STATS[@row.id]});for(');
  const cfg=/SHINY_RATE:(1\/([1-9][0-9]{0,8})),SHINY_STAT_BONUS:/g,found=[...source.matchAll(cfg)];if(!save||!ns||found.length!==1)return null;
  const base=1/Number(found[0][2]);if(!dynamic&&base!==1/2048)return null;
  const rng=shape(body,ROAD_RNG,{bindings:{save,rng:ex.fixedRoll}}),next=shape(body,WILD_NEXT,{bindings:{save,next:ex.nextWild}}),rate=shape(body,WILD_RATE,{bindings:{config:ns.config,rate:ex.shinyRate,done:ex.shinyDone}});
  if(!rng||!next||!rate)return null;
  return Object.freeze({save:'get S(){return '+save+'}',rng:render(ROLL_TEXT,rng),next:render(WILD_NEXT,next),rate:render(WILD_RATE,rate).slice(rate.rate.length+2,-1),done:ex.shinyDone,base});
 }catch{return null;}
}
// 普通野遇的阶段概率不是精确命中。只核实原生取链、权重、加成果与野遇调用点，
// 只读取 CONFIG 的三个数，不调用 Adventure、Game.random 或任何写存档入口。
function stageSource(source,withBinding=false){
 try{
  if(typeof source!=='string'||source.length>12000000)return null;
  const needle='.STAGE_ODDS.slice(0,',pos=source.indexOf(needle);
  if(pos<0||pos!==source.lastIndexOf(needle))return null;
  const start=source.lastIndexOf('function(){const ',pos),end=adventureExport(source,pos);
  if(start<0||end<pos||end-pos>160000)return null;
  const body=source.slice(start,end),check=(t,bind={})=>shape(body,t,{bindings:bind});
  const ns=check('function(){const @cfg=@ns.CONFIG,@story=@ns.STORY,@game=@ns.Game,{rand:@rand,pick:@pick,random:@rng}=@game,');if(!ns)return null;
  const e=check('function @chain(@id,@level,@ch,@item=!1){const @ok=@ev=>@valid(@ev.to,@ch)&&(@ev.level?@ev.level<=@level:@item&&@level>=@cfg.TRAINER_ITEM_EVO_LEVEL),@rows=[@id];for(let @e;@rows.length<3&&(@e=(@ns.EVOLUTIONS[@id]||[]).find(@ok));)@rows.push(@id=@e.to);return @rows}',{cfg:ns.cfg,ns:ns.ns});if(!e)return null;
  const p=check('const @odds=(@rows,@wild)=>{const @w=@cfg.STAGE_ODDS.slice(0,@rows.length),@v=@wild?@w:[...@w].reverse(),@sum=@v.reduce((@a,@b)=>@a+@b,0);return @rows.map((@id,@i)=>({id:@id,p:@v[@i]/@sum}))},@pickStage=(@rows,@wild,@w=@odds(@rows,@wild))=>{let @v=@rng();for(const @sum of @w)if((@v-=@sum.p)<0)return @sum.id;return @rows[@rows.length-1]},@evolve=(@rows,@wild,@w)=>{const @v=@chain(@rows,@wild,@w);return @pickStage(@v,!0,@weighted(@v))}',{cfg:ns.cfg,rng:ns.rng,chain:e.chain});if(!p)return null;
  const fruit=check('function @weighted(@ids){const @plain=@odds(@ids,!0);if(!@enabled())return @plain;const @vals=@plain.map(@r=>({id:@r.id,p:@r.p*@mult(@r.id)})),@sum=@vals.reduce((@a,@b)=>@a+@b.p,0);return @sum>0?@vals.map(@r=>({id:@r.id,p:@r.p/@sum})):@plain}function @weightPool(@ids,@ch){if(!@enabled())return @ids;const @vals=@ids.map(@row=>{const @m=@odds(@chain(@row.id,@row.max,@ch),!0).reduce((@a2,@b2)=>@a2+@b2.p*@mult(@b2.id),0);return @m===1?@row:{...@row,w:@row.w*@m}});return @vals.some(@row=>@row.w>0)?@vals:@ids}',{weighted:p.weighted,odds:p.odds,chain:e.chain});if(!fruit)return null;
  if(!check('@mon=@pickWild(@weightPool(@pool(@node,@adv.chapter),@adv.chapter),@roll),@node.way?@mon.id=@trainer(@mon.id,@mon.level,!0,@node.dexCh??@adv.chapter):!@node.event&&!@roam&&(!@node.phenom||@mon.local)&&(@mon.id=@evolve(@mon.id,@mon.level,@adv.chapter)),@mon.id=',{weightPool:fruit.weightPool,evolve:p.evolve}))return null;
  // 亲缘有效地区、普通果子家乡图鉴与稀有度加成也必须沿用同一绑定。
  if(!check('const @valid=(@id,@ch)=>(@ns.FORMS?.baseOf(@id)??@id)<=(@story.regionOf(@ch??@adv()?.chapter??0)?.dex?.[1]??151),',{valid:e.valid,ns:ns.ns,story:ns.story})||
     !check('const @enabled=()=>!@adv().event&&!@adv().zone&&!@adv().league&&(!!@game.buff("rare")||@game.buffMult("dex")>1),@rare=@id=>{const @b=@game.buff("rare"),@cfgB=@b&&@cfg.BUFF_BERRIES[@b.key],@tier=@cfgB&&@game.tierOf(@id).key;return @cfgB?@cfgB.only?@tier===@cfgB.only?1:0:@tier===@cfgB.tier?@cfgB.mult:1:1},@mult=@id=>@enabled()?@rare(@id)*(@game.caughtHere(@id)?1:@game.buffMult("dex")):1;', {enabled:fruit.enabled,mult:fruit.mult,game:ns.game,cfg:ns.cfg}))return null;
  const ex=adventureAliases(source,end,['ensure','step','tick']);
  if(!ex)return null;
  const calls=check('const @step=()=>@ready()?@manual():[],@tick=()=>@ready()?@automatic():[];',{step:ex[1],tick:ex[2]});
  if(!calls)return null;
  return withBinding?{rule:'ordinary-family-stage-v1',step:ex[1],stepBody:'()=>'+calls.ready+'()?'+calls.manual+'():[]',tick:ex[2],tickBody:'()=>'+calls.ready+'()?'+calls.automatic+'():[]'}:'ordinary-family-stage-v1';
 }catch{return null;}
}
// 无原包时只辨别旧版公开进程/计时入口是否仍是同一普通开关形状，不能证明私有选形态算法。
function baselineStage(adventure){
 try{
  const a=Object.getOwnPropertyDescriptor(adventure,'step')?.value,b=Object.getOwnPropertyDescriptor(adventure,'tick')?.value;
  const entry=/^\(\)=>([\w$]+)\(\)\?([\w$]+)\(\):\[\]$/;
  const x=entry.exec(src(a)),y=entry.exec(src(b));
  return !!name(a)&&!!name(b)&&!!x&&!!y&&x[1]===y[1]&&x[2]!==y[2];
 }catch{return false;}
}
function boundStage(adventure,p){
 try{
  if(!p||p.rule!=='ordinary-family-stage-v1')return false;
  const a=Object.getOwnPropertyDescriptor(adventure,'step')?.value,b=Object.getOwnPropertyDescriptor(adventure,'tick')?.value;
  return name(a)===p.step&&src(a)===p.stepBody&&name(b)===p.tick&&src(b)===p.tickBody;
 }catch{return false;}
}
// 只核验普通栖息地计算、条件和原生 zonePool 的局部闭包，不对整个游戏做构建号白名单。
// 尚未覆盖闭包更名；仅原生数据变化而局部规则未变化的构建可直接通过。
async function habitatSource(source,hash){
 try{
  if(typeof source!=='string'||source.length>12000000)return null;
  const end=adventureExport(source),marker='.HABITATS?.[',at=source.lastIndexOf(marker,end);
  // 模块前面新增或移走大块静态数据，不应导致只读栖息地合同失效。
  if(at<0||end<at||end-at>150000)return null;
  const ex=adventureAliases(source,end,['condsNow','zonePool','habitatKey']);
  if(!ex)return null;
  const start=source.lastIndexOf(ex[2]+'=',at),zone=source.indexOf('function '+ex[1]+'(',at);
  if(start<0||at-start>8000||zone<at||zone-at>15000)return null;
  const key=source.slice(start+ex[2].length+1,at).match(/^([\w$]+=>[^,]{50,180}),/);
  if(!key)return null;
  const digests=new Set(['e3976f65b79fdc0fa1ff0e0307a3a3dbd16c5f51cd5783fc49cafdf14bcc35c7','fca3d8d72946207e95ea580a7859558aa796bd7758b600906fd70850c074db40','e4b35b58d506bc941dc85154b31651730dc1eaad2f9c44b33f65904498f57461','7c7b9a974c10d4e6156ae4d94b551953e63de5ffe71cfd2edb2f374fc65a059a','88c7eae8a5d6a7ebb7eb23ece1664630690356483e1f24f698eaa02447d441fb','2991788295f813effa4c515d6a007f691dc1633fb0dbd2f2f451678224b0459a','99805c50852c196497d7b6ef2f252723be6ea50a15cbb57c7ba2e3de068a05d1','3b4a524dc1da57934cf1322acaac0267d7e92bb3b6475b5d2ae3612aee422794','5936793fab5136585d6a4e85d4c2e0969b137d4009cd87634d79e528dc314b55','165b4a4cd075562376e04101613c22cf8fa5a71c02d3b22dd53e5f8b404d3da0','c49779244f31786de0d5720ad21d8e504770948c24d75cde230c27d2c1a4387e']);
  for(const n of [1374,1375,1471,1472,1479,1480]){
   if(digests.has(await hash(new TextEncoder().encode(source.slice(start,zone+n)))))return {key:ex[2],keyBody:key[1],zone:ex[1],zoneBody:source.slice(zone,zone+n)};
  }
  return null;
 }catch{return null;}
}
function boundHabitat(a,p){
 try{return !!p&&src(a.habitatKey)===p.keyBody&&name(a.habitatKey)===p.key&&src(a.zonePool)===p.zoneBody&&name(a.zonePool)===p.zone;}catch{return false;}
}
// 仅提取非账户静态数据，逐层拒绝 getter/畸形容器；不运行 Adventure.zonePool。
// 这些签名来自验收原包的章节只读结构；只用于发现变化，不是权限白名单。
// 不据此放行任何原生写入。每次静态表/实例更换重新检查，不把上个构建的缓存带入。
const chapterReference='1g0vk8.16o6gw5.1bdd8p1.1sc96rp.19tb83m.1l79xai.107r88b.1q3tzpj.1atdqts.1aty51u.niyyy6.1cw20db.1gybt58.1iyrqxe.tsrpm5.1bka3e6.8xlz0v.hsfifh.1v6e9tc.1ncldhz.1s05kzk.fjci7e.ro58zk.a28r1t.84rij7.bioxwc.lcdi7x.a21xe.a1u3hp.uoc5eb.109tled.jkev3f.1lczun1.itc9di.1qgumho.165wnmn.chs14v.ed95g2.192rjxx.wp3avu.1r1o56g.1a45475.8rp4ub.k56vq2.kkujcy.18ppw9r.gtjy8y.1iygcno.g9ajjo.t6vqfe.d8si39.4loy0s.sng3ym.s73td.wie6ux.15mfxuw.10e7uag.h5b8ny.h8wku3.r3a8xp.agro7d.czdpq8.1jixczn.unal49.19yf2n5.x7wrv0.t8rqzo.1yreph8.ndblk4.dcfs3r.1lym4bi.xjyztq.dv5gov.64eoze.1szlrss.gde8d0.tgr4xa.24026t.b3vp1v.16t7qvi.x47flz.vdfy9e.1ejposi.1ad91ks.7l2ks8.1m91nw3.1gigvfl.1da69bs.yemzdv.1iwb58.1afxz1f.xppw4x.146s6fc.74u0p8.1mknzu2.169mv3j.54bdwq.t24yx0.142i6.v9kive.sk57me.1oqqqup'.split('.');
const regionReference={"kanto":"1403v3k","johto":"92jnhn","hoenn":"pnb00q","sinnoh":"ppfwaw","unova":"6t8yi7","kalos":"imtu3v"};
function chapterMark(record,region=false){
 // open 是玩家跨区进度；外观/显示名不改变出没。未知业务字段仍会触发本地区待核。
 if(region){const {open,name,gen,color,banner,...rules}=record;record=rules;}
 const text=plain(record);
 let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
 return (h>>>0).toString(36);
}
// 用自身数据属性读取；单个未知 getter/循环不会执行，也不牵连其它章节或捕获。
function field(o,k){const d=o&&Object.getOwnPropertyDescriptor(o,k);return d&&Object.hasOwn(d,'value')?d.value:undefined;}
// 先建立普通数据属性的轻量观察表，热路径只做同值/键数检查，不重新序列化整张地图。
function watchTable(value,budget,read=field){
 const stack=[value],seen=new WeakSet(),mutable=[];let count=0;
 while(stack.length){
  const row=stack.pop();if(!row||typeof row!=='object'||seen.has(row))continue;seen.add(row);
  const keys=Object.keys(row),values=[];
  if((count+=keys.length)>budget)throw Error('超出静态表规模');
  for(const k of keys){
   const v=read(row,k);if(v===undefined||typeof v==='function'||typeof v==='symbol'||typeof v==='bigint'||k==='__proto__'||k==='constructor'||k==='toJSON')throw Error('非普通数据属性');
   if(v&&typeof v==='object')stack.push(v);values.push(v);
  }
  if(!Object.isFrozen(row))mutable.push([row,keys,values,Array.isArray(row)?row.length:null]);
 }
 return ()=>{
  for(const [row,keys,values,length] of mutable){
   if(length!==null&&row.length!==length||Object.keys(row).length!==keys.length)return false;
   for(let i=0;i<keys.length;i++)if(read(row,keys[i])!==values[i])return false;
  }
  return true;
 };
}
// 原包 f69a4c4cb9 的八章非野战步骤存在按初始伙伴动态取值的 getter。
// 保留所有静态字段逐值校验；这几个不参与野怪池/草位的动态值只标记描述符，绝不实际读取。
const starterChapterReference={66:'4h5w93',84:'12dds35',85:'wqmqmp',87:'suehom',89:'psv1n1',91:'1i8ai5r',94:'1x5gp2w',95:'n6k642'};
function starterChapterProof(chapter){
 const steps=field(chapter,'steps');if(!Array.isArray(steps))throw Error('无章节步骤');
 const permit=new WeakMap(),approved=new WeakSet(),marker=Object.freeze({$nativeStarterGetter:true});
 for(let i=0;i<steps.length;i++){
  const step=field(steps,String(i)),kind=field(step,'kind');
  const keys=kind==='gift'?['gift']:kind==='trainer'?['team']:kind==='gym'?['bg','leader','sprite','type','color','team']:[];
  if(step&&keys.length)permit.set(step,new Set(keys));
 }
 const read=(row,k)=>{
  const d=Object.getOwnPropertyDescriptor(row,k);if(!d)return undefined;
  if(Object.hasOwn(d,'value'))return d.value;
  if(!permit.get(row)?.has(k)||typeof d.get!=='function'||d.set)return undefined;
  if(!approved.has(d.get)){
   if(!shape(src(d.get),'()=>{const @v=@map[@ns.STORY.starterOf(@game,@starter)];return @v&&@key in @v?@v[@key]:@base[@key]}',{whole:true}))return undefined;
   approved.add(d.get);
  }
  return marker;
 };
 const unchanged=watchTable(chapter,12000,read);
 // watchTable 已检查数据结构；递归复制仅取普通属性和上述已确认的描述符。
 function snapshot(row){
  if(!row||typeof row!=='object')return row;
  return Array.isArray(row)?Array.from({length:row.length},(_,i)=>snapshot(read(row,String(i)))):Object.fromEntries(Object.keys(row).map(k=>[k,snapshot(read(row,k))]));
 }
 return {unchanged,mark:chapterMark(snapshot(chapter))};
}
function dexRatesReader(){
 let last,watch=null,output=Object.create(null);
 function inspect(s,id){
  const rate=field(s,'captureRate'),leg=field(s,'legendary'),myth=field(s,'mythical');
  if(!s||String(field(s,'id'))!==id||!Number.isInteger(rate)||rate<0||rate>255||
    (Object.hasOwn(s,'legendary')&&typeof leg!=='boolean')||(Object.hasOwn(s,'mythical')&&typeof myth!=='boolean'))return undefined;
  return leg||myth?-1:rate;
 }
 return dex=>{
  if(!dex||typeof dex!=='object'){last=watch=null;return Object.create(null);}
  if(last===dex&&watch?.())return output;
  const ids=Object.keys(dex);
  if(ids.length>8192){last=watch=null;return Object.create(null);}
  const rates=Object.create(null),rows=[],changing=[];const fixed=Object.isFrozen(dex);
  for(const id of ids){
   const row=field(dex,id),v=inspect(row,id);if(v!==undefined)rates[id]=v;
   rows.push(row);if(row&&!Object.isFrozen(row))changing.push([row,id,v]);
  }
  last=dex;output=rates;watch=()=>{
   if(!fixed){
    if(Object.keys(dex).length!==ids.length)return false;
    for(let i=0;i<ids.length;i++)if(field(dex,ids[i])!==rows[i])return false;
   }
   for(const [row,id,v] of changing)if(inspect(row,id)!==v)return false;
   return true;
  };
  return output;
 };
}
// 未改变的原生表只核一次投影，后续按键/值观察；数组行只取可复验的脱离引用数据。
function predictionTableReader(project,budget){
 let last,watch,result=null;
 return raw=>{try{
  if(!raw||typeof raw!=='object')return null;
  if(raw===last&&watch?.())return result;
  watch=watchTable(raw,budget);last=raw;result=project(raw);return result;
 }catch{last=watch=result=null;return null;}};
}
function ruleIndexReader(project,limit,budget){
 const known=new WeakMap();let previous,oldIndex;
 return index=>{
  if(!index||typeof index!=='object')return null;
  const keys=Object.keys(index);if(keys.length>limit)return null;let next=previous;
  if(!previous||index!==oldIndex||Object.keys(previous).length!==keys.length||keys.some(k=>!Object.hasOwn(previous,k)))next=Object.create(null);
  for(const key of keys){
   if(key.length>512||key==='__proto__'||key==='constructor')return null;
   const row=field(index,key);let value=false;
   try{
    if(row&&typeof row==='object'){let a=known.get(row);
     if(!a?.watch()){const watch=watchTable(row,budget);a={watch,value:project(row)};known.set(row,a);}
     value=a.value;
    }
   }catch{/* 畸形条目只拒绝本栖息地或家族 */}
   if(!next||!Object.hasOwn(next,key)||next[key]!==value){
    if(next===previous)next=Object.assign(Object.create(null),previous);
    next[key]=value;
   }
  }
  oldIndex=index;previous=next;return next;
 };
}
function wildRuleReader(){
 const areas=ruleIndexReader(row=>Array.isArray(row)?JSON.stringify(row):false,2048,5000);
 const family=ruleIndexReader(edges=>{
  if(!Array.isArray(edges)||edges.length>64)return false;
  const chain=edges.map(e=>[e.to,e.level??0]);return chain.every(([id,lv])=>Number.isSafeInteger(id)&&id>0&&Number.isSafeInteger(lv)&&lv>=0&&lv<=100)?chain:false;
 },8192,2000);
 const wx=predictionTableReader(r=>chapterMark(r)==='1t64rf9',15000);
 const times=predictionTableReader(r=>chapterMark(r)==='12mkpk8',5000);
 return ns=>({areas:areas(ns.ENCOUNTERS),family:family(ns.EVOLUTIONS),weather:wx(ns.CONFIG?.WEATHER),time:times(ns.CONFIG?.TIME_WEIGHTS)});
}
function encounterDataReader(){
 let previous=null,result=null,previousValues=null,revision=0;
 const marks=new WeakMap(),readRates=dexRatesReader(),readWorld=wildRuleReader();
 function matches(row,want,region=false,starterRef=null){
  if(!row||!want)return false;
  try{const last=marks.get(row);
   const allowed=mark=>mark===starterRef&&starterRef!==null||(Array.isArray(want)?want.includes(mark):mark===want);
   if(last?.unchanged())return allowed(last.mark);
   let proof;try{proof={unchanged:watchTable(row,12000),mark:chapterMark(row,region)};}catch(e){if(!starterRef)throw e;proof=starterChapterProof(row);}
   marks.set(row,proof);return allowed(proof.mark);
  }catch{return false;}
 }
 return ns=>{
  const dex=field(ns.Game,'DEX'),cs=field(ns.STORY,'CHAPTERS'),rs=field(ns.STORY,'REGIONS'),refs=[ns.Game,dex,cs,rs];
  const same=previous&&refs.every((r,i)=>r===previous[i]);
  const rates=readRates(dex),world=readWorld(ns),chapters=[],regionOpen=Object.create(null);
  if(Array.isArray(cs)&&cs.length<=1024&&Array.isArray(rs)&&rs.length<=64){
   const regions=new Set();
   for(let i=0;i<rs.length;i++){const r=field(rs,String(i)),key=field(r,'key');if(key&&Object.hasOwn(regionReference,key)&&matches(r,regionReference[key],true)){
    const open=field(r,'open');if(typeof open==='boolean'){regions.add(key);regionOpen[key]=open;}
   }}
   for(let i=0;i<cs.length;i++){const c=field(cs,String(i));chapters.push(regions.has(field(c,'reg')||'kanto')&&matches(c,i===36?[chapterReference[i],'y26ut1']:chapterReference[i],false,starterChapterReference[i]||null));}
  }
  // 不按可变对象引用跳过重核；只在业务值变化时重新跨世界传表。
  const values=JSON.stringify([regionOpen,chapters]);
  if(same&&result?.rates===rates&&Object.keys(world).every(k=>world[k]===result.world[k])&&values===previousValues)return {revision,result};
  result={rates,chapters,regionOpen,world};previous=refs;previousValues=values;return {revision:++revision,result};
 };
}
function createHabitatReader(){
 const readEncounters=encounterDataReader();let memo=null;
 let seen=null,immutable=false,watch=null,previous=null,table=null,revision=0,lastStatus=null;
 const value=(o,k)=>{const p=Object.getOwnPropertyDescriptor(o,k);if(!p||!Object.hasOwn(p,'value'))throw Error('非数据字段');return p.value;};
 function project(raw){
  if(!raw||Array.isArray(raw)||typeof raw!=='object')return null;
  if(raw===seen&&(immutable||watch?.()))return table;
  let lock=Object.isFrozen(raw);const out=Object.create(null),keys=Object.keys(raw);
  if(keys.length>512)return null;
  for(const k of keys){
   if(k.length>600||k==='__proto__'||k==='constructor')return null;
   try{
   const row=value(raw,k);if(!row||typeof row!=='object'||Array.isArray(row))throw Error("栖息地字段异常");
   lock&&=Object.isFrozen(row);const fields=Object.keys(row),detached=Object.create(null);
   if(fields.length>40||!fields.includes('base'))throw Error("栖息地字段异常");
   for(const f of fields){
    const w=value(row,f);if(!w||typeof w!=='object'||f.length>100||f==='__proto__'||f==='constructor')throw Error("栖息地字段异常");
    lock&&=Object.isFrozen(w);const ids=Object.keys(w);
    if(ids.length>160)throw Error("栖息地字段异常");
    if(f==='allow'){
     if(!Array.isArray(w)||w.length!==ids.length)throw Error("栖息地字段异常");
     const items=ids.map(id=>value(w,id));if(items.some(n=>!Number.isSafeInteger(n)||n<1))throw Error("栖息地字段异常");
     detached[f]=items;continue;
    }
    if(Array.isArray(w))throw Error("栖息地字段异常");
    const map=Object.create(null);
    for(const id of ids){const v=value(w,id);if(!/^[1-9][0-9]{0,7}$/.test(id)||!Number.isFinite(v)||v< -100||v>1000000||(f!=='lv'&&v<0))throw Error("栖息地字段异常");map[id]=v;}
    detached[f]=map;
   }
   out[k]=detached;
   }catch{out[k]=false;lock=false;}
  }
  seen=raw;immutable=lock;watch=null;
  if(!immutable){try{watch=watchTable(raw,100000);}catch{/* 未知数据维持逐项拒绝 */}}
  return out;
 }
 function read(ns,p,force=true){
  const clock=Date.now(),story=ns.STORY,c=ns.CONFIG,g=ns.Game,rs=field(story,'REGIONS');
  const open=Array.isArray(rs)&&rs.length<=64?rs.map(r=>field(r,'open')===true?'1':'0').join(''):'';
  const refs=[p,ns.HABITATS,ns.ENCOUNTERS,ns.EVOLUTIONS,c?.WEATHER,c?.TIME_WEIGHTS,
   field(story,'CHAPTERS'),rs,open,g,field(g,'DEX'),g?.S?.trainer?.since,g?.S?.trainer?.id,g?.S?.adv?.chapter,
   ns.Adventure?.zonePool,ns.Adventure?.habitatKey];
  // 普通展示轮询不每秒扫描全地图；所有强制读取（含预提交与 MAIN 最终比对）仍独立实核。
  if(!force&&memo&&clock>=memo.at&&clock-memo.at<5000&&refs.every((r,i)=>r===memo.refs[i]))return memo.result;
  let next=null,verified=false,rejected=false;
  try{next=project(ns.HABITATS);verified=boundHabitat(ns.Adventure,p);rejected=p===false||!!p&&!verified;}catch{}
  const status=JSON.stringify([verified,rejected]);
  if(next!==table||status!==lastStatus||!previous){const text=JSON.stringify([next,verified,rejected]);
  if(text!==previous){previous=text;table=next;revision++;}}lastStatus=status;
  const extra=readEncounters(ns),result={stamp:{revision,encounterRevision:extra.revision,verified,rejected,available:!!table},table,encounters:extra.result};
  memo={refs,at:clock,result};return result;
 }
 return {read};
}
function readStage(config,proof){
 try{
  if(proof!=='ordinary-family-stage-v1')return null;
  const arr=Object.getOwnPropertyDescriptor(config,'STAGE_ODDS')?.value;
  if(!Array.isArray(arr)||arr.length!==3)return null;
  const w=[0,1,2].map(i=>Object.getOwnPropertyDescriptor(arr,String(i))?.value);
  return w.every(n=>Number.isFinite(n)&&n>=0&&n<=1000000)&&w[0]>0?w:null;
 }catch{return null;}
}
function seedHash(input){
 let a=1779033703^(24348<<16|41597),b=3144134277^(15337<<16|49222);
 for(let i=0;i<input.length;i++){const v=input.charCodeAt(i);a=Math.imul(a^v,2654435761);b=Math.imul(b^v,1597334677);}
 a=Math.imul(a^a>>>16,2246822507)^Math.imul(b^b>>>13,3266489909);
 b=Math.imul(b^b>>>16,2246822507)^Math.imul(a^a>>>13,3266489909);
 return (4294967296*(2097151&b)+(a>>>0))/9007199254740992;
}
// 进化形态索引的无副作用探针：确认当前训练家种子，并选定必入雌性分支的合成 key。
function evolutionProbe(g,save){
 try{
  if(g?.S!==save)return null;const t=save?.trainer,roll=g.fixedRoll;
  if(!t||!['string','number'].includes(typeof t.id)||!['string','number'].includes(typeof t.since)||
   !String(t.id)||!String(t.since)||String(t.id).length>128||String(t.since).length>128)return null;
  const seed=t.since+':'+t.id;let probe=null,high=false;
  for(let i=0;i<32;i++){
   const key='compat-evolution:'+i,expected=seedHash(seed+'|female|'+key+'|0');
   if(roll('female',key,0)!==expected)return null;
   if(expected<.5)probe??=key;else high=true;
   if(probe&&high)break;
  }
  return probe&&high&&g.S===save&&g.fixedRoll===roll&&save.trainer===t&&t.since+':'+t.id===seed?probe:null;
 }catch{return null;}
}
function roadRngRuntime(ns,p){
 try{const g=ns.Game,d=Object.getOwnPropertyDescriptor(g,'S');
  if(!p||!d||d.set||src(d.get)!==p.save||src(g.fixedRoll)!==p.rng||src(g.nextWild)!==p.next||src(g.shinyRate)!==p.rate||name(g.shinyDone)!==p.done||ns.CONFIG.SHINY_RATE!==p.base)return false;
  const save=g.S,t=save?.trainer,k=save?.wildN;
  if(!t||!['string','number'].includes(typeof t.id)||!['string','number'].includes(typeof t.since)||!Number.isSafeInteger(k)||k<0)return false;
  // 精确匹配源代码后仅调用无副作用 fixedRoll，核对实际闭包；绝不调用 nextWild 或投球。
  const rng=g.fixedRoll;
  for(const domain of ['wild','wildsp','wildcatch'])for(const sub of [0,1]){
   if(rng(domain,k,sub)!==seedHash(`${t.since}:${t.id}|${domain}|${k}|${sub}`))return false;
  }
  return g.S===save&&save.wildN===k&&g.fixedRoll===rng;
 }catch{return false;}
}
// 只证明普通异色遭遇的标准投球链。战斗外预测不使用其它战斗的 rate。
const CATCH_PROB='function @prob(@ctx){const @sp=@game.DEX[@ctx.mon.id],@rate=@adv().battle?.rate??(@sp.legendary||@sp.mythical?@cfg.LEGENDARY_CAPTURE_RATE:null),@base=(@rate!=null?@rate/255:@sp.captureRate*@cfg.CAPTURE_BONUS/255)+@pity(@ctx.mon),@mult=@game.buffMult("capture");return Math.min(@cfg.CAPTURE_MAX*@mult,@base*@mult)}';
const THROW_PREFIX='function @act(@mon,@force=!1,@override=null){const @home=@scope();if(!@force&&@adv().capture.on&&(@game.isDup(@mon,@home)||@game.overRoom(@mon,@home))){const @received=@game.receive({uid:@mon.uid,id:@mon.id,level:@mon.level,xp:0,shiny:@mon.shiny},{home:@home,room:!0,rise:@rise(),caught:!0});return @game.S.stats.caught++,@game.tally("caught",@received.mon.reg),{type:"capture",ball:null,shakes:3,success:!0,prob:1,isNew:!1,inTeam:!1,enemy:{id:@mon.id,level:@mon.level,shiny:@mon.shiny,uid:@mon.uid},candy:@received.dup}}if(!@force&&!@pref(@mon))return null;if(!@game.hasRoom())return{type:"captureSkip",reason:@tr("Le PC est plein !"),shiny:@mon.shiny};const @ctx=@make(@mon),';
function captureSource(source,body,exports,bindings){
 const ex=exports.match(/,catchProb:([\w$]+),catchCtx:([\w$]+),/),act=exports.match(/,tryCapture:([\w$]+),/);
 if(!ex||!act)return null;
 const prob=shape(body,CATCH_PROB,{bindings:{...bindings,prob:ex[1]}});
 if(!prob||!shape(body,'function @ctx(@mon){return{mon:@mon,level:@mon.level}}',{bindings:{ctx:ex[2]}})||
  !shape(body,'function @pity(@mon){const @p=@cfg.LEGEND_PITY,@zone=@adv().zone,@sp=@game.DEX[@mon.id];if(!@p||!@zone||@zone.elite||@zone.chroma||@mon.shiny||!(@sp.legendary||@sp.mythical))return 0;',{bindings:{pity:prob.pity,cfg:prob.cfg,adv:prob.adv,game:prob.game}}))return null;
 if(!shape(body,'@adv=()=>@game.S.adv',{bindings:{adv:prob.adv,game:prob.game}}))return null;
 const a=body.indexOf('function '+act[1]+'('),b=body.indexOf('}function ',a);if(a<0||b<a)return null;
 const fn=body.slice(a,b+1),roll=shape(fn,'const @ctx=@make(@mon),@ball=@override?.ball||@choose(@ctx);@game.S.stats.throws++;const @probability=@override?.prob??@prob(@ctx),@threshold=Math.pow(@probability,.25);let @i=0;const @draw=@mon.wk!=null&&!@override?@stream(@mon.wk,"wildcatch"):@random;for(;@i<4&&@draw()<@threshold;)@i++;const @success=@i===4,@event={type:"capture",',{bindings:{make:ex[2],prob:ex[1],game:prob.game}})||
   shape(fn,'const @ctx=@make(@mon),@ball=@override?.ball||@choose(@ctx);@game.S.stats.throws++;const @probability=@override?.prob??@prob(@ctx),@threshold=Math.pow(@probability,.25);let @i=0;const @draw=@mon.wk!=null&&!@override?@stream(@mon.wk,"wildcatch"):@force||@adv().battle?.kind==="static"?@stream(@game.S.bossN=(+@game.S.bossN||0)+1,"bosscatch"):@random;for(;@i<4&&@draw()<@threshold;)@i++;const @success=@i===4,@event={type:"capture",',{bindings:{make:ex[2],prob:ex[1],game:prob.game,adv:prob.adv}});
 // 文案翻译不是投球规则变化。只标准化已知 captureSkip 原因位置的字符串。
 const guardBody=fn.replace(/(type:"captureSkip",reason:[\w$]+\()"([^"\\]|\\.){1,160}"(\),shiny:[\w$]+\.shiny\};const )/,'$1"Le PC est plein !"$3');
 if(!roll||!shape(guardBody,THROW_PREFIX,{prefix:true,bindings:{...roll,act:act[1],adv:prob.adv}})||
  !shape(fn,'const @success=@i===4,@event={type:"capture",ball:@ball,shakes:Math.min(3,@i),success:@success,enemy:{id:@mon.id,level:@mon.level,shiny:@mon.shiny,uid:@mon.uid},prob:@probability};if(@success){',{bindings:roll})||
  !shape(body,'@stream=(@k,@domain="wildsp")=>{let @sub=0;return()=>@game.fixedRoll(@domain,@k,@sub++)}',{bindings:{stream:roll.stream,game:prob.game}}))return null;
 const token='function '+ex[1]+'(',start=body.indexOf(token),end=body.indexOf('}const ',start);
 if(start<0||end<start)return null;
 const ctx=body.match(new RegExp('function '+escape(ex[2])+'\\(('+ident+')\\)\\{return\\{mon:\\1,level:\\1\\.level\\}\\}'));
 const e=exportsOf(source,['buff','buffMult','now']);if(!ctx||!e)return null;
 const get='(@kind,@when=@now())=>{const @entry=@save.buffs?.[@kind];return @entry&&@entry.until>@when&&@cfg.BUFF_BERRIES[@entry.key]&&!(@entry.side==="from"&&@save.link?.side==="to")?@entry:null}';
 const mult='@kind=>{const @entry=@buff(@kind);return @entry?@cfg.BUFF_BERRIES[@entry.key].mult:1}';
 const gm=source.indexOf('.Game={get S(){return'),gb=source.slice(Math.max(0,gm-155000),gm);
 const localGet=get.replace('&&!(@entry.side==="from"&&@save.link?.side==="to")',''),oldRead=shape(gb,'@buff='+get,{bindings:e}),rd=oldRead||shape(gb,'@buff='+localGet,{bindings:e}),calc=rd&&shape(gb,'@buffMult='+mult,{bindings:{...e,cfg:rd.cfg}});
 if(!calc)return null;
 return {prob:body.slice(start,end+1),ctx:ctx[0],act:fn.trim(),buff:render(oldRead?get:localGet,rd),mult:render(mult,calc)};
}
function captureRead(ns,p){
 try{
 if(!p||src(ns.Game.buff)!==p.buff||src(ns.Game.buffMult)!==p.mult||src(ns.Adventure.catchProb)!==p.prob||src(ns.Adventure.catchCtx)!==p.ctx||src(ns.Adventure.tryCapture)!==p.act)return false;
 const c=ns.CONFIG,g=ns.Game,bonus=c.CAPTURE_BONUS,maximum=c.CAPTURE_MAX,legend=c.LEGENDARY_CAPTURE_RATE,mult=g.buffMult("capture");
 if(![bonus,maximum,legend,mult].every(Number.isFinite)||bonus<=0||maximum<=0||maximum>1||legend<0||legend>255||mult<=0)return false;
 const spec=c.BUFF_BERRIES,keys=Object.keys(spec||{}),berryRates=Object.create(null);
 if(keys.length>128)return false;
 for(const key of keys){const r=spec[key];if(r?.family!=='capture')continue;
  if(!/^[a-z0-9-]{1,64}$/.test(key)||!Number.isFinite(r.mult)||r.mult<=0)return false;berryRates[key]=r.mult;}
 const active=g.buff("capture");
 if((active?berryRates[active.key]:1)!==mult)return false;
 // 对实际闭包用合成异色输入做纯读取交叉核对，不调用 tryCapture/receive。
 const sp=g.DEX?.[1],a=g.S?.adv;
 if(!sp||!a||!Number.isFinite(sp.captureRate))return false;
 const mon={id:sp.id,level:5,shiny:true},ctx=ns.Adventure.catchCtx(mon);
 const raw=a.battle?.rate??(sp.legendary||sp.mythical?legend:sp.captureRate*bonus);
 if(ctx?.mon!==mon||ctx.level!==mon.level||!Number.isFinite(raw))return false;
 const actual=ns.Adventure.catchProb(ctx);if(!Number.isFinite(actual)||Math.abs(actual-Math.min(maximum*mult,raw/255*mult))>1e-12)return false;
 return {bonus,maximum,legend,mult,berryRates};
 }catch{return false;}
}
// 额外证明真实普通遭遇消费了这个随机域和原生基础率，而不仅是 Game 导出名称。
function roadRateSource(source){
 try{
  const rng=roadRng(source,true);if(!rng)return null;
  const pos=adventureExport(source);if(pos<0)return null;
  const start=source.lastIndexOf('function(){const ',source.indexOf('.STAGE_ODDS.slice(0,')),end=pos;
  const body=source.slice(start,end),ns=shape(body,'function(){const @cfg=@ns.CONFIG,@story=@ns.STORY,@game=@ns.Game,{rand:@rand,pick:@pick,random:@rng}=@game,');
  const k=ns&&shape(body,'const @k=@roam||@adv.event||@adv.zone?null:@game.nextWild(),',{bindings:{game:ns.game}});
  if(!k||!shape(body,'const @shiny=@k!=null&&@game.fixedRoll("wild",@k)<Math.min(1,@game.shinyRate(@story.regionOf(@adv.chapter).key)*@game.buffMult("shiny")),@mon=@create(@spec.id,@spec.level,@shiny,',{bindings:{k:k.k,adv:k.adv,game:ns.game,story:ns.story}}))return null;
  const ex=adventureAliases(source,end,['ensure','step','tick']);
  const calls=ex&&shape(body,'const @step=()=>@ready()?@manual():[],@tick=()=>@ready()?@automatic():[];',{bindings:{step:ex[1],tick:ex[2]}});
  if(!calls)return null;
  const stage={rule:'ordinary-family-stage-v1',step:ex[1],stepBody:'()=>'+calls.ready+'()?'+calls.manual+'():[]',tick:ex[2],tickBody:'()=>'+calls.ready+'()?'+calls.automatic+'():[]'};
  let capture=null;try{capture=captureSource(source,body,source.slice(end,end+5500),{game:ns.game,cfg:ns.cfg});}catch{/* 捕获合同失败不牵连闪率 */}
  return Object.freeze({rng,stage,capture});
 }catch{return null;}
}
function roadRateRead(ns,p){
 try{
  if(!p||!boundStage(ns.Adventure,p.stage)||!roadRngRuntime(ns,p.rng))return null;
  const g=ns.Game,base=ns.CONFIG.SHINY_RATE,save=g.S;
  // 原生 rate 的闭包必须实际使用这个数值，而非同名读取字段（区间同时限制扫描成本）。
  if(typeof base!=='number'||base<=0||base>1)return null;
  const regions=Object.create(null);for(const row of ns.STORY?.REGIONS||[]){
   const key=row?.key;
   // 原生 STORY 末尾含 Alola/Galar/Paldea 等仅供 UI 展示的地区占位：无 key/dex/open。
   // 不让尚未开放的占位使六个实际地区全部失效；若占位新增业务字段则仍待核。
   if(key===undefined&&row&&Object.keys(row).every(k=>['name','gen','color'].includes(k))&&typeof row.name==='string'&&row.name.length>0&&typeof row.gen==='string'&&/^[IVXLCDM]{1,12}$/.test(row.gen)&&typeof row.color==='string'&&/^#[a-f0-9]{6}$/i.test(row.color))continue;
   if(typeof key!=='string'||!key||Object.hasOwn(regions,key))return null;
   const rate=g.shinyRate(key);if(rate!==base&&rate!==Math.min(1,base*2))return null;regions[key]=rate;
  }
  if(!Object.keys(regions).length||g.S!==save||ns.CONFIG.SHINY_RATE!==base)return null;
  return {base,regions,capture:captureRead(ns,p.capture)};
 }catch{return null;}
}
function eggOutcome(source){
 try{
  if(typeof source!=='string'||source.length>12000000)return null;
  const ex=exportsOf(source,['fixedRoll','eggRate','hatchEgg']);if(!ex)return null;
  const i=source.indexOf('.Game={get S(){return'),body=source.slice(Math.max(0,i-100000),i);
  const save=source.slice(i,i+160).match(/^\.Game=\{get S\(\)\{return ([\w$]+)\}/)?.[1];if(!save)return null;
  const nsStart=shape(source,'function(){const @config=@ns.CONFIG,@dex={};for(const @row of @ns.POKEDEX)@dex[@row.id]=@row;for(')||shape(source,'function(){const @config=@ns.CONFIG,@dex={};for(const @row of @ns.POKEDEX)@dex[@row.id]=@row,@config.BASE_STATS?.[@row.id]&&(@row.stats={...@row.stats,...@config.BASE_STATS[@row.id]});for(');if(!nsStart)return null;
  const rng=shape(body,EGG_RNG,{bindings:{save,rng:ex.fixedRoll}});if(!rng||!shape(body,'=132,@cfg=@config.PENSION,',{bindings:{cfg:rng.cfg,config:nsStart.config}}))return null;
  const pension=[...source.matchAll(/PENSION:\{[^]*?\},BERRY_BADGES:/g)];if(pension.length!==1||pension[0][0].length>16000||!pension[0][0].includes('SHINY_RATE:1/512,SHINY_PARENT_RATE:1/16,SHINY_PARENT_RATE_OLD:.1,SHINY_BERRY:"belue-berry",SHINY_BERRY_MULT:2,')||!pension[0][0].includes('SHINY_LOCK:[490]'))return null;
  const rateBindings={cfg:rng.cfg,base:rng.base,rate:ex.eggRate},supportRate=shape(body,EGG_RATE_SUPPORT,{bindings:rateBindings}),rate=shape(body,EGG_RATE,{bindings:rateBindings})||supportRate,
   outcome=shape(body,OUTCOME,{bindings:{cfg:rng.cfg,rng:rng.rng,hash:rng.hash,rate:ex.eggRate}});
  if(!rate||!outcome)return null;
  const start=body.lastIndexOf('function '+ex.hatchEgg+'('),end=body.indexOf('function ',start+9);
  if(start<0||end<0||end-start>10000||!shape(body.slice(start,end),HATCH,{bindings:{cfg:rng.cfg,result:outcome.result,ns:nsStart.ns}}))return null;
  const fStart=source.indexOf('.FORMS=function(){'),fEnd=source.indexOf('.CONFIG={',fStart);
  if(fStart<0||fEnd<=fStart||fEnd-fStart>100000)return null;
  const forms=source.slice(fStart,fEnd),exported=shape(forms,'return{LIST:@list,ids:@ids,isForm:@isForm,baseOf:@baseOf,eggOf:@entry=>@index[@entry]?.egg??null,hatchForm:@hatchForm,');
  const femaleExport=shape(forms,'femaleHere:@femaleHere,');if(!exported||!femaleExport)return null;
  const hatchForm=shape(forms,HATCH_FORM,{bindings:{ns:nsStart.ns,list:exported.list,hatchForm:exported.hatchForm}}),
   femaleForm=shape(forms,FEMALE_FORM,{bindings:{ns:nsStart.ns,list:exported.list,index:exported.index,femaleHere:femaleExport.femaleHere}});
  if(!hatchForm||!femaleForm)return null;
  const hatchBlock=body.slice(start,end),suffix=shape(hatchBlock,'}const @trade=@config.ONLINE_TRADE;',{bindings:{config:nsStart.config}});if(!suffix)return null;
  const tail='const '+suffix.trade+'='+nsStart.config+'.ONLINE_TRADE;';if(!hatchBlock.endsWith(tail))return null;
  return Object.freeze({save:'get S(){return '+save+'}',rng:render(ROLL_TEXT,rng),rate:render(supportRate?EGG_RATE_SUPPORT:EGG_RATE,rate).slice(('const '+rate.rate+'=').length,-1),...(supportRate?{supportRate:true}:{}),hatch:ex.hatchEgg,hatchText:hatchBlock.slice(0,-tail.length),hatchForm:render(HATCH_FORM,hatchForm),femaleHere:render(FEMALE_FORM,femaleForm).slice(render(FEMALE_FORM,femaleForm).indexOf('function '))});
 }catch{return null;}
}
function eggOutcomeRuntime(ns,p){
 try{const g=ns.Game,c=ns.CONFIG.PENSION,h=src(g.hatchEgg),d=Object.getOwnPropertyDescriptor(g,'S');
  if(!p||!d||d.set||src(d.get)!==p.save||src(g.fixedRoll)!==p.rng||src(g.eggRate)!==p.rate||name(g.hatchEgg)!==p.hatch||p.hatchText!==h||src(ns.FORMS.hatchForm)!==p.hatchForm||src(ns.FORMS.femaleHere)!==p.femaleHere||c.SHINY_RATE!==1/512||c.SHINY_PARENT_RATE!==1/16||c.SHINY_PARENT_RATE_OLD!==.1||c.SHINY_BERRY_MULT!==2||!Array.isArray(c.SHINY_LOCK)||c.SHINY_LOCK.length!==1||c.SHINY_LOCK[0]!==490)return false;
  // 同文不同闭包不是运行证明：核对当前训练家随机域以及合成蛋的实际无副作用概率。
  // 不读取真实蛋列表、不调用孵化或产蛋函数，不返回训练家标识。
  const save=g.S,t=save?.trainer,rng=g.fixedRoll,rate=g.eggRate;
  if(!t||!['string','number'].includes(typeof t.id)||!['string','number'].includes(typeof t.since)||!String(t.id)||!String(t.since))return false;
  for(const k of [0,17])for(const sub of [0,1])if(rng('egg',k,sub)!==seedHash(`${t.since}:${t.id}|egg|${k}|${sub}`))return false;
  for(const sp of [undefined,1,2])for(const bx of [undefined,1])for(const sd of p.supportRate?[undefined,1.03,1.3,1.6]:[undefined]){
   const egg=Object.freeze({id:1,reg:'kanto',sp,bx,sd}),expected=(sp===2?1/16:sp===1?.1:1/512)*(bx?2:1)*(sd||1);
   if(rate(egg)!==expected)return false;
  }
  return g.S===save&&g.fixedRoll===rng&&g.eggRate===rate;
 }catch{return false;}
}
function eggOutcomeRead(save,cfg,egg){
 try{
  const p=cfg?.PENSION,trainer=save?.trainer,sd=egg?.sd??1;
  if(egg?.sd!=null&&(!Array.isArray(p?.SUPPORTS?.eggs?.v)||p.SUPPORT!==2||!Number.isFinite(sd)||sd<1||sd>2))return null;
  if(cfg?.SOLO!==true||!trainer||!['string','number'].includes(typeof trainer.id)||!['string','number'].includes(typeof trainer.since)||
   !String(trainer.id)||!String(trainer.since)||String(trainer.id).length>128||String(trainer.since).length>128||
   !Number.isSafeInteger(egg?.k)||egg.k<0||p.SHINY_RATE!==1/512||p.SHINY_PARENT_RATE!==1/16||p.SHINY_PARENT_RATE_OLD!==.1||p.SHINY_BERRY_MULT!==2||
   !Array.isArray(p.SHINY_LOCK)||p.SHINY_LOCK.length!==1||p.SHINY_LOCK[0]!==490||p.SHINY_LOCK.includes(egg.id)||egg.sp!=null&&![1,2].includes(egg.sp)||egg.bx!=null&&egg.bx!==1)return null;
  const input=`${trainer.since}:${trainer.id}|egg|${egg.k}|0`;
  const roll=seedHash(input),
   rate=(egg.sp===2?p.SHINY_PARENT_RATE:egg.sp===1?p.SHINY_PARENT_RATE_OLD:p.SHINY_RATE)*(egg.bx?2:1)*sd;
  return roll<rate;
 }catch{return null;}
}
function egg(source){const result=eggDetails(source);return result?Object.freeze(result.exports):null;}
// 原生家族库存按实际背包分组；含培育、地下通道和交易暂存，不按已点亮图鉴计数。
// 读取前确认容器存在，避免触发原生惰性初始化。仅返回数量与家族编号，不返回个体身份。
const roadFamilyRoots=new WeakMap();
function roadFamilyStock(ns,save){
 try{
  const g=ns?.Game,regions=ns?.STORY?.REGIONS;
  if(g?.S!==save||!Array.isArray(save?.mons)||!Array.isArray(save?.pension?.mons)||!Array.isArray(regions)||
    !['famPool','famRoot','famPlaces','famFree','groupOf'].every(k=>typeof g[k]==='function'))return null;
  const refs=[g.DEX,g.famRoot,ns.FORMS,ns.EVOLUTIONS],memo=roadFamilyRoots.get(g);
  let roots=memo?.roots;
  if(!roots||refs.some((v,i)=>v!==memo.refs[i])){
   roots=Object.create(null);const ids=Object.keys(g.DEX||{});if(!ids.length||ids.length>10000)return null;
   for(const key of ids){const id=Number(key),head=g.famRoot(id);if(!Number.isSafeInteger(id)||id<1||!Number.isSafeInteger(head)||head<1)return null;roots[id]=head;}
   roadFamilyRoots.set(g,{refs,roots});
  }
  const groups=Object.create(null),byRegion=Object.create(null),recentWild=Object.create(null);
  for(const r of regions){
   if(!r?.key)continue;const group=g.groupOf(r.key);
   if(!['all','from','to'].includes(group))return null;
   byRegion[r.key]=group;if(Object.hasOwn(groups,group))continue;
   const pool=g.famPool(r.key,true);
   if(!Array.isArray(pool)||pool.length>10000){groups[group]=null;continue;}
   const indexed=new Map(),uids=new Set();
   for(const m of pool){
    if(!m?.shiny||typeof m.uid!=='string'||!m.uid||uids.has(m.uid)||!roots[m.id]){groups[group]=null;break;}
    uids.add(m.uid);const head=roots[m.id];if(!indexed.has(head))indexed.set(head,[]);indexed.get(head).push(m);
   }
   if(groups[group]===null)continue;
   const counts=Object.create(null),recent=Object.create(null);
   for(const [head,members] of indexed){
    const places=g.famPlaces(head),free=g.famFree(head,members),cap=g.famFree(head,[]);
    if(!Array.isArray(places)||!Number.isSafeInteger(free)||free<0||!Number.isSafeInteger(cap)||cap<1||free!==Math.max(0,cap-members.length)){counts[head]=null;continue;}
    counts[head]={owned:members.length,remaining:free};for(const m of members)if(Number.isSafeInteger(m.wk)&&m.wk>=0&&m.wk<save.wildN)recent[head]=Math.max(recent[head]??-1,m.wk);
   }
   groups[group]=counts;recentWild[group]=recent;
  }
  return g.S===save?{roots,byRegion,groups,recentWild}:null;
 }catch{return null;}
}
// 已审查原包 SHA-256: a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f
// 浏览器缓存不可读时的局部只读证据；仍逐项比较原生函数文本、随机种子、实时配置和数据。
const reviewedRoadProof={"roadRate":{"rng":{"save":"get S(){return l}","rng":"(o,z,Pe=0)=>Ur(`${Ji()}|${o}|${z}|${Pe}`)","next":"function Bi(){return Number.isFinite(l.wildN)||(l.wildN=Math.max(0,Math.floor(+l.stats?.battles||0))),l.wildN++}","rate":"o=>Math.min(1,a.SHINY_RATE*(ta(o)?2:1))","done":"ta","base":0.00048828125},"stage":{"rule":"ordinary-family-stage-v1","step":"Yr","stepBody":"()=>sr()?Wn():[]","tick":"kr","tickBody":"()=>sr()?Mr():[]"},"capture":{"prob":"function os(u){const S=n.DEX[u.mon.id],Je=G().battle?.rate??(S.legendary||S.mythical?a.LEGENDARY_CAPTURE_RATE:null),ft=(Je!=null?Je/255:S.captureRate*a.CAPTURE_BONUS/255)+Ga(u.mon),Ve=n.buffMult(\"capture\");return Math.min(a.CAPTURE_MAX*Ve,ft*Ve)}","ctx":"function Ha(u){return{mon:u,level:u.level}}","act":"function hn(u,S=!1,Je=null){const ft=js();if(!S&&G().capture.on&&(n.isDup(u,ft)||n.overRoom(u,ft))){const en=n.receive({uid:u.uid,id:u.id,level:u.level,xp:0,shiny:u.shiny},{home:ft,room:!0,rise:rn(),caught:!0});return n.S.stats.caught++,n.tally(\"caught\",en.mon.reg),{type:\"capture\",ball:null,shakes:3,success:!0,prob:1,isNew:!1,inTeam:!1,enemy:{id:u.id,level:u.level,shiny:u.shiny,uid:u.uid},candy:en.dup}}if(!S&&!Ds(u))return null;if(!n.hasRoom())return{type:\"captureSkip\",reason:e(\"Le PC est plein !\"),shiny:u.shiny};const Ve=Ha(u),ka=Je?.ball||xs(Ve);n.S.stats.throws++;const ua=Je?.prob??os(Ve),Na=Math.pow(ua,.25);let as=0;const fs=u.wk!=null&&!Je?pe(u.wk,\"wildcatch\"):bt;for(;as<4&&fs()<Na;)as++;const ks=as===4,ws={type:\"capture\",ball:ka,shakes:Math.min(3,as),success:ks,enemy:{id:u.id,level:u.level,shiny:u.shiny,uid:u.uid},prob:ua};if(ks){const en=G().nodes[G().node],h={uid:u.uid,id:u.id,level:u.level,xp:0,caughtAt:Date.now(),where:en?.where||en?.name,shiny:u.shiny};Number.isInteger(u.wk)&&(h.wk=u.wk);const f=n.receive(h,{home:ft,rise:rn(),caught:!0});ws.isNew=!!f.isNew,f.dup&&(ws.candy=f.dup),ws.inTeam=n.S.team.includes(h.uid),ws.where=h.where,ws.ch=G().chapter,n.S.stats.caught++,n.tally(\"caught\",h.reg);const m=G().battle;h.shiny&&m?.kind===\"wild\"&&!m.roam&&!m.megaRaid&&n.S.stats.shinyMet>(n.S.stats.shinyGot||0)&&(n.S.stats.shinyGot=(n.S.stats.shinyGot||0)+1),(h.shiny||n.isLegend(h.id))&&t.Cloud?.rush()}return ws}","buff":"(o,z=Aa())=>{const Pe=l.buffs?.[o];return Pe&&Pe.until>z&&a.BUFF_BERRIES[Pe.key]&&!(Pe.side===\"from\"&&l.link?.side===\"to\")?Pe:null}","mult":"o=>{const z=Ms(o);return z?a.BUFF_BERRIES[z.key].mult:1}"}},"roadStage":{"rule":"ordinary-family-stage-v1","step":"Yr","stepBody":"()=>sr()?Wn():[]","tick":"kr","tickBody":"()=>sr()?Mr():[]"},"roadHabitat":{"key":"M","keyBody":"u=>u?.habitat?u.habitat:u?.areas?.length?`${u.name}|${u.areas.join(\"+\")}`:u?.species?.length?`${u.name}|species`:null","zone":"ke","zoneBody":"function ke(u,S=G().chapter,Je=!1,ft=null,Ve=!1,ka=!1){const ua=at(u),Na=!ua&&u?.special&&u.pool&&u.pool.filter(h=>!h.when||h.when.some(f=>_e(u).has(f)));let as=ua?Tt(ua,u,S,ft):Na?.length?Na.map(h=>({...h,when:void 0})):u&&x(u)||(u&&u.areas?D(u.areas,S,u.lv):[]),fs=[];as.some(h=>h.w>0)?(!ua&&!Na?.length&&(as=b(as,u,S)),fs=Je?as.filter(h=>h.off):[],as=as.filter(h=>!h.off)):as=d(S),ka&&(as=Q(as,S));const ks=as.reduce((h,f)=>h+f.w,0)||1,ws={};for(const h of as){const f=ws[h.id]||(ws[h.id]={id:h.id,w:0,min:h.min,max:h.max,when:h.when});h.when||(f.when=void 0),f.w+=h.w,f.min=Math.min(f.min,h.min),f.max=Math.max(f.max,h.max)}if(Ve&&!u?.event)for(const h of Object.values(ws)){const f=$e(h.id,h.max,S),m=ka?ee(f):H(f,!0);if(m.length<2)continue;const g=h.w;for(const{id:w,p:v}of m){const $=ws[w]||(ws[w]={id:w,w:0,min:h.min,max:h.max,when:h.when,evolved:!0});w===h.id?$.w-=g*(1-v):($.w+=g*v,$.min=Math.min($.min,h.min),$.max=Math.max($.max,h.max))}}const en=Object.values(ws).filter(h=>h.w>1e-9).map(h=>({...h,id:t.FORMS?.vivillonHere?.(h.id)??h.id,pct:h.w/ks,on:!0,boost:ka&&He(h.id)>1})).sort((h,f)=>f.pct-h.pct);for(const h of fs){const f=h.wOn/(ks+h.wOn),m=Ve&&!u?.event?H($e(h.id,h.max,S),!0):[{id:h.id,p:1}];for(const g of m)!ws[g.id]&&!en.some(w=>w.id===g.id)&&en.push({id:g.id,min:h.min,max:h.max,when:h.when,on:!1,pct:f*g.p,evolved:g.id!==h.id||void 0})}return en}"},"roadRngRead":{"save":"get S(){return l}","rng":"(o,z,Pe=0)=>Ur(`${Ji()}|${o}|${z}|${Pe}`)","next":"function Bi(){return Number.isFinite(l.wildN)||(l.wildN=Math.max(0,Math.floor(+l.stats?.battles||0))),l.wildN++}","rate":"o=>Math.min(1,a.SHINY_RATE*(ta(o)?2:1))","done":"ta","base":0.00048828125}};
// 已审查原包 SHA-256: 279cf4daccc126b521cc522d9eab0b46a28fc6f61db3fe986e8ccc383f02138b
const reviewedRoad640={"roadRate":{"rng":{"save":"get S(){return E}","rng":"(M,B,i=0)=>Sl(`${Bl()}|${M}|${B}|${i}`)","next":"function Xl(){return Number.isFinite(E.wildN)||(E.wildN=Math.max(0,Math.floor(+E.stats?.battles||0))),E.wildN++}","rate":"M=>Math.min(1,n.SHINY_RATE*(Xs(M)?2:1))","done":"Xs","base":0.00048828125},"stage":{"rule":"ordinary-family-stage-v1","step":"Oi","stepBody":"()=>Fl()?Uo():[]","tick":"gi","tickBody":"()=>Fl()?Fi():[]"},"capture":{"prob":"function Lr(R){const K=S.DEX[R.mon.id],nt=I().battle?.rate??(K.legendary||K.mythical?n.LEGENDARY_CAPTURE_RATE:null),Ht=(nt!=null?nt/255:K.captureRate*n.CAPTURE_BONUS/255)+dr(R.mon),Et=S.buffMult(\"capture\");return Math.min(n.CAPTURE_MAX*Et,Ht*Et)}","ctx":"function nr(R){return{mon:R,level:R.level}}","act":"function Ri(R,K=!1,nt=null){const Ht=bi();if(!K&&I().capture.on&&(S.isDup(R,Ht)||S.overRoom(R,Ht))){const qs=S.receive({uid:R.uid,id:R.id,level:R.level,xp:0,shiny:R.shiny},{home:Ht,room:!0,rise:ci(),caught:!0});return S.S.stats.caught++,S.tally(\"caught\",qs.mon.reg),{type:\"capture\",ball:null,shakes:3,success:!0,prob:1,isNew:!1,inTeam:!1,enemy:{id:R.id,level:R.level,shiny:R.shiny,uid:R.uid},candy:qs.dup}}if(!K&&!Ii(R))return null;if(!S.hasRoom())return{type:\"captureSkip\",reason:e(\"Le PC est plein !\"),shiny:R.shiny};const Et=nr(R),Ea=nt?.ball||Vr(Et);S.S.stats.throws++;const Ga=nt?.prob??Lr(Et),Oa=Math.pow(Ga,.25);let vn=0;const Cn=R.wk!=null&&!nt?Re(R.wk,\"wildcatch\"):K||I().battle?.kind===\"static\"?Re(S.S.bossN=(+S.S.bossN||0)+1,\"bosscatch\"):jt;for(;vn<4&&Cn()<Oa;)vn++;const os=vn===4,fs={type:\"capture\",ball:Ea,shakes:Math.min(3,vn),success:os,enemy:{id:R.id,level:R.level,shiny:R.shiny,uid:R.uid},prob:Ga};if(os){const qs=I().nodes[I().node],Ka={uid:R.uid,id:R.id,level:R.level,xp:0,caughtAt:Date.now(),where:qs?.where||qs?.name,shiny:R.shiny};Number.isInteger(R.wk)&&(Ka.wk=R.wk);const no=S.receive(Ka,{home:Ht,rise:ci(),caught:!0});fs.isNew=!!no.isNew,no.dup&&(fs.candy=no.dup),fs.inTeam=S.S.team.includes(Ka.uid),fs.where=Ka.where,fs.ch=I().chapter,S.S.stats.caught++,S.tally(\"caught\",Ka.reg);const Jo=I().battle;Ka.shiny&&Jo?.kind===\"wild\"&&!Jo.roam&&!Jo.megaRaid&&S.S.stats.shinyMet>(S.S.stats.shinyGot||0)&&(S.S.stats.shinyGot=(S.S.stats.shinyGot||0)+1),(Ka.shiny||S.isLegend(Ka.id))&&t.Cloud?.rush()}return fs}","buff":"(M,B=Pe())=>{const i=E.buffs?.[M];return i&&i.until>B&&n.BUFF_BERRIES[i.key]&&!(i.side===\"from\"&&E.link?.side===\"to\")?i:null}","mult":"M=>{const B=xt(M);return B?n.BUFF_BERRIES[B.key].mult:1}"}},"roadStage":{"rule":"ordinary-family-stage-v1","step":"Oi","stepBody":"()=>Fl()?Uo():[]","tick":"gi","tickBody":"()=>Fl()?Fi():[]"},"roadHabitat":{"key":"w","keyBody":"R=>R?.habitat?R.habitat:R?.areas?.length?`${R.name}|${R.areas.join(\"+\")}`:R?.species?.length?`${R.name}|species`:null","zone":"ie","zoneBody":"function ie(R,K=I().chapter,nt=!1,Ht=null,Et=!1,Ea=!1){const Ga=Ie(R),Oa=!Ga&&R?.special&&R.pool&&R.pool.filter(Ka=>!Ka.when||Ka.when.some(no=>xe(R).has(no)));let vn=Ga?Je(Ga,R,K,Ht):Oa?.length?Oa.map(Ka=>({...Ka,when:void 0})):R&&D(R)||(R&&R.areas?L(R.areas,K,R.lv):[]),Cn=[];vn.some(Ka=>Ka.w>0)?(!Ga&&!Oa?.length&&(vn=A(vn,R,K)),Cn=nt?vn.filter(Ka=>Ka.off):[],vn=vn.filter(Ka=>!Ka.off)):vn=H(K),Ea&&(vn=Ve(vn,K));const os=vn.reduce((Ka,no)=>Ka+no.w,0)||1,fs={};for(const Ka of vn){const no=fs[Ka.id]||(fs[Ka.id]={id:Ka.id,w:0,min:Ka.min,max:Ka.max,when:Ka.when});Ka.when||(no.when=void 0),no.w+=Ka.w,no.min=Math.min(no.min,Ka.min),no.max=Math.max(no.max,Ka.max)}if(Et&&!R?.event)for(const Ka of Object.values(fs)){const no=ye(Ka.id,Ka.max,K),Jo=Ea?Y(no):pe(no,!0);if(Jo.length<2)continue;const Po=Ka.w;for(const{id:Rr,p:xs}of Jo){const wo=fs[Rr]||(fs[Rr]={id:Rr,w:0,min:Ka.min,max:Ka.max,when:Ka.when,evolved:!0});Rr===Ka.id?wo.w-=Po*(1-xs):(wo.w+=Po*xs,wo.min=Math.min(wo.min,Ka.min),wo.max=Math.max(wo.max,Ka.max))}}const qs=Object.values(fs).filter(Ka=>Ka.w>1e-9).map(Ka=>({...Ka,id:t.FORMS?.vivillonHere?.(Ka.id)??Ka.id,pct:Ka.w/os,on:!0,boost:Ea&&pt(Ka.id)>1})).sort((Ka,no)=>no.pct-Ka.pct);for(const Ka of Cn){const no=Ka.wOn/(os+Ka.wOn),Jo=Et&&!R?.event?pe(ye(Ka.id,Ka.max,K),!0):[{id:Ka.id,p:1}];for(const Po of Jo)!fs[Po.id]&&!qs.some(Rr=>Rr.id===Po.id)&&qs.push({id:Po.id,min:Ka.min,max:Ka.max,when:Ka.when,on:!1,pct:no*Po.p,evolved:Po.id!==Ka.id||void 0})}return qs}"},"roadRngRead":{"save":"get S(){return E}","rng":"(M,B,i=0)=>Sl(`${Bl()}|${M}|${B}|${i}`)","next":"function Xl(){return Number.isFinite(E.wildN)||(E.wildN=Math.max(0,Math.floor(+E.stats?.battles||0))),E.wildN++}","rate":"M=>Math.min(1,n.SHINY_RATE*(Xs(M)?2:1))","done":"Xs","base":0.00048828125}};
// 已审查原包 SHA-256: 95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336
const reviewedRoad640Hotfix={"roadRate":{"rng":{"save":"get S(){return E}","rng":"(n,m,L=0)=>nl(`${Rc()}|${n}|${m}|${L}`)","next":"function Ll(){return Number.isFinite(E.wildN)||(E.wildN=Math.max(0,Math.floor(+E.stats?.battles||0))),E.wildN++}","rate":"n=>Math.min(1,s.SHINY_RATE*(js(n)?2:1))","done":"js","base":0.00048828125},"stage":{"rule":"ordinary-family-stage-v1","step":"Oi","stepBody":"()=>Al()?Ao():[]","tick":"bi","tickBody":"()=>Al()?Fi():[]"},"capture":{"prob":"function fi(R){const U=S.DEX[R.mon.id],ot=O().battle?.rate??(U.legendary||U.mythical?s.LEGENDARY_CAPTURE_RATE:null),Ut=(ot!=null?ot/255:U.captureRate*s.CAPTURE_BONUS/255)+ii(R.mon),Pt=S.buffMult(\"capture\");return Math.min(s.CAPTURE_MAX*Pt,Ut*Pt)}","ctx":"function ei(R){return{mon:R,level:R.level}}","act":"function qr(R,U=!1,ot=null){const Ut=xr();if(!U&&O().capture.on&&(S.isDup(R,Ut)||S.overRoom(R,Ut))){const Ds=S.receive({uid:R.uid,id:R.id,level:R.level,xp:0,shiny:R.shiny},{home:Ut,room:!0,rise:zr(),caught:!0});return S.S.stats.caught++,S.tally(\"caught\",Ds.mon.reg),{type:\"capture\",ball:null,shakes:3,success:!0,prob:1,isNew:!1,inTeam:!1,enemy:{id:R.id,level:R.level,shiny:R.shiny,uid:R.uid},candy:Ds.dup}}if(!U&&!kr(R))return null;if(!S.hasRoom())return{type:\"captureSkip\",reason:e(\"Le PC est plein !\"),shiny:R.shiny};const Pt=ei(R),Ea=ot?.ball||Ri(Pt);S.S.stats.throws++;const Da=ot?.prob??fi(Pt),Oa=Math.pow(Da,.25);let kn=0;const Tn=R.wk!=null&&!ot?Se(R.wk,\"wildcatch\"):U||O().battle?.kind===\"static\"?Se(S.S.bossN=(+S.S.bossN||0)+1,\"bosscatch\"):qt;for(;kn<4&&Tn()<Oa;)kn++;const ts=kn===4,cs={type:\"capture\",ball:Ea,shakes:Math.min(3,kn),success:ts,enemy:{id:R.id,level:R.level,shiny:R.shiny,uid:R.uid},prob:Da};if(ts){const Ds=O().nodes[O().node],Xa={uid:R.uid,id:R.id,level:R.level,xp:0,caughtAt:Date.now(),where:Ds?.where||Ds?.name,shiny:R.shiny};Number.isInteger(R.wk)&&(Xa.wk=R.wk);const eo=S.receive(Xa,{home:Ut,rise:zr(),caught:!0});cs.isNew=!!eo.isNew,eo.dup&&(cs.candy=eo.dup),cs.inTeam=S.S.team.includes(Xa.uid),cs.where=Xa.where,cs.ch=O().chapter,S.S.stats.caught++,S.tally(\"caught\",Xa.reg);const _o=O().battle;Xa.shiny&&_o?.kind===\"wild\"&&!_o.roam&&!_o.megaRaid&&S.S.stats.shinyMet>(S.S.stats.shinyGot||0)&&(S.S.stats.shinyGot=(S.S.stats.shinyGot||0)+1),(Xa.shiny||S.isLegend(Xa.id))&&t.Cloud?.rush()}return cs}","buff":"(n,m=Ie())=>{const L=E.buffs?.[n];return L&&L.until>m&&s.BUFF_BERRIES[L.key]&&!(L.side===\"from\"&&E.link?.side===\"to\")?L:null}","mult":"n=>{const m=Rt(n);return m?s.BUFF_BERRIES[m.key].mult:1}"}},"roadStage":{"rule":"ordinary-family-stage-v1","step":"Oi","stepBody":"()=>Al()?Ao():[]","tick":"bi","tickBody":"()=>Al()?Fi():[]"},"roadHabitat":{"key":"k","keyBody":"R=>R?.habitat?R.habitat:R?.areas?.length?`${R.name}|${R.areas.join(\"+\")}`:R?.species?.length?`${R.name}|species`:null","zone":"oe","zoneBody":"function oe(R,U=O().chapter,ot=!1,Ut=null,Pt=!1,Ea=!1){const Da=Oe(R),Oa=!Da&&R?.special&&R.pool&&R.pool.filter(Xa=>!Xa.when||Xa.when.some(eo=>Le(R).has(eo)));let kn=Da?at(Da,R,U,Ut):Oa?.length?Oa.map(Xa=>({...Xa,when:void 0})):R&&Z(R)||(R&&R.areas?I(R.areas,U,R.lv):[]),Tn=[];kn.some(Xa=>Xa.w>0)?(!Da&&!Oa?.length&&(kn=q(kn,R,U)),Tn=ot?kn.filter(Xa=>Xa.off):[],kn=kn.filter(Xa=>!Xa.off)):kn=F(U),Ea&&(kn=Be(kn,U));const ts=kn.reduce((Xa,eo)=>Xa+eo.w,0)||1,cs={};for(const Xa of kn){const eo=cs[Xa.id]||(cs[Xa.id]={id:Xa.id,w:0,min:Xa.min,max:Xa.max,when:Xa.when});Xa.when||(eo.when=void 0),eo.w+=Xa.w,eo.min=Math.min(eo.min,Xa.min),eo.max=Math.max(eo.max,Xa.max)}if(Pt&&!R?.event)for(const Xa of Object.values(cs)){const eo=ke(Xa.id,Xa.max,U),_o=Ea?z(eo):ue(eo,!0);if(_o.length<2)continue;const Mo=Xa.w;for(const{id:Or,p:ms}of _o){const ho=cs[Or]||(cs[Or]={id:Or,w:0,min:Xa.min,max:Xa.max,when:Xa.when,evolved:!0});Or===Xa.id?ho.w-=Mo*(1-ms):(ho.w+=Mo*ms,ho.min=Math.min(ho.min,Xa.min),ho.max=Math.max(ho.max,Xa.max))}}const Ds=Object.values(cs).filter(Xa=>Xa.w>1e-9).map(Xa=>({...Xa,id:t.FORMS?.vivillonHere?.(Xa.id)??Xa.id,pct:Xa.w/ts,on:!0,boost:Ea&&ht(Xa.id)>1})).sort((Xa,eo)=>eo.pct-Xa.pct);for(const Xa of Tn){const eo=Xa.wOn/(ts+Xa.wOn),_o=Pt&&!R?.event?ue(ke(Xa.id,Xa.max,U),!0):[{id:Xa.id,p:1}];for(const Mo of _o)!cs[Mo.id]&&!Ds.some(Or=>Or.id===Mo.id)&&Ds.push({id:Mo.id,min:Xa.min,max:Xa.max,when:Xa.when,on:!1,pct:eo*Mo.p,evolved:Mo.id!==Xa.id||void 0})}return Ds}"},"roadRngRead":{"save":"get S(){return E}","rng":"(n,m,L=0)=>nl(`${Rc()}|${n}|${m}|${L}`)","next":"function Ll(){return Number.isFinite(E.wildN)||(E.wildN=Math.max(0,Math.floor(+E.stats?.battles||0))),E.wildN++}","rate":"n=>Math.min(1,s.SHINY_RATE*(js(n)?2:1))","done":"js","base":0.00048828125}};
// 已审查原包 SHA-256: b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9
const reviewedRoadDaily={"roadRate":{"rng":{"save":"get S(){return O}","rng":"(s,y,I=0)=>zi(`${ql()}|${s}|${y}|${I}`)","next":"function Dl(){return Number.isFinite(O.wildN)||(O.wildN=Math.max(0,Math.floor(+O.stats?.battles||0))),O.wildN++}","rate":"s=>Math.min(1,n.SHINY_RATE*(ws(s)?2:1))","done":"ws","base":0.00048828125},"stage":{"rule":"ordinary-family-stage-v1","step":"Ni","stepBody":"()=>yl()?Ro():[]","tick":"ii","tickBody":"()=>yl()?ji():[]"},"capture":{"prob":"function Nr(E){const j=R.DEX[E.mon.id],dt=$().battle?.rate??(j.legendary||j.mythical?n.LEGENDARY_CAPTURE_RATE:null),Ut=(dt!=null?dt/255:j.captureRate*n.CAPTURE_BONUS/255)+mr(E.mon),Lt=R.buffMult(\"capture\");return Math.min(n.CAPTURE_MAX*Lt,Ut*Lt)}","ctx":"function Go(E){return{mon:E,level:E.level}}","act":"function fi(E,j=!1,dt=null){const Ut=si();if(!j&&$().capture.on&&(R.isDup(E,Ut)||R.overRoom(E,Ut))){const Ns=R.receive({uid:E.uid,id:E.id,level:E.level,xp:0,shiny:E.shiny},{home:Ut,room:!0,rise:Jr(),caught:!0});return R.S.stats.caught++,R.tally(\"caught\",Ns.mon.reg),{type:\"capture\",ball:null,shakes:3,success:!0,prob:1,isNew:!1,inTeam:!1,enemy:{id:E.id,level:E.level,shiny:E.shiny,uid:E.uid},candy:Ns.dup}}if(!j&&!ni(E))return null;if(!R.hasRoom())return{type:\"captureSkip\",reason:e(\"Le PC est plein !\"),shiny:E.shiny};const Lt=Go(E),Ma=dt?.ball||Zr(Lt);R.S.stats.throws++;const qa=dt?.prob??Nr(Lt),$a=Math.pow(qa,.25);let vn=0;const An=E.wk!=null&&!dt?Ee(E.wk,\"wildcatch\"):j||$().battle?.kind===\"static\"?Ee(R.S.bossN=(+R.S.bossN||0)+1,\"bosscatch\"):jt;for(;vn<4&&An()<$a;)vn++;const es=vn===4,ds={type:\"capture\",ball:Ma,shakes:Math.min(3,vn),success:es,enemy:{id:E.id,level:E.level,shiny:E.shiny,uid:E.uid},prob:qa};if(es){const Ns=$().nodes[$().node],ja={uid:E.uid,id:E.id,level:E.level,xp:0,caughtAt:Date.now(),where:Ns?.where||Ns?.name,shiny:E.shiny};Number.isInteger(E.wk)&&(ja.wk=E.wk);const Qs=R.receive(ja,{home:Ut,rise:Jr(),caught:!0});ds.isNew=!!Qs.isNew,Qs.dup&&(ds.candy=Qs.dup),ds.inTeam=R.S.team.includes(ja.uid),ds.where=ja.where,ds.ch=$().chapter,R.S.stats.caught++,R.tally(\"caught\",ja.reg);const Uo=$().battle;ja.shiny&&Uo?.kind===\"wild\"&&!Uo.roam&&!Uo.megaRaid&&R.S.stats.shinyMet>(R.S.stats.shinyGot||0)&&(R.S.stats.shinyGot=(R.S.stats.shinyGot||0)+1),(ja.shiny||R.isLegend(ja.id))&&a.Cloud?.rush()}return ds}","buff":"(s,y=Pe())=>{const I=O.buffs?.[s];return I&&I.until>y&&n.BUFF_BERRIES[I.key]&&!(I.side===\"from\"&&O.link?.side===\"to\")?I:null}","mult":"s=>{const y=xt(s);return y?n.BUFF_BERRIES[y.key].mult:1}"}},"roadStage":{"rule":"ordinary-family-stage-v1","step":"Ni","stepBody":"()=>yl()?Ro():[]","tick":"ii","tickBody":"()=>yl()?ji():[]"},"roadHabitat":{"key":"b","keyBody":"E=>E?.habitat?E.habitat:E?.areas?.length?`${E.name}|${E.areas.join(\"+\")}`:E?.species?.length?`${E.name}|species`:null","zone":"ue","zoneBody":"function ue(E,j=$().chapter,dt=!1,Ut=null,Lt=!1,Ma=!1){const qa=Me(E),$a=!qa&&E?.special&&E.pool&&E.pool.filter(ja=>!ja.when||ja.when.some(Qs=>Oe(E).has(Qs)));let vn=qa?et(qa,E,j,Ut):$a?.length?$a.map(ja=>({...ja,when:void 0})):E&&ee(E)||(E&&E.areas?L(E.areas,j,E.lv):[]),An=[];vn.some(ja=>ja.w>0)?(!qa&&!$a?.length&&(vn=V(vn,E,j)),An=dt?vn.filter(ja=>ja.off):[],vn=vn.filter(ja=>!ja.off)):vn=K(j),Ma&&(vn=Qe(vn,j));const es=vn.reduce((ja,Qs)=>ja+Qs.w,0)||1,ds={};for(const ja of vn){const Qs=ds[ja.id]||(ds[ja.id]={id:ja.id,w:0,min:ja.min,max:ja.max,when:ja.when});ja.when||(Qs.when=void 0),Qs.w+=ja.w,Qs.min=Math.min(Qs.min,ja.min),Qs.max=Math.max(Qs.max,ja.max)}if(Lt&&!E?.event)for(const ja of Object.values(ds)){const Qs=ke(ja.id,ja.max,j),Uo=Ma?B(Qs):he(Qs,!0);if(Uo.length<2)continue;const go=ja.w;for(const{id:pr,p:Or}of Uo){const $r=ds[pr]||(ds[pr]={id:pr,w:0,min:ja.min,max:ja.max,when:ja.when,evolved:!0});pr===ja.id?$r.w-=go*(1-Or):($r.w+=go*Or,$r.min=Math.min($r.min,ja.min),$r.max=Math.max($r.max,ja.max))}}const Ns=Object.values(ds).filter(ja=>ja.w>1e-9).map(ja=>({...ja,id:a.FORMS?.vivillonHere?.(ja.id)??ja.id,pct:ja.w/es,on:!0,boost:Ma&&kt(ja.id)>1})).sort((ja,Qs)=>Qs.pct-ja.pct);for(const ja of An){const Qs=ja.wOn/(es+ja.wOn),Uo=Lt&&!E?.event?he(ke(ja.id,ja.max,j),!0):[{id:ja.id,p:1}];for(const go of Uo)!ds[go.id]&&!Ns.some(pr=>pr.id===go.id)&&Ns.push({id:go.id,min:ja.min,max:ja.max,when:ja.when,on:!1,pct:Qs*go.p,evolved:go.id!==ja.id||void 0})}return Ns}"},"roadRngRead":{"save":"get S(){return O}","rng":"(s,y,I=0)=>zi(`${ql()}|${s}|${y}|${I}`)","next":"function Dl(){return Number.isFinite(O.wildN)||(O.wildN=Math.max(0,Math.floor(+O.stats?.battles||0))),O.wildN++}","rate":"s=>Math.min(1,n.SHINY_RATE*(ws(s)?2:1))","done":"ws","base":0.00048828125}};
// 0.6.42 已审查原包的只读路线证明，缓存缺失时仍核验运行函数。
const reviewedRoad642={"roadRate":{"rng":{"save":"get S(){return P}","rng":"(s,d,M=0)=>ec(`${Vl()}|${s}|${d}|${M}`)","next":"function Kl(){return Number.isFinite(P.wildN)||(P.wildN=Math.max(0,Math.floor(+P.stats?.battles||0))),P.wildN++}","rate":"s=>Math.min(1,n.SHINY_RATE*(Es(s)?2:1))","done":"Es","base":0.00048828125},"stage":{"rule":"ordinary-family-stage-v1","step":"ti","stepBody":"()=>Oo()?qa():[]","tick":"jr","tickBody":"()=>Oo()?Si():[]"},"capture":{"prob":"function In(R){const Y=$.DEX[R.mon.id],xt=O().battle?.rate??(Y.legendary||Y.mythical?n.LEGENDARY_CAPTURE_RATE:null),Ot=(xt!=null?xt/255:Y.captureRate*n.CAPTURE_BONUS/255)+Un(R.mon),Ct=$.buffMult(\"capture\");return Math.min(n.CAPTURE_MAX*Ct,Ot*Ct)}","ctx":"function is(R){return{mon:R,level:R.level}}","act":"function Vs(R,Y=!1,xt=null){const Ot=po();if(!Y&&O().capture.on&&($.isDup(R,Ot)||$.overRoom(R,Ot))){const ds=$.receive({uid:R.uid,id:R.id,level:R.level,xp:0,shiny:R.shiny},{home:Ot,room:!0,rise:Io(),caught:!0});return $.S.stats.caught++,$.tally(\"caught\",ds.mon.reg),{type:\"capture\",ball:null,shakes:3,success:!0,prob:1,isNew:!1,inTeam:!1,enemy:{id:R.id,level:R.level,shiny:R.shiny,uid:R.uid},candy:ds.dup}}if(!Y&&!qs(R))return null;if(!$.hasRoom())return{type:\"captureSkip\",reason:e(\"Le PC est plein !\"),shiny:R.shiny};const Ct=is(R),Ya=xt?.ball||Qs(Ct);$.S.stats.throws++;const Sa=xt?.prob??In(Ct),bn=Math.pow(Sa,.25);let Gn=0;const ns=R.wk!=null&&!xt?ue(R.wk,\"wildcatch\"):Y||O().battle?.kind===\"static\"?ue($.S.bossN=(+$.S.bossN||0)+1,\"bosscatch\"):_t;for(;Gn<4&&ns()<bn;)Gn++;const Os=Gn===4,ws={type:\"capture\",ball:Ya,shakes:Math.min(3,Gn),success:Os,enemy:{id:R.id,level:R.level,shiny:R.shiny,uid:R.uid},prob:Sa};if(Os){const ds=O().nodes[O().node],ln={uid:R.uid,id:R.id,level:R.level,xp:0,caughtAt:Date.now(),where:ds?.where||ds?.name,shiny:R.shiny};Number.isInteger(R.wk)&&(ln.wk=R.wk);const Hn=$.receive(ln,{home:Ot,rise:Io(),caught:!0});ws.isNew=!!Hn.isNew,Hn.dup&&(ws.candy=Hn.dup),ws.inTeam=$.S.team.includes(ln.uid),ws.where=ln.where,ws.ch=O().chapter,$.S.stats.caught++,$.tally(\"caught\",ln.reg);const ps=O().battle;ln.shiny&&ps?.kind===\"wild\"&&!ps.roam&&!ps.megaRaid&&$.S.stats.shinyMet>($.S.stats.shinyGot||0)&&($.S.stats.shinyGot=($.S.stats.shinyGot||0)+1),(ln.shiny||$.isLegend(ln.id))&&a.Cloud?.rush()}return ws}","buff":"(s,d=Ma())=>{const M=P.buffs?.[s];return M&&M.until>d&&n.BUFF_BERRIES[M.key]?M:null}","mult":"s=>{const d=Za(s);return d?n.BUFF_BERRIES[d.key].mult:1}"}},"roadStage":{"rule":"ordinary-family-stage-v1","step":"ti","stepBody":"()=>Oo()?qa():[]","tick":"jr","tickBody":"()=>Oo()?Si():[]"},"roadHabitat":{"key":"b","keyBody":"R=>R?.habitat?R.habitat:R?.areas?.length?`${R.name}|${R.areas.join(\"+\")}`:R?.species?.length?`${R.name}|species`:null","zone":"me","zoneBody":"function me(R,Y=O().chapter,xt=!1,Ot=null,Ct=!1,Ya=!1){const Sa=ce(R),bn=!Sa&&R?.special&&R.pool&&R.pool.filter(ln=>!ln.when||ln.when.some(Hn=>we(R).has(Hn)));let Gn=Sa?Ye(Sa,R,Y,Ot):bn?.length?bn.map(ln=>({...ln,when:void 0})):R&&W(R)||(R&&R.areas?L(R.areas,Y,R.lv):[]),ns=[];Gn.some(ln=>ln.w>0)?(!Sa&&!bn?.length&&(Gn=H(Gn,R,Y)),ns=xt?Gn.filter(ln=>ln.off):[],Gn=Gn.filter(ln=>!ln.off)):Gn=Z(Y),Ya&&(Gn=Pe(Gn,Y));const Os=Gn.reduce((ln,Hn)=>ln+Hn.w,0)||1,ws={};for(const ln of Gn){const Hn=ws[ln.id]||(ws[ln.id]={id:ln.id,w:0,min:ln.min,max:ln.max,when:ln.when});ln.when||(Hn.when=void 0),Hn.w+=ln.w,Hn.min=Math.min(Hn.min,ln.min),Hn.max=Math.max(Hn.max,ln.max)}if(Ct&&!R?.event)for(const ln of Object.values(ws)){const Hn=Lt(ln.id,ln.max,Y),ps=Ya?st(Hn):be(Hn,!0);if(ps.length<2)continue;const k=ln.w;for(const{id:Ee,p:St}of ps){const Vt=ws[Ee]||(ws[Ee]={id:Ee,w:0,min:ln.min,max:ln.max,when:ln.when,evolved:!0});Ee===ln.id?Vt.w-=k*(1-St):(Vt.w+=k*St,Vt.min=Math.min(Vt.min,ln.min),Vt.max=Math.max(Vt.max,ln.max))}}const ds=Object.values(ws).filter(ln=>ln.w>1e-9).map(ln=>({...ln,id:a.FORMS?.vivillonHere?.(ln.id)??ln.id,pct:ln.w/Os,on:!0,boost:Ya&&gt(ln.id)>1})).sort((ln,Hn)=>Hn.pct-ln.pct);for(const ln of ns){const Hn=ln.wOn/(Os+ln.wOn),ps=Ct&&!R?.event?be(Lt(ln.id,ln.max,Y),!0):[{id:ln.id,p:1}];for(const k of ps)!ws[k.id]&&!ds.some(Ee=>Ee.id===k.id)&&ds.push({id:k.id,min:ln.min,max:ln.max,when:ln.when,on:!1,pct:Hn*k.p,evolved:k.id!==ln.id||void 0})}return ds}"},"roadRngRead":{"save":"get S(){return P}","rng":"(s,d,M=0)=>ec(`${Vl()}|${s}|${d}|${M}`)","next":"function Kl(){return Number.isFinite(P.wildN)||(P.wildN=Math.max(0,Math.floor(+P.stats?.battles||0))),P.wildN++}","rate":"s=>Math.min(1,n.SHINY_RATE*(Es(s)?2:1))","done":"Es","base":0.00048828125}};
const reviewedRoad642Hotfix={"roadRate":{"rng":{"save":"get S(){return P}","rng":"(s,c,M=0)=>tc(`${Ul()}|${s}|${c}|${M}`)","next":"function ac(){return Number.isFinite(P.wildN)||(P.wildN=Math.max(0,Math.floor(+P.stats?.battles||0))),P.wildN++}","rate":"s=>Math.min(1,n.SHINY_RATE*(Ds(s)?2:1))","done":"Ds","base":0.00048828125},"stage":{"rule":"ordinary-family-stage-v1","step":"vi","stepBody":"()=>Lo()?za():[]","tick":"Pr","tickBody":"()=>Lo()?Ri():[]"},"capture":{"prob":"function _n(R){const X=$.DEX[R.mon.id],xt=A().battle?.rate??(X.legendary||X.mythical?n.LEGENDARY_CAPTURE_RATE:null),At=(xt!=null?xt/255:X.captureRate*n.CAPTURE_BONUS/255)+Hn(R.mon),It=$.buffMult(\"capture\");return Math.min(n.CAPTURE_MAX*It,At*It)}","ctx":"function fs(R){return{mon:R,level:R.level}}","act":"function Vs(R,X=!1,xt=null){const At=fo();if(!X&&A().capture.on&&($.isDup(R,At)||$.overRoom(R,At))){const gs=$.receive({uid:R.uid,id:R.id,level:R.level,xp:0,shiny:R.shiny},{home:At,room:!0,rise:Co(),caught:!0});return $.S.stats.caught++,$.tally(\"caught\",gs.mon.reg),{type:\"capture\",ball:null,shakes:3,success:!0,prob:1,isNew:!1,inTeam:!1,enemy:{id:R.id,level:R.level,shiny:R.shiny,uid:R.uid},candy:gs.dup}}if(!X&&!_s(R))return null;if(!$.hasRoom())return{type:\"captureSkip\",reason:e(\"Le PC est plein !\"),shiny:R.shiny};const It=fs(R),Za=xt?.ball||Js(It);$.S.stats.throws++;const Ia=xt?.prob??_n(It),xn=Math.pow(Ia,.25);let Wn=0;const cs=R.wk!=null&&!xt?ce(R.wk,\"wildcatch\"):X||A().battle?.kind===\"static\"?ce($.S.bossN=(+$.S.bossN||0)+1,\"bosscatch\"):qt;for(;Wn<4&&cs()<xn;)Wn++;const Ts=Wn===4,Rs={type:\"capture\",ball:Za,shakes:Math.min(3,Wn),success:Ts,enemy:{id:R.id,level:R.level,shiny:R.shiny,uid:R.uid},prob:Ia};if(Ts){const gs=A().nodes[A().node],hn={uid:R.uid,id:R.id,level:R.level,xp:0,caughtAt:Date.now(),where:gs?.where||gs?.name,shiny:R.shiny};Number.isInteger(R.wk)&&(hn.wk=R.wk);const Kn=$.receive(hn,{home:At,rise:Co(),caught:!0});Rs.isNew=!!Kn.isNew,Kn.dup&&(Rs.candy=Kn.dup),Rs.inTeam=$.S.team.includes(hn.uid),Rs.where=hn.where,Rs.ch=A().chapter,$.S.stats.caught++,$.tally(\"caught\",hn.reg);const ks=A().battle;hn.shiny&&ks?.kind===\"wild\"&&!ks.roam&&!ks.megaRaid&&$.S.stats.shinyMet>($.S.stats.shinyGot||0)&&($.S.stats.shinyGot=($.S.stats.shinyGot||0)+1),(hn.shiny||$.isLegend(hn.id))&&a.Cloud?.rush()}return Rs}","buff":"(s,c=Ea())=>{const M=P.buffs?.[s];return M&&M.until>c&&n.BUFF_BERRIES[M.key]?M:null}","mult":"s=>{const c=an(s);return c?n.BUFF_BERRIES[c.key].mult:1}"}},"roadStage":{"rule":"ordinary-family-stage-v1","step":"vi","stepBody":"()=>Lo()?za():[]","tick":"Pr","tickBody":"()=>Lo()?Ri():[]"},"roadHabitat":{"key":"w","keyBody":"R=>R?.habitat?R.habitat:R?.areas?.length?`${R.name}|${R.areas.join(\"+\")}`:R?.species?.length?`${R.name}|species`:null","zone":"ie","zoneBody":"function ie(R,X=A().chapter,xt=!1,At=null,It=!1,Za=!1){const Ia=pe(R),xn=!Ia&&R?.special&&R.pool&&R.pool.filter(hn=>!hn.when||hn.when.some(Kn=>de(R).has(Kn)));let Wn=Ia?_e(Ia,R,X,At):xn?.length?xn.map(hn=>({...hn,when:void 0})):R&&W(R)||(R&&R.areas?L(R.areas,X,R.lv):[]),cs=[];Wn.some(hn=>hn.w>0)?(!Ia&&!xn?.length&&(Wn=ae(Wn,R,X)),cs=xt?Wn.filter(hn=>hn.off):[],Wn=Wn.filter(hn=>!hn.off)):Wn=Y(X),Za&&(Wn=Ce(Wn,X));const Ts=Wn.reduce((hn,Kn)=>hn+Kn.w,0)||1,Rs={};for(const hn of Wn){const Kn=Rs[hn.id]||(Rs[hn.id]={id:hn.id,w:0,min:hn.min,max:hn.max,when:hn.when});hn.when||(Kn.when=void 0),Kn.w+=hn.w,Kn.min=Math.min(Kn.min,hn.min),Kn.max=Math.max(Kn.max,hn.max)}if(It&&!R?.event)for(const hn of Object.values(Rs)){const Kn=Ct(hn.id,hn.max,X),ks=Za?Je(Kn):ke(Kn,!0);if(ks.length<2)continue;const k=hn.w;for(const{id:Se,p:$t}of ks){const Wt=Rs[Se]||(Rs[Se]={id:Se,w:0,min:hn.min,max:hn.max,when:hn.when,evolved:!0});Se===hn.id?Wt.w-=k*(1-$t):(Wt.w+=k*$t,Wt.min=Math.min(Wt.min,hn.min),Wt.max=Math.max(Wt.max,hn.max))}}const gs=Object.values(Rs).filter(hn=>hn.w>1e-9).map(hn=>({...hn,id:a.FORMS?.vivillonHere?.(hn.id)??hn.id,pct:hn.w/Ts,on:!0,boost:Za&&kt(hn.id)>1})).sort((hn,Kn)=>Kn.pct-hn.pct);for(const hn of cs){const Kn=hn.wOn/(Ts+hn.wOn),ks=It&&!R?.event?ke(Ct(hn.id,hn.max,X),!0):[{id:hn.id,p:1}];for(const k of ks)!Rs[k.id]&&!gs.some(Se=>Se.id===k.id)&&gs.push({id:k.id,min:hn.min,max:hn.max,when:hn.when,on:!1,pct:Kn*k.p,evolved:k.id!==hn.id||void 0})}return gs}"},"roadRngRead":{"save":"get S(){return P}","rng":"(s,c,M=0)=>tc(`${Ul()}|${s}|${c}|${M}`)","next":"function ac(){return Number.isFinite(P.wildN)||(P.wildN=Math.max(0,Math.floor(+P.stats?.battles||0))),P.wildN++}","rate":"s=>Math.min(1,n.SHINY_RATE*(Ds(s)?2:1))","done":"Ds","base":0.00048828125}};
const reviewedRoad643={"roadRate":{"rng":{"save":"get S(){return I}","rng":"(s,c,M=0)=>ec(`${Bl()}|${s}|${c}|${M}`)","next":"function tc(){return Number.isFinite(I.wildN)||(I.wildN=Math.max(0,Math.floor(+I.stats?.battles||0))),I.wildN++}","rate":"s=>Math.min(1,n.SHINY_RATE*(Ts(s)?2:1))","done":"Ts","base":0.00048828125},"stage":{"rule":"ordinary-family-stage-v1","step":"fi","stepBody":"()=>To()?bt():[]","tick":"qr","tickBody":"()=>To()?$i():[]"},"capture":{"prob":"function Un(R){const Y=$.DEX[R.mon.id],St=A().battle?.rate??(Y.legendary||Y.mythical?n.LEGENDARY_CAPTURE_RATE:null),Ot=(St!=null?St/255:Y.captureRate*n.CAPTURE_BONUS/255)+Kn(R.mon),Lt=$.buffMult(\"capture\");return Math.min(n.CAPTURE_MAX*Lt,Ot*Lt)}","ctx":"function ts(R){return{mon:R,level:R.level}}","act":"function Ys(R,Y=!1,St=null){const Ot=ho();if(!Y&&A().capture.on&&($.isDup(R,Ot)||$.overRoom(R,Ot))){const ps=$.receive({uid:R.uid,id:R.id,level:R.level,xp:0,shiny:R.shiny},{home:Ot,room:!0,rise:Ao(),caught:!0});return $.S.stats.caught++,$.tally(\"caught\",ps.mon.reg),{type:\"capture\",ball:null,shakes:3,success:!0,prob:1,isNew:!1,inTeam:!1,enemy:{id:R.id,level:R.level,shiny:R.shiny,uid:R.uid},candy:ps.dup}}if(!Y&&!qs(R))return null;if(!$.hasRoom())return{type:\"captureSkip\",reason:e(\"Le PC est plein !\"),shiny:R.shiny};const Lt=ts(R),Qa=St?.ball||Ks(Lt);$.S.stats.throws++;const Na=St?.prob??Un(Lt),Sn=Math.pow(Na,.25);let Zn=0;const rs=R.wk!=null&&!St?le(R.wk,\"wildcatch\"):Y||A().battle?.kind===\"static\"?le($.S.bossN=(+$.S.bossN||0)+1,\"bosscatch\"):Dt;for(;Zn<4&&rs()<Sn;)Zn++;const Ps=Zn===4,Ms={type:\"capture\",ball:Qa,shakes:Math.min(3,Zn),success:Ps,enemy:{id:R.id,level:R.level,shiny:R.shiny,uid:R.uid},prob:Na};if(Ps){const ps=A().nodes[A().node],fn={uid:R.uid,id:R.id,level:R.level,xp:0,caughtAt:Date.now(),where:ps?.where||ps?.name,shiny:R.shiny};Number.isInteger(R.wk)&&(fn.wk=R.wk);const go=$.receive(fn,{home:Ot,rise:Ao(),caught:!0});Ms.isNew=!!go.isNew,go.dup&&(Ms.candy=go.dup),Ms.inTeam=$.S.team.includes(fn.uid),Ms.where=fn.where,Ms.ch=A().chapter,$.S.stats.caught++,$.tally(\"caught\",fn.reg);const Yn=A().battle;fn.shiny&&Yn?.kind===\"wild\"&&!Yn.roam&&!Yn.megaRaid&&$.S.stats.shinyMet>($.S.stats.shinyGot||0)&&($.S.stats.shinyGot=($.S.stats.shinyGot||0)+1),(fn.shiny||$.isLegend(fn.id))&&a.Cloud?.rush()}return Ms}","buff":"(s,c=Ra())=>{const M=I.buffs?.[s];return M&&M.until>c&&n.BUFF_BERRIES[M.key]?M:null}","mult":"s=>{const c=Ja(s);return c?n.BUFF_BERRIES[c.key].mult:1}"}},"roadStage":{"rule":"ordinary-family-stage-v1","step":"fi","stepBody":"()=>To()?bt():[]","tick":"qr","tickBody":"()=>To()?$i():[]"},"roadHabitat":{"key":"w","keyBody":"R=>R?.habitat?R.habitat:R?.areas?.length?`${R.name}|${R.areas.join(\"+\")}`:R?.species?.length?`${R.name}|species`:null","zone":"oe","zoneBody":"function oe(R,Y=A().chapter,St=!1,Ot=null,Lt=!1,Qa=!1){const Na=Le(R),Sn=!Na&&R?.special&&R.pool&&R.pool.filter(fn=>!fn.when||fn.when.some(go=>Se(R).has(go)));let Zn=Na?vt(Na,R,Y,Ot):Sn?.length?Sn.map(fn=>({...fn,when:void 0})):R&&K(R)||(R&&R.areas?L(R.areas,Y,R.lv):[]),rs=[];Zn.some(fn=>fn.w>0)?(!Na&&!Sn?.length&&(Zn=Z(Zn,R,Y)),rs=St?Zn.filter(fn=>fn.off):[],Zn=Zn.filter(fn=>!fn.off)):Zn=X(Y),Qa&&(Zn=Oe(Zn,Y));const Ps=Zn.reduce((fn,go)=>fn+go.w,0)||1,Ms={};for(const fn of Zn){const go=Ms[fn.id]||(Ms[fn.id]={id:fn.id,w:0,min:fn.min,max:fn.max,when:fn.when});fn.when||(go.when=void 0),go.w+=fn.w,go.min=Math.min(go.min,fn.min),go.max=Math.max(go.max,fn.max)}if(Lt&&!R?.event)for(const fn of Object.values(Ms)){const go=It(fn.id,fn.max,Y),Yn=Qa?Ze(go):Me(go,!0);if(Yn.length<2)continue;const k=fn.w;for(const{id:$e,p:$t}of Yn){const Wt=Ms[$e]||(Ms[$e]={id:$e,w:0,min:fn.min,max:fn.max,when:fn.when,evolved:!0});$e===fn.id?Wt.w-=k*(1-$t):(Wt.w+=k*$t,Wt.min=Math.min(Wt.min,fn.min),Wt.max=Math.max(Wt.max,fn.max))}}const ps=Object.values(Ms).filter(fn=>fn.w>1e-9).map(fn=>({...fn,id:a.FORMS?.vivillonHere?.(fn.id)??fn.id,pct:fn.w/Ps,on:!0,boost:Qa&&ht(fn.id)>1})).sort((fn,go)=>go.pct-fn.pct);for(const fn of rs){const go=fn.wOn/(Ps+fn.wOn),Yn=Lt&&!R?.event?Me(It(fn.id,fn.max,Y),!0):[{id:fn.id,p:1}];for(const k of Yn)!Ms[k.id]&&!ps.some($e=>$e.id===k.id)&&ps.push({id:k.id,min:fn.min,max:fn.max,when:fn.when,on:!1,pct:go*k.p,evolved:k.id!==fn.id||void 0})}return ps}"},"roadRngRead":{"save":"get S(){return I}","rng":"(s,c,M=0)=>ec(`${Bl()}|${s}|${c}|${M}`)","next":"function tc(){return Number.isFinite(I.wildN)||(I.wildN=Math.max(0,Math.floor(+I.stats?.battles||0))),I.wildN++}","rate":"s=>Math.min(1,n.SHINY_RATE*(Ts(s)?2:1))","done":"Ts","base":0.00048828125}};
function reviewedRoad(build){const p=build==='a1d85fb417'?reviewedRoadProof:build==='279cf4dacc'?reviewedRoad640:build==='95b6422fe0'?reviewedRoad640Hotfix:build==='b24eef4629'?reviewedRoadDaily:build==='5af94fde34'?reviewedRoad642:build==='f69a4c4cb9'?reviewedRoad642Hotfix:build==='6dc1e3bcd9'?reviewedRoad643:null;return p?JSON.parse(JSON.stringify(p)):null;}
  // 原生 buildChapter 会在未领取礼物/可兑换化石处插入等待玩家选择的 gift 格。
  // 只读静态步骤并按真实领取状态与刷法截点排除目标地图，不代领、不调用原生兑换。
  const paddingChoiceCache=new WeakMap();
  function roadPaddingChoiceBlocked(ns,save){
    if(ns.Game?.S!==save||!Array.isArray(ns.STORY?.CHAPTERS))return null;
    const blocked={opening:[],grass:[],items:[]},gifts=save.adv?.gifts,badges=save.adv?.badges;
    const tradeKnown=!!shape(src(ns.Game.keyHeld),'@k=>@count(@k)+(@s.link?.stash?.items?.[@k]||0)',{whole:true});
    const tradeWaiting=keys=>{try{return !tradeKnown||!keys||keys.some(key=>{const n=ns.Game.keyHeld(key);return !Number.isFinite(n)||n<0||n>0;});}catch{return true;}};
    for(let ch=0;ch<ns.STORY.CHAPTERS.length;ch++){
      const chapter=field(ns.STORY.CHAPTERS,String(ch)),steps=field(chapter,'steps');if(!Array.isArray(steps))continue;
      let gate=paddingChoiceCache.get(steps);
      if(!gate){
        let first=Infinity,last=-1,items=-1;const choices=[];
        for(let i=0;i<steps.length;i++){
          const step=field(steps,String(i)),kind=field(step,'kind');
          if(kind==='route'&&field(step,'wild')>0){first=Math.min(first,i);last=i;}
          if(kind==='find'||field(step,'item'))items=i;
          if(kind==='gift'){
            let key=field(field(step,'gift'),'key');
            if(typeof key!=='string'){
              const descriptor=Object.getOwnPropertyDescriptor(step,'gift'),alts=field(step,'byStarter');
              if(descriptor?.get&&!descriptor.set&&shape(src(descriptor.get),'()=>{const @v=@map[@ns.STORY.starterOf(@game,@starter)];return @v&&@key in @v?@v[@key]:@base[@key]}',{whole:true})&&alts){
                const keys=[...new Set(Object.keys(alts).filter(k=>/^\d+$/.test(k)).map(k=>field(field(field(alts,k),'gift'),'key')))];
                if(keys.length===1&&typeof keys[0]==='string')key=keys[0];
              }
            }
            choices.push({i,kind,key,badge:field(step,'badge')});
          }else if(kind==='trade'){
            const offers=field(step,'offers'),keys=Array.isArray(offers)&&offers.every(r=>Array.isArray(r)&&typeof field(r,'0')==='string')?offers.map(r=>field(r,'0')):null;
            choices.push({i,kind,keys});
          }
        }
        gate={first,last,items:Math.max(items,last),choices};paddingChoiceCache.set(steps,gate);
      }
      if(!gate.choices.length)continue;
      for(const choice of gate.choices){
        const waiting=choice.kind==='gift'?
          (!choice.badge||!Array.isArray(badges)||badges.includes(choice.badge))&&(!choice.key||!gifts||!field(gifts,choice.key)):
          tradeWaiting(choice.keys);
        if(!waiting)continue;
        if(choice.i<gate.first&&gate.last>=0&&!blocked.opening.includes(ch))blocked.opening.push(ch);
        if(choice.i<gate.last&&!blocked.grass.includes(ch))blocked.grass.push(ch);
        if(choice.i<gate.items&&!blocked.items.includes(ch))blocked.items.push(ch);
      }
    }
    return blocked;
  }
  // 只投影当前真实野怪现象格；不预测重开后的随机现象位置，不调用原生战斗或修改节点。
  function roadPhenomenon(namespace,node,build,verified){
    if(!['f69a4c4cb9','6dc1e3bcd9'].includes(build)||!verified||node?.type!=='wild'||typeof node.phenom!=='string'||!namespace.CONFIG?.PHENOMENA?.KINDS)return null;
    try{
      const kind=namespace.CONFIG.PHENOMENA.KINDS[node.phenom],wx=node.phenomW?namespace.WEATHER?.current?.(node):null;
      if(!kind?.pool||wx===undefined||wx!==null&&typeof wx!=='string'&&wx!==false)return null;
      const branches=[...Object.entries(kind.pool),...Object.entries(wx&&node.phenomW?.[wx]||{})];
      if(!branches.length||branches.length>100||branches.some(([id,w])=>!(/^[1-9]\d{0,5}$/.test(id)||['local','evolved'].includes(id))||!Number.isFinite(w)||w<=0))return null;
      const dex=node.dex??null;if(dex&&(!Array.isArray(dex)||dex.length!==2||!dex.every(Number.isSafeInteger)))return null;
      return {kind:node.phenom,branches,dex,wx:wx||null,evolvedLevels:namespace.CONFIG.WILD_EVOLVED_LEVELS||0};
    }catch{return null;}
  }
  // 只读原生遭遇目录：标记来源但不创建进图/特殊捕获授权。完整原生目录用于愿望搜索和市场热门。
  function roadSourceCatalog(namespace){
    const g=namespace.Game,f=namespace.FORMS,story=namespace.STORY,config=namespace.CONFIG;
    if(!g?.DEX||typeof g.familyOf!=='function'||typeof g.isLegend!=='function'||typeof f?.isForm!=='function'||typeof f.isMega!=='function'||
       !namespace.HABITATS||!Array.isArray(story?.CHAPTERS)||!config)return null;
    const found=new Map(),add=(id,kind)=>{
      id=Number(id);if(!Number.isSafeInteger(id)||id<=0||!g.DEX[id]||g.isLegend(id)||f.isMega(id))return;
      if(!found.has(id))found.set(id,new Set());found.get(id).add(kind);
    },weights=(value,kind)=>{if(value&&typeof value==='object')for(const id of Object.keys(value))add(id,kind);};
    for(const habitat of Object.values(namespace.HABITATS))for(const [when,pool] of Object.entries(habitat||{}))if(when!=='lv')weights(pool,'habitat');
    for(const chapter of story.CHAPTERS){
      if(chapter.league||!Array.isArray(chapter.steps))continue;
      for(const step of chapter.steps){
        if(step.kind!=='route'||!(step.wild>0))continue;
        for(const id of step.species||[])add(id,'route');
        for(const row of step.pool||[])add(row?.id,'route');
        for(const pool of Object.values(step.phenom||{}))weights(pool,'phenomenon');
      }
    }
    for(const rule of Object.values(config.PHENOMENA?.KINDS||{}))weights(rule?.pool,'phenomenon');
    for(const row of [...(config.DAILY_SPOTS||[]),...Object.values(config.ZONE_EXTRAS||{})]){
      add(row?.id,'daily');weights(row?.pool,'daily');for(const pool of Object.values(row?.when||{}))weights(pool,'daily');
    }
    for(const id of [...found.keys()])if(!f.isForm(id)){
      const family=g.familyOf(id);
      if(!Array.isArray(family))return null;
      for(const member of family)add(member,'family');
    }
    return found;
  }
  // 只读原生市场权重与物种元数据，不联系市场、不提交任何订单。
  function roadWishCatalog(namespace,save,ids){
    const g=namespace.Game,f=namespace.FORMS,w=namespace.WorldTrade;
    if(!Array.isArray(ids)||ids.length>1500||new Set(ids).size!==ids.length||ids.some(x=>!Number.isSafeInteger(x)||x<=0)||
       typeof g.famRoot!=='function'||typeof g.regionOfDex!=='function'||typeof f?.baseOf!=='function'||typeof f.isForm!=='function'||typeof g.isLegend!=='function')return {available:false};
    try{
      const open=new Set(namespace.STORY?.REGIONS?.filter(r=>r.open).map(r=>r.key)),meta={},scores=[];
      if(!open.size)return {available:false};
      const sources=roadSourceCatalog(namespace);
      const all=[...new Set([...ids,...(sources?.keys()||[])])].sort((a,b)=>a-b);
      if(all.length>1500)return {available:false};
      for(const id of all){
        const d=g.DEX?.[id],reg=g.regionOfDex(f.baseOf(id)??id),fam=g.famRoot(id);if(!d||typeof reg!=='string'||!Number.isSafeInteger(fam))continue;
        const types=Array.isArray(d.types)&&d.types.every(t=>typeof t==='string')?[...d.types]:[];
        const tier=g.tierOf?.(id)?.key,kind=sources?.get(id),wild=!!kind&&open.has(reg);
        meta[id]={reg,fam,types,tier,...(wild?{sources:[...kind]}:{})};
        if(namespace.CONFIG?.WORLD_TRADE?.ON===true&&typeof w?.shinyScore==='function'&&wild&&!f.isForm(id)&&!g.isLegend(id)&&id!==g.DITTO){
          const score=w.shinyScore(id);if(Number.isFinite(score)&&score>0)scores.push({fam,score});
        }
      }
      scores.sort((a,b)=>b.score-a.score);
      return {available:true,catalog:{scope:save.trainer.since+':'+save.trainer.id+'|'+(save.link?save.link.from+'>'+save.link.to+':'+save.link.side:'all'),meta,catalogVerified:!!sources,hot:[...new Set(scores.map(x=>x.fam))].slice(0,30)}};
    }catch{return {available:false};}
  }
const api=Object.freeze({roadPaddingChoiceBlocked,roadPhenomenon,roadSourceCatalog,roadWishCatalog,roadFamilyStock,reviewedRoad,taste,tasteFeed,tasteFeedObserved,tasteFeedRefs,family,egg,eggOutcome,eggOutcomeRuntime,eggOutcomeRead,habitatSource,createHabitatReader,stageSource,baselineStage,boundStage,readStage,roadRng,roadRngRuntime,roadRateSource,roadRateRead,evolutionProbe});root.PCG_NATIVE_PREDICTION_CONTRACT=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis==='undefined'?this:globalThis);
