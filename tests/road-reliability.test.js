const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');
const plain = x => JSON.parse(JSON.stringify(x));
const now = new Date(2026, 11, 22, 12).getTime();
function target(c, s, extra = {}) {
  return { id: 10, rate: 255, K: 200, chId: 0, j: 3, entryK: 197, entries: [197, 198],
    scope: c.PCG_BERRIES.scope(s), lastBase: s.wildN, tier: 0, probability: 1, ...extra };
}
test('日志高频观察去重，跨章、落点与实遇保留事实，导出没有账号和UID', async () => {
  const writes = [], c = load();
  const s = freeze(save({ trainer: { id: 'SECRET-ACCOUNT', since: 123456789 }, wildN: 180,
    mons: [{ uid: 'SECRET-UID' }], adv: { chapter: 0, node: 2 } }));
  const journal = c.PCG_ROAD_JOURNAL.create({ clock: () => now,
    storage: { get: async () => ({}), set: async x => writes.push(plain(x)) } });
  const t = target(c, s);
  await journal.sync(s);
  for (let i = 0; i < 100; i++) { journal.observe(t, s, { state: 'pending' }); journal.observe(t, s); }
  assert.ok(journal.list().length <= 2);
  const next = { ...s, wildN: 200, adv: { chapter: 1, node: 0, battle: { wk: 200, enemies: [{ id: 11, shiny: true }] } } };
  journal.observe({ ...t, chId: 1, restarted: true }, next);
  assert.ok(journal.list().some(r => r.type === 'landing'));
  assert.equal(journal.list().find(r => r.type === 'encounter').enemy, 11);
  const exported = journal.exportText();
  assert.doesNotMatch(exported, /SECRET|trainer|scope|uid/i);
  assert.doesNotMatch(exported, /已核实异色入包/);
  await journal.flush(); assert.equal(writes.length, 1);
  const other = { ...s, trainer: { id: 77, since: 77 } };
  await journal.sync(other); assert.equal(journal.list().length, 0);
  await journal.sync(s); assert.ok(journal.list().length > 0);
});
test('日志迟到读取合并新增事件，清空不被旧读取复活，失败后可重试', async () => {
  let finish, failures = 1, saved;
  const c = load(), s = save(), t = target(c, s);
  const journal = c.PCG_ROAD_JOURNAL.create({ clock: () => now, storage: {
    get: () => new Promise(r => { finish = r; }),
    set: async x => { if (failures--) throw Error('暂缺'); saved = x; }
  } });
  const pending = journal.sync(s); await Promise.resolve();
  journal.record('control', '手动停止', t, s);
  journal.clear();
  finish({ ['pcg.roadJournal.v1.' + c.PCG_BERRIES.scope(s)]: [{ at: now, type: 'state', text: '旧记录' }] });
  await pending; await journal.flush(); await journal.flush();
  assert.equal(journal.list().length, 0); assert.ok(saved);
  for (let i = 0; i < 250; i++) journal.record('state', '状态' + i, t, s);
  assert.equal(journal.list().length, 200);
});
function synthetic(c, score) {
  const original = c.PCG_ENCOUNTERS.create;
  c.PCG_ENCOUNTERS.create = (s, at) => ({ ...original(s, at), nodes: () => Array(8).fill({}),
    predict: () => ({ candidates: [{ id: 10, probability: score(s, at) }] }) });
  c.PCG_CAPTURE_OUTCOME.evaluate = (s, row, K, odds) => ({ state: odds.captureChance(10, 255) > 0 ? 'catch' : 'flee' });
}
test('树果组合只选固定K有改善的最少用量，不因稀有度盲目吃果', () => {
  const c = load();
  synthetic(c, s => s.buffs?.rare?.key === 'cheri-berry' ? 1 : s.buffs?.dex ? 0.7 : 0.5);
  const s = freeze(save({ wildN: 190, items: { 'cheri-berry': 2, 'enigma-berry': 2 }, adv: { chapter: 0, unlocked: 1 } }));
  const before = JSON.stringify(s), t = target(c, s), plan = c.PCG_TARGET_BERRIES.choose(t, s, { now });
  assert.deepEqual(plain(plan.keys), ['cheri-berry']);
  assert.equal(JSON.stringify(s), before);
  synthetic(c, () => 1);
  assert.equal(c.PCG_TARGET_BERRIES.choose(t, s, { now }).key, null);
});
test('树果可以组成双果方案且逐颗重算，不覆盖现有效果，不借用另一背包', () => {
  const c = load();
  synthetic(c, s => s.buffs?.rare?.key === 'cheri-berry' && s.buffs?.dex ? 1 : 0.4);
  let s = save({ wildN: 190, items: { 'cheri-berry': 2, 'enigma-berry': 2 }, adv: { chapter: 0, unlocked: 1 } });
  const t = target(c, s), first = c.PCG_TARGET_BERRIES.choose(t, s, { now });
  assert.deepEqual(plain(first.keys), ['cheri-berry', 'enigma-berry']);
  s = { ...s, buffs: { rare: { key: 'cheri-berry', until: now + 3600000 } } };
  const second = c.PCG_TARGET_BERRIES.choose(t, s, { now });
  assert.deepEqual(plain(second.keys), ['enigma-berry']);
  s = { ...s, items: {}, link: { from: 'kanto', to: 'johto', side: 'from', stash: { items: { 'enigma-berry': 99 } } } };
  assert.equal(c.PCG_TARGET_BERRIES.choose(t, s, { now }).key, null);
});
test('捕获果和星桃果必须单独授权，未生效不把假设计入真实捕获结论', () => {
  const c = load(); synthetic(c, () => 1);
  c.PCG_CAPTURE_OUTCOME.evaluate = (s, row, K, odds) => ({ state: odds.at(0).captureMult >= 1.25 ? 'catch' : 'flee' });
  const s = freeze(save({ wildN: 190, items: { 'razz-berry': 2, 'golden-razz-berry': 2, 'starf-berry': 1 }, adv: { chapter: 0, unlocked: 1 } }));
  const t = target(c, s);
  assert.equal(c.PCG_TARGET_BERRIES.choose(t, s, { now }).key, null);
  assert.equal(c.PCG_TARGET_BERRIES.choose(t, s, { now, allowCapture: true }).key, 'razz-berry');
  assert.equal(c.PCG_CAPTURE_OUTCOME.evaluate(s, t, 200, c.PCG_ACTUAL_ODDS.create(s, now)).state, 'flee');
  const shinyTarget = { ...t, tier: 1 };
  assert.equal(c.PCG_TARGET_BERRIES.choose(shinyTarget, s, { now, allowCapture: true }).key, null);
  assert.deepEqual(plain(c.PCG_TARGET_BERRIES.choose(shinyTarget, s, { now, allowCapture: true, allowShiny: true }).keys), ['starf-berry', 'razz-berry']);
});
test('抵达区间检查中间变更点，早中晚相同也不能漏掉果效到期', () => {
  const c = load(), s = freeze(save({ wildN: 190, buffs: { dex: { key: 'enigma-berry', until: now + 120000 } } }));
  const t = target(c, s), seen = [];
  c.PCG_CAPTURE_OUTCOME.evaluate = () => ({ state: 'catch' });
  const result = c.PCG_ARRIVAL_RISK.assess(t, s, [60000, 240000], { now,
    create: (save, at) => { seen.push(at); return { nodes: () => Array(8).fill({}),
      predict: () => ({ candidates: [{ id: at >= now + 120000 && at < now + 120001 ? 11 : 10, probability: 1 }] }) }; },
    odds: () => ({ eligible: () => true }) });
  c.PCG_CAPTURE_OUTCOME.evaluate = () => ({ state: 'catch' });
  assert.equal(result.level, 'risk');
  assert.ok(seen.includes(now + 120000));
});
test('没有稳定ETA不猜抵达，跨昼夜潮汐和巴黎日期边界都进入检查点', () => {
  const c = load(), s = save(), t = target(c, s);
  assert.equal(c.PCG_ARRIVAL_RISK.assess(t, s, null, { now }).level, 'unknown');
  assert.equal(c.PCG_ARRIVAL_RISK.assess(t, s, [1, 9 * 3600000], { now }).level, 'unknown');
  const start = new Date(2026, 11, 22, 19, 59).getTime();
  const points = c.PCG_ARRIVAL_RISK.boundaries(s, start, start + 8 * 3600000);
  assert.ok(points.includes(new Date(2026, 11, 22, 20).getTime()));
  assert.ok(points.some(at => c.PCG_ENCOUNTERS.parisDay(at) !== c.PCG_ENCOUNTERS.parisDay(at - 1)) ||
    c.PCG_ENCOUNTERS.parisDay(start) === c.PCG_ENCOUNTERS.parisDay(start + 8 * 3600000));
});
test('手机可视区域缩放偏移与软键盘事件合并，旧浏览器有回退', () => {
  const frames = [], handlers = {}, vars = {}, c = load({ innerWidth: 400, innerHeight: 800,
    visualViewport: { width: 240, height: 320, offsetLeft: 35, offsetTop: 180,
      addEventListener: (event, fn) => { handlers[event] = fn; } },
    addEventListener() {}, requestAnimationFrame: fn => { frames.push(fn); return frames.length; } });
  let paints = 0;
  c.PCG_HUD_VIEWPORT.bind({ dataset: {}, style: { getPropertyValue: key => vars[key], setProperty: (key, value) => { vars[key] = value; } } }, () => paints++);
  assert.equal(c.PCG_HUD_VIEWPORT.read().bottom, 500);
  handlers.resize(); handlers.scroll(); assert.equal(frames.length, 1);
  c.visualViewport.height = 260; frames.shift()();
  assert.equal(vars['--pc-view-height'], '260px'); assert.equal(paints, 2);
  c.visualViewport = null; assert.equal(c.PCG_HUD_VIEWPORT.read().width, 400);
});

