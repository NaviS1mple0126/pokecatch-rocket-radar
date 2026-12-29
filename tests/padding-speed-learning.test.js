'use strict';
const test=require('node:test'),A=require('node:assert/strict'),Native=require('../padding-speed-native.js'),Learning=require('../padding-speed-learning.js');
const all=['atk','capture','evo','intro','reward','weather','glint','alive','banner','bg'];
function fixture(){
 let now=10000,enabled=true,verified=true,ready=true,modal=false,lost=false,focused=true,page='adventure';
 const before=Object.fromEntries(all.map(k=>[k,k!=='capture'&&k!=='bg'])),values={...before},writes=[],pages=[];
 const s={trainer:{id:42,since:1},wildN:100,lastTick:10000,adv:{chapter:3,node:0,runs:1,speed:4,paused:false,nodes:[{type:'wild'}],battle:null}};
 const perf={ANIM:[...all],get:k=>values[k],set(k,v){writes.push([k,v]);values[k]=v;},on:k=>values[k]};
 const ns={Perf:perf,App:{get current(){return page;},show(target){pages.push(target);page=target;}},Game:{S:s,saveFailed:false,inSandbox:()=>false,DEX:{10:{id:10}}},
  CONFIG:{SPEEDS:[1,4]},TabLock:{get lost(){return lost;},mine:()=>!lost}};
 const core=Native.create({getNamespace:()=>ns,context:()=>({save:s,adv:s.adv}),scopeOf:()=> '1:42|all',verify:()=>verified,
  authorized:()=>enabled,manualVerified:()=>true,canShow:()=>true,sourceReady:()=>ready,hasModal:()=>modal,clock:()=>now,mono:()=>now,document:{hidden:false,hasFocus:()=>focused},listen:false});
 const fields=()=>({scope:'1:42|all',K:500,base:s.wildN,chapter:s.adv.chapter,runs:s.adv.runs,margin:60,allow:true,token:'fixture-token-001'});
 const handle=(command,extra={})=>core.handle({command:'paddingSpeed'+command,...fields(),...extra},{save:s,adv:s.adv});
 const advance=ms=>{now+=ms;};
 const begin=()=>{advance(5001);const p=handle('Prepare');A.equal(p.prepared,true);const g=handle('Begin',{before:p.before});A.equal(g.active,true);return g;};
 const tick=(ms,active=true)=>{advance(ms);s.lastTick+=ms;if(!active)s.adv.battle=null;return handle('Pulse');};
 const foe=(shiny=false)=>{s.wildN++;s.adv.battle={kind:'wild',wk:s.wildN-1,enemies:[{uid:'enemyA',id:10,hp:20,shiny}]};};
 return {core,s,ns,before,values,writes,pages,handle,advance,begin,tick,foe,get page(){return page;},setPage:v=>{page=v;},enabled:v=>{enabled=v;},verified:v=>{verified=v;},ready:v=>{ready=v;},modal:v=>{modal=v;},lost:v=>{lost=v;},focused:v=>{focused=v;}};
}
test('默认关闭、未停手、未核实或近目标不申请原生速度学习和设置写入',()=>{
 const f=fixture();A.equal(f.handle('Prepare').prepared,undefined);f.advance(6000);f.enabled(false);
 A.equal(f.handle('Prepare').prepared,undefined);f.enabled(true);f.verified(false);A.equal(f.handle('Prepare').prepared,undefined);
 f.verified(true);A.equal(f.handle('Prepare',{K:150}).prepared,undefined);A.deepEqual(f.writes,[]);A.deepEqual(f.pages,[]);
});
test('开关显式授权，原生偏好事务只关战斗动画，普通退出完整恢复，不改变原目标K或战斗存档',()=>{
 const f=fixture(),save=JSON.stringify(f.s); f.begin();A.equal(f.values.atk,false);A.equal(f.values.weather,true);A.equal(f.values.bg,false);A.equal(f.values.capture,false);
 A.equal(JSON.stringify(f.s),save);const out=f.handle('Stop');A.equal(out.done,true);A.deepEqual(f.values,f.before);A.equal(JSON.stringify(f.s),save);
 A.equal(f.writes.filter(([key])=>key==='weather'||key==='bg'||key==='capture').length,0);
});
test('只在原生普通野战开场跨步后回战斗页，连续实际步骤学习且切页不消耗K',()=>{
 const f=fixture();f.begin();f.handle('Pulse');A.equal(f.page,'map');f.foe();
 f.tick(800);A.equal(f.page,'map');f.tick(800);A.equal(f.page,'adventure');
 const K=f.s.wildN,switches=f.pages.length;f.tick(700);for(let i=0;i<30&&f.page==='adventure';i++)f.tick(700);
 A.equal(f.s.wildN,K);A.equal(f.page,'map');A.equal(f.pages.length,switches+1);A.equal(f.handle('Pulse').phase,'parked');f.handle('Stop');
});
test('真实pointer/key/wheel立即暂停切页，合成事件不改变权限；异色、奖励、其他页面不能被抢',()=>{
 const f=fixture();f.begin();f.core.activityEvent({isTrusted:true,type:'pointermove',clientX:1,clientY:1});
 A.equal(f.handle('Pulse').reason,'玩家正在操作，暂停自动切页');A.deepEqual(f.pages,[]);
 f.advance(4999);f.handle('Pulse');A.deepEqual(f.pages,[]);f.advance(1);
 f.core.activityEvent({isTrusted:false,type:'keydown'});f.handle('Pulse');A.deepEqual(f.pages,['map']);
 f.foe(true);f.tick(800);f.tick(800);A.deepEqual(f.pages,['map']);
 f.s.adv.pending={type:'gift'};f.tick(800);A.deepEqual(f.pages,['map']);delete f.s.adv.pending;
 f.setPage('team');A.equal(f.handle('Pulse').done,true);A.deepEqual(f.values,f.before);A.equal(f.page,'team');
});
test('失配、停止、原生选项改变与旧恢复记录保守处理；不重发不确定动作',()=>{
 const f=fixture();f.begin();f.verified(false);A.equal(f.handle('Pulse').done,true);A.deepEqual(f.values,f.before);
 f.verified(true);f.begin();f.values.weather=false;const stop=f.handle('Stop');A.equal(stop.override,true);A.equal(stop.review,true);A.equal(stop.done,false);A.equal(f.values.weather,false);A.equal(f.values.atk,false);
 const r={token:'fixture-recovery-1',scope:'1:42|all',created:10000,before:f.before};f.values.weather=true;
 const pending=f.handle('Recover',{record:{...r,review:true}});A.notEqual(pending.done,true);A.equal(f.values.atk,false);Object.assign(f.values,f.before);
 const done=f.handle('Recover',{record:{...r,review:true}});A.equal(done.done,true);A.deepEqual(f.values,f.before);
});
test('有界150秒或切页上限，不重置任务K，进入临近窗口立即退出恢复',()=>{
 const f=fixture();f.begin();f.advance(Native.POLICY.warm+1);f.handle('Pulse');A.equal(f.handle('Pulse').phase,'parked');
 for(let i=0;i<100;i++){f.advance(800);f.handle('Pulse');}A.ok(f.pages.length<=Native.POLICY.switches);
 f.s.wildN=445;A.equal(f.handle('Pulse').done,true);A.deepEqual(f.values,f.before);
});
test('隔离世界先可靠落盘偏好再提交，关闭后清理；没有落盘证据就绝不调用原生设置',async()=>{
 const values=Object.fromEntries(all.map(k=>[k,true])),calls=[],store={};let resolveWrite;
 const storage={get:async k=>store[k]?{[k]:store[k]}:{},set:obj=>new Promise(r=>{resolveWrite=()=>{Object.assign(store,obj);r();};}),remove:async k=>{delete store[k];}};
 const bridge={paddingSpeed(command,fields){calls.push(command);if(command==='paddingSpeedPrepare')return {prepared:true,token:fields.token,before:values};
  if(command==='paddingSpeedBegin')return {active:true,token:fields.token};if(command==='paddingSpeedStop')return {done:true,token:fields.token};return {active:true,token:fields.token};}};
 const controller=Learning.create({bridge,storage,exclusive:fn=>fn(),origin:'https://example.test',enabled:()=>true,token:()=> 'fixture-token-002',clock:()=>10000});
 await controller.ready;const window={scope:'1:42|all',K:500,allow:true};controller.pulse(window);await new Promise(r=>setImmediate(r));
 A.deepEqual(calls,['paddingSpeedPrepare','paddingSpeedPrepare']);resolveWrite();await new Promise(r=>setImmediate(r));A.deepEqual(calls,['paddingSpeedPrepare','paddingSpeedPrepare','paddingSpeedBegin']);A.ok(Object.keys(store).length);
 controller.stop();await new Promise(r=>setImmediate(r));A.equal(calls.at(-1),'paddingSpeedStop');A.deepEqual(store,{});
});
test('玩家手动调整原生偏好后不自动覆盖，须重新明确开关才允许学习',async()=>{
 let now=10000,override=false;const store={},calls=[],before=Object.fromEntries(all.map(k=>[k,true]));
 const storage={get:async k=>store[k]?{[k]:store[k]}:{},set:async obj=>{Object.assign(store,obj);},remove:async k=>{delete store[k];}};
 const bridge={paddingSpeed(command,fields){calls.push(command);if(command==='paddingSpeedPrepare')return {prepared:true,token:fields.token,before};
  if(command==='paddingSpeedBegin')return {active:true,token:fields.token};
  if(command==='paddingSpeedPulse'&&override)return {done:true,override:true,token:fields.token,reason:'玩家已更改'};
  return {done:true,token:fields.token};}};
 const c=Learning.create({bridge,storage,exclusive:fn=>fn(),origin:'https://example.test',enabled:()=>true,clock:()=>now,token:()=> 'manual-preference-1'}),w={scope:'1:42|all',K:500,allow:true};
 await c.ready;c.pulse(w);await new Promise(r=>setImmediate(r));override=true;c.pulse(w);await new Promise(r=>setImmediate(r));
 now+=6000;c.pulse(w);await new Promise(r=>setImmediate(r));A.equal(calls.filter(x=>x==='paddingSpeedBegin').length,1);A.match(c.message,/重新开关/);
 c.settingChanged();c.pulse(w);await new Promise(r=>setImmediate(r));A.equal(calls.filter(x=>x==='paddingSpeedBegin').length,2);c.stop();
});
test('已核实原生单项点击：只保留用户新值，其他动画恢复；未知 perf 事件保留可恢复记录',()=>{
 const click=key=>({isTrusted:true,type:'click',target:{closest(sel){if(sel==='.opt-modal')return {};if(sel==='.info-tip')return null;return {dataset:{sw:key}};}}});
 const f=fixture();f.begin();f.core.activityEvent(click('capture'));f.ns.Perf.set('capture',true);f.core.perfEvent();
 const r=f.handle('Stop');A.equal(r.done,true);A.equal(r.override,true);A.deepEqual(f.values,{...f.before,capture:true});
 const g=fixture();g.begin();g.core.activityEvent(click('weather'));g.ns.Perf.set('weather',false);g.core.perfEvent();
 A.equal(g.handle('Stop').done,true);A.deepEqual(g.values,{...g.before,weather:false});
 const h=fixture();h.begin();h.ns.Perf.set('weather',false);h.core.perfEvent();const unknown=h.handle('Stop');
 A.equal(unknown.review,true);A.equal(unknown.done,false);A.equal(h.values.atk,false);
 const before=JSON.stringify(h.values);h.handle('Recover',{record:{token:'unknown-review-1',scope:'1:42|all',created:10000,before:h.before,review:true}});A.equal(JSON.stringify(h.values),before);
});
test('跨标签记录锁：两个请求竞争时第二个不得覆盖正在学习的持久原偏好',async()=>{
 const before=Object.fromEntries(all.map(k=>[k,true])),store={},calls=[[],[]];let chain=Promise.resolve();const exclusive=fn=>{const p=chain.then(fn);chain=p.catch(()=>{});return p;};
 const storage={get:async k=>store[k]?{[k]:structuredClone(store[k])}:{},set:async obj=>{await new Promise(r=>setImmediate(r));Object.assign(store,obj);},remove:async k=>delete store[k]};
 const c=[0,1].map(i=>Learning.create({storage,exclusive,origin:'same-origin',clock:()=>10000,enabled:()=>true,token:()=> 'shared-record-'+i,
  bridge:{paddingSpeed(command,fields){calls[i].push(command);if(command==='paddingSpeedPrepare')return {prepared:true,token:fields.token,before};if(command==='paddingSpeedBegin')return {active:true,token:fields.token};return {done:false};}}}));
 await Promise.all(c.map(x=>x.ready));const w={scope:'1:42|all',K:500,allow:true};c.forEach(x=>x.pulse(w));
 await new Promise(r=>setTimeout(r,30));
 const persisted=Object.values(store);A.equal(persisted.length,1);A.equal(persisted[0].token,'shared-record-0');A.equal(calls.flat().filter(x=>x==='paddingSpeedBegin').length,1);A.equal(calls[1].includes('paddingSpeedBegin'),false);
 c.forEach(x=>x.stop());
});

test('巨人首草变体不参与学习，普通单草短战在确认开战后即回战斗页',t=>{
 const f=fixture(),a=f.s.adv;t.after(()=>f.handle('Stop'));a.chapter=83;a.nodes=[{type:'heal'},{type:'wild'},{type:'trainer'}];
 f.begin();f.handle('Pulse');A.equal(f.page,'map');a.node=1;f.foe();a.nodes[1].phenom='grass';
 f.tick(800);A.equal(f.page,'map');delete a.nodes[1].phenom;f.foe();const k=f.s.wildN;
 f.tick(800);A.equal(f.page,'adventure');A.equal(f.s.wildN,k);
 f.tick(700);A.equal(f.tick(700).samples,1);f.handle('Stop');A.deepEqual(f.values,f.before);
});
