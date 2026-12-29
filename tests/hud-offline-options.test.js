// 真实 HUD 输入提交、扩展配置持久化及刷新恢复入口；自动抓取引擎仅用记录器，不触发游戏动作。
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./hud-selection-fixture.cjs');
const CFG = 'pcg.offlineAutoCfg.v1';
const flush = () => new Promise(resolve => setImmediate(resolve));
function scopedMock(ctx,data,changes,reads=async()=>{}){
  const scope=()=>ctx.PCG_TODAY_OVERVIEW.account(ctx.PCG_SAVE.read(true));
  const current=expected=>{assert.equal(expected,scope());return {scope:expected,on:false,cutMs:480000,limit:100,winRate:75,borrow:true,autoBan:true,...data[expected]};};
  return {async readPreferences(expected){await reads(expected);return current(expected);},async configure(prefs,expected){const before=current(expected);data[expected]={...prefs,on:before.on,scope:expected};changes.push({intent:'prefs',limit:prefs.limit,scope:expected});return current(expected);},
    async setOn(on,prefs,expected){current(expected);data[expected]={...prefs,on,scope:expected};changes.push({intent:on,limit:prefs.limit,scope:expected});return current(expected);}};
}
async function fixture(data = {}) {
  const changes = [];
  const storage = { async get(key) { return { [key]: structuredClone(data[key]) }; },async set(value) { Object.assign(data, structuredClone(value)); } };
  const h = boot({ storage,setup(ctx){ctx.PCG_OFFLINE_AUTO_V2_API=scopedMock(ctx,data,changes);} });
  const get = id => h.elements.get(id),scope=h.ctx.PCG_TODAY_OVERVIEW.account(h.snapshot());
  get('pc-offline-auto-v2').nextElementSibling = {};
  await flush();
  const field = get('pc-offline-auto-limit');
  async function edit(value) { field.value = value; field.onchange(); await flush(); }
  return { field, edit, data, changes, h, scope, get };
}

test('重抽上限合法0从输入提交到扩展配置、实际调用参数和同配置刷新均保持0', async () => {
  const h = await fixture();
  await h.edit('0');
  assert.equal(h.data[h.scope].limit, 0);
  assert.deepEqual(h.changes.at(-1), { intent:'prefs', limit:0, scope:h.scope });
  assert.equal(String(h.field.value), '0');
  const next = await fixture(h.data);
  assert.equal(String(next.field.value), '0');
  await next.edit(String(next.field.value));
  assert.equal(next.data[next.scope].limit, 0);
});

test('合法正数、边界、整数收敛及空或无效恢复原默认；未提交编辑不会重写配置', async () => {
  const h = await fixture();
  for (const [value, expected] of [['12', 12], ['500', 500], ['900', 500], ['-1', 0], ['3.9', 3], ['', 100], ['   ', 100], ['NaN', 100], ['Infinity', 100]]) {
    await h.edit(value);
    assert.equal(h.data[h.scope].limit, expected, value);
    assert.equal(String(h.field.value), String(expected), value);
  }
  h.field.value = '0'; // 尚未触发 change，用户正在输入。
  assert.equal(h.data[h.scope].limit, 100);
  assert.equal(h.field.value, '0');
});

test('手动预测窗关闭不能解除独立的离线自动结算保护', async () => {
  const events = new Map();
  let held, opened = false, closed = false;
  const h = boot({ setup(ctx) {
    ctx.addEventListener = (name, fn) => events.set(name, fn);
    ctx.PCG_TITLE_CONTINUE = { bind: (_$, guard) => { held = guard; } };
    ctx.PCG_OFFLINE_LAUNCHER = { open: () => { opened = true; closed = false; return true; }, get closed() { return closed; } };
  } });
  await flush();
  const auto = value => events.get('pcg-offline-auto-hold')({ detail: value });
  assert.equal(held(), false);
  h.elements.get('pc-offline-open').onclick();
  assert.equal(opened, true);
  assert.equal(held(), true);
  assert.equal(h.ctx.PCG_OFFLINE_TRANSITION_ALLOWED(), false);
  closed = true; events.get('focus')();
  assert.equal(held(), false);
  assert.equal(h.ctx.PCG_OFFLINE_TRANSITION_ALLOWED(), true);
  auto(true);
  assert.equal(held(), true, '已关闭的旧手动预测窗不能释放自动版保护');
  h.elements.get('pc-offline-resume').onclick(); h.pulse();
  assert.equal(held(), true, '手动恢复在线按钮不能释放自动版保护');
  auto(false);
  assert.equal(held(), false);
  h.elements.get('pc-offline-open').onclick(); auto(true); auto(false);
  assert.equal(held(), true, '自动版结束不能释放尚打开的手动预测窗保护');
  closed = true; events.get('focus')();
  assert.equal(held(), false);
});

