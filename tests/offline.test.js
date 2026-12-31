const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { load, save, freeze, root } = require('./helpers.cjs');
function offline(extra = {}) {
  const ctx = load({ URL, ...extra });
  for (const file of ['offline-state.js', 'sandbox/offline-compat.js', 'offline-engine.js', 'offline-estimates.js']) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx);
  return ctx;
}

test('关闭游戏且本地完整快照稳定15秒才可预测，任何字段变化失效', () => {
  const ctx = offline(), state = ctx.PCG_OFFLINE_STATE.create(), now = 1800000000000;
  const raw = JSON.stringify(save({ lastTick: now - 60000 }));
  assert.equal(state.observe(raw, true, now).ready, false);
  assert.equal(state.observe(raw, false, now + 14999).ready, false);
  const ready = state.observe(raw, false, now + 15000);
  assert.equal(ready.ready, true);
  const next = state.observe(raw.replace('"wildN":100', '"wildN":101'), false, now + 16000);
  assert.equal(next.ready, false); assert.equal(state.valid(ready.generation), false);
  state.stop(); assert.equal(state.observe(next.raw, false, now + 60000).ready, false);
  state.resume(); assert.equal(state.observe(next.raw, false, now + 60001).ready, true);
});

test('副本剔除令牌且输入冻结不变，未知/未来锚点不能执行', () => {
  const ctx = offline(), snapshot = freeze(save({ lastTick: 1000, cloud: { token: 'secret' }, nested: { access_token: 'x', hp: 4 },
    items: { 'raid-token': 3, token: 2 }, stats: { session: 4 } }));
  const before = JSON.stringify(snapshot), result = ctx.PCG_OFFLINE_STATE.sanitize(snapshot);
  assert.equal(result.cloud, undefined); assert.equal(result.nested.access_token, undefined); assert.equal(result.nested.hp, 4);
  assert.equal(result.items['raid-token'], 3); assert.equal(result.items.token, 2); assert.equal(result.stats.session, 4);
  assert.equal(JSON.stringify(snapshot), before);
  const state = ctx.PCG_OFFLINE_STATE.create();
  assert.equal(state.observe('{}', false, 1000).ready, false);
  assert.equal(state.observe(JSON.stringify({ lastTick: 9999999 }), false, 1000).save, null);
});

const sourceStub = '(function(){function ro(u){const seed=g.awayDice(u);g.setAway();g.setClock();g.setDice();const captures=[];return seed}' +
  'a.Game={get S(){return s}};const x={captures:[],OFFLINE_MAX_MS:1000,get progress(){return 1},run(){}};' +
  'a.Adventure={ensure:e,offline:ro}}(),a.App={refresh:r,get current(){return x}},at()}()})();';

test('自动发现不同构建号，只匿名下载限定静态资源；接口变化才停止', async () => {
  const digest = value => require('node:crypto').createHash('sha256').update(value).digest('hex').slice(0,10);
  const ctx = offline({ crypto: require('node:crypto').webcrypto, TextDecoder }), calls = [];
  const origin='https://pokecatch-online.app', app=src=>origin+'/bundle/app.'+digest(src)+'.js', vendor=origin+'/bundle/vendor-supabase.'+digest('vendor')+'.js';
  const boot = (src=sourceStub) => 'window.BUILD="x";const n={vendor:["'+vendor+'"],js:"'+app(src)+'"},d=`<div id="app"></div>`;';
  const build = { app: app(sourceStub), vendor };
  const fetcher = async (url, options) => { calls.push({ url, options }); return { ok: true, text: async () => url.endsWith('boot.js') ? boot() : sourceStub, arrayBuffer: async()=>Buffer.from(url===vendor?'vendor':sourceStub) }; };
  const result = await ctx.PCG_OFFLINE_ENGINE.prepare(origin, fetcher, undefined, build);
  assert.equal(result.version, 'app.'+digest(sourceStub)+'.js'); assert.equal(calls.length, 3);
  assert.ok(calls.every(c => c.options.credentials === 'omit' && c.options.redirect === 'error'));
  await assert.rejects(ctx.PCG_OFFLINE_ENGINE.prepare('https://evil.example', fetcher, undefined, build), /来源/);
  await assert.rejects(ctx.PCG_OFFLINE_ENGINE.prepare(origin, fetcher), /实际游戏构建待核实/);
  const modified=sourceStub.replace('function ro(', 'function newOffline(').replace('offline:ro','offline:newOffline');
  const fetched=(script, manifest=boot(script))=>async url=>({ok:true,text:async()=>url.endsWith('boot.js')?manifest:script,arrayBuffer:async()=>Buffer.from(url===vendor?'vendor':script)});
  const changed=await ctx.PCG_OFFLINE_ENGINE.prepare(origin, fetched(modified), undefined, {...build,app:app(modified)});
  assert.equal(changed.version,'app.'+digest(modified)+'.js');assert.equal(changed.compatibility.protocol,1);
  await assert.rejects(ctx.PCG_OFFLINE_ENGINE.prepare(origin,fetched(modified),undefined,build),/模板与实际运行构建不一致/);
  await assert.rejects(ctx.PCG_OFFLINE_ENGINE.prepare(origin,fetched(modified,boot()),undefined,build),/SHA-256/);
  const broken=sourceStub.replace('offline:ro','offlineV2:ro');
  await assert.rejects(ctx.PCG_OFFLINE_ENGINE.prepare(origin,fetched(broken),undefined,{...build,app:app(broken)}),/离线接口结构不兼容/);
  await assert.rejects(ctx.PCG_OFFLINE_ENGINE.prepare(origin,fetched(sourceStub,boot().replace('vendor-supabase.'+digest('vendor')+'.js','../../private.js')),undefined,build),/资源清单/);
});

