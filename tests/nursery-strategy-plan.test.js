'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const plan=require('../nursery-strategy-plan.js');
function row(uid,level,target,current=false,extra={}){
 const cap=extra.cap??100,after=Math.max(level,Math.min(cap,level+70));
 return {uid,id:1,reg:'kanto',rank:0,lent:false,level,target,cap,after,gain:after-level,graduates:target!==null&&level<target&&after>=target,
  current,protected:false,eligible:true,singleGroup:null,order:1,canLay:true,declaredParent:false,...extra};
}
const fixture=()=>[row('manual',20,null,true,{protected:true}),row('parent',40,null,true,{protected:true,declaredParent:true}),row('old',90,100,true),row('old2',25,100,true),row('newgrad',31,100),row('newgain',1,100),row('blocked',1,100,false,{eligible:false})];
test('同一基准，两种策略分别保留未授权成员和亲代',()=>{
 const basis=fixture(),before=JSON.stringify(basis);
 const a=plan.recommend(basis,4,true,true,'graduate',70),b=plan.recommend(basis,4,true,true,'gain',70);
 assert.deepEqual(a.members.map(m=>m.uid),['manual','parent','old','newgrad']);assert.equal(a.graduates,2);assert.equal(a.gain,209);
 assert.deepEqual(b.members.map(m=>m.uid),['manual','parent','old2','newgain']);assert.equal(b.gain,270);
 assert.deepEqual(a.breedingRisk.added,['newgrad']);assert.ok(!a.breedingRisk.existing.includes('parent'));
 assert.equal(JSON.stringify(basis),before);
 for(const x of [plan.recommend(basis,4,false,true,'graduate',70),plan.recommend(basis,4,true,true,'gain',0)])assert.deepEqual(x.members.map(m=>m.uid),['manual','parent','old','old2']);
});
test('同收益优先保留在位，重复唯一形态不会占用两个位置',()=>{
 const rows=[row('old',30,100,true,{singleGroup:1}),row('tie',30,100,false,{singleGroup:1}),row('candidate',30,100,false,{singleGroup:2}),row('same2',30,100,false,{singleGroup:2})];
 const result=plan.recommend(rows,4,true,false,'gain',70);
 assert.deepEqual(result.members.map(m=>m.uid),['old','candidate']);assert.equal(result.swaps,0);
 assert.equal(result.breedingRisk.added.length,0);
});
test('已核实实时等级变化直接重算，不改变身份、资格及地区上限',()=>{
 const rows=[row('r',20,50,true,{cap:40}),row('q',31,100,false)];
 const updated=plan.refreshBasis(rows,new Map([['r',30],['q',100]]),70);
 assert.equal(updated[0].after,40);assert.equal(updated[0].gain,10);assert.equal(updated[0].graduates,false);
 assert.equal(updated[1].gain,0);assert.equal(plan.recommend(updated,2,true,false,'gain',70).members.length,1);
 assert.equal(plan.refreshBasis(rows,new Map([['r',30]]),70),null);
 assert.equal(plan.refreshBasis(rows,[{uid:'r',id:4,level:30},{uid:'q',id:1,level:100}],70),null);
});
