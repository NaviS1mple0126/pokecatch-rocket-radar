const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const JOB = 'pcg.offlineAutoJob.v2', CFG = 'pcg.offlineAutoCfg.v1';
const script = fs.readFileSync(path.join(__dirname, '../offline-auto-v2.js'), 'utf8');
const flush = () => new Promise(r => setImmediate(r));
function harness(options = {}) {
  let conflict=false,sync=false;
  let now = 100000, title = options.title ?? true, serial = 0, reloads = 0, replacements = 0, clicks = 0;
  const timers = new Map(), elements = new Map(), tasks = [], events = {}, emitted = [], reads = [], intervals = [];
  let save = { trainer: { id: 42, since: 17 }, lastTick: 99000, adv: {
    event: { raid: true, id: 132, reg: 'kanto', date: '2026-12-22' }, ...(options.adv || {}) } };
  const job = { id: 132, name: '异色百变怪', owner: '[42,17]', at: now, phase: 'away',
    target: { kind: 'raid', id: 132, reg: 'kanto', date: '2026-12-22' }, cutMs: 600000, limit: 4, ...options.job };
  const data = options.data || { [CFG]: { on: true,v:2,authScope:'17:42|all' }, [JOB]: options.noJob ? null : job };
  const get = id => {
    if (!elements.has(id)) elements.set(id, { textContent: '', hidden: true, innerHTML: '' });
    return elements.get(id);
  };
  function finishCapture() {
    if ((options.stage ?? 3) === 3) save.raids = { done: { 'kanto|2026-12-22': now }, doneBoss: { 'kanto|2026-12-22': 132 } };
    if (options.stage === 0) save.adv.event = null;
  }
  const button = { textContent: '继续', disabled: false, getClientRects: () => [1], click() {
    clicks++; title = false; save.lastTick = now; finishCapture();
    if (options.afterClick) save = options.afterClick(save);
  } };
  class Clock extends Date { static now() { return now; } }
  const c = { Date: Clock, setInterval(fn,ms) { intervals.push({fn,ms}); }, CustomEvent: class{constructor(type,options={}){this.type=type;this.detail=options.detail;}}, dispatchEvent:e=>{emitted.push(e);},
    setTimeout: (fn, ms) => { timers.set(++serial, { fn, due: now + ms }); return serial; }, clearTimeout: id => timers.delete(id),
    addEventListener: (name, fn) => { events[name] = fn; },
    location: { href: 'https://pokecatch-online.app/', origin:'https://pokecatch-online.app', pathname:'/', reload() { reloads++; }, replace() { replacements++; } },
    localStorage: { getItem: () => JSON.stringify(save) },
    chrome: { storage: { local: { get: async key => {reads.push(key);return Object.fromEntries((Array.isArray(key)?key:[key]).map(k=>[k,data[k]]));}, set: async values => {Object.assign(data,values);options.onWrite?.(values);} } } },
    navigator: { locks: { request: async (name, opts, run) => run(options.noLock ? null : {}) } },
    PCG_NATIVE_NAVIGATION:{captureStatus:()=>({lost:false,cloud:sync,catchup:false,simulating:false})},
    PCG_RAID_POOL: {verify:async()=> 'fixture-build',identity:()=> 'fixture-build', pool: async () => [{ task: async (name, args) => {
      tasks.push({ name, args }); if (options.error) throw Error(options.error);
      return name === 'away' ? { ms: Object.hasOwn(options,'ms') ? options.ms : 1000, checkedMs: options.checkedMs, span: options.span??3600000 } : options.stage ?? 3;
    } }], disposePool() {} },
    document: { documentElement: { appendChild() {} }, createElement: () => ({ style: {}, isConnected: true, remove() {},
      attachShadow: () => ({ innerHTML: '', querySelector: get }) }),
      querySelectorAll: selector => conflict&&selector.includes('.cl-modal')?[{getClientRects:()=>[1]}]:selector === 'button.ti-go' && title ? [button] : [],
      querySelector: selector => selector === '.title-fx,.sleep-fx' ? title ? {} : null :
        !title && selector.includes('button[data-screen]') ? {} : null }
  };
  let coordinate=null,runtime=null;
  if(options.coordinated){
    runtime=options.runtime||require('./operation-port-fixture.cjs').runtime(c.chrome.storage.local);
    c.chrome.runtime=runtime;c.URL=URL;
    if(!options.lateCoordinator)c.PCG_OPERATION_CLIENT={create:(r,o)=>(coordinate=require('../operation-client.js').create(r??runtime,o))};
    c.PCG_BERRIES={scope:s=>String(require('../road-shiny.js').hash(s.trainer.since+':'+s.trainer.id))+'|all'};
  }
  c.PCG_OFFLINE_PREFS=require('../offline-preferences.js');c.window = c; vm.createContext(c); vm.runInContext(script, c);
  async function runTick() {
    let done = false;
    const promise = c.PCG_OFFLINE_AUTO_V2_API.tick().then(() => { done = true; });
    for (let i = 0; i < (options.steps??400) && !done; i++) {
      await flush();
      const next = [...timers].sort((a, b) => a[1].due - b[1].due)[0];
      if (next) { now = next[1].due; timers.delete(next[0]); options.onTimer?.(now, c, save); next[1].fn(); }
    }
    return { done, promise };
  }
  return { c, data, tasks, elements, events, emitted, reads, intervals, coordinate,runtime,runTick, get, job,
    advance: async () => { await flush(); const next = [...timers].sort((a, b) => a[1].due - b[1].due)[0];
      if (next) { now = next[1].due; timers.delete(next[0]); next[1].fn(); } },
    setTitle: value => { title = value; },setConflict:value=>{conflict=value;},setSync:value=>{sync=value;},finishCapture, elapse: ms => { now += ms; }, setSave: value => { save = value; }, save: () => save,
    stats: () => ({ reloads, replacements, clicks }) };
}
test('每日异色团战没有zone也能预测并单次继续，结算携带raid身份而非调用zone阶段', async () => {
  const h = harness(); const run = await h.runTick(); assert.equal(run.done, true); await run.promise;
  assert.deepEqual(h.stats(), { reloads: 0, replacements: 0, clicks: 1 });
  assert.equal(h.tasks[0].name, 'away'); assert.equal(h.tasks[0].args.target.kind, 'raid');
  assert.equal(h.tasks.length, 1, '结算无需重新启动模拟器，使用原生存档证据');
  assert.equal(h.data[JOB], null);
});
test('raid身份改变或模拟失败持久化失败；锁占用只等待，不破坏其他页面任务', async () => {
  for (const mode of ['identity', 'engine', 'lock']) {
    const h = harness(mode === 'engine' ? { error: '规则缺失' } : mode === 'lock' ? { noLock: true } : {});
    if (mode === 'identity') h.setSave({ ...h.save(), adv: { event: { ...h.save().adv.event, date: '2026-12-23' } } });
    const r = await h.runTick(); assert.equal(r.done, true); await r.promise;
    assert.equal(h.data[JOB].phase, mode==='lock'?'away':'failed');
    for (let i = 0; i < 5; i++) await h.c.PCG_OFFLINE_AUTO_V2_API.tick();
    assert.deepEqual(h.stats(), { reloads: 0, replacements: 0, clicks: 0 });
    const next = harness({ data: h.data,noLock:mode==='lock' }); await next.runTick();
    assert.equal(next.data[JOB].phase, mode==='lock'?'away':'failed'); assert.equal(next.stats().reloads, 0);
  }
});
test('无任务停在继续页时即使存档仍带捕获战也不自动离开刷新', async () => {
  const h = harness({ noJob: true });
  for (let i = 0; i < 5; i++) await h.c.PCG_OFFLINE_AUTO_V2_API.tick();
  assert.equal(h.data[JOB], null); assert.equal(h.tasks.length, 0);
  assert.equal(h.stats().reloads, 0);
});
test('慢电脑扩展存储读取超时不能当成没有任务再刷新', async () => {
  for (const missing of [CFG, JOB]) {
    const h = harness({ title: false, noJob: false });
    h.c.chrome.storage.local.get = key => (Array.isArray(key)?key:[key]).includes(missing) ? new Promise(() => {}) : Promise.resolve(Object.fromEntries((Array.isArray(key)?key:[key]).map(k=>[k,h.data[k]])));
    const run = await h.runTick();
    assert.equal(run.done, true);
    assert.equal(h.stats().reloads, 0);
    assert.equal(h.stats().clicks, 0);
    assert.equal(h.data[JOB].phase, 'away');
    assert.match(h.get('#error').textContent, /读取超时/);
  }
});
test('并发tick在读取配置前即互斥，初次离开只刷新一次，保存raid自身id', async () => {
  const h = harness({ noJob: true, title: false, adv: { zone: { id: 999, chroma: 2 } } });
  h.c.PCG_OFFLINE_AUTO_V2_API.tick(); h.c.PCG_OFFLINE_AUTO_V2_API.tick();
  for (let i = 0; i < 8; i++) await flush();
  assert.equal(h.stats().reloads, 1); assert.equal(h.data[JOB].id, 132);
  assert.equal(h.data[JOB].target.kind, 'raid'); h.events.pagehide();
});
test('旧每日团战任务id错误时用原事件目标迁移，不依赖残留zone', async () => {
  const h = harness({ job: { id: 999 }, adv: { zone: { id: 999, chroma: 2 } } });
  await h.runTick(); assert.equal(h.stats().clicks, 1);
  assert.equal(h.tasks[0].args.id, 132);
});

test('任务存储写入失败不刷新、不点击继续，保持错误提示', async () => {
  const h = harness({ noJob: true, title: false });
  h.c.chrome.storage.local.set = async () => { throw Error('存储写入失败'); };
  const r = await h.runTick(); assert.equal(r.done, true);
  assert.equal(h.stats().reloads, 0); assert.equal(h.stats().clicks, 0);
  assert.match(h.get('#error').textContent, /存储写入失败/);
});

