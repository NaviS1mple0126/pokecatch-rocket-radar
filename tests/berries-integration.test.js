const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');
function setup(options = {}) {
  let current = freeze(save({ items: { 'starf-berry': 2 } }));
  const clicks = [];
  const el = (label, action) => ({ disabled: false, getClientRects: () => [{}], click() { clicks.push(label); action?.(); } });
  let onAdventure = options.onAdventure !== false;
  const cell = el('berry', () => {
    current = freeze({ ...current, items: { 'starf-berry': current.items['starf-berry'] - 1 },
      buffs: { ...current.buffs, shiny: { key: 'starf-berry', until: Date.now() + 3600000 } } });
  });
  const doc = { querySelector: selector => {
    if (selector === '#screen-adventure.active') return onAdventure ? {} : null;
    if (selector === '#side [data-screen="adventure"]') return el('adventure', () => { onAdventure = true; });
    if (selector === '#modal-root.open') return options.modal ? {} : null;
    if (selector === '#bag-panel.folded .zone-head') return options.folded ? el('unfold') : null;
    if (selector === '#bag-panel .bag-cell.berry[data-k="starf-berry"]') return options.missing || options.mountOnAdventure && !onAdventure ? null : cell;
    return null;
  } };
  const blocked = () => { throw new Error('不得直接修改游戏数据'); };
  const ctx = load({ document: doc, localStorage: { setItem: blocked }, sessionStorage: { setItem: blocked },
    setTimeout: fn => { options.onWait?.(); fn(); } });
  ctx.PCG_SAVE.read = () => current;
  return { ctx, clicks, cell, read: () => current, setSave: s => { current = freeze(s); } };
}

test('自动续吃通过原有冒险导航和指定果子按钮，仅消耗一颗并校验已生效', async () => {
  const h = setup({ onAdventure: false, folded: true, mountOnAdventure: true });
  const result = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
  assert.equal(result.ok, true);
  assert.deepEqual(h.clicks, ['adventure', 'unfold', 'berry']);
  assert.equal(h.read().items['starf-berry'], 1);
  const again = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
  assert.equal(again.ok, false); assert.equal(h.read().items['starf-berry'], 1);
});

test('已有弹窗、按钮缺失或禁用时不消费、不确认别的对话框', async () => {
  for (const options of [{ modal: true }, { missing: true }]) {
    const h = setup(options), result = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
    assert.equal(result.ok, false); assert.deepEqual(h.clicks, []);
  }
  const h = setup(); h.cell.disabled = true;
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).ok, false);
  assert.deepEqual(h.clicks, []);
});

test('操作途中用户取消或账号切换时，禁止最终吃果点击', async () => {
  let valid = true;
  const h = setup({ onAdventure: false, mountOnAdventure: true, onWait: () => { valid = false; } });
  const result = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry', () => valid);
  assert.equal(result.ok, false); assert.deepEqual(h.clicks, ['adventure']);
  let second;
  second = setup({ onAdventure: false, mountOnAdventure: true, onWait: () => { second.setSave({ ...second.read(), trainer: { id: 'other', since: 1 } }); } });
  assert.equal((await second.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).ok, false);
  assert.deepEqual(second.clicks, ['adventure']);
});

test('专用培育屋树果不会误走野外吃果流程，冻结快照不会被直接修改', async () => {
  const h = setup(), before = JSON.stringify(h.read());
  const result = await h.ctx.PCG_BERRY_ACTIONS.eat('belue-berry');
  assert.equal(result.ok, false); assert.deepEqual(h.clicks, []);
  assert.equal(JSON.stringify(h.read()), before);
});

test('窄屏隐藏侧栏时使用游戏可见的冒险入口，只有真正点到果子才进入确认', async () => {
  const h = setup({ onAdventure: false, mountOnAdventure: true });
  const doc = h.ctx.document, lookup = doc.querySelector;
  doc.querySelector = selector => {
    if (selector === '#side [data-screen="adventure"]') return { getClientRects: () => [] };
    if (selector === '#tabs [data-screen="adventure"]') return lookup('#side [data-screen="adventure"]');
    return lookup(selector);
  };
  const result = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
  assert.equal(result.ok, true);
  assert.deepEqual(h.clicks, ['adventure', 'berry']);
  const missing = setup({ missing: true });
  assert.equal((await missing.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).clicked, false);
});

test('已挂载但隐藏或折叠的树果按钮直接生效，不切冒险页、不展开背包', async () => {
  const h = setup({ onAdventure: false, folded: true });
  h.cell.getClientRects = () => [];
  const before = h.read();
  const result = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
  assert.equal(result.ok, true);
  assert.deepEqual(h.clicks, ['berry']);
  assert.equal(before.items['starf-berry'], 2);
  assert.equal(h.read().items['starf-berry'], 1);
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).clicked, false);
  assert.deepEqual(h.clicks, ['berry']);
});

