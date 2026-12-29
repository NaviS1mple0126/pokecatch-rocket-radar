const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { load, save, freeze, root } = require('./helpers.cjs');
const drain = async () => { await new Promise(resolve => setImmediate(resolve)); await new Promise(resolve => setImmediate(resolve)); };

function modal(visible = false) {
  return { hidden: false, isConnected: true, visible,
    getClientRects() { return this.visible ? [{}] : []; } };
}

function boot({ selected = true, background = false, hiddenModal = false, visibleModal = false } = {}) {
  let time = new Date(2026, 11, 19, 12).getTime(), ctx;
  let snapshot = freeze(save({ items: { 'starf-berry': 2 }, buffs: { shiny: { key: 'starf-berry', until: time + 100 } } }));
  const elements = new Map(), timers = [], listeners = new Map(), clicks = [];
  const modals = [...hiddenModal ? [modal(false)] : [], ...visibleModal ? [modal(true)] : []];
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [time])); }
    static now() { return time; }
  }
  function element(id) {
    const el = { id, style: {}, dataset: {}, scrollTop: 0, classList: { contains: () => false, toggle() {} },
      setAttribute() {}, querySelectorAll: () => [],
      get innerHTML() { return el.html || ''; },
      set innerHTML(html) {
        el.html = html;
        if (id !== 'pc-list') for (const m of html.matchAll(/id="([^"]+)"/g)) if (!elements.has(m[1])) elements.set(m[1], element(m[1]));
      } };
    return el;
  }
  const cell = { disabled: false, getClientRects: () => [{}], click() {
    clicks.push('berry');
    snapshot = freeze({ ...snapshot, items: { 'starf-berry': snapshot.items['starf-berry'] - 1 },
      buffs: { shiny: { key: 'starf-berry', until: time + 3600000 } } });
  } };
  const document = { hidden: background, createElement: () => element('host'), getElementById: id => elements.get(id),
    body: { appendChild: el => elements.set(el.id, el) },
    addEventListener: (name, listener) => listeners.set(name, listener),
    querySelectorAll: () => modals,
    querySelector: selector => {
      if (selector === '.modal') return modals[0] || null;
      if (selector === '#modal-root.open') return modals.find(m => m.visible) || null;
      if (selector === '#screen-adventure.active') return {};
      if (selector === '#bag-panel .bag-cell.berry[data-k="starf-berry"]') return cell;
      return null;
    } };
  const blocked = () => { throw new Error('不得直接写游戏数据或请求网络'); };
  const popup = { closed: false, focus() {} };
  const memory={},storage={async get(k){return {[k]:structuredClone(memory[k])};},async set(o){Object.assign(memory,structuredClone(o));}};
  ctx = load({ document, Date: Clock, open: () => popup, addEventListener: (name, fn) => listeners.set(name, fn), setInterval: callback => timers.push(callback), setTimeout: (fn,ms)=>ms>=5000?setTimeout(fn,ms):fn(),clearTimeout,
    localStorage: { setItem: blocked }, sessionStorage: { setItem: blocked }, fetch: blocked,
    chrome: { runtime:require('./operation-port-fixture.cjs').runtime(storage),storage:{local:storage} } });
  memory['pcg.autoBerries.v1']={[ctx.PCG_BERRIES.scope(snapshot)]:selected?['starf-berry']:[]};
  ctx.PCG_SAVE.read = () => snapshot;ctx.PCG_NATIVE_NAVIGATION.read=()=>snapshot;
  ctx.PCG_NATIVE_NAVIGATION.liveScope=()=>ctx.PCG_TODAY_OVERVIEW.account(snapshot);
  ctx.PCG_ROAD_SHINY.scan = () => ({ ready: false });
  vm.runInContext(fs.readFileSync(path.join(root, 'content.js'), 'utf8'), ctx);
  return { ctx, document, modals, elements, clicks, popup, listeners, read: () => snapshot,
    ready: async () => { await drain(); timers[0](); await drain(); },
    advance: ms => { time += ms; }, expire: () => { time += 101; }, tick: async () => { timers[0](); await drain(); },
    visible: async () => { document.hidden = false; listeners.get('visibilitychange')?.(); await drain(); } };
}

test('隐藏旧弹窗不拦截，真正可见弹窗仍拦截自动进图', () => {
  const nodes = [modal(false)], doc = { hidden: false, querySelectorAll: () => nodes, querySelector: () => nodes[0] };
  const ctx = load({ document: doc });
  assert.equal(ctx.PCG_MAP_ACTIONS.isBlocked(), false);
  nodes.push(modal(true)); assert.equal(ctx.PCG_MAP_ACTIONS.isBlocked(), true);
  nodes[1].visible = false; doc.hidden = true;
  assert.equal(ctx.PCG_MAP_ACTIONS.isBlocked(), true);
  assert.equal(ctx.PCG_MAP_ACTIONS.hasModal(), false);
});

test('隐藏弹窗节点存在时，已选树果到期后仍自动使用且只吃一颗', async () => {
  const h = boot({ hiddenModal: true }); await h.ready();
  assert.deepEqual(h.clicks, []);
  h.expire(); await h.tick();
  assert.deepEqual(h.clicks, ['berry']); assert.equal(h.read().items['starf-berry'], 1);
  await h.tick(); assert.deepEqual(h.clicks, ['berry']);
});

