const test=require('node:test');
const assert=require('node:assert/strict');
const {nurseryFeedHarness}=require('./native-navigation-harness.cjs');

function nurseryBelueHarness(){
 const h=nurseryFeedHarness(),g=h.namespace.Game,save=h.get(),B=h.F.BELUE;
 Object.assign(h.namespace.CONFIG.PENSION,{SHINY_BERRY:B,SHINY_BERRY_MAX:4,SHINY_BERRY_MULT:2});
 h.set({...save,items:{...save.items,[B]:3}});h.cfg.feed.shinyReserve=1;
 g.myrteWaiting=()=>h.get().pension.bx??0;
 g.feedDittoBerry=()=>{h.calls.push(['belue']);const s=h.get();if(g.myrteWaiting()>=4||!g.pensionDitto()||!g.itemCount(B))return false;
  h.set({...s,items:{...s.items,[B]:s.items[B]-1},pension:{...s.pension,bx:g.myrteWaiting()+1}});g.save();return true;};
 return h;
}
test('靛莓果原生专用入口只喂一次并验证库存和预存，不代原生重复保存；成功后才允许催产',()=>{
 const h=nurseryBelueHarness(),g=h.namespace.Game,B=h.F.BELUE;
 const i=h.intent(),grant=h.arm();assert.equal(i.berry,B);assert.equal(grant.ok,true);
 assert.equal(h.bridge.nurseryFeed(i,grant.grant).ok,true);assert.equal(g.myrteWaiting(),1);assert.deepEqual(h.calls,[['belue'],['save']]);
 assert.equal(h.bridge.nurseryFeed(i,grant.grant).called,false);assert.equal(h.intent().berry,'berry-pecha');assert.equal(h.bridge.nurseryFeed(h.intent(),grant.grant).ok,true);
 assert.deepEqual(h.calls,[['belue'],['save'],['feed','berry-pecha'],['save']]);
 // A later native egg spends exactly one reserve; only this new cycle may replenish.
 const s=h.get();h.set({...s,pension:{...s.pension,bx:0,egg:0,eggs:[...s.pension.eggs,{uid:'later',hatchAt:9999999,laidAt:600001}]}});
 assert.equal(h.intent().berry,B);assert.equal(h.bridge.nurseryFeed(h.intent(),grant.grant).ok,true);
 assert.equal(g.itemCount(B),1);
});
test('靛莓果不继承加速果授权；手动预存、数据变动、原生结果不明都不重喂',()=>{
 const first=nurseryBelueHarness(),i=first.intent(),old={...first.feed};delete old.shinyReserve;
 const oldGrant=first.bridge.nurseryArm(first.cfg.scope,[],false,first.cfg.parents,first.cfg.mode,old);assert.equal(first.bridge.nurseryFeed(i,oldGrant.grant).called,false);
 for(const change of [h=>{h.set({...h.get(),pension:{...h.get().pension,bx:1}});},h=>{h.set({...h.get(),items:{...h.get().items,[h.F.BELUE]:1}});},
   h=>h.namespace.CONFIG.PENSION.SHINY_BERRY_MAX=8,h=>h.namespace.Game.myrteWaiting=()=>1]){
   const h=nurseryBelueHarness(),intent=h.intent(),grant=h.arm();change(h);
   assert.equal(h.bridge.nurseryFeed(intent,grant.grant).called,false);assert.deepEqual(h.calls,[]);
 }
 const h=nurseryBelueHarness(),grant=h.arm(),intent=h.intent();h.namespace.Game.feedDittoBerry=()=>{h.calls.push(['uncertain']);return true;};
 assert.equal(h.bridge.nurseryFeed(intent,grant.grant).ok,false);assert.equal(h.bridge.nurseryFeed(intent,grant.grant).called,false);assert.deepEqual(h.calls,[['uncertain']]);
});