test('离线自动开关读取临时失败不落盘默认关闭，后续心跳恢复原账号开关',async()=>{
  let reads=0,writes=0;const changes=[],data={'1700000000:42|all':{on:true,limit:25,cutMs:480000}};
  const h=boot({clock:true,storage:{async get(key){return {[key]:structuredClone(data[key])};},async set(row){if(Object.hasOwn(row,CFG))writes++;}},setup(ctx){ctx.PCG_OFFLINE_AUTO_V2_API=scopedMock(ctx,data,changes,async()=>{if(++reads===1)throw Error('暂时不可用');});}});
  const box=h.elements.get('pc-offline-auto-v2');box.nextElementSibling={};
  await flush();assert.equal(box.disabled,true);assert.match(h.elements.get('pc-auto-state').textContent,/待重试/);
  h.advance(2000);h.periodic();await flush();assert.equal(box.checked,true);assert.equal(box.disabled,false);assert.equal(writes,0);assert.equal(changes.length,0);
});
test('配置偏好与显式启停分开；账号切换不继承开关，旧页面不能给新账号授权',async()=>{
  const f=await fixture(),box=f.get('pc-offline-auto-v2');box.checked=true;box.onchange();await flush();assert.equal(f.changes.at(-1).intent,true);
  await f.edit('12');assert.equal(f.changes.at(-1).intent,'prefs');assert.equal(box.checked,true);
  const other={...f.h.snapshot(),trainer:{...f.h.snapshot().trainer,id:77}};f.h.setSave(other);
  box.checked=true;box.onchange();await flush();assert.equal(f.changes.length,2,'旧账号界面不能给新账号授权');
  f.h.elements.get('pc-tab-offline').onclick();await flush();assert.equal(box.checked,false);assert.equal(f.field.value,100);
  box.checked=true;box.onchange();await flush();assert.equal(f.changes.at(-1).scope,'1700000000:77|all');
  f.h.setSave({...other,trainer:{...other.trainer,id:42}});f.h.elements.get('pc-tab-offline').onclick();await flush();assert.equal(f.field.value,12);
});

test('原账号配置读取迟到，切号后不显示或开启旧授权',async()=>{
  let resolve;const data={'1700000000:42|all':{on:true,limit:27,cutMs:600000}},changes=[];
  const h=boot({setup(ctx){const api=scopedMock(ctx,data,changes);const original=api.readPreferences;
    api.readPreferences=scope=>scope.endsWith(':42|all')?new Promise(r=>{resolve=()=>r({scope,on:true,limit:27,cutMs:600000,winRate:75});}):original(scope);
    ctx.PCG_OFFLINE_AUTO_V2_API=api;
  }});
  const box=h.elements.get('pc-offline-auto-v2');assert.equal(box.disabled,true);
  h.setSave({...h.snapshot(),trainer:{...h.snapshot().trainer,id:77}});h.elements.get('pc-tab-offline').onclick();
  resolve();await flush();assert.equal(box.checked,false);assert.equal(box.disabled,true);
  h.elements.get('pc-tab-offline').onclick();await flush();assert.equal(box.checked,false);assert.equal(box.disabled,false);assert.deepEqual(changes,[]);
});

test('固定路闪授权在手动预测与自动离线互斥期间保留，手停后解除互斥不重新开启',async()=>{
  const data={},events=new Map();let scope,closed=false,reservation;
  const h=boot({storage:{async get(key){if(typeof key==='string'&&key.startsWith('pcg.roadPreferences.v1.')){
    const record={id:1,K:200,base:100,lastBase:100,tier:0,keys:[],scope,fixedTarget:true,before:[]};
    return {[key]:data[key]||{autoTrack:true,roadMode:'fixed',reservation:record}};}
    return {[key]:data[key]};},async set(row){Object.assign(data,structuredClone(row));}},setup(ctx){
    scope=ctx.PCG_BERRIES.scope(ctx.PCG_SAVE.read(true));
    ctx.addEventListener=(name,fn)=>events.set(name,fn);
    const create=ctx.PCG_ROAD_RESERVATION.create;
    ctx.PCG_ROAD_RESERVATION.create=opts=>reservation=create(opts);
    ctx.PCG_OFFLINE_LAUNCHER={open:()=>{closed=false;return true;},get closed(){return closed;}};
  }});
  h.elements.get('pc-offline-auto-v2').nextElementSibling={};
  await flush();h.tick();const box=h.elements.get('pc-auto-track');
  assert.equal(reservation.record?.fixedTarget,true);assert.equal(box.checked,true);
  h.elements.get('pc-offline-open').onclick();assert.equal(box.checked,true);assert.deepEqual(h.actions,[]);
  closed=true;events.get('focus')();assert.equal(box.checked,true);
  const auto=detail=>events.get('pcg-offline-auto-hold')({detail});
  auto(true);assert.equal(box.checked,true);
  box.checked=false;box.onchange({target:box});auto(false);
  assert.equal(box.checked,false);assert.equal(reservation.record?.id,1);assert.deepEqual(h.actions,[]);
});

