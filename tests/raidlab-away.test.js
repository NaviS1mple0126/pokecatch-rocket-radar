const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function engine() {
  const tick = Date.parse('2026-12-22T22:58:00Z');
  const clock = {};
  const state = { lastTick: tick, stats: {}, elite: {}, adv: { zone: { id: 73801, chroma: 2, elite: 5 } } };
  let boots=0;
  const context = { self: {}, Intl, Date, T: {
    Game: { S: state, time:()=>clock.raidTime }, Clock: { skew: 0 }, DayFile: { on: () => true },
    CONFIG: { ELITE: { CHROMA: { CATCH: 0.1 } } },
    MegaRaid: { today: () => true, boss: () => 73801, weekEnds: () => tick + 120000, loadWeek: async () => {} },
    LegendZones: { MEGA_ZONES: [{ id: 73801 }], chromaStage: () => 2 },
    Adventure: { offline: span => {
      assert.ok(span <= 119000, '模拟不能越过已缓存的巴黎日期');
      assert.equal(clock.raidTime, tick + span);
      return { run() {}, sum: {}, progress: 1, done: true };
    } }
  }, boot: () => {boots++;return { clock, restore() {} };} };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../sandbox/raidlab-engine.js'), 'utf8'), context);
  return { context, clock, tick, boots:()=>boots };
}

test('超级异色捕获窗口止于已缓存日界，副本时钟在结束后复原', async () => {
  const h = engine();
  await vm.runInContext('dispatch({name:"init",source:"",save:"{}",dayfile:"cached"})', h.context);
  const result = await vm.runInContext('dispatch({name:"away",args:{target:{kind:"zone",id:73801,chroma:true}}})', h.context);
  assert.equal(result.ms, null);
  assert.equal(result.span, 119000);
  assert.equal(h.clock.raidTime, null);
});

test('每周首领规则缺失时明确停止，不能进入离线战斗', async () => {
  const h = engine();
  h.context.T.MegaRaid.boss = () => null;
  await vm.runInContext('dispatch({name:"init",source:"",save:"{}"})', h.context);
  await assert.rejects(vm.runInContext('dispatch({name:"away",args:{target:{kind:"zone",id:73801,chroma:true}}})', h.context), /规则缺失或目标已轮换/);
});

test('巴黎日界采用当地日期，覆盖冬令时和夏令时切换', () => {
  const h = engine();
  for (const [start, end] of [
    ['2026-12-22T10:00:00Z', '2026-12-22T23:00:00Z'],
    ['2026-03-29T00:00:00Z', '2026-03-29T22:00:00Z'],
    ['2026-10-25T00:00:00Z', '2026-10-25T23:00:00Z']
  ]) {
    h.context.tick = Date.parse(start);
    assert.equal(vm.runInContext('nextParisDay(tick)', h.context), Date.parse(end));
  }
});

test('worker 虚拟时钟可前推也可回放，不受原生防回拨/跳变校正影响',()=>{
  const ctx=vm.createContext({Date,console});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../sandbox/raidlab-runtime.js'),'utf8'),ctx);
  const tick=1800000000000,clock={raidTime:tick},nativeClock={now:()=>tick,steady:()=>tick};
  const api={Clock:nativeClock,Game:{time:()=>nativeClock.now()}};
  ctx.api=api;ctx.clock=clock;
  vm.runInContext('pinSimulationClock(api,clock)',ctx);
  for(const elapsed of [600000,28800000,0,120000]){
    clock.raidTime=tick+elapsed;assert.equal(api.Game.time(),tick+elapsed);assert.equal(api.Clock.steady(),tick+elapsed);
  }
  const incompatible={Clock:{now:()=>tick},Game:{time:()=>tick}};ctx.api=incompatible;clock.raidTime=tick+600000;
  assert.throws(()=>vm.runInContext('pinSimulationClock(api,clock)',ctx),/无法确认模拟游戏时钟/);
});

