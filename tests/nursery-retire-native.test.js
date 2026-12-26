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

test('原生独立验证自动模式、蛋位满、训练列表空，才能取回精确当前成员',()=>{
 for(const [mode,queue,full,wanted,allowed] of [
  ['auto',[],true,'x',true],['auto',[],true,'z',false],['auto',[],false,'x',false],
  ['train',[],true,'x',false],['breed',[],true,'x',false],['auto',[{uid:'y',target:100}],true,'x',false]
 ]){
   const h=nurseryHarness();if(full){const s=h.get();h.set({...s,pension:{...s.pension,eggs:[...s.pension.eggs,{uid:'b',laidAt:0,hatchAt:999999,id:4}]}});}
   const s=h.bridge.nurseryCycle(['y']);assert.equal(s.eggCap,2);
   const g=h.bridge.nurseryArm(s.scope,queue,false,[{uid:'y'}],mode);assert.equal(g.ok,true);
   const intent={scope:s.scope,uid:wanted,mode:'train',reason:'idle-clear',residentUids:Array.from(s.residents,m=>m.uid),eggUids:Array.from(s.eggs,e=>e.uid),hatched:s.hatched};
   assert.equal(h.bridge.nurseryReturn(intent,null,g.grant).called,allowed,JSON.stringify({mode,queue,full,wanted}));
   assert.deepEqual(h.calls,allowed?[['remove','x']]:[]);
 }
});

test('库存升阶筛选读取游戏真实rankOf，未知值不伪造0且不阻止其他库存浏览',()=>{
 const h=nurseryHarness(),g=h.namespace.Game;h.namespace.CONFIG.UNDERGROUND={RANK_MAX:5};
 g.rankOf=m=>m.uid==='x'?3:m.uid==='y'?0:99;
 const rows=h.bridge.nurseryInventory().rows;
 assert.equal(rows.find(m=>m.uid==='x').rank,3);assert.equal(rows.find(m=>m.uid==='y').rank,0);assert.equal(rows.find(m=>m.uid==='z').rank,null);
 delete g.rankOf;assert.equal(h.bridge.nurseryInventory().rows.find(m=>m.uid==='x').rank,null);
 assert.deepEqual(h.calls,[]);
});
