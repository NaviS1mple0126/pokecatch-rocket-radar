// 通过真实 MAIN/隔离世界桥调用合成的官方方块入口，无账户、网络或存档写入。
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const P=require('../nature-planner.js');
const {nurseryHarness}=require('./native-navigation-harness.cjs');
function fixture(taste=null,td=0,build='c66a5bfb29'){
  const h=nurseryHarness({build}),g=h.namespace.Game;
  for(const name of ['nature-planner.js','nature-forecast.js','native-execution-compat.js','nature-native.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+name),'utf8'),h.native);
  const s=h.get();s.mons.find(m=>m.uid==='y').taste=taste;s.mons.find(m=>m.uid==='y').td=td;
  s.items=Object.fromEntries(P.ITEMS.map(k=>[k,30]));
  // 模拟独立持久化副本，不直接把当前内存当作保存；失败/持有可独立注入。
  let disk=JSON.stringify(s),saveMode='ok';const persist=()=>{g.saveFailed=saveMode==='denied';if(saveMode==='ok')disk=JSON.stringify(h.get());};
  h.native.localStorage.getItem=k=>k==='synthetic-save'?disk:null;
  h.namespace.FORMS.baseOf=id=>id===67601?676:id;
  g.DEX={4:{},676:{},67601:{}};g.tastesOpen=()=>true;g.bagOk=()=>null;g.itemCount=item=>h.get().items[item]??0;
  g.fixedRoll=(kind,key,sub)=>{assert.equal(kind,'taste');assert.match(key,/^y:\d+$/);return sub===0?.1:.8;};
  h.namespace.CONFIG.TASTES={MAX:25,CAP:.2,LIN:.4,LIKE0:.1,DIS0:.2,RAISED:2};
  h.namespace.TASTES={ORDER:P.ORDER,ITEM:P.ITEM,draw:(before,roll)=>P.forecast({uid:'y',td:0,taste:before},()=>roll(),1)[0].taste,feed:(before,stat)=>({t:P.feed(before,stat)})};
  g.useMystery=target=>{h.calls.push(['rainbow',target]);const m=g.getMon(target),before=m.taste,old=m.td;let sub=0;
    m.taste=h.namespace.TASTES.draw(before,()=>g.fixedRoll('taste',`${m.uid}:${old}`,sub++));m.td++;h.get().items[P.RAINBOW]--;persist();return {taste:m.taste,before,trim:null};};
  g.feedTaste=(target,stat)=>{h.calls.push(['flavor',target,stat]);const m=g.getMon(target);m.taste=P.feed(m.taste,stat);h.get().items[P.ITEM[stat]]--;persist();return {t:m.taste,trim:null};};
  const snapshot=(horizon=15)=>h.bridge.natureStatus({uid:'y',horizon}),initial=snapshot();
  const targetNature=initial.forecast[0]?P.natureOf(initial.forecast[0].taste):{up:'atk',dn:'def'};
  const cfg={enabled:true,scope:initial.scope,uid:'y',target:{up:targetNature.up,dn:targetNature.dn,td:initial.mon.td+1,boost:null},
    allowRainbow:true,allowFlavor:true,maxRainbow:1,maxFlavor:128,reserveRainbow:1,reserveFlavor:1,spentRainbow:0,spentFlavor:0};
  return {...h,g,snapshot,cfg,persist,saveMode:v=>saveMode=v,disk:()=>JSON.parse(disk),plan:(c=cfg)=>P.plan(c,snapshot(),{now:h.native.Date.now()})};
}

test('真实桥按明确UID/预算只执行一颗原生彩虹，准确校验td、全部库存、味道及重放',()=>{
  const h=fixture(),p=h.plan(),grant=h.bridge.natureArm(h.cfg);assert.equal(p.kind,'rainbow');assert.equal(grant.ok,true);
  const r=h.bridge.natureAct(p.intent,grant.grant);assert.equal(r.ok,true);assert.deepEqual(h.calls,[['rainbow','y']]);
  assert.equal(r.spentRainbow,1);assert.equal(r.spentFlavor,0);assert.equal(r.after.mon.td,1);assert.equal(r.after.stock[P.RAINBOW],29);
  assert.equal(h.bridge.natureAct(p.intent,grant.grant).called,false);assert.equal(h.calls.length,1);
  assert.equal(h.bridge.natureStatus({uid:'y',horizon:65}),null);assert.equal(h.bridge.natureStatus({uid:'other'}).mon,null);
});
test('口味只调用指定目标上升项一次，td未变化，库存保底和其它颜色库存不被消耗',()=>{
  const start={h:'def',up:{atk:24},sw:{},n:0},h=fixture(start,7);
  const cfg={...h.cfg,target:{up:'atk',dn:'def',td:7,boost:.2},allowRainbow:false,maxRainbow:0,maxFlavor:1};
  const p=h.plan(cfg),grant=h.bridge.natureArm(cfg);assert.equal(p.kind,'flavor');assert.equal(grant.ok,true);
  const r=h.bridge.natureAct(p.intent,grant.grant);assert.equal(r.ok,true);assert.deepEqual(h.calls,[['flavor','y','atk']]);
  assert.equal(r.after.mon.td,7);assert.equal(r.after.stock[P.ITEM.atk],29);assert.equal(r.after.stock[P.RAINBOW],30);
  const c=fixture(start,7),cfg2={...cfg,scope:c.cfg.scope,reserveFlavor:30};assert.equal(c.plan(cfg2).kind,'wait');
});
test('亲代、外出、交易、联动钱包、不明或花饰形态一律不授予也不执行',()=>{
  for(const mutate of [
    h=>{h.get().link={from:'kanto',to:'johto',side:'from',stash:{team:['y']}};h.g.bagOk=()=> '错误背包';},
    h=>{h.get().under={slots:[{mons:[{uid:'y'}]}]};},h=>{h.get().pension.mons.push({mon:{uid:'y'}});},h=>{h.get().worldOuts=[{mon:{uid:'y'}}];},
    h=>{h.g.getMon('y').lent=true;},h=>{h.g.getMon('y').id=67601;},h=>{h.g.bagOk=()=> '错误背包';},h=>{h.g.tastesOpen=()=>false;},
    h=>{h.get().mons.push({...h.g.getMon('y')});}
  ]){
    const h=fixture(),old=h.plan();mutate(h);const next=h.snapshot();assert.equal(next.mon,null);const a=h.bridge.natureArm(h.cfg);assert.equal(a.ok,false);assert.deepEqual(h.calls,[]);
    assert.equal(h.bridge.natureAct(old.intent,a.grant).called,false);
  }
});
test('授权同账号原生弹窗短暂阻塞可重新规划；跨账号、预测和预算变化均拒绝',()=>{
  const h=fixture(),p=h.plan(),grant=h.bridge.natureArm(h.cfg);h.setModal(true);
  let r=h.bridge.natureAct(p.intent,grant.grant);assert.equal(r.called,false);assert.equal(r.retryable,true);assert.deepEqual(h.calls,[]);
  h.setModal(false);assert.equal(h.bridge.natureAct(p.intent,grant.grant).ok,true);
  for(const mutate of [
    h=>{h.get().trainer.id=99;},h=>{h.get().items[P.RAINBOW]--;},h=>{h.g.fixedRoll=()=>.99;},h=>{h.g.getMon('y').td++;}
  ]){
    const h=fixture(),p=h.plan(),grant=h.bridge.natureArm(h.cfg);mutate(h);r=h.bridge.natureAct(p.intent,grant.grant);assert.equal(r.called,false);assert.deepEqual(h.calls,[]);
  }
  const b=fixture();assert.equal(b.bridge.natureArm({...b.cfg,spentRainbow:1}).ok,false);
});
test('原生调用后库存或结果不一致撤销授权、一律不重试；主动结束亦不再执行',()=>{
  const h=fixture(),p=h.plan(),grant=h.bridge.natureArm(h.cfg),native=h.g.useMystery;
  h.g.useMystery=target=>{const r=native(target);h.get().items[P.ITEM.atk]--;return r;};
  const out=h.bridge.natureAct(p.intent,grant.grant);assert.equal(out.called,true);assert.equal(out.ok,false);assert.equal(h.calls.length,1);
  assert.equal(h.bridge.natureAct(p.intent,grant.grant).called,false);assert.equal(h.calls.length,1);
  const b=fixture(),q=b.plan(),a=b.bridge.natureArm(b.cfg);assert.equal(b.bridge.natureDisarm(a.grant).ok,true);
  assert.equal(b.bridge.natureAct(q.intent,a.grant).called,false);assert.deepEqual(b.calls,[]);
});


test('补全可由用户选择另一正向颜色，负向与td不变，需要明确降旧正向同意且不使用彩虹',()=>{
  const h=fixture({h:'def',up:{spd:15},sw:{},n:5},7);
  const cfg={...h.cfg,target:{up:'spa',dn:'def',topUpStat:'spa',totalBoost:.2,allowTradeoff:false,td:7},allowRainbow:false,maxRainbow:0,maxFlavor:128};
  const unconfirmed=h.plan(cfg);assert.equal(unconfirmed.kind,'wait');assert.equal(unconfirmed.needsConfirmation,true);assert.deepEqual(h.calls,[]);
  const confirmed={...cfg,target:{...cfg.target,allowTradeoff:true}},p=h.plan(confirmed),a=h.bridge.natureArm(confirmed);
  assert.equal(p.kind,'flavor');assert.equal(p.intent.stat,'spa');assert.equal(a.ok,true);
  const r=h.bridge.natureAct(p.intent,a.grant);assert.equal(r.ok,true);assert.equal(r.after.mon.td,7);assert.equal(r.after.mon.taste.h,'def');
  assert.equal(r.after.stock[P.RAINBOW],30);assert.deepEqual(h.calls,[['flavor','y','spa']]);
  const b=fixture({h:'def',up:{spd:15},sw:{},n:5},7);assert.equal(b.bridge.natureArm({...confirmed,scope:b.cfg.scope,allowRainbow:true,maxRainbow:2}).ok,false);assert.deepEqual(b.calls,[]);
});

test('端到端授权会话先按确定减项重抽，再仅喂所选颜色至20%，持久操作记录逐颗清理',async()=>{
 const S=require('../nature-session.js'),h=fixture(),snap=h.snapshot(),dn=snap.forecast[0].taste.h;
 const up=dn==='spa'?'atk':'spa',cfg={...h.cfg,target:{up,dn,td:1,boost:.2,allowTradeoff:true},maxRainbow:1,maxFlavor:25};
 const memory=new Map(),storage={async get(k){return {[k]:memory.get(k)};},async set(v){for(const [k,x] of Object.entries(v))memory.set(k,JSON.parse(JSON.stringify(x)));}};
 for(const method of ['useMystery','feedTaste']){const native=h.g[method];h.g[method]=(...args)=>{const r=native(...args);h.advance(1);return r;};}
 let held=false;
 const ctl=S.create({read:(uid,horizon)=>h.bridge.natureStatus({uid,scope:snap.scope,horizon}),arm:c=>h.bridge.natureArm(c),act:(i,g)=>h.bridge.natureAct(i,g),disarm:g=>h.bridge.natureDisarm(g),planner:P,storage,now:()=>h.native.Date.now(),guard:own=>!held||own,lock:()=>{if(held)return false;held=true;return true;},unlock:()=>{held=false;}});
 assert.equal(await ctl.start(cfg,snap),true);
 for(let i=0;i<30&&ctl.state().phase==='running';i++){h.advance(600);await ctl.pulse();}
 assert.equal(ctl.state().phase,'done');assert.equal(h.calls[0][0],'rainbow');assert.equal(h.calls.filter(c=>c[0]==='rainbow').length,1);
 assert.ok(h.calls.slice(1).every(c=>c[0]==='flavor'&&c[2]===up));assert.equal(h.snapshot().mon.taste.h,dn);assert.equal(h.snapshot().mon.taste.up[up],25);assert.equal(h.snapshot().mon.td,1);
 assert.ok([...memory].filter(([k])=>k.startsWith('pcg.nature.pending.')).every(([,v])=>v===null));
});

test('普通非闪战斗和后台PC方块有精确原生路线证明，异色/特殊战斗及操作后路线变化仍拒绝',()=>{
 function ordinary(){
  const h=fixture(),s=h.get();h.g.DEX[25]={legendary:false,mythical:false};
  s.adv={chapter:1,node:0,nodes:[{type:'wild'}],battle:{kind:'wild',wk:s.wildN-1,enemies:[{id:25,shiny:false}]}};
  h.native.document.hidden=true;h.native.document.hasFocus=()=>false;return h;
 }
 const good=ordinary(),route=JSON.stringify([good.get().adv,good.get().team,good.get().wildN]),p=good.plan(),a=good.bridge.natureArm(good.cfg);
 assert.equal(p.kind,'rainbow');assert.equal(good.bridge.natureAct(p.intent,a.grant).ok,true);
 assert.equal(JSON.stringify([good.get().adv,good.get().team,good.get().wildN]),route);
 for(const mut of [h=>{h.get().adv.battle.enemies[0].shiny=true;},h=>{h.get().adv.pending={};},h=>{h.get().adv.battle.kind='boss';}]){
  const h=ordinary(),p=h.plan(),a=h.bridge.natureArm(h.cfg);mut(h);const result=h.bridge.natureAct(p.intent,a.grant);
  assert.equal(result.called,false);assert.equal(result.retryable,true);assert.deepEqual(h.calls,[]);
 }
 const changed=ordinary(),p2=changed.plan(),a2=changed.bridge.natureArm(changed.cfg),native=changed.g.useMystery;
 changed.g.useMystery=target=>{const v=native(target);changed.get().adv.node++;return v;};
 assert.equal(changed.bridge.natureAct(p2.intent,a2.grant).ok,false);
 assert.equal(changed.bridge.natureAct(p2.intent,a2.grant).called,false);assert.equal(changed.calls.length,1);
});

test('历史活动/联动预设不占用当前电脑个体，原生实时资格允许正常喂食',()=>{
  const h=fixture(),s=h.get();s.eventTeams={raid:['y'],card:['y'],'zone:123':['y']};
  s.link={from:'kanto',to:'johto',side:'from',stash:{team:['y']}};
  const snap=h.snapshot(),cfg={...h.cfg,scope:snap.scope},p=h.plan(cfg),a=h.bridge.natureArm(cfg);
  assert.equal(snap.mon.eligible,true);assert.equal(a.ok,true);assert.equal(p.kind,'rainbow');
  assert.equal(h.bridge.natureAct(p.intent,a.grant).ok,true);assert.deepEqual(h.calls,[['rainbow','y']]);
  assert.deepEqual(s.eventTeams,{raid:['y'],card:['y'],'zone:123':['y']});
  for(const mutate of [
    x=>{x.get().adv.event={id:'raid'};x.get().eventTeams={raid:['y']};},
    x=>{x.get().adv.zone={id:123};x.get().eventTeams={'zone:123':['y']};},
    x=>{x.get().adv.league={reg:'kanto',team:['y']};}
  ]){const a=fixture();mutate(a);assert.equal(a.snapshot().mon.location,'reserved');const p=a.plan(),grant=a.bridge.natureArm(a.cfg);assert.equal(grant.ok,true);assert.equal(a.bridge.natureAct(p.intent,grant.grant).ok,true);}
  const active=fixture();const activePlan=active.plan(),activeGrant=active.bridge.natureArm(active.cfg);active.get().adv.battle={allies:['y']};
  assert.equal(active.snapshot().mon.location,'reserved');assert.equal(active.snapshot().safe,false);assert.equal(active.bridge.natureAct(activePlan.intent,activeGrant.grant).retryable,true);assert.deepEqual(active.calls,[]);
});


test('自有队伍和活动队伍可喂食；普通训练家/馆主战斗不阻塞，闪光捕获仍优先',()=>{
 for(const [loc,setup] of [
   ['team',h=>h.get().team.push('y')],
   ['reserved',h=>{h.get().road=['y'];h.namespace.App.current='underground';}],
   ['pc',h=>{h.namespace.App.current='friends';}]
 ]){
   const h=fixture();setup(h);const s=h.get();h.g.DEX[25]={legendary:false,mythical:false};
   s.adv={chapter:1,node:0,nodes:[{type:'trainer'}],battle:{kind:'trainer',enemies:[{id:25,shiny:false}],allies:loc==='team'?['y']:['t']}};
   const before=JSON.stringify([s.adv,s.road,s.team,s.wildN]);
   const snap=h.snapshot();assert.equal(snap.mon.location,loc);assert.equal(snap.safe,true);
   const p=h.plan(),grant=h.bridge.natureArm(h.cfg);assert.equal(p.kind,'rainbow');assert.equal(grant.ok,true);
   s.adv.battle.enemies[0].shiny=true;const blocked=h.bridge.natureAct(p.intent,grant.grant);assert.equal(blocked.called,false);assert.equal(blocked.retryable,true);assert.match(blocked.reason,/异色/);
   assert.deepEqual(h.calls,[]);s.adv.battle.enemies[0].shiny=false;
   assert.equal(h.bridge.natureAct(p.intent,grant.grant).ok,true);assert.equal(JSON.stringify([s.adv,s.road,s.team,s.wildN]),before);assert.deepEqual(h.calls,[['rainbow','y']]);
 }
});


test('原生普通精灵详情打开时可喂食；真实方块确认弹窗仍等待',()=>{
 const h=fixture(),d=h.native.document,oldQuery=d.querySelector,oldAll=d.querySelectorAll;
 const container={id:'modal-root',isConnected:true,children:[]},card={parentElement:container,isConnected:true,classList:{contains:k=>k==='modal'},contains:()=>false};
 container.children=[card];let manual=false;
 d.querySelector=sel=>sel==='#modal-root.open > .modal.dexcard-modal.mon-modal'?(manual?null:card):oldQuery(sel);
 d.querySelectorAll=sel=>sel.includes('#modal-root.open')?[container,card]:[];
 let p=h.plan(),grant=h.bridge.natureArm(h.cfg);assert.equal(h.snapshot().safe,true);assert.equal(grant.ok,true);
 manual=true;let r=h.bridge.natureAct(p.intent,grant.grant);assert.equal(r.called,false);assert.equal(r.retryable,true);assert.match(r.reason,/弹窗/);
 manual=false;r=h.bridge.natureAct(p.intent,grant.grant);assert.equal(r.ok,true);assert.equal(h.calls.length,1);
 d.querySelector=oldQuery;d.querySelectorAll=oldAll;
});

// Native tower purchase UI contract, drawn from app.84d26a2ecc.js:
// Shop tab, quantities 1/10 and native transaction button. No synthetic Game.save,
// no direct BP or addItem API exposed to the extension in this harness.
function towerFixture({badPrice=false,unknown=false}={}){
 const h=fixture({h:'def',up:{atk:24},sw:{},n:3},7),ns=h.namespace,s=h.get();
 s.tower={bp:100};s.items[P.ITEM.atk]=0;
 ns.CONFIG.TOWER={SHOP:Object.entries(P.prices).map(([id,price])=>({id,price,region:'unova',...(id===P.RAINBOW?{league:'unova'}:{})}))};
 ns.Tower={unlocked:()=>true};ns.STORY.regionUnlocked=()=>true;h.g.regionDone=()=>true;ns.UI={fmt:String};ns.App.show=page=>{ns.App.current=page;};
 let tab=false;const oldAll=h.document.querySelectorAll;
 const el=(data,selected,action,text='')=>({dataset:data,isConnected:true,disabled:false,hidden:false,classList:{contains:k=>k==='on'&&selected},textContent:text,onclick:action,click:action});
 h.document.querySelectorAll=sel=>{if(!sel.startsWith('#screen-tower.active'))return oldAll(sel);
  if(ns.App.current!=='tower')return [];
  if(sel.includes('data-tw-tab'))return [el({twTab:'shop'},tab,()=>{tab=true;})];
  if(!tab)return [];
  if(sel.includes('data-tw-q'))return [el({twQ:P.ITEM.atk,n:'1'},true,()=>{})];
  return [el({twBuy:P.ITEM.atk},false,()=>{h.calls.push(['purchase']);s.tower.bp-=20;if(!unknown)s.items[P.ITEM.atk]++;h.persist();h.advance(1);},badPrice?'21':'20')];
 };
 const c={...h.cfg,target:{up:'atk',dn:'def',td:7},allowRainbow:false,maxRainbow:0,maxFlavor:1,reserveFlavor:0,purchaseCaps:{[P.ITEM.atk]:1}};
 return {...h,c,proposal:()=>P.plan(c,h.snapshot(),{now:h.native.Date.now()})};
}
test('性格补买按对战塔实际状态提示，领蛋后只恢复报价，不自动购买',()=>{
 const h=towerFixture(),t=h.get().tower;
 h.namespace.Tower.weekKey=()=>'week';
 t.eggs=[{},{}];
 assert.match(h.proposal().reason,/对战塔有 2 颗蛋待领取/);
 t.eggs.pop();
 assert.match(h.proposal().reason,/1 颗蛋待领取/);
 t.eggs=[];
 assert.equal(h.proposal().kind,'purchase');
 t.gift={};
 assert.match(h.proposal().reason,/未确认的奖励/);
 delete t.gift;
 t.best={week:'week',floor:82};
 assert.match(h.proposal().reason,/楼层进度待结算/);
 t.paid={week:82};
 h.namespace.CONFIG.TOWER.STEPS={TOP:{catchup:'week'}};
 assert.match(h.proposal().reason,/补发奖励待核实/);
 h.namespace.Tower.weekKey=()=>null;
 assert.match(h.proposal().reason,/无法核实对战塔周次/);
 assert.deepEqual(h.calls,[]);
});

test('原生价格/购买额度、联动背包、缺BP和待收塔奖励：不可确认时不点击兑换；未知消费停止不重复',()=>{
 for(const modify of [h=>{h.get().tower.bp=19;},h=>{h.get().tower.gift={};},h=>{h.get().link={side:'to'};},h=>{h.namespace.CONFIG.TOWER.SHOP.find(x=>x.id===P.ITEM.atk).price=21;}]) {
  const h=towerFixture();modify(h);assert.notEqual(h.proposal().kind,'purchase');assert.deepEqual(h.calls,[]);
 }
 const bad=towerFixture({badPrice:true}),p=bad.proposal(),a=bad.bridge.natureArm(bad.c);assert.equal(p.kind,'purchase');assert.equal(a.ok,true);
 assert.equal(bad.bridge.natureAct(p.intent,a.grant).called,false);assert.equal(bad.get().tower.bp,100);assert.deepEqual(bad.calls,[]);
 const u=towerFixture({unknown:true}),q=u.proposal(),g=u.bridge.natureArm(u.c);
 assert.equal(u.bridge.natureAct(q.intent,g.grant).called,true);assert.equal(u.get().tower.bp,80);
 assert.equal(u.bridge.natureAct(q.intent,g.grant).called,false);assert.deepEqual(u.calls,[['purchase']]);
});

test('购买方块忽略已隐藏、无布局、退场透明、屏幕外的弹窗；只对真正可见弹窗等待',()=>{
 for(const [variant,patch,style] of [
  ['hidden',{hidden:true}],['display-none',{}, {display:'none'}],['visibility-hidden',{}, {visibility:'hidden'}],
  ['no-layout',{getClientRects:()=>[]}],['offscreen',{getBoundingClientRect:()=>({left:-500,right:-10,top:10,bottom:30,width:490,height:20})}],
  ['dismissed',{}, {opacity:'0',pointerEvents:'none'}]
 ]){
  const h=towerFixture(),d=h.document,oldOne=d.querySelector,oldAll=d.querySelectorAll;
  const stale={isConnected:true,hidden:false,getClientRects:()=>[{}],getBoundingClientRect:()=>({left:5,right:35,top:5,bottom:35,width:30,height:30}),...patch};
  d.querySelector=sel=>sel.includes('[aria-modal="true"]')?stale:oldOne(sel);
  d.querySelectorAll=sel=>sel.includes('[aria-modal="true"]')?[stale]:oldAll(sel);
  h.native.getComputedStyle=el=>el===stale?style||{}:{};
  const route=JSON.stringify([h.get().adv,h.get().team,h.get().wildN]),p=h.proposal(),a=h.bridge.natureArm(h.c);
  assert.equal(h.snapshot().safe,true,variant);assert.equal(p.kind,'purchase',variant);assert.equal(a.ok,true,variant);
  const r=h.bridge.natureAct(p.intent,a.grant);assert.equal(r.ok,true,variant+': '+r.reason);assert.equal(h.get().tower.bp,80);
  assert.equal(h.get().items[P.ITEM.atk],1);assert.equal(h.namespace.App.current,'pension');assert.equal(JSON.stringify([h.get().adv,h.get().team,h.get().wildN]),route);
  assert.deepEqual(h.calls,[['purchase']]);
 }
 const h=towerFixture(),p=h.proposal(),a=h.bridge.natureArm(h.c);h.setModal(true);
 const r=h.bridge.natureAct(p.intent,a.grant);
 assert.equal(r.called,false);assert.equal(r.retryable,true);assert.match(r.reason,/弹窗/);assert.equal(h.get().tower.bp,100);assert.deepEqual(h.calls,[]);
 h.setModal(false);assert.equal(h.bridge.natureAct(p.intent,a.grant).ok,true);
});

test('唯一真实精灵详情仍可喂食，隐藏的 aria-modal 不干扰；购买才提示关闭详情',()=>{
 const h=towerFixture(),d=h.document,oldOne=d.querySelector,oldAll=d.querySelectorAll;
 const parent={id:'modal-root',isConnected:true,children:[]},card={parentElement:parent,isConnected:true,classList:{contains:k=>k==='modal'},contains:()=>false};
 parent.children=[card];const stale={isConnected:true,hidden:true};let opened=true;
 d.querySelector=sel=>sel==='#modal-root.open > .modal.dexcard-modal.mon-modal'?(opened?card:null):sel.includes('[aria-modal="true"]')?(opened?parent:stale):oldOne(sel);
 d.querySelectorAll=sel=>sel.includes('[aria-modal="true"]')?(opened?[parent,card,stale]:[stale]):oldAll(sel);
 const p=h.proposal(),a=h.bridge.natureArm(h.c);assert.equal(h.snapshot().safe,true);assert.equal(p.kind,'purchase');assert.equal(a.ok,true);
 const r=h.bridge.natureAct(p.intent,a.grant);assert.equal(r.called,false);assert.equal(r.retryable,true);assert.match(r.reason,/精灵详情/);assert.equal(h.get().tower.bp,100);
 opened=false;assert.equal(h.bridge.natureAct(p.intent,a.grant).ok,true);assert.deepEqual(h.calls,[['purchase']]);
});

function nativeSession(h,memory=new Map(),hooks={}){
 const S=require('../nature-session.js');let held=false;
 const storage={async get(key){await hooks.get?.(key);return {[key]:memory.get(key)};},async set(values){for(const [k,v] of Object.entries(values)){memory.set(k,JSON.parse(JSON.stringify(v)));await hooks.set?.(v);}}};
 return S.create({read:(uid,horizon)=>h.bridge.natureStatus({uid,horizon}),arm:c=>h.bridge.natureArm(c),act:(i,g)=>h.bridge.natureAct(i,g),
  disarm:g=>h.bridge.natureDisarm(g),planner:P,storage,guard:own=>!held||own,lock:()=>{if(held)return false;held=true;return true;},unlock:()=>{held=false;},now:()=>h.native.Date.now()});
}
test('购买后暂停与刷新不会再购买；重新确认当前缺口后只做剩余一颗，历史只记录本次已核实用量',async()=>{
 const h=towerFixture(),memory=new Map(),a=nativeSession(h,memory),scope=h.c.scope;
 assert.equal(await a.start(h.c,h.snapshot()),true);await a.pulse();assert.deepEqual(h.calls,[['purchase']]);assert.equal(a.state().spentBP,20);a.stop();
 assert.deepEqual(await a.history(scope),[]);await a.pulse();assert.equal(a.state().phase,'off');
 const b=nativeSession(h,memory);await b.review(scope);await b.pulse();assert.deepEqual(h.calls,[['purchase']]);
 const native=h.g.feedTaste;h.g.feedTaste=(...args)=>{const r=native(...args);h.advance(1);return r;};
 const fresh={...h.c,purchaseCaps:{}};assert.equal(await b.start(fresh,h.snapshot()),true);await b.pulse();
 assert.deepEqual(h.calls,[['purchase'],['flavor','y','atk']]);assert.equal(b.state().phase,'done');const [row]=await b.history(scope);
 assert.equal(row.uid,'y');assert.equal(row.spentBP,0);assert.deepEqual(row.quantity,{rainbow:0,flavor:1});assert.deepEqual(row.nature,{up:'atk',dn:'def'});
 assert.ok(row.beforeMultipliers.atk<row.afterMultipliers.atk);assert.equal(row.afterMultipliers.atk,1.2);assert.deepEqual(b.state().result,row);
 assert.deepEqual(await b.history(scope+'-other'),[]);assert.equal((await nativeSession(h,memory).history(scope)).length,1);
});
test('买完但返回未知：刷新与读取历史零调用；手动核对后保持暂停，不补记为成功',async()=>{
 const h=towerFixture({unknown:true}),memory=new Map(),a=nativeSession(h,memory);await a.start(h.c,h.snapshot());await a.pulse();
 assert.equal(a.state().blocked.kind,'pending');const b=nativeSession(h,memory);await b.review(h.c.scope);
 assert.equal(b.state().blocked.record.intent.kind,'purchase');assert.deepEqual(await b.history(h.c.scope),[]);
 await b.pulse();assert.equal(await b.start(h.c,h.snapshot()),false);
 assert.equal(await b.acknowledge(h.c.scope,true),true);await b.pulse();assert.equal(b.state().phase,'off');assert.deepEqual(h.calls,[['purchase']]);assert.equal(h.get().tower.bp,80);
});
test('已报价后价格、BP、背包、形态变化均不能沿用旧确认',async()=>{
 for(const change of [h=>{h.get().tower.bp-=1;},h=>{h.namespace.CONFIG.TOWER.SHOP.find(x=>x.id===P.ITEM.atk).price+=1;},
  h=>{h.get().link={from:'kanto',to:'johto',side:'to'};},h=>{h.get().trainer.id+=1;},h=>{h.g.DEX[5]={};h.g.getMon('y').id=5;},h=>{h.get().team.push('y');},h=>{h.get().pension.mons.push({mon:{uid:'y'}});}]){
  const h=towerFixture(),a=nativeSession(h),before=h.snapshot();assert.equal(await a.start(h.c,before),true);change(h);await a.pulse();assert.equal(a.state().phase,'stopped');assert.deepEqual(h.calls,[]);assert.deepEqual(await a.history(h.c.scope),[]);
 }
});

test('授权精确预测序列：异步记录检查、持久化 prepared/sent 等待时后续重抽结果改变，不消费',async()=>{
 for(const stage of ['journal-read','prepared','sent']){
   const h=fixture(),memory=new Map(),preview=h.snapshot(),target=P.natureOf(preview.forecast[1].taste);
   // Second step's positive flavor changes, but its td and disliked stat remain identical.
   // Old planning still picks the same first native action and can reach the same named nature.
   const cfg={...h.cfg,target:{up:target.up,dn:target.dn,td:2},maxRainbow:2,maxFlavor:128};
   const original=h.g.fixedRoll,change=()=>{h.g.fixedRoll=(kind,key,sub)=>key==='y:1'&&sub===1?.2:original(kind,key,sub);};
   let once=false;
   const onStage=async(name)=>{if(stage!==name||once)return;once=true;await Promise.resolve();change();};
   const a=nativeSession(h,memory,{get:()=>onStage('journal-read'),set:r=>onStage(r?.stage)});
   const ok=await a.start(cfg,preview);if(ok)await a.pulse();
   assert.equal(ok,stage!=='journal-read',stage);assert.equal(a.state().phase,'stopped',stage);
   assert.equal(h.calls.length,0,stage);assert.equal(h.snapshot().mon.td,preview.mon.td,stage);
   assert.ok([...memory].filter(([k])=>k.startsWith('pcg.nature.pending.')).every(([,v])=>v===null),stage);assert.equal(a.state().blocked,null);
   const updated=h.snapshot();assert.deepEqual(updated.forecast[0],preview.forecast[0]);assert.notDeepEqual(updated.forecast[1],preview.forecast[1]);assert.equal(updated.forecast[1].taste.h,preview.forecast[1].taste.h);
 }
});
test('已验证第一颗后保留授权序列剩余后缀；原生后续结果变化时停止，不撤销已核实的一颗',async()=>{
 const h=fixture(),preview=h.snapshot(),target=P.natureOf(preview.forecast[1].taste);
 const cfg={...h.cfg,target:{up:target.up,dn:target.dn,td:2},maxRainbow:2,maxFlavor:128};
 const a=nativeSession(h),native=h.g.useMystery;h.g.useMystery=(...args)=>{const r=native(...args);h.advance(1);return r;};
 assert.equal(await a.start(cfg,preview),true);await a.pulse();assert.equal(a.state().spentRainbow,1);
 const original=h.g.fixedRoll;h.g.fixedRoll=(kind,key,sub)=>key==='y:1'&&sub===1?.2:original(kind,key,sub);h.advance(200);
 await a.pulse();assert.equal(a.state().phase,'stopped');assert.equal(a.state().spentRainbow,1);assert.deepEqual(h.calls,[['rainbow','y']]);assert.deepEqual(await a.history(cfg.scope),[]);
});

test('无需购买的旧确认也绑定剩余彩虹和目标口味库存；无关颜色变化允许逐颗核实',async()=>{
 for(const kind of ['rainbow','flavor','unrelated']){
  const h=fixture(),preview=h.snapshot(),native=h.g.useMystery;
  const a=nativeSession(h);h.g.useMystery=(...args)=>{const r=native(...args);h.advance(1);return r;};
  assert.equal(await a.start(h.cfg,preview),true);
  const relevant=h.cfg.target.up;
  const item=kind==='rainbow'?P.RAINBOW:kind==='flavor'?P.ITEM[relevant]:P.ITEM[P.ORDER.find(k=>k!==relevant)];
  h.get().items[item]++;
  await a.pulse();
  assert.equal(a.state().phase,kind==='unrelated'?'running':'stopped',kind);
  assert.equal(h.calls.length,kind==='unrelated'?1:0,kind);
 }
});
test('授权两颗且预测完全一致时依次执行，第二颗照常核实，历史保持实际数量',async()=>{
 const h=fixture(),preview=h.snapshot(),target=P.natureOf(preview.forecast[1].taste),cfg={...h.cfg,target:{up:target.up,dn:target.dn,td:2},maxRainbow:2,maxFlavor:128};
 for(const method of ['useMystery','feedTaste']){const native=h.g[method];h.g[method]=(...args)=>{const r=native(...args);h.advance(1);return r;};}
 const a=nativeSession(h);assert.equal(await a.start(cfg,preview),true);
 for(let i=0;i<40&&a.state().phase==='running';i++){await a.pulse();h.advance(200);}
 assert.equal(a.state().phase,'done');assert.equal(h.snapshot().mon.td,2);assert.equal(a.state().spentRainbow,2);
 assert.equal((await a.history(cfg.scope))[0].quantity.rainbow,2);
});

test('原生独立塔战可给自有 PC 原个体喂方块，不能喂塔内副本且楼层变化阻止消耗',()=>{
 for(const kind of ['candy','tower']){
  const h=fixture(),s=h.get(),floor=7,candy=kind==='candy',copy=(candy?'c:':'t:')+'y';
  h.namespace.App.current='tower';
  s[kind]={run:{floor,mons:[{uid:copy,src:'y',id:4}]}};
  s.adv={chapter:1,node:0,nodes:[{type:'trainer',tower:floor,candy}],tower:candy?{kind}:{},battle:{kind:'trainer',tower:floor,enemies:[{id:25,shiny:false}]}};
  const p=h.plan(),a=h.bridge.natureArm(h.cfg),route=JSON.stringify([s.adv,s[kind],s.team,s.road]);
  assert.equal(p.kind,'rainbow');assert.equal(a.ok,true);assert.equal(h.bridge.natureStatus({uid:copy}).mon,null);
  s.adv.battle.tower++;assert.equal(h.bridge.natureAct(p.intent,a.grant).called,false);assert.deepEqual(h.calls,[]);
  s.adv.battle.tower=floor;assert.equal(h.bridge.natureAct(p.intent,a.grant).ok,true);
  assert.equal(JSON.stringify([s.adv,s[kind],s.team,s.road]),route);
 }
});

test('当前原生糖果工厂与对战塔：队伍原体、复制源、电脑均可喂方块，副本和战斗不变',()=>{
 for(const build of ['9cd34683c1','cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417'])for(const kind of ['candy','tower'])for(const team of [false,true]){
  const h=fixture(null,0,build),s=h.get(),floor=7,source=team?'y':'t',prefix=kind==='candy'?'c:':'t:',copy=prefix+source;h.namespace.App.current=kind;
  if(team){s.team=['y'];s.road=['y'];}h.g.DEX[25]={};s[kind]={run:{floor,mons:[{uid:copy,src:source,id:4,taste:null}]}};
  const get=h.g.getMon;h.g.getMon=u=>u===copy?s[kind].run.mons[0]:get(u);
  s.adv={chapter:1,node:0,nodes:[{type:'trainer',tower:floor,candy:kind==='candy'}],tower:{kind},battle:{kind:'trainer',tower:floor,allies:[null,copy],enemies:[{id:25,shiny:false}]}};
  const proof=JSON.stringify([s.adv,s[kind],s.team,s.road]),p=h.plan(),a=h.bridge.natureArm(h.cfg);assert.equal(p.kind,'rainbow');assert.equal(a.ok,true,a.reason);assert.equal(h.bridge.natureStatus({uid:copy}).mon,null);assert.equal(h.bridge.natureAct(p.intent,a.grant).ok,true);
  assert.deepEqual(h.calls,[['rainbow','y']]);assert.equal(JSON.stringify([s.adv,s[kind],s.team,s.road]),proof);
 }
});

test('已核实交易市场赌场浏览允许方块，真实模态仍暂停',()=>{
 for(const screen of ['trade','market','casino']){
  const h=fixture(null,0,'9cd34683c1');h.namespace.App.current=screen;const p=h.plan(),a=h.bridge.natureArm(h.cfg);assert.equal(p.kind,'rainbow');assert.equal(a.ok,true);
  h.setModal(true);assert.equal(h.bridge.natureAct(p.intent,a.grant).called,false);assert.deepEqual(h.calls,[]);h.setModal(false);assert.equal(h.bridge.natureAct(p.intent,a.grant).ok,true);
 }
});

test('已确定原生礼物选择仍可直接喂食，不跳过礼物；未知状态不执行',()=>{
 const h=fixture(null,0,'9cd34683c1'),s=h.get(),gift={key:'gift1',items:['poke-ball']};s.adv={chapter:1,node:0,nodes:[{type:'gift',gift}],pending:{type:'gift',node:0,gift}};
 const p=h.plan(),a=h.bridge.natureArm(h.cfg),before=JSON.stringify(s.adv);assert.equal(p.kind,'rainbow');assert.equal(a.ok,true);assert.equal(h.bridge.natureAct(p.intent,a.grant).ok,true);assert.equal(JSON.stringify(s.adv),before);
});

test('未知性格原生构建仍可只读预览，但不能取得消耗授权',()=>{const h=fixture(null,0,'abcdef1234');let draws=0;Object.assign(h.namespace.TASTES,{draw(){draws++;throw Error('未知构建不得预测');},valid:()=>true,natureOf:()=>null,mult:()=>1});const s=h.snapshot(),p=h.bridge.natureForecast({uid:'y',readOnly:true});assert.equal(s.safe,false);assert.equal(s.readOnly,true);assert.deepEqual(Array.from(s.forecast),[]);assert.ok(s.stock&&s.mon.uid==='y');assert.equal(p.complete,true);assert.ok(p.mon.uid==='y'&&p.stock);assert.deepEqual(Array.from(p.forecast),[]);assert.equal(draws,0);assert.equal(h.bridge.natureArm(h.cfg).ok,false);assert.deepEqual(h.calls,[]);});

test('方块购买独立能力：已核实培养但购买未核实则不报价、不能授权购买，现有库存仍可喂',()=>{
 for(const available of [false,true]){
  const h=towerFixture();const api=h.native.PCG_NATURE_NATIVE,original=api.create;api.create=opts=>original({...opts,getPurchaseBuild:()=>available?'c66a5bfb29':null});
  // Existing bridge instance was created by fixture() before replacing constructor; run a fresh isolated native adapter with the same verified state.
  const native=original({getNamespace:()=>h.namespace,getBuild:()=> 'c66a5bfb29',getPurchaseBuild:()=>available?'c66a5bfb29':null,context:()=>({save:h.get(),adv:h.get().adv}),scopeOf:()=>h.c.scope,sourceReady:()=>true,idleReason:()=>'',hasModal:()=>false,now:()=>h.native.Date.now()});
  const status=native.status({uid:'y',scope:h.c.scope,horizon:1});assert.equal(status.safe,true);assert.equal(!!status.shop,available);
  const cfg={...h.c,purchaseCaps:{[P.ITEM.atk]:1}};const arm=native.arm({config:cfg,arm:1,deadline:h.native.Date.now()+500});assert.equal(arm.ok,available);
  if(!available){assert.match(arm.reason,/购买规则待核实/);const own=native.arm({config:{...h.c,purchaseCaps:undefined},arm:2,deadline:h.native.Date.now()+500});assert.equal(own.ok,true);assert.deepEqual(h.calls,[]);}
 }
});


test('地下通道已召回待领奖且无成员记录时性格仍可培养；实际外出及 malformed 继续拒绝',()=>{
 const h=fixture();h.get().under={slots:[null,{start:1,recalled:2},{mons:null},{mons:['other']}]};
 assert.equal(h.snapshot().mon?.uid,'y');const p=h.plan(),grant=h.bridge.natureArm(h.cfg);assert.equal(grant.ok,true);
 h.get().under.slots.push({mons:['y']});assert.equal(h.snapshot().mon,null);assert.equal(h.bridge.natureAct(p.intent,grant.grant).called,false);assert.deepEqual(h.calls,[]);
 h.get().under.slots.pop();h.get().under.slots.push({mons:'invalid'});assert.equal(h.snapshot().mon,null);
});

test('塔奖励待处理只挡补买：材料足够可按原资格预览喂食，不能因预览领蛋或购买；切换账号再回来不能用旧授权',()=>{
 const h=towerFixture(),save=h.get(),oldId=save.trainer.id;
 save.tower.eggs=[{}];save.items[P.ITEM.atk]=1;
 h.namespace.Tower.catchUp=()=>assert.fail('不能代替玩家进入奖励结算');
 const p=h.proposal();assert.equal(p.kind,'flavor');assert.equal(p.intent.stat,'atk');
 const a=h.bridge.natureArm({...h.c,purchaseCaps:undefined});assert.equal(a.ok,true);
 save.trainer.id=98765;h.bridge.liveScope();save.trainer.id=oldId;h.bridge.liveScope();
 assert.equal(h.bridge.natureAct(p.intent,a.grant).called,false);assert.deepEqual(h.calls,[]);
 assert.equal(save.tower.eggs.length,1);assert.equal(save.items[P.ITEM.atk],1);assert.equal(save.tower.bp,100);
});

test('彩虹、口味和塔购买：原生保存失败或被持有，本地盘面未更新只返回未知并撤旧凭证',()=>{
 for(const kind of ['rainbow','flavor','purchase'])for(const mode of ['denied','held']){
  const h=kind==='purchase'?towerFixture():kind==='rainbow'?fixture():fixture({h:'def',up:{atk:24},sw:{},n:0},7);
  const cfg=kind==='purchase'?h.c:kind==='rainbow'?h.cfg:{...h.cfg,target:{up:'atk',dn:'def',td:7,boost:.2},allowRainbow:false,maxRainbow:0,maxFlavor:1};
  h.persist();const before=JSON.stringify(h.disk()),p=P.plan(cfg,h.snapshot(),{now:h.native.Date.now()}),a=h.bridge.natureArm(cfg);
  assert.equal(p.kind,kind);assert.ok(a.ok);
  h.saveMode(mode);const r=h.bridge.natureAct(p.intent,a.grant);
  assert.equal(r.called,true);assert.equal(r.ok,false);assert.match(r.reason,/本地保存/);assert.equal(JSON.stringify(h.disk()),before);
  assert.equal(h.g.saveFailed,mode==='denied');assert.equal(h.bridge.natureAct(p.intent,a.grant).called,false);assert.equal(h.calls.length,1);
 }
});
test('真实盘面未写入时保持原性格意图，刷新后既不重复购买也不重复喂食',async()=>{
 for(const kind of ['rainbow','purchase']){
  const h=kind==='purchase'?towerFixture():fixture(),cfg=h.c||h.cfg,memory=new Map();h.persist();
  const ctl=nativeSession(h,memory);assert.equal(await ctl.start(cfg,h.snapshot()),true);h.saveMode('held');
  await ctl.pulse();assert.equal(h.calls.length,1);assert.ok(ctl.state().blocked);assert.equal(ctl.state().spentBP,0);assert.equal(ctl.state().spentRainbow,0);
  const next=nativeSession(h,memory);await next.review(cfg.scope);await next.pulse();assert.equal(h.calls.length,1);assert.ok(next.state().blocked);
 }
});

test('保持当前页：缺货不借塔；即使已打开商店也不触发带全屏重绘的购买处理器',()=>{
 const h=towerFixture(),ns=h.namespace,initial=ns.App.current,original=h.proposal(),arm=h.bridge.natureArm(h.c),originalShow=ns.App.show;
 let jumps=0;ns.App.show=page=>{jumps++;originalShow(page);};h.native.PCG_PAGE_POLICY={strict:()=>true};
 assert.notEqual(h.proposal().kind,'purchase');assert.equal(h.bridge.natureAct(original.intent,arm.grant).called,false);
 assert.equal(ns.App.current,initial);assert.equal(jumps,0);assert.deepEqual(h.calls,[]);
 originalShow('tower');h.document.querySelectorAll('#screen-tower.active [data-tw-tab="shop"]')[0].click();
 assert.notEqual(h.proposal().kind,'purchase');assert.deepEqual(h.calls,[]);assert.equal(h.get().tower.bp,100);assert.equal(jumps,0);
 h.get().items[P.ITEM.atk]=1;const p=h.proposal();assert.equal(p.kind,'flavor');
 const grant=h.bridge.natureArm({...h.c,purchaseCaps:undefined});assert.equal(grant.ok,true);assert.equal(h.bridge.natureAct(p.intent,grant.grant).ok,true);
 assert.deepEqual(h.calls,[['flavor','y','atk']]);assert.equal(ns.App.current,'tower');assert.equal(jumps,0);
});
test('保持当前页：已有彩虹方块走原生接口，不借页面并核对独立存档',()=>{
 const h=fixture(),ns=h.namespace;h.native.PCG_PAGE_POLICY={strict:()=>true};ns.App.current='pokedex';ns.App.show=()=>assert.fail('不得导航');
 const p=h.plan(),a=h.bridge.natureArm(h.cfg);assert.equal(h.bridge.natureAct(p.intent,a.grant).ok,true);assert.equal(ns.App.current,'pokedex');
 assert.deepEqual(h.calls,[['rainbow','y']]);assert.equal(h.disk().items[P.RAINBOW],29);
});

// 明确的合成后台支付能力夹具；真实原包支付链另由 verify-history-nature-purchase-local 验证。
function backgroundTowerFixture(){
 const h=towerFixture(),g=h.g,ns=h.namespace,s=h.get();
 const nativeCompat=h.native.PCG_NATIVE_EXECUTION_COMPAT;
 h.native.PCG_NATIVE_EXECUTION_COMPAT={...nativeCompat,naturePurchaseBackground:()=>true};
 vm.runInContext(fs.readFileSync(require.resolve('../native-padding-contract.js'),'utf8'),h.native);
 ns.App.current='team';ns.App.show=()=>assert.fail('后台购买不得切页');ns.Screens.tower={render:()=>assert.fail('后台购买不得重绘商店')};ns.Tower.catchUp=()=>assert.fail('不得结算塔奖励');
 ns.Tower.bpOut=q=>{h.calls.push(['bp',q]);if(s.tower.bp<q)return false;s.tower.bpSince??={at:1,bp:s.tower.bp};s.tower.bpIn??=0;s.tower.bpOut??=0;s.tower.bp-=q;s.tower.bpOut+=q;s.tower.bpSeen=s.tower.bp;return true;};
 g.withWallet=(side,cb)=>{assert.equal(side,undefined);return cb();};g.addItem=(item,n)=>{h.calls.push(['add',item,n]);s.items[item]=(s.items[item]??0)+n;};g.save=()=>{h.calls.push(['save']);h.persist();};
 h.native.PCG_PAGE_POLICY={strict:()=>true};h.persist();
 return h;
}
test('后台原生补买：严格原页、未领塔蛋和礼物不阻挡合规购买，账本落盘后继续喂食',()=>{
 const h=backgroundTowerFixture(),t=h.get().tower;t.eggs=[{id:25}];t.gift={bp:6};h.persist();
 const p=h.proposal(),a=h.bridge.natureArm(h.c);assert.equal(h.snapshot().shop.inPlace,true);assert.equal(p.kind,'purchase');assert.equal(a.ok,true);
 const r=h.bridge.natureAct(p.intent,a.grant);assert.equal(r.ok,true);assert.deepEqual(h.calls,[['bp',20],['add',P.ITEM.atk,1],['save']]);
 assert.equal(h.disk().tower.bp,80);assert.equal(h.disk().tower.bpOut,20);assert.deepEqual(h.disk().tower.eggs,[{id:25}]);assert.deepEqual(h.disk().tower.gift,{bp:6});assert.equal(h.namespace.App.current,'team');
 assert.equal(h.bridge.natureAct(p.intent,a.grant).called,false);
});
test('后台原生补买：过期/价格变化、跨背包、真实弹窗、旧账本、缺点均不提交',()=>{
 const variants=[h=>h.get().tower.bp=19,h=>h.get().tower.prev={floor:1},h=>h.get().link={from:'kanto',to:'johto',side:'to',stash:{items:{}}},h=>h.namespace.CONFIG.TOWER.SHOP.find(x=>x.id===P.ITEM.atk).price=21,h=>h.setModal(true),h=>h.advance(2000)];
 for(const apply of variants){const h=backgroundTowerFixture(),p=h.proposal(),a=h.bridge.natureArm(h.c);assert.equal(p.kind,'purchase');assert.equal(a.ok,true);apply(h);assert.equal(h.bridge.natureAct(p.intent,a.grant).called,false);assert.deepEqual(h.calls,[]);}
});
test('后台提交后未落盘、入包多扣或账本异常均保留结果待核实，禁止重试',()=>{
 for(const fault of ['held','denied','wrongStock','wrongLedger']){
  const h=backgroundTowerFixture(),p=h.proposal(),a=h.bridge.natureArm(h.c);
  if(['held','denied'].includes(fault))h.saveMode(fault);
  if(fault==='wrongStock'){const add=h.g.addItem;h.g.addItem=(k,n)=>add(k,n+1);}
  if(fault==='wrongLedger'){const bp=h.namespace.Tower.bpOut;h.namespace.Tower.bpOut=q=>{const ok=bp(q);h.get().tower.bpOut++;return ok;};}
  const r=h.bridge.natureAct(p.intent,a.grant);assert.equal(r.called,true);assert.equal(r.ok,false);assert.equal(h.bridge.natureAct(p.intent,a.grant).called,false);assert.equal(h.calls.filter(x=>x[0]==='bp').length,1);
 }
});
test('后台证明不可用时保持旧原生塔商店策略：严格模式不报价，预估不能绕过',()=>{
 const h=backgroundTowerFixture(),p=h.proposal(),a=h.bridge.natureArm(h.c),old=h.native.PCG_NATIVE_EXECUTION_COMPAT;
 h.native.PCG_NATIVE_EXECUTION_COMPAT={...old,naturePurchaseBackground:()=>false};
 assert.equal(h.proposal().kind,'wait');assert.equal(h.bridge.natureAct(p.intent,a.grant).called,false);assert.deepEqual(h.calls,[]);
});

test('旧版塔商店购买须等玩家结束输入；原生路径在地图、图鉴、培育屋无切页',()=>{
 for(const page of ['map','pokedex','pension']){
  const h=towerFixture(),ns=h.namespace,trace=[],focus={tagName:'INPUT',type:'search',value:'输入中',selectionStart:1,selectionEnd:2,selectionDirection:'forward'};ns.App.current=page;h.document.activeElement=focus;
  const show=ns.App.show;ns.App.show=p=>{trace.push(p);show(p);};
  const p=h.proposal(),a=h.bridge.natureArm(h.c);assert.equal(p.kind,'purchase');assert.equal(a.ok,true);
  const out=h.bridge.natureAct(p.intent,a.grant);assert.equal(out.called,false);assert.equal(out.retryable,true);assert.deepEqual(trace,[]);assert.deepEqual(h.calls,[]);assert.equal(h.get().tower.bp,100);assert.equal(h.document.activeElement,focus);assert.equal(focus.value,'输入中');
 }
});

test('原生彩虹已调用后焦点被意外改变，原授权不可重复，保留实际已落盘消费',()=>{
 const h=fixture(),ns=h.namespace,focus={tagName:'INPUT',type:'search',value:'小火龙',selectionStart:1,selectionEnd:2};ns.App.current='map';h.document.activeElement=focus;
 const p=h.plan(),a=h.bridge.natureArm(h.cfg),use=h.g.useMystery;h.g.useMystery=uid=>{const result=use(uid);h.document.activeElement=null;return result;};
 const r=h.bridge.natureAct(p.intent,a.grant);assert.equal(r.called,true);assert.equal(r.ok,false);assert.equal(h.disk().items[P.RAINBOW],29);
 assert.equal(h.bridge.natureAct(p.intent,a.grant).called,false);assert.equal(h.calls.length,1);
});
