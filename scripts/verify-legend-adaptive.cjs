// 只读核验真实游戏资料的外观更新和局部玩法变更，不执行变体。
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
require('../native-legend-depart.js');
const api=globalThis.PCG_NATIVE_LEGEND_DEPART,hash=data=>crypto.createHash('sha256').update(data).digest('hex');
async function verify(file){
 const source=fs.readFileSync(file,'utf8'),exact=api.sourceProof(source,hash(source));assert(exact?.padStart&&exact.rotom);
 const once=(s,a,b)=>{assert.equal(s.split(a).length,2);return s.replace(a,b);};
 const art=source.replace(/(\.ICON_REV="\?i=)\d+"/,(_m,p)=>p+'98123"').replace(/(,genus:)"[^"\\<>]{1,150}"(,flavor:)/,'$1"fixture"$2');
 assert.notEqual(hash(art),hash(source));const adaptive=await api.adaptiveProof(art,hash);assert.deepEqual(adaptive,exact);assert.equal(Object.hasOwn(exact,'targetSource'),false);assert.equal(api.targetProofAvailable(exact),['f69a4c4cb9','6dc1e3bcd9'].includes(hash(source).slice(0,10)));assert.equal(api.targetProofAvailable(adaptive),false);
 const changes={chapter:once(art,exact.rotom.set,exact.rotom.set.replace('.save()','.save(!1)')),depart:once(art,exact.zone,exact.zone.replace('.healTeam()','.healTeam(!1)')),daily:once(art,exact.padLeave,exact.padLeave.replace('.clear()','.clear(!1)')),capture:once(art,'SHINY_RATE:1/2048,SHINY_STAT_BONUS:','SHINY_RATE:1/4096,SHINY_STAT_BONUS:')};
 for(const [name,changed] of Object.entries(changes)){assert.notEqual(changed,art);assert.equal(await api.adaptiveProof(changed,hash),null,name);}
 console.log(JSON.stringify({build:hash(source).slice(0,10),accepted:'icon and dex description',refused:Object.keys(changes)}));
}
(async()=>{for(const file of process.argv.slice(2))await verify(file);})().catch(e=>{console.error(e);process.exitCode=1;});
