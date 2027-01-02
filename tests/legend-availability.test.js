const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('神兽列表资格遵循原生开放状态与异色入口，不能仅凭未捕获或阶段放行', () => {
  const zones = [
    { id: 1, state: 'open' }, { id: 2, state: 'closed' }, { id: 3, state: 'wait' },
    { id: 4, state: 'locked' }, { id: 5, state: 'sealed' },
    { id: 6, state: 'done', stage: 2, elite: true },
    { id: 7, state: 'done', stage: 2, elite: false },
    { id: 8, state: 'wait', stage: 2, elite: false },
    { id: 9, state: 'done', stage: 3, elite: true },
    { id: 10, state: 'done', stage: 2, chromaOf: 6 },
    { id: 11, state: 'locked', stage: 2, chromaOf: 6 },
    { id: 12, state: null }, { id: 386, state: 'open', foe: 38602 }
  ];
  const context = { self: {}, T: { Game: { S: { dex: {} } }, LegendZones: {
    ZONES: zones, state: z => z.state, foe: z => z.foe || z.id,
    chromaStage: id => zones.find(z => z.id === id).stage || 0, eliteOpen: z => !!z.elite
  } }, raidZones: lz => lz.ZONES };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../sandbox/raidlab-engine.js'), 'utf8'), context);
  const rows = vm.runInContext('catchableList()', context);
  assert.deepEqual(Array.from(rows.filter(r => r.normal || r.chroma), r => r.id), [1, 6, 10, 386]);
  assert.equal(rows.find(r => r.id === 386).foe, 38602);
});

test('凤王第六阶按当前游戏副本的地区加成、实际等阶与上阵资格计算，助战使用独立加成', () => {
  const target = { id: 250, foe: 250, chroma: true };
  const mon = uid => ({ uid, id: 409, rank: 7, level: 100, shiny: true, ban: ['sleep-powder'] });
  const game = {
    S: { mons: ['own', 'mine', 'candy', 'other', 'own'].map(mon), under: { slots: [{ mons: [mon('mine')] }] },
      candy: { run: { mons: [{ src: 'candy' }] } } },
    DEX: { 409: {}, 250: {} }, can: (m, mode, id) => m.uid === 'other' || mode !== 'zone' || id !== 250,
    rankOf: m => Math.min(5, m.rank), shinyDex: key => ({ bonus: key === 'sinnoh' ? 0.18 : 0.02 }),
    shinyStat: m => m.foe ? (m.shiny ? m.sb/100 : 0) : m.lent ? 0.1 : 0.18, isLegend: id => id === 250
  };
  const zone = { id: 250, region: 'johto' };
  const T = { Game: game, CONFIG: { MAX_LEVEL: 100, ELITE:{CHROMA:{STAT:.15}} }, LegendZones: { get: () => zone, state: () => 'done', eliteOpen: () => true, chromaStage: () => 2 },
    FriendLend: { hereLock: () => null, lock: m => m.lent.from === 'used' } };
  const context = { self: {}, T, raidZones: () => [zone] };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../sandbox/raidlab-engine.js'), 'utf8'), context);
  const offers = [mon('f:ok:a'), mon('f:used:b'), { ...mon('f:ok:c'), id: 250 }];
  vm.runInContext('currentSource='+JSON.stringify('type==="static"){const a=f(b.raid?t.Raids.formOf(b.id,u.event?.reg,u.event?.date):b.id,b.level,!!b.shiny);b.chroma&&(a.sb=c.ELITE.CHROMA.STAT*100,a.hp=g.maxHp(a)),b.uid&&(a.uid=b.uid)'),context);
  const box = context.sweepBox({ target, offers });
  assert.equal(box.enemyShinyBonus,.15);
  assert.deepEqual(Array.from(box.mons, m => m.uid), ['own']);
  assert.equal(box.mons[0].rank, 5);
  assert.equal(box.bonus.sinnoh, 0.18);
  assert.equal(box.friends.length, 1);
  assert.equal(box.friends[0].shinyBonus, 0.1);
  T.FriendLend.hereLock = () => '未通关';
  assert.equal(context.sweepBox({ target, offers }).friends.length, 0);
  assert.equal(context.sweepBox({ target: { ...target, foe: 249 }, offers }), null);
});