test('离线入口：有无任务均默认自动页，切页不会授权、启动、保存或恢复任务',async()=>{
  const writes=[],calls=[];let task={active:true,name:'原始固拉多',phase:'settle',attempt:2,limit:100,cutMs:600000};
  const h=boot({storage:{get:async()=>({}),set:async value=>writes.push(value)},setup(ctx){
    ctx.PCG_OFFLINE_AUTO_V2_API={...scopedMock(ctx,{},calls),todaySummary:()=>task,setOn:()=>calls.push('setOn')};
  }});
  await flush();const get=id=>h.elements.get(id);writes.length=0;
  get('pc-tab-offline').onclick();
  assert.equal(get('pc-offline-auto-view').hidden,false);assert.equal(get('pc-offline-focus-name').textContent,'原始固拉多');
  assert.equal(get('pc-offline-focus-phase').textContent,'等待原生结算');assert.match(get('pc-offline-focus-detail').textContent,/重抽 2\/100 次 · 阈值 10 分钟/);
  get('pc-offline-tab-manual').onclick();assert.equal(get('pc-offline-manual-view').hidden,false);
  task=null;get('pc-tab-today').onclick();get('pc-tab-offline').onclick();
  assert.equal(get('pc-offline-auto-view').hidden,false);assert.equal(get('pc-offline-manual-view').hidden,true);assert.doesNotMatch(get('pc-offline-focus-name').textContent,/固拉多/);
  assert.deepEqual(calls,[]);assert.deepEqual(writes,[]);assert.deepEqual(h.actions,[]);
});
test('挑战与捕获阶段分开；未获核实的次数、返回时间不填默认数或预测成功',async()=>{
  const h=boot(),$=id=>h.elements.get(id);const paint=state=>h.ctx.PCG_HUD_UI.renderOfflineFocus($,state);
  paint({target:{id:383},name:'固拉多',stage:'Mega 团战',challenge:true,ready:false});
  assert.equal($('pc-offline-focus-phase').textContent,'Mega 团战');assert.match($('pc-offline-focus-detail').textContent,/先完成挑战/);
  paint({auto:{active:true,name:'固拉多',phase:'away',limit:null,attempt:null,returnAt:null},ready:true,cutMs:480000,limit:0});
  assert.doesNotMatch($('pc-offline-focus-detail').textContent,/重抽|预计返回|已捕获/);assert.match($('pc-offline-param-summary').textContent,/上限 0 次/);
  paint({auto:{active:true,name:'固拉多',phase:'recheck',needsReview:true,reason:'存档冲突'},ready:false});
  assert.equal($('pc-offline-focus-phase').textContent,'等待核对');assert.match($('pc-offline-focus-detail').textContent,/存档冲突/);
});

test('实际偏好模块与 HUD 接线：参数按账号回读，只有显式启停能写授权，换号不继承',async()=>{
  const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
  const data={},writes=[],storage={async get(key){return Object.fromEntries((Array.isArray(key)?key:[key]).map(k=>[k,structuredClone(data[k])]));},async set(row){writes.push(Object.keys(row));Object.assign(data,structuredClone(row));}};
  const h=boot({clock:true,storage});const box=h.elements.get('pc-offline-auto-v2'),field=h.elements.get('pc-offline-auto-limit');
  h.ctx.location={origin:'https://pokecatch-online.app',pathname:'/',href:'https://pokecatch-online.app/'};
  h.ctx.localStorage.getItem=()=>JSON.stringify(h.snapshot());h.ctx.navigator={locks:{request:async(_key,_opts,run)=>run({})}};
  for(const file of ['offline-preferences.js','offline-auto-v2.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),h.ctx,{filename:file});
  await flush();h.advance(2000);h.elements.get('pc-tab-offline').onclick();await flush();
  assert.equal(box.disabled,false);assert.equal(box.checked,false);
  field.value='12';field.onchange();await flush();assert.equal(data[CFG],undefined);assert.equal(field.value,12);
  box.checked=true;box.onchange();await flush();assert.equal(data[CFG].authScope,'1700000000:42|all');assert.equal(data[CFG].on,true);
  const before=data[CFG];h.setSave({...h.snapshot(),trainer:{...h.snapshot().trainer,id:77}});h.elements.get('pc-tab-offline').onclick();await flush();
  assert.equal(box.checked,false);assert.equal(field.value,100);field.value='27';field.onchange();await flush();assert.deepEqual(data[CFG],before,'调整新账号偏好不能改变旧授权');
  const count=writes.filter(keys=>keys.includes(CFG)).length;box.checked=true;box.onchange();await flush();assert.equal(writes.filter(keys=>keys.includes(CFG)).length,count,'不能静默接管原账号仍开启的许可');
  assert.deepEqual(h.actions,[]);assert.equal(data['pcg.offlineAutoJob.v2'],undefined);
});