test('失败标记只有明确重新启用才清除，清除后标题页仍不得再刷新', async () => {
  const h = harness({ error: '模拟失败' }); await h.runTick();
  await h.c.PCG_OFFLINE_AUTO_V2_API.setOn(true);
  assert.equal(h.data[JOB], null);
  await h.c.PCG_OFFLINE_AUTO_V2_API.tick();
  assert.equal(h.stats().reloads, 0);
});
test('已继续但未核实捕获时保存失败，不能下一秒根据残留战斗重开任务', async () => {
  const h = harness({ stage: 0 }); await h.runTick();
  assert.equal(h.stats().clicks, 1); assert.equal(h.data[JOB].phase, 'settle');
  for (let i = 0; i < 3; i++) await h.c.PCG_OFFLINE_AUTO_V2_API.tick();
  assert.equal(h.stats().reloads, 0);
});
test('Worker每日团战捕获阶段按相同日期/地区/目标处理，完成后3且不读LegendZones', async () => {
  const state = { adv: { event: { raid: true, id: 132, reg: 'kanto', date: '2026-12-22' } } };
  let captured = false;
  const c = { self: {}, T: { Game: { S: state }, Raids: { done: () => captured },
    LegendZones: { chromaStage: () => { throw Error('不得走神兽区域阶段'); } } },
    boot: () => ({ clock: {}, restore() {} }) };
  vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(__dirname, '../sandbox/raidlab-engine.js'), 'utf8'), c);
  await vm.runInContext('dispatch({name:"init"})', c);
  c.args = { target: { kind: 'raid', id: 132, reg: 'kanto', date: '2026-12-22' } };
  const stage = () => vm.runInContext('dispatch({name:"catchStage",args})', c);
  assert.equal(await stage(), 2);
  state.adv.event.date = '2026-12-23'; assert.equal(await stage(), 0);
  captured = true; state.adv.event = null; assert.equal(await stage(), 3);
});

test('每日团战残留已获胜zone不阻止重抽，关闭授权后倒计时不继续', async () => {
  const h = harness({ stage: 2, ms: 601000, adv: { zone: { id: 999, won: true } } });
  await h.runTick(); h.elapse(4000); await h.runTick();
  assert.equal(h.stats().clicks, 1); assert.equal(h.stats().reloads, 1);
  assert.equal(h.data[JOB].phase, 'recheck'); assert.equal(h.data[JOB].id, 132);
  assert.equal(h.stats().replacements, 0, '刷新无响应时保留任务等待核对');
  h.events.pagehide();
  const stopped = harness({ ms: 400000 });
  const pending = stopped.c.PCG_OFFLINE_AUTO_V2_API.tick();
  for (let n = 0; n < 8; n++) await flush();
  await stopped.c.PCG_OFFLINE_AUTO_V2_API.setOn(false);
  // 重新推进虚拟时钟，让已取消的等待退出，而不是留下未完成承诺。
  for (let n = 0; n < 8; n++) await stopped.advance();
  await pending;
  assert.equal(stopped.stats().clicks, 0); assert.equal(stopped.stats().reloads, 0);
  assert.equal(stopped.data[JOB], null);
});

function reordered(value) {
  if (Array.isArray(value)) return value.map(reordered);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().reverse().map(k => [k, reordered(value[k])]));
  return value;
}
test('存储回读改变顶层及目标字段键序时，已保存任务仍能继续', async () => {
  const h = harness();
  h.c.chrome.storage.local.set = async values => Object.assign(h.data, reordered(JSON.parse(JSON.stringify(values))));
  const r = await h.runTick(); assert.equal(r.done, true); await r.promise;
  assert.equal(h.stats().clicks, 1); assert.equal(h.data[JOB], null);
});
test('任务回读真实值改变或字段丢失必须停止，不能只核对少量身份字段', async () => {
  for (const change of [j => { j.target.date = '2026-12-23'; }, j => { delete j.returnPhase; }, j => { j.roll++; }]) {
    const h = harness();
    h.c.chrome.storage.local.set = async values => {
      const copy = JSON.parse(JSON.stringify(values));
      if (copy[JOB]?.phase === 'settle') change(copy[JOB]);
      Object.assign(h.data, copy);
    };
    await h.runTick();
    assert.equal(h.stats().clicks,0);assert.equal(h.data[JOB].phase,'settle');
    assert.ok(h.data['pcg.offlineAutoUncertain.v1'],'不覆盖无法确认的旧任务');
    const resumed=harness({data:h.data});await resumed.runTick();assert.equal(resumed.stats().clicks,0);assert.equal(resumed.stats().reloads,0);
    assert.match(h.get('#error').textContent,/保存未确认/);
  }
});

test('标题继续按钮每次重绘为新对象也仅点击一次并交接扫荡', async () => {
  const h = harness(), original = h.c.document.querySelectorAll; let captured = 0, stopped = 0;
  h.c.document.querySelectorAll = selector => original(selector).map(b => ({ ...b }));
  h.c.PCG_LEGEND_SWEEP_API = { captured: async () => captured++, stop: async () => stopped++ };
  await h.runTick();
  assert.equal(h.stats().clicks, 1); assert.equal(captured, 1); assert.equal(stopped, 0);
});
test('标题存档仅序列化键序变化不重算，内容变化重算且保留队列', async () => {
  for (const changed of [false, true]) {
    let done = false;
    const h = harness({ onTimer: (now,c,s) => { if (now < 103000 || done) return; done = true;
      if (changed) s.money = 500;
      else c.localStorage.getItem = () => JSON.stringify(reordered(s), null, 2);
    } });
    await h.runTick();
    if (changed) { assert.equal(h.stats().clicks, 0); assert.equal(h.data[JOB].phase, 'away'); await h.runTick(); }
    assert.equal(h.stats().clicks, 1);
    assert.equal(h.tasks.filter(t => t.name === 'away').length, changed ? 2 : 1);
  }
});
test('继续按钮短暂消失后恢复，不停止扫荡；长期缺失保留重核入口', async () => {
  const h = harness(); let reads = 0; const original = h.c.document.querySelectorAll;
  h.c.document.querySelectorAll = selector => { reads++; return reads > 12 && reads < 30 ? [] : original(selector); };
  await h.runTick(); assert.equal(h.stats().clicks, 1);
  const paused = harness(); const initial = paused.c.document.querySelectorAll; let n = 0;
  paused.c.document.querySelectorAll = selector => ++n < 10 ? initial(selector) : [];
  await paused.runTick(); assert.equal(paused.data[JOB].phase, 'recheck'); assert.equal(paused.stats().clicks, 0);
  paused.c.document.querySelectorAll = initial; await paused.get('#resume').onclick();
  await paused.runTick(); assert.equal(paused.stats().clicks, 1);
});
test('倒计时期间手动继续，核实捕获后推进扫荡，不再补点', async () => {
  let entered = false, captured = 0, stopped = 0;
  const h = harness({ onTimer: (now,c,s) => { if(now<104000||entered)return; entered=true;h.setTitle(false);s.lastTick=now;h.finishCapture(); } });
  h.c.PCG_LEGEND_SWEEP_API = { captured: async () => captured++, stop: async () => stopped++ };
  await h.runTick(); assert.equal(captured,1);assert.equal(stopped,0);assert.equal(h.stats().clicks,0);
});

test('持续存档变动有限次重算后保留任务，账号或目标变化仍停止且不点击', async () => {
  let h; h = harness({ onTimer: (now,c,s) => { if(now>=103000)s.money=(s.money||0)+1; } });
  for(let n=0;n<4;n++)await h.runTick();
  assert.equal(h.data[JOB].phase,'recheck');assert.equal(h.stats().clicks,0);assert.equal(h.stats().reloads,0);
  for(const mode of ['account','target']){let changed=false;const x=harness({onTimer:(now,c,s)=>{if(now<103000||changed)return;changed=true;if(mode==='account')s.trainer.id=77;else s.adv.event.date='2026-12-23';}});
    await x.runTick();assert.equal(x.data[JOB].phase,mode==='account'?'away':'failed');assert.equal(x.stats().clicks,0);}
});


test('持久化零次上限保留至首个自动任务，未捕获结算不触发重抽或再次刷新', async () => {
  const first = harness({ noJob: true, title: false, data: { [CFG]: { on: true,v:2,authScope:'17:42|all', limit: 0 }, [JOB]: null } });
  first.c.PCG_OFFLINE_AUTO_V2_API.tick();
  for (let n = 0; n < 8; n++) await flush();
  assert.equal(first.data[JOB].limit, 0);
  assert.equal(first.stats().reloads, 1, '原首次离线准备仍可执行，不代表重抽');
  first.events.pagehide();
  const h = harness({ stage: 2, job: { limit: 0 } });
  await h.runTick(); h.elapse(4000); const result = await h.runTick(); assert.equal(result.done, true); await result.promise;
  assert.equal(h.stats().clicks, 1, '核实首次离线结算');
  assert.equal(h.stats().reloads, 0, '额度0禁止实际重抽');
  assert.equal(h.stats().replacements, 0);
  assert.equal(h.data[JOB].phase, 'recheck'); // 配额耗尽也不抛弃当前锁定战斗，仍可等待准确捕获回执。
  assert.match(h.data[JOB].error, /重抽上限 0 次/);
  for (let i = 0; i < 3; i++) await h.c.PCG_OFFLINE_AUTO_V2_API.tick();
  assert.deepEqual(h.stats(), { reloads: 0, replacements: 0, clicks: 1 });
});

test('手机捕获成功后反复唤醒、残留事件及刷新，不复核旧任务或重抽；新日期可开始', async () => {
  const h = harness();
  await h.runTick();
  assert.equal(h.data[JOB], null);
  assert.equal(h.stats().clicks, 1);
  const successfulSave = structuredClone(h.save());
  // 新页面仍见过期事件；回执在原生捕获记录尚未读到时也防重。
  const next = harness({ title: false, data: h.data });
  next.setSave({ ...successfulSave, raids: undefined });
  next.events.focus(); next.events.pageshow(); next.events.storage({ key: 'gachamon-save-v1' });
  for (let i = 0; i < 10; i++) await flush();
  for (let i = 0; i < 3; i++) await next.runTick();
  assert.equal(next.data[JOB], null);
  assert.equal(next.stats().clicks, 0);
  assert.equal(next.stats().reloads, 0);
  next.setSave({ ...successfulSave, adv: { event: { ...successfulSave.adv.event, date: '2026-12-23' } } });
  next.c.PCG_OFFLINE_AUTO_V2_API.tick();
  for (let i = 0; i < 12; i++) await flush();
  assert.equal(next.stats().reloads, 1);
  assert.equal(next.data[JOB].target.date, '2026-12-23');
});

