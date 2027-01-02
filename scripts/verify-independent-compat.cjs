'use strict';
// 指定本机已下载原包，完整摘要。仅静态核验，不执行游戏，不登记新哈希。
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),path=require('node:path'),assert=require('node:assert/strict');
const files=['native-capabilities','native-execution-compat-data','native-evolution-proof-data','native-execution-compat','native-prediction-contract','native-padding-contract','native-trade-contract','native-nursery-guest','native-legend-depart','berry-native','nursery-target-prediction'];
const keys='ownedRoster xpRead eggOutcome eggRead nurseryGuest nurseryExecute nurserySupportRead nurseryWishRuntime nurseryLocal candy640 candyLocal candy candyUse growth nature640 natureLocal nature naturePurchaseLocal roadRngRead roadRate roadStage roadHabitat paddingPath padding roadQuiet paddingSpeed legendDepart tradeRead'.split(' ');
const realm=()=>{const e=vm.createContext({crypto:crypto.webcrypto,TextEncoder,TextDecoder,URL,setTimeout,clearTimeout,performance,atob});for(const f of files)vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8'),e,{filename:f});return e;};
const digest=b=>crypto.createHash('sha256').update(b).digest('hex'),proofs=p=>Object.fromEntries(keys.map(k=>[k,!!p[k]]));
async function check(name,source,{faults=false}={}){
 const bytes=Buffer.from(source),sha=digest(bytes),e=realm(),start=Date.now(),partial=[];let calls=0;
 if(faults){const orig=e.PCG_NATIVE_NURSERY_GUEST;e.PCG_NATIVE_NURSERY_GUEST={...orig,compatibleSource:async(...a)=>{if(++calls===1)throw Error('independent fixture nursery failure');return orig.compatibleSource(...a);}};}
 const result=await e.PCG_GAME_COMPAT.inspect(bytes,sha.slice(0,10),p=>partial.push({ms:Date.now()-start,keys:proofs(p)}));
 const row={name,sha,bytes:bytes.length,elapsedMs:Date.now()-start,earlyRead:partial.find(p=>p.keys.ownedRoster&&p.keys.xpRead&&p.keys.roadRngRead&&p.keys.paddingPath)?.ms??null,proofs:proofs(result),xpScale:result.xpRead?.params?.scale??null,nativeCalls:0,scope:'仅静态规则证明，写入仍须运行引用与原生回执'};if(faults)row.nurseryAttempts=calls;console.log(JSON.stringify(row));return row;
}
function change(source,re,fn){let total=0;const next=source.replace(re,(...a)=>{total++;return fn(...a);});assert.equal(total,1,'变更必须命中单一审查锚点');assert.notEqual(source,next);return next;}
(async()=>{const opts=process.argv.slice(2),variants=opts.includes('--variants'),faults=opts.includes('--faults'),sources=opts.filter(x=>!x.startsWith('--'));assert.ok(sources.length,'请提供原生脚本路径');
 for(const input of sources){const source=fs.readFileSync(input,'utf8'),name=path.basename(input),base=await check(name,source);assert.ok(base.sha.startsWith(name.match(/app\.([a-f0-9]{10})\.js/)?.[1]??base.sha),'文件名构建与内容摘要不一致');
  if(faults){const fault=await check(name+':nursery-throw-once',source,{faults:true});assert.deepEqual(fault.proofs,base.proofs);}
  if(variants){
   const ui=change(source,/\.ICON_REV="\?i=\d+"/g,m=>m.replace(/\d+(?="$)/,n=>String(+n+1)));
   const r=await check(name+':icon-only',ui);for(const k of ['ownedRoster','xpRead','eggOutcome','roadRngRead','roadRate','roadStage','paddingPath'])if(base.proofs[k])assert.ok(r.proofs[k],k);
   const xp=change(source,/XP_SCALE:3(?=[,}])/g,()=> 'XP_SCALE:4'),x=await check(name+':xp-change',xp);assert.equal(x.xpScale,4);assert.ok(!x.proofs.candy&&!x.proofs.candyUse&&!x.proofs.growth,'经验变更不能继承旧写合同');for(const k of ['eggOutcome','roadRngRead','roadRate','roadStage'])if(base.proofs[k])assert.ok(x.proofs[k],k);
  }
 }
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
