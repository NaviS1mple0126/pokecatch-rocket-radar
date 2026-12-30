// 用正式核验器拒绝真实原包的受控变异。可运行正例使用固定生成器；负例只静态检查，不执行变异代码。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
require('../native-evolution-proof-data.js');require('../native-execution-compat.js');require('../native-padding-contract.js');require('../berry-native.js');
const {fixtureBytes}=require('./berry-source-fixtures.cjs');
async function run(file){
 const raw=fs.readFileSync(file),src=raw.toString(),hash=s=>crypto.createHash('sha256').update(s).digest('hex'),berry=global.PCG_BERRY_NATIVE,sha=hash(raw),known=berry.sourceProof(src,sha);assert(known);
 const positive=fixtureBytes(raw,'berry-visual-alpha').toString(),probe=async(kind,s,expect)=>{
  const actual=await berry.adaptiveProof(s);assert.equal(Boolean(actual),expect,kind);assert(!berry.sourceProof(s,hash(s)),kind+' 不能命中完整包');
  if(actual)assert.equal(actual.length,9);console.log(JSON.stringify({case:kind,base:sha,sha:hash(s),accepted:!!actual,executed:false}));
 };
 const change=(find,to)=>{assert(src.includes(find)&&!src.includes(to));return src.replace(find,to);};
 await probe('公告、图标、Game局部符号同时变化',positive,true);
 const dateVariant=fixtureBytes(raw,'berry-visual-alpha-date').toString();await probe('独立更新日志格式化函数改逻辑',dateVariant,true);
 const uiCall=dateVariant.replace(/(;return [\w$]+\+"\/"\+[\w$]+\+"\/"\+[\w$]+)(\},)/,'$1+Date.now()$2');
 assert.notEqual(uiCall,dateVariant);await probe('同一可适配日期函数夹带额外调用',uiCall,false);
 await probe('安全文件尾注释',src+'\n// local validation only\n',true);
 await probe('用果扣量变化',change(known[0],known[0].replace(',-1);',',-2);')),false);
 await probe('伪造同名果效规则',change('BUFF_TOPUP:5','BUFF_TOPUP:4'),false);
 await probe('原背包替换确认分支改动',change('.buffFull(kt))','.buffFull(kt)&&false)'),false);
 await probe('存盘标签锁条件改变',change(known[5],known[5].replace('===!1','===!0')),false);
 await probe('游走原生副作用变化',change(known[8],known[8].replace('){const ','){return;const ')),false);
 await probe('尾部可执行调用',src+'\n(()=>1)()',false);
}
if(require.main===module)run(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
