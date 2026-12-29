// 从实际 Game 导出按操作追踪 AST 词法依赖。只是审查边界，不授予任何写权限。
// node --expose-internals scripts/audit-historical-nursery.cjs <五份经审核的原包目录>
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {analyze}=require('./audit-read-closures.cjs'),{fixtureTools:{hashes}}=require('./verify-historical-read.cjs');
const groups={readyRead:['eggReady'],seat:['toPension'],retire:['fromPension'],open:['openEgg'],hatch:['hatchEgg'],boost:['feedDittoBerry'],accelerate:['usePensionBerry']};
function run(dir){
 assert(dir);let reference;
 for(const expected of hashes){
  const file=path.join(dir,'app.'+expected.slice(0,10)+'.js'),bytes=fs.readFileSync(file);assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),expected);
  const out=analyze(new TextDecoder('utf-8',{fatal:true}).decode(bytes),groups);reference||=out;
  for(const [operation,r] of Object.entries(out)){
   const outside=r.externalPaths.filter(p=>!p.startsWith('Game.S'));
   console.log(JSON.stringify({sha256:expected,operation,shape:r.shapeDigest,matched443:r.shapeDigest===reference[operation].shapeDigest,localDefinitions:r.nodes,externalPaths:outside.length,
    dynamicOrSideEffects:r.unresolved,grants:r.grants,basis:'AST 根及局部依赖；外部模块实现、动态调用及持久回执未由形状证明；不作授权'}));
  }
 }
}
// 同原生发行号的两个不同构建：重命名可变绑定仍仅是线索，不消除 Cloud、存储或动态提供者边界。
function compareSameRelease(dir){
 const keys=['a01ad7ce1a','ce02d6d06a'],spec={...groups,union:Object.values(groups).flat()};
 const rows=keys.map(k=>{
  const expected=[...hashes].find(h=>h.startsWith(k)),bytes=fs.readFileSync(path.join(dir,'app.'+k+'.js'));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),expected);
  return analyze(new TextDecoder('utf-8',{fatal:true}).decode(bytes),spec,{compareSlots:true});
 });
 for(const key of Object.keys(spec)){
  const [a,b]=rows.map(row=>row[key]);
  console.log(JSON.stringify({operation:key,strict:a.shapeDigest===b.shapeDigest,slotsNormalized:a.slotDiagnostics.digest===b.slotDiagnostics.digest,
   sameSlotInitials:JSON.stringify(a.slotDiagnostics.slots)===JSON.stringify(b.slotDiagnostics.slots),slots:b.slotDiagnostics.slots.length,
   localDefinitions:b.nodes,persistenceExternal:b.externalPaths.filter(p=>p.includes('.Cloud')||p.includes('.SaveWire')||p.includes('.TabLock')||p.includes('localStorage')),
   unresolved:b.unresolved,grants:[],basis:'只比较绑定一致的本地诊断，不证明外部实现、模块可变写者或云行为'}));
 }
}
if(require.main===module)process.argv.includes('--same-release')?compareSameRelease(process.argv[2]):run(process.argv[2]);module.exports={groups,run,compareSameRelease};
