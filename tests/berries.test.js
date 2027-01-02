const test = require('node:test');
test('目标吃果在更早入图前触发，实时来源异常和同类效果不放行', () => {
  const ctx = load(), rules = ctx.PCG_BERRIES;
  const current = save({ wildN: 180, items: { 'nanab-berry': 2 }, adv: { chapter: 0, unlocked: 1, node: 2 } });
  const track = { id: 580, chId: 0, K: 200, entryK: 185, entries: [185, 186], lastBase: 180,
    scope: rules.scope(current), origin: ctx.PCG_TRACKING_CONTROLLER.anchor(current) };
  // 此例只验证时机与来源保护，树果收益比较由独立真实预测集成测试覆盖。
  const planner = { choose: (t, s) => ({ key: s.items?.['nanab-berry'] && !rules.active(s, 'rare') ? 'nanab-berry' : null,
    reason: rules.active(s, 'rare') ? '同类果效生效中，不覆盖' : '缺货或已无改善' }) };
  const opts = { enabled: true, autoTrack: true, mode: 'rarity', now: Date.now(), lead: 5, planner };
  assert.equal(rules.targetPlan(track, current, opts).ready, true, '距目标20场但即将进图，应提前吃果');
  assert.equal(rules.targetPlan(track, null, opts).ready, false);
  assert.equal(rules.targetPlan({ ...track, failure: '来源异常' }, current, opts).ready, false);
  assert.equal(rules.targetPlan(track, { ...current, wildN: 179 }, opts).ready, false);
  assert.equal(rules.targetPlan(track, current, { ...opts, retryAt: opts.now + 1000 }).ready, false);
  assert.equal(rules.targetPlan(track, current, { ...opts, eta: [3000000, 3100000] }).ready, false);
  const other = { ...current, buffs: { rare: { key: 'bluk-berry', until: opts.now + 50000 } } };
  assert.match(rules.targetPlan(track, other, opts).reason, /同类.*不覆盖/);
  assert.equal(rules.targetPlan(track, { ...current, wildN: 200 }, opts).ready, false);
  assert.match(rules.targetPlan(track, { ...current, items: {} }, opts).reason, /缺货/);
});
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');
const now = Date.now();
const ctx = load(), rules = ctx.PCG_BERRIES;
const plain = value => JSON.parse(JSON.stringify(value));

test('路闪树果列出名称、数量和效果，培育屋相关树果不进入列表', () => {
  const items = Object.fromEntries(Object.keys(rules.catalog).map((key, i) => [key, i + 1]));
  const rows = rules.inventory(freeze(save({ items })), [], now);
  assert.equal(rows.length, 11);
  assert.equal(rows.filter(r => r.automatic).length, 11);
  assert.equal(rows.find(r => r.key === 'golden-razz-berry').effect, '捕获概率 ×1.5');
  assert.equal(rows.find(r => r.key === 'starf-berry').effect, '闪光概率 ×2');
  assert.ok(rows.every(r => !r.nursery));
  assert.ok(!rows.some(r => /berry-oran|berry-pecha|berry-sitrus|belue-berry/.test(r.key)));
  assert.equal(rows.filter(r => r.automatic).every(r => r.minutes === 60), true);
});

test('培育屋果子即使只在另一背包或旧选择中存在也隐藏，未知树果仍保守展示', () => {
  const nursery = ['berry-oran', 'berry-pecha', 'berry-sitrus', 'belue-berry'];
  const snapshot = freeze(save({ items: { 'new-berry': 2 }, link: { from: 'kanto', to: 'johto', side: 'to',
    stash: { items: Object.fromEntries(nursery.map(key => [key, 99])) } } }));
  const before = JSON.stringify(snapshot), rows = rules.inventory(snapshot, nursery, now);
  assert.deepEqual(plain(rows.map(r => r.key)), ['new-berry']);
  assert.equal(rows[0].automatic, false);
  assert.deepEqual(plain(rules.due(snapshot, nursery, now)), []);
  assert.equal(JSON.stringify(snapshot), before);
  const onlyNursery = save({ items: Object.fromEntries(nursery.map(key => [key, 1])) });
  const html = ctx.PCG_BERRY_UI.render({ rows: rules.inventory(onlyNursery, [], now), loaded: true, scope: 'x' });
  assert.match(html, /暂无可用于路闪/);
  assert.doesNotMatch(html, /<input|橙橙果|桃桃果|文柚果|靛莓果/);
});