test('原按钮已点但效果延迟或处理器异常时不导航补点', async () => {
  for (const throws of [false, true]) {
    const h = setup({ onAdventure: false, folded: true });
    let calls = 0;
    h.cell.click = () => { calls++; if (throws) throw new Error('模拟原按钮失败'); };
    const result = await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
    assert.equal(result.ok, false);
    assert.equal(result.clicked, true);
    assert.equal(calls, 1);
    assert.deepEqual(h.clicks, []);
    assert.equal(h.read().items['starf-berry'], 2);
  }
});

test('快速续吃实时生效但未持久化时不报告成功，也不重复点击', async () => {
  const h = setup({ onAdventure: false });
  const persisted = h.read();
  h.ctx.PCG_SAVE.read = () => persisted;
  h.ctx.PCG_NATIVE_NAVIGATION.read = () => h.read();
  const result=await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');
  assert.equal(result.clicked,true);assert.equal(result.ok,false);
  assert.equal(persisted.items['starf-berry'], 2);
  assert.equal(h.read().items['starf-berry'], 1);
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).clicked, false);
  assert.deepEqual(h.clicks, ['berry']);
});

test('叠加续时必须明确授权并精确核实扣一和过期时间增加',async()=>{
  const h=setup(),t=Date.now()+3500000;
  h.setSave({...h.read(),buffs:{shiny:{key:'starf-berry',until:t}}});
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).clicked,false);
  h.cell.click=()=>{
    h.setSave({...h.read(),items:{'starf-berry':1},buffs:{shiny:{key:'starf-berry',until:t+3600000}}});
  };
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry',()=>true,{stack:true,duration:120,reserve:1})).ok,true);
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry',()=>true,{stack:true,duration:480,reserve:1})).clicked,false);
  const unknown=setup();
  unknown.setSave({...unknown.read(),buffs:{shiny:{key:'starf-berry',until:t}}});
  unknown.cell.click=()=>unknown.setSave({...unknown.read(),items:{'starf-berry':1}});
  const result=await unknown.ctx.PCG_BERRY_ACTIONS.eat('starf-berry',()=>true,{stack:true,duration:120});
  assert.equal(result.ok,false);assert.equal(result.clicked,true);
  assert.equal(result.proof.until,t);
});

