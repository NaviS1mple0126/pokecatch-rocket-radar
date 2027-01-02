'use strict';
// 真实原包的未领取礼物地图，使用原生 chooseGift 模拟测试者手动领取；生产垫步不调用领取。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const file=process.argv[2],lab=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,clockFixture:true,randomSeed:20270102});
const modules=['data.js','catch-data.js','prevoLevel.js','habitats.js','encounter-data.js','save-store.js','road-shiny.js','encounters.js','routing.js','berries.js','actual-odds.js','padding-strategy.js','tracking-padding.js','tracking-controller.js','tracking-recovery.js','tracking.js','shiny-inventory.js','capture-outcome.js','map-actions.js'];
attach(lab,fs.readFileSync(file),{holdout:false,modules,probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION;return {...n.roadRuleStatus(true),rate:n.read(true)?.adv?.roadRate,habitat:n.read(true)?.adv?.habitatStamp}})()',ready:r=>r?.verified&&r?.quiet&&r?.rate?.base&&r?.habitat?.verified});
const result=lab.runJSON(`(()=>{
 const G=T.Game,N=PCG_NATIVE_NAVIGATION,S=PCG_PADDING_STRATEGY,P=PCG_NATIVE_PREDICTION_CONTRACT,must=(v,m)=>{if(!v)throw Error(m)};
 T.STORY.REGIONS.forEach(r=>{if(r.key)r.open=true});G.S.adv.unlocked=83;
 const check=(policy='opening')=>{const read=N.read(true),engine=PCG_ENCOUNTERS.create(read,G.now()),meter=S.create();return {blocked:read.adv.paddingChoiceBlocked[policy],available:S.available(read,engine,48,new Set(),policy),fastest:meter.fastest(read,engine,new Set(),1000,50,policy).chapter,normal:S.available(read,engine,49,new Set(),policy)}};
 const beforeState=JSON.stringify(G.S),before=check(),grassBefore=check('grass'),itemsBefore=check('items');
 must(!before.available&&before.blocked.includes(48)&&before.fastest!==48&&before.normal,'未领初始伙伴章被速度前草评分放行');
 must(!grassBefore.available&&!itemsBefore.available,'全草/道具未排除阻断入口');must(!before.blocked.includes(1)&&grassBefore.blocked.includes(1),'草段后礼物不应误阻断合法前草');must(JSON.stringify(G.S)===beforeState,'预测写存档');
 const original=G.S.adv.gifts;G.S.adv.gifts=null;const unknown=P.roadPaddingChoiceBlocked(T,G.S);G.S.adv.gifts=original;
 must(unknown.opening.includes(48)&&!unknown.opening.includes(49),'未知礼物状态错误放行或误伤普通章');
 must(T.Adventure.setChapter(48),'不能生成原生地图');const node=G.S.adv.nodes[0];must(node.type==='gift'&&node.gift.key==='starter-sinnoh','真实原生首节点不是未领取神奥礼物');
 const k=G.S.wildN,trace=T.Adventure.step();must(trace.some(e=>e.type==='gift')&&G.S.adv.pending?.type==='gift'&&G.S.wildN===k,'礼物并非真实阻断');
 // 原生当前已停在等待领取的节点：实际生产垫步控制器只报告等待，不重开、不处理礼物。
 const pendingFrame=N.read(true),hit=PCG_ROAD_SHINY.scan(pendingFrame,100).merged.find(x=>x.gap>600&&x.tier===0);
 must(hit,'没有实际远期闪点');const scope=PCG_BERRIES.scope(pendingFrame),target={id:25,K:k+hit.gap,tier:hit.tier,scope,safe:true,manual:true,lastBase:k,origin:PCG_TRACKING_CONTROLLER.anchor(pendingFrame),entries:[k+hit.gap-2],chId:49,probability:1};
 const gameBefore=JSON.stringify(G.S),controller=PCG_TRACKING_PADDING.create({getTrack:()=>target,enabled:()=>true,settings:()=>({mode:'speed',cutoff:'opening'}),read:()=>N.read(),compatible:v=>v?.adv?.paddingRuleVerified===true,clock:()=>10000,lead:()=>5,busy:()=>false,lock:()=>true,changed:()=>{throw Error('礼物等待不应提交地图')}});
 controller.pulse();must(/礼物或兑换选择待手动处理/.test(controller.message)&&JSON.stringify(G.S)===gameBefore,'礼物待选择时未安全等待 '+controller.message);controller.cancel();
 // 明确的合成测试手动领取，与生产垫步无关。之后原生重开应消除首节点。
 must(T.Adventure.chooseGift(387)&&G.S.adv.gifts['starter-sinnoh']===387,'实际手动领取未成功');
 const after=check();must(after.available&&!after.blocked.includes(48)&&after.normal,'领取后前草未恢复可用');
 must(T.Adventure.setChapter(48)&&G.S.adv.nodes[0]?.type!=='gift','已领取后原生仍生成首礼物');must(G.S.wildN===k,'领取或重开误改变野遇K');
 return {before,grassBefore,itemsBefore,unknown,actualGift:{key:node.gift.key,type:node.type,pending:true,K:k},manualClaimed:G.S.adv.gifts['starter-sinnoh'],after,actualFirstAfter:G.S.adv.nodes[0]?.type,saveWasReadOnly:true,pendingControllerWait:true};
})()`);
console.log(JSON.stringify({sha:lab.sha,result}));
