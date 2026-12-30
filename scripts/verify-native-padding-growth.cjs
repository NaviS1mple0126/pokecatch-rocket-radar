'use strict';
// 原生垫步通过真实生产 MAIN 桥；喂糖/口味方块直接调用玩家原生入口。无真实账号。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),R=process.cwd(),{openHistoricalGame}=require(path.join(R,'scripts/historical-game-harness.cjs')),{attach}=require(path.join(R,'scripts/historical-bridge-harness.cjs')),{fixture}=require(path.join(R,'scripts/verify-historical-nursery.cjs'));
function scenario(){
 const B=PCG_NATIVE_NAVIGATION,G=T.Game,uid='bulb',assert=(v,m)=>{if(!v)throw Error(m)},scope=s=>s.trainer.since+':'+s.trainer.id+'|all',mon=()=>G.getMon(uid);
 const focus={tagName:'INPUT'},scroll=45;document.activeElement=focus;document.scrollingElement={scrollTop:scroll};globalThis.scrollY=25;
 const item=T.TASTES.ITEM.atk,projection=s=>{const m=s.mons.find(v=>v.uid===uid);return [m.id,m.uid,m.level,m.xp,m.td??0,m.taste??null,s.items['rare-candy']||0,s.items[item]||0];},equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const rows=[];
 for(const [page,consume] of [['team','candy'],['pension','flavor'],['bloc','flavor']]){
  // 复原真实初始存档，以游戏实际地区进度打开口味规则；不替换原生方法或消耗凭证。
  runtime.restore(save);const s=G.S;s.adv.unlocked=T.STORY.firstChapterOf('unova')+1;const m=mon();
  m.td=7;m.taste={h:'def',up:{atk:24},sw:{},n:0};s.items[item]=2;G.save();
  let paintUnavailable=false;try{T.App.show(page)}catch(e){if(!(e instanceof TypeError)||!(String(e).includes('null')||page==='bloc'&&String(e).includes('is not a function')))throw e;paintUnavailable=true;}
  assert(T.App.current===page,'真实 App.current 不符 '+page);
  if(page==='bloc')assert(T.Screens.bloc.playing()===false,'原生方块当前有动画');
  const checkPage=()=>assert(T.App.current===page&&document.activeElement===focus&&document.scrollingElement.scrollTop===scroll&&globalThis.scrollY===25,'页面/焦点被抢占');
  const pad=()=>{const before=G.S.wildN,plan=B.commit(1,f=>f.wildN===before,f=>f.wildN===before,'opening');
   assert(plan.ok===true,'真实垫步桥拒绝 '+page+' '+JSON.stringify(plan));const after=runtime.savedCopy();
   assert(after.wildN===before&&after.adv.chapter===1&&after.adv.node===0&&G.S.wildN===before,'K/章节/落点存档不符');
   checkPage();return before;};
  const first=pad(),before=projection(G.S);
  const got=consume==='candy'?G.useItem(uid,'rare-candy'):G.feedTaste(uid,'atk');
  assert(got,'原生喂食入口拒绝 '+page+' '+JSON.stringify({before,opened:G.tastesOpen()}));const after=projection(G.S);
  assert(equal(after,projection(runtime.savedCopy()))&&after[1]===before[1]&&after[0]===before[0],'实存档消费回读');
  if(consume==='candy')assert(after[2]===before[2]+1&&after[6]===before[6]-1&&after[7]===before[7],'糖果原生账目');
  else assert(after[5].up.atk===25&&after[7]===before[7]-1&&after[6]===before[6],'口味方块原生账目');
  checkPage();const next=pad();assert(first===next&&equal(after,projection(G.S))&&equal(after,projection(runtime.savedCopy())),'第二次垫步改了养成回执');
  // 真原生保存故障：已调用但桥必须报未确认，不重发。恢复前下一请求不执行。
  runtime.clock.saveDenied=true;const failed=B.commit(1,()=>true,()=>true,'opening');assert(failed.clicked===true&&!failed.ok,'失败回执没有停下 '+JSON.stringify(failed));
  const again=B.commit(1,()=>true,()=>true,'opening');assert(!again.clicked,'保存失败还在重发');runtime.clock.saveDenied=false;
  checkPage();rows.push({page,consume,first,next,before,after,paintUnavailable,failed:failed.clicked&&!failed.ok,replayCalled:again.clicked});
 }
 return rows;
}
for(const file of process.argv.slice(2)){
 const f=fixture();f.mons[1].id=6;f.mons[1].level=20;f.items['rare-candy']=3;
 const lab=openHistoricalGame(file,f,{fullModules:true,originalBusiness:true,clockFixture:true});
 assert(lab.runJSON('(()=>{T.STORY.REGIONS.find(r=>r.key==="unova").open=true;T.Game.S.adv.unlocked=T.STORY.firstChapterOf("unova")+1;return T.Game.tastesOpen()})()'));
 const t=attach(lab,fs.readFileSync(file),{holdout:false,modules:['encounter-data.js','save-store.js','road-shiny.js','berries.js','map-actions.js'],probeExpression:'PCG_NATIVE_NAVIGATION.read(true)?.adv.paddingRuleVerified||false',ready:r=>r===true});
 console.log(JSON.stringify({sha:lab.sha,transport:t,rows:lab.runJSON('('+scenario.toString()+')()')}));
}
