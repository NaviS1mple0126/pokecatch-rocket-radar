'use strict';
// 未知完整构建，多个独立读合同一起验证。只分析字节，不触发游戏执行。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm'),crypto=require('node:crypto');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex'),p=process.argv[2];
const source=fs.readFileSync(p,'utf8'),origin=sha(source);assert.equal(origin,'a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f');
function once(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,b);}
const at=source.indexOf('"Route 14|xy:kalos-route-14-area":'),j=source.indexOf('704:',at),end=source.indexOf(',',j);
assert.ok(at>=0&&j>at&&end-j<20);
const change=s=>once(once(once(once(s,'SHINY_RATE:1/2048,SHINY_STAT_BONUS:','SHINY_RATE:1/4096,SHINY_STAT_BONUS:'),'XP_SCALE:3','XP_SCALE:4'),'STAGE_ODDS:[70,25,5]','STAGE_ODDS:[15,80,5]'),'RANK_XP:1.5','RANK_XP:2');
const combined=change(source.slice(0,j)+'704:15'+source.slice(end));
const files=['native-capabilities.js','native-execution-compat-data.js','native-evolution-proof-data.js','native-execution-compat.js','native-prediction-contract.js','native-padding-contract.js','native-trade-contract.js','berry-native.js','nursery-target-prediction.js'];
(async()=>{
 const ctx=vm.createContext({crypto:crypto.webcrypto,URL,TextEncoder,TextDecoder,atob,setTimeout,clearTimeout});
 for(const f of files)vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),ctx,{filename:f});
 const b=Buffer.from(combined),h=sha(b);assert.notEqual(h,origin);
 const r=await ctx.PCG_GAME_COMPAT.inspect(b,h.slice(0,10));
 assert.ok(r.ownedRoster&&r.xpRead&&r.roadRate&&r.roadRngRead&&r.roadStage&&r.roadHabitat,'独立读能力应同时恢复');
 assert.equal(r.xpRead.params.scale,4);assert.equal(r.xpRead.params.rankXp,2);
 // 经验消费规则变化，不能把只读适配扩大为用糖授权。
 assert.ok(!r.candy&&!r.growth&&!r.candyLocal);
 const result={sha:h,sourceSha:origin,reads:Object.fromEntries(['ownedRoster','xpRead','roadRate','roadRngRead','roadStage','roadHabitat','eggRead','tradeRead'].map(k=>[k,!!r[k]])),writes:Object.fromEntries(['candy','growth','candyLocal','roadQuiet','berryRenew','nurseryExecute','nurseryLocal','naturePurchase'].map(k=>[k,!!r[k]])),actualWriteCalls:0};
 console.log(JSON.stringify(result));
})().catch(e=>{console.error(e.stack);process.exitCode=1});