test('移动后台确认精确捕获后等待可见页面；弹窗不是捕获证明且不重启 Worker', async () => {
  const h = harness({ title: false, job: { phase: 'settle', tick: 99000, continueIssued: true } });
  h.c.document.hidden = true;
  h.save().lastTick = 100000;
  h.finishCapture();
  await h.runTick();
  assert.equal(h.data[JOB].phase, 'confirmed');
  assert.equal(h.tasks.length, 0);
  const next = harness({ title: false, data: h.data });
  next.setSave(h.save());
  const original = next.c.document.querySelectorAll;
  next.c.document.querySelectorAll = selector => selector.includes('.modal') ? [{ getClientRects: () => [1] }] : original(selector);
  await next.runTick();
  assert.equal(next.data[JOB].phase, 'confirmed');
  assert.match(next.get('#status').textContent, /已捕获/);
  next.c.document.querySelectorAll = original;
  await next.runTick();
  assert.equal(next.data[JOB], null);
  assert.equal(next.stats().clicks, 0);
  assert.equal(next.tasks.length, 0);
});

test('别的团战/形态、旧捕获时间、未知继续点击均不推进或重复点击', async () => {
  for (const mode of ['wrongBoss','oldTime','wrongAccount','legacyTitle']) {
    const h = harness({ title: mode === 'legacyTitle', job: { phase: 'settle', tick: 99000 } });
    h.save().lastTick = 100000; h.finishCapture();
    h.save().adv.event = mode === 'legacyTitle' ? h.save().adv.event : null;
    if (mode === 'wrongBoss') h.save().raids.doneBoss['kanto|2026-12-22'] = 133;
    if (mode === 'oldTime') h.save().raids.done['kanto|2026-12-22'] = 98000;
    if (mode === 'wrongAccount') h.save().trainer.id = 77;
    if (mode === 'legacyTitle') h.save().raids = undefined;
    await h.runTick();
    assert.notEqual(h.data[JOB], null, mode);
    assert.equal(h.stats().reloads, 0);
    assert.equal(h.stats().clicks, 0);
  }
});

test('普通、异色精确形态、Mega、世界Boss均按原生记录核实，不用 Worker 或候选文案', async () => {
  const forms = [
    [{ kind:'zone', id:380, foe:380, normal:true }, { zoneWins:{380:{at:100000}}, dex:{380:true} }],
    [{ kind:'zone', id:386, foe:38602, chroma:true }, { elite:{386:{cxf:{38602:{caught:100000,uid:'a'}}}} }],
    [{ kind:'zone', id:73801, foe:73801, mega:true }, { elite:{73801:{mc:{caught:100000,uid:'b'}}} }],
    [{ kind:'world', id:493, edition:7, fall:90000 }, { wb:{caught:7} }]
  ];
  for (const [target, proof] of forms) {
    const h = harness({ title:false, job:{ phase:'settle', tick:99000, target, id:target.id, foe:target.foe, continueIssued:true } });
    h.setSave({ ...h.save(), ...proof, adv:{}, lastTick:100001 });
    await h.runTick();
    assert.equal(h.data[JOB], null, target.kind + ' ' + target.id);
    assert.equal(h.tasks.length, 0);
  }
  const wrong = harness({title:false,job:{phase:'settle',tick:99000,id:386,foe:38602,target:{kind:'zone',id:386,foe:38602,chroma:true}}});
  wrong.setSave({...wrong.save(),adv:{},lastTick:100001,elite:{386:{cxf:{38601:{caught:100000,uid:'x'}}}}});
  await wrong.runTick();
  assert.equal(wrong.data[JOB].phase,'settle');
});

test('同一捕获任务在别页结算锁持有时不推进、不点继续；锁释放后恢复', async () => {
  const h = harness({title:false,noLock:true,job:{phase:'settle',tick:99000,continueIssued:true}});
  h.save().lastTick=100000; h.finishCapture();
  await h.runTick();
  assert.equal(h.data[JOB].phase,'settle');
  assert.equal(h.stats().clicks,0);
  h.c.navigator.locks.request=async (name,opts,run)=>run({});
  await h.runTick();
  assert.equal(h.data[JOB],null);
});

test('同账号但不同联区组合即使同侧仍不交接旧捕获任务',async()=>{
 const h=harness({title:false,job:{phase:'confirmed',tick:99000,side:JSON.stringify(['kanto','johto','a'])}});
 h.setSave({...h.save(),link:{from:'hoenn',to:'sinnoh',side:'a'},lastTick:101000,
   raids:{done:{'kanto|2026-12-22':101000},doneBoss:{'kanto|2026-12-22':132}}});
 const r=await h.runTick();assert.equal(r.done,true);await r.promise;
 assert.equal(h.data[JOB].phase,'confirmed');assert.equal(h.data[JOB].error,undefined,'不改写其他背包的任务');assert.match(h.get('#status').textContent,/账号或地区变化/);assert.equal(h.stats().clicks,0);
});

test('确认捕获后关闭已核实的原生离线小结，同一次轮询完成交接并立即通知扫荡', async()=>{
  const h=harness({title:false,job:{phase:'settle',tick:99000,continueIssued:true}});
  h.save().lastTick=100000;h.finishCapture();
  let recap=true,close=0;
  const btn={disabled:false,getClientRects:()=>recap?[1]:[],click(){close++;recap=false;}};
  const modal={classList:{length:4},getClientRects:()=>recap?[1]:[],querySelector(sel){
    if(sel==='.dc-head > h2')return {textContent:'欢迎回来！'};
    if(sel==='.modal-actions > button:only-child')return btn;
    return {};
  }};
  const query=h.c.document.querySelector,all=h.c.document.querySelectorAll;
  h.c.document.querySelector=sel=>sel==='#modal-root.open > .modal.dexcard-modal.oc-modal'?recap?modal:null:query(sel);
  h.c.document.querySelectorAll=sel=>recap&&sel.includes('.modal')?[modal]:all(sel);
  await h.runTick();
  assert.equal(close,1);assert.equal(h.data[JOB],null,'不必多等一次定时轮询才清理任务');
  assert.deepEqual(h.emitted.map(e=>e.type),['pcg-offline-auto-hold','pcg-offline-auto-hold','pcg-offline-capture-settled']);
  assert.equal(h.tasks.length,0);assert.deepEqual(h.stats(),{reloads:0,replacements:0,clicks:0});
});

test('连续等待捕获不重复通知HUD重算、不重复保存相同的阻塞状态；仅活动结算有短轮询', async()=>{
  const h=harness({title:false,job:{phase:'confirmed',tick:99000,continueIssued:true}});
  let writes=0;const set=h.c.chrome.storage.local.set;
  h.c.chrome.storage.local.set=async values=>{writes++;return set(values);};
  await h.runTick();assert.equal(h.data[JOB].phase,'confirmed');assert.equal(writes,1);
  for(let i=0;i<4;i++)await h.runTick();
  assert.equal(writes,1);assert.equal(h.emitted.filter(e=>e.type==='pcg-offline-auto-hold'&&e.detail===true).length,1);
  assert.ok(h.reads.some(k=>Array.isArray(k)&&k.includes(CFG)&&k.includes(JOB)&&k.includes('pcg.offlineAutoReceipt.v1')));
  const fast=h.intervals.find(i=>i.ms===250);assert.ok(fast);
  h.c.document.hidden=true;const count=h.reads.length;fast.fn();await flush();assert.equal(h.reads.length,count,'手机后台不额外高频查询');
  h.c.document.hidden=false;h.save().lastTick=100001;h.finishCapture();fast.fn();for(let i=0;i<12;i++)await flush();
  assert.equal(h.data[JOB],null);assert.equal(h.emitted.filter(e=>e.type==='pcg-offline-capture-settled').length,1);
  const before=h.reads.length;fast.fn();await flush();assert.equal(h.reads.length,before,'无结算任务不高频查询');
});

test('已经落盘的确切新捕获记录无需等待lastTick再次推进；未带时间的世界Boss仍保持原保护', async()=>{
  const h=harness({title:false,job:{phase:'settle',tick:99000,continueIssued:true}});
  h.finishCapture();assert.equal(h.save().lastTick,99000);
  await h.runTick();assert.equal(h.data[JOB],null);assert.equal(h.tasks.length,0);
  const w=harness({title:false,job:{phase:'settle',tick:99000,id:493,foe:493,target:{kind:'world',id:493,edition:7,fall:90000}}});
  w.setSave({...w.save(),adv:{},wb:{caught:7},lastTick:99000});
  await w.runTick();assert.notEqual(w.data[JOB],null,'无专属时间的记录不能以旧tick核实');
  w.save().lastTick=100001;await w.runTick();assert.equal(w.data[JOB],null);
});

test('即使捕获已经核实，其他原生弹窗也绝不自动关闭或提前启动下一只',async()=>{
  const h=harness({title:false,job:{phase:'settle',tick:99000,continueIssued:true}});h.finishCapture();h.save().lastTick=100001;
  let closes=0;const modal={getClientRects:()=>[1],querySelector:s=>s==='.dc-head > h2'?{textContent:'Fin du run !'}:s==='.modal-actions > button:only-child'?{disabled:false,getClientRects:()=>[1],click(){closes++;}}:{}};
  const query=h.c.document.querySelector,all=h.c.document.querySelectorAll;
  h.c.document.querySelector=s=>s==='#modal-root.open > .modal.dexcard-modal.oc-modal'?modal:query(s);
  h.c.document.querySelectorAll=s=>s.includes('.modal')?[modal]:all(s);
  await h.runTick();assert.equal(closes,0);assert.equal(h.data[JOB].phase,'confirmed');
  assert.equal(h.emitted.filter(e=>e.type==='pcg-offline-capture-settled').length,0);
  h.c.document.querySelector=query;h.c.document.querySelectorAll=all;await h.runTick();
  assert.equal(h.data[JOB],null);
});

