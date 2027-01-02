// 神兽固定 K 只读规划与原生垫刀。目标前一 K 停止，引导玩家原生挑战，不代投、不离线。
(function(root){
'use strict';
const valid=(x,min=0)=>Number.isSafeInteger(x)&&x>=min;
const isRotom=o=>o?.key==='rotom'||typeof o?.key==='string'&&o.key.startsWith('rotom:');
const hit=(draw,prob)=>typeof draw==='number'&&Number.isFinite(draw)&&draw>=0&&draw<1&&typeof prob==='number'&&prob>0&&prob<=1&&draw<Math.pow(prob,.25);
const categories=['daily','mega','world','elite','normal','roam'];
const groupKeys=key=>typeof key==='string'&&key.startsWith('group:')?categories.filter(k=>key.slice(6).split(',').includes(k)):null;
const groupKey=keys=>'group:'+categories.filter(k=>keys.includes(k)).join(',');
function matchRows(result,key='all'){
 if(!result||!valid(result.start)||!Array.isArray(result.draws)||result.draws.length>3000||!Array.isArray(result.options))return [];
 const group=groupKeys(key);
 const opts=key==='all'?result.options.filter(o=>o.base):group?result.options.filter(o=>o.base&&group.includes(o.key)):result.options.filter(o=>o.key===key);
 return result.draws.flatMap((r,i)=>{const matches=opts.filter(o=>hit(r,o.prob));return matches.length?[{K:result.start+i+1,matches}]:[];});
}
// 团闪保底只随同场投球推进；不能当作换来源后仍可兑现的固定 K。
function raidPityPreview(result,key){
 const o=result?.options?.find(x=>x.key===key);
 if(!o||!key.startsWith('raid:')||!valid(result.start)||!Array.isArray(result.draws)||!valid(o.pity)||!valid(o.pityLimit,1)||o.pity>o.pityLimit||!Number.isFinite(o.prob)||o.prob<=0||o.prob>1)return '';
 const n=Math.max(1,o.pityLimit-o.pity);if(n>result.draws.length)return '';
 const first=result.draws.slice(0,n-1).findIndex(r=>hit(r,o.prob));
 return first>=0?'连续打本场：预计先在 K='+String(result.start+first+1)+' 捕获，不会走到保底。':'连续打本场：最迟 K='+String(result.start+n)+' 保底（还需 '+n+' 次）；换来源后需重算。';
}
// 洛托姆及可用固定形态优先；团闪按首次命中或实际保底剩余排序。
function padCandidates(result,K,targetKey,speeds=null){
 if(!result||!valid(result.start)||!valid(K)||K<=result.start+1)return [];
 const needed=K-result.start-1;
 return result.options.filter(o=>isRotom(o)?(o.eligible===true||o.key==='rotom'&&o.eligible===undefined&&o.night===true&&o.unlocked===true&&o.onceUsed===false)&&valid(o.chapter):o.key.startsWith('raid:')&&o.key!==targetKey&&valid(o.pity)&&valid(o.pityLimit,1)&&o.pity<o.pityLimit).map(o=>{
  const first=result.draws.findIndex(r=>hit(r,o.prob)),capacity=Math.min(isRotom(o)?result.draws.length:o.pityLimit-o.pity,first<0?result.draws.length:first+1);
  const ms=speeds?.get(o.key);return {...o,capacity,covered:Math.min(capacity,needed),...(Number.isFinite(ms)&&ms>0?{msPerK:ms}:{})};
 }).filter(o=>o.covered>0).sort((a,b)=>Number(Boolean(b.msPerK))-Number(Boolean(a.msPerK))||(a.msPerK&&b.msPerK?a.msPerK-b.msPerK:0)||Number(isRotom(b))-Number(isRotom(a))||Number(b.key==='rotom')-Number(a.key==='rotom')||b.covered-a.covered||b.capacity-a.capacity||a.key.localeCompare(b.key));
}
// 预估提前捕获后的代垫路线；每次真实回执后仍重新预测，不依照此预览直接发命令。
function padRoutePreview(result,K,targetKey,first,speeds=null){
 if(!first||!valid(result?.start)||!valid(K,1)||K<=result.start+1)return {segments:[],remaining:0};
 let remaining=K-result.start-1,start=result.start,draws=result.draws,options=result.options.slice(),next=first;
 const segments=[];
 while(next&&remaining>0&&options.length){
  const n=Math.min(next.covered,remaining);if(!valid(n,1))break;
  segments.push({key:next.key,count:n});remaining-=n;start+=n;draws=draws.slice(n);options=options.filter(o=>o.key!==next.key);
  next=padCandidates({start,draws,options},K,targetKey,speeds)[0];
 }
 return {segments,remaining};
}
// 额外首领原生失败后会继续投球。只规划预计不命中的连续区间；不提供自动出发权限。
const optionalKind=o=>o?.padRisk&&['normal','elite','mega','world'].includes(o.padRisk.kind)&&typeof o.key==='string'&&(o.key.startsWith('zone:')||o.key.startsWith('world:'));
function optionalProbability(o,count=0){const r=o?.padRisk;if(!r||!valid(count)||!valid(r.tries)||!valid(r.from)||!Number.isFinite(r.p)||r.p<=0||r.p>1||!Number.isFinite(r.growth)||r.growth<0||!Number.isFinite(r.cap)||r.cap<=0||r.cap>1||r.p>r.cap+1e-9)return null;const extra=(Math.max(0,r.tries+count-r.from+1)-Math.max(0,r.tries-r.from+1))*r.growth;return Math.min(r.cap,1,r.p+extra);}
function optionalSources(result,K,targetKey,allowed=new Set(),protectedSet=new Set(),speeds=null,now=Date.now()){
 if(!result||!valid(result.start)||!valid(K)||K<=result.start+1||!Array.isArray(result.options)||!Array.isArray(result.draws))return [];
 const needed=Math.min(K-1-result.start,result.draws.length),target=result.options.find(o=>o.key===targetKey);
 return result.options.filter(o=>optionalKind(o)&&o.key!==targetKey&&(!target||o.foe!==target.foe)&&allowed.has(o.key)&&!protectedSet.has(o.key)).map(o=>{
  const r=o.padRisk,p=optionalProbability(o),expired=r.end!=null&&(!Number.isFinite(r.end)||r.end<=now);let count=0;
  if(r.ready===true&&!expired&&p!=null)for(;count<needed;count++){const pr=optionalProbability(o,count),d=result.draws[count];if(pr==null||!Number.isFinite(d)||d<0||d>=1||hit(d,pr))break;}
  const ms=speeds?.get(o.key);return {...o,capacity:count,covered:count,nextHit:count<needed?result.start+count+1:null,expired,p,...(Number.isFinite(ms)&&ms>0?{msPerK:ms}:{})};
 }).sort((a,b)=>Number(!!b.msPerK)-Number(!!a.msPerK)||(a.msPerK&&b.msPerK?a.msPerK-b.msPerK:0)||b.covered-a.covered||a.key.localeCompare(b.key));
}
function optionalRoute(result,K,targetKey,allowed,protectedSet,speeds=null,preferred=null,now=Date.now()){
 if(!result||!valid(result.start)||!valid(K,1)||!Array.isArray(result.draws))return {segments:[],remaining:0,until:null};
 const sources=optionalSources(result,K,targetKey,allowed,protectedSet,speeds,now).filter(o=>o.padRisk.ready===true&&!o.expired&&o.p!=null),counts=new Map(),segments=[];let k=result?.start??0,prior=preferred;
 for(;k<K-1&&k-result.start<result.draws.length;k++){
  const d=result.draws[k-result.start],safe=o=>{const p=optionalProbability(o,counts.get(o.key)||0);return p!=null&&Number.isFinite(d)&&d>=0&&d<1&&!hit(d,p);};
  const o=sources.find(x=>x.key===prior&&safe(x))||sources.find(safe);if(!o)break;counts.set(o.key,(counts.get(o.key)||0)+1);
  if(segments.at(-1)?.key===o.key)segments.at(-1).until=k+1;else segments.push({key:o.key,from:k+1,until:k+1});prior=o.key;
 }
 return {segments,remaining:Math.max(0,K-1-k),until:k};
}
function activeOptionalZone(s,o){const z=s?.adv?.zone;if(!z||!optionalKind(o)||z.id!==o.id||z.foe!==o.foe||z.riddle)return false;return o.chroma?z.elite===5&&z.chroma===2&&!z.mcap:o.megaZone?z.elite===1&&z.mcap===true&&!z.chroma:!z.elite&&!z.chroma&&!z.mcap;}
const currentRaidKey=v=>v?.raid?'raid:'+v.raid.reg+':'+v.raid.date+':'+v.raid.id:null;
const exact=key=>typeof key==='string'&&(key.startsWith('zone:')||key.startsWith('raid:')||key.startsWith('world:')||key.startsWith('roam:'));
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
function sourcePlan(result,m,v,choice='auto',caps=null,speeds=null){
 if(!m||!sameFrame(m,v)||v.K>=m.K)return {ok:false,reason:'目标 K 或当前账号待核实'};
 const gap=m.K-1-v.K,raid=currentRaidKey(v),candidates=padCandidates(result,m.K,m.key,speeds).filter(o=>!caps?.verified||(isRotom(o)?caps.rotom:caps.raid)),best=candidates[0];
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
// 插件自有存储，仅用于找回计划；恢复记录本身永远不授予原生动作权限。
const checkpointKey=scope=>'pcg.bossPadCheckpoint.v1:'+scope;
const checkpointTTL=6*60*60*1000;
function readCheckpoint(record,v,build,now=Date.now()){
 if(!record||record.v!==1||record.scope!==v?.scope||record.build!==build||!valid(record.K,1)||!valid(record.lastK)||!valid(v.K)||typeof record.key!=='string'||record.key.length>150||!['target','pad'].includes(record.mode)||!Number.isFinite(record.at)||now<record.at||now-record.at>checkpointTTL||!Number.isFinite(record.expiresAt)||now>record.expiresAt||record.expiresAt>record.at+checkpointTTL||!['pending','armed','paused','uncertain','ended','reached','stopped','missed','target-pending','target-armed','target-caught','target-missed'].includes(record.phase))return null;
 return {...record,passed:v.K>=record.K,regressed:v.K<record.lastK,sourceChanged:!!v.raid&&currentRaidKey(v)!==record.sourceKey,throwsRegressed:valid(v.throws)&&valid(record.throws)&&v.throws<record.throws};
}
function resumableCheckpoint(record,v,saved){
 if(!record?.resume||record.optional===true||record.passed||record.regressed||record.sourceChanged||record.throwsRegressed||!valid(record.throws)||!valid(v?.throws)||saved?.stats?.throws!==v.throws||(saved?.bossN??0)!==v.K||v.throws-record.throws!==v.K-record.lastK)return false;
 if(record.phase==='armed'){const e=saved.adv?.event;return !!v.raid&&currentRaidKey(v)===record.sourceKey&&e?.raid===true&&e.reg===v.raid.reg&&e.date===v.raid.date&&e.id===v.raid.id;}
 // 仅实际原生退出/提前捕获成功落盘，且离开后 K 未推进，才可继续已授权的剩余任务。
 return ['stopped','ended'].includes(record.phase)&&!v.raid&&v.K===record.lastK&&!saved.adv?.event&&!saved.adv?.zone;
}
// 不把每一帧 lastTick/血量变化当成试算失效；关键队伍、等级、配置、库存及活动状态必须保持一致。
function paceFingerprint(s){if(!s)return null;const ids=new Set([...(s.team||[]),...Object.entries(s.eventTeams||{}).filter(([k])=>k.startsWith('raid:')||k.startsWith('zone:')).flatMap(([,team])=>team||[])]);return JSON.stringify([s.trainer?.since,s.trainer?.id,s.bossN??0,s.team,s.eventTeams,s.teamAway,s.mons?.filter(m=>ids.has(m.uid)).map(m=>[m.uid,m.id,m.level,m.rank,m.shiny,m.taste,m.ban,m.lent]),s.adv?.unlocked,s.adv?.chapter,s.adv?.speed,s.adv?.capture,s.adv?.gifts,s.travel,s.buffs,s.items,s.legTries,s.elite,s.wb,s.megaRaid,s.raids]);}
function bind(doc){
 const get=k=>doc.getElementById('pc-boss-k'+(k?'-'+k:''));
 const box=get(),outer=doc.getElementById('pc-offline-panel'),tabs={target:get('tab-target'),pad:get('tab-pad')};
 const current=get('current'),heading=get('heading'),status=get('status'),target=get('target'),caption=get('target-caption'),list=get('rows'),refresh=get('refresh'),prev=get('prev'),next=get('next'),pages=get('page'),monitor=get('monitor'),stop=get('stop'),auto=get('auto-stop'),source=get('source'),sourceRow=get('source-row'),readOnly=get('readonly'),advanced=get('advanced'),manual=get('manual'),manualField=get('manual-field'),manualSet=get('manual-set'),plan=get('plan'),planName=get('plan-name'),planK=get('plan-k'),gapEl=get('gap'),planSource=get('plan-source'),planNote=get('plan-note');
 if(![box,outer,...Object.values(tabs),current,heading,status,target,caption,list,refresh,prev,next,pages,monitor,stop,auto,source,sourceRow,readOnly,advanced,manual,manualField,manualSet,plan,planName,planK,gapEl,planSource,planNote].every(Boolean)||box.dataset.bound)return false;
 box.dataset.bound='1';
 let capability=null,targetActive=false,targetComplete=false;const targetOpt=get('auto-target'),targetOptRow=get('auto-target-row');
 let mode='target',result=null,frame=null,busy=false,page=0,m=null,monitoring=false,timer=null,padTimer=null,padActive=false,autoTask=null,holding=false,generation=0,plannedLabel='',sample=null,timing='',terminal=false,needsRefresh=false,opened=false,lastOpen=false;
 const paceButton=get('pace'),paceRow=get('pace-row'),paceNote=get('pace-note'),paceEstimates=new Map();let paceSession=null,paceResult=null,paceRaw=null;
 const categoriesBox=get('categories'),speeds=new Map(),optionalKeys=new Set(),optionalBox=get('optional'),optionalList=get('optional-list'),optionalHint=get('optional-hint'),optionalExit=get('optional-exit'),optionalRun=get('optional-run');let speedScope=null,chosen=['daily'],optionalWatch=null,optionalProtected=new Set(),optionalCache=null,optionalMemo=null,protectionMemo=null;
 const selectedKey=()=>target.value==='group'?groupKey(chosen):target.value;
 function clearPace(message=''){paceSession?.close();paceSession=null;paceEstimates.clear();paceResult=null;paceRaw=null;optionalCache=null;if(paceButton)text(paceButton,'试算垫刀速度（只读）');if(paceNote)text(paceNote,message);}
 const paceText=o=>{const e=paceEstimates.get(o.key),measured=speeds.get(o.key);return measured?'实测 '+Math.round(measured/1000)+' 秒/K':!e?'未实测秒/K':e.msPerK?Math.round(e.msPerK/1000)+' 秒/K（隔离试算 '+e.samples+' 球、'+e.bossSamples+' 场，失败 '+Math.round(e.failureRate*100)+'%）':'试算无投球样本，不估速度'+(e.bossSamples?'（'+e.bossSamples+' 场败退）':'');};
 function syncSpeed(v){const key=v&&v.scope+'|'+v.revision+'|'+pool()?.identity?.();if(key!==speedScope){clearPace();speeds.clear();optionalKeys.clear();if(optionalRun)optionalRun.checked=false;optionalCache=null;optionalWatch=null;speedScope=key;}}
 let priorRoute=null,recovered=null,restoreScope=null,checkpoint=null,resumeWanted=false,resumeOnVisible=false,resumeUntil=0,writeQueue=Promise.resolve();
 const drafts={target:null,pad:null};let readSession=null,readInterrupted=null,selectionRequired=false;
 const pageSize=10,state=()=>root.PCG_NATIVE_NAVIGATION?.bossState?.()||null,pool=()=>root.PCG_RAID_POOL;
 const text=(e,s)=>{if(e.textContent!==s)e.textContent=s;};
 const scope=s=>s?.trainer?.since+':'+s?.trainer?.id+'|'+(s?.link?s.link.from+'>'+s.link.to+':'+s.link.side:'all');
 const label=o=>o.base?o.label+(o.key==='rotom'&&o.onceUsed?'（遭遇已完成）':''):(root.PCG_MON_VISUALS?.name?.(o.foe||o.id)||'#'+(o.foe||o.id))+' · '+o.label+(o.region?' · '+o.region:'');
 const sourceSupported=o=>!!o&&capability?.target===true&&(o.id===493?capability?.targetWorld===true:o.key.startsWith('raid:')?capability?.targetRaid===true:o.megaZone?capability?.targetMega===true:o.chroma?capability?.targetElite===true:capability?.targetNormal!==false);
 const autoSupported=o=>!!o&&!o.roaming&&exact(o.key)&&sourceSupported(o);
 const prepare=()=>{capability=root.PCG_NATIVE_NAVIGATION?.bossPad?.('bossPadCheck')||null;return capability;};
 const active=()=>monitoring||padActive||targetActive||!!autoTask;
 const visible=()=>!outer.hidden&&!doc.hidden&&!doc.getElementById('pc-panel')?.hidden;
 const hold=on=>{root.PCG_BOSS_PAD_ACTIVE=on;if(holding===on)return;holding=on;root.dispatchEvent?.(new root.CustomEvent('pcg-boss-pad-hold',{detail:on}));};
 function persist(phase,K=state()?.K){
  const v=state(),task=autoTask||m,store=root.chrome?.storage?.local;
  if(!store?.set||!task||!sameFrame(task,v)||!valid(K)||K!==v.K||!task.build)return null;
  const record={v:1,scope:task.scope,build:task.build,key:task.key,K:task.K,lastK:K,throws:valid(v.throws)?v.throws:null,mode,phase,autoCapture:autoTask?autoTask.autoCapture===true:checkpoint?.autoCapture===true,resume:resumeWanted,expiresAt:resumeUntil||checkpoint?.expiresAt||Date.now()+checkpointTTL,sourceKey:autoTask?.sourceKey||checkpoint?.sourceKey||null,optional:autoTask?.optionalArm===true,sourceStopK:autoTask?.sourceStopK??null,at:Date.now(),unavailable:[...(autoTask?.unavailable||checkpoint?.unavailable||[])].slice(0,20),speeds:[...speeds.entries()].slice(0,20)};
  if(checkpoint&&['phase','autoCapture','resume','expiresAt','lastK','sourceKey','optional','sourceStopK','K','key','scope','build'].every(k=>checkpoint[k]===record[k]))return writeQueue;
  checkpoint=record;
  writeQueue=writeQueue.then(()=>store.set({[checkpointKey(record.scope)]:record})).catch(()=>false);return writeQueue;
 }
 async function recover(v,build){
  if(restoreScope===v.scope)return null;const store=root.chrome?.storage?.local;
  restoreScope=v.scope;if(!store?.get)return null;
  try{await writeQueue;const key=checkpointKey(v.scope),data=await store.get([key]),record=readCheckpoint(data?.[key],v,build);if(record){checkpoint=record;for(const pair of record.speeds||[])if(Array.isArray(pair)&&typeof pair[0]==='string'&&Number.isFinite(pair[1])&&pair[1]>=300&&pair[1]<=300000)speeds.set(pair[0],pair[1]);}return record;}catch{return null;}
 }
 function optionalProtection(v=state()){
  const blocked=new Set(),target=result?.options.find(o=>o.key===m?.key),save=root.PCG_SAVE?.read?.(),W=root.PCG_WISHLIST,owner=W?.scope?.(save),lists=owner===v?.scope?['road','egg'].map(kind=>W.get(kind,owner)):[];
  const wishesReady=lists.length===2&&lists.every(x=>x?.ready===true),items=wishesReady?lists.flatMap(x=>x.items||[]):[],key=JSON.stringify([v?.scope,m?.key,wishesReady,items.map(x=>[x.mode,x.id])]);
  if(protectionMemo?.result===result&&protectionMemo.key===key)return protectionMemo.value;
  for(const o of result?.options||[])if(optionalKind(o)){const family=W?.familyRoot?.(save,o.foe);if(m?.key===o.key||target&&target.foe===o.foe||!wishesReady||items.some(x=>x.mode==='fam')&&!valid(family,1)||Number.isFinite(W?.priority?.(items,o.foe,family)))blocked.add(o.key);}
  const value={blocked,wishesReady};protectionMemo={result,key,value};return value;
 }
 function renderOptional(v=state()){
  if(!optionalList||!optionalBox||!m||active()||!optionalBox.open&&!optionalKeys.size)return;
  const {blocked,wishesReady}=optionalProtection(v);optionalProtected=blocked;const cacheKey=JSON.stringify([m?.K,m?.key,wishesReady,[...blocked],[...optionalKeys]]);
  if(optionalCache?.result===result&&optionalCache?.key===cacheKey)return;optionalCache={result,key:cacheKey};optionalList.replaceChildren();
  const options=(result?.options||[]).filter(optionalKind);optionalBox.hidden=!m||!options.length||active();
  for(const o of options){const row=doc.createElement('label'),check=doc.createElement('input'),span=doc.createElement('span');check.type='checkbox';check.id='pc-boss-k-optional-source-'+o.key;check.dataset.source=o.key;check.checked=optionalKeys.has(o.key)&&!blocked.has(o.key);check.disabled=blocked.has(o.key)||active()||busy;if(check.disabled)optionalKeys.delete(o.key);
   const counts=optionalSources(result,m?.K,m?.key,new Set([o.key]),blocked,speeds),choice=counts[0],p=optionalProbability(o),risk=o.padRisk;
   span.textContent=label(o)+' · '+(p==null?'概率待核对':(p*100).toFixed(2)+'%')+' · '+(blocked.has(o.key)?(wishesReady?'目标/愿望清单保护':'愿望清单待核对'):!risk.ready?risk.reason||'原生条件待核对':choice?.expired?'活动已过期':(choice?.covered||0)+' K 预计不命中')+(risk.end?' · 截止 '+new Date(risk.end).toLocaleString('zh-CN'):'')+' · '+paceText(o)+(risk.historyMs?' · 历史战斗 '+Math.round(risk.historyMs/1000)+'秒（非实测投球）':'');
   check.onchange=()=>{if(active()||busy||optionalProtected.has(o.key))return;if(check.checked)optionalKeys.add(o.key);else optionalKeys.delete(o.key);optionalCache=null;sources(source.value);refreshControls();};row.append(check,span);optionalList.append(row);
  }
  if(optionalHint)text(optionalHint,'四类逐个勾选，默认关闭。另开启前台自动垫刀后才发起；原生失败会继续投球，失联可能消耗下一 K，不能保证硬停。'+(!wishesReady?' 正在核对两份愿望清单。':''));
 }
 function optionalSelection(v=state()){
  if(!optionalKeys.has(source.value)||!m||!sameFrame(frame,v))return null;
  const {blocked}=optionalProtection(v);optionalProtected=blocked;
  const key=JSON.stringify([m.K,m.key,source.value,[...optionalKeys],[...blocked],Math.floor(Date.now()/60000)]);if(optionalMemo?.result!==result||optionalMemo?.key!==key)optionalMemo={result,key,source:optionalSources(result,m.K,m.key,optionalKeys,blocked,speeds).find(o=>o.key===source.value)||null,route:null};return optionalMemo.source;
 }
 function refreshControls(v=state()){
  const running=active();for(const t of Object.values(tabs))t.disabled=running;
  target.parentElement.hidden=running;target.disabled=busy||running;
  if(categoriesBox)categoriesBox.hidden=running||mode!=='pad'||target.value!=='group';
  manualField.hidden=running||mode!=='pad'||target.value!=='manual';advanced.hidden=running;
  refresh.hidden=running;refresh.disabled=busy;stop.hidden=!running;if(optionalBox)optionalBox.hidden=running||!m||!(result?.options||[]).some(optionalKind);if(optionalExit){optionalExit.hidden=true;optionalExit.disabled=true;}if(optionalRun)optionalRun.disabled=running||busy;if(paceRow)paceRow.hidden=running||!m||!result;if(paceButton)paceButton.disabled=running||busy||!m||!result;
  plan.hidden=!m;sourceRow.hidden=!m||running;source.disabled=busy||running;auto.hidden=true;readOnly.hidden=true;
  const exactTarget=m&&result?.options.find(o=>o.key===m.key);if(targetOptRow)targetOptRow.hidden=running||mode!=='target'||!autoSupported(exactTarget);
  if(targetOpt)targetOpt.disabled=running||busy||targetOptRow?.hidden;
  if(!m)return;
  text(planName,plannedLabel);text(planK,'K '+m.K.toLocaleString('zh-CN'));
  const phase=monitorState(m,v),gap=phase==='unknown'?'待核实':phase==='passed'?'已过点':Math.max(0,m.K-1-v.K)+' 次';
  text(gapEl,gap);
  if(running){
   if(optionalWatch){text(planSource,optionalWatch.label);text(planNote,'仅观察用户手动开启的原生来源；预计安全至 K '+optionalWatch.until+'，失联无法保证停止。');const s=root.PCG_SAVE?.read?.();if(optionalExit&&v&&s&&(s.bossN??0)===v.K&&scope(s)===v.scope&&activeOptionalZone(s,optionalWatch.source)){optionalExit.hidden=false;optionalExit.disabled=false;optionalExit.dataset.source=optionalWatch.key;}return;}
   text(planSource,monitoring?'仅监测':autoTask?.sourceLabel||'核对垫刀来源');
   text(planNote,timing||(monitoring?'只读，不会自动推进或抓取。':'捕获垫刀来源后核对余量；目标前一 K 停止。'));
   return;
  }
  if(terminal||needsRefresh){text(planSource,'已停止 / 待核对');text(planNote,'原定 K 保留供核对；刷新预测后才能再次开始。');return;}
  if(!sameFrame(frame,v)||v.K!==result?.start||phase==='passed'){
   text(planSource,'待刷新');text(planNote,'实时 K 或游戏依据已变。刷新预测后再开始，不自动换 K。');return;
  }
  renderOptional(v);const chosenOptional=optionalSelection(v);if(chosenOptional){const route=optionalMemo.route??=optionalRoute(result,m.K,m.key,optionalKeys,optionalProtected,speeds,chosenOptional.key);const canAuto=optionalRun?.checked===true&&capability?.optionalPad===true&&sourceSupported(chosenOptional)&&chosenOptional.covered>0;text(planSource,label(chosenOptional)+(canAuto?'（前台自动）':'（仅手动）'));text(planNote,(chosenOptional.covered?'预计连续 '+chosenOptional.covered+' 次不命中，至 K '+(result.start+chosenOptional.covered)+'。':'下一球预计命中或条件未核实，勿用此来源。')+(route.segments.length?' 建议手动路线：'+route.segments.map(x=>label(result.options.find(o=>o.key===x.key))+' K'+x.from+'–'+x.until).join(' → ')+(route.remaining?'；剩余 '+route.remaining+' K 无可核实代垫。':'。'):' 无安全代垫。')+(canAuto?' 前台自动垫刀在安全边界尝试原生退出并换已授权来源；失联可能继续。':' 不自动开始；手动原生进入后仅监测，失联可能消耗下一球。'));auto.hidden=!canAuto;auto.disabled=busy;text(auto,'开始前台自动垫刀');readOnly.hidden=false;text(readOnly,'监测手动来源');return;}
  const p=sourcePlan(result,m,v,source.value||'auto',capability,speeds),direct=p.direct;
  text(planSource,direct?'无需垫刀':p.current?(p.gap?'当前团闪':'当前团闪 · 原生立即退出'):p.source?label(p.source):'无可用垫刀来源');
  const proofReady=direct||capability?.verified&&(isRotom(p.source)?capability.rotom:capability.raid);
  // 同一预测、目标和来源只计算一次；空闲轮询不重复扫描未来 3000 K。
  const routeKey=p.source&&[m.K,m.key,p.source.key,capability?.verified,capability?.raid,capability?.rotom].join('|');
  if(routeKey&&(!priorRoute||priorRoute.result!==result||priorRoute.key!==routeKey))priorRoute={result,key:routeKey,value:padRoutePreview({...result,options:result.options.filter(o=>!capability?.verified||(isRotom(o)?capability.rotom:capability.raid))},m.K,m.key,p.source,speeds)};
  const forecast=routeKey?priorRoute.value:null;
  const autoChosen=!!(targetOpt?.checked&&!targetOptRow?.hidden);
  const manualNote=mode==='target'&&exactTarget&&!autoSupported(exactTarget)?(exactTarget.roaming?' 普通游走仅自然遭遇，不会主动生成或代投。':' 此类别/构建尚无已核实的一次自动投球契约，到点后手动原生挑战。'):'';
  const routeNote=forecast&&forecast.segments.length>1?' 预计来源：'+forecast.segments.map(x=>label(result.options.find(o=>o.key===x.key))+' '+x.count+' K').join(' → ')+(forecast.remaining?'；还差 '+forecast.remaining+' K 待重新核实。':'。'):'';

  text(planNote,!p.ok?p.reason:!proofReady?'正在核对当前游戏原生垫刀接口。':direct?(autoChosen?'已到目标前一 K，按已确认原生条件挑战此神兽一次。':'已到目标前一 K，无需再推进。')+manualNote:p.current&&!p.gap?'已到目标前一 K，立即原生退出当前团闪。'+(autoChosen?'核实后抓指定神兽一次。':'不再投球。')+manualNote:'洛托姆/团闪仅持续前台监测停止，隐藏或失联可能继续投球；'+(autoChosen?'到点核实后抓指定神兽一次。':'到点停止，不代投目标。')+(p.source&&p.source.capacity<p.gap?' 本来源预计最多推进 '+p.source.capacity+' K，提前捕获后会核对余量并换已授权的来源。':'')+routeNote+(optionalRun?.checked&&optionalKeys.size?' 另已确认 '+optionalKeys.size+' 个额外来源，可用时在默认源后核对；失联风险相同。':'')+manualNote);
  auto.hidden=!p.ok||!proofReady||mode==='pad'&&direct;auto.disabled=busy;
  text(auto,mode==='target'&&direct?(autoChosen?'抓指定神兽（一次）':'查看原生挑战指引'):p.current&&!p.gap?(autoChosen?'原生退出并抓此神兽':'立即退出，保留目标 K'):recovered?'重新核对并继续':autoChosen?'开始垫刀，到点抓指定神兽':'开始垫刀，到点停止');
  readOnly.hidden=false;text(readOnly,'仅监测');
 }
 function closePad(reason){
  padActive=false;targetActive=false;autoTask=null;monitoring=false;optionalWatch=null;root.clearInterval(padTimer);padTimer=null;sample=null;timing='';terminal=true;needsRefresh=true;hold(false);
  if(reason)text(monitor,reason);
  refreshControls();
 }
 function progress(K){
  if(!valid(K)||!m)return;
  text(gapEl,K>=m.K?'已过点':Math.max(0,m.K-1-K)+' 次');
  if(sample&&K<m.K){timing=estimateTime(sample,K,m.K-1-K,Date.now());if(timing)text(planNote,timing);}
 }
 function arm(fields){
  const task=autoTask,optional=optionalKind(fields.source);if(optional){resumeWanted=false;const target=result?.options.find(o=>o.key===task?.key);fields={...fields,optional:true,consent:true,startK:state()?.K,startThrows:state()?.throws,stopK:state()?.K+fields.source.covered,targetKey:task?.key,protectedFoe:target?.foe??null};task.optionalArm=true;task.sourceStopK=fields.stopK;}else{task.optionalArm=false;task.sourceStopK=null;}const receipt=persist('pending',state()?.K);
  if(!receipt){if(root.chrome?.storage?.local?.set){closePad('提交前未能确认恢复记录和原生 K，未发起操作');return;}padPoll(optional?'bossPadOptionalArm':'bossPadArm',fields);return;}
  void receipt.then(ok=>{if(autoTask!==task)return;if(!sameFrame(task,state())||state().K!==sample?.K||doc.hidden||pool()?.identity?.()!==task.build){resumeWanted=false;void persist('uncertain');closePad('提交前账号、K、构建或页面状态变化，未发起操作。');return;}if(ok===false){resumeWanted=false;void persist('uncertain');closePad('垫刀恢复记录写入失败，未提交原生操作');return;}padPoll(optional?'bossPadOptionalArm':'bossPadArm',fields);});
 }
 function padPoll(command='bossPadPoll',fields={}){
  const r=root.PCG_NATIVE_NAVIGATION?.bossPad?.(command,fields);
  if(!r){resumeWanted=false;void persist('uncertain');closePad('原生自动停接口暂不可用，请立即手动核对当前团战。');return;}
  text(monitor,r.reason+(valid(r.K)?' · K='+r.K:''));
  progress(r.K);
  if(['armed','reached','ended','optional-ended'].includes(r.phase)&&autoTask&&sample&&sameFrame(autoTask,state())&&r.K===state().K&&r.K>(sample.measuredK??sample.K)&&pool()?.identity?.()===autoTask.build){
   const now=Date.now(),elapsed=now-(sample.measuredAt??sample.at),count=r.K-(sample.measuredK??sample.K),key=autoTask.sourceKey,ms=elapsed/count;
   sample.measuredK=r.K;sample.measuredAt=now;
   if(key&&ms>=300&&ms<=300000){syncSpeed(state());speeds.set(key,speeds.has(key)?speeds.get(key)*.7+ms*.3:ms);}
  }
  if(['missed','uncertain','reached'].includes(r.phase))resumeWanted=false;
  if(['armed','reached','ended','optional-ended','stopped','missed','uncertain'].includes(r.phase))void persist(r.phase==='optional-ended'?'ended':r.phase,r.K);
  if(r.phase==='armed'){const first=!padActive;padActive=true;hold(true);text(stop,'停止垫刀');if(!padTimer)padTimer=root.setInterval(()=>padPoll(),100);if(first)refreshControls();}
  else if(r.phase==='reached'&&autoTask?.handoff){autoTask.parkNote=r.reason.includes('；')?r.reason.slice(r.reason.indexOf('；')):'';padActive=false;root.clearInterval(padTimer);padTimer=null;void finishTarget();}
  else if(r.phase==='unusable'&&autoTask?.chain&&autoTask.sourceKey){(autoTask.unavailable??=new Set()).add(autoTask.sourceKey);padActive=false;root.clearInterval(padTimer);padTimer=null;void chainNext(true);}
  else if(r.phase==='optional-ended'&&autoTask?.chain){padActive=false;root.clearInterval(padTimer);padTimer=null;void chainNext();}
  else if(r.phase==='ended'&&autoTask?.chain){if(autoTask.sourceKey)(autoTask.unavailable??=new Set()).add(autoTask.sourceKey);padActive=false;root.clearInterval(padTimer);padTimer=null;void chainNext();}
  else {if(r.phase!=='stopped'&&!['reached','missed','uncertain'].includes(r.phase)){resumeWanted=false;void persist('uncertain',r.K);}closePad();}
 }
 async function chainNext(unchanged=false){
  const task=autoTask;if(!task)return;hold(true);
  text(monitor,'当前垫刀来源结束；重新核对剩余 K 和其他可用来源…');
  const r=await load(true);if(autoTask!==task)return;
  const v=state();if(!r||!sameFrame(task,v)||pool()?.identity?.()!==task.build||v.K>=task.K||sample&&(unchanged?v.K!==sample.K:v.K<=sample.K)){resumeWanted=false;void persist('uncertain');closePad('账号、K 或原生回执未确认推进，已停止垫刀');return;}
  if(v.K===task.K-1){if(task.handoff)await finishTarget();else{resumeWanted=false;void persist('reached',v.K);closePad('已经到达预定 K 前一位，等待指定神兽');}return;}
  if(task.key!=='manual'&&!planAt(r,task.key,task.K)){resumeWanted=false;void persist('uncertain');closePad('指定 K 的目标概率已变化，暂停重新核对');return;}
  const optional=task.optionalAllowed?.size&&optionalRun?.checked&&capability?.optionalPad===true?optionalSources(r,task.K,task.key,task.optionalAllowed,optionalProtection(v).blocked,speeds).filter(o=>o.covered>0&&sourceSupported(o)&&!task.unavailable?.has(o.key)):[];const base=task.optionalOnly?null:padCandidates(r,task.K,task.key,speeds).find(o=>!task.unavailable?.has(o.key)&&(!capability?.verified||(isRotom(o)?capability.rotom:capability.raid)));const alternative=optional[0],faster=base&&alternative&&Number.isFinite(speeds.get(base.key))&&Number.isFinite(speeds.get(alternative.key))&&speeds.get(alternative.key)<speeds.get(base.key)*.95;const best=faster?alternative:base||alternative;if(!best){resumeWanted=false;void persist('paused');closePad('暂无下一处已核实垫刀来源，保留原目标 K='+task.K+'，不自动切换其他玩法');return;}
  task.sourceLabel=label(best);task.sourceKey=best.key;sample={K:v.K,at:Date.now()};timing='';
  arm({scope:v.scope,revision:v.revision,targetK:task.K,source:best});
 }
 function targetPoll(command='bossPadTargetPoll',fields={}){
  const reply=root.PCG_NATIVE_NAVIGATION?.bossPad?.(command,fields);
  resumeWanted=false;
  if(!reply){void persist('uncertain');closePad('指定神兽原生回执未知，不重复出发');return;}
  text(monitor,reply.reason+(valid(reply.K)?' · K='+reply.K:''));
  if(reply.phase==='target-armed'){targetActive=true;void persist('target-armed',reply.K);hold(true);if(!padTimer)padTimer=root.setInterval(()=>targetPoll(),100);return;}
  const phase=['target-caught','target-missed','stopped'].includes(reply.phase)?reply.phase:'uncertain';
  targetComplete=reply.phase==='target-caught';void persist(phase,reply.K);closePad(reply.reason||'指定目标已停止，不重发');
 }
 async function autoTarget(task,o,v){
  resumeWanted=false;const receipt=persist('target-pending',v.K);
  if(!receipt&&root.chrome?.storage?.local?.set){closePad('指定目标恢复记录未核实，不自动抓捕');return;}
  if(receipt&&await receipt===false){closePad('指定目标恢复记录写入失败，不自动抓捕');return;}
  if(autoTask!==task||!sameFrame(task,state())||state().K!==task.K-1||pool()?.identity?.()!==task.build||doc.hidden||targetOpt?.checked!==true){if(autoTask===task)closePad('指定抓捕授权或 K 已变化，未出发');return;}
  targetPoll('bossPadTargetArm',{scope:v.scope,revision:v.revision,targetK:task.K,source:o,consent:true});
 }
 async function finishTarget(){
  const task=autoTask;if(!task)return;
  text(monitor,'已到指定 K 前一位，正在核实所选神兽的实际捕获条件…');
  const r=await load(true);if(autoTask!==task)return;const v=state(),o=r?.options.find(x=>x.key===task.key);
  if(!r||!sameFrame(task,v)||pool()?.identity?.()!==task.build||v.K!==task.K-1||!exact(o?.key)||!planAt(r,task.key,task.K)){
   resumeWanted=false;void persist('uncertain');closePad('目标、捕获概率或 K 已变化。已停止，不代选其他目标。');return;
  }
  if(task.autoCapture&&targetOpt?.checked===true&&prepare()?.target===true&&autoSupported(o)){await autoTarget(task,o,v);return;}
  const targetName=label(o);if(o.roaming){resumeWanted=false;void persist('reached',v.K);closePad('垫刀完成：下一球 K='+task.K+' 留给「'+targetName+'」。请等待原生地图自然遭遇'+(o.chapterName?'（上次原生记录：'+o.chapterName+'，位置可能变化）':'')+'。'+(task.parkNote||'')+(o.masterBall?'若游戏中仍有大师球，原生会优先消耗；当前预测依据保存库存，实际以游戏为准，插件不会代用。':'插件不主动生成或代投。'));return;}
  const where=o.key.startsWith('raid:')?'每日团闪活动':o.id===493?'世界首领活动':o.megaZone?'超级团体战活动':o.chroma?'地图中的异色神兽挑战':'地图中的神兽区域';
  resumeWanted=false;void persist('reached',v.K);closePad('垫刀完成：下次首领投球是 K='+task.K+'。请前往原生'+where+'挑战「'+targetName+'」，不要先打其他首领。插件不代投，结果以入包为准。'+(task.parkNote||''));
 }
 function sources(preserve='auto'){
  source.replaceChildren();function option(key,title){const el=doc.createElement('option');el.value=key;el.textContent=title;source.append(el);}
  option('auto','自动推荐');if(state()?.raid)option('current','当前正在打的每日团闪');
  for(const o of padCandidates(result,m?.K,m?.key,speeds))option(o.key,label(o)+' · 预计可推进 '+o.covered+' K'+(o.msPerK?' · 实测 '+Math.round(o.msPerK/1000)+' 秒/K':''));
  const blocked=optionalKeys.size?optionalProtection().blocked:new Set();optionalProtected=blocked;for(const o of optionalSources(result,m?.K,m?.key,optionalKeys,blocked,speeds))option(o.key,label(o)+' · 可选，预计 '+o.covered+' K');source.value=[...source.options].some(o=>o.value===preserve)?preserve:'auto';sourceRow.hidden=!m;renderOptional();
 }
 function selectRow(row,key){
  const v=state();
  if(active()||busy||!sameFrame(frame,v)||v.K!==result?.start||!planAt(result,key,row.K)){text(monitor,'该 K 已错过或现场已变化，请先刷新预测');return;}
  recovered=null;targetComplete=false;if(targetOpt)targetOpt.checked=false;m={K:row.K,key,scope:v.scope,revision:v.revision,build:frame.build};const o=result.options.find(x=>x.key===key);plannedLabel=o?label(o):key==='manual'?'自定义停止点':groupKeys(key)?'所选类别 · 最近命中':'全部类别 · 选定命中';
  terminal=false;if(selectionRequired){selectionRequired=false;needsRefresh=false;}text(monitor,'');sources();refreshControls(v);
 }
 function recommend(){
  m=null;plannedLabel='';terminal=false;text(monitor,'');
  const key=selectedKey();if(!key){refreshControls();return;}
  if(key==='manual'){refreshControls();return;}
  const row=matchRows(result,key)[0];
  if(row)selectRow(row,key);else{text(monitor,groupKeys(key)?.length===0?'至少选择一个停止类别':'未来 3000 次首领投球无此目标命中');refreshControls();}
 }
 function render(){
  list.replaceChildren();const key=selectedKey()||'all',rows=matchRows(result,key),max=Math.max(1,Math.ceil(rows.length/pageSize));page=Math.max(0,Math.min(page,max-1));text(pages,result?rows.length+' 个 K · '+(page+1)+'/'+max:'');prev.disabled=page===0;next.disabled=page>=max-1;
  if(!result){text(list,'刷新预测，核对当前构建及账号');return;}
  if(key==='manual'){text(list,'自定义 K 不要求命中类别；到目标前一 K 停止。');return;}
  const pity=raidPityPreview(result,key);
  if(!rows.length&&!pity){text(list,'未来3000次无此概率命中点');return;}
  if(pity){const note=doc.createElement('div');note.textContent=pity;list.append(note);}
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
 function renderTargets(selected=selectedKey()){
  target.replaceChildren();function option(parent,key,title){const o=doc.createElement('option');o.value=key;o.textContent=title;parent.append(o);}
  option(target,'',result?(mode==='target'?'请选择具体神兽':'请选择停止类别或自定 K'):'等待核实真实目标');
  if(mode==='pad'){option(target,'all','全部类别 · 最近命中');option(target,'group','多类别 · 最近命中');option(target,'manual','自定义停止 K');}
  const opts=targetOptions(result,mode),groups=mode==='target'?[['可核实具体神兽',opts]]:[['类别基准',opts.filter(o=>o.base)],['已核实具体目标（只垫刀）',opts.filter(o=>!o.base)]];
  for(const [name,items] of groups){if(!items.length)continue;const group=doc.createElement('optgroup');group.label=name;for(const o of items)option(group,o.key,label(o));target.append(group);}
  if(mode==='pad'&&groupKeys(selected)){chosen=groupKeys(selected);target.value='group';}
  else if(opts.some(o=>o.key===selected)||mode==='pad'&&['all','manual'].includes(selected))target.value=selected;
  else target.value='';
  if(categoriesBox){categoriesBox.replaceChildren();for(const k of categories){const o=opts.find(x=>x.base&&x.key===k);if(!o)continue;const b=doc.createElement('button');b.type='button';b.textContent=o.label;b.setAttribute('aria-pressed',String(chosen.includes(k)));b.onclick=()=>{if(active()||busy||target.value!=='group')return;chosen=chosen.includes(k)?chosen.filter(x=>x!==k):[...chosen,k];b.setAttribute('aria-pressed',String(chosen.includes(k)));page=0;render();recommend();};categoriesBox.append(b);}}
  if(result&&mode==='target'&&!opts.length)text(monitor,'暂无已核实的具体神兽。可到单独垫刀查看类别预测。');
 }
 async function load(internal=false){
  if(busy||!internal&&active())return;clearPace();
  const v=state(),raw=root.PCG_SAVE?.raw?.(true),saved=raw&&root.PCG_SAVE?.parse?.(raw),p=pool();
  if(!v||!raw||!saved||scope(saved)!==v.scope||(saved.bossN??0)!==v.K||!p?.openReader){text(monitor,'等待原生序号和存档同步，请刷新预测');return;}
  busy=true;refresh.disabled=true;target.disabled=true;text(status,'正在独立核验固定捕获序列…');if(!internal)text(monitor,'正在核实可捕获目标…');const serial=++generation;let previous=m,restored=null,autoResume=false,reader;
  try{
   reader=p.openReader(raw);readSession={reader,internal,scope:v.scope,revision:v.revision};const [lane]=await reader.ready,build=p.identity();const r=await lane.task('bossForecast',{horizon:3000},raw),now=state();
   if(serial!==generation||!sameFrame(v,now)||now.K!==v.K||!build||p.identity()!==build||r?.start!==v.K||r?.draws?.length!==3000||!Array.isArray(r.options))throw Error('账号、原生序号或构建已变化，请重试');
   if(!internal&&!previous){restored=await recover(v,build);if(serial!==generation||!sameFrame(v,state())||state().K!==v.K||p.identity()!==build)throw Error('恢复期间账号、K 或构建变化');if(restored){if(restored.mode!==mode){mode=restored.mode;for(const [key,tab] of Object.entries(tabs)){tab.classList.toggle('on',key===mode);tab.setAttribute('aria-selected',String(key===mode));}text(heading,mode==='target'?'指定神兽':'独立垫刀');text(caption,mode==='target'?'选择目标神兽':'选择停止类别或自定义 K');box.setAttribute('aria-labelledby',tabs[mode].id);}previous={K:restored.K,key:restored.key,scope:v.scope,revision:v.revision,build};}}
   result=r;frame={scope:v.scope,revision:v.revision,build};page=0;
   const rotom=r.options.find(o=>o.key==='rotom'),forms=r.options.filter(o=>o.key.startsWith('rotom:')&&o.eligible).length,daily=r.options.filter(o=>o.key.startsWith('raid:')).length;
   text(status,'当前概率预测未来 3000 次首领投球；已核实团闪 '+daily+' 场。洛托姆'+(!rotom?'待核实':rotom.onceUsed?'固定遭遇已完成':!rotom.unlocked?'章节未开放':rotom.night?'夜间候选':'等待夜间')+'，其他可用形态 '+forms+' 种。'+(r.masterBall?'游走神兽会优先用大师球。':'')+'类别基准仅供参考，以原生回执为准。');
   if(!internal){busy=false;needsRefresh=false;selectionRequired=false;renderTargets(previous?.key);render();if(previous&&sameFrame(previous,now)&&previous.build!==build){m=null;needsRefresh=true;selectionRequired=true;text(monitor,'游戏构建已变化，旧 K 不再使用，请手动选择目标。');}else if(previous&&sameFrame(previous,now)){if(previous.key===selectedKey()&&planAt(r,previous.key,previous.K))selectRow({K:previous.K},previous.key);else{m=previous;needsRefresh=true;selectionRequired=true;text(monitor,'原定 K 已变化或错过，请重新选择，不会自动换目标。');}}else recommend();
    if(restored){recovered=restored;if(restored.phase==='target-caught'){targetComplete=true;m=previous;plannedLabel='已捕获指定神兽';terminal=true;needsRefresh=true;text(monitor,'上次指定神兽入包回执已核实；任务结束，不再投球。');}else if(restored.passed||restored.regressed||restored.throwsRegressed||restored.sourceChanged||restored.optional===true&&(!valid(restored.sourceStopK)||now.K>restored.sourceStopK)||!planAt(r,restored.key,restored.K)){m=previous;plannedLabel='已保留原定目标';terminal=true;needsRefresh=true;selectionRequired=true;text(monitor,restored.passed?'刷新后已越过原定 K='+restored.K+'，任务停止，不补发。':restored.optional===true?'刷新后已越过额外来源安全区间或依据不明，请核对原生场次，不补发。':'原定 K 或来源依据改变，任务停止，请重新选择。');}
     else{autoResume=restored.optional!==true&&resumableCheckpoint(restored,now,saved);if(autoResume&&restored.autoCapture===true&&targetOpt)targetOpt.checked=true;text(monitor,'已找回原定 K='+restored.K+'；'+(restored.optional===true?'额外来源刷新前可能仍在原生战斗，请先核对当前 K 和来源，不重复进入。':'')+'上次状态 '+(['pending','uncertain','target-pending','target-armed'].includes(restored.phase)?'回执待核实':'已暂停或结束')+'，当前存档与 K 已重新核对，'+(autoResume?'原生回执及来源一致，正在恢复已授权任务。':'须手动继续，不自动重发。'));}}
    if(!target.value&&!restored){text(monitor,mode==='target'&&!targetOptions(r,mode).length?'暂无已核实的具体神兽，可查看单独垫刀。':'请选择目标。仅查看不会开始抓取。');}}
   return result;
  }catch(e){if(serial===generation){result=null;frame=null;selectionRequired=false;if(!internal){const now=state();if(previous&&sameFrame(previous,now)){m=previous;needsRefresh=true;}else{m=null;drafts.target=drafts.pad=null;renderTargets();}render();text(monitor,'预测未核实：'+String(e?.message||e)+(m?' · 已保留原定 K，恢复后重新核对。':''));}}}finally{reader?.close();if(readSession?.reader===reader)readSession=null;busy=false;refresh.disabled=false;target.disabled=active();refreshControls();if(autoResume&&visible()&&recovered===restored&&sameFrame(m,state())&&state().K===v.K){const latest=await root.chrome.storage.local.get([checkpointKey(v.scope)]).catch(()=>null);const stored=latest?.[checkpointKey(v.scope)];if(!stored||stored.at!==restored.at||stored.phase!==restored.phase||stored.resume!==true||stored.expiresAt!==restored.expiresAt||stored.K!==restored.K||stored.key!==restored.key||recovered!==restored||active()||!visible()||!sameFrame(m,state())||state().K!==v.K||pool()?.identity?.()!==restored.build)return;const latestState=state(),latestSave=root.PCG_SAVE?.parse?.(root.PCG_SAVE?.raw?.(true));if(!resumableCheckpoint(readCheckpoint(stored,latestState,restored.build),latestState,latestSave))return;if(restored.phase==='ended'&&restored.sourceKey&&v.K<m.K-1){const allowed=padCandidates(result,m.K,m.key,speeds).find(o=>o.key!==restored.sourceKey&&!(restored.unavailable||[]).includes(o.key)&&(!capability?.verified||(isRotom(o)?capability.rotom:capability.raid)));if(!allowed){text(monitor,'已核实提前捕获，但暂无其他来源，请等待或手动选择。');return;}source.value=allowed.key;}start(true);}}
 }
 function tick(){
  if(paceSession&&(!visible()||active()||!sameFrame(frame,state())||result!==paceResult||state()?.K!==result?.start||root.PCG_OFFLINE_TRANSITION_ALLOWED?.()===false)){clearPace('试算已取消，原生任务优先');}
  if(paceResult&&state()?.K!==paceResult.start)clearPace();
  if(!visible()&&!active()){lastOpen=false;if(readSession&&!readSession.internal){readInterrupted={scope:readSession.scope,revision:readSession.revision};generation++;readSession.reader.close();readSession=null;needsRefresh=true;}return;}
  const v=state(),liveBuild=pool()?.identity?.();syncSpeed(v);if(visible()&&v&&legacyScope!==undefined&&v.scope!==legacyScope)void legacyReview();text(current,v?'当前 K='+v.K+' · 下次 '+(v.K+1):'等待核实 K');
  if(v&&!busy&&!autoTask&&!padActive&&((frame&&!sameFrame(frame,v))||(m&&!sameFrame(m,v))||(liveBuild&&((frame&&liveBuild!==frame.build)||(m&&liveBuild!==m.build))))){
   result=null;frame=null;capability=null;selectionRequired=false;generation++;m=null;monitoring=false;readInterrupted=null;lastOpen=visible();drafts.target=drafts.pad=null;renderTargets();render();text(monitor,'账号或游戏构建已变化，请重新预测');
  }else if(frame&&!liveBuild&&!busy&&!autoTask&&!padActive){
   result=null;frame=null;capability=null;selectionRequired=false;needsRefresh=true;monitoring=false;render();text(monitor,'当前构建暂待核实，原定 K 保留，重新核对后再开始。');
  }
  if(padActive&&autoTask?.optionalArm&&optionalProtection(v).blocked.has(autoTask.sourceKey)){resumeWanted=false;autoTask.chain=false;if(optionalRun)optionalRun.checked=false;padPoll('bossPadCancel');return;}
  if(m&&terminal&&!targetComplete&&sameFrame(m,v)){
   if(v.K>=m.K){text(monitor,'已越过原定 K='+m.K+'，可能已被其他首领、定点或游走遭遇消耗；任务停止，不补发。');}
   else if(v.K===m.K-1&&!v.raid){const s=root.PCG_SAVE?.read?.(),b=s?.adv?.battle;if(s&&scope(s)===m.scope&&(s.bossN??0)===v.K&&(b?.roam||b?.kind==='static')){const foe=b.enemies?.[0]?.id;if(b.roam&&m.key==='roam:'+foe)text(monitor,'已自然遇到指定游走目标，下一球 K='+m.K+'，请在原生战斗完成捕获；插件不会代投。');else text(monitor,'已到 K='+m.K+' 前一位；当前定点/游走遭遇可能消耗这球，请立即手动暂停或离开。插件不会改写游戏暂停状态。');}}
  }
  if(m&&monitoring&&optionalWatch){const w=optionalWatch,s=root.PCG_SAVE?.read?.();if(!sameFrame(m,v)||pool()?.identity?.()!==m.build||v.K<w.start||v.K>=m.K){closePad('账号或 K 已变化，停止仅监测任务；请核对是否消耗保护 K。');}else if(v.K>=w.until){const route=w.next?('；下一处手选来源 '+w.next):'；无安全替代请停手';text(monitor,'已到预计安全边界 K='+w.until+'，请立即原生退出，不要继续投球'+route+'。');}else if(s&&(s.bossN??0)===v.K&&scope(s)===v.scope&&activeOptionalZone(s,w.source))text(monitor,'已在原生'+w.label+'；当前 K='+v.K+'，预计仅安全至 K='+w.until+'，勿离开前台。');else text(monitor,'请手动进入'+w.label+'的原生捕获场，插件不会代出发。');}
  else if(m&&monitoring){
   const phase=monitorState(m,v);
   if(phase==='unknown')text(monitor,'现场待核实，只读监测暂不可用');
   else if(phase==='passed')closePad('已经过预定 K='+m.K+'，已停止监测，请重新预测。');
   else if(phase==='at')text(monitor,'已到目标前一 K；下一次就是 K='+m.K+'，请手动安排抓捕。');
   else text(monitor,'仅监测 K='+m.K+'；还需 '+(m.K-1-v.K)+' 次首领投球');
  }
  if(!padActive){if(!active()&&visible()&&!capability?.verified)prepare();refreshControls(v);}
  if(visible()&&!busy&&!active()&&resumeOnVisible){resumeOnVisible=false;restoreScope=null;m=null;void load();}
  else if(visible()&&!busy&&!active()&&readInterrupted){const previous=readInterrupted;readInterrupted=null;if(sameFrame(previous,v))void load();}
  else if(visible()&&!lastOpen&&!result&&!busy&&!terminal&&!active())void load();
  lastOpen=visible();
 }
 function show(nextMode){
  if(active()&&nextMode!==mode)return false;
  if(!['target','pad'].includes(nextMode))return false;
  const changed=mode!==nextMode;
  if(changed)drafts[mode]={key:selectedKey(),K:m?.K,frame,source:source.value,terminal,reason:monitor.textContent};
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
 function start(autoRestore=false){
  clearPace();const v=state();if(active()||busy||terminal||needsRefresh||!m||!sameFrame(frame,v)||v.K!==result?.start||!planAt(result,m.key,m.K)){text(monitor,'请先刷新预测，再明确选择目标 K。');return;}
  if(root.PCG_UPDATE_UI?.riskAccepted?.()===false){text(monitor,'请先确认版本使用风险');return;}
  if(root.PCG_OFFLINE_TRANSITION_ALLOWED?.()===false){text(monitor,'现有自动操作运行中，不能同时垫刀。');return;}
  const selected=optionalSelection(v),optionalAuthorized=optionalRun?.checked===true&&capability?.optionalPad===true;if(selected&&(!optionalAuthorized||!sourceSupported(selected)||!selected.covered)){text(monitor,'需明确开启前台自动并核实该来源预计不命中，未出发。');return;}
  const p=selected?{ok:true,source:selected,gap:m.K-1-v.K}:sourcePlan(result,m,v,source.value||'auto',capability,speeds),handoff=mode==='target'&&exact(m.key);
  if(!p.ok){text(monitor,p.reason);return;}
  const proof=prepare();if(!p.direct&&(!proof?.verified||!(selected?proof.optionalPad:isRotom(p.source)?proof.rotom:proof.raid))){text(monitor,'原生垫刀规则尚在核实，请等待后再开始。');return;}
  resumeWanted=!selected;resumeUntil=autoRestore===true?recovered.expiresAt:Date.now()+checkpointTTL;autoTask={...m,chain:true,handoff,optionalAllowed:optionalAuthorized?new Set(optionalKeys):new Set(),optionalOnly:!!selected,autoCapture:handoff&&targetOpt?.checked===true&&capability?.target===true,unavailable:new Set(recovered?.unavailable||[]),sourceKey:p.source?.key||currentRaidKey(v)||null,sourceLabel:p.direct?'无需垫刀':p.current?'当前团闪':label(p.source)};sample={K:v.K,at:Date.now()};timing='';text(stop,'停止垫刀');refreshControls(v);
  if(p.direct){resumeWanted=false;if(handoff){hold(true);void finishTarget();}else{void persist('reached',v.K);closePad('已到预定 K 前一位，不需要垫刀，直接核对目标。');}return;}
  recovered=null;hold(true);arm({scope:v.scope,revision:v.revision,targetK:m.K,...(p.source?{source:p.source}:{})});
 }
 if(paceButton)paceButton.onclick=async()=>{
  if(paceSession){clearPace('试算已取消');return;}
  const v=state(),p=pool(),raw=root.PCG_SAVE?.raw?.(true),saved=raw&&root.PCG_SAVE?.parse?.(raw),build=p?.identity?.();
  if(active()||busy||!visible()||root.PCG_OFFLINE_TRANSITION_ALLOWED?.()===false||!m||!sameFrame(frame,v)||result?.start!==v.K||!saved||scope(saved)!==v.scope||(saved.bossN??0)!==v.K||!p?.openReader||!build)return;
  const selected=optionalSelection(v),base=padCandidates(result,m.K,m.key,speeds),optional=optionalSources(result,m.K,m.key,optionalKeys,optionalProtection(v).blocked,speeds).filter(o=>o.covered>0),preferred=selected||base.find(o=>o.key===source.value),choices=(preferred?[preferred]:[...base,...optional]).filter((o,i,a)=>a.findIndex(x=>x.key===o.key)===i).slice(0,4);
  if(!choices.length){text(paceNote,'暂无已核实来源可试算');return;}
  const fingerprint=paceFingerprint(saved);if(paceResult!==result||paceRaw!==fingerprint){clearPace();paceResult=result;paceRaw=fingerprint;}
  const remaining=choices.filter(o=>!paceEstimates.has(o.key));if(!remaining.length){text(paceNote,choices.map(o=>label(o)+' '+paceText(o)).join('；'));return;}
  const r=p.openReader(raw);paceSession=r;text(paceButton,'取消试算');text(paceNote,'正在用当前已保存队伍隔离试算，每个来源最多 3 球…');
  try{const [lane]=await r.ready;for(const o of remaining){if(paceSession!==r||!visible()||active()||busy||root.PCG_OFFLINE_TRANSITION_ALLOWED?.()===false)break;try{const e=await lane.task('bossPadPace',{key:o.key},raw),current=state();if(paceSession!==r||!sameFrame(v,current)||current.K!==v.K||p.identity()!==build||paceFingerprint(root.PCG_SAVE?.read?.(true))!==fingerprint){if(paceSession===r)clearPace('游戏状态已变化，旧试算不沿用');return;}if(e?.simulated===true&&e.key===o.key&&e.K===v.K&&valid(e.samples)&&e.samples<=3&&valid(e.bossSamples)&&e.bossSamples>=e.samples&&(e.msPerK===null||Number.isFinite(e.msPerK)&&e.msPerK>0)&&(!e.bossSamples||Number.isFinite(e.failureRate)&&e.failureRate>=0&&e.failureRate<=1))paceEstimates.set(o.key,e);}catch{if(paceSession===r)paceEstimates.set(o.key,{msPerK:null});}}
   if(paceSession===r){optionalCache=null;renderOptional();text(paceNote,choices.map(o=>label(o)+' '+paceText(o)).join('；')+'。模拟时间按当前保存阵容，非前台实测。');}
  }catch{if(paceSession===r)text(paceNote,'隔离试算暂不可用，不影响游戏或垫刀。');}finally{r.close();if(paceSession===r){paceSession=null;text(paceButton,'试算垫刀速度（只读）');}}
 };
 if(targetOpt)targetOpt.onchange=()=>refreshControls();if(optionalRun)optionalRun.onchange=()=>refreshControls();if(optionalBox)optionalBox.ontoggle=()=>{if(optionalBox.open){optionalCache=null;renderOptional();}};
 refresh.onclick=()=>void load();target.onchange=()=>{if(active()||busy)return;page=0;render();recommend();};source.onchange=()=>refreshControls();prev.onclick=()=>{page--;render();};next.onclick=()=>{page++;render();};
 manualSet.onclick=()=>{const K=Number(manual.value),row=planAt(result,'manual',K);if(row)selectRow(row,'manual');else text(monitor,'请输入当前 K 后、未来 3000 次范围内的整数 K。');};
 auto.onclick=start;readOnly.onclick=()=>{const v=state();if(active()||busy||terminal||needsRefresh||!m||monitorState(m,v)==='unknown'||monitorState(m,v)==='passed')return;const o=optionalSelection(v);if(o){if(!o.covered){text(monitor,'该来源下一球可能命中，或原生条件未核实；不会开始监测。');return;}const route=optionalRoute(result,m.K,m.key,optionalKeys,optionalProtected,speeds,o.key);optionalWatch={key:o.key,source:o,label:label(o),start:v.K,until:v.K+o.covered,next:route.segments[1]?label(result.options.find(x=>x.key===route.segments[1].key)):null};}monitoring=true;text(stop,'停止监测');tick();};
 if(optionalExit)optionalExit.onclick=()=>{const v=state(),w=optionalWatch;if(!w||!sameFrame(m,v)||doc.hidden||optionalExit.disabled)return;optionalExit.disabled=true;const r=root.PCG_NATIVE_NAVIGATION?.bossPad?.('bossPadOptionalExit',{scope:v.scope,revision:v.revision,K:v.K,throws:v.throws,source:w.source,consent:true});if(r?.phase==='optional-left'){closePad(r.reason+'；刷新后重新选择安全来源。');}else if(r?.phase==='uncertain'){closePad('退出回执未知，不重复提交；请核对原生状态。');}else{text(monitor,r?.reason||'当前无可核实原生退出窗口，请手动核对。');}};
 stop.onclick=()=>{resumeWanted=false;resumeOnVisible=false;if(targetActive){targetPoll('bossPadTargetCancel');return;}void persist('stopped');recovered=null;if(padActive){autoTask=null;padPoll('bossPadCancel');return;}generation++;closePad('已停止任务');};
 for(const [key,t] of Object.entries(tabs))t.onclick=()=>show(key);
 timer=root.setInterval(tick,1000);doc.addEventListener?.('visibilitychange',()=>{if(doc.hidden&&paceSession)clearPace('窗口隐藏，试算已取消');if(optionalWatch&&doc.hidden){closePad('窗口隐藏，已解除手动来源监测。原生可能继续投球，请立即核对。');}else if(targetActive&&doc.hidden){targetPoll('bossPadTargetCancel');}else if(padActive&&doc.hidden){if(autoTask){autoTask.chain=false;resumeOnVisible=true;}padPoll();}else if(autoTask&&doc.hidden){resumeWanted=false;void persist('uncertain');generation++;closePad('窗口隐藏，已停止选择下一场');}});
 root.addEventListener?.('pagehide',()=>{clearPace();readSession?.reader.close();readInterrupted=null;readSession=null;if(targetActive){targetPoll('bossPadTargetCancel');}else if(padActive){void persist('paused');autoTask=null;padPoll('bossPadCancel');}else if(autoTask){void persist('paused');closePad();}else closePad();root.clearInterval(timer);root.clearInterval(padTimer);m=null;generation++;},{once:true});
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
const api={checkpointKey,readCheckpoint,resumableCheckpoint,hit,matchRows,groupKey,raidPityPreview,padRoutePreview,padCandidates,optionalProbability,optionalSources,optionalRoute,activeOptionalZone,monitorState,currentRaidKey,targetOptions,planAt,sourcePlan,estimateTime,paceFingerprint,bind};
if(typeof module==='object'&&module.exports)module.exports=api;else if(!bind(root.document)){const t=root.setInterval(()=>{if(bind(root.document))root.clearInterval(t);},500);root.setTimeout(()=>root.clearInterval(t),10000);}
})(typeof window!=='undefined'?window:globalThis);
