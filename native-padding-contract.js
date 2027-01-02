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
const GO_LEAGUE=GO.replace('@adv.state.zone)', '@adv.state.zone||@adv.state.league)');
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
      adv=slice(source,'.Adventure={ensure:','.Underground=function(){','function(){const ',128000)||
      slice(source,'.Adventure={signaturesOf:','.Underground=function(){','function(){const ',160000);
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
    const screen=source.slice(screenAt,screenEnd),go=shape(screen,GO)||shape(screen,GO_LEAGUE);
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

// 普通精准进图不是垫步。只接受原生普通章节入口（含 go 的地图处理器）以及
// 已审核过的完整执行代码；不主动调用可能触发提示/云请求的全局页头刷新。

// 普通进章不掷家族阶段的 RNG；该权重只在后续野遇阶段应用。允许变更时仍要有当前
// 原生阶段概率独立证明。三个正/非负有限数，首项大于零；不接受表达式或 getter。
function quietStage(source){
 const n='(?:0|[1-9]\\d{0,6})(?:\\.\\d{1,8})?|\\.\\d{1,8}';
 const m=one(source,new RegExp(',STAGE_ODDS:\\[('+n+'),('+n+'),('+n+')\\],TRAINER_ITEM_EVO_LEVEL:','g'));
 if(!m)return null;
 const w=m.slice(1,4).map(Number);if(w[0]<=0||w.some(v=>v<0||!Number.isFinite(v)||v>1000000))return null;
 const changed=w.some((v,i)=>v!==[70,25,5][i]);
 if(changed&&root.PCG_NATIVE_PREDICTION_CONTRACT?.stageSource(source)!=='ordinary-family-stage-v1')return null;
 return {literal:m[0],changed};
}
// 仅兼容实际 CONFIG 中三个读数据的有限数值变化。保留字段名、结构、其他参数、
// 原生调用链及所有闭包字节；尤其不归一化 HABITATS、捕获、经验消费、树果或保存规则。
// 归一化只用于静默进章及续果的外围摘要，绝不成为糖果或其它写能力的证明。
function independentNumbers(source){
 try{
  const n='(?:0|[1-9]\\d{0,6})(?:\\.\\d{1,8})?|\\.\\d{1,8}',num='('+n+')';
  const rate=one(source,/,SHINY_RATE:1\/([1-9][0-9]{0,8}),SHINY_STAT_BONUS:/g);
  const xp=one(source,new RegExp(',XP_GROWTH_FROM:'+num+',XP_SCALE:'+num+',REGION_XP:', 'g'));
  const rank=one(source,new RegExp(',RANK_MAX:'+num+',RANK_STAT:'+num+',RANK_XP:'+num+',','g'));
  const stage=quietStage(source),cfg=one(source,/\b[A-Za-z_$][\w$]*\.CONFIG=\{/g);
  if(!rate||!xp||!rank||!stage||!cfg||[rate,xp,rank].some(m=>m.index<cfg.index||m.index-cfg.index>40000))return null;
  const values={base:1/+rate[1],scale:+xp[2],rankXp:+rank[3],stage:stage.literal.match(/\[([^\]]+)\]/)[1].split(',').map(Number)};
  if(values.scale<=0||values.scale>1000||values.rankXp<=0||values.rankXp>10)return null;
  const substitutions=[
   [rate[0],',SHINY_RATE:1/2048,SHINY_STAT_BONUS:'],
   [xp[0],xp[0].replace('XP_SCALE:'+xp[2]+',','XP_SCALE:3,')],
   [rank[0],rank[0].replace('RANK_XP:'+rank[3]+',','RANK_XP:1.5,')],
   [stage.literal,',STAGE_ODDS:[70,25,5],TRAINER_ITEM_EVO_LEVEL:']
  ];
  return {values,substitutions,changed:substitutions.some(([a,b])=>a!==b)};
 }catch{return null;}
}
function independentProjection(text,p,includeStage){
 if(!p||typeof text!=='string')return null;
 for(const [a,b] of p.substitutions.slice(0,includeStage?4:3)){
  const at=text.indexOf(a);if(at<0||text.indexOf(a,at+a.length)>=0)return null;
  text=text.slice(0,at)+b+text.slice(at+a.length);
 }
 return text;
}
function independentRuntime(ns,p){
 try{
  const data=(o,k)=>{const d=Object.getOwnPropertyDescriptor(o,k);if(!d||!Object.hasOwn(d,'value'))throw Error('非原生数据');return d.value;};
  const c=ns.CONFIG,stage=data(c,'STAGE_ODDS');
  return !!p&&data(c,'SHINY_RATE')===p.base&&data(c,'XP_SCALE')===p.scale&&data(data(c,'UNDERGROUND'),'RANK_XP')===p.rankXp&&
   Array.isArray(stage)&&stage.length===3&&p.stage.length===3&&p.stage.every((v,i)=>data(stage,i)===v);
 }catch{return false;}
}
function quietProof(source,p=scoped(source)){
 try{
  if(!p)return null;
  const marker=p.owner+'.Screens.map={',at=source.indexOf(marker),start=source.lastIndexOf('function(){const{$:',at);
  const body=source.slice(start,at),click=shape(body,'@query(".mp-go[data-go]:not([disabled])",@host).forEach(@el=>@el.onclick=()=>@go(@el.dataset.go==="L"?"L":+@el.dataset.go))');
  if(!click)return null;
  const go=shape(body,'function @go(@chapter){@selected=0;const @state=@adv.state,@current=@story.leagueOf(@state.chapter),@league=@chapter==="L"?@story.leagueOf(@story.chaptersOf(@region).find(@row=>@story.CHAPTERS[@row].league)):null,@same=@chapter==="L"?!!@current&&!!@league&&@current[0]===@league[0]:@state.chapter===@chapter;@screen().goChapter(@same?@state.chapter:@league?@league[0]:@chapter)}',{go:click.go});
  if(!go||!body.includes(','+go.adv+'='+p.owner+'.Adventure,'+go.screen+'=()=>'+p.owner+'.Screens.adventure,'))return null;
  const appAt=source.indexOf('.App={refresh:'),appStart=source.lastIndexOf('function(){const{$:',appAt),appEnd=source.indexOf('},',appAt);
  if(appStart<0||appEnd<appAt)return null;
  const appExports=source.slice(appAt,appEnd+2),current=getter(appExports,'current');
  const stage=quietStage(source);
  const numbers=independentNumbers(source);
  return current?Object.freeze({path:p,current,stageChanged:stage?.changed===true,numbers:numbers?.changed?numbers.values:null}):null;
 }catch{return null;}
}
// 第三轮扩展只核实常用培育屋、地下通道、成就三页。特殊战斗/交易/谜题等不扩大。
const quietOriginal=Object.freeze(['team','pokedex','shop','map']);
const quietExtra=Object.freeze(['pension','underground','achievements']);
const quietPage=(page,strict=false)=>quietOriginal.includes(page)||quietExtra.includes(page)||strict&&page==='adventure';
function quietRuntime(ns,proof){
 try{
  if(!proof||!runtime(ns,proof.path)||proof.numbers&&!independentRuntime(ns,proof.numbers))return false;
  if(proof.stageChanged&&!root.PCG_NATIVE_PREDICTION_CONTRACT?.readStage(ns.CONFIG,'ordinary-family-stage-v1'))return false;
  const current=Object.getOwnPropertyDescriptor(ns.App,'current');
  if(!(current?.get&&!current.set&&Function.prototype.toString.call(current.get)===proof.current))return false;
  const page=ns.App.current;
  return !quietExtra.includes(page)||(proof.extraPages===true&&typeof ns.Screens?.[page]?.render==='function');
 }catch{return false;}
}
// 后台垫步不能抢占玩家的活动页面；只允许已验证的同区原生 setChapter，地图页仍可正常操作。
function backgroundPaddingReason(ns,c,request,page){
 if(page==='bloc'){
  let playing;try{playing=ns.Screens?.bloc?.playing?.();}catch{}
  if(playing!==false)return '等待口味方块原生动画结算，不切换页面';
 }
 const c0=ns.STORY.regionOf(c.adv.chapter)?.key,c1=ns.STORY.regionOf(request.chapter)?.key;
 if(page!=='map'&&(!c0||c0!==c1))return '跨区垫步需要原生地图确认，保留当前页面';
 if(typeof ns.Adventure?.setChapter!=='function'&&page!=='map')return '原生后台垫步入口暂不可用，保留当前页面';
 if(typeof ns.Adventure?.setChapter==='function'&&!ready(ns,c.save))return '等待原生存档活动权，保留当前页面';
 return null;
}
// 记录用户正在使用的实际 DOM，不主动恢复文字/焦点以掩盖原生页面干扰。
function interaction(page){
 const doc=root.document,focus=doc.activeElement,value=focus?.value,start=focus?.selectionStart,end=focus?.selectionEnd,direction=focus?.selectionDirection;
 const area=typeof page==='string'?doc.getElementById?.('screen-'+page):null;
 const nodes=[doc.scrollingElement,area],seen=new Set(nodes);let p=focus;
 while(p&&nodes.length<24){if(!seen.has(p)){seen.add(p);nodes.push(p);}p=p.parentElement;}
 const positions=nodes.map(n=>[n?.scrollTop,n?.scrollLeft]),x=root.scrollX,y=root.scrollY,focused=doc.hasFocus?.();
 return ()=>doc.activeElement===focus&&focus?.value===value&&focus?.selectionStart===start&&focus?.selectionEnd===end&&focus?.selectionDirection===direction&&doc.hasFocus?.()===focused&&root.scrollX===x&&root.scrollY===y&&nodes.every((n,i)=>n?.scrollTop===positions[i][0]&&n?.scrollLeft===positions[i][1]);
}
function quietEnter(ns,c,request,scopeOf,hasModal){
 const page=ns.App?.current,doc=root.document,game=ns.Game,ch=request.chapter;
 if(!quietPage(page,request.strict===true))return null;
 const fail=reason=>({called:false,reason}),noReceipt=reason=>({called:true,save:null,reason});
 // 读档冲突、不同地区背包和已有未结算战斗不适用静默进章。
 if(!ready(ns,c.save)||c.adv.battle||c.adv.pending||c.adv.reward||c.adv.event||c.adv.zone||c.adv.league||c.adv.tower||
   scopeOf(c.save)!==request.scope||!ns.STORY.regionOf(c.adv.chapter)?.key||ns.STORY.regionOf(c.adv.chapter).key!==ns.STORY.regionOf(ch)?.key)
  return fail('等待当前原生状态与背包地区稳定后复核进图');
 const unchanged=interaction(page),focus=doc.activeElement;
 // 地图本身需要更新章节标记；玩家正在操作地图时先让出，而不是重绘焦点。
 if(page==='map'&&focus?.closest?.('#screen-map'))return fail('正在操作地图，等待后自动复核');
 try{
  if(ns.Adventure.setChapter(ch)!==true)return noReceipt('原生未确认进图，不重复提交');
  if(game.S!==c.save||scopeOf(game.S)!==request.scope||!receipt(ns,game.S,ch,request.entryK,scopeOf))
   return noReceipt('原生进图本地回执待核实，不重复提交');
  // 地图与页头都交给原生事件/循环刷新；主动重绘可能触发排行榜请求、开发者提示或改变选择。
  if(ns.App.current!==page||!unchanged()||hasModal()||
    !receipt(ns,game.S,ch,request.entryK,scopeOf))return noReceipt('原生进图后页面或回执变化，停止并核对');
  return {called:true,quiet:true};
 }catch{return noReceipt('原生原地进图状态待核对，不重复提交');}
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
// 普通精准进图单独的差异合同，不用于垫步、消费或交易。保留整个传递调用环境：
// ensure 的 Mega 迁移、buildChapter 的地区库存、healTeam、save 的锁/云钩子均可能影响玩家。
// 只排除已查明与该路径无关的变化；不能把“在游戏源码里找到了 setChapter”当作授权。
const quietPins=Object.freeze({
  'd04c0899ab6d91685487225e6b138e35e47519752fae53426fb36b9833827f78':'a01ad7ce1a',
  '4ccbdcac59a44a00d13dcc7bb7c1486a72a36a5b177d675f8df084c721989251':'a1d85fb417',
  '40520b2e6d290d8f9f7aee29ef873462cc330d1dacbe26b40900028bda7aaea9':'a8d6877e98',
  'b72b8f54b72c5fe2daed7fb781fd986cf0b5460792a3def4d9a20dda4ba36b79':'ce02d6d06a'
});
function quietProjection(source,p=scoped(source)){
 try{
  const path=p&&quietProof(source,p);if(!path)return null;
  let body=cosmeticSource(source);if(!body)return null;
  const replaceOnce=(from,to)=>{const at=body.indexOf(from);if(at<0||body.indexOf(from,at+from.length)>=0)throw Error('非唯一片段');body=body.slice(0,at)+to+body.slice(at+from.length);};
  // 保留函数名及所有外部绑定。仅替换精确 SET 模板证明作用域不逃逸的形参、局部 state；
  // 禁止更名造成别名捕获（例如形参遮蔽真实 Game）。
  const set=shape(p.Adventure.setChapter.tail,SET);
  if(!set||!p.Adventure.setChapter.tail.startsWith(set.source)||new Set(['set','chapter','state','ensure','story','reset','build','game'].map(k=>set[k])).size!==8)return null;
  replaceOnce(set.source,SET.replace(/@([A-Za-z]+)/g,(_,k)=>k==='state'||k==='chapter'?'#quiet:'+k:set[k]));
  // 图鉴 genus/flavor 只用于本地化和图鉴详情，不参与成员 id、亲缘、捕捉、能力或章节。
  // 值必须是不可执行的普通文本，禁止标签、源码转义或任何可执行插值。
  const dexAt=body.indexOf('.POKEDEX=[{id:'),dexEnd=body.indexOf('.EVOLUTIONS={',dexAt);
  if(dexAt<0||dexEnd<=dexAt||dexEnd-dexAt>1200000||body.indexOf('.POKEDEX=[{id:',dexAt+1)>=0)return null;
  const dex=body.slice(dexAt,dexEnd),text=/(,genus:)"([^"\\<>\x00-\x1f]{1,150})"(,flavor:)"([^"\\<>\x00-\x1f]{1,1600})"(,learn:\[)/g;
  const norm=dex.replace(text,(_,a,_b,c,_d,e)=>a+'#quiet:genus'+c+'#quiet:flavor'+e);
  if(norm===dex)return null;
  body=body.slice(0,dexAt)+norm+body.slice(dexEnd);
  // 按业务分组：玩家市场的税、普通与异色手续费、购买次数只在交易路径消耗；
  // 开店开关、列表刷新、其余 CONFIG 和所有引用仍在证据内。仅接受有限字面数值，
  // 拒绝表达式/访存/新增字段。这里的等价只归普通进图，不能传给交易或其他能力。
  const num='(?:0|[1-9]\\d{0,7})(?:e[0-6])?',fees='('+num+','+num+','+num+')';
  const market=one(body,new RegExp(',MARKET:\\{OPEN:!([01]),TAX:((?:0|1|0?\\.\\d{1,6})),FLAT:\\['+fees+'\\],SHINY_FLAT:\\['+fees+'\\],BUYS:('+num+'),SHINY_BUYS:('+num+'),MAX:','g'));
  if(!market||Number(market[2])>1||[...market[3].split(','),...market[4].split(',')].some(v=>!Number.isSafeInteger(Number(v))||Number(v)>1e9)||Number(market[5])>100||Number(market[6])>100)return null;
  replaceOnce(market[0],',MARKET:{OPEN:!'+market[1]+',#quiet:market-fees,MAX:');
  const stage=quietStage(source);if(!stage)return null;
  replaceOnce(stage.literal,',STAGE_ODDS:#quiet:stage,TRAINER_ITEM_EVO_LEVEL:');
  return body;
 }catch{return null;}
}
async function quietProfile(source,p){
 try{
  const text=quietProjection(source,p);if(!text||!root.crypto?.subtle)return null;
  const pin=async value=>quietPins[Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),n=>n.toString(16).padStart(2,'0')).join('')]||null;
  const exact=await pin(text);if(exact)return exact;
  const numbers=independentNumbers(source),adapted=numbers?.changed&&independentProjection(text,numbers,false);
  const inspected=adapted?await pin(adapted):null;
  // 新的数值组合仅继承已独立复验的三个外围合同；未知新包按合同匹配，而非构建号白名单。
  return ['a01ad7ce1a','a8d6877e98','a1d85fb417'].includes(inspected)?inspected:null;
 }catch{return null;}
}
// 可选的页面速度学习：只核实原生可见战斗的平均节奏和真实 Perf 偏好入口。
// 不读取或修改私有平均值、计时器、野遇 K 或战斗数据。
function speedFragment(source,p=scoped(source)){
 try{if(!p)return null;
  const screenAt=source.indexOf('.Screens.adventure={'),start=source.lastIndexOf('function(){const{$:',screenAt);
  if(start<0||screenAt-start>210000)return null;
  const screen=source.slice(start,screenAt),query=one(screen,new RegExp('^function\\(\\)\\{const\\{\\$:('+id+'),','g'))?.[1];
  if(!query)return null;
  const bind=shape(screen,',@game=@ns.Game,@cfg=@ns.CONFIG,@story=@ns.STORY,@adv=@ns.Adventure,',{ns:p.owner});
  if(!bind)return null;
  const visible=shape(screen,'const @visible=()=>!!@query("#screen-adventure.active")&&!document.hidden',{query});
  const rate=shape(screen,'const @rate=()=>@adv.speed(),',{adv:bind.adv});
  const initial=shape(screen,'let @dirty=!1,@ema=@cfg.ACTION_MS;const @limit=15e3,@floor=@cfg.STEP_MS,',{cfg:bind.cfg});
  if(!visible||!rate||!initial)return null;
  const begin=shape(screen,'if(@ns.Cloud?.mark(),@game.S.lastTick=@game.time(),@query("#adv-empty").hidden=!@events.some(@ev=>@ev.type==="noTeam"),@visible()){const @began=Date.now(),@mark=@ns.UI.skipMark();',
   {ns:p.owner,game:bind.game,query,visible:visible.visible});
  const legacyTail=`await @wait(@cfg.STEP_MS*.5/@rate());const @spent=Date.now()-@began;@spent>=0&&@spent<@limit&&@mark!=null&&@ns.UI.skipMark()===@mark&&(@ema+=(@spent*@rate()-@ema)*.1)}else @before=null,@dirty=!0,@events.forEach(@update),@refresh(),@events.some(@ev=>@ev.type==="gift"||@ev.type==="waiting")&&@query('#tabs [data-screen="adventure"]').classList.add("ping"),await @wait(Math.max(@ema,@floor)/@rate())`;
  const tailBindings={cfg:bind.cfg,ns:p.owner,rate:rate.rate,limit:initial.limit,ema:initial.ema,floor:initial.floor,dirty:initial.dirty,began:begin.began,mark:begin.mark,events:begin.events,query};
  const end=begin&&(shape(screen,legacyTail,tailBindings)||shape(screen,legacyTail.replace('@events.forEach(@update),@refresh()','@events.forEach(@update),@riddle=@events.find(@event=>@event.type==="riddleOpen")?.riddle||@riddle,@refresh()'),tailBindings));
  if(!end||screen.indexOf(begin.source)>=screen.indexOf(end.source)||screen.indexOf(initial.source)>=screen.indexOf(begin.source))return null;
  const proto=one(source,new RegExp('('+id+')\\.Perf=function\\(\\)\\{','g'));
  const app=one(source,new RegExp('('+id+')\\.App=\\{refresh:','g'));
  const game=one(source,new RegExp('('+id+')\\.Game=\\{get S\\(\\)\\{return ','g'));
  const timer=one(source,new RegExp('(?:var|let|const) '+id+'=\\{setTimeout:('+id+'),setInterval:'+id+',requestAnimationFrame:'+id+',performance:'+id+'\\},('+id+')=new Proxy\\(Object\\.create\\(null\\),\\{get:','g'));
  if(!proto||!app||!game||!timer||proto[1]!==app[1]||proto[1]!==game[1]||proto[1]!==timer[2])return null;
  const perfAt=source.indexOf('const ',proto.index),pref=[...source.slice(proto.index,proto.index+16000).matchAll(/const [\w$]+="pokecatch-perf",/g)];
  if(pref.length!==1)return null;const a=proto.index+pref[0].index,b=source.indexOf('}(),'+proto[1]+'.EliteFrames=function(){',a);
  if(a<perfAt||b<=a||b-a>4000)return null;
  const aliases=[p.owner,proto[1],timer[1]],fragment='('+aliases.join(',')+',function(){'+source.slice(a,b+1)+'())';
  const current=one(source.slice(app.index,app.index+800),/get current\(\)\{return [\w$]+\}/g)?.[0];
  const appStart=source.lastIndexOf('function(){const{$:',app.index),appBody=source.slice(appStart,app.index);
  const nativeTab=shape(appBody,'@list("#side [data-screen]").forEach(@button=>@button.onclick=()=>{@ns.Sfx.unlock(),!@button.classList.contains("locked")&&(@button.dataset.cat&&@ns.Screens.achievements.open(@button.dataset.cat),@show(@button.dataset.screen))})',{ns:p.owner,show:p.App.show.name});
  if(!current||appStart<0||appBody.length>90000||!nativeTab)return null;
  return {text:fragment,aliases,current,padding:p,manual:manualControls(source,p.owner,proto[1])};
 }catch{return null;}
}
// 原生 perf 事件本身无 key。仅已核实原生 Options 实际可信点击/键盘绑定可解释具体项目。
function manualControls(source,owner,proxy){
 try{
  const marker=proxy+'.Options={open:',at=source.indexOf(marker);
  if(at<0||source.indexOf(marker,at+1)>=0)return null;
  const region=source.slice(Math.max(0,at-35000),at),anchor=shape(region,',@perf=()=>@owner.Perf,',{owner});
  if(!anchor)return null;const begin=region.lastIndexOf('function(){',region.indexOf(anchor.source)),text=region.slice(begin),perf=shape(text,',@perf=()=>@owner.Perf,',{owner});
  if(!perf)return null;
  const make=shape(text,',@make=([@key,@label,@desc,,,@hint,@icon])=>[@key,@label,@desc,()=>@perf().get(@key),()=>@perf().set(@key,!@perf().get(@key)),@hint,@icon],',{perf:perf.perf});
  if(!make||!animationKeys.every(k=>text.includes(make.make+'(["'+k+'",')))return null;
  const toggle=shape(text,'@query("[data-sw]",@host).forEach(@el=>{const @click=()=>{const @row=@rows.find(@v=>@v[0]===@el.dataset.sw);if(@row[4](),@refreshSet.has(@row[0]))return @render(@page,!0);const @value=@row[3]();@el.classList.toggle("on",@value),@el.setAttribute("aria-checked",@value),@game.save()};@el.onclick=@event=>{@event.target.closest(".info-tip")||@click()},@el.onkeydown=@event=>{(@event.key===" "||@event.key==="Enter")&&!@event.target.closest(".info-tip")&&(@event.preventDefault(),@click())}}),@query("[data-preset]",@host).forEach(@el=>{@el.onclick=()=>{@perf().set("preset",@el.dataset.preset),@render("perf",!0)}}),@query("[data-anim-all]",@host).forEach(@el=>{@el.onclick=()=>{@perf().set("anim",@el.dataset.animAll==="1"),@render("anim",!0)}}),@query("[data-sleep]",@host).forEach(@el=>{@el.onclick=()=>{@perf().set("sleep",+@el.dataset.sleep),@render("perf",!0)}})',{perf:perf.perf});
  if(!toggle)return null;
  return declaration(text,source.slice(at,at+100),'open');
 }catch{return null;}
}
const speedData=(()=>{try{return JSON.parse(JSON.stringify(root.PCG_NATIVE_PADDING_SPEED_DATA||[]));}catch{return [];}})();
// 完整原包摘要匹配后提取 Perf、页面和设置入口，运行时再逐个核对函数体。
async function speed(source,p,sha){
 if(sha==='6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e'||sha==='f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47'||sha==='5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e'||sha==='b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9'){
  const spans=sha==='6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e'?[[1851148,10],[1850853,199],[1851162,67],[4486283,524],[4537616,24],[4300464,4824]]:sha==='f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47'?[[1848912,10],[1848617,199],[1848926,67],[4478414,524],[4529657,24],[4292542,4829]]:sha==='5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e'?[[1848404,10],[1848109,199],[1848418,67],[4470020,524],[4521284,24],[4284579,4479]]:[[1840989,12],[1840689,207],[1841005,69],[4442661,515],[4492914,24],[4300901,4428]];
  const [get,set,on,show,current,open]=spans.map(([at,len])=>source.slice(at,at+len));
  const named=tail=>({name:tail.match(/^function ([\w$]+)\(/)?.[1],tail});
  return {perf:{get,set,on},app:named(show),current,manual:named(open)};
 }
 const fragment=speedFragment(source,p);if(!fragment)return null;
 const perf=await root.PCG_NATIVE_EXECUTION_COMPAT?.lexicalExports?.(fragment.text,speedData,['get','set','on']);
 return perf?{perf,app:fragment.padding.App.show,current:fragment.current,manual:fragment.manual}:null;
}
const battleAnimations=Object.freeze(['atk','capture','evo','intro','reward','alive','banner']);
const animationKeys=Object.freeze(['atk','capture','evo','intro','reward','weather','glint','alive','banner','bg']);
// 仅在本地缓存缺失时使用已审查构建的运行函数摘要。顺序与历史原包回放一致，App.show 只计算一次。
const reviewedSpeed=Object.freeze({
 "6dc1e3bcd9":"7fa738c6920d65049c9b86b88ceb2a1a050108ead5458a830099b6eef6aa45e5",
 "f69a4c4cb9":"f33bd5e37fb5b46057956df3c0f1b02ec226dd5061f10e2519f53b9b46c845de",
 "5af94fde34":"8a35fcf8a3cc238399e09786679f904e502d90a526b118584975c3a0a9575874",
 "443c0fff1a":"9b9b3058b7051eb7373389c26f2e085b0e9b669e254be5edef9ef29bd7c43223",
 "a01ad7ce1a":"09cb54f3e6af8497aaa061c167eccce4102c95b90a9154381803db566baadec8",
 "a8d6877e98":"2ae179c1ec0f25be5b1114ded3ef9d03db420b2a44c939f94ec69b8639d43f47",
 "a1d85fb417":"c03ba962c9a51cfb67dc0b312ae828aa3f3116fc3eade8ec072bf60fc559c2fa",
 "279cf4dacc":"6a0c0e57af971af9a5ab25934c10ab7422c1d2e5d129402300a7fa0931608110",
 "b24eef4629":"30a59365f8ea1b7da1353d94b20306602f29ef4f85951364e8c0a31c6331a344",
 "95b6422fe0":"20103bcd8b85166871947b30c2dc64ccdd8c6dbf23b1bb0ca17534f62a58b6dd"
});
function speedFunctions(ns){
 const padding=references(ns);
 return [ns.Perf.get,ns.Perf.set,ns.Perf.on,ns.App.show,Object.getOwnPropertyDescriptor(ns.App,'current').get,
  ns.Options.open,...padding.slice(0,6),...padding.slice(7,11)];
}
const reviewedSpeedBuild=build=>Object.hasOwn(reviewedSpeed,build);
async function cachedSpeedFallback(ns,build){
 try{
  if(!reviewedSpeedBuild(build))return null;
  const functions=speedFunctions(ns),texts=functions.map(fn=>Function.prototype.toString.call(fn));
  const bytes=await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(texts)));
  const digest=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
  if(digest!==reviewedSpeed[build])return null;
  const [get,set,on,show,current,open]=texts;
  return {functions,perf:{get,set,on},app:{name:functions[3].name,tail:show},current,manual:{name:functions[5].name,tail:open}};
 }catch{return null;}
}
const speedRuntimeCache=new WeakMap();
function speedRuntime(ns,proof){
 try{
  if(!proof||!ns?.Perf||!ns.App||!Array.isArray(ns.Perf.ANIM)||ns.Perf.ANIM.join('|')!==animationKeys.join('|'))return null;
  if(proof.functions&&speedFunctions(ns).some((fn,i)=>fn!==proof.functions[i]))return null;
  const show=ns.App.show,getter=Object.getOwnPropertyDescriptor(ns.App,'current')?.get,toString=f=>typeof f==='function'?Function.prototype.toString.call(f):'';
  const refs=[ns.Perf,ns.Perf.get,ns.Perf.set,ns.Perf.on,ns.Perf.ANIM,ns.App,show,getter],old=speedRuntimeCache.get(ns);
  if(old&&old.proof===proof)return old.refs.every((x,i)=>x===refs[i])?refs:null;
  if(typeof show!=='function'||show.name!==proof.app.name||!proof.app.tail.startsWith(toString(show))||toString(getter)!==proof.current||
   ['get','set','on'].some(k=>toString(ns.Perf[k])!==proof.perf[k]))return null;
  speedRuntimeCache.set(ns,{proof,refs});return refs;
 }catch{return null;}
}
function speedManual(ns){
 try{const p=speedRuntimeCache.get(ns)?.proof?.manual,f=ns.Options?.open;return !!(p&&typeof f==='function'&&f.name===p.name&&p.tail.startsWith(Function.prototype.toString.call(f)));}catch{return false;}
}
const api=Object.freeze({extract,scoped,runtime,references,ready,receipt,backgroundPaddingReason,quietProof,quietRuntime,quietEnter,interaction,quietPage,quietProfile,independentNumbers,independentProjection,independentRuntime,cosmeticProfile,cosmeticSource,speed,reviewedSpeedBuild,cachedSpeedFallback,speedRuntime,speedFragment,speedManual,battleAnimations,animationKeys});
root.PCG_NATIVE_PADDING_CONTRACT=api;
if(typeof module!=='undefined'&&module.exports)module.exports={...api,quietProjection};
})(typeof globalThis==='undefined'?this:globalThis);
