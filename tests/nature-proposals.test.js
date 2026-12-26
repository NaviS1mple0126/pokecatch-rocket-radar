'use strict';
const test=require('node:test'),A=require('node:assert/strict'),P=require('../nature-planner');
const now=4000,opts={now},target={up:'spa',dn:'atk'},taste=(h,up,n=0)=>({h,up,n,sw:{}});
function fixture(t=taste('atk',{spa:23},12),pairs=[]){
  const mon={uid:'own-one',id:25,baseId:25,eligible:true,td:7,taste:t};
  // Deterministic native-shaped forecast with a real +10% starting taste. This
  // tests the same nativeRows validator and discrete feed simulation used by session.
  let prev=t?.h;
  const forecast=Array.from({length:64},(_,i)=>{
    const [dn,up]=pairs[i]||[(prev==='def'?'spd':'def'),'spe'];prev=dn;
    return {td:mon.td+i+1,taste:taste(dn,{[up]:9.0377})};
  });
  return {mon,sourceReady:true,safe:true,scope:'a|all',observedAt:now,stock:Object.fromEntries(P.ITEMS.map(k=>[k,120])),forecast,
    shop:{bp:500,prices:{...P.prices}}};
}
test('已有正确目标时补满只需两颗；已达20%返回无授权/零费用。无投资个体不用强套补全',()=>{
  const s=fixture(),before=JSON.stringify(s),p=P.proposals(s,target,opts),x=p.best;
  A.equal(p.status,'ready');A.equal(x,p.keep);A.equal(x.flavors,2);A.equal(x.rainbows,0);A.deepEqual(x.losses,[]);A.equal(x.needsChoice,false);
  A.equal(x.item,'taste-dry');A.equal(x.final.boost,.2);A.equal(x.final.dn,'atk');A.equal(x.cfg.target.topUpStat,'spa');A.equal(x.resources.cost,0);
  A.deepEqual(P.plan(x.cfg,s,opts).remaining,{rainbow:0,flavor:2});A.equal(JSON.stringify(s),before);
  const done=P.proposals(fixture(taste('atk',{spa:25},22)),target,opts);
  A.equal(done.status,'done');A.equal(done.best.cfg,null);A.equal(done.best.resources.cost,0);A.equal(done.best.executable,false);
  const untrained=fixture(taste('atk',{spa:9.0377}));A.equal(P.proposals(untrained,target,opts).best.cfg.target.topUpStat,undefined);
});
test('现有减项只作显式替代；重抽匹配两个属性，列出重置、已有属性损失、精确预算',()=>{
  const s=fixture(taste('spd',{def:5,spa:7},4),[['atk','spa']]);
  const p=P.proposals(s,target,opts);
  A.equal(p.keep.exact,false);A.equal(p.keep.final.dn,'spd');A.equal(p.keep.needsChoice,true);
  const x=p.best;A.equal(x.td,8);A.equal(x.exact,true);A.equal(x.needsReset,true);A.equal(x.needsChoice,true);A.equal(x.cfg.target.allowTradeoff,false);
  A.deepEqual(x.losses,[{stat:'def',from:P.eff(5),to:0,lost:true}]);A.equal(x.flavors,16);
  A.equal(P.plan(x.cfg,s,opts).needsConfirmation,true);
  const approved={...x.cfg,target:{...x.cfg.target,allowTradeoff:true}};
  A.deepEqual(P.plan(approved,s,opts).remaining,{rainbow:1,flavor:16});
  A.equal(P.proposals(s,{up:'atk',dn:'atk'},opts).status,'invalid');
});
test('商店和库存实时核价：选用较后零花费步次而不以第一颗命中作最便宜',()=>{
  const s=fixture(null,[['atk','def'],['spe','spa'],['atk','spa']]);
  s.stock[P.ITEM.spa]=16;s.stock[P.RAINBOW]=4;
  const p=P.proposals(s,target,opts),a=p.rows[1],b=p.rows[3];
  A.equal(a.exact,true);A.equal(b.exact,true);A.equal(a.flavors,25);A.equal(b.flavors,16);
  A.equal(a.resources.cost,180);A.equal(b.resources.cost,0);A.equal(p.best,b);A.equal(b.cfg.maxRainbow,3);
  A.equal(p.rows[0].cfg,null);A.equal(p.rows[0].final,null);
  A.deepEqual(P.plan(b.cfg,s,opts).remaining,{rainbow:3,flavor:16});
});
test('扣保留后按缺口购买两种方块，买、喂后的库存和余额分别核实；点数不足不发配置',()=>{
  const s=fixture(null,[['spe','def'],['spd','spe'],['atk','spa']]);s.stock[P.RAINBOW]=3;s.stock[P.ITEM.spa]=16;
  const o={now,reserveRainbow:1,reserveFlavor:2},x=P.proposals(s,target,o).best;
  const {rainbow,flavor,bpAfter,cost}=x.resources;
  A.deepEqual([rainbow.need,rainbow.stock,rainbow.available,rainbow.short,rainbow.after],[3,3,2,1,1]);
  A.deepEqual([flavor.need,flavor.stock,flavor.available,flavor.short,flavor.after],[16,16,14,2,2]);
  A.equal(cost,190);A.equal(bpAfter,310);A.equal(x.needsChoice,true);A.equal(P.plan(x.cfg,s,opts).purchase.cost,cost);
  s.shop.bp=10;const poor=P.proposals(s,target,o);A.equal(poor.best,null);A.equal(poor.status,'blocked');
  A.equal(poor.rows[3].resources.bpShort,180);A.equal(poor.rows[3].resources.bpAfter,null);A.equal(poor.rows[3].cfg,null);
  delete s.shop.prices[P.RAINBOW];s.shop.reason='商店未解锁';const locked=P.proposals(s,target,o);
  A.equal(locked.rows[3].resources.cost,null);A.equal(locked.rows[3].reason,'商店未解锁');
});
test('10次未中→30次→64次，未知或序列被截断时不发授权，篡改步次不允许跳抽',()=>{
  const pairs=Array.from({length:64},(_,i)=>i===11?['atk','spa']:[i%2?'def':'spd','spe']);
  const s=fixture(null,pairs),old=JSON.stringify(s);A.equal(P.proposals(s,target,opts).status,'no-match');
  for(const horizon of [15,30,64])A.equal(P.proposals(s,target,{now,horizon}).best.rainbows,12);
  A.equal(JSON.stringify(s),old);const short=P.proposals({...s,forecast:s.forecast.slice(0,12)},target,{now,horizon:30});
  A.equal(short.status,'invalid');A.equal(short.best,null);
  s.forecast[1].td++;A.equal(P.proposals(s,target,opts).status,'invalid');
});
test('无损优先于购买；损失明示，厌恶项排除，过期和仅查看的个体没有可执行方案',()=>{
  const s=fixture(taste('atk',{spe:6,spa:5},4),[['def','atk'],['atk','spa']]);const p=P.proposals(s,target,opts);
  A.equal(p.keep.needsChoice,true);A.deepEqual(p.keep.losses.map(x=>[x.stat,x.to]),[['spe',0]]);
  A.equal(P.plan(p.keep.cfg,s,opts).needsConfirmation,true);
  const hate=P.proposals(s,{up:'atk',dn:'def'},opts).rows[0];
  A.equal(hate.final,null);A.equal(hate.exact,false);A.equal(hate.cfg,null);
  for(const change of [{readOnly:true},{observedAt:0},{mon:{...s.mon,eligible:false}},{mon:{...s.mon,id:676}}]){
    const blocked=P.proposals({...s,...change},target,opts);A.equal(blocked.status,'blocked');A.equal(blocked.best,null);
    A.ok(blocked.rows.every(x=>!x.cfg));
  }
});