test('读数同时区分当前背包和另一侧背包，未知树果可显示但不可自动使用', () => {
  const s = save({ items: { 'starf-berry': 2, 'new-berry': 3 }, link: { from: 'kanto', to: 'johto', side: 'to', stash: { items: { 'golden-razz-berry': 5 } } } });
  const rows = rules.inventory(s, [], now);
  assert.equal(rows.find(r => r.key === 'starf-berry').amount, 2);
  assert.equal(rows.find(r => r.key === 'golden-razz-berry').amount, 0);
  assert.equal(rows.find(r => r.key === 'golden-razz-berry').other, 5);
  assert.equal(rows.find(r => r.key === 'new-berry').automatic, false);
});

test('目标吃果与果子管理共享冷却，结果未确认也不能跨控制器重复消费', async () => {
  let time = now, used = 0;
  const c = load(), s = save({ items: { 'nanab-berry': 2 } });
  const manager = c.PCG_BERRY_AUTO.create({ read: () => s, clock: () => time,
    storage: { get: async () => ({}), set: async () => {} }, use: async () => { used++; return { ok: false, clicked: true }; } });
  await manager.sync(s); manager.select('nanab-berry', true);
  manager.defer('nanab-berry', time + 30000);
  await manager.tick(); assert.equal(used, 0);
  time += 30001; await manager.tick(); assert.equal(used, 1);
  assert.ok(manager.availableAt('nanab-berry') > time);
});

test('同类一次只选一种，专用与未知树果不会进入自动任务', () => {
  assert.deepEqual(plain(rules.normalize(['razz-berry', 'golden-razz-berry', 'starf-berry', 'belue-berry', 'unknown'])), ['golden-razz-berry', 'starf-berry']);
  assert.deepEqual(plain(rules.normalize(['cheri-berry', 'bluk-berry', 'nanab-berry'])), ['nanab-berry']);
});

test('在效果失效时才续吃：包括同类其他果子、到期边界和库存不足', () => {
  const s = save({ items: { 'golden-razz-berry': 2, 'starf-berry': 1 }, buffs: { capture: { key: 'razz-berry', until: now + 1 } } });
  assert.deepEqual(plain(rules.due(s, ['golden-razz-berry'], now)), []);
  assert.deepEqual(plain(rules.due(s, ['golden-razz-berry'], now + 1)), ['golden-razz-berry']);
  assert.deepEqual(plain(rules.due({ ...s, items: {} }, ['golden-razz-berry'], now + 1)), []);
  const rows = rules.inventory({ ...s, items: {} }, ['golden-razz-berry'], now + 1);
  assert.equal(rows.length, 1);
  assert.match(rows[0].status, /缺货/);
});

test('地区侧的加成有效性与游戏一致，选项以账号和背包分隔', () => {
  const s = save({ buffs: { shiny: { key: 'starf-berry', until: now + 1000, side: 'from' } }, link: { from: 'kanto', to: 'johto', side: 'to' } });
  assert.equal(rules.active(s, 'shiny', now), null);
  const other = { ...s, link: { ...s.link, side: 'from' } };
  assert.ok(rules.active(other, 'shiny', now));
  assert.notEqual(rules.scope(s), rules.scope(other));
  assert.notEqual(rules.scope(s), rules.scope({ ...s, trainer: { ...s.trainer, id: 99 } }));
});