test('透明且不接收点击的关闭层不阻塞，仍可见的弹窗继续等待', () => {
  const node = modal(true), style = { display: 'block', visibility: 'visible', opacity: '0', pointerEvents: 'none' };
  const ctx = load({ document: { hidden: false, querySelectorAll: () => [node] }, getComputedStyle: () => style });
  assert.equal(ctx.PCG_MAP_ACTIONS.hasModal(), false);
  style.opacity = '1'; assert.equal(ctx.PCG_MAP_ACTIONS.hasModal(), true);
});

test('后台不沿用临界换图的暂停条件拦住续吃，自动进图仍保持暂停', async () => {
  const h = boot({ background: true }); await h.ready(); h.expire(); await h.tick();
  assert.deepEqual(h.clicks, ['berry']);
  assert.equal(h.ctx.PCG_MAP_ACTIONS.isBlocked(), true);
  await h.tick(); assert.equal(h.read().items['starf-berry'], 1);
});

test('真弹窗期间显示等待原因，关闭后无需重新勾选便会补续', async () => {
  const h = boot({ visibleModal: true }); await h.ready(); h.expire(); await h.tick();
  assert.deepEqual(h.clicks, []); assert.match(h.elements.get('pc-berry-message').textContent, /弹窗/);
  h.modals[0].visible = false; await h.tick();
  assert.deepEqual(h.clicks, ['berry']);
});

test('离线准备仍暂停续吃，并在果子页显示恢复方式', async () => {
  const h = boot(); await h.ready(); h.elements.get('pc-offline-open').onclick();
  h.expire(); await h.tick();
  assert.deepEqual(h.clicks, []); assert.match(h.elements.get('pc-berry-message').textContent, /离线/);
  h.elements.get('pc-offline-resume').onclick(); await drain();
  assert.deepEqual(h.clicks, ['berry']);
});

test('预测窗关闭后解除暂停，等待真实弹窗消失，连续触发也只补吃一次', async () => {
  const h = boot({ visibleModal: true }); await h.ready();
  h.elements.get('pc-offline-open').onclick(); h.expire();
  h.listeners.get('pageshow')({ persisted: false });
  await h.visible(); await h.tick();
  assert.match(h.elements.get('pc-berry-message').textContent, /离线/);
  h.popup.closed = true; await h.tick();
  assert.deepEqual(h.clicks, []);
  assert.match(h.elements.get('pc-berry-message').textContent, /弹窗/);
  h.modals[0].visible = false; await h.tick(); await h.tick();
  assert.deepEqual(h.clicks, ['berry']);
});

test('恢复浏览器缓存页时保留手动关闭的追踪与树果授权', async () => {
  for (const selected of [false, true]) {
    const h = boot({ selected }); await h.ready();
    const track = h.elements.get('pc-auto-track');
    track.checked = false; track.onchange({ target: track });
    h.elements.get('pc-offline-open').onclick(); h.expire();
    h.listeners.get('pagehide')({ persisted: true });
    h.listeners.get('pageshow')({ persisted: true }); await drain();
    assert.equal(track.checked, false);
    assert.deepEqual(h.clicks, selected ? ['berry'] : []);
  }
});

test('刷新后读取已保存授权完成就检查到期，无需再次操作界面', async () => {
  const h = boot(); h.expire(); await drain();
  assert.deepEqual(h.clicks, ['berry']);
  await h.tick(); assert.deepEqual(h.clicks, ['berry']);
});

test('重新回到前台时立即检查到期，不必等下一次后台定时器', async () => {
  const h = boot({ background: true }); await h.ready(); h.expire();
  await h.visible(); assert.deepEqual(h.clicks, ['berry']);
  await h.tick(); assert.equal(h.read().items['starf-berry'], 1);
});

test('离线返回时已过期，结算关闭后背包迟到，按钮就绪后无需重勾即可续一颗', async () => {
  const h = boot({ visibleModal: true });
  const lookup = h.document.querySelector;
  let mounted = false;
  h.document.querySelector = selector => !mounted && selector.includes('.bag-cell') ? null : lookup(selector);
  h.expire();
  await h.ready();
  assert.deepEqual(h.clicks, []);
  h.modals[0].visible = false;
  await h.tick();
  assert.deepEqual(h.clicks, []);
  mounted = true;
  h.advance(1200);
  await h.tick();
  await h.tick();
  assert.deepEqual(h.clicks, ['berry']);
  assert.equal(h.read().items['starf-berry'], 1);
});

test('果子管理迁回养成：旧续吃配置随账号保留，往返路闪及糖果培养不会重置或提前消耗', async () => {
  const h=boot({selected:true});await h.ready();
  const get=id=>h.elements.get('pc-'+id);
  get('tab-road').onclick();get('body').scrollTop=99;
  get('tab-growth').onclick();get('growth-berry').onclick();assert.equal(get('berry-panel').hidden,false);assert.equal(get('road-panel').hidden,true);
  assert.match(get('berry-list').innerHTML,/data-berry="starf-berry" checked/);
  get('tab-road').onclick();assert.equal(get('road-panel').hidden,false);assert.equal(get('body').scrollTop,99);
  get('tab-growth').onclick();get('growth-candy').onclick();assert.equal(get('growth-candy-body').hidden,false);assert.equal(get('berry-panel').hidden,true);
  assert.deepEqual(h.clicks,[]);h.expire();await h.tick();assert.deepEqual(h.clicks,['berry']);
  get('tab-road').onclick();get('tab-growth').onclick();get('growth-berry').onclick();assert.match(get('berry-list').innerHTML,/data-berry="starf-berry" checked/);
  await h.tick();assert.equal(h.read().items['starf-berry'],1);
});
