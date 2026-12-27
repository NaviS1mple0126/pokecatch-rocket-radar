const test = require('node:test');
const assert = require('node:assert/strict');
const { nurseryHarness } = require('./native-navigation-harness.cjs');

test('交换方案读取实际挂单、巴黎日额度、原生预演与手续费：不发请求、不动真实库存、不预测成交',()=>{
 const h=nurseryHarness(),s=h.get(),g=h.namespace.Game,ns=h.namespace;
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(h.native.Date.now());
 const m=(uid,id,extra={})=>({uid,id,level:20,shiny:true,reg:'kanto',private:'private-trade-token',...extra});
 const own=[m('one',10),m('two',10),m('unique',129),m('fav',11,{fav:1}),m('rank',12,{rank:1}),m('team',25),m('lent',16,{lent:true})];
 h.set({...s,team:['team'],mons:own,pension:{...s.pension,mons:[]},under:{slots:[]},money:500000,dex:{1:{n:1},4:{n:1}},
   worldReset1912:1,worldDay:{d:day,ns:[1,0,0]},worldOuts:[{id:'private-offer-id',world:true,mon:m('offer',10),day,want:4,expires:h.native.Date.now()+3000,tx:3,tp:.5}]});
 g.DEX=Object.fromEntries([1,4,10,11,12,16,25,129,150].map(id=>[id,{}]));g.DEX[150].legendary=true;
 g.tierIndex=id=>[1,4,10,11,12,16,25,129].includes(id)?0:2;g.questTrade=(id,shiny)=>shiny;g.shinyTradeOk=()=>true;g.normalCaught=id=>id===1||id===4;
 g.reached=()=>true;g.tradeBlock=()=>null;g.tradeFee=()=>150000;g.regOf=mon=>mon.reg;g.groupOf=()=> 'from';g.walletMoney=()=>500000;g.onSideWild=()=>true;
 g.tradePreview=(id,shiny,reg,uid,level)=>{assert.equal(shiny,true);assert.equal(uid,undefined);assert.equal(reg,'kanto');assert.equal(level,20);return {id,dup:id===4};};
 ns.CONFIG.WORLD_TRADE={ON:true,OFFERS:3,SHINY_SURE:[0,0,0,1],SHINY_TICK:[0,20,8,12]};ns.WorldTrade={tier:g.tierIndex,caps:()=>[2,2,1],moodLevel:()=>2,mood:()=>1.25,speed:()=>2,
  shinyDemand:(mon,id)=>mon.id===129?1:3,monScore:mon=>mon.id===129?3:1,delayMin:(mon,id)=>mon.id===129?2:10,board:()=>{throw Error('不得生成挂单');},
  day:()=>{throw Error('不得初始化日额度');},shinyLeft:()=>{throw Error('不得初始化额度');}};
 ns.Cloud.trades={wants:()=>{throw Error('不得查询第三方交易');},create:()=>{throw Error('不得挂单');}};
 const before=JSON.stringify(h.get()),q=h.bridge.tradePlan();
 assert.equal(q.complete,true);assert.equal(q.mode,'world');assert.equal(q.market.speed,2);assert.equal(q.slots,2);
 assert.equal(q.market.future.length,6);const next=Math.floor(q.now/3600000)*3600000+3600000;assert.deepEqual(Array.from(q.market.future,x=>x.start),Array.from({length:6},(_,i)=>next+i*3600000));
 assert.ok(q.market.future.every(x=>x.speed===2&&x.level===2));
 assert.deepEqual([q.quotas[0].used,q.quotas[0].reserved,q.quotas[0].available],[1,1,0]);
 assert.equal(q.offers[0].phase,'pending');assert.equal(q.offers[0].give,10);assert.equal(q.offers[0].want,4);
 assert.equal(q.targets.length,0,'无可挂额度时不再计算无用的逐项预演');
 h.set({...h.get(),worldDay:{d:day,ns:[0,0,0]}});const opened=h.bridge.tradePlan();assert.equal(opened.targets.length,1);const options=opened.targets[0].options;
 assert.deepEqual(Array.from(options,x=>[x.give,x.copyCount,x.fee,x.receive,x.demandMinutes]),[[10,2,75000,1,10],[129,1,75000,1,2]]);
 assert.deepEqual(Array.from(options,x=>x.demand),[3,1],'需求采用原生档位，不按延迟倒推');assert.deepEqual(Array.from(options,x=>x.matchSure),[true,false]);
 ns.CONFIG.WORLD_TRADE.SHINY_OFFERS=1;const old=h.bridge.tradePlan();assert.equal(old.slots,0);assert.equal(old.targets.length,0);
 ns.CONFIG.WORLD_TRADE.SHINY_OFFERS=3;assert.equal(h.bridge.tradePlan().slots,2);
 assert.equal(q.giveCount,3);assert.equal(JSON.stringify({...h.get(),worldDay:{d:day,ns:[1,0,0]}}),before);assert.deepEqual(h.calls,[]);
 assert.ok(h.replies.every(row=>!JSON.stringify(row).includes('private-')));
 // 原生 registerDex 保存数字 1，不能把已登记目标或库存族群清成未登记。
 const original=h.get(),legacy={...original.worldOuts[0],day:undefined};
 h.set({...original,tradeOut:legacy,worldOuts:[],worldDay:{d:'1999-01-01',ns:[2,2,1]}});
 let reset=h.bridge.tradePlan();assert.deepEqual([reset.slots,reset.quotas[0].used,reset.quotas[0].reserved,reset.quotas[0].available],[2,0,0,2]);
 h.set({...original,worldDay:undefined,worldOuts:[legacy]});reset=h.bridge.tradePlan();
 assert.deepEqual([reset.quotas[0].used,reset.quotas[0].reserved,reset.quotas[0].available],[0,1,1]);assert.equal(h.get().worldDay,undefined);
 h.set(original);
 ns.EVOLUTIONS={};h.set({...h.get(),dex:{1:{n:1,shiny:1},4:{n:1,shiny:true},10:{n:1,shiny:1}}});
 const registered=h.bridge.tradePlan();assert.equal(registered.complete,true);assert.equal(registered.stock.dex[1].shiny,true);
 assert.equal(registered.stock.dex[10].shiny,true);assert.equal(registered.targets.length,0);
 ns.EVOLUTIONS={1:[{to:2}]};const evolved=h.bridge.tradePlan();assert.equal(evolved.targets[0].want,1);
 ns.Clock.sure=false;assert.equal(h.bridge.tradePlan().market,null);ns.Clock.sure=true;
 ns.WorldTrade.moodLevel=at=>at===next+3600000?99:3;const future=h.bridge.tradePlan().market.future;assert.equal(future[0].level,3);assert.equal(future[1],null);
 // The shared Paris formatter/cache uses civil midnight, including the 25-hour autumn day.
 h.advance(Date.parse('2026-10-24T22:30:00Z')-h.native.Date.now());
 let autumn=h.bridge.tradePlan({summaryOnly:true});assert.equal(autumn.day,'2026-10-25');assert.equal(autumn.resetAt,Date.parse('2026-10-25T23:00:00Z'));
 h.advance(20*3600000);assert.equal(h.bridge.tradePlan({summaryOnly:true}).resetAt,autumn.resetAt);
 h.advance(5*3600000);autumn=h.bridge.tradePlan({summaryOnly:true});assert.equal(autumn.day,'2026-10-26');assert.equal(autumn.resetAt,Date.parse('2026-10-26T23:00:00Z'));
 h.advance(Date.parse('2026-10-24T22:30:00Z')-h.native.Date.now());assert.equal(h.bridge.tradePlan({summaryOnly:true}).day,'2026-10-25');
 ns.CONFIG.WORLD_TRADE.ON=false;assert.equal(h.bridge.tradePlan().mode,'online');assert.equal(h.bridge.tradePlan().complete,false);
 h.lost(true);assert.equal(h.bridge.tradePlan().complete,false);
});

