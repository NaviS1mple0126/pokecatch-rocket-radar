// 只读 NPC 预测合同。固定原生撮合表达式、变量绑定、随机 hash、行情函数调用，
// 仅允许局部标识符改名；不执行源码、不授权交换或付费撤单。
(function(root){
'use strict';
const id='[A-Za-z_$][\\w$]*',escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const reserved=new Set('await break case catch class const continue debugger default delete do else enum export extends false finally for function if implements import in instanceof interface let new null package private protected public return static super switch this throw true try typeof var void while with yield'.split(' '));
function shape(text,template,bindings={}){
 const seen=new Set(),used=new Set(),pattern=template.split(/(@[A-Za-z][A-Za-z0-9]*)/).map(token=>{
  if(!token.startsWith('@'))return escape(token);
  const key=token.slice(1);used.add(key);if(Object.hasOwn(bindings,key))return escape(bindings[key]);
  if(seen.has(key))return '\\k<'+key+'>';seen.add(key);return '(?<'+key+'>'+id+')';
 }).join('');
 const matches=[...text.matchAll(new RegExp(pattern,'g'))];if(matches.length!==1)return null;
 const result={...bindings,...matches[0].groups},values=[...used].map(k=>result[k]);
 if(new Set(values).size!==values.length||values.some(v=>reserved.has(v)||['Math','Date','String','Object','t','Infinity','NaN'].includes(v)))return null;
 return {...result,_start:matches[0].index,_end:matches[0].index+matches[0][0].length};
}
const MARKET_ALIAS='@cfg=t.CONFIG,@on=@cfg.ONLINE_TRADE,@cloud=()=>t.Cloud,@market=()=>@cfg.WORLD_TRADE?.ON&&t.WorldTrade||null,@clock=()=>t.Clock?.steady?.()??Date.now()';
const ROLL='@roll=@input=>{let @h=2166136261;for(const @ch of String(@input))@h=Math.imul(@h^@ch.charCodeAt(0),16777619);return @h^=@h>>>15,@h=Math.imul(@h,2246822507),@h^=@h>>>13,(@h>>>0)/4294967296}';
const MATCH='function @fn(@o,@now=@clock()){if(@o.myst)return @myst(@o,@now);if(!@o.tx||!@o.at||@o.no!=null||@o.ready)return;const @cut=@o.expires-5*6e4;for(let @at=@o.at,@i=0;@i<1e3;@i++){@at+=(@i===0&&@o.t0||@o.tx)*6e4/(@market().speed(@at)||1);const @target=@o.tt?@o.at+@o.tt*6e4:1/0;if(@o.sure&&@at>Math.min(@target,@cut)){@o.ready=Math.round(Math.min(@target,@cut)),@o.no=!1;return}if(@at>@cut){@now>=@cut&&(@o.no=!0);return}if(@at>@now)return;if(@roll(`${@o.id}:${@i}`)<Math.max(@o.tp,(@o.tf??@o.tp)*(@o.tr??0)**@i)*(@at>@target?@o.ta??1:1)){@o.ready=Math.round(@at),@o.no=!1;return}}}';
const ASK='const @ask=(@o,@now=@clock())=>{@fn(@o,@now),@o.ask!=null&&@o.no==null&&@o.ready&&@now>=@o.ready&&(@o.no=@o.roll>=Math.min(.95,@o.ask*@market().mood(@o.ready)))};';
const SETTLE='async function @settle(@o){const @now=@clock();@ask(@o,@now),';
const CLIMATE='function @mood(@minute){const @arr=@cfg().SHINY_MOOD,@k=@level(@minute);return @k<0?1:@arr[@k][1]}';
const SPEED='function @speed(@minute){const @arr=@cfg().SHINY_MOOD,@k=@level(@minute);return @k<0?1:@arr[@k][2]||1}';
const LEVEL='function @level(@minute){const @arr=@cfg().SHINY_MOOD;if(!@arr?.length)return-1;if(@cfg().SHINY_GOLDEN?.includes(new Date(Math.floor(@minute/60)*36e5).toISOString().slice(0,13)))return @arr.length-1;let @k=@rng(@hash(`mood:${Math.floor(@minute/60)}`))();for(let @i=0;@i<@arr.length;@i++){if(@k<@arr[@i][0])return @i;@k-=@arr[@i][0]}return 1}';
const RNG='@rng=@x=>()=>{@x|=0,@x=@x+1831565813|0;let @h=Math.imul(@x^@x>>>15,1|@x);return @h=@h+Math.imul(@h^@h>>>7,61|@h)^@h,((@h^@h>>>14)>>>0)/4294967296}';
const HASH='@hash=@x=>{let @h=2166136261;for(const @ch of String(@x))@h=Math.imul(@h^@ch.charCodeAt(0),16777619);return @h>>>0}';
const WORLD_EXPORT='WorldTrade={mood:(@time=@worldClock())=>@mood(Math.floor(@time/6e4)),speed:(@time=@worldClock())=>@speed(Math.floor(@time/6e4)),moodLevel:(@time=@worldClock())=>@level(Math.floor(@time/6e4)),';
function uniqueIndex(s,needle){const i=s.indexOf(needle);return i>=0&&s.indexOf(needle,i+1)<0?i:-1;}
function forecast(source){
 try{
  if(typeof source!=='string'||source.length>12*1024*1024)return null;
  const owner=source.includes('?.ON&&a.WorldTrade||null,')?'a':'t';
  const marker=uniqueIndex(source,'?.ON&&'+owner+'.WorldTrade||null,'),askAt=uniqueIndex(source,'.roll>=Math.min(.95,'),worldAt=uniqueIndex(source,'()=>'+owner+'.CONFIG.WORLD_TRADE,'),worldEnd=uniqueIndex(source,'.MarketFx=function(){');
  if(marker<0||askAt<0||worldAt<0||worldEnd<worldAt||worldEnd-worldAt>100000)return null;
  const screenStart=source.lastIndexOf('const{$:',marker);if(screenStart<0||marker-screenStart>1000)return null;
  const screen=source.slice(screenStart,marker+2000),askSlice=source.slice(askAt-200,askAt+300),world=source.slice(worldAt-50,worldEnd);
  const alias=shape(screen,MARKET_ALIAS.replaceAll(/\bt\./g,owner+'.'));if(!alias)return null;
  const roll=shape(screen,ROLL);if(!roll||screen.slice(alias._end,roll._start).includes(';'))return null;
  const match=shape(screen,MATCH,{market:alias.market,clock:alias.clock,roll:roll.roll});if(!match||screen.slice(roll._end,match._start)!==';')return null;
  const ask=shape(askSlice,ASK,{market:alias.market,clock:alias.clock,fn:match.fn});if(!ask)return null;
  const settle=shape(askSlice,SETTLE,{clock:alias.clock,ask:ask.ask});if(!settle||settle._start!==ask._end)return null;
  const cfg=shape(world,'const @cfg=()=>'+owner+'.CONFIG.WORLD_TRADE,');if(!cfg)return null;
  const c=shape(world,CLIMATE,{cfg:cfg.cfg});if(!c)return null;
  const speed=shape(world,SPEED,{cfg:cfg.cfg,level:c.level});if(!speed||speed._start!==c._end)return null;
  const level=shape(world,LEVEL,{cfg:cfg.cfg,level:c.level});if(!level||level._start!==speed._end)return null;
  if(!shape(world,RNG,{rng:level.rng})||!shape(world,HASH,{hash:level.hash}))return null;
  const clock=shape(world,'const @worldClock=()=>'+owner+'.Clock?.steady?.()??Date.now();');if(!clock)return null;
  const exp=shape(world,WORLD_EXPORT,{worldClock:clock.worldClock,mood:c.mood,speed:speed.speed,level:c.level});if(!exp)return null;
  // Exported wrappers must be the ones captured from the same loaded namespace.
  const f=n=>'('+exp.time+'='+exp.worldClock+'())=>'+n+'(Math.floor('+exp.time+'/6e4))';
  return Object.freeze({profile:'60316f0bbb',mood:f(c.mood),speed:f(speed.speed),moodLevel:f(c.level)});
 }catch{return null;}
}
// 原生市场只读函数的闭包核对。使用真实配置值及固定时间，不查询网络、不提交挂单。
function marketLevel(c,time){
 const hour=Math.floor(time/3600000),arr=c.SHINY_MOOD;
 if(c.SHINY_GOLDEN?.includes(new Date(hour*3600000).toISOString().slice(0,13)))return arr.length-1;
 let h=2166136261;for(const ch of 'mood:'+hour)h=Math.imul(h^ch.charCodeAt(0),16777619);
 const x=(h>>>0)+1831565813|0;let v=Math.imul(x^x>>>15,1|x);
 v=v+Math.imul(v^v>>>7,61|v)^v;let k=((v^v>>>14)>>>0)/4294967296;
 for(let i=0;i<arr.length;i++){if(k<arr[i][0])return i;k-=arr[i][0];}return 1;
}
function runtime(ns,proof){
 try{
  const m=ns?.WorldTrade,c=ns?.CONFIG?.WORLD_TRADE,a=c?.SHINY_MOOD,g=c?.SHINY_GOLDEN??[];
  if(!proof||!['mood','speed','moodLevel'].every(k=>typeof m?.[k]==='function'&&Function.prototype.toString.call(m[k])===proof[k])||typeof ns.Clock?.steady!=='function'||
    !Array.isArray(a)||a.length<2||a.length>16||a.some(r=>!Array.isArray(r)||r.length!==3||r.some(x=>!Number.isFinite(x)||x<0)||r[2]<=0)||
    !Array.isArray(g)||g.length>1024||g.some(x=>typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}$/.test(x)))return false;
  const times=[1700000000000,1700003600000,1700010800000,1700086400000,1700172800000,1798252740000];
  if(g.length){const golden=Date.parse(g[0]+':00:00Z');if(!Number.isFinite(golden))return false;times.push(golden);}
  for(const time of times){const level=marketLevel(c,time);
   if(m.moodLevel(time)!==level||m.mood(time)!==a[level][1]||m.speed(time)!==a[level][2])return false;
  }
  return ns.WorldTrade===m&&ns.CONFIG.WORLD_TRADE===c;
 }catch{return false;}
}
// 付费执行采用与只读预测独立的完整闭包证明。未知构建只有相关闭包、
// 原生配置、时钟、命名空间初始化和 App.show 导出均逐字一致才自动适配。
// 全局混淆重命名由共享的完整语义等价合同处理，不能用只读模板授权写操作。
function executionRegions(source){
 const one=re=>{const m=[...source.matchAll(re)];return m.length===1?m[0]:null;},span=(a,b,limit)=>Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&b>a&&b-a<=limit?source.slice(a,b):null;
 const changelog=one(/(?:t|Rs|Es|Os|As)\.CHANGELOG=/g),clock=one(/(?:t|Rs|Es|Os|As)\.Clock=function\(\)\{/g),day=one(/(?:t|Rs|Es|Os|As)\.DayFile=/g),
  world=one(/function\(\)\{const [A-Za-z_$][\w$]*=\(\)=>t\.CONFIG\.WORLD_TRADE,/g),market=one(/(?:t|Rs|Es|Os|As)\.MarketFx=function\(\)\{/g),
  game=one(/function\(\)\{const [A-Za-z_$][\w$]*=t\.CONFIG,[A-Za-z_$][\w$]*=\{\};for\(/g),mega=one(/(?:t|Rs|Es|Os|As)\.Mega=function\(\)\{/g);
 const marker=uniqueIndex(source,'?.ON&&t.WorldTrade||null,'),screenStart=marker<0?-1:source.lastIndexOf('function(){(()=>{const ',marker);
 const terminal='"Ton offre a été acceptée !")}}(),',screenEnd=uniqueIndex(source,terminal+'function(){');
 const cfg=uniqueIndex(source,'WORLD_TRADE:{'),cfgEnd=uniqueIndex(source,',MARKET:{');
 const app=one(/(?:t|Rs|Es|Os|As)\.App=\{refresh:([\w$]+),refreshHeader:([\w$]+),show:([\w$]+),/g);
 const showStart=app?source.lastIndexOf('function '+app[3]+'(',app.index):-1;
 const showEnd=showStart<0?null:oneIn(source.slice(showStart,showStart+2000),/}const [A-Za-z_$][\w$]*=\{raid:/g);
 return {namespace:span(0,changelog?.index,20000),clock:span(clock?.index,day?.index,12000),
  world:span(world?.index,market?.index,100000),game:span(game?.index,mega?.index,150000),
  screen:span(screenStart,screenEnd<0?-1:screenEnd+terminal.length,180000),config:span(cfg,cfgEnd,10000),
  navigation:showEnd?span(showStart,showStart+showEnd.index+1,3000)+app[0]:null};
}
function oneIn(s,re){const m=[...s.matchAll(re)];return m.length===1?m[0]:null;}
const executionPins={
 "a8d6877e98":{"namespace":"1a83ea476a9ea7ea3fb5147b2ebf49c60811070671d240501b6e35f74289c708","clock":"752fbc8463dd025756888d77d5b8779044008dfc03a2e4477d74fcc2d947959d","world":"9e0b7ce663c1f78118c810325c11f19f099573e59ec18acd6f7d07d13035efa4","game":"dd46933007a9d27ac7ad469de7f794029729a00f3e1453f09172957d73575867","screen":"fff6a2e20ceac4268a734bb83eb552262efec36865ba49c268b97c3be6de48c0","config":"f9b4ef90777d5c3a25bf42b1d6c309638fb154a24df39fbddc4ebded91c2931a","navigation":"4f622626c88f673b99d0e90c88aec3ad48e2e82df6997108ff916c46cffa854c"},
 "a01ad7ce1a":{"namespace":"122fe14d16c97e2c44c31d6b6d3f364589870412988ac60e32dd54eeb5cd89a1","clock":"dd42967809c5d11ae6e82fcddcead72fc6599c10f79dc0c66b56a9171922a334","world":"b7c1a193a41f7f2b8de8faf06f91d47c23ded500f4ad033a8fe6bbe2a81c1084","game":"327a85a5196c5735343cb10aa933a1ef853430ef0e15367c945b040194629c11","screen":"b93c1b106d82082da27688f51074969dc597882c00da512495f08ed0641228b2","config":"f9b4ef90777d5c3a25bf42b1d6c309638fb154a24df39fbddc4ebded91c2931a","navigation":"2eee8bf40eb32e03bdf4f3e223cecda108f62d6e0381a50b612602f2f91c17a0"},
 "443c0fff1a":{"namespace":"23dadc8f4f5c055b7c708ec9ab1b196ba5584483b730e8f29578a4289aec46b7","clock":"0411451bca4bc9a3ff353f4aed17df86951396905c29e6c06bb602c1879670ab","world":"41a38840d451faec48351e207487b0bf402b3bfc64392d5b72d758661b372a34","game":"2a2074fe674bdc6853afdfd180775a081c6dcdebedae6bbf9bab37ba6ed87950","screen":"965560ed852c53d5ca039e57fa9f73dffdc1f412e148ee5dae9b9749a10b1ddd","config":"f9b4ef90777d5c3a25bf42b1d6c309638fb154a24df39fbddc4ebded91c2931a","navigation":"52448c41501d767163603382a7246532d5cef60972f9c753155c01658c2b9694"},
 "9cd34683c1": {
  "namespace": "056b30b4b8768481e9c5951c4d217b489914555a18345204f9f4c078dfbd49a6",
  "clock": "7ab79d743c82fe017c46c2173ee5c58e07c3ec1e9cbb43817691fe0f6c2adc76",
  "world": "955892de6868f817af71b2da9380cbf8433d39bf8466dc0d53721a8f3e9b3acb",
  "game": "d64b938e99c125f0518fd7ea03a97afef4a594279eca2246d67da598110ffde0",
  "screen": "d7fa5971d992c7350d47a8388d2cbe0210fe35fbd0249af62dd6b06ac705adb0",
  "config": "02e38b6efe94de8bb21e65984fb6587a81d3d65a586b15a2d5e7406c75c4a760",
  "navigation": "8a10ed88a35c75b41d6a19636a9bfdd35f5a550623f65c1437ee0a9abe1408ef"
 },
 "cd5ebdd3b7": {
  "namespace": "a7e24b9072db2d9d9b652fe787640162c33aa2378ffd44ba91c6517cf6505021",
  "clock": "241cbc429f3d7f56b8bc988a888b13915a8cca13f864870829d79eea32d0ffca",
  "world": "0d99062f5a32759be5233e8b2c74fb9e29e11400e3cfee65dabc13040b5f3131",
  "game": "01eaa0b5be34b92b65500dc7ebc9361a269745534f77930b236d8c2729e7812c",
  "screen": "6bbf88e09f3dbbc73e862a8c636b63a45ff0f013cd49e081f10e0c0ea47a249c",
  "config": "f9b4ef90777d5c3a25bf42b1d6c309638fb154a24df39fbddc4ebded91c2931a",
  "navigation": "c8de72ba8547d91eb138f4ac55b5d4e8241234db33b9e9665f5f0016d69c8838"
 },
 "60316f0bbb": {
  "namespace": "010a6452e83f8824559423cb3da48981d3747d98e67528acb46549eecd334e23",
  "clock": "428a1fd4cccf7c55b31fbf5cbef3b81505d4629fdec8e32738918bab3576d175",
  "world": "8a4ed75e33fcb2be514b51ff0233d8bfd322bf0617cfdc6a9f16da6aa1a8c6d9",
  "game": "c5829cb6889c147573f7c835721f8c42c4024c0f0897eab7e1d924b2f0f94425",
  "screen": "010dace2b8721e1b5034d6e62d03d9cfbf44a0ea401a34cae87d17ed6289ca1a",
  "config": "f9b4ef90777d5c3a25bf42b1d6c309638fb154a24df39fbddc4ebded91c2931a",
  "navigation": "01911e575f0898b120416ee81f6b9a957470ea899c9b7c4357dc3d6f64285f02"
 }
};
async function execution(source,hash){
 if(typeof source!=='string'||source.length>12*1024*1024||typeof hash!=='function')return null;
 const parts=executionRegions(source);if(Object.values(parts).some(x=>!x))return null;
 const enc=new TextEncoder(),actual={};
 for(const [k,value] of Object.entries(parts))actual[k]=await hash(enc.encode(value));
 return Object.keys(executionPins).find(v=>Object.keys(parts).every(k=>actual[k]===executionPins[v][k]))||null;
}
// 择时使用实际原生需求/行情和挂单生成公式；交易收费表不是择时规则。
// 独立验证 WORLD_TRADE 参数，不因 ONLINE_TRADE 手续费的变化丢失只读择时。
function timingRegions(source){
 const r=executionRegions(source),start=uniqueIndex(source,'.SHINY_TICK_FIRST'),ask=uniqueIndex(source,'.roll>=Math.min(.95,'),
  configStart=uniqueIndex(source,'WORLD_TRADE:{'),configEnd=uniqueIndex(source,'},ONLINE_TRADE:{');
 const a=start<0?-1:source.lastIndexOf('function ',start),b=ask<0?-1:source.indexOf('async function ',ask);
 return {namespace:r.namespace,clock:r.clock,world:r.world,
  create:a>=0&&b>a&&b-a<10000?source.slice(a,b):null,
  config:configStart>=0&&configEnd>configStart&&configEnd-configStart<10000?source.slice(configStart,configEnd+1):null};
}
const timingPins={
 "a8d6877e98":{"namespace":"1a83ea476a9ea7ea3fb5147b2ebf49c60811070671d240501b6e35f74289c708","clock":"752fbc8463dd025756888d77d5b8779044008dfc03a2e4477d74fcc2d947959d","world":"9e0b7ce663c1f78118c810325c11f19f099573e59ec18acd6f7d07d13035efa4","create":"dbe1a5731ac59fdbc2a693655540a4843b85ab96817abff00e3ab7879437f952","config":"13962ecfe4e16b99b8959dbf340036f65e1bd0287f7dfdb4261288cdf696498a"},
 "a01ad7ce1a":{"namespace":"122fe14d16c97e2c44c31d6b6d3f364589870412988ac60e32dd54eeb5cd89a1","clock":"dd42967809c5d11ae6e82fcddcead72fc6599c10f79dc0c66b56a9171922a334","world":"b7c1a193a41f7f2b8de8faf06f91d47c23ded500f4ad033a8fe6bbe2a81c1084","create":"8a8799c149f9dab465dd43427083d16a38de5026d01e4e494fd7a0dd37a552ff","config":"13962ecfe4e16b99b8959dbf340036f65e1bd0287f7dfdb4261288cdf696498a"},
 "443c0fff1a":{"namespace":"23dadc8f4f5c055b7c708ec9ab1b196ba5584483b730e8f29578a4289aec46b7","clock":"0411451bca4bc9a3ff353f4aed17df86951396905c29e6c06bb602c1879670ab","world":"41a38840d451faec48351e207487b0bf402b3bfc64392d5b72d758661b372a34","create":"20361f8574f0c7c01cf30fa369f48990171fbf5f27b068bcc05fbbf51cb2a094","config":"13962ecfe4e16b99b8959dbf340036f65e1bd0287f7dfdb4261288cdf696498a"},
 "9cd34683c1": {
  "namespace": "056b30b4b8768481e9c5951c4d217b489914555a18345204f9f4c078dfbd49a6",
  "clock": "7ab79d743c82fe017c46c2173ee5c58e07c3ec1e9cbb43817691fe0f6c2adc76",
  "world": "955892de6868f817af71b2da9380cbf8433d39bf8466dc0d53721a8f3e9b3acb",
  "create": "986b6ee8c4750048915011214455e30565d6bc7eb53815508451c5558ee3efde",
  "config": "62432fb8b11807c4c91ff9049671f06b9ff11ca2e73b82b796c32d1ced7b364b"
 },
 "cd5ebdd3b7": {
  "namespace": "a7e24b9072db2d9d9b652fe787640162c33aa2378ffd44ba91c6517cf6505021",
  "clock": "241cbc429f3d7f56b8bc988a888b13915a8cca13f864870829d79eea32d0ffca",
  "world": "0d99062f5a32759be5233e8b2c74fb9e29e11400e3cfee65dabc13040b5f3131",
  "create": "8a67ebbc1334cc66c8d27600ab46d9d67bb7352a75fc42327a4649edcc294316",
  "config": "13962ecfe4e16b99b8959dbf340036f65e1bd0287f7dfdb4261288cdf696498a"
 },
 "60316f0bbb": {
  "namespace": "010a6452e83f8824559423cb3da48981d3747d98e67528acb46549eecd334e23",
  "clock": "428a1fd4cccf7c55b31fbf5cbef3b81505d4629fdec8e32738918bab3576d175",
  "world": "8a4ed75e33fcb2be514b51ff0233d8bfd322bf0617cfdc6a9f16da6aa1a8c6d9",
  "create": "f15f5e07aa0fd4b513c8098e7f3679706a3b39212386070ab57ccdbaa4ecbea3",
  "config": "13962ecfe4e16b99b8959dbf340036f65e1bd0287f7dfdb4261288cdf696498a"
 }
};
async function timing(source,hash){
 if(typeof source!=='string'||source.length>12*1024*1024||typeof hash!=='function'||!forecast(source))return null;
 const parts=timingRegions(source);if(Object.values(parts).some(x=>!x))return null;
 const enc=new TextEncoder(),actual={};
 for(const [k,v] of Object.entries(parts))actual[k]=await hash(enc.encode(v));
 return Object.keys(timingPins).find(v=>Object.keys(parts).every(k=>actual[k]===timingPins[v][k]))||null;
}
const api={forecast,runtime,execution,timing,executionRegions,timingRegions};root.PCG_NATIVE_TRADE_CONTRACT=Object.freeze(api);if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis==='undefined'?this:globalThis);
