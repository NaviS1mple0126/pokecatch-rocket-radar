'use strict';
const test=require('node:test'),A=require('node:assert/strict'),Native=require('../padding-speed-native.js'),Learning=require('../padding-speed-learning.js');
const all=['atk','capture','evo','intro','reward','weather','glint','alive','banner','bg'];
function fixture(){
 let now=10000,enabled=true,verified=true,ready=true,modal=false,lost=false,focused=true,activeElement=null,page='adventure';
 const before=Object.fromEntries(all.map(k=>[k,k!=='capture'&&k!=='bg'])),values={...before},writes=[],pages=[];
 const s={trainer:{id:42,since:1},wildN:100,lastTick:10000,adv:{chapter:3,node:0,runs:1,speed:4,paused:false,nodes:[{type:'wild'}],battle:null}};
 const perf={ANIM:[...all],get:k=>values[k],set(k,v){writes.push([k,v]);values[k]=v;},on:k=>values[k]};
 const ns={Perf:perf,App:{get current(){return page;},show(target){pages.push(target);page=target;}},Game:{S:s,saveFailed:false,inSandbox:()=>false,DEX:{10:{id:10}}},
  CONFIG:{SPEEDS:[1,4]},TabLock:{get lost(){return lost;},mine:()=>!lost}};
 const core=Native.create({getNamespace:()=>ns,context:()=>({save:s,adv:s.adv}),scopeOf:()=> '1:42|all',verify:()=>verified,
  authorized:()=>enabled,manualVerified:()=>true,canShow:()=>true,sourceReady:()=>ready,hasModal:()=>modal,clock:()=>now,mono:()=>now,document:{hidden:false,hasFocus:()=>focused,get activeElement(){return activeElement;}},listen:false});
 const fields=()=>({scope:'1:42|all',K:500,base:s.wildN,chapter:s.adv.chapter,runs:s.adv.runs,margin:60,allow:true,token:'fixture-token-001'});
 const handle=(command,extra={})=>core.handle({command:'paddingSpeed'+command,...fields(),...extra},{save:s,adv:s.adv});
 const advance=ms=>{now+=ms;};
 const begin=()=>{advance(5001);const p=handle('Prepare');A.equal(p.prepared,true);const g=handle('Begin',{before:p.before});A.equal(g.active,true);return g;};
 const tick=(ms,active=true)=>{advance(ms);s.lastTick+=ms;if(!active)s.adv.battle=null;return handle('Pulse');};
 const foe=(shiny=false)=>{s.wildN++;s.adv.battle={kind:'wild',wk:s.wildN-1,enemies:[{uid:'enemyA',id:10,hp:20,shiny}]};};
 return {core,s,ns,before,values,writes,pages,handle,advance,begin,tick,foe,get page(){return page;},setPage:v=>{page=v;},enabled:v=>{enabled=v;},verified:v=>{verified=v;},ready:v=>{ready=v;},modal:v=>{modal=v;},lost:v=>{lost=v;},focused:v=>{focused=v;},focusField:v=>{activeElement=v;}};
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
 f.tick(800);A.equal(f.page,'adventure');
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
 const other={...w,scope:'1:77|all'};override=false;c.pulse(other);await new Promise(r=>setImmediate(r));
 A.equal(c.active,true,'A账号的明确手动接管不应阻止B的已开启设置');c.stop();await new Promise(r=>setImmediate(r));
 c.settingChanged(other.scope);now+=6000;c.pulse(w);await new Promise(r=>setImmediate(r));
 A.equal(c.active,false,'B的设置变化不能解除A的手动接管');
 c.settingChanged(w.scope);c.pulse(w);await new Promise(r=>setImmediate(r));A.equal(calls.filter(x=>x==='paddingSpeedBegin').length,3);c.stop();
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

test('停在已开启状态：释放事件在页面外丢失，回到前台松开指针并停手后可直接学习，不需重拨开关',()=>{
 const f=fixture();
 f.core.activityEvent({isTrusted:true,type:'pointerdown',pointerType:'mouse',pointerId:1,buttons:1});
 f.advance(6000);
 f.core.activityEvent({isTrusted:true,type:'pointermove',pointerType:'mouse',pointerId:1,buttons:1,clientX:4,clientY:9});
 f.advance(6000);A.notEqual(f.handle('Prepare').prepared,true,'按住不恢复');
 f.core.activityEvent({isTrusted:false,type:'pointermove',pointerType:'mouse',pointerId:1,buttons:0,clientX:4,clientY:9});
 f.advance(6000);A.notEqual(f.handle('Prepare').prepared,true,'不信合成松手');
 f.core.activityEvent({isTrusted:true,type:'pointermove',pointerType:'mouse',pointerId:1,buttons:0,clientX:4,clientY:9});
 A.notEqual(f.handle('Prepare').prepared,true);f.advance(4999);A.notEqual(f.handle('Prepare').prepared,true);
 f.advance(1);A.equal(f.handle('Prepare').prepared,true);
 A.deepEqual(f.writes,[]);A.deepEqual(f.pages,[]);
});
test('打开前已保存速度偏好：启动读取暂时失败，后续实时时窗重读成功才学习，不必手动开关',async()=>{
 let now=10000,gets=0;const calls=[],store={},before=Object.fromEntries(all.map(k=>[k,true]));
 const storage={get:async k=>{if(++gets===1)throw Error('冷启动读取暂时失败');return store[k]?{[k]:store[k]}:{};},
  set:async o=>Object.assign(store,o),remove:async k=>delete store[k]};
 const bridge={paddingSpeed(command,fields){calls.push(command);return command==='paddingSpeedPrepare'?{prepared:true,token:fields.token,before}:command==='paddingSpeedBegin'?{active:true,token:fields.token}:{done:true,token:fields.token};}};
 const c=Learning.create({bridge,storage,exclusive:fn=>fn(),origin:'https://example.test',enabled:()=>true,clock:()=>now,token:()=> 'restored-speed-token'}),w={scope:'1:42|all',K:500,allow:true};
 await c.ready;for(let i=0;i<10;i++)c.pulse(w);await new Promise(r=>setImmediate(r));A.equal(gets,1,'冷启动失败必须退避');A.deepEqual(calls,[]);
 now+=6000;c.pulse(w);await new Promise(r=>setImmediate(r));c.pulse(w);await new Promise(r=>setImmediate(r));
 A.equal(c.active,true);A.ok(Object.keys(store).length===1);A.equal(calls.filter(x=>x==='paddingSpeedBegin').length,1);c.stop();
});
test('开关勾选时显示确切等待条件，只读提示不消耗或借页',()=>{
 const f=fixture();f.advance(6000);
 f.focused(false);A.equal(f.handle('Prepare').prepared,true,'可见但窗口失焦不拦截');f.focused(true);
 f.modal(true);A.match(f.handle('Prepare').reason,/弹窗/);f.modal(false);
 f.s.adv.speed=2;A.match(f.handle('Prepare').reason,/速度档尚未就绪/);f.s.adv.speed=4;
 f.setPage('team');A.match(f.handle('Prepare').reason,/保留当前页面/);f.setPage('map');
 f.foe(true);A.match(f.handle('Prepare').reason,/特殊战斗/);A.deepEqual(f.writes,[]);A.deepEqual(f.pages,[]);
});

test('巨人含道具的后段短草，确认普通野战存活首帧即可学习，现象草/道具/训练家不借页',t=>{
 const f=fixture(),a=f.s.adv;t.after(()=>f.handle('Stop'));a.chapter=83;
 a.nodes=[{type:'heal'},{type:'wild'},{type:'trainer'},{type:'item',phenom:true},{type:'wild'},{type:'item'}];
 f.begin();f.handle('Pulse');A.equal(f.page,'map');
 a.node=2;a.battle={kind:'trainer'};f.tick(800);A.deepEqual(f.pages,['map']);
 a.node=3;a.battle=null;f.tick(800);A.deepEqual(f.pages,['map']);
 a.node=4;f.foe(true);f.tick(800);A.equal(f.page,'map');
 f.foe();const k=f.s.wildN;f.tick(800);
 A.equal(f.page,'adventure','后段已确认存活的普通短战不应等待第二个步骤');
 A.equal(f.s.wildN,k);f.tick(800,false);A.equal(f.page,'map');A.equal(f.s.wildN,k);
});

test('暖机时全道具和中段训练家使有效样本为零，原步骤仍正常推进，休息后仅在普通野战准许一次重学',t=>{
 const f=fixture(),a=f.s.adv;t.after(()=>f.handle('Stop'));a.chapter=83;
 a.nodes=[{type:'heal'},{type:'wild'},{type:'trainer'},{type:'item'},{type:'wild'}];
 f.begin();f.handle('Pulse');a.node=2;a.battle={kind:'trainer'};
 // 保持真实控制心跳，不用长时间无心跳模拟自然推进。
 for(let i=0;i<151;i++)f.tick(1000);
 a.node=3;a.battle=null;A.equal(f.tick(800).phase,'parked');A.equal(f.page,'map');
 for(let i=0;i<610;i++)f.tick(1000);
 A.equal(f.tick(800).phase,'parked');A.equal(f.pages.length,1);
 a.node=4;f.foe();const k=f.s.wildN;A.equal(f.tick(800).phase,'warming');
 A.equal(f.page,'map');f.tick(800);A.equal(f.page,'adventure');A.equal(f.s.wildN,k);
});

test('可见窗口失焦后保持或恢复学习；不伪造隐藏状态，原生活动权仍是必要条件',t=>{
 const f=fixture();t.after(()=>f.handle('Stop'));f.focused(false);f.begin();
 A.equal(f.handle('Pulse').active,true);f.foe();f.tick(800);
 A.equal(f.page,'adventure');f.lost(true);A.notEqual(f.handle('Pulse').active,true);
});
test('原生无动画值变化的 perf 广播不触发永久人工暂停',t=>{
 const f=fixture();t.after(()=>f.handle('Stop'));f.begin();const snapshot=JSON.stringify(f.values);
 f.core.perfEvent();A.equal(f.handle('Pulse').active,true);A.equal(JSON.stringify(f.values),snapshot);
});

test('沿用原生非最高速度：准备与提交间换档不执行，运行中换档恢复，下一轮自动采用新档',t=>{
 const f=fixture();t.after(()=>f.handle('Stop'));f.s.adv.speed=1;f.advance(6000);
 const p=f.handle('Prepare');A.equal(p.prepared,true);f.s.adv.speed=4;
 A.equal(f.handle('Begin',{before:p.before}).done,true);A.deepEqual(f.writes,[]);
 f.s.adv.speed=1;A.match(f.begin().reason,/沿用当前速度档/);
 A.equal(f.s.adv.speed,1);f.s.adv.speed=4;A.equal(f.handle('Pulse').done,true);
 A.deepEqual(f.values,f.before);A.equal(f.s.adv.speed,4);
 A.equal(f.begin().active,true);A.equal(f.s.adv.speed,4);
});

test('速度学习：久置的输入框仍在编辑时不得切页或改偏好；退出编辑后自动恢复原授权',()=>{
 const f=fixture(),field={tagName:'INPUT',type:'text',value:'皮卡丘',selectionStart:2,selectionEnd:2};
 f.focusField(field);f.advance(10000);A.equal(f.handle('Prepare').prepared,undefined);A.deepEqual(f.writes,[]);
 f.focusField(null);f.begin();f.focusField(field);f.advance(10000);f.handle('Pulse');
 A.deepEqual(f.pages,[]);A.equal(field.value,'皮卡丘');A.equal(field.selectionStart,2);
 f.focusField(null);f.handle('Pulse');A.deepEqual(f.pages,['map']);f.handle('Stop');A.deepEqual(f.values,f.before);
});
