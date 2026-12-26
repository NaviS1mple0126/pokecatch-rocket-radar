const test=require('node:test'),assert=require('node:assert/strict');
const {create}=require('../native-dex-cache.js');
const {harness}=require('./native-navigation-harness.cjs');
test('图鉴原生缓存精确比较实际字段，收录/地区登记及账号变化立即重新投影，原始私人字段不传出',()=>{
 const cache=create(),raw={1:{n:1,shiny:0,regs:{kanto:1},private:'hidden',caught:5}};
 const first=cache.project(raw,'a',null);assert.deepEqual(first.dex,{1:{n:1,shiny:false,regs:{kanto:1}}});
 assert.deepEqual(cache.project(raw,'a',first.revision),{revision:first.revision});
 raw[1].caught++;assert.deepEqual(cache.project(raw,'a',first.revision),{revision:first.revision},'不影响原生白名单投影的改变无需跨桥');
 raw[1].regs.johto=1;const second=cache.project(raw,'a',first.revision);assert.ok(second.revision>first.revision);assert.equal(second.dex[1].regs.johto,1);assert.equal(first.dex[1].regs.johto,undefined);
 raw[1].shiny=1;const third=cache.project(raw,'a',second.revision);assert.equal(third.dex[1].shiny,true);
 const account=cache.project(raw,'b',third.revision);assert.ok(account.revision>third.revision);assert.ok(account.dex);
 delete raw[1];assert.deepEqual(cache.project(raw,'b',account.revision).dex,{});
});
test('真实 native bridge 路闪实时场次变化只传轻量差量，图鉴变化立即传送；强制复核仍全量',()=>{
 const h=harness({clock:true}),state=h.get();state.dex={1:{n:1,shiny:0,regs:{kanto:1},private:'hidden'}};
 h.set(state);const first=h.bridge.read();assert.equal(first.dex[1].shiny,false);
 state.wildN++;h.advance(75);const second=h.bridge.read();assert.equal(second.wildN,state.wildN);assert.equal(first.dex,second.dex);
 const delta=h.replies.at(-1).result;assert.equal(Object.hasOwn(delta.save,'dex'),false);assert.equal(typeof delta.dexRevision,'number');
 state.dex[1].regs.johto=1;state.dex[1].shiny=1;state.wildN++;h.advance(75);
 const third=h.bridge.read();assert.equal(third.dex[1].shiny,true);assert.equal(third.dex[1].regs.johto,1);assert.equal(Object.hasOwn(h.replies.at(-1).result.save,'dex'),true);
 assert.ok(!JSON.stringify(h.replies).includes('hidden'));
 h.bridge.read(true);assert.ok(Object.hasOwn(h.replies.at(-1).result.save,'dex'));assert.equal(h.replies.at(-1).result.dexRevision,undefined);
});
