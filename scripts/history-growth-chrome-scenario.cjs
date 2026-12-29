// 真实原生页面与正式 MAIN 运行路径；合成账号、道具及进度，不使用真实游戏玩家资产。
'use strict';
async function historicalGrowthScenario({data,T,game,N,expect,sleep,advance,inits,initErrors}){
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
 state.tower.eggs=[];const quote=nature(),purchase=Np.plan(buyCfg,quote,{now:quote.observedAt}),grant=N.natureArm(buyCfg);
 expect(T.App.current==='adventure'&&purchase.kind==='purchase'&&grant?.ok,'原生跨页购买未授权 '+JSON.stringify({purchase,grant,shop:quote.shop}));
 const paid=N.natureAct(purchase.intent,grant.grant);
 expect(paid?.called&&paid.ok&&game.S.tower.bp===180&&game.itemCount(Np.ITEM.atk)===1&&T.App.current==='adventure','原生真实购买/返回失败 '+JSON.stringify({paid,screen:T.App.current,bp:game.S.tower.bp,stock:game.itemCount(Np.ITEM.atk)}));
 const stocked=save();expect(stocked.tower.bp===180&&stocked.items[Np.ITEM.atk]===1,'原生真实塔购买无保存回执');
 const after=nature(),feed=Np.plan(buyCfg,after,{now:after.observedAt}),fed=N.natureAct(feed.intent,grant.grant),final=save();
 expect(feed.kind==='flavor'&&fed?.called&&fed.ok&&final.tower.bp===180&&final.items[Np.ITEM.atk]===0&&final.mons.find(x=>x.uid===uid)?.taste?.up?.atk===25,'原生真实补买后喂食回执失败 '+JSON.stringify(fed));
 expect(N.natureAct(feed.intent,grant.grant)?.called===false,'旧性格动作被重放');N.natureDisarm(grant.grant);
 const before=candy(),use=C.plan(before,options)?.use,ca=N.candyArm({scope,uid,snapshot:before,options,use,wholeRecipe:true});
 expect(before.safe&&use?.['rare-candy']===2&&ca?.ok,'真实糖果批次授权失败 '+JSON.stringify({before:before?.reason,use,ca}));
 advance(Date.now()+100);
 const fedCandy=N.candyAct({scope,uid,before,recipe:use},ca.grant),saved=save();
 expect(fedCandy?.called&&fedCandy.ok&&fedCandy.verifiedUse?.['rare-candy']===2&&saved.mons.find(x=>x.uid===uid)?.level===22&&saved.items['rare-candy']===0,'真实原生糖果批次回执失败 '+JSON.stringify(fedCandy));
 expect(N.candyAct({scope,uid,before,recipe:use},ca.grant)?.called===false,'旧糖果配方被重放');N.candyDisarm(ca.grant);
 game.load();game.S.adv.paused=true;expect(game.getMon(uid).level===22&&game.getMon(uid).taste.up.atk===25&&game.S.tower.bp===180&&game.itemCount('rare-candy')===0,'原生存档重载不一致');
 return {build:data.name,strict:true,unknown:false,realNativeTowerCrossPage:true,screenAfter:T.App.current,natureStockAndWallet:true,level:22,oldReplayRejected:true,saveReloaded:true,initializedScreens:inits,initErrors};
}
module.exports={historicalGrowthScenario};
