const test=require('node:test'),assert=require('node:assert/strict'),P=require('../nature-planner.js');
const now=4000,scope='123:456|all';
const taste=(h,up,n=0,sw={})=>({h,up,sw,n});
const stock=(rainbow=8,flavor=40)=>Object.fromEntries(P.ITEMS.map(k=>[k,k===P.RAINBOW?rainbow:flavor]));
const mon={uid:'real-uid',id:25,baseId:25,td:7,taste:taste('spd',{spe:9.0377}),eligible:true};
const snapshot=(over={})=>({scope,observedAt:now,sourceReady:true,safe:true,mon,stock:stock(),...over});
const cfg=(over={})=>({enabled:true,scope,uid:mon.uid,id:mon.id,target:{up:'atk',dn:'spa',boost:.2},allowRainbow:true,allowFlavor:true,
  maxRainbow:8,maxFlavor:40,reserveRainbow:1,reserveFlavor:2,spentRainbow:0,spentFlavor:0,...over});
const rows=P.forecast(mon,(td,sub)=>td===7?(sub===0?.6:.1):td===8?(sub===0?.1:.9):.5,8);
const base=()=>snapshot({forecast:rows});
test('原生五口味曲线、最大20%、最低初始10%、固定负20%与两正属性衰减',()=>{
 assert.equal(P.eff(25),.2);assert.ok(Math.abs(P.eff(9.0377)-.1)<1e-8);
 assert.deepEqual(P.natureOf(mon.taste),{up:'spe',dn:'spd',ups:['spe']});
 assert.equal(P.multipliers(mon.taste).spd,.8);
 assert.equal(P.feed(mon.taste,'spd'),null,'厌恶味永远不消耗');
 assert.equal(P.feed(taste('spd',{atk:25}),'atk'),null,'达到25上限');
 const next=P.feed(taste('spd',{atk:9.0377}),'def');
 assert.equal(next.h,'spd');assert.equal(next.up.def,1);assert.equal(next.sw.atk.n,10);assert.equal(next.sw.atk.i,1);
 assert.ok(Math.abs(P.eff(next.up.atk)-.081)<1e-7);
 let cur=next;for(let i=1;i<10;i++)cur=P.feed(cur,'def');
 assert.deepEqual(cur.up,{def:10});assert.deepEqual(cur.sw,{});assert.equal(cur.n,10);
 const third=P.feed(taste('spd',{atk:10,def:5}),'spe');
 assert.ok(!Object.hasOwn(third.up,'def'));assert.ok(third.up.atk>0&&third.up.spe>0);
 assert.ok(Object.values(third.up).reduce((a,b)=>a+P.eff(b),0)<=.2+1e-6);
});
test('逐颗彩虹原生序列始于当前 td+1，排除上次厌恶属性并清空已喂方块',()=>{
 assert.deepEqual(rows[0],{td:8,taste:taste('spa',{atk:9.0377})});
 assert.equal(rows[1].td,9);assert.notEqual(rows[1].taste.h,rows[0].taste.h);
 assert.ok(rows.every(r=>r.taste.n===0&&Object.keys(r.taste.up).length===1&&Object.keys(r.taste.sw).length===0));
 assert.equal(P.forecast(mon,()=>1,2).length,0);assert.equal(P.forecast(mon,()=>.5,65).length,0);
});
test('只在完整授权预算及保底库存可达成时开始：最少彩虹，再最少指定口味，达到目标停止',()=>{
 let s=base(),c=cfg(),plan=P.plan(c,s,{now});
 assert.equal(plan.kind,'rainbow');assert.deepEqual(plan.remaining,{rainbow:1,flavor:16});assert.equal(plan.intent.item,P.RAINBOW);
 assert.equal(plan.intent.expected.td,8);assert.equal(plan.intent.expected.stock[P.RAINBOW],s.stock[P.RAINBOW]-1);
 const nextMon={...mon,td:8,taste:rows[0].taste};
 s=snapshot({mon:nextMon,stock:plan.intent.expected.stock,forecast:rows.slice(1)});
 c=cfg({spentRainbow:1});
 for(let i=0;i<16;i++){
   plan=P.plan({...c,spentFlavor:i},s,{now});assert.equal(plan.kind,'flavor');
   assert.equal(plan.intent.stat,'atk');assert.equal(plan.intent.item,'taste-spicy');assert.equal(plan.intent.expected.td,8);
   assert.deepEqual(plan.remaining,{rainbow:0,flavor:16-i});
   s={...s,mon:{...s.mon,taste:plan.intent.expected.taste},stock:plan.intent.expected.stock};
 }
 assert.equal(P.plan({...c,spentFlavor:16},s,{now}).kind,'done');
 assert.equal(s.mon.taste.up.atk,25);
 assert.equal(s.stock['taste-spicy'],24);
});
test('所选正向已达20%即不喂；只有明确选择彩虹或口味授权，选定绝对步次不能跳过',()=>{
 const already=snapshot({mon:{...mon,taste:taste('spa',{atk:25})},forecast:[]});
 assert.equal(P.plan(cfg({target:{up:'atk',dn:'spa'},allowFlavor:false}),already,{now}).kind,'done');
 assert.equal(P.plan(cfg({allowFlavor:false}),base(),{now}).kind,'wait');
 assert.equal(P.plan(cfg({allowRainbow:false}),base(),{now}).kind,'wait');
 const locked=cfg({target:{up:'spe',dn:rows[1].taste.h,td:9,boost:null},allowFlavor:true});
 const q=P.plan(locked,base(),{now});assert.equal(q.kind,'rainbow');assert.equal(q.remaining.rainbow,2);
 assert.equal(P.plan(cfg({target:{up:'atk',dn:'spa',td:6}}),base(),{now}).kind,'stop');
});
test('保底库存、累计预算、预测完整度和个体来源未知时绝不先消耗彩虹',()=>{
 for(const c of [cfg({reserveRainbow:8}),cfg({reserveFlavor:39}),cfg({maxFlavor:15}),cfg({maxRainbow:1,spentRainbow:1})])
   assert.equal(P.plan(c,base(),{now}).kind,'wait');
 assert.equal(P.plan(cfg(),snapshot({forecast:[]}),{now}).kind,'wait');
 assert.equal(P.plan(cfg(),snapshot({forecast:[{...rows[0],td:999}]}),{now}).kind,'stop');
 assert.equal(P.plan(cfg({enabled:false}),base(),{now}).kind,'stop');
 assert.equal(P.plan(cfg(),snapshot({scope:'other'}),{now}).kind,'stop');
 assert.equal(P.plan(cfg(),snapshot({safe:false}),{now}).kind,'wait');
 assert.equal(P.plan(cfg(),snapshot({mon:{...mon,baseId:676}}),{now}).kind,'wait');
 assert.equal(P.plan(cfg(),snapshot({mon:{...mon,eligible:false}}),{now}).kind,'wait');
 assert.equal(P.plan(cfg(),snapshot({mon:{...mon,td:null}}),{now}).kind,'wait');
});
test('单颗固定 proof：同账号同个体精确 td/taste、恰少1库存，未知结果不可再发',()=>{
 const before=base(),p=P.plan(cfg(),before,{now}),i=p.intent;
 const after={...before,observedAt:now+1,mon:{...mon,td:i.expected.td,taste:i.expected.taste},stock:i.expected.stock};
 assert.equal(P.verify(i,before,after,now+1).kind,'verified');
 for(const bad of [{...after,scope:'other'},{...after,observedAt:now},{...after,mon:{...after.mon,uid:'another'}},
   {...after,mon:{...after.mon,td:mon.td}},{...after,stock:before.stock},{...after,stock:{...after.stock,'taste-spicy':39}},
   {...after,mon:{...after.mon,taste:taste('spa',{def:9.0377})}}])
   assert.equal(P.verify(i,before,bad,now+1).kind,'stop');
 assert.ok(P.sameAction(i,{...i,observedAt:now+1}));
 assert.equal(P.sameAction(i,{...i,expected:{...i.expected,td:9}}),false);
 const f=P.plan(cfg({spentRainbow:1}),{...after,forecast:rows.slice(1)},{now:now+1}).intent;
 const fAfter={...after,observedAt:now+2,mon:{...after.mon,taste:f.expected.taste},stock:f.expected.stock};
 assert.equal(P.verify(f,after,fAfter,now+2).kind,'verified');
 assert.equal(P.verify(f,after,{...fAfter,mon:{...fAfter.mon,td:9}},now+2).kind,'stop');
});