test('刷新按区域和实际对手配对，卡带独立，轮换形态不重复，缺少配队数据也能看到', () => {
  const drives = [64901, 64902, 64903, 64904];
  const zones = [...drives.map(id => ({ id, chromaOf: 649, state: 'done' })),
    { id: 386, state: 'done', forms: [386, 38601, 38602, 38603] }, { id: 99000, state: 'open' }];
  const mega = [71501, 73821, 73831].map(id => ({ id, mega: true, state: 'done' }));
  const legend = { ZONES: zones, MEGA_ZONES: mega, state: z => z.state, eliteOpen: z => !z.chromaOf,
    foe: z => z.id === 386 ? 38602 : z.id, eliteFoe: z => z.id === 386 ? 38603 : z.id,
    chromaStage: (id, foe) => id === 99000 || (id === 386 && foe !== 38603) ? 0 : 2 };
  const raid = { today: () => true, boss: () => 73821, nextStep: () => 6 };
  const c = { self: {}, T: { Game: { S: { dex: { 386: {} } } }, LegendZones: legend, MegaRaid: raid }, raidZones: l => l.ZONES };
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../sandbox/raidlab-engine.js'), 'utf8'), c);
  const { catalog } = sweepHarness().PCG_LEGEND_SWEEP_API;
  const descriptions = [...drives, ...zones[4].forms, ...mega.map(m => m.id)].map(foeId =>
    ({ zoneId: zones[4].forms.includes(foeId) ? 386 : foeId, foeId, name: '#' + foeId }));
  const list = catalog(c.catchableList(), descriptions);
  assert.deepEqual(Array.from(list, z => z.foe), [...drives, 38603, 99000, 73821]);
  assert.equal(list[4].name, '#38603');
  assert.equal(list[5].unsupported, true);
  assert.equal(list[6].megaZone, true);
  raid.nextStep = () => 7;
  assert.equal(c.catchableList().find(z => z.id === 73821).normal, true);
  raid.nextStep = () => 3;
  assert.ok(!catalog(c.catchableList(), descriptions).some(z => z.megaZone));
  legend.chromaStage = () => 0;
  zones[4].state = 'open';
  assert.equal(c.catchableList().find(z => z.id === 386).normal, true);
});

function sweepHarness() {
  const data = {'pcg.offlineAutoCfg.v1':{v:2,authScope:'2:1|all',on:true}};
  const context = { console, setTimeout, Date, crypto: require('node:crypto').webcrypto,
    PCG_SAVE: { raw: () => '{}', read: () => ({ trainer: { id: 1, since: 2 } }) },
    PCG_RAID_POOL: {verify:async()=> 'fixture-build',identity:()=> 'fixture-build', pool: async () => [{ task: async (_, args) => context.box?.(args) }], disposePool() {} },
    PCG_LEGEND_TEAM_API: { applyAndEnter: async () => { throw Error('禁止未核实的队伍进入地图'); } },
    location: { origin: 'https://pokecatch-online.app', pathname: '/' },
    navigator: { locks: { request: async (_, options, run) => run({}) } },
    chrome: { storage: { local: { get: async key=>Object.fromEntries((Array.isArray(key)?key:[key]).map(k=>[k,data[k]])), set: async value => Object.assign(data, structuredClone(value)) } } },
    localStorage: { getItem: () => JSON.stringify({ mons: [{ id: 1 }] }) }, document: {
    querySelector: selector => { if (selector.startsWith('#map-root')) throw Error('未开放时禁止寻找或点击进图按钮'); return null; },
    querySelectorAll: () => []
  } };
  vm.createContext(context);
  context.PCG_OFFLINE_PREFS=require('../offline-preferences.js');
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../legend-sweep.js'), 'utf8'), context);
  context.PCG_LEGEND_SWEEP_API.setSweepList([{ id: 386, foe: 38602, chroma: true }]);
  return context;
}

test('卡带遇到违反原生精英限制的推荐时不改队，扫荡保留每次跳过的原因', async () => {
  const h = sweepHarness(), api = h.PCG_LEGEND_SWEEP_API;
  h.box = () => ({ mons: [250, 643].map(id => ({ id, uid: String(id) })), legends: [250, 643], friends: [], bonus: {} });
  h.PCG_WASM_ENGINE = { call: async () => ({ winRate: 1, team: [{ id: 250, boxIndex: 0 }, { id: 643, boxIndex: 1 }] }) };
  api.setSweepList([64901, 64902].map(id => ({ id, foe: id, chroma: true })));
  const r = await api.sweep(null, 75, 1000);
  assert.equal(r.skipped, 2);
  assert.match(r.skips[0], /64901.*精英战/);
  assert.match(r.skips[1], /64902.*精英战/);
});