test('每次离线预测先重建已用 worker，隔离原生 Adventure 闭包内的上一局 RNG 锚点',async()=>{
  const h=engine();await vm.runInContext('dispatch({name:"init",source:"",save:"{}",dayfile:"cached"})',h.context);
  const away=()=>vm.runInContext('dispatch({name:"away",args:{target:{kind:"zone",id:73801,chroma:true}}})',h.context);
  await away();assert.equal(h.boots(),1);
  await away();assert.equal(h.boots(),2);
  h.context.T.Game.time=()=>h.tick;await assert.rejects(away(),/时钟未对齐存档/);
  assert.equal(h.clock.raidTime,null);
});

test('普通神兽、每日异色团战与世界首领预测均按准确虚拟终点模拟，不误判捕获',async()=>{
  for(const kind of ['normal','raid','world']){
    const h=engine(),T=h.context.T,s=T.Game.S,tick=h.tick;
    T.DayFile.on=()=>false;T.CONFIG.RAID={CATCH:.1,PITY:10};T.CONFIG.WORLDBOSS={CATCH:.1};
    T.Raids={dateKey:()=> '2026-12-22',nextDay:()=>tick+120000,done:()=>false,pity:()=>0};
    T.WorldBoss={state:()=>({phase:'capture',n:1,captureEnd:tick+120000})};
    const target=kind==='normal'?{kind:'zone',id:250,foe:250,normal:true}:kind==='raid'?{kind,id:25,reg:'kanto',date:'2026-12-22'}:{kind,id:493,edition:1,fall:tick};
    s.adv=kind==='raid'?{event:{raid:true,id:25,reg:'kanto',date:'2026-12-22'}}:{zone:{id:target.id,foe:target.id}};
    if(kind==='world')s.wb={fight:{n:1,fallAt:tick}};
    T.Adventure.offline=span=>{assert.equal(T.Game.time(),tick+span);return{run(){},progress:1,done:true,sum:{legend:{caught:false},raid:{caught:false}}};};
    h.context.target=target;await vm.runInContext('dispatch({name:"init",source:"",save:"{}"})',h.context);
    const result=await vm.runInContext('dispatch({name:"away",args:{target}})',h.context);
    assert.equal(result.ms,null);assert.equal(result.span,kind==='normal'?28800000:119000);assert.equal(h.clock.raidTime,null);
  }
});

test('同一原生步长的预测时间不因短长模拟窗口浮点误差变化',()=>{
  const h=engine();
  for(const span of [600000,28800000,32240]){
    h.context.span=span;
    assert.equal(vm.runInContext('elapsedFromProgress(span,1-(span-2240)/span)',h.context),2240);
    assert.equal(vm.runInContext('elapsedFromProgress(span,1-(span-2240.1)/span)',h.context),2241);
  }
});

test('原始固拉多新入包先于区域完成汇总时，保留捕获预测；旧记录和不完整证据不能确认',async()=>{
  for(const mode of ['won','exit','stale','missing','wrong','foreign','duplicate','empty','old','late','closed','noMatch']){
    const h=engine(),T=h.context.T,s=T.Game.S,id=73831;
    T.LegendZones.MEGA_ZONES=[{id}];T.MegaRaid.boss=()=>id;
    s.adv.zone={id,foe:id,elite:1,mcap:true};
    s.mons=mode==='stale'?[{id,uid:'new'}]:[];
    T.Adventure.offline=span=>({
      progress:30240/span,done:mode!=='won',
      sum:{legend:{zone:mode==='foreign'?1:id,id,caught:mode==='empty',over:mode==='closed'},captures:mode==='noMatch'?[]:[{id}]},
      run(){
        if(mode==='won')s.adv.zone.won=true;else s.adv.zone=null;
        if(mode!=='empty')s.elite[id]={mc:{uid:'new',caught:mode==='old'?h.tick:h.tick+span+Number(mode==='late')}};
        if(!['missing','stale'].includes(mode))s.mons.push({id:mode==='wrong'?383:id,uid:'new'});
        if(mode==='duplicate')s.mons.push({id,uid:'new'});
      }
    });
    h.context.target={kind:'zone',id,foe:id,mega:true};
    await vm.runInContext('dispatch({name:"init",source:"",save:"{}"})',h.context);
    const away=vm.runInContext('dispatch({name:"away",args:{target,cut:600000}})',h.context);
    if(['won','exit'].includes(mode))assert.equal((await away).ms,30240);
    else await assert.rejects(away,/入包证据/,mode);
    assert.equal(h.clock.raidTime,null);
  }
});
