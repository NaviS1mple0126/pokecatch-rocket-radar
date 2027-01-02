const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {boot} = require('./hud-selection-fixture.cjs');
const {save} = require('./helpers.cjs');
const turn = () => new Promise(r=>setImmediate(r));
const drain=async()=>{for(let i=0;i<6;i++)await turn();};
const JOB='pcg.offlineAutoJob.v2', Q='pcg.legendSweepQueue.v1';
let titleStamp=10000;
function fixture(data={},options={}) {
  let pulse=null, clicks=0, title=true, overlay=false, backDialog=false, launchVeil=true, frontDialog=false, shown=true, cssHidden=false, risk=true, idle=true, locked=false, count=1, blockRead=false, bodyTitle=true;
  const listeners={},scheduled=[],observers={};const titleBox={};let timerId=0;
  const storage={get:async k=>Object.fromEntries((Array.isArray(k)?k:[k]).filter(x=>Object.hasOwn(data,x)).map(x=>[x,data[x]])),
    set:async obj=>Object.assign(data,obj)};
  const btn={tagName:'BUTTON',textContent:'继续',getClientRects:()=>shown?[{}]:[],getBoundingClientRect:()=>({left:1,top:1,width:50,height:40}),
    contains:x=>x===btn,click:()=>{clicks++;}};
  const ov={getClientRects:()=>[{}],matches:s=>s==='.cl-modal',contains:n=>n===ov};
  const launch={getClientRects:()=>[{}],matches:s=>s.includes('cu-launch'),contains:n=>n===launch};
  const dialog={getClientRects:()=>[{}],closest:s=>s.includes('aria-modal')?dialog:null};
  const f=boot({storage,setup(ctx,els,d){
    const get=d.getElementById;d.getElementById=id=>{const el=get(id);if(id==='pc-general-settings'&&el&&el.hidden===undefined)el.hidden=true;return el;};
    vm.runInContext('top=window',ctx);ctx.name=options.name||'';ctx.location={origin:'https://pokecatch-online.app'};
    ctx.performance={getEntriesByType:()=>[{type:options.nav||'reload'}]};
    ctx.chrome.runtime={...ctx.chrome.runtime,sendMessage:async m=>m.type==='pcg-title-continue-idle'&&idle};
    ctx.PCG_UPDATE_UI.riskAccepted=()=>risk;
    const read=ctx.PCG_SAVE.read;ctx.PCG_SAVE.read=()=>blockRead?null:read();
    ctx.navigator={locks:{query:async()=>({held:locked?[{name:'pcg.offline.catch'}]:[],pending:[]})}};
    const orig=ctx.setInterval;ctx.setInterval=(fn,ms)=>{if(ms===1500&&!pulse) {pulse=fn;return 1001;} return orig(fn,ms);};
    ctx.clearInterval=()=>{};ctx.setTimeout=(fn,delay)=>{if(fn.name==='wakeTitle'){scheduled.push({fn,delay,id:++timerId});return timerId;}return setTimeout(fn,delay);};ctx.clearTimeout=id=>{const i=scheduled.findIndex(x=>x.id===id);if(i>=0)scheduled.splice(i,1);else clearTimeout(id);};
    ctx.MutationObserver=class{constructor(fn){if(['titleChanged','bodyChanged'].includes(fn.name))observers[fn.name]=fn;}observe(){}disconnect(){}};
    d.body.classList={contains:name=>name==='titled'&&bodyTitle};
    d.querySelectorAll=s=>s==='.title-fx'?(title?[titleBox]:[]):s==='.title-fx .ti-go'?Array(count).fill(btn):s.includes('.cl-modal')&&overlay?[ov]:s.includes('.cu-veil')&&!s.includes(':not(.cu-launch)')&&launchVeil?[launch]:s.includes('role="dialog"')&&backDialog?[dialog]:[];
    d.elementsFromPoint=()=>frontDialog?[dialog,btn]:backDialog?[btn,dialog,launch]:launchVeil?[btn,launch]:[btn];ctx.getComputedStyle=n=>({visibility:n===btn&&cssHidden?'hidden':'visible',display:'block',opacity:'1'});
    d.addEventListener=(k,fn)=>{(listeners[k]||=[]).push(fn);};
  }});
  const box=f.elements.get('pc-title-continue'), open=f.elements.get('pc-general-open');
  f.setSave({...f.snapshot(),lastTick:options.stamp??++titleStamp});
  return {f,box,btn,data,scheduled, get clicks(){return clicks;},run:async()=>{await pulse?.();await drain();await pulse?.();await drain();},once:()=>pulse?.(),
    wake:async()=>{const item=scheduled.shift();if(item)item.fn();await drain();},bodyChanged:()=>observers.bodyChanged?.(),titleChanged:()=>observers.titleChanged?.(),
    enable:async()=>{open.onclick();await turn();box.checked=true;await box.onchange();await drain();},
    flags:x=>{if('overlay'in x)overlay=x.overlay;if('frontDialog'in x)frontDialog=x.frontDialog;if('backDialog'in x)backDialog=x.backDialog;if('shown'in x)shown=x.shown;if('cssHidden'in x)cssHidden=x.cssHidden;if('bodyTitle'in x)bodyTitle=x.bodyTitle;if('risk'in x)risk=x.risk;if('idle'in x)idle=x.idle;
      if('locked'in x)locked=x.locked;if('count'in x)count=x.count;if('read'in x)blockRead=!x.read;if('title'in x)title=x.title;},
    user:()=>listeners.pointerdown?.find(x=>x.name==='userAction')?.({isTrusted:true,target:{closest:()=>true}})};
}
test('真实 content：顶部齿轮通用设置默认关闭；A 开启后刷新点原生继续一次，B 没有继承；直接进入同一标题也继续',async()=>{
  const data={},a=fixture(data);await a.run();assert.equal(a.clicks,0);
  await a.enable();const b=fixture(data);await b.run();await b.run();assert.equal(b.clicks,1);
  const c=fixture(data);c.f.setSave(save({trainer:{since:7,id:42}}));await c.run();assert.equal(c.clicks,0);
  const d=fixture(data,{nav:'navigate'});await d.run();assert.equal(d.clicks,1);
  const p=fixture(data,{name:'pcg_offline_rocket_fixture'});await p.run();assert.equal(p.clicks,0);
});
test('未读档、确认风险、原生弹窗关闭后才继续；禁用、歧义和其他按钮不点',async()=>{
  const data={};await fixture(data).enable();const a=fixture(data);
  for(const flag of [{read:false},{read:true,risk:false},{risk:true,overlay:true},{overlay:false,count:2}]){
    a.flags(flag);await a.run();assert.equal(a.clicks,0);
  }
  a.flags({count:1});for(const t of ['新游戏','重新登录','选择存档','Continue with Discord']) {a.btn.textContent=t;await a.run();assert.equal(a.clicks,0);}
  a.btn.textContent='Continuer';a.btn.disabled=true;await a.run();assert.equal(a.clicks,0);
  a.btn.disabled=false;await a.run();assert.equal(a.clicks,1,a.f.elements.get("pc-title-continue-note").textContent);
});
test('旧队列不阻止继续；历史发送不明、真实旧锁和玩家手动接管仍需让位',async()=>{
  const config={};await fixture(config).enable();
  for(const [state,flags] of [[{[JOB]:{phase:'return'}},{}],[{[JOB]:{phase:'settle'}},{}],
    [{[JOB]:{phase:'failed',continueIssued:true},'pcg.offlineAutoCfg.v1':{on:false}},{}],[{},{idle:false}],[{},{locked:true}]]){
    const f=fixture({...config,...state});f.flags(flags);await f.run();assert.equal(f.clicks,0);
  }
  for(const state of [{[JOB]:{phase:'away'}},{[JOB]:{phase:'settle',continueIssued:false}},{[JOB]:{phase:'failed'}},{[JOB]:{phase:'failed',continueIssued:true,terminalMiss:true}},{[Q]:{phase:'waiting'}},{[Q]:{phase:'stopped',bans:[1]}},{[Q]:{phase:'completed'}}]){
    const a=fixture({...config,...state});await a.run();assert.equal(a.clicks,1,a.f.elements.get("pc-title-continue-note").textContent);
  }
  const b=fixture(config);b.user();await b.run();assert.equal(b.clicks,0);
});

