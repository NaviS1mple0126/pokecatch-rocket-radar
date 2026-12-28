// 相同驱动交替测量基线和候选，结果与耗时分别核对，不把单次数字作为改善证明。
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const baseline=path.resolve(process.argv[2]||''),candidate=path.resolve(process.argv[3]||path.join(__dirname,'..')),output=process.argv[4];
assert(fs.existsSync(path.join(baseline,'manifest.json'))&&output,'用法 release-benchmark.cjs 基线目录 候选目录 结果.json');
const pairs=[],median=a=>{a=[...a].sort((x,y)=>x-y);return (a[(a.length-1)>>1]+a[a.length>>1])/2;};
const run=(script,root)=>JSON.parse(cp.execFileSync(process.execPath,[path.join(__dirname,script),root],{maxBuffer:16e6,windowsHide:true}).toString());
for(let round=0;round<=10;round++){
  const pair={};for(const key of round%2?['candidate','baseline']:['baseline','candidate'])pair[key]={road:run('benchmark-road-progress.cjs',key==='baseline'?baseline:candidate),hud:run('benchmark-hud-idle.cjs',key==='baseline'?baseline:candidate)};
  // 启动等待文案与计数器单独留档，业务对照比较固定输入、推进结果和最终追踪目标。
  const result=x=>x.road.map(({elapsedMs,cpuMs,scan,inventory,planning,routeLookups,predict,probe,snapshot,candidateDOM,status,...r})=>r);
  assert.deepEqual(result(pair.baseline),result(pair.candidate),'业务结果必须一致');
  if(round)pairs.push(pair);fs.writeFileSync(output,JSON.stringify({baseline,candidate,warmup:round===0?pair:undefined,pairs,complete:false},null,2));
}
const summarize=i=>{const a=pairs.map(x=>x.baseline.road[i].elapsedMs),b=pairs.map(x=>x.candidate.road[i].elapsedMs),old=median(a),now=median(b);return {baselineMedian:old,candidateMedian:now,improvement:old?(old-now)/old:null,baselineRange:[Math.min(...a),Math.max(...a)],candidateRange:[Math.min(...b),Math.max(...b)]};};
const hidden=summarize(0),visible=summarize(1),result={baseline,candidate,pairs,hidden,visible,targets:{hiddenNoRegression:hidden.candidateMedian<=hidden.baselineMedian,visible25Percent:visible.improvement>=.25},complete:true};
fs.writeFileSync(output,JSON.stringify(result,null,2));console.log(JSON.stringify({hidden,visible,targets:result.targets}));
