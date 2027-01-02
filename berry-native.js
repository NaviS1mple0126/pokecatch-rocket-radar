// 原生续果：只接受已审核的果子种类、同物品保底及同族叠加。没有页面跳转、UI 刷新或存储直写。
(function(root){
'use strict';
const fruits=Object.freeze({'razz-berry':'capture','golden-razz-berry':'capture','cheri-berry':'rare','bluk-berry':'rare','nanab-berry':'rare','enigma-berry':'dex','pinap-berry':'xp','lansat-berry':'money','starf-berry':'shiny','rowap-berry':'roam','pomeg-berry':'horde'});
// 全包 SHA 是核对过背包事件委托、替换弹窗、保存链及闭包的输入；位置只用来从该份本机原包提取运行函数。
const profiles={"f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47":[[1157840,544],[1157168,16],[1157454,84],[1157775,64],[1106657,30],[1122947,137],[1190456,17],[1157227,45],[1525288,224]],"5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e":[[1158055,544],[1157383,16],[1157669,84],[1157990,64],[1106874,30],[1123165,137],[1190670,17],[1157442,45],[1524684,225]],"279cf4daccc126b521cc522d9eab0b46a28fc6f61db3fe986e8ccc383f02138b":[[1156126,562],[1155417,16],[1155698,125],[1156061,64],[1105513,30],[1121644,136],[1186070,17],[1155476,44],[1515653,221]],"b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9":[[1157797,568],[1157088,16],[1157369,125],[1157732,64],[1106835,30],[1123120,136],[1190165,17],[1157147,44],[1519766,222]],"95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336":[[1157209,568],[1156500,16],[1156781,125],[1157144,64],[1106248,30],[1122530,136],[1188317,17],[1156559,44],[1517353,221]],"443c0fff1a1908f1772dc05aaa6326f829a222e74a880a937e21078b7fc48682":[[1147299,591],[1146553,16],[1146850,133],[1147232,66],[1097358,30],[1113955,137],[1166547,17],[1146611,48],[1475176,218]],"a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4":[[1147613,591],[1146864,16],[1147164,133],[1147546,66],[1097340,30],[1113856,137],[1166869,17],[1146924,49],[1477094,218]],"a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f":[[1147038,582],[1146311,16],[1146604,131],[1146973,64],[1097293,30],[1113739,137],[1166043,17],[1146371,46],[1477088,218]],"a8d6877e98abb0276c9a0520c0fdcd29f847709432fad74938eeda8596b06623":[[1147031,582],[1146304,16],[1146597,131],[1146966,64],[1097286,30],[1113732,137],[1166036,17],[1146364,46],[1476428,218]],"ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171":[[1147047,582],[1146320,16],[1146613,131],[1146982,64],[1097302,30],[1113748,137],[1166053,17],[1146380,46],[1476319,218]]};
const methods=ns=>{const g=ns?.Game;return [g?.useBuffBerry,g?.itemCount,g?.buff,g?.buffFull,g?.time,g?.save,Object.getOwnPropertyDescriptor(g||{},'S')?.get,g?.addItem,ns?.Roaming?.boost];};
function sourceProof(source,sha){const spans=profiles[sha];return spans?spans.map(([at,len])=>source.slice(at,at+len)):null;}
// 核实外围整个执行链（包括活动果、原生确认、存档、锁、云钩子）和同一 Game 的作用域合同。
// 只忽略通过原素材格式验证的静态图像数据，以及有界日期/标题字面量；绝不忽略可执行的 UI 代码。
const contexts=Object.freeze({"25d3189c6210fcb59aa3275b3ddc6d77cfdcc1d414fd591a0b145caadfcc0d34":["d353f8192cd1db94ffc57e49332ef5fe3c4fa5e9dbb112fb5b246e891de7defd",1784,218],"3d71eae5fea4ca7dd2063568f9c58ca4ca9bf34b4b0ebf4079903622efdb7f31":["d353f8192cd1db94ffc57e49332ef5fe3c4fa5e9dbb112fb5b246e891de7defd",1784,218],"2f4c75ee7ffd225162f07675590ea58a1ee73b6a7dde44df23e6b4afd9a43e3a":["d353f8192cd1db94ffc57e49332ef5fe3c4fa5e9dbb112fb5b246e891de7defd",1784,218],"6bf87007f24876fa1f57be4f5a04a0a7aa2ec9a5108f0f91051437c34e3fe4fa":["d353f8192cd1db94ffc57e49332ef5fe3c4fa5e9dbb112fb5b246e891de7defd",1784,218]});
// 更新日志的日期仅用于本页详情 <small>；只承认原有翻译，或拆出的本地数字按任一排列拼接。
// 不擦除整个函数/页面。任何调用、赋值、访问其它对象、插入 HTML 或重用同一变量都不会通过。
function changelogDate(source){
 const key='.Changelog=function(){',p=source.indexOf(key);if(p<0||source.indexOf(key,p+1)>=0)return null;
 const head=source.slice(p,p+1800),m=head.match(/([A-Za-z_$][\w$]*)=\(\)=>\[([A-Za-z_$][\w$]*)\("janvier"\),(?:[A-Za-z_$][\w$]*\("[^"\\]{1,15}"\),){10}\2\("décembre"\)\],([A-Za-z_$][\w$]*)=([A-Za-z_$][\w$]*)=>\{const\[([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)\]=\4\.split\("-"\)\.map\(Number\);return /);
 if(!m)return null;
 const start=p+m.index+m[0].length,rest=source.slice(start,start+220),[,months,tr,,arg,y,mo,d]=m;
 if(new Set([y,mo,d,arg]).size!==4)return null;
 const standard=tr+'("{d} {month} {y}",{d:'+d+',month:'+months+'()['+mo+'-1],y:'+y+'})';
 const alternative=rest.match(/^([A-Za-z_$][\w$]*)\+"([-./ ])"\+([A-Za-z_$][\w$]*)\+"([-./ ])"\+([A-Za-z_$][\w$]*)\},/);
 let length=0;if(rest.startsWith(standard+'},'))length=standard.length;
 else if(alternative&&alternative[2]===alternative[4]&&[alternative[1],alternative[3],alternative[5]].sort().join(',')===[y,mo,d].sort().join(','))length=alternative[0].length-2;
 if(!length)return null;
 return source.slice(0,start)+'<PCG_BERRY_PURE_DATE>'+source.slice(start+length);
}
function contextSource(source,game){
 if(!game||!Number.isSafeInteger(game.start)||!Number.isSafeInteger(game.end)||game.start<0||game.end<=game.start||game.end>source.length)return null;
 const marked=source.slice(0,game.start)+'<PCG_BERRY_GAME:'+game.aliases.join(',')+'>'+source.slice(game.end);
 const cosmetic=root.PCG_NATIVE_PADDING_CONTRACT?.cosmeticSource?.(marked);
 const text=cosmetic&&changelogDate(cosmetic);if(!text)return null;
 const note=/\.CHANGELOG=\[(?:\{date:"\d{4}-\d{2}-\d{2}",title:"[^"\\<>\x00-\x1f]{1,200}"\},?){1,100}\],/g;
 const matches=[...text.matchAll(note)];if(matches.length!==1||matches[0][0].includes('}{'))return null;
 return text.slice(0,matches[0].index)+'.CHANGELOG=<PCG_BERRY_RELEASE_NOTES>,'+text.slice(matches[0].index+matches[0][0].length);
}
async function adaptiveProof(source,matchedGame,matchedDigest,matchedFields){
 try{
  if(typeof source!=='string'||source.length>12000000||!root.crypto?.subtle)return null;
  const lib=root.PCG_NATIVE_EXECUTION_COMPAT,game=matchedGame||lib?.berryGameFragment?.(source),context=contextSource(source,game);if(!context)return null;
  const sum=Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(context))),n=>n.toString(16).padStart(2,'0')).join('');
  let spec=contexts[sum],numbers=null;
  if(!spec){
   const contract=root.PCG_NATIVE_PADDING_CONTRACT,p=contract?.independentNumbers?.(source);
   const adapted=p?.changed&&contract.independentProjection(context,p,true);if(!adapted)return null;
   const digest=Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(adapted))),n=>n.toString(16).padStart(2,'0')).join('');
   // 只有三份完成数值组合原生回执复验的外围合同可继承；其余旧版现有权限不改变。
   if(!['3d71eae5fea4ca7dd2063568f9c58ca4ca9bf34b4b0ebf4079903622efdb7f31','25d3189c6210fcb59aa3275b3ddc6d77cfdcc1d414fd591a0b145caadfcc0d34','2f4c75ee7ffd225162f07675590ea58a1ee73b6a7dde44df23e6b4afd9a43e3a'].includes(digest))return null;
   spec=contexts[digest];if(!spec)return null;numbers=p.values;
  }
  const key='.Roaming=function(){',roam=source.indexOf(key);
  if(roam<0||source.indexOf(key,roam+1)>=0)return null;
  const fields=matchedGame?(matchedDigest===spec[0]&&matchedFields):await lib.berryGameExports(game,spec[0]);if(!fields)return null;
  return [...fields,source.slice(roam+spec[1],roam+spec[1]+spec[2]),...(numbers?[numbers]:[])];
 }catch{return null;}
}
function runtime(ns,proof){try{const fs=methods(ns);return Array.isArray(proof)&&(proof.length===fs.length||proof.length===fs.length+1&&root.PCG_NATIVE_PADDING_CONTRACT?.independentRuntime(ns,proof[fs.length]))&&fs.every((fn,i)=>typeof fn==='function'&&Function.prototype.toString.call(fn)===proof[i]);}catch{return false;}}
const refs=ns=>[ns?.Game,ns?.CONFIG,ns?.CONFIG?.BUFF_BERRIES,...methods(ns)];
const HOUR=3600000;
const expected={capture:[1.25,1],'golden-razz-berry':[1.5,2],'cheri-berry':[1,null,'common'],'bluk-berry':[2,null,null,'uncommon'],'nanab-berry':[2,null,null,'rare'],dex:[3],xp:[1.25],money:[1.25],shiny:[2],roam:[2],horde:[2]};
function sameRule(cfg,key,family){
 const row=cfg?.BUFF_BERRIES?.[key],r=expected[key]||expected[family];
 return !!row&&!!r&&cfg.BUFF_MIN===60&&cfg.BUFF_STACK===8&&cfg.BUFF_TOPUP===5&&row.family===family&&
  Object.keys(row).every(k=>['name','family','mult','rank','only','tier'].includes(k))&&
  [row.mult,row.rank,row.only,row.tier].every((v,i)=>(v??null)===(r[i]??null));
}
function create({namespace,scopeOf,revision,verified,verificationReason,allowLive=()=>false,sourceReady,busy,targetRate}){
 let used=0, grant=null;
 const fingerprint=r=>JSON.stringify([r.scope,r.revision,r.key,r.amount,r.until,r.stack,r.reserve,r.duration,r.purpose??'renewal',r.target??null,r.strict===true]);
 // 目标授权与续果授权绝不互换：目标 K/物种/档位/轮次和具体一颗果绑定在单次凭证中。
 function targetValid(request,c,ns){
  if(request.purpose==null||request.purpose==='renewal')return request.target==null;
  if(request.purpose!=='target'||request.stack!==false||request.duration!==60)return false;
  const t=request.target,a=c.adv,rate=targetRate?.(),base=rate?.base;
  if(!Number.isFinite(base)||base<=0||base>1||!['rare','dex','shiny','capture'].includes(fruits[request.key])||!t||!Number.isSafeInteger(t.K)||t.K<=c.save.wildN)return false;
  const roll=ns.Game.fixedRoll('wild',t.K),tier=roll<base?0:roll<Math.min(1,base*2)?1:roll<Math.min(1,base*4)?2:-1;
  if(!Number.isFinite(roll)||roll<0||roll>=1||tier!==t.tier)return false;
  return !!t&&Number.isSafeInteger(t.id)&&t.id>0&&!!ns.Game.DEX?.[t.id]&&Number.isSafeInteger(t.K)&&t.K>c.save.wildN&&
   Number.isSafeInteger(t.tier)&&t.tier>=0&&t.tier<=2&&t.key===request.key&&t.count===1&&typeof t.round==='string'&&t.round.length>0&&t.round.length<=180&&
   request.scope===scopeOf(c.save)&&a&&!a.event&&!a.zone&&!a.league&&!a.tower&&!a.pending&&!a.reward;
 }
 const reject=(reason,unavailable=false)=>({called:false,ready:false,reason,unavailable});
 // lost 是缓存；每轮都重新核实实际锁、原生实例和本地实物回执。
 const owns=(ns,g,s)=>g===ns.Game&&g.S===s&&g.inSandbox?.()===false&&g.saveFailed===false&&ns.TabLock?.lost===false&&ns.TabLock.mine?.()===true;
 const saved=(ns,s,key,family)=>root.PCG_NATIVE_EXECUTION_COMPAT?.localReceipt(ns,s,scopeOf,
  value=>[value.items?.[key]??0,value.buffs?.[family]??null])===true;
 return function handle(request,c){
  let called=false;
  try{
   const ns=namespace(),g=ns.Game,cfg=ns.CONFIG,key=request.key,s=c.save,family=Object.hasOwn(fruits,key)&&fruits[key];
   if(!sourceReady()||!owns(ns,g,s)||busy()||request.scope!==scopeOf(s)||request.revision!==revision())return reject('等待账号、原生弹窗和存档稳定');
   if(!verified()){
    // 已明确暂停不能转而点击背包达到同一消费；仅合同缺少时保留原生控件路径。
    if(!allowLive())return reject(verificationReason?.()||'原生续果授权已暂停');
    const live=root.PCG_NATIVE_EXECUTION_COMPAT?.growthLive?.(ns,'berry');
    if(live==='checking')return reject('正在核对当前原生续果接口');
    if(live!=='ready'){
    const reason=verificationReason?.()||'此构建的原地续果尚未核实';
    return reject(reason,!/运行模块已变化|已卸载|等待原生功能初始化或接口核实/.test(reason));}
   }
   if(!family||!sameRule(cfg,key,family))return reject('原生用果规则已变化');
   if(!targetValid(request,c,ns))return reject('目标果授权或闪点已变化，不消耗');
   if((request.strict===true||root.PCG_PAGE_POLICY?.strict?.()===true)&&typeof ns.App?.current!=='string')return reject('保持当前页面：等待原生页面身份恢复');
   const now=g.time(),slot=s.buffs?.[family],cur=g.buff(family,now),amount=g.itemCount(key);
   if(!Number.isSafeInteger(now)||!Number.isSafeInteger(amount)||amount!==request.amount||amount<=request.reserve||!Number.isSafeInteger(request.reserve)||request.reserve<0||request.reserve>999999999||
     !Number.isSafeInteger(request.duration)||request.duration<60||request.duration>480||request.duration%60!==0||typeof request.stack!=='boolean')return reject('背包或续果方案已变化');
   // 永不替换正在生效的另一种同族果；原生确有高阶替换二次确认。
   if(slot&&(!Number.isSafeInteger(slot.until)||slot.until>now&&(!cur||cur.key!==key)))return reject('需要确认同类果效替换，请在原生背包操作');
   const until=cur?.until||0;
   if(cur&&cur.key!==key||until!==request.until||Boolean(cur)!==request.stack||cur&&(g.buffFull(cur,now)||until-now+HOUR>request.duration*60000+300000))return reject('果效已变化或已达授权上限');
   const ts=Date.now();
   if(!Number.isSafeInteger(request.action)||request.action<=used||!Number.isSafeInteger(request.deadline)||request.deadline<ts||request.deadline>ts+500)return reject('用果请求已过期');
   if(request.command==='berryCheck'){
    grant={id:request.action,key:fingerprint(request),expires:ts+5000,save:s,strict:root.PCG_PAGE_POLICY?.strict?.()===true};return {ready:true,called:false,grant:grant.id};
   }
   if(request.command!=='berryRenew'||!grant||request.grant!==grant.id||request.action<=grant.id||grant.key!==fingerprint(request)||grant.save!==s||grant.strict!==(root.PCG_PAGE_POLICY?.strict?.()===true)||ts>grant.expires)return reject('续果意图已失效');
   if(!saved(ns,s,key,family)||!owns(ns,g,s))return reject('当前原生标签、库存或果效尚未落盘');
   const page=ns.App?.current,unchanged=root.PCG_NATIVE_PADDING_CONTRACT?.interaction?.(page);
   grant=null;used=request.action;called=true;
   const result=g.useBuffBerry(key),after=g.time();
   if(result)g.save(); // 与实际点击同序：原生拒绝时不保存；使用后只请求一次原生保存。
   const expiry=t=>cur?Math.min(until+HOUR,t+8*HOUR):t+HOUR;
   const ok=!!result&&ns.App?.current===page&&(!unchanged||unchanged())&&g.S===s&&scopeOf(s)===request.scope&&revision()===request.revision&&g.saveFailed!==true&&
    g.itemCount(key)===amount-1&&result.key===key&&!result.replaced&&result.stacked===!!cur&&
    Number.isSafeInteger(result.until)&&Number.isSafeInteger(after)&&after>=now&&result.until>=expiry(now)&&result.until<=expiry(after)&&s.buffs?.[family]?.until===result.until&&owns(ns,g,s)&&saved(ns,s,key,family);
   return {called,ok,...(ok?{until:result.until}:{reason:'原生用果结果待核对'})};
  }catch{return {called,ok:false,reason:called?'原生用果结果待核对':'原生续果条件尚不完整'};}
 };
}
root.PCG_BERRY_NATIVE=Object.freeze({sourceProof,adaptiveProof,runtime,refs,create});
if(typeof module==='object'&&module.exports)module.exports={contextSource};
})(globalThis);