test('已停在标题页时启用即生效；互斥解除后自动继续；失败旧任务不阻断',async()=>{
  const config={};const current=fixture(config,{nav:'navigate'});
  await current.run();assert.equal(current.clicks,0);
  current.flags({idle:false});await current.enable();await current.run();assert.equal(current.clicks,0);
  current.flags({idle:true});await current.run();assert.equal(current.clicks,1);
  const old=fixture({...config,[JOB]:{phase:'failed'},[Q]:{phase:'completed'}});await old.run();assert.equal(old.clicks,1);
  const other=fixture({...config,[JOB]:{owner:'[123,456]',phase:'away'}});await other.run();assert.equal(other.clicks,1);
});

test('伊布同路径：标题没有 body 标记且 DOM 层级可变，后方原生启动层 cu-launch 和残留 role=dialog 不拦；中文空格不误判',async()=>{
  const data={};await fixture(data).enable();const a=fixture(data);
  a.flags({backDialog:true,bodyTitle:false});a.btn.textContent='继 续';
  await a.run();assert.equal(a.clicks,1);
});
test('准确区分没有按钮、隐藏、禁用、非继续文字、真实选档；阻塞消除自动接续',async()=>{
  const data={};await fixture(data).enable();const a=fixture(data);
  const note=()=>a.f.elements.get('pc-title-continue-note').textContent;
  a.flags({count:0});await a.run();assert.match(note(),/未找到/);
  a.flags({count:1,shown:false});await a.run();assert.match(note(),/尚未显示/);
  a.flags({shown:true,cssHidden:true});await a.run();assert.match(note(),/尚未显示/);
  a.flags({cssHidden:false});a.btn.disabled=true;await a.run();assert.match(note(),/暂不可用/);
  a.btn.disabled=false;a.btn.textContent='Continue with Discord';await a.run();assert.match(note(),/不是继续按钮/);
  a.btn.textContent='继续';a.flags({overlay:true});await a.run();assert.match(note(),/选档/);
  assert.equal(a.clicks,0);a.flags({overlay:false,frontDialog:true});await a.run();assert.match(note(),/弹窗未关闭/);assert.equal(a.clicks,0);a.flags({frontDialog:false});await a.run();assert.equal(a.clicks,1);
});


