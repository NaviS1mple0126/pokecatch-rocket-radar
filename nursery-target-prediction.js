// Capability verification for a future content-addressed game build. A known version is the
// offline fast path. For a new version the only permissible source is this page's ALREADY
// loaded, same-origin bundle: never fetch over the network, evaluate it, or touch a save.
(function(root){
'use strict';
const refs=['c66a5bfb29','9cd34683c1'],origins=['https://pokecatch-online.app','https://pokecatch-online.netlify.app','https://pokecatch-online.pages.dev'];
const spans={"special":["t.SPECIALS=function(){","t.KALOS={"],
"forms":["t.FORMS=function(){","t.CONFIG={"],
"pension":["PENSION:{",",BERRY_BADGES:"],
"family":["Object.values(a.PENSION.LAYS||{})","+a.DUP_XP_MARGIN)"],
"roster":["{kanto2:\"johto\"}","?.KALOS_PREVIEW)||"],
"breeder":["=a.PENSION,","=a.ONLINE_TRADE;"],
"local":["get eggServer(){",",async eggOpen("],
"clock":["t.Clock=function(){","t.DayFile="],
"tradeConfig":["WORLD_TRADE:{",",MARKET:{"],
"market":["t.WorldTrade={","t.MarketFx=function(){"],
"match":["?.ON&&t.WorldTrade||null,",".worldOuts:[]"],
"create":[".SHINY_TICK_FIRST",".roll>=Math.min(.95,"],
"settle":[".roll>=Math.min(.95,","\"world-back\""],
"withdraw":["\"world-withdraw\"","\"world-withdraw\""],
"climate":[".SHINY_GOLDEN?.includes(",".SHINY_GOLDEN?.includes("],
"demand":["function(){const a=()=>t.CONFIG.WORLD_TRADE,",".SHINY_WAIT/1.2/"],
"ask":[".roll>=Math.min(.95,",".roll>=Math.min(.95,"],
"nurse":[".pension().mons.every(","NURSE_EGGS:"],
"candyLimits":["MAX_LEVEL:100,LEVEL_CAP_MARGIN:","TIME_WEIGHTS:"],"candyXPConfig":["XP_GROWTH_FROM:","DUP_XP_MARGIN:"],"candyItems":["EXP_CANDIES:{","SHOP_QTY:"],"candyRank":["RANK_XP:","MILESTONES:"],"candyCurve":["Math.floor(.8*Math.pow(","a.OFFLINE_MAX_LEVELS:1/0"],"candyNative":["a.EXP_CANDY_MULT??1","===\"rare-candy\"){"],"candyRegion":["levelCap(a)","gymTeam(a"]};
// Wider than just exported signatures: includes the private layer/egg producer, hatch, family
// helpers, and actual matcher, native order projection, fee and cancellation logic. If the
// minifier renames variables, conservatively report unknown rather than guess equivalence.
const pins={"special":["6a9fbdb2a524363439d6a3dea3ec1e3dfc0025ac473f68fead0fc281b3d25100","921cae3485a110b02999ce76fcb103d655519b5f29f5ee8156b8908ac4fcda62"],
"forms":["22277c4f86b497042057f6e506b0ec4695251704bd6062363b27871f3392fa16","3081bfdb02aee52ef3b1823d5567474589c13ce253617926b57c4f06042cf0e5"],
"pension":["fa13c51b5d079a03d3f9eab6104f55ffaeed4bb3e0a24d459e92fef91d5750c8","b4771e60877611d67457a1525e0757d3d22c555d9a1500b28be6aa9066ca94eb"],
"family":["d3aae54d510d8001cbadd527da4ddb9f1b6f59711ca5d9a41f4247a696bef19e","c9a27d1bbc3adb38308b758f13f9d13d419b63a4526beb976202246ba4c13bb2"],
"roster":["8f3230e4f8840829eaf3503bb091e455731a4b1d8a42041e501be91f2da7fe9d","0c3edbc9be16e3a5b388f630570c6ef17d330cfca1efda0e93739440ed04fb0b"],
"breeder":["e359c98d4d836620b36992bf004c7b85253867166f8eb8e463f40e8a38ad7813","2f81a6ee611208cdbfba3b17f609974efd91fdb6203e273c1932c3dbeffb0215"],
"local":["63f1250874d214cae0c79289003179ba1dd226dc72b308565a533ee17b8e079a","f8b0ed46e490931b49ca820ce07f36109355ded4212faca31975a19d00124fed"],
"clock":["7c831d85172f2adfbecc3c93f47fa5f45041a77775981b3549a6f8780a4258f5","7ab79d743c82fe017c46c2173ee5c58e07c3ec1e9cbb43817691fe0f6c2adc76"],
"tradeConfig":["d45aa7e230cfe160e550694a3b7a790727b9618d341d09c5f728660967eef140","02e38b6efe94de8bb21e65984fb6587a81d3d65a586b15a2d5e7406c75c4a760"],
"market":["d916b8ce2ca514069986af5333ecb42d847e57dac4faa74ce9193ff8ba426680","51c8bee8b808b37068dfceab84b79b3c6593b16ea1156070c730d44f4ae28345"],
"match":["0530df99f9ced09026333e6a7367c6c4e073d9fcfce956db72fccc90bae7ce0e","ddb6076b48aa2e4959effae400aa55e4660862748da3d18ff14a3ace65dc343a"],
"create":["5c9229e33af30aede619b747b439fcac51c90210951d3375f92430b5f5fe697a","986b6ee8c4750048915011214455e30565d6bc7eb53815508451c5558ee3efde"],
"settle":["c07e4e3700c8e29d25d62bd17b742df1dc3efb183d176575c18e9395b9992133","1228fb7422d36bd5fa1a5860b5197233b449a5d37476745c1c96d6dc681daf5a"],
"withdraw":["73d50fa04182f00ea72fca3a78f4301ad90e9a8f29be8019c1d5d4d2e2003076","cd306ad76cbb7ca1c144cff0d472813af9dbcbb6e704ada983eb3a6596477b4e"],
"climate":["b27909efe15599978877b3e6c2686e30895af83e1d8527dd42d2effcb4a85621","17afc6390f6e2891764621bf4c3115ea69bb4701ce4b9794770e6031bdf5fadb"],
"demand":["6dc3c1febbb31fe2b35cb8bf7f5f5496fec00ee02b740b77975f40cc10ec1eed","a60e59e072c31241c2b0a0f92408c916e1cd3b6e5ecebe2915789e14bcf0f962"],
"ask":["a9059b05125e260c4eef4a58db68c36e12aeec9233f09163481b9d8d35c6881e","1fd12cc32ca03a86d85e7a96b9ae4c744661fca11c73c05aa0876349761ba7e8"],
"nurse":["d41e397ec7087d1e1712709e83983502558a8d809f4fec917140d5e53a09c7d3","609b00da46bbd50c85cef25c62a14c771beb524b1ae28d33c3b626318f7c78a4"],
"candyLimits":["06e9b3a17a09263f155173273d86d7b8068ffef8aa13c0183111ce6de07d32ac","06e9b3a17a09263f155173273d86d7b8068ffef8aa13c0183111ce6de07d32ac"],"candyXPConfig":["747d767cb85ec25c632a2b667df1b85ead0861cee7892ecf158909c67081e3e5","747d767cb85ec25c632a2b667df1b85ead0861cee7892ecf158909c67081e3e5"],"candyItems":["c6ad79636c431ecf511e144aeda9f4edd792c4e888a64eab5e2c5459b5d6ec41","c6ad79636c431ecf511e144aeda9f4edd792c4e888a64eab5e2c5459b5d6ec41"],"candyRank":["7cdc97197cdef7c45c26106cff69060e54f87168b9b3c4bb6d3359feeabde06e","437555a1e7c6f95a1ffeec7e20cae7270ca68da30b34bc8b706a063865e953fb"],"candyCurve":["8cae509d996d4ccd3fbd77716421b20eb76e0d4910c7d8b8f71f330dde3ddaea","2156ede2dd9970ed3b145b763309f44f8f04f5b1add568c8d586de43fe6ce422"],"candyNative":["4e02de5889f4268525386748398eac0bb3e3f232f53bd28a1ca4f5d1fcf8bc4b","1fdb3785128cf21247a5274a3c0499c152b27e971f12a85c0e2beac593fdc9ac"],"candyRegion":["5b2a1f6bd801db762e3d6040d000d6623dfa62c674be094ce304319720fc4162","e27c3248c06aa02283140d8d053c0e1a81aade906c42c317f9389f112061eec0"]};
const needs={egg:['family','roster','breeder','pension','forms','special','nurse','local'],
 trade:['clock','market','climate','match','ask'],timing:['clock','market','climate','demand','match','create','tradeConfig'],
 withdraw:['clock','market','climate','match','ask','tradeConfig','settle','withdraw'],
 candy:["candyLimits","candyXPConfig","candyItems","candyRank","candyCurve","candyNative","candyRegion"]};
const hex=buf=>Array.from(new Uint8Array(buf),n=>n.toString(16).padStart(2,'0')).join('');
function section(source,key){
 const [first,last]=spans[key];let a=source.indexOf(first),b=source.indexOf(last);
 if(a<0||b<a||source.indexOf(first,a+1)>=0||source.indexOf(last,b+1)>=0)return null;
 if(key==='match'){const start=source.lastIndexOf('const{$:',a);if(start<0||a-start>1000)return null;a=start;}
 if(key==='create'){a=source.lastIndexOf('function ',a);b=source.indexOf('async function ',b);}
 if(key==='settle'){a=source.indexOf('async function ',a);b=source.indexOf('function ',b);}
 if(key==='withdraw'){a=source.lastIndexOf('async function ',a);b=source.indexOf('async function ',b);}
 if(key==='ask'){a=source.lastIndexOf('const ',a);b=source.indexOf('async function ',b);}
 if(key==='climate'){for(let i=0;i<3;i++)a=source.lastIndexOf('function ',a-1);b=source.indexOf('function ',b);}
 if(key==='demand'){b=source.indexOf('>>>0}',b);if(b<0)return null;b+=5;}
 if(key==='candyCurve'){a=source.lastIndexOf('const ',a);b=source.indexOf('function ',b);if(b<0)return null;b=source.indexOf('function ',b+9);}
 if(key==='candyNative'){for(let i=0;i<3;i++)a=source.lastIndexOf('function ',a-1);b=source.indexOf('function ',b);}
 if(key==='nurse'){const end=source.indexOf('});function ',a);if(end>=0&&end<b)b=end;}
 if(a<0||b<=a||b-a>128*1024)return null;
 return source.slice(a,b);
}
const MAX=12*1024*1024;
async function inspect(bytes,build){
 if(!/^[a-f0-9]{10}$/.test(build)||!bytes?.byteLength||bytes.byteLength>MAX)return {};
 const hash=async x=>hex(await root.crypto.subtle.digest('SHA-256',x));
 if(!(await hash(bytes)).startsWith(build))return {};
 const source=new TextDecoder('utf-8',{fatal:true}).decode(bytes),enc=new TextEncoder();
 // Yield to the browser after each component instead of synchronously scanning the whole
 // source for every marker on a single frame. Only result strings survive this verification.
 const actual={};for(const k of Object.keys(spans)){const s=section(source,k);actual[k]=s===null?null:await hash(enc.encode(s));}
 return Object.fromEntries(Object.entries(needs).map(([cap,keys])=>[cap,refs.find((_,i)=>keys.every(k=>actual[k]===pins[k][i]))||null]));
}
async function cachedBytes(env,url){
 // only-if-cached cannot fall back to network. With a controlling Service Worker it could
 // still be intercepted, so use only an explicit local Cache Storage hit in that situation.
 let r;
 if(env.caches?.match)try{r=await env.caches.match(url);}catch{/* Cache Storage unavailable */}
 if(!r&&!env.navigator?.serviceWorker?.controller&&env.fetch)
  r=await env.fetch(url,{mode:'same-origin',cache:'only-if-cached',redirect:'error',credentials:'same-origin'});
 if(!r?.ok||r.status!==200||r.url!==url||r.redirected||Number(r.headers?.get?.('content-length'))>MAX)return null;
 const reader=r.body?.getReader();if(!reader)return null;
 const chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;
   if(!value?.byteLength||(size+=value.byteLength)>MAX){await reader.cancel();return null;}chunks.push(value);}}
 finally{reader.releaseLock();}
 const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}return data;
}
function bind(url,ns){
 let parsed;try{parsed=new URL(url);}catch{return ()=>null;}
 const build=/^\/bundle\/app\.([a-f0-9]{10})\.js$/.exec(parsed.pathname)?.[1];
 if(!build||!origins.includes(parsed.origin)||parsed.origin!==root.location?.origin||parsed.search||parsed.hash||parsed.href!==url)return ()=>null;
 let profiles=null,started=false,problem=null;const seen=new Map(),changed=new Set();
 const reason=cap=>changed.has(cap)?'游戏运行模块已变化，刷新后重新核实':refs.includes(build)?null:problem||(profiles?profiles[cap]?null:'本功能的游戏规则与已验证版本不同，需更新插件核实':started?'正在本机核实此版本的游戏规则':'等待核实此版本的游戏规则');
 const resolve=(cap,current)=>{
  if(ns!==current||!Object.hasOwn(needs,cap)||changed.has(cap))return null;
  const known=refs.includes(build);if(known&&cap!=='candy')return build;
  if(!known&&!profiles){
   if(!started){started=true;if(!root.crypto?.subtle){profiles={};problem='浏览器无法验证本机游戏规则';}
    else cachedBytes(root,url).then(b=>{if(b)return inspect(b,build);problem='未找到本机已缓存的游戏代码，正常刷新游戏后可重新核实';return {};}).then(p=>{profiles=p;},()=>{profiles={};problem='无法读取本机游戏缓存，正常刷新游戏后可重新核实';});}
   return null;
  }
  if(!known&&!profiles[cap])return null;
  // Scope is the captured namespace and actual module instances, NOT the user's save or
  // calendar. A replaced native module/function invalidates authorization for this document.
  try{const g=ns.Game,m=ns.WorldTrade,c=ns.CONFIG;
   const values=cap==='egg'?[g,c?.PENSION,ns.FORMS,ns.SPECIALS,ns.Cloud,g?.pensionTick,g?.hatchEgg,g?.eggRate,g?.fixedRoll,g?.canLay,g?.pensionLayers,g?.isDup]:
    cap==='candy'?[g,c?.EXP_CANDIES,c?.UNDERGROUND,ns.STORY,g?.getMon,g?.bagOk,g?.useItem,g?.expCandyXp,g?.xpForNext,g?.capFor,g?.capped,g?.rankOf,g?.itemCount,g?.currentRegion]:[m,c?.WORLD_TRADE,ns.Screens?.trade,ns.Clock,m?.speed,m?.mood,...(cap==='timing'?[m?.delayMin,m?.shinyDemand,m?.moodLevel]:[]),...(cap==='withdraw'?[g,g?.walletMoney,g?.tierIndex]:[])];
   if(values.some(x=>x==null))return null;
   const old=seen.get(cap);if(old&&old.some((v,i)=>v!==values[i])){changed.add(cap);if(profiles)profiles[cap]=null;return null;}
   if(!old)seen.set(cap,values);return known?build:profiles[cap];
  }catch{return null;}
 };
 return Object.freeze(Object.assign(resolve,{reason}));
}
root.PCG_GAME_COMPAT=Object.freeze({bind,inspect});
})(typeof globalThis==='undefined'?this:globalThis);
// Read-only adapter for the verified native breeder. No game state, roll inputs or receipts
// are persisted. Never call tick/lay/open/hatch; server outcomes stay unknown until confirmed.
(function(root){
'use strict';
const builds=new Set(['c66a5bfb29','9cd34683c1']), nn=n=>Number.isSafeInteger(n)&&n>=0, id=n=>nn(n)&&n>0,
 uid=s=>typeof s==='string'&&s.length>0&&s.length<=128, prob=n=>Number.isFinite(n)&&n>=0&&n<=1,
 bad=(reason,eggId=null)=>({known:false,eggId,familyKey:null,owned:null,cap:null,remaining:null,reason}),
 unknown=(reason,base={})=>({known:false,reason,source:'unknown',eggIndex:null,actualParentKnown:false,actualParentUid:null,boostQueued:null,berryStock:null,opportunities:[],eggs:[],watchedUids:[],ownedMatches:[],ownedMatchesKnown:false,...base});
function locks(c){const a=c?.config?.PENSION?.SHINY_LOCK;return a===undefined&&c?.expectedBuild==='c66a5bfb29'||Array.isArray(a)&&a.length<=256&&a.every(id);}
function common(c){return !!c&&builds.has(c.expectedBuild)&&locks(c)&&c.game?.S===c.save&&Array.isArray(c.save?.mons)&&Array.isArray(c.save.pension?.mons)&&Array.isArray(c.save.pension.eggs)&&c.save.pension.mons.length<=4&&c.save.pension.eggs.length<=4;}
// canLay may bootstrap mega inventory for Audino. Never let a read initialize that ledger.
function canInspect(c,m){
 const base=c.forms?.baseOf?.(m.id)??m.id;
 return base!==531||!!(c.save.mega?.g&&c.save.mega?.s);
}
function species(c,m){const cfg=c.config.PENSION;if(!cfg.LAYS||!id(m?.id))return null;
 const e=cfg.LAYS[m.id]??c.forms.eggOf(m.id)??c.game.famHead(m.id);return id(e)&&c.game.DEX?.[e]?e:null;}
function spiky(c,m,e){const rule=c.config.PENSION.SPIKY_PICHU;return rule&&rule.egg===e&&rule.parents?.includes(m.id)&&rule.rate>0?rule:null;}
function stable(c,e){return Array.isArray(c.forms.LIST)&&!c.forms.LIST.some(f=>f?.base===e&&(f.female||f.weather?.length));}
// Full native regional shiny pool includes held and escrow Pokémon. Count legal identical
// offspring by appending to a detached pool, not by mutating ownedMons or merely counting dex slots.
function family(c,m,exactEggId){
 try{
 if(!common(c)||!uid(m?.uid)||m.lent||!id(m.id)||m.id===c.game.DITTO)return bad('原生亲代不可用');
 const g=c.game,usual=species(c,m);if(!usual||!canInspect(c,m)||g.canLay(m)!==true)return bad('亲代当前不可产蛋',usual);
 const alt=spiky(c,m,usual),e=exactEggId??usual;
 if(!id(e)||e!==usual&&e!==alt?.form||exactEggId==null&&alt)return bad('实际蛋种待确认',usual);
 if(c.config.PENSION.SHINY_LOCK?.includes(e))return bad('游戏限定该蛋种不能自然产出异色',e);
 if(!stable(c,e)||!g.DEX[e]||c.specials?.noShiny?.(e)!==false||g.DEX[e].unique||g.DEX[e].legendary||g.DEX[e].mythical)return bad('孵化形态或异色资格待确认',e);
 const orig=g.homeKey(g.regOf(m)),home=g.homeKey(c.forms.regionOf(e)||orig);
 if(!uid(orig)||!uid(home)||!uid(g.groupOf(home))||g.groupOf(orig)!==g.groupOf(home))return bad('地区归属待确认',e);
 const raw=g.famPool(home,true),head=g.famRoot(e);
 if(!Array.isArray(raw)||!id(head))return bad('家族库存不可读',e);
 const pool=raw.filter(x=>g.famRoot(x.id)===head);
 if(pool.some(x=>x.shiny!==true||!uid(x.uid))||new Set(pool.map(x=>x.uid)).size!==pool.length)return bad('家族个体身份不完整',e);
 const each={id:e,reg:home,shiny:true},origCount=pool.length,places=g.famPlaces(e),free=g.famFree(e,pool);
 if(!Array.isArray(places)||!places.every(id)||!nn(free)||free>places.length+1||places.length>128)return bad('家族容量未核实',e);
 const cfg=c.config.PENSION;
 if(cfg.ONE_ONLY!=null&&!Array.isArray(cfg.ONE_ONLY))return bad('特殊家族容量待确认',e);
 const special=Object.values(cfg.LAYS).includes(e)||cfg.ONE_ONLY?.includes(e)===true;
 const shadow=pool.slice();let remaining=0;
 for(let i=0;i<=places.length+2;i++){
  const same=shadow.some(x=>x.id===e),before=g.unplaced(e,shadow),after=g.unplaced(e,[...shadow,each]);
  if(!nn(before)||!nn(after)||after<before)return bad('家族名额判断异常',e);
  const duplicate=same&&(special||after!==before);
  if(i===0&&(g.isDup(each,home)!==duplicate||g.isDup(each,orig)!==duplicate))return bad('原生重复判断不一致',e);
  if(duplicate)return {known:true,eggId:e,familyKey:JSON.stringify([g.groupOf(home),head]),owned:origCount,cap:origCount+remaining,remaining,reason:null};
  shadow.push(each);remaining++;
 }
 return bad('未能验证家族上限',e);
 }catch{return bad('家族容量暂不可读');}
}
function eggRow(c,e,local,time){
 if(!uid(e?.uid)||!id(e.id)||!c.game.DEX?.[e.id]||!nn(e.laidAt)||!nn(e.hatchAt)||e.hatchAt<e.laidAt)return null;
 const ready=nn(time)&&time>=e.hatchAt,exactForm=stable(c,e.id);let state='unknown';
 // A shiny-locked species ignores even an old server 'so'. Native explicit gift
 // shininess wins over that lock; malformed evidence is never promoted to a shiny.
 if(c.config.PENSION.SHINY_LOCK?.includes(e.id))state=!('shiny' in e)||e.shiny===false?'ordinary':e.shiny===true?'shiny':'unknown';
 else if(e.so===0||e.so===1)state=e.so?'shiny':'ordinary';
 else if(!('so' in e)&&typeof e.shiny==='boolean')state=e.shiny?'shiny':'ordinary';
 else if(local&&!('so' in e)&&!('shiny' in e)&&nn(e.k)){
  const roll=c.game.fixedRoll('egg',e.k,0),rate=c.game.eggRate(e);
  if(prob(roll)&&roll<1&&prob(rate))state=roll<rate?'predicted-shiny':'predicted-ordinary';
 }
 if(['shiny','predicted-shiny'].includes(state)&&(!exactForm||c.specials?.noShiny?.(e.id)!==false))state='unknown';
 let familyKey=null;
 if(exactForm){try{
  // Missing region of a gift may depend on a story chapter: do not assign today's region.
  const region=c.forms.regionOf(e.id)||e.reg,head=c.game.famRoot(e.id);
  if(uid(region)&&id(head)){const home=c.game.homeKey(region),side=uid(home)&&c.game.groupOf(home);if(uid(side))familyKey=JSON.stringify([side,head]);}
 }catch{/* missing native region or family evidence */}}
 return {uid:e.uid,familyKey,confirmed:state==='shiny'||state==='ordinary',deterministic:state.startsWith('predicted-'),id:e.id,parentUid:uid(e.pa?.uid)?e.pa.uid:null,eggIndex:nn(e.k)?e.k:null,shinyState:state,exactForm,ready};
}
function ownedWatch(save,watch=[]){
 if(!Array.isArray(watch)||watch.length>128||watch.some(u=>!uid(u))||new Set(watch).size!==watch.length)return {ownedMatches:[],ownedMatchesKnown:false};
 if(!watch.length)return {watchedUids:[],ownedMatches:[],ownedMatchesKnown:true};
 const away=new Set(),slots=save.under?.slots??[];
 if(!Array.isArray(slots)||slots.some(s=>s?.mons!=null&&!Array.isArray(s.mons))||['mktOut','worldOuts'].some(k=>save[k]!=null&&!Array.isArray(save[k])))return {ownedMatches:[],ownedMatchesKnown:false};
 for(const x of [save.tradeOut,save.tradeIn,...save.mktOut||[],...save.worldOuts||[]])if(uid(x?.mon?.uid))away.add(x.mon.uid);
 const wanted=new Set(watch),seen=new Map();for(const m of [...save.mons,...save.pension.mons.map(x=>x.mon),...slots.flatMap(s=>s?.mons||[])]){
  const u=typeof m==='string'?m:m?.uid;if(wanted.has(u)){if(seen.has(u))seen.set(u,null);else seen.set(u,m);}
 }
 const ownedMatches=[];let exact=!watch.some(u=>away.has(u));
 for(const [u,m] of seen){
  if(!id(m?.id)||m.lent||typeof m.shiny!=='boolean'||/^(?:t|c|f):/.test(u)||away.has(u)){exact=false;continue;}
  if(m.shiny===true)ownedMatches.push({uid:u,id:m.id,shiny:true});
 }
 // An ambiguous watched identity is not evidence of absence or duplicate-to-XP.
 return {ownedMatches,ownedMatchesKnown:exact,watchedUids:exact?watch.slice():[]};
}
function berryStock(c){
 try{const n=c.game.itemCount('belue-berry'),raw=c.save.items?.['belue-berry']??0;
 return c.save.items&&nn(raw)&&nn(n)&&n===raw?n:null;}catch{return null;}
}
function project(c){
 try{
 if(!common(c)||!uid(c.scope))return unknown(c?.compatReason||'当前游戏版本或培育屋状态未核实');
 const {save,game:g}=c,p=save.pension,local=c.config?.SOLO===true&&c.cloud?.eggServer===false,
 next=nn(p.laid)?p.laid:null,queue=p.bx??0,gifts=p.wait??[],parents=c.parentUids;
 const time=c.clockSure===true?g.time():null,eggs=p.eggs.map(e=>eggRow(c,e,local,time));
 if(eggs.some(e=>!e)||new Set(eggs.map(e=>e.uid)).size!==eggs.length)return unknown('蛋位记录不完整');
 const base={...ownedWatch(save,c.watchUids),eggIndex:next,boostQueued:nn(queue)&&queue<=4?queue:null,berryStock:berryStock(c),eggs,opportunities:[],source:local?'native-local':'native-unconfirmed'};
 if(!Array.isArray(parents)||parents.length>128||parents.some(x=>!uid(x))||new Set(parents).size!==parents.length)return unknown('繁育名单身份冲突',base);
 const seated=new Set(p.mons.map(x=>x?.mon?.uid)),roster=new Map(),selected=new Set(parents);
 for(const m of [...save.mons,...p.mons.map(x=>x?.mon)])if(selected.has(m?.uid))roster.set(m.uid,roster.has(m.uid)?null:m);
 const capacities=new Map(),capacityFor=(m,e)=>{
  // Memo exists for one frozen reading only; never reuse across native save changes.
  const key=JSON.stringify([m.id,m.shiny===true,g.regOf(m),e]);
  if(!capacities.has(key))capacities.set(key,family(c,m,e));return {...capacities.get(key)};
 };
 let draw,kindDraw;
 
 let reason=!local?'异色由游戏确认，暂不能预判':next==null?'等待真实产蛋序号':!Array.isArray(gifts)||gifts.length?'前方有待入槽的赠礼蛋':base.boostQueued==null?'已喂靛莓果队列不明':null;
 if(!reason&&(save.trainer?.id==null||save.trainer?.since==null))reason='账号身份未核实';
 if(!reason&&eggs.some(e=>e.eggIndex!=null&&e.eggIndex>=next))reason='蛋序号与现有蛋不一致';
 // Counterfactual parent outcomes do not imply that the current roster will select that parent.
 // Prerequisite helpers run only when the pension already exists; order is exactly native layer order.
 base.actualParentKnown=false;base.actualParentUid=null;
 if(!reason&&p.mons.every(x=>uid(x?.mon?.uid)&&canInspect(c,x.mon))&&typeof g.pensionLayers==='function'&&typeof g.pensionDitto==='function'){
  const ditto=g.pensionDitto(),layers=g.pensionLayers();
  if(ditto&&ditto.id===g.DITTO&&p.mons.some(x=>x.mon===ditto)&&Array.isArray(layers)&&layers.length>0&&layers.length<4&&layers.every(x=>p.mons.includes(x))&&new Set(layers.map(x=>x.mon.uid)).size===layers.length&&layers.every(x=>x.mon!==ditto)){
   const r=g.fixedRoll('egg',next,1);
   if(prob(r)&&r<1){base.actualParentKnown=true;base.actualParentUid=layers[Math.floor(r*layers.length)].mon.uid;}
  }
 }
 const cfg=c.config.PENSION;
 if(!reason&&(cfg.SHINY_BERRY!=='belue-berry'||cfg.SHINY_BERRY_MULT!==2||cfg.SHINY_BERRY_MAX!==4))reason='游戏喂果规则已变化';
 for(const u of parents){
  const row={uid:u,eggId:null,shiny:null,withBerry:null,classification:'unknown',deterministic:false,seated:seated.has(u),selectedNow:base.actualParentKnown?base.actualParentUid===u:null,capacity:bad('亲代不在可用库存'),reason};
  base.opportunities.push(row);
  try{
   const m=roster.get(u);
   if(!id(m?.id)||m.lent||m.id===g.DITTO||!canInspect(c,m)||g.canLay(m)!==true){row.reason='亲代当前不可产蛋';continue;}
   const regular=species(c,m),alt=spiky(c,m,regular);
   row.eggId=regular;row.capacity=capacityFor(m);
   if(reason)continue;
   if(!regular){row.reason='无原生蛋种';continue;}
   if(alt){const r=kindDraw??=g.fixedRoll('egg',next,2);if(!prob(r)||r===1||!prob(alt.rate)){row.reason='特殊蛋种待确认';continue;}row.eggId=r<alt.rate?alt.form:regular;row.capacity=capacityFor(m,row.eggId);}
   if(!row.capacity.known){row.reason=row.capacity.reason;continue;}
   const spec={id:row.eggId,reg:g.regOf(m),...(m.shiny?{sp:2}:{})},
   a=g.eggRate(spec),b=g.eggRate({...spec,bx:1}),r=draw??=g.fixedRoll('egg',next,0);
   if(!prob(a)||!prob(b)||!prob(r)||r===1||b<a){row.reason='异色规则暂不可读';continue;}
   const natural=r<a,boosted=r<b;Object.assign(row,{shiny:queue?boosted:natural,withBerry:boosted,deterministic:true,
    classification:natural?'natural':boosted?(queue?'preloaded':'berry-only'):'ordinary',reason:null});
  }catch{row.reason='亲代或原生规则不可读';}
 }
 return {...base,known:!reason,reason};
 }catch{return unknown('培育状态暂不可读');}
}
// Folded table only. Every row assumes one ordinary production event, the same
// available parents and no newly queued fruit/gift. Nothing here participates in routing.
function future(c,horizon=12,observed=null){
 const failure=(reason,observed={})=>({known:false,reason,source:observed.source??'unknown',
  eggIndex:observed.eggIndex??null,boostQueued:observed.boostQueued??null,horizon:nn(horizon)&&horizon<=12?horizon:0,conditional:true,rows:[]});
 if(!nn(horizon)||horizon<1||horizon>12)return failure('预览最多 12 枚蛋');
 try{
  const current=observed||project({...c,watchUids:[]});
  if(current.known!==true||current.source!=='native-local'||!nn(current.eggIndex)||!nn(current.boostQueued)||
     !nn(current.eggIndex+(horizon-1)))return failure(current.reason||'原生未来预测待确认',current);
  const {game:g,save}=c,selected=new Set(c.parentUids),roster=new Map();
  for(const m of [...save.mons,...save.pension.mons.map(x=>x?.mon)])if(selected.has(m?.uid))roster.set(m.uid,roster.has(m.uid)?null:m);
  const prepared=new Map(),forms=new Map();
  for(const row of current.opportunities){
   const m=roster.get(row.uid);if(!m||!id(m.id)||m.lent){prepared.set(row.uid,null);continue;}
   try{
    if(!canInspect(c,m)||m.id===g.DITTO||g.canLay(m)!==true)continue;
    const usual=species(c,m),alt=spiky(c,m,usual),reg=g.regOf(m);
    if(!id(usual)||!uid(reg)||alt&&(!id(alt.form)||!prob(alt.rate)))continue;
    const variants=new Map();
    for(const e of new Set(alt?[usual,alt.form]:[usual])){
     const key=JSON.stringify([m.id,m.shiny===true,reg,e]);
     if(!forms.has(key)){
      const cap=row.eggId===e&&row.capacity.known?row.capacity:family(c,m,e);
      let normal=null,boosted=null;
      if(cap.known){
       const spec={id:e,reg,...(m.shiny?{sp:2}:{})},a=g.eggRate(spec),b=g.eggRate({...spec,bx:1});
       if(prob(a)&&prob(b)&&b>=a){normal=a;boosted=b;}
      }
      forms.set(key,{normal,boosted,reason:cap.known?'异色规则暂不可读':cap.reason});
     }
     variants.set(e,forms.get(key));
    }
    prepared.set(row.uid,{usual,alt:alt?{form:alt.form,rate:alt.rate}:null,variants});
   }catch{/* missing read remains unknown */}
  }
  const compact=({uid,eggId,shiny,withBerry,classification,deterministic,reason})=>({uid,eggId,shiny,withBerry,classification,deterministic,reason});
  const rows=[{eggIndex:current.eggIndex,offset:0,boostQueued:current.boostQueued,opportunities:current.opportunities.map(compact)}];
  const hasAlternate=[...prepared.values()].some(p=>p?.alt),hasParent=[...prepared.values()].some(Boolean);
  for(let offset=1;offset<horizon;offset++){
   const index=current.eggIndex+offset,queued=Math.max(0,current.boostQueued-offset),
     roll=hasParent?g.fixedRoll('egg',index,0):null,kindRoll=hasAlternate?g.fixedRoll('egg',index,2):null;
   const opportunities=current.opportunities.map(o=>{
    const row={uid:o.uid,eggId:o.eggId??null,shiny:null,withBerry:null,classification:'unknown',deterministic:false,reason:o.reason||'亲代当前不可预判'};
    const p=prepared.get(o.uid);if(!p)return row;
    if(p.alt&&(!prob(kindRoll)||kindRoll===1))return {...row,reason:'特殊蛋种待确认'};
    row.eggId=p.alt&&kindRoll<p.alt.rate?p.alt.form:p.usual;
    const v=p.variants.get(row.eggId);
    if(v?.normal==null||v.boosted==null||!prob(roll)||roll===1)return {...row,reason:v?.reason||'异色规则暂不可读'};
    const natural=roll<v.normal,boosted=roll<v.boosted;
    return {...row,shiny:queued?boosted:natural,withBerry:boosted,classification:natural?'natural':boosted?(queued?'preloaded':'berry-only'):'ordinary',deterministic:true,reason:null};
   });
   rows.push({eggIndex:index,offset,boostQueued:queued,opportunities});
  }
  return {known:true,reason:null,source:current.source,eggIndex:current.eggIndex,boostQueued:current.boostQueued,horizon,conditional:true,rows};
 }catch{return failure('未来蛋预览暂不可读');}
}
function bridges(c,current){
 if(current?.known!==true||current.source!=='native-local'||current.boostQueued!==0||!nn(current.eggIndex))return [];
 // Preview only candidates with proven remaining family capacity and a non-shiny current egg.
 const candidates=current.opportunities.filter(o=>o.deterministic===true&&o.shiny===false&&o.capacity?.known===true&&o.capacity.remaining>0);
 if(!candidates.length)return [];
 const next=future({...c,parentUids:candidates.map(o=>o.uid)},12,{...current,opportunities:candidates});
 if(next.known!==true||next.eggIndex!==current.eggIndex)return [];
 const out=[];
 for(const o of candidates){
  let natural=null,berry=null;
  for(const r of next.rows.slice(1)){
   const x=r.opportunities.find(p=>p.uid===o.uid);
   if(x?.deterministic!==true||x.eggId!==o.eggId)break;
   if(x.shiny===true){natural=r.offset;break;}
   if(x.withBerry===true&&berry===null)berry=r.offset;
  }
  if(natural!==null||berry!==null)out.push({uid:o.uid,eggId:o.eggId,eggIndex:current.eggIndex,natural,berry});
 }
 return out;
}
const api=Object.freeze({project,family,future,bridges});root.PCG_NURSERY_TARGET_PREDICTION=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis==='undefined'?this:globalThis);