test('30分钟阈值内27分钟/2分钟均锁定，未核实结算后不自动刷新重抽',async()=>{
  for(const ms of [27*60000,2*60000]){
    const h=harness({ms,stage:2,job:{cutMs:30*60000},steps:2000});
    await h.runTick();assert.equal(h.stats().clicks,1);assert.equal(h.data[JOB].plan.ms,ms);
    assert.equal(h.data[JOB].returnPhase,'return');h.elapse(4000);await h.runTick();
    assert.equal(h.stats().reloads,0);assert.equal(h.data[JOB].phase,'recheck');assert.equal(h.data[JOB].plan.ms,ms);
  }
});
test('锁定的27分钟预测在页面恢复时不重新模拟；到时只点继续一次',async()=>{
 const original=harness({ms:27*60000,job:{cutMs:30*60000},steps:8});
 const pending=await original.runTick();assert.equal(pending.done,false);
 const plan=JSON.parse(JSON.stringify(original.data[JOB]));assert.equal(plan.plan.ms,27*60000);
 original.events.pagehide();
 const resumed=harness({data:{[CFG]:{on:true},[JOB]:plan},steps:2000});
 resumed.elapse(27*60000+8000);await resumed.runTick();
 assert.equal(resumed.tasks.length,0);assert.equal(resumed.stats().clicks,1);assert.equal(resumed.stats().reloads,0);
});
test('超过30分钟或已扫描至少30分钟无捕获才可重抽，未知预测不触发继续',async()=>{
 for(const result of [{ms:31*60000},{ms:null,checkedMs:30*60000}]){
  const h=harness({...result,stage:2,job:{cutMs:30*60000}});await h.runTick();h.elapse(4000);await h.runTick();
  assert.equal(h.stats().reloads,1);
 }
 for(const result of [{ms:null,checkedMs:5*60000},{ms:NaN}]){
  const h=harness({...result,job:{cutMs:30*60000}});await h.runTick();
  assert.equal(h.stats().reloads,0);assert.equal(h.stats().clicks,0);assert.equal(h.data[JOB].phase,'recheck');
 }
});
test('27/2分钟预测后标题提前恢复，等待并保留，明确重新核对才能重新离线',async()=>{
 for(const ms of [27*60000,2*60000]){
  let early=false,h;
  h=harness({ms,stage:2,job:{cutMs:30*60000},onTimer:(now,c,s)=>{
   if(early||!h.data[JOB]?.plan)return;
   early=true;h.setTitle(false);s.lastTick=now;
  }});
  await h.runTick();h.elapse(4000);await h.runTick();
  assert.equal(h.data[JOB].phase,'recheck');
  assert.equal(h.stats().clicks,0);assert.equal(h.stats().reloads,0);assert.equal(h.data[JOB].plan.ms,ms);
  const resumed=h.get('#resume').onclick();for(let n=0;n<15;n++)await h.advance();await resumed;
  assert.equal(h.stats().reloads,1,'只有明确重新核对才重新离线');assert.equal(h.data[JOB].roll,1);
 }
});
test('预测刚好等于30分钟仍为可用时间线，不是重抽',async()=>{
 const h=harness({ms:30*60000,job:{cutMs:30*60000},steps:2000});
 await h.runTick();assert.equal(h.stats().clicks,1);assert.equal(h.stats().reloads,0);assert.equal(h.data[JOB],null);
});

test('锁定捕获时间返回，原生小结及总投球增加但目标仍在战斗，不能自动重抽',async()=>{
 let recap=false;
 const h=harness({stage:2,ms:2000,job:{cutMs:30*60000},afterClick(s){recap=true;s.stats.throws++;return s;}});
 h.save().stats={throws:7};
 const btn={disabled:false,getClientRects:()=>recap?[1]:[],click(){recap=false;}};
 const modal={getClientRects:()=>recap?[1]:[],querySelector(sel){if(sel==='.dc-head > h2')return {textContent:'欢迎回来！'};if(sel==='.modal-actions > button:only-child')return btn;return {};}};
 const query=h.c.document.querySelector,all=h.c.document.querySelectorAll;
 btn.getBoundingClientRect=()=>({left:0,top:0,width:20,height:20});
 h.c.document.elementsFromPoint=()=>[{closest:s=>s==='#pc-offline-auto-v2-overlay'?{}:null},btn];
 h.c.document.querySelector=sel=>sel==='#modal-root.open > .modal.dexcard-modal.oc-modal'?(recap?modal:null):query(sel);
 h.c.document.querySelectorAll=sel=>recap&&sel.includes('.modal')?[modal]:all(sel);
 await h.runTick();assert.equal(h.data[JOB].finalMiss,false);assert.equal(h.stats().reloads,0);
 await h.runTick();h.elapse(4000);await h.runTick();
 assert.equal(h.stats().reloads,0);assert.equal(h.data[JOB].roll||0,0);assert.equal(h.data[JOB].phase,'recheck');
 h.save().raids={done:{'kanto|2026-12-22':h.c.Date.now()},doneBoss:{'kanto|2026-12-22':132}};await h.runTick();
 assert.equal(h.data[JOB],null);assert.equal(h.stats().reloads,0);assert.equal(h.stats().clicks,1);
});

test('标题等待出现存档冲突有明确暂停，确认解决后恢复原计划，不重复模拟或刷新',async()=>{
 let h,raised=false;
 h=harness({ms:120000,job:{cutMs:30*60000},steps:2000,onTimer:()=>{if(!raised&&h.data[JOB]?.plan){raised=true;h.setConflict(true);}}});
 await h.runTick();assert.equal(h.data[JOB].conflict,true);assert.equal(h.data[JOB].phase,'away');
 assert.match(h.get('#error').textContent,/存档冲突/);assert.equal(h.stats().reloads,0);assert.equal(h.stats().clicks,0);
 h.setConflict(false);await h.runTick();await h.get('#resume').onclick();await h.runTick();
 assert.equal(h.stats().clicks,1);assert.equal(h.stats().reloads,0);assert.equal(h.tasks.filter(t=>t.name==='away').length,1);
});
test('点击继续之前存档冲突插入，保留已发出标记，解决后不重放未知的点击',async()=>{
 const h=harness();
 const orig=h.c.chrome.storage.local.set;
 h.c.chrome.storage.local.set=async value=>{await orig(value);if(value[JOB]?.continueIssued===true)h.setConflict(true);};
 await h.runTick();assert.equal(h.data[JOB].conflict,true);assert.equal(h.data[JOB].continueIssued,true);
 assert.equal(h.stats().clicks,0);assert.equal(h.stats().reloads,0);
 h.c.chrome.storage.local.set=orig;h.setConflict(false);await h.runTick();await h.get('#resume').onclick();await h.runTick();
 assert.equal(h.stats().clicks,0);assert.equal(h.stats().reloads,0);
});
test('捕获证明已落盘但原生云同步尚忙：先保存回执、确认同步后立即推进',async()=>{
 const h=harness({title:false,job:{phase:'settle',tick:99000,continueIssued:true}});
 h.finishCapture();h.save().lastTick=100000;h.setSync(true);
 await h.runTick();assert.equal(h.data[JOB].phase,'confirmed');assert.ok(h.data['pcg.offlineAutoReceipt.v1']);
 assert.match(h.get('#status').textContent,/正在同步存档/);assert.equal(h.stats().reloads,0);
 h.setSync(false);await h.runTick();assert.equal(h.data[JOB],null);assert.deepEqual(h.stats(),{reloads:0,replacements:0,clicks:0});
});
test('没有任务的新离线捕获也需跨页互斥；锁占用不刷新、不创建任务',async()=>{
 const h=harness({noJob:true,title:false,noLock:true});
 await h.runTick();assert.equal(h.data[JOB],null);assert.equal(h.stats().reloads,0);
});
test('已发出的其他操作仅等待完成后才离线，持锁且hold先于刷新',async()=>{
 let h,ready=false;
 h=harness({noJob:true,title:false,onTimer:()=>{ready=true;}});
 h.c.PCG_OFFLINE_TRANSITION_ALLOWED=()=>ready;
 const running=h.c.PCG_OFFLINE_AUTO_V2_API.tick();for(let i=0;i<12;i++)await flush();
 assert.equal(h.stats().reloads,0);assert.equal(h.emitted.some(e=>e.type==='pcg-offline-auto-hold'&&e.detail),true);
 ready=true;for(let n=0;n<20;n++)await h.advance();await running;
 assert.equal(h.stats().reloads,1);
});
test('离线预测到点后等待其他已发出操作，完成才点击继续',async()=>{
 let h,ready=false,waited=false;
 h=harness({onTimer:(now)=>{if(now>=122000&&!waited){waited=true;assert.equal(h.stats().clicks,0);ready=true;}}});
 h.c.PCG_OFFLINE_TRANSITION_ALLOWED=()=>ready;
 await h.runTick();assert.equal(waited,true);assert.equal(h.stats().clicks,1);
});

test('原生离线小结不被 CatchUp/Cloud 持有标记锁死，关闭后等真实同步再交接',async()=>{
 const h=harness({title:false,job:{phase:'settle',tick:99000,continueIssued:true}});
 h.finishCapture();h.save().lastTick=100000;h.setSync(true);
 let recap=true,close=0;
 const btn={disabled:false,getClientRects:()=>recap?[1]:[],click(){recap=false;close++;}};
 const modal={getClientRects:()=>recap?[1]:[],querySelector(sel){if(sel==='.dc-head > h2')return {textContent:'欢迎回来！'};if(sel==='.modal-actions > button:only-child')return btn;return {};}};
 const query=h.c.document.querySelector,all=h.c.document.querySelectorAll;
 btn.getBoundingClientRect=()=>({left:0,top:0,width:20,height:20});
 h.c.document.elementsFromPoint=()=>[{closest:s=>s==='#pc-offline-auto-v2-overlay'?{}:null},btn];
 h.c.document.querySelector=sel=>sel==='#modal-root.open > .modal.dexcard-modal.oc-modal'?(recap?modal:null):query(sel);
 h.c.document.querySelectorAll=sel=>recap&&sel.includes('.modal')?[modal]:all(sel);
 await h.runTick();assert.equal(close,1);assert.equal(h.data[JOB].phase,'confirmed');
 h.setSync(false);await h.runTick();assert.equal(h.data[JOB],null);
});
test('标题按钮被真实原生加载层遮挡时不会点击，解除遮挡后单次继续',async()=>{
 let h,covered=true;
 h=harness({onTimer:now=>{if(now>=125000&&covered){assert.equal(h.stats().clicks,0);covered=false;}}});
 const all=h.c.document.querySelectorAll,btn=all('button.ti-go')[0],overlay={getClientRects:()=>[1]};
 btn.getBoundingClientRect=()=>({left:0,top:0,width:20,height:20});
 h.c.document.elementsFromPoint=()=>covered?[overlay,btn]:[btn];
 h.c.document.querySelectorAll=sel=>covered&&sel.includes('.cu-veil:not(.cu-launch)')?[overlay]:all(sel);
 await h.runTick();assert.equal(covered,false);assert.equal(h.stats().clicks,1);assert.equal(h.stats().reloads,0);
});

