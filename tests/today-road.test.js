const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto').webcrypto;
const ledger = require('../today-road-ledger.js');
const { create, senderOK, KEY } = require('../today-road-background.js');
const start = Date.parse('2026-12-24T12:00:00Z');
function frame(ms, met, got, extra = {}) {
  return { account: 'a', scope: 'one', tab: 1, gameTime: start + ms, observedAt: start + ms,
    clockSure: true, met, got, ...extra };
}
function harness() {
  let state = ledger.empty();
  function read(s) { const r = ledger.observe(state, s); state = r.state; return r.road; }
  return { read, history: (a, t) => ledger.history(state, a, t), clear: s => {
    const r = ledger.clear(state, s); state = r.state; return r.road;
  } };
}
function totals(road) { return [road.encounters, road.caught]; }
function has(road, reason, excluded) { return road.gaps.some(g => g.reason === reason && g.excluded === excluded); }

test('首个真实水位为零基线；缺失计数未知；群怪累计增量、重复读取和观察前遇见之后捕获', () => {
  const h = harness();
  assert.deepEqual(totals(h.read(frame(0, undefined, 12))), [null, null]);
  const base = h.read(frame(1000, 100, 20));
  assert.deepEqual(totals(base), [0, 0]);
  assert.equal(base.coverageStart, start + 1000);
  assert.equal(base.confidence, 'observed');
  assert.equal(base.missedTargets, null);
  assert.deepEqual(totals(h.read(frame(2000, 103, 22))), [3, 2]);
  assert.deepEqual(totals(h.read(frame(3000, 103, 22))), [3, 2]);
  assert.deepEqual(totals(h.read(frame(4000, 103, 23))), [3, 3]);
  assert.deepEqual(totals(h.read(frame(5000, 103.5, 23))), [null, null]);
});

test('同日暂不可观察/刷新/实际离线原生累积差可纳入，预测无入口', () => {
  const h = harness();
  h.read(frame(0, 100, 20));
  assert.deepEqual(totals(h.read({ tab: 1, observedAt: start + 1000 })), [null, null]);
  const next = h.read(frame(600000, 103, 21));
  assert.deepEqual(totals(next), [3, 1]);
  assert.ok(has(next, 'observation-gap', false));
  assert.equal(next.confidence, 'partial');
  const changedOnlyPrediction = h.read(frame(601000, 103, 21, { predicted: 99, journal: [{ shiny: true }] }));
  assert.deepEqual(totals(changedOnlyPrediction), [3, 1]);
});

test('北京跨零点遇见差无法归当天，下一可信样本才计入；冬夏均UTC+8', () => {
  for (const row of [['2026-12-24T15:59:59Z', '2026-12-25'], ['2026-07-01T15:59:59Z', '2026-07-02']]) {
    const t = Date.parse(row[0]), s = (at, met, got) => frame(0, met, got, { gameTime: at, observedAt: at });
    const h = harness();
    h.read(s(t - 1000, 100, 20)); h.read(s(t, 101, 21));
    const next = h.read(s(t + 1000, 104, 23));
    assert.equal(next.dayKey, row[1]);
    assert.deepEqual(totals(next), [0, 0]);
    assert.ok(has(next, 'day-boundary', true));
    assert.deepEqual(totals(h.read(s(t + 2000, 105, 24))), [1, 1]);
    const yesterday = h.history('a', t + 2000)[1];
    assert.deepEqual(totals(yesterday), [1, 1]);
    assert.ok(has(yesterday, 'day-boundary', true));
  }
  assert.equal(ledger.dayStart(Date.parse('2026-03-29T15:00:00Z')), Date.parse('2026-03-28T16:00:00Z'));
  assert.equal(ledger.dayStart(Date.parse('2026-03-30T15:00:00Z')), Date.parse('2026-03-29T16:00:00Z'));
  assert.equal(ledger.dayStart(Date.parse('2026-10-25T15:00:00Z')), Date.parse('2026-10-24T16:00:00Z'));
  assert.equal(ledger.dayStart(Date.parse('2026-10-26T15:00:00Z')), Date.parse('2026-10-25T16:00:00Z'));
});

