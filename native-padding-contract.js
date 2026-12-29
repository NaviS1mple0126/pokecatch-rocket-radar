// 原生垫步只验证从屏幕入口到实际章节/战斗/存档的调用链。不执行下载的源码，
// 不读取玩家数据。源码合同须与已审阅的完整构建（或另经完整等价证明的构建）一起使用。
(function(root){
'use strict';
const id='[A-Za-z_$][\\w$]*', esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const one=(s,re)=>{const a=[...s.matchAll(re)];return a.length===1?a[0]:null;};
function shape(text,template,bindings={}){
  const seen=new Set(), pattern=template.split(/(@[A-Za-z][A-Za-z0-9]*)/).map(token=>{
    if(token[0]!=='@')return esc(token);
    const key=token.slice(1);
    if(Object.hasOwn(bindings,key))return esc(bindings[key]);
    if(seen.has(key))return '\\k<'+key+'>';
    seen.add(key);return '(?<'+key+'>'+id+')';
  }).join('');
  const m=one(text,new RegExp(pattern,'g'));
  return m?{...bindings,...m.groups,source:m[0]}:null;
}
const SET='function @set(@chapter){const @state=@ensure();return @chapter<0||@chapter>@state.unlocked||@chapter>=@story.CHAPTERS.length?!1:(@reset(),@state.event=null,@build(@chapter),@game.healTeam(),@game.save(),!0)}';
const RESET='function @reset(){const @state=@getAdv(),@battle=@state.battle;@battle?.kind==="wild"&&Number.isInteger(@battle.wk)&&@game.S.wildN===@battle.wk+1&&(@game.S.wildN=@battle.wk),@state.battle=null}';
const GO='goChapter(@chapter){(@chapter!==@adv.state.chapter||@adv.state.event||@adv.state.zone)&&@adv.setChapter(@chapter)&&(@label="",@view=null),@ns.App.show("adventure")}';
const RESTART='restartChapter(@chapter){@adv.setChapter(@chapter)&&(@label="",@view=null),@ns.App.show("adventure")}';
function exportName(exports,key){
  return one(exports,new RegExp('(?:^|[,{])'+key+':('+id+')(?=[,}])','g'))?.[1]||null;
}
function slice(source,startMarker,endMarker,lookback,limit){
  const exp=source.indexOf(startMarker);
  if(exp<0||source.indexOf(startMarker,exp+1)>=0)return null;
  const start=source.lastIndexOf(lookback,exp),end=source.indexOf(endMarker,exp+startMarker.length);
  if(start<0||end<=exp||end-start>limit)return null;
  return {body:source.slice(start,end),exports:source.slice(exp,end)};
}
function declaration(body,exports,key){
  const name=exportName(exports,key);if(!name)return null;
  const needle='function '+name+'(',start=body.indexOf(needle);
  if(start<0||body.indexOf(needle,start+needle.length)>=0)return null;
  return Object.freeze({name,tail:body.slice(start,start+16000)});
}
const getter=(exports,key)=>one(exports,new RegExp('get '+key+'\\(\\)\\{return '+id+'(?:\\(\\))?\\}','g'))?.[0]||null;
function extract(source){
  try{
    if(typeof source!=='string'||source.length>12*1024*1024)return null;
    const game=slice(source,'.Game={get S(){return','.Mega=function(){','function(){const ',112000),
      adv=slice(source,'.Adventure={ensure:','.Underground=function(){','function(){const ',128000);
    if(!game||!adv)return null;
    const e=adv.exports,A=Object.fromEntries(['ensure','setChapter','buildChapter'].map(k=>[k,declaration(adv.body,e,k)])),
      G=Object.fromEntries(['enterRegion','healTeam','save'].map(k=>[k,declaration(game.body,game.exports,k)]));
    if(Object.values({...A,...G}).some(v=>!v))return null;
    // 原生模块头中的 Game/STORY 和 adv getter 必须正是 set/reset 使用的同一绑定。
    const start=one(adv.body,new RegExp('^function\\(\\)\\{const ('+id+')=('+id+')\\.CONFIG,('+id+')=\\2\\.STORY,('+id+')=\\2\\.Game,','g'));
    if(!start)return null;
    const [,cfg,ns,story,g]=start, getAdv=one(adv.body,new RegExp('(?:,|;)('+id+')=\\(\\)=>'+esc(g)+'\\.S\\.adv;','g'))?.[1];
    const set=shape(A.setChapter.tail,SET,{set:A.setChapter.name,ensure:A.ensure.name,build:A.buildChapter.name,game:g,story});
    if(!getAdv||!set||!A.setChapter.tail.startsWith(set.source))return null;
    const reset=shape(A.setChapter.tail.slice(set.source.length),RESET,{reset:set.reset,getAdv,game:g});
    if(!reset||!A.setChapter.tail.slice(set.source.length).startsWith(reset.source))return null;
    const gameState=getter(game.exports,'S'),advState=getter(e,'state');
    if(!gameState||advState!=='get state(){return '+A.ensure.name+'()}')return null;
    const screenAt=source.indexOf('.Screens.adventure={');
    if(screenAt<0||source.indexOf('.Screens.adventure={',screenAt+1)>=0)return null;
    const screenEnd=source.indexOf('}(),function(){',screenAt);
    if(screenEnd<screenAt||screenEnd-screenAt>32000)return null;
    const screen=source.slice(screenAt,screenEnd),go=shape(screen,GO);
    if(!go)return null;
    const restart=shape(screen,RESTART,{adv:go.adv,label:go.label,view:go.view,ns:go.ns});
    if(!restart||!screen.includes(go.source+','+restart.source))return null;
    // Screen 的实际 IIFE 内必须存在绑定到它所调用的 Adventure 模块。
    const binding=','+go.adv+'='+go.ns+'.Adventure,',bindingAt=source.lastIndexOf(binding,screenAt);
    if(bindingAt<0||screenAt-bindingAt>180000)return null;
    const screenStart=source.lastIndexOf('function(){',bindingAt);
    if(screenStart<0||bindingAt-screenStart>140000||source.indexOf(binding,screenStart)!==bindingAt)return null;
    const appAt=source.indexOf('.App={refresh:'),appEnd=source.indexOf('},',appAt);
    if(appAt<0||appEnd<=appAt||appEnd-appAt>1000||source.indexOf('.App={refresh:',appAt+1)>=0)return null;
    const appStart=source.lastIndexOf('function(){const{$:',appAt);
    if(appStart<0||appAt-appStart>90000)return null;
    const app=declaration(source.slice(appStart,appEnd+2),source.slice(appAt,appEnd+2),'show');
    if(!app)return null;
    // 不携带源码之外的权限数据；这些源码前缀只用于核对真实函数的完整 toString。
    // 完整合法的 JS 函数不可能在另一函数尚未闭合时成为可调用的严格前缀。
    return Object.freeze({owner:ns,Adventure:Object.freeze(A),Game:Object.freeze(G),App:Object.freeze({show:app}),
      screen:Object.freeze({goChapter:go.source,restartChapter:restart.source}),state:advState,saveState:gameState});
  }catch{return null;}
}
// 用户明确授权原生刷法时，只验证原生地图允许重开和同一实际 Screen 入口；不要求整包相同。
// 仅匹配原生普通章节按钮的精确生成条件、handler 与 map IIFE 的真实模块绑定。
const MAP_RESTART='function @fn(@first,@last){const @state=@adv.state;return @state.event||@state.zone||@state.tower||@state.league||@state.chapter<@first||@state.chapter>@last?"":`<button class="btn outline mp-restart" data-restart="${@first}">${@tr("Recommencer")}</button>`}';
const MAP_CLICK='@query(".mp-restart[data-restart]",@host).forEach(@el=>@el.onclick=()=>{@state=0,@screen().restartChapter(+@el.dataset.restart)})';
function scoped(source){
  try{
    const proof=extract(source);if(!proof)return null;
    const marker=proof.owner+'.Screens.map={',map=source.indexOf(marker),start=source.lastIndexOf('function(){const{$:',map);
    if(map<0||start<0||map-start>180000||source.indexOf(marker,map+1)>=0)return null;
    const body=source.slice(start,map),guard=shape(body,MAP_RESTART),click=shape(body,MAP_CLICK);
    if(!guard||!click)return null;
    const bound=','+guard.adv+'='+proof.owner+'.Adventure,'+click.screen+'=()=>'+proof.owner+'.Screens.adventure,';
    const at=body.indexOf(bound),guardAt=body.indexOf(guard.source),clickAt=body.indexOf(click.source);
    if(at<0||body.indexOf(bound,at+1)>=0||!(at<guardAt&&guardAt<clickAt))return null;
    return Object.freeze({...proof,scope:'native-padding-entry-v1'});
  }catch{return null;}
}
function runtime(ns,proof){
  try{
    if(!proof||!ns||!ns.Adventure||!ns.Game||!ns.App||!ns.Screens?.adventure)return null;
    const refs=[];
    if(!Array.isArray(ns.STORY?.CHAPTERS))return null;
    for(const key of ['Adventure','Game','App'])for(const [name,expected] of Object.entries(proof[key])){
      const fn=ns[key][name];
      if(typeof fn!=='function'||fn.name!==expected.name||!expected.tail.startsWith(Function.prototype.toString.call(fn)))return null;
      refs.push(fn);
    }
    for(const [name,expected] of Object.entries(proof.screen)){
      const fn=ns.Screens.adventure[name];
      if(typeof fn!=='function'||Function.prototype.toString.call(fn)!==expected)return null;
      refs.push(fn);
    }
    for(const [module,key,expected] of [[ns.Adventure,'state',proof.state],[ns.Game,'S',proof.saveState]]){
      const fn=Object.getOwnPropertyDescriptor(module,key)?.get;
      if(typeof fn!=='function'||Function.prototype.toString.call(fn)!==expected)return null;
      refs.push(fn);
    }
    return refs.concat([ns.Adventure,ns.Game,ns.App,ns.Screens.adventure,ns.STORY,ns.STORY?.CHAPTERS]);
  }catch{return null;}
}
function references(ns){
  try{const a=ns.Adventure,g=ns.Game,p=ns.App,sc=ns.Screens.adventure;
    return [a.ensure,a.setChapter,a.buildChapter,g.enterRegion,g.healTeam,g.save,p.show,sc.goChapter,sc.restartChapter,
      Object.getOwnPropertyDescriptor(a,'state')?.get,Object.getOwnPropertyDescriptor(g,'S')?.get,a,g,p,sc,ns.STORY,ns.STORY.CHAPTERS];
  }catch{return null;}
}

// 不要求无关 Cloud/Clock 规则等价；只认可当前实际活动权、没有原生补算和当前非模拟存档。
function ready(ns,save){
  try{
    const lock=ns.TabLock,catchUp=ns.CatchUp,g=ns.Game;
    return g.S===save&&lock?.mine?.()===true&&lock.lost!==true&&!root.document.prerendering&&
      !catchUp?.held&&!catchUp?.busy&&!catchUp?.pending&&!catchUp?.launching&&!ns.Adventure?.simulating&&
      !ns.Cloud?.checking&&g.inSandbox?.()===false&&g.saveFailed===false;
  }catch{return false;}
}
function receipt(ns,save,ch,entryK,scopeOf){
  const project=s=>{
    const a=s.adv,b=a?.battle;
    if(!a||a.chapter!==ch||a.node!==0||a.pending||a.reward||a.event||a.zone||a.league||a.tower)return null;
    if(b?b.kind!=='wild'||b.wk!==entryK||s.wildN!==entryK+1:s.wildN!==entryK)return null;
    return [ch,entryK,a.runs];
  };
  return root.PCG_NATIVE_EXECUTION_COMPAT?.localReceipt(ns,save,scopeOf,project)===true;
}

// 进图之后 App.show 会刷新多页角标、奖励和提示，不可能安全忽略整页执行代码。
// 所有游戏/界面闭包、全局别名、配置、调用关系与函数严格按原字节核实；
// 仅允许被实际原生代码用于图像构图的三个数据字面量和文件尾注释变化。
const cosmeticPins=Object.freeze({
  "477c8385774cb058440f012241de5569fed9d9d4e01ba49b1ba46ed7d1a0f7fd":"a1d85fb417",
  "893609096067a767ba85a994f0aaf955d06b48babfcd206bb3e46f66a025a931":"a8d6877e98",
  "69ec21b6585b1feca175bab1b6858e738e5987f49b211d2ba83beb4a83094218":"a01ad7ce1a",
  "cb85fb43ec60fe2e12fb74e15f0f6aefde91557922d4f5d7bb05bbcd21b941ac":"443c0fff1a",
  c7170c4e39f34d39f91c5b8b4d81ae360a93733b1e9ae155f13132e47e9bc5d1:'9cd34683c1',
  '3ee31aa39c17d052a803224e480b407103f0d0b6eb9cb173224fe28a0f51f4a7':'cd5ebdd3b7',
  '370fb1e87e2c2028f90e779526b1cc281ec4fa1f1a2fc6c56c7e3a3099b87d5d':'60316f0bbb'
});
function cosmeticSource(source){
  if(typeof source!=='string'||source.length>12*1024*1024)return null;
  const tail='}()})();',end=source.lastIndexOf(tail)+tail.length;
  if(end<tail.length||source.length-end>65536||!/^(?:\s|\/\/[^\r\n]*|\/\*(?:[^*]|\*(?!\/))*\*\/)*$/.test(source.slice(end)))return null;
  const boundsAt=source.indexOf('.SPRITE_BOUNDS={');
  if(boundsAt<0||source.indexOf('.SPRITE_BOUNDS={',boundsAt+1)>=0)return null;
  const boundsStart=boundsAt+'.SPRITE_BOUNDS='.length,boundsEnd=source.indexOf('}',boundsStart)+1;
  if(boundsEnd<=boundsStart||boundsEnd-boundsStart>1024*1024)return null;
  let bounds;try{bounds=JSON.parse(source.slice(boundsStart,boundsEnd));}catch{return null;}
  const entries=Object.entries(bounds);
  if(!entries.length||entries.length>20000||entries.some(([key,v])=>!/^assets\/pokemon\/(?:(?:shiny|art|still|pmd)\/)*[1-9]\d{0,5}(?:-[a-z-]+)?\.png$/.test(key)||
    !Array.isArray(v)||v.length!==4||v.some(n=>!Number.isSafeInteger(n)||n<0||n>4096)||v[2]<=v[0]||v[3]<=v[1]))return null;
  const art=one(source,/\.ART_STILL=(\{n:\[([\d,]*)\],s:\[([\d,]*)\]\})/g),
    rev=one(source,/\.ICON_REV=("\?i=\d{1,12}")/g);
  if(!art||!rev||art[2].split(',').concat(art[3].split(',')).some(v=>v!==''&&(!/^[1-9]\d{0,5}$/.test(v)))||
    art[2].length+art[3].length>120000||!/^\d*(?:,\d+)*$/.test(art[2])||!/^\d*(?:,\d+)*$/.test(art[3]))return null;
  const ranges=[[boundsStart,boundsEnd,'bounds'],[art.index+'.ART_STILL='.length,art.index+art[0].length,'art'],[rev.index+'.ICON_REV='.length,rev.index+rev[0].length,'rev']].sort((a,b)=>a[0]-b[0]);
  let cursor=0,result='';
  for(const [start,stop,key] of ranges){if(start<cursor||stop>end)return null;result+=source.slice(cursor,start)+'<PCG_PADDING_COSMETIC:'+key+'>';cursor=stop;}
  return result+source.slice(cursor,end);
}
async function cosmeticProfile(source){
  try{const text=cosmeticSource(source);if(!text||!root.crypto?.subtle)return null;
    const bytes=await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    const sum=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
    return cosmeticPins[sum]||null;
  }catch{return null;}
}
const api=Object.freeze({extract,scoped,runtime,references,ready,receipt,cosmeticProfile});
root.PCG_NATIVE_PADDING_CONTRACT=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis==='undefined'?this:globalThis);
