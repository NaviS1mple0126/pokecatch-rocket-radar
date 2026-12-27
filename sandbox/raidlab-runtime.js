// RaidLab 0.3.53 · unofficial fork of PokeCatch Helper (Nolwenn & Insomniac).
// Each worker hosts one local game instance. Only a copy of the save enters it.
'use strict'
let T
function memoryStorage(data){
  return {
    get length(){return data.size},
    key:i=>Array.from(data.keys())[i]??null,
    getItem:k=>data.get(String(k))??null,
    setItem:(k,v)=>data.set(String(k),String(v)),
    removeItem:k=>data.delete(String(k)),
    clear:()=>data.clear()
  }
}

function inertDocument(){
  const empty=()=>[], no=()=>false, nil=()=>null
  const props={then:undefined,readyState:'complete',visibilityState:'visible',dataset:{},
    children:[],childNodes:[],tagName:'DIV',querySelectorAll:empty,getElementsByTagName:empty,
    getElementsByClassName:empty,getAnimations:empty,closest:nil,getAttribute:nil,contains:no,
    matches:no,hasAttribute:no,[Symbol.iterator]:function*(){},[Symbol.toPrimitive]:h=>h==='number'?0:'',
    getBoundingClientRect:()=>({x:0,y:0,width:0,height:0,top:0,left:0,right:0,bottom:0})}
  for(const [value,keys] of [
    [false,'hidden prerendering checked disabled open isConnected'],
    [null,'parentElement parentNode firstChild lastChild nextSibling previousSibling firstElementChild lastElementChild offsetParent nextElementSibling previousElementSibling'],
    [0,'length offsetWidth offsetHeight clientWidth clientHeight scrollTop scrollLeft scrollHeight scrollWidth'],
    ['','cookie textContent innerHTML innerText value className id src href']
  ])for(const k of keys.split(' '))props[k]=value
  const node=new Proxy(function(){return node},{get:(_,k)=>Object.hasOwn(props,k)?props[k]:node,set:()=>true})
  return node
}

function environment(data,clock){
  const blank=inertDocument(), ignore=()=>{}, off=()=>false
  const offline=function(){throw Error('模拟环境不提供联网操作')}
  // Only the simulated bundle sees this date. Explicit timestamps stay unchanged.
  const calendar=new Proxy(Date,{
    get(target,k){return k==='now'?()=>clock.raidTime??Date.now():target[k]},
    apply(){return new Date(clock.raidTime??Date.now()).toString()},
    construct(target,args){return args.length?new Date(...args):new Date(clock.raidTime??Date.now())}
  })
  const world={
    Date:calendar,
    document:blank,history:blank,console:blank,supabase:blank,
    localStorage:memoryStorage(data),sessionStorage:memoryStorage(new Map()),
    location:Object.assign(new URL('https://pokecatch-online.netlify.app/'),{reload:ignore,assign:ignore,replace:ignore}),
    navigator:{onLine:false,language:'fr-FR',languages:['fr-FR'],userAgent:'simulation',maxTouchPoints:0,
      vibrate:ignore,sendBeacon:off,clipboard:blank},
    performance:{now:()=>clock.time},fetch:async()=>offline(),XMLHttpRequest:offline,WebSocket:offline,
    matchMedia:()=>({matches:false,media:'',addListener:ignore,removeListener:ignore,addEventListener:ignore,removeEventListener:ignore}),getComputedStyle:()=>blank,confirm:off,prompt:()=>null,open:()=>null,
    CSS:{escape:String,supports:off},screen:{width:1280,height:800},innerWidth:1280,innerHeight:800,devicePixelRatio:1,
    scrollX:0,scrollY:0,LANG_PICK:{pref:'auto',lang:'fr'},LANG_FILES:{fr:[],en:[],es:[]},
    ADMIN_FILES:[],SW_REG:null,GAME_INTRO:'',CDN:'',BUILD:'simulation',
    Theme:{PREFS:['auto','light','dark'],pref:'auto',resolved:'light',set:ignore},
    Image:blank,Audio:blank,dispatchEvent:()=>true,__raidGame:null
  }
  let timer=0
  for(const [value,keys] of [
    [undefined,'indexedDB caches Notification AudioContext webkitAudioContext speechSynthesis EventSource importScripts Worker SharedWorker'],
    [ignore,'LANG_LOAD BOOT_FAIL addEventListener removeEventListener clearTimeout clearInterval cancelAnimationFrame cancelIdleCallback scrollBy scrollTo focus blur alert print postMessage'],
    [()=>++timer,'setTimeout setInterval requestAnimationFrame requestIdleCallback'],
    [blank,'ResizeObserver IntersectionObserver MutationObserver BroadcastChannel'],
    [class {},'Element HTMLElement Node HTMLInputElement HTMLCanvasElement HTMLImageElement SVGElement Document Window DOMParser Text DocumentFragment KeyboardEvent MouseEvent PointerEvent TouchEvent FocusEvent Touch']
  ])for(const k of keys.split(' '))world[k]=value
  const scope=new Proxy(world,{get(obj,k){
    if(k in obj)return obj[k]
    const v=self[k]
    return typeof v==='function'&&/^[a-z]/.test(String(k))?v.bind(self):v
  }})
  for(const k of ['window','globalThis','self','parent','top','frames'])world[k]=scope
  return scope
}

