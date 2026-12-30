'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {load,save}=require('./helpers.cjs'),P=require('../native-prediction-contract.js');
test('权重读取不执行 accessor，不暴露原数组或其他 CONFIG 字段',()=>{
 let reads=0;const evil=()=>{reads++;throw Error();},bad=Object.defineProperty({},'STAGE_ODDS',{get:evil});
 const row=[50,48,2],o={STAGE_ODDS:row};Object.defineProperty(o,'account',{get:evil});
 assert.equal(P.readStage(bad,'ordinary-family-stage-v1'),null);assert.equal(P.readStage(o,'other'),null);
 const w=P.readStage(o,'ordinary-family-stage-v1');assert.deepEqual(w,row);w[1]=0;assert.equal(row[1],48);
 for(const v of [[1,2],['0',2,3],[1,,2],[0,3,4],[-1,3,4],[1,Infinity,2],[1,2,NaN],Object.defineProperty([1,2,3],'1',{get:evil})])assert.equal(P.readStage({STAGE_ODDS:v},'ordinary-family-stage-v1'),null);assert.equal(reads,0);
});
test('固定闪点：合法权重变化刷新，未知不猜形态，单阶段仍可用；只读不消费',()=>{
 const c=load(),s=save(),when=1800000000000,eng=()=>c.PCG_ENCOUNTERS.create(s,when);
 const e=eng(),r=e.nodes(91).find(x=>x.name==='Route 14');let k=125;for(;k<2125&&e.predict(r,91,k)?.id!==704;k++);assert.ok(k<2125);
 const before=s.wildN,rows=e.predict(r,91,k).candidates;assert.deepEqual(Array.from(rows,x=>x.id),[704,705]);
 s.adv.stageOdds=[15,80,5];const b=eng();assert.notEqual(e.cacheKey(),b.cacheKey());assert.equal(b.predict(r,91,k).candidates[1].probability,80/95);
 s.adv.stageOdds=null;const d=eng();assert.equal(d.predict(r,91,k),null);assert.ok(d.nodes(0).some(n=>d.predict(n,0,k)?.candidates.length===1));
 assert.equal(s.wildN,before);assert.deepEqual(s.buffs,{});assert.notEqual(d.cacheKey(),b.cacheKey());
});
