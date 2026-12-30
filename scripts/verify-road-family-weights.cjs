'use strict';
// 四份 hash 固定的官方原包，纯本地合成账户；独立原生闭包作 oracle。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {fixture,env,attach,modules}=require('./verify-historical-road-runtime.cjs');
const {openHistoricalGame}=require('./historical-game-harness.cjs');
const P=require('../native-prediction-contract.js');
function trial(){
 const nav=PCG_NATIVE_NAVIGATION,g=T.Game,ad=T.Adventure,cfg=T.CONFIG;
 const read=()=>nav.read(true),now=1800000000000,stage=()=>PCG_ENCOUNTERS.create(read(),now);
 const before=JSON.stringify(g.S),original=cfg.STAGE_ODDS.slice(),ruleProfile=globalThis.stageProfile;
 const checks=[],safe=()=>{if(before!==JSON.stringify(g.S))throw Error('预测改动了原生存档');};
 for(const weights of [original,[15,80,5],[1,0,0]]){
  cfg.STAGE_ODDS=weights;const e=stage(),n=e.nodes(91).find(n=>n.name==='Route 14');let landed;
  for(let k=125;k<2125;k++){const r=e.predict(n,91,k);if(r?.id===704){landed={k,r};break;}}
  if(!landed)throw Error('未定位合成路线上固定 K 的黏黏宝');const {k,r}=landed,chain=ad.__familyChain(r.id,r.level,91),
   native=ad.__familyOdds(chain).filter(x=>x.p>0),actual=r.candidates;
  if(native.length!==actual.length||native.some((x,i)=>x.id!==actual[i].id||Math.abs(x.p-actual[i].probability)>1e-12))throw Error(JSON.stringify({native,actual,weights,k}));
  if(checks.length&&k!==checks[0].k)throw Error('原 K 被改变');checks.push({weights,k,level:r.level,chain,native,actual,cache:e.cacheKey().slice(0,95)});safe();
 }
 cfg.STAGE_ODDS=[4,-1,9];const bad=stage(),route=bad.nodes(91).find(n=>n.name==='Route 14');
 const refused=bad.predict(route,91,checks[0].k)===null,any=bad.nodes(0).some(node=>bad.predict(node,0,checks[0].k)?.candidates?.length===1);
 cfg.STAGE_ODDS=original;safe();
 if(!refused||!any)throw Error('异常权重未局部降级');return {ruleProfile,checks,invalidOnlyAffected:refused&&any,gameSaveUnchanged:true};
}
const root=path.join(__dirname,'..');
for(const name of ['a01ad7ce1a','a1d85fb417','a8d6877e98','ce02d6d06a']){
 const file=path.join(process.argv[2],`app.${name}.js`),s=fs.readFileSync(file,'utf8');
 const modified=s.replace('STAGE_ODDS:[70,25,5]','STAGE_ODDS:[15,80,5]');assert.notEqual(modified,s);
 assert.equal(P.stageSource(modified),'ordinary-family-stage-v1');
 assert.equal(P.stageSource(s.replace('.STAGE_ODDS.slice(0,','.STAGE_ODDS.slice(1,')),null);
 const lab=openHistoricalGame(file,fixture(),{fullModules:true,originalBusiness:true,roadFamilyProbe:true,modules});
 lab.runJSON('('+env.toString()+')()');
 // 只为历史 VM 提供经过本工具独立验证的静态合同；未测试在线 Cache Storage 的供给。
 lab.runJSON(`(()=>{const profile=globalThis.stageProfile=${JSON.stringify(P.stageSource(s))};if(!profile||!PCG_NATIVE_PREDICTION_CONTRACT.boundStage(T.Adventure,${JSON.stringify(P.stageSource(s,true))}))throw Error("原生导出与阶段规则不一致");globalThis.PCG_GAME_COMPAT={bind:(url,n)=>Object.assign(()=>null,{roadStage:()=>PCG_NATIVE_PREDICTION_CONTRACT.readStage(n.CONFIG,profile)})};return true})()`);
 for(const f of ['navigation-main.js','navigation-bridge.js'])lab.runJSON(`(()=>{(0,eval)(${JSON.stringify(fs.readFileSync(path.join(root,f),'utf8'))});return true;})()`);
 lab.runJSON('('+attach.toString()+')()');console.log(JSON.stringify({build:name,sha256:lab.sha,...lab.runJSON('('+trial.toString()+')()')}));
}
