// 未登记的本地性格操作合同：固定公开原包，原生旅行进度/官方冻结，实际 MAIN，不联网。
// 使用 --fault 重放既有库存彩虹/口味方块的保存故障；无未知塔购买授权。
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-nursery.cjs');
function localScenario(faults){
 const must=(v,m)=>{if(!v)throw Error(build+': '+m)},b=PCG_NATIVE_NAVIGATION,g=T.Game,P=PCG_NATURE_PLANNER,uid='bulb',read=()=>b.natureStatus({uid,horizon:10});
 const seed=JSON.parse(save),saved=()=>runtime.savedCopy(),mon=s=>s.mons.find(m=>m.uid===uid),stock=s=>Object.fromEntries(P.ITEMS.map(k=>[k,s.items[k]??0]));
 const scope=read().scope,open=()=>T.App.current==='adventure'&&g.tastesOpen()===true&&T.TabLock.mine()===true;
 const input=()=>{const s=JSON.parse(JSON.stringify(seed));s.travel={to:['unova'],at:s.lastTick};return s};
 const reset=s=>{runtime.clock.saveDenied=false;runtime.clock.saveFailuresLeft=0;g.holdSave(false);runtime.restore(JSON.stringify(s));g.save();must(open(),'原生背景/旅行资格未就绪')};
 const assertSaved=(r,before,item)=>{const disk=saved(),live=g.S;
  must(r?.called&&r.ok&&JSON.stringify(mon(disk).taste)===JSON.stringify(mon(live).taste)&&mon(disk).td===mon(live).td&&stock(disk)[item]===stock(before)[item]-1&&
   JSON.stringify(stock(disk))===JSON.stringify(stock(live))&&disk.tower.bp===before.tower.bp&&open(),'真实本地消费保存不同 '+JSON.stringify(r));return disk;
 };
 const planConfig=(s,kind,top=false)=>{const wanted=kind==='rainbow'?P.natureOf(s.forecast[0].taste):{up:'atk',dn:'def'};
  return {scope,uid,enabled:true,target:{up:wanted.up,dn:wanted.dn,td:kind==='rainbow'?1:7,...(kind==='rainbow'&&!top?{}:{boost:.2})},
   allowRainbow:kind==='rainbow',allowFlavor:true,maxRainbow:kind==='rainbow'?1:0,maxFlavor:kind==='rainbow'?25:1,reserveRainbow:0,reserveFlavor:0,
   spentRainbow:0,spentFlavor:0,purchaseCaps:{[P.RAINBOW]:1,[P.ITEM[wanted.up]]:1}};
 };
 if(faults){
  const rows=[];
  for(const kind of ['rainbow','flavor'])for(const fault of ['success','packedFallback','denied','held']){
   const s=input(),m=mon(s);if(kind==='flavor'){m.td=7;m.taste={h:'def',up:{atk:24},sw:{},n:0};s.items[P.ITEM.atk]=2;}
   reset(s);const obs=read(),cfg=planConfig(obs,kind),plan=P.plan(cfg,obs,{now:obs.observedAt}),permission=b.natureArm(cfg);
   must(obs.safe&&obs.mon.eligible&&!obs.shop&&permission?.ok&&permission.purchasePaused===true&&plan.kind===kind,'本地授权或购买权限未独立 '+JSON.stringify({obs,permission,plan}));
   const before=saved(),oldRaw=runtime.getSaveRaw(T.CONFIG.SAVE_KEY),stamp=g.savedAt;
   if(fault==='packedFallback')runtime.clock.saveFailuresLeft=1;if(fault==='denied')runtime.clock.saveDenied=true;if(fault==='held')g.holdSave(true);
   const r=b.natureAct(plan.intent,permission.grant),item=kind==='rainbow'?P.RAINBOW:P.ITEM.atk;
   const packed=JSON.parse(runtime.getSaveRaw(T.CONFIG.SAVE_KEY)).fmt===2;
   if(fault==='success'||fault==='packedFallback'){assertSaved(r,before,item);must(g.savedAt===stamp&&(!fault.startsWith('packed')||packed),'原生同毫秒/压缩回退未实测');}
   else{must(r?.called&&r.ok===false&&runtime.getSaveRaw(T.CONFIG.SAVE_KEY)===oldRaw&&stock(g.S)[item]===stock(before)[item]-1,'原生未落盘误报成功 '+JSON.stringify(r));}
   must(b.natureAct(plan.intent,permission.grant)?.called===false,'旧意图重复扣库存');
   runtime.clock.saveDenied=false;runtime.clock.saveFailuresLeft=0;g.holdSave(false);const disk=saved();g.load();
   must(mon(g.S).td===mon(disk).td&&JSON.stringify(mon(g.S).taste)===JSON.stringify(mon(disk).taste)&&JSON.stringify(stock(g.S))===JSON.stringify(stock(disk)),'实际重载回执不同');
   rows.push({kind,fault,called:r.called,ok:r.ok,sameMs:g.savedAt===stamp,packed,oldIntentRefused:true,purchasePaused:permission.purchasePaused});
  }
  return {build,rows};
 }
 reset(input());const initial=read(),cfg=planConfig(initial,'rainbow',true),arm=b.natureArm(cfg);
 must(initial.safe&&initial.mon.eligible&&!initial.shop&&arm?.ok&&arm.purchasePaused===true,'实际本地性格授权失败 '+JSON.stringify({initial,arm}));
 let active=cfg,previous=null;const target=P.natureOf(initial.forecast[0].taste),actions=[];
 for(let j=0;j<26;j++){
  const snap=read(),plan=P.plan(active,snap,{now:snap.observedAt});if(plan.kind==='done')break;
  must(plan.kind===(j===0?'rainbow':'flavor'),'原生实际性格计划不同 '+JSON.stringify(plan));
  const before=saved(),r=b.natureAct(plan.intent,arm.grant);assertSaved(r,before,j===0?P.RAINBOW:P.ITEM[target.up]);
  if(j===0)must(JSON.stringify(r.after.mon.taste)===JSON.stringify(initial.forecast[0].taste),'实际原生彩虹与读预报不一致');
  previous=plan.intent;actions.push(plan.kind);
  active={...active,spentRainbow:r.spentRainbow,spentFlavor:r.spentFlavor};
 }
 must(actions[0]==='rainbow'&&actions.length>1&&g.getMon(uid).taste.up[target.up]===25&&g.getMon(uid).td===1,'实际原生培养未完成');
 must(b.natureAct(previous,arm.grant)?.called===false,'培养旧单次意图重放');b.natureDisarm(arm.grant);
 const disk=saved();runtime.restore(JSON.stringify(disk));must(g.getMon(uid).td===1&&g.getMon(uid).taste.up[target.up]===25,'完整培养真实重载失败');
 // 内容世界即使伪造价格和主动提交购买，也不会得到新的未知塔购买权限。
 const empty=input(),m=mon(empty);m.td=7;m.taste={h:'def',up:{atk:24},sw:{},n:0};empty.items[P.ITEM.atk]=0;reset(empty);
 const snap=read(),buyCfg=planConfig(snap,'flavor'),buyArm=b.natureArm(buyCfg),item=P.ITEM.atk,before=JSON.stringify(g.S);
 must(buyArm?.ok&&buyArm.purchasePaused===true&&!snap.shop,'未知塔购买权限未隔离');
 const real=P.plan(buyCfg,snap,{now:snap.observedAt}),fake=P.plan(buyCfg,{...snap,shop:{bp:200,prices:{[item]:20}}},{now:snap.observedAt});
 must(real.kind!=='purchase'&&fake.kind==='purchase','购买负例未实际命中 '+JSON.stringify({real,fake}));
 const deny=b.natureAct(fake.intent,buyArm.grant);must(deny?.called===false&&JSON.stringify(g.S)===before&&saved().tower.bp===200&&g.itemCount(item)===0&&open(),'未授权原生塔购买误调用');
 const origin=g.S,projection=()=>JSON.stringify([mon(g.S).td,mon(g.S).taste,stock(g.S),g.S.tower.bp]),unchanged=projection(),shadow=JSON.parse(JSON.stringify(origin));
 const simulation=g.sandbox(shadow,()=>{const x=read(),a=b.natureArm(buyCfg);return {actual:g.inSandbox(),safe:x?.safe,allowed:a?.ok};});
 must(simulation.actual===true&&simulation.safe===false&&simulation.allowed===false&&g.S===origin&&projection()===unchanged,'真实 Game 模拟作用域被误授予 '+JSON.stringify(simulation));
 const again=b.natureArm(buyCfg);must(again.ok&&again.purchasePaused,'退出真实模拟后不能重新授权正常源');b.natureDisarm(again.grant);
 return {build,actions,stockOnly:true,background:true,reload:true,purchasePaused:true,fakePurchaseRefused:true,oldIntentRefused:true,realSandboxRefused:true};
}
function run(file,fault){
 const f=fixture();f.travel={to:['unova'],at:f.lastTick};f.adv.unlocked=67;f.mons[1].td=0;f.mons[1].taste=null;f.items['mystery-candy']=2;
 for(const x of ['spicy','dry','sour','sweet','bitter'])f.items['taste-'+x]=40;f.tower={bp:200,eggs:[]};
 const lab=openHistoricalGame(file,f,{fullModules:true,originalBusiness:true,clockFixture:true,officialEvolutionFreeze:true,modules:['nature-planner.js','nature-forecast.js','nature-native.js']});
 assert(['a1d85fb417','ce02d6d06a'].some(k=>lab.sha.startsWith(k)),'仅此次独立留出 a1d/ce02');
 assert.equal(lab.runJSON('(()=>{T.App.__historyFreeze();return T.Game.tastesOpen()&&Object.isFrozen(T.CONFIG.TASTES)&&Object.isFrozen(T.Game.DEX)})()'),true,'原生旅行输入未恢复开放/官方冻结失败');
 const transport=attach(lab,fs.readFileSync(file),{holdout:true,omitLocalPurchase:true,modules:['native-evolution-proof-data.js','cloud-account-epoch.js'],
  probeExpression:"(PCG_NATIVE_NAVIGATION.natureStatus({uid:'bulb',horizon:10}),PCG_NATIVE_NAVIGATION.compatStatus())",
  ready:r=>r?.phase==='complete'});
 const status=lab.runJSON("PCG_NATIVE_NAVIGATION.natureStatus({uid:'bulb',horizon:10})");
 assert(status?.safe&&status.mon?.eligible&&!status.shop,JSON.stringify(lab.runJSON('PCG_NATIVE_NAVIGATION.compatStatus()')));
 console.log(JSON.stringify({sha:lab.sha,transport,...lab.runJSON('('+localScenario.toString()+')('+JSON.stringify(fault)+')')}));
}
async function mutants(file){
 require('../native-evolution-proof-data.js');const C=require('../native-execution-compat.js'),crypto=require('node:crypto');
 const raw=fs.readFileSync(file),sha=crypto.createHash('sha256').update(raw).digest('hex');
 assert.equal(sha,'ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171','只审查实际留出原包');
 const source=raw.toString('utf8'),read=async s=>{let proof;await C.evolutionModules(s,{yielding:false,onNature:p=>proof=p});return proof;};
 const p=await read(source);assert(p,'源本地合同未匹配');
 const taste=p.tastes.feed,changed=taste.replace(/if\((\w+)===([\w$]+)\.h\)return\{no:"hate"\}/,'if($1!==$2.h)return{no:"hate"}');
 assert(changed!==taste&&source.split(taste).length===2);assert.equal(await read(source.replace(taste,changed)),undefined,'反转原生拒绝口味仍授权');
 const draw=p.game.useMystery,changedDraw=draw.replace('"mystery-candy"','"rare-candy"');
 assert(changedDraw!==draw&&source.split(draw).length===2);assert.equal(await read(source.replace(draw,changedDraw)),undefined,'彩虹物品规则变化仍授权');
 const from=source.indexOf('.Cloud=function(){'),to=source.indexOf('return Gi}()',from),cloud=source.slice(from,to),changedCloud=cloud.replace('Me.error?.message!=="moved"','Me.error?.message!=="moved-test"');
 assert(from>0&&to>from&&cloud!==changedCloud);assert(await read(source.slice(0,from)+changedCloud+source.slice(to)),'无关云迁移分支误阻本地性格');
 console.log(JSON.stringify({nativeTasteMutationDenied:true,nativeInventoryMutationDenied:true,unrelatedCloudDoesNotBlock:true,modifiedCodeExecuted:false}));
}
if(require.main===module){const args=process.argv.slice(2);if(args[0]==='--mutants')mutants(args[1]).catch(e=>{console.error(e);process.exitCode=1;});else for(const p of args.filter(x=>x!=='--fault'))run(path.resolve(p),args.includes('--fault'));}

module.exports={localScenario};