test('连续零增量跨日可信从北京零点开始；离线跨日即使同账号也丢弃不能归属的差', () => {
  const midnight = Date.parse('2026-12-24T16:00:00Z') - start;
  const h = harness();
  h.read(frame(midnight - 500, 100, 20));
  const next = h.read(frame(midnight + 500, 100, 20));
  assert.equal(next.coverageStart, start + midnight);
  assert.deepEqual(next.gaps, []);
  const offline = harness();
  offline.read(frame(midnight - 20000, 100, 20));
  const r = offline.read(frame(midnight + 300000, 123, 30));
  assert.deepEqual(totals(r), [0, 0]);
  assert.ok(has(r, 'day-boundary', true));
});

test('切换账号与背包均重建水位、不会重复累计同一账户顶层统计', () => {
  const h = harness();
  h.read(frame(0, 100, 20)); h.read(frame(1000, 101, 20));
  const b = h.read(frame(2000, 500, 400, { account: 'b', scope: 'b1' }));
  assert.deepEqual(totals(b), [0, 0]);
  const a = h.read(frame(3000, 105, 23));
  assert.deepEqual(totals(a), [1, 0]);
  assert.ok(has(a, 'account-changed', true));
  const linked = h.read(frame(4000, 110, 24, { scope: 'a-linked' }));
  assert.deepEqual(totals(linked), [1, 0]);
  assert.ok(has(linked, 'backpack-changed', true));
  assert.deepEqual(totals(h.read(frame(5000, 111, 25, { scope: 'a-linked' }))), [2, 1]);
  assert.deepEqual(totals(h.history('b', start + 5000)[0]), [0, 0]);
});

test('标签活动权丢失、第二页重叠和旧页迟到均不重复，接管时保守重建', () => {
  const h = harness();
  h.read(frame(0, 100, 20));
  assert.deepEqual(totals(h.read(frame(1000, 101, 21, { tab: 2 }))), [null, null]);
  assert.deepEqual(totals(h.read(frame(1500, 101, 21))), [1, 1]);
  assert.deepEqual(totals(h.read(frame(1600, null, null, { tab: 2, lost: true }))), [null, null]);
  assert.deepEqual(totals(h.read(frame(2000, 102, 21))), [2, 1]);
  h.read(frame(3000, null, null, { lost: true, clockSure: false, gameTime: null }));
  const newOwner = h.read(frame(4000, 110, 24, { tab: 2 }));
  assert.deepEqual(totals(newOwner), [2, 1]);
  assert.ok(has(newOwner, 'tab-lost', true));
  assert.deepEqual(totals(h.read(frame(5000, 111, 25, { tab: 2 }))), [3, 2]);
  assert.deepEqual(totals(h.read(frame(4500, 111, 25, { tab: 2 }))), [null, null]);
});

test('累计计数回退必须不重新累计旧水位；非归属调整及越过高水位的真实新差', () => {
  const h = harness();
  h.read(frame(0, 100, 20)); h.read(frame(1000, 105, 23));
  const rollback = h.read(frame(2000, 103, 21));
  assert.deepEqual(totals(rollback), [5, 3]);
  assert.ok(has(rollback, 'watermark-rollback', true));
  const replay = h.read(frame(3000, 104, 22));
  assert.deepEqual(totals(replay), [5, 3]);
  assert.ok(has(replay, 'below-watermark', true));
  assert.deepEqual(totals(h.read(frame(4000, 106, 24))), [6, 4]);
});

test('最多保留七个北京自然日；只清当前账号并立即新建水位，不重新发现历史', () => {
  const h = harness();
  h.read(frame(0, 100, 20));
  for (let i = 1; i <= 10; i++) h.read(frame(i * 86400000, 100 + i, 20));
  assert.equal(h.history('a', start + 10 * 86400000).length, 7);
  h.read(frame(10 * 86400000 + 1000, 7, 2, { account: 'b', tab: 2, scope: 'b1' }));
  const reset = h.clear(frame(10 * 86400000 + 1000, 110, 20));
  assert.deepEqual(totals(reset), [0, 0]);
  assert.equal(h.history('a', start + 10 * 86400000 + 1000).length, 1);
  assert.equal(h.history('b', start + 10 * 86400000 + 1000).length, 1);
  assert.deepEqual(totals(h.read(frame(10 * 86400000 + 2000, 111, 21))), [1, 1]);
});

