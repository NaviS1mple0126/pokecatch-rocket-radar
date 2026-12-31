const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const queueKey = 'pcg.legendSweepQueue.v1';
const jobKey = 'pcg.offlineAutoJob.v2';
const cfgKey = 'pcg.offlineAutoCfg.v1';
const script = fs.readFileSync(path.join(__dirname, '../legend-sweep.js'), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
const items = [{ id: 380, foe: 380, normal: true }, { id: 381, foe: 381, chroma: true }];

function shared() {
  return { data: { [cfgKey]: { on: true,v:2,authScope:'17:42|all' } }, entered: [], lock: null,
    save: { trainer: { id: 42, since: 17 }, mons: [{ id: 1, uid: 'one' }], adv: {} } };
}
function page(shared, withEvents=false, coordinated=false) {
  const storageListeners=[];
  const timers = new Map();
  let serial = 0, alive = true;
  const storage = {
    get: async key => structuredClone(Object.fromEntries((Array.isArray(key)?key:[key]).map(k=>[k,shared.data[k]]))),
    set: async value => Object.assign(shared.data, structuredClone(value))
  };
  const context = { console: { log() {}, error() {} }, Date, crypto: webcrypto,
    setTimeout: fn => { timers.set(++serial, fn); return serial; }, clearTimeout: id => timers.delete(id),
    location: { origin: 'https://pokecatch-online.app', pathname: '/' },
    PCG_SAVE: { raw: () => JSON.stringify(shared.save), read: () => shared.save },
    PCG_RAID_POOL: {verify:async()=> 'fixture-build',identity:()=> 'fixture-build', pool: async () => [{ task: async () => ({ mons: shared.save.mons, bonus: {}, friends: [] }) }], disposePool() {} },
    PCG_WASM_ENGINE: { call: async () => ({ winRate: 1, team: [{ id: 1, boxIndex: 0 }] }) },
    PCG_LEGEND_TEAM_API: { applyAndEnter: async id => {
      shared.entered.push(id); shared.save.adv.zone = { id }; return { ok: true };
    } },
    localStorage: { getItem: () => JSON.stringify(shared.save) }, chrome: { storage: { local: storage } },
    PCG_OFFLINE_AUTO_V2_API: { busy: false, cfg: { on: true } },
    navigator: { locks: { request: async (name, options, run) => {
      if (shared.lock) return run(null);
      const lock = shared.lock = { name };
      try { return await run(lock); } finally { if (shared.lock === lock) shared.lock = null; }
    } } },
    document: { querySelectorAll: () => [] }
  };
  let coordinate=null,runtime=null;
  if(coordinated){
    shared.runtime??=require('./operation-port-fixture.cjs').runtime(storage);runtime=shared.runtime;context.chrome.runtime=runtime;
    const hash=require('../road-shiny.js').hash;
    context.PCG_ROAD_SHINY={hash};context.PCG_BERRIES={scope:s=>String(hash(s.trainer.since+':'+s.trainer.id))+'|all'};
    if(coordinated!=='late')context.PCG_OPERATION_CLIENT={verifiedScope:require('../operation-client.js').verifiedScope,create:(r,o)=>(coordinate=require('../operation-client.js').create(r??runtime,o))};
    context.PCG_NATIVE_NAVIGATION={liveScope:()=>shared.save.trainer.since+':'+shared.save.trainer.id+'|all'};
  }
  if(withEvents)context.chrome.storage.onChanged={addListener(fn){storageListeners.push(fn);}};
  vm.createContext(context);
  context.PCG_OFFLINE_PREFS=require('../offline-preferences.js');
  vm.runInContext(script, context);
  const api = context.PCG_LEGEND_SWEEP_API;
  return { context, api, storage, coordinate,runtime, change(value){for(const fn of storageListeners)fn({[queueKey]:{newValue:value}},'local');},
    close() { alive = false; timers.clear(); shared.lock = null;void coordinate?.cancel(); },
    async pumpUntil(check) {
      for (let i = 0; i < 100; i++) {
        await flush();
        if (check()) return;
        if (!alive) break;
        const timer = timers.entries().next().value;
        if (timer) { timers.delete(timer[0]); timer[1](); }
      }
      assert.ok(check(), '状态未按预期推进：' + JSON.stringify(shared.data[queueKey]));
    } };
}
function job(item, token) {
  return { id: item.id, foe: item.foe, target: { chroma: !!item.chroma }, sweepToken: token };
}
async function first(shared) {
  const p = page(shared);
  p.api.setSweepList(items);
  p.api.sweep(null, 75, 60000).catch(() => {});
  await p.pumpUntil(() => shared.entered.length === 1);
  const firstJob = job(items[0]);
  firstJob.sweepToken = await p.api.bindJob(firstJob);
  assert.ok(firstJob.sweepToken);
  return { p, firstJob };
}

test('两个目标跨页面恢复：第一只核实后仅进入第二只，重复结算不能再次推进', async () => {
  const s = shared();
  const { p: old, firstJob } = await first(s);
  old.close();
  const next = page(s);
  let finished = null;
  const run = next.api.resume(null).then(result => { finished = result; });
  await next.pumpUntil(() => next.api.sweeping);
  s.save.dex = { unrelated: { shiny: true } };
  await next.pumpUntil(() => s.data[queueKey].phase === 'waiting');
  assert.deepEqual(s.entered, [380], '普通图鉴变化不能视为第一只已捕获');
  assert.equal(await next.api.captured({ ...firstJob, foe: 999 }), false);
  assert.equal(await next.api.captured({ ...firstJob, sweepToken: 'other' }), false);
  assert.equal(await next.api.captured(firstJob), true);
  s.save.adv.zone = null;
  await next.pumpUntil(() => s.entered.length === 2);
  assert.deepEqual(s.entered, [380, 381]);
  assert.equal(await next.api.captured(firstJob), false, '旧目标重复结算不能跳过第二只');
  assert.equal(await next.api.captureCommitted(firstJob), true);
  const secondJob = job(items[1]);
  secondJob.sweepToken = await next.api.bindJob(secondJob);
  assert.equal(await next.api.captured(secondJob), true);
  s.save.adv.zone = null;
  await next.pumpUntil(() => finished);
  await run;
  assert.equal(finished.done, 2);
  assert.equal(s.data[queueKey].phase, 'completed');
  assert.equal(await next.api.resume(null), null);
  next.close();
});

test('临时禁招只在提高胜率时执行，跨刷新保留到结算，停止也能恢复且不会误动其他账号', async () => {
  for (const mode of ['caught', 'stop', 'equal', 'failed', 'other']) {
    const s = shared(), events = [];
    const open = () => {
      const p = page(s);
      p.context.PCG_WASM_ENGINE.call = async () => ({ winRate: 0.8, baseRate: mode === 'equal' ? 0.8 : 0.6,
        team: [{ id: 1, boxIndex: 0, extraBan: ['sleep-powder'] }] });
      p.context.PCG_LEGEND_TEAM_API.syncMoves = async (changes, restoring) => {
        events.push([restoring, changes[0].keys[0]]);
        if (!restoring && mode === 'failed') throw Error('原生面板未确认');
      };
      return p;
    };
    const old = open();
    old.api.setSweepList([items[0]]);
    const run = old.api.sweep(null, 75, 60000, { autoBan: true });
    if (mode === 'failed') {
      assert.equal((await run).skipped, 1);
      assert.equal(s.entered.length, 0);
    } else {
      await old.pumpUntil(() => s.entered.length === 1);
      const active = job(items[0]);
      active.sweepToken = await old.api.bindJob(active);
      assert.equal(events.length, mode === 'equal' ? 0 : 1);
      if (mode === 'stop' || mode === 'equal') {
        await old.api.stop();
        await old.pumpUntil(() => !old.api.sweeping);
        await run;
      } else {
        old.close();
        const next = open();
        assert.equal(events.length, 1);
        if (mode === 'other') {
          s.save.trainer.id++;
          assert.equal(await next.api.resume(null), null);
          assert.equal(events.length, 1);
          continue;
        }
        assert.equal(await next.api.captured(active), true);
        s.save.adv.zone = null;
        assert.equal((await next.api.resume(null)).done, 1);
      }
    }
    assert.deepEqual(events, mode === 'equal' ? [] : [[false, 'sleep-powder'], [true, 'sleep-powder']]);
    assert.equal(s.data[queueKey].bans, undefined);
  }
});

test('重抽刷新只恢复当前目标，停止后刷新不再恢复旧队列', async () => {
  const s = shared();
  const { p: old } = await first(s);
  old.close();
  const retry = page(s);
  retry.api.resume(null).catch(() => {});
  await retry.pumpUntil(() => retry.api.sweeping);
  assert.equal(s.data[queueKey].index, 0);
  assert.deepEqual(s.entered, [380]);
  await retry.api.stop();
  await retry.pumpUntil(() => !retry.api.sweeping);
  retry.close();
  const afterStop = page(s);
  assert.equal(await afterStop.api.resume(null), null);
  assert.deepEqual(s.entered, [380]);
  afterStop.close();
});

test('账号切换或关闭自动抓取后，旧队列不能恢复', async () => {
  for (const mode of ['account', 'disabled']) {
    const s = shared();
    const { p } = await first(s);
    p.close();
    if (mode === 'account') s.save.trainer.id++;
    else s.data[cfgKey].on = false;
    const next = page(s);
    assert.equal(await next.api.resume(null), null);
    assert.equal(s.data[queueKey].phase, mode==='account'?'waiting':'stopped');
    assert.deepEqual(s.entered, [380]);
    next.close();
  }
});

test('同一队列多页面互斥，副页面不能另起一轮', async () => {
  const s = shared();
  const { p } = await first(s);
  const other = page(s);
  const result = await other.api.resume(null);
  assert.equal(result.ok, false);
  assert.match(result.reason, /其他页面/);
  assert.deepEqual(s.entered, [380]);
  other.close();
  p.close();
});

test('自动版恢复结算阶段时，先交接队列再清单目标任务，未知结果保留队列', async () => {
  for (const stage of [3, 0]) {
    const s = shared();
    const { p: old, firstJob } = await first(s);
    old.close();
    const p = page(s), calls = [];
    Object.assign(firstJob, { phase: 'settle', owner: JSON.stringify([42, 17]), tick: 1, name: '测试', limit: 5 });
    s.data[jobKey] = firstJob;
    s.save.lastTick = 2;
    s.save.adv.zone = null;
    firstJob.target = { kind: 'zone', id: 380, foe: 380, normal: true };
    if (stage === 3) { s.save.zoneWins = { 380: { at: 2 } }; s.save.dex = { 380: true }; }
    const originalCaptured = p.api.captured;
    p.api.captured = async j => { calls.push('captured'); return originalCaptured(j); };
    const originalSet = p.storage.set;
    p.storage.set = async value => { if (value[jobKey] === null) calls.push('clear'); return originalSet(value); };
    const elements = new Map();
    p.context.document.createElement = () => ({ style: {}, isConnected: true, remove() {}, attachShadow: () => ({
      innerHTML: '', querySelector: id => {
        if (!elements.has(id)) elements.set(id, { hidden: true, textContent: '', innerHTML: '' });
        return elements.get(id);
      }
    }) });
    p.context.document.documentElement = { appendChild() {} };
    p.context.document.querySelector = selector => selector.includes('button[data-screen]') ? {} : null;
    p.context.PCG_RAID_POOL = {verify:async()=> 'fixture-build',identity:()=> 'fixture-build', pool: async () => [{ task: async () => stage }], disposePool() {} };
    p.context.setInterval = () => {};
    p.context.CustomEvent = class {};
    p.context.dispatchEvent = () => {};
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../offline-auto-v2.js'), 'utf8'), p.context);
    let done = false;
    const run = p.context.PCG_OFFLINE_AUTO_V2_API.tick().then(() => { done = true; });
    await p.pumpUntil(() => done);
    await run;
    if (stage === 3) assert.equal(s.data[jobKey], null);
    else { assert.equal(s.data[jobKey].phase, 'settle'); assert.match(s.data[jobKey].error, /未核实确切捕获/); }
    if (stage === 3) {
      assert.deepEqual(calls.slice(0, 2), ['captured', 'clear']);
      assert.equal(s.data[queueKey].index, 1);
    } else {
      assert.equal(s.data[queueKey].phase, 'waiting');
      assert.equal(s.data[queueKey].index, 0);
    }
    p.close();
  }
});

test('扫荡等待捕获时出现存档冲突：明确显示暂停、不跳过、不进入下一只，处理后续接', async () => {
  const s = shared(), p = page(s), messages = [];
  let conflict = false;
  p.context.document.querySelectorAll = selector => selector === '.cl-modal' && conflict ? [{ getClientRects: () => [1] }] : [];
  p.api.setSweepList(items);
  const run = p.api.sweep(prog => messages.push(prog.status), 75, 60000);
  await p.pumpUntil(() => s.entered.length === 1);
  const active = job(items[0]); active.sweepToken = await p.api.bindJob(active);
  conflict = true;
  await p.pumpUntil(() => messages.some(m => m.includes('存档冲突')));
  assert.equal(s.data[queueKey].index, 0);
  assert.deepEqual(s.entered, [380]);
  conflict = false;
  assert.equal(await p.api.captured(active), true);
  s.save.adv.zone = null;
  await p.pumpUntil(() => s.entered.length === 2);
  await p.api.stop(); await p.pumpUntil(() => !p.api.sweeping); await run;
  p.close();
});

test('读取推荐时云存档冲突不跳过目标，编队期间冲突不会进入下一只', async () => {
  for (const stage of ['planning', 'entering']) {
    const s = shared(), p = page(s), messages = [];
    let conflict = false, calls = 0;
    p.context.document.querySelectorAll = selector => selector === '.cl-modal' && conflict ? [{ getClientRects: () => [1] }] : [];
    if (stage === 'planning') {
      const original = p.context.PCG_WASM_ENGINE.call;
      p.context.PCG_WASM_ENGINE.call = async (...args) => {
        if (++calls === 1) conflict = true;
        return original(...args);
      };
    } else {
      p.context.PCG_LEGEND_TEAM_API.applyAndEnter = async (id, team, uids, opts) => {
        conflict = true;
        assert.equal(opts.valid(), false);
        return { ok: false, reason: '编队状态已变化' };
      };
    }
    p.api.setSweepList(items);
    let failure;
    const run = p.api.sweep(prog => messages.push(prog.status), 75, 60000).catch(err => { failure = err; });
    if (stage === 'planning') {
      await p.pumpUntil(() => messages.some(m => m.includes('存档冲突')));
      assert.equal(s.data[queueKey].index, 0);
      assert.deepEqual(s.entered, []);
      conflict = false;
      await p.pumpUntil(() => s.entered.length === 1);
      assert.deepEqual(s.entered, [380]);
      await p.api.stop(); await p.pumpUntil(() => !p.api.sweeping);
    } else {
      await p.pumpUntil(() => failure);
      assert.match(failure.message, /存档冲突/);
      assert.equal(s.data[queueKey].phase, 'stopped');
      assert.equal(s.data[queueKey].index, 0);
      assert.equal(s.data[queueKey].skipped, 0);
      assert.deepEqual(s.entered, []);
    }
    await run; p.close();
  }
});

test('空闲扫荡只需一次队列读取；其他标签页更新队列后立即恢复检测',async()=>{
 const s=shared(),p=page(s,true),get=p.storage.get;let reads=0;
 p.storage.get=async key=>{if(key===queueKey)reads++;return get(key);};
 assert.equal(await p.api.resume(null),null);assert.equal(p.api.restoreIdle,true);
 for(let i=0;i<30;i++)assert.equal(await p.api.resume(null),null);
 assert.equal(reads,1);
 const stored={v:1,token:'fresh',owner:JSON.stringify([42,17,null]),url:'https://pokecatch-online.app/',list:[items[0]],index:0,done:0,skipped:0,phase:'ready',winRate:75,cutMs:60000};
 s.data[queueKey]=stored;p.change(stored);assert.equal(p.api.restoreIdle,false);
 const run=p.api.resume(null);await p.pumpUntil(()=>s.entered.length===1);assert.deepEqual(s.entered,[380]);
 await p.api.stop();await p.pumpUntil(()=>!p.api.sweeping);await run;
 assert.equal(await p.api.resume(null),null);assert.equal(p.api.restoreIdle,true);p.close();
});

test('扫荡实际进图前持久队列、共同账号锁；交接离线捕获时释放锁且保持队列屏障',async()=>{
 const s=shared(),p=page(s,false,true),scope='17:42|all',make=require('../operation-client.js').create;
 const candy=make(p.runtime,{module:'candy'}),offline=make(p.runtime,{module:'offline'});
 let permit,entered;
 const start=new Promise(r=>entered=r);
 p.context.PCG_LEGEND_TEAM_API.applyAndEnter=async id=>{
  assert.equal(s.data[queueKey].phase,'entering');assert.equal((await candy.run(scope,()=>assert.fail('同账号不能在配队时喂糖'))).acquired,false);
  entered();await new Promise(r=>permit=r);s.entered.push(id);s.save.adv.zone={id};return {ok:true};
 };
 p.api.setSweepList([items[0]]);const running=p.api.sweep(null,75,60000);await start;permit();await p.pumpUntil(()=>s.entered.length===1);await flush();
 assert.equal((await candy.run(scope,()=>assert.fail('扫荡结算前不能插入'))).acquired,false);
 const job0=job(items[0]);
 const done=await offline.run(scope,async()=>{p.context.PCG_OFFLINE_AUTO_V2_API.ownsExecution=key=>offline.alive(key);
  job0.sweepToken=await p.api.bindJob(job0);assert.ok(job0.sweepToken);s.data[jobKey]={...job0};assert.equal(await p.api.captured(job0),true);s.data[jobKey]=null;s.save.adv.zone=null;return true;});
 assert.equal(done.acquired,true,JSON.stringify(done));await p.pumpUntil(()=>!p.api.sweeping);
 assert.equal((await running).done,1);assert.equal(s.data[queueKey].phase,'completed');
 assert.equal((await candy.run(scope,()=>true)).value,true);
});
test('扫荡准备期间后台断开，队员动作失去授权，不推进下一只或擦除当前队列',async()=>{
 const s=shared(),p=page(s,false,true);
 p.context.PCG_LEGEND_TEAM_API.applyAndEnter=async(id,team,want,opts)=>{assert.equal(opts.valid(),true);void p.coordinate.cancel();await flush();assert.equal(opts.valid(),false);throw Error('原生结果待核实');};
 p.api.setSweepList(items);const r=await p.api.sweep(null,75,60000).catch(e=>e);
 assert.match(r.message,/待核实/);assert.deepEqual(s.entered,[]);assert.equal(s.data[queueKey].index,0);
 assert.ok(['entering','stopped'].includes(s.data[queueKey].phase));
});

test('扫荡脚本先载入而协调器后就绪时可重新绑定，仍经过后台原账号锁',async()=>{
 const s=shared(),p=page(s,false,'late'),module=require('../operation-client.js');
 p.context.PCG_OPERATION_CLIENT={verifiedScope:module.verifiedScope,create:(r,o)=>module.create(r??p.runtime,o)};
 p.api.setSweepList([items[0]]);const running=p.api.sweep(null,75,60000);
 await p.pumpUntil(()=>s.entered.length===1);assert.deepEqual(s.entered,[380]);
 const other=module.create(p.runtime,{module:'candy'});
 assert.equal((await other.run('17:42|all',()=>assert.fail('扫荡队列仍在运行'))).acquired,false);
 await p.api.stop();await p.pumpUntil(()=>!p.api.sweeping);await running;p.close();
});

test('停止中断等待，不必再推进500ms轮询；重复停止共享关闭过程',async()=>{
 const s=shared(),p=page(s,false,true);p.api.setSweepList(items);
 const work=p.api.sweep(null,75,60000);await p.pumpUntil(()=>s.entered.length===1);await flush();
 await Promise.all([p.api.stop(),p.api.stop()]);const result=await work;
 assert.equal(result.stopped,true);assert.equal(s.data[queueKey].phase,'stopped');assert.deepEqual(s.entered,[380]);p.close();
});
test('停止先于恢复的异步队列读取返回，旧恢复不进图、不重开',async()=>{
 const s=shared(),p=page(s);s.data[queueKey]={v:1,token:'one',owner:'[42,17,null]',url:'https://pokecatch-online.app/',phase:'ready',index:0,done:0,skipped:0,list:items,winRate:75};
 const get=p.storage.get.bind(p.storage);let resume;const before=structuredClone(s.data[queueKey]);
 p.storage.get=key=>{if(key===queueKey&&!resume)return new Promise(r=>{resume=()=>r({[queueKey]:before});});return get(key);};
 const work=p.api.resume();await p.api.stop();resume();assert.equal(await work,null);
 assert.equal(s.data[queueKey].phase,'stopped');assert.deepEqual(s.entered,[]);p.close();
});

test('没有绑定账号的旧开启配置不能创建新扫荡；其他账号授权不借给已存队列',async()=>{
 const s=shared(),p=page(s,false,true);s.data[cfgKey]={on:true};
 p.api.setSweepList(items);const invalid=await p.api.sweep(null,75,60000);
 assert.equal(invalid.ok,false);assert.match(invalid.reason,/授权/);assert.deepEqual(s.entered,[]);
 s.data[queueKey]={v:1,token:'t',owner:p.context.PCG_BERRIES.scope(s.save),url:'https://pokecatch-online.app/',list:items,index:0,phase:'ready',winRate:75,cutMs:60000};
 const previous=structuredClone(s.data[queueKey]);s.data[cfgKey]={on:true,v:2,authScope:'99:10|all'};
 assert.equal(await p.api.resume(),null);assert.deepEqual(s.data[queueKey],previous);assert.deepEqual(s.entered,[]);
});

test('保持当前页：扫荡保留同一目标，释放锁，不进图、不计为跳过',async()=>{
  const s=shared(),p=page(s);p.context.PCG_PAGE_POLICY={strict:()=>true};
  p.api.setSweepList(items);
  const result=await p.api.sweep(null,75,60000);
  assert.equal(result.waiting,true); assert.equal(s.data[queueKey].index,0);assert.equal(s.data[queueKey].skipped,0);
  assert.equal(s.data[queueKey].phase,'ready'); assert.equal(s.lock,null);
  await p.api.resume(null); assert.deepEqual(s.entered,[]);p.close();
});

test('原生直达暂不可执行只保留当前队列、等待状态可停止且有限速',async()=>{
 const s=shared(),p=page(s,false,true);let calls=0;
 p.context.PCG_LEGEND_TEAM_API.applyAndEnter=async()=>{calls++;return {ok:false,waiting:true,reason:'等待玩家输入结束'};};
 p.api.setSweepList(items);const result=await p.api.sweep(null,75,60000);
 assert.equal(result.waiting,true);assert.equal(p.api.pending,true);assert.equal(p.api.restoreIdle,true);
 assert.equal(s.data[queueKey].index,0);assert.equal(s.data[queueKey].skipped,0);assert.equal(s.data[queueKey].phase,'ready');
 assert.equal(await p.api.resume(),null);assert.equal(calls,1);await p.api.stop();
 assert.equal(p.api.pending,false);assert.equal(s.data[queueKey].phase,'stopped');p.close();
});

test('固定 K 扫荡交接持久保留预约序号；结算不能接受其他 K',async()=>{
 const s=shared(),p=page(s);s.save.bossN=4;s.save.stats={throws:20};
 p.context.PCG_NATIVE_NAVIGATION={bossState:()=>({K:s.save.bossN,scope:'17:42|all'})};
 p.api.setSweepList([items[0]]);const run=p.api.sweep(null,75,60000,{preciseK:5}).catch(()=>{});
 await p.pumpUntil(()=>s.entered.length===1);
 const j=job(items[0]);j.sweepToken=await p.api.bindJob(j);assert.ok(j.sweepToken);assert.equal(j.preciseK,5);j.preciseThrows=20;
 s.save.bossN=6;s.save.stats.throws=22;assert.equal(await p.api.captured(j),false);
 s.save.bossN=5;s.save.stats.throws=21;assert.equal(await p.api.captured(j),true);
 s.save.adv.zone=null;s.data[jobKey]=null;await p.pumpUntil(()=>!p.api.sweeping);await run;
});

test('固定 K 垫刀期间旧扫荡入口和刷新恢复均不能抢占或写入队列',async()=>{
 const s=shared(),p=page(s);p.context.PCG_BOSS_PAD_ACTIVE=true;p.api.setSweepList(items);
 const r=await p.api.sweep(null,75,60000);assert.equal(r.ok,false);assert.match(r.reason,/垫刀运行中/);
 assert.equal(await p.api.resume(null),null);assert.equal(s.data[queueKey],undefined);assert.deepEqual(s.entered,[]);
 p.context.PCG_BOSS_PAD_ACTIVE=false;p.close();
});
