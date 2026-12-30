// 只从已审查原包生成固定的等价用糖参数变异，供离线真实 Game 验证。
'use strict';
const assert=require('node:assert/strict');
function fixtureBytes(raw,kind){
 assert.equal(kind,'candy-alpha');
 const s=raw.toString('utf8'),m=[...s.matchAll(/function ([\w$]+)\(([\w$]+)\)\{const [\w$]+=[\w$]+\.EXP_CANDIES\[\2\],[^{}]{1,500}return Math\.round\([^{}]+\)\}/g)];
 assert.equal(m.length,1,'真实原生经验糖系数函数未唯一定位');
 const x=m[0],a=x[0],b=a.replace(new RegExp('\\b'+x[2]+'\\b','g'),'fixtureCandyKey');
 assert.notEqual(a,b);return Buffer.from(s.replace(a,b).replace(/(\.ICON_REV="\?i=)\d+"/,(_,prefix)=>prefix+'998765"'));
}
module.exports={fixtureBytes};