test('扫荡集成：旧勾选已过期或无法确认开放时跳过，不配队不进图', async () => {
  const h = sweepHarness();
  let simulated = 0;
  h.PCG_WASM_ENGINE = { call: async () => { simulated++; } };
  const result = await h.PCG_LEGEND_SWEEP_API.sweep(null, 75, 1000);
  assert.equal(result.skipped, 1);
  assert.equal(simulated, 0);
  assert.equal((await h.PCG_LEGEND_SWEEP_API.sweep()).skipped, 1);
});

test('扫荡集成：配队期间窗口关闭时再次复核，不能执行旧进图计划', async () => {
  const h = sweepHarness();
  let checks = 0;
  h.box = () => ++checks === 1 ? { mons: [{ uid: 'own', id: 1 }], bonus: {}, friends: [] } : null;
  h.PCG_WASM_ENGINE = { call: async () => ({ winRate: 1, team: [{ id: 1, boxIndex: 0 }] }) };
  const result = await h.PCG_LEGEND_SWEEP_API.sweep(null, 75, 1000);
  assert.equal(checks, 2);
  assert.equal(result.skipped, 1);
});

test('自有队达到 75% 不借用，未取整的 74.67% 才逐只尝试，实际借用不超过一只', async () => {
  for (const mode of ['own', 'disabled', 'borrow', 'expired', 'low']) {
    const h = sweepHarness(), calls = [], entered = [], own = { uid: 'a', id: 6 };
    let reads = 0;
    h.PCG_NATIVE_NAVIGATION = { friendOffers() {
      reads++;
      return reads > 1 && mode === 'expired' ? [] : [1, 2].map(n => ({ uid: 'f:test:' + n, id: n, shinyBonus: 0.1 }));
    } };
    h.box = ({ offers }) => ({ mons: [own], friends: offers, bonus: { kanto: 0.18 },enemyShinyBonus:.15 });
    h.PCG_WASM_ENGINE = { call: async (_, args) => {
      calls.push(args);
      const candidate = args.mons[1];
      const winRate = mode === 'own' ? 0.75 : !candidate ? 224 / 300 : candidate.id === 2 && mode !== 'low' ? 0.98 : 0.6;
      return { winRate, team: args.mons.map((m, boxIndex) => ({ id: m.id, boxIndex })) };
    } };
    h.PCG_LEGEND_TEAM_API.applyAndEnter = async (_, team) => { entered.push(team); return { ok: false, reason: '合成测试结束' }; };
    h.PCG_LEGEND_SWEEP_API.setSweepList([{ id: 250, foe: 250, chroma: true }]);
    await h.PCG_LEGEND_SWEEP_API.sweep(null, 75, 1000, { borrow: mode !== 'disabled' });
    assert.equal(calls[0].boss, '250:250');
    assert.equal(calls[0].legendEliteTier, 6);
    assert.equal(calls[0].runs, 300);
    assert.ok(calls.every(c=>c.enemyShinyBonus===.15));
    assert.equal(calls[0].bonus.kanto, 0.18);
    assert.equal(calls.length, ['own', 'disabled'].includes(mode) ? 1 : 3);
    assert.ok(calls.every(c => c.mons.length <= 2 && !c.mons.some(m => m.uid)));
    assert.equal(entered.length, ['own', 'borrow'].includes(mode) ? 1 : 0, mode);
    if (mode === 'own' || mode === 'disabled') assert.equal(reads, 0);
    if (mode === 'borrow') {
      assert.equal(calls[2].friendBonus, 0.1);
      assert.equal(entered[0][1].uid, 'f:test:2');
      assert.ok(entered[0][1].borrowed);
    }
  }
});