test('原生交换行仅显示确切自身报价及原生已记录的成功/退回状态，不预测等待中的闪光',()=>{
 const h=nurseryHarness(),ns=h.namespace,s=h.get(),now=h.native.Date.now();
 ns.App.current='trade';ns.CONFIG.WORLD_TRADE={ON:true};ns.WorldTrade={score:()=>{throw Error('不得预测');},board:()=>{throw Error('不得生成挂牌');}};
 const offer=(id,uid,no)=>({id:'world-'+id,world:true,mon:{uid,id:10,shiny:true,level:20},want:1,npc:{name:'private-npc'},expires:now+90000,
  ready:now+1000,...no===undefined?{}:{no},tx:3,tp:.5,roll:.02});
 h.set({...s,mons:[],tradeOut:offer(1,'first',undefined),worldOuts:[offer(2,'second',false),offer(3,'third',true)]});
 const before=JSON.stringify(h.get()),v=h.bridge.tradeNotice();
 assert.equal(v.active,true);assert.equal(v.legacyId,'world-1');
 assert.deepEqual(Array.from(v.offers,o=>[o.id,o.verdict]),[['world-1','accepted'],['world-2','accepted'],['world-3','returning']]);
 assert.ok(v.offers.every(o=>Object.keys(o).sort().join(',')==='expires,id,marketNow,mystery,ready,verdict'));
 assert.ok(!JSON.stringify(v).includes('private-'));assert.equal(JSON.stringify(h.get()),before);assert.deepEqual(h.calls,[]);
 ns.App.current='pension';assert.equal(h.bridge.tradeNotice().active,false);
});
test('交换真实结果须有先前自身报价、同身份原生日志及收到/退回证据，世界 done 日志本身不算成交',()=>{
 const h=nurseryHarness(),ns=h.namespace,s=h.get(),base=h.native.Date.now();
 ns.App.current='trade';ns.CONFIG.WORLD_TRADE={ON:true};
 const offer={id:'world-1',world:true,mon:{uid:'give',id:10,shiny:true,level:20},want:1,npc:{name:'private-npc'},ready:base+1000,expires:base+90000,no:false};
 const state={...s,mons:[],worldOuts:[offer],tradeLog:[],stats:{trades:3}};
 h.set(state);assert.equal(h.bridge.tradeNotice().recent.length,0);h.advance(1500);
 const at=h.native.Date.now(),done={at,step:'world-done',tid:offer.id,uid:'give',id:10,shiny:true};
 h.set({...state,worldOuts:[],tradeLog:[done],stats:{trades:3}});
 assert.equal(h.bridge.tradeNotice().recent[0].outcome,'unknown','无真实接收与计数不得宣称完成');
 ns.App.current='pension';h.bridge.tradeNotice();ns.App.current='trade';h.set(state);h.bridge.tradeNotice();h.advance(1500);
 const t=h.native.Date.now(),received={uid:'received',id:1,shiny:true,level:20,ot:'private-npc',caughtAt:t};
 h.set({...state,mons:[received],worldOuts:[],tradeLog:[{...done,at:t}],stats:{trades:4}});
 assert.equal(h.bridge.tradeNotice().recent[0].outcome,'success');
 assert.ok(!JSON.stringify(h.bridge.tradeNotice()).includes('private-npc'));
 ns.App.current='pension';h.bridge.tradeNotice();ns.App.current='trade';h.set(state);h.bridge.tradeNotice();h.advance(1500);
 const t2=h.native.Date.now(),fail={...done,at:t2,step:'world-fail'};
 h.set({...state,mons:[{...offer.mon}],worldOuts:[],tradeLog:[{...done,at:t2},fail],stats:{trades:3}});
 assert.equal(h.bridge.tradeNotice().recent[0].outcome,'restored');
 h.set({...h.get(),trainer:{...h.get().trainer,id:999}});assert.equal(h.bridge.tradeNotice().recent.length,0);
 h.lost(true);assert.equal(h.bridge.tradeNotice().active,false);
});

