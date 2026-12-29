// 先固定 a01/ce02 的实际模块摘要，仅对两个后来提供的历史原包计算原始匹配结果。
// 已登记构建 profile 不参与此处判定；不产生任何生产权限。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {metadata}=require('./build-evolution-simple-proof.cjs'),acorn=require('internal/deps/acorn/acorn/dist/acorn');
const {scopes}=require('./audit-history-candy-module-scope.cjs');
const expected=['a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4','ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171','60316f0bbbfb54a4055c3838bc220d561f2c3987e4f12ed3c17f07c5f5166fc9','cd5ebdd3b78b6384e06f3e8f38a896509d54ea5cdfa9539d42524a17f7c6ebba'];
function configKeys(source){
 const at=source.indexOf('.CONFIG=');assert(at>=0);let n=acorn.parseExpressionAt(source,at+'.CONFIG='.length,{ecmaVersion:'latest'});
 if(n.type==='SequenceExpression')n=n.expressions[0];assert.equal(n.type,'ObjectExpression');
 const result=Object.fromEntries(n.properties.map(p=>[p.key.name??p.key.value,source.slice(p.value.start,p.value.end)]));assert.equal(Object.keys(result).length,n.properties.length);return result;
}
const parse=(file,index)=>{const data=fs.readFileSync(file),sha=crypto.createHash('sha256').update(data).digest('hex');assert.equal(sha,expected[index]);const source=new TextDecoder('utf-8',{fatal:true}).decode(data);return {sha,components:scopes(source,metadata),config:configKeys(source)}};
const files=process.argv.slice(2);assert.equal(files.length,4);
const train=files.slice(0,2).map(parse);const holdout=files.slice(2).map((f,i)=>parse(f,i+2));
for(const r of holdout){const matches=Object.fromEntries(Object.entries(r.components).map(([key,v])=>[key,{raw:train.filter(t=>t.components[key]?.raw===v.raw).map(t=>t.sha.slice(0,10)),lexical:v.lexical?train.filter(t=>t.components[key]?.lexical===v.lexical).map(t=>t.sha.slice(0,10)):[],timer:v.timerLexical?train.filter(t=>t.components[key]?.timerLexical===v.timerLexical).map(t=>t.sha.slice(0,10)):[],sourceLength:v.length,free:v.externalFree,error:v.error??null}]));const configDiff=train.map(t=>({against:t.sha,removed:Object.keys(t.config).filter(k=>!Object.hasOwn(r.config,k)),added:Object.keys(r.config).filter(k=>!Object.hasOwn(t.config,k)),rawChanged:Object.keys(r.config).filter(k=>Object.hasOwn(t.config,k)&&r.config[k]!==t.config[k])}));console.log(JSON.stringify({sha:r.sha,matchedComponents:matches,training:train.map(t=>t.sha),configCount:Object.keys(r.config).length,configDiff,trainingCloudLength:train.map(t=>t.components.Cloud.length),grants:[],scope:'两新历史原包组件留出；只匹配源摘要，不等于已登记整包放行或完整动态写等价'}));}