test('沙盒入口缺少隔离就立即失败，不能执行传入的游戏代码', async () => {
  const handlers = [], messages = []; let evaluated = false;
  const ctx = { Date, location: { protocol: 'https:' }, setTimeout, clearTimeout,
    addEventListener: (type, fn) => handlers.push(fn), parent: { document: {}, postMessage: m => messages.push(m) },
    eval: () => { evaluated = true; } };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'sandbox/offline-compat.js'), 'utf8'), ctx);
  vm.runInNewContext(fs.readFileSync(path.join(root, 'sandbox/offline-runtime.js'), 'utf8'), ctx);
  handlers[0]({ source: ctx.parent, data: { type: 'pcg-sim-start', token: 'job', anchor: 1000, duration: 28800000,
    bundle: { version: 'app.2c1dc664ea.js', compatibility: { protocol: 1 }, scripts: ['bad', sourceStub] }, save: {} } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(evaluated, false);
  assert.match(messages.find(m => m.type === 'pcg-sim-error').message, /沙盒/);
});

test('自动结构核对允许入口改名，只移除在线启动调用，缺少关键接口即停止', () => {
  const api = offline().PCG_OFFLINE_COMPAT;
  const changed = sourceStub.replace('function ro(', 'function newOffline(').replace('offline:ro', 'offline:newOffline').replace(',at()', ',bootGame()');
  assert.equal(api.inspect(changed).offline, 'newOffline');
  assert.equal(api.inspect(changed).bootstrap, 'bootGame');
  const isolated = api.sourceWithoutStartup(changed);
  assert.ok(isolated.includes('offline:newOffline')); assert.ok(!isolated.includes(',bootGame()'));
  for (const broken of [sourceStub.replace('.setDice(', '.other('), sourceStub.replace('offline:ro', 'online:ro'),
    sourceStub.replace('.App={refresh:', '.Other={refresh:'), sourceStub + 'extra()']) {
    assert.throws(() => api.inspect(broken), /不兼容/);
  }
});

function probeHarness() {
  const listeners = new Map(), timers = new Map(); let sent, removed = false, nextTimer = 0;
  const frame = { contentWindow: { postMessage: message => { sent = message; } }, setAttribute() {},
    addEventListener: (name, fn) => listeners.set('frame-' + name, fn), remove() { removed = true; } };
  const document = { createElement: () => frame, body: { appendChild: () => listeners.get('frame-load')() } };
  const ctx = offline({ document, crypto: { randomUUID: () => 'probe-unique' },
    addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name),
    setTimeout: fn => { const id = ++nextTimer; timers.set(id, fn); return id; }, clearTimeout: id => timers.delete(id) });
  const bundle = { version: 'app.123abc.js' };
  const receive = (changes = {}) => listeners.get('message')?.({ source: frame.contentWindow, origin: 'null',
    data: { type: 'pcg-sim-probe-ok', token: sent.token, version: bundle.version }, ...changes });
  return { ctx, bundle, receive, frame, timers, sent: () => sent, removed: () => removed };
}

