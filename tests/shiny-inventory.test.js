const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, freeze } = require('./helpers.cjs');
test('库存按UID跨容器去重，图鉴不等于持有，另一背包不抵扣', () => {
  const c = load(), mon = { uid: 'eevee', id: 133, shiny: true };
  const s = freeze(save({ mons: [mon], team: [mon], pension: { mons: [mon] }, under: { slots: [{ mons: [mon] }] },
    dex: { 133: { shiny: true }, 134: { shiny: true } }, link: { stash: { mons: [{ uid: 'other', id: 133, shiny: true }] } } }));
  const before = JSON.stringify(s), inv = c.PCG_SHINY_INVENTORY.create(s);
  assert.equal(inv.inspect(133).held, 1); assert.equal(inv.inspect(133).otherHeld, 1);
  assert.equal(inv.individuals().length, 1);
  assert.match(inv.inspect(134).label, /已点亮.*未持有/);
  assert.equal(JSON.stringify(s), before);
});
test('伊布分支扣除已有前置数量，足够进化时不再推荐重复补抓', () => {
  const c = load();
  c.PC_CATCH.prevo = { 134: 133, 135: 133, 136: 133 }; c.PC_FORM_DATA = {};
  const s = save({ dex: { 133: { shiny: true } }, mons: [{ uid: 'a', id: 133, shiny: true }] });
  const a = c.PCG_SHINY_INVENTORY.create(freeze(s));
  assert.equal(a.inspect(133).familyNeed, 2); assert.equal(a.gain(133), 1);
  const b = c.PCG_SHINY_INVENTORY.create(freeze({ ...s, mons: ['a', 'b', 'c'].map(uid => ({ uid, id: 133, shiny: true })) }));
  assert.equal(b.inspect(133).familyNeed, 0); assert.equal(b.gain(133), 0);
  assert.ok([134, 135, 136].every(id => b.inspect(id).coveredByStock));
});
test('已有下游只补它能到的分支，不反向补初阶；形态不折叠', () => {
  const c = load(); c.PC_CATCH.prevo = { 11: 10, 12: 11, 267: 266, 268: 265, 266: 265, 269: 268 };
  c.PC_FORM_DATA = { 10001: { evolvesTo: [10002] }, 10002: { evolvesTo: [] } };
  let inv = c.PCG_SHINY_INVENTORY.create(save({ mons: [{ uid: 'high', id: 12, shiny: true }], dex: { 12: { shiny: true } } }));
  assert.ok(inv.gain(10) > 0); assert.match(inv.inspect(10).label, /缺初阶/);
  inv = c.PCG_SHINY_INVENTORY.create(save({ mons: [{ uid: 'f', id: 10001, shiny: true }] }));
  assert.equal(inv.gain(10001), 0); assert.ok(inv.gain(10) > 0);
});

test('批量换出边际证明与逐只移除后重建库存完全等价：家族分支、重复上限、形态与未知编号',()=>{
  const c=load(),ids=[10,11,12,133,134,135,136,196,197,470,471,201,20101,20105,265,266,267,268,269,90025,90225,999999];
  const mon=(id,n)=>({uid:id+'-'+n,id,shiny:true});
  for(let k=0;k<12;k++){
    const dex=Object.fromEntries(ids.filter((id,i)=>(i+k)%4!==0&&id!==999999).map(id=>[id,{shiny:true}]));
    const mons=ids.filter(id=>id!==999999||k===11).flatMap((id,i)=>Array.from({length:(i+k)%5},(_,n)=>mon(id,n)));
    const s=freeze(save({mons,dex})),before=JSON.stringify(s),inv=c.PCG_SHINY_INVENTORY.create(s);
    for(const row of mons.filter((m,i)=>i===0||mons[i-1].id!==m.id)){
      const removed=c.PCG_SHINY_INVENTORY.create({...s,mons:mons.filter(m=>m.uid!==row.uid)});
      assert.equal(inv.safeRemoveOne(row.id)===true,removed.gain(row.id)===0&&removed.bonusGain(row.id)===0,'form '+row.id+' fixture '+k);
    }
    assert.equal(JSON.stringify(s),before);
  }
});
test('盒藏最大匹配：每只只能填一个形态，不将已点亮图鉴当库存',()=>{
 const c=load();c.PC_CATCH.prevo={134:133,135:133,136:133};c.PC_FORM_DATA={};
 const mons=[{uid:'aa',id:133,shiny:true},{uid:'bb',id:134,shiny:true},{uid:'cc',id:134,shiny:true}];
 const a=c.PCG_SHINY_INVENTORY.create(save({mons,dex:{133:{shiny:true},134:{shiny:true},135:{shiny:true},136:{shiny:true}}}));
 assert.equal(a.boxGain(133),2);assert.equal(a.boxGain(134),0);assert.equal(a.boxGain(135),1);
 const b=c.PCG_SHINY_INVENTORY.create(save({mons:[...mons,{uid:'d',id:135,shiny:true},{uid:'e',id:136,shiny:true}]}));
 assert.equal(b.boxGain(133),0);
});
