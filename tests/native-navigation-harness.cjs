const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { load, save, freeze, root } = require('./helpers.cjs');

function harness({ capture = true, clock = false, build = '123abc', beforeCapture } = {}) {
  let now = Date.now();
  const Clock = clock ? class extends Date { static now() { return now; } } : Date;
  const listeners = new Map(), timers = [], frames = [], requests = [], replies = [], calls = [];
  const nativePage = new Map(), isolatedPage = new Map();
  const listen = map => (name, fn, options) => {
    if (!map.has(name)) map.set(name, []);
    map.get(name).push({fn, once: options?.once === true});
  };
  const fire = (map, name, persisted) => {
    for (const entry of [...(map.get(name)||[])]) {
      if (entry.once) map.set(name, map.get(name).filter(x=>x!==entry));
      entry.fn({type:name,persisted});
    }
  };
  let current = save({ adv: { chapter: 1, node: 8, runs: 2, unlocked: 2, nodes: [] } });
  const persisted = freeze(JSON.parse(JSON.stringify(current)));
  let modal = false, lost = false, enter = () => {
    current = { ...current, adv: { ...current.adv, chapter: 0, node: 0 } };
  };
  class Event { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } }
  const document = {
    hidden: false, currentScript: { src: 'https://pokecatch-online.app/bundle/app.' + build + '.js' },
    querySelector: () => modal ? {} : null,
    addEventListener(name, fn) { if (!listeners.has(name)) listeners.set(name, []); listeners.get(name).push(fn); },
    dispatchEvent(event) {
      if (event.type.includes('request')) requests.push(JSON.parse(event.detail));
      if (event.type.includes('reply')) replies.push(JSON.parse(event.detail));
      for (const fn of listeners.get(event.type) || []) fn(event);
      return true;
    }
  };
  const deny = () => { throw new Error('禁止回写存储、保存或请求网络'); };
  const native = { document, URL, Date: Clock, CustomEvent: Event, location: { origin: 'https://pokecatch-online.app' },
    addEventListener: listen(nativePage), setTimeout: fn => timers.push(fn), localStorage: { setItem: deny, removeItem: deny },
    sessionStorage: { setItem: deny, removeItem: deny }, fetch: deny };
  // 单业务夹具只装载对应业务模块。生产桥不再允许缺失验证器时凭 URL 放行；
  // 这里显式提供“夹具已经审查”的证据。兼容夹具在 beforeCapture 加载真实验证器覆盖它。
  native.PCG_GAME_COMPAT={bind:()=>cap=>cap==='nurseryExecute'&&build==='123abc'?'synthetic-nursery':['c66a5bfb29','9cd34683c1','cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417'].includes(build)&&!(build==='c66a5bfb29'&&cap==='padding')?build:null};
  native.window = native; native.top = native;
  vm.createContext(native);
  for(const f of ['trade-native.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),native);
  vm.runInContext(fs.readFileSync(path.join(root, 'trade-forecast.js'), 'utf8'), native);
  vm.runInContext(fs.readFileSync(path.join(root, 'mon-tier-native.js'), 'utf8'), native);
  vm.runInContext(fs.readFileSync(path.join(root, 'native-dex-cache.js'), 'utf8'), native);
  vm.runInContext(fs.readFileSync(path.join(root, 'nursery-cycle.js'), 'utf8'), native);
  vm.runInContext(fs.readFileSync(path.join(root, 'native-execution-compat.js'), 'utf8'), native);
  vm.runInContext(fs.readFileSync(path.join(root, 'navigation-main.js'), 'utf8'), native);
  const game = { get S() { return current; }, save: deny };
  const namespace = { Game: game, App: { current: 'adventure' }, TabLock: { get lost() { return lost; } },
    STORY: { CHAPTERS: [{}, {}, {}], regionOf: () => ({ open: true }) },
    Screens: { adventure: {
      goChapter(ch) { calls.push(['go', ch]); enter(ch); },
      restartChapter(ch) { calls.push(['restart', ch]); enter(ch); }
    } }
  };
  if (capture) {
    native.namespaceFixture = namespace;beforeCapture?.(native);
    vm.runInContext('new Proxy(Object.create(null), { get: (_, key) => namespaceFixture[key], set: () => true, has: () => true, deleteProperty: () => true })', native);
  }
  const isolated = load({ document, Date: Clock, CustomEvent: Event, addEventListener: listen(isolatedPage), requestAnimationFrame: fn => frames.push(fn) });
  isolated.PCG_SAVE.read = () => persisted;
  const bridge = isolated.PCG_NATIVE_NAVIGATION;
  return { native, isolated, bridge, document, frames, timers, calls, requests, replies, persisted, namespace,
    pageEvent: (name,persisted) => { fire(nativePage,name,persisted); fire(isolatedPage,name,persisted); },
    get: () => current, set: value => { current = value; }, advance: ms => { now += ms; }, modal: value => { modal = value; },
    lost: value => { lost = value; }, enter: fn => { enter = fn; } };
}

function nurseryHarness({build,beforeCapture}={}){
  const h=harness({clock:true,build,beforeCapture}),n=h.native,doc=h.document,g=h.namespace.Game;
  const mon=(uid,id,level=20)=>({uid,id,level,candy:99999,token:'private-mon-token'}),x=mon('x',25,80),z=mon('z',1,10),y=mon('y',4,10),t=mon('t',6,30);
  h.set({...h.get(),team:['t'],mons:[y,t],pension:{mons:[{mon:x,candy:60000},{mon:z,candy:0}],open:{slots:4,eggs:2},
    egg:7200000,eggGoal:14400000,tick:600000,eggs:[{uid:'egg',laidAt:0,hatchAt:600000,id:25,shiny:true,seed:'private-egg-seed'}]},stats:{hatched:3}});
  const element=(dataset,classes=[])=>{const el={dataset,isConnected:true,hidden:false,disabled:false,classList:{contains:k=>classes.includes(k)},closest:()=>null,hasAttribute:()=>false,matches:()=>false,getClientRects:()=>[{}],getBoundingClientRect:()=>({left:5,top:5,right:35,bottom:35,width:30,height:30}),contains:v=>v===el};return el;};
  let pick=null,modal=false,screenActive=true,resident=true,egg=false,overlap=false,full=false;
  const pc=[element({uid:'y'}),element({uid:'t'})],res=[element({uid:'x'}),element({uid:'z'})],eggs=[element({egg:'egg'})],container=element({});
  const choose=a=>{pick=a[0]||null;return a;};
  // All elements are placed at distinct visual coordinates; elementFromPoint uses those coordinates.
  const all=[...pc,...res,...eggs,container];all.forEach((el,i)=>{el.getBoundingClientRect=()=>({left:i*40+5,top:5,right:i*40+35,bottom:35,width:30,height:30});});
  doc.elementFromPoint=(x,y)=>overlap?{}:all.find(el=>{const r=el.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;})||pick;
  const screen={querySelectorAll(sel){if(sel.includes('pen-grid'))return choose(pc);if(sel.includes('pen-res'))return choose(res);return choose(eggs);},
    querySelector(sel){if(sel.includes('picked'))return null;if(sel.includes('"res"'))return resident?container:null;if(sel.includes('"egg"'))return egg?container:null;return container;}};
  doc.querySelector=sel=>sel==='#screen-pension.active'?(screenActive?screen:null):null;
  doc.querySelectorAll=()=>modal?[element({})]:[];
  doc.hasFocus=()=>true;n.innerWidth=1000;n.innerHeight=700;n.navigator={onLine:true};
  h.namespace.Clock={sure:true};h.namespace.TabLock.mine=()=>!h.namespace.TabLock.lost;h.namespace.Cloud={checking:false};h.namespace.Adventure={simulating:false};h.namespace.CatchUp={held:false,busy:false,pending:false,launching:false};h.namespace.CONFIG={SAVE_KEY:'synthetic-save',MAX_LEVEL:100,PENSION:{SLOTS:4,INCUBATOR:4,CANDY_MIN:5,EGG_MIN:240,HATCH_MIN:240}};
  // 此单业务夹具把成功的模拟原生结果视作已保存；实际失败/重载另由历史原包和独立存储测试覆盖。
  g.saveFailed=false;g.inSandbox=()=>false;n.localStorage.getItem=k=>k==='synthetic-save'?JSON.stringify(h.get()):null;
  h.namespace.FORMS={single:()=>null};g.DITTO=132;g.time=()=>600001;
  g.pensionUnlocked=()=>true;g.storageFull=()=>full;h.namespace.App={current:'pension',refresh(){},refreshHeader(){}};
  g.getMon=uid=>h.get().mons.find(m=>m.uid===uid);g.canLay=m=>m.id!==132;
  g.toPension=uid=>{h.calls.push(['add',uid]);const s=h.get(),m=g.getMon(uid);
    h.set({...s,mons:s.mons.filter(x=>x.uid!==uid),pension:{...s.pension,mons:[...s.pension.mons,{mon:m,candy:0}].sort((a,b)=>Number(b.mon.id===132)-Number(a.mon.id===132))}});return {mon:m};};
  g.fromPension=uid=>{h.calls.push(['remove',uid]);const s=h.get(),entry=s.pension.mons.find(m=>m.mon.uid===uid);
    h.set({...s,mons:[...s.mons,entry.mon],pension:{...s.pension,mons:s.pension.mons.filter(m=>m.mon.uid!==uid)}});return {mon:entry.mon};};
  return {...h,pc,res,eggs,setScreen:v=>{screenActive=v;h.namespace.App.current=v?'pension':'pokedex';},setResident:v=>resident=v,setEgg:v=>egg=v,setModal:v=>modal=v,setOverlap:v=>overlap=v,setFull:v=>full=v};
}

function advancedEggHarness({resolved=false,shiny=true,duplicate=false,build,beforeCapture}={}){
 const h=nurseryHarness({build,beforeCapture}),g=h.namespace.Game,egg=h.get().pension.eggs[0],raw={...egg,k:17,reg:'kanto'};
 delete raw.shiny;if(resolved)raw.so=shiny?1:0;
 h.set({...h.get(),pension:{...h.get().pension,eggs:[raw,{uid:'future',id:4,laidAt:0,hatchAt:999999,k:987,seed:'private-future'}]}});
 h.setEgg(true);h.namespace.Cloud={eggServer:true,checking:false};h.namespace.FORMS={...h.namespace.FORMS,LIST:[],hatchForm:x=>x,femaleHere:x=>x,regionOf:()=>null};
 h.namespace.SPECIALS={noShiny:()=>false};g.DEX={25:{},4:{}};g.homeHere=()=> 'kanto';g.homeKey=x=>x;
 let dup=duplicate,serverOk=true,rolls=0,queries=0;
 g.isDup=(m,region)=>{queries++;assert.equal(m.id,25);assert.equal(m.shiny,true);assert.equal(region,'kanto');return dup;};
 g.eggRate=()=>.5;g.fixedRoll=()=>{rolls++;throw Error('禁止未得到服务器实际结果的预测');};
 g.openEgg=async uid=>{
   h.calls.push(['resolve',uid]);assert.equal(uid,'egg');
   if(!serverOk)return {ok:false,wait:'net'};
   const s=h.get();h.set({...s,pension:{...s.pension,eggs:s.pension.eggs.map(e=>e.uid===uid?{...e,so:shiny?1:0}:e)}});return {ok:true};
 };
 g.hatchEgg=uid=>{
   h.calls.push(['collect',uid]);const s=h.get(),mon={uid,id:25,level:5,shiny};
   h.set({...s,mons:[...s.mons,mon],pension:{...s.pension,eggs:s.pension.eggs.filter(e=>e.uid!==uid)},stats:{...s.stats,hatched:s.stats.hatched+1}});
   return {mon,isNew:true};
 };
 const intent=(s,kind,uid='egg')=>({kind,scope:s.scope,uid,residentUids:Array.from(s.residents,m=>m.uid),eggUids:Array.from(s.eggs,e=>e.uid),hatched:s.hatched});
 return {...h,intent,rolls:()=>rolls,queries:()=>queries,setDup:v=>dup=v,setServer:v=>serverOk=v};
}

function nurseryFeedHarness(){
 const h=nurseryHarness(),F=require('../nursery-feed.js'),g=h.namespace.Game,save=h.get(),goal=14400000;
 vm.runInContext(fs.readFileSync(path.join(root,'nursery-feed.js'),'utf8'),h.native);
 h.namespace.CONFIG.PENSION={...h.namespace.CONFIG.PENSION,OFFLINE_MS:28800000,
   BERRIES:Object.fromEntries(F.keys.map(key=>[key,{minutes:F.durations[key]/60000}]))};
 h.set({...save,items:{'berry-oran':6,'berry-pecha':2,'berry-sitrus':1},pension:{...save.pension,open:{slots:4,eggs:3},
   egg:goal-1200001,eggGoal:goal,tick:600000,eggs:[{...save.pension.eggs[0],hatchAt:999999}],
   mons:save.pension.mons.map((r,i)=>i===0?{...r,mon:{...r.mon,id:132}}:r)}});
 g.pensionDitto=()=>h.get().pension.mons.find(r=>r.mon.id===132)?.mon;
 g.pensionLayers=()=>h.get().pension.mons.filter(r=>g.canLay(r.mon));
 g.pensionEggGoal=()=>g.pensionLayers().length?goal:0;
 g.itemCount=key=>h.get().items[key]??0;
 g.save=()=>h.calls.push(['save']);
 g.usePensionBerry=key=>{
   h.calls.push(['feed',key]);const s=h.get(),p=s.pension,time=g.time(),elapsed=time-p.tick,progress=p.egg+elapsed,gained=Math.min(F.durations[key],goal-progress);
   const eggs=progress+gained>=goal?[{uid:'new',laidAt:time,hatchAt:time+goal,seed:'private-new-seed'}]:[];
   h.set({...s,items:{...s.items,[key]:s.items[key]-1},pension:{...p,tick:time,egg:progress+gained-eggs.length*goal,eggs:[...p.eggs,...eggs]}});
   return {key,gained,eggs,ditto:true,full:s.pension.eggs.length+eggs.length>=3};
 };
 const feed=F.normalize({enabled:true,fruits:{'berry-oran':0,'berry-pecha':0,'berry-sitrus':0}}),
   cfg={enabled:true,scope:h.bridge.nurseryCycle(['x','z']).scope,mode:'breed',parents:[{uid:'x'},{uid:'z'}],feed};
 const snapshot=()=>h.bridge.nurseryCycle(['x','z'],cfg.collectEggs===true,true);
 const arm=()=>h.bridge.nurseryArm(cfg.scope,[],cfg.collectEggs===true,cfg.parents,cfg.mode,feed);
 const intent=()=>{const s=snapshot();return F.plan(cfg,s,s.observedAt);};
 return {...h,F,feed,cfg,snapshot,arm,intent};
}

module.exports = { harness, nurseryHarness, advancedEggHarness, nurseryFeedHarness };
