'use strict';
const test=require('node:test'), assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const K=require('../keep-alive.js');
test('保活高副作用默认关闭，原先刷新接续保持，限额全原因共享并持久至同标签刷新',()=>{
 assert.deepEqual(K.normalize({}),{resume:true,reconnect:false,reload:false,update:false,results:false,retry:false,visible:false,audio:false,active:false});
 const s=new Map(),store={getItem:k=>s.get(k),setItem:(k,v)=>s.set(k,v)};
 assert.equal(K.reloadTicket(store,100000,'net'),true);
 assert.equal(K.reloadTicket(store,100001,'boot'),false);
 assert.equal(K.reloadTicket(store,160000,'boot'),true);
 assert.equal(K.reloadTicket(store,220000,'update'),true);
 assert.equal(K.reloadAvailable(store,280000),false);
 assert.equal(K.reloadTicket(store,280000,'net'),false);
 assert.equal(K.reloadAvailable(store,99000),false);
 assert.equal(K.reloadTicket(store,2000000,'net'),true);
 assert.equal(K.reloadTicket({...store,setItem(){throw Error('blocked');}},2050000,'net'),false);
});
function native(){
 let saveCount=0,retryCount=0,scope='A',lock=true,sleep=120000,cloud='error',ready=true,busy=false,active=true,build='a'.repeat(64);
 const s={trainer:{id:1,since:2},adv:{chapter:0,node:1},lastTick:10,wildN:1,bossN:2,stats:{throws:5},mons:[],items:{}};
 const ns={Game:{S:s,time:()=>20,save(){saveCount++;}},TabLock:{mine:()=>lock,lost:false},Cloud:{get saveState(){return cloud;},pushNow(){retryCount++;return Promise.resolve(true);}},App:{current:'adventure',show(x){this.current=x;}},Perf:{SLEEPS:[120000,300000,0],get:()=>sleep,set:(_,value)=>sleep=value}};
 const root={document:{hidden:false,getElementById:id=>({checked:id==='pc-keep-active'?active:true})},navigator:{onLine:true},PCG_NATIVE_EXECUTION_COMPAT:{localReceipt:()=>true}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../keep-alive-native.js'),'utf8'),{window:root});
 const a=root.PCG_KEEP_NATIVE.create({namespace:()=>ns,context:()=>({save:s}),scope:()=>scope,ready:()=>ready,busy:()=>busy,build:()=>build});
 const call=(command,fields={})=>a.action({command,scope:'A',...fields});
 return {ns,s,root,call,saveCount:()=>saveCount,retryCount:()=>retryCount,setScope:v=>scope=v,setLock:v=>lock=v,setReady:v=>ready=v,setBusy:v=>busy=v,setActive:v=>active=v,setBuild:v=>build=v};
}
test('原生存档只允许已核实安全边界，工厂塔联盟和战斗均不刷新',()=>{
 const f=native();for(const field of ['league','tower','event','zone','pending','reward','battle']){f.s.adv[field]=true;assert.equal(f.call('keepSave',{kind:'reload'}).ok,false);delete f.s.adv[field];}
 f.s.candy={run:true};assert.equal(f.call('keepSave',{kind:'reload'}).ok,false);delete f.s.candy;
 f.setBusy(true);assert.equal(f.call('keepSave',{kind:'reload'}).ok,false);f.setBusy(false);
 f.setLock(false);assert.equal(f.call('keepSave',{kind:'reload'}).ok,false);f.setLock(true);
 assert.equal(f.call('keepSave',{kind:'reload'}).ok,true);assert.equal(f.saveCount(),1);
 f.setScope('B');assert.equal(f.call('keepSave',{kind:'reload'}).ok,false);assert.equal(f.saveCount(),1);
});
test('断线原生重连单飞，非 owner 或繁忙不执行',async()=>{
 const f=native();assert.equal(f.call('keepRetry').ok,true);assert.equal(f.call('keepRetry').ok,false);
 await new Promise(r=>setImmediate(r));assert.equal(f.retryCount(),1);
 f.setLock(false);assert.equal(f.call('keepRetry').ok,false);assert.equal(f.retryCount(),1);
});
test('真实隐藏才进入原生进度页，恢复时保留手动页面；原生休眠设置可撤销',()=>{
 const f=native();assert.equal(f.call('keepVisible',{on:true}).ok,false);f.root.document.hidden=true;
 assert.equal(f.call('keepVisible',{on:true}).ok,true);assert.equal(f.ns.App.current,'map');assert.equal(f.root.document.hidden,true);
 f.root.document.hidden=false;f.ns.App.current='team';f.call('keepVisible',{on:false});assert.equal(f.ns.App.current,'team');
 const proof={v:1,scope:'A',build:'a'.repeat(64),before:120000,applied:0,phase:'prepared'};
 assert.equal(f.call('keepSleep',{on:true,record:proof}).ok,true);assert.equal(f.ns.Perf.get(),0);
 f.setActive(false);f.setBuild('b'.repeat(64));assert.equal(f.call('keepSleep',{on:false,record:{...proof,phase:'applied'}}).ok,false);assert.equal(f.ns.Perf.get(),0);
 f.setBuild('a'.repeat(64));assert.equal(f.call('keepSleep',{on:false,record:{...proof,phase:'applied'}}).ok,true);assert.equal(f.ns.Perf.get(),120000);
});

test('原生已获得提示独立复核，普通消费与多个按钮不能自动确认',()=>{
 const f=native(),button={disabled:false,matches:s=>s==='.gold'},modal={querySelectorAll:()=>[button],querySelector:()=>null,matches:s=>s.includes('.gf-modal')};
 f.root.document.querySelector=()=>modal;
 assert.equal(f.call('keepResultCheck').ok,true);
 modal.querySelector=()=>({});assert.equal(f.call('keepResultCheck').ok,false);
 modal.querySelector=()=>null;modal.querySelectorAll=()=>[button,button];assert.equal(f.call('keepResultCheck').ok,false);
 modal.querySelectorAll=()=>[button];modal.matches=()=>false;assert.equal(f.call('keepResultCheck').ok,false);
});

function clientFixture(initial={}){
 const data={'pcg.keepAlive.v1':K.normalize(initial)},elements=new Map(),timers=new Map(),events=new Map(),commands=[],session=new Map();
 let clock=100000,serial=0,heads=0,reloads=0;
 const root={document:{hidden:false,readyState:'complete',getElementById:id=>id==='app'?{}:null,querySelector:()=>null},
  navigator:{onLine:true},location:{origin:'https://example.invalid',reload(){reloads++;}},fetch:async()=>{heads++;return {ok:true};},
  sessionStorage:{getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)},
  chrome:{storage:{onChanged:{addListener:fn=>events.set('storageChanged',fn)}}},addEventListener:(name,fn)=>events.set(name,fn),setInterval:fn=>{timers.set(++serial,fn);return serial;},clearInterval:id=>timers.delete(id),setTimeout,
  PCG_NATIVE_NAVIGATION:{keep:(command)=>{if(command==='keepStatus')return {ready:true,scope:'A',owner:true,cloud:'error',page:'adventure',risky:false,battle:false,paused:false};commands.push(command);return {ok:true};}}};
 const storage={get:async k=>k===null?structuredClone(data):{[k]:structuredClone(data[k])},set:async o=>Object.assign(data,structuredClone(o))};
 vm.runInNewContext(fs.readFileSync(require.resolve('../keep-alive.js'),'utf8'),{window:root,Date:class extends Date{static now(){return clock;}}});
 const ctrl=root.PCG_KEEP_ALIVE.bind({get:id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id);},guard:()=>true,scope:()=> 'A',storage});
 return {root,data,elements,timers,events,commands,heads:()=>heads,reloads:()=>reloads,tick:async(ms=0)=>{clock+=ms;await ctrl.tick();},flush:()=>new Promise(r=>setImmediate(r))};
}
test('持久神兽目标提交/授权待核对时，即使当前页面无执行者也不能重连、刷新；清除回执后恢复',async()=>{
 for(const phase of ['target-pending','target-armed']){
  const h=clientFixture({reconnect:true,reload:true});await h.flush();
  h.data['pcg.bossPadCheckpoint.v1:A']={phase};
  await h.tick();await h.tick(181000);
  assert.deepEqual(h.commands,[]);assert.equal(h.heads(),0);assert.equal(h.reloads(),0);
  delete h.data['pcg.bossPadCheckpoint.v1:A'];
  await h.tick(1000);assert.deepEqual(h.commands,['keepRetry','keepSave']);assert.equal(h.heads(),1);assert.equal(h.reloads(),1);
 }
});
test('往返缓存清理唯一保活计时器，恢复真实持久配置且不自动打开已手动暂停任务',async()=>{
 const h=clientFixture({resume:false,reconnect:true});await h.flush();
 assert.equal(h.root.PCG_KEEP_ALIVE.taskAllowed(),false);assert.equal(h.timers.size,1);
 await h.tick();
 h.events.get('pagehide')({persisted:true});assert.equal(h.timers.size,0);assert.equal(h.elements.get('pc-keep-reconnect').disabled,true);h.elements.get('pc-keep-resume-now').onclick();assert.equal(h.root.PCG_KEEP_ALIVE.taskAllowed(),false);
 await h.tick(20000);assert.deepEqual(h.commands,[]);
 h.data['pcg.keepAlive.v1']=K.normalize({resume:false,reconnect:false});
 h.events.get('pageshow')({persisted:true});h.events.get('pageshow')({persisted:true});await h.flush();
 assert.equal(h.timers.size,1);assert.equal(h.elements.get('pc-keep-reconnect').checked,false);assert.equal(h.root.PCG_KEEP_ALIVE.taskAllowed(),false);
 await h.tick();assert.deepEqual(h.commands,[]);
 h.events.get('pagehide')({persisted:true});
 h.data['pcg.keepAlive.v1']=K.normalize({resume:false,reconnect:true});
 h.events.get('pageshow')({persisted:true});await h.flush();assert.equal(h.timers.size,1);
 assert.equal(h.elements.get('pc-keep-reconnect').checked,true);assert.equal(h.root.PCG_KEEP_ALIVE.taskAllowed(),false);
 await h.tick();assert.deepEqual(h.commands,['keepRetry']);
 h.elements.get('pc-keep-resume-now').onclick();assert.equal(h.root.PCG_KEEP_ALIVE.taskAllowed(),true);
 h.events.get('pagehide')({persisted:true});assert.equal(h.root.PCG_KEEP_ALIVE.taskAllowed(),false);h.events.get('pageshow')({persisted:true});assert.equal(h.root.PCG_KEEP_ALIVE.taskAllowed(),false,'尚未读取当前持久配置，不能提前提交任务');await h.flush();
 assert.equal(h.timers.size,1);assert.equal(h.root.PCG_KEEP_ALIVE.taskAllowed(),true,'同一缓存页保留明确点击的恢复，不重读成新页面');
});

