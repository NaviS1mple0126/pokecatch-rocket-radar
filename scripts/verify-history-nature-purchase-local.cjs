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
function backgroundScenario(){
 const must=(v,m)=>{if(!v)throw Error(build+': '+m)},b=PCG_NATIVE_NAVIGATION,g=T.Game,P=PCG_NATURE_PLANNER,uid='bulb',item=P.ITEM.atk;
 const seed=JSON.parse(save),read=()=>b.natureStatus({uid,horizon:10}),raw=()=>runtime.getSaveRaw(T.CONFIG.SAVE_KEY);
 const cfgFor=(s,amount=1)=>({scope:s.scope,uid,enabled:true,target:{up:'atk',dn:'def',td:7,boost:.2},allowRainbow:false,allowFlavor:true,maxRainbow:0,maxFlavor:amount,reserveRainbow:0,reserveFlavor:0,spentRainbow:0,spentFlavor:0,purchaseCaps:{[item]:amount}});
 const results=[];
 for(const fault of ['success','strict','team','map','pokedex','pension','pendingTower','packedFallback','denied','held','staleQuote','legacyLedger','lowBP','bulk10','rainbow','wrongAccount','replayBudget']){
  runtime.clock.saveDenied=false;runtime.clock.saveFailuresLeft=0;g.holdSave(false);runtime.restore(JSON.stringify(seed));g.save();
  try{T.App.show('adventure')}catch{}must(T.App.current==='adventure','测试原生页未开启');
  const desired=['team','map','pokedex','pension'].includes(fault)?fault:'adventure';if(desired!=='adventure')try{T.App.show(desired)}catch{};must(T.App.current===desired,'原生页面未打开 '+desired);
  const strict=fault==='strict',priorGet=document.getElementById;document.getElementById=id=>id==='pc-page-mode'&&strict?{value:'strict'}:priorGet?.(id);
  if(fault==='pendingTower'){g.S.tower.eggs=[{id:1}];g.S.tower.gift={money:5};g.S.tower.best={week:T.Tower.weekKey(),floor:3};g.save();}
  if(fault==='legacyLedger'){g.S.tower.prev={floor:1};g.save();}
  if(fault==='lowBP'){g.S.tower.bp=19;g.save();}
  const quantity=fault==='bulk10'||fault==='replayBudget'?10:1;let bought=item,price=20;if(quantity===10){g.getMon(uid).taste.up.atk=15;g.save();}
  if(fault==='rainbow'){g.S.adv.unlocked=T.STORY.CHAPTERS.length-1;g.getMon(uid).td=0;g.getMon(uid).taste=null;g.S.items[P.RAINBOW]=0;for(const k of Object.values(P.ITEM))g.S.items[k]=40;g.save();bought=P.RAINBOW;price=150;}
  // 原包隔离环境为合成 DOM，明确记录焦点夹具；不声称真实 Chrome 光标。
  const focus={tagName:'INPUT',type:'search',value:'小火龙',selectionStart:1,selectionEnd:2,selectionDirection:'forward'};
  document.activeElement=focus;must(document.activeElement===focus&&document.hasFocus()===true,'隔离输入夹具未获得焦点');
  growthTrace.length=0;
  const preserved=JSON.stringify([g.S.adv,g.S.wildN,g.S.team,g.S.road]),before=raw(),liveBefore=JSON.stringify(g.S);
  const s=read(),cfg=fault==='rainbow'?{...cfgFor(s),target:{...P.natureOf(s.forecast[0].taste),td:1},allowRainbow:true,allowFlavor:true,maxRainbow:1,maxFlavor:25,purchaseCaps:{[P.RAINBOW]:1}}:cfgFor(s,quantity),plan=P.plan(cfg,s,{now:s.observedAt}),a=b.natureArm(cfg);
  must(JSON.stringify(g.S)===liveBefore&&raw()===before&&T.App.current===desired,'报价或授权改变原生存档/页面');
  if(['legacyLedger','lowBP'].includes(fault)){
   must(plan.kind!=='purchase'&&g.S.tower.bp===(fault==='lowBP'?19:200),'无效钱包仍报价');
   b.natureDisarm(a.grant);must(growthTrace.length===0,'无效报价借用页面');results.push({fault,blocked:true,trace:growthTrace.slice()});document.getElementById=priorGet;continue;
  }
  must(a?.ok&&s.shop?.inPlace&&plan.kind==='purchase'&&plan.intent.quantity===quantity,'后台原生报价或授权未确认 '+JSON.stringify({s,plan,a}));
  if(fault==='staleQuote'){g.S.tower.bp--;g.save();}if(fault==='wrongAccount'){g.S.trainer.id++;g.save();}
  if(fault==='packedFallback')runtime.clock.saveFailuresLeft=1;if(fault==='denied')runtime.clock.saveDenied=true;if(fault==='held')g.holdSave(true);
  const r=b.natureAct(plan.intent,a.grant),live={bp:g.S.tower.bp,stock:g.itemCount(bought),out:g.S.tower.bpOut},disk=runtime.savedCopy();
  if(fault==='staleQuote'||fault==='wrongAccount'){must(!r?.called&&live.bp===(fault==='wrongAccount'?200:199)&&live.stock===0,'旧价格、账户或余额仍扣点');}
  else if(fault==='held'||fault==='denied'){
   must(r?.called&&!r.ok&&raw()===before&&live.bp===180&&live.stock===1&&disk.tower.bp===200,'保存故障误报或重复购买 '+JSON.stringify({fault,r,live}));}
  else{
   must(r?.called&&r.ok&&live.bp===200-quantity*price&&live.stock===quantity&&live.out===quantity*price&&disk.tower.bp===live.bp&&disk.items[bought]===quantity&&disk.tower.bpOut===live.out,'原生支付/落盘不符 '+JSON.stringify({fault,r,live,disk:disk.tower}));if(fault==='packedFallback')must(JSON.parse(raw()).fmt===2,'真实原生压缩保存未发生');
   if(fault==='pendingTower')must(disk.tower.eggs.length===1&&disk.tower.gift.money===5&&disk.tower.best.floor===3,'后台购买误领取塔奖励');
   if(['success','map','pokedex','pension'].includes(fault)){const next=read(),feed=P.plan(cfg,next,{now:next.observedAt}),done=b.natureAct(feed.intent,a.grant),stored=runtime.savedCopy();must(feed.kind==='flavor'&&done.called&&done.ok&&stored.mons.find(m=>m.uid===uid).taste.up.atk===25&&stored.tower.bp===180&&(stored.items[item]??0)===0,'购买后原地喂食回执错误');}
  }
  const trace=growthTrace.slice(),focusUnchanged=document.activeElement===focus&&focus.value==='小火龙'&&focus.selectionStart===1&&focus.selectionEnd===2&&focus.selectionDirection==='forward';
  must(trace.length===0&&focusUnchanged&&T.App.current===desired&&JSON.stringify([g.S.adv,g.S.wildN,g.S.team,g.S.road])===preserved&&!natureDOM.select('[data-tw-tab="shop"]').length,'后台购买借用原生页面或改变游戏进度');
  must(!b.natureAct(plan.intent,a.grant)?.called,'旧购买重新执行');if(fault==='replayBudget'){const updated=read(),freshPlan=P.plan({...cfg,maxFlavor:20,purchaseCaps:{[item]:10}},{...updated,stock:{...updated.stock,[item]:0},shop:{...updated.shop,bp:200}},{now:updated.observedAt});must(freshPlan.kind==='purchase'&&!b.natureAct(freshPlan.intent,a.grant)?.called,'旧授权补买额度被伪造恢复');}
  runtime.clock.saveDenied=false;runtime.clock.saveFailuresLeft=0;g.holdSave(false);const stored=runtime.savedCopy();g.load();must(g.S.tower.bp===stored.tower.bp&&g.itemCount(bought)===(stored.items[bought]??0),'刷新后钱包不一致');b.natureDisarm(a.grant);
  document.getElementById=priorGet;results.push({fault,called:r.called,ok:r.ok,live,disk:{bp:disk.tower.bp,stock:disk.items[bought]??0},samePage:true,noReplay:true,trace,focusUnchanged,focusFixture:true});
 }
 return {actualNativeBackground:true,results};
}
function run(file,{modern=false,cold=false}={}){
 const f=fixture();f.travel={to:['unova'],at:f.lastTick};f.adv.unlocked=67;f.mons[1].td=7;f.mons[1].taste={h:'def',up:{atk:24},sw:{},n:0};f.items['taste-spicy']=0;f.tower={bp:200,eggs:[]};
 const lab=openHistoricalGame(file,f,{fullModules:true,originalBusiness:true,clockFixture:true,officialEvolutionFreeze:true,modules:['scripts/historical-nature-dom.js','nature-planner.js','nature-forecast.js','nature-native.js']});
 assert((modern?['279cf4dacc','95b6422fe0','b24eef4629','5af94fde34','f69a4c4cb9','6dc1e3bcd9']:['a1d85fb417','ce02d6d06a']).some(k=>lab.sha.startsWith(k)));
 // 只在 freeze 之前配置历史 DOM 投影；原生 Screen.render、Game、Tower、钱包和保存方法原样执行。

 const t=attach(lab,fs.readFileSync(file),{holdout:!modern,cacheMode:cold?'miss':'hit',modules:['native-evolution-proof-data.js','cloud-account-epoch.js'],
   beforeProbeExpression:`(()=>{natureDOM.activate();${['95b6422fe0','b24eef4629','5af94fde34','f69a4c4cb9','6dc1e3bcd9'].includes(lab.sha.slice(0,10))?`globalThis.growthTrace=[];for(const key of ['show','refresh','refreshHeader']){const raw=T.App[key];if(typeof raw!=='function')throw Error('App 入口缺失 '+key);T.App[key]=function(...args){growthTrace.push([key,...args.map(a=>typeof a==='string'?a:null)]);return raw.apply(this,args);};if(T.App[key]===raw)throw Error('轨迹探针未挂载');}`:''}T.App.__historyFreeze();return T.Game.tastesOpen()&&T.Tower.unlocked()&&Object.isFrozen(T.CONFIG.TOWER.SHOP);})()`,
   probeExpression:cold?"PCG_NATIVE_NAVIGATION.natureStatus({uid:'bulb',horizon:10})":"(PCG_NATIVE_NAVIGATION.natureStatus({uid:'bulb',horizon:10}),PCG_NATIVE_NAVIGATION.compatStatus())",ready:r=>cold?r?.shop?.inPlace===true:r?.phase==='complete'});
 const info=lab.runJSON('PCG_NATIVE_NAVIGATION.compatStatus()');const shop=info.capabilities.find(x=>x.capability==='naturePurchase'),background=['95b6422fe0','b24eef4629','5af94fde34','f69a4c4cb9','6dc1e3bcd9'].includes(lab.sha.slice(0,10));assert(cold||shop?.state==='verified'&&shop.access===(background?'in-place':'open-shop'),JSON.stringify(shop));
 console.log(JSON.stringify({sha:lab.sha,transport:t,diagnosticAccess:shop?.access,...lab.runJSON('('+(background?backgroundScenario:scenario).toString()+')()')}));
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
if(require.main===module){const args=process.argv.slice(2);if(args[0]==='--mutants')mutants(args[1]).catch(e=>{console.error(e);process.exitCode=1;});else for(const f of args.filter(x=>!x.startsWith('--')))run(path.resolve(f),{modern:args.includes('--reviewed-modern'),cold:args.includes('--cold')});}
