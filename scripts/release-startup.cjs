// 同一 Windows Chrome 上交替运行两版，各10次新配置启动与10次同配置重新加载。
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const baseline=path.resolve(process.argv[2]||''),candidate=path.resolve(process.argv[3]||path.join(__dirname,'..')),output=process.argv[4];
assert(output&&fs.existsSync(path.join(baseline,'manifest.json')));
const results={baseline:[],candidate:[]};
for(let i=0;i<10;i++)for(const key of i%2?['candidate','baseline']:['baseline','candidate']){
  const text=cp.execFileSync(process.execPath,['--experimental-websocket',path.join(__dirname,'browser-smoke.cjs'),'--root='+(key==='baseline'?baseline:candidate),'--release-startup','--startup-warm='+(i===0?10:0)],{maxBuffer:4e6,windowsHide:true}).toString();
  const row=JSON.parse(text.match(/^STARTUP (.+)$/m)?.[1]||'null');assert(row&&Number.isFinite(row.cold));results[key].push(row);fs.writeFileSync(output,JSON.stringify({results,complete:false},null,2));
}
const median=a=>{a=[...a].sort((x,y)=>x-y);return (a[(a.length-1)>>1]+a[a.length>>1])/2;},summary={};
for(const key of ['baseline','candidate'])summary[key]={coldMedian:median(results[key].map(x=>x.cold)),warmMedian:median(results[key][0].warm)};
const result={baseline,candidate,results,summary,targets:{coldNoRegression:summary.candidate.coldMedian<=summary.baseline.coldMedian,warmNoRegression:summary.candidate.warmMedian<=summary.baseline.warmMedian},complete:true};
fs.writeFileSync(output,JSON.stringify(result,null,2));console.log(JSON.stringify({summary,targets:result.targets}));