function workerHarness() {
  let current = {}, time = start, writes = 0;
  const storage = { async get(key) { return { [key]: structuredClone(current[key]) }; },
    async set(value) { await Promise.resolve(); current = { ...current, ...structuredClone(value) }; writes++; } };
  const worker = () => create({ storage, crypto, now: () => time });
  const status = (met, got, extra = {}) => ({ scope: '1700000000:SECRET-ACCOUNT|all', gameTime: time,
    observedAt: time, clockSure: true, lost: false, stats: { shinyMet: met, shinyGot: got }, ...extra });
  return { worker, status, advance: ms => { time += ms; }, get stored() { return current; }, get writes() { return writes; } };
}
test('真实后台持久入口串行处理并发；重启保持水位；隐私、源和重复写入', async () => {
  const h = workerHarness(), w = h.worker();
  await w.request('observe', h.status(100, 20), 1);
  h.advance(1000);
  const all = await Promise.all([w.request('observe', h.status(102, 21), 1),
    w.request('observe', h.status(102, 21), 2), w.request('observe', h.status(102, 21), 1)]);
  assert.deepEqual(all.map(totals), [[2, 1], [null, null], [2, 1]]);
  assert.equal(h.writes, 2);
  const raw = JSON.stringify(h.stored);
  assert.ok(!raw.includes('SECRET-ACCOUNT') && !raw.includes('1700000000:') && h.stored[KEY].salt);
  h.advance(20000);
  const restarted = h.worker();
  const r = await restarted.request('observe', h.status(104, 22), 1);
  assert.deepEqual(totals(r), [4, 2]);
  assert.ok(has(r, 'observation-gap', false));
  const next = await restarted.request('observe', h.status(105, 22), 1, 'https://pokecatch-online.pages.dev');
  assert.deepEqual(totals(next), [4, 2]);
  assert.ok(has(next, 'backpack-changed', true));
  assert.deepEqual(totals((await restarted.request('history', h.status(105, 22), 1))[0]), [4, 2]);
  assert.deepEqual(totals(await restarted.request('clear', h.status(105, 22), 1, 'https://pokecatch-online.pages.dev')), [0, 0]);
});

test('客户端实际消息入口只投影白名单，未知不会填零；后台拒绝模拟窗、其他扩展、非游戏来源', async () => {
  const sent = [], ctx = vm.createContext({ chrome: { runtime: { async sendMessage(m) { sent.push(m); return undefined; } } } });
  vm.runInContext(fs.readFileSync(require.resolve('../today-road.js'), 'utf8'), ctx);
  const r = await ctx.PCG_TODAY_ROAD.observe({ scope: 'u', gameTime: start, clockSure: true,
    observedAt: start, stats: { shinyMet: 2, shinyGot: 1, hidden: 'uid' }, trainer: { secret: 'no' }, mons: ['raw'] });
  assert.deepEqual(totals(r), [null, null]);
  assert.equal(sent[0].type, 'pcg-today-road-observe');
  assert.equal(JSON.stringify(sent[0]).includes('secret'), false);
  assert.equal(JSON.stringify(sent[0]).includes('uid'), false);
  assert.equal(JSON.stringify(sent[0]).includes('raw'), false);
  const sender = { id: 'rocket', frameId: 0, tab: { id: 1 }, url: 'https://pokecatch-online.app/game' };
  assert.equal(senderOK(sender, 'rocket'), true);
  assert.equal(senderOK({ ...sender, frameId: 1 }, 'rocket'), false);
  assert.equal(senderOK({ ...sender, url: 'chrome-extension://rocket/offline.html' }, 'rocket'), false);
  assert.equal(senderOK({ ...sender, url: 'https://pokecatch-online.app.example' }, 'rocket'), false);
  assert.equal(senderOK(sender, 'other'), false);
});


test('任一可信账号观察推进自然日时，同时清理其他不活跃账号超过七天的物理历史', async () => {
  const h = workerHarness(), w = h.worker();
  await w.request('observe', h.status(40, 10, { scope: '1:old|all' }), 1);
  const old = Object.keys(h.stored[KEY].state.accounts)[0];
  h.advance(8 * 86400000);
  await w.request('observe', h.status(100, 30, { scope: '2:new|all' }), 2);
  assert.equal(Object.hasOwn(h.stored[KEY].state.accounts, old), false);
});

