// 历史原生副本，纯合成存档与内存存储。只允许列出的五个已审查原包，不从网上加载代码。
// Node 24+，无第三方依赖：node scripts/verify-history-growth.cjs <历史 app.js> [...]
'use strict';
const path=require('node:path'),assert=require('node:assert/strict');
const {openHistoricalGame}=require('./historical-game-harness.cjs');
function replay(){
 const check=(b,m)=>{if(!b)throw Error(m)};
 const A=PCG_NATIVE_CAPABILITIES,P=PCG_CANDY_PLANNER,g=T.Game;
 const checked={xp:A.xpRuntime(T,A.xpProof(raw)),owned:A.ownedRuntime(T,A.ownedProof(raw))};
 check(checked.xp&&checked.owned,'历史原包/真实运行导出与生产合同不相符 '+JSON.stringify(checked));
 let cases=0;const areas=[],receipts=[];
 for(const r of T.STORY.REGIONS.filter(x=>x.key)){
  const s=g.S;s.link={side:'from',from:r.key};
  const rd=A.xpReader(T,s);check(rd&&g.currentRegion()===r,'原生地区表的经验读取失败 '+r.key);
  for(let rank=0;rank<=5;rank++)for(let level=1;level<100;level++){
   const mon={level,rank,xp:0},xp=g.xpForNext(level,mon);
   check(rd(mon)?.threshold===xp&&rd({...mon,xp:xp-1})?.remaining===1,'等级曲线不一致 '+[r.key,rank,level]);cases++;
  }areas.push(r.key);
 }
 delete g.S.link;
 const candy=c=>PCG_CANDY_NATIVE.create({getNamespace:()=>T,getBuild:()=>null,getUseBuild:()=>null,getGrowthBuild:()=>null,
  getOwnedRead:()=>checked.owned,getXpRead:()=>checked.xp,context:()=>c,scopeOf:()=> 'fixture',sourceReady:()=>true,idleReason:()=>null});
 const c={save:g.S,adv:g.S.adv},api=candy(c),mon=g.getMon('fixtureA'),before=JSON.stringify(g.S);
 const info=api.inventory({scope:'fixture',offset:0},c),budget=api.status({scope:'fixture',uid:mon.uid,target:22},c);
 check(info?.rows?.find(x=>x.uid===mon.uid)?.threshold===g.xpForNext(mon.level,mon),'未登记模式背包缺当前经验');
 check(budget?.safe===false&&budget.cap===null&&budget.requiredXp===g.xpForNext(20,mon)+g.xpForNext(21,mon)-mon.xp,'未登记模式预算不等于原生曲线');
 check(!api.arm({arm:1,deadline:1},c).called&&JSON.stringify(g.S)===before,'只读请求不能改变数据');
 const makeStock=()=>Object.fromEntries(P.ITEMS.map(k=>[k,g.itemCount(k)]));
 for(const key of P.ITEMS)for(const near of [false,true]){
  runtime.restore(save);const m=g.getMon('fixtureA'),cap=g.capFor(m);check(cap>3&&cap<=100,'无效的原生等级上限');
  m.level=near?cap-1:2;m.xp=3;g.S.items[key]=2;
  const costs=Array.from({length:cap+1},(_,l)=>l>=m.level&&l<cap?g.xpForNext(l,m):0);
  const values=Object.fromEntries(P.EXP.map(k=>[k,g.expCandyXp(k)]));
  const snap={scope:'fixture',region:g.currentRegion().key,mon:{uid:m.uid,id:m.id,shiny:true,location:'team',level:m.level,rank:g.rankOf(m),cap,xp:m.xp},
   costs,stock:makeStock(),values};
  const expected=P.next(snap,key);check(expected,'生产配方未算出下一步');
  const oldId=m.id,receipt=g.useItem(m.uid,key);
  check(receipt&&g.itemCount(key)===1&&m.level===expected.level&&m.xp===expected.xp&&m.id===oldId,'真实 useItem 与生产计划不符 '+JSON.stringify({key,near,expected,actual:{level:m.level,xp:m.xp},receipt}));
  if(m.level===cap){check(g.useItem(m.uid,key)===null&&g.itemCount(key)===1,'满级仍消耗道具');}
  const final={key,nearCap:near,cap,level:m.level,xp:m.xp,remaining:g.itemCount(key)};
  g.load();const again=g.getMon(m.uid);
  check(!g.saveFailed&&again?.level===final.level&&again?.xp===final.xp&&g.itemCount(key)===1,'原生内存存档重载后账目不一致 '+key);
  receipts.push(final);
 }
 runtime.restore(save);
 const R=PCG_TODAY_EVOLUTION_NATIVE.read,scope='fixture',at=1798000000000;
 const s=g.S,actual=T.Clock.sure;
 check(actual===false,'隔离环境不应联网校时');
 check(R(T,s,scope,build,at)===null,'未校时不应显示建议');
 // 真正的“时钟已同步”需在线客户端；这里仅合成该输入，不改变 DAYTIME/进化/权限判断。
 const ns=new Proxy(T,{get(t,k){return k==='Clock'?{sure:true}:t[k]}});
 const m=g.getMon('fixtureA'),hoenn=T.STORY.REGIONS.find(r=>r.key==='hoenn');
 check(!hoenn.open&&g.reached(259)===false,'预期初始状态尚未开放丰缘');
 const closed=R(ns,s,scope,build,at);
 const reviewed=build!=='ce02d6d06a';
 if(reviewed)check(closed?.count===0,'未开放地区不应显示可进化');else check(closed===null,'未知版本不得显示未知条件结果');
 hoenn.open=true;check(g.levelEvolution(m)?.to===259&&g.reached(259)===true,'地区开放后水跃鱼原生核实失败');
 const ready=R(ns,s,scope,build,at);
 if(reviewed)check(ready?.entries?.some(r=>r.id===258&&r.to===259&&r.kind==='level'&&r.ready),'错过水跃鱼进化提示');
 else check(ready===null,'未知游戏不能依靠正例强行打开进化读取');
 m.level=15;const train=R(ns,s,scope,build,at);
 if(reviewed)check(train?.entries?.some(r=>r.id===258&&r.to===259&&r.kind==='training'&&!r.ready),'错过待培养');
 else check(train===null,'未知游戏不得假定目标等级可达');
 s.mktOut=[{mon:{uid:m.uid}}];const away=R(ns,s,scope,build,at);if(reviewed)check(away?.count===0,'交易中的个体不得推荐');
 delete s.mktOut;
 const scenarios={};
 function readOne(id,level){
  const fixture=JSON.parse(save);Object.assign(fixture.mons[0],{id,level});runtime.restore(JSON.stringify(fixture));
  return {own:g.getMon('fixtureA'),read:()=>R(ns,g.S,scope,build,at)};
 }
 const kalos=T.STORY.REGIONS.find(r=>r.key==='kalos');kalos.open=true;
 const timed=readOne(674,32);
 for(const period of ['night','day']){
  // 时区转换沿用原生 DAYTIME，搜索原生时钟而非假定某个主机本地小时。
  let ok=false;for(let hour=0;hour<26;hour++){runtime.clock.raidTime=at+hour*3600000;if(T.DAYTIME.matches(period)){ok=true;break;}}
  check(ok,'本地模拟未找到原生昼夜状态 '+period);
  const target=g.levelEvolution(timed.own)?.to??null,got=timed.read();
  check(period==='night'?target===675:target===null,'原生时段条件未覆盖');
  if(reviewed)check((got?.entries?.some(r=>r.to===675&&r.ready)??null)===(period==='night'),'今日进化昼夜提示错误');
  else check(got===null,'未知构建时段提示未经证明');
  scenarios[period]={native:target,hint:got?.readyCount??null};
 }
 kalos.open=false;hoenn.open=false;
 const stone=readOne(25,22),item='thunder-stone';check(g.itemEvolutions(stone.own).some(e=>e.to===26&&e.item===item),'未取得原生道具进化条件');
 for(const n of [0,1]){g.S.items[item]=n;const before=JSON.stringify(g.S),got=stone.read();
  if(reviewed)check(got?.entries?.some(r=>r.to===26&&r.item===item&&r.ready===(n===1)),'进化石有无库存提示错误');
  else check(got===null,'未知构建库存提示未经证明');
  check(JSON.stringify(g.S)===before,'展示进化提示不得使用进化石');
  scenarios['stone'+n]={stock:g.itemCount(item),ready:got?.readyCount??null};
 }
 check(R(ns,g.S,scope,null,at)===null,'不允许把已有审查标签带入留出模式');
 return {checked,regions:areas,xpCases:cases,receipts,budget:{target:budget.target,requiredXp:budget.requiredXp,write:false},evolution:{scenarios,nativeClosed:true,nativeOpened:true,clockGuard:true,ready:ready?.readyCount??null,training:train?.trainingCount??null,away:away?.count??null}};
}
function transaction(){
 const check=(b,m)=>{if(!b)throw Error(m)};
 const addr='https://pokecatch-online.netlify.app/bundle/app.'+build+'.js';
 // 测试桥传入固定的本地脚本地址；实际 Game/App/Screens 和证据判断均使用生产对象。
 const O=URL;globalThis.URL=class extends O{constructor(v){super(v);if(v===addr)this.pathname='/bundle/app.'+build+'.js'}};
 globalThis.location={origin:'https://pokecatch-online.netlify.app'};
 globalThis.document={hidden:false,querySelectorAll:()=>[],querySelector:()=>null};
 const resolve=PCG_GAME_COMPAT.bind(addr,T),cap=k=>resolve(k,T,true);
 const g=T.Game,p=PCG_CANDY_PLANNER,scope='fixture',uid='fixtureA',capture=()=>({save:g.S,adv:g.S.adv});
 const guard=c=>PCG_NATURE_NATIVE.idleReason(c,{namespace:T,sourceReady:()=>true,hasModal:()=>false,pointers:new Set(),nativeVerified:!!cap('growth')&&cap('candy')===cap('growth')});
 const api=PCG_CANDY_NATIVE.create({getNamespace:()=>T,getBuild:()=>cap('candy'),getUseBuild:()=>cap('candyUse'),getGrowthBuild:()=>cap('growth'),
  context:capture,scopeOf:()=>scope,sourceReady:()=>true,idleReason:guard,now:()=>++runtime.clock.raidTime});
 const profiles={quote:cap('candy'),use:cap('candyUse'),growth:cap('growth'),evolution:cap('evolution')},reviewed=build!=='ce02d6d06a';
 check(!!profiles.use===reviewed&&!!profiles.evolution===reviewed,'生产适配授予状态与预期不符 '+JSON.stringify(profiles));
 const key='rare-candy',s=g.S;s.items[key]=2;
 const read=()=>api.status({scope,uid},capture()),req=(n,x)=>({arm:n,action:n,deadline:runtime.clock.raidTime+400,...x});
 if(!reviewed){const before=JSON.stringify(s);check(!api.arm(req(1,{}),capture()).called&&JSON.stringify(s)===before,'未知版本意外消费');return {profiles,called:false};}
 const snap=read();check(snap?.safe,'原生场景未能取得安全报价 '+JSON.stringify({reason:snap?.reason,guard:guard(capture()),screen:T.App?.current}));
 const options={target:22,reserve:Object.fromEntries(p.ITEMS.map(k=>[k,0])),policy:'saveRare'},use=p.plan(snap,options)?.use;
 check(use?.[key]===2,'应推荐两颗神奇糖果');
 const arm=api.arm(req(1,{config:{scope,uid,snapshot:snap,options,use}}),capture());check(arm.ok,'拒绝真实报价授权 '+arm.reason);
 const intent={scope,uid,before:snap,key,count:2};
 const action=api.act(req(1,{grant:arm.grant,intent}),capture());
 check(action.ok&&action.verifiedCount===2&&action.finished&&action.after.mon.level===22&&g.itemCount(key)===0,'执行回执错误 '+JSON.stringify(action));
 const replay=api.act(req(2,{grant:arm.grant,intent}),capture());check(!replay.called,'同一笔被重复消费');
 g.load();check(g.S.mons.find(m=>m.uid===uid)?.level===22&&g.itemCount(key)===0,'训练结果未保存');
 runtime.restore(save);runtime.clock.raidTime=Math.max(runtime.clock.raidTime,g.savedAt)+1000;
 g.S.items[key]=2;const batchSnap=read(),batchUse=p.plan(batchSnap,options).use;
 const batchArm=api.arm(req(2,{config:{scope,uid,snapshot:batchSnap,options,use:batchUse,wholeRecipe:true}}),capture());
 check(batchArm.ok&&batchArm.maxRecipe>=2,'没有取得原生批量授权');
 const batch=api.act(req(3,{grant:batchArm.grant,intent:{scope,uid,before:batchSnap,recipe:batchUse}}),capture());
 check(batch.ok&&batch.called&&batch.finished&&!batch.unknown&&batch.verifiedUse?.[key]===2,'完整配方未证实 '+JSON.stringify(batch));
 g.load();check(g.getMon(uid)?.level===22&&g.itemCount(key)===0,'配方提交后内存存档未读回');
 return {profiles,called:true,used:2,level:22,repeatRejected:true,reload:true,batch:{count:batch.verifiedUse[key],unknown:batch.unknown,reload:true,refreshFailed:batch.refreshFailed}};
}
function test(file){
 const start={trainer:{id:42,since:1700000000,name:'synthetic-growth'},lastTick:1798000000000,money:100000,items:{},dex:{},seen:{},buffs:{},stats:{},
  pension:{mons:[],eggs:[]},mons:[{id:258,uid:'fixtureA',level:20,xp:3,rank:0,shiny:true}],team:['fixtureA'],
  adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}};
 const {sha,runJSON}=openHistoricalGame(file,start,{fullModules:true,modules:['native-execution-compat.js','nature-forecast.js','nature-native.js','nursery-target-prediction.js','native-capabilities.js','candy-planner.js','candy-native.js','today-evolution-native.js']});
 const reads=runJSON('('+replay.toString()+')()');
 console.log(JSON.stringify({sha,...reads,productionFeed:runJSON('(runtime.restore(save),('+transaction.toString()+')())')}));
}
if(require.main===module){const args=process.argv.slice(2);assert(args.length,'须指定原包文件');for(const f of args)try{test(f)}catch(e){console.error(path.basename(f),e.message);process.exitCode=1}}