// Only specialize recognized, deterministic expressions in the worker copy.
// Unknown bundle layouts keep the original functions.
function specializeRaid(src){
  // The default phase uses the local hour. Reuse it only within the
  // same simulated millisecond. Forced phases and explicit dates still win.
  const hour='o=(Fe=new Date(a.Game?.now?.()??a.Clock?.now()??Date.now()))=>{const W=Fe.getHours();'
  src=src.replace(hour,`o=(Fe)=>{let W
    if(Fe===undefined&&__raidClock.fastBattle){
      const now=a.Game?.now?.()??a.Clock?.now()??Date.now()
      if(now!==__raidClock.hourAt){
        __raidClock.hourAt=now
        __raidClock.hourValue=new Date(now).getHours()
      }
      W=__raidClock.hourValue
    }else W=(Fe===undefined?new Date(a.Game?.now?.()??a.Clock?.now()??Date.now()):Fe).getHours();`)
  // Known deterministic move selectors. The functions making hit, status,
  // damage and crit rolls are always left alone. No cache in live preflight.
  const same=(body,hash)=>{let n=0;for(let i=0;i<body.length;i++)n=(31*n+body.charCodeAt(i))|0;return n===hash}
  src=src.replace(/function An\(u,v,_e,aa\)\{.{1,690}?return It&&\{att:Ne,mv:It\}\}/,body=>{
    if(body.length!==598||!same(body,1017049770))return body
    // The game checks the minimum hit for every learned move to decide
    // whether to use a finisher. Recheck HP each turn against the same table.
    return body.replace('let It=null;',`const plan=__raidClock.moves?.(Ne,_e,$t);
      if(plan?.hits){for(const [damage,mv] of plan.hits)if(damage>=lt)return {att:Ne,mv:{...mv}};return null}
      const hits=plan?[]:null;let It=null;`)
      .replace('(aa?Cs:Math.max(1,Math.round(Cs*$t)))<lt',`(hits?.push([aa?Cs:Math.max(1,Math.round(Cs*$t)),bt]),(aa?Cs:Math.max(1,Math.round(Cs*$t))))<lt`)
      .replace('return It&&',`if(plan)plan.hits=hits.sort((a,b)=>b[1].acc-a[1].acc||b[1].power-a[1].power);return It&&`)
  })
  src=src.replace(/function Pt\(u,v\)\{.{1,960}?acc:o.moveAcc\(It,u\)\}\}/,body=>{
    if(body.length!==914||!same(body,-1391084519))return body
    return body.replace('function Pt','function __raidMove')+`
    function Pt(u,v){
      const plan=!Array.isArray(v)&&__raidClock.moves?.(u,v,1)
      if(!plan)return __raidMove(u,v)
      if(!plan.best)plan.best=__raidMove(u,v)
      return {...plan.best}
    }`
  })
  // During a single live boss battle the adventure has already been initialized.
  // Only bypass the exact known migration routine, never on entry, rewards,
  // pending choices, unrecognized bundles, or the real-team preflight.
  src=src.replace(/function (\w+)\(\)\{(\w+)\.S\.adv\|\|\(\2\.S\.adv=.{1,1550}?\.nodes\.length\|\|\w+\(\w+\.chapter\),\w+\}/,
    (body,fn,g)=>{
      let hash=0
      for(let i=0;i<body.length;i++)hash=(31*hash+body.charCodeAt(i))|0
      if(body.length!==980||hash!==224469270)return body
      return body.replace('{','{const __adv='+g+'.S.adv;if(__raidClock.fastBattle===__adv&&__adv?.zone&&__adv.battle&&!__adv.pending&&!__adv.event)return __adv;')
    })
  // No one reads the simulated autosave between turns. Keep all other effects.
  src=src.replace(/localStorage\.setItem\((\w+\.SAVE_KEY),JSON\.stringify\((\w+)\)\)/g,
    '(__raidClock.fastBattle?void 0:localStorage.setItem($1,JSON.stringify($2)))')

  // Only the static chapter definitions are indexed. Badge checks, dynamic
  // legend eggs and quest progress still run on every visit.
  src=src.replace(/for\(const (\w+) of (\w+\.CHAPTERS)\)for\(const (\w+) of \1\.steps\|\|\[\]\)for\(const\[(\w+),(\w+)\]of __raidPairs\(\3\.loot\)\)(?=\5\?\.eggs&&\5\.badge)/,
    'for(const [$4,$5]of __raidEggEntries($2))')
  // Derive the HP-only projection from the bundle. Preserve both floors and
  // recompute level, rank, regional shiny bonus and multipliers every call.
  src=src.replace(/function (\w+)\((\w+),(\w+)\)\{const (\w+)=\w+\[\2\.id\]\.stats,(\w+)=\3\?\2\.level:\w+\(\2\),(\w+)=\w+\(\2,\3\),\w+=\w+=>[^;{}]{1,250};return\{hp:(Math\.floor\(\(Math\.floor\(2\*\4\.hp\*\5\/100\)\+\5\+10\)\*\6\)),atk:[^{};]{1,180}\}\}const [^;]{1,230}?=>Math\.floor\(\1\(\2\)\.hp(?=\*\w+\()/,
    (block,fn,mon,flag,stats,level,mult,hp)=>{
      const begin=block.slice(0,block.indexOf('),',block.indexOf(','+mult+'='))+1)
      const project=begin.replace('function '+fn+'(','function __raidHP(')+';return '+hp+'}'
      return project+block.slice(0,-(fn.length+mon.length+5))+'__raidHP('+mon+')'
    })
  // Cache the static power table only for the known pure implementation.
  // Keep the separate random hit-count function and dynamic damage rules intact.
  src=src.replace(/function (\w+)\((\w+),(\w+)\)\{if\(\w+\.SIGNATURE_POWER\?\.\[\2\][^{}]{1,390}?\.MULTI_HIT_ODDS\.reduce\([^{}]{1,100}\}/,
    (body,fn,key,opt)=>{
      if(!body.includes('!'+opt+'?.learn')||body.split(opt).length!==3)return body
      // A changed build must be reviewed before enabling the fast path.
      let signature=0
      for(let i=0;i<body.length;i++)signature=(Math.imul(signature,31)+body.charCodeAt(i))|0
      if(signature!==-93714384&&signature!==-149563238)return body
      return body.replace('function '+fn+'(','function __raidBasePower(')+
        'function '+fn+'('+key+','+opt+'){const cache='+opt+'?.learn?__raidLearnPower:__raidBattlePower;'+
        'if(cache.has('+key+'))return cache.get('+key+');const value=__raidBasePower('+key+','+opt+');cache.set('+key+',value);return value}'
    })
  return src
}
function eggIndex(){
  let source,entries
  return chapters=>{
    if(chapters!==source){
      entries=[]
      for(const chapter of chapters)for(const step of chapter.steps||[]){
        if(step.loot)for(const pair of Object.entries(step.loot))if(pair[1]?.eggs)entries.push(pair)
      }
      source=chapters
    }
    return entries
  }
}

// Only the isolated worker owns this clock. The production game Clock rejects
// wall-clock jumps; applying that algorithm to an intentional virtual horizon
// makes Game.time() remain at the snapshot time and shifts the entire battle.
// Expose the same absolute virtual time to the copy's public clock functions;
// Game.now() may still temporarily use the native per-step battle clock.
function pinSimulationClock(api,clock){
  const virtualNow=()=>clock.raidTime??Date.now()
  if(api.Clock){
    if(typeof api.Clock.now!=='function')throw Error('模拟时钟接口已变化')
    api.Clock.now=virtualNow
    if(typeof api.Clock.steady==='function')api.Clock.steady=virtualNow
  }
  if(typeof api.Game?.time!=='function'||Number.isFinite(clock.raidTime)&&api.Game.time()!==clock.raidTime)throw Error('无法确认模拟游戏时钟')
}

function boot(source,save,dayfile){
  const marker=/([\w$]+\s*=\s*)(?=new Proxy\(Object\.create\(null\),\s*\{get:)/
  if(!marker.test(source))throw Error('游戏代码格式已变化，无法定位模拟接口')
  // Bind the property test once outside the simulated global proxy.
  const hasOwn=Function.call.bind(Object.prototype.hasOwnProperty)
  // Many chapter steps have no loot. Avoid creating empty objects and arrays
  // in the repeated quest scan. Real loot entries are read fresh on every call.
  const empty=Object.freeze([])
  const pairs=loot=>loot?Object.entries(loot):empty
  const full=specializeRaid(source.replace(/Object\.entries\(([\w$]+)\.loot\|\|\{\}\)(?=\)[\w$]+\?\.eggs)/,'__raidPairs($1.loot)').replaceAll('Object.prototype.hasOwnProperty.call(', '__raidHasOwn(').replace(marker,'$1__raidGame=').replaceAll('typeof document>"u"','!0'))
  const ui=Array.from(full.matchAll(/[\w$]\.App\s*=\s*\{/g)).at(-1)
  const variants=[full]
  if(ui){
    const end=Math.max(...['}(),function(){','}(),(()=>{'].map(x=>full.lastIndexOf(x,ui.index)))
    if(end>0)variants.unshift(full.slice(0,end+3)+'})();')
  }
  let reason
  for(const script of variants){
    const data=new Map([['gachamon-save-v1',save]]),clock={time:0}
    // 每日公共规则与存档一起进入隔离副本，不联网补充或读取认证信息。
    if(typeof dayfile==='string'&&dayfile.length<=1048576){
      try{const day=JSON.parse(dayfile);if(day?.v===1&&typeof day.day==='string')data.set('pokecatch.dayfile',dayfile)}catch{}
    }
    try{const tick=JSON.parse(save)?.lastTick;if(Number.isFinite(tick))clock.raidTime=tick}catch{}
    clock.knownStats=script.includes('const __adv=')&&script.includes('t.UNDERGROUND.RANK_STAT**(Se?Tt(g):Ws(g))')
    const scope=environment(data,clock)
    try{
      // Resolve stable primitives once. Clock, storage and browser globals stay in scope.
      const primitives={__raidClock:clock,__raidLearnPower:new Map(),__raidBattlePower:new Map(),__raidEggEntries:eggIndex(),Object,Array,Math,Number,String,Boolean,Map,Set,WeakMap,WeakSet,JSON,Symbol,parseInt,parseFloat,isFinite,isNaN}
      const names=Object.keys(primitives).join(',')
      Function('scope','ownTest','builtins','pairs','with(scope){const __raidPairs=pairs,__raidHasOwn=ownTest;const {'+names+'}=builtins;\n'+script+'\n}')(scope,hasOwn,primitives,pairs)
      const api=scope.__raidGame
      if(!api?.Game||!api.Adventure||!api.LegendZones||!api.CONFIG)throw Error('缺少游戏模拟接口')
      pinSimulationClock(api,clock)
      // A worker has no news feed DOM. Raid results are recorded before the UI notification.
      if(api.News){
        api.News.share=()=>{}
        api.News.post=()=>{}
        api.News.skipMon=()=>{}
      }
      const defaults=new Map(data)
      const key=api.CONFIG.SAVE_KEY||'gachamon-save-v1'
      T=api
      return {clock,restore(text){
        data.clear()
        defaults.forEach((v,k)=>data.set(k,v))
        data.set(key,text)
        try{const tick=JSON.parse(text)?.lastTick;if(Number.isFinite(tick))clock.raidTime=tick}catch{}
        api.Game.load()
        api.Game.setClock?.(null)
      }}
    }catch(e){reason=e}
  }
  throw Error('加载游戏模拟接口失败 · '+reason.message)
}
