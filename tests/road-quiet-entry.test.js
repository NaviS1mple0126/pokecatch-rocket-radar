'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {harness}=require('./native-navigation-harness.cjs');
function fixture(page='team',verified=true){
 let weights;
 const h=harness({clock:true,beforeCapture(native){native.PCG_GAME_COMPAT={bind:()=>Object.assign(cap=>cap==='roadQuiet'&&verified?'native-road-quiet-v1':cap==='padding'?'native-padding-entry-v1':null,{roadStage:()=>weights})};}});
 const n=h.namespace,g=n.Game;let stored=JSON.stringify(h.get()),calls=0,header=0,map=0;
 n.App={current:page,refreshHeader(){header++;},show(next){n.App.current=next;}};n.Screens.map={render(){map++;}};
 n.TabLock.mine=()=>!n.TabLock.lost;g.saveFailed=false;g.inSandbox=()=>false;n.Cloud={checking:false};
 n.CatchUp={held:false,busy:false,pending:false,launching:false};n.Adventure={simulating:false,setChapter(ch){calls++;h.get().adv={...h.get().adv,chapter:ch,node:0,runs:3,battle:null};if(!g.saveFailed)stored=JSON.stringify(h.get());return true;}};
 n.STORY.regionOf=()=>({key:'kanto',open:true});n.CONFIG={SAVE_KEY:'synthetic'};h.native.localStorage.getItem=()=>stored;h.native.navigator={onLine:true};
 h.document.hasFocus=()=>true;h.document.activeElement={tagName:'INPUT'};h.document.getElementById=()=>null;
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../native-padding-contract.js'),'utf8'),h.native);
 h.enter(ch=>{n.App.current='adventure';h.set({...h.get(),adv:{...h.get().adv,chapter:ch,node:0}});});
 return {h,n,g,counters:()=>({calls,header,map}),stage:value=>{weights=value;},failSave:()=>{const fn=n.Adventure.setChapter;n.Adventure.setChapter=(ch)=>{const r=fn(ch);g.saveFailed=true;return r;};}};
}
test('已独立核实的普通精准进图在队伍/图鉴/商店/培育屋/地下通道/成就保持原页、焦点，只调用一次原生入口及本地回执、不主动刷新全局页头',()=>{
 for(const page of ['team','pokedex','shop','map','pension','underground','achievements']){
  const f=fixture(page),focus=f.h.document.activeElement;
  const r=f.h.bridge.commit(0,()=>true,s=>({entryK:s.wildN}));
  assert.equal(r.ok,true,page);assert.equal(f.n.App.current,page,page);assert.deepEqual(f.counters(),{calls:1,header:0,map:0});assert.equal(f.h.document.activeElement,focus);
 }
});
test('原地进图原生调用结果不明时不可使用 Screen 补点',()=>{
 const f=fixture();f.failSave();const r=f.h.bridge.commit(0,()=>true,()=>true);
 assert.equal(r.clicked,true);assert.equal(r.ok,false);assert.equal(f.n.App.current,'team');assert.equal(f.counters().calls,1);assert.deepEqual(f.h.calls,[]);
});
test('不冒充垫步：普通战斗、弹窗、TabLock 丢失及补算均等待，不调用任一路径',()=>{
 for(const mutate of [f=>f.h.get().adv.battle={kind:'trainer'},f=>f.h.modal(true),f=>f.h.lost(true),f=>f.n.CatchUp.busy=true]){
  const f=fixture();mutate(f);const r=f.h.bridge.commit(0,()=>true,()=>true);assert.equal(r.clicked,false);assert.equal(f.counters().calls,0);assert.deepEqual(f.h.calls,[]);
 }
});
test('能力未核实时保持旧显式屏幕路径但不打断正在输入的玩家',()=>{
 const f=fixture('team',false);assert.equal(f.h.bridge.commit(0,()=>true,()=>true).clicked,false);assert.deepEqual(f.h.calls,[]);
 f.h.document.activeElement={tagName:'BODY'};assert.equal(f.h.bridge.commit(0,()=>true,()=>true).ok,true);assert.equal(f.n.App.current,'adventure');assert.deepEqual(f.h.calls,[['go',0]]);
});
test('旧版借页准备中可信输入立即撤销页面凭证，不消费已有地图操作',async()=>{
 const {load,save}=require('./helpers.cjs');const listeners={};
 const cls={contains:k=>k==='sel'},row={classList:cls},map={id:'screen-map'};
 const button={disabled:false,click(){throw Error('玩家收回页面后仍点击')}};
 const ctx=load({document:{hidden:false,querySelector(sel){if(sel==='.screen.active'||sel==='#screen-map.active')return map;if(sel.includes('.mp-row'))return row;if(sel.includes('.mp-go'))return button;return null;},querySelectorAll:()=>[],addEventListener(k,fn){listeners[k]=fn;}}});
 ctx.PCG_SAVE.read=()=>save();
 const p=await ctx.PCG_MAP_ACTIONS.prepare(0,()=>true,null,()=>{},false);
 assert.ok(p?.pageLease?.alive());listeners.keydown({isTrusted:true});
 const result=ctx.PCG_MAP_ACTIONS.commit(p,()=>true,()=>true);
 assert.equal(result.clicked,false);assert.equal(result.reprepare,true);
 let report='';assert.equal(await ctx.PCG_MAP_ACTIONS.prepare(0,()=>true,null,v=>report=v,false),null);assert.match(report,/玩家正在操作/);
});
test('静默进章已调用但丢锁、换档、玩家弹窗或落点 K 不符，均停在当前页，不重放或借 Screen 再点',()=>{
 for(const [label,after] of [
  ['丢锁',f=>f.h.lost(true)],['换档',f=>f.h.set({...f.h.get()})],
  ['弹窗',f=>f.h.modal(true)],['落点',f=>{f.h.get().wildN++;}]
 ]){
  const f=fixture(),call=f.n.Adventure.setChapter;
  f.n.Adventure.setChapter=ch=>{const ok=call(ch);after(f);return ok;};
  const r=f.h.bridge.commit(0,()=>true,s=>({entryK:s.wildN}));
  assert.equal(r.clicked,true,label);assert.equal(r.ok,false,label);assert.deepEqual(f.counters(),{calls:1,header:0,map:0},label);
  assert.equal(f.n.App.current,'team',label);assert.deepEqual(f.h.calls,[],label);
 }
});

