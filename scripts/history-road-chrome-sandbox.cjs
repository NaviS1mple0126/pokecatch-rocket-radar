// 测试专用脚本，序列化后在独立不透明源 Chrome 扩展沙盒执行。
'use strict';
function historicalRoadSandbox(nurseryScenario,growthScenario,evolutionScenario,berryScenario,candyUiScenario,evolutionClockScenario,paddingSpeedScenario){
 const expect=(x,m)=>{if(!x)throw Error(m)},realTimeout=window.setTimeout.bind(window),
   sleep=ms=>new Promise(r=>realTimeout(r,ms));
 let started=false,stage='隔离',token;
 const send=(value)=>parent.postMessage({token,...value},'*');
 const clockAudit={heads:0,clockWrites:0,saveWrites:0};
 const memory=(seed={})=>{const data={...seed};return {getItem:k=>Object.hasOwn(data,k)?data[k]:null,setItem:(k,v)=>{if(k==='pokecatch.clock')clockAudit.clockWrites++;if(k==='gachamon-save-v1')clockAudit.saveWrites++;data[k]=String(v)},removeItem:k=>delete data[k],clear:()=>{for(const k of Object.keys(data))delete data[k]},key:i=>Object.keys(data)[i]??null,get length(){return Object.keys(data).length}}};
 const key='gachamon-save-v1',anchor=1700000000000,origin='https://pokecatch-online.netlify.app';
 function synthetic(){return {v:2,trainer:{id:42,since:1700000000,name:'synthetic-road-history'},lastTick:anchor,stats:{battles:100},wildN:100,mons:[{id:10,uid:'starter',level:60,xp:0,rank:0,reg:'kanto',shiny:false,caughtAt:anchor-86400000}],team:['starter'],road:['starter'],items:{},money:100000,dex:{},seen:{},adv:{chapter:0,unlocked:3,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:true,loops:[],runs:0,kept:{},layout:6,capture:{on:true,shiny:true}}};}
 async function run(data){
  let opaque=false;try{void parent.document}catch{opaque=true}
  expect(opaque&&location.protocol==='chrome-extension:','必须是无权限不透明源沙盒');
  const define=(obj,k,v)=>{Object.defineProperty(obj,k,{configurable:false,writable:false,value:v});expect(obj[k]===v,'隔离属性 '+k);};
  const NativeDate=Date;let testNow=anchor;const wallStart=NativeDate.now(),now=()=>(data.mode==='padding-speed'||data.mode==='candy-ui-panel'&&['app.f69a4c4cb9.js','app.6dc1e3bcd9.js'].includes(data.name))?anchor+NativeDate.now()-wallStart:testNow;
  function ClockDate(...args){return new.target?new NativeDate(...(args.length?args:[now()])):new NativeDate(now()).toString();}
  Object.setPrototypeOf(ClockDate,NativeDate);ClockDate.prototype=NativeDate.prototype;ClockDate.now=now;
  define(window,'Date',ClockDate);
  const seed=synthetic();
  if(['nursery','nursery-ui','nursery-direct','growth','nature-local','nature-purchase','evolution','evolution-clock','berry','candy-ui','candy-max-ui','candy-ui-production','candy-ui-panel','padding-speed'].includes(data.mode)){
    const mon=(id,uid,shiny=false)=>({id,uid,level:40,xp:0,rank:0,reg:'kanto',shiny,caughtAt:anchor-86400000});
    seed.mons.push(mon(1,'bulb'),mon(7,'squirt',true),mon(132,'ditto'));
    seed.pension={laid:18,open:{slots:4,eggs:2},tick:anchor,egg:240*60000-300000,eggGoal:240*60000,eggs:[],mons:[]};
    seed.stats.hatched=0;seed.items={'belue-berry':4,'berry-oran':9};
    if(data.mode==='evolution-clock'){seed.mons[2].shiny=false;seed.mons.push({...mon(674,'timed-night',true),level:32,reg:'kalos'},{...mon(696,'timed-day',true),level:39,reg:'kalos'});}
    if(data.mode==='evolution'){seed.mons[2].shiny=false;seed.mons.push(mon(258,'waterkip',true),mon(25,'pikachu',true),mon(30,'stoneMon',true));seed.mons.at(-3).level=20;seed.items['thunder-stone']=1;seed.items['moon-stone']=1;}
    if(data.mode==='berry')seed.items={'enigma-berry':2,'razz-berry':2};
    if(['candy-ui','candy-max-ui','candy-ui-production','candy-ui-panel'].includes(data.mode)){seed.mons[1].id=128;seed.mons[2].id=115;seed.mons[2].shiny=false;seed.mons[1].level=seed.mons[2].level=20;seed.mons[1].xp=seed.mons[2].xp=3;seed.mons.push({...mon(4,'duplicateA'),level:10},{...mon(4,'duplicateB'),level:10});seed.items=data.mode==='candy-ui'?{'rare-candy':2}:{'rare-candy':3,'exp-candy-s':2};if(['candy-max-ui','candy-ui-production','candy-ui-panel'].includes(data.mode)){seed.candyRare=false;seed.candyBig=true;}}
    if(['nature-local','nature-purchase'].includes(data.mode)){seed.travel={to:['unova'],at:anchor};seed.adv.unlocked=67;seed.mons[1].td=0;seed.mons[1].taste=null;seed.items['mystery-candy']=2;for(const f of ['spicy','dry','sour','sweet','bitter'])seed.items['taste-'+f]=40;seed.tower={bp:200,eggs:[]};}
    if(data.mode==='nature-purchase'){seed.mons[1].td=7;seed.mons[1].taste={h:'def',up:{atk:24},sw:{},n:0};seed.items['taste-spicy']=0;}
    if(data.mode==='growth'){seed.mons[1].id=128;seed.mons[1].level=20;seed.mons[1].td=0;seed.mons[1].taste=null;seed.items['rare-candy']=2;seed.items['mystery-candy']=2;for(const f of ['spicy','dry','sour','sweet','bitter'])seed.items['taste-'+f]=40;seed.tower={bp:200,eggs:[]};}
  }
  if(data.mode==='padding-speed'){seed.mons=[10,13,16,19,11,14].map((id,i)=>({id,uid:'speed-'+i,level:15,xp:0,rank:0,reg:'kanto',shiny:false,caughtAt:anchor-86400000}));seed.team=seed.mons.map(m=>m.uid);seed.road=[...seed.team];seed.adv.speed=4;
   // 原生 Adventure.ensure 每步将 capture 还原为默认。此合成测速存档选用原生“关闭新精灵图鉴弹窗”偏好，
   // 普通捕获仍由游戏处理，异色提示、其他原生弹窗与实际产品保护均保留。
   seed.adv.capture={on:true,target:'new',shiny:true};seed.noNewPopup=true;}
  define(window,'localStorage',memory({[key]:JSON.stringify(seed),'pokecatch.lang':'fr'}));define(window,'sessionStorage',memory());
  const forbid=()=>{throw Error('隔离禁止联网/外部持久化')};
  // 培育专项同步推进合成墙钟和 steady clock；仅原生 Clock 自己的 HEAD 可读取合成日期。
  // 其余请求继续拒绝，不绕过 Clock.sure，不替换孵化条件。
  if(['nursery','nursery-ui','nursery-direct','growth','nature-local','nature-purchase','evolution','evolution-clock','berry','candy-ui','candy-max-ui','candy-ui-production','candy-ui-panel','padding-speed'].includes(data.mode)){
    const actualNow=performance.now.bind(performance),perfAnchor=actualNow();
    define(performance,'now',()=> (data.mode==='evolution-clock'?perfAnchor:actualNow())+testNow-anchor);
  }
  define(window,'fetch',async(u,o)=>{
    if(['nursery','nursery-ui','nursery-direct','growth','nature-local','nature-purchase','evolution','evolution-clock','berry','candy-ui','candy-max-ui','candy-ui-production','candy-ui-panel','padding-speed'].includes(data.mode)&&o?.method==='HEAD'&&o.cache==='no-store'&&typeof u==='string'){
      const target=new URL(u,location.href);
      if(target.origin===location.origin&&target.pathname===location.pathname&&/^\?clock=[a-z0-9]+$/.test(target.search))
        {clockAudit.heads++;return new Response(null,{status:200,headers:{date:new NativeDate(now()).toUTCString()}});}
    }
    return forbid();
  });for(const k of ['XMLHttpRequest','WebSocket','EventSource','Worker','SharedWorker','open'])define(window,k,forbid);
  for(const k of ['indexedDB','caches'])define(window,k,undefined);
  define(navigator,'sendBeacon',()=>false);define(navigator,'serviceWorker',undefined);
  define(window,'setInterval',()=>0);if(data.mode!=='padding-speed')define(window,'requestAnimationFrame',()=>0);
  // 与正式 offline 沙盒相同，禁主动在线主循环；先初始化真实页面组件，原生短同步动作不被替换。
  window.LANG_PICK={pref:'fr',lang:'fr',LANGS:['fr']};window.LANG_FILES={fr:[]};window.CDN='';window.BUILD='offline-copy';
  window.Theme={pref:'dark',resolved:()=> 'dark',set(){}};
  stage='公开 DOM 模板';
  const doc=new DOMParser().parseFromString(data.html,'text/html');
  doc.querySelectorAll('script,iframe,object,embed,link,base,form').forEach(el=>el.remove());
  doc.querySelectorAll('*').forEach(el=>{for(const attr of Array.from(el.attributes))if(/^on|^(?:src|srcset|href|action)$/i.test(attr.name))el.removeAttribute(attr.name)});
  document.body.innerHTML=doc.body.innerHTML;
  if(data.mode==='nursery-ui'){
   expect(typeof data.style==='string'&&data.style.length>0,'真实原生 UI 缺公开 CSS');
   const css=document.createElement('style');css.id='history-public-native-style';css.textContent=data.style;document.head.append(css);
   expect(css.sheet&&css.sheet.cssRules.length>0,'公开 CSS 未在真实浏览器生效');
  }

  if(data.mode==='padding-speed')for(const css of data.styles||[]){const el=document.createElement('style');el.textContent=css;document.head.append(el);}
  expect(document.querySelector('#app')&&document.querySelector('#screen-adventure'),'公开模板缺冒险页面');
  stage='原生规则及正式桥';
  const raw=data.app,url=origin+'/bundle/'+data.name,seen=[];
  // 仅在测试 transport 内投影同源主页与确切历史缓存，DOM、原生 namespace、保护条件及真实桥 event 均不替换。
  // 正式同源/顶页检查与缓存验证继续执行；fixture fetch 只返回已在宿主完整摘要核对的原始字节，不联网。
  const actualProxy=window.Proxy,originProjection={origin,href:origin+'/',pathname:'/'};
  const rootProxy=new actualProxy(Object.create(null),{get(_,k){
    if(k==='top')return rootProxy;if(k==='location')return originProjection;if(k==='fetch')return async(u,o)=>{
      expect(u===url&&o?.mode==='same-origin'&&o?.cache==='only-if-cached'&&o?.redirect==='error'&&o?.credentials==='same-origin','非历史本机缓存读取');
      if(data.cacheMiss)return new Response(null,{status:504});
      const body=new Response(raw);Object.defineProperty(body,'url',{value:url});return body;
    };
    const v=window[k];return typeof v==='function'&&['addEventListener','removeEventListener','setTimeout','clearTimeout','getComputedStyle','requestAnimationFrame'].includes(k)?v.bind(window):v;
  },set(_,k,v){window[k]=v;return true;}});
  window.roadTestRoot=rootProxy;
  // 只适配测试包 IIFE 的 root 注入，不改一个生产判定或原生函数。
  for(const src of data.modules)(0,eval)(src);
  window.Proxy=new actualProxy(actualProxy,{construct(target,args){const p=Reflect.construct(target,args);if(Object.getPrototypeOf(args[0]||{})===null&&['get','set','has','deleteProperty'].every(k=>typeof args[1]?.[k]==='function'))seen.push(p);return p;}});
  for(const src of data.main)(0,eval)(src);
  // vendor 先载入，不把其代理误归属于历史 app 命名空间。
  (0,eval)(data.vendor);
  const marker=document.createElement('script');marker.src=url;
  Object.defineProperty(document,'currentScript',{configurable:true,get:()=>marker});
  try{
   let source=PCG_OFFLINE_COMPAT.sourceWithoutStartup(raw);
   if(['evolution','evolution-clock','nursery-ui','nursery-direct','nature-local','nature-purchase','candy-ui','candy-max-ui','candy-ui-production','candy-ui-panel','padding-speed'].includes(data.mode)){
    const f=data.freeze;expect(f&&[f.owner,f.lock].every(x=>/^[A-Za-z_$][\w$]*$/.test(x))&&source.endsWith('}()})();'),'原生冻结测试入口异常');
    // 只在隔离测试中暴露已由宿主校验的实际原生函数，不改变函数/规则，不运行在线启动。
    source=source.slice(0,-8)+','+f.owner+'.App.__historyFreeze='+f.lock+source.slice(-8);
   }
   (0,eval)(source);
  }finally{delete document.currentScript;}
  document.dispatchEvent(new Event('DOMContentLoaded'));
  const T=seen.find(p=>typeof p.Adventure?.setChapter==='function'&&typeof p.Game?.load==='function');
  expect(T,'未捕获真实历史 namespace');
  const game=T.Game,A=T.Adventure,N=PCG_NATIVE_NAVIGATION,U=PCG_ROUTING,B=PCG_BERRIES;
  if(['nursery','nursery-ui','nursery-direct','growth','nature-local','nature-purchase','evolution','evolution-clock','berry','candy-ui','candy-max-ui','candy-ui-production','candy-ui-panel','padding-speed'].includes(data.mode)){await T.Clock.ready();expect(T.Clock.sure===true,'原生合成校时未确认');}
  function restore(s){localStorage.setItem(key,JSON.stringify(s));game.load();game.setClock(null);expect(game.S.trainer.id===42,'隔离存档实际读取失败');}
  restore(seed);
  expect(T.TabLock?.lost===false,'原生页面活动权未就绪');
  stage='原生 Screen 初始化';
  // 原生启动会逐个初始化 Screen；只运行真实可用 init，不运行涉及云存档和标题的启动过程。
  const inits=[],initErrors=[];for(const [name,screen] of Object.entries(T.Screens))if(typeof screen?.init==='function'){
    try{screen.init();inits.push(name)}catch(error){initErrors.push({name,error:String(error.message||error)});if(name==='adventure')throw error;}
  }
  A.ensure();T.App.show('adventure');
  // 历史 Screen.init 会把 paused 置 false 并启动真实异步战斗循环。
  // 本合成副本以游戏自己的暂停状态隔离该循环（旧引用及随后重载的新存档均暂停）；
  // 不改任何原生函数、计数、安全授权或浏览器前台状态。受控 A.step 仍产生真实战斗。
  game.S.adv.paused=true;
  expect(game.S.adv.paused===true,'合成原生暂停状态未生效');
  expect(T.App.current==='adventure'&&document.querySelector('#screen-adventure.active'),'原生冒险页未激活');
  expect(N.available()&&N.read(true)?.wildN===100&&N.liveScope(),'生产 MAIN 与隔离桥未联通');
  if(data.mode==='nursery'){
    stage='真实原生培育屋、原生回执和插件读取';
    return await nurseryScenario({data,T,game,N,seed,restore,expect,sleep,advance:at=>{expect(Number.isSafeInteger(at)&&at>=testNow,'合成时钟不能倒退');testNow=at;},inits,initErrors});
  }
  if(data.mode==='growth'){
    stage='真实原生培养、塔商店跨页和保存回读';
    return await growthScenario({data,T,game,N,expect,sleep,advance:at=>{expect(Number.isSafeInteger(at)&&at>=testNow,'合成时钟不能倒退');testNow=at;},inits,initErrors});
  }
    // 跨源不透明 iframe 默认并不持有浏览器焦点。使用实际测试探针及 Chrome 输入，
    // 只在独立副本操作，不覆盖焦点谓词或绕过原生保护。
    const trustedInput=async(target=null,text=null)=>{
     const probe=target||document.createElement('button');if(!target){probe.textContent='测试焦点';
     Object.assign(probe.style,{position:'fixed',left:'8px',top:'8px',zIndex:'2147483647',width:'100px',height:'34px'});document.body.append(probe);}else probe.scrollIntoView({block:'center'});if(text!==null){expect(target&&typeof probe.value==='string','输入目标必须是原生文本框');probe.value='';}
     const r=probe.getBoundingClientRect();await new Promise((resolve,reject)=>{
      const timer=realTimeout(()=>reject(Error('真实浏览器未取得测试焦点')),15000);
      probe.addEventListener(text===null?'click':'input',e=>{if(e.isTrusted&&document.hasFocus()){clearTimeout(timer);resolve();}},{once:true});
      send({focusProbe:{x:r.left+r.width/2,y:r.top+r.height/2,...(text!==null?{text}:{})}});
     });if(!target)probe.remove();expect(document.hasFocus(),'真实焦点未保留');
    };

  if(data.mode==='berry'){stage='真实原生背包用果与持久回执';return await berryScenario({data,T,game,N,expect,sleep,inits,initErrors,trustedInput,seed,restore});}
  if(['evolution','evolution-clock','nursery-ui','nursery-direct','nature-local','nature-purchase','candy-ui','candy-max-ui','candy-ui-production','candy-ui-panel','padding-speed'].includes(data.mode)){
    stage=data.mode==='evolution'?'真实原生进化提示和今日行动入口':data.mode==='nursery-ui'?'真实原生培育屋UI':data.mode==='nursery-direct'?'原生培育后台授权':'真实原生单颗神奇糖果UI可行性';
    if(!document.hasFocus())await trustedInput();
    if(data.mode==='padding-speed'){
      const captureUi=label=>new Promise((resolve,reject)=>{const timer=realTimeout(()=>reject(Error('真实Chrome截图未确认')),10000);
       const receive=e=>{if(e.source===parent&&e.data?.type==='history-screenshot-done'&&e.data.token===token){clearTimeout(timer);removeEventListener('message',receive);resolve();}};
       addEventListener('message',receive);send({screenshotProbe:{label}});
      });
      stage='实际原生战斗节奏与速度学习';T.App.__historyFreeze();
      // 正式启动同时绑定齿轮入口和在线流程。隔离测试只恢复已经在原包中核实的这一条原生绑定。
      const optionsBindings=Array.from(raw.matchAll(/[A-Za-z_$][\w$]*\("#options-btn"\)\.onclick=\(\)=>[A-Za-z_$][\w$]*\.Options\.open\(\)/g));
      expect(optionsBindings.length===1,'历史原生齿轮绑定未唯一核实');
      return await paddingSpeedScenario({speedLayout:data.speedLayout,T,game,N,expect,sleep,trustedInput,captureUi,inits,initErrors,optionsBinding:optionsBindings[0][0]});}
    if(['nursery-ui','nursery-direct'].includes(data.mode)){stage='真实原生培育屋UI入口与原生回执';return await nurseryScenario({data,T,game,N,seed,restore,expect,sleep,advance:at=>{expect(Number.isSafeInteger(at)&&at>=testNow,'合成时钟不能倒退');testNow=at;},inits,initErrors});}
    if(['nature-local','nature-purchase'].includes(data.mode)){stage='真实原生本地性格授权及原生保存';return await growthScenario({data,T,game,N,seed,restore,expect,sleep,advance:at=>{expect(Number.isSafeInteger(at)&&at>=testNow,'合成时钟不能倒退');testNow=at;},inits,initErrors});}
    if(data.mode==='evolution-clock'){stage='真实原生自然昼夜与昨日/今日日界';return await evolutionClockScenario({data,T,game,N,expect,sleep,advance:at=>{expect(Number.isSafeInteger(at)&&at>=testNow,'合成时钟不能倒退');testNow=at;},clockTrace:()=>({...clockAudit}),inits,initErrors});}
    const trustedClick=async (el,text)=>{
     el.scrollIntoView({block:'center',inline:'nearest'});await sleep(['app.f69a4c4cb9.js','app.6dc1e3bcd9.js'].includes(data.name)&&data.mode==='candy-ui-panel'?0:50);const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
     expect(x>=0&&x<innerWidth&&y>=0&&y<innerHeight,'实际面板控件超出可点击视区');
     await new Promise((resolve,reject)=>{const timer=realTimeout(()=>reject(Error('Chrome 未向实际面板提交可信点击')),10000);el.addEventListener('click',e=>{if(e.isTrusted){clearTimeout(timer);resolve();}},{once:true});send({focusProbe:{x,y,...(typeof text==='string'?{text}:{})}});});
    };
    return await (data.mode==='evolution'?evolutionScenario:candyUiScenario)({data,T,game,N,expect,sleep,inits,initErrors,trustedClick});
  }
  const trace=[];
  document.addEventListener('pcg-native-navigation-request-v1',e=>{const r=JSON.parse(e.detail);if(r.command==='enter')trace.push({type:'request',from:r.fromChapter,to:r.chapter,K:r.entryK,padding:r.paddingPolicy||null})});
  document.addEventListener('pcg-native-navigation-reply-v1',e=>{const {result}=JSON.parse(e.detail);if(typeof result?.called==='boolean')trace.push({type:'reply',called:result.called,hasSave:!!result.save,reason:result.reason||null,chapter:result.save?.adv?.chapter??null,K:result.save?.wildN??null})});
  stage='正常精准追踪原生进章';
  // 原生放行之前使用真实实际地图与生产推荐、固定目标、原生桥的合法窗口。
  A.setChapter(0);
  for(let i=0;i<250&&!N.roadRuleStatus(true)?.verified;i++)await sleep(100);
  expect(N.roadRuleStatus(true)?.verified,'路闪原生规则未核实 '+JSON.stringify(N.roadRuleStatus(true)));
  const initial=JSON.parse(JSON.stringify(game.S)),view=N.read(true),engine=PCG_ENCOUNTERS.create(view,game.now()),odds=PCG_ACTUAL_ODDS.create(view,game.now());
  let chosen=null;
  for(const h of PCG_ROAD_SHINY.scan(view,100).merged.filter(h=>h.tier===0)){
   for(const row of U.build(view,view.wildN,h.k,engine,ch=>odds.eligible(ch,0))){
    const target={...row,K:h.k,captureOutcome:PCG_CAPTURE_OUTCOME.evaluate(view,row,h.k,odds)},routes=row.routes.filter(r=>r.chId===1&&r.probability===1),plan=U.selectRoute({...target,routes},h.k,true);
    if(plan&&plan.entryK===h.k&&target.captureOutcome.state==='catch'){chosen={...target,...plan,routes,tier:0};break;}
   }if(chosen)break;
  }
  expect(chosen,'未找到实际合法明确目标');
  initial.wildN=chosen.entryK;initial.adv.node=0;initial.adv.battle=null;initial.adv.paused=true;restore(initial);
  // 从真实原生 setChapter 得到无战斗起点，而不是把存档直接推进至尚未结算的尾馆主。
  expect(A.setChapter(0)===true,'源章原生初始化拒绝');
  const fresh=N.read(true),e=PCG_ENCOUNTERS.create(fresh,game.now()),entry=fresh.wildN;
  expect(game.S.adv.paused===true&&entry===chosen.entryK&&fresh.adv.chapter===0&&fresh.adv.node===0&&!game.S.adv.battle&&!fresh.adv.battle&&!PCG_MAP_ACTIONS.settling(fresh.adv),'源章不是原生无战斗间隙 '+JSON.stringify({K:entry,native:game.S.adv.battle?.kind,live:fresh.adv.battle?.kind,pending:fresh.adv.pending}));
  const sourceNatural=U.natural(fresh,entry,chosen.K,e,ch=>PCG_ACTUAL_ODDS.create(fresh).eligible(ch,0));
  expect(!sourceNatural?.candidates.some(r=>r.id===chosen.id&&r.probability>=chosen.probability),'原生源章已可自然遇到该固定目标，不应触发进图');
  let track={...chosen,entryPool:chosen.entries,scope:B.scope(fresh),manual:true,fixedTarget:true,restarted:false,lastBase:entry,contextKey:e.cacheKey()};
  const els=new Map(),get=k=>{if(!els.has(k))els.set(k,{});return els.get(k);};
  const reservation=PCG_ROAD_RESERVATION.create({get,remember(){},changed(){},clearTrack(){},view(){},current:()=>({save:N.read(),base:entry}),canChange:()=>true});
  expect(reservation.activateOrdinary(chosen,chosen.K,e.cacheKey(),0,fresh,entry,()=>true,true,true,1,false),'固定原K目标预约失败');
  let locked=false;
  const runner=PCG_TRACKING_RUNNER.create({getTrack:()=>track,enabled:()=>reservation.canRun(N.read(),track),busy:()=>false,lock(on){if(on&&locked)return false;locked=on;return true;},collapse(){},refresh(){},clock:()=>game.now()});
  const diagnose=()=>{const v=N.read();return {hidden:document.hidden,visibility:document.visibilityState,focus:document.hasFocus(),online:navigator.onLine,blocked:PCG_MAP_ACTIONS.isBlocked(),modals:[...document.querySelectorAll('#modal-root.open, dialog:modal, [aria-modal=\"true\"]')].map(el=>({id:el.id,cls:String(el.className),title:el.textContent.slice(0,100),rects:el.getClientRects().length,visibility:getComputedStyle(el).visibility,display:getComputedStyle(el).display})),enabled:reservation.canRun(v,track),track:{safe:track.safe,natural:track.natural,normal:track.normal,precise:track.precise,deferred:!!track.deferred,K:track.K,entries:track.entries,origin:track.origin},base:PCG_ROAD_SHINY.wildBase(v),nativePaused:game.S.adv.paused===true,nativeBattle:game.S.adv.battle?.kind??null,liveBattle:v.adv.battle?.kind??null,settling:PCG_MAP_ACTIONS.settling(v.adv),check:PCG_TRACKING.evaluate(track,v,v.wildN,PCG_ENCOUNTERS.create(v)),landing:PCG_TRACKING.landing(track,v,v.wildN),message:runner.message,critical:runner.critical,busy:runner.busy,locked}};
  const initialDiagnostic=diagnose();
  // 这里只在真实前台活动页进行测试。若已有原生弹窗或其他门槛，保留真实阻塞，不伪造可见性。
  // 让生产 runner 的 Promise 正常推进，但不让原生定时器抢占这一个已核实的无战斗间隙。
  // 不关闭游戏保护／不改变循环代码；这是独立合成副本的单次合法窗口回放。
  runner.pulse();for(let i=0;i<24;i++){await Promise.resolve();runner.pulse();}
  const goTrace=trace.slice(),goReply=goTrace.find(x=>x.type==='reply'&&x.called&&x.hasSave),after=N.read(true);
  let natural=U.natural(after,after.wildN,track.K,PCG_ENCOUNTERS.create(after),ch=>PCG_ACTUAL_ODDS.create(after).eligible(ch,track.tier));
  const first=after?.adv?.battle,actualFirst=first?.kind==='wild'&&first.wk===entry&&after.wildN===entry+1&&first.enemies?.some(m=>m.shiny&&m.id===track.id);
  const go={entry,K:track.K,id:track.id,trace:goTrace,chapter:after?.adv?.chapter,active:T.App.current,node:after?.adv?.node,screenActive:!!document.querySelector('#screen-adventure.active'),restarted:track.restarted,landingUnverified:!!track.landingUnverified,landingId:track.landingIndex,confirmedNatural:!!natural?.candidates.some(r=>r.id===track.id),actualFirst:!!actualFirst,failure:track.failure||null,initialDiagnostic,finalDiagnostic:diagnose()};
  expect(goTrace.filter(x=>x.type==='request').length===1&&goReply&&go.chapter===1&&go.active==='adventure'&&go.screenActive&&go.node===0&&(after.wildN===entry||actualFirst)&&go.restarted&&!go.failure,'正式 runner 进章回执异常 '+JSON.stringify(go));
  // 随机真实地图未命中时允许显示待核实，但不能伪造确认。完整正向还须同一目标实际落点。
  expect(!go.landingUnverified&&(go.confirmedNatural||actualFirst),'真实新地图未核实同一目标 '+JSON.stringify(go));
  stage='原生普通精准进章原地回放';
  const quietOrdinary=[];
  for(const page of ['team','pokedex','map']){
   restore(initial);expect(A.setChapter(0)===true,'原地进章源章失败');T.App.show(page);game.S.adv.paused=true;
   // 这只启动实际生产兼容核验，不伪造已核实标识。
   for(let i=0;i<250&&!N.roadRuleStatus(true)?.quiet;i++)await sleep(100);
   expect(N.roadRuleStatus(true)?.quiet,'普通原地入口未核实 '+JSON.stringify(N.roadRuleStatus(true)));
   const input=document.querySelector(page==='team'?'#pc-search':page==='pokedex'?'#dex-search':'#nonexistent');
   if(page!=='map')expect(input,'A1 前置条件未满足：原生搜索框缺失 '+page);
   if(input){await trustedInput(input,'异色宝可梦');input.setSelectionRange(1,3);expect(document.hasFocus()&&document.activeElement===input,'A1 前置条件未满足：搜索框未获得真实焦点 '+page);}
   else if(!document.hasFocus())await trustedInput();
   const focus=document.activeElement,scroll=document.scrollingElement?.scrollTop??null,selection=input?[input.selectionStart,input.selectionEnd,input.selectionDirection]:null;
   const before=N.read(true),entryK=before.wildN,K=chosen.K,trackQuiet={...chosen,scope:B.scope(before),fixedTarget:true,manual:true,restarted:false,lastBase:entryK,origin:PCG_TRACKING_CONTROLLER.anchor(before,entryK),contextKey:PCG_ENCOUNTERS.create(before,game.now()).cacheKey()};
   const beforeTrace=trace.length,res=N.commit(1,s=>s.wildN===entryK&&PCG_TRACKING.evaluate(trackQuiet,s,s.wildN,PCG_ENCOUNTERS.create(s,game.now())).state==='ready'&&!!PCG_TRACKING.landing(trackQuiet,s,s.wildN),(s,k)=>PCG_TRACKING.landed(trackQuiet,s,k??s.wildN));
   const after=N.read(true),disk=PCG_SAVE.read(true),row={page,afterPage:T.App.current,focus:document.activeElement===focus,inputPreserved:!input||input.value==='异色宝可梦'&&JSON.stringify([input.selectionStart,input.selectionEnd,input.selectionDirection])===JSON.stringify(selection),focusBefore:!!focus&&document.hasFocus(),scrollPreserved:(document.scrollingElement?.scrollTop??null)===scroll,K,entryK,liveK:after?.wildN,storedK:disk?.wildN,chapter:after?.adv?.chapter,node:after?.adv?.node,ok:res.ok,clicked:res.clicked,trace:trace.slice(beforeTrace)};
   expect(row.ok&&row.clicked&&row.afterPage===page&&row.focus&&row.inputPreserved&&row.scrollPreserved&&row.chapter===1&&row.node===0&&row.liveK===entryK&&row.storedK===entryK&&row.trace.filter(x=>x.type==='request').length===1,'普通原地进章失败 '+JSON.stringify(row));
   quietOrdinary.push(row);
  }
  T.App.show('adventure');game.S.adv.paused=true;
  stage='原生垫步';
  expect(game.S.adv.paused===true,'原生进章后退出了受控暂停，不能核验独立回执');
  const padBuild=data.name!=='app.ce02d6d06a.js';
  // 未登记构建的真实本地能力核验是异步过程，不能将尚未完成的静态检查当作执行失败。
  if(!padBuild){for(let i=0;i<250&&!N.read(true)?.adv?.paddingRuleVerified;i++)await sleep(100);}
  const compatPad=N.compatStatus()?.capabilities.find(x=>x.capability==='padding');
  expect(N.read(true)?.adv?.paddingRuleVerified,'原生垫步能力未准备就绪 '+JSON.stringify(compatPad));
  restore(seed);A.setChapter(1);const chapter=JSON.parse(JSON.stringify(game.S));
  const lastWild=chapter.adv.nodes.map(n=>n.type).lastIndexOf('wild'),gym=chapter.adv.nodes.map(n=>n.type).lastIndexOf('gym'),trainer=chapter.adv.nodes.findIndex((n,i)=>n.type==='trainer'&&i<lastWild);
  expect(trainer>=0&&gym>lastWild,'真实地图没有训练家/尾馆主');
  function fight(i,kind){const s=JSON.parse(JSON.stringify(chapter));s.adv.node=i;s.adv.battle=null;restore(s);A.step();expect(game.S.adv.battle?.kind===kind&&game.S.wildN===100,'实际非野遇战斗失败');return game.S.adv.battle;}
  const mid=fight(trainer,'trainer'),midReject=N.commit(1,()=>true,()=>true,'grass');
  expect(!midReject.clicked&&game.S.adv.battle===mid,'前段训练家战斗错误中止');
  const tail=fight(gym,'gym'),plain=N.commit(1,()=>true,()=>true);
  expect(!plain.clicked&&game.S.adv.battle===tail,'普通切图绕过馆主保护');
  const result=N.commit(1,()=>true,()=>true,'grass'),pad={reviewed:padBuild,clicked:result.clicked,ok:!!result.ok,reason:result.reason||null,K:game.S.wildN,node:game.S.adv.node,battle:game.S.adv.battle?.kind||null,midTrainerRefused:true,ordinaryGymRefused:true,compat:compatPad,source:{mine:T.TabLock.mine(),lost:T.TabLock.lost,cloudChecking:T.Cloud.checking,catchHeld:T.CatchUp.held,sandbox:game.inSandbox(),saveFailed:game.saveFailed,rule:N.read(true)?.adv?.paddingRuleVerified,battleCut:N.read(true)?.adv?.paddingBattleCut}};
  expect(pad.clicked&&pad.ok&&pad.K===100&&pad.node===0&&!pad.battle,'原生操作级垫步未获得真实 Screen 及回执 '+JSON.stringify(pad));
  pad.scoped=!padBuild;
  // 玩家查看其他页面时，和蛛的后台思路一样重开同一原生章节，不打断页面。
  fight(gym,'gym');T.App.show('team');await sleep(100);
  const quiet=N.commit(1,()=>true,()=>true,'grass'),quietDisk=PCG_SAVE.read(true);
  pad.background={clicked:quiet.clicked,ok:!!quiet.ok,page:T.App.current,K:game.S.wildN,node:game.S.adv.node,persisted:quietDisk?.wildN===100&&quietDisk?.adv?.chapter===1&&quietDisk?.adv?.node===0};
  expect(pad.background.clicked&&pad.background.ok&&pad.background.page==='team'&&pad.background.K===100&&pad.background.node===0&&pad.background.persisted,'后台垫步打断页面或无持久回执 '+JSON.stringify(pad.background));
  T.App.show('adventure');game.S.adv.paused=true;
  // 独立调查：真实原生地图按钮是否允许玩家在同一普通尾馆主现场重开。
  // 此处只回放原生用户可点入口，不改生产权限或用未知直接写代替按钮。
  const originalTail=fight(gym,'gym');T.App.show('map');await sleep(100);
  const row=document.querySelector('#screen-map.active .mp-row[data-ch="1"]');
  if(row&&!row.classList.contains('sel')&&!row.classList.contains('locked'))row.click();
  await sleep(100);
  const btn=document.querySelector('#screen-map.active .mp-restart[data-restart="1"]');
  const nativePaddingUI={available:!!btn&&!btn.disabled&&!btn.hidden&&btn.getClientRects().length>0&&row?.classList.contains('sel')&&!row.classList.contains('locked'),identityPreserved:game.S.adv.battle===originalTail&&game.S.wildN===100,screen:T.App.current,selected:!!row?.classList.contains('sel'),buttonFound:!!btn,disabled:btn?.disabled??null,clicked:false};
  if(nativePaddingUI.available&&nativePaddingUI.identityPreserved&&!document.querySelector('#modal-root.open')){
   btn.addEventListener('click',()=>{nativePaddingUI.clicked=true;},{once:true});btn.click();await sleep(100);
   const x=N.read(true),disk=PCG_SAVE.read(true);Object.assign(nativePaddingUI,{K:x?.wildN,node:x?.adv?.node,chapter:x?.adv?.chapter,battle:x?.adv?.battle?.kind??null,screen:T.App.current,persisted:disk?.wildN===100&&disk?.adv?.chapter===1&&disk?.adv?.node===0&&!disk?.adv?.battle});
   nativePaddingUI.verified=nativePaddingUI.clicked&&nativePaddingUI.K===100&&nativePaddingUI.chapter===1&&nativePaddingUI.node===0&&nativePaddingUI.battle===null&&nativePaddingUI.screen==='adventure'&&nativePaddingUI.persisted;
  }
  if(!padBuild){
   const write=localStorage.setItem;fight(gym,'gym');
   const before=localStorage.getItem(key);let failure;try{localStorage.setItem=(k,v)=>{if(k===key)throw Error('synthetic quota failure');return write.call(localStorage,k,v);};failure=N.commit(1,()=>true,()=>true,'grass');}finally{localStorage.setItem=write;}
   const again=N.commit(1,()=>true,()=>true,'grass');
   pad.saveFailure={clicked:failure.clicked,ok:!!failure.ok,reason:failure.reason||null,diskUnchanged:localStorage.getItem(key)===before,replayRefused:again.clicked===false};
   expect(pad.saveFailure.clicked&&!pad.saveFailure.ok&&pad.saveFailure.diskUnchanged&&pad.saveFailure.replayRefused,'未知重开无真实保存时误确认或重发 '+JSON.stringify(pad.saveFailure));
  }
  return {build:data.name,go,quietOrdinary,pad,nativePaddingUI,trace,initializedScreens:inits,initErrors,template:'当前公开 DOM 模板，历史 app 原包；非历史 boot/vendor 关联证明',nativeStorage:'原生 Game.load/save 使用独立内存存储',nativeTiming:'合成存档使用原生 paused 状态隔离真实 Screen 的异步战斗推进；主动历史 A.step 与 Screen/业务保护不修改',strict:true};
 }
 window.addEventListener('message',e=>{if(started||e.source!==parent||e.data?.type!=='history-road'||typeof e.data.token!=='string')return;started=true;token=e.data.token;
  run(e.data).then(value=>send({result:value})).catch(error=>send({error:stage+'：'+error.message,stack:String(error.stack||'').slice(0,1200)}));});
}
module.exports={historicalRoadSandbox};
