// 原生历史性格消费/对战塔按钮本地回执：完整固定 SHA，真实 MAIN，合成存档故障。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const {openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-nursery.cjs');
function scenario(expectFixed){
 const check=(v,m)=>{if(!v)throw Error(m)},b=PCG_NATIVE_NAVIGATION,g=T.Game,P=PCG_NATURE_PLANNER,uid='bulb',read=()=>b.natureStatus({uid,horizon:10});
 const base=JSON.parse(save),m=base.mons.find(x=>x.uid===uid);
 const rows={};
 for(const kind of ['rainbow','flavor','purchase'])for(const fault of ['success','packedFallback','denied','held']){
  runtime.restore(JSON.stringify(base));g.S.adv.unlocked=T.STORY.firstChapterOf('unova')+1;
  T.App.show('tower');const mon=g.getMon(uid);mon.td=0;mon.taste=null;
  if(kind!=='rainbow'){mon.td=7;mon.taste={h:'def',up:{atk:24},sw:{},n:0};g.S.items[P.ITEM.atk]=kind==='purchase'?0:2;}
  g.S.tower.bp=200;g.S.tower.eggs=[];
  g.save();const oldSaved=runtime.savedCopy(),snap=read(),target=kind==='rainbow'?P.natureOf(snap.forecast[0].taste):{up:'atk',dn:'def'};
  const cfg={scope:snap.scope,uid,enabled:true,target:{up:target.up,dn:target.dn,td:kind==='rainbow'?1:7,...(kind==='rainbow'?{}:{boost:.2})},
   allowRainbow:kind==='rainbow',allowFlavor:true,maxRainbow:kind==='rainbow'?1:0,maxFlavor:kind==='rainbow'?25:1,reserveRainbow:0,reserveFlavor:0,spentRainbow:0,spentFlavor:0,
   ...(kind==='purchase'?{purchaseCaps:{[P.ITEM.atk]:1}}:{})};
  const plan=P.plan(cfg,snap,{now:snap.observedAt}),arm=b.natureArm(cfg);
  check(plan.kind===kind&&arm.ok,'原生授权未命中 '+JSON.stringify({kind,plan,arm}));
  const before={savedAt:g.savedAt,stock:snap.stock,td:snap.mon.td,taste:snap.mon.taste,bp:g.S.tower.bp};
  if(fault==='denied')runtime.clock.saveDenied=true;if(fault==='packedFallback')runtime.clock.saveFailuresLeft=1;
  if(fault==='held')g.holdSave(true);
  const a=b.natureAct(plan.intent,arm.grant),live={savedAt:g.savedAt,saveFailed:g.saveFailed,stock:Object.fromEntries(P.ITEMS.map(x=>[x,g.itemCount(x)])),td:g.getMon(uid).td,taste:g.getMon(uid).taste,bp:g.S.tower.bp};
  const saved=runtime.savedCopy(),packed=JSON.parse(runtime.getSaveRaw(T.CONFIG.SAVE_KEY))?.fmt===2,sm=saved.mons.find(x=>x.uid===uid),disk={stock:Object.fromEntries(P.ITEMS.map(x=>[x,saved.items?.[x]??0])),td:sm.td??0,taste:sm.taste??null,bp:saved.tower.bp};
  const again=b.natureAct(plan.intent,arm.grant);
  runtime.clock.saveDenied=false;runtime.clock.saveFailuresLeft=0;if(fault==='held')g.holdSave(false);
  g.load();const restored={td:g.getMon(uid).td??0,taste:g.getMon(uid).taste??null,bp:g.S.tower.bp,stock:Object.fromEntries(P.ITEMS.map(x=>[x,g.itemCount(x)]))};
  check(JSON.stringify(restored)===JSON.stringify({td:disk.td,taste:disk.taste,bp:disk.bp,stock:disk.stock}),'原生重新载入不同');
  if(fault==='success'||fault==='packedFallback'){if(fault==='packedFallback')check(packed,'原生打包回退未发生');check(live.savedAt===before.savedAt,'真实同毫秒回执未覆盖');check(a.called&&a.ok&&!again.called&&JSON.stringify({stock:live.stock,td:live.td,taste:live.taste,bp:live.bp})===JSON.stringify(disk),'真实成功回执失败 '+JSON.stringify(a))}
  else{
   check(a.called&&live.savedAt===before.savedAt&&JSON.stringify(saved)===JSON.stringify(oldSaved)&&!again.called,'故障输入未命中');
   check(expectFixed?!a.ok:a.ok,'错误本地回执 '+kind+fault+JSON.stringify(a));
  }
  rows[kind+'-'+fault]={before,live,disk,restored,packed,reply:{called:a.called,ok:a.ok,reason:a.reason??null},replayCalled:again.called};
 }
 return {build,rows,scope:'真实已登记游戏及真实 MAIN/塔原生 render 按钮；合成存储写失败/保持，不操作账户或云'};
}
function run(file,expectFixed){
 const f=fixture();f.mons[1].td=0;f.mons[1].taste=null;f.items['mystery-candy']=2;for(const x of ['spicy','dry','sour','sweet','bitter'])f.items['taste-'+x]=40;f.tower={bp:200,eggs:[]};
 const lab=openHistoricalGame(file,f,{fullModules:true,originalBusiness:true,clockFixture:true,modules:['scripts/historical-nature-dom.js','nature-planner.js','nature-forecast.js','nature-native.js']});
 assert(!lab.sha.startsWith('ce02'));assert(lab.runJSON('(()=>{T.STORY.REGIONS.find(r=>r.key==="unova").open=true;T.Game.S.adv.unlocked=T.STORY.firstChapterOf("unova")+1;return T.Game.tastesOpen()})()'));
 const transport=attach(lab,fs.readFileSync(file),{holdout:false,probeExpression:"PCG_NATIVE_NAVIGATION.natureStatus({uid:'bulb',horizon:10})",ready:r=>r?.safe===true});
 lab.runJSON('(natureDOM.activate(),true)');console.log(JSON.stringify({sha:lab.sha,transport,...lab.runJSON('('+scenario.toString()+')('+JSON.stringify(expectFixed)+')')}));
}
if(require.main===module){const args=process.argv.slice(2),before=args[0]==='--before';for(const p of before?args.slice(1):args)run(path.resolve(p),!before);}
