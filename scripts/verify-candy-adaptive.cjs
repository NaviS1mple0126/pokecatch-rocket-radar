// 纯静态：未知原生版本和受控相关/无关变异分别核验。没有执行负例。
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
require('../native-evolution-proof-data.js');require('../native-padding-contract.js');const C=require('../native-execution-compat.js');const {fixtureBytes}=require('./candy-source-fixtures.cjs');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
async function local(s){
 const g=C.berryGameFragment(s);if(!g)return null;
 for(const p of PCG_NATIVE_EVOLUTION_DATA.game){const n=await C.evolutionLexical(g.text,p,{yielding:false});if(n&&sha(n)===p.digest){return C.candyLocal(s,g,p.digest,C.evolutionExports(g.text,p,'.Game={',C.candyGameKeys))}}return null;
}
async function run(file){
 const raw=fs.readFileSync(file),source=raw.toString(),base=sha(raw),allowed=!base.startsWith('ce02d6d06a');
 const probe=async(name,s,yes)=>{const r=await local(s);assert.equal(!!r,yes,name+' '+base);console.log(JSON.stringify({base,sha:sha(s),case:name,accepted:!!r,profile:r?.profile,executed:false}))};
 const variant=fixtureBytes(raw,'candy-alpha').toString();assert.notEqual(variant,source);
 await probe('实际原包参考',source,allowed);
 await probe('精灵经验计算参数更名及图标更新',variant,allowed);
 if(!allowed)return;
 const once=(s,re,replace)=>{const out=s.replace(re,replace);assert.notEqual(out,s);return out};
 await probe('经验计算舍入规则改变',once(variant,/return Math\.round\(([^{}]{1,500}EXP_CANDY_MULT[^{}]{1,500})\)/,'return Math.floor($1)'),false);
 await probe('存档账号锁条件变化',once(variant,/\.TabLock\?\.mine\(\)===!1\|\|\(/,'.TabLock?.mine()===!0||('),false);
 await probe('配置 EXP_CANDY_MULT 值变化',once(variant,/EXP_CANDY_MULT:([\d.]+)/,'EXP_CANDY_MULT:17'),false);
}
if(require.main===module)(async()=>{for(const f of process.argv.slice(2))await run(f)})().catch(e=>{console.error(e.stack);process.exitCode=1})
