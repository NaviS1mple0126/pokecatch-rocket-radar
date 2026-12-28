'use strict';
// Optional maintainer audit. Provide the original, already-downloaded bundles as arguments.
// Nothing is downloaded or executed from them. Known originals are checked against FULL digests.
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:crypto.webcrypto});
require('../native-prediction-contract.js');require('../native-padding-contract.js');require('../native-trade-contract.js');require('../nursery-target-prediction.js');
const known=['c66a5bfb2905558a9461b7262ca97c0689b6693031aa5c8d346c11de140b5734','9cd34683c1bceb74f19f53de068e52e0629d502dc4a2f80499b1b9dacac8727b','cd5ebdd3b78b6384e06f3e8f38a896509d54ea5cdfa9539d42524a17f7c6ebba','60316f0bbbfb54a4055c3838bc220d561f2c3987e4f12ed3c17f07c5f5166fc9','443c0fff1a1908f1772dc05aaa6326f829a222e74a880a937e21078b7fc48682','a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4','a8d6877e98abb0276c9a0520c0fdcd29f847709432fad74938eeda8596b06623'];
if(!process.argv[2])throw Error('请提供本机已下载的已核实原生 bundle 文件路径');
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
(async()=>{for(const file of process.argv.slice(2)){
 const bytes=fs.readFileSync(file),sum=digest(bytes),version=sum.slice(0,10);assert.ok(known.includes(sum),'不是已核实的完整原生构建');
 const modern=version!=='c66a5bfb29',keys=['egg','trade','timing','withdraw','candy',...(modern?['padding','growth','nature','evolution']:[])];
 const original=bytes.toString('utf8');const inputs=[
  ['原版',original,[]],['无关更新',original+'\n/* unrelated ui */',[]],
  ['亲代选择规则变更',original.replace(/\.roll\(0\)\*([\w$]+)\.length\)\]\.mon/,(s)=>s.replace('.roll(0)','.roll(3)')),['egg']],
  ['普通挂单撮合变化',original.replace('.tf??','.tChanged??'),['trade','timing','withdraw']],
  ['付费撤单规则变化',original.replace('"world-withdraw"','"world-withdraw-altered"'),['withdraw']],
  ['新单创建变化',original.replace('.SHINY_TICK_FIRST','.SHINY_TICK_ALTERED'),['timing']],
  ['经验糖系数变化',original.replace('EXP_CANDY_MULT:.6','EXP_CANDY_MULT:.7'),['candy','growth']],
  ['原生神奇糖调用变化',original.replace('==="rare-candy"){','==="altered-candy"){'),['candy','growth']]
 ];
 if(modern)inputs.push(
  ['锁闪规则变化',original.replace('SHINY_LOCK:[490]','SHINY_LOCK:[490,1]'),['egg']],
  ['垫步野遇回退规则变化',original.replace('wk+1','wk+2'),['padding']],
  ['性格口味上限变化',original.replace('TASTES:{MAX:25','TASTES:{MAX:26'),['nature']],
  ['进化时间规则变化',original.replace('TIME_EVOLUTIONS:{196:"day"','TIME_EVOLUTIONS:{196:"night"'),['evolution']]
 );

 if(['a01ad7ce1a','a8d6877e98'].includes(version))inputs.push(
  ['模拟借用优先级变化',original.replace(version==='a01ad7ce1a'?'qt&&Ur(u)||':'Dt&&Lr(d)||',''),['growth','nature','evolution']]
 );
 for(const [title,s,blocked] of inputs){if(title!=='原版')assert.notEqual(s,original,'审查锚点未命中: '+title);
  const b=Buffer.from(s),real=digest(b).slice(0,10),caps=await globalThis.PCG_GAME_COMPAT.inspect(b,real);
  if(['a01ad7ce1a','a8d6877e98'].includes(version)){
    if(title==='原版'||title==='无关更新')for(const k of ['tradeExecute','naturePurchase','eggRead'])assert.equal(caps[k],version,k);
    if(title==='模拟借用优先级变化')assert.ok(!caps.tradeExecute&&!caps.naturePurchase);
  }
  // 垫步重开会触发多个原生页面及全局刷新，真正的执行代码变动须重新证明完整调用链。
  const unavailable=new Set(blocked);if(modern&&!['原版','无关更新'].includes(title))unavailable.add('padding');
  for(const k of keys)assert.equal(caps[k],unavailable.has(k)?null:version,version+' '+title+' '+k);
  console.log(version,title,unavailable.size?'已暂停 '+[...unavailable].join(','):'全部 '+keys.length+' 项能力均核实');
 }
}})().catch(e=>{console.error(e.message);process.exitCode=1;});