test('补全单正项只补现有属性总20%，保留性格与td、从不消费彩虹',()=>{
 const target={up:'atk',dn:'spa',topUpStat:'atk',totalBoost:.2,allowTradeoff:false};
 let s=snapshot({mon:{...mon,taste:taste('spa',{atk:20},11)},forecast:[]}),c=cfg({target,allowRainbow:false,maxFlavor:10});
 assert.equal(P.plan({...c,allowRainbow:true},s,{now}).kind,'stop');
 for(let i=0;i<5;i++){
   const p=P.plan({...c,spentFlavor:i},s,{now});
   assert.equal(p.kind,'flavor');assert.equal(p.remaining.rainbow,0);assert.equal(p.remaining.flavor,5-i);
   assert.equal(p.intent.stat,'atk');assert.equal(p.intent.expected.td,mon.td);
   assert.equal(p.intent.expected.stock[P.RAINBOW],s.stock[P.RAINBOW]);
   s={...s,mon:{...s.mon,taste:p.intent.expected.taste},stock:p.intent.expected.stock};
 }
 assert.equal(P.plan({...c,spentFlavor:5},s,{now}).kind,'done');
 assert.equal(P.totalBoost(s.mon.taste),.2);
 assert.equal(P.plan(c,snapshot({mon:{...mon,taste:taste('spa',{atk:9.0377})},forecast:[]}),{now}).kind,'stop','补全名单仅已投资');
});
test('双正项补全会减少其它已有正项，先展示损失而不消费，明确授权后允许变更正向但固定负向',()=>{
 const t=taste('spa',{atk:15,def:3},12);
 assert.ok(P.totalBoost(t)<.2);
 const s=snapshot({mon:{...mon,taste:t},forecast:[]}),target={up:'atk',dn:'spa',topUpStat:'atk',totalBoost:.2};
 const c=cfg({target,allowRainbow:false,maxFlavor:30});
 const preview=P.plan(c,s,{now});
 assert.equal(preview.kind,'wait');assert.equal(preview.needsConfirmation,true);assert.equal(preview.intent,undefined);
 assert.ok(preview.effectChanges.some(x=>x.stat==='def'&&x.from>x.to&&x.lost));
 assert.equal(preview.goal.totalBoost,.2);assert.equal(preview.remaining.rainbow,0);
 const permitted=P.plan({...c,target:{...target,allowTradeoff:true}},s,{now});
 assert.equal(permitted.kind,'flavor');assert.equal(permitted.intent.expected.taste.h,'spa');
 assert.equal(P.natureOf(permitted.intent.expected.taste).up,'atk');
 assert.equal(permitted.intent.item,'taste-spicy');assert.equal(permitted.intent.expected.td,mon.td);
 const other=P.plan({...c,target:{...target,up:'def',topUpStat:'def',allowTradeoff:true}},s,{now});
 assert.equal(other.kind,'flavor');assert.equal(other.intent.stat,'def');assert.equal(other.goal.taste.h,'spa');
 const fresh=P.plan({...c,target:{...target,up:'spe',topUpStat:'spe'}},s,{now});
 assert.equal(fresh.kind,'wait');assert.equal(fresh.needsConfirmation,true);
 assert.equal(P.plan({...c,target:{...target,up:'spa',topUpStat:'spa'}},s,{now}).kind,'stop','不能喂厌恶味');
});
test('总正向已近上限也不冒充所选正向已满，补全仍仅追求选色自身+20%',()=>{
 const t=taste('spa',{atk:10,def:5},12),target={up:'atk',dn:'spa',topUpStat:'atk',totalBoost:P.totalBoost(t)};
 const s=snapshot({mon:{...mon,taste:t},forecast:[]});
 const p=P.plan(cfg({target,allowRainbow:false}),s,{now});assert.equal(p.kind,'wait');assert.equal(p.needsConfirmation,true);
 assert.equal(p.goal.boost,.2);
});
test('已投资特防可明确选择蓝色转换为特攻满20%，不重抽且保留原减益',()=>{
 const initial=taste('atk',{spd:17},12),target={up:'spa',dn:'atk',topUpStat:'spa',allowTradeoff:false};
 let s=snapshot({mon:{...mon,taste:initial},forecast:[]}),c=cfg({target,allowRainbow:false,maxFlavor:64});
 const warning=P.plan(c,s,{now});assert.equal(warning.kind,'wait');assert.equal(warning.needsConfirmation,true);
 assert.ok(warning.effectChanges.some(x=>x.stat==='spd'&&x.lost));
 c={...c,target:{...target,allowTradeoff:true}};
 let spent=0;
 for(;spent<64;spent++){
   const p=P.plan({...c,spentFlavor:spent},s,{now});
   if(p.kind==='done')break;
   assert.equal(p.kind,'flavor');assert.equal(p.intent.item,'taste-dry');assert.equal(p.intent.expected.td,mon.td);
   assert.equal(p.intent.expected.taste.h,'atk');assert.equal(p.intent.expected.stock[P.RAINBOW],s.stock[P.RAINBOW]);
   s={...s,mon:{...s.mon,taste:p.intent.expected.taste},stock:p.intent.expected.stock};
 }
 assert.ok(spent>0&&spent<64);assert.equal(s.mon.taste.up.spa,25);assert.equal(P.eff(s.mon.taste.up.spa),.2);
 assert.equal(P.natureOf(s.mon.taste).up,'spa');assert.equal(P.natureOf(s.mon.taste).dn,'atk');
});
test('普通预约只锁所选原生负向和td：彩虹原始正向不是用户选色也可完成该颜色满20%',()=>{
 const target={up:'def',dn:'spa',td:8},s=base(),c=cfg({target,maxFlavor:64});
 assert.equal(P.natureOf(rows[0].taste).up,'atk');
 const p=P.plan(c,s,{now});
 assert.equal(p.kind,'rainbow');assert.equal(p.remaining.rainbow,1);assert.equal(p.goal.td,8);
 assert.equal(P.natureOf(p.goal.taste).up,'def');assert.equal(P.natureOf(p.goal.taste).dn,'spa');assert.equal(p.goal.boost,.2);
});