test('模拟计算进行中出现原生冲突，短周期取消副本并保留扫荡，不等300秒',async()=>{
 const h=harness();let reject,cancelled=0,stop=0;
 h.c.PCG_RAID_POOL={verify:async()=> 'fixture-build',identity:()=> 'fixture-build',pool:async()=>[{task:()=>new Promise((_,r)=>{reject=r;})}],disposePool(){cancelled++;reject?.(Error('模拟已停止'));}};
 h.c.PCG_LEGEND_SWEEP_API={stop:async()=>stop++};
 const pending=h.c.PCG_OFFLINE_AUTO_V2_API.tick();
 for(let n=0;n<20&&!reject;n++)await h.advance();
 assert.equal(typeof reject,'function');h.setConflict(true);
 h.intervals.at(-1).fn();
 await pending;assert.ok(cancelled>0);assert.equal(stop,0);assert.equal(h.data[JOB].conflict,true);assert.equal(h.stats().clicks,0);
});

test('别页关闭或清除任务后，即使没有 storage onChanged 通知，到点也不继续或刷新',async()=>{
 for(const clear of ['cfg','job']){
  let h,changed=false;
  h=harness({onTimer:()=>{if(!changed&&h.data[JOB]?.plan){changed=true;if(clear==='cfg')h.data[CFG]={on:false};else h.data[JOB]=null;}}});
  await h.runTick();assert.equal(changed,true);assert.deepEqual(h.stats(),{reloads:0,replacements:0,clicks:0});
 }
});

test('进度卡停止全自动先持久关闭再清任务，刷新不会再自动开始',async()=>{
 const h=harness({ms:120000,steps:6});
 const running=await h.runTick();assert.equal(running.done,false);
 await h.get('#stop').onclick();assert.equal(h.data[CFG].on,false);assert.equal(h.data[JOB],null);
 for(let i=0;i<10;i++)await h.advance();await running.promise;
 const resumed=harness({data:h.data,title:false});await resumed.runTick();assert.equal(resumed.stats().reloads,0);
});

test('异色凤王5分钟锁定返回依然战斗，旧 finalMiss 也不会自动重抽，稍后捕获可自动确认',async()=>{
 const target={kind:'zone',id:250,foe:250,chroma:true};
 const h=harness({title:false,stage:2,adv:{event:null,zone:{id:250,foe:250,chroma:2}},
  job:{id:250,foe:250,name:'异色凤王',target,phase:'settle',returnPhase:'return',continueIssued:true,tick:99000,roll:33,limit:100,finalMiss:true}});
 h.save().lastTick=100000;h.save().stats={throws:8};
 await h.runTick();h.elapse(4000);await h.runTick();
 assert.equal(h.data[JOB].phase,'recheck');assert.equal(h.data[JOB].roll,33);assert.equal(h.stats().reloads,0);
 h.elapse(20000);await h.runTick();assert.equal(h.stats().reloads,0);
 h.save().elite={250:{cx:{uid:'ho-oh-shiny',caught:h.c.Date.now()}}};
 h.save().lastTick=h.c.Date.now();await h.runTick();
 assert.equal(h.data[JOB],null);assert.equal(h.stats().reloads,0);
});

test('旧版锁定时间线必须以修正后的模拟时钟核对同一存档，不能自动沿用错误预测或重抽',async()=>{
 const original=harness({ms:270000,steps:8});await original.runTick();const old=JSON.parse(JSON.stringify(original.data[JOB]));
 assert.equal(old.plan.clockModel,2);assert.equal(old.plan.due-old.plan.start,old.plan.ms+30000);delete old.plan.clockModel;original.events.pagehide();
 for(const result of [{ms:120000},{ms:null,checkedMs:600000}]){
  const h=harness({...result,stage:2,data:{[CFG]:{on:true},[JOB]:JSON.parse(JSON.stringify(old))},steps:500});
  await h.runTick();assert.equal(h.tasks.filter(t=>t.name==='away').length,1);assert.equal(h.stats().reloads,0);
  if(result.ms===null){assert.equal(h.data[JOB].phase,'recheck');assert.equal(h.stats().clicks,0);}
  else{assert.equal(h.data[JOB].plan.clockModel,2);assert.equal(h.data[JOB].plan.ms,120000);assert.equal(h.stats().clicks,1);}
 }
});
test('预测捕获时刻过于接近活动截止，保留任务而非自动跨界上线',async()=>{
 const h=harness({ms:58000,span:60000});await h.runTick();
 assert.equal(h.data[JOB].phase,'recheck');assert.equal(h.stats().clicks,0);assert.equal(h.stats().reloads,0);
 assert.match(h.data[JOB].error,/无法留足结算余量/);
});

test('原生普通神兽已登记但失去真实个体后再次进入捕获区，允许一次新任务，不被旧回执永久锁死',async()=>{
 const DONE='pcg.offlineAutoReceipt.v1',t={kind:'zone',id:380,normal:true,foe:380};
 for(const mode of ['lost','backpack','nursery','underground','lent','trade','unknown','rollback']){
  const data={[CFG]:{on:true,v:2,authScope:'17:42|all',limit:0},[JOB]:null,[DONE]:{owner:'[42,17]',side:null,target:t,tick:80000}};
  const h=harness({noJob:true,title:false,data});
  const s={...h.save(),lastTick:99000,dex:{380:{n:1}},mons:[],pension:{mons:[]},under:{slots:[]},zoneWins:{380:{at:90000}},adv:{zone:{id:380,foe:380}}};
  if(mode==='backpack')s.mons=[{id:380}];if(mode==='nursery')s.pension.mons=[{mon:{id:380}}];
  if(mode==='underground')s.under.slots=[{mons:[{id:380}]}];if(mode==='lent')s.under.slots=[{mons:[{id:380,lent:true}]}];
  if(mode==='trade')s.worldOuts=[{mon:{id:380}}];if(mode==='unknown')s.under.slots=[{mons:['unknown-uid']}];
  if(mode==='rollback'){s.lastTick=80000;delete s.zoneWins;}
  h.setSave(s);const work=h.c.PCG_OFFLINE_AUTO_V2_API.tick();for(let i=0;i<12;i++)await flush();
  const allowed=['lost','lent','trade'].includes(mode);
  assert.equal(h.stats().reloads,allowed?1:0,mode);
  if(allowed){assert.equal(h.data[JOB].target.foe,380);assert.equal(h.data[JOB].normalBaseline,90000);h.events.pagehide();}
  else assert.equal(h.data[JOB],null,mode);
  await h.runTick();await work;
 }
});

test('跨标签每日异色团战：持久任务暂停同账号在线消费，另一账号不被误锁，真实返回才释放',async()=>{
 const h=harness({coordinated:true}),scope='17:42|all',client=require('../operation-client.js').create;
 const online=client(h.runtime,{module:'candy'});
 assert.equal((await online.run(scope,()=>assert.fail('离线任务不能被在线消费穿插'))).acquired,false);
 assert.equal((await online.run('17:99|all',()=>true)).value,true);
 const r=await h.runTick();assert.equal(r.done,true);await r.promise;
 assert.equal(h.stats().clicks,1,JSON.stringify({job:h.data[JOB],error:h.get('#error').textContent,status:h.get('#status').textContent}));assert.equal(h.data[JOB],null);
 assert.equal((await online.run(scope,()=>true)).value,true);
});
test('跨镜像离线凭证被占用时不预测、不点击；持久 continueIssued 后断开不会重放',async()=>{
 const h=harness({coordinated:true}),scope='17:42|all',client=require('../operation-client.js').create;
 const other=client(h.runtime,{module:'offline'}),hold=await other.hold(scope);
 assert.equal(hold.acquired,true);const r=await h.runTick();assert.equal(r.done,true);await r.promise;
 assert.equal(h.tasks.length,0);assert.equal(h.stats().clicks,0);await hold.release();
 let b;
 b=harness({coordinated:true,onWrite:values=>{if(values[JOB]?.phase==='settle'&&values[JOB]?.continueIssued===true)void b.coordinate.cancel();}});
 const run=await b.runTick();assert.equal(run.done,true);await run.promise;
 assert.equal(b.stats().clicks,0);assert.equal(b.data[JOB].continueIssued,true,JSON.stringify({job:b.data[JOB],error:b.get('#error').textContent,status:b.get('#status').textContent}));
 const next=harness({coordinated:true,data:b.data,runtime:b.runtime});const after=await next.runTick();assert.equal(after.done,true);await after.promise;
 assert.equal(next.stats().clicks,0);assert.ok(next.data[JOB]);
});

test('离线协调脚本迟到后重新绑定，等待期间不消费且同账号恢复只继续一次',async()=>{
 const h=harness({coordinated:true,lateCoordinator:true});
 await h.runTick();assert.equal(h.tasks.length,0);assert.equal(h.stats().clicks,0);
 assert.match(h.get('#status').textContent,/协调/);
 h.c.PCG_OPERATION_CLIENT={create:(r,o)=>require('../operation-client.js').create(r??h.runtime,o)};
 const work=await h.runTick();assert.equal(work.done,true);await work.promise;
 assert.equal(h.stats().clicks,1);assert.equal(h.data[JOB],null);
 await h.runTick();assert.equal(h.stats().clicks,1);
});

test('原生账号与离线存档冲突时等待同步，恢复前零调用且保留原任务',async()=>{
 const h=harness({coordinated:true}),status=h.c.PCG_NATIVE_NAVIGATION.captureStatus;
 h.c.PCG_NATIVE_NAVIGATION.captureStatus=()=>({...status(),scope:'17:99|all'});
 await h.runTick();assert.equal(h.tasks.length,0);assert.equal(h.stats().clicks,0);assert.ok(h.data[JOB]);
 assert.match(h.get('#status').textContent,/账号.*不一致/);
 h.c.PCG_NATIVE_NAVIGATION.captureStatus=()=>({...status(),scope:'17:42|all'});
 const work=await h.runTick();await work.promise;assert.equal(h.stats().clicks,1);assert.equal(h.data[JOB],null);
});

