'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{boot}=require('./hud-selection-fixture.cjs');
const wait=()=>new Promise(setImmediate);
test('用户主动喂糖、性格及今日入口不由尚未执行的路闪近窗口禁止，实际操作锁与自动培育优先级保留',async()=>{
  let candy,nature,nursery,today;
  const h=boot({clock:true,setup(c){
    c.PCG_CANDY_UI={mount:(_$,options)=>{candy=options;return {pulse(){},tick(){}};}};
    c.PCG_NATURE_UI={mount:(_$,options)=>{nature=options;return {pulse(){},tick(){}};}};
    const n=c.PCG_NURSERY_TASK_UI.bind;c.PCG_NURSERY_TASK_UI.bind=($,options)=>{nursery=options;return n($,options);};
    const t=c.PCG_TODAY_RUNTIME.bind;c.PCG_TODAY_RUNTIME.bind=(host,visible,options)=>{today=options;return t(host,visible,options);};
  }});
  await wait();h.tick();h.elements.get('pc-road-auto-recommend').onclick();h.setSave({...h.snapshot(),wildN:165});h.tick();
  h.elements.get('pc-tab-growth').onclick();
  assert.match(nursery.guard(false).trackingReason,/路闪临近入图窗口/);
  assert.equal(candy.guard(false),true,'手动喂糖不能因尚未开始进图而阻断');
  assert.equal(nature.guard(false),true);
  assert.equal(today.beforeNative('evolution'),true);
  const lease=candy.lock(h.ctx.PCG_TODAY_OVERVIEW.account(h.snapshot()));
  assert.ok(lease);
  assert.equal(candy.guard(true,lease),true);
  assert.equal(candy.guard(true,{}),false);
  assert.equal(nature.guard(false),false,'真实原生调用执行锁应互斥');
  assert.equal(today.beforeNative('evolution'),false);
  assert.equal(nursery.guard(false).operationIdle,false);
  candy.unlock(lease);assert.equal(nature.guard(false),true);
});
