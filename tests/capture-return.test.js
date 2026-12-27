const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));

function harness(mode = 'giant', extras = {}) {
  const ctx = load({ document: { hidden: false } });
  let config = { enabled: mode !== 'off', mode, chapter: 6, cutoff: 'grass' };
  let now = 1000, blocked = false, busy = false, enabled = true, locked = false, failed = false;
  let current = freeze(save({ wildN: 201, mons: [{ id: 25, shiny: true, wk: 200, uid: 'new' }],
    adv: { chapter: 10, unlocked: 101, node: 3, runs: 1, nodes: [{ type: 'wild' }] }, ...extras }));
  const before = { id: 25, K: 200, scope: ctx.PCG_BERRIES.scope(current), uids: [] };
  const track = { id: 25, K: 200, scope: before.scope, chId: 10, returnChapter: 4, restarted: true, captureBefore: before };
  const calls = [], preparations = [];
  ctx.PCG_ENCOUNTERS.create = () => ({ nodes: () => [{ type: 'wild' }] });
  ctx.PCG_PADDING_STRATEGY.available = (_, __, ch) => ch >= 0 && ch <= current.adv.unlocked;
  ctx.PCG_MAP_ACTIONS.isBlocked = () => blocked;
  ctx.PCG_MAP_ACTIONS.prepare = async (ch, valid) => { preparations.push(ch); return valid() ? { chId: ch } : null; };
  ctx.PCG_MAP_ACTIONS.commit = (prepared, validate, confirm) => {
    if (!validate(current)) return { clicked: false };
    calls.push(prepared.chId);
    if (failed) return { clicked: true, ok: false };
    current = freeze({ ...current, adv: { ...current.adv, chapter: prepared.chId, node: 0 } });
    return { clicked: true, ok: !!confirm(current) };
  };
  const ctl = ctx.PCG_TRACKING_PADDING.createReturn({
    clock: () => now, read: () => current, settings: () => config, returnEnabled: () => enabled,
    busy: () => busy || locked, lock: v => { locked = v; }, chapterName: ch => '地图 ' + ch
  }, { sync() {}, fastest() { return { chapter: 8 }; } });
  const set = changes => { current = freeze({ ...current, ...changes }); };
  const adv = changes => set({ adv: { ...current.adv, ...changes } });
  const tick = async () => { ctl.pulse(); await flush(); };
  return { ctx, calls, preparations, track, ctl, tick, set, adv, current: () => current, setConfig: v => { config = v; },
    block: v => { blocked = v; }, setBusy: v => { busy = v; }, disable: () => { enabled = false; },
    fail: () => { failed = true; }, advance: ms => { now += ms; } };
}

test('捕获确认后即使没有下一目标也按照巨人、速度、指定、关闭和收益策略分别返回', async () => {
  for (const [mode, chapter] of [['giant',83],['speed',8],['custom',6],['off',4],['income',4]]) {
    const h = harness(mode);
    assert.equal(h.ctl.observe(h.track,h.current()),true,mode);
    await h.tick();
    assert.deepEqual(h.calls,[chapter],mode);
    assert.equal(h.ctl.active,false);
    assert.equal(h.ctl.observe(h.track,h.current()),false,'同一次捕获不能重新切图');
  }
});

test('捕获结果未知、旧UID、不匹配K、未结算战斗、不同账号一律不触发返回', async () => {
  const cases = [
    h => h.set({ mons: [] }), h => h.track.captureBefore.uids.push('new'),
    h => h.set({ mons: [{ id:25, shiny:true, wk:199, uid:'new' }] }),
    h => h.adv({battle:{wk:200,kind:'wild'}}), h => h.adv({pending:{}}),
    h => h.set({ trainer:{id:43,since:1700000000} }), h => h.set({ wildN:200 }),
    h => { h.track.restarted=false; }
  ];
  for (const setup of cases) {
    const h=harness(); setup(h);
    assert.equal(h.ctl.observe(h.track,h.current()),false); await h.tick(); assert.equal(h.calls.length,0);
  }
});

test('真实捕获后若下一战、弹窗、树果续吃尚未完成，等待安全时机；采用最新垫步策略', async () => {
  const h=harness();
  h.adv({battle:{wk:201,kind:'wild'}}); h.block(true); h.setBusy(true);
  assert.equal(h.ctl.observe(h.track,h.current()),true); await h.tick();
  assert.equal(h.calls.length,0); assert.equal(h.preparations.length,0);
  h.setConfig({enabled:true,mode:'custom',chapter:7,cutoff:'opening'});
  h.adv({battle:null}); h.block(false); await h.tick(); assert.equal(h.calls.length,0);
  h.setBusy(false); await h.tick(); assert.deepEqual(h.calls,[7]);
});

test('返回前用户手动切图、切换账号、关闭自动追踪或未知点击结果均不补点', async () => {
  for (const change of [h=>h.adv({chapter:11}), h=>h.set({trainer:{id:77,since:1700000000}}), h=>h.disable()]) {
    const h=harness(); h.block(true); h.ctl.observe(h.track,h.current()); await h.tick();
    change(h); h.block(false); await h.tick(); assert.deepEqual(h.calls,[]); assert.equal(h.ctl.active,false);
  }
  const h=harness(); h.fail(); h.ctl.observe(h.track,h.current()); await h.tick(); await h.tick();
  assert.deepEqual(h.calls,[83]); assert.equal(h.ctl.active,true);
  h.advance(16000); h.block(true); await h.tick(); assert.equal(h.ctl.active,true);
  h.block(false); await h.tick(); assert.equal(h.ctl.active,false); assert.deepEqual(h.calls,[83]);
});

test('原图已在当前地图或指定图不可用时不重开、不选择替代图', async () => {
  const h=harness('off'); h.track.returnChapter=10; h.ctl.observe(h.track,h.current()); await h.tick(); assert.deepEqual(h.calls,[]);
  const x=harness('custom'); x.setConfig({mode:'custom',chapter:200,enabled:true}); x.ctl.observe(x.track,x.current()); await x.tick(); assert.deepEqual(x.calls,[]);
});

test('完整 HUD 实入口：垫步关闭时实际进捕获图，捕获后无新候选也返回追踪前章节', async () => {
  const { legacyBoot:boot } = require('./hud-selection-fixture.cjs');
  const h = boot();
  const original = h.snapshot().adv.chapter;
  h.setSave({ ...h.snapshot(), wildN: 198 });
  h.tick(); await flush(); h.tick();
  assert.deepEqual(h.actions, [0]);
  h.unavailable();
  h.setSave({ ...h.snapshot(), wildN: 201,
    mons: [{ id: 10, shiny: true, uid: 'capture-200', wk: 200 }],
    adv: { ...h.snapshot().adv, battle: { kind:'wild', wk: 200 } } });
  h.tick(); await flush(); assert.deepEqual(h.actions,[0]);
  h.setSave({ ...h.snapshot(), adv: { ...h.snapshot().adv, battle: null } });
  h.tick(); await flush(); h.tick();
  assert.deepEqual(h.actions,[0,original]);
  assert.equal(h.snapshot().adv.chapter,original);
  h.tick(); await flush(); assert.deepEqual(h.actions,[0,original]);
});
