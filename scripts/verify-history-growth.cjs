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
function fixture(){
 return {trainer:{id:42,since:1700000000,name:'synthetic-growth'},lastTick:1798000000000,money:100000,items:{},dex:{},seen:{},buffs:{},stats:{},
  pension:{mons:[],eggs:[]},mons:[{id:258,uid:'fixtureA',level:20,xp:3,rank:0,shiny:true}],team:['fixtureA'],
  adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}};
}
// 仅为诊断验证狭义只读提议，不接入插件入口，也不生成授权。
// 真正上线前还须证明 Game/Forms 的内部索引与当前公开数据同源。
function simpleEvolutionExperiment(){
 const check=(v,m)=>{if(!v)throw Error(m)},g=T.Game,s=g.S,own=g.getMon('fixtureA');
 const excluded=new Set([201,666,...T.FORMS.LIST.flatMap(f=>[f.id,f.base])]);
 const simple=(m,special=excluded)=>{
  if(g.S!==s||g.inSandbox()!==false||s.link||m.lent||!m.shiny||m.rank!==0||
     s.mons.filter(x=>x.uid===m.uid).length!==1||g.getMon(m.uid)!==m||special.has(m.id))return null;
  const rules=T.EVOLUTIONS[m.id],e=rules?.[0];
  if(rules?.length!==1||!e||Object.keys(e).length!==2||!Number.isInteger(e.level)||e.level<1||m.level<e.level||
     special.has(e.to)||T.CONFIG.FLIP_EVOLUTIONS[e.to]||T.CONFIG.TIME_EVOLUTIONS[e.to]||
     !g.DEX[e.to]||s.dex[e.to]?.shiny)return null;
  const target=g.DEX[e.to].num??e.to;
  if(!T.STORY.REGIONS.some(r=>r.open&&r.dex&&target>=r.dex[0]&&target<=r.dex[1]))return null;
  // Native Pn/rn no target and no link: ensure all stock sources present in the mirror.
  const stock=[...s.mons,...s.pension.mons.map(x=>x.mon),...(s.under?.slots||[]).flatMap(x=>x.mons||[]),
    s.tradeOut?.mon,...(s.worldOuts||[]).map(x=>x.mon),s.tradeIn?.mon,...(s.mktOut||[]).map(x=>x.mon)].filter(Boolean);
  if(stock.some(x=>x.uid===m.uid&&x!==m||x.id===e.to))return null; // stronger than native's same side/shiny condition
  return e.to;
 };
 const candidateIds=Object.keys(T.EVOLUTIONS).map(Number).filter(id=>{
  const rs=T.EVOLUTIONS[id],e=rs?.[0];return rs?.length===1&&Object.keys(e).length===2&&Number.isInteger(e.level)&&e.level>1&&e.level<=100&&
   !excluded.has(id)&&!excluded.has(e.to)&&!T.CONFIG.FLIP_EVOLUTIONS[e.to]&&!T.CONFIG.TIME_EVOLUTIONS[e.to]&&g.DEX[id]&&g.DEX[e.to]&&
   T.STORY.REGIONS.some(r=>r.key&&r.dex&&(g.DEX[e.to].num??e.to)>=r.dex[0]&&(g.DEX[e.to].num??e.to)<=r.dex[1]);
 });
 let cases=0,positives=0;
 for(const id of candidateIds){
  const e=T.EVOLUTIONS[id][0];own.id=id;own.level=e.level;const region=T.STORY.REGIONS.find(r=>r.key&&r.dex&&e.to>=r.dex[0]&&e.to<=r.dex[1]);
  if(!region)continue;
  for(const open of [true,false])for(const level of [e.level-1,e.level,e.level+1]){
   region.open=open;own.level=level;
   const before=JSON.stringify(s),observed=simple(own),actual=g.levelEvolution(own)?.to??null;
   check(observed===actual&&JSON.stringify(s)===before,'狭义等级规则差异 '+JSON.stringify({id,open,level,observed,actual}));
   if(observed!==null)positives++;cases++;
  }
 }
 // 对占用/重复/排行/复杂分支的有意保守覆盖。
 own.id=258;own.level=20;T.STORY.REGIONS.find(r=>r.key==='hoenn').open=true;
 check(simple(own)===259&&g.levelEvolution(own)?.to===259,'初始普通等级提示');
 const dup={id:259,uid:'fixtureB',level:30,shiny:true},same={...own},blocked={};
 for(const [key,source] of [['mons',[own,dup]],['pension',{mons:[{mon:dup}],eggs:[]}],['under',{slots:[{mons:[dup]}]}],
  ['tradeOut',{mon:dup}],['tradeIn',{mon:dup}],['worldOuts',[{mon:dup}]],['mktOut',[{mon:dup}]]]){
  const old=s[key];s[key]=source;const before=JSON.stringify(s);
  check(simple(own)===null&&JSON.stringify(s)===before,'离开队伍的库存也必须阻断 '+key);blocked[key]=g.levelEvolution(own)?.to??null;
  if(old===undefined)delete s[key];else s[key]=old;
 }
 // Waterkip's mid-stage duplicates can remain legal in the native family algorithm;
 // the proposed subset purposely suppresses them. Conversely, terminal stage duplication can block.
 own.id=5;own.level=40;dup.id=6;T.STORY.REGIONS.find(r=>r.key==='kanto').open=true;
 s.mons.push(dup);const terminalDup=g.levelEvolution(own)?.to??null;
 check(simple(own)===null&&terminalDup===null,'终阶重复禁止');s.mons.pop();own.id=258;own.level=20;
 s.mons.push(same);check(simple(own)===null,'重复 UID 必须拒绝');s.mons.pop();
 own.rank=1;check(simple(own)===null&&g.levelEvolution(own)===null,'升阶不可用');own.rank=0;
 own.lent=true;check(simple(own)===null,'借出不可用');delete own.lent;
 s.dex[259]={shiny:true};check(simple(own)===null,'已登记不可推荐');delete s.dex[259];
 own.id=674;own.level=40;check(simple(own)===null,'时段演化不得使用狭义合同');own.id=25;check(simple(own)===null,'道具演化不得使用狭义合同');
 // 变异：实际公表可被局部替换；原生闭包 Se/Mt 不是每次从当前 LIST 构建。
 // 仅在隔离副本模拟元数据改动，不暗示真实前台发生过这种修改。
 const form=T.FORMS.LIST.find(f=>f.female&&f.base===521),forms=T.FORMS.LIST;
 check(form,'需要原生雌性形态作为留出反例');
 T.STORY.REGIONS.find(r=>r.key==='unova').open=true;own.id=520;own.level=40;
 let nativeFemale=null;
 for(let i=0;i<50;i++){own.uid='form-fixture-'+i;if(g.levelEvolution(own)?.to===form.id){nativeFemale=own.uid;break;}}
 check(nativeFemale,'需要产生一个原生雌性分支的合成 UID');
 const method=T.FORMS.femaleHere,keysBefore=Object.keys(T.FORMS);
 const i=forms.indexOf(form);forms.splice(i,1);
 const freshExclusion=new Set([201,666,...forms.flatMap(f=>[f.base,f.id])]);
 const oracle=g.levelEvolution(own)?.to,naive=simple(own,freshExclusion);
 check(!freshExclusion.has(521)&&T.FORMS.femaleHere===method&&Object.keys(T.FORMS).join()===keysBefore.join()&&oracle===form.id&&naive===521,
   '形态索引反例失败');
 forms.splice(i,0,form);
 return {candidateIds:candidateIds.length,cases,positives,blockedStockNative:blocked,terminalDup,publicListMutation:{methodUnchanged:true,publicListNoFemale:true,actualNativeTarget:oracle,naiveTarget:naive},
   grants:[],scope:'只读实验：不是生产入口或用户存档'};
}
function simpleTest(file){
 const {sha,runJSON}=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true});
 console.log(JSON.stringify({sha,...runJSON('('+simpleEvolutionExperiment.toString()+')()')}));
}
function test(file){
 const {sha,runJSON}=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,modules:['native-execution-compat.js','nature-forecast.js','nature-native.js','nursery-target-prediction.js','native-capabilities.js','candy-planner.js','candy-native.js','today-evolution-native.js']});
 const reads=runJSON('('+replay.toString()+')()');
 console.log(JSON.stringify({sha,...reads,productionFeed:runJSON('(runtime.restore(save),('+transaction.toString()+')())')}));
}
// 仅针对内存 Storage 注入受控错误，不读写浏览器或账号存档；核对失败/恢复及各源码钩子的实效。
function stateBoundaries(){
 const assert=(v,m)=>{if(!v)throw Error(m)},prior=memoryStorage,key=T.CONFIG.SAVE_KEY;
 let watch=false,drops=0,writes=0,ok=0;
 memoryStorage=data=>{const store=prior(data);if(data.has(key)){const write=store.setItem;
  store.setItem=(k,v)=>{if(watch&&k===key){writes++;if(drops>0){drops--;throw Error('synthetic quota');}ok++;}return write(k,v);};}return store;};
 let rt;try{rt=boot(raw,save);rt.restore(save);}finally{memoryStorage=prior;}
 const g=T.Game,uid='fixtureA',m=g.getMon(uid),item='rare-candy';
 const hooks=PCG_NATIVE_EXECUTION_COMPAT.saveHooks(g);
 assert(hooks?.nativeHold===g.holdSave&&hooks?.nativeSave===g.save,'原生保存钩子绑定未匹配');
 const full=g.capFor(m),step=T.CONFIG.OFFLINE_MAX_LEVELS;
 m.level=2;m.xp=0;const anchors={};g.setAway(anchors);assert(!g.capped(m)&&anchors[uid]===2,'真实离线锚点未按 UID 记录初始等级');
 const tempCap=Math.min(full,2+step);assert(Number.isInteger(tempCap)&&tempCap>2,'原生上限非数值');
 m.level=tempCap;assert(g.capFor(m)===full&&g.capped(m)&&anchors[uid]===2,'达到有效上限时判断错误');
 g.S.items[item]=2;assert(g.useItem(uid,item)===null&&g.itemCount(item)===2,'封顶仍扣糖');
 // 当前原包 OFFLINE_MAX_LEVELS 是 Infinity，锚点真实写入但不会另加有限上限。
 g.setAway(null);m.level=2;assert(!g.capped(m),'离线结束未恢复');
 rt.restore(save);g.S.items[item]=2;watch=true;g.holdSave(true);g.save();
 assert(writes===0,'持有保存时意外写入');g.holdSave(false);rt.clock.raidTime++;g.load();
 assert(g.itemCount(item)===0,'持有期间的数据竟然入账');g.S.items[item]=2;
 // 第一次落盘失败时原生会改用打包格式；全失败则不得标记保存成功。
 writes=ok=0;drops=1;rt.clock.raidTime++;g.save();
 assert(writes===2&&ok===1&&g.saveFailed===false,'首次失败后原生回退行为不符');
 g.load();assert(g.itemCount(item)===2,'回退后库存没有持久化');
 const last=g.savedAt;g.S.items[item]=1;drops=10;writes=ok=0;rt.clock.raidTime++;g.save();
 assert(g.saveFailed===true&&g.savedAt===last&&writes>0&&ok===0,'写入完全失败却出现成功回执');
 const deniedWrites=writes;g.load();assert(g.itemCount(item)===2,'失败写入竟然生效');
 drops=0;writes=ok=0;rt.clock.raidTime++;g.S.items[item]=1;g.save();g.load();
 assert(g.saveFailed===false&&g.itemCount(item)===1&&g.savedAt>last&&ok>0,'存储恢复后原生重载未确认');
 // 真实原生负例：同一游戏解释器的临时模拟存档、当前可见 Game.S 与闪光登记数据可来自不同对象。
 const original=g.S;original.dex[259]={shiny:true};const shadow=JSON.parse(JSON.stringify(original));delete shadow.dex[259];
 const synced=new Proxy(T,{get(t,k){return k==='Clock'?{sure:true}:t[k]}});
 const inside=g.sandbox(shadow,()=>({same:g.S===shadow,shinyField:g.S.dex[259]?.shiny??false,realBonus:g.shinyGot(259),
  inSandbox:g.inSandbox(),pluginRead:PCG_TODAY_EVOLUTION_NATIVE.read(synced,g.S,'fixture',build,1798000000000)}));
 assert(inside.same&&inside.inSandbox&&inside.shinyField===false&&inside.realBonus&&inside.pluginRead===null&&g.S===original,
  '进化负例：暂存状态与闪光统计没有分离');
 // 退出原生模拟作用域并重新载入，按实际 trainer + UID + Game.S 对齐；不把模拟中的行为说成前台故障。
 assert(g.S===original&&!g.inSandbox()&&g.shinyGot(259)===true,'退出模拟没有恢复源存档');
 rt.restore(save);const live=g.S,trainer=JSON.parse(save).trainer,identity=live.trainer.id===trainer.id&&live.trainer.since===trainer.since&&
  g.getMon(uid)===live.mons.find(x=>x.uid===uid);
 assert(identity&&!g.inSandbox()&&g.shinyGot(259)===false&&!live.dex[259]?.shiny,'正常恢复后登记来源或 UID 不一致');
 const region=T.STORY.REGIONS.find(r=>r.key==='hoenn'),open=region.open;region.open=true;
 const scope=String(trainer.since)+':'+String(trainer.id)+'|all',hint=PCG_TODAY_EVOLUTION_NATIVE.read(synced,live,scope,build,1798000000000);
 region.open=open;const reviewed=build!=='ce02d6d06a';
 assert(reviewed?hint?.scope===scope&&hint.entries.some(r=>r.uid===uid&&r.from===undefined&&r.id===258&&r.to===259&&r.ready):hint===null,
  '正常恢复后原生与生产读取不一致');
 return {normalRestore:{identity,inSandbox:false,nativeShinyGot:false,productionHint:hint?.readyCount??null},sandboxDivergence:inside,saveHooks:true,capFor:full,awayStep:Number.isFinite(step)?step:String(step),anchorWrites:true,effectiveCap:tempCap,noUseAtCap:true,heldNoWrite:true,
  packedFallbackAttempts:2,deniedWrites,failedSaveNotCommitted:true,recoveryReadback:true};
}
// 复用既有词法审查工具；此分支仅用于审查，不生成权限或生产白名单。
function compare(paths){
 const fs=require('node:fs'),crypto=require('node:crypto'),{analyze}=require('./audit-read-closures.cjs');
 const keys='getMon bagOk capFor capped itemCount rankOf currentRegion xpForNext expCandyXp evoScan levelEvolution itemEvolutions shinyDexIds shinyGot evoBlocked reached shopUnlocked shopPrice useItem holdSave save writeSave stampMoney'.split(' ');
 const spec={...Object.fromEntries(keys.map(k=>[k,[k]])),evolutionRead:['getMon','rankOf','evoScan','levelEvolution','itemEvolutions','itemCount','bagOk','shinyDexIds','shinyGot','evoBlocked','reached','capFor','shopUnlocked','shopPrice'],combined:['capped','useItem','holdSave','save','writeSave','setAway','levelCap']},seen=[];
 for(const file of paths){
  const {sha,runJSON}=openHistoricalGame(file,fixture(),{originalBusiness:true,modules:['native-execution-compat.js','today-evolution-native.js']}),bytes=fs.readFileSync(file);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),sha);
  const d=runJSON('({version:T.CONFIG.VERSION,eliteStat:T.CONFIG.ELITE.CHROMA.STAT??null,cfg:T.CONFIG,evo:T.EVOLUTIONS,forms:T.FORMS.LIST,regions:T.STORY.REGIONS,chapters:T.STORY.CHAPTERS})');
  // JSON 投影不包含函数和外部模块；相同摘要不是原生完整等价。
  const data=Object.fromEntries(['cfg','evo','forms','regions','chapters'].map(k=>[k,crypto.createHash('sha256').update(JSON.stringify(d[k])).digest('hex')]));
  seen.push({sha,version:d.version,eliteStat:d.eliteStat,data,stateBoundaries:runJSON('('+stateBoundaries.toString()+')()'),proof:analyze(bytes.toString('utf8'),spec,{compareSlots:true})});
 }
 assert.equal(seen.length,3,'按 a01、a1d、ce02 的顺序提供 3 个完整原包');
 assert.deepEqual(seen.map(r=>r.sha.slice(0,10)),['a01ad7ce1a','a1d85fb417','ce02d6d06a']);
 const right=seen[2];for(const l of seen.slice(0,2)){
  console.log(JSON.stringify({reference:l.sha,candidate:right.sha,versions:[l.version,right.version],eliteChromaStat:[l.eliteStat,right.eliteStat],
   nativeStateBoundaries:[l.stateBoundaries,right.stateBoundaries],equalJSON:Object.fromEntries(Object.keys(l.data).map(k=>[k,l.data[k]===right.data[k]])),
   closures:Object.fromEntries(Object.keys(spec).map(k=>{const x=l.proof[k],y=right.proof[k];return [k,{same:x.shapeDigest===y.shapeDigest,sameIfMutableRenamed:x.slotDiagnostics.digest===y.slotDiagnostics.digest,initialSlotInputs:[x.slotDiagnostics.slots,y.slotDiagnostics.slots],defs:[x.nodes,y.nodes],unresolved:y.unresolved,external:y.externals,...(k==='evolutionRead'?{paths:y.externalPaths}:{})}]})),
   grants:[],basis:'完整原包的原生静态数据投影与局部词法闭包比较；不是可变状态、外部模块、在线存档或写路径等价证明'}));
 }
}
if(require.main===module){const args=process.argv.slice(2);assert(args.length,'须指定原包文件');
 if(args[0]==='--compare')compare(args.slice(1));else for(const f of args[0]==='--simple'?args.slice(1):args)try{(args[0]==='--simple'?simpleTest:test)(f)}catch(e){console.error(path.basename(f),e.message);process.exitCode=1}}