test('购买预览仅精确缺口、展示价钱和总额；未授权、不足、未解锁、保留不足均不买',()=>{
 const s=base();s.stock=stock(1,5);s.shop={bp:1000,prices:{...P.prices}};
 const c=cfg({target:{up:'atk',dn:'spa',td:8,boost:.2}});
 assert.equal(P.plan(c,s,{now}).kind,'wait');
 const quote=P.plan(c,s,{now,quotePurchase:true});assert.equal(quote.kind,'purchase');
 assert.deepEqual(quote.purchase.items,{[P.RAINBOW]:1,[P.ITEM.atk]:13});assert.equal(quote.purchase.cost,410);
 const a={...c,maxRainbow:1,maxFlavor:16,purchaseCaps:quote.purchase.items};
 assert.equal(P.plan(a,s,{now}).kind,'purchase');assert.equal(P.plan({...a,purchaseCaps:{[P.RAINBOW]:0,[P.ITEM.atk]:13}},s,{now}).kind,'wait');
 assert.match(P.plan(c,{...s,shop:{...s.shop,bp:409}},{now,quotePurchase:true}).reason,/对战点不足/);
 assert.equal(P.plan(c,{...s,shop:{bp:1000,prices:{[P.ITEM.atk]:20}}},{now,quotePurchase:true}).kind,'wait');
 assert.equal(P.plan({...c,reserveRainbow:2},s,{now,quotePurchase:true}).kind,'wait');
 const intent=P.plan(a,s,{now}).intent,after={...s,observedAt:now+1,stock:intent.expected.stock,shop:intent.expected.shop};
 assert.equal(P.verify(intent,s,after,now+1).kind,'verified');
 assert.equal(P.verify(intent,s,{...after,shop:{...after.shop,bp:after.shop.bp+1}},now+1).kind,'stop');
 assert.equal(P.verify(intent,s,{...after,stock:{...after.stock,[P.ITEM.def]:99}},now+1).kind,'stop');
});
