// 候选冻结后，独立样本的静态能力检查和同摘要复用计时。不加载游戏代码、存档或网络资源。
// node scripts/verify-independent-build.cjs <公开游戏 bundle> <事先核实的完整 SHA-256>
'use strict';
const fs=require('node:fs'),cp=require('node:child_process'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),modules=['native-capabilities','native-execution-compat-data','native-execution-compat','native-prediction-contract','native-padding-contract','native-trade-contract','nursery-target-prediction'];
const hash=b=>crypto.createHash('sha256').update(b).digest('hex'),round=n=>Math.round(n*10)/10;
async function run(file,expected){
 assert.match(expected,/^[a-f0-9]{64}$/);const bytes=fs.readFileSync(file);assert.equal(hash(bytes),expected,'独立样本摘要不符');
 const context=vm.createContext({crypto:crypto.webcrypto,URL,TextEncoder,TextDecoder,atob,setTimeout});
 for(const mod of modules)vm.runInContext(fs.readFileSync(path.join(root,mod+'.js'),'utf8'),context,{filename:mod});
 const start=performance.now(),times=[],partial=p=>times.push({ms:round(performance.now()-start),keys:Object.keys(p).filter(k=>p[k])});
 const C=context.PCG_GAME_COMPAT,build=expected.slice(0,10),res=await C.inspect(bytes,build,partial),cold=round(performance.now()-start),warm=[];
 for(let i=0;i<5;i++){const t=performance.now();const again=await C.inspect(bytes,build);assert.deepEqual(again,res);warm.push(round(performance.now()-t));}
 const ref=cp.spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'});
 console.log(JSON.stringify({revision:ref.status===0?ref.stdout.trim():null,sha256:expected,coldMs:cold,warmMs:warm,
  checkpoints:times,staticCapabilities:Object.fromEntries(Object.entries(res).map(([k,v])=>[k,typeof v==='object'&&v?'scoped-read':v||null])),
  basis:'本机静态核验。未运行游戏、读取账号或提交任何动作；这里的耗时不等于游戏帧率，静态能力不计完整可用路径。'}));
}
if(require.main===module)run(...process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