test('首页神兽资格摘要与现有离线目录的同一形态/普通图鉴/异色阶段及Mega一致，排除未开放或已捕获',()=>{
 const S={dex:{3:{},386:{}},mons:[],pension:{mons:[]},adv:{badges:[]},aurora:{week:'2026-12-21',id:38602},megaRaid:{}};
 const cond={kind:'stat'},z=(id,state,stage=0,extra={})=>({id,state,stage,cond,...extra});
 const zones=[z(1,'open'),z(2,'locked'),z(3,'done'),z(4,'done',2,{elite:true}),z(5,'done',3,{elite:true}),z(6,'done',2,{elite:false}),
   z(386,'open',0,{forms:[386,38601,38602,38603]}),z(649,'done',3),z(64901,'done',2,{chromaOf:649,noElite:true}),z(493,'open',2,{wb:true}),z(777,'open',2,{mch:true})];
 const roam=[z(4,'done',2,{roam:true,elite:true}),z(243,'done',2,{roam:true,elite:true})],mega=[z(73821,'done',2,{mega:true,elite:true}),z(73831,'done',2,{mega:true,elite:true})];
 const all=[...zones,...roam,...mega],G={S,owns:id=>id===3,regionDone:()=>true};
 const L={ZONES:zones,ROAM_ZONES:roam,MEGA_ZONES:mega,state:x=>x.state,foe:x=>x.id===386?38602:x.id,eliteFoe:x=>x.id===386?38603:x.id,
   chromaStage:id=>all.find(x=>x.id===id).stage,eliteOpen:x=>!!x.elite};
 const M={on:()=>true,today:()=>true,boss:()=>73821,nextStep:()=>6,loadWeek(){throw Error('禁止主动联网');}};
 const ns={Game:G,LegendZones:L,MegaRaid:M,Tower:{weekKey:()=>S.aurora.week},TabLock:{lost:false},Clock:{sure:true}};
 const before=JSON.stringify(S);
 const source=require('../today-legends.js'),r=source.summarize(ns,S,'scope',100);
 const ctx={self:{},T:ns,raidZones:()=>[...new Map([...roam,...zones].map(z=>[z.id,z])).values()]};vm.createContext(ctx);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../sandbox/raidlab-engine.js'),'utf8'),ctx);
 const existing=ctx.catchableList().filter(x=>x.normal||x.chroma);
 assert.equal(r.normal,existing.filter(x=>x.normal).length);assert.equal(r.chroma,existing.filter(x=>x.chroma).length);
 assert.deepEqual(r,{scope:'scope',observedAt:100,normal:2,chroma:4,normalUnknown:false,chromaUnknown:false});assert.equal(JSON.stringify(S),before);
 M.nextStep=()=>7;assert.equal(source.summarize(ns,S,'scope',100).normal,3);assert.equal(source.summarize(ns,S,'scope',100).chroma,3);
});

test('未初始化形态轮换、门和孵蛋计数以及Mega周规则均不调用会写存档或联网的方法，保留确证下界',()=>{
 const S={dex:{},mons:[],pension:{mons:[]},adv:{badges:['master']},megaRaid:{}};
 const zones=[{id:1,cond:{kind:'stat'}},{id:386,forms:[386,38602],cond:{kind:'owns'}},{id:377,cond:{kind:'door'}},
   {id:716,cond:{kind:'all',list:[{kind:'eggs',key:'legend:716',badge:'master'}]}}],mega=[{id:73821,mega:true}];
 const called=[],L={ZONES:zones,ROAM_ZONES:[],MEGA_ZONES:mega,eliteFoe:z=>z.id,chromaStage:id=>id===386?2:0,
   state:z=>{called.push(z.id);assert.equal(z.id,1,'禁止触发初始化或周加载');return 'open';},
   foe:z=>{assert.equal(z.id,1);return z.id;},eliteOpen(){throw Error('禁止未验证资格');}};
 const G={S,owns:()=>false,regionDone:()=>true},ns={Game:G,LegendZones:L,MegaRaid:{on:()=>true,today:()=>true,boss:()=>null,loadWeek(){throw Error('禁止联网');}},
   Tower:{weekKey:()=> '2026-12-21'},TabLock:{lost:false},Clock:{sure:true}};
 const freeze=o=>{Object.freeze(o);for(const v of Object.values(o))if(v&&typeof v==='object')freeze(v);return o;};freeze(S);
 const r=require('../today-legends.js').summarize(ns,S,'scope',100);
 assert.deepEqual(called,[1]);assert.deepEqual(r,{scope:'scope',observedAt:100,normal:1,chroma:0,normalUnknown:true,chromaUnknown:true});
 assert.equal(S.aurora,undefined);assert.equal(S.zoneDoors,undefined);assert.equal(S.adv.questFrom,undefined);
 ns.TabLock.lost=true;assert.equal(require('../today-legends.js').summarize(ns,S,'scope',101).normal,null);
});

