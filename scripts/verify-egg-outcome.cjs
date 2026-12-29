// 独立只读合同，输入原包只解析文本，不执行游戏或触碰存档。
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict'),C=require('../native-prediction-contract');
const expected=['443c0fff1a1908f1772dc05aaa6326f829a222e74a880a937e21078b7fc48682','a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4','a8d6877e98abb0276c9a0520c0fdcd29f847709432fad74938eeda8596b06623','a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f','ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171'];
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const data=process.argv.slice(2).map(f=>fs.readFileSync(f));assert.deepEqual(data.map(digest),expected);
for(const bytes of data){
 const source=bytes.toString('utf8'),sha256=digest(bytes);
 for(const [name,from,to,eggRead,eggOutcome] of [
  ['原版',null,null,true,true],['独立亲代选取变化','.roll(0)*','.roll(1)*',false,true],
  ['哈希盐变化','24348,41597','24349,41597',true,false],
  ['原生倍率变化','SHINY_PARENT_RATE:1/16','SHINY_PARENT_RATE:1/32',true,false],
  ['锁闪配置变化','SHINY_LOCK:[490]','SHINY_LOCK:[490,1]',true,false],
  ['孵化形态条件变化','.weather?.includes(','.weather?.includesDifferent(',true,false]
 ]){
  // 最后一个锚点限定 FORMS 内的 hatchForm，以免变异到其他天气代码。
  let text=source;if(from){
   const pos=name==='孵化形态条件变化'?source.indexOf(from,source.indexOf('.FORMS=function(){')):source.indexOf(from);
   assert.ok(pos>=0,name);text=source.slice(0,pos)+to+source.slice(pos+from.length);
  }
  const a=!!C.egg(text),b=!!C.eggOutcome(text);
  assert.equal(a,eggRead,sha256+' '+name+' eggRead');assert.equal(b,eggOutcome,sha256+' '+name+' eggOutcome');
  console.log(JSON.stringify({sha256,name,variantSHA256:digest(text),eggReadStatic:a,eggOutcomeStatic:b,execution:false}));
 }
}
