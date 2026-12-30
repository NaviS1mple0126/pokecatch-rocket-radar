'use strict';
// 只运行固定历史原包与内存确定性数值变异，不访问账户/网络，不调用写入。
const assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs');
const fixture=()=>({trainer:{id:42,since:1700000000,name:'synthetic-xp'},lastTick:1798000000000,money:100000,items:{'rare-candy':4},dex:{},seen:{},buffs:{},stats:{},
 pension:{mons:[],eggs:[]},mons:[{id:258,uid:'fixtureA',level:20,xp:3,rank:0,shiny:true}],team:['fixtureA'],
 adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}});
function replay(){
 const A=PCG_NATIVE_CAPABILITIES,g=T.Game,s=g.S,prior=JSON.stringify(s),p=A.xpProof(raw);
 if(!p||!A.xpRuntime(T,p))throw Error('原生参数合同未通过');
 const checked=Object.freeze({scale:T.CONFIG.XP_SCALE,rankXp:T.CONFIG.UNDERGROUND.RANK_XP,johto:T.CONFIG.REGION_XP.johto}),areas=[];
 let cases=0;
 for(const r of T.STORY.REGIONS.filter(x=>x.key)){
  s.link={side:'from',from:r.key};const rd=A.xpReader(T,s);
  if(!rd||g.currentRegion()!==r)throw Error('缺少地区原生经验');
  for(let rank=0;rank<=5;rank++)for(let level=1;level<100;level++){
   const mon={level,rank,xp:0},native=g.xpForNext(level,mon),got=rd(mon);
   if(got?.threshold!==native||rd({...mon,xp:native-1})?.remaining!==1)throw Error('真实经验阈值错误 '+[r.key,level,rank,native,got?.threshold]);cases++;
  }areas.push(r.key);
 }
 delete s.link;
 const c={save:g.S,adv:g.S.adv},api=PCG_CANDY_NATIVE.create({getNamespace:()=>T,getBuild:()=>null,getUseBuild:()=>null,getGrowthBuild:()=>null,getOwnedRead:()=>true,getXpRead:()=>true,context:()=>c,scopeOf:()=> 'fixture',sourceReady:()=>true,idleReason:()=>null});
 const m=g.getMon('fixtureA'),info=api.inventory({scope:'fixture',offset:0},c),row=info?.rows?.find(x=>x.uid===m.uid),budget=api.status({scope:'fixture',uid:m.uid,target:22},c);
 if(!row?.readOnly||row.threshold!==g.xpForNext(m.level,m)||budget?.safe!==false||budget.requiredXp!==g.xpForNext(20,m)+g.xpForNext(21,m)-m.xp||api.arm({arm:1,deadline:1},c).called!==false||JSON.stringify(s)!==prior)throw Error('只读名单/预算/安全拒绝不一致');
 const wrong=raw.replace('.RANK_XP**','.RANK_STAT**');if(wrong===raw||A.xpProof(wrong))throw Error('修改公式必须拒绝');
 const bad=raw.replace('XP_SCALE:'+checked.scale,'XP_SCALE:0');if(bad===raw||A.xpProof(bad))throw Error('非法配置必须拒绝');
 const fake=Object.create(T);Object.defineProperty(fake,'CONFIG',{value:{...T.CONFIG,XP_SCALE:checked.scale+1}});if(A.xpRuntime(fake,p))throw Error('运行配置与源码不一致必须拒绝');
 return {checked,areas,cases,inventoryThreshold:row.threshold,budget:budget.requiredXp,readOnly:true,nativeWrites:0,negative:3};
}
for(const file of process.argv.slice(2))for(const changed of [false,true]){
 const {sha,referenceSha,runJSON}=openHistoricalGame(file,fixture(),{originalBusiness:true,xpSourceFixture:changed,modules:['native-capabilities.js','candy-planner.js','candy-native.js']});
 assert.equal(changed,sha!==referenceSha);const out=runJSON('('+replay.toString()+')()');assert.equal(out.checked.scale,changed?4:3);console.log(JSON.stringify({sha,referenceSha,changed,...out}));
}