function harness(options = {}) {
  let current = freeze(save({ items: { 'golden-razz-berry': 3, 'razz-berry': 2, 'starf-berry': 2 } })), time = now;
  const calls = [], writes = [];
  let stored = options.stored || {};
  const read = () => current;
  const manager = ctx.PCG_BERRY_AUTO.create({ read, clock: () => time,
    storage: options.storage || { get: async () => ({ [ctx.PCG_BERRY_AUTO.STORAGE_KEY]: stored }), set: async value => { writes.push(value); stored = value[ctx.PCG_BERRY_AUTO.STORAGE_KEY]; } },
    canRun: options.canRun || (() => true),peekPending:options.peekPending,resetPending:options.resetPending,
    use: options.use || (async (key, valid) => {
      if (!valid()) return { ok: false };
      calls.push(key);
      const family = rules.catalog[key].family;
      current = freeze({ ...current, items: { ...current.items, [key]: current.items[key] - 1 }, buffs: { ...current.buffs, [family]: { key, until: time + 3600000 } } });
      return { ok: true };
    })
  });
  return { manager, calls, writes, read, setSave: s => { current = freeze(s); }, advance: ms => { time += ms; } };
}

test('新功能不默认选中任何果子，明确勾选后只吃一颗，到期才再吃', async () => {
  const h = harness(); await h.manager.sync(h.read()); await h.manager.tick();
  assert.equal(h.calls.length, 0);
  assert.equal(h.manager.select('golden-razz-berry', true), true);
  await h.manager.tick();
  assert.deepEqual(h.calls, ['golden-razz-berry']);
  await h.manager.tick();
  h.advance(3599999); await h.manager.tick();
  assert.equal(h.calls.length, 1);
  h.advance(1); await h.manager.tick();
  assert.equal(h.calls.length, 2);
  assert.equal(h.read().items['golden-razz-berry'], 1);
});

test('更换同类选择不覆盖有效加成，取消或全部暂停后不再消耗', async () => {
  const h = harness(); await h.manager.sync(h.read());
  h.manager.select('razz-berry', true); await h.manager.tick();
  h.manager.select('golden-razz-berry', true);
  assert.deepEqual(plain(h.manager.state().selected), ['golden-razz-berry']);
  await h.manager.tick(); assert.equal(h.calls.length, 1);
  h.advance(3600000); h.manager.select('golden-razz-berry', false); await h.manager.tick();
  assert.equal(h.calls.length, 1);
  h.manager.select('starf-berry', true); h.manager.clear(); await h.manager.tick();
  assert.equal(h.calls.length, 1);
});

test('持久化仅写扩展命名键，刷新后恢复当前账号和背包的选择', async () => {
  const h = harness(); await h.manager.sync(h.read());
  h.manager.select('starf-berry', true); await h.manager.saved();
  assert.deepEqual(Object.keys(h.writes[0]), ['pcg.autoBerries.v1']);
  const settings = h.writes[0]['pcg.autoBerries.v1'];
  const second = harness({ stored: settings }); await second.manager.sync(second.read());
  assert.deepEqual(plain(second.manager.state().selected), ['starf-berry']);
  second.setSave({ ...second.read(), trainer: { id: 99, since: 999 } });
  await second.manager.sync(second.read());
  assert.deepEqual(plain(second.manager.state().selected), []);
});

test('缺货后继续等待补货，操作失败有冷却，正在进图时不启动吃果', async () => {
  let attempts = 0;
  const failed = harness({ use: async () => { attempts++; return { ok: false, reason: '按钮不存在' }; } });
  await failed.manager.sync(failed.read()); failed.manager.select('starf-berry', true);
  await failed.manager.tick(); await failed.manager.tick(); assert.equal(attempts, 1);
  failed.advance(30000); await failed.manager.tick(); assert.equal(attempts, 2);
  const busy = harness({ canRun: () => false }); await busy.manager.sync(busy.read()); busy.manager.select('starf-berry', true);
  await busy.manager.tick(); assert.equal(busy.calls.length, 0);
  const h = harness(); await h.manager.sync(h.read()); h.manager.select('starf-berry', true);
  h.setSave({ ...h.read(), items: {} }); await h.manager.tick(); assert.equal(h.calls.length, 0);
  h.setSave({ ...h.read(), items: { 'starf-berry': 1 } }); await h.manager.tick(); assert.equal(h.calls.length, 1);
});

test('异步操作中取消选择会使点击校验失效，不并发消费', async () => {
  let finish, valid;
  const h = harness({ use: (key, check) => { valid = check; return new Promise(resolve => { finish = resolve; }); } });
  await h.manager.sync(h.read()); h.manager.select('starf-berry', true);
  const task = h.manager.tick(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.manager.busy, true);
  assert.equal(await h.manager.tick(), false);
  h.manager.select('starf-berry', false);
  assert.equal(valid(), false); finish({ ok: false }); await task;
  assert.equal(h.manager.busy, false);
});

