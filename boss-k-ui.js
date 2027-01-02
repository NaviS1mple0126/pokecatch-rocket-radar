// 神兽固定 K 只读规划与原生垫刀。目标前一 K 停止，引导玩家原生挑战，不代投、不离线。
(function(root){
'use strict';
const valid=(x,min=0)=>Number.isSafeInteger(x)&&x>=min;
const isRotom=o=>o?.key==='rotom'||typeof o?.key==='string'&&o.key.startsWith('rotom:');
const hit=(draw,prob)=>typeof draw==='number'&&Number.isFinite(draw)&&draw>=0&&draw<1&&typeof prob==='number'&&prob>0&&prob<=1&&draw<Math.pow(prob,.25);
function matchRows(result,key='all'){
 if(!result||!valid(result.start)||!Array.isArray(result.draws)||result.draws.length>3000||!Array.isArray(result.options))return [];
 const opts=key==='all'?result.options.filter(o=>o.base):result.options.filter(o=>o.key===key);
 return result.draws.flatMap((r,i)=>{const matches=opts.filter(o=>hit(r,o.prob));return matches.length?[{K:result.start+i+1,matches}]:[];});
}
// 洛托姆及可用固定形态优先；团闪按首次命中或实际保底剩余排序。
function padCandidates(result,K,targetKey){
 if(!result||!valid(result.start)||!valid(K)||K<=result.start+1)return [];
 const needed=K-result.start-1;
 return result.options.filter(o=>isRotom(o)?(o.eligible===true||o.key==='rotom'&&o.eligible===undefined&&o.night===true&&o.unlocked===true&&o.onceUsed===false)&&valid(o.chapter):o.key.startsWith('raid:')&&o.key!==targetKey&&valid(o.pity)&&valid(o.pityLimit,1)&&o.pity<o.pityLimit).map(o=>{
  const first=result.draws.findIndex(r=>hit(r,o.prob)),capacity=Math.min(isRotom(o)?result.draws.length:o.pityLimit-o.pity,first<0?result.draws.length:first+1);
  return {...o,capacity,covered:Math.min(capacity,needed)};
 }).filter(o=>o.covered>0).sort((a,b)=>Number(isRotom(b))-Number(isRotom(a))||Number(b.key==='rotom')-Number(a.key==='rotom')||b.covered-a.covered||b.capacity-a.capacity||a.key.localeCompare(b.key));
}
const currentRaidKey=v=>v?.raid?'raid:'+v.raid.reg+':'+v.raid.date+':'+v.raid.id:null;
const exact=key=>typeof key==='string'&&key.startsWith('zone:');
const sameFrame=(f,v)=>!!f&&!!v&&f.scope===v.scope&&f.revision===v.revision;
function monitorState(m,v){
 if(!sameFrame(m,v)||!valid(v.K))return 'unknown';
 return v.K>=m.K?'passed':v.K===m.K-1?'at':'waiting';
}
function targetOptions(result,mode){
 const opts=result?.options||[];
 return mode==='target'?opts.filter(o=>exact(o.key)):opts.filter(o=>!exact(o.key)||o.id);
}
function planAt(result,key,K){
 if(!result||!valid(result.start)||!Array.isArray(result.draws)||!valid(K,1)||K<=result.start||K>result.start+result.draws.length)return null;
 return key==='manual'?{K,matches:[]}:matchRows(result,key).find(x=>x.K===K)||null;
}
// 当前活动优先使用真实场次；活动不一致时不替玩家退出或改变指定目标。
function sourcePlan(result,m,v,choice='auto',caps=null){
 if(!m||!sameFrame(m,v)||v.K>=m.K)return {ok:false,reason:'目标 K 或当前账号待核实'};
 const gap=m.K-1-v.K,raid=currentRaidKey(v),candidates=padCandidates(result,m.K,m.key).filter(o=>!caps?.verified||(isRotom(o)?caps.rotom:caps.raid)),best=candidates[0];
 if(raid){
  if(raid===m.key)return {ok:false,reason:'当前团闪就是所选目标，不能把目标用作垫刀'};
  if(choice!=='auto'&&choice!=='current'&&choice!==raid)return {ok:false,reason:'当前团闪与手选来源不同，请先退出或改用当前团闪'};
  return {ok:true,current:true,gap};
 }
 if(!gap)return {ok:true,direct:true,gap};
 if(choice==='current')return {ok:false,reason:'当前没有正在打的团闪'};
 const selected=choice==='auto'?best:candidates.find(o=>o.key===choice);
 return selected?{ok:true,source:selected,gap}:{ok:false,reason:'暂无可用垫刀来源：洛托姆需对应时段、天气、章节及未捕获；每日团闪需存在可用场次。可仅监测，条件恢复后刷新预测。'};
}
function estimateTime(start,K,remaining,now){
 const count=K-start?.K,elapsed=now-start?.at;
 if(!valid(count,2)||!Number.isFinite(elapsed)||elapsed<=0||!valid(remaining))return '';
 return '按本轮实测速率，预计约 '+Math.max(1,Math.ceil(elapsed/count*remaining/60000))+' 分钟（队伍/活动变化会影响）';
}
function bind(doc){
 const get=k=>doc.getElementById('pc-boss-k'+(k?'-'+k:''));
 const box=get(),outer=doc.getElementById('pc-offline-panel'),tabs={target:get('tab-target'),pad:get('tab-pad')};
 const current=get('current'),heading=get('heading'),status=get('status'),target=get('target'),caption=get('target-caption'),list=get('rows'),refresh=get('refresh'),prev=get('prev'),next=get('next'),pages=get('page'),monitor=get('monitor'),stop=get('stop'),auto=get('auto-stop'),source=get('source'),sourceRow=get('source-row'),readOnly=get('readonly'),advanced=get('advanced'),manual=get('manual'),manualField=get('manual-field'),manualSet=get('manual-set'),plan=get('plan'),planName=get('plan-name'),planK=get('plan-k'),gapEl=get('gap'),planSource=get('plan-source'),planNote=get('plan-note');
 if(![box,outer,...Object.values(tabs),current,heading,status,target,caption,list,refresh,prev,next,pages,monitor,stop,auto,source,sourceRow,readOnly,advanced,manual,manualField,manualSet,plan,planName,planK,gapEl,planSource,planNote].every(Boolean)||box.dataset.bound)return false;
 box.dataset.bound='1';
 let capability=null;
 let mode='target',result=null,frame=null,busy=false,page=0,m=null,monitoring=false,timer=null,padTimer=null,padActive=false,autoTask=null,holding=false,generation=0,plannedLabel='',sample=null,timing='',terminal=false,needsRefresh=false,opened=false,lastOpen=false;
 const drafts={target:null,pad:null};let readSession=null,readInterrupted=null,selectionRequired=false;
 const pageSize=10,state=()=>root.PCG_NATIVE_NAVIGATION?.bossState?.()||null,pool=()=>root.PCG_RAID_POOL;
 const text=(e,s)=>{if(e.textContent!==s)e.textContent=s;};
 const scope=s=>s?.trainer?.since+':'+s?.trainer?.id+'|'+(s?.link?s.link.from+'>'+s.link.to+':'+s.link.side:'all');
 const label=o=>o.base?o.label+(o.key==='rotom'&&o.onceUsed?'（遭遇已完成）':''):(root.PCG_MON_VISUALS?.name?.(o.foe||o.id)||'#'+(o.foe||o.id))+' · '+o.label+(o.region?' · '+o.region:'');
 const prepare=()=>{capability=root.PCG_NATIVE_NAVIGATION?.bossPad?.('bossPadCheck')||null;return capability;};
 const active=()=>monitoring||padActive||!!autoTask;
 const visible=()=>!outer.hidden&&!doc.hidden&&!doc.getElementById('pc-panel')?.hidden;
 const hold=on=>{root.PCG_BOSS_PAD_ACTIVE=on;if(holding===on)return;holding=on;root.dispatchEvent?.(new root.CustomEvent('pcg-boss-pad-hold',{detail:on}));};
 function refreshControls(v=state()){
  const running=active();for(const t of Object.values(tabs))t.disabled=running;
  target.parentElement.hidden=running;target.disabled=busy||running;
  manualField.hidden=running||mode!=='pad'||target.value!=='manual';advanced.hidden=running;
  refresh.hidden=running;refresh.disabled=busy;stop.hidden=!running;
  plan.hidden=!m;sourceRow.hidden=!m||running;source.disabled=busy||running;auto.hidden=true;readOnly.hidden=true;
  if(!m)return;
  text(planName,plannedLabel);text(planK,'K '+m.K.toLocaleString('zh-CN'));
  const phase=monitorState(m,v),gap=phase==='unknown'?'待核实':phase==='passed'?'已过点':Math.max(0,m.K-1-v.K)+' 次';
  text(gapEl,gap);
  if(running){
   text(planSource,monitoring?'仅监测':autoTask?.sourceLabel||'核对垫刀来源');
   text(planNote,timing||(monitoring?'只读，不会自动推进或抓取。':'捕获垫刀来源后核对余量；目标前一 K 停止。'));
   return;
  }
  if(terminal||needsRefresh){text(planSource,'已停止 / 待核对');text(planNote,'原定 K 保留供核对；刷新预测后才能再次开始。');return;}
  if(!sameFrame(frame,v)||v.K!==result?.start||phase==='passed'){
   text(planSource,'待刷新');text(planNote,'实时 K 或游戏依据已变。刷新预测后再开始，不自动换 K。');return;
  }
  const p=sourcePlan(result,m,v,source.value||'auto',capability),direct=p.direct;
  text(planSource,direct?'无需垫刀':p.current?'当前团闪':p.source?label(p.source):'无可用垫刀来源');
  const proofReady=direct||capability?.verified&&(isRotom(p.source)?capability.rotom:capability.raid);
  text(planNote,!p.ok?p.reason:!proofReady?'正在核对当前游戏原生垫刀接口。':direct?'已到目标前一 K，无需再推进。':'只用已核实的洛托姆或每日团闪；到点停止，不代投目标。');
  auto.hidden=!p.ok||!proofReady||mode==='pad'&&direct;auto.disabled=busy;
  text(auto,mode==='target'&&direct?'查看原生挑战指引':'开始垫刀，到点停止');
  readOnly.hidden=false;
 }
 function closePad(reason){
  padActive=false;autoTask=null;monitoring=false;root.clearInterval(padTimer);padTimer=null;sample=null;timing='';terminal=true;needsRefresh=true;hold(false);
  if(reason)text(monitor,reason);
  refreshControls();
 }
 function progress(K){
  if(!valid(K)||!m)return;
  text(gapEl,K>=m.K?'已过点':Math.max(0,m.K-1-K)+' 次');
  if(sample&&K<m.K){timing=estimateTime(sample,K,m.K-1-K,Date.now());if(timing)text(planNote,timing);}
 }
 function padPoll(command='bossPadPoll',fields={}){
  const r=root.PCG_NATIVE_NAVIGATION?.bossPad?.(command,fields);
  if(!r){closePad('原生自动停接口暂不可用，请立即手动核对当前团战。');return;}
  text(monitor,r.reason+(valid(r.K)?' · K='+r.K:''));
  progress(r.K);
  if(r.phase==='armed'){const first=!padActive;padActive=true;hold(true);text(stop,'停止垫刀');if(!padTimer)padTimer=root.setInterval(()=>padPoll(),100);if(first)refreshControls();}
  else if(r.phase==='reached'&&autoTask?.handoff){padActive=false;root.clearInterval(padTimer);padTimer=null;void finishTarget();}
  else if(r.phase==='unusable'&&autoTask?.chain&&isRotom({key:autoTask.sourceKey})){(autoTask.unavailable??=new Set()).add(autoTask.sourceKey);padActive=false;root.clearInterval(padTimer);padTimer=null;void chainNext(true);}
  else if(r.phase==='ended'&&autoTask?.chain){padActive=false;root.clearInterval(padTimer);padTimer=null;void chainNext();}
  else closePad();
 }
 async function chainNext(unchanged=false){
  const task=autoTask;if(!task)return;hold(true);
  text(monitor,'当前垫刀来源结束；重新核对剩余 K 和其他可用来源…');
  const r=await load(true);if(autoTask!==task)return;
  const v=state();if(!r||!sameFrame(task,v)||v.K>=task.K||sample&&(unchanged?v.K!==sample.K:v.K<=sample.K)){closePad('账号、K 或原生回执未确认推进，已停止垫刀');return;}
  if(v.K===task.K-1){if(task.handoff)await finishTarget();else closePad('已经到达预定 K 前一位，等待指定神兽');return;}
  if(task.key!=='manual'&&!planAt(r,task.key,task.K)){closePad('指定 K 的目标概率已变化，暂停重新核对');return;}
  const best=padCandidates(r,task.K,task.key).find(o=>!task.unavailable?.has(o.key)&&(!capability?.verified||(isRotom(o)?capability.rotom:capability.raid)));if(!best){closePad('暂无下一处已核实垫刀来源，保留原目标 K='+task.K+'，不自动切换其他玩法');return;}
  task.sourceLabel=label(best);task.sourceKey=best.key;sample={K:v.K,at:Date.now()};timing='';
  padPoll('bossPadArm',{scope:v.scope,revision:v.revision,targetK:task.K,source:best});
 }
 async function finishTarget(){
  const task=autoTask;if(!task)return;
  text(monitor,'已到指定 K 前一位，正在核实所选神兽的实际捕获条件…');
  const r=await load(true);if(autoTask!==task)return;const v=state(),o=r?.options.find(x=>x.key===task.key);
  if(!r||!sameFrame(task,v)||v.K!==task.K-1||!exact(o?.key)||!planAt(r,task.key,task.K)){
   closePad('目标、捕获概率或 K 已变化。已停止，不代选其他目标。');return;
  }
  const targetName=label(o),where=o.id===493?'世界首领活动':o.megaZone?'超级团体战活动':o.chroma?'地图中的异色神兽挑战':'地图中的神兽区域';
  closePad('垫刀完成：下次首领投球是 K='+task.K+'。请前往原生'+where+'挑战「'+targetName+'」，不要先打其他首领。插件不代投，结果以入包为准。');
 }
 function sources(){
  source.replaceChildren();function option(key,title){const el=doc.createElement('option');el.value=key;el.textContent=title;source.append(el);}
  option('auto','自动推荐');if(state()?.raid)option('current','当前正在打的每日团闪');
  for(const o of padCandidates(result,m?.K,m?.key))option(o.key,label(o)+' · 预计可推进 '+o.covered+' K');
  source.value='auto';sourceRow.hidden=!m;
 }
 function selectRow(row,key){
  const v=state();
  if(active()||busy||!sameFrame(frame,v)||v.K!==result?.start||!planAt(result,key,row.K)){text(monitor,'该 K 已错过或现场已变化，请先刷新预测');return;}
  m={K:row.K,key,scope:v.scope,revision:v.revision,build:frame.build};const o=result.options.find(x=>x.key===key);plannedLabel=o?label(o):key==='manual'?'自定义停止点':'全部类别 · 选定命中';
  terminal=false;if(selectionRequired){selectionRequired=false;needsRefresh=false;}text(monitor,'');sources();refreshControls(v);
 }
 function recommend(){
  m=null;plannedLabel='';terminal=false;text(monitor,'');
  const key=target.value;if(!key){refreshControls();return;}
  if(key==='manual'){refreshControls();return;}
  const row=matchRows(result,key)[0];
  if(row)selectRow(row,key);else{text(monitor,'未来 3000 次首领投球无此目标命中');refreshControls();}
 }
 function render(){
  list.replaceChildren();const key=target.value||'all',rows=matchRows(result,key),max=Math.max(1,Math.ceil(rows.length/pageSize));page=Math.max(0,Math.min(page,max-1));text(pages,result?rows.length+' 个 K · '+(page+1)+'/'+max:'');prev.disabled=page===0;next.disabled=page>=max-1;
  if(!result){text(list,'刷新预测，核对当前构建及账号');return;}
  if(key==='manual'){text(list,'自定义 K 不要求命中类别；到目标前一 K 停止。');return;}
  if(!rows.length){text(list,'未来3000次无此概率命中点');return;}
  for(const row of rows.slice(page*pageSize,(page+1)*pageSize)){
   const item=doc.createElement('div');item.className='pc-offline-catchable-head';
   const title=doc.createElement('strong');title.textContent='K='+row.K;item.append(title);
   const tags=doc.createElement('span');tags.textContent=row.matches.map(label).join(' · ');item.append(tags);
   const button=doc.createElement('button');button.type='button';button.textContent=mode==='target'&&!exact(key)?'垫刀至此':'选择此 K';button.onclick=()=>{
    if(mode==='target'&&!exact(key)){if(show('pad')){target.value='all';render();selectRow(row,'all');}return;}
    selectRow(row,key);
   };item.append(button);list.append(item);
  }
 }
 function renderTargets(selected=target.value){
  target.replaceChildren();function option(parent,key,title){const o=doc.createElement('option');o.value=key;o.textContent=title;parent.append(o);}
  option(target,'',result?(mode==='target'?'请选择具体神兽':'请选择停止类别或自定 K'):'等待核实真实目标');
  if(mode==='pad'){option(target,'all','全部类别 · 最近命中');option(target,'manual','自定义停止 K');}
  const opts=targetOptions(result,mode),groups=mode==='target'?[['可核实具体神兽',opts]]:[['类别基准',opts.filter(o=>o.base)],['已核实具体目标（只垫刀）',opts.filter(o=>!o.base)]];
  for(const [name,items] of groups){if(!items.length)continue;const group=doc.createElement('optgroup');group.label=name;for(const o of items)option(group,o.key,label(o));target.append(group);}
  if(opts.some(o=>o.key===selected)||mode==='pad'&&['all','manual'].includes(selected))target.value=selected;
  else target.value='';
  if(result&&mode==='target'&&!opts.length)text(monitor,'暂无已核实的具体神兽。可到单独垫刀查看类别预测。');
 }
 async function load(internal=false){
  if(busy||!internal&&active())return;
  const v=state(),raw=root.PCG_SAVE?.raw?.(true),saved=raw&&root.PCG_SAVE?.parse?.(raw),p=pool();
  if(!v||!raw||!saved||scope(saved)!==v.scope||(saved.bossN??0)!==v.K||!p?.openReader){text(monitor,'等待原生序号和存档同步，请刷新预测');return;}
  busy=true;refresh.disabled=true;target.disabled=true;text(status,'正在独立核验固定捕获序列…');if(!internal)text(monitor,'正在核实可捕获目标…');const serial=++generation,previous=m;let reader;
  try{
   reader=p.openReader(raw);readSession={reader,internal,scope:v.scope,revision:v.revision};const [lane]=await reader.ready,build=p.identity();const r=await lane.task('bossForecast',{horizon:3000},raw),now=state();
   if(serial!==generation||!sameFrame(v,now)||now.K!==v.K||!build||p.identity()!==build||r?.start!==v.K||r?.draws?.length!==3000||!Array.isArray(r.options))throw Error('账号、原生序号或构建已变化，请重试');
   result=r;frame={scope:v.scope,revision:v.revision,build};page=0;
   const rotom=r.options.find(o=>o.key==='rotom'),forms=r.options.filter(o=>o.key.startsWith('rotom:')&&o.eligible).length,daily=r.options.filter(o=>o.key.startsWith('raid:')).length;
   text(status,'当前概率预测未来 3000 次首领投球；已核实团闪 '+daily+' 场。洛托姆'+(!rotom?'待核实':rotom.onceUsed?'固定遭遇已完成':!rotom.unlocked?'章节未开放':rotom.night?'夜间候选':'等待夜间')+'，其他可用形态 '+forms+' 种。'+(r.masterBall?'游走神兽会优先用大师球。':'')+'类别基准仅供参考，以原生回执为准。');
   if(!internal){busy=false;needsRefresh=false;selectionRequired=false;renderTargets(previous?.key);render();if(previous&&sameFrame(previous,now)&&previous.build!==build){m=null;needsRefresh=true;selectionRequired=true;text(monitor,'游戏构建已变化，旧 K 不再使用，请手动选择目标。');}else if(previous&&sameFrame(previous,now)){if(previous.key===target.value&&planAt(r,previous.key,previous.K))selectRow({K:previous.K},previous.key);else{m=previous;needsRefresh=true;selectionRequired=true;text(monitor,'原定 K 已变化或错过，请重新选择，不会自动换目标。');}}else recommend();if(!target.value){text(monitor,mode==='target'&&!targetOptions(r,mode).length?'暂无已核实的具体神兽，可查看单独垫刀。':'请选择目标。仅查看不会开始抓取。');}}
   return result;
  }catch(e){if(serial===generation){result=null;frame=null;selectionRequired=false;if(!internal){const now=state();if(previous&&sameFrame(previous,now)){m=previous;needsRefresh=true;}else{m=null;drafts.target=drafts.pad=null;renderTargets();}render();text(monitor,'预测未核实：'+String(e?.message||e)+(m?' · 已保留原定 K，恢复后重新核对。':''));}}}finally{reader?.close();if(readSession?.reader===reader)readSession=null;busy=false;refresh.disabled=false;target.disabled=active();refreshControls();}
 }
 function tick(){
  if(!visible()&&!active()){lastOpen=false;if(readSession&&!readSession.internal){readInterrupted={scope:readSession.scope,revision:readSession.revision};generation++;readSession.reader.close();readSession=null;needsRefresh=true;}return;}
  const v=state(),liveBuild=pool()?.identity?.();if(visible()&&v&&legacyScope!==undefined&&v.scope!==legacyScope)void legacyReview();text(current,v?'当前 K='+v.K+' · 下次 '+(v.K+1):'等待核实 K');
  if(v&&!busy&&!autoTask&&!padActive&&((frame&&!sameFrame(frame,v))||(m&&!sameFrame(m,v))||(liveBuild&&((frame&&liveBuild!==frame.build)||(m&&liveBuild!==m.build))))){
   result=null;frame=null;capability=null;selectionRequired=false;generation++;m=null;monitoring=false;readInterrupted=null;lastOpen=visible();drafts.target=drafts.pad=null;renderTargets();render();text(monitor,'账号或游戏构建已变化，请重新预测');
  }else if(frame&&!liveBuild&&!busy&&!autoTask&&!padActive){
   result=null;frame=null;capability=null;selectionRequired=false;needsRefresh=true;monitoring=false;render();text(monitor,'当前构建暂待核实，原定 K 保留，重新核对后再开始。');
  }
  if(m&&monitoring){
   const phase=monitorState(m,v);
   if(phase==='unknown')text(monitor,'现场待核实，只读监测暂不可用');
   else if(phase==='passed')closePad('已经过预定 K='+m.K+'，已停止监测，请重新预测。');
   else if(phase==='at')text(monitor,'已到目标前一 K；下一次就是 K='+m.K+'，请手动安排抓捕。');
   else text(monitor,'仅监测 K='+m.K+'；还需 '+(m.K-1-v.K)+' 次首领投球');
  }
  if(!padActive){if(!active()&&visible()&&!capability?.verified)prepare();refreshControls(v);}
  if(visible()&&!busy&&!active()&&readInterrupted){const previous=readInterrupted;readInterrupted=null;if(sameFrame(previous,v))void load();}
  else if(visible()&&!lastOpen&&!result&&!busy&&!terminal&&!active())void load();
  lastOpen=visible();
 }
 function show(nextMode){
  if(active()&&nextMode!==mode)return false;
  if(!['target','pad'].includes(nextMode))return false;
  const changed=mode!==nextMode;
  if(changed)drafts[mode]={key:target.value,K:m?.K,frame,source:source.value,terminal,reason:monitor.textContent};
  mode=nextMode;
  for(const [key,t] of Object.entries(tabs)){t.classList.toggle('on',key===mode);t.setAttribute('aria-selected',String(key===mode));}
  box.hidden=false;
  text(heading,mode==='target'?'指定神兽':'独立垫刀');text(caption,mode==='target'?'选择目标神兽':'选择停止类别或自定义 K');box.setAttribute('aria-labelledby',tabs[mode].id);
  if(changed){
   const v=state();if(frame&&v&&(!sameFrame(frame,v)||pool()?.identity?.()!==frame.build)){result=null;frame=null;drafts.target=drafts.pad=null;}
   const draft=drafts[mode];m=null;terminal=false;monitoring=false;text(monitor,'');renderTargets(draft?.key||'');render();
   if(draft?.frame===frame&&draft.K&&v?.K===result?.start&&planAt(result,draft.key,draft.K)){
    selectRow({K:draft.K},draft.key);if(draft.terminal){terminal=true;text(monitor,draft.reason||'任务已停止，刷新后重新核对。');}if([...source.options].some(o=>o.value===draft.source))source.value=draft.source;
   }else if(target.value&&target.value!=='manual'&&v?.K===result?.start)recommend();
   refreshControls(v);
  }
  if(!result&&!busy&&!active()&&visible())void load();
  return true;
 }
 function start(){
  const v=state();if(active()||busy||terminal||needsRefresh||!m||!sameFrame(frame,v)||v.K!==result?.start||!planAt(result,m.key,m.K)){text(monitor,'请先刷新预测，再明确选择目标 K。');return;}
  if(root.PCG_UPDATE_UI?.riskAccepted?.()===false){text(monitor,'请先确认版本使用风险');return;}
  if(root.PCG_OFFLINE_TRANSITION_ALLOWED?.()===false){text(monitor,'现有自动操作运行中，不能同时垫刀。');return;}
  const p=sourcePlan(result,m,v,source.value||'auto',capability),handoff=mode==='target'&&exact(m.key);
  if(!p.ok){text(monitor,p.reason);return;}
  const proof=prepare();if(!p.direct&&(!proof?.verified||!(isRotom(p.source)?proof.rotom:proof.raid))){text(monitor,'原生垫刀规则尚在核实，请等待后再开始。');return;}
  autoTask={...m,chain:true,handoff,sourceKey:p.source?.key||null,sourceLabel:p.direct?'无需垫刀':p.current?'当前团闪':label(p.source)};sample={K:v.K,at:Date.now()};timing='';text(stop,'停止垫刀');refreshControls(v);
  if(p.direct){if(handoff){hold(true);void finishTarget();}else closePad('已到预定 K 前一位，不需要垫刀，直接核对目标。');return;}
  hold(true);padPoll('bossPadArm',{scope:v.scope,revision:v.revision,targetK:m.K,...(p.source?{source:p.source}:{})});
 }
 refresh.onclick=()=>void load();target.onchange=()=>{if(active()||busy)return;page=0;render();recommend();};source.onchange=()=>refreshControls();prev.onclick=()=>{page--;render();};next.onclick=()=>{page++;render();};
 manualSet.onclick=()=>{const K=Number(manual.value),row=planAt(result,'manual',K);if(row)selectRow(row,'manual');else text(monitor,'请输入当前 K 后、未来 3000 次范围内的整数 K。');};
 auto.onclick=start;readOnly.onclick=()=>{if(active()||busy||terminal||needsRefresh||!m||monitorState(m,state())==='unknown'||monitorState(m,state())==='passed')return;monitoring=true;text(stop,'停止监测');tick();};
 stop.onclick=()=>{if(padActive){autoTask=null;padPoll('bossPadCancel');return;}generation++;closePad('已停止任务');};
 for(const [key,t] of Object.entries(tabs))t.onclick=()=>show(key);
 timer=root.setInterval(tick,1000);doc.addEventListener?.('visibilitychange',()=>{if(padActive&&doc.hidden){if(autoTask)autoTask.chain=false;padPoll();}else if(autoTask&&doc.hidden){generation++;closePad('窗口隐藏，已停止选择下一场');}});
 root.addEventListener?.('pagehide',()=>{readSession?.reader.close();readInterrupted=null;readSession=null;if(padActive){autoTask=null;padPoll('bossPadCancel');}else closePad();root.clearInterval(timer);root.clearInterval(padTimer);m=null;generation++;},{once:true});
 renderTargets();render();refreshControls();
 // 仅在玩家打开神兽页时核对旧记录，绝不写回旧授权或调用旧执行器。
 let legacyEpoch=0,legacyScope;
 async function legacyReview(){
  const note=get('legacy');if(!note)return;
  const seq=++legacyEpoch,save=root.PCG_SAVE?.read?.(true),rules=root.PCG_OFFLINE_PREFS;legacyScope=save?scope(save):null;note.hidden=true;
  if(!save||!rules?.legacyReceipt)return;
  try{
   const data=await root.chrome?.storage?.local?.get([rules.JOB,'pcg.offlineAutoUncertain.v1',rules.QUEUE]),current=root.PCG_SAVE?.read?.(true);
   if(seq!==legacyEpoch||!data||!current||scope(current)!==scope(save))return;
   const msg=rules.legacyReceipt(data,current);if(msg){text(note,msg);note.hidden=false;}
  }catch{/* 旧记录暂不可读不授予任何执行权限。 */}
 }
 root.PCG_BOSS_K_UI={open(){void legacyReview();if(!opened&&!active()){opened=true;show('target');}else if(!result&&!busy&&visible()&&!active())void load();tick();},show,todaySummary(save){return active()&&m&&save&&scope(save)===m.scope?{active:true,waiting:monitoring,phase:monitoring?'waiting':'running',reason:plannedLabel+' · 目标 K '+m.K}:null;}};
 if(!outer.hidden)root.PCG_BOSS_K_UI.open();
 return true;
}
const api={hit,matchRows,padCandidates,monitorState,currentRaidKey,targetOptions,planAt,sourcePlan,estimateTime,bind};
if(typeof module==='object'&&module.exports)module.exports=api;else if(!bind(root.document)){const t=root.setInterval(()=>{if(bind(root.document))root.clearInterval(t);},500);root.setTimeout(()=>root.clearInterval(t),10000);}
})(typeof window!=='undefined'?window:globalThis);
