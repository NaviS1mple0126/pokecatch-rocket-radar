'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),P=require('../boss-k-ui.js');
test('首领固定K使用严格四球门槛，当前K之后才命中；按类别或具体目标独立过滤',()=>{
 const p=.0625,draw=Math.pow(p,.25),r={start:63,draws:[draw,draw-.00001,.9,.1],options:[{key:'daily',base:true,prob:p},{key:'roam',base:true,prob:.1},{key:'exact',prob:1}]};
 assert.equal(P.hit(draw,p),false);assert.equal(P.hit(draw-.00001,p),true);assert.equal(P.hit(-1,p),false);
 assert.deepEqual(P.matchRows(r,'daily').map(x=>x.K),[65,67]);
 assert.deepEqual(P.matchRows(r,'exact').map(x=>x.K),[64,65,66,67]);
 assert.deepEqual(P.matchRows(r,'all').map(x=>x.K),[64,65,67]);
 assert.equal(P.matchRows({...r,start:-1}).length,0);assert.equal(P.matchRows({...r,draws:Array(3001).fill(.1)}).length,0);
});
test('监测只认同一账号世代；达到目标前一位，目标K已经越过则禁止判定到达',()=>{
 const m={scope:'1:2|all',revision:3,K:80};
 for(const [K,expected] of [[63,'waiting'],[78,'waiting'],[79,'at'],[80,'passed'],[81,'passed']])assert.equal(P.monitorState(m,{scope:m.scope,revision:3,K}),expected);
 assert.equal(P.monitorState(m,{scope:'different',revision:3,K:79}),'unknown');
 assert.equal(P.monitorState(m,{scope:m.scope,revision:4,K:79}),'unknown');
});
test('推荐每日团闪来源按首次固定命中或保底剩余排序，不误选指定团闪',()=>{
 const draw=Math.pow(.01,.25),r={start:63,draws:[.9,.9,draw-.001,.9,.9,.9],options:[
 {key:'raid:a',prob:.01,pity:0,pityLimit:150},{key:'raid:b',prob:.01,pity:148,pityLimit:150},{key:'raid:c',prob:1,pity:149,pityLimit:150}]};
 assert.deepEqual(P.padCandidates(r,70,'raid:a').map(x=>[x.key,x.capacity]),[['raid:b',2],['raid:c',1]]);
 assert.deepEqual(P.padCandidates(r,66,'other').map(x=>[x.key,x.covered]),[['raid:a',2],['raid:b',2],['raid:c',1]]);
 assert.equal(P.padCandidates(r,64,'all').length,0);
});

test('当前原生团闪与指定目标的完整活动键一致，不用目标本身垫刀',()=>{
 assert.equal(P.currentRaidKey({raid:{reg:'kanto',date:'2026-12-31',id:132}}),'raid:kanto:2026-12-31:132');
 assert.equal(P.currentRaidKey({raid:null}),null);
});
