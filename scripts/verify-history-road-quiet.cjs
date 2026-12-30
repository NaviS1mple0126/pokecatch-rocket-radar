// 原生 Game/Adventure 与静默普通进图合同的独立回放，使用合成存档；无真实 UI/联网。
// 原生页面刷新函数在 VM 只核验身份，页面交互由 Chrome 专项验收。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame,roadQuietHoldoutSource}=require('./historical-game-harness.cjs');
const P=require('../native-prediction-contract.js'),C=require('../native-padding-contract.js');
const seed={v:2,trainer:{id:42,since:1700000000,name:'synthetic-road-quiet'},lastTick:1700000000000,
 stats:{battles:100},wildN:100,mons:[{id:10,uid:'starter',level:60,xp:0,rank:0,reg:'kanto',shiny:false}],team:['starter'],road:['starter'],items:{},money:100000,dex:{},seen:{},pension:{mons:[{mon:{id:132,uid:'quiet-resident',level:53,xp:0,rank:0,reg:'kanto',shiny:false},candy:10000}],eggs:[]},under:{slots:[],used:{},sent:3},adv:{chapter:0,unlocked:3,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:true,loops:[],runs:0,kept:{},layout:6}};
async function verify(file,holdout){
 const original=fs.readFileSync(file,'utf8'),src=holdout?roadQuietHoldoutSource(original):original;
 const hash=require('node:crypto').createHash('sha256').update(src).digest('hex');
 const scoped=C.scoped(src);assert(scoped);
 const projected=await C.quietProfile(src,scoped);
 const cosmetic=await C.cosmeticProfile(src);
 assert(projected||cosmetic);if(holdout){assert(projected);assert.equal(cosmetic,null);assert(!hash.startsWith(projected));}

 const lab=openHistoricalGame(file,seed,{roadQuietHoldout:holdout,originalBusiness:true,fullModules:true,clockFixture:true,modules:['native-execution-compat.js','native-prediction-contract.js','native-padding-contract.js']});
 const proof=C.quietProof(src);assert(proof);
 const result=lab.runJSON(`(()=>{
  const C=PCG_NATIVE_PADDING_CONTRACT,scope=s=>s.trainer.since+':'+s.trainer.id+'|all';
  const stage=PCG_NATIVE_PREDICTION_CONTRACT;
  const weights=stage.readStage(T.CONFIG,stage.stageSource(raw));if(!weights)throw Error('原生家族阶段数据未知');
  const proof={...C.quietProof(raw),extraPages:${!!projected}};if(!C.quietRuntime(T,proof))throw Error('原生运行函数证据不符');
  const G=T.Game,A=T.Adventure,rows=[],newPages=['achievements','pension','underground'];
  // 惰性 DOM 无真正页面。使用原生 App.show 的真实 current；仅接受已知缺 DOM 错误。
  const focus={tagName:'INPUT'};globalThis.document={prerendering:false,activeElement:focus,scrollingElement:{scrollTop:77}};globalThis.scrollY=15;
  const go=ch=>C.quietEnter(T,{save:G.S,adv:A.state},{chapter:ch,entryK:G.S.wildN,scope:scope(G.S)},scope,()=>false);
  const protectedState=s=>JSON.stringify([s.pension,s.under,s.money,s.items,s.team,s.link,s.mons.map(m=>[m.uid,m.id,m.level,m.rank,m.shiny])]);
  for(const page of ['team',...(proof.extraPages?newPages:[])]){
   let paintUnavailable=false;try{T.App.show(page);}catch(e){if(!(e instanceof TypeError)||!String(e).includes('null'))throw e;paintUnavailable=true;}
   if(T.App.current!==page||!C.quietRuntime(T,proof))throw Error('未切换到已核实的真实原生页面 '+page);
   if(newPages.includes(page)&&C.quietRuntime(T,{...proof,extraPages:false}))throw Error('旧合同不应许可新页面');
   // 先让原生保存规范化本页自己的初始数据；实际进章不得变化这些业务状态。
   G.save();const stable=protectedState(G.S);
   if(stable!==protectedState(runtime.savedCopy()))throw Error('原生保护字段基线回执不一致 '+page);
   for(const ch of [1,1,2]){
    const s=G.S,entry=s.wildN,before=s.adv.chapter,native=go(ch),ok=native?.quiet===true&&T.App.current===page&&document.activeElement===focus,receipt=C.receipt(T,s,ch,entry,scope);
    const intact=stable===protectedState(G.S)&&stable===protectedState(runtime.savedCopy());
    rows.push({page,from:before,to:ch,ok,receipt,intact,paintUnavailable,liveK:G.S.wildN,persistedK:runtime.savedCopy().wildN,liveNode:G.S.adv.node,persistedNode:runtime.savedCopy().adv.node});
    if(!ok||!receipt||!intact||G.S.wildN!==entry||runtime.savedCopy().wildN!==entry)throw Error('原生本地实际回执不符 '+JSON.stringify(rows.at(-1)));
   }
  }
  const original=T.App.show;T.App.show=function replacement(){};const replaced=C.quietRuntime(T,proof);T.App.show=original;
  const before=G.S.wildN;runtime.clock.saveDenied=true;const failed=go(0);if(failed?.called!==true||failed.quiet||failed.save!==null)throw Error('不确定写入没有停止');const failReceipt=C.receipt(T,G.S,0,before,scope);runtime.clock.saveDenied=false;
  const current=T.CONFIG.STAGE_ODDS;T.CONFIG.STAGE_ODDS=[0,80,5];const invalidStage=C.quietRuntime(T,proof);T.CONFIG.STAGE_ODDS=current;
  return {runtime:true,weights,rows,replaced,failReceipt,invalidStage,page:T.App.current};
 })()`);
 assert.equal(result.replaced,false);
 assert.deepEqual(result.weights,holdout?[15,80,5]:[70,25,5]);if(holdout)assert.equal(result.invalidStage,false);assert.equal(result.failReceipt,false);
 for(const [a,b] of [['.mp-go[data-go]:not([disabled])','.mp-go[data-go]'],['.dataset.go==="L"?',' .dataset.go==="L"?']])
  assert.equal(C.quietProof(fs.readFileSync(file,'utf8').replace(a,b)),null);
 const negatives=[
  [',TAX:.25,',',TAX:(globalThis.unsafe=1),'],
  ['.mp-go[data-go]:not([disabled])','.mp-go[data-go]'],
  ['.healTeam(),','.healTeam(!0),'],
  [',flavor:"Pokédex – texte de vérification.",learn:',',flavor:("new"+"value"),learn:'],
  ['captureRate:45,legendary:', 'captureRate:44,legendary:'],
  ['FLAT:[30000,120000,400000]', 'FLAT:[30000,(Math.random()),400000]'],
  ['MARKET:{OPEN:!1', 'MARKET:{OPEN:!0'],
  ['rocketQuietHoldoutChapter<0', 'rocketQuietHoldoutChapter<1'],
  [scoped.Game.save.tail.slice(0,scoped.Game.save.tail.indexOf('{')+1), scoped.Game.save.tail.slice(0,scoped.Game.save.tail.indexOf('{')+1)+'return;'],
  ['.kind==="wild"&&Number.isInteger(', '.kind==="arena"&&Number.isInteger('],
  ['STAGE_ODDS:[15,80,5]', 'STAGE_ODDS:[0,80,5]'],
  ['STAGE_ODDS:[15,80,5]', 'STAGE_ODDS:[15,80]'],
  ['STAGE_ODDS:[15,80,5]', 'STAGE_ODDS:[15,-80,5]'],
  ['STAGE_ODDS:[15,80,5]', 'STAGE_ODDS:[15,80.0,NaN]'],
  ['STAGE_ODDS:[15,80,5]', 'STAGE_ODDS:[15,80,1000001]'],
  ['STAGE_ODDS:[15,80,5]', 'STAGE_ODDS:[15,80,Math.random()]'],
  ['.STAGE_ODDS.slice(0,', '.STAGE_ODDS.slice(1,']
 ];
 const blocked=[];
 if(holdout)for(const [a,b] of negatives){
  const changed=src.replace(a,b);assert.notEqual(changed,src);assert.equal(await C.quietProfile(changed),null,a);blocked.push(a);
 }
 return {file:require('node:path').basename(file),baseline:lab.sha,actualSha:hash,holdout,cosmetic,projected,blocked,...result};
}
(async()=>{for(const f of process.argv.slice(2)){const base=await verify(f,false);console.log(JSON.stringify(base));if(base.projected)console.log(JSON.stringify(await verify(f,true)));}})().catch(e=>{console.error(e);process.exitCode=1;});
