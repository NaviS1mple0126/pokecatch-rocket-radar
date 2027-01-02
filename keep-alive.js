// 保活与接续：插件设置、失败退避和明确的原生入口。所有自动写操作均由既有回执门槛保护。
(function(root){
 'use strict';
 const KEY='pcg.keepAlive.v1',LEDGER='pcg.keepReloads.v1',SELF='pcg.keepSelfReload.v1',MIN=60000;
 const defaults={resume:true,reconnect:false,reload:false,update:false,results:false,retry:false,visible:false,audio:false,active:false};
 const sleepKey=v=>'pcg.keepNativeSleep.v1:'+encodeURIComponent(v.scope)+'|'+v.build;
 const validSleep=(r,v)=>r?.v===1&&r.scope===v?.scope&&r.build===v?.build&&/^[a-f0-9]{64}$/.test(r.build||'')&&[120000,300000].includes(r.before)&&r.applied===0&&['prepared','applied'].includes(r.phase);
 const labels={resume:'刷新网页后接着做',reconnect:'断线重连',reload:'断线自动刷新',update:'游戏更新自动重载',results:'自动确认获得和结算',retry:'加载失败自动重试',visible:'最小化保持在线（原生进度页）',audio:'静音保活',active:'反挂机活跃（关闭游戏原生休眠）'};
 const descriptions={resume:'关闭后刷新会暂停插件自动任务，点击恢复本页任务后继续；插件主动安全刷新仍可延续。',reload:'断线满3分钟，30分钟最多3次，当前战斗、糖果工厂、塔、联盟等不刷新。',results:'仅单按钮的已核实获得/结算提示；不确认消费、选项、换档、交易。',visible:'真实隐藏时仅使用原生进度页，返回仍在进度页时才尝试切回。浏览器仍可能冻结后台页面。',audio:'浏览器允许时使用低音量音频，可能增加耗电；关闭立即停止。',active:'使用游戏原生休眠设置“关闭”，不模拟鼠标；关闭时仅恢复同账号、同构建且仍由插件接管的原设置；玩家新设置优先。'};
 const normalize=s=>Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,typeof s?.[k]==='boolean'?s[k]:v]));
 const markup=()=>'<section class="pc-setting-group"><h3 class="pc-general-group">保活与接续</h3>'+Object.keys(labels).map(k=>'<label class="pc-general-toggle"><input type="checkbox" autocomplete="off" id="pc-keep-'+k+'" disabled> '+labels[k]+'</label>'+(descriptions[k]?'<p>'+descriptions[k]+'</p>':'')).join('')+'<button type="button" id="pc-keep-resume-now" hidden>恢复本页任务</button><p id="pc-keep-note" role="status">正在读取保活设置</p></section>';
 function reloadWindow(store,now){try{
   let list=JSON.parse(store.getItem(LEDGER)||'[]');if(!Array.isArray(list)||!list.every(r=>Array.isArray(r)&&Number.isFinite(r[0])&&now>=r[0]))return null;
   list=list.filter(r=>now-r[0]<30*MIN);
   if(list.length>=3||list.length&&now-list.at(-1)[0]<45000)return null;
   return list;
 }catch{return null;}}
 const reloadAvailable=(store,now)=>reloadWindow(store,now)!=null;
 function reloadTicket(store,now,kind){try{
   const list=reloadWindow(store,now);if(!list)return false;
   const next=[...list,[now,kind]];store.setItem(LEDGER,JSON.stringify(next));return store.getItem(LEDGER)===JSON.stringify(next);
 }catch{return false;}}
 const knownResult=modal=>!!modal?.matches('.gf-modal,.cr-back:not(.tw-back),.ug-recap') && !modal.querySelector('input,select,textarea,form,[data-price],[data-cost]');
 function dialog(doc){
  const m=doc.querySelector('#modal-root.open .dexcard-modal');if(!m||m.querySelector('input,select,textarea,form,[data-price],[data-cost]'))return null;
  const buttons=m.querySelectorAll('.modal-actions > button');if(buttons.length!==1)return null;const b=buttons[0];
  if(b.disabled||!b.getClientRects().length||b.getAttribute('aria-disabled')==='true')return null;
  const label=(b.textContent||'').trim();
  if(m.matches('.up-modal')&&b.matches('.primary')&&/^(?:重新加载|重新载入|重新整理|重新載入|刷新|重新加载游戏|reload|recharger|recargar|neu laden|새로고침|再読み込み)$/iu.test(label))return {kind:'update',button:b,modal:m};
  if(b.matches('.gold')&&knownResult(m)&&/^(?:太棒了[！!]?|太棒了|Super\s*!|Great!|继续|繼續|continue|continuer|OK|好的|确定|確定)$/iu.test(label))return {kind:'results',button:b,modal:m};
  // 捕获卡有明确已获得的原生标记；不处理一般 oc-modal、选奖励与孵蛋。
  if(b.matches('.gold')&&m.querySelector('.dc-head .shiny-mk,.dc-head .dc-new')&&m.querySelector('.dc-hero.caught')&&/^(?:继续|繼續|continue|continuer|continuar|weiter|fortfahren|계속|続ける|続行)$/iu.test(label))return {kind:'results',button:b,modal:m};
  return null;
 }
 let allowed=false,taskReady=false;
 function bind({get,guard,scope,onReady,storage=root.chrome?.storage?.local}){
  const d=root.document,native=()=>root.PCG_NATIVE_NAVIGATION,now=()=>Date.now(),box=k=>get('pc-keep-'+k),note=get('pc-keep-note');
  if(!note||!storage?.get){allowed=true;taskReady=true;return null;}
  let cfg={...defaults},loaded=false,dead=false,networkSince=null,nextTry=0,tries=0,bootSince=null,checking=false,lastDialog=null,lastDialogAt=0,seen=new WeakSet(),audio=null,lastScope=null,awayPending=false,sleepWorking=false,sleepScanAt=0,loadEpoch=0,loadingPersisted=false;
  const display=t=>{if(note.textContent!==t)note.textContent=t;};
  const status=()=>native()?.keep?.('keepStatus')||null;
  const act=(command,state,extra={})=>native()?.keep?.(command,{scope:state.scope,...extra});
  const safe=async(v,kind)=>{
   if(dead||!loaded||guard(kind)!==true||v&&scope()!==v.scope)return false;
   try{
    const all=await storage.get(null);
    if(!all)return false;const saved=normalize(all[KEY]);if(JSON.stringify(saved)!==JSON.stringify(cfg)){cfg=saved;if(!cfg.audio)stopAudio();if(cfg.resume)allowed=true;render();if(!cfg.active)void sleepAction(false,true);return false;}
    if(Object.entries(all).some(([k,r])=>r!=null&&(k.startsWith('pcg.offlineAutoUncertain.')||k==='pcg.offlineAutoJob.v2'&&(r.stoppedPending||r.continueIssued||['settle','recheck','return','confirmed'].includes(r.phase))||k.startsWith('pcg.bossPadCheckpoint.')&&['pending','uncertain','armed','target-pending','target-armed'].includes(r.phase)||/^pcg\.(?:berry|road|nature|candy|title|nurseryStrategy)\.pending\.v1:/.test(k)||/^pcg\.nursery\.session\.v2\./.test(k)&&!k.endsWith('.manual-pause')&&r.pending)))return false;
    return !dead&&loaded&&guard(kind)===true&&(!v||scope()===v.scope);
   }catch{return false;}
  };
  const reachable=async()=>{try{const r=await root.fetch(root.location.origin+'/',{method:'HEAD',cache:'no-store',credentials:'omit',redirect:'error'});return r.ok===true;}catch{return false;}};
  const reload=()=>{try{root.sessionStorage.setItem(SELF,String(now()));root.location.reload();}catch{display('刷新记录未保存，未刷新');}};
  const stopAudio=()=>{if(audio){void audio.close?.().catch(()=>{});audio=null;}};
  const startAudio=()=>{if(!cfg.audio||audio?.state==='running')return;try{if(!audio){audio=new root.AudioContext();const oscillator=audio.createOscillator(),gain=audio.createGain();oscillator.frequency.value=25;gain.gain.value=.0005;oscillator.connect(gain).connect(audio.destination);oscillator.start();}void audio.resume().catch(()=>{});}catch{stopAudio();}};
  const touched=e=>{if(e.isTrusted&&cfg.audio){startAudio();if(audio)audio.onstatechange=()=>display(audio?.state==='running'?'静音保活音频正在运行（可能增加耗电）':'等待浏览器允许播放音频');}};
  root.addEventListener('pointerdown',touched,true);root.addEventListener('keydown',touched,true);
  async function sleepAction(on,maintenance=false){
   if(sleepWorking||dead||!loaded)return;sleepWorking=true;
   try{
    const v=status(),valid=()=>!dead&&status()?.owner===true&&status()?.scope===v.scope&&status()?.build===v.build;
    if(!v?.ready||!v.owner||!(/^[a-f0-9]{64}$/.test(v.build||''))){if(!maintenance)display('原生休眠设置暂待核实');return;}
    const key=sleepKey(v),old=(await storage.get(key))[key];
    const freshConfig=normalize((await storage.get(KEY))[KEY]);if(freshConfig.active!==on||!valid())return;
    if(old&&validSleep(old,v)&&status()?.sleep!==0&&old.phase==='applied'){
     // 玩家已经修改了原生设置：释放接管，永不把旧选项覆写回去。
     await storage.set({[key]:null});if(!on||maintenance){display('保留玩家新休眠设置，已解除接管');return;}
    }
    if(on){
     if(maintenance||status()?.sleep===0)return;
     const before=status()?.sleep;if(![120000,300000].includes(before)||!valid()||guard('active')!==true)return;
     const record={v:1,scope:v.scope,build:v.build,before,applied:0,phase:'prepared'};
     await storage.set({[key]:record});if(JSON.stringify((await storage.get(key))[key])!==JSON.stringify(record)||!valid()||!normalize((await storage.get(KEY))[KEY]).active)return;
     if(!act('keepSleep',v,{on:true,record})?.ok){display('原生休眠设置未确认，请在游戏设置核对');return;}
     const applied={...record,phase:'applied'};await storage.set({[key]:applied});
     if(JSON.stringify((await storage.get(key))[key])!==JSON.stringify(applied))throw Error('休眠设置回执待核实');
     display('已关闭游戏原生休眠；关闭本开关可安全恢复');
    }else if(validSleep(old,v)&&old.phase==='applied'&&status()?.sleep===0&&valid()&&guard('active')===true){
     if(act('keepSleep',v,{on:false,record:old})?.ok){await storage.set({[key]:null});display('已恢复原生休眠设置');}
    }else if(!maintenance&&old)display('旧休眠回执待核实，保留当前原生设置');
   }catch{display('休眠设置回执待核实，未重复操作');}finally{sleepWorking=false;}
  }
  function render(){for(const k of Object.keys(labels)){box(k).checked=cfg[k];box(k).disabled=!loaded;}get('pc-keep-resume-now').hidden=allowed;get('pc-keep-resume-now').disabled=!loaded;}
  for(const k of Object.keys(labels))box(k).onchange=async()=>{
   if(!loaded)return;const next={...cfg,[k]:box(k).checked===true};
   try{await storage.set({[KEY]:next});const saved=(await storage.get(KEY))[KEY];if(JSON.stringify(normalize(saved))!==JSON.stringify(next))throw Error('未确认');cfg=next;
    if(k==='audio'&&!cfg.audio)stopAudio();if(k==='audio'&&cfg.audio)display('点游戏页面启用浏览器音频');
    if(k==='active')await sleepAction(cfg.active);
    if(k==='resume'&&cfg.resume)allowed=true;
   }catch{display('设置保存待核实');}render();
  };
  get('pc-keep-resume-now').onclick=()=>{if(!loaded)return;allowed=true;render();display('已允许当前页任务继续；仍以原回执核验为准');};
  root.chrome?.storage?.onChanged?.addListener?.((changes,area)=>{if(dead||area!=='local'||!changes[KEY])return;if(!loaded){load(loadingPersisted);return;}cfg=normalize(changes[KEY].newValue);if(!cfg.audio)stopAudio();if(cfg.resume)allowed=true;render();if(!cfg.active)void sleepAction(false,true);});
  function load(persisted=false){loadingPersisted=persisted;const epoch=++loadEpoch;void storage.get(KEY).then(data=>{if(dead||epoch!==loadEpoch)return;cfg=normalize(data?.[KEY]);if(persisted)allowed=allowed||cfg.resume;else{let self=0;try{self=Number(root.sessionStorage.getItem(SELF));root.sessionStorage.removeItem(SELF);}catch{}allowed=cfg.resume||self>0&&now()-self<5*MIN;}loaded=true;taskReady=true;render();if(persisted){if(!cfg.active)void sleepAction(false,true);onReady?.();}}).catch(()=>{if(dead||epoch!==loadEpoch)return;display('保活设置读取失败，正在重试');root.setTimeout(()=>{if(!dead&&epoch===loadEpoch)load(persisted);},2000);});}load();
  async function tick(){
   if(dead||!loaded||checking||!awayPending&&!Object.keys(cfg).some(k=>!['resume','audio'].includes(k)&&cfg[k]))return;checking=true;
   try{
    const v=status(),t=now(),online=root.navigator?.onLine===true;
    if(cfg.active&&t-sleepScanAt>=10000){sleepScanAt=t;void sleepAction(true,true);}
    if(v?.scope!==lastScope){lastScope=v?.scope;networkSince=null;nextTry=tries=0;lastDialog=null;}
    if(v?.ready&&v.owner){
     const bad=online===false||v.cloud==='error';
     if(!bad){networkSince=null;nextTry=tries=0;}else if(networkSince===null)networkSince=t;
     if(cfg.reconnect&&online&&bad&&t-networkSince>=15000&&t>=nextTry&&await safe(v,'reconnect')){
      nextTry=t+Math.min(120000,8000+ ++tries*8000);const r=act('keepRetry',v);if(r?.ok)display('原生云存档重连中，第 '+tries+' 次');
     }
     if(cfg.reload&&online&&bad&&t-networkSince>=3*MIN&&reloadAvailable(root.sessionStorage,t)&&!v.risky&&!v.battle&&!v.paused&&await safe(v,'reload')&&await reachable()){
      const before=status();if(before?.scope===v.scope&&before.owner&&before.cloud==='error'&&await safe(v,'reload')&&act('keepSave',before,{kind:'reload'})?.ok&&reloadTicket(root.sessionStorage,t,'net'))return reload();
     }
     if(cfg.visible&&d.hidden&&v.page==='adventure'&&await safe(v,'visible'))awayPending=act('keepVisible',v,{on:true})?.ok===true;
     else if(!d.hidden&&v.away&&await safe(v,'visible')){act('keepVisible',v,{on:false});awayPending=status()?.away===true;}else if(!v.away)awayPending=false;
    }
    const modal=dialog(d);
    if(modal?.button!==lastDialog){lastDialog=modal?.button;lastDialogAt=t;}
    if(modal&&cfg[modal.kind]&&!seen.has(modal.button)&&t-lastDialogAt>=1000&&v?.owner&&v.ready&&await safe(v,modal.kind)){
     if(modal.kind==='update'){
      if(!online||v.risky||v.battle||v.paused||!reloadAvailable(root.sessionStorage,t)||!act('keepSave',v,{kind:'update'})?.ok||!reloadTicket(root.sessionStorage,t,'update'))return;
      try{root.sessionStorage.setItem(SELF,String(t));}catch{return;}
     }
     const fresh=dialog(d);if(fresh?.button===modal.button&&cfg[modal.kind]&&!dead&&await safe(v,modal.kind)&&status()?.scope===v.scope&&status()?.owner===true&&(modal.kind==='update'||act('keepResultCheck',v)?.ok===true)&&modal.button.isConnected&&dialog(d)?.button===modal.button){seen.add(modal.button);modal.button.click();display(modal.kind==='update'?'已确认原生游戏更新':'已确认已获得的原生结算');}
    }
    const fail=d.getElementById('boot-fail'),blank=d.readyState==='complete'&&!d.getElementById('app');
    if(!fail&&!blank)bootSince=null;else if(bootSince===null)bootSince=t;
    if(cfg.retry&&online&&!v?.ready&&bootSince!==null&&t-bootSince>=(fail?6000:30000)&&reloadAvailable(root.sessionStorage,t)&&!d.querySelector('.cl-modal,.title-fx')&&await safe(null,'retry')&&await reachable()&&reloadTicket(root.sessionStorage,t,'boot'))return reload();
   }catch{display('保活等待安全条件，未重复提交');}finally{checking=false;}
  }
  let timer=root.setInterval(tick,1000);
  root.addEventListener('pagehide',()=>{dead=true;loaded=false;taskReady=false;loadEpoch++;render();root.clearInterval(timer);stopAudio();});
  root.addEventListener('pageshow',e=>{if(e.persisted&&dead){dead=false;load(true);timer=root.setInterval(tick,1000);}
   // 浏览器可能在 pageshow 后恢复旧表单值；下一任务按已读回的扩展配置重新渲染。
   root.setTimeout(()=>{if(!dead&&loaded)render();},0);
  });
  return {tick};
 }
 const api={normalize,markup,reloadTicket,reloadAvailable,validSleep,sleepKey,dialog,bind,taskAllowed:()=>taskReady&&allowed};root.PCG_KEEP_ALIVE=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