test('原生卡片：匹配中/已匹配/等待退回区分，待判 ask 不算匹配；两单结算期间离页、借出与转经验不丢结果',()=>{
 const h=nurseryHarness(),ns=h.namespace,s=h.get(),t=h.native.Date.now();ns.App.current='trade';ns.CONFIG.WORLD_TRADE={ON:true};
 const order=(n)=>({id:'world-'+n,world:true,mon:{uid:'source'+n,id:10+n,shiny:true,level:60},want:40+n,paid:75000,expires:t+70000});
 const a=order(1),b=order(2),c=order(3);a.ask=.5;a.ready=t+200; b.ready=b.expires; c.no=true;
 const state={...s,dex:{41:{caught:1},42:{caught:1}},mons:[{uid:'unrelated-loan',id:8,lent:true}],stats:{trades:5},worldOuts:[a,b,c],tradeLog:[]};h.set(state);
 const read=()=>h.bridge.tradeNotice(),verdicts=()=>Array.from(read().offers,x=>x.verdict);
 assert.deepEqual(verdicts(),['waiting','accepted','returning']);a.no=false;assert.equal(verdicts()[0],'accepted');
 h.advance(1000);const at=h.native.Date.now(),log=(o,step)=>({at,tid:o.id,uid:o.mon.uid,id:o.mon.id,shiny:true,step});
 h.set({...state,tradeLog:[log(a,'world-done'),log(b,'world-done')],stats:{trades:7}});read(); // log/count visible before open list clears
 ns.App.current='road';read();ns.App.current='trade';h.advance(500);
 h.set({...h.get(),worldOuts:[c]});assert.deepEqual(Array.from(read().recent,x=>x.outcome),['unknown','unknown']);h.set({...h.get(),dex:{41:{caught:2},42:{caught:2}}});assert.deepEqual(Array.from(read().recent,x=>x.outcome),['success','success']);
 h.advance(500);h.set({...h.get(),worldOuts:[],tradeLog:[...h.get().tradeLog,{...log(c,'world-back'),at:h.native.Date.now()}],mons:[c.mon]});
 const r=read().recent.find(x=>x.id===c.id);assert.equal(r.outcome,'restored');assert.equal(r.refunded,75000);assert.deepEqual(h.calls,[]);
});
test('原生结算分两帧：done 本身不算已成交，计数到达后同一结果更新；冷启动撤单不误报已退费',()=>{
 const h=nurseryHarness(),ns=h.namespace,s=h.get(),at=h.native.Date.now();ns.App.current='trade';ns.CONFIG.WORLD_TRADE={ON:true};
 const mon={id:12,uid:'source',shiny:true},row={id:'world-12',mon,world:true,want:4,paid:75000};
 h.set({...s,dex:{4:{caught:1}},worldOuts:[row],mons:[],stats:{trades:8}});h.bridge.tradeNotice();h.advance(300);
 const done={at:h.native.Date.now(),uid:mon.uid,id:mon.id,tid:row.id,shiny:true,step:'world-done'};
 h.set({...h.get(),worldOuts:[],tradeLog:[done]});assert.equal(h.bridge.tradeNotice().recent[0].outcome,'unknown');
 h.advance(500);h.set({...h.get(),stats:{trades:9}});assert.equal(h.bridge.tradeNotice().recent[0].outcome,'unknown');h.set({...h.get(),dex:{4:{caught:2}}});assert.equal(h.bridge.tradeNotice().recent[0].outcome,'success');
 const b={id:8,uid:'other',shiny:true};h.set({...h.get(),mons:[b],tradeLog:[{id:8,uid:b.uid,tid:'world-88',shiny:true,at,step:'world-withdraw'}]});
 const cold=h.bridge.tradeNotice().recent.find(x=>x.id==='world-88');assert.equal(cold.outcome,'withdrawn');assert.equal(cold.want,null);assert.equal(cold.refunded,undefined);
});

