// 已审查完整原包中的原生性格使用/存储；正式 MAIN 桥、真兼容闸。合成存档，不接触玩家。
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs');
const {fixture}=require('./verify-historical-nursery.cjs');
function scenario(){
 const must=(v,m)=>{if(!v)throw Error(m)},b=PCG_NATIVE_NAVIGATION,g=T.Game,P=PCG_NATURE_PLANNER,uid='bulb',read=()=>b.natureStatus({uid,horizon:10});
 const init=read(),target=P.natureOf(init.forecast[0].taste),cfg={scope:init.scope,enabled:true,uid,target:{up:target.up,dn:target.dn,td:1,boost:.2},allowRainbow:true,allowFlavor:true,maxRainbow:1,maxFlavor:25,reserveRainbow:1,reserveFlavor:1,spentRainbow:0,spentFlavor:0};
 const old=JSON.stringify(g.S),arm=b.natureArm(cfg);
 if(build==='ce02d6d06a'){
  must(init.readOnly&&!init.safe&&!arm.ok&&JSON.stringify(g.S)===old,'未知模式允许写');
  return {forecast:10,grant:false,unchanged:true};
 }
 must(init.safe&&init.mon.eligible&&arm.ok,'生产授权失败 '+JSON.stringify(arm));
 let c=cfg,lastNatureIntent=null,records=[],plan=()=>P.plan(c,read(),{now:read().observedAt});
 for(let i=0;i<26;i++){
  const snap=read(),p=plan();if(p.kind==='done')break;
  must(p.kind===(i===0?'rainbow':'flavor'),'生产计划 '+JSON.stringify(p));
  runtime.clock.raidTime+=100;
  const got=b.natureAct(p.intent,arm.grant),saved=runtime.savedCopy(),m=saved?.mons.find(m=>m.uid===uid);
  must(got.called&&got.ok&&m&&JSON.stringify(m.taste)===JSON.stringify(g.getMon(uid).taste),'原生执行或保存回读 '+i+' '+JSON.stringify(got));
  const item=i===0?P.RAINBOW:P.ITEM[target.up];
  must(saved.items[item]===snap.stock[item]-1&&m.td===1&&g.itemCount(item)===saved.items[item],'库存/td 回读');
  if(i===0)must(JSON.stringify(got.after.mon.taste)===JSON.stringify(init.forecast[0].taste),'实际重抽和预览不一致');
  lastNatureIntent=p.intent;
  records.push(p.kind);
  c={...c,spentRainbow:got.spentRainbow,spentFlavor:got.spentFlavor};
 }
 must(b.natureAct(lastNatureIntent,arm.grant)?.called===false,'旧授权重放'); const end=read(),saved=runtime.savedCopy();
 must(end.mon.taste.up[target.up]===25&&end.mon.td===1&&end.stock[P.RAINBOW]===1&&records.length>1,'正向拉满');
 b.natureDisarm(arm.grant);runtime.restore(JSON.stringify(saved));
 must(g.getMon(uid).td===1&&g.getMon(uid).taste.up[target.up]===25&&g.itemCount(P.RAINBOW)===1,'重载回读');
 // 单独开启补买授权。原生生成价格、数量与 onclick。
 const state=g.S;state.mons.find(x=>x.uid===uid).taste={h:'def',up:{atk:24},sw:{},n:0};
 state.items[P.ITEM.atk]=0;state.tower.bp=200;
 const buyCfg={...cfg,target:{up:'atk',dn:'def',td:1,boost:.2},allowRainbow:false,maxRainbow:0,maxFlavor:1,reserveFlavor:0,purchaseCaps:{[P.ITEM.atk]:1}};
 state.tower.eggs=[{}];const pending=read();must(!pending.shop?.prices?.[P.ITEM.atk]&&P.plan(buyCfg,pending,{now:pending.observedAt}).kind!=='purchase'&&g.itemCount(P.ITEM.atk)===0&&state.tower.bp===200,'等待塔蛋仍补买');
 state.tower.eggs=[];const q=read();
 must(q.shop?.prices?.[P.ITEM.atk]===20,'塔商店原生报价 '+JSON.stringify(q.shop));
 T.App.show('tower');const freshQuote=read(),purchase=P.plan(buyCfg,freshQuote,{now:freshQuote.observedAt}),ag=b.natureArm(buyCfg);
 must(purchase.kind==='purchase'&&ag.ok,'实际购买授权 '+JSON.stringify({purchase,ag}));
 const paid=b.natureAct(purchase.intent,ag.grant),s2=runtime.savedCopy();
 must(paid.called&&paid.ok&&s2.tower.bp===180&&s2.items[P.ITEM.atk]===1,'真实塔购买保存 '+JSON.stringify({paid,error:globalThis.natureClickError,bp:g.S.tower.bp,stock:g.itemCount(P.ITEM.atk),buttons:natureDOM.select('[data-tw-buy]').map(x=>x.dataset)}));
 const after=read(),f=P.plan(buyCfg,after,{now:after.observedAt}),fed=b.natureAct(f.intent,ag.grant);
 must(f.kind==='flavor'&&fed.called&&fed.ok,'真实购买后喂食 '+JSON.stringify(fed));
 const last=runtime.savedCopy();must(last.tower.bp===180&&last.items[P.ITEM.atk]===0&&last.mons.find(m=>m.uid===uid).taste.up.atk===25,'原生塔账/材料/口味');
 must(b.natureAct(f.intent,ag.grant)?.called===false,'旧购买后喂食凭证重放');
 b.natureDisarm(ag.grant);runtime.restore(JSON.stringify(last));
 must(g.S.tower.bp===180&&g.itemCount(P.ITEM.atk)===0&&g.getMon(uid).taste.up.atk===25,'购买后重新载入');
 return {forecast:10,grant:true,records,reload:true,shop:true,purchased:true,pendingBlocked:true,purchaseReload:true};
}
function run(file){
 const f=fixture();f.mons[1].td=0;f.mons[1].taste=null;f.items['mystery-candy']=2;
 for(const x of ['spicy','dry','sour','sweet','bitter'])f.items['taste-'+x]=40;
 f.tower={bp:200,eggs:[]};
 const lab=openHistoricalGame(file,f,{fullModules:true,originalBusiness:true,clockFixture:true,modules:['scripts/historical-nature-dom.js','nature-planner.js','nature-forecast.js','nature-native.js']});
 const reviewed=!lab.sha.startsWith('ce02');
 // 地区进度使用原生规则的输入；不能替换 Game.tastesOpen、regionDone 或 Tower.unlocked。
 assert.equal(lab.runJSON(`(()=>{const g=T.Game;T.STORY.REGIONS.find(r=>r.key==='unova').open=true;g.S.adv.unlocked=T.STORY.firstChapterOf('unova')+1;return g.tastesOpen()})()`),true);

 const t=attach(lab,fs.readFileSync(file),{holdout:false,probeExpression:`PCG_NATIVE_NAVIGATION.natureStatus({uid:'bulb',horizon:10})`,ready:r=>reviewed?r?.safe===true:r?.readOnly===true});
 lab.runJSON('(natureDOM.activate(),true)');
 const result=lab.runJSON('('+scenario.toString()+')()');
 console.log(JSON.stringify({sha:lab.sha,transport:t,status:result}));
}
for(const p of process.argv.slice(2))run(path.resolve(p));
