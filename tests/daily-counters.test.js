const test=require('node:test'),assert=require('node:assert/strict');
const {harness}=require('./native-navigation-harness.cjs');

test('隐藏首页轻量计数不读取区域、任务计划、好友或挂单明细，仍严格区分失去主标签页',()=>{
  const h=harness({clock:true}),now=h.native.Date.now();
  const deny=()=>{throw Error('不应读取完整任务');};
  Object.assign(h.namespace.Game,{time:()=>now,regionDone:deny,tierIndex:deny});
  h.namespace.Clock={sure:true};
  Object.defineProperty(h.namespace,'DayFile',{get:deny});
  h.set({...h.get(),stats:{shinyMet:22,shinyGot:11,private:'private-data'},trainer:{...h.get().trainer,sprite:'valid-trainer'}});
  const c=h.bridge.dailyCounters();
  assert.equal(c.gameTime,now);assert.equal(c.clockSure,true);assert.equal(c.stats.shinyMet,22);assert.equal(c.stats.shinyGot,11);
  assert.equal(c.avatarSprite,'valid-trainer');assert.equal(c.trade,undefined);assert.equal(c.gifts,undefined);
  assert.ok(!JSON.stringify(c).includes('private-data'));
  h.lost(true);assert.equal(h.bridge.dailyCounters().stats,null);assert.equal(h.bridge.dailyCounters().lost,true);
});
