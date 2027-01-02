'use strict';
// 只解析本地原包文本，不运行改写样本；只读规则变化必须拒绝，导出排列不是业务规则。
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto'),rules=require('../native-prediction-contract.js');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
async function run(file){
 const source=fs.readFileSync(file,'utf8'),mark='.Adventure={',at=source.indexOf(mark)+mark.length;
 assert.ok(at>=mark.length);const prefix=source.slice(at,at+8192).match(/^(?:[A-Za-z_$][\w$]*:[A-Za-z_$][\w$]*,)+/)[0];
 const entries=prefix.slice(0,-1).split(','),change=fields=>source.slice(0,at)+fields.join(',')+','+source.slice(at+prefix.length);
 const baseline=rules.roadRateSource(source),hab=await rules.habitatSource(source,hash),stage=rules.stageSource(source,true);
 assert.ok(baseline?.capture&&hab&&stage);
 const moduleStart=source.lastIndexOf('function(){const ',source.indexOf('.STAGE_ODDS.slice(0,'));
 assert.ok(moduleStart!==-1);assert.deepEqual(await rules.habitatSource(source.slice(moduleStart),hash),hab);
 const reordered=change(['futureView:futureView',...entries.reverse()]);
 assert.deepEqual(rules.roadRateSource(reordered),baseline);assert.deepEqual(rules.stageSource(reordered,true),stage);assert.deepEqual(await rules.habitatSource(reordered,hash),hab);
 for(const fields of [entries.filter(x=>!x.startsWith('tick:')),[...entries,'tick:unknown'],entries.map(x=>x.startsWith('tick:')?'tick:unknown':x)]){
  const changed=change(fields);assert.equal(rules.roadRateSource(changed),null);assert.equal(rules.stageSource(changed,true),null);
 }
 const modified=source.replace('.fixedRoll("wild",','.fixedRoll("other",');
 assert.notEqual(modified,source);assert.equal(rules.roadRateSource(modified),null);
 return {build:hash(source).slice(0,10),preserved:['capture','rate','stage','habitat'],rejected:['missingTick','duplicateTick','differentTick','changedEncounter']};
}
(async()=>{assert.ok(process.argv[2]);for(const file of process.argv.slice(2))console.log(JSON.stringify(await run(file)));})().catch(e=>{console.error(e);process.exitCode=1;});