test('真实 MAIN / 隔离桥只投影实时神兽资格摘要，账号切换和失联不得回退，未调用游戏写入或网络',()=>{
 const {harness}=require('./native-navigation-harness.cjs'),{freeze}=require('./helpers.cjs');
 const h=harness({clock:true}),ns=h.namespace,g=ns.Game;
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../today-legends.js'),'utf8'),h.native);
 ns.Clock={sure:true};g.owns=()=>false;g.regionDone=()=>false;
 const z={id:144,cond:{kind:'stat'}},other={id:145,cond:{kind:'stat'}};
 ns.LegendZones={ZONES:[z,other],ROAM_ZONES:[],MEGA_ZONES:[],state:r=>r.id===144?'open':'done',foe:r=>r.id,eliteFoe:r=>r.id,
   chromaStage:id=>id===145?2:0,eliteOpen:r=>r.id===145};
 h.set(freeze({...h.get(),pension:{mons:[]},mons:[],adv:{...h.get().adv,badges:[]},private:'never-send'}));
 const before=JSON.stringify(h.get()),v=h.bridge.legendSummary();
 assert.equal(v.normal,1);assert.equal(v.chroma,1);assert.equal(v.scope,'1700000000:42|all');
 assert.deepEqual(Object.keys(v).sort(),['scope','observedAt','normal','chroma','normalUnknown','chromaUnknown'].sort());
 assert.deepEqual(h.requests.map(x=>x.command),['legendSummary']);assert.equal(JSON.stringify(h.get()),before);assert.deepEqual(h.calls,[]);
 const projection=h.bridge.legendProjection();
 assert.equal(projection.rows.length,2);
 assert.equal(projection.rows.filter(x=>x.normal).length,1);
 assert.equal(projection.rows.filter(x=>x.chroma).length,1);
 assert.deepEqual(h.requests.map(x=>x.command),['legendSummary','legendProjection']);
 assert.equal(JSON.stringify(h.get()),before);assert.deepEqual(h.calls,[]);

 h.set({...h.get(),trainer:{id:99,since:5}});assert.equal(h.bridge.legendSummary().scope,'5:99|all');
 h.lost(true);assert.equal(h.bridge.legendSummary().normal,null);
 ns.LegendZones=null;h.lost(false);assert.equal(h.bridge.legendSummary().chroma,null);
});

test('世界首领只按原生期次护盾/捕获窗口，不按设备周末；剩余次数不调用会写档的 left()',()=>{
 const {summarize}=require('../today-legends.js'),S={wb:{ed:4,day:1,n:2}},now=Date.parse('2026-12-27T12:00:00Z');
 const st={phase:'shield',n:4,hp:1000,day:1,start:now-864e5,dayEnd:now+3600000,shieldEnd:now+864e5};
 const forbidden=()=>assert.fail('不能写档、进战或加载');
 const W={state:x=>{assert.equal(x,now);return st;},open:()=>true,mine:forbidden,left:forbidden,refresh:forbidden,attack:forbidden,caught:()=>false,catchable:()=>true};
 const ns={TabLock:{lost:false},Clock:{sure:true},Game:{S,time:()=>now},Cloud:{user:{}},CONFIG:{WORLDBOSS:{PER_DAY:3}},WorldBoss:W};
 const read=()=>summarize(ns,S,'A',now).events||[];
 assert.deepEqual(read(),[{kind:'arceus',boss:493,phase:'shield',remaining:1,until:st.dayEnd}]);
 S.wb.n=3;assert.equal(read()[0].phase,'spent');S.wb.day=0;assert.equal(read()[0].remaining,3);assert.equal(S.wb.day,0);
 st.phase='capture';st.fallAt=now-1;st.captureEnd=now+1000;assert.equal(read()[0].phase,'capture');W.caught=()=>true;assert.equal(read()[0].phase,'caught');
 st.captureEnd=now;assert.deepEqual(read(),[]);st.phase='gone';assert.deepEqual(read(),[]);
 st.phase='shield';W.open=()=>false;assert.deepEqual(read(),[]);W.open=()=>true;ns.Cloud.hold=true;assert.equal(read()[0].phase,'held');
 ns.TabLock.lost=true;assert.deepEqual(read(),[]);ns.TabLock.lost=false;ns.Clock.sure=false;assert.deepEqual(read(),[]);
});

