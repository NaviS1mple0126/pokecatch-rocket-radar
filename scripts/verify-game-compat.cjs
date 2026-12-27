'use strict';
// Optional maintainer audit. Provide the original, already-downloaded bundles as arguments.
// Nothing is downloaded or executed from them. Known originals are checked against FULL digests.
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:crypto.webcrypto});
require('../nursery-target-prediction.js');
const known=['c66a5bfb2905558a9461b7262ca97c0689b6693031aa5c8d346c11de140b5734','9cd34683c1bceb74f19f53de068e52e0629d502dc4a2f80499b1b9dacac8727b'];
if(!process.argv[2])throw Error('请提供本机已下载的已核实原生 bundle 文件路径');
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
(async()=>{for(const file of process.argv.slice(2)){
 const bytes=fs.readFileSync(file),sum=digest(bytes),version=sum.slice(0,10);assert.ok(known.includes(sum),'不是已核实的完整原生构建');
 const original=bytes.toString('utf8');const inputs=[
  ['原版',original,[]],['无关更新',original+'\n/* unrelated ui */',[]],
  ['亲代选择规则变更',original.replace(/\.roll\(0\)\*([\w$]+)\.length\)\]\.mon/,(s)=>s.replace('.roll(0)','.roll(3)')),['egg']],
  ['普通挂单撮合变化',original.replace('.tf??','.tChanged??'),['trade','timing','withdraw']],
  ['付费撤单规则变化',original.replace('"world-withdraw"','"world-withdraw-altered"'),['withdraw']],
  ['新单创建变化',original.replace('.SHINY_TICK_FIRST','.SHINY_TICK_ALTERED'),['timing']],
  ['经验糖系数变化',original.replace('EXP_CANDY_MULT:.6','EXP_CANDY_MULT:.7'),['candy']],
  ['原生神奇糖调用变化',original.replace('==="rare-candy"){','==="altered-candy"){'),['candy']]
 ];
 if(version==='9cd34683c1')inputs.push(['锁闪规则变化',original.replace('SHINY_LOCK:[490]','SHINY_LOCK:[490,1]'),['egg']]);
 for(const [title,s,blocked] of inputs){if(title!=='原版')assert.notEqual(s,original,'审查锚点未命中: '+title);
  const b=Buffer.from(s),real=digest(b).slice(0,10),caps=await globalThis.PCG_GAME_COMPAT.inspect(b,real);
  for(const k of ['egg','trade','timing','withdraw','candy'])assert.equal(caps[k],blocked.includes(k)?null:version,version+' '+title+' '+k);
  console.log(version,title,blocked.length?'已暂停 '+blocked.join(','):'五项能力均核实');
 }
}})().catch(e=>{console.error(e.message);process.exitCode=1;});
