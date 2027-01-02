// 仅从已审查原包构造固定、审计可读的无网络测试，不接受外部脚本或变异函数。
'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
require('../berry-native.js');
function fixtureBytes(raw,kind){
 const src=raw.toString('utf8'),sha=crypto.createHash('sha256').update(raw).digest('hex'),proof=global.PCG_BERRY_NATIVE.sourceProof(src,sha);
 assert((proof&&['berry-visual-alpha','berry-visual-alpha-date','berry-native-numbers'].includes(kind))||(['6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e','279cf4daccc126b521cc522d9eab0b46a28fc6f61db3fe986e8ccc383f02138b','95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336'].includes(sha)&&kind==='berry-native-numbers'),'测试只能基于固定原包和已知变换');
 // 四个彼此独立的有界数据修改；不触碰游戏操作、物种、出没表或保存代码。
 if(kind==='berry-native-numbers'){
  let edited=src;
  for(const [a,b] of [['SHINY_RATE:1/2048,SHINY_STAT_BONUS:','SHINY_RATE:1/4096,SHINY_STAT_BONUS:'],['XP_SCALE:3','XP_SCALE:4'],['RANK_XP:1.5','RANK_XP:2'],['STAGE_ODDS:[70,25,5]','STAGE_ODDS:[15,80,5]']]){
   assert.equal(edited.split(a).length,2,a);edited=edited.replace(a,b);
  }
  return Buffer.from(edited);
 }
 const part=proof[0],param=part.match(/^function [\w$]+\(([a-zA-Z]+)\)\{/)[1];
 const rename=part.replace(new RegExp('\\b'+param+'\\b','g'),'berryFixtureItemKey');
 assert(rename!==part&&src.split(part).length===2);
 let edited=src.replace(part,rename).replace(/(\.ICON_REV="\?i=)\d+"/,(_,prefix)=>prefix+'998765"').replace(/(\.CHANGELOG=\[\{date:"\d{4}-\d{2}-\d{2}",title:")/,'$1Ajustement visuel · ');
 if(kind==='berry-visual-alpha-date'){
  const date=/return [A-Za-z_$][\w$]*\("\{d\} \{month\} \{y\}",\{d:([A-Za-z_$][\w$]*),month:[A-Za-z_$][\w$]*\(\)\[([A-Za-z_$][\w$]*)-1\],y:([A-Za-z_$][\w$]*)\}\)/g;
  assert.equal([...edited.matchAll(date)].length,1);edited=edited.replace(date,(_,d,m,y)=>'return '+d+'+"/"+'+m+'+"/"+'+y);
 }
 assert(edited.includes('.ICON_REV="?i=998765"')&&edited.includes('Ajustement visuel · ')&&edited.includes(rename));return Buffer.from(edited);
}
module.exports={fixtureBytes};