test('家族概率在实时确认与原生提交之间改变，不使用旧目标概率进图；复核当前值后才允许原地进图',()=>{
 const f=fixture();f.stage([70,25,5]);let evaluated=0;
 const stale=f.h.bridge.commit(0,s=>{evaluated++;assert.deepEqual(Array.from(s.adv.stageOdds),[70,25,5]);f.stage([15,80,5]);return true;},()=>{throw Error('旧概率不应确认进图');});
 assert.equal(evaluated,1);assert.equal(stale.clicked,false);assert.equal(f.counters().calls,0);
 const current=f.h.bridge.commit(0,s=>s.adv.stageOdds[1]===80,s=>s.adv.stageOdds[1]===80);
 assert.equal(current.ok,true);assert.deepEqual(f.counters(),{calls:1,header:0,map:0});
});

test('特殊玩法和待结算页面不因新静默入口扩展而跳过保护',()=>{
 for(const page of ['pension','underground','achievements']){
  for(const mode of ['event','zone','league','tower','reward','pending']){
   const f=fixture(page);f.h.get().adv[mode]={};const r=f.h.bridge.commit(0,()=>true,()=>true);
   assert.equal(r.clicked,false,page+':'+mode);assert.equal(f.counters().calls,0);assert.deepEqual(f.h.calls,[]);
  }
  const f=fixture(page);f.n.STORY.regionOf=ch=>({key:ch===0?'kanto':'johto',open:true});
  assert.equal(f.h.bridge.commit(0,()=>true,()=>true).clicked,false,'跨区不静默切换');
  assert.equal(f.counters().calls,0);assert.deepEqual(f.h.calls,[]);
 }
 for(const page of ['raid','tower','candy','trade','market','gems']){
  const f=fixture(page);assert.equal(f.h.bridge.commit(0,()=>true,()=>true).clicked,false,page+'不纳入新入口');assert.equal(f.counters().calls,0);
 }
});
test('玩家在新静默页面拖动时让出控制，释放指针后重新核验而非切图',()=>{
 for(const page of ['pension','underground','achievements']){
  const f=fixture(page);f.h.document.dispatchEvent({type:'pointerdown',isTrusted:true,pointerId:23});
  assert.equal(f.h.bridge.commit(0,()=>true,()=>true).clicked,false);assert.equal(f.counters().calls,0);
  f.h.document.dispatchEvent({type:'pointerup',isTrusted:true,pointerId:23});
  assert.equal(f.h.bridge.commit(0,()=>true,()=>true).ok,true);assert.equal(f.counters().calls,1);assert.equal(f.n.App.current,page);
 }
});
test('培育屋蛋结果异步待核实时不新增路闪存档动作，回执完成后重新核验并留在培育屋',async()=>{
 const {advancedEggHarness}=require('./native-navigation-harness.cjs');
 const h=advancedEggHarness({resolved:false,shiny:true,beforeCapture(n){
  n.PCG_GAME_COMPAT={bind:()=>cap=>cap==='nurseryExecute'?'a01ad7ce1a':cap==='roadQuiet'?'native-road-quiet-v1':null};
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../native-padding-contract.js'),'utf8'),n);
 }});
 const n=h.namespace,game=n.Game;let finish,count=0;
 n.STORY.regionOf=()=>({key:'kanto',open:true});
 n.Adventure.setChapter=ch=>{count++;h.get().adv={...h.get().adv,chapter:ch,node:0,runs:3,battle:null};return true;};
 const real=game.openEgg;game.openEgg=uid=>new Promise(resolve=>{finish=()=>real(uid).then(resolve);});
 const snap=h.bridge.nurseryCycle([],true),grant=h.bridge.nurseryArm(snap.scope,[],true);assert.equal(grant.ok,true);
 const egg=h.bridge.nurseryEggAction(h.intent(snap,'resolve'),grant.grant);assert.equal(egg.called,true);assert.equal(typeof finish,'function');
 const waiting=h.bridge.commit(0,()=>true,()=>true);assert.equal(waiting.clicked,false);assert.equal(count,0);
 assert.match(waiting.reason,/蛋结果确认/);
 await finish();await new Promise(r=>setTimeout(r,0));
 const result=h.bridge.commit(0,()=>true,()=>true);assert.equal(result.ok,true);assert.equal(count,1);assert.equal(n.App.current,'pension');
 assert.deepEqual(h.calls,[['resolve','egg']]);
});
function padFixture(page='team'){
 const f=fixture(page);f.n.Screens.bloc={playing:()=>false};
 // fixture 的原生权限在调用时由真实 bridge 的 verifier 闭包读取，见 fixture 参数。
 return f;
}
test('垫步同页：队伍/培育屋/口味方块空闲时只用原生重开，拖动、弹窗、动画和原生入口缺失时保留页面',()=>{
 for(const page of ['team','pension','bloc']){
  const f=padFixture(page),p=()=>f.h.bridge.commit(0,()=>true,()=>true,'opening');
  f.h.document.dispatchEvent({type:'pointerdown',isTrusted:true,pointerId:3});assert.equal(p().clicked,false);
  f.h.document.dispatchEvent({type:'pointerup',isTrusted:true,pointerId:3});f.h.modal(true);assert.equal(p().clicked,false);f.h.modal(false);
  if(page==='bloc'){f.n.Screens.bloc.playing=()=>true;const waiting=p();assert.equal(waiting.clicked,false);assert.equal(waiting.wait,true);f.n.Screens.bloc.playing=()=>false;}
  const old=f.n.Adventure.setChapter;f.n.Adventure.setChapter=null;const missing=p();assert.equal(missing.clicked,false);assert.equal(missing.wait,true);assert.deepEqual(f.h.calls,[]);
  f.n.Adventure.setChapter=old;assert.equal(p().ok,true,page);assert.equal(f.n.App.current,page);assert.deepEqual(f.counters(),{calls:1,header:0,map:0});
  f.failSave();const failed=p();assert.equal(failed.clicked,true);assert.equal(failed.ok,false);assert.equal(p().clicked,false);assert.equal(f.counters().calls,2);
 }
});
test('垫步准备期间用户已换到口味方块动画页，桥重新核实而不是恢复旧冒险页',()=>{
 const f=padFixture('team');
 const during=f.h.bridge.commit(0,()=>{f.n.App.current='bloc';f.n.Screens.bloc.playing=()=>true;return true;},()=>true,'opening');
 assert.equal(during.clicked,false);assert.equal(f.n.App.current,'bloc');assert.equal(f.counters().calls,0);
 f.n.Screens.bloc.playing=()=>false;
 assert.equal(f.h.bridge.commit(0,()=>true,()=>true,'opening').ok,true);assert.equal(f.n.App.current,'bloc');
});
test('垫步原生桥故障时不借地图抢养成页，原生恢复后可再次自动从原页准备',async()=>{
 const {load}=require('./helpers.cjs');let clicks=0,available=false;
 const ctx=load({document:{hidden:false,querySelector(sel){return sel.includes('[data-screen="map"]')?{click(){clicks++}}:null;},querySelectorAll:()=>[]}});
 ctx.PCG_NATIVE_NAVIGATION={available:()=>available};let reason='';
 const wait=await ctx.PCG_MAP_ACTIONS.prepare(0,()=>true,null,v=>reason=v,true,{kind:'padding'});
 assert.equal(wait,null);assert.match(reason,/保留当前页面/);assert.equal(clicks,0);
 // 即使旧的 native-unavailable 分支记住按钮兜底，也不在养成页用它；等桥恢复。
 available=true;const prepared=await ctx.PCG_MAP_ACTIONS.prepare(0,()=>true,null,()=>{},false,{kind:'padding'});
 assert.equal(prepared.native,true);assert.equal(clicks,0);
});
test('实际 content 养成入口与垫步共用凭证：普通垫步运行不封锁糖果/性格，提交中串行让出并恢复，临近目标仍优先',()=>{
 const {load}=require('./helpers.cjs'),ctx=load(),gate=ctx.PCG_TASK_RUNTIME.actionGate(),file=fs.readFileSync(path.join(__dirname,'../content.js'),'utf8'),start=file.indexOf('  const waitReason='),end=file.indexOf('  let natureUI=',start);
 assert.ok(start>=0&&end>start);
 const padding={active:true,busy:false,returner:{active:false}},runner={busy:false,critical:false},scope='synthetic|all';
 let windowPhase='none';const state={padding,runner,actions:gate,riskAccepted:()=>true,offlineHold:false,berryAuto:{busy:false},targetBerryBusy:false,targetBerryPending:()=>false,nearRoadWindow:captureOnly=>windowPhase==='capture'||windowPhase==='approach'&&!captureOnly?'路闪窗口优先':''};
 const cfg=vm.runInNewContext(file.slice(start,end)+';growthOptions',state),c=cfg('candy'),n=cfg('nature');
 const prep=gate.acquire('padding',scope);padding.busy=true;assert.equal(c.guard(false),false);assert.equal(n.lock(scope),false);
 gate.release(prep);assert.equal(c.lock(scope),false,'垫步准备仍在途');
 padding.busy=false;assert.equal(c.guard(false),true);const candy=c.lock(scope);assert.ok(candy);assert.equal(c.guard(true,candy),true);
 assert.equal(gate.acquire('padding',scope),false);assert.equal(n.lock(scope),false);c.unlock(candy);
 const nature=n.lock(scope);assert.ok(nature);assert.equal(n.guard(true,nature),true);assert.equal(gate.acquire('padding',scope),false);n.unlock(nature);
 const next=gate.acquire('padding',scope);assert.ok(next);gate.release(next);
 runner.critical=true;assert.equal(c.guard(false),false);assert.equal(n.lock(scope),false);
 runner.critical=false;assert.equal(c.guard(false),true);assert.equal(padding.active,true);
 windowPhase='approach';assert.equal(c.guard(false),true);assert.equal(n.guard(false),true);
 windowPhase='capture';assert.equal(c.guard(false),false);assert.equal(n.guard(false),false);
 windowPhase='none';assert.equal(c.guard(false),true);
});