test('真实原生等级因子抵消：同种未培养副本优先 IV 成交价值，平手保留高等级并排除不能自动识别/受保护个体',()=>{
 const h=nurseryHarness({build:'c66a5bfb29'}),ns=h.namespace,g=ns.Game,s=h.get();
 const m=(uid,level,iv,extra={})=>({uid,id:19,shiny:true,level,reg:'kanto',ivs:{hp:iv,atk:iv,def:iv,spa:iv,spd:iv,spe:iv},...extra});
 const low=m('low',20,0),high=m('high',90,31),equal=m('equal',10,31),fav=m('fav',5,31,{fav:true});
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(h.native.Date.now());
 Object.assign(g,{DEX:{1:{},19:{}},tierIndex:()=>0,questTrade:()=>true,shinyTradeOk:()=>true,normalCaught:id=>id===1,reached:()=>true,tradeBlock:()=>null,tradeFee:()=>150000,tradePreview:id=>({id,dup:false}),regOf:m=>m.reg,groupOf:()=>0,onSideWild:()=>true,walletMoney:()=>500000});
 ns.CONFIG.WORLD_TRADE={ON:true,SHINY_ONLINE:true,OFFERS:3,SHINY_SURE:[0,0,0,1],SHINY_TICK:[0,20,8,12]};
 const iv=mon=>mon.ivs?Object.values(mon.ivs).reduce((a,b)=>a+b,0)/(31*6):.5;
 const score=mon=>9*(.9+.2*mon.level/100)*(.9+.2*iv(mon)),ratio=mon=>.84*(score(mon)/score({...mon,ivs:null}));
 ns.WorldTrade={tier:g.tierIndex,caps:()=>[5,2,1],moodLevel:()=>2,mood:()=>1,speed:()=>1,monScore:score,shinyScore:()=>1,shinyDemand:mon=>[.45,.8,2.5].filter(v=>ratio(mon)>=v).length,delayMin:mon=>8*Math.pow(1.25/ratio(mon),2.5)};
 const state={...s,team:[],pension:{...s.pension,mons:[]},under:{slots:[]},worldOuts:[],worldReset1912:1,worldDay:{d:day,ns:[0,0,0]},dex:{1:{n:1},19:{n:1,shiny:1},20:{n:1,shiny:1}}};
 function opts(mons){h.set({...state,mons});const before=JSON.stringify(h.get()),p=h.bridge.tradePlan();assert.equal(p.complete,true);assert.equal(JSON.stringify(h.get()),before);assert.deepEqual(h.calls,[]);assert.ok(p.targets[0].options.every(x=>!('ivs' in x)));return p.targets[0].options;}
 let o=opts([low,high,fav]);assert.equal(o[0].uid,'high');assert.equal(o[0].demand,2);
 const targeted=h.bridge.tradePlan({uid:'low',want:1});assert.equal(targeted.targets[0].options[0].uid,'low');assert.equal(targeted.targets[0].options[0].demand,1);
 assert.equal(h.bridge.tradePlan({uid:'fav',want:1}).targets.length,0);
 assert.equal(h.bridge.tradePlan({uid:'unknown',want:1}).targets.length,0);
 o=opts([low,high,equal,fav]);assert.equal(o[0].uid,'equal');assert.equal(o[0].demand,2);
 o=opts([low,{...high,rank:1},{...equal,td:1},fav]);assert.equal(o[0].uid,'low');assert.equal(o[0].demand,1);
 o=opts([low,high,{...high,uid:'ambiguous'},fav]);assert.equal(o[0].uid,'low','无法辨认的同种同级不覆盖唯一低IV备选');assert.equal(o[0].autoEligible,true);
 let calls=0;const demand=ns.WorldTrade.shinyDemand;ns.WorldTrade.shinyDemand=(...a)=>{calls++;return demand(...a);};
 o=opts([...Array.from({length:50},(_,i)=>m('many-'+i,i+1,0)),high]);assert.equal(o[0].uid,'high');assert.equal(calls,1,'同种大量库存只对目标核算一次原生需求');
 // An unfamiliar implementation accepting only live mon references falls back to ordinary safe ranking.
 ns.WorldTrade.monScore=mon=>h.get().mons.includes(mon)?score(mon):NaN;
 o=opts([low,high]);assert.equal(o[0].uid,'low');assert.equal(o[0].demand,1);
});