test('完整序列不可得时仅能报告已达目标，不把双项加成合计认作单项+20%',()=>{
  const s=fixture(taste('atk',{spa:25},22));s.forecast=null;
  A.equal(P.proposals(s,target,opts).status,'done');A.equal(P.proposals(s,target,opts).best.cfg,null);
  s.mon.taste=taste('atk',{spa:9.0377,def:9.0377},22);
  A.equal(P.proposals(s,target,opts).status,'invalid');
  s.forecast=fixture(s.mon.taste).forecast;const p=P.proposals(s,target,opts);
  A.equal(p.status,'ready');A.ok(p.best.flavors>0);A.equal(p.best.losses[0].stat,'def');
});
test('每个显示为可执行的步次与原生执行规划器的用量、终态和补购报价一致',()=>{
  const s=fixture(taste('atk',{def:4},3));s.forecast=P.forecast(s.mon,(td,n)=>((td*71+n*43)%97)/97,64);
  s.stock[P.RAINBOW]=12;s.stock[P.ITEM.spa]=21;s.shop.bp=25000;
  const p=P.proposals(s,target,{now,horizon:64,reserveRainbow:3,reserveFlavor:5});
  A.equal(p.rows.length,65);let checked=0;
  for(const row of p.rows.filter(x=>x.cfg)){
    const cfg={...row.cfg,target:{...row.cfg.target,allowTradeoff:true}},plan=P.plan(cfg,s,opts);
    A.deepEqual(plan.remaining,{rainbow:row.rainbows,flavor:row.flavors});
    A.equal(plan.goal.td,row.td);A.equal(plan.goal.boost,row.final.boost);A.equal(plan.goal.taste.h,row.final.dn);
    A.equal(row.resources.cost,plan.purchase?.cost||0);checked++;
  }
  A.ok(checked>35);
});
