// 真实时钟的桌面 Chrome 长时回归。临时配置与合成存档，不连接玩家账号。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
module.exports=async({call,game,session,temp,root,exceptions=[],extensionId})=>{
  const option=key=>process.argv.find(a=>a.startsWith('--'+key+'='))?.split('=').slice(1).join('=');
  const duration=Number(option('soak-ms')||7200000),output=option('soak-output')||path.join(temp,'soak.json');
  assert(Number.isSafeInteger(duration)&&duration>=1000);
  const started=Date.now(),samples=[];
  const fingerprint=()=>require(path.join(root,'scripts/package.cjs')).files().map(file=>({file,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')}));
  const runtime=fingerprint();
  const original=await game('localStorage.getItem("gachamon-save-v1")');
  // 先打开各业务入口完成一次性初始化，再比较回收后的内存和监听器。
  await game('for(const id of ["today","road","offline","dex","growth","today"])document.getElementById("pc-tab-"+id).click();true');
  await new Promise(resolve=>setTimeout(resolve,200));
  await call('Performance.enable',{},session);
  await call('HeapProfiler.collectGarbage',{},session);
  async function sample(){
    const failures=exceptions.filter(x=>x.url?.startsWith('chrome-extension://'+extensionId+'/')||x.stackTrace?.callFrames?.some(f=>f.url?.startsWith('chrome-extension://'+extensionId+'/')));
    assert.equal(failures.length,0,'扩展出现未捕获异常 '+JSON.stringify(failures.slice(-2)));
    const metrics=Object.fromEntries((await call('Performance.getMetrics',{},session)).metrics.map(x=>[x.name,x.value]));
    const dom=await call('Memory.getDOMCounters',{},session);
    const processes=(await call('SystemInfo.getProcessInfo')).processInfo.map(x=>({type:x.type,id:x.id,cpuTime:x.cpuTime}));
    samples.push({ms:Date.now()-started,heap:metrics.JSHeapUsedSize,task:metrics.TaskDuration,dom,processes});
    fs.writeFileSync(output,JSON.stringify({root,started:new Date(started).toISOString(),requestedMs:duration,elapsedMs:Date.now()-started,toggles,samples,runtime,complete:false},null,2));
  }
  let toggles=0;await sample();
  while(Date.now()-started<duration){
    if(toggles<100){const tab=['today','road','offline','dex','growth'][toggles%5];await game('document.getElementById("pc-close").click();document.getElementById("pc-launcher").click();document.getElementById("pc-tab-'+tab+'").click();true');toggles++;}
    if(samples.at(-1).ms+30000<=Date.now()-started)await sample();
    await new Promise(resolve=>setTimeout(resolve,Math.min(1000,duration-(Date.now()-started))));
  }
  await call('HeapProfiler.collectGarbage',{},session);await sample();
  assert.equal(await game('localStorage.getItem("gachamon-save-v1")'),original,'浏览与长时运行不改写游戏存档');
  const first=samples[0],last=samples.at(-1);
  assert(last.dom.jsEventListeners<=first.dom.jsEventListeners+8,'监听器持续增长');
  assert(last.dom.nodes<=first.dom.nodes+128,'页面节点持续堆积');
  assert(last.heap-first.heap<=Math.max(2*1024*1024,first.heap*.2),'回收后堆内存持续增长');
  assert.deepEqual(fingerprint(),runtime,'长时验证期间运行源码已变化，须对最终候选重新测试');
  const result={root,started:new Date(started).toISOString(),requestedMs:duration,elapsedMs:Date.now()-started,toggles,samples,runtime,complete:true,formal:duration>=7200000&&toggles>=100};
  fs.writeFileSync(output,JSON.stringify(result,null,2));
  console.log('SOAK',JSON.stringify({elapsedMs:result.elapsedMs,toggles,formal:result.formal,heapGrowth:last.heap-first.heap,listeners:first.dom.jsEventListeners+' -> '+last.dom.jsEventListeners,nodes:first.dom.nodes+' -> '+last.dom.nodes}));
};