test('周二传说超级团体战按游戏巴黎日、解锁、每周原生首领和阶层展示；非异色阶段不误报可抓异色',()=>{
 const {summarize}=require('../today-legends.js'),S={mons:[],pension:{mons:[]}},boss=73821;
 let now=0,step=7,ready=true,unlocked=true,weekBoss=boss,end=0;
 const M={BOSSES:[boss],on:()=>true,today:t=>new Intl.DateTimeFormat('en-US',{timeZone:'Europe/Paris',weekday:'short'}).format(t)==='Tue',
   unlocked:()=>unlocked,weekEnds:()=>end,boss:()=>weekBoss,ready:()=>ready,nextStep:()=>step,loadWeek(){assert.fail('不可主动联网');}};
 const ns={TabLock:{lost:false},Clock:{sure:true},Game:{S,time:()=>now,regionDone:()=>unlocked},MegaRaid:M};
 const read=()=>summarize(ns,S,'A',now).events||[];
 for(const [start,stop] of [['2026-12-28T23:00:00Z','2026-12-29T23:00:00Z'],['2026-06-29T22:00:00Z','2026-06-30T22:00:00Z']]){
   now=Date.parse(start)-1;end=Date.parse(stop);assert.deepEqual(read(),[]);now++;step=7;
   assert.deepEqual(read(),[{kind:'mega',phase:'challenge',boss,until:end}]);step=3;assert.equal(read()[0].step,3);
   step=6;assert.equal(read()[0].phase,'chroma');step=0;assert.equal(read()[0].phase,'done');
   ready=false;assert.equal(read()[0].phase,'base');ready=true;weekBoss=null;assert.equal(read()[0].phase,'sync');weekBoss=boss;
   now=end;assert.deepEqual(read(),[]);
 }
 now=Date.parse('2026-12-29T08:00:00Z');unlocked=false;M.unlocked=()=>assert.fail('不可懒创建未解锁用户的 megaRaid');assert.deepEqual(read(),[]);assert.equal(S.megaRaid,undefined);
});

test('普通神兽扫荡清单：原生开放且已失去确切个体可重抓；他形态、未核实或仍持有不替代',()=>{
 const zones=[{id:250},{id:249},{id:386,foe:38602},{id:150}];
 const T={Game:{S:{dex:{250:{},249:{},38602:{},150:{}}},owns:id=>id===249?true:id===150?null:false},LegendZones:{state:z=>z.id===386?'locked':'open',foe:z=>z.foe||z.id,chromaStage:()=>0}};
 const c=vm.createContext({self:{},T,raidZones:()=>zones});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../sandbox/raidlab-engine.js'),'utf8'),c);
 assert.deepEqual(Array.from(c.catchableList().filter(x=>x.normal),r=>r.foe),[250]);
 delete T.Game.owns;
 assert.deepEqual(Array.from(c.catchableList().filter(x=>x.normal),r=>r.foe),[]);
});

test('异色精英属性：只承认已知敌人赋值与运行时属性都匹配，规则变更不使用旧值',()=>{
 const head='type==="static"){const foe=make(node.raid?t.Raids.formOf(node.id,u.event?.reg,u.event?.date):node.id,node.level,!!node.shiny);';
 const legacy=head+'node.uid&&(foe.uid=node.uid)',modern=head+'node.chroma&&(foe.sb=c.ELITE.CHROMA.STAT*100,foe.hp=g.maxHp(foe)),node.uid&&(foe.uid=node.uid)';
 const T={CONFIG:{MAX_LEVEL:100,SHINY_STAT_BONUS:.1,ELITE:{CHROMA:{}}},Game:{shinyStat:m=>m.shiny?(m.sb===undefined?.1:m.sb/100):0}};
 const c=vm.createContext({self:{},T});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../sandbox/raidlab-engine.js'),'utf8'),c);
 const read=source=>{c.source=source;return vm.runInContext('currentSource=source;chromaFoeBonus(250)',c);};
 assert.equal(read(legacy),.1);assert.throws(()=>read(modern),/待核实/);
 T.CONFIG.ELITE.CHROMA.STAT=.15;assert.equal(read(modern),.15);
 for(const bad of [legacy,modern.replace('*100','*50'),modern+modern])assert.throws(()=>read(bad),/待核实/);
 T.Game.shinyStat=()=>.1;assert.throws(()=>read(modern),/不一致/);
});