test('游戏外松开鼠标导致漏掉 pointerup：只用同一可信零按键指针恢复原目标',()=>{
 const f=fixture('team'),doc=f.h.document,send=(type,pointerId,pointerType,buttons,isTrusted=true)=>doc.dispatchEvent({type,pointerId,pointerType,buttons,isTrusted});
 send('pointerdown',17,'mouse',1);send('pointerdown',18,'touch',1);
 const attempt=()=>f.h.bridge.commit(0,()=>true,()=>true);
 assert.match(attempt().reason,/玩家正在操作/);
 f.h.advance(120000);assert.equal(attempt().clicked,false,'时间流逝不能证明释放');
 send('pointermove',17,'mouse',0,false);assert.equal(attempt().clicked,false,'伪造事件');
 send('pointermove',19,'mouse',0);assert.equal(attempt().clicked,false,'其他指针');
 send('pointermove',17,'mouse',1);assert.equal(attempt().clicked,false,'仍按住');
 send('pointermove',17,'mouse',0);assert.equal(attempt().clicked,false,'不能清除另一个触摸');
 send('pointercancel',18,'touch',0);assert.equal(attempt().ok,true);
 assert.deepEqual(f.counters(),{calls:1,header:0,map:0});assert.equal(f.n.App.current,'team');
});
test('旧进图入口：已释放的复选框焦点不应永久拦截，真正的文本输入仍然保护',()=>{
 const f=fixture('team',false),doc=f.h.document;
 doc.activeElement={tagName:'INPUT',type:'text'};assert.equal(f.h.bridge.commit(0,()=>true,()=>true).clicked,false);
 doc.activeElement={tagName:'INPUT',type:'checkbox'};assert.equal(f.h.bridge.commit(0,()=>true,()=>true).ok,true);
 assert.deepEqual(f.h.calls,[['go',0]]);
});
test('地图兜底：已释放的普通复选框不应留下永久玩家操作提示',async()=>{
 const {load}=require('./helpers.cjs'),map={id:'screen-map'},row={classList:{contains:k=>k==='sel'}};
 const doc={hidden:false,activeElement:{tagName:'INPUT',type:'checkbox',matches:()=>true},querySelector(sel){if(sel==='.screen.active'||sel==='#screen-map.active')return map;if(sel.includes('.mp-row'))return row;return null;},querySelectorAll:()=>[]};
 const ctx=load({document:doc});
 assert.ok(await ctx.PCG_MAP_ACTIONS.prepare(0,()=>true,undefined,()=>{},false));
 doc.activeElement={tagName:'INPUT',type:'text',matches:()=>true};
 assert.equal(await ctx.PCG_MAP_ACTIONS.prepare(0,()=>true,undefined,()=>{},false),null);
});

