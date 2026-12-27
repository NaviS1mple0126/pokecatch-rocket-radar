const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./helpers.cjs'),{nurseryHarness}=require('./native-navigation-harness.cjs'),{install,raw}=require('./fixtures/trade-native-catalogue.cjs');
const plain=x=>JSON.parse(JSON.stringify(x));
const m=(uid,id,extra={})=>({uid,id,shiny:true,...extra});
const dex=(...ids)=>Object.fromEntries(ids.map(id=>[id,{n:1,shiny:true}]));
const row=(uid,give,want,extra={})=>({uid,give,want,receive:want,level:20,tier:0,fee:75000,walletKey:'all',region:'kanto',demandMinutes:10,autoEligible:true,copyCount:1,...extra});
function source(mons,registered){
 return {complete:true,mode:'world',scope:'1:2|all',day:'2026-12-26',slots:3,quotas:[{tier:0,available:5},{tier:1,available:2},{tier:2,available:1}],wallets:{all:500000},stock:{mons,dex:registered},immediate:[],targets:[],offers:[]};
}
test('实际 .332 完整原生招式：小拉达、尾立、蛇纹熊、大牙狸低价值；探探鼠催眠与步哨鼠奇异之光保留',()=>{
 const c=load(),ns=install({Game:{tierIndex:()=>0}}),p=c.PCG_TRADE_SINGLETON;
 for(const id of [19,161,263,399])assert.equal(p.nativeSpecies(ns,id),true,id);
 for(const id of [504,16,13,129,132,235,201,25])assert.equal(p.nativeSpecies(ns,id),false,id);
 assert.equal(raw.status.hypnosis[0],'sleep');
 const low=m('rat',19,{level:20}),held={mons:[low],dex:dex(19,20)};
 assert.equal(p.nativeEligible(ns,held,low),true);
 for(const change of [{fav:true},{rank:5},{td:1},{taste:{h:'a'}},{ban:['tackle']},{lent:true}])assert.equal(p.nativeEligible(ns,held,{...low,...change}),false);
 for(const key of ['team','road'])assert.equal(p.nativeEligible(ns,{...held,[key]:['rat']},low),false);
 assert.equal(p.nativeEligible(ns,{...held,dex:dex(20)},low),false);
 assert.equal(p.nativeEligible(ns,{...held,dex:dex(19)},low),false);
 assert.equal(p.nativeEligible(ns,{...held,dex:dex(19),mons:[low,m('evolution',20)]},low),true);
 const wrong=install({Game:{tierIndex:()=>1}});assert.equal(p.nativeEligible(wrong,held,low),false);
 const missing=install({Game:{tierIndex:()=>0}});delete missing.Game.DEX[20].learnAll;assert.equal(p.nativeEligible(missing,held,low),false);
 const changed=install({Game:{tierIndex:()=>0}});changed.Game.DEX[20].stats.atk+=50;assert.equal(p.nativeEligible(changed,held,low),false);
});
test('只有低价值常见单闪时，两入口均产生可执行计划并保留确切 UID、预算、稀有度和待补图鉴证据',()=>{
 const c=load(),s=source([m('rat',19,{lowSingleton:true}),m('sentret',161,{lowSingleton:true})],dex(19,20,161,162));
 s.immediate=[row('rat',19,1,{offerId:'world-1'})];s.targets=[{want:4,tier:0,options:[row('sentret',161,4)]}];
 const plan=c.PCG_TRADE_PLAN.batch(s,{budget:150000});assert.deepEqual(plain(plan.steps.map(x=>[x.uid,x.kind,x.stockMode,x.valueLabel])),[['rat','instant','singleton','低价值单闪'],['sentret','post','singleton','低价值单闪']]);assert.equal(plan.cost,150000);assert.equal(plan.remainingSlots,2);
 const native={ready:true,scope:s.scope,day:s.day,board:s.immediate,offers:[],quotas:s.quotas,slots:s.slots,wallets:s.wallets};
 for(const step of plan.steps)assert.equal(c.PCG_TRADE_AUTO_UI.validateJob(step,native,()=>s),true);
 let current={...s,stock:{...s.stock,dex:dex(19,161,162)}};assert.equal(c.PCG_TRADE_AUTO_UI.validateJob(plan.steps[0],native,()=>current),false);
 current={...s,stock:{...s.stock,mons:s.stock.mons.map(x=>x.uid==='rat'?{...x,protectedUse:true}:x)}};assert.equal(c.PCG_TRADE_AUTO_UI.validateJob(plan.steps[0],native,()=>current),false);
 assert.equal(c.PCG_TRADE_AUTO_UI.validateJob({...plan.steps[0],stockMode:'duplicate'},native,()=>s),false,'old grant cannot silently turn into singleton');
 s.offers=[{shiny:true,receive:2,phase:'pending'}];assert.ok(c.PCG_TRADE_PLAN.batch(s,{budget:150000}).steps.every(x=>x.uid!=='rat'));
});
test('保护高潜力、重要辅助、少见/稀有、未登记、有边际进化价值、用途未知及已培养的单闪，即使提案声称它低价值',()=>{
 const c=load(),rows=[
 [16,dex(16,17,18),{}],[13,dex(13,14,15),{}],[129,dex(129,130),{}],[132,dex(132),{}],[235,dex(235),{}],[20101,dex(20101),{}],
 [19,dex(20),{}],[19,dex(19),{}],[19,dex(19,20),{cultivated:true}],[19,dex(19,20),{importantSupport:true}],
 [19,dex(19,20),{lowSingleton:false}],[19,dex(19,20),{protectedUse:true}]];
 for(const [id,registered,extra] of rows){const s=source([m('a',id,{lowSingleton:true,...extra})],registered);s.immediate=[row('a',id,1,{offerId:'world-1'})];assert.equal(c.PCG_TRADE_PLAN.batch(s,{budget:75000}).steps.length,0,[id,registered,extra]);}
 for(const tier of [1,2]){const s=source([m('a',19,{lowSingleton:true})],dex(19,20));s.immediate=[row('a',19,1,{offerId:'world-1',tier})];assert.equal(c.PCG_TRADE_PLAN.batch(s,{budget:75000}).steps.length,0);}
});
test('同等收获时低价值重复优先于单闪及高潜重复，保底匹配在同组优先；属性加成为首选、其次真实图鉴且未在途',()=>{
 const c=load(),s=source([m('a',19),m('b',19),m('single',161,{lowSingleton:true}),m('bird-a',16),m('bird-b',16)],dex(19,20,161,162,16,17,18,201));
 s.targets=[{want:1,tier:0,options:[row('single',161,1,{matchSure:true,fee:1}),row('a',19,1,{copyCount:2}),row('bird-a',16,1,{copyCount:2,matchSure:true,fee:1})]}];
 assert.equal(c.PCG_TRADE_PLAN.batch(s,{budget:75000,maxSteps:1}).steps[0].uid,'a');
 s.targets=[{want:20101,tier:0,options:[row('single',161,20101,{matchSure:true,fee:1})]},{want:4,tier:0,options:[row('single',161,4)]}];
 assert.equal(c.PCG_TRADE_PLAN.batch(s,{budget:75000,maxSteps:1}).steps[0].want,4);
 s.targets=s.targets.slice(0,1);assert.equal(c.PCG_TRADE_PLAN.batch(s,{budget:75000}).steps[0].want,20101);
 assert.equal(c.PCG_TRADE_PLAN.batch(s,{budget:75000,allDex:false}).steps.length,0);
 s.offers=[{shiny:true,receive:20101,phase:'pending'}];assert.equal(c.PCG_TRADE_PLAN.batch(s,{budget:75000}).steps.length,0);
  s.offers=[{shiny:true,receive:20102,phase:'pending'}];assert.equal(c.PCG_TRADE_PLAN.batch(s,{budget:75000}).steps[0].want,20101,'不同原生形态是真实图鉴缺项，但属性加成只算一次');assert.equal(c.PCG_TRADE_PLAN.batch(s,{budget:75000,allDex:false}).steps.length,0);
  s.targets=[{want:4,tier:0,options:[row('single',161,4)]}];s.offers=[{shiny:true,receive:5,phase:'pending'}];assert.equal(c.PCG_TRADE_PLAN.batch(s,{budget:75000}).steps.length,0,'实际同进化家族的在途方案不重复');
});
test('原生 shortlist 有十余只高需求受保护单闪时仍给低值常见单闪独立名额；不调用游戏写入',()=>{
 const h=nurseryHarness(),ns=h.namespace,s=h.get(),g=ns.Game;install(ns);
 const ids=[16,13,129,132,235,201,504,25,133,143,41,63,66,74,92,19,161,263,399];
 const mons=ids.map((id,i)=>m('uid-'+i,id,{level:20,reg:'kanto'}));
 Object.assign(g,{tierIndex:()=>0,questTrade:()=>true,shinyTradeOk:()=>true,reached:()=>true,tradeBlock:()=>null,tradeFee:()=>150000,tradePreview:id=>({id,dup:false}),regOf:m=>m.reg,groupOf:()=>0,onSideWild:()=>true,walletMoney:()=>500000});
 ns.CONFIG.WORLD_TRADE={ON:true,SHINY_ONLINE:true,OFFERS:3,SHINY_SURE:[0,0,0,1],SHINY_TICK:[0,1,2,3]};
 ns.WorldTrade={tier:id=>Math.min(2,g.tierIndex(id)),caps:()=>[5,2,1],moodLevel:()=>2,mood:()=>1,speed:()=>1,monScore:()=>1,shinyDemand:mon=>[19,161,263,399].includes(mon.id)?1:3,delayMin:()=>1};
 h.set({...s,mons,team:[],pension:{...s.pension,mons:[]},under:{slots:[]},worldOuts:[],dex:{1:{n:1},...dex(...ids,20,162,264,400)}});
 const before=JSON.stringify(h.get()),p=h.bridge.tradePlan();assert.equal(p.complete,true);
 const opts=p.targets[0].options;assert.ok(opts.some(x=>x.give===19&&x.lowSingleton));assert.ok(opts.some(x=>x.give===161&&x.lowSingleton));assert.equal(JSON.stringify(h.get()),before);assert.deepEqual(h.calls,[]);
 const result=h.isolated.PCG_TRADE_PLAN.batch({...p,immediate:[]},{budget:75000});assert.equal(result.steps.length,1);assert.ok([19,161,263,399].includes(result.steps[0].give));
});
test('轻量静态低值表由完整家族实力榜生成；不随意放宽高潜力精灵',()=>{
 const fs=require('node:fs'),p=require('node:path'),{generate}=require('../scripts/build-trade-singleton-data.cjs');
 assert.equal(fs.readFileSync(p.join(__dirname,'../trade-singleton-data.js'),'utf8'),generate());
});