test('异色敌方规则在配队完成后变化，不按旧胜率进图或执行禁招',async()=>{
 const h=sweepHarness();let reads=0,calls=0,enters=0;
 h.box=()=>({mons:[{uid:'own',id:6}],friends:[],bonus:{kanto:.20},enemyShinyBonus:++reads===1?.10:.15});
 h.PCG_WASM_ENGINE={call:async(_,opts)=>{calls++;assert.equal(opts.enemyShinyBonus,.10);return {winRate:1,team:[{id:6,boxIndex:0}]};}};
 h.PCG_LEGEND_TEAM_API.applyAndEnter=async()=>{enters++;return {ok:true};};
 h.PCG_LEGEND_SWEEP_API.setSweepList([{id:250,foe:250,chroma:true}]);
 const result=await h.PCG_LEGEND_SWEEP_API.sweep(null,75,1000);
 assert.equal(calls,1);assert.equal(enters,0);assert.equal(result.skipped,1);
 assert.match(result.skips[0],/精英属性已变化/);
});

test('新周二超级团战同组多个候选可显示，不默认选第一个，已有原生选择才展示该对手',()=>{
 const {summarize}=require('../today-legends.js'),S={mons:[],pension:{mons:[]},megaRaid:{}},ids=[73821,73831],now=Date.parse('2026-12-29T08:00:00Z');
 let chosen=null;const M={BOSSES:ids,on:()=>true,today:()=>true,unlocked:()=>true,weekEnds:()=>now+10000,boss:()=>ids[0],bosses:()=>ids,chosen:()=>chosen,ready:()=>true,nextStep:()=>7};
 const ns={TabLock:{lost:false},Clock:{sure:true},Game:{S,time:()=>now,regionDone:()=>true},MegaRaid:M};
 const events=()=>summarize(ns,S,'A',now).events;
 assert.deepEqual(events(),[{kind:'mega',phase:'choose',boss:null,until:now+10000}]);
 chosen=ids[1];assert.equal(events()[0].boss,ids[1]);assert.equal(events()[0].phase,'challenge');
 chosen=999;assert.equal(events()[0].phase,'sync');
});

test('新版扫荡只按原生复测胜率选择，旧WASM胜率和跨构建计划不能授权进图',async()=>{
 for(const mode of ['low','high','changed','invalid']){
  const h=sweepHarness(),entered=[],calls=[],own={uid:'own',id:6};
  let reads=0;
  h.PCG_RAID_POOL.pool=async()=>[{task:async(name,args)=>{
    calls.push(name);
    if(name==='sweepBox')return {mons:[own],friends:[],bonus:{},enemyShinyBonus:.15,nativeRetest:mode==='changed'?++reads===1:true};
    if(name==='sweepVerify'){assert.equal(args.runs,60);assert.equal(args.team[0].uid,own.uid);return {native:mode!=='invalid',attempts:60,winRate:mode==='low'?0:1};}
    throw Error('未授权命令');
  }}];
  h.PCG_WASM_ENGINE={call:async()=>({winRate:mode==='high'?0.1:1,team:[{id:6,boxIndex:0}]})};
  h.PCG_LEGEND_TEAM_API.applyAndEnter=async()=>{entered.push(true);return {ok:false,reason:'合成测试结束'};};
  const r=await h.PCG_LEGEND_SWEEP_API.sweep(null,75,1000);
  assert.ok(calls.includes('sweepVerify'));assert.equal(entered.length,mode==='high'?1:0,mode);
  assert.equal(r.skipped,1);
 }
});

