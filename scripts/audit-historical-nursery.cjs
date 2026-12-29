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
if(require.main===module)run(process.argv[2]);module.exports={groups,run};
