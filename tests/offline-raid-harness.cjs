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
      return name === 'away' ? { ms: Object.hasOwn(options,'ms') ? options.ms : 1000, checkedMs: options.checkedMs, span: options.span??3600000, attempts:options.attempts, sequence:options.sequence } : options.stage ?? 3;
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
module.exports={harness,JOB,CFG,script,flush};