test('火箭队下拉框确认选择后自动恢复，但再次打开、未确认选择、游戏原生下拉框仍等待',()=>{
 const f=fixture('team',false),doc=f.h.document,select={tagName:'SELECT',closest:s=>s==='#pc-hud'?{}:null};
 doc.activeElement=select;
 const attempt=()=>f.h.bridge.commit(0,()=>true,()=>true);
 assert.equal(attempt().clicked,false);
 doc.dispatchEvent({type:'change',isTrusted:false,target:select});f.h.advance(4000);assert.equal(attempt().clicked,false);
 doc.dispatchEvent({type:'change',isTrusted:true,target:select});assert.equal(attempt().clicked,false);f.h.advance(2999);assert.equal(attempt().clicked,false);
 doc.dispatchEvent({type:'pointerdown',isTrusted:true,target:select,pointerId:1,pointerType:'mouse'});
 doc.dispatchEvent({type:'pointerup',isTrusted:true,target:select,pointerId:1,pointerType:'mouse'});
 f.h.advance(4000);assert.equal(attempt().clicked,false,'再次打开后不能沿用上次确认');
 const nativeSelect={tagName:'SELECT',closest:()=>null};doc.activeElement=nativeSelect;doc.dispatchEvent({type:'change',isTrusted:true,target:nativeSelect});
 f.h.advance(4000);assert.equal(attempt().clicked,false,'游戏原生选择不能越过焦点');
 doc.activeElement=select;doc.dispatchEvent({type:'change',isTrusted:true,target:select});f.h.advance(3000);assert.equal(attempt().ok,true);
 assert.deepEqual(f.h.calls,[['go',0]]);
});
test('地图兜底持续拖动不超时放行，真实松手且无编辑后等待三秒恢复',async()=>{
 const {load}=require('./helpers.cjs'),map={id:'screen-map'},row={classList:{contains:k=>k==='sel'}},listeners={};let now=100000;
 const doc={hidden:false,activeElement:{tagName:'BODY'},querySelector(sel){if(sel==='.screen.active'||sel==='#screen-map.active')return map;if(sel.includes('.mp-row'))return row;return null;},querySelectorAll:()=>[],addEventListener(k,fn){(listeners[k]??=[]).push(fn);}};
 const ctx=load({document:doc,Date:class extends Date{static now(){return now;}}}),attempt=()=>ctx.PCG_MAP_ACTIONS.prepare(0,()=>true,undefined,()=>{},false);
 const send=(type,extras)=>{for(const fn of listeners[type]||[])fn({type,isTrusted:true,...extras});};
 send('pointerdown',{pointerId:7,pointerType:'mouse',buttons:1});now+=120000;assert.equal(await attempt(),null);
 send('pointermove',{pointerId:7,pointerType:'touch',buttons:0});assert.equal(await attempt(),null);
 send('pointermove',{pointerId:7,pointerType:'mouse',buttons:0});assert.equal(await attempt(),null);now+=3001;assert.ok(await attempt());
 const select={tagName:'SELECT',closest:()=>({})};doc.activeElement=select;assert.equal(await attempt(),null);
 send('change',{target:select});now+=3001;assert.ok(await attempt());send('keydown',{target:select});now+=3001;assert.equal(await attempt(),null);
});
