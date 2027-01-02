// 可选垫步速度学习。只借原生可见战斗/进度页节奏和原生设置，绝不改战斗、计数、速度档或计时器。
(function(root){
'use strict';
const POLICY=Object.freeze({idle:5000,warm:150000,rest:600000,switches:48,lease:1800,good:760,bad:950});
const frames=Object.freeze(['atk','capture','evo','intro','reward','alive','banner']);
const keys=Object.freeze(['atk','capture','evo','intro','reward','weather','glint','alive','banner','bg']);
const validToken=x=>typeof x==='string'&&/^[\w-]{12,128}$/.test(x);
const validPrefs=x=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>typeof x[k]==='boolean');
const same=(a,b)=>validPrefs(a)&&validPrefs(b)&&keys.every(k=>a[k]===b[k]);
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const special=x=>!x||['phenom','event','way','special','megaRaid','static','roam','roamer','league','leagueElite','zone','elite','tower','boss','raid','reward','spirit','chroma','nocatch'].some(k=>x[k]);
function create({getNamespace,context,scopeOf,verify,verificationReason=()=>null,authorized=()=>false,manualVerified=()=>false,sourceReady,hasModal,canShow=page=>Array.from(root.document?.querySelectorAll?.('#side [data-screen="'+page+'"]')||[]).some(el=>el.isConnected!==false&&!el.hidden&&!el.disabled&&!el.classList?.contains('locked')),clock=Date.now,mono=()=>root.performance.now(),document=root.document,listen=true}){
 let pending=null,session=null,terminal=null,activity=mono(),pointer=null,pointers=new Set(),setting=false,watchdog=null,gesture=null;
 const editing=()=>{const el=document?.activeElement;return !!(el&&(el.matches?.('input,textarea,select,[contenteditable="true"]')||el.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(el.tagName))&&!(el.tagName==='INPUT'&&['button','submit','reset','checkbox','radio'].includes(el.type)));};
 const elapsed=()=>mono(),idle=()=>!pointers.size&&!editing()&&elapsed()-activity>=POLICY.idle;
 const ns=()=>getNamespace(),prefs=perf=>{
  try{const values=Object.fromEntries(keys.map(k=>[k,perf.get(k)]));return validPrefs(values)?values:null;}catch{return null;}
 };
 const matching=r=>r&&nat(r.K)&&nat(r.base)&&nat(r.margin)&&r.margin>=35&&r.K-r.base>r.margin&&nat(r.chapter)&&nat(r.runs)&&typeof r.scope==='string'&&r.scope.length<=256;
 const reply=(reason,extra={})=>({available:true,reason,...extra});
 const nativePage=()=>ns()?.App?.current;
 function originOK(c,r,exact=true){
  const s=c?.save,a=c?.adv,g=ns()?.Game;
  return !!(matching(r)&&s&&a&&g?.S===s&&scopeOf(s)===r.scope&&nat(s.wildN)&&s.wildN<=r.K-r.margin-1&&
    (!exact||(s.wildN===r.base&&a.chapter===r.chapter&&a.runs===r.runs))&&!s.link);
 }
 // 只观察游戏已列出的当前档位。较低档仍可学习，不替玩家调速。
 function speedOf(a){
  const levels=ns()?.CONFIG?.SPEEDS,speed=a?.speed;
  return Array.isArray(levels)&&levels.length>0&&levels.every(x=>Number.isFinite(x)&&x>0)&&levels.includes(speed)?speed:null;
 }
 function readinessReason(c){
  const n=ns(),s=c?.save,a=c?.adv;
  if(!s||!a)return '等待实时垫步数据';
  if(!verify())return verificationReason()||'当前游戏版本速度学习规则待核实';
  if(!sourceReady(c)||n?.TabLock?.mine?.()!==true||n?.Game?.inSandbox?.()!==false||n?.Game?.saveFailed!==false)return '等待当前账号和游戏存档就绪';
  // 可见窗口失焦不是后台：原生活动权和实际交互单独检查，不能把切到其他应用当作停止授权。
  if(document.hidden||document.prerendering)return '游戏标签页隐藏，回到可见页面后自动继续';
  if(hasModal())return '原生弹窗正在使用，暂停自动切页';
  if(editing())return '输入框正在编辑，离开后再学习，不自动切页';
  if(a.paused||a.pending||a.reward||a.event||a.zone||a.league||a.tower)return '等待游戏恢复普通垫步或完成结算';
  if(!['adventure','map'].includes(nativePage()))return '保留当前页面，回到战斗或进度页后学习';
  if(!canShow('adventure')||!canShow('map'))return '原生战斗或进度入口暂不可用';
  if(speedOf(a)===null)return '原生战斗速度档尚未就绪，稍后自动复核';
  return '';
 }
 const currentReady=c=>!readinessReason(c);
 function battle(c){
  const a=c.adv,s=c.save,b=a.battle,node=a.nodes?.[a.node],g=ns().Game;
  if(!b)return node&&!special(node)&&['wild','heal','item','loot','chest','berry','candy'].includes(node.type)?{foe:'',alive:false}:null;
  // 只碰实际已开始的普通野战。领主、技能特殊流程、异色、未知HP/个体不参与学习。
  if(b.kind!=='wild'||node?.type!=='wild'||special(node)||special(b)||!nat(b.wk)||b.wk+1!==s.wildN||
   !Array.isArray(b.enemies)||!b.enemies.length||b.enemies.length>6)return null;
  if(b.enemies.some(m=>!m||typeof m.uid!=='string'||!m.uid||!nat(m.id)||!Number.isFinite(m.hp)||m.hp<0||
    m.shiny!==false||m.veiled||m.mask||special(m)||!g.DEX?.[m.id]||g.DEX[m.id].legendary||g.DEX[m.id].mythical||g.DEX[m.id].unique||g.DEX[m.id].mega))return null;
  const alive=b.enemies.some(m=>m.hp>0);
  return {foe:b.enemies.map(m=>m.uid).join('|'),alive};
 }
 function samePerf(g){
  const n=ns();
  return n?.Perf===g.perf&&n.Perf.get===g.get&&n.Perf.set===g.set&&keys.join('|')===n.Perf.ANIM?.join('|')&&n.TabLock?.mine?.()===true&&n.TabLock.lost!==true;
 }
 function setPrefs(perf,before,restore=false){
  setting=true;
  try{
   for(const key of frames){
    const want=restore?before[key]:false,have=perf.get(key);
    if(typeof have!=='boolean')return false;
    if(have!==want)perf.set(key,want);
    if(perf.get(key)!==want)return false;
   }
   return true;
  }catch{return false;}finally{setting=false;}
 }
 function restore(reason,external=false){
  pending=null;
  const g=session;session=null;
  if(watchdog!==null){root.clearTimeout(watchdog);watchdog=null;}
  if(!g)return terminal||reply(reason,{done:true});
  let done=external,override=external,review=false;
  try{
   if(!external&&samePerf(g)){
    const actual=prefs(g.perf);
    // 如果不是已确证的用户操作，不能把未识别的偏好变化解释成全部放弃恢复。
    if(actual&&(keys.some(k=>!frames.includes(k)&&actual[k]!==g.before[k])||frames.some(k=>g.before[k]===false&&actual[k]===true))){review=true;override=true;}
    else if(actual){done=setPrefs(g.perf,g.before,true)&&same(prefs(g.perf),g.before);}
   }
  }catch{/* 保留扩展恢复记录，待原生正常再核对 */}
  terminal=reply(review?'原生动画偏好已变化，保留可恢复记录；不会覆盖玩家设置':override?'玩家已明确调整全部动画，保留当前设置':done?reason:'动画原偏好恢复待核实', {token:g.token,done,override,review,active:false});
  return terminal;
 }
 function activityEvent(event){
  if(event?.isTrusted!==true)return;
  if(event.type==='pointermove'){
   // 在游戏外松开时可能收不到 pointerup。只采信同一鼠标/笔的可信零按键事件，触摸和其他按住的指针不可代清。
   if(event.buttons===0&&['mouse','pen'].includes(event.pointerType)&&pointers.delete(event.pointerId))pointer=null;
   const here=[event.clientX,event.clientY];
   if(pointer&&pointer[0]===here[0]&&pointer[1]===here[1]&&!event.movementX&&!event.movementY)return;
   pointer=here;
  }
  if(event.type==='pointerdown'&&nat(event.pointerId))pointers.add(event.pointerId);
  if(['pointerup','pointercancel','lostpointercapture'].includes(event.type))pointers.delete(event.pointerId);
  activity=elapsed();
  if(session){
   session.last=null;session.note='玩家正在操作，暂停自动切页';if(event.type==='click'||event.type==='keydown')gesture=null;
   if((event.type==='click'||event.type==='keydown'&&[' ','Enter'].includes(event.key))&&manualVerified()&&event.target?.closest?.('.opt-modal')&&!event.target.closest('.info-tip')){
    const el=event.target.closest('[data-sw],[data-preset],[data-anim-all],[data-sleep]'),d=el?.dataset;
    if(d?.preset!=null||d?.animAll!=null)gesture={all:true,at:activity};
    else if(d?.sleep!=null)gesture={key:'sleep',at:activity};
    else if(d?.sw&&[...keys,'glass'].includes(d.sw))gesture={key:d.sw,at:activity};
   }
  }
 }
 function perfEvent(){
  if(setting||!session)return;
  const g=session,h=gesture,actual=prefs(g.perf);gesture=null;
  const expected=Object.fromEntries(keys.map(k=>[k,frames.includes(k)?false:g.before[k]]));
  // 原生 perf 是无参数的广播，页面重绘/非动画偏好也可能发出；值未变时不制造人工暂停。
  if(same(actual,expected)&&!(h&&h.all&&elapsed()-h.at<=300&&manualVerified()))return;
  if(h&&elapsed()-h.at<=300&&manualVerified()&&actual&&samePerf(g)){
   if(h.all){restore('玩家明确调整全部动画',true);return;}
   if(h.key&&keys.every(k=>k===h.key?actual[k]!==expected[k]:actual[k]===expected[k])){
    if(keys.includes(h.key))g.before={...g.before,[h.key]:actual[h.key]};
    const r=restore('保留玩家新设置并恢复其余临时动画');
    terminal={...r,reason:r?.done?'保留玩家修改，其他临时动画已恢复':'其余临时动画恢复待核实',token:g.token,override:true,review:r?.done!==true,before:g.before,active:false};return;
   }
  }
  // perf 原生事件无参数；无法辨认真正被玩家触及的项目。记录不能静默吞掉。
  session=null;pending=null;if(watchdog!==null){root.clearTimeout(watchdog);watchdog=null;}
  terminal=reply('无法确认玩家修改的具体动画，停止学习并保留可恢复记录',{token:g.token,done:false,override:true,review:true,active:false});
 }
 function focusEvent(){pointers.clear();activity=elapsed();if(session)session.last=null;}
 function setupTimer(){
  if(watchdog!==null)return;
  watchdog=root.setTimeout(()=>{
   watchdog=null;if(!session)return;
   if(elapsed()-session.heartbeat>POLICY.lease)restore('垫步任务已离开，动画偏好已恢复');
   else setupTimer();
  },500);
 }
 function prepare(request,c){
  if(session)return reply('速度学习仍在运行',{active:true,token:session.token});
  if(!authorized()||!validToken(request.token)||request.allow!==true)return reply('等待已授权的空闲垫步窗口');
  if(!originOK(c,request))return reply('来源或目标距离已变化，等待重新核对');
  const wait=readinessReason(c);if(wait)return reply(wait);
  if(!idle())return reply('停手5秒后再学习');
  if(!battle(c))return reply('特殊战斗或非普通节点不学习，等待下一个普通节点');
  const n=ns(),before=prefs(n.Perf);if(!before)return reply('原生动画偏好待核实');
  pending={token:request.token,scope:request.scope,K:request.K,before,speed:speedOf(c.adv),at:elapsed(),perf:n.Perf,get:n.Perf.get,set:n.Perf.set};
  terminal=null;return reply('已读取原生动画偏好',{prepared:true,token:request.token,before});
 }
 function begin(request,c){
  const p=pending;pending=null;
  if(!authorized()||!p||request.token!==p.token||request.scope!==p.scope||request.K!==p.K||elapsed()-p.at>10000||
   p.speed!==speedOf(c?.adv)||!same(request.before,p.before)||!originOK(c,request)||!currentReady(c)||!idle()||request.allow!==true||!battle(c)||!samePerf(p)||!same(prefs(p.perf),p.before))return reply('学习准备条件已变化，未改原生设置',{done:true,token:request.token});
  const now=elapsed(),a={...p,heartbeat:now,warmAt:now,attempts:1,switches:0,lastSwitch:-Infinity,ema:1120,samples:0,steps:[],last:null,phase:'warming',note:'正在让游戏学习较快节奏，动一下就暂停'};
  session=a;terminal=null;
  if(!setPrefs(a.perf,a.before)||frames.some(k=>a.perf.get(k)!==false))return restore('动画设置未完成，已尝试原样恢复');
  setupTimer();return state(a);
 }
 function recover(record,c){
  if(session)return reply('已有本页速度学习任务',{active:true,token:session.token});
  if(!record||!validToken(record.token)||!validPrefs(record.before)||typeof record.scope!=='string'||!nat(record.created))return reply('旧恢复记录格式无效',{done:true,override:true});
  if(!verify()||!ns()?.Perf||ns().TabLock?.mine?.()!==true||ns().TabLock.lost===true)return reply('等待原生偏好恢复核验');
  const actual=prefs(ns().Perf);if(same(actual,record.before))return reply('原生动画偏好已经恢复',{done:true,token:record.token});
  if(!c?.save||scopeOf(c.save)!==record.scope||document.hidden||document.prerendering||clock()-record.created>24*3600000||clock()<record.created)
   return reply('旧任务的动画偏好待手动核对，未覆盖当前设置');
  if(!actual)return reply('原生动画偏好待核实');
  if(record.review===true)return reply('先在游戏原生性能设置中核对原动画偏好；不会自动覆盖玩家修改',{review:true});
  if(keys.some(k=>!frames.includes(k)&&actual[k]!==record.before[k])||frames.some(k=>record.before[k]===false&&actual[k]===true))
   return reply('恢复时发现新的性能偏好，无法确认具体改动；保留恢复记录，未覆盖',{done:false,override:true,review:true,token:record.token});
  // 仅原账号、原设定或已明确临时关闭的值；从不重放其他原生操作。
  const done=setPrefs(ns().Perf,record.before,true)&&same(prefs(ns().Perf),record.before);
  return reply(done?'原生动画偏好已恢复':'原生动画偏好恢复待核对',{done,token:record.token});
 }
 function state(g){
  const span=g.steps.length>=6?g.steps.at(-1)-g.steps[0]:0;
  const speedTip=g.speed<Math.max(...ns().CONFIG.SPEEDS)?'；沿用当前速度档':'';
  return reply(g.note+speedTip,{active:true,token:g.token,phase:g.phase,manualInput:!idle(),observedStepMs:g.samples?Math.round(g.ema):null,
    samples:g.samples,stepsPerMinute:span>0?Math.round((g.steps.length-1)*60000/span):null,switches:g.switches});
 }
 function switchTo(g,page,c,request,now){
  if(g.switches>=POLICY.switches||now-g.lastSwitch<250||!idle()||request.allow!==true||
   !originOK(c,request)||!currentReady(c)||!battle(c)||!samePerf(g)||!['adventure','map'].includes(page)||!canShow(page)||nativePage()===page)return false;
  g.switches++;g.lastSwitch=now;g.last=null;
  try{
   const game=ns().Game,save=c.save,K=save.wildN,adv=c.adv,chapter=adv.chapter,runs=adv.runs,node=adv.node,encounter=adv.battle;
   ns().App.show(page);
   // Native App.show is a page operation, not entry/restart. Never retry an uncertain call.
   if(ns().App.current!==page||game.S!==save||save.wildN!==K||save.adv!==adv||adv.chapter!==chapter||adv.runs!==runs||adv.node!==node||adv.battle!==encounter||adv.pending||adv.reward){
    restore('原生切页状态未确认，停止速度学习');return false;
   }
   return true;
  }catch{restore('原生切页未确认，停止速度学习');return false;}
 }
 function pulse(request,c){
  const g=session;if(!g||request.token!==g.token)return terminal||reply('速度学习未开启',{done:true});
  if(!authorized()||request.scope!==g.scope||request.K!==g.K||!originOK(c,request,false)||!samePerf(g)||!verify())return restore('垫步目标或原生版本变化，恢复动画偏好');
  const n=ns(),s=c.save,tick=s.lastTick,now=elapsed();g.heartbeat=now;
  if(speedOf(c.adv)!==g.speed)return restore('原生战斗速度档已改变，恢复动画偏好并等待新档位');
  if(!['adventure','map'].includes(nativePage()))return restore('已离开战斗和进度页，恢复动画偏好');
  const wait=readinessReason(c),b=!wait&&battle(c);
  if(!b||!nat(tick)||request.allow!==true||!originOK(c,request)||!idle()){
   g.last=null;g.note=wait||(!idle()?'玩家正在操作，暂停自动切页':!b?'特殊战斗或非普通节点不学习，等待下一个普通节点':'等待垫步操作完成或重新核对');return state(g);
  }
  if(frames.some(k=>g.perf.get(k)!==false)){perfEvent();return terminal;}
  const page=n.App.current,old=g.last,changed=old&&old.tick!==tick,newTick=!old||changed;
  if(old&&tick<old.tick){g.last=null;g.note='原生步骤时间变化，暂停采样';return state(g);}
  if(changed){
   const gap=now-old.at;
   if(gap>=100&&gap<15000){
    g.steps.push(now);while(g.steps.length&&now-g.steps[0]>60000)g.steps.shift();
    // 只观察完整留在冒险画面的连续原生步骤；切页间隔、玩家操作和开场均不算。
    if(old.page==='adventure'&&page==='adventure'&&old.foe&&old.alive&&old.foe===b.foe){g.ema+=(gap-g.ema)*.1;g.samples++;}
   }
  }
  if(newTick)g.last={tick,at:now,page,foe:b.foe,alive:b.alive};
  if(g.phase==='warming'){
   if(now-g.warmAt>=POLICY.warm||g.switches>=POLICY.switches||g.samples>=8&&g.ema<=POLICY.good){
    const good=g.samples>=8&&g.ema<=POLICY.good;g.phase='parked';g.retryAt=now+POLICY.rest;
    g.note=good?'观察到较快战斗节奏，停在进度页':g.samples?'学习达到上限，保留实测结果并休息':g.attempts<2&&g.switches<POLICY.switches?'暂未取得普通野战连续步骤样本，休息后在普通野战重学（最多两次）':'学习达到上限，暂无有效普通野战步骤样本';
    if(page==='adventure')switchTo(g,'map',c,request,now);
   }else{
    g.note='正在让游戏学习较快节奏，画面会来回切，动一下就暂停';
    if(page==='adventure'&&!b.alive&&newTick)switchTo(g,'map',c,request,now);
    else if(page==='map'&&b.alive){
     // 普通短战可能一击结束；首个实际存活野战帧即可回战斗页，采样仍只认连续实际步骤。
     switchTo(g,'adventure',c,request,now);
    }
   }
  }else if(g.phase==='parked'){
   // 同一垫步目标最多两次有界学习，失败至少休息10分钟；不在其他页面抓走玩家。
   if(g.attempts<2&&g.switches<POLICY.switches&&now>=g.retryAt&&(g.samples>0&&g.ema>POLICY.bad&&page==='adventure'||b.alive&&(g.samples===0||g.ema>POLICY.bad))){
    g.attempts++;g.warmAt=now;g.samples=0;g.phase='warming';g.note='普通野战已恢复，进行最后一次有界速度学习';
   }else if(page==='adventure'&&newTick)switchTo(g,'map',c,request,now);
  }
  return session===g?state(g):terminal;
 }
 const stop=request=>session&&request?.token!==session.token?reply('当前任务凭据不符'):restore('已退出速度学习，原生动画偏好已恢复');
 function handle(request,c){
  switch(request.command){
   case 'paddingSpeedPrepare':return prepare(request,c);
   case 'paddingSpeedBegin':return begin(request,c);
   case 'paddingSpeedPulse':return pulse(request,c);
   case 'paddingSpeedStop':return stop(request);
   case 'paddingSpeedRecover':return recover(request.record,c);
   default:return reply('未知速度学习操作');
  }
 }
 if(listen){
  for(const event of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','keydown','click','wheel','touchstart'])document.addEventListener(event,activityEvent,true);
  root.addEventListener('focus',focusEvent);root.addEventListener('blur',focusEvent);
  root.addEventListener('perf',perfEvent);
  document.addEventListener('visibilitychange',()=>{focusEvent();if(document.hidden&&session)restore('页面隐藏，恢复动画偏好');});
  root.addEventListener('pagehide',()=>{if(session)restore('页面离开，恢复动画偏好');pending=null;});
 }
 return {handle,stop:()=>restore('垫步任务退出，恢复动画偏好'),activityEvent,focusEvent,perfEvent};
}
root.PCG_PADDING_SPEED_NATIVE=Object.freeze({create,POLICY});
if(typeof module==='object'&&module.exports)module.exports=root.PCG_PADDING_SPEED_NATIVE;
})(globalThis);
