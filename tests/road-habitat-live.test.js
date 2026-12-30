'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {load,save}=require('./helpers.cjs'),P=require('../native-prediction-contract');
test('只读投影复用修订、原生引用隔离、实际表变化更新修订',()=>{
 const r=P.createHabitatReader(),raw={route:{base:{704:2,705:1}}},ns={HABITATS:raw};
 const a=r.read(ns,null),b=r.read(ns,null);assert.equal(a.stamp.revision,b.stamp.revision);assert.notEqual(a.table,raw);raw.route.base[704]=4;
 const c=r.read(ns,null);assert.ok(c.stamp.revision>b.stamp.revision);assert.equal(a.table.route.base[704],2);assert.equal(c.table.route.base[704],4);
 let calls=0;Object.defineProperty(raw.route.base,'704',{get(){calls++;return 5;}});assert.equal(r.read(ns,null).table.route,false);assert.equal(calls,0);
});
test('只使用同物种原生基本权重变化；不同键或规则变化局部失败',()=>{
 const c=load(),s=save(),raw=c.PC_CATCH.habitats,key='Route 14|xy:kalos-route-14-area',table=JSON.parse(JSON.stringify(raw)),time=1800000000000;
 s.nativeHabitats=table;s.adv.habitatStamp={revision:1,verified:false,available:true};const e=()=>c.PCG_ENCOUNTERS.create(s,time),node=e().nodes(91).find(n=>n.name==='Route 14');
 const baseline=e().pool(node,91).find(r=>r.id===704).w;table[key].base[704]*=2;
 assert.equal(e().pool(node,91).length,0);
 s.adv.habitatStamp={revision:2,verified:true,available:true};assert.equal(e().pool(node,91).find(r=>r.id===704).w,baseline*2);
 table[key].base[90000001]=1;s.adv.habitatStamp.revision++;assert.equal(e().pool(node,91).length,0);
 assert.ok(e().nodes(0).some(n=>e().pool(n,0).length>0));
});