test('渲染果子列表不会使用物品，数量为零的已选项仍可取消', () => {
  const s = freeze(save({ items: { 'berry-oran': 2, 'belue-berry': 1, 'starf-berry': 0 } }));
  const before = JSON.stringify(s);
  const html = ctx.PCG_BERRY_UI.render({ rows: rules.inventory(s, ['starf-berry'], now), loaded: true, scope: 'x' });
  assert.match(html, /星桃果/); assert.match(html, /缺货/); assert.doesNotMatch(html, /靛莓果|橙橙果/);
  assert.doesNotMatch(html, /data-berry="belue-berry"/);
  assert.match(html, /data-berry="starf-berry" checked aria-label/);
  assert.equal(JSON.stringify(s), before);
});

test('续吃同一种果仅更新时间，不改变预测缓存；真正过期或更换权重果仍失效', () => {
  const s = save({ buffs: { rare: { key: 'nanab-berry', until: now + 10000 } } });
  const key = ctx.PCG_ENCOUNTERS.create(s, now).cacheKey();
  const renewed = { ...s, buffs: { rare: { key: 'nanab-berry', until: now + 3610000 } } };
  assert.equal(ctx.PCG_ENCOUNTERS.create(renewed, now).cacheKey(), key);
  assert.notEqual(ctx.PCG_ENCOUNTERS.create(s, now + 10001).cacheKey(), key);
});
test('切换账号等待待写选项，两个账号的选择不会被过早读取覆盖', async () => {
  const key = ctx.PCG_BERRY_AUTO.STORAGE_KEY;
  let stored = {}, finishWrite, reads = 0;
  const h = harness({ storage: {
    get: async () => { reads++; return { [key]: stored }; },
    set: value => new Promise(resolve => { finishWrite = () => { stored = value[key]; resolve(); }; })
  } });
  await h.manager.sync(h.read());
  const first = h.read(), firstScope = rules.scope(first);
  h.manager.select('starf-berry', true);
  await new Promise(resolve => setImmediate(resolve));
  h.setSave({ ...first, trainer: { id: 99, since: 999 } });
  const switching = h.manager.sync(h.read());
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(reads, 1);
  assert.equal(h.manager.state().loaded, false);
  finishWrite(); await switching;
  assert.deepEqual(plain(h.manager.state().selected), []);
  h.manager.select('golden-razz-berry', true);
  await new Promise(resolve => setImmediate(resolve));
  finishWrite(); await h.manager.saved();
  assert.deepEqual(plain(stored[firstScope]), ['starf-berry']);
  assert.deepEqual(plain(stored[rules.scope(h.read())]), ['golden-razz-berry']);
  h.setSave(first); await h.manager.sync(first);
  assert.deepEqual(plain(h.manager.state().selected), ['starf-berry']);
});

test('旧账号迟到的选项读取不会替换新账号选择或授权消费', async () => {
  const key = ctx.PCG_BERRY_AUTO.STORAGE_KEY, reads = [];
  const h = harness({ storage: { get: () => new Promise(resolve => reads.push(resolve)), set: async () => {} } });
  const firstScope = rules.scope(h.read()), firstLoad = h.manager.sync(h.read());
  await new Promise(resolve => setImmediate(resolve));
  h.setSave({ ...h.read(), trainer: { id: 99, since: 999 } });
  const secondScope = rules.scope(h.read()), secondLoad = h.manager.sync(h.read());
  await new Promise(resolve => setImmediate(resolve));
  reads[1]({ [key]: { [secondScope]: ['golden-razz-berry'] } }); await secondLoad;
  reads[0]({ [key]: { [firstScope]: ['starf-berry'] } }); await firstLoad;
  assert.deepEqual(plain(h.manager.state().selected), ['golden-razz-berry']);
  await h.manager.tick(); assert.deepEqual(h.calls, ['golden-razz-berry']);
});