test('进图等待与投球条件变更去重并记录，导出不包含实时个体标识', () => {
  const c = load(), s = save(), t = target(c, s), journal = c.PCG_ROAD_JOURNAL.create({ clock: () => now });
  for (let i = 0; i < 20; i++) journal.navigation(t, s, '等待战斗结算，最晚入图 k=198');
  assert.equal(journal.list().filter(r => r.type === 'navigation').length, 1);
  journal.observe(t, s, { state: 'pending' });
  journal.observe(t, s);
  assert.equal(journal.list().filter(r => r.type === 'conditions').length, 1);
  const changed = { ...s, buffs: { capture: { key: 'golden-razz-berry', until: Date.now() + 60000 } } };
  journal.observe(t, changed);
  assert.equal(journal.list().filter(r => r.type === 'conditions').length, 2);
  assert.doesNotMatch(journal.exportText(), /trainer|uid|scope/);
});

test('停止原因直达日志只显示同精确物种与目标K，查看全部后恢复普通记录',()=>{
  const out={rows:[],replaceChildren(...rows){this.rows=rows;}},status={},all={},exp={},clear={};
  const box={open:true,querySelector:s=>({'ol':out,'[role="status"]':status,'[data-journal="all"]':all,'[data-journal="export"]':exp,'[data-journal="clear"]':clear}[s]),addEventListener(){}};
  const ctx=load({document:{createElement:()=>({})}}),now=Date.now();
  const journal={list:()=>[{at:now,type:'state',text:'目标停止',target:25,K:100},{at:now,type:'state',text:'其他场次',target:25,K:101},{at:now,type:'state',text:'其他精灵',target:10,K:100}]};
  const ui=ctx.PCG_ROAD_JOURNAL.bind({querySelector:()=>box},journal);
  ui.focusRound(25,100);assert.equal(out.rows.length,1);assert.match(out.rows[0].textContent,/目标停止/);assert.equal(all.hidden,false);
  ui.focusRound(25,99);assert.equal(out.rows.length,0);assert.match(status.textContent,/暂无本轮记录/);
  all.onclick();assert.equal(out.rows.length,3);assert.equal(all.hidden,true);
});
