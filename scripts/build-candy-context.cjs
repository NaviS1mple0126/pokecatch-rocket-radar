// 只有已审查 candy/growth 原包可生成等价合同；原包不执行、不嵌入。
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict'),sha=x=>crypto.createHash('sha256').update(x).digest('hex');
require('../native-evolution-proof-data.js');require('../native-padding-contract.js');const C=require('../native-execution-compat.js');
const approved=new Set(['a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4','a8d6877e98abb0276c9a0520c0fdcd29f847709432fad74938eeda8596b06623','a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f']);
async function reference(raw){
 const digest=sha(raw);assert(approved.has(digest));
 const s=new TextDecoder('utf-8',{fatal:true}).decode(raw),g=C.berryGameFragment(s),context=C.candyContext(s,g);assert(context);
 for(const p of PCG_NATIVE_EVOLUTION_DATA.game){const t=await C.evolutionLexical(g.text,p,{yielding:false});if(t&&sha(t)===p.digest){assert(C.evolutionExports(g.text,p,'.Game={',C.candyGameKeys));return [sha(context),[digest.slice(0,10),p.digest]]}}
 throw Error('Game 词法合同不符');
}
if(require.main===module)(async()=>{const rows={};for(const path of process.argv.slice(2)){const [k,v]=await reference(fs.readFileSync(path));rows[k]=v;}console.log(JSON.stringify(rows))})().catch(e=>{console.error(e);process.exitCode=1});
module.exports={reference};