test('扩展存储不可用时仍可手动选择，切号后缓存只供展示，等待授权核实', async () => {
  const h = harness({ storage: {
    get: async () => { throw new Error('读取失败'); },
    set: async () => { throw new Error('写入失败'); }
  } });
  const first = h.read();
  await h.manager.sync(first);
  assert.equal(h.manager.state().loaded, true);
  assert.equal(h.manager.state().persistent, false);
  h.manager.select('starf-berry', true); await h.manager.saved();
  assert.match(h.manager.state().message, /未能保存/);
  h.setSave({ ...first, trainer: { id: 99, since: 999 } });
  await h.manager.sync(h.read());
  assert.deepEqual(plain(h.manager.state().selected), []);
  h.setSave(first); await h.manager.sync(first);
  assert.deepEqual(plain(h.manager.state().selected), ['starf-berry']);
  await h.manager.tick(); assert.deepEqual(h.calls, []);
});

test('果子卡片分开呈现库存、效果和真实剩余时间，开关可访问且渲染不消费', () => {
  const s = freeze(save({ items: { 'golden-razz-berry': 467, 'starf-berry': 321 },
    buffs: { capture: { key: 'golden-razz-berry', until: now + 3902000 } },
    link: { from: 'kanto', to: 'johto', side: 'from', stash: { items: { 'golden-razz-berry': 1000 } } } }));
  const before = JSON.stringify(s);
  const html = ctx.PCG_BERRY_UI.render({ rows: rules.inventory(s, ['golden-razz-berry'], now), loaded: true, scope: 'x' });
  assert.match(html, /role="switch"/);
  assert.match(html, /当前背包库存">×467/);
  assert.match(html, /另一背包 ×1,000/);
  assert.match(html, /pc-berry-effect">捕获概率 ×1.5<\/span>/);
  assert.match(html, /pc-berry-timer">剩余 1:05:02/);
  assert.match(html, /pc-berry-duration">每颗 60 分钟/);
  assert.equal(JSON.stringify(s), before);
  const unknown = ctx.PCG_BERRY_UI.render({ rows: [{ key: '<unknown>', name: '<img src=x>', amount: 1,
    effect: '<script>bad</script>', status: '未核对', automatic: false }], loaded: true, scope: 'x' });
  assert.doesNotMatch(unknown, /<img|<script>/);
  assert.match(unknown, /disabled aria-label/);
  assert.match(unknown, /&lt;script&gt;/);
});

test('刷新时读取授权短暂失败会重新加载，手动全部暂停后不再恢复旧授权', async () => {
  const key = ctx.PCG_BERRY_AUTO.STORAGE_KEY;
  for (const stop of [false, true]) {
    let reads = 0;
    const h = harness({ storage: {
      get: async () => {
        if (++reads === 1) throw new Error('暂时不可用');
        return { [key]: { [rules.scope(h.read())]: ['starf-berry'] } };
      },
      set: async () => {}
    } });
    await h.manager.sync(h.read());
    assert.equal(h.manager.state().enabled, 0);
    if (stop) h.manager.clear();
    h.advance(3001);
    await h.manager.sync(h.read());
    await h.manager.tick();
    assert.deepEqual(h.calls, stop ? [] : ['starf-berry']);
    assert.equal(reads, stop ? 1 : 2);
  }
});

test('离线结算后的空加成槽不影响已授权树果显示和到期检查', () => {
  const s = freeze(save({ items: { 'starf-berry': 2 }, buffs: { shiny: null } }));
  assert.equal(rules.inventory(s, ['starf-berry'])[0].selected, true);
  assert.deepEqual(plain(rules.due(s, ['starf-berry'])), ['starf-berry']);
});

test('按追踪目标选择对应稀有度或补图鉴果子', () => {
  const track = (id, chId = 0) => ({ id, chId });
  assert.equal(rules.targetKey(track(580), save(), 'rarity'), 'nanab-berry');
  assert.equal(rules.targetKey(track(55), save(), 'rarity'), 'bluk-berry');
  assert.equal(rules.targetKey(track(54), save(), 'rarity'), 'cheri-berry');
  assert.equal(rules.targetKey(track(150), save(), 'rarity'), null);
  assert.equal(rules.targetKey(null, save(), 'rarity'), null);
  assert.equal(rules.targetKey(track(580), save(), 'dex'), 'enigma-berry');
  assert.equal(rules.targetKey(track(580), save({ dex: { 580: { regs: { kanto: 1 } } } }), 'dex'), 'nanab-berry');
});

test('每果独立保底库存与目标时长：默认到期续吃，明确设置才同果补时', () => {
  const s=save({items:{'starf-berry':6},buffs:{shiny:{key:'starf-berry',until:now+3600000}}});
  assert.equal(rules.plan(s,'starf-berry',{},now),null);
  assert.equal(rules.plan(s,'starf-berry',{duration:120,reserve:6},now),null);
  assert.equal(rules.plan(s,'starf-berry',{duration:120,reserve:5},now).stack,true);
  const full={...s,buffs:{shiny:{key:'starf-berry',until:now+7*3600000}}};
  assert.equal(rules.plan(full,'starf-berry',{duration:480,reserve:0},now).stack,true,'native permits the last full hour');
  for(const minutes of [426,475,476,480]){
    const excess={...full,buffs:{shiny:{key:'starf-berry',until:now+minutes*60000}}};
    assert.equal(rules.plan(excess,'starf-berry',{duration:480,reserve:0},now),null,'avoid losing more than five minutes');
  }
  const edge={...full,buffs:{shiny:{key:'starf-berry',until:now+425*60000}}};
  assert.equal(rules.plan(edge,'starf-berry',{duration:480,reserve:0},now).stack,true);
  assert.equal(rules.plan({...s,buffs:{shiny:{key:'starf-berry',until:now+3*3600000}}},'starf-berry',{duration:120},now),null);
  const opposite={...s,items:{'golden-razz-berry':20},buffs:{capture:{key:'razz-berry',until:now+1000}}};
  assert.equal(rules.plan(opposite,'golden-razz-berry',{duration:480,reserve:0},now),null);
});

test('保留库存也限制智能目标消费；刷新后保存时长和库存并按账号隔离', async()=>{
  const h=harness();await h.manager.sync(h.read());
  h.manager.configure('starf-berry',{duration:180,reserve:2});
  h.manager.select('starf-berry',true);await h.manager.saved();
  assert.equal(h.manager.canSpend(h.read(),'starf-berry'),false);
  await h.manager.tick();assert.deepEqual(h.calls,[]);
  const stored=h.writes.at(-1)[ctx.PCG_BERRY_AUTO.STORAGE_KEY], second=harness({stored});await second.manager.sync(second.read());
  assert.deepEqual(plain(second.manager.state().prefs['starf-berry']),{duration:180,reserve:2});
  second.setSave({...second.read(),trainer:{id:888,since:7}});await second.manager.sync(second.read());
  assert.equal(second.manager.state().prefs['starf-berry'],undefined);
});

test('未确认消费不在冷却结束后重复；库存扣一与有效期增加同时成立才恢复',async()=>{
  let attempts=0;
  const h=harness({use:async()=>{attempts++;return {ok:false,clicked:true};}});
  await h.manager.sync(h.read());h.manager.select('starf-berry',true);
  await h.manager.tick();h.advance(31000);await h.manager.tick();assert.equal(attempts,1);
  assert.equal(h.manager.canSpend(h.read(),'starf-berry'),false);
  await h.manager.saved();const second=harness({stored:h.writes.at(-1)[ctx.PCG_BERRY_AUTO.STORAGE_KEY]});
  await second.manager.sync(second.read());assert.equal(second.manager.canSpend(second.read(),'starf-berry'),false);
  h.setSave({...h.read(),items:{...h.read().items,'starf-berry':1}});
  assert.equal(h.manager.canSpend(h.read(),'starf-berry'),false);
  h.setSave({...h.read(),buffs:{shiny:{key:'starf-berry',until:now+3600000}}});
  assert.equal(h.manager.canSpend(h.read(),'starf-berry'),true);
  assert.equal(second.manager.reset('starf-berry'),true);
  assert.ok(second.manager.availableAt('starf-berry')>=now+30000);
});

test('刷新后的共享待核实果子在原名单外也显示；未授权重置不清日志，明确操作后仍不立即重吃',async()=>{
 let shared=null,clears=0;
 const h=harness({peekPending:async()=>shared,resetPending:async r=>{assert.equal(r.id,shared.id);clears++;shared=null;return true;}});
 shared={id:'pending',proof:rules.proof(h.read(),'starf-berry',now)};
 await h.manager.sync(h.read());assert.equal(h.manager.state(h.read()).rows.find(x=>x.key==='starf-berry').blocked,true);
 h.manager.select('starf-berry',true);await h.manager.tick();assert.equal(h.calls.length,0);
 assert.equal(h.manager.reset('starf-berry'),false);assert.equal(clears,0);
 assert.equal(await h.manager.reset('starf-berry',true),true);assert.equal(clears,1);
 await h.manager.tick();assert.equal(h.calls.length,0);
});

test('全部果子直接展示，单独修改保留量不改变续吃开关',()=>{
  const ui=load().PCG_BERRY_UI,nodes=new Map(),calls=[],$=id=>{if(!nodes.has(id))nodes.set(id,{innerHTML:'',setAttribute(){}});return nodes.get(id);};
  const state={scope:'a',loaded:true,rows:[
    {key:'a',name:'甲果',effect:'攻击',automatic:true,selected:true,amount:0},
    {key:'b',name:'乙果',effect:'攻击',automatic:true,amount:3},
    {key:'c',name:'丙果',effect:'攻击',automatic:false,amount:4},
    {key:'d',name:'丁果',effect:'防守',automatic:true,amount:5}]};
  ui.bind($,{configure:(key,cfg)=>{calls.push([key,cfg.reserve]);return true;}},()=>{});
  const list=$('pc-berry-list');ui.update(list,state);
  assert.deepEqual([...nodes.keys()].sort(),['pc-berry-go-bag','pc-berry-list','pc-berry-stop']);
  assert.equal((list.innerHTML.match(/data-berry=/g)||[]).length,4);
  assert.doesNotMatch(list.innerHTML,/data-berry-pick/);
  assert.deepEqual(calls,[]);
  list.onchange({target:{dataset:{berryReserve:'b'},value:'5'}});
  assert.deepEqual(calls,[['b',5]]);
});

test('0.6.42 独立钱包果效的旧 side 标记不再屏蔽当前果效',()=>{
  const b={key:'starf-berry',until:now+100000,side:'from'};
  const s=save({buffs:{shiny:b},items:{'starf-berry':2},link:{from:'kanto',to:'johto',side:'to',stash:{buffs:{}}}});
  assert.equal(rules.active(s,'shiny',now).key,'starf-berry');
  assert.equal(rules.active({...s,link:{from:'kanto',to:'johto',side:'to'},buffWallet:true},'shiny',now).key,'starf-berry');
  assert.equal(rules.active({...s,link:{from:'kanto',to:'johto',side:'to'}},'shiny',now),null);
  assert.equal(rules.active({...s,buffs:{}},'shiny',now),null);
});

test('果子首屏按待处理、生效、已启用、库存分组，设置默认折叠但解锁入口不折叠',()=>{
 const ui=load().PCG_BERRY_UI;
 const base={automatic:true,amount:4,effect:'果效',family:'shiny',config:{duration:480,reserve:2},status:'等待'};
 const rows=[{...base,key:'starf-berry',name:'星桃果',selected:true},{...base,key:'enigma-berry',name:'谜芝果',blocked:true},{...base,key:'bluk-berry',name:'墨莓果',remaining:50000},{...base,key:'cheri-berry',name:'樱子果'}];
 const html=ui.render({scope:'a',loaded:true,rows}),keys=['待处理','当前生效','已启用续吃','可用果子'];
 assert.deepEqual([...html.matchAll(/class="pc-berry-group"[^>]*>([^<]+)/g)].map(x=>x[1]),keys);
 assert.equal((html.match(/role="switch"/g)||[]).length,4);
 assert.match(html,/data-berry-reset="enigma-berry"[^>]*>核实后解除暂停<\/button><\/div><details class="pc-berry-settings"/);
 assert.match(html,/<details class="pc-berry-settings" data-pcg-key="berry-settings:starf-berry"><summary>保持 8 小时 · 保留 ×2/);
 assert.doesNotMatch(html,/<details[^>]*\bopen\b/);
});
