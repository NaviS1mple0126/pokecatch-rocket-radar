// 隔离 Chrome：两个真实游戏标签和 MV3 后台，使用生产 Port、存储账本和权限模型。
// 回调只记次数，不调用真实游戏接口；未知结果账本保留原样。
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
module.exports=async({controls,call,session,temp,openPeer,workerTarget,stopWorker,delay})=>{
  const scope='17:42|all',side='17:42|kanto>johto:to',alien='17:99|all';
  const legacy={'pcg.offlineAutoCfg.v1':{on:true},'pcg.offlineAutoJob.v2':{owner:'[42,17]',phase:'settle',continueIssued:true},'pcg.legendSweepQueue.v1':{phase:'waiting',v:1}};
  const key='pcg.road.pending.v1:'+encodeURIComponent(scope);
  const keys=[...Object.keys(legacy),key];
  const wait=async(test,message)=>{
    for(let i=0;i<100;i++){
      const result=await test();if(result)return result;
      await delay(50);
    }
    throw Error(message);
  };
  const init='(()=>{window.coord={road:PCG_OPERATION_CLIENT.create(undefined,{module:"road"}),candy:PCG_OPERATION_CLIENT.create(undefined,{module:"candy"}),calls:0,held:null};return true;})()';
  let peer;
  try{
    await controls('chrome.storage.local.set('+JSON.stringify({...legacy,[key]:null})+')');
    assert.equal(await controls(init),true);peer=await openPeer();assert.equal(await peer.controls(init),true);
    const retired=await controls(`(async()=>{let calls=0,denied=[];for(const module of ['offline','sweep']){
      const c=PCG_OPERATION_CLIENT.create(undefined,{module});
      const r=await c.run(${JSON.stringify(scope)},()=>calls++);denied.push(!r.acquired&&/已退役/.test(r.reason));
    }return {calls,denied}})()`);
    assert.deepEqual(retired,{calls:0,denied:[true,true]});
    const hold=async(cont,scope)=>cont(`(async()=>{const h=await coord.road.hold(${JSON.stringify(scope)});coord.held=h;return {acquired:h.acquired,reason:h.reason||''}})()`);
    const candy=(cont,s)=>cont(`coord.candy.run(${JSON.stringify(s)},()=>++coord.calls)`);
    assert.equal((await hold(controls,scope)).acquired,true);
    for(const s of [scope,side]){
      const blocked=await candy(peer.controls,s);
      assert.equal(blocked.acquired,false);assert.equal(blocked.holderBusy,true);assert.match(blocked.reason,/另一标签页.*路闪/);
    }
    assert.equal(await peer.controls('coord.calls'),0);
    assert.equal((await candy(peer.controls,alien)).value,1);
    assert.equal(await controls('coord.held.alive()'),true);
    const screenshot=await call('Page.captureScreenshot',{format:'png'},session);
    fs.writeFileSync(path.join(temp,'coordination-two-tabs.png'),Buffer.from(screenshot.data,'base64'));
    await controls('coord.held.release()');
    const recovered=await wait(async()=>{const r=await candy(peer.controls,scope);return r.acquired&&r;},'释放路闪后糖果未恢复');
    assert.equal(recovered.value,2);
    assert.equal(await controls('coord.held.alive()'),false);
    // 持锁页关闭前先可靠写入待核实进图记录；下页只能读取，不能把未知回执当成功。
    assert.equal((await hold(peer.controls,scope)).acquired,true);
    const record=await peer.controls(`(async()=>{const s=${JSON.stringify(scope)},legacyScope=String(PCG_ROAD_SHINY.hash('17:42'))+'|all';
      const r={v:1,scope:s,legacyScope,id:'browser-unknown-road',kind:'road',K:101,chId:1,base:99,chapter:1,node:2,at:Date.now()};
      const old=await coord.road.load(s);if(old!==null)throw Error('测试账本未清空');
      await coord.road.save(s,r);return r})()`);
    const blocked=await candy(controls,scope);assert.equal(blocked.acquired,false);
    // 跨存档不能读取或修改原 scope。
    const cross=await peer.controls(`coord.road.load(${JSON.stringify(alien)}).then(()=>false,()=>true)`);
    assert.equal(cross,true);
    await peer.close();peer=null;
    await wait(async()=>{const h=await hold(controls,scope);return h.acquired;},'持锁标签关闭后未释放');
    assert.deepEqual(await controls(`coord.road.load(${JSON.stringify(scope)})`),record);
    // 故障：后台重启断开活跃 Port，不得把旧许可或迟到回执当新批准。
    const oldWorker=await stopWorker();
    await wait(()=>controls('!coord.held.alive()&&!coord.road.busy'),'后台退出后旧凭证仍存活');
    assert.equal(await controls(`coord.road.save(${JSON.stringify(scope)},null).then(()=>false,()=>true)`),true);
    await wait(async()=>{const h=await hold(controls,scope);return h.acquired;},'后台重启后未恢复新的读取许可');
    const newWorker=await wait(workerTarget,'没有新的 MV3 后台目标');assert.notEqual(newWorker,oldWorker);
    assert.deepEqual(await controls(`coord.road.load(${JSON.stringify(scope)})`),record);
    await controls('coord.held.release()');
    // 迟到客户端先没有连接接口，后来加载时应重新申请、不得复用旧许可。
    const beforeLate=await controls(`(async()=>{const rt={},c=PCG_OPERATION_CLIENT.create(rt,{module:'candy'});
      coord.late=c;coord.lateCalls=0;const before=await c.run(${JSON.stringify(scope)},()=>++coord.lateCalls);
      rt.connect=chrome.runtime.connect.bind(chrome.runtime);return {before:before.acquired,calls:coord.lateCalls}})()`);
    assert.deepEqual(beforeLate,{before:false,calls:0});
    const subsequent=await wait(async()=>{
      const r=await controls(`coord.late.run(${JSON.stringify(scope)},()=>++coord.lateCalls)`);return r.acquired&&r;
    },'迟到客户端未能重新申请操作凭证');
    const late={before:beforeLate.before,after:subsequent.acquired,calls:await controls('coord.lateCalls')};
    assert.deepEqual(late,{before:false,after:true,calls:1});
    assert.deepEqual(await controls('chrome.storage.local.get('+JSON.stringify(Object.keys(legacy))+')'),legacy);
    assert.deepEqual((await controls('chrome.storage.local.get('+JSON.stringify(key)+')'))[key],record);
    console.log('COORDINATION',JSON.stringify({twoTabs:true,exclusive:true,release:true,retired,accountIsolation:true,closedPageRecovery:true,workerRestart:true,late,unknownReceiptPreserved:true,gameCalls:0}));
  }finally{
    if(peer)await peer.close().catch(()=>{});
    await controls('(async()=>{await coord.held?.release?.();await chrome.storage.local.remove('+JSON.stringify(keys)+');delete window.coord;return true})()').catch(()=>{});
  }
};
