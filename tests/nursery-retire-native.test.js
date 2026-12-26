const test=require('node:test'),assert=require('node:assert/strict'),{nurseryHarness}=require('./native-navigation-harness.cjs');
function setup(retire=true){
 const h=nurseryHarness(),s=h.bridge.nurseryCycle(['x']),g=h.bridge.nurseryArm(s.scope,[{uid:'x',target:99,...(retire?{retireOnly:true}:{})}],false,[],'train');
 const intent={scope:s.scope,uid:'x',mode:'train',reason:'retire',residentUids:Array.from(s.residents,m=>m.uid),eggUids:Array.from(s.eggs,e=>e.uid),hatched:s.hatched};return {h,g,intent};
}
test('原生明确退回授权允许未达标取回，严格保留名单外成员，不允许旧权限再次入驻',()=>{
 const {h,g,intent}=setup();assert.equal(g.ok,true);assert.equal(h.bridge.nurseryReturn(intent,99,g.grant).ok,true);assert.deepEqual(h.calls,[['remove','x']]);
 const s=h.bridge.nurseryCycle(['x']);assert.ok(s.residents.some(m=>m.uid==='z'));assert.ok(s.candidates.some(m=>m.uid==='x'));
 assert.equal(h.bridge.nurseryAdd({...intent,reason:'fill',residentUids:s.residents.map(m=>m.uid),eggUids:s.eggs.map(e=>e.uid),hatched:s.hatched},g.grant).called,false);assert.deepEqual(h.calls,[['remove','x']]);
});
test('没有明确移除标记不允许用退回理由取回未达标成员',()=>{const {h,g,intent}=setup(false);assert.equal(h.bridge.nurseryReturn(intent,99,g.grant).called,false);assert.deepEqual(h.calls,[]);});
