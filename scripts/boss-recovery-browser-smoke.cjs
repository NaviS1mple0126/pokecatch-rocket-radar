// 真实 Chrome MV3 隔离世界、真实 storage.local、真实页面刷新/隐藏。
// 只提供合成游戏的只读预测与原生回执边界，不替换 boss-k-ui 生产代码。
// 原生出发/退出与 K 投球合同另由 verify-boss-padding-stop.cjs 在真实游戏原包验证。
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const scope='17:42|all',build='boss-recovery-browser-fixture',recordKey='pcg.bossPadCheckpoint.v1:'+scope;
const raid={reg:'kanto',date:'2026-12-31',id:132};
function fixture({K,throws,owner,activeRaid}){
 const clone=v=>JSON.parse(JSON.stringify(v)),live={scope:'17:42|all',revision:1,K,throws,raid:activeRaid};
 const native=window.PCG_NATIVE_NAVIGATION,save=window.PCG_SAVE,pool=window.PCG_RAID_POOL,base=save.read?.()||{};
 const snapshot=()=>({...clone(base),trainer:{...base.trainer,id:42,since:17},bossN:live.K,stats:{...base.stats,throws:live.throws},adv:{...base.adv,event:live.raid?{raid:true,...live.raid}:null,zone:null}});
 const counts={arm:0,cancel:0,stops:0,actions:[]};
 const key='raid:kanto:2026-12-31:132',options=[{key:'daily',label:'每日团闪',base:true,prob:.01},{key:'normal',label:'普通神兽',base:true,prob:.01},{key:'zone:150:150:0',id:150,foe:150,region:'kanto',label:'普通神兽',prob:.01},{key,id:132,foe:132,region:'kanto',date:'2026-12-31',label:'每日团闪',prob:.01,pity:0,pityLimit:150}];
 const reply=(phase,reason)=>({phase,reason,K:live.K});
 window.bossRecoveryFixture={live,counts,owner};
 window.PCG_NATIVE_NAVIGATION={...native,bossState:()=>owner?clone(live):null,bossPad(command,fields={}){
  if(command==='bossPadCheck')return {verified:owner,raid:true,rotom:false};
  if(!owner){counts.actions.push('unexpected-non-owner');return reply('uncertain','锁未授权');}
  if(command==='bossPadArm'){
   counts.arm++;counts.actions.push({command,targetK:fields.targetK,source:fields.source?.key||'current',scope:fields.scope});
   if(fields.targetK===live.K+1&&live.raid){live.raid=null;counts.stops++;return reply('reached','原生退出回执');}
   live.raid=live.raid||{reg:'kanto',date:'2026-12-31',id:132};return reply('armed','已核实开始');
  }
  if(command==='bossPadCancel'||document.hidden){counts.cancel++;live.raid=null;return reply('stopped','原生退出回执');}
  return reply('armed','已核实监测');
 }};
 window.PCG_SAVE={...save,raw:()=>JSON.stringify(snapshot()),parse:JSON.parse,read:snapshot};
 window.PCG_RAID_POOL={...pool,identity:()=> 'boss-recovery-browser-fixture',openReader:()=>({ready:Promise.resolve([{task:async()=>({start:live.K,draws:Array.from({length:3000},(_,i)=>live.K+i+1===98?.1:.9),options:clone(options)})}]),close(){}})};
 return {ready:!!window.PCG_BOSS_K_UI,storage:typeof chrome.storage.local.set==='function'};
}
module.exports=async({controls,call,session,temp,source,origin,attach,contexts,delay,evaluate})=>{
 const extId=await controls('chrome.runtime.id'),snapshotExp='chrome.storage.local.get('+JSON.stringify(recordKey)+').then(x=>x['+JSON.stringify(recordKey)+']||null)';
 const wait=async(fn,message,ms=12000)=>{const start=Date.now();let last;while(Date.now()-start<ms){try{const r=await fn();if(r)return r;}catch(e){last=e.message;}await delay(100);}throw Error(message+(last?'：'+last:''));};
 const bind=async(sessionId,exclude=new Set())=>wait(async()=>{for(const c of contexts.filter(c=>c.sessionId===sessionId&&c.auxData?.isDefault===false&&!exclude.has(c.uniqueId||c.id)).reverse()){const result=await call('Runtime.evaluate',{contextId:c.id,expression:'typeof PCG_BOSS_K_UI!=="undefined"&&chrome.runtime.id',returnByValue:true},sessionId).catch(()=>null);if(result?.result?.value===extId)return async expression=>{const r=await call('Runtime.evaluate',{contextId:c.id,expression,returnByValue:true,awaitPromise:true},sessionId);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};}return null;},'真实扩展隔离世界未就绪');
 const reload=async()=>{const old=new Set(contexts.filter(c=>c.sessionId===session).map(c=>c.uniqueId||c.id));await call('Page.reload',{},session);return bind(session,old);};
 const install=async(ctrl,state)=>assert.deepEqual(await ctrl('('+fixture.toString()+')('+JSON.stringify(state)+')'),{ready:true,storage:true});
 const show=async(ctrl)=>{await ctrl("if(document.getElementById('pc-panel').hidden)document.getElementById('pc-launcher').click();document.getElementById('pc-tab-offline').click();PCG_BOSS_K_UI.open();true");};
 const select=async(ctrl)=>{await wait(()=>ctrl("!![...document.getElementById('pc-boss-k-target').options].find(o=>o.value==='zone:150:150:0')"),'具体目标预测未生成');await ctrl("const e=document.getElementById('pc-boss-k-target');e.value='zone:150:150:0';e.dispatchEvent(new Event('change',{bubbles:true}));true");};
 const counts=ctrl=>ctrl('bossRecoveryFixture.counts');
 const ready=async(ctrl,phase)=>wait(async()=>{const x=await ctrl(snapshotExp);return x?.phase===phase&&x;},'实际 storage 未落盘 '+phase);
 let peerId,peer,ctrl=controls;
 const state=(K=38,throws=100,owner=true,activeRaid=raid)=>({K,throws,owner,activeRaid});
 try{
  await ctrl('chrome.storage.local.remove('+JSON.stringify(recordKey)+')');
  await install(ctrl,state());await show(ctrl);await select(ctrl);
  await wait(()=>ctrl("!document.getElementById('pc-boss-k-auto-stop').hidden"),'原生垫刀入口未就绪');
  await ctrl("document.getElementById('pc-boss-k-auto-stop').click();true");
  const armed=await ready(ctrl,'armed');assert.equal(armed.K,98);assert.equal(armed.lastK,38);assert.equal(armed.sourceKey,'raid:kanto:2026-12-31:132');assert.equal(armed.resume,true);
  assert.equal((await counts(ctrl)).arm,1);
  // 打开第二个真实标签；真实焦点切换触发第一标签的原生退出与恢复账本。
  peerId=(await call('Target.createTarget',{url:origin+'/'})).targetId;
  const peerSession=await attach(peerId);await call('Runtime.enable',{},peerSession);peer=await bind(peerSession);
  await call('Target.activateTarget',{targetId:peerId});await install(peer,state(38,100,false,null));await show(peer);
  await wait(()=>evaluate(session,'document.hidden'),'原标签未真实隐藏');
  const stopped=await ready(peer,'stopped');assert.equal(stopped.resume,true);
  await delay(1000);assert.equal((await counts(peer)).arm,0,'无原生锁的第二标签不得自动恢复');
  assert.equal((await counts(peer)).actions.length,0);
  // 保持第二标签前台，真实重载第一标签。恢复依赖跨文档实际 storage，不依赖旧 JS 闭包。
  ctrl=await reload();await install(ctrl,state(38,100,true,null));
  await call('Target.activateTarget',{targetId:source});await show(ctrl);
  await wait(async()=> (await counts(ctrl)).arm===1,'同账号已确认退出，刷新回前台没有自动恢复');
  await ready(ctrl,'armed');assert.equal((await counts(ctrl)).actions[0].targetK,98);
  // 每个独立崩溃/刷新边界使用真实扩展存储，切换焦点前等待旧任务完成退出。
  const restart=async(record,fixtureState)=>{
   const previous=await ctrl(snapshotExp);await call('Target.activateTarget',{targetId:peerId});if(previous?.phase==='armed')await ready(peer,'stopped');
   // 用户可在已停止的页面保留 checkpoint；模拟不同恢复记录，先完成旧文档卸载再写。
   ctrl=await reload();
   await install(ctrl,fixtureState);await peer('chrome.storage.local.set('+JSON.stringify({[recordKey]:record})+')');
   await call('Target.activateTarget',{targetId:source});await show(ctrl);
   await wait(()=>ctrl("document.getElementById('pc-boss-k-plan-k').textContent==='K 98'"),'原定目标未恢复');
  };
  const base={...armed,at:Date.now(),expiresAt:Date.now()+5*3600000};
  await restart({...base,phase:'pending',lastK:38,throws:100},state(38,100,true,raid));await delay(1200);
  assert.equal((await counts(ctrl)).arm,0,'未知 pending 回执不可重复 Arm');
  assert.match(await ctrl("document.getElementById('pc-boss-k-monitor').textContent"),/回执待核实/);
  await restart({...base,phase:'armed',lastK:97,throws:159},state(97,159,true,raid));
  await wait(async()=> (await counts(ctrl)).stops===1,'K-1 未走原生立即退出路径');
  await ready(ctrl,'reached');assert.equal((await counts(ctrl)).arm,1);
  assert.deepEqual(await ctrl('[bossRecoveryFixture.live.K,bossRecoveryFixture.live.throws]'),[97,159]);
  await restart({...base,phase:'armed',lastK:97,throws:159},state(99,161,true,raid));await delay(1000);
  assert.equal((await counts(ctrl)).arm,0,'离线跨过目标 K 不得重发');
  assert.match(await ctrl("document.getElementById('pc-boss-k-monitor').textContent"),/越过原定 K/);
  const photo=await call('Page.captureScreenshot',{format:'png'},session);fs.writeFileSync(path.join(temp,'boss-recovery-crossed.png'),Buffer.from(photo.data,'base64'));
  console.log('BOSS_RECOVERY_MV3',JSON.stringify({storage:true,realReload:true,twoTabs:true,ownerDenied:true,foregroundResume:true,pendingNoReplay:true,KMinus1Exit:true,crossedNoReplay:true,fixtureNativeBoundary:true}));
 }finally{if(peerId)await call('Target.closeTarget',{targetId:peerId}).catch(()=>{});await ctrl('chrome.storage.local.remove('+JSON.stringify(recordKey)+')').catch(()=>{});}
};
