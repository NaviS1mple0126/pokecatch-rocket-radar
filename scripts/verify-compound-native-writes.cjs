'use strict';
// 原生写入口接受四个独立数值变化，拒绝出没/消费/保存规则变化。只执行固定原包的受控数据变换。
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
require('../native-evolution-proof-data.js');require('../native-execution-compat.js');require('../native-prediction-contract.js');
const C=require('../native-padding-contract.js');require('../berry-native.js');
const {fixtureBytes}=require('./berry-source-fixtures.cjs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const fixture={trainer:{id:42,since:1700000000},lastTick:1798000000000,wildN:100,money:100000,items:{'enigma-berry':2},dex:{},seen:{},buffs:{},stats:{},
 pension:{mons:[],eggs:[]},mons:[],team:[],adv:{unlocked:3,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:true,loops:[],runs:0,kept:{},layout:6}};
async function verify(file){
 const raw=fs.readFileSync(file),bytes=fixtureBytes(raw,'berry-native-numbers'),source=bytes.toString(),origin=sha(raw),changed=sha(bytes);
 const staticBerry=await global.PCG_BERRY_NATIVE.adaptiveProof(source),staticQuiet=await C.quietProfile(source);
 assert(staticBerry?.length===10&&staticQuiet===origin.slice(0,10),'未知四参数变化未兼容');
 const negatives=[['XP_SCALE:4','XP_SCALE:0'],['RANK_XP:2','RANK_XP:(1+1)'],['SHINY_RATE:1/4096,','SHINY_RATE:1/0,'],
  ['STAGE_ODDS:[15,80,5]','STAGE_ODDS:[0,80,5]'],['BUFF_TOPUP:5','BUFF_TOPUP:4'],
  ['.healTeam(),','.healTeam(!0),'],['captureRate:45,legendary:','captureRate:44,legendary:'],
  ['.mp-go[data-go]:not([disabled])','.mp-go[data-go]'],['704:2.2','704:15']];
 const refused=[];
 for(const [from,to] of negatives){
  const mutant=source.replace(from,to);assert.notEqual(mutant,source,from);
  assert.equal(await C.quietProfile(mutant),null,from);
  assert.equal(await global.PCG_BERRY_NATIVE.adaptiveProof(mutant),null,from);
  refused.push(from);
 }
 const lab=openHistoricalGame(file,fixture,{fullModules:true,originalBusiness:true,clockFixture:true,berrySourceFixture:'berry-native-numbers'});
 // 确认当前真实 App 页面（无实际 DOM，允许原生渲染因测试无 DOM 失败）。
 lab.runJSON(`(()=>{try{T.App.show('team')}catch(e){if(!(e instanceof TypeError)||!String(e).includes('null'))throw e}T.Game.save();return T.App.current})()`);
 const bridge=attach(lab,bytes,{holdout:false,modules:['save-store.js','berry-native.js','cloud-account-epoch.js','road-shiny.js','encounter-data.js','berries.js','map-actions.js'],
  probeExpression:`(()=>{const n=PCG_NATIVE_NAVIGATION,s=n.read(true);return {quiet:n.roadRuleStatus(true)?.quiet,berry:n.berryCommand(false,{scope:n.liveScope(),revision:s.accountRevision,key:'enigma-berry',amount:2,until:0,stack:false,reserve:1,duration:60})?.ready}})()`,ready:r=>r?.quiet===true&&r.berry===true});
 const result=lab.runJSON(`(()=>{
  const N=PCG_NATIVE_NAVIGATION,G=T.Game,assert=(x,msg)=>{if(!x)throw Error(msg)},focus={tagName:'INPUT'};
  document.activeElement=focus;document.scrollingElement={scrollTop:40};globalThis.scrollY=20;
  const check=()=>assert(T.App.current==='team'&&document.activeElement===focus&&document.scrollingElement.scrollTop===40&&scrollY===20,'页面或焦点变化');
  const pad=ch=>{const p=N.commit(ch,s=>s.wildN===100,s=>s.wildN===100);assert(p.ok,'真实进章失败 '+JSON.stringify(p));check();assert(runtime.savedCopy().adv.chapter===ch&&runtime.savedCopy().wildN===100,'实际进章回执');};
  pad(1);const args={scope:N.liveScope(),revision:N.read(true).accountRevision,key:'enigma-berry',amount:2,until:0,stack:false,reserve:1,duration:60};
  const grant=N.berryCommand(false,args);assert(grant.ready,'未获原生续果授权');
  const bad=N.berryCommand(true,{...args,grant:grant.grant,reserve:0});assert(!bad.called,'错误用果方案');
  const p=N.berryCommand(false,args),r=N.berryCommand(true,{...args,grant:p.grant});assert(r.ok&&G.itemCount('enigma-berry')===1&&runtime.savedCopy().items['enigma-berry']===1,'原生续果回执未确认');
  assert(!N.berryCommand(true,{...args,grant:p.grant}).called,'旧凭证重放');check();pad(2);
  assert(G.itemCount('enigma-berry')===1&&runtime.savedCopy().buffs.dex.until===r.until,'进章覆盖了续果');
  const quiet=N.roadRuleStatus(true);assert(quiet.quiet,'原生静默能力丢失');
  // 只替换测试副本运行配置属性；真实冻结构建若不可改，单元测试另外覆盖配置不匹配。
  const cfg=T.CONFIG,proof=PCG_NATIVE_PADDING_CONTRACT.independentNumbers(raw);
  const live=PCG_NATIVE_PADDING_CONTRACT.independentRuntime(T,proof.values);
  assert(live&&cfg.SHINY_RATE===1/4096&&cfg.XP_SCALE===4&&cfg.UNDERGROUND.RANK_XP===2,'运行配置不是受控未知值');
  return {K:G.S.wildN,page:T.App.current,stock:G.itemCount('enigma-berry'),until:r.until,chapter:runtime.savedCopy().adv.chapter,accepted:2,consumed:1,replay:false,focusStable:true,live};
 })()`);
 return {origin,changed,bridge,staticQuiet,staticBerry:true,refused,...result};
}
(async()=>{for(const file of process.argv.slice(2))console.log(JSON.stringify(await verify(file)));})().catch(e=>{console.error(e.stack);process.exitCode=1});
