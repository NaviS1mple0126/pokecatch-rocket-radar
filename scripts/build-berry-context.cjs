// 从获准的历史原包取得“外围执行链 + 同版 Game 词法合同 + 活动果”证据；不装载原包代码。
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const digest=text=>crypto.createHash('sha256').update(text).digest('hex');
require('../native-evolution-proof-data.js');const c=require('../native-execution-compat.js');
require('../native-padding-contract.js');const berry=require('../berry-native.js');
async function build(file){
 const raw=fs.readFileSync(file),source=new TextDecoder('utf-8',{fatal:true}).decode(raw);
 const proof=global.PCG_BERRY_NATIVE.sourceProof(source,digest(raw));assert(proof,'非已审查参考包');
 const game=c.berryGameFragment(source),text=berry.contextSource(source,game);assert(text);
 let gameDigest;
 for(const p of global.PCG_NATIVE_EVOLUTION_DATA.game){
  const actual=await c.berryGameExports(game,p.digest);
  if(actual&&actual.every((s,i)=>s===proof[i])){gameDigest=p.digest;break;}
 }
 assert(gameDigest,'既有 Game 合同或执行入口不同');const key='.Roaming=function(){',at=source.indexOf(key),boost=source.indexOf(proof[8]);assert(at>=0&&boost>at&&boost-at<20000&&source.indexOf(proof[8],boost+1)===-1);
 return [digest(text),[gameDigest,boost-at,proof[8].length]];
}
if(require.main===module)(async()=>{const out={};for(const f of process.argv.slice(2)){const [k,v]=await build(f);out[k]=v;}console.log(JSON.stringify(out));})().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={build};