test('合成沙盒自检严格校验来源、任务和版本，返回后销毁且不传真实存档', async () => {
  const h = probeHarness(), job = h.ctx.PCG_OFFLINE_ENGINE.probe(h.bundle);
  assert.equal(h.sent().type, 'pcg-sim-probe'); assert.equal(h.sent().save, undefined);
  h.receive({ source: {} }); h.receive({ origin: 'https://evil.example' });
  h.receive({ data: { type: 'pcg-sim-probe-ok', token: 'old', version: h.bundle.version } });
  assert.equal(h.removed(), false);
  h.receive(); const result = await job;
  assert.equal(result.checked, true); assert.equal(h.removed(), true); assert.equal(h.timers.size, 0);
});

test('自检失败、超时、版本不符与取消均销毁沙盒，不回退到真实游戏', async () => {
  for (const cause of ['error', 'timeout', 'version', 'abort']) {
    const h = probeHarness(), controller = new AbortController(), job = h.ctx.PCG_OFFLINE_ENGINE.probe(h.bundle, { signal: controller.signal });
    const rejected = assert.rejects(job, /不兼容|超时|不匹配|取消/);
    if (cause === 'abort') controller.abort();
    if (cause === 'timeout') Array.from(h.timers.values())[0]();
    if (cause === 'version') h.receive({ data: { type: 'pcg-sim-probe-ok', token: h.sent().token, version: 'app.bad.js' } });
    if (cause === 'error') h.receive({ data: { type: 'pcg-sim-error', token: h.sent().token, message: '接口不兼容' } });
    await rejected; assert.equal(h.removed(), true); assert.equal(h.timers.size, 0);
  }
});

test('扩展只增加三个游戏源静态读取权限，沙盒不能联网、同源或导航', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.deepEqual(manifest.permissions, ['storage', 'alarms', 'offscreen']);
  assert.equal(manifest.host_permissions.length, 5);
  assert.ok(!manifest.host_permissions.includes('https://api.github.com/*'));
  for (const source of require('../update-policy.js').SOURCES) {
    assert.ok(manifest.host_permissions.includes(new URL(source).origin + '/*'));
  }
  assert.match(manifest.content_security_policy.sandbox, /connect-src 'none'/);
  assert.ok(!/allow-same-origin|allow-forms|allow-top-navigation|https:/.test(manifest.content_security_policy.sandbox));
  const observer = manifest.content_scripts.find(entry => entry.js.includes('offline-observer.js'));
  assert.equal(observer.match_origin_as_fallback, true);
  assert.equal(observer.match_about_blank, true);
  assert.ok(fs.readFileSync(path.join(root, 'offline-ui.js'), 'utf8').includes("setAttribute('sandbox', 'allow-scripts')"));
});

test('每日规则必须匹配存档日期，跨日只读失效且保留3分钟日界余量', () => {
  const ctx = offline(), rules = ctx.PCG_OFFLINE_STATE, anchor = Date.parse('2026-12-19T21:00:00Z');
  const day = JSON.stringify({ v: 1, day: rules.dayKey(anchor), raids: {} });
  assert.equal(rules.context('', anchor, anchor).ready, false);
  const context = rules.context(day, anchor, anchor);
  assert.equal(context.ready, true); assert.equal(context.duration, 117 * 60000);
  assert.equal(rules.context(day, anchor, context.validUntil).ready, false);
  assert.equal(rules.context(JSON.stringify({ v: 1, day: '2026-12-18' }), anchor, anchor).ready, false);
  const state = rules.create(), raw = JSON.stringify(save({ lastTick: anchor }));
  const before = state.observe(raw, false, anchor, day);
  state.observe(raw, false, anchor + 1000, day + ' ');
  assert.equal(state.valid(before.generation), false);
});

test('巴黎夏令时日界分别支持23小时和25小时，不假设固定24小时', () => {
  const rules = offline().PCG_OFFLINE_STATE;
  for (const [start, hours] of [['2026-03-28T23:00:00Z', 23], ['2026-10-24T22:00:00Z', 25]]) {
    const anchor = Date.parse(start), result = rules.context(JSON.stringify({ v: 1, day: rules.dayKey(anchor) }), anchor, anchor);
    assert.equal(result.validUntil - anchor, hours * 3600000);
  }
});

