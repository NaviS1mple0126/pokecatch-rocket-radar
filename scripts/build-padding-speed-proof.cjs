// 从已审查原包离线生成 Perf 偏好闭包的词法证据；不打包原生源码。
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict'),
 {metadata}=require('./build-evolution-simple-proof.cjs'),P=require('../native-padding-contract.js');
function encode(nums,delta=false){let previous=0;const bytes=[];for(const n of nums){let v=delta?n-previous:n;previous=n;assert(v>=0);while(v>=128){bytes.push(v&127|128);v>>>=7;}bytes.push(v);}return Buffer.from(bytes).toString('base64');}
const files=process.argv.slice(2);assert.equal(files.length,1,'提供已审查参考443原包');
const out=files.map(file=>{
 const raw=fs.readFileSync(file,'utf8');assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),'443c0fff1a1908f1772dc05aaa6326f829a222e74a880a937e21078b7fc48682');
 const f=P.speedFragment(raw);assert(f);const m=metadata(f.text,f.aliases);
 return {...m,positions:encode(m.positions,true),bindings:encode(m.bindings),dual:encode(m.dual,true),regex:encode(m.regex,true),
  groups:m.groups.map(g=>encode(g,true)),conflicts:encode(m.conflicts,true),fixedFree:m.fixedFree.map(([k,v])=>[k,encode(v,true)])};
});
fs.writeFileSync(require('node:path').join(__dirname,'../native-padding-speed-proof-data.js'),
 '// 离线生成的原生 Perf 偏好模块词法位置、冲突关系和摘要；不含游戏源码。\n(function(root){\'use strict\';root.PCG_NATIVE_PADDING_SPEED_DATA=Object.freeze('+JSON.stringify(out)+');})(globalThis);\n');