test('历史返回旧表单值不覆盖持久授权，缓存加载期间旧跨标签事件重新读取而不打开任务',async()=>{
 const h=clientFixture({resume:false,reconnect:false});await h.flush();
 h.events.get('pageshow')({persisted:false});
 // 浏览器可能在 pageshow 后恢复历史表单状态，这不是用户 onchange。
 h.elements.get('pc-keep-reconnect').checked=true;
 await new Promise(r=>setTimeout(r,10));
 assert.equal(h.elements.get('pc-keep-reconnect').checked,false);
 assert.equal(h.root.PCG_KEEP_ALIVE.taskAllowed(),false);
 h.events.get('pagehide')({persisted:true});h.events.get('pageshow')({persisted:true});
 // 旧页面冻结期间排队的 storage 事件不得覆盖本轮权威读取。
 h.events.get('storageChanged')({'pcg.keepAlive.v1':{newValue:K.normalize({resume:true,reconnect:true})}},'local');
 assert.equal(h.root.PCG_KEEP_ALIVE.taskAllowed(),false);
 await h.flush();
 assert.equal(h.elements.get('pc-keep-reconnect').checked,false);
 assert.equal(h.elements.get('pc-keep-resume').checked,false);
 assert.equal(h.root.PCG_KEEP_ALIVE.taskAllowed(),false);
 assert.equal(h.timers.size,1);
});
