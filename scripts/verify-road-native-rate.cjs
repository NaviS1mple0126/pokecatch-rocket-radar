'use strict';
// 离线证据：当前版本在受控修改基础率时与原生结果的差异；不修改扩展或游戏。
// node --expose-internals scripts/audit-road-base-rate.cjs /path/to/app.*.js
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {PINS,extract,makeClosure,exported,propsData}=require('./verify-road-history.cjs');
const {load,save}=require('../tests/helpers.cjs'),contract=require('../native-prediction-contract.js');
const fragment='SHINY_RATE:1/2048,SHINY_STAT_BONUS:';
function check(file){
 const bytes=fs.readFileSync(file),hash=crypto.createHash('sha256').update(bytes).digest('hex');
 assert.ok(PINS.has(hash),'未知文件：本程序只授权审查明确的历史夹具');const baseline=bytes.toString('utf8');assert.equal(baseline.split(fragment).length,2);
 const results=[];
 for(const [rate,source] of [[1/2048,baseline],[1/4096,baseline.replace(fragment,'SHINY_RATE:1/4096,SHINY_STAT_BONUS:')]]){
  const ast=extract(source),module=ast.modules.get('Game'),adventure=ast.modules.get('Adventure');
  const config=propsData(ast.assignments.get('CONFIG'),['SHINY_RATE']);assert.equal(config.SHINY_RATE,rate);
  const done=exported(module,'shinyDone'),read=exported(module,'shinyRate');
  const doneNode=module.defs.get(read).node,configName=doneNode.body.arguments[1].left.object.name;
  const st=save({trainer:{id:'road-rate-fixture',since:1700000000},wildN:100});
  const saveName=module.props.find(p=>p.key.name==='S').value.body.body[0].argument.name;
  let complete=false;
  const proof=contract.roadRateSource(source);assert.ok(proof);
  const {api}=makeClosure(source,module,{roll:exported(module,'fixedRoll'),rate:read,next:exported(module,'nextWild')},
   {[configName]:config,[done]:()=>complete,[saveName]:st});
  const expressions=[...adventure.defs.values()].flatMap(d=>[...source.slice(d.node.start,d.node.end).matchAll(/([\w$]+)!=null&&([\w$]+)\.fixedRoll\("wild",\1\)<Math\.min\(1,\2\.shinyRate\(([\w$]+)\.regionOf\(([\w$]+)\.chapter\)\.key\)\*\2\.buffMult\("shiny"\)\)/g)]);
  assert.equal(expressions.length,1);const [exp,k,n,story,adv]=expressions[0],form=vm.runInNewContext('('+[k,n,story,adv].join(',')+')=>'+exp,{}, {timeout:200,contextCodeGeneration:{strings:false,wasm:false}});
  // 原生 getter 与 step/tick 部分仅复用真实函数文本,不执行 step/tick 或 nextWild。
  const g={fixedRoll:api.roll,shinyRate:api.rate,nextWild:api.next,shinyDone:Object.defineProperty(()=>complete,'name',{value:done})};
  Object.defineProperty(g,'S',{get:vm.runInNewContext('Object.getOwnPropertyDescriptor({'+proof.rng.save+'},"S").get',{[saveName]:st})});
  const advApi=vm.runInNewContext('({step:'+proof.stage.stepBody+',tick:'+proof.stage.tickBody+'})');
  Object.defineProperty(advApi.step,'name',{value:proof.stage.step});Object.defineProperty(advApi.tick,'name',{value:proof.stage.tick});
  const ns={Game:g,Adventure:advApi,CONFIG:config,STORY:{REGIONS:[{key:'kanto'},{name:'Alola',gen:'VII',color:'#123456'},{name:'Galar',gen:'VIII',color:'#123456'},{name:'Paldea',gen:'IX',color:'#123456'}]}},readback=contract.roadRateRead(ns,proof);
  assert.equal(readback.base,rate);assert.equal(readback.regions.kanto,rate);assert.deepEqual(Object.keys(readback.regions),['kanto']);ns.STORY.REGIONS.push({name:'Future',gen:'X',color:'#123456',open:true});assert.equal(contract.roadRateRead(ns,proof),null);ns.STORY.REGIONS.pop();
  complete=true;assert.equal(contract.roadRateRead(ns,proof).regions.kanto,rate*2);complete=false;
  st.adv.roadRate=readback;
  const pc=load({PCG_SAVE:{read:()=>st}});pc.PCG_NATIVE_NAVIGATION={read:()=>st};const plugin=pc.PCG_ROAD_SHINY.state(100);
  const display=pc.PCG_ACTUAL_ODDS.create(st).at(0).denominator,expected=[],native={fixedRoll:api.roll,shinyRate:api.rate,buffMult:()=>1},region={regionOf:()=>({key:'kanto'})};
  let mismatchedK=0,stale=null,compared=0;
  const observed=new Map(plugin.merged.map(x=>[x.k,x.tier]));
  // 基准相同 K 窗口，比较真实遭遇布尔式；独立走满图鉴/树果四种组合。
  const hi=plugin.merged.at(-1).k;
  for(let K=st.wildN;K<=hi;K++){
   let tier=-1;for(const [isDone,berry,degree] of [[false,1,0],[false,2,1],[true,1,1],[true,2,2]]){
    complete=isDone;native.buffMult=()=>berry;assert.equal(api.rate('kanto'),Math.min(1,rate*(isDone?2:1)));
    if(form(K,native,region,{chapter:0})&&(tier===-1||degree<tier))tier=degree;compared++;
   }
   if(tier!==-1)expected.push({K,tier});const current=observed.get(K)??-1;
   if(tier!==current){mismatchedK++;if(current>=0&&tier<0&&!stale)stale={K,oldTier:current,newTier:tier};}
  }
  assert.equal(mismatchedK,0);assert.equal(display,1/rate);assert.ok(contract.roadRng(source,true));
  const wrong=proof.rng.rate.replace('?2:1','?3:1');assert.equal(contract.roadRateSource(source.replace(proof.rng.rate,wrong)),null);
  assert.equal(contract.roadRateSource(source.replace(/\.fixedRoll\("wild",[\w$]+\)<Math\.min\(1,/,m=>m.replace('<Math','>=Math'))),null);
  config.SHINY_RATE*=2;assert.equal(contract.roadRateRead(ns,proof),null);config.SHINY_RATE=rate;
  assert.equal(st.wildN,100);results.push({rate:1/rate,window:[st.wildN,hi],nativeOutcomeChecks:compared,nativeHits:expected.length,pluginHits:observed.size,mismatchedK,staleTarget:stale,pluginDisplayDenominator:display,sourceContractAccepted:!!contract.roadRateSource(source),nativeRateRead:true,ruleNegativeCases:3});
 }
 return {build:hash,results};
}
if(require.main===module){assert.ok(process.argv.length>2);for(const file of process.argv.slice(2))console.log(JSON.stringify(check(file)));}
