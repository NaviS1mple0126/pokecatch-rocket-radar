// 未登记原生塔商店购买：固定公开历史源码、合法合成旅行/官方冻结、真实 MAIN。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const {openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-nursery.cjs');
function scenario(){
 const must=(v,m)=>{if(!v)throw Error(build+': '+m)},b=PCG_NATIVE_NAVIGATION,g=T.Game,P=PCG_NATURE_PLANNER,uid='bulb',item=P.ITEM.atk;
 const seed=JSON.parse(save),read=()=>b.natureStatus({uid,horizon:10}),raw=()=>runtime.getSaveRaw(T.CONFIG.SAVE_KEY);
 const cfgFor=s=>({scope:s.scope,uid,enabled:true,target:{up:'atk',dn:'def',td:7,boost:.2},allowRainbow:false,allowFlavor:true,maxRainbow:0,maxFlavor:1,reserveRainbow:0,reserveFlavor:0,spentRainbow:0,spentFlavor:0,purchaseCaps:{[item]:1}});
 const prepare=()=>{
  runtime.clock.saveDenied=false;runtime.clock.saveFailuresLeft=0;g.holdSave(false);runtime.restore(JSON.stringify(seed));g.save();
  must(g.tastesOpen()&&T.Tower.unlocked()&&T.TabLock.mine(),'原生商店或个人资格未开放');
 };
 function openNativeShop(){
  if(T.App.current!=='tower')T.App.show('tower');else T.Screens.tower.render();
  const rows=natureDOM.select('[data-tw-tab="shop"]');must(rows.length===1&&typeof rows[0].onclick==='function','实际原生塔商店 Tab 未渲染');
  if(!rows[0].classList.contains('on'))rows[0].click();
  must(T.App.current==='tower'&&natureDOM.select('[data-tw-tab="shop"].on').length===1,'实际原生商店未打开');
 }
 const rows=[];
 for(const fault of ['success','packedFallback','denied','held','handlerChanged','handlerSameText','pending']){
  prepare();
  if(T.App.current==='adventure'){
   const outside=read(),config=cfgFor(outside),a=b.natureArm(config);
   must(a?.ok&&!outside.shop?.prices?.[item]&&T.App.current==='adventure','未打开商店仍报价或自动切页');
   const pretend=P.plan(config,{...outside,shop:{bp:200,prices:{[item]:20}}},{now:outside.observedAt});
   must(pretend.kind==='purchase'&&b.natureAct(pretend.intent,a.grant)?.called===false&&g.S.tower.bp===200&&T.App.current==='adventure','未打开原生商店仍执行购买');
   b.natureDisarm(a.grant);
  }
  openNativeShop();
  if(fault==='pending'){g.S.tower.eggs=[{}];g.save();}
  const s=read(),cfg=cfgFor(s),grant=b.natureArm(cfg),plan=P.plan(cfg,s,{now:s.observedAt}),before=raw(),stamp=g.savedAt;
  must(grant?.ok,'本地原生购买授权失败 '+JSON.stringify(grant));
  if(fault==='pending'){must(!s.shop?.prices?.[item]&&plan.kind!=='purchase'&&raw()===before&&g.S.tower.bp===200,'真实待领蛋仍授权购买');rows.push({fault,pendingBlocked:true});continue;}
  must(plan.kind==='purchase'&&s.shop.prices[item]===20,'待购买原生报价不同 '+JSON.stringify({s,plan}));
  let replaced=0;
  if(fault==='handlerChanged'||fault==='handlerSameText'){
    const button=natureDOM.select('[data-tw-buy="'+item+'"]')[0];
    if(fault==='handlerChanged')button.onclick=()=>{replaced++};
    else{
     // 同样文本的不同闭包只在隔离 DOM 注入；购买前真实原生 render 应重新绑定真实回调。
     const text=Function.prototype.toString.call(button.onclick),m=/^\(\)=>([\w$]+)\(([\w$]+)\)$/.exec(text);
     must(m,'实际原生支付处理器形状变更');
     button.onclick=Function(m[1],m[2],'return '+text)(()=>{replaced++},button);
     must(Function.prototype.toString.call(button.onclick)===text,'同名回调负例构造失败');
    }
  }
  if(fault==='denied')runtime.clock.saveDenied=true;if(fault==='packedFallback')runtime.clock.saveFailuresLeft=1;if(fault==='held')g.holdSave(true);
  const r=b.natureAct(plan.intent,grant.grant),live={bp:g.S.tower.bp,stock:g.itemCount(item)},disk=runtime.savedCopy(),packed=JSON.parse(raw()).fmt===2;
  if(fault==='success'||fault==='packedFallback'||fault==='handlerSameText'){
   must(r?.called&&r.ok&&live.bp===180&&live.stock===1&&disk.tower.bp===180&&disk.items[item]===1&&g.savedAt===stamp&&T.App.current==='tower'&&replaced===0,'真实塔购买保存失败 '+JSON.stringify({r,live}));
   if(fault==='packedFallback')must(packed,'实际 SaveWire 回退未发生');
   const q=read(),feed=P.plan(cfg,q,{now:q.observedAt}),done=b.natureAct(feed.intent,grant.grant),fed=runtime.savedCopy();
   must(feed.kind==='flavor'&&done.called&&done.ok&&fed.mons.find(x=>x.uid===uid).taste.up.atk===25&&fed.tower.bp===180&&(fed.items[item]??0)===0,'购买后原生喂食回执失败 '+JSON.stringify({feed,done,bp:fed.tower.bp,stock:fed.items[item],taste:fed.mons.find(x=>x.uid===uid)?.taste,live:g.getMon(uid)?.taste}));
   must(b.natureAct(plan.intent,grant.grant)?.called===false,'旧购买重复扣款');
  }else if(fault==='handlerChanged'){
   must(r?.called===false&&replaced===0&&raw()===before&&live.bp===200&&live.stock===0,'替换 DOM 支付处理器仍被调用');
  }else{
   must(r?.called&&r.ok===false&&raw()===before&&live.bp===180&&live.stock===1&&disk.tower.bp===200&&(disk.items[item]??0)===0,'购买未落盘误报成功 '+JSON.stringify({r,live}));
   must(b.natureAct(plan.intent,grant.grant)?.called===false,'未知购买旧意图重复消费');
  }
  runtime.clock.saveDenied=false;runtime.clock.saveFailuresLeft=0;g.holdSave(false);const persisted=runtime.savedCopy();g.load();
  must(g.S.tower.bp===persisted.tower.bp&&g.itemCount(item)===(persisted.items[item]??0),'原生购买实际重载不一致');b.natureDisarm(grant.grant);
  rows.push({fault,called:r.called,ok:r.ok,packed,live,disk:{bp:disk.tower.bp,stock:disk.items[item]??0},noReplay:true});
 }
 // 原生实际数量10按钮与200BP完整预算，不复用上一个数量 map 或将 MAX 当10。
 const bulk=JSON.parse(JSON.stringify(seed));bulk.mons.find(x=>x.uid===uid).taste.up.atk=15;
 runtime.restore(JSON.stringify(bulk));g.save();openNativeShop();
 const snap=read(),bulkCfg={...cfgFor(snap),maxFlavor:10,purchaseCaps:{[item]:10}},grant=b.natureArm(bulkCfg),p=P.plan(bulkCfg,snap,{now:snap.observedAt});
 must(grant?.ok&&p.kind==='purchase'&&p.intent.quantity===10&&p.intent.cost===200,'原生批量十枚的实际金额计划未命中 '+JSON.stringify(p));
 const got=b.natureAct(p.intent,grant.grant),bulkDisk=runtime.savedCopy();must(got?.called&&got.ok&&bulkDisk.tower.bp===0&&bulkDisk.items[item]===10,'原生十枚购买实际回执不同 '+JSON.stringify(got));
 must(b.natureAct(p.intent,grant.grant)?.called===false,'十枚购买旧意图重复');g.load();must(g.S.tower.bp===0&&g.itemCount(item)===10,'十枚真实重载不同');
 return {build,actualNativeShop:true,alreadyOpenedOnly:true,rows,bulk10:true,bulkCost:200};
}
function run(file,{modern=false}={}){
 const f=fixture();f.travel={to:['unova'],at:f.lastTick};f.adv.unlocked=67;f.mons[1].td=7;f.mons[1].taste={h:'def',up:{atk:24},sw:{},n:0};f.items['taste-spicy']=0;f.tower={bp:200,eggs:[]};
 const lab=openHistoricalGame(file,f,{fullModules:true,originalBusiness:true,clockFixture:true,officialEvolutionFreeze:true,modules:['scripts/historical-nature-dom.js','nature-planner.js','nature-forecast.js','nature-native.js']});
 assert((modern?['279cf4dacc','95b6422fe0']:['a1d85fb417','ce02d6d06a']).some(k=>lab.sha.startsWith(k)));
 // 只在 freeze 之前配置历史 DOM 投影；原生 Screen.render、Game、Tower、钱包和保存方法原样执行。

 const t=attach(lab,fs.readFileSync(file),{holdout:!modern,modules:['native-evolution-proof-data.js','cloud-account-epoch.js'],
   beforeProbeExpression:'(()=>{natureDOM.activate();T.App.__historyFreeze();return T.Game.tastesOpen()&&T.Tower.unlocked()&&Object.isFrozen(T.CONFIG.TOWER.SHOP);})()',
   probeExpression:"(PCG_NATIVE_NAVIGATION.natureStatus({uid:'bulb',horizon:10}),PCG_NATIVE_NAVIGATION.compatStatus())",ready:r=>r?.phase==='complete'});
 const info=lab.runJSON('PCG_NATIVE_NAVIGATION.compatStatus()');const shop=info.capabilities.find(x=>x.capability==='naturePurchase');assert(shop?.state==='verified'&&shop.access==='open-shop',JSON.stringify(shop));
 console.log(JSON.stringify({sha:lab.sha,transport:t,diagnosticAccess:shop.access,...lab.runJSON('('+scenario.toString()+')()')}));
}
async function mutants(file){
 require('../native-evolution-proof-data.js');const C=require('../native-execution-compat.js'),crypto=require('node:crypto'),raw=fs.readFileSync(file);
 assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),'ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171');
 const s=raw.toString('utf8'),p=C.evolutionFragments(s),ns=p.tastes.aliases[1],u=C.towerPurchaseUi(s,ns);assert(u);
 const at=s.indexOf('dataset.twBuy'),before=s.slice(0,at),after=s.slice(at),changed=after.replace(/!([\w$]+)\(\)\.bpOut\(([\w$]+)\.price\*([\w$]+)\)/,'!$1().bpOut($2.price)');
 assert.notEqual(changed,after);assert.equal(C.towerPurchaseUi(before+changed,ns),null,'变化的实际支付金额仍可通过');
 const wallet=after.replace('V.S.link&&"from",()=>V.addItem','V.S.link&&"to",()=>V.addItem');assert.notEqual(wallet,after);assert.equal(C.towerPurchaseUi(before+wallet,ns),null,'变化的钱包仍可通过');
 const text=s.replace('Points Combat gagnés à la Tour : à chaque nouvel étage de la semaine, et plus à chaque palier','Points Combat — texte de test');
 assert.notEqual(text,s);assert(C.towerPurchaseUi(text,ns),'无关商店说明改变误挡实际处理器');
 console.log(JSON.stringify({changedPriceDenied:true,changedWalletDenied:true,unrelatedUiCopyAllowed:true,modifiedSourceExecuted:false}));
}
if(require.main===module){const args=process.argv.slice(2);if(args[0]==='--mutants')mutants(args[1]).catch(e=>{console.error(e);process.exitCode=1;});else for(const f of args.filter(x=>x!=='--reviewed-modern'))run(path.resolve(f),{modern:args.includes('--reviewed-modern')});}
