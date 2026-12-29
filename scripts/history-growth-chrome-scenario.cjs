// 真实原生页面与正式 MAIN 运行路径；合成账号、道具及进度，不使用真实游戏玩家资产。
'use strict';
async function historicalGrowthScenario({data,T,game,N,seed,restore,expect,sleep,advance,inits,initErrors}){
 async function localPurchase(){
  const P=PCG_NATURE_PLANNER,uid='bulb',item=P.ITEM.atk,read=()=>N.natureStatus({uid,horizon:10});
  const raw=()=>localStorage.getItem(T.CONFIG.SAVE_KEY),disk=()=>{const v=JSON.parse(raw());return T.SaveWire?.unpack(v)??v;};
  const screen=()=>T.App.current==='tower'&&document.querySelector('#screen-tower.active');
  expect(data.name==='app.ce02d6d06a.js'&&game.tastesOpen()&&T.Tower.unlocked()&&typeof T.App.__historyFreeze==='function','未知购买实际原生进度未开放');
  T.App.__historyFreeze();expect(Object.isFrozen(T.CONFIG.TOWER.SHOP)&&Object.isFrozen(game.DEX),'官方原生规则未真实冻结');
  const ready=async()=>{for(let i=0;i<520;i++){const s=read(),c=N.compatStatus();if(s?.safe&&s.mon.eligible&&c?.capabilities?.some(x=>x.capability==='naturePurchase'&&x.state==='verified'))return s;await sleep(75);}throw Error('当前原生购买组件未核实 '+JSON.stringify({compat:N.compatStatus(),status:read()}));};
  const cfgFor=s=>({scope:s.scope,uid,enabled:true,target:{up:'atk',dn:'def',td:7,boost:.2},allowRainbow:false,allowFlavor:true,maxRainbow:0,maxFlavor:1,reserveRainbow:0,reserveFlavor:0,spentRainbow:0,spentFlavor:0,purchaseCaps:{[item]:1}});
  let s=await ready(),cfg=cfgFor(s),grant=N.natureArm(cfg);
  expect(T.App.current==='adventure'&&!s.shop?.prices?.[item]&&grant?.ok,'未知购买冒险页不应自动报价');
  const fake=P.plan(cfg,{...s,shop:{bp:200,prices:{[item]:20}}},{now:s.observedAt}),reject=N.natureAct(fake.intent,grant.grant);
  expect(fake.kind==='purchase'&&reject?.called===false&&T.App.current==='adventure'&&game.S.tower.bp===200,'未开启原生商店仍触发未知购买或自动切页');N.natureDisarm(grant.grant);
  // 独立测试员模拟玩家主动进入同一原生塔商店；不是插件自行跨页。
  T.App.show('tower');expect(screen(),'真实原生塔页面未打开');await sleep(150);
  const guide=document.querySelector('#modal-root.open .gd-tip-modal .gd-ok');
  if(guide){guide.click();await sleep(100);expect(!document.querySelector('#modal-root.open'),'原生指引未被手动确认');}
  const tab=document.querySelector('#screen-tower.active [data-tw-tab="shop"]');expect(tab&&!tab.disabled,'真实原生塔商店入口未出现');
  if(!tab.classList.contains('on'))tab.click();expect(document.querySelector('#screen-tower.active [data-tw-tab="shop"].on'),'原生商店没有激活');
  s=await ready();cfg=cfgFor(s);grant=N.natureArm(cfg);let plan=P.plan(cfg,s,{now:s.observedAt});
  expect(s.shop?.prices?.[item]===20&&grant?.ok&&plan.kind==='purchase'&&plan.intent.cost===20,'精确原生价格/预算未核对 '+JSON.stringify({s,grant,plan}));
  const r=N.natureAct(plan.intent,grant.grant),after=disk();
  expect(r?.called&&r.ok&&after.tower.bp===180&&after.items[item]===1&&screen(),'真实原生购买或持久化未确认 '+JSON.stringify(r));
  s=read();plan=P.plan(cfg,s,{now:s.observedAt});const fed=N.natureAct(plan.intent,grant.grant),last=disk();
  expect(plan.kind==='flavor'&&fed?.called&&fed.ok&&last.tower.bp===180&&(last.items[item]??0)===0&&last.mons.find(m=>m.uid===uid).taste.up.atk===25&&screen(),'真实未知购买后口味喂食失败 '+JSON.stringify(fed));
  expect(N.natureAct(plan.intent,grant.grant)?.called===false,'原生旧凭证重放');N.natureDisarm(grant.grant);game.load();game.S.adv.paused=true;
  expect(game.S.tower.bp===180&&game.getMon(uid).taste.up.atk===25&&screen(),'真实购买重载不一致');
  const input=JSON.parse(JSON.stringify(seed));input.lastTick=game.time();input.pension.tick=input.lastTick;restore(input);game.S.adv.paused=true;T.App.refresh();
  s=await ready();cfg=cfgFor(s);grant=N.natureArm(cfg);plan=P.plan(cfg,s,{now:s.observedAt});expect(plan.kind==='purchase'&&plan.intent.cost===20&&grant?.ok&&screen(),'配额故障未构造真实购买');
  const old=raw(),set=localStorage.setItem;let fail;
  try{localStorage.setItem=(k,v)=>{if(k===T.CONFIG.SAVE_KEY)throw Error('synthetic quota');return set.call(localStorage,k,v);};fail=N.natureAct(plan.intent,grant.grant);}
  finally{localStorage.setItem=set;}
  expect(fail?.called&&fail.ok===false&&game.S.tower.bp===180&&game.itemCount(item)===1&&raw()===old&&disk().tower.bp===200&&screen(),'真实未知购买盘面拒写误报 '+JSON.stringify(fail));
  expect(N.natureAct(plan.intent,grant.grant)?.called===false,'未确认真实购买重放');game.load();game.S.adv.paused=true;expect(game.S.tower.bp===200&&game.itemCount(item)===0&&screen(),'原生旧账恢复不同');
  return {build:data.name,strict:true,nativeTowerAlreadyOpened:true,manualGuide:!!guide,purchaseBp20:true,stockFed:true,persistedReload:true,quotaFailureNoReplay:true,noPluginCrossPage:true};
 }
 if(data.mode==='nature-purchase')return localPurchase();
 async function localNature(){
  const P=PCG_NATURE_PLANNER,uid='bulb',unknown=data.name==='app.ce02d6d06a.js',read=()=>N.natureStatus({uid,horizon:10});
  const disk=()=>{const r=JSON.parse(localStorage.getItem(T.CONFIG.SAVE_KEY));return T.SaveWire?.unpack(r)??r;};
  const owner=()=>T.App.current==='adventure'&&document.querySelector('#screen-adventure.active');
  const compact=s=>({td:s.mons.find(x=>x.uid===uid)?.td??0,taste:s.mons.find(x=>x.uid===uid)?.taste??null,
   stock:Object.fromEntries(P.ITEMS.map(k=>[k,s.items[k]??0])),bp:s.tower.bp});
  expect(game.tastesOpen()&&game.S.travel.to.includes('unova')&&owner()&&typeof T.App.__historyFreeze==='function','原生旅行输入/官方冻结入口未就绪');
  T.App.__historyFreeze();expect(Object.isFrozen(T.CONFIG.TASTES)&&Object.isFrozen(game.DEX),'真实原生规则未冻结');
  const ready=async()=>{for(let i=0;i<400;i++){const s=read(),c=N.compatStatus();if(s?.safe&&s.mon?.eligible&&c?.capabilities?.some(x=>x.capability==='nature'&&x.state==='verified'))return s;await sleep(75);}throw Error('当前真实本地性格能力未核实 '+JSON.stringify({compat:N.compatStatus(),status:read()?.unsafeReason,frozen:Object.isFrozen(T.CONFIG.TASTES)}));};
  let initial=await ready(),target=P.natureOf(initial.forecast[0].taste),scope=initial.scope,actions=[];
  let cfg={scope,uid,enabled:true,target:{up:target.up,dn:target.dn,td:1,boost:.2},allowRainbow:true,allowFlavor:true,maxRainbow:1,maxFlavor:25,reserveRainbow:1,reserveFlavor:1,spentRainbow:0,spentFlavor:0,
    ...(unknown?{purchaseCaps:{[P.RAINBOW]:1,[P.ITEM[target.up]]:1}}:{})};
  let grant=N.natureArm(cfg);expect(grant?.ok&&(!unknown||grant.purchasePaused===true&&!initial.shop),'真实本地库存授予或购买隔离失败 '+JSON.stringify(grant));
  let oldIntent;
  for(let i=0;i<26;i++){const s=read(),p=P.plan(cfg,s,{now:s.observedAt});if(p.kind==='done')break;
   expect(p.kind===(i===0?'rainbow':'flavor'),'真实原生性格计划偏离 '+JSON.stringify(p));const before=compact(disk()),result=N.natureAct(p.intent,grant.grant),after=compact(disk()),item=i===0?P.RAINBOW:P.ITEM[target.up];
   expect(result?.called&&result.ok&&owner()&&JSON.stringify(after)===JSON.stringify(compact(game.S))&&after.stock[item]===before.stock[item]-1&&after.bp===before.bp,'真实本地性格消费或保存回执失败 '+JSON.stringify(result));
   if(i===0)expect(JSON.stringify(result.after.mon.taste)===JSON.stringify(initial.forecast[0].taste),'真实彩虹与预报不一致');
   oldIntent=p.intent;actions.push(p.kind);cfg={...cfg,spentRainbow:result.spentRainbow,spentFlavor:result.spentFlavor};
  }
  expect(actions.length>1&&game.getMon(uid).taste.up[target.up]===25&&game.getMon(uid).td===1&&owner(),'本地性格未按计划培养至25');
  expect(N.natureAct(oldIntent,grant.grant)?.called===false,'旧性格操作重复');N.natureDisarm(grant.grant);game.load();game.S.adv.paused=true;
  expect(game.getMon(uid).taste.up[target.up]===25&&game.getMon(uid).td===1&&owner(),'真实存档重载未保留性格/UID');
  const input=JSON.parse(JSON.stringify(seed));input.lastTick=game.time();input.pension.tick=input.lastTick;restore(input);game.S.adv.paused=true;T.App.refresh();initial=await ready();target=P.natureOf(initial.forecast[0].taste);
  cfg={...cfg,scope:initial.scope,target:{up:target.up,dn:target.dn,td:1},spentRainbow:0,spentFlavor:0};
  if(unknown)cfg={...cfg,purchaseCaps:{[P.RAINBOW]:1,[P.ITEM[target.up]]:1}};
  grant=N.natureArm(cfg);expect(grant?.ok&&(!unknown||grant.purchasePaused),'恢复后真实授权失败');
  const plan=P.plan(cfg,initial,{now:initial.observedAt}),beforeRaw=localStorage.getItem(T.CONFIG.SAVE_KEY),before=compact(disk()),set=localStorage.setItem;let result;
  expect(plan.kind==='rainbow','真实配额故障未对准彩虹');
  try{localStorage.setItem=(k,v)=>{if(k===T.CONFIG.SAVE_KEY)throw Error('synthetic quota');return set.call(localStorage,k,v);};result=N.natureAct(plan.intent,grant.grant);}
  finally{localStorage.setItem=set;}
  expect(result?.called&&result.ok===false&&localStorage.getItem(T.CONFIG.SAVE_KEY)===beforeRaw&&game.saveFailed===true&&game.getMon(uid).td===before.td+1&&owner(),'真实配额失败误报成功');
  expect(N.natureAct(plan.intent,grant.grant)?.called===false,'待核实旧意图重复');game.load();game.S.adv.paused=true;
  expect(JSON.stringify(compact(game.S))===JSON.stringify(before)&&owner(),'真实预留库存与旧保存不一致');
  return {build:data.name,strict:true,backgroundNature:true,actions,documentNeverOpenedTower:true,stockOnly:true,unknownPurchasePaused:unknown?true:null,actualSaveReload:true,quotaFailureNoReplay:true};
 }
 if(data.mode==='nature-local')return localNature();
 const Np=PCG_NATURE_PLANNER,C=PCG_CANDY_PLANNER,uid='bulb',scope=N.liveScope(),unknown=data.name==='app.ce02d6d06a.js';
 const unova=T.STORY.REGIONS.find(r=>r.key==='unova');
 // 原生 tower Screen 在这两版没有 init，使用实际 render 与公开 DOM 检查入口。
 expect(unova&&typeof T.Screens?.tower?.render==='function'&&document.querySelector('#screen-tower'),'原生合众或对战塔入口缺失');
 unova.open=true;game.S.adv.unlocked=T.STORY.firstChapterOf('unova')+1;game.S.adv.paused=true;
 expect(game.tastesOpen()===true&&T.Tower.unlocked()===true&&T.App.current==='adventure','原生培养及塔功能未开放');
 const nature=()=>N.natureStatus({uid,horizon:10}),candy=()=>N.candyStatus({uid,scope,target:22}),
  options={target:22,reserve:Object.fromEntries(C.ITEMS.map(k=>[k,0])),policy:'saveRare'};
 let n,c,cap;for(let i=0;i<450;i++){
  n=nature();c=candy();cap=N.compatStatus();
  if(n?.forecast?.length===10&&(unknown?n.readOnly&&c?.requiredXp===null||n.readOnly&&c?.requiredXp>0:n.safe&&c?.safe))break;
  await sleep(100);
 }
 expect(n?.forecast?.length===10&&c,'原生预览未取得 '+JSON.stringify({n,c,cap,monLevel:game.getMon(uid)?.level,capFor:game.capFor(game.getMon(uid)),bag:game.bagOk(game.getMon(uid)),region:game.currentRegion()?.key}));
 const snapshot=()=>JSON.stringify(game.S);
 const target=Np.natureOf(n.forecast[0].taste),cfg={scope:n.scope,enabled:true,uid,target:{up:target.up,dn:target.dn,td:1,boost:.2},allowRainbow:true,allowFlavor:true,maxRainbow:1,maxFlavor:25,reserveRainbow:1,reserveFlavor:1,spentRainbow:0,spentFlavor:0};
 if(unknown){
  const before=snapshot(),arm=N.natureArm(cfg),ca=N.candyArm({scope,uid,snapshot:c,options,use:{'rare-candy':2}});
  expect(n.readOnly&&!n.safe&&c.safe===false&&arm?.ok!==true&&ca?.ok!==true&&snapshot()===before,'未登记写合同被错误授权');
  return {build:data.name,strict:true,unknown:true,forecast:n.forecast.length,candyRead:true,writesDenied:true,unchanged:true,initializedScreens:inits,initErrors};
 }
 expect(n.safe&&c.safe,'已登记原生执行安全现场未就绪 '+JSON.stringify({nature:n?.reason,candy:c?.reason}));
 const save=()=>{const x=JSON.parse(localStorage.getItem(T.CONFIG.SAVE_KEY));return T.SaveWire?.unpack(x)??x;};
 const state=game.S,m=game.getMon(uid);
 m.taste={h:'def',up:{atk:24},sw:{},n:0};m.td=1;state.items[Np.ITEM.atk]=0;state.tower.bp=200;
 const buyCfg={...cfg,target:{up:'atk',dn:'def',td:1,boost:.2},allowRainbow:false,maxRainbow:0,maxFlavor:1,reserveFlavor:0,purchaseCaps:{[Np.ITEM.atk]:1}};
 state.tower.eggs=[{}];const pending=nature();expect(!pending.shop?.prices?.[Np.ITEM.atk]&&Np.plan(buyCfg,pending,{now:pending.observedAt}).kind!=='purchase','待领塔蛋时错误补买');
 state.tower.eggs=[];
 // 合成进度打开合众后，原生展示可能补全旧徽章/任务记录或出现首次指引。
 // 必须拒绝使用变化前旧路线凭证；之后模拟正常玩家完成查看，再提出新报价。
 let guideProtected=false;
 if(!game.S.tips?.tower){
  const firstQuote=nature(),firstPlan=Np.plan(buyCfg,firstQuote,{now:firstQuote.observedAt}),firstGrant=N.natureArm(buyCfg);
  expect(firstPlan.kind==='purchase'&&firstGrant?.ok,'初次塔页购买计划未准备好');
  const firstRoute=JSON.parse(JSON.stringify(game.S.adv)),beforeTeam=JSON.stringify(game.S.team),beforeRoad=JSON.stringify(game.S.road);
  const refused=N.natureAct(firstPlan.intent,firstGrant.grant),guide=document.querySelector('#modal-root.open .gd-tip-modal .gd-ok');
  const actual=nature(),changes=Object.fromEntries([...new Set([...Object.keys(firstRoute),...Object.keys(game.S.adv)])].filter(k=>JSON.stringify(firstRoute[k])!==JSON.stringify(game.S.adv[k])).map(k=>[k,[JSON.stringify(firstRoute[k])?.slice(0,150),JSON.stringify(game.S.adv[k])?.slice(0,150)]]));
  const nativeProgressChanged=Object.keys(changes).length>0&&Object.keys(changes).every(k=>['badges','questFrom'].includes(k));
  expect(refused?.called===false&&(guide||nativeProgressChanged)&&game.S.tower.bp===200&&game.itemCount(Np.ITEM.atk)===0,'原生首次塔页进度/提示未正确保护 '+JSON.stringify({refused,screen:T.App.current,modal:document.querySelector('#modal-root.open')?.textContent?.slice(0,120),changes,teamSame:beforeTeam===JSON.stringify(game.S.team),roadSame:beforeRoad===JSON.stringify(game.S.road),saveSame:game.S===state,actual:{safe:actual?.safe,reason:actual?.unsafeReason,shop:actual?.shop,mon:actual?.mon,stock:actual?.stock},before:{shop:firstQuote.shop,mon:firstQuote.mon,stock:firstQuote.stock}}));
  guideProtected=true;N.natureDisarm(firstGrant.grant);
  if(guide){guide.click();await sleep(100);expect(!document.querySelector('#modal-root.open'),'原生指引未正常关闭');}
  T.App.show('adventure');game.S.adv.paused=true;
 }
 const quote=nature(),purchase=Np.plan(buyCfg,quote,{now:quote.observedAt}),grant=N.natureArm(buyCfg);
 expect(T.App.current==='adventure'&&purchase.kind==='purchase'&&grant?.ok,'原生跨页购买未授权 '+JSON.stringify({purchase,grant,shop:quote.shop}));
 const routeBefore=JSON.parse(JSON.stringify(game.S.adv)),paid=N.natureAct(purchase.intent,grant.grant);
 expect(paid?.called&&paid.ok&&game.S.tower.bp===180&&game.itemCount(Np.ITEM.atk)===1&&T.App.current==='adventure','原生真实购买/返回失败 '+JSON.stringify({paid,screen:T.App.current,bp:game.S.tower.bp,stock:game.itemCount(Np.ITEM.atk),routeChanges:Object.keys(game.S.adv).filter(k=>JSON.stringify(game.S.adv[k])!==JSON.stringify(routeBefore[k])),status:nature()?.unsafeReason,modal:document.querySelector('#modal-root.open')?.textContent?.slice(0,120)}));
 const stocked=save();expect(stocked.tower.bp===180&&stocked.items[Np.ITEM.atk]===1,'原生真实塔购买无保存回执');
 const after=nature(),feed=Np.plan(buyCfg,after,{now:after.observedAt}),fed=N.natureAct(feed.intent,grant.grant),final=save();
 expect(feed.kind==='flavor'&&fed?.called&&fed.ok&&final.tower.bp===180&&final.items[Np.ITEM.atk]===0&&final.mons.find(x=>x.uid===uid)?.taste?.up?.atk===25,'原生真实补买后喂食回执失败 '+JSON.stringify(fed));
 expect(N.natureAct(feed.intent,grant.grant)?.called===false,'旧性格动作被重放');N.natureDisarm(grant.grant);
 expect(!game.levelEvolution(m),'糖果整配方夹具须使用无自动进化分支的真实个体');
 const before=candy(),use=C.plan(before,options)?.use,ca=N.candyArm({scope,uid,snapshot:before,options,use,wholeRecipe:true});
 expect(before.safe&&use?.['rare-candy']===2&&ca?.ok,'真实糖果批次授权失败 '+JSON.stringify({before:before?.reason,use,ca}));
 advance(Date.now()+100);
 const fedCandy=N.candyAct({scope,uid,before,recipe:use},ca.grant),saved=save();
 expect(fedCandy?.called&&fedCandy.ok&&fedCandy.verifiedUse?.['rare-candy']===2&&saved.mons.find(x=>x.uid===uid)?.level===22&&saved.items['rare-candy']===0,'真实原生糖果批次回执失败 '+JSON.stringify(fedCandy));
 expect(N.candyAct({scope,uid,before,recipe:use},ca.grant)?.called===false,'旧糖果配方被重放');N.candyDisarm(ca.grant);
 game.load();game.S.adv.paused=true;expect(game.getMon(uid).level===22&&game.getMon(uid).taste.up.atk===25&&game.S.tower.bp===180&&game.itemCount('rare-candy')===0,'原生存档重载不一致');
 return {build:data.name,strict:true,unknown:false,guideProtected,realNativeTowerCrossPage:true,screenAfter:T.App.current,natureStockAndWallet:true,level:22,oldReplayRejected:true,saveReloaded:true,initializedScreens:inits,initErrors};
}
module.exports={historicalGrowthScenario};
