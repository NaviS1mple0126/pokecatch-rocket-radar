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
test('静态表可变时重核深层值；物种不可读仅拒绝该项，不执行 getter',()=>{
 const reader=P.createHabitatReader(),ns={HABITATS:{a:{base:{1:2}}},Game:{DEX:{1:{id:1,captureRate:24},2:{id:2,captureRate:111}}},STORY:{CHAPTERS:[],REGIONS:[]}};
 const a=reader.read(ns,null);
 ns.Game.DEX[2].captureRate=49;
 const b=reader.read(ns,null);assert.ok(a.stamp.encounterRevision<b.stamp.encounterRevision);assert.equal(a.encounters.rates[2],111);assert.equal(b.encounters.rates[2],49);
 let ran=0;Object.defineProperty(ns.Game.DEX[1],'captureRate',{get(){ran++;return 13}});
 const next=reader.read(ns,null);assert.equal(next.encounters.rates[1],undefined);assert.equal(next.encounters.rates[2],49);assert.equal(ran,0);
 Object.defineProperty(ns.HABITATS.a,'base',{get(){ran++;return{1:3}}});assert.equal(reader.read(ns,null).table.a,false);assert.equal(ran,0);
});
test('展示可复用同实例静态修订，但强制业务读取和最终复核不接受缓存',()=>{
 const reader=P.createHabitatReader(),ns={HABITATS:{r:{base:{1:2}}},Game:{DEX:{1:{id:1,captureRate:4}}},STORY:{REGIONS:[{key:'x',open:false}],CHAPTERS:[]}};
 const a=reader.read(ns,null,false);ns.Game.DEX[1].captureRate=7;
 assert.strictEqual(reader.read(ns,null,false),a);
 const b=reader.read(ns,null,true);assert.equal(b.encounters.rates[1],7);assert.notEqual(a.stamp.encounterRevision,b.stamp.encounterRevision);
 ns.STORY.REGIONS[0].open=true;assert.notStrictEqual(reader.read(ns,null,false),b);
});
