// 首领固定 K 预测/监测；明确授权后调用已核实的原生垫刀及既有指定神兽扫荡入口。
(function(root){
'use strict';
const valid=(x,min=0)=>Number.isSafeInteger(x)&&x>=min;
const hit=(draw,prob)=>typeof draw==='number'&&Number.isFinite(draw)&&draw>=0&&draw<1&&typeof prob==='number'&&prob>0&&prob<=1&&draw<Math.pow(prob,.25);
function matchRows(result,key='all'){
 if(!result||!valid(result.start)||!Array.isArray(result.draws)||result.draws.length>3000||!Array.isArray(result.options))return [];
 const opts=key==='all'?result.options.filter(o=>o.base):result.options.filter(o=>o.key===key);
 return result.draws.flatMap((r,i)=>{const matches=opts.filter(o=>hit(r,o.prob));return matches.length?[{K:result.start+i+1,matches}]:[];});
}
// 一场团闪的可推进量由首次固定命中或实际保底剩余决定，不把提前捕获当作无效垫刀。
function padCandidates(result,K,targetKey){
 if(!result||!valid(result.start)||!valid(K)||K<=result.start+1)return [];
 const needed=K-result.start-1;
 return result.options.filter(o=>o.key.startsWith('raid:')&&o.key!==targetKey&&valid(o.pity)&&valid(o.pityLimit,1)&&o.pity<o.pityLimit).map(o=>{
  const first=result.draws.findIndex(r=>hit(r,o.prob)),capacity=Math.min(o.pityLimit-o.pity,first<0?result.draws.length:first+1);
  return {...o,capacity,covered:Math.min(capacity,needed)};
 }).filter(o=>o.covered>0).sort((a,b)=>b.covered-a.covered||b.capacity-a.capacity||a.key.localeCompare(b.key));
}
const currentRaidKey=v=>v?.raid?'raid:'+v.raid.reg+':'+v.raid.date+':'+v.raid.id:null;
function monitorState(m,v){
 if(!m||!v||m.scope!==v.scope||m.revision!==v.revision||!valid(v.K))return 'unknown';
 return v.K>=m.K?'passed':v.K===m.K-1?'at':'waiting';
}
function bind(doc){
 const get=k=>doc.getElementById('pc-boss-k'+(k?'-'+k:'')),box=get(),current=get('current'),status=get('status'),target=get('target'),list=get('rows'),refresh=get('refresh'),prev=get('prev'),next=get('next'),pages=get('page'),monitor=get('monitor'),stop=get('stop'),auto=get('auto-stop'),source=get('source'),handoff=get('handoff'),handoffRow=get('handoff-row');
 if(!box||!current||!status||!target||!list||!refresh||!prev||!next||!pages||!monitor||!stop||!auto||!source||!handoff||!handoffRow||box.dataset.bound)return false;
 box.dataset.bound='1';let result=null,frame=null,busy=false,page=0,m=null,timer=null,padTimer=null,padActive=false,autoTask=null,holding=false,handoffRunning=false,handoffScope=null,generation=0;
 const pageSize=10,state=()=>root.PCG_NATIVE_NAVIGATION?.bossState?.()||null,pool=()=>root.PCG_RAID_POOL;
 const text=(e,s)=>{if(e.textContent!==s)e.textContent=s;};
 const scope=s=>s?.trainer?.since+':'+s?.trainer?.id+'|'+(s?.link?s.link.from+'>'+s.link.to+':'+s.link.side:'all');
 const label=o=>o.base?o.label:o.label+' · '+(root.PCG_MON_VISUALS?.name?.(o.foe||o.id)||'#'+(o.foe||o.id))+(o.region?' · '+o.region:'');
 function hold(on){root.PCG_BOSS_PAD_ACTIVE=on;if(holding===on)return;holding=on;root.dispatchEvent?.(new root.CustomEvent('pcg-boss-pad-hold',{detail:on}));}
 function closePad(reason){padActive=false;autoTask=null;root.clearInterval(padTimer);padTimer=null;auto.disabled=false;stop.hidden=true;text(stop,'停止监测');auto.hidden=true;source.hidden=true;handoffRow.hidden=true;m=null;hold(false);if(reason)text(monitor,reason);}
 function padPoll(command='bossPadPoll',fields={}){
  const r=root.PCG_NATIVE_NAVIGATION?.bossPad?.(command,fields);
  if(!r){closePad('原生自动停接口暂不可用，请立即手动核对当前团战。');return;}
  text(monitor,r.reason+(valid(r.K)?' · K='+r.K:''));
  if(r.phase==='armed'){padActive=true;hold(true);auto.disabled=true;stop.hidden=false;text(stop,'停止团闪垫刀');if(!padTimer)padTimer=root.setInterval(()=>padPoll(),100);}
  else if(r.phase==='reached'&&autoTask?.handoff){padActive=false;root.clearInterval(padTimer);padTimer=null;void finishTarget();}
  else if(r.phase==='ended'&&autoTask&&autoTask.chain){padActive=false;root.clearInterval(padTimer);padTimer=null;void chainNext();}
  else closePad();
 }
 async function chainNext(){
  const task=autoTask;if(!task)return;hold(true);stop.hidden=false;auto.disabled=true;
  text(monitor,'当前团闪提前捕获；重新核对剩余 K 和其他可用团闪…');
  const r=await load();if(autoTask!==task)return;
  const v=state();if(!r||!v||v.scope!==task.scope||v.revision!==task.revision||v.K>=task.K){closePad('账号、K 或原生规则变化，已停止垫刀');return;}
  if(v.K===task.K-1){if(task.handoff)await finishTarget();else closePad('已经到达预定 K 前一位，等待指定神兽');return;}
  if(task.key!=='all'&&!matchRows(r,task.key).some(x=>x.K===task.K)){closePad('指定 K 的目标概率已变化，暂停重新核对');return;}
  const best=padCandidates(r,task.K,task.key)[0];if(!best){closePad('暂无下一场已核实团闪，保留目标 K，不自动切换其他玩法');return;}
  padPoll('bossPadArm',{scope:v.scope,revision:v.revision,targetK:task.K,source:best});
 }
 async function finishTarget(){
  const task=autoTask;if(!task)return;
  text(monitor,'已到指定 K 前一位，正在核实所选神兽的实际捕获条件…');stop.hidden=false;auto.disabled=true;
  const r=await load();if(autoTask!==task)return;const v=state(),o=r?.options.find(x=>x.key===task.key),api=root.PCG_LEGEND_SWEEP_API;
  if(!r||!v||v.scope!==task.scope||v.revision!==task.revision||v.K!==task.K-1||!o?.key.startsWith('zone:')||!matchRows(r,task.key).some(x=>x.K===task.K)){closePad('指定捕获 K、概率或目标已变化，不自动进图');return;}
  if(!api||api.sweeping||api.pending||root.PCG_OFFLINE_AUTO_V2_API?.cfg?.on!==true){closePad('目标 K 已到，先启用已有自动抓取授权或手动进入指定神兽；不擅自开启');return;}
  // 原有扫荡接管配队、进图与捕获；始终锁定指定K，禁止自动借用或禁招。
  const item={id:o.id,foe:o.foe,name:label(o),region:o.region||'',chroma:!!o.chroma,normal:!o.chroma,megaZone:!!o.megaZone,nativeAdvice:true,unsupported:false};
  root.PCG_BOSS_PAD_ACTIVE=false;autoTask=null;m=null;handoffRunning=true;handoffScope=task.scope;stop.hidden=false;text(stop,'停止指定神兽（关闭自动抓取）');auto.hidden=true;source.hidden=true;handoffRow.hidden=true;api.setSweepList([item]);
  try{const outcome=await api.sweep(p=>text(monitor,p?.status||'正在核对指定神兽'),75,8*60000,{borrow:false,autoBan:false,preciseK:task.K});text(monitor,outcome?.ok&&!outcome.stopped&&outcome.done===1?'指定神兽任务已完成，见扫荡记录':outcome?.reason||outcome?.lastSkip||'指定神兽未确认完成，请核对');}
  catch(e){text(monitor,'指定神兽暂未执行：'+String(e?.message||e));}
  finally{handoffRunning=false;handoffScope=null;stop.hidden=true;text(stop,'停止监测');hold(false);}
 }
 function sources(){source.replaceChildren();const cur=doc.createElement('option');cur.value='current';cur.textContent='当前正在打的每日团闪';source.append(cur);const candidates=padCandidates(result,m?.K,m?.key);
  for(const o of candidates){const el=doc.createElement('option');el.value=o.key;el.textContent=label(o)+' · 预计可推进 '+o.covered+' K';source.append(el);}
  const v=state();source.value=v?.raid?'current':candidates[0]?.key||'current';source.hidden=!m;handoffRow.hidden=!m||!m.key.startsWith('zone:');if(handoffRow.hidden)handoff.checked=false;
 }
 function tick(){
  if(!box.open&&!m&&!padActive)return;
  const v=state();text(current,v?'当前 K='+v.K+' · 下一次 '+(v.K+1):'等待核实 K');
  if(frame&&(!v||v.scope!==frame.scope||v.revision!==frame.revision||pool()?.identity?.()!==frame.build)){result=null;frame=null;generation++;render();text(status,'账号或游戏构建已变化，请重新预测');}
  else if(result&&v&&v.K!==result.start&&!busy)text(status,'K 已变化；原生概率可能不同，捕获前请重新预测。');
  if(m&&!padActive){const phase=monitorState(m,v);if(phase==='unknown')text(monitor,'现场待核实，暂停读数；不会提交操作');else if(phase==='passed'){text(monitor,'已经过预定 K='+m.K+'，停止监测，请重新预测。');m=null;stop.hidden=true;auto.hidden=true;source.hidden=true;}else if(phase==='at')text(monitor,'已到达 K='+v.K+'！下一次是预定 K='+m.K+'，请先停止推进并重新核对目标。');else text(monitor,'监测 K='+m.K+' · 还需 '+(m.K-1-v.K)+' 次首领投球（仅监测）');}
 }
 function render(){
  list.replaceChildren();const rows=matchRows(result,target.value),max=Math.max(1,Math.ceil(rows.length/pageSize));page=Math.max(0,Math.min(page,max-1));text(pages,result?rows.length+' 个 K · '+(page+1)+'/'+max:'');prev.disabled=page===0;next.disabled=page>=max-1;
  if(!result){text(list,'点击预测，核对当前构建及账号');return;}
  if(!rows.length){text(list,'未来3000次无此概率命中点');return;}
  for(const row of rows.slice(page*pageSize,(page+1)*pageSize)){
   const item=doc.createElement('div');item.className='pc-offline-catchable-head';
   const title=doc.createElement('strong');title.textContent='K='+row.K;item.append(title);
   const tags=doc.createElement('span');tags.textContent=row.matches.map(x=>label(x)).join(' · ');item.append(tags);
   const button=doc.createElement('button');button.type='button';button.textContent='监测';button.onclick=()=>{
    const v=state();if(padActive||autoTask||handoffRunning){text(monitor,'当前垫刀或指定神兽任务运行中，请先停止');return;}if(!frame||!v||v.scope!==frame.scope||v.revision!==frame.revision||v.K>=row.K){text(monitor,'该 K 已错过或账号状态未核实');return;}
    m={K:row.K,key:target.value,scope:v.scope,revision:v.revision};stop.hidden=false;auto.hidden=false;sources();tick();
   };item.append(button);list.append(item);
  }
 }
 async function load(){
  if(busy)return;const v=state(),raw=root.PCG_SAVE?.raw?.(true),saved=raw&&root.PCG_SAVE?.parse?.(raw),p=pool();
  if(!v||!raw||!saved||scope(saved)!==v.scope||(saved.bossN??0)!==v.K||!p?.openReader){text(status,'等待原生序号和存档同步');return;}
  if(root.PCG_OFFLINE_AUTO_V2_API?.busy||root.PCG_LEGEND_SWEEP_API?.sweeping){text(status,'离线抓取或扫荡运行中，暂不抢占预测引擎');return;}
  busy=true;refresh.disabled=true;text(status,'正在独立核验固定捕获序列…');const serial=++generation;let reader;
  try{
   reader=p.openReader(raw);const [lane]=await reader.ready,build=p.identity();const r=await lane.task('bossForecast',{horizon:3000},raw),now=state();
   if(serial!==generation||!now||now.scope!==v.scope||now.revision!==v.revision||now.K!==v.K||!build||p.identity()!==build||r?.start!==v.K||r?.draws?.length!==3000||!Array.isArray(r.options))throw Error('账号、原生序号或构建已变化，请重试');
   result=r;frame={scope:v.scope,revision:v.revision,build};page=0;const selected=target.value;target.replaceChildren();
   function option(key,title){const o=doc.createElement('option');o.value=key;o.textContent=title;target.append(o);}
   option('all','全部类别（当前基准概率）');for(const o of result.options)option(o.key,label(o)+' · '+(o.prob*100).toFixed(2)+'%');
   if(result.options.some(o=>o.key===selected))target.value=selected;render();const rotom=r.options.find(o=>o.key==='rotom'),daily=r.options.filter(o=>o.key.startsWith('raid:')).length; text(status,'基于当前概率预测3000次首领投球。每日团闪已核实 '+daily+' 场；洛托姆'+(!rotom?'待核实':rotom.onceUsed?'固定遭遇已完成':!rotom.unlocked?'章节未开放':rotom.night?'夜间候选':'等待夜间')+'。'+(r.masterBall?'注意：游走神兽会优先用大师球。':'')+'监测只读；明确开始团闪垫刀后，目标前一 K 原生退出，提前捕获则重新选择场次（前台）。');tick();return result;
  }catch(e){if(serial===generation){result=null;frame=null;render();text(status,'预测未核实：'+String(e?.message||e));}}finally{reader?.close();busy=false;refresh.disabled=false;}
 }
 refresh.onclick=load;target.onchange=()=>{page=0;render();};prev.onclick=()=>{page--;render();};next.onclick=()=>{page++;render();};auto.onclick=()=>{const v=state();if(!m||!frame||!result||!v||v.scope!==frame.scope||v.revision!==frame.revision||v.K!==result.start){text(monitor,'请先刷新预测，再明确选择目标 K。');return;}
  if(root.PCG_OFFLINE_AUTO_V2_API?.busy||root.PCG_OFFLINE_AUTO_V2_API?.todaySummary?.(root.PCG_SAVE?.read?.(true))||root.PCG_LEGEND_SWEEP_API?.sweeping||root.PCG_LEGEND_SWEEP_API?.pending||root.PCG_OFFLINE_TRANSITION_ALLOWED?.()===false){text(monitor,'现有自动操作运行中，不能同时垫刀。');return;}
  if(v.raid&&source.value==='current'&&currentRaidKey(v)===m.key){text(monitor,'当前团闪就是指定目标，不将它用于垫刀；请另选其他场次。');return;}
  const selectedSource=padCandidates(result,m.K,m.key).find(o=>o.key===source.value),fields={scope:v.scope,revision:v.revision,targetK:m.K,...(selectedSource?{source:selectedSource}:{})};
  autoTask={...m,chain:true,handoff:handoff.checked&&m.key.startsWith('zone:')};
  if(v.K===m.K-1&&!v.raid){if(autoTask.handoff){hold(true);void finishTarget();}else closePad('已到预定 K 前一位，不需要垫刀，直接核对目标。');return;}
  hold(true);padPoll('bossPadArm',fields);};
 stop.onclick=()=>{if(handoffRunning){const api=root.PCG_OFFLINE_AUTO_V2_API;text(monitor,'正在停止指定神兽及自动抓取…');if(typeof api?.setOn==='function')void api.setOn(false,undefined,handoffScope).catch(e=>text(monitor,'停止未确认：'+String(e?.message||e)));else void root.PCG_LEGEND_SWEEP_API?.stop?.();return;}if(padActive){autoTask=null;padPoll('bossPadCancel');return;}generation++;closePad('已停止监测');};
 box.addEventListener('toggle',tick);timer=root.setInterval(tick,1000);doc.addEventListener?.('visibilitychange',()=>{if(padActive&&doc.hidden){if(autoTask)autoTask.chain=false;padPoll();}else if(autoTask&&doc.hidden){generation++;closePad('窗口隐藏，已停止选择下一场');}});root.addEventListener?.('pagehide',()=>{if(padActive){autoTask=null;padPoll('bossPadCancel');}else closePad();root.clearInterval(timer);root.clearInterval(padTimer);m=null;generation++;},{once:true});
 render();return true;
}
const api={hit,matchRows,padCandidates,monitorState,currentRaidKey,bind};if(typeof module==='object'&&module.exports)module.exports=api;else if(!bind(root.document)){const t=root.setInterval(()=>{if(bind(root.document))root.clearInterval(t);},500);root.setTimeout(()=>root.clearInterval(t),10000);}
})(typeof window!=='undefined'?window:globalThis);