test('独立副本差异汇总为观测区间，缺失事件不伪造成100%捕获率', () => {
  const ctx = offline(), first = freeze({ duration: 10000, elapsed: 10000, done: true, steps: 10, battles: 3, captures: 2,
    events: [{ id: 150, legend: true, shiny: false, from: 1000, to: 2000 }, { id: 25, legend: false, shiny: true, from: 3000, to: 4000 }] });
  const second = freeze({ duration: 10000, elapsed: 9000, done: false, steps: 9, battles: 2, captures: 1,
    events: [{ id: 150, legend: true, shiny: false, from: 2000, to: 5000 }] });
  const before = JSON.stringify([first, second]), result = ctx.PCG_OFFLINE_ESTIMATES.merge([first, second]);
  assert.equal(result.samples, 2); assert.equal(result.uncertain, true); assert.equal(result.done, false);
  const god = result.events.find(e => e.id === 150), shiny = result.events.find(e => e.id === 25);
  assert.equal(god.hits, 2); assert.equal(god.from, 1000); assert.equal(god.to, 5000); assert.equal(shiny.hits, 1);
  assert.equal(result.captures.min, 1); assert.equal(result.captures.max, 2); assert.equal(JSON.stringify([first, second]), before);
});

test('离线窗仅在初始空白页未挂载时使用备用文档，重复打开、关闭或导航均不干扰', () => {
  for (const mode of ['未挂载', '已挂载', '已跳转', '关闭']) {
    const timers = [], navigations = [];
    let count = 0;
    const popup = { closed: false, focus() {}, document: { body: { style: {} }, getElementById: () => mode === '已挂载' },
      location: { href: 'about:blank', replace: url => navigations.push(url) } };
    const chrome = { runtime: { getURL: file => 'chrome-extension://' + 'a'.repeat(32) + '/' + file } };
    const ctx = load({ Blob, chrome, URL: { createObjectURL: () => 'blob:local', revokeObjectURL() {} },
      setTimeout: fn => timers.push(fn), open(url, name) { count++; popup.name = name; return popup; } });
    assert.ok(ctx.PCG_OFFLINE_LAUNCHER.open());
    assert.ok(ctx.PCG_OFFLINE_LAUNCHER.open());
    assert.equal(count, 1);
    if (mode === '关闭') popup.closed = true;
    if (mode === '已跳转') popup.location.href = 'https://example.org/';
    timers.shift()();
    assert.deepEqual(navigations, mode === '未挂载' ? ['blob:local'] : []);
  }
});

test('备用页超过十秒未挂载时明确报错，已挂载或离开时不覆盖内容', () => {
  for (const mode of ['未挂载', '已挂载', '已离开']) {
    const timers = new Map(), body = { style: {} };
    const popup = { focus() {}, document: { body, getElementById: () => popup.mounted },
      location: { href: 'about:blank', replace(url) { this.href = url; } } };
    const chrome = { runtime: { getURL: file => 'chrome-extension://' + 'b'.repeat(32) + '/' + file } };
    const ctx = load({ Blob, chrome, URL: { createObjectURL: () => 'blob:owned', revokeObjectURL() {} },
      setTimeout: (fn, delay) => timers.set(delay, fn), open(url, name) { popup.name = name; return popup; } });
    ctx.PCG_OFFLINE_LAUNCHER.open();
    timers.get(1500)();
    assert.equal(popup.location.href, 'blob:owned');
    if (mode === '已离开') popup.location.href = 'blob:other';
    popup.mounted = mode === '已挂载';
    body.textContent = mode;
    timers.get(10000)();
    if (mode === '未挂载') assert.match(body.textContent, /启动失败.*重新加载/);
    else assert.equal(body.textContent, mode);
  }
});