test('最新游戏时钟：普通单小数毫秒仍已排期；新旧订单、额度读取不动存档',()=>{
 const h=nurseryHarness({build:'9cd34683c1'}),ns=h.namespace,g=ns.Game,wall=h.native.Date.now(),at=wall-3600000;
 ns.Clock.steady=()=>at;ns.App.current='trade';ns.CONFIG.WORLD_TRADE={ON:true,OFFERS:3};
 ns.WorldTrade={speed:()=>1,mood:()=>1,moodLevel:()=>1,caps:()=>[5,2,1]};g.tierIndex=()=>0;g.DEX={10:{}};
 const o={id:'world-'+(at-2000),world:true,mon:{uid:'normal',id:10},want:1,ready:at+800.25,expires:at+1800000};
 h.set({...h.get(),worldOuts:[o],worldReset1912:1,worldDay:{d:'2099-01-01',ns:[4,0,0]}});
 const before=JSON.stringify(h.get()),r=h.bridge.tradeNotice().offers[0],p=h.bridge.tradePlan();
 assert.equal(r.verdict,'accepted');assert.equal(r.ready,o.ready);assert.equal(r.marketNow,at);
 assert.equal(p.offers[0].phase,'accepted');assert.equal(p.marketNow,at);assert.equal(p.quotas[0].used,4);
 ns.Clock.steady=()=>NaN;assert.equal(h.bridge.tradeNotice().offers[0].marketNow,null);
 assert.equal(JSON.stringify(h.get()),before);assert.deepEqual(h.calls,[]);
});

test('新版真实桥接：校时未完成或库存不完整也能打开 NPC 扫描页，交易资格仍待核实',()=>{
 const h=nurseryHarness({build:'9cd34683c1'}),ns=h.namespace;
 ns.Clock={sure:false,steady:()=>h.native.Date.now()};ns.CONFIG.WORLD_TRADE={ON:true,SHINY_ONLINE:true,OFFERS:3};
 ns.App={current:'adventure',show(screen){this.current=screen;h.calls.push(['show',screen]);}};
 h.set({...h.get(),pension:null});const account=h.bridge.liveScope();
 assert.ok(account);assert.equal(h.bridge.tradeStatus().ready,false);
 const r=h.bridge.tradeAct({kind:'open',scope:account});assert.equal(r.called,true);assert.equal(ns.App.current,'trade');
 assert.deepEqual(h.calls,[['show','trade']]);assert.equal(h.bridge.tradeStatus().ready,false);
 h.lost(true);assert.equal(h.bridge.tradeAct({kind:'open',scope:account}).called,false);
});