test('短暂扫荡交接完成后自动核实一次，原任务只继续一次',async()=>{
  let hold;
  const h=harness({coordinated:true,onTimer(){if(hold){void hold.release();hold=null;}}});
  hold=await require('../operation-client.js').create(h.runtime,{module:'sweep'}).hold('17:42|all');
  assert.ok(hold.acquired);
  const result=await h.runTick();
  assert.equal(result.done,true);
  await result.promise;
  assert.equal(h.stats().clicks,1);
  assert.equal(h.data[JOB],null);
});

test('等待中收到停止、离页或账号变化，迟到释放不执行；同页唤醒合并',async()=>{
  for(const mode of ['stop','page','owner']){
    const h=harness({coordinated:true}),holder=await require('../operation-client.js').create(h.runtime,{module:'sweep'}).hold('17:42|all');
    const tick=h.c.PCG_OFFLINE_AUTO_V2_API.tick();await flush();assert.equal(h.elements.size,0,'尚无等待弹层');
    await Promise.all(Array.from({length:20},()=>h.c.PCG_OFFLINE_AUTO_V2_API.tick()));
    if(mode==='stop')await h.c.PCG_OFFLINE_AUTO_V2_API.setOn(false);
    if(mode==='page')h.events.pagehide();
    if(mode==='owner')h.setSave({...h.save(),trainer:{id:99,since:17}});
    await holder.release();await flush();await tick;assert.equal(h.stats().clicks,0);assert.equal(h.tasks.length,0);
    assert.deepEqual(h.stats(),{reloads:0,replacements:0,clicks:0});
  }
});
test('停止已发送的继续保留查账凭据；重载、重开和手动核对均不重复点击',async()=>{
 const h=harness({coordinated:true,job:{phase:'settle',returnPhase:'retry',continueIssued:true,attemptKey:'操作一',tick:99000}});
 await h.c.PCG_OFFLINE_AUTO_V2_API.setOn(false);assert.equal(h.data[CFG].on,false);
 assert.equal(h.data[JOB].attemptKey,'操作一');assert.equal(h.data[JOB].stoppedPending,true);assert.equal(h.data[JOB].phase,'recheck');
 const p=harness({coordinated:true,data:h.data});await p.runTick();assert.equal(p.data[JOB].stoppedPending,true);
 await p.c.PCG_OFFLINE_AUTO_V2_API.setOn(true);await p.runTick();await p.get('#resume').onclick();
 assert.equal(p.data[JOB].attemptKey,'操作一');assert.deepEqual(p.stats(),{reloads:0,replacements:0,clicks:0});assert.equal(p.tasks.length,0);
});
test('引擎初始化在停用后才成功：不派发迟到的模拟任务、不改写新状态',async()=>{
 const h=harness();let release,attempts=0;
 h.c.PCG_RAID_POOL.pool=()=>new Promise(r=>{release=()=>r([{task:async()=>{attempts++;}}]);});
 const work=h.c.PCG_OFFLINE_AUTO_V2_API.tick();for(let i=0;i<18&&!release;i++)await h.advance();
 assert.ok(release);await h.c.PCG_OFFLINE_AUTO_V2_API.setOn(false);release();await work;
 assert.equal(attempts,0);assert.equal(h.data[JOB],null);assert.equal(h.stats().clicks,0);
});

test('20次合成前后台唤醒和重复脚本加载：同一预测与结算复用一张进度卡，不新增间隔任务',async()=>{
 const h=harness({coordinated:true});let attached=0;
 h.c.document.documentElement.appendChild=()=>{attached++;};
 const running=h.c.PCG_OFFLINE_AUTO_V2_API.tick();
 for(let i=0;i<35&&!h.tasks.length;i++)await h.advance();assert.equal(attached,1);
 const count=h.intervals.length;
 for(let i=0;i<20;i++){
   h.c.document.hidden=true;vm.runInContext(script,h.c);h.c.document.hidden=false;
   h.events.focus();h.events.pageshow({persisted:false});await flush();
 }
 assert.equal(h.intervals.length,count);assert.equal(attached,1);
 let done=false;running.then(()=>{done=true;});for(let i=0;i<250&&!done;i++)await h.advance();await running;
 assert.equal(h.stats().clicks,1);assert.equal(attached,1);assert.equal(h.tasks.length,1);
});

test('旧版全局开启但无本账号任务，正常入口不能离线；只有当前账号明确启用后才获得许可',async()=>{
 const h=harness({title:false,data:{[CFG]:{on:true,limit:0},[JOB]:null},coordinated:true}),api=h.c.PCG_OFFLINE_AUTO_V2_API;
 assert.equal((await api.readPreferences()).needsAuthorization,true);
 await h.runTick();assert.equal(h.stats().reloads,0);assert.equal(h.data[JOB],null);
 const scoped=await api.configure({on:true,limit:2,cutMs:180000},'17:42|all');
 assert.equal(scoped.on,false);assert.equal(scoped.limit,2);assert.equal(h.data[CFG].authScope,undefined);
 const enabled=await api.setOn(true,undefined,'17:42|all');assert.equal(enabled.scope,'17:42|all');assert.equal(enabled.on,true);
 assert.equal(h.data[CFG].authScope,'17:42|all');
 const off=await api.setOn(false,undefined,'17:42|all');assert.equal(off.on,false);
 assert.equal((await api.configure({on:true,limit:0},off.scope)).on,false);assert.equal(h.data[CFG].on,false);
});
test('相同训练家跨地区背包，偏好分开，旧页面不能用过期scope操作另一背包',async()=>{
 const h=harness({noJob:true,coordinated:true}),api=h.c.PCG_OFFLINE_AUTO_V2_API,s=h.save(),a='17:42|all',b='17:42|kanto>johto:to',key=require('../offline-preferences.js').key;
 await api.configure({cutMs:180000,borrow:false},a);
 h.setSave({...s,link:{from:'kanto',to:'johto',side:'to'}});
 assert.equal((await api.readPreferences(b)).on,false);
 await assert.rejects(api.configure({cutMs:600000},a),/背包/);await assert.rejects(api.setOn(false,undefined,a),/背包/);
 await assert.rejects(api.setOn(true,undefined,b),/其他账号或背包/);
 await api.configure({cutMs:600000},b);assert.equal(h.data[key(a)].cutMs,180000);assert.equal(h.data[key(b)].cutMs,600000);
 h.setSave(s);const again=await api.readPreferences(a);assert.equal(again.on,true);assert.equal(again.cutMs,180000);assert.equal(again.borrow,false);
});
test('旧版仅允许回读本账号既有任务，任务完成即失效；其他账号不能清空任务或据此续用',async()=>{
 const h=harness({coordinated:true});h.data[CFG]={on:true};
 const original=structuredClone(h.data[JOB]),s=h.save(),api=h.c.PCG_OFFLINE_AUTO_V2_API;
 h.setSave({...s,trainer:{id:10,since:17}});assert.equal((await api.readPreferences()).on,false);
 await h.runTick();assert.deepEqual(h.data[JOB],original);await assert.rejects(api.setOn(true),/其他账号/);
 h.setSave(s);assert.equal((await api.readPreferences()).on,true);
 const run=await h.runTick();await run.promise;assert.equal(h.stats().clicks,1);assert.equal(h.data[JOB],null);
 assert.equal((await api.readPreferences()).on,false);
});

test('跨账号或换背包后释放本页遗留 hold，但原账号的未决记录与保护不被删除',async()=>{
 for(const mode of ['account','bag']){
  const h=harness({coordinated:true,job:{phase:'recheck',error:'上次待核实'}}),s=h.save(),holds=()=>h.emitted.filter(e=>e.type==='pcg-offline-auto-hold').map(e=>e.detail);
  await h.runTick();const before=structuredClone(h.data[JOB]);assert.equal(holds().at(-1),true);
  h.data[CFG]={v:2,on:true,authScope:'99:77|all'};await h.runTick();assert.equal(holds().at(-1),true,'原账号的未决结果保留保护');
  h.setSave(mode==='account'?{...s,trainer:{since:99,id:77}}:{...s,link:{from:'kanto',to:'johto',side:'to'}});await h.runTick();
  assert.equal(holds().at(-1),false);assert.deepEqual(h.data[JOB],before);assert.equal(h.stats().clicks,0);
 }
});

test('标题继续按钮跨行、零宽字符和全角字母使用相同识别规则，附加付费提示时禁止提交',async()=>{
  for(const label of ['继\n续游戏','繼\u200b續','Ｃｏｎｔｉｎｕｅ','继续并付费']){
    const h=harness();
    h.c.document.querySelectorAll('button.ti-go')[0].textContent=label;
    await h.runTick();
    assert.equal(h.stats().clicks,label==='继续并付费'?0:1,label);
  }
});

