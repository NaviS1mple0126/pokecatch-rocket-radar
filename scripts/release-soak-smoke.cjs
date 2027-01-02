// 真实时钟的桌面 Chrome 长时回归。临时配置与合成存档，不连接玩家账号。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
module.exports=async({call,game,session,temp,root,exceptions=[],extensionId})=>{
  const option=key=>process.argv.find(a=>a.startsWith('--'+key+'='))?.split('=').slice(1).join('=');
  const duration=Number(option('soak-ms')||7200000),output=option('soak-output')||path.join(temp,'soak.json');
  assert(Number.isSafeInteger(duration)&&duration>=1000);
  const tabs=['today','road','offline','dex','growth'],samples=[],checkpoints={};
  let started=Date.now(),toggles=0;
  const fingerprint=()=>require(path.join(root,'scripts/package.cjs')).files().map(file=>({file,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')}));
  const runtime=fingerprint();
  const original=await game('localStorage.getItem("gachamon-save-v1")');
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const select=tab=>game('document.getElementById("pc-tab-'+tab+'").click();true');
  // 每个入口首次惰性初始化后，再在相同视图、相同回收条件下分别进行对照。
  await call('Performance.enable',{},session);
  for(const tab of tabs){await select(tab);await sleep(1500);}
  await sleep(5000);
  async function sample(phase='periodic'){
    const failures=exceptions.filter(x=>x.url?.startsWith('chrome-extension://'+extensionId+'/')||x.stackTrace?.callFrames?.some(f=>f.url?.startsWith('chrome-extension://'+extensionId+'/')));
    assert.equal(failures.length,0,'扩展出现未捕获异常 '+JSON.stringify(failures.slice(-2)));
    const metrics=Object.fromEntries((await call('Performance.getMetrics',{},session)).metrics.map(x=>[x.name,x.value]));
    const dom=await call('Memory.getDOMCounters',{},session);
    const processes=(await call('SystemInfo.getProcessInfo')).processInfo.map(x=>({type:x.type,id:x.id,cpuTime:x.cpuTime}));
    const view=await game('(()=>({tab:document.querySelector("#pc-nav [aria-selected=true]")?.getAttribute("aria-controls"),connected:document.querySelectorAll("#pc-hud *").length}))()');
    const row={ms:Date.now()-started,phase,view,heap:metrics.JSHeapUsedSize,task:metrics.TaskDuration,dom,processes};
    samples.push(row);
    fs.writeFileSync(output,JSON.stringify({root,started:new Date(started).toISOString(),requestedMs:duration,elapsedMs:Date.now()-started,toggles,samples,checkpoints,runtime,complete:false},null,2));
    return row;
  }
  async function checkpoint(label){
    const rows={};checkpoints[label]=rows;
    for(const tab of tabs){
      await select(tab);await sleep(1500);
      await call('HeapProfiler.collectGarbage',{},session);
      const row=await sample(label);
      assert.equal(row.view.tab,'pc-'+tab+'-panel','必须在相同的实际页面取样');
      rows[tab]=row;
    }
  }
  await checkpoint('before');
  started=Date.now();await sample('start');
  while(Date.now()-started<duration){
    if(toggles<100){const tab=tabs[toggles%tabs.length];await game('document.getElementById("pc-close").click();document.getElementById("pc-launcher").click();document.getElementById("pc-tab-'+tab+'").click();true');toggles++;}
    if(samples.at(-1).ms+30000<=Date.now()-started)await sample();
    await new Promise(resolve=>setTimeout(resolve,Math.min(1000,duration-(Date.now()-started))));
  }
  await checkpoint('after');
  assert.equal(await game('localStorage.getItem("gachamon-save-v1")'),original,'浏览与长时运行不改写游戏存档');
  const comparisons=tabs.map(tab=>{
    const first=checkpoints.before[tab],last=checkpoints.after[tab];
    return {tab,first,last,heapGrowth:last.heap-first.heap,nodeGrowth:last.dom.nodes-first.dom.nodes,listenerGrowth:last.dom.jsEventListeners-first.dom.jsEventListeners,connectedGrowth:last.view.connected-first.view.connected};
  });
  // 逐页保留原有阈值，不能用视图切换掩盖真正的堆积，再附加实际连接节点检查。
  for(const row of comparisons){
    const {tab,first,last}=row;
    console.log('SOAK_TAB',JSON.stringify({tab,heapGrowth:row.heapGrowth,nodeGrowth:row.nodeGrowth,listenerGrowth:row.listenerGrowth,connectedGrowth:row.connectedGrowth}));
    assert(last.dom.jsEventListeners<=first.dom.jsEventListeners+8,tab+' 监听器持续增长');
    assert(last.dom.nodes<=first.dom.nodes+128,tab+' 页面节点持续堆积');
    assert(last.view.connected<=first.view.connected+128,tab+' 已连接页面节点持续堆积');
    assert(last.heap-first.heap<=Math.max(2*1024*1024,first.heap*.2),tab+' 回收后堆内存持续增长');
  }
  assert.deepEqual(fingerprint(),runtime,'长时验证期间运行源码已变化，须对最终候选重新测试');
  const result={root,started:new Date(started).toISOString(),requestedMs:duration,elapsedMs:Date.now()-started,toggles,samples,checkpoints,comparisons,runtime,complete:true,formal:duration>=7200000&&toggles>=100};
  fs.writeFileSync(output,JSON.stringify(result,null,2));
  console.log('SOAK',JSON.stringify({elapsedMs:result.elapsedMs,toggles,formal:result.formal,comparisons:comparisons.map(({tab,heapGrowth,nodeGrowth,listenerGrowth,connectedGrowth})=>({tab,heapGrowth,nodeGrowth,listenerGrowth,connectedGrowth}))}));
};
