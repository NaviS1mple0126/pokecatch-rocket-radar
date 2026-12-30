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
// 已入槽蛋的随机域与概率读合同。不依赖产蛋、亲代列表或孵化写链。
// 仅核实原生结果表达式、实际 RNG 闭包、训练家种子及概率函数；完全不执行源码。
const EGG_RNG='const @base=@reg=>@cfg.SHINY_RATE,@salts=[24348,41597,15337,49222];function @hash(@text){let @a=1779033703^(@salts[0]<<16|@salts[1]),@b=3144134277^(@salts[2]<<16|@salts[3]);for(let @i=0;@i<@text.length;@i++){const @v=@text.charCodeAt(@i);@a=Math.imul(@a^@v,2654435761),@b=Math.imul(@b^@v,1597334677)}return @a=Math.imul(@a^@a>>>16,2246822507)^Math.imul(@b^@b>>>13,3266489909),@b=Math.imul(@b^@b>>>16,2246822507)^Math.imul(@a^@a>>>13,3266489909),(4294967296*(2097151&@b)+(@a>>>0))/9007199254740992}const @seed=()=>`${@save.trainer?.since??""}:${@save.trainer?.id??""}`,@rng=(@domain,@index,@sub=0)=>@hash(`${@seed()}|${@domain}|${@index}|${@sub}`);';
const EGG_RATE='const @rate=@egg=>{const @r=@base(@egg.reg),@p=@egg.sp&&(+@egg.sp==2?@cfg.SHINY_PARENT_RATE:@cfg.SHINY_PARENT_RATE_OLD);return(@p?Math.max(@p,@r):@r)*(@egg.bx?@cfg.SHINY_BERRY_MULT:1)},';
const HATCH_FORM='function @hatchForm(@egg){const @weather=@ns.WEATHER?.current(@ns.WEATHER.parkNode?.());return @list.find(@form=>@form.base===@egg&&@form.weather?.includes(@weather))?.id??@egg}';
const FEMALE_FORM='const @femaleMap=Object.fromEntries(@list.filter(@entry=>@entry.female).map(@entry=>[@entry.base,@entry.id]));function @femaleHere(@egg,@key=null,@parent=null){const @variant=@femaleMap[@egg];return!@variant||@key==null||@parent!=null&&(@femaleMap[@parent]||@index[@parent]?.female)?@egg:(@ns.Game?.fixedRoll?.("female",@key,0)??1)<.5?@variant:@egg}';
const ROLL_TEXT='(@domain,@index,@sub=0)=>@hash(`${@seed()}|${@domain}|${@index}|${@sub}`)';
function render(t,env){return t.replace(/@([a-zA-Z][a-zA-Z0-9]*)/g,(_,k)=>env[k]);}
// 路闪仅核验固定随机域的底层序列、K 递增及基础闪率。地区加成实际完成值、
// 遭遇池、天气、投球和进图不属于此合同；不可据此授权任何原生动作。
const ROAD_RNG=EGG_RNG.slice(EGG_RNG.indexOf(',@salts='));
const WILD_NEXT='function @next(){return Number.isFinite(@save.wildN)||(@save.wildN=Math.max(0,Math.floor(+@save.stats?.battles||0))),@save.wildN++}';
const WILD_RATE=',@rate=@reg=>Math.min(1,@config.SHINY_RATE*(@done(@reg)?2:1)),';
function roadRng(source,dynamic=false){
 try{
  if(typeof source!=='string'||source.length>12000000)return null;
  const ex=exportsOf(source,['fixedRoll','nextWild','shinyRate','shinyDone']);if(!ex)return null;
  const i=source.indexOf('.Game={get S(){return'),body=source.slice(Math.max(0,i-100000),i),save=source.slice(i,i+160).match(/^\.Game=\{get S\(\)\{return ([\w$]+)\}/)?.[1];
  const ns=shape(source,'function(){const @config=@ns.CONFIG,@dex={};for(const @row of @ns.POKEDEX)@dex[@row.id]=@row;for(');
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
  const start=source.lastIndexOf('function(){const ',pos),end=source.indexOf('.Adventure={ensure:',pos);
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
  const ex=source.slice(end,end+210).match(/^\.Adventure=\{ensure:[\w$]+,questStarts:[\w$]+,step:([\w$]+),tick:([\w$]+),/);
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
  const marker='.HABITATS?.[',at=source.indexOf(marker,1190000-300000);
  if(at<0||source.length>12000000)return null;
  const end=source.indexOf('.Adventure={ensure:',at);
  if(end<at||end-at>150000)return null;
  const ex=source.slice(end,end+18000).match(/zonePool:([\w$]+),condsNow:[\w$]+,habitatKey:([\w$]+),spotToday:/);
  if(!ex)return null;
  const start=source.lastIndexOf(ex[2]+'=',at),zone=source.indexOf('function '+ex[1]+'(',at);
  if(start<0||at-start>8000||zone<at||zone-at>15000)return null;
  const key=source.slice(start+ex[2].length+1,at).match(/^([\w$]+=>[^,]{50,180}),/);
  if(!key)return null;
  const digests=new Set(['88c7eae8a5d6a7ebb7eb23ece1664630690356483e1f24f698eaa02447d441fb','2991788295f813effa4c515d6a007f691dc1633fb0dbd2f2f451678224b0459a','99805c50852c196497d7b6ef2f252723be6ea50a15cbb57c7ba2e3de068a05d1','3b4a524dc1da57934cf1322acaac0267d7e92bb3b6475b5d2ae3612aee422794','5936793fab5136585d6a4e85d4c2e0969b137d4009cd87634d79e528dc314b55']);
  for(const n of [1374,1375]){
   if(digests.has(await hash(new TextEncoder().encode(source.slice(start,zone+n)))))return {key:ex[2],keyBody:key[1],zone:ex[1],zoneBody:source.slice(zone,zone+n)};
  }
  return null;
 }catch{return null;}
}
function boundHabitat(a,p){
 try{return !!p&&src(a.habitatKey)===p.keyBody&&name(a.habitatKey)===p.key&&src(a.zonePool)===p.zoneBody&&name(a.zonePool)===p.zone;}catch{return false;}
}
// 仅提取非账户静态数据，逐层拒绝 getter/畸形容器；不运行 Adventure.zonePool。
function createHabitatReader(){
 let seen=null,immutable=false,previous=null,table=null,revision=0,lastStatus=null;
 const value=(o,k)=>{const p=Object.getOwnPropertyDescriptor(o,k);if(!p||!Object.hasOwn(p,'value'))throw Error('非数据字段');return p.value;};
 function project(raw){
  if(!raw||Array.isArray(raw)||typeof raw!=='object')return null;
  if(raw===seen&&immutable)return table;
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
  seen=raw;immutable=lock;return out;
 }
 function read(ns,p){
  let next=null,verified=false,rejected=false;
  try{next=project(ns.HABITATS);verified=boundHabitat(ns.Adventure,p);rejected=p===false||!!p&&!verified;}catch{}
  const status=JSON.stringify([verified,rejected]);
  if(next!==table||status!==lastStatus||!previous){const text=JSON.stringify([next,verified,rejected]);
  if(text!==previous){previous=text;table=next;revision++;}}lastStatus=status;
  return {stamp:{revision,verified,rejected,available:!!table},table};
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
// 额外证明真实普通遭遇消费了这个随机域和原生基础率，而不仅是 Game 导出名称。
function roadRateSource(source){
 try{
  const rng=roadRng(source,true);if(!rng)return null;
  const pos=source.indexOf('.Adventure={ensure:');if(pos<0)return null;
  const start=source.lastIndexOf('function(){const ',source.indexOf('.STAGE_ODDS.slice(0,')),end=pos;
  const body=source.slice(start,end),ns=shape(body,'function(){const @cfg=@ns.CONFIG,@story=@ns.STORY,@game=@ns.Game,{rand:@rand,pick:@pick,random:@rng}=@game,');
  const k=ns&&shape(body,'const @k=@roam||@adv.event||@adv.zone?null:@game.nextWild(),',{bindings:{game:ns.game}});
  if(!k||!shape(body,'const @shiny=@k!=null&&@game.fixedRoll("wild",@k)<Math.min(1,@game.shinyRate(@story.regionOf(@adv.chapter).key)*@game.buffMult("shiny")),@mon=@create(@spec.id,@spec.level,@shiny,',{bindings:{k:k.k,adv:k.adv,game:ns.game,story:ns.story}}))return null;
  const ex=source.slice(end,end+210).match(/^\.Adventure=\{ensure:[\w$]+,questStarts:[\w$]+,step:([\w$]+),tick:([\w$]+),/);
  const calls=ex&&shape(body,'const @step=()=>@ready()?@manual():[],@tick=()=>@ready()?@automatic():[];',{bindings:{step:ex[1],tick:ex[2]}});
  if(!calls)return null;
  const stage={rule:'ordinary-family-stage-v1',step:ex[1],stepBody:'()=>'+calls.ready+'()?'+calls.manual+'():[]',tick:ex[2],tickBody:'()=>'+calls.ready+'()?'+calls.automatic+'():[]'};
  return Object.freeze({rng,stage});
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
  return {base,regions};
 }catch{return null;}
}
function eggOutcome(source){
 try{
  if(typeof source!=='string'||source.length>12000000)return null;
  const ex=exportsOf(source,['fixedRoll','eggRate','hatchEgg']);if(!ex)return null;
  const i=source.indexOf('.Game={get S(){return'),body=source.slice(Math.max(0,i-100000),i);
  const save=source.slice(i,i+160).match(/^\.Game=\{get S\(\)\{return ([\w$]+)\}/)?.[1];if(!save)return null;
  const nsStart=shape(source,'function(){const @config=@ns.CONFIG,@dex={};for(const @row of @ns.POKEDEX)@dex[@row.id]=@row;for(');if(!nsStart)return null;
  const rng=shape(body,EGG_RNG,{bindings:{save,rng:ex.fixedRoll}});if(!rng||!shape(body,'=132,@cfg=@config.PENSION,',{bindings:{cfg:rng.cfg,config:nsStart.config}}))return null;
  const pension=[...source.matchAll(/PENSION:\{[^]*?\},BERRY_BADGES:/g)];if(pension.length!==1||pension[0][0].length>16000||!pension[0][0].includes('SHINY_RATE:1/512,SHINY_PARENT_RATE:1/16,SHINY_PARENT_RATE_OLD:.1,SHINY_BERRY:"belue-berry",SHINY_BERRY_MULT:2,')||!pension[0][0].includes('SHINY_LOCK:[490]'))return null;
  const rate=shape(body,EGG_RATE,{bindings:{cfg:rng.cfg,base:rng.base,rate:ex.eggRate}}),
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
  return Object.freeze({save:'get S(){return '+save+'}',rng:render(ROLL_TEXT,rng),rate:render(EGG_RATE,rate).slice(('const '+rate.rate+'=').length,-1),hatch:ex.hatchEgg,hatchText:hatchBlock.slice(0,-tail.length),hatchForm:render(HATCH_FORM,hatchForm),femaleHere:render(FEMALE_FORM,femaleForm).slice(render(FEMALE_FORM,femaleForm).indexOf('function '))});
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
  for(const sp of [undefined,1,2])for(const bx of [undefined,1]){
   const egg=Object.freeze({id:1,reg:'kanto',sp,bx}),expected=(sp===2?1/16:sp===1?.1:1/512)*(bx?2:1);
   if(rate(egg)!==expected)return false;
  }
  return g.S===save&&g.fixedRoll===rng&&g.eggRate===rate;
 }catch{return false;}
}
function eggOutcomeRead(save,cfg,egg){
 try{
  const p=cfg?.PENSION,trainer=save?.trainer;
  if(cfg?.SOLO!==true||!trainer||!['string','number'].includes(typeof trainer.id)||!['string','number'].includes(typeof trainer.since)||
   !String(trainer.id)||!String(trainer.since)||String(trainer.id).length>128||String(trainer.since).length>128||
   !Number.isSafeInteger(egg?.k)||egg.k<0||p.SHINY_RATE!==1/512||p.SHINY_PARENT_RATE!==1/16||p.SHINY_PARENT_RATE_OLD!==.1||p.SHINY_BERRY_MULT!==2||
   !Array.isArray(p.SHINY_LOCK)||p.SHINY_LOCK.length!==1||p.SHINY_LOCK[0]!==490||p.SHINY_LOCK.includes(egg.id)||egg.sp!=null&&![1,2].includes(egg.sp)||egg.bx!=null&&egg.bx!==1)return null;
  const input=`${trainer.since}:${trainer.id}|egg|${egg.k}|0`;
  const roll=seedHash(input),
   rate=(egg.sp===2?p.SHINY_PARENT_RATE:egg.sp===1?p.SHINY_PARENT_RATE_OLD:p.SHINY_RATE)*(egg.bx?2:1);
  return roll<rate;
 }catch{return null;}
}
function egg(source){const result=eggDetails(source);return result?Object.freeze(result.exports):null;}
const api=Object.freeze({taste,family,egg,eggOutcome,eggOutcomeRuntime,eggOutcomeRead,habitatSource,createHabitatReader,stageSource,baselineStage,boundStage,readStage,roadRng,roadRngRuntime,roadRateSource,roadRateRead,evolutionProbe});root.PCG_NATIVE_PREDICTION_CONTRACT=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis==='undefined'?this:globalThis);
