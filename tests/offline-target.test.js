const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { load, save, freeze, root } = require('./helpers.cjs');
const code = name => fs.readFileSync(path.join(root, name), 'utf8');
const ctx = load();
vm.runInContext(code('offline-target.js'), ctx);
const api = ctx.PCG_OFFLINE_TARGET;
const white = chroma => freeze(save({ adv: { chapter: 100, zone: { id: 64602, foe: 64602, elite: 5, chroma }, nodes: [] } }));
const legend = id => [150, 64602, 72001].includes(id);

test('异色焰白独立形态保留，挑战/捕获/普通精英等阶段明确区分且不改输入', () => {
  for (const [zone, stage] of [[{ chroma: 1, elite: 5 }, 'chromaChallenge'], [{ chroma: 2, elite: 5 }, 'chromaCapture'],
    [{ elite: 5 }, 'elite'], [{ mcap: true, elite: 1 }, 'megaCapture'], [{ mch: 'test' }, 'megaRaid'],
    [{ riddle: 'test' }, 'riddle'], [{}, 'legend']]) {
    const snapshot = freeze(save({ adv: { zone: { id: 64602, ...zone } } })), before = JSON.stringify(snapshot);
    const target = api.describe(snapshot);
    assert.equal(target.id, 64602); assert.equal(target.stage, stage);
    assert.equal(JSON.stringify(snapshot), before);
  }
  assert.equal(api.describe(save({ adv: { event: { id: 150, raid: true } } })).stage, 'raid');
  assert.equal(api.describe(save({ adv: { event: { id: 150 } } })).stage, 'event');
  assert.equal(api.describe(save()), null);
  assert.equal(api.describe(save({ adv: { zone: { id: 'bad' } } })), null);
  assert.match(ctx.PC_DATA[64602].n, /焰白/);
});

test('异色挑战退出回普通路线时保留目标失败说明，普通异色不能证明目标捕获', () => {
  const snapshot = white(1), observe = api.create(snapshot, snapshot, legend);
  observe.collect({ captures: [{ id: 164, shiny: true }] }, save(), 0, 60000);
  const result = observe.report();
  assert.equal(result.status, 'left'); assert.equal(result.captured, false);
  assert.equal(result.target.id, 64602);
  assert.match(api.statusText(result), /退出挑战区域.*挑战胜利不等于捕获/);
  assert.equal(observe.events[0].id, 164);
});

test('捕获阶段未成功、等待选择、区域变化和装载不一致分别报告', () => {
  const initial = white(2);
  const scenarios = [[initial, 'active'], [{ ...initial, adv: { ...initial.adv, pending: { type: 'gift' } } }, 'pending'],
    [white(1), 'stageChanged'], [save({ adv: { zone: { id: 150 } } }), 'changed'], [save(), 'left']];
  for (const [current, status] of scenarios) {
    const observe = api.create(initial, initial, legend);
    observe.collect({ captures: [] }, freeze(current), 1000, 2000);
    assert.equal(observe.report().status, status);
    assert.ok(api.statusText(observe.report()));
  }
  const mismatch = api.create(initial, save(), legend);
  mismatch.collect({ captures: [{ id: 64602, shiny: true }] }, save(), 0, 1000);
  assert.equal(mismatch.report().status, 'mismatch');
  assert.match(api.statusText(mismatch.report()), /装载后的目标或阶段与快照不一致/);
  assert.equal(api.create(save(), save(), legend).report().status, 'noTarget');
  assert.match(api.statusText(null), /没有特殊区域目标/);
});

test('焰白捕获及稍后的 legend 汇总只记录一次，异色信息保持正确', () => {
  const initial = white(2), observe = api.create(initial, initial, legend);
  const captures = [{ id: 64602, shiny: true }];
  observe.collect({ captures }, initial, 1000, 2000);
  observe.collect({ captures, legend: { id: 64602, caught: true } }, save(), 2000, 3000);
  assert.equal(observe.events.length, 1); assert.equal(observe.captures, 1);
  assert.equal(observe.report().status, 'captured');
  assert.equal(observe.events[0].shiny, true); assert.equal(observe.events[0].legend, true);
  const ordinary = api.create(initial, initial, legend);
  ordinary.collect({ captures: [{ id: 64602, shiny: false }] }, initial, 0, 1000);
  assert.equal(ordinary.report().captured, false, '普通形态同物种不证明异色目标已捕获');
});