test('首次标题检测无需再等一轮定时器，启动立即点击，重复检测不再点击',async()=>{
 const data={};await fixture(data).enable();const a=fixture(data);
 assert.equal(a.scheduled[0]?.delay,0);await a.wake();assert.equal(a.clicks,1);
 await a.once();await a.once();assert.equal(a.clicks,1);
 const b=fixture(data);await b.once();assert.equal(b.clicks,1,'仅单次回调即可自动继续');
});
test('正文无密集轮询；标题出现与按钮变可用立即触发；短暂禁用仅安排150ms回查',async()=>{
 const data={};await fixture(data).enable();const a=fixture(data);
 a.flags({title:false});await a.wake();assert.equal(a.scheduled.length,0);a.bodyChanged();assert.equal(a.scheduled.length,0);
 a.flags({title:true});a.btn.disabled=true;a.bodyChanged();assert.equal(a.scheduled[0].delay,0);
 await a.wake();assert.equal(a.clicks,0);assert.equal(a.scheduled[0].delay,150);
 a.btn.disabled=false;a.titleChanged();await a.wake();assert.equal(a.clicks,1);assert.equal(a.scheduled.length,0);
});
test('后台检查期间新开启离线任务、真实选档弹窗或玩家手动接管时，即时路径仍不点击',async()=>{
 const data={};await fixture(data).enable();
 for(const mode of ['offline','overlay','manual','lock']){
  const a=fixture({...data});a.f.ctx.chrome.runtime.sendMessage=async()=>{if(mode==='offline')a.data[JOB]={phase:'settle',continueIssued:true};if(mode==='overlay')a.flags({overlay:true});if(mode==='manual')a.user();if(mode==='lock')a.flags({locked:true});return true;};
  await a.wake();assert.equal(a.clicks,0,mode);
 }
});


test('风险状态加载稍晚时只短暂回查，确认后立即继续，不提前点击',async()=>{
 const data={};await fixture(data).enable();const a=fixture(data);a.flags({risk:false});
 await a.wake();assert.equal(a.clicks,0);assert.equal(a.scheduled[0]?.delay,150);
 a.flags({risk:true});await a.wake();assert.equal(a.clicks,1);
});

test('标题继续持久记录跨刷新和镜像：同一次存档只自动点击一次，新时间线才能再继续',async()=>{
 const data={},a=fixture(data,{stamp:50000});await a.enable();await a.run();assert.equal(a.clicks,1);
 const stale=fixture(data,{stamp:50000});await stale.run();assert.equal(stale.clicks,0);
 const fresh=fixture(data,{stamp:50001});await fresh.run();assert.equal(fresh.clicks,1);
});


test('历史未知专用记录只影响当前账号自动继续；匹配原生回执后放行',async()=>{
 const config={};await fixture(config).enable();
 const scope='1700000000:42|all',uncertain='pcg.offlineAutoUncertain.v1';
 const a=fixture({...config,[uncertain]:{scope}});await a.run();assert.equal(a.clicks,0);
 const b=fixture({...config,[uncertain]:{scope:'1:2|all'}});await b.run();assert.equal(b.clicks,1);
 const c=fixture({...config,[JOB]:{phase:'return',continueIssued:true,owner:'[42,1700000000]',tick:100,target:{kind:'raid',reg:'kanto',date:'date',id:25}}});
 const current=c.f.snapshot();
 c.f.setSave({...current,raids:{done:{'kanto|date':101},doneBoss:{'kanto|date':25}}});
 vm.runInContext(require('node:fs').readFileSync(require.resolve('../offline-preferences.js'),'utf8'),c.f.ctx);
 assert.equal(c.f.ctx.PCG_OFFLINE_PREFS.captureProof(c.data[JOB],c.f.snapshot(),()=>true),true,JSON.stringify(c.f.snapshot()));
 await c.run();assert.equal(c.clicks,1);
});
