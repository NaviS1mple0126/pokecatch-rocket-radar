const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {boot} = require('./hud-selection-fixture.cjs');
const {save} = require('./helpers.cjs');
const turn = () => new Promise(r=>setImmediate(r));
const JOB='pcg.offlineAutoJob.v2', Q='pcg.legendSweepQueue.v1';
function fixture(data={},options={}) {
  let pulse=null, clicks=0, title=true, overlay=false, hit=true, risk=true, idle=true, locked=false, count=1, blockRead=false;
  const listeners={};
  const storage={get:async k=>Object.fromEntries((Array.isArray(k)?k:[k]).filter(x=>Object.hasOwn(data,x)).map(x=>[x,data[x]])),
    set:async obj=>Object.assign(data,obj)};
  const btn={textContent:'继续',getClientRects:()=>[{}],getBoundingClientRect:()=>({left:1,top:1,width:50,height:40}),
    contains:x=>x===btn,click:()=>{clicks++;}};
  const f=boot({storage,setup(ctx,els,d){
    const get=d.getElementById;d.getElementById=id=>{const el=get(id);if(id==='pc-general-settings'&&el&&el.hidden===undefined)el.hidden=true;return el;};
    vm.runInContext('top=window',ctx);ctx.name=options.name||'';ctx.location={origin:'https://pokecatch-online.app'};
    ctx.performance={getEntriesByType:()=>[{type:options.nav||'reload'}]};
    ctx.chrome.runtime={sendMessage:async m=>m.type==='pcg-title-continue-idle'&&idle};
    ctx.PCG_UPDATE_UI.riskAccepted=()=>risk;
    const read=ctx.PCG_SAVE.read;ctx.PCG_SAVE.read=()=>blockRead?null:read();
    ctx.navigator={locks:{query:async()=>({held:locked?[{name:'pcg.offline.catch'}]:[],pending:[]})}};
    const orig=ctx.setInterval;ctx.setInterval=(fn,ms)=>{if(ms===1500&&!pulse) {pulse=fn;return 1001;} return orig(fn,ms);};
    ctx.clearInterval=()=>{};ctx.setTimeout=()=>{};
    d.body.classList={contains:name=>name==='titled'&&title};
    d.querySelectorAll=s=>s.includes('button.ti-go')?Array(count).fill(btn):s.includes('.cl-modal')&&overlay?[{getClientRects:()=>[{}]}]:[];
    d.elementFromPoint=()=>hit?btn:null;d.addEventListener=(k,fn)=>{(listeners[k]||=[]).push(fn);};
  }});
  const box=f.elements.get('pc-title-continue'), open=f.elements.get('pc-general-open');
  return {f,box,btn,data, get clicks(){return clicks;},run:async()=>{await pulse?.();await pulse?.();},
    enable:async()=>{open.onclick();await turn();box.checked=true;await box.onchange();},
    flags:x=>{if('overlay'in x)overlay=x.overlay;if('hit'in x)hit=x.hit;if('risk'in x)risk=x.risk;if('idle'in x)idle=x.idle;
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
test('独立预测窗、跨刷新离线任务/队列、锁和玩家手动操作不抢；单纯开启离线开关不阻塞',async()=>{
  const config={};await fixture(config).enable();
  for(const [state,flags] of [[{[JOB]:{phase:'return'}},{}],[{[Q]:{phase:'waiting'}},{}],
    [{[Q]:{phase:'stopped',bans:[1]}},{}],[{},{idle:false}],[{},{locked:true}]]){
    const f=fixture({...config,...state});f.flags(flags);await f.run();assert.equal(f.clicks,0);
  }
  const a=fixture({...config,'pcg.offlineAutoCfg.v1':{on:true},[Q]:{phase:'completed'}});await a.run();assert.equal(a.clicks,1,a.f.elements.get("pc-title-continue-note").textContent);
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