test('大批 NPC 订单通过真实导航事件桥读取，超限或异常明确拒绝而非无限读取',()=>{
 const h=nurseryHarness(), root=h.native,scope=h.bridge.liveScope(),day='2026-12-26';
 const board=Array.from({length:8000},(_,i)=>({offerId:'world-'+i,uid:'mon-uid-'+i,give:123,want:234,level:90,walletKey:'0',region:'kanto',fee:75000,copyCount:2,autoEligible:true}));
 const report={scope,day,ready:true,boardReady:true,board,immediate:board,offers:[],orders:[],owned:[{uid:'test'}]};
 assert.ok(JSON.stringify({id:1,result:{available:true,status:report}}).length>2097152,'旧版重复订单字段超过接收上限');
 let status=report;
 root.PCG_TRADE_NATIVE.create=()=>({status:()=>status});
 const read=h.bridge.tradeStatus({scanView:true});
 assert.equal(read.boardReady,true);assert.equal(read.board.length,8000);assert.equal(read.owned,undefined);
 status={...report,board:[...board,...board,...board]};
 const limited=h.bridge.tradeStatus({scanView:true});
 assert.equal(limited.boardReady,false);assert.match(limited.boardReason,/安全上限/);assert.equal(limited.scope,scope);
});

test('独立糖果工厂/对战塔可从冒险页打开原生交换，楼层、复制身份或结算异常时不打开',()=>{
 for(const kind of ['candy','tower']){
  const make=()=>{
   const h=nurseryHarness({build:'9cd34683c1'}),ns=h.namespace,s=h.get(),candy=kind==='candy',floor=7;
   ns.Clock={sure:true,steady:()=>h.native.Date.now()};ns.CONFIG.WORLD_TRADE={ON:true,SHINY_ONLINE:true,OFFERS:3};
   ns.App={current:'adventure',show(screen){this.current=screen;h.calls.push(['show',screen]);}};
   h.set({...s,[kind]:{run:{floor,mons:[{uid:(candy?'c:':'t:')+'x',src:'x',id:25}]}},
    adv:{...s.adv,tower:candy?{kind,back:1}:{back:1},nodes:[{type:'trainer',tower:floor,candy}],node:0,
    battle:{kind:'trainer',tower:floor,enemies:[{id:5}]}}});
   return h;
  };
  const h=make(),before=JSON.stringify(h.get());assert.equal(h.bridge.tradeAct({kind:'open',scope:h.bridge.liveScope()}).called,true);
  assert.deepEqual(h.calls,[['show','trade']]);assert.equal(JSON.stringify(h.get()),before);
  for(const change of [s=>{s.adv.battle.tower++;},s=>{s[kind].run.mons[0].uid='x';},s=>{s.adv.pending={};},s=>{s.adv.reward={};}]){
   for(const screen of ['adventure','trade']){
    const b=make(),s=b.get();change(s);b.namespace.App.current=screen;
    const r=b.bridge.tradeAct({kind:'open',scope:b.bridge.liveScope()});assert.equal(r.called,false,kind+' '+screen);assert.deepEqual(b.calls,[]);
   }
  }
 }
});

test('独立塔原生 last 指向 c:/t: 战斗复制体，不误指旧冒险原始成员',()=>{
 for(const kind of ['candy','tower']){
  const h=nurseryHarness(),s=h.get(),prefix=kind==='candy'?'c:':'t:',floor=7;
  const mon=s.mons[0];s.road=[mon.uid];mon.hp=20;
  const last=h.native.PCG_TRADE_NATIVE.readOnlyLast;
  assert.equal(last(s),mon.uid);
  s[kind]={run:{floor,mons:[{uid:prefix+mon.uid,src:mon.uid,id:mon.id,hp:20}]}};
  Object.assign(s.adv,{tower:{kind},node:0,nodes:[{type:'trainer',tower:floor,candy:kind==='candy'}],battle:{kind:'trainer',tower:floor,enemies:[{id:16}]}});
  assert.equal(last(s),null);assert.deepEqual(Array.from(s.road),[mon.uid]);
  s.adv.battle.tower++;assert.equal(last(s),mon.uid);
 }
});
