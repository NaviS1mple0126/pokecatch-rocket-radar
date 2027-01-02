const test=require('node:test');
const assert=require('node:assert/strict');
const {nurseryHarness}=require('./native-navigation-harness.cjs');
test('单独地图Screen写入口缺失不会阻断全局快照或独立培育屋读取，实际进图未调用',()=>{
 const h=nurseryHarness(),scope=h.bridge.liveScope();assert(scope);
 h.namespace.Screens.adventure={};
 assert.equal(h.bridge.liveScope(),scope);
 assert.equal(h.bridge.available(),true);
 assert(h.bridge.read(true));
 const view=h.bridge.nurseryCycle([],false);
 assert.equal(view?.scope,scope);
 const request=h.bridge.commit(0,()=>true,()=>({}));
 assert.equal(request.clicked,false);
 assert.equal(h.calls.length,0);
 h.namespace.Screens.adventure={goChapter(){h.calls.push(['go',0]);}};
 assert.equal(h.bridge.available(),true);
 assert(h.bridge.nurseryCycle([],false));
});