test('补齐原生 raid 捕获汇总并去重，未知异色不冒充普通；挑战胜利不等于捕获', () => {
  const snapshot = freeze(save({ adv: { event: { id: 150, raid: true } } })), observe = api.create(snapshot, snapshot, legend);
  observe.collect({ captures: [], raid: { id: 150, caught: true } }, save({ mons: [{ id: 150, uid: 'new-raid-mon' }] }), 1000, 2000);
  observe.collect({ captures: [], raid: { id: 150, caught: true } }, save(), 2000, 3000);
  assert.equal(observe.captures, 1); assert.equal(observe.events.length, 1);
  assert.equal(observe.events[0].shiny, null); assert.equal(observe.report().status, 'captured');
  const challenge = api.create(white(1), white(1), legend);
  challenge.collect({ captures: [], legend: { id: 64602, caught: true } }, save(), 0, 1000);
  assert.equal(challenge.events.length, 0); assert.equal(challenge.report().captured, false);
  const noProof = api.create(snapshot, snapshot, legend);
  noProof.collect({ captures: [], raid: { id: 150, caught: true } }, save(), 1000, 2000);
  assert.equal(noProof.events.length, 0);
  assert.equal(noProof.report().status, 'completedUnconfirmed');
  assert.match(api.statusText(noProof.report()), /缺少目标成功入包证据/);
});

async function runtime(mode, fast = true) {
  const messages = [], parent = { postMessage: item => messages.push(item) }, handlers = [];
  Object.defineProperty(parent, 'document', { get() { throw Error('opaque'); } });
  const context = vm.createContext({ parent, location: { protocol: 'chrome-extension:' }, navigator: {}, setTimeout, clearTimeout,
    addEventListener: (type, fn) => handlers.push(fn), DOMParser: class {
      parseFromString() { return { querySelectorAll: () => [], body: { innerHTML: '' } }; }
    }, document: { body: {}, createElement: () => ({}), dispatchEvent() {} }, Event: class {} });
  context.window = context;
  context.PCG_OFFLINE_COMPAT = { PROTOCOL: 1, sourceWithoutStartup: value => value };
  vm.runInContext(code('offline-target.js'), context);
  vm.runInContext(code('sandbox/offline-runtime.js'), context);
  const fixture = `(() => {
    const mode=${JSON.stringify(mode)};
    const game={S:null,load(){this.S=JSON.parse(localStorage.getItem('gachamon-save-v1'));if(mode==='mismatch')this.S.adv.zone=null;},
      teamMons:()=>[{}],setClock(){},time:()=>Date.now(),isLegend:id=>[64602,150].includes(id)};
    const clock={skew:0};let tick=0;
    const sum={captures:[],battles:0,steps:0};
    const adventure={offline(duration){return {sum,done:false,progress:0,run(){
      tick++;sum.steps++;sum.battles++;
      if(tick===1){if(mode==='raid'){sum.raid={id:150,caught:true};game.S.mons=[{id:150,uid:'received'}];}
        else if(mode==='challenge')game.S.adv.zone=null;
        else if(mode==='captured'||mode==='mismatch')sum.captures.push({id:64602,shiny:true});
        else if(mode==='ordinary')sum.captures.push({id:164,shiny:true});}
      this.progress=Math.min(1,tick/3);if(tick>=3)this.done=true;
    }}}};
    const ns={Game:game,Adventure:adventure,Clock:clock,CONFIG:{OFFLINE_MAX_MS:28800000,OFFLINE_STEP_MS:1000}};
    new Proxy(Object.create(null),{get:(_,key)=>ns[key]});
  })();`;
  const snapshot = mode === 'raid' ? save({ adv: { event: { id: 150, raid: true }, nodes: [] } })
    : mode === 'challenge' ? white(1) : white(2);
  handlers[0]({ source: parent, data: { type: 'pcg-sim-start', token: mode, anchor: 1700000000000, duration: 3000,
    fast, save: snapshot, bundle: { version: 'app.123abc.js', compatibility: { protocol: 1 }, scripts: [fixture, ''] } } });
  await new Promise(resolve => setImmediate(resolve));
  const error = messages.find(row => row.type === 'pcg-sim-error');
  assert.equal(error, undefined, error?.message);
  return messages.find(row => row.type === 'pcg-sim-result')?.result;
}

test('真实沙盒脚本集成：快速停止识别团战/异色焰白，挑战/普通异色/装载不符不触发', async () => {
  for (const mode of ['raid', 'captured', 'challenge', 'ordinary', 'mismatch', 'active']) {
    const result = await runtime(mode);
    assert.ok(result, mode);
    assert.equal(result.steps, ['raid', 'captured'].includes(mode) ? 1 : 3, mode);
    assert.equal(result.target.status, ({ raid: 'captured', captured: 'captured', challenge: 'left',
      ordinary: 'active', mismatch: 'mismatch', active: 'active' })[mode]);
  }
  assert.equal((await runtime('captured', false)).steps, 3);
});