test('完整隔离页面→Chrome消息监听器→本地持久层路径，真实状态变化可实时消费', async () => {
  const listeners = [], sender = { id: 'rocket', frameId: 0, tab: { id: 4 }, url: 'https://pokecatch-online.app/' };
  let store = {}, now = start;
  const storage = { async get(k) { return { [k]: structuredClone(store[k]) }; }, async set(v) { store = { ...store, ...structuredClone(v) }; } };
  const background = vm.createContext({ Intl, TextEncoder, crypto, URL, Date: class extends Date { static now() { return now; } },
    chrome: { runtime: { id: 'rocket', onMessage: { addListener(fn) { listeners.push(fn); } } }, storage: { local: storage } } });
  for (const name of ['today-road-ledger.js', 'today-road-background.js']) {
    vm.runInContext(fs.readFileSync(require.resolve('../' + name), 'utf8'), background);
  }
  const page = vm.createContext({ chrome: { runtime: { sendMessage(m) {
    return new Promise(resolve => { const accepted = listeners[0](m, sender, resolve); assert.equal(accepted, true); });
  } } } });
  vm.runInContext(fs.readFileSync(require.resolve('../today-road.js'), 'utf8'), page);
  const status = (met, got) => ({ scope: '1:42|all', lost: false, observedAt: now, gameTime: now, clockSure: true,
    stats: { shinyMet: met, shinyGot: got } });
  assert.deepEqual(totals(await page.PCG_TODAY_ROAD.observe(status(10, 4))), [0, 0]);
  now += 1000;
  assert.deepEqual(totals(await page.PCG_TODAY_ROAD.observe(status(13, 5))), [3, 1]);
  assert.deepEqual(totals((await page.PCG_TODAY_ROAD.history(status(13, 5)))[0]), [3, 1]);
  assert.deepEqual(totals(await page.PCG_TODAY_ROAD.clear(status(13, 5))), [0, 0]);
});

test('缺失、陈旧或未来采集时标和非可信游戏日只断开水位，不把伪造计数计入账本', async () => {
  const h = workerHarness(), w = h.worker();
  await w.request('observe', h.status(100, 20), 1);
  for (const extra of [{ observedAt: null }, { observedAt: start - 15000 }, { observedAt: start + 60000 },
    { gameTime: null }, { clockSure: false }]) {
    h.advance(1000);
    const result = await w.request('observe', h.status(500, 400, extra), 1);
    assert.deepEqual(totals(result), [null, null]);
    const stored = Object.values(h.stored[KEY].state.accounts)[0];
    assert.equal(stored.water.met, 100); assert.equal(stored.water.got, 20);
    assert.equal(stored.water.broken, 'unavailable');
  }
  h.advance(1000);
  const recovered = await w.request('observe', h.status(103, 21), 1);
  assert.deepEqual(totals(recovered), [3, 1]);
  assert.ok(has(recovered, 'observation-gap', false));
  h.advance(1000);
  const lost = await w.request('observe', h.status(104, 22, { observedAt: null, lost: true }), 1);
  assert.deepEqual(totals(lost), [null, null]);
  assert.equal(Object.values(h.stored[KEY].state.accounts)[0].water.broken, 'tab-lost');
});

test('巴黎零点不再重置路闪，北京零点独立于法国冬夏令时', () => {
  for (const boundary of ['2026-12-24T23:00:00Z', '2026-07-01T22:00:00Z']) {
    const t = Date.parse(boundary), h = harness();
    h.read(frame(0, 10, 4, {gameTime:t-1000, observedAt:t-1000}));
    const next = h.read(frame(0, 12, 5, {gameTime:t+1000, observedAt:t+1000}));
    assert.deepEqual(totals(next), [2, 1]);
    assert.deepEqual(next.gaps, []);
  }
});