test('已停止的原始固拉多仅在用户核对后从新存档重启；不重发旧继续',async()=>{
 for(const mode of ['ok','noLive','otherFoe','oldTick','cloud','lateCapture','captureAtWrite','otherScope','legacyCaught','limit','stop']){
  const id=73831,t={kind:'zone',id,foe:id,mega:true};
  const h=harness({coordinated:true,title:false,onWrite:v=>{if(mode==='captureAtWrite'&&v[JOB]?.phase==='away')s.elite[id]={mc:{uid:'new',caught:100001}}},job:{id,foe:id,name:'原始固拉多',mega:true,target:t,phase:'recheck',
    stoppedPending:true,continueIssued:true,tick:99000,attemptKey:'旧继续',roll:1,limit:mode==='limit'?1:3}});
  const s={...h.save(),lastTick:mode==='oldTick'?99000:100000,adv:{zone:{id,foe:id,mcap:true,elite:1}},elite:mode==='legacyCaught'?{[id]:{got:{1:'capture'}}}:{}};
  h.setSave(s);
  const status={scope:mode==='otherScope'?'18:99|all':'17:42|all',lost:false,lockKnown:true,cloud:mode==='cloud',catchup:false,simulating:false,
    megaCapture:mode==='noLive'?null:{id,foe:mode==='otherFoe'?1:id,tick:s.lastTick}};
  // 先在同一账号展示重核按钮，再切换实时账号，覆盖迟到的点击。
  h.c.PCG_NATIVE_NAVIGATION.captureStatus=()=>({...status,scope:'17:42|all'});await h.runTick();
  assert.equal(h.stats().reloads,0);h.c.PCG_NATIVE_NAVIGATION.captureStatus=()=>status;
  const check=h.get('#resume').onclick();await flush();
  for(let i=0;i<15;i++){
    if(i===1&&mode==='lateCapture')s.elite[id]={mc:{uid:'新个体',caught:100001}};
    if(i===1&&mode==='stop')await h.c.PCG_OFFLINE_AUTO_V2_API.setOn(false);
    await h.advance();
  }
  await check;assert.equal(h.stats().clicks,0,mode);assert.equal(h.stats().reloads,mode==='ok'?1:0,mode);
  if(mode==='ok'){assert.equal(h.data[JOB].tick,100000);assert.equal(h.data[JOB].roll,2);assert.equal(h.data[JOB].limit,3);assert.equal(h.data[JOB].attemptKey,null);}
  else{assert.equal(h.data[JOB].attemptKey,'旧继续',mode);assert.equal(h.data[JOB].stoppedPending,true,mode);}
 }
});
test('原始固拉多重核只投影实时普通 Mega 捕获阶段，排除原生旧版已捕获标记',()=>{
 const h=require('./native-navigation-harness.cjs').harness(),id=73831;
 const set=(z,m={},flags={})=>h.set({...h.get(),lastTick:1234,elite:{[id]:m},adv:{...h.get().adv,...flags,zone:{id,foe:id,elite:1,mcap:true,...z}}});
 set({});assert.deepEqual(JSON.parse(JSON.stringify(h.bridge.captureStatus().megaCapture)),{id,foe:id,tick:1234});
 for(const [z,m,flags] of [[{won:true}],[{chroma:2}],[{elite:5}],[{}, {mc:{uid:'new'}}],[{}, {got:{1:'capture'}}],[{},{},{reward:{}}]]){
   set(z,m,flags);assert.equal(h.bridge.captureStatus().megaCapture,null);
 }
});
test('已停止的异色捕获可手动核对同一场，普通形态和轮换形态不重发继续',async()=>{
 for(const [id,foe,forms] of [[721,721,false],[386,38602,true],[73831,73831,false]])for(const mode of ['ok','noLive','otherFoe','oldTick','cloud','lateCapture','captureAtWrite','otherScope','wrongForm','challenge','nodeMismatch','triesMismatch','limit','stop']){
  const target={kind:'zone',id,foe,chroma:true};
  const record={won:90000,tries:4},elite=forms?{cxf:{[foe]:record}}:{cx:record};
  const h=harness({coordinated:true,title:false,onWrite:v=>{if(mode==='captureAtWrite'&&v[JOB]?.phase==='away')Object.assign(record,{uid:'new',caught:100001})},job:{id,foe,name:'异色神兽',target,phase:'recheck',
    stoppedPending:true,continueIssued:true,tick:99000,attemptKey:'旧继续',roll:1,limit:mode==='limit'?1:3}});
  const s={...h.save(),lastTick:mode==='oldTick'?99000:100000,adv:{zone:{id,foe,chroma:mode==='challenge'?1:2,elite:5},
      nodes:[{id:mode==='nodeMismatch'?1:foe,zone:id,type:'static',chroma:2,elite:5,shiny:true}]},elite:{[id]:elite}};
  h.setSave(s);
  const status={scope:mode==='otherScope'?'18:99|all':'17:42|all',lost:false,lockKnown:true,cloud:mode==='cloud',catchup:false,simulating:false,
    chromaCapture:mode==='noLive'?null:{id,foe:mode==='otherFoe'?1:foe,tick:s.lastTick,forms:mode==='wrongForm'?!forms:forms,tries:mode==='triesMismatch'?3:4,won:90000}};
  h.c.PCG_NATIVE_NAVIGATION.captureStatus=()=>({...status,scope:'17:42|all'});await h.runTick();
  assert.equal(h.stats().reloads,0);h.c.PCG_NATIVE_NAVIGATION.captureStatus=()=>status;
  // 轮换形态的原生记录必须对应实际 cxf 子键，不能回退 cx；单形态也不得接受形态记录。
  if(mode==='wrongForm'&&!forms)elite.cxf={[foe]:{won:90000,tries:4}};
  const check=h.get('#resume').onclick();await flush();
  for(let i=0;i<15;i++){
    if(i===1&&mode==='lateCapture')Object.assign(record,{uid:'new',caught:100001});
    if(i===1&&mode==='stop')await h.c.PCG_OFFLINE_AUTO_V2_API.setOn(false);
    await h.advance();
  }
  await check;assert.equal(h.stats().clicks,0,id+' '+mode);assert.equal(h.stats().reloads,mode==='ok'?1:0,id+' '+mode);
  if(mode==='ok'){assert.equal(h.data[JOB].tick,100000);assert.equal(h.data[JOB].roll,2);assert.equal(h.data[JOB].limit,3);assert.equal(h.data[JOB].attemptKey,null);}
  else{assert.equal(h.data[JOB].attemptKey,'旧继续',mode);assert.equal(h.data[JOB].stoppedPending,true,mode);}
 }
});
test('原生异色重核投影只读取精英5级捕获场，排除竞态、挑战和跨形态记录',()=>{
 const h=require('./native-navigation-harness.cjs').harness();
 let forms=false;h.namespace.LegendZones={get:id=>({id,...forms?{forms:[386,38602]}:{}}),chromaStage:()=>2};
 for(const [id,foe,m] of [[721,721,{cx:{won:1000,tries:4}}],[386,38602,{cxf:{38602:{won:1000,tries:4}}}]]){
  forms=id===386;
  const set=(z={},e=m,flags={})=>h.set({...h.get(),lastTick:1234,elite:{[id]:e},adv:{...h.get().adv,pending:null,reward:null,event:null,...flags,
    zone:{id,foe,elite:5,chroma:2,...z},nodes:flags.nodes||[{id:foe,zone:id,elite:5,chroma:2,shiny:true,type:'static'}]}});
  set();assert.deepEqual(JSON.parse(JSON.stringify(h.bridge.captureStatus().chromaCapture)),{id,foe,tick:1234,forms,tries:4,won:1000});
  for(const [z,e,flags] of [[{won:true}],[{chroma:1}],[{elite:4}],[{},forms?{cxf:{38602:{uid:'new'}}}:{cx:{uid:'new'}}],[{},{},{reward:{}}],[{},{},{nodes:[]}]]){
   set(z,e,flags);assert.equal(h.bridge.captureStatus().chromaCapture,null);
  }
 }
});
test('异色重抽100次未捕获后停止并更换目标，已核实失败不再锁住新任务',async()=>{
 const old={kind:'zone',id:721,foe:721,chroma:true},next={kind:'zone',id:150,foe:150,chroma:true};
 const h=harness({coordinated:true,title:false,job:{id:721,foe:721,target:old,phase:'settle',returnPhase:'retry',continueIssued:true,
   tick:99000,roll:100,limit:100,unchangedAt:96000}});
 const stage=t=>({...h.save(),lastTick:100000,adv:{zone:{id:t.id,foe:t.foe,chroma:2,elite:5},nodes:[{id:t.foe,zone:t.id,type:'static',chroma:2,elite:5,shiny:true}]},
   elite:{[t.id]:{cx:{won:90000,tries:100}}}});
 h.setSave(stage(old));
 h.c.PCG_NATIVE_NAVIGATION.captureStatus=()=>({scope:'17:42|all',lost:false,lockKnown:true,cloud:false,catchup:false,simulating:false,
   chromaCapture:{id:721,foe:721,tick:100000,forms:false,won:90000,tries:100}});
 await h.runTick();assert.equal(h.data[JOB].terminalMiss,true);assert.equal(h.data[JOB].phase,'failed');
 await h.c.PCG_OFFLINE_AUTO_V2_API.setOn(false);assert.equal(h.data[JOB],null);
 h.setSave(stage(next));await h.c.PCG_OFFLINE_AUTO_V2_API.setOn(true);
 await h.runTick();assert.equal(h.stats().clicks,0);assert.equal(h.stats().reloads,1);assert.equal(h.data[JOB].id,150);assert.equal(h.data[JOB].roll,0);
});
test('旧版已停止的异色任务只在确认换新目标时归档，不丢旧继续、不重发',async()=>{
 for(const mode of ['ok','same','noLive','wrongScope','oldTick','challenge','race','archiveFail']){
  const old={kind:'zone',id:721,foe:721,chroma:true},id=mode==='same'?721:150,t={kind:'zone',id,foe:id,chroma:true};
  const h=harness({coordinated:true,title:false,job:{id:721,foe:721,target:old,phase:'recheck',stoppedPending:true,continueIssued:true,
   attemptKey:'旧操作',tick:99000,roll:100,limit:100,error:'已停止；上次继续的结果待核实，只核对入包，不会重发'}});
  const s={...h.save(),lastTick:mode==='oldTick'?99000:100000,adv:{zone:{id,foe:id,chroma:mode==='challenge'?1:2,elite:5},nodes:[{id,zone:id,type:'static',chroma:2,elite:5,shiny:true}]},elite:{[id]:{cx:{won:90000,tries:4}}}};
  h.setSave(s);h.c.PCG_NATIVE_NAVIGATION.captureStatus=()=>({scope:mode==='wrongScope'?'18:55|all':'17:42|all',lost:false,lockKnown:true,cloud:false,catchup:false,simulating:false,
   chromaCapture:mode==='noLive'?null:{id,foe:id,tick:s.lastTick,forms:false,won:90000,tries:4}});
  if(mode==='archiveFail'){const set=h.c.chrome.storage.local.set;h.c.chrome.storage.local.set=async row=>{if(Object.keys(row).some(k=>k.startsWith('pcg.offlineAutoAbandoned')))throw Error('写失败');return set(row)};}
  await h.runTick();
  const maySwitch=['ok','race','archiveFail'].includes(mode);
  if(maySwitch){assert.equal(h.get('#resume').textContent,'保留旧记录，继续当前目标');
   const run=h.get('#resume').onclick();await flush();
   for(let i=0;i<15;i++){if(mode==='race'&&i===1)s.adv.zone={...s.adv.zone,foe:999};await h.advance();}await run;
  }
  else assert.notEqual(h.get('#resume').textContent,'保留旧记录，继续当前目标',mode);
  assert.equal(h.stats().clicks,0,mode);assert.equal(h.stats().reloads,0,mode);
  const archived=h.data['pcg.offlineAutoAbandoned.v1:'+encodeURIComponent('17:42|all')];
  if(mode==='ok'){
   assert.equal(h.data[JOB],null);assert.equal(archived.length,1);assert.equal(archived[0].job.attemptKey,'旧操作');assert.equal(archived[0].job.target.id,721);assert.equal(archived[0].next.id,id);
   await h.runTick();assert.equal(h.stats().reloads,1);assert.equal(h.data[JOB].id,id);assert.equal(h.data[JOB].roll,0);
  }else{assert.equal(h.data[JOB].attemptKey,'旧操作',mode);assert.equal(h.data[JOB].stoppedPending,true,mode);assert.equal(archived,undefined,mode);}
 }
});
test('旧锁定计划缺构建或当前构建变化，复算同一存档而非沿用旧倒计时；失败保留',async()=>{
 for(const mode of ['unknown','changed','changedMiss']){
  const first=harness({ms:120000,steps:10});await first.runTick();const old=structuredClone(first.data[JOB]);
  assert.equal(old.plan.build,'fixture-build');first.events.pagehide();
  if(mode==='unknown')delete old.plan.build;
  const h=harness({ms:mode==='changedMiss'?null:1000,checkedMs:600000,job:old});
  h.c.PCG_RAID_POOL.verify=async()=> 'new-build';h.c.PCG_RAID_POOL.identity=()=> 'new-build';
  await h.runTick();assert.equal(h.tasks.length,1,mode);
  if(mode==='changedMiss'){assert.equal(h.stats().clicks,0);assert.equal(h.data[JOB].phase,'recheck');}
  else assert.equal(h.stats().clicks,1,mode);
 }
});