async function uiResult(snapshot, report, event = { id: 164, shiny: true, legend: false, from: 1000, to: 2000 }, hook) {
  const nodes = new Map(), listeners = [], frames = [], parent = { postMessage() {} };
  function element(tag) {
    const node = { children: [], dataset: {}, hidden: false, checked: true,
      setAttribute() {}, addEventListener(type, fn) { this[type] = fn; },
      append(...children) { this.children.push(...children); }, appendChild(child) { this.append(child); },
      prepend(child) { this.children.unshift(child); },
      replaceChildren(...children) { this.children = children; this.value = ''; },
      get textContent() { return this.value || this.children.map(child => child.textContent).join(' '); },
      set textContent(value) { this.children = []; this.value = value; },
      remove() {} };
    if (tag === 'iframe') { node.contentWindow = { postMessage(value) { node.message = value; } }; frames.push(node); }
    return node;
  }
  const document = { getElementById(id) { if (!nodes.has(id)) nodes.set(id, element('div')); return nodes.get(id); }, createElement: element };
  let serial = 0, prepared=0;
  const context = vm.createContext({ document, Date, parent, crypto: { randomUUID: () => String(++serial) },
    setTimeout: () => 0, clearTimeout() {}, addEventListener: (type, fn) => { if (type === 'message') listeners.push(fn); },
    AbortController, fetch() {}, PC_DATA: ctx.PC_DATA,
    PCG_OFFLINE_STATE: { ORIGINS: ['https://pokecatch-online.app'], context: () => ({ ready: true, duration: 3000 }),
      create: () => ({ valid: () => true, resume(){}, observe: () => ({ save: snapshot, ready: true, anchor: 1700000000000, generation: 1 }) }) },
    PCG_OFFLINE_ENGINE: { prepare: async () => {prepared++;return { version: 'app.123abc.js' };}, probe: async () => {} }
  });
  context.window = context;
  for (const name of ['offline-target.js', 'offline-estimates.js', 'offline-ui.js']) vm.runInContext(code(name), context);
  const build={app:'https://pokecatch-online.app/bundle/app.0123456789.js',vendor:'https://pokecatch-online.app/bundle/vendor-supabase.1234567890.js'};
  const observe = (overrides={}) => listeners[0]({source:parent,origin:'https://pokecatch-online.app',data:{type:'pcg-offline-snapshot',origin:'https://pokecatch-online.app',raw:'{}',build,open:false,...overrides}});
  observe();
  await new Promise(resolve => setImmediate(resolve));
  for (const frame of frames) {
    frame.load();
    const result = { events: event ? [event] : [], elapsed: 3000, duration: 3000, done: true,
      steps: 3, battles: 3, captures: event ? 1 : 0, target: report };
    listeners[0]({ source: frame.contentWindow, origin: 'null', data: { type: 'pcg-sim-result', token: frame.message.token, result } });
  }
  if(hook)await hook({nodes,observe,build,count:()=>prepared,frames});
  return nodes;
}

test('观察窗集成：普通异色存在时仍显示焰白未捕获及逐副本退出说明，不提供错误重进建议', async () => {
  const snapshot = white(1), observe = api.create(snapshot, snapshot, legend);
  observe.collect({ captures: [] }, save(), 0, 1000);
  const nodes = await uiResult(snapshot, observe.report());
  assert.match(nodes.get('target').textContent, /焰白酋雷姆.*异色挑战阶段/);
  assert.match(nodes.get('target').textContent, /副本 1.*退出挑战区域.*副本 2/);
  assert.match(nodes.get('results').textContent, /两份副本均未记录到神兽成功捕获/);
  assert.doesNotMatch(nodes.get('results').textContent, /之后手动重进/);
});

test('观察窗集成：阶段不符抑制建议，正常捕获保留时间范围，缺目标时说明普通路线', async () => {
  const snapshot = white(2), mismatch = api.create(snapshot, save(), legend).report();
  const event = { id: 64602, legend: true, shiny: true, from: 1000, to: 2000 };
  const invalid = await uiResult(snapshot, mismatch, event);
  assert.match(invalid.get('target').textContent, /不一致/);
  assert.doesNotMatch(invalid.get('results').textContent, /之后手动重进/);
  const observe = api.create(snapshot, snapshot, legend);
  observe.collect({ captures: [{ id: 64602, shiny: true }] }, save(), 1000, 2000);
  const good = await uiResult(snapshot, observe.report(), event);
  assert.match(good.get('target').textContent, /目标捕获成功/);
  assert.match(good.get('results').textContent, /异色神兽.*焰白.*之后手动重进/);
  const unrelated = await uiResult(snapshot, observe.report(), { id: 164, shiny: true, legend: false, from: 1000, to: 2000 });
  assert.doesNotMatch(unrelated.get('results').textContent, /之后手动重进/);
  const empty = await uiResult(save(), api.create(save(), save(), legend).report(), null);
  assert.match(empty.get('target').textContent, /普通野外路线/);
});

test('独立窗来源关闭后重算使用已核实构建；构建证据消失立即清除旧结果',async()=>{
  const snapshot=white(2), report=api.create(snapshot,snapshot,legend).report();
  await uiResult(snapshot,report,undefined,async({nodes,observe,frames,count})=>{
    assert.equal(count(),1); assert.equal(frames.length,2);
    nodes.get('retry').onclick();observe();await new Promise(resolve=>setImmediate(resolve));
    assert.equal(count(),1,'不能用新 boot 替代已核实的原构建');
    assert.equal(frames.length,4);
    observe({build:null});await new Promise(resolve=>setImmediate(resolve));
    assert.match(nodes.get('status').textContent,/未核实来源构建/);
    assert.equal(nodes.get('results').children.length,0);
  });
});