test('新版游戏原生配队优先，达标不启动旧WASM；不达标才复测第二候选，陌生目标不靠旧目录',async()=>{
 for(const mode of ['native','fallback','wasmUnavailable']){
  const h=sweepHarness(),entered=[],calls=[],own={uid:'own',id:6},other={uid:'other',id:25};let wasm=0;
  h.PCG_RAID_POOL.pool=async()=>[{task:async(name,args)=>{
    if(name==='sweepBox')return {mons:[own,other],friends:[],bonus:{},nativeRetest:true,nativePreferred:['own']};
    if(name==='sweepVerify'){const selected=args.team[0].uid;calls.push(selected);return {native:true,attempts:60,winRate:mode==='native'||selected==='other'?1:.1};}throw Error('未知请求');
  }}];
  h.PCG_WASM_ENGINE={call:async()=>{wasm++;if(mode==='wasmUnavailable')throw Error('旧目录不支持');return {winRate:1,team:[{id:25,boxIndex:1}]};}};
  h.PCG_LEGEND_TEAM_API.applyAndEnter=async(id,team)=>{entered.push(team[0].uid);return {ok:false,reason:'合成测试结束'};};
  await h.PCG_LEGEND_SWEEP_API.sweep(null,75,1000);
  assert.deepEqual(calls,mode==='fallback'?['own','other']:['own']);assert.equal(wasm,mode==='native'?0:1);assert.deepEqual(entered,mode==='native'?['own']:mode==='fallback'?['other']:[]);
 }
 const h=sweepHarness(),list=h.PCG_LEGEND_SWEEP_API.catalog([{id:99999,foe:99999,normal:true,nativeAdvice:true}],[]);assert.equal(list[0].unsupported,false);
});

test('垫刀后指定 K 扫荡：过期序号禁止计划进图，配队期间 K 前进也取消原生出发',async()=>{
 const h=sweepHarness(),api=h.PCG_LEGEND_SWEEP_API;let K=79,reads=0,enters=0;
 h.PCG_NATIVE_NAVIGATION={bossState:()=>({K,scope:'2:1|all'})};
 h.box=()=>{reads++;return {mons:[{id:6,uid:'own'}],legends:[],friends:[],bonus:{}};};
 h.PCG_WASM_ENGINE={call:async()=>({winRate:1,team:[{id:6,boxIndex:0}]})};
 h.PCG_LEGEND_TEAM_API.applyAndEnter=async()=>{enters++;return {ok:false,reason:'仅测试守卫'};};
 let r=await api.sweep(null,75,1000,{preciseK:81});assert.equal(r.ok,false);assert.equal(reads,0);
 h.box=()=>{reads++;K=80;return {mons:[{id:6,uid:'own'}],legends:[],friends:[],bonus:{}};};
 r=await api.sweep(null,75,1000,{preciseK:80});assert.equal(enters,0);assert.ok(r.stopped||r.skipped);
});

test('0.6.42 第二护盾采用独立次数及截止时间，三属性逐步揭示，后续状态不会提前完成',()=>{
 const {summarize}=require('../today-legends.js'),now=Date.parse('2027-01-02T00:35:00Z');
 const S={wb:{ed:9,day:0,n:3,s2:{ed:9,day:0,n:2}}},st={n:9,start:now-8e6,fallAt:now-40e5,phase:'capture',captureEnd:now+8e6,second:{fallAt:null}};
 let caught=true,full=false,stage=0;
 const W={state:()=>st,open:()=>true,caught:()=>caught,catchable:()=>!caught,second:()=>st.second?{two:true,n:9,phase:'shield',day:0,dayEnd:now+10e6,types:['poison','normal',null]}:null,shinyId:()=>493,mine:()=>assert.fail('不能初始化状态'),left:()=>assert.fail('不能初始化次数')};
 const ns={Game:{S,time:()=>now},WorldBoss:W,LegendZones:{wbFull:()=>full,chromaStage:()=>stage},Clock:{sure:true},TabLock:{lost:false},Cloud:{user:{}},CONFIG:{WORLDBOSS:{PER_DAY:3}}};
 const read=()=>{const before=JSON.stringify(S),r=summarize(ns,S,'scope',now).events[0];assert.equal(JSON.stringify(S),before);return r;};
 assert.deepEqual(read(),{kind:'arceus',boss:493,phase:'secondShield',until:st.captureEnd,remaining:1,types:['poison','normal']});
 S.wb.s2.n=3;assert.equal(read().phase,'secondSpent');S.wb.s2.day=-1;assert.equal(read().remaining,3);
 caught=false;assert.equal(read().phase,'capture');full=true;assert.equal(read().phase,'secondShield');
 st.second.fallAt=now-1000;assert.equal(read().phase,'worldElite');stage=2;assert.equal(read().phase,'worldChroma');stage=3;assert.equal(read().phase,'caught');
 st.second=null;caught=true;assert.equal(read().phase,'secondWait');
});
