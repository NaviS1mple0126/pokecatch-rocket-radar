'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{nurseryHarness}=require('./native-navigation-harness.cjs');
test('培育屋只读摘要不计算满级ETA，蛋位与就绪时间仍按实时游戏钟读取',()=>{
 const h=nurseryHarness();let count=0;h.native.PCG_NURSERY_ETA={project:()=>{count++;return new Map();}};
 const get=summary=>{const id=500+count;h.document.dispatchEvent(new h.native.CustomEvent('pcg-native-navigation-request-v1',{detail:JSON.stringify({id,command:'nurseryStatus',summary})}));return h.replies.at(-1).result.nursery;};
 const full=get(false);assert.equal(count,1);const brief=get(true);assert.equal(count,1);
 assert.equal(brief.complete,true);assert.equal(full.residents.length,brief.residents.length);assert.equal(brief.slots,full.slots);assert.deepEqual(brief.eggs,full.eggs);
 h.get().pension.eggs.pop();assert.equal(get(true).eggs.length,0);h.lost(true);assert.equal(get(true).complete,false);
});
test('1375只电脑成员逐页完整、相同物种的形态组每请求只查一次，单UID操作前复核仍读新状态',()=>{
 const h=nurseryHarness(),s=h.get();s.pension.mons=[];s.team=[];s.mons=Array.from({length:1375},(_,i)=>({uid:'u'+i,id:i%25+1,shiny:i%4===0,level:25}));
 let groups=0;h.namespace.FORMS.single=id=>{groups++;return null;};
 const seen=new Set();let offset=0;do{const r=h.bridge.nurseryInventory({offset});assert.equal(r.complete,true);assert.equal(r.total,1375);for(const m of r.rows)seen.add(m.uid);offset=r.nextOffset;}while(offset!=null);
 assert.equal(seen.size,1375);assert.equal(groups,25*14);
 s.team=['u100'];const live=h.bridge.nurseryInventory({uids:['u100']}).rows[0];assert.equal(live.location,'team');assert.equal(live.eligible,false);assert.equal(h.calls.length,0);
});