test('备用脚本仅接受同源游戏开启的指定窗口，重复加载只启动一份观察器', () => {
  const source = fs.readFileSync(path.join(root, 'offline-observer.js'), 'utf8');
  const origin = 'https://pokecatch-online.app', target = 'chrome-extension://' + 'a'.repeat(32);
  for (const mode of ['合法', '错误来源', '不同源', '其他脚本', '无开启者', '其他窗口']) {
    const frames = [], timers = [], sent = [];
    const document = {
      currentScript: { src: (mode === '其他脚本' ? origin : target) + '/offline-observer.js' },
      body: { style: {}, replaceChildren() {}, appendChild(el) { if (el.contentWindow) frames.push(el); } },
      createElement(tag) {
        const el = { style: {}, addEventListener() {}, remove() {} };
        if (tag === 'iframe') el.contentWindow = { postMessage: (...args) => sent.push(args) };
        return el;
      },
      getElementById: id => frames.find(el => el.id === id)
    };
    const ctx = vm.createContext({ document, name: mode === '其他窗口' ? '' : 'pcg_offline_rocket_test',
      location: { protocol: 'blob:', origin: mode === '不同源' ? 'https://example.org' : origin },
      opener: mode === '无开启者' ? null : { location: { origin: mode === '错误来源' ? 'https://example.org' : origin } },
      PCG_OFFLINE_STATE: { ORIGINS: [origin], sourceBuild: () => ({app: origin+'/bundle/app.0123456789.js',vendor:origin+'/bundle/vendor-supabase.1234567890.js'}) }, PCG_SAVE: { raw: () => 'sample', publicDayRaw: () => 'day' },
      addEventListener(type, fn) { ctx.ready = fn; }, removeEventListener() {},
      setTimeout() {}, clearTimeout() {}, setInterval(fn) { timers.push(fn); } });
    ctx.window = ctx.top = ctx;
    vm.runInContext(source, ctx);
    vm.runInContext(source, ctx);
    assert.equal(timers.length, mode === '合法' ? 1 : 0);
    assert.equal(frames.length, timers.length);
    if (mode !== '合法') continue;
    const frame = frames[0], data = { type: 'pcg-offline-mounted' };
    assert.equal(frame.src, target + '/offline.html');
    ctx.ready({ origin, source: frame.contentWindow, data });
    ctx.ready({ origin: target, source: {}, data });
    assert.equal(frame.hidden, true);
    ctx.ready({ origin: target, source: frame.contentWindow, data });
    assert.equal(frame.hidden, false);
    ctx.opener.closed = true;
    timers[0]();
    assert.deepEqual(sent.map(([msg, to]) => [msg.open, to]), [[true, target], [false, target]]);
    assert.equal(sent[0][0].build.app,origin+'/bundle/app.0123456789.js');assert.equal(sent[1][0].build,sent[0][0].build);
  }
});

test('独立预测窗的重算和停止在长说明前，不需要滚入小内框', () => {
  const html = fs.readFileSync(path.join(root, 'offline.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'offline.css'), 'utf8');
  const actions = html.indexOf('<div class="actions">'), status = html.indexOf('id="status"');
  assert.ok(actions > html.indexOf('</header>') && actions < status, '矮窗首屏优先展示操作，不被状态长文挤下');
  assert.ok(html.indexOf('id="retry"') > actions && html.indexOf('id="stop"') < status);
  assert.match(css, /\.actions\s*\{[^}]*position:\s*sticky;[^}]*top:\s*0;/s);
  assert.doesNotMatch(css, /\.actions\s*\{[^}]*overflow(?:-y)?:\s*(?:auto|scroll|hidden)/s);
  assert.doesNotMatch(css, /(?:^|[},])\s*(?:body|main|#results)\s*\{[^}]*overflow(?:-y)?:\s*(?:auto|hidden|scroll)/s,
    '结果继续跟随整页滚动');
  for (const id of ['fast', 'retry', 'stop']) assert.equal((html.match(new RegExp('id="' + id + '"', 'g')) || []).length, 1);
  assert.match(html, /等待期间不要在其他标签或设备推进同一存档/);
  assert.match(html, /不保证真实结算必定捕获/);
  assert.match(css, /button\s*\{[^}]*color:\s*var\(--pc-paper\)/);
});

test('独立预测窗沿用主HUD黑红令牌并保留状态语义、焦点与动效降级', () => {
  const offline = fs.readFileSync(path.join(root, 'offline.css'), 'utf8');
  const hud = fs.readFileSync(path.join(root, 'hud.css'), 'utf8');
  const token = (source, name) => new RegExp('--pc-' + name + ':\\s*(#[a-f0-9]{6});', 'i').exec(source)?.[1];
  const palette = ['bg', 'ink', 'surface', 'subtle', 'text', 'paper', 'muted', 'red', 'red-soft', 'accent',
    'success', 'success-bg', 'warning', 'warning-bg', 'focus'];
  for (const name of palette) {
    assert.ok(token(offline, name), name);
    assert.equal(token(offline, name), token(hud, name), name + ' 须与主HUD一致');
  }
  const luminance = hex => {
    const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4);
    return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
  };
  const contrast = (a, b) => {
    const [lo, hi] = [luminance(token(offline, a)), luminance(token(offline, b))].sort((x, y) => x - y);
    return (hi + .05) / (lo + .05);
  };
  for (const [fg, bg] of [['text', 'bg'], ['text', 'surface'], ['text', 'red-soft'], ['text', 'warning-bg'],
    ['text', 'success-bg'], ['muted', 'bg'], ['muted', 'surface'], ['muted', 'subtle'], ['paper', 'ink'],
    ['paper', 'subtle'], ['paper', 'red'], ['paper', 'primary-start'], ['paper', 'primary-end'],
    ['warning', 'warning-bg'], ['success', 'success-bg']]) {
    assert.ok(contrast(fg, bg) >= 4.5, fg + '/' + bg + ' 对比度不足 4.5');
  }
  for (const bg of ['bg', 'surface', 'subtle', 'primary-start', 'primary-end']) assert.ok(contrast('focus', bg) >= 3, bg + ' 焦点不清楚');
  assert.match(offline, /color-scheme:\s*dark/); assert.doesNotMatch(offline, /color-scheme:\s*light/);
  assert.match(offline, /button:focus-visible, input:focus-visible\s*\{[^}]*var\(--pc-focus\)/);
  assert.match(offline, /input\s*\{[^}]*accent-color:\s*var\(--pc-red\)/);
  assert.match(offline, /\.target\[data-state="captured"\]\s*\{[^}]*var\(--pc-success-bg\)/);
  assert.match(offline, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?animation:\s*none/);
});