test('迁移旧巴黎日：可归属总数保留、跨北京零点标缺口，保留高水位不重复计数', () => {
  const parse = Date.parse;
  const prior = {version:1, accounts:{a:{touchedAt:start,water:{tab:1,scope:'one',
    gameTime:parse('2026-12-25T02:00:00Z'),observedAt:parse('2026-12-25T02:00:00Z'),met:103,got:21,highMet:103,highGot:21,broken:null},
    days:{
      '2026-12-24':{encounters:8,caught:3,coverageStart:parse('2026-12-24T12:00:00Z'),coverageEnd:parse('2026-12-24T20:00:00Z'),gaps:[]},
      '2026-12-25':{encounters:2,caught:2,coverageStart:parse('2026-12-24T23:00:00Z'),coverageEnd:parse('2026-12-25T02:00:00Z'),gaps:[]}
    }}}};
  const state=ledger.migrate(prior), today=parse('2026-12-25T02:00:01Z');
  assert.equal(state.version,2);
  assert.equal(prior.version,1);
  assert.strictEqual(ledger.migrate(state),state);
  const history=ledger.history(state,'a',today);
  assert.deepEqual(totals(history[0]),[2,2]);
  assert.ok(has(history[0],'timezone-changed',true));
  assert.deepEqual(totals(history[1]),[0,0]);
  assert.ok(has(history[1],'timezone-changed',true));
  const next=ledger.observe(state,frame(0,104,22,{gameTime:today,observedAt:today}));
  assert.deepEqual(totals(next.road),[3,3]);
  assert.ok(has(next.road,'timezone-changed',true));
});

test('旧版本本地存储在真实后台启动时一次性迁移，保留盐和同北京日路闪，重启不重复', async () => {
  const at=Date.parse('2026-12-25T02:00:00Z'), salt='0123456789abcdef0123456789abcdef';
  const hash=async s => Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex');
  const account=await hash('road-account:'+salt+':1:42');
  const scope=await hash('road-backpack:'+salt+':https://pokecatch-online.app:1:42|all');
  let store={[KEY]:{salt,state:{version:1,accounts:{[account]:{
    water:{tab:1,scope,gameTime:at,observedAt:at,met:102,got:21,highMet:102,highGot:21,broken:null},
    touchedAt:at,days:{'2026-12-25':{encounters:2,caught:1,coverageStart:at-1000,coverageEnd:at,gaps:[]}}
  }}}}};
  const storage={async get(k){return {[k]:structuredClone(store[k])}},async set(v){store={...store,...structuredClone(v)}}};
  let now=at+1000;
  const worker=()=>create({storage,crypto,now:()=>now});
  const status=(met,got)=>({scope:'1:42|all',gameTime:now,observedAt:now,clockSure:true,stats:{shinyMet:met,shinyGot:got}});
  const first=await worker().request('observe',status(103,22),1);
  assert.deepEqual(totals(first),[3,2]);
  assert.equal(store[KEY].salt,salt);
  assert.equal(store[KEY].state.version,2);
  now+=1000;
  assert.deepEqual(totals(await worker().request('observe',status(103,22),1)),[3,2]);
});

test('每秒路闪后台继续真实采样，60次同账号/背包只做2次身份哈希，切账号和重启仍独立校验',async()=>{
 let n=0,time=start,stored={};
 const counted={getRandomValues:v=>crypto.getRandomValues(v),subtle:{digest:(...args)=>{n++;return crypto.subtle.digest(...args);}}};
 const storage={get:async k=>({[k]:structuredClone(stored[k])}),set:async o=>{stored={...stored,...structuredClone(o)};}};
 const service=()=>create({storage,crypto:counted,now:()=>time});
 let w=service();
 const status=scope=>({scope,observedAt:time,gameTime:time,clockSure:true,lost:false,stats:{shinyMet:10,shinyGot:5}});
 for(let i=0;i<60;i++){time=start+i*1000;await w.request('observe',status('1700000000:SECRET-ACCOUNT|all'),1);}
 assert.equal(n,2);
 time+=1000;await w.request('observe',status('1700000000:SECOND-ACCOUNT|all'),1);assert.equal(n,4);
 w=service();time+=1000;await w.request('observe',status('1700000000:SECOND-ACCOUNT|all'),1);assert.equal(n,6);
 assert.ok(!JSON.stringify(stored).includes('ACCOUNT'));
});
