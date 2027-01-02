// 已核实的“读取”和“可以提交”是不同证据。这个表用于诊断，不持有游戏状态和操作授权。
(function(root){
'use strict';
const rows=[
 ['berryRenew','write','原地自动续果','原生用果与保存、当前账号、库存、果效和保留数量','未核实只用当前可用的背包控件；需要切页时请手动前往'],
 ['ownedRoster','read','自有库存','唯一自有 UID、电脑与队伍、道具账本','只读浏览，不计算未核实的经验或上限'],
 ['xpRead','read','本级经验','等级曲线、地区、属性参数和阶级','查看当前经验与下一级阈值，不使用物品'],
 ['eggOutcome','read','已入槽蛋闪光概率','账号种子、固定随机域、概率及孵化结果表达式','仅查看已入槽蛋预测，不核实亲代或执行孵化'],
 ['eggRead','read','蛋闪预测','产蛋序列、锁闪、亲代、孵化规则','查看预测，不提交孵化'],
 ['nurseryGuest','write','新版培养位及靛莓','独立辅助位、确切亲代、蛋序和原生保存回执','只处理已授权成员及独立库存靛莓，不擅自更换辅助'],
 ['nurseryExecute','write','培育屋执行','原生本地操作、账户授权、动作回读；未确认服务器蛋另行核实','重新申请当页授权，不重放待核实操作'],
 ['egg','read','培育屋规则','亲代家族、蛋位、名单、收蛋授权与回读','复核蛋位、蛋 UID、亲代和库存'],
 ['trade','read','交换预测','普通撮合、市场时钟、行情和报价','查看普通挂单预计匹配'],
 ['timing','read','挂单择时','新单参数、需求、行情、时钟','查看时段推荐'],
 ['withdraw','write','付费撤单','费用、剩余额度、结算与订单','复核原订单及余额，重新确认价格'],
 ['tradeExecute','write','手动交换','对象、库存、订单、地区、费用和提交凭据','仅重新确认，不自动恢复换单'],
 ['candy','write','喂糖','物品效果、身份、等级上限、普通/神奇糖','核对等级、经验及库存，再重新规划'],
 ['candyUse','write','确认喂糖','经验与物品合同、持有个体、保存和战斗前提','确认同一方案并逐笔核对消耗'],
 ['growth','write','批量培养','喂糖、战斗、占用、自有库存与保存','核对保存凭据，不重发结果不明的操作'],
 ['nature','write','性格培养','口味、队伍、塔、材料及个体','核对口味与材料库存'],
 ['naturePurchase','write','性格材料购买','购买价格、塔状态、货币与背包','核对已购入材料，禁止重复买入'],
 ['evolutionSimpleRead','read','普通进化提示','独立闭包、唯一自有个体、地区、形态索引；明确时段与培养上限另行核实','提示已达等级、自有进化石及原生上限允许的加成图鉴培养，不授权任何操作或消费'],
 ['evolution','read','可进化提示','进化种类、昼夜、地区、库存、图鉴','查看条件，打开游戏详情而非自动进化'],
 ['roadRngRead','read','路闪随机基础','固定随机域、账户种子、野遇序号、基础闪率','仅证明基础序列；路线池与投球仍需独立核验'],
 ['legendDepart','write','普通神兽原生直达','已核实原包、同区普通固定形态、原队与原生保存','兼容模式直接前往冒险；保持当前页面则等待'],
 ['roadQuiet','write','普通进图原地执行','独立已审核普通入口、保持当前页面与落盘回执','原地进图仍核对原目标；不支持时保留原生入口'],
 ['padding','write','垫步重开','K、战斗、章节、页面、保存','核对原落点与当前地图，不重复重开'],
 ['paddingSpeed','write','垫步速度学习','原生可见战斗节奏、动画偏好、原生页面入口','仅明确开启时临时关闭战斗动画并有界学习；不改计数或原速度档']
];
const rollout=Object.freeze({ownedRoster:true,xpRead:true});
const registry=Object.freeze(Object.fromEntries(rows.map(([key,kind,label,dependencies,nextStep])=>
 [key,Object.freeze({kind,label,dependencies,nextStep})])));
const word='[A-Za-z_$][\\w$]*',escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function one(s,pattern){
 const r=new RegExp(pattern,'g'),m=r.exec(s);
 return m&&!r.exec(s)?m:null;
}
function match(s,pattern,env={}){
 const seen=new Set(),names=new Set();
 const re=pattern.split(/(@[a-zA-Z]+)/).map(p=>{
  if(!p.startsWith('@'))return escape(p);
  const k=p.slice(1);names.add(k);
  if(Object.hasOwn(env,k))return escape(env[k]);
  if(seen.has(k))return '\\k<'+k+'>';seen.add(k);return '(?<'+k+'>'+word+')';
 }).join('');
 const m=one(s,re);if(!m)return null;
 const ids={...env,...m.groups},vals=[...names].map(k=>ids[k]);
 if(new Set(vals).size!==vals.length||vals.some(x=>['undefined','Map','Object','String','null','this','new','return','NaN'].includes(x)))return null;
 return {ids,text:m[0],end:m.index+m[0].length};
}
// 压缩后的命名空间可改名，但配置、图鉴索引和后续读取必须绑定在同一条已核实的入口。
function gameStart(source){
 const x=match(source,'function(){const @cfg=@ns.CONFIG,@dex={};for(const @row of @ns.POKEDEX)@dex[@row.id]=@row;for(')||match(source,'function(){const @cfg=@ns.CONFIG,@dex={};for(const @row of @ns.POKEDEX)@dex[@row.id]=@row,@cfg.BASE_STATS?.[@row.id]&&(@row.stats={...@row.stats,...@cfg.BASE_STATS[@row.id]});for(');
 return x&&{index:x.end-x.text.length,ns:x.ids.ns,cfg:x.ids.cfg};
}
// 两个可复用的结构合同。限定为自有唯一键时，借用是不可达分支；这里既不模拟、也不调用借用、Raid 等提供者。
const lookup='@get=@uid=>{const @kind=typeof @uid=="string"&&@uid[1]===":"?@uid[0]:"";return @kind==="t"?@ns.Tower?.runMon(@uid):@kind==="c"?@ns.CandyRun?.runMon(@uid):@kind==="f"?';
const index=',@cache=new Map;function @find(@uid){const @at=@cache.get(@uid),@mon=@at===void 0?void 0:@save.mons[@at];if(@mon!==void 0&&@mon.uid===@uid)return @mon;const @pos=@save.mons.findIndex(@each=>@each.uid===@uid);if(@pos<0){@cache.delete(@uid);return}return @cache.size>5e3&&@cache.clear(),@cache.set(@uid,@pos),@save.mons[@pos]}';
function ownedProof(source){
 try{
  if(typeof source!=='string'||source.length>12*1024*1024)return null;
  const exp=one(source,'\\.Game=\\{get S\\(\\)\\{return ('+word+')\\},get savedAt');
  if(!exp)return null;
  const start=gameStart(source),begin=start?.index??-1,tail=source.slice(exp.index,exp.index+24000);
  const end=one(tail,',useMystery:'+word+'\\}\\}\\(\\),');
  if(!end||begin<0||exp.index<=begin||exp.index-begin>200000)return null;
  const exports=tail.slice(0,end.index),body=source.slice(begin,exp.index);
  const get=one(exports,',getMon:('+word+'),'),item=one(exports,',itemCount:('+word+'),');
  if(!get||!item)return null;
  const env={get:get[1],save:exp[1],ns:start.ns};
  const itemShape=match(body,'const @item=@key=>@save.items[@key]||0,',{save:env.save,item:item[1]});
  if(!itemShape)return null;
  for(const borrow of ['@ns.FriendLend?.mon(@uid)','@sim&&@find(@uid)||@ns.FriendLend?.mon(@uid)']){
   const head=match(body,lookup+borrow+':@find(@uid)||@ns.Raids?.allyMon(@uid)}',env);
   if(!head)continue;
   const tailMatch=match(body.slice(head.end,head.end+650),index,head.ids);
   if(!tailMatch||tailMatch.end!==tailMatch.text.length)continue;
   return Object.freeze({get:head.text.slice(head.text.indexOf('=')+1),item:itemShape.text.slice(itemShape.text.indexOf('=')+1,-1),save:'get S(){return '+env.save+'}'});
  }
 }catch{}
 return null;
}
function ownedRuntime(ns,proof){
 try{
  if(!proof)return false;
  const g=ns.Game,d=Object.getOwnPropertyDescriptor(g,'S'),src=Function.prototype.toString;
  return !d.set&&src.call(d.get)===proof.save&&src.call(g.getMon)===proof.get&&src.call(g.itemCount)===proof.item;
 }catch{return false;}
}
// 静态证明从导出的每级经验函数一直追到阶级、曲线、地区与参数；不因借用、战斗和保存路径变化而丢失只读进度。
const baseCurve='@base=@lv=>Math.floor(.8*Math.pow(@lv,2.4)+10),@steps=()=>[{from:@cfg.XP_GROWTH_FROM,step:@ns.STORY.REGIONS[0].ace[1]},...@ns.STORY.REGIONS.filter(@lv=>@lv.base).map(@lv=>({from:@lv.base,step:@lv.ace[1]})).sort((@lv,@reg)=>@lv.from-@reg.from)];';
const growthFn='function @growth(@lv){const @list=@steps();let @weight=1,@start=1;return @list.forEach((@entry,@idx)=>{const @end=Math.min(@lv,@list[@idx+1]?.from??1/0);@end>@entry.from&&(@weight*=(@cfg.CHAPTER_TIME_RATIO**(1/@entry.step)*@cfg.XP_GROWTH_EXTRA)**(@end-@entry.from)),@lv>=@entry.from&&@idx&&(@start=@weight/(@cfg.CHAPTER_TIME_RATIO**(1/@entry.step)*@cfg.XP_GROWTH_EXTRA)**(@lv-@entry.from))}),{g:@weight,start:@start}}';
const xpFns='const @startAt=@lv=>@base(@lv)*@growth(@lv).start,@factor=@lv=>@cfg.REGION_XP?.[@lv.key]??@lv.xp??1,@rank=@lv=>Math.min(@cfg.UNDERGROUND.RANK_MAX,Math.max(0,Math.floor(+@lv?.rank||0))),@xp=(@lv,@mon)=>Math.floor(@base(@lv)*@growth(@lv).g*@cfg.XP_SCALE*@factor(@region())*@cfg.UNDERGROUND.RANK_XP**@rank(@mon)),';
const currentRegion='function @region(){if(@save.link?.side==="from")return @ns.STORY.REGIONS.find(@r=>@r.key===@save.link.from);let @n=@save.adv?.unlocked||0;for(;@n>0&&!@ns.STORY.regionOf(@n).open;)@n--;return @ns.STORY.regionOf(@n)}';
const byChapter='regionOf(@n){const @key=this.CHAPTERS[@n]?.reg||"kanto",@index=@cache(this);return @index.region.has(@key)?@index.region.get(@key):@index.region.set(@key,this.REGIONS.find(@r=>@r.key===@key)).get(@key)}';
const regionCache='const @cache=@story=>@record?.of===@story.CHAPTERS&&@record.n===@story.CHAPTERS.length?@record:@record={of:@story.CHAPTERS,n:@story.CHAPTERS.length,region:new Map,chapters:new Map,ace:new Map,cap:new Map,gyms:new Map};';
const pace='get CHAPTER_TIME_RATIO(){return(this.PACE.lastMin/this.PACE.firstMin)**(1/(this.PACE.chapters-1))}';
// 经验参数是游戏当前数据，不是固定版本授权。只接受有限、同一原生配置的简单数值，
// 读取合同仍须核对原生经验/阶级/地区函数；不授予糖果消费或等级上限权限。
const xpVerified=new WeakMap(),xpDefault={from:10,scale:3,extra:1,rankMax:5,rankXp:1.5,first:10,last:400,chapters:14,regions:{johto:1.25,hoenn:1.25,sinnoh:1.35,unova:1.35,kalos:1.35}};
const xpKey=p=>p&&JSON.stringify({...p,regions:Object.fromEntries(Object.entries(p.regions).sort(([a],[b])=>a.localeCompare(b)))});
function xpParams(p){
 const nat=Number.isSafeInteger,pos=(x,max)=>Number.isFinite(x)&&x>0&&x<=max;
 if(!p||!nat(p.from)||p.from<0||p.from>100||!pos(p.scale,1000)||!pos(p.extra,10)||!nat(p.rankMax)||p.rankMax<1||p.rankMax>20||!pos(p.rankXp,10)||!pos(p.first,1000000)||!pos(p.last,1000000)||!nat(p.chapters)||p.chapters<2||p.chapters>200||!p.regions||Object.keys(p.regions).length>128||!Object.entries(p.regions).every(([k,v])=>/^[a-z][a-z0-9_]{0,31}$/.test(k)&&!['constructor','prototype'].includes(k)&&pos(v,1000)))return null;
 return Object.freeze({...p,regions:Object.freeze({...p.regions})});
}
function xpSourceParams(s){
 const num='(?:0|[1-9]\\d{0,6})(?:\\.\\d{1,8})?|\\.\\d{1,8}',n='('+num+')';
 const a=one(s,'XP_GROWTH_FROM:'+n+',XP_SCALE:'+n+',REGION_XP:\\{([^{}]{0,4096})\\},XP_GROWTH_EXTRA:'+n+','),r=one(s,'RANK_MAX:'+n+',RANK_STAT:'+n+',RANK_XP:'+n+','),b=one(s,'PACE:\\{firstMin:'+n+',lastMin:'+n+',chapters:'+n+'\\},'+escape(pace));
 if(!a||!r||!b)return null;
 const regions=Object.create(null);for(const part of a[3].split(',').filter(Boolean)){const m=new RegExp('^([a-z][a-z0-9_]{0,31}):'+n+'$').exec(part);if(!m||Object.hasOwn(regions,m[1]))return null;regions[m[1]]=+m[2];}
 const p=xpParams({from:+a[1],scale:+a[2],extra:+a[4],rankMax:+r[1],rankXp:+r[3],first:+b[1],last:+b[2],chapters:+b[3],regions});
 // 对变化的参数，必须落在唯一真实 CONFIG 赋值内，不接受无关字符串或模块里的同名数据。
 if(p&&xpKey(p)!==xpKey(xpDefault)){const cfg=one(s,word+'\\.CONFIG=\\{');if(!cfg||[a,r,b].some(m=>m.index<cfg.index||m.index-cfg.index>40000))return null;}
 return p;
}
function xpLiveParams(c){
 try{const data=(o,k)=>{const d=Object.getOwnPropertyDescriptor(o,k);if(!d||!Object.hasOwn(d,'value'))throw Error('not data');return d.value;};
 const rank=data(c,'UNDERGROUND'),p=data(c,'PACE'),map=data(c,'REGION_XP'),regions=Object.fromEntries(Object.keys(map).map(k=>[k,data(map,k)]));
 return xpParams({from:data(c,'XP_GROWTH_FROM'),scale:data(c,'XP_SCALE'),extra:data(c,'XP_GROWTH_EXTRA'),rankMax:data(rank,'RANK_MAX'),rankXp:data(rank,'RANK_XP'),first:data(p,'firstMin'),last:data(p,'lastMin'),chapters:data(p,'chapters'),regions});
 }catch{return null;}
}

function xpProof(s){
 try{
  if(typeof s!=='string'||s.length>12*1024*1024)return null;
  const start=gameStart(s),exp=one(s,'\\.Game=\\{get S\\(\\)\\{return ('+word+')\\},get savedAt');
  if(!start||!exp||exp.index<=start.index||exp.index-start.index>200000)return null;
  const body=s.slice(start.index,exp.index),tail=s.slice(exp.index,exp.index+24000),end=one(tail,',useMystery:'+word+'\\}\\}\\(\\),');if(!end)return null;
  const exported=tail.slice(0,end.index),bindings={cfg:start.cfg,save:exp[1],ns:start.ns};
  for(const [k,field] of [['xp','xpForNext'],['rank','rankOf'],['region','currentRegion']]){
   const m=one(exported,','+field+':('+word+'),');if(!m)return null;bindings[k]=m[1];
  }
  const first=match(body,baseCurve,bindings);if(!first)return null;
  const grow=match(body.slice(first.end,first.end+1300),growthFn,first.ids);
  if(!grow||grow.end!==grow.text.length)return null;
  const funcs=match(body.slice(first.end+grow.end,first.end+grow.end+1200),xpFns,grow.ids);
  if(!funcs||funcs.end!==funcs.text.length)return null;
  const region=match(body,currentRegion,bindings),mapping=match(s,byChapter);
  if(!region||!mapping||!match(s,regionCache,{cache:mapping.ids.cache})||!one(s,escape(pace)))return null;
  const params=xpSourceParams(s);if(!params)return null;
  const id=funcs.ids,part=(key,end)=>funcs.text.slice(funcs.text.indexOf(','+id[key]+'=')+id[key].length+2,end?funcs.text.indexOf(','+id[end]+'='):-1);
  return Object.freeze({xp:part('xp'),rank:part('rank','xp'),region:region.text,mapping:mapping.text,save:'get S(){return '+bindings.save+'}',params});
 }catch{return null;}
}
function xpRuntime(ns,proof){
 try{
  const g=ns.Game,src=Function.prototype.toString,d=Object.getOwnPropertyDescriptor(g,'S');
  const p=xpLiveParams(ns.CONFIG),ok=!!proof&&!!p&&xpKey(p)===xpKey(proof.params)&&!d.set&&src.call(d.get)===proof.save&&src.call(g.xpForNext)===proof.xp&&src.call(g.rankOf)===proof.rank&&
   src.call(g.currentRegion)===proof.region&&src.call(ns.STORY.regionOf)===proof.mapping&&src.call(Object.getOwnPropertyDescriptor(ns.CONFIG,'CHAPTER_TIME_RATIO').get)===pace;
  if(ok)xpVerified.set(ns,{config:ns.CONFIG,key:xpKey(p),get:d.get,xp:g.xpForNext,rank:g.rankOf,region:g.currentRegion,mapping:ns.STORY.regionOf});else xpVerified.delete(ns);return ok;
 }catch{return false;}
}
// 仅读取当前账户的有限只读参数。只给出本级经验，不推断是否可升级、地区上限或所需道具。
function xpReader(ns,save){
 try{
  // 库存桥先核对存档身份；变率读取再核对已证明的原生 getter，防止沿用其他存档的经验。
  if(!save||typeof save!=='object')return null;
  const c=ns.CONFIG,story=ns.STORY,regs=story.REGIONS,chs=story.CHAPTERS,nat=Number.isSafeInteger;
  if(!Array.isArray(regs)||!regs.length||regs.length>128||!Array.isArray(chs)||!chs.length||chs.length>2000||!save.adv||
   !nat(save.adv.unlocked)||save.adv.unlocked<0||save.adv.unlocked>chs.length)return null;
  const params=xpLiveParams(c),verified=xpVerified.get(ns);if(!params)return null;
  if(verified){const g=ns.Game;if(verified.config!==c||verified.key!==xpKey(params)||verified.xp!==g?.xpForNext||verified.get!==Object.getOwnPropertyDescriptor(g,'S')?.get||verified.rank!==g.rankOf||verified.region!==g.currentRegion||verified.mapping!==story.regionOf||g.S!==save)return null;}
  else if(xpKey(params)!==xpKey(xpDefault))return null;
  const region=new Map();
  for(const r of regs){
   // 原生地区表的尾部包含只有展示信息的未开放世代；原生 find(key) / filter(base) 均忽略它们。
   if(r&&r!==regs[0]&&typeof r==='object'&&['key','base','ace','open','xp'].every(k=>!(k in r))&&Object.keys(r).length===3&&
    ['name','gen','color'].every(k=>Object.hasOwn(r,k))&&typeof r.name==='string'&&typeof r.gen==='string'&&typeof r.color==='string')continue;
   if(!r||typeof r.key!=='string'||region.has(r.key)||(r===regs[0]||r.base)&&(!Array.isArray(r.ace)||!Number.isFinite(r.ace[1])||r.ace[1]<=0)||
    r.base!=null&&(!nat(r.base)||r.base<0)||r.xp!=null&&(!Number.isFinite(r.xp)||r.xp<=0))return null;region.set(r.key,r);}
  let active;if(save.link?.side==='from')active=region.get(save.link.from);
  else{let n=save.adv.unlocked;const at=i=>region.get(chs[i]?.reg||'kanto');while(n>0){const here=at(n);if(!here)return null;if(here.open)break;n--;}active=at(n);}
  if(!active)return null;
  const factor=params.regions[active.key]??active.xp??1,steps=[{from:params.from,step:regs[0].ace[1]},...regs.filter(r=>r.base).map(r=>({from:r.base,step:r.ace[1]})).sort((x,y)=>x.from-y.from)];
  const ratio=(params.last/params.first)**(1/(params.chapters-1)),memo=new Map();
  const read=mon=>{
   const rank=mon.rank??0,l=mon.level,xp=mon.xp;if(!nat(rank)||rank<0||rank>params.rankMax||!nat(l)||l<1||l>=100||!nat(xp)||xp<0)return null;
   const key=l*(params.rankMax+1)+rank;let threshold=memo.get(key);
   if(threshold===undefined){let g=1;steps.forEach((s,i)=>{const end=Math.min(l,steps[i+1]?.from??Infinity);if(end>s.from)g*=(ratio**(1/s.step)*params.extra)**(end-s.from);});
    threshold=Math.floor(Math.floor(.8*Math.pow(l,2.4)+10)*g*params.scale*factor*params.rankXp**rank);
    // 已证实的原生入口直接核对实际值；同一名单仅按等级和阶级做一次纯读取。
    if(verified){const native=ns.Game.xpForNext(l,{rank});if(native!==threshold)return null;threshold=native;}memo.set(key,threshold);}
   if(!nat(threshold)||threshold<=0||xp>=threshold)return null;
   return {rank,xp,threshold,remaining:threshold-xp};
  };
  // 与当前地区/阶级的已核实曲线相同。只计算 XP 差额，绝不把希望的等级当作原生等级上限。
  read.budget=(mon,target)=>{
   const start=read(mon);if(!start||!nat(target)||target<=mon.level||target>100)return null;
   let required=start.remaining;
   for(let level=mon.level+1;level<target;level++){
    const next=read({level,rank:start.rank,xp:0});if(!next)return null;required+=next.threshold;if(!nat(required))return null;
   }
   return {target,requiredXp:required};
  };
  return read;
 }catch{return null;}
}

// 仅比较已存在的、自带完整确定性 tick 参数的普通挂单；成交、余额或撤单结果不是撮合回读。
function marketObservations(){
 let owner=null,build=null;const pending=new Map(),nat=n=>Number.isSafeInteger(n)&&n>=0;
 function reset(){owner=build=null;pending.clear();}
 function read(account,version,orders,views,cfg){
  if(account!==owner||version!==build){reset();owner=account;build=version;}
  if(!account||!version||!Array.isArray(orders)||!Array.isArray(views)||orders.length!==views.length||orders.length>20){reset();return false;}
  const mood=cfg?.SHINY_MOOD,golden=cfg?.SHINY_GOLDEN||[];
  if(!Array.isArray(mood)||mood.length!==4||mood.some(a=>!Array.isArray(a)||a.length!==3||a.some(n=>!Number.isFinite(n)))||
     !Array.isArray(golden)||golden.length>1024||golden.some(x=>typeof x!=='string'||x.length!==13)){reset();return false;}
  const cfgKey=JSON.stringify([mood,golden]),active=new Set(),uids=new Set();let mismatch=false;
  for(const o of orders){if(!o||active.has(o.id)||uids.has(o.mon?.uid)){reset();return false;}active.add(o.id);uids.add(o.mon?.uid);}
  for(const id of pending.keys())if(!active.has(id))pending.delete(id);
  for(let i=0;i<orders.length;i++){
   const o=orders[i],v=views[i],old=pending.get(o.id);
   if(!v||typeof o.id!=='string'||!/^world-\d{1,16}$/.test(o.id)||v.id!==o.id||o.world!==true||o.mon?.shiny!==true||!nat(o.mon.id)||
    typeof o.mon.uid!=='string'||!o.mon.uid||o.mon.uid.length>128||o.myst||o.sending||o.ask!=null||o.roll!=null||
    o.at!==Number(o.id.slice(6))||!nat(o.at)||!nat(o.expires)||!nat(v.marketNow)||typeof o.sure!=='boolean'||
    !Number.isFinite(o.tx)||o.tx<=0||!Number.isFinite(o.tp)||o.tp<0||
    [o.tf,o.tr,o.t0,o.tt,o.ta].some(x=>x!=null&&(!Number.isFinite(x)||x<0))){pending.delete(o.id);continue;}
   const key=JSON.stringify([o.mon.uid,o.mon.id,o.want,o.anyId,o.at,o.expires,o.sure,o.tx,o.tp,o.tf,o.tr,o.t0,o.tt,o.ta]);
   if(v.verdict==='waiting'&&v.forecast&&['match','return'].includes(v.forecast.outcome)&&nat(v.forecast.at)){
    pending.set(o.id,{key,cfgKey,outcome:v.forecast.outcome,at:v.forecast.at,observed:v.marketNow});continue;
   }
   pending.delete(o.id);
   if(!old||old.key!==key||old.cfgKey!==cfgKey||v.marketNow<old.observed)continue;
   if(v.verdict==='accepted'&&nat(v.ready)&&v.ready>0&&v.marketNow>=v.ready)mismatch||=old.outcome!=='match'||old.at!==v.ready;
   else if(v.verdict==='returning'&&!v.ready&&o.no===true&&v.marketNow>=o.expires-300000)mismatch||=old.outcome!=='return';
  }
  return mismatch;
 }
 return Object.freeze({read,reset});
}
// 两份已审查 0.6.40 原包的糖果读取、唯一 UID、原生用糖与保存链。当前仅开放安静页面规则下的批量，不继承旧活动内权限。
const candy640Keys=["S","savedAt","saveFailed","inSandbox","getMon","bagOk","useItem","expCandyXp","xpForNext","capFor","capped","rankOf","itemCount","currentRegion","save","holdSave","writeSave","stampMoney","moneyHeld","coinsHeld","itemsHeld"];
const candy640Spans=Object.freeze({"f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47":[[1190456,17],[1190474,24],[1190499,27],[1122926,6],[1148381,182],[1149806,398],[1160129,418],[1158934,188],[1125952,81],[1134740,48],[1134911,17],[1125877,71],[1157168,16],[1158384,184],[1122947,137],[1122768,9],[1122355,375],[1117295,224],[1117105,42],[1117237,54],[1116943,153]],"5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e":[[1190670,17],[1190688,24],[1190713,27],[1123144,6],[1148597,182],[1150022,398],[1160343,418],[1159149,188],[1126170,81],[1134955,48],[1135126,17],[1126095,71],[1157383,16],[1158599,184],[1123165,137],[1122986,9],[1122573,375],[1117514,224],[1117324,42],[1117456,54],[1117162,153]],"279cf4daccc126b521cc522d9eab0b46a28fc6f61db3fe986e8ccc383f02138b":[[1186070,17],[1186088,24],[1186113,27],[1121623,6],[1146964,182],[1148386,398],[1158433,418],[1157238,188],[1124648,81],[1133441,48],[1133612,17],[1124573,71],[1155417,16],[1156688,184],[1121644,136],[1121468,9],[1121056,375],[1115993,226],[1115802,42],[1115935,54],[1115639,154]],"b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9":[[1190165,17],[1190183,24],[1190208,27],[1123099,6],[1148593,182],[1150019,398],[1160115,423],[1158915,191],[1126158,81],[1135000,48],[1135171,17],[1126083,71],[1157088,16],[1158365,184],[1123120,136],[1122944,9],[1122529,378],[1117440,226],[1117249,42],[1117382,54],[1117086,154]],"95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336":[[1188317,17],[1188335,24],[1188360,27],[1122509,6],[1148006,182],[1149432,398],[1159527,423],[1158327,191],[1125568,81],[1134414,48],[1134585,17],[1125493,71],[1156500,16],[1157777,184],[1122530,136],[1122354,9],[1121939,378],[1116853,226],[1116662,42],[1116795,54],[1116499,154]]});
function candy640Proof(source,sha){const spans=candy640Spans[sha];return spans&&typeof source==='string'?spans.map(([at,len])=>source.slice(at,at+len)):null;}
function candy640Runtime(ns,proof,owned,xp){
 try{const g=ns.Game,src=Function.prototype.toString;
  return Array.isArray(proof)&&proof.length===candy640Keys.length&&ownedRuntime(ns,owned)&&xpRuntime(ns,xp)&&g.inSandbox()===false&&
   !!root.PCG_NATIVE_EXECUTION_COMPAT?.saveHooks(g)&&candy640Keys.every((k,i)=>src.call(['S','savedAt','saveFailed'].includes(k)?Object.getOwnPropertyDescriptor(g,k)?.get:g[k])===proof[i]);
 }catch{return false;}
}
// 当前原包的已有方块独立用量。购买仍要求独立的原生塔商店证明。
const nature640Keys=[["Game","feedTaste"],["Game","useMystery"],["Game","tastesOpen"],["Game","getMon"],["Game","bagOk"],["Game","itemCount"],["Game","save"],["TASTES","draw"],["TASTES","feed"],["TASTES","valid"],["TASTES","BASE"],["TASTES","mult"],["TASTES","natureOf"]];
const nature640Spans=Object.freeze({"6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e":[[1161737,189],[1161926,304],[1161300,43],[1149069,182],[1150498,398],[1157896,16],[1123349,136],[1068205,208],[1067397,808],[1068413,228],[1067012,14],[1067145,85],[1067230,167]],"f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47":[[1160993,184],[1161177,302],[1160556,43],[1148381,182],[1149806,398],[1157168,16],[1122947,137],[1067749,208],[1066941,808],[1067957,228],[1066556,14],[1066689,85],[1066774,167]],"5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e":[[1161207,184],[1161391,302],[1160770,43],[1148597,182],[1150022,398],[1157383,16],[1123165,137],[1068106,208],[1067298,808],[1068314,228],[1066913,14],[1067046,85],[1067131,167]],"279cf4daccc126b521cc522d9eab0b46a28fc6f61db3fe986e8ccc383f02138b":[[1159297,184],[1159481,302],[1158860,43],[1146964,182],[1148386,398],[1155417,16],[1121644,136],[1067543,208],[1066704,839],[1067751,224],[1066329,15],[1066459,81],[1066540,164]],"b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9":[[1160984,189],[1161173,304],[1160547,43],[1148593,182],[1150019,398],[1157088,16],[1123120,136],[1067855,208],[1067016,839],[1068063,224],[1066641,15],[1066771,81],[1066852,164]],"95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336":[[1160396,189],[1160585,304],[1159959,43],[1148006,182],[1149432,398],[1156500,16],[1122530,136],[1067542,208],[1066703,839],[1067750,224],[1066328,15],[1066458,81],[1066539,164]]});
function nature640Proof(source,sha){const spans=nature640Spans[sha];return spans&&typeof source==='string'?spans.map(([at,len])=>source.slice(at,at+len)):null;}
function nature640Runtime(ns,proof,owned){
 try{const g=ns.Game,src=Function.prototype.toString;return Array.isArray(proof)&&proof.length===nature640Keys.length&&ownedRuntime(ns,owned)&&g.inSandbox()===false&&
  !!root.PCG_NATIVE_EXECUTION_COMPAT?.saveHooks(g)&&root.PCG_NATIVE_PREDICTION_CONTRACT?.taste(ns)===true&&nature640Keys.every(([m,n],i)=>src.call(ns[m][n])===proof[i]);}catch{return false;}
}
// 镜像读取官方 CDN 时需要完整文件身份，短文件名不能作为跨域证明。
function reviewedBundleSha(build,script){
 if(!/^[a-f0-9]{10}$/.test(build))return null;
 const known=Object.keys(nature640Spans).filter(s=>s.startsWith(build));
 // 浏览器执行带 SRI 的原生脚本前已核验该声明。仅接受唯一的 SHA-256；不接纳自定义字段。
 const sri=/^sha256-([A-Za-z0-9+/]{43}=)$/.exec(script?.integrity||'');
 let declared=null;
 if(sri)try{const raw=root.atob(sri[1]);if(raw.length!==32)return null;declared=Array.from(raw,c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');}catch{return null;}
 if(declared&&(!declared.startsWith(build)||known.length&&known[0]!==declared))return null;
 return declared||(known.length===1?known[0]:null);
}
const api=Object.freeze({registry,rollout,reviewedBundleSha,candy640Proof,candy640Runtime,nature640Proof,nature640Runtime,ownedProof,ownedRuntime,xpProof,xpRuntime,xpReader,marketObservations});
root.PCG_NATIVE_CAPABILITIES=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