test('0.6.331 native terminal boot/catch is removed as a unit; other expressions are rejected',()=>{
  const api=offline().PCG_OFFLINE_COMPAT;
  const tail='t.App={refresh:L,refreshHeader:tt,show:ce,communityLine:dt,parade:Bt,get current(){return De}},Ea().catch(Lt)}()})();';
  const build=sourceStub.slice(0,sourceStub.lastIndexOf('.App=')).replace(/[$a-zA-Z_][$\w]*$/,'')+tail;
  assert.equal(api.inspect(build).bootstrap,'Ea');
  const isolated=api.sourceWithoutStartup(build);
  assert.ok(isolated.endsWith('get current(){return De}}}()})();'));assert.ok(!isolated.includes('Ea().catch'));
  for(const mutation of ['Ea(1).catch(Lt)','Ea().catch(Lt())','Ea().catch(a.b)','Ea().catch(Lt).finally(X)','other(),Ea().catch(Lt)','Ea().catch(Lt),go()']){
    assert.throws(()=>api.inspect(build.replace('Ea().catch(Lt)',mutation)),/不兼容/);
  }
  assert.throws(()=>api.inspect(build.replace('parade:Bt','parade:Bt()')),/不兼容/);
  // 0.6.40 新增 App.heart 只读导出，不能放宽在线启动表达式或接受其他额外导出。
  const next=build.replace('parade:Bt,','parade:Bt,heart:H,');
  assert.equal(api.inspect(next).bootstrap,'Ea');
  assert.ok(api.sourceWithoutStartup(next).endsWith('heart:H,get current(){return De}}}()})();'));
  assert.throws(()=>api.inspect(next.replace('heart:H','heart:H()')),/不兼容/);
  assert.throws(()=>api.inspect(next.replace('heart:H','other:H')),/不兼容/);
});

test('手动来源构建只接受唯一同源实际脚本，普通 fetch 不扩大版本集合',()=>{
 const api=offline().PCG_OFFLINE_STATE,origin='https://pokecatch-online.app',app=origin+'/bundle/app.0123456789.js',vendor=origin+'/bundle/vendor-supabase.1234567890.js',other=origin+'/bundle/app.1111111111.js';
 const page={location:{origin},document:{scripts:[{src:app},{src:vendor}]},performance:{getEntriesByType:()=>[{initiatorType:'fetch',name:other}]}};
 assert.equal(api.sourceBuild(page,origin)?.app,app);
 page.performance.getEntriesByType=()=>[{initiatorType:'script',name:other}];assert.equal(api.sourceBuild(page,origin),null);
 page.document.scripts=[];page.performance.getEntriesByType=()=>[{initiatorType:'script',name:app},{initiatorType:'script',name:vendor}];assert.equal(api.sourceBuild(page,origin)?.app,app);
 page.performance.getEntriesByType=()=>[{initiatorType:'fetch',name:app},{initiatorType:'fetch',name:vendor}];assert.equal(api.sourceBuild(page,origin),null);
 page.document.scripts=[{src:app+'?other'},{src:vendor}];assert.equal(api.sourceBuild(page,origin),null);
});
