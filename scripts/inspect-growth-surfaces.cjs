// 从受信原包的隔离实例核对公开方法；仅输出能力签名，不包含代码、玩家数据或授权。
'use strict';
const crypto=require('node:crypto'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-nursery.cjs');
const {growthSurface,growthSurfaces}=require('../native-execution-compat.js');
for(const file of process.argv.slice(2)){
 const lab=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,clockFixture:true});
 const refs=lab.runJSON(`(()=>{const nurseryGetters=new Set(['S','savedAt','saveFailed']),growthSurfaces=${JSON.stringify(growthSurfaces)};return Object.fromEntries(Object.keys(growthSurfaces).map(k=>[k,(${growthSurface})(T,k)?.map(fn=>Function.prototype.toString.call(fn))??null]));})()`);
 console.log(JSON.stringify({build:lab.sha.slice(0,10),...Object.fromEntries(Object.entries(refs).map(([k,v])=>[k,v?crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex'):null]))}));
}