test('原生桥明确失联时不从旧存档获得消费确认或点击资格',async()=>{
  const h=setup();h.ctx.PCG_NATIVE_NAVIGATION.read=()=>null;
  assert.equal((await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry')).ok,false);
  assert.deepEqual(h.clicks,[]);
});

function coordinatedFixture(h,storage,runtime){
  const scope='1700000000:42|all',client=require('../operation-client.js').create(runtime,{module:'berry'});
  h.ctx.PCG_NATIVE_NAVIGATION.read=h.read;
  h.ctx.PCG_NATIVE_NAVIGATION.liveScope=()=>scope;
  const coordination=h.ctx.PCG_BERRY_ACTIONS.createCoordinator({coordinate:client,storage,read:h.read,nativeScope:()=>h.ctx.PCG_NATIVE_NAVIGATION.liveScope()});
  return {scope,client,coordination,eat:()=>h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry',()=>true,{coordination})};
}
test('跨模块果子消费：其他模块占用时零点击，持久记录先于实际原生按钮，确认后清账',async()=>{
  const mem={},storage={async get(k){return {[k]:structuredClone(mem[k])};},async set(v){Object.assign(mem,structuredClone(v));}};
  const runtime=require('./operation-port-fixture.cjs').runtime(storage),h=setup(),a=coordinatedFixture(h,storage,runtime),blocker=require('../operation-client.js').create(runtime,{module:'nursery'});
  const lease=await blocker.hold(a.scope);assert.equal(lease.acquired,true);assert.equal((await a.eat()).clicked,false);assert.deepEqual(h.clicks,[]);
  await lease.release();
  const click=h.cell.click,k=h.ctx.PCG_BERRY_ACTIONS.journalKey(a.scope);
  h.cell.click=()=>{assert.equal(mem[k].proof.amount,2);assert.equal(mem[k].scope,a.scope);click();};
  const result=await a.eat();assert.equal(result.ok,true);assert.deepEqual(h.clicks,['berry']);assert.equal(mem[k],null);
});
test('目标果与续吃共享同一持久凭证：未核实结果跨标签阻止消费，明确解除仅清除对应记录',async()=>{
  const mem={},storage={async get(k){return {[k]:structuredClone(mem[k])};},async set(v){Object.assign(mem,structuredClone(v));}};
  const runtime=require('./operation-port-fixture.cjs').runtime(storage),h=setup(),a=coordinatedFixture(h,storage,runtime),h2=setup(),b=coordinatedFixture(h2,storage,runtime);
  let clicked=0;h.cell.click=()=>{clicked++;h.setSave({...h.read(),items:{'starf-berry':1}});};
  const r=await a.eat();assert.equal(r.clicked,true);assert.equal(r.ok,false);assert.equal(clicked,1);
  const other=await b.eat();assert.equal(other.clicked,false);assert.equal(other.pending.id,r.pending.id);assert.deepEqual(h2.clicks,[]);
  const p=await b.coordination.peek();assert.equal(p.id,r.pending.id);
  assert.equal(await b.coordination.reset({...p,id:'旧凭证'}),false);assert.equal(await b.coordination.reset(p),true);assert.deepEqual(h2.clicks,[]);
});
test('原生实时果效已变化但本地未落盘时保留意图，保存确证后才清账',async()=>{
  const mem={},storage={async get(k){return {[k]:structuredClone(mem[k])};},async set(v){Object.assign(mem,structuredClone(v));}};
  const runtime=require('./operation-port-fixture.cjs').runtime(storage),h=setup(),a=coordinatedFixture(h,storage,runtime);
  let disk=h.read();h.ctx.PCG_SAVE.read=()=>disk;
  const r=await a.eat();assert.equal(r.clicked,true);assert.equal(r.ok,false);assert.ok(r.pending);
  assert.equal(h.read().items['starf-berry'],1);assert.equal(disk.items['starf-berry'],2);
  assert.equal((await a.coordination.peek()).id,r.pending.id);assert.equal((await a.eat()).clicked,false);assert.deepEqual(h.clicks,['berry']);
  disk=h.read();assert.equal(await a.coordination.peek(),null);assert.deepEqual(h.clicks,['berry']);
});
test('实时与本地原生果子库存不同步，不发送新消费',async()=>{
  const h=setup(),disk={...h.read(),items:{'starf-berry':1}};
  h.ctx.PCG_NATIVE_NAVIGATION.read=h.read;h.ctx.PCG_SAVE.read=()=>disk;
  const r=await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry');assert.equal(r.clicked,false);assert.deepEqual(h.clicks,[]);
});
test('果子准备写入期间后台断开：保留待核实意图无真实点击，原生账号不一致也拒绝',async()=>{
  let a;const mem={},storage={async get(k){return {[k]:structuredClone(mem[k])};},async set(v){Object.assign(mem,structuredClone(v));if(Object.values(v).some(Boolean))void a.client.cancel();}};
  const runtime=require('./operation-port-fixture.cjs').runtime(storage),h=setup();a=coordinatedFixture(h,storage,runtime);
  const r=await a.eat();assert.equal(r.ok,false);assert.deepEqual(h.clicks,[]);
  const k=h.ctx.PCG_BERRY_ACTIONS.journalKey(a.scope);assert.ok(mem[k]);
  const other=setup(),b=coordinatedFixture(other,storage,runtime);assert.equal((await b.eat()).pending.id,mem[k].id);
  other.ctx.PCG_NATIVE_NAVIGATION.liveScope=()=>'+42:42|all';assert.equal((await b.eat()).clicked,false);assert.deepEqual(other.clicks,[]);
});

test('目标果已确认落盘后跨标签及果效到期也不对同一K和物种重复扣果，续果独立',async()=>{
  const mem={},storage={async get(k){return {[k]:structuredClone(mem[k])};},async set(v){Object.assign(mem,structuredClone(v));}};
  const runtime=require('./operation-port-fixture.cjs').runtime(storage),h=setup(),a=coordinatedFixture(h,storage,runtime);
  const target={id:25,K:300,tier:1,key:'starf-berry',count:1,round:'fixed'};
  const act=(h,c,t=target)=>h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry',()=>true,{coordination:c,target:t});
  assert.equal((await act(h,a.coordination)).ok,true);assert.equal(mem[h.ctx.PCG_BERRY_ACTIONS.journalKey(a.scope)],null);
  assert.equal(mem[h.ctx.PCG_BERRY_ACTIONS.targetKey(a.scope)].length,1);
  const fresh=setup(),b=coordinatedFixture(fresh,storage,runtime);
  const blocked=await act(fresh,b.coordination,{...target,tier:2,round:'replanned'});assert.equal(blocked.alreadySpent,true);assert.equal(blocked.clicked,false);assert.deepEqual(fresh.clicks,[]);
  assert.equal((await b.eat()).ok,true,'普通续吃仍是独立授权');assert.deepEqual(fresh.clicks,['berry']);
});
test('目标果回执保存失败保留原待核实凭证，恢复后核销而不是再次扣果',async()=>{
  const mem={};let denied=true;
  const storage={async get(k){return {[k]:structuredClone(mem[k])};},async set(v){if(denied&&Object.keys(v).some(k=>k.startsWith('pcg.berry.targetReceipts')))throw Error('synthetic storage failure');Object.assign(mem,structuredClone(v));}};
  const runtime=require('./operation-port-fixture.cjs').runtime(storage),h=setup(),a=coordinatedFixture(h,storage,runtime),t={id:25,K:300,tier:1,key:'starf-berry',count:1,round:'R1'};
  const act=()=>h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry',()=>true,{coordination:a.coordination,target:t});
  const first=await act();assert.equal(first.ok,false);assert.equal(first.clicked,true);assert.equal(h.clicks.length,1);
  assert.ok(mem[h.ctx.PCG_BERRY_ACTIONS.journalKey(a.scope)]);
  denied=false;assert.equal(await a.coordination.peek(),null);assert.equal(mem[h.ctx.PCG_BERRY_ACTIONS.targetKey(a.scope)].length,1);
  h.setSave({...h.read(),buffs:{},items:{'starf-berry':2}});assert.equal((await act()).alreadySpent,true);assert.equal(h.clicks.length,1);
});