test('预测中构建变化以及在发出继续前最后一刻变化，都禁止点击旧预测',async()=>{
 for(const mode of ['during','send']){
  let build='fixture-build';
  const h=harness({onWrite:v=>{if(mode==='send'&&v[JOB]?.continueIssued===true)build='changed';}});
  h.c.PCG_RAID_POOL.identity=()=>build;
  if(mode==='during'){const orig=h.c.PCG_RAID_POOL.pool;h.c.PCG_RAID_POOL.pool=async()=>{const [lane]=await orig();return [{task:async(...args)=>{const r=await lane.task(...args);build='changed';return r;}}];};}
  await h.runTick();assert.equal(h.stats().clicks,0,mode);
  if(mode==='send')assert.equal(h.data[JOB].continueIssued,true);
  else assert.equal(h.data[JOB].phase,'recheck');
 }
});

test('跨页未发送的继续只接受已校验的相同构建与确切存档；已发送照常只查入包',async()=>{
 let pending;const first=harness({onWrite:v=>{if(v[JOB]?.phase==='settle'&&v[JOB]?.continueIssued===false)pending=structuredClone(v[JOB]);}});
 await first.runTick();assert.equal(pending.attemptBuild,'fixture-build');
 for(const mode of ['same','missing','changed','sent']){
  const copy=structuredClone(pending);if(mode==='missing')delete copy.attemptBuild;if(mode==='sent')copy.continueIssued=true;
  const h=harness({job:copy,title:mode!=='sent'});h.c.PCG_RAID_POOL.verify=async()=>mode==='same'?'fixture-build':'other-build';
  h.c.PCG_RAID_POOL.identity=()=>mode==='same'?'fixture-build':'other-build';
  if(mode==='sent'){h.finishCapture();h.save().lastTick=100001;}
  await h.runTick();assert.equal(h.stats().clicks,mode==='same'?1:0,mode);
  if(mode==='sent')assert.equal(h.data[JOB],null);
  else if(mode!=='same')assert.equal(h.data[JOB].phase,'recheck');
 }
});

test('离线模拟途中发现新构建立即取消旧计算，保留任务且不误报存档冲突',async()=>{
 const h=harness();let reject,cancelled=0,build='fixture-build';
 h.c.PCG_RAID_POOL={verify:async()=> 'fixture-build',identity:()=> build,pool:async()=>[{task:()=>new Promise((_,r)=>{reject=r;})}],disposePool(){cancelled++;reject?.(Error('模拟已停止'));}};
 const pending=h.c.PCG_OFFLINE_AUTO_V2_API.tick();
 for(let n=0;n<20&&!reject;n++)await h.advance();
 assert.equal(typeof reject,'function');build='new-build';h.intervals.at(-1).fn();
 await pending;assert.ok(cancelled>0);assert.equal(h.data[JOB].phase,'recheck');assert.notEqual(h.data[JOB].conflict,true);
 assert.match(h.data[JOB].error,/构建已变化/);assert.equal(h.stats().clicks,0);
});

test('标题先出现、原生离开存档稍后到达：不停止扫荡、不重复刷新，按新快照预测一次',async()=>{
  const h=harness({job:{tick:99000}, onTimer(now,c,s){if(now>=101400&&s.lastTick===99000)s.lastTick=100400;}});
  await h.runTick();
  assert.equal(h.tasks.filter(t=>t.name==='away').length,1);
  assert.deepEqual(h.stats(),{reloads:0,replacements:0,clicks:1});
  assert.equal(h.data[JOB],null);
});
test('离开存档迟到期间不猜结果：迟迟未落盘可重核，目标变化或冲突不继续',async()=>{
  for(const mode of ['late','wrong','conflict','backwards']){
    let h; h=harness({job:{tick:99000},onTimer(now,c,s){
      if(now<101000)return;
      if(mode==='wrong'){s.adv.event.date='other';s.lastTick=100400;}
      if(mode==='conflict')h.setConflict(true);
      if(mode==='backwards')s.lastTick=98000;
    }});
    await h.runTick();
    assert.equal(h.stats().clicks,0);assert.equal(h.stats().reloads,0);assert.equal(h.tasks.length,0);
    if(mode==='late'){assert.equal(h.data[JOB].phase,'recheck');assert.equal(h.data[JOB].roll,undefined);
      assert.equal(h.get('#resume').hidden,false);assert.match(h.get('#error').textContent,/存档时间/);}
    if(mode==='wrong'||mode==='backwards')assert.equal(h.data[JOB].phase,'failed');
    if(mode==='conflict')assert.equal(h.data[JOB].conflict,true);
  }
});

test('自动离线阶段明确区分倒计时与实际核对，预测尚未捕获不显示成功或旧倒计时',async()=>{
  const h=harness({stage:2,ms:1000});await h.runTick();
  assert.equal(h.stats().clicks,1);assert.equal(h.get('#time').hidden,true);
  assert.equal(h.get('#bar').hidden,true);assert.equal(h.get('#phase').textContent,'仍在原捕获战');
  assert.match(h.get('#status').textContent,/仍在战斗/);assert.doesNotMatch(h.get('#status').textContent,/已捕获/);
  h.elapse(3500);await h.runTick();assert.equal(h.data[JOB].phase,'recheck');
  assert.equal(h.get('#phase').textContent,'待重新核对');assert.equal(h.get('#time').hidden,true);
  assert.equal(h.get('#resume').hidden,false);assert.equal(h.stats().reloads,0);
  h.save().lastTick=h.c.Date.now();h.finishCapture(); // 同日实际捕获凭证出现后才允许自动核实
  h.save().raids={done:{'kanto|2026-12-22':h.c.Date.now()},doneBoss:{'kanto|2026-12-22':132}};
  await h.runTick();assert.equal(h.data[JOB],null);assert.equal(h.stats().clicks,1);
});

test('SOLO 普通神兽：原生入包来源与 tries 证明可完成扫荡，不依赖竞技榜 zoneWins',async()=>{
  const t={kind:'zone',id:150,foe:150,normal:true},job={id:150,foe:150,normal:true,target:t};
  const h=harness({job,stage:2,afterClick:s=>{
    s.mons=[{uid:'new-native',id:150,shiny:false,caughtAt:s.lastTick,where:'Caverne Azurée',tries:116}];
    s.stats.caught=1;s.dex={150:{n:1}};delete s.legTries;return s;
  }});
  const origin={...h.save(),adv:{zone:{id:150,foe:150,level:100},node:0,nodes:[{type:'static',zone:150,id:150,name:'Caverne Azurée'}]},mons:[],stats:{caught:0},dex:{}};
  h.setSave(origin);let captured=0;h.c.PCG_LEGEND_SWEEP_API={captured:async()=>{captured++}};
  await h.runTick();assert.equal(h.stats().clicks,1);assert.equal(h.stats().reloads,0);
  assert.equal(captured,1);assert.equal(h.data[JOB],null);assert.equal(h.data['pcg.offlineAutoReceipt.v1'].normalUid,'new-native');
});

test('SOLO 无竞技榜并非放宽成功证据：原生准确新 UID、tries、地点与时间全部满足才认定',()=>{
  const api=require('../offline-preferences.js'),target={kind:'zone',id:150,foe:150,normal:true};
  const pre={lastTick:99000,mons:[{id:150,uid:'old'}],stats:{caught:10},adv:{zone:{id:150,foe:150},nodes:[{type:'static',zone:150,id:150,name:'Caverne Azurée'}]}};
  const job={target,tick:99000,normalEvidence:api.normalCaptureBaseline({target},pre)};
  assert.ok(job.normalEvidence);
  const mon={id:150,uid:'new',shiny:false,caughtAt:100000,where:'Caverne Azurée',tries:116};
  const good={lastTick:100010,mons:[mon],dex:{150:{n:1}},stats:{caught:11},legTries:{}};
  assert.deepEqual(api.normalCaptureReceipt(job,good),{uid:'new',caughtAt:100000});
  for(const bad of [
    {...good,mons:[{...mon,uid:'old'}]},{...good,mons:[{...mon,caughtAt:98000}]},
    {...good,mons:[{...mon,tries:0}]},{...good,mons:[{...mon,where:'other'}]},
    {...good,mons:[{...mon,ot:'friend'}]},{...good,mons:[{...mon,egg:true}]},
    {...good,mons:[{...mon,lent:true}]},{...good,mons:[{...mon,orig:{how:'trade'}}]},
    {...good,mons:[mon,mon]},{...good,stats:{caught:10}},{...good,legTries:{150:1}},
    {...good,dex:{}},{...good,lastTick:90000}
  ])assert.equal(api.normalCaptureReceipt(job,bad),null,JSON.stringify(bad));
  assert.equal(api.normalCaptureReceipt({...job,normalEvidence:null},good),null);
  assert.equal(api.normalCaptureBaseline({target},{...pre,adv:{...pre.adv,nodes:[]}}),null);
});
