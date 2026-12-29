// 验证分支专用：真实 Chrome DOM + 生产预约控制器/离线暂停界面，输入为独立合成快照。
// 不触发任何实际游戏动作、保存、继续、消费，也不是实际玩家抓取证明。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
module.exports=async({controls,call,game,session,temp,root})=>{
 const folder=process.env.PCG_UI_EVIDENCE||path.join(temp,'spider-states');fs.mkdirSync(folder,{recursive:true});
 const original=await game('localStorage.getItem("gachamon-save-v1")');
 await call('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false},session);
 const road=await controls(`(()=>{
  const s=PCG_SAVE.read(true), base=s.wildN,K=base+200,scope=PCG_BERRIES.scope(s);
  const host=document.createElement('section');host.id='pcg-proof-road-state';host.className='pc-road-current';host.style.cssText='position:fixed;z-index:2147483647;top:220px;right:70px;width:500px;box-sizing:border-box';
  host.innerHTML='<div class="pc-road-current-head"><strong>当前目标 · 合成捕获条件暂变</strong></div><div data-proof-card></div><div data-proof-actions hidden><button data-proof-view></button><button data-proof-cancel></button></div>';
  document.getElementById('pc-hud').append(host);
  const selectors={'pc-track':'[data-proof-card]','pc-reservation-actions':'[data-proof-actions]','pc-reservation-view':'[data-proof-view]','pc-reservation-cancel':'[data-proof-cancel]'},get=id=>host.querySelector(selectors[id]);
  let track=null;
  const reservation=PCG_ROAD_RESERVATION.create({get,remember(){},changed(){},clearTrack(){track=null;},view(){},current:()=>({save:s,base}),canChange:()=>true});
  const row={id:1,K,scope,chId:0,j:2,entryK:K-2,probability:1,captureOutcome:{state:'catch'},routes:[{id:1,chId:0,j:2,entryK:K-2,probability:1}]};
  if(!reservation.activateOrdinary(row,K,'fixture',0,s,base,()=>{track={...row};return true;},true,true,1))throw Error('fixture activation failed');
  const candidate=typeof reservation.holdCurrent==='function';
  if(candidate){if(!reservation.holdCurrent(s,track,base))throw Error('new waiting transition failed');}
  else if(!reservation.awaitNext())throw Error('old transition failed');
  if(!reservation.render(s,base,track,true))throw Error('actual reservation card missing');
  const card=get('pc-track').querySelector('.pc-track-card'),r=host.getBoundingClientRect();
  return {candidate,K,recordK:reservation.record.K,needsNext:reservation.record.needsNext,text:card.textContent,state:card.dataset.state,rect:{x:r.x,y:r.y,width:r.width,height:r.height,scale:1}};
 })()`);
 assert.ok(['0','1'].includes(process.env.PCG_EXPECT_CANDIDATE),'必须声明预期版本');assert.equal(road.candidate,process.env.PCG_EXPECT_CANDIDATE==='1','实际 DOM 控制器版本与证据目录不符');
 assert.equal(road.recordK,road.K);assert.equal(road.needsNext,!road.candidate);if(road.candidate)assert.match(road.text,/保留原闪点/);
 assert.ok(road.rect.width>0&&road.rect.height>0);let shot=await call('Page.captureScreenshot',{format:'png',clip:road.rect},session);fs.writeFileSync(path.join(folder,'fixed-target-wait.png'),Buffer.from(shot.data,'base64'));
 await controls(`document.getElementById('pcg-proof-road-state').remove();true`);
 // 调用生产 pauseJob 状态入口，而非手写生成 UI。独立根对象不会调用真实继续或储存。
 const source=fs.readFileSync(path.join(root,'offline-auto-v2.js'),'utf8');const end="})(typeof window !== 'undefined' ? window : globalThis);";
 assert.ok(source.endsWith(end+'\n')||source.endsWith(end+'\r\n'));const actual=source.replace(end,"root.__proofPause=j=>pauseJob(j,j.error);})(__proofRoot);");
 const offline=await controls(`(async()=>{
  const __proofRoot={document,location:{origin:location.origin,href:location.href,reload(){throw Error('unexpected reload');}},navigator:{locks:{}},addEventListener(){},setInterval(){},setTimeout:window.setTimeout.bind(window),clearTimeout:window.clearTimeout.bind(window),dispatchEvent(){},chrome:{storage:{local:{get:async()=>({}),set:async()=>{throw Error('unexpected write');}}}},PCG_OFFLINE_PREFS};
  ${actual}
  await __proofRoot.__proofPause({phase:'recheck',name:'原始固拉多',error:'上次继续的结果待核实，只核对入包，不会重发'});
  const host=document.getElementById('pc-offline-auto-v2-overlay'),q=id=>host.shadowRoot.getElementById(id),r=host.getBoundingClientRect();
  return {phase:q('phase')?.textContent||null,timeHidden:q('time').hidden,status:q('status').textContent,error:q('error').textContent,resumeVisible:!q('resume').hidden,stopVisible:!q('stop').hidden,resumeColor:getComputedStyle(q('resume')).backgroundColor,stopColor:getComputedStyle(q('stop')).backgroundColor,rect:{x:r.x,y:r.y,width:r.width,height:r.height,scale:1}};
 })()`);
 assert.ok(offline.timeHidden&&offline.resumeVisible&&offline.stopVisible);assert.match(offline.error,/不会重发/);if(road.candidate)assert.match(offline.phase,/待重新核对/);else assert.equal(offline.phase,null,'基线不可加载候选阶段标签');
 shot=await call('Page.captureScreenshot',{format:'png',clip:offline.rect},session);fs.writeFileSync(path.join(folder,'offline-recheck.png'),Buffer.from(shot.data,'base64'));
 await controls('document.getElementById("pc-offline-auto-v2-overlay").remove();true');
 const unchanged=await game('localStorage.getItem("gachamon-save-v1")')===original;assert.ok(unchanged);
 fs.writeFileSync(path.join(folder,'report.json'),JSON.stringify({basis:'真实Chrome组件，生产预约控制器和生产pauseJob入口；独立合成状态，不提交游戏动作',road,offline,unchanged},null,2));console.log('SPIDER_STATE_PROOF',folder,JSON.stringify({candidate:road.candidate,recordK:road.recordK,needsNext:road.needsNext,phase:offline.phase,unchanged}));
};
