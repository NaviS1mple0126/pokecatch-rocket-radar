// 真实 Chrome 公开原包/原生 UI、合成普通野战与生产 MAIN/隔离桥；只测本机内存，不触及真实账号。
'use strict';
async function historicalPaddingSpeedScenario({speedLayout,T,game,N,expect,sleep,trustedInput,captureUi,inits,initErrors,optionsBinding}){
 T.Perf.set('capture',false); // 合成原生设置，随后验证玩家确实选择了与原值不同的动画。
 const before=Object.fromEntries(T.Perf.ANIM.map(k=>[k,T.Perf.get(k)])),keys=['atk','capture','evo','intro','reward','alive','banner'];
 const K=500,scope=N.liveScope(),host=document.createElement('div');host.id='pc-hud';host.innerHTML=PCG_HUD_UI.markup;
 host.style.cssText='left:auto;right:16px;top:16px';document.body.append(host);host.querySelector('#pc-panel').style.cssText='left:auto;right:16px;top:16px';
 const $=id=>document.getElementById(id),check=$('pc-padding-speed-learning');
 for(const id of ['pc-panel','pc-road-panel'])$(id).hidden=false;
 $('pc-today-panel').hidden=true;
 expect(check&&!check.checked,'新设置默认不是关闭');
 const view=PCG_HUD_SHELL.bindRoadViews(document,$('pc-panel'),()=>{});
 const visibility=el=>{const path=[];for(let n=el;n;n=n.parentElement){const style=getComputedStyle(n);path.push({id:n.id||n.tagName,hidden:n.hidden,display:style.display,visibility:style.visibility,open:n.tagName==='DETAILS'?n.open:undefined});if(n===host)break;}return {rect:el.getBoundingClientRect().toJSON(),path};};
 const layout=()=>({view:view.current,mode:$('pc-padding-mode').value,checked:check.checked,disabled:check.disabled,chapterHidden:$('pc-padding-chapter-field').hidden,fieldsHidden:$('pc-padding-fields').hidden,status:$('pc-padding-speed-status').textContent,control:visibility(check),说明:visibility($('pc-padding-speed-status'))});
 const visible=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0;};
 const memory=new Map(),storageTrace=[],storage={get:async k=>memory.has(k)?{[k]:memory.get(k)}:{},set:async obj=>{for(const [k,v] of Object.entries(obj)){memory.set(k,structuredClone(v));storageTrace.push('persist');}},remove:async k=>{memory.delete(k);storageTrace.push('remove');}};
 let learningChanges=0,preferences,lastWrite;const inputTrace=[],prefRows=new Map();
 const prefStorage={get:async k=>prefRows.has(k)?{[k]:structuredClone(prefRows.get(k))}:{},set:async obj=>Object.entries(obj).forEach(([k,v])=>prefRows.set(k,structuredClone(v)))};
 const bindPrefs=()=>PCG_ROAD_PREFERENCES.create({read:()=>({padding:controller.settings()}),apply:stored=>controller.restore(stored.padding),changed:()=>{},storage:prefStorage});
 const bind=()=>PCG_PADDING_UI.bind({get:()=>null,name:()=>'',changed:()=>{},changedLearning:()=>{learningChanges++;lastWrite=preferences?.remember();},
  learningOptions:{bridge:N,storage,exclusive:fn=>fn(),origin:'https://pokecatch-online.netlify.app'}});
 let controller=bind();preferences=bindPrefs();await preferences.sync(game.S);
 // Chrome 的 checkbox 激活先触发 click，再由默认行为派发 input/change。
 // 禁止在真实 change 之前 render 旧偏好，否则会把尚待提交的 checked 覆盖回去。
 for(const type of ['click','input','change'])check.addEventListener(type,event=>inputTrace.push({type,trusted:event.isTrusted,checked:check.checked,preference:controller.settings().speedLearning,learningChanges}));
 const toggleSpeed=async expected=>{
  const start=inputTrace.length,changes=learningChanges;
  expect(check.checked!==expected&&controller.settings().speedLearning!==expected,'测试开关前状态不是预期反值 '+JSON.stringify(layout()));
  await trustedInput(check);
  // 让真实 click 激活的默认行为及其 change 监听完整结束，而不是用脚本设置 checked 或手动触发 onchange。
  for(let i=0;i<100;i++){
   await sleep(20);
   if(inputTrace.slice(start).some(x=>x.type==='change'&&x.trusted&&x.checked===expected)&&learningChanges===changes+1&&controller.settings().speedLearning===expected)break;
  }
  const observed=inputTrace.slice(start),proof={expected,ui:check.checked,preference:controller.settings().speedLearning,callbackDelta:learningChanges-changes,observed};
  expect(check.checked===expected&&controller.settings().speedLearning===expected&&learningChanges===changes+1&&observed.some(x=>x.type==='change'&&x.trusted&&x.checked===expected),'可信点击未提交真实设置 change '+JSON.stringify({proof,layout:layout()}));
  controller.render(null);
  expect(check.checked===expected&&controller.settings().speedLearning===expected,'真实 change 后重绘未保留偏好 '+JSON.stringify({proof,layout:layout()}));
 };
 controller.restore({mode:'speed',cutoff:'opening',enabled:true,speedLearning:false});controller.render(null);await controller.learningReady;
 expect(visible(check)&&visible($('pc-padding-speed-status')),'首页共享赶路控件被隐藏 '+JSON.stringify(layout()));
 await trustedInput($('pc-road-settings-open'));await sleep(0);await trustedInput($('pc-road-pref-route'));await sleep(0);
 expect(view.current==='settings'&&!$('pc-road-pref-route-page').hidden,'未通过实际设置入口进入赶路偏好 '+JSON.stringify(layout()));
 const defaultLayouts=[];
 for(const mode of ['giant','custom','speed']){
  controller.restore({mode,cutoff:'opening',enabled:true,speedLearning:false});controller.render(null);view.refreshSettings();
  const proof=layout();defaultLayouts.push(proof);
  expect(!check.checked&&!check.disabled&&visible(check)&&visible($('pc-padding-speed-status'))&&proof.status.includes('默认关闭')&&proof.chapterHidden===(mode!=='custom'),'实际赶路设置未显示默认关说明 '+JSON.stringify(proof));
 }
 await captureUi('default-off');await toggleSpeed(true);
 await captureUi('enabled');
 // 模拟同账号重新挂载：用之前真实点击产生的设置恢复，不触发第二个 change。
 await lastWrite;expect(preferences.persisted&&prefRows.size===1,"真实路闪账户偏好必须已保存");const changesBeforeRestore=learningChanges;
 controller=bind();preferences=bindPrefs();await preferences.sync(game.S);await controller.learningReady;controller.render(null);
 const restoredEnabledWithoutToggle=check.checked&&controller.settings().speedLearning===true&&learningChanges===changesBeforeRestore;
 expect(restoredEnabledWithoutToggle,'重挂后已勾选设置未自动恢复');
 const A=T.Adventure,s=game.S;expect(A.setChapter(1)===true,'实际原生普通章节初始化失败');
 expect(s.noNewPopup===true,'合成存档的原生普通新图鉴提示偏好未保留');
 // 合成路线：使用原生生成的普通草格数据重复，保证长时间观察不误进馆主/活动；原生战斗及计时函数未改。
 const a=s.adv,node=a.nodes.find(n=>n.type==='wild'&&!n.phenom&&!n.event&&!n.roam&&!n.roamer&&!n.way&&!n.megaRaid&&!n.static&&!n.special);
 expect(node,'真实章节没有可重复普通草格');a.nodes=Array.from({length:60},()=>JSON.parse(JSON.stringify(node)));
 a.node=0;a.battle=null;a.pending=null;a.paused=true;a.speed=Math.max(...T.CONFIG.SPEEDS);
 const window=()=>({scope,K,base:s.wildN,chapter:a.chapter,runs:a.runs,margin:60,allow:true});
 // UI.modal 在两份原包都使用同一个 Promise 队列。先在原生暂停时验证实际齿轮→Animations→关闭，
 // 再在学习运行期间从同一原生齿轮进入；不跳过队列，不替换 Options.open，不清空其他弹窗。
 const modal=$('modal-root'),gear=$('options-btn'),modalTrace=[],optionPromises=[];
 const modalState=()=>({page:T.App.current,K:s.wildN,chapter:a.chapter,node:a.node,battle:a.battle?.kind,paused:a.paused,pending:!!a.pending,
  focus:document.hasFocus(),hidden:document.hidden,learning:controller.learningActive,status:$('pc-padding-speed-status').textContent,
  root:modal&&{className:modal.className,display:getComputedStyle(modal).display,rect:modal.getBoundingClientRect().toJSON(),children:[...modal.children].map(el=>({className:el.className,text:el.textContent.slice(0,180)}))},
  optionPage:modal?.querySelector('.opt-modal .gd-item.on')?.dataset.p||null,options:[...modal.querySelectorAll('.opt-modal [data-sw]')].map(el=>el.dataset.sw),promises:optionPromises.map(x=>({...x}))});
 expect(modal&&gear&&optionsBinding&&typeof T.Options.open==='function','真实原生齿轮或 Options 入口缺失');
 if(!gear.onclick)gear.onclick=()=>T.Options.open(); // 正式启动省略的原生唯一绑定，由原包核实。
 const open=gear.onclick;
 gear.onclick=function(event){
  const observation={trusted:event.isTrusted,called:performance.now(),state:'pending'};optionPromises.push(observation);
  try{const result=open.call(this,event);Promise.resolve(result).then(()=>{observation.state='closed';},error=>{observation.state='rejected';observation.error=String(error?.stack||error);});return result;}
  catch(error){observation.state='threw';observation.error=String(error?.stack||error);throw error;}
 };
 const observe=new MutationObserver(()=>{const snap=modalState(),stamp=JSON.stringify([snap.root?.className,snap.root?.children,snap.optionPage]);if(modalTrace.at(-1)?.stamp!==stamp)modalTrace.push({stamp,at:performance.now(),...snap});});
 observe.observe(modal,{attributes:true,attributeFilter:['class'],childList:true,subtree:true});
 const beat=()=>{controller.learningPulse(window());controller.render(null);};
 const during=async(work,keep)=>{
  if(!keep)return work();
  let done=false,value,error;void Promise.resolve().then(work).then(r=>{value=r;done=true;},e=>{error=e;done=true;});
  while(!done){beat();await sleep(60);}
  if(error)throw error;return value;
 };
 const waitNative=async(selector,keep)=>{
  for(let i=0;i<100;i++){
   const target=modal.querySelector(selector);if(target&&target.isConnected)return target;
   if(optionPromises.at(-1)?.state==='rejected'||optionPromises.at(-1)?.state==='threw')break;
   if(keep)beat();await sleep(60);
  }
  throw Error('等待实际原生模态 '+selector+' 未出现 '+JSON.stringify({current:modalState(),trace:modalTrace.slice(-6)}));
 };
 const openAnimation=async keep=>{
  expect(!modal.classList.contains('open'),'原生 Options 打开前已有其他模态，禁止移除或跳过 '+JSON.stringify(modalState()));
  host.hidden=true;
  await during(()=>trustedInput(gear),keep);
  const attempt=optionPromises.at(-1);expect(attempt?.trusted===true,'实际齿轮未收到可信点击 '+JSON.stringify(modalState()));
  await waitNative('.opt-modal .gd-nav',keep);
  if(!modal.querySelector('.opt-modal [data-sw="capture"]')){
   const tab=await waitNative('.opt-modal .gd-item[data-p="anim"]',keep);
   await during(()=>trustedInput(tab),keep);
  }
  const target=await waitNative('.opt-modal [data-sw="capture"]',keep);
  expect(modal.classList.contains('open')&&target.dataset.sw==='capture'&&modal.querySelector('.opt-modal .gd-item.on')?.dataset.p==='anim','未进入实际原生动画分类 '+JSON.stringify(modalState()));
  return target;
 };
 // 暂停中的真实齿轮预检不会修改动画。用正常关闭按钮让原生队列完成，记住 Animations 页。
 await openAnimation(false);
 await trustedInput(await waitNative('.opt-modal .dc-x',false));
 for(let i=0;i<100&&(modal.classList.contains('open')||optionPromises.at(-1)?.state!=='closed');i++)await sleep(30);
 expect(!modal.classList.contains('open')&&optionPromises.at(-1)?.state==='closed'&&T.Perf.ANIM.every(k=>T.Perf.get(k)===before[k]),'原生齿轮预检未完整关闭或意外修改动画 '+JSON.stringify(modalState()));
 host.hidden=false;scrollTo(0,0);
 // 探测只启动实际源/运行兼容核验；在原生暂停期间不会关动画。
 for(let i=0;i<150;i++){
  N.paddingSpeed('paddingSpeedPrepare',{...window(),token:'chrome-source-check-001'});
  const status=N.compatStatus()?.capabilities||[];if(['paddingSpeed','padding'].every(k=>status.some(x=>x.capability===k&&x.state==='verified')))break;
  await sleep(100);
 }
 const status=N.compatStatus()?.capabilities||[];expect(status.some(x=>x.capability==='paddingSpeed'&&x.state==='verified'),'真实Chrome原生速度证据未核实 '+JSON.stringify(status.find(x=>x.capability==='paddingSpeed')));
 // 单独隔离运行每项，不把合成布局、纯观察命令或战斗步时称为自然刷图/实机性能。
 if(speedLayout){
  expect(['single','phenomenon','item','continuous'].includes(speedLayout),'未知历史节点用例');
  try{
   const giant=speedLayout!=='continuous';
   if(giant){a.unlocked=Math.max(a.unlocked,83);expect(A.setChapter(83)===true&&s.adv.chapter===83,'原生巨人洞窟未解锁，不能标记通过');}
   const route=s.adv,clone=x=>JSON.parse(JSON.stringify(x));
   const plain=()=>clone(node),nativeTrainer=route.nodes.find(n=>n.type==='trainer'&&!n.event),heal=route.nodes.find(n=>n.type==='heal')||{type:'heal'};
   if(giant)expect(nativeTrainer,'原生章节没有训练家模板');
   const first=plain();
   if(speedLayout==='phenomenon'||speedLayout==='item'){
    // 原生遭遇按现象类型查表，布尔标记会让首格在抽取野怪时中断。
    first.phenom='grass';
    expect(T.CONFIG.PHENOMENA?.KINDS?.[first.phenom]?.pool,'原生特殊草遭遇池不可用');
   }
   if(speedLayout==='item')first.type='item';
   route.nodes=giant?[clone(heal),first,clone(nativeTrainer),plain()]:Array.from({length:40},plain);
   route.node=giant?1:0;route.battle=null;route.pending=null;route.reward=null;route.paused=true;
   route.speed=Math.max(...T.CONFIG.SPEEDS);
   T.App.show('map');await sleep(5100); // 等可信输入空闲；不缩短原生回合或 idle 门槛。
   const initialK=s.wildN,initialNode=route.node,deadline=performance.now()+45000,samples=[],pageChanges=[];
   let priorPage=T.App.current,seenActive=false;
   const fields=()=>({scope,K,base:s.wildN,chapter:route.chapter,runs:route.runs,margin:60,allow:true});
   s.lastTick=game.time();route.paused=false;
   const probe=N.paddingSpeed('paddingSpeedPrepare',{...fields(),token:'chrome-layout-only-proof'});
   const special=speedLayout==='phenomenon'||speedLayout==='item';
   expect(special?probe?.prepared!==true&&probe?.reason?.includes('特殊战斗'):probe?.prepared===true,'实际节点原生准备边界不符 '+JSON.stringify(probe));
   const startedAt=performance.now();let end=false;
   for(;performance.now()<deadline;){
    // 不在越过首格后再给学习窗口，避免把下一个训练家或野怪归到道具格。
    if(giant&&route.node!==initialNode||!giant&&s.wildN-initialK>=2){end=true;break;}
    controller.learningPulse(fields());controller.render(null);seenActive||=controller.learningActive;
    const now=performance.now();if(!samples.length||now-samples.at(-1).at>=250)
     samples.push({at:Math.round(now),K:s.wildN,node:route.node,kind:route.battle?.kind||null,page:T.App.current});
    if(priorPage!==T.App.current){pageChanges.push({from:priorPage,to:T.App.current,at:Math.round(now)});priorPage=T.App.current;}
    await sleep(30);
   }
   const wildNDelta=s.wildN-initialK,elapsedMs=Math.round(performance.now()-startedAt);
   controller.stopLearning();route.paused=true;
   for(let i=0;i<50&&memory.size;i++)await sleep(20);
   expect(end&&elapsedMs>0&&Number.isSafeInteger(wildNDelta)&&wildNDelta>=0,'原生首格未完成 '+JSON.stringify({phenom:first.phenom,paused:route.paused,pending:!!route.pending,reward:!!route.reward,seenActive,pageChanges,last:samples.slice(-4)}));
   if(speedLayout==='phenomenon')expect(route.node===initialNode+1&&wildNDelta===1&&!route.pending&&!route.reward&&!route.battle,'特殊草应结算一次野遇并前进一格');
   if(speedLayout==='item')expect(wildNDelta===0,'道具格不能虚增野遇');
   if(special)expect(!seenActive&&pageChanges.length===0,'特殊节点不应触发切页学习');
   else expect(wildNDelta>0&&seenActive,'普通格未观察到原生野遇和学习启动');
   expect(memory.size===0&&T.Perf.ANIM.every(k=>T.Perf.get(k)===before[k]),'退出后偏好未恢复');
   return {strict:true,speedLayout,syntheticLayout:true,actualGameLoop:true,restoredEnabledWithoutToggle,seenActive,pageChanges,phenom:first.phenom,initialNode,finalNode:route.node,
    initialK,finalK:s.wildN,targetK:K,elapsedMs,wildNDelta,wildPerMinute:wildNDelta*60000/elapsedMs,originalPrefsRestored:true,samples,
    boundary:'合成历史布局；普通草走原生循环；特殊节点只观察；不是玩家实机/FPS或平均重开耗时'};
  }finally{controller.stopLearning();s.adv.paused=true;observe.disconnect();gear.onclick=open;host.remove();}
 }
 const measurements=[],switchTrace=[],replies=[];let lastPage=T.App.current,prevTick=s.lastTick;
 const trace=()=>{if(T.App.current!==lastPage){switchTrace.push({page:T.App.current,K:s.wildN,chapter:a.chapter,runs:a.runs,at:performance.now()});lastPage=T.App.current;}};
 document.addEventListener('pcg-native-navigation-reply-v1',e=>{try{const q=JSON.parse(e.detail).result;if(q?.token&&('observedStepMs' in q||q.done!==undefined))replies.push(q);}catch{}});
 const sample=async (duration,heartbeat=false)=>{
  const start=performance.now(),wild=s.wildN,values=[];prevTick=s.lastTick;let n=0;
  while(performance.now()-start<duration){await sleep(80);if(heartbeat){controller.learningPulse(window());controller.render(null);}if(s.lastTick!==prevTick){const delta=s.lastTick-prevTick;if(delta>0&&delta<15000)values.push(delta);prevTick=s.lastTick;n++;}trace();}
  const sorted=[...values].sort((x,y)=>x-y);return {milliseconds:Math.round(performance.now()-start),steps:n,medianStepMs:sorted.length?sorted[Math.floor(sorted.length/2)]:null,wildNDelta:s.wildN-wild,samples:values};
 };

 try{
  T.App.show('map');lastPage=T.App.current;s.lastTick=game.time();a.paused=false;
  const baseline=await sample(10000);expect(baseline.steps>=4,'未观测到实际原生后台战斗循环 '+JSON.stringify(baseline));measurements.push({stage:'原生原始后台速度',...baseline});
  const start=performance.now();let trusted=false,pausedProof=false,learned=null,active=false;
  while(performance.now()-start<155000){
   controller.learningPulse(window());controller.render(null);trace();
   const last=replies.at(-1);if(last?.active)active=true;
   if(active&&!trusted&&switchTrace.length>=1){await captureUi('learning');
    trusted=true;await trustedInput();const count=switchTrace.length,at=performance.now();
    while(performance.now()-at<2000){await sleep(80);controller.learningPulse(window());controller.render(null);trace();}
    pausedProof=switchTrace.length===count;
    expect(pausedProof,'真实用户操作期间仍自动切页');
   }
   if(active&&last?.phase==='parked'&&T.App.current==='map'){learned=last;break;}
   await sleep(80);
  }
  expect(active,'实际原生速度学习未启动 '+$('pc-padding-speed-status').textContent);expect(storageTrace.includes('persist'),'原生偏好未先持久记录');
  expect(switchTrace.length>0&&trusted&&pausedProof,'真实页面往返/玩家输入暂停证据不足');
  expect(learned,'未在有界学习期返回进度页');
  const after=await sample(10000,true);measurements.push({stage:'实际学习后后台速度',...after});
  expect(after.steps>=4,'未取得真实原生后台学习后速度');
  const speedGainVerified=Number.isFinite(after.medianStepMs)&&Number.isFinite(baseline.medianStepMs)&&after.medianStepMs<baseline.medianStepMs*.95;
  // 游戏速度实际测量与页面保护分项报告；没有实测增益不能把选项称为已提升速度。
  await toggleSpeed(false);await sleep(200);expect(keys.every(k=>T.Perf.get(k)===before[k])&&T.Perf.ANIM.every(k=>T.Perf.get(k)===before[k]),'实际原生动画未原样恢复');
  expect(memory.size===0,'原生恢复后扩展记录未清理');
  // 再次明确开启，只测试真实原生 Options 可信单项事件。capture 原本关闭，玩家本次开启，
  // 其余被临时关闭的项目必须恢复，不能全部永久关闭或覆盖玩家这一项。
  await toggleSpeed(true);
  for(let i=0;i<140&&!controller.learningActive;i++){controller.learningPulse(window());controller.render(null);await sleep(80);}
  expect(controller.learningActive,'手动设置恢复验证的第二次学习未启动');
  const target=await openAnimation(true);
  // 模态必须保持实际可见；即使超过真实玩家停手5秒，也不能自动切页抢走原生设置。
  target.scrollIntoView({block:'center'});const modalPage=T.App.current,modalStart=performance.now();trace();const switchesAtOpen=switchTrace.length;
  while(performance.now()-modalStart<5500){beat();trace();await sleep(80);
   expect(modal.classList.contains('open')&&modal.contains(target)&&controller.learningActive&&T.App.current===modalPage&&switchTrace.length===switchesAtOpen,'等待实际原生模态期间发生切页或抢占 '+JSON.stringify(modalState()));}
  const modalRect=modal.getBoundingClientRect(),modalPause={durationMs:Math.round(performance.now()-modalStart),page:modalPage,switchDelta:switchTrace.length-switchesAtOpen,status:replies.at(-1)?.reason||null,visible:modalRect.width>0&&modalRect.height>0&&modalRect.right>0&&modalRect.bottom>0&&modalRect.left<innerWidth&&modalRect.top<innerHeight};
  expect(modalPause.durationMs>=5500&&modalPause.switchDelta===0&&modalPause.visible&&modalPause.status?.includes('原生弹窗'),'原生模态未证明停手后仍不抢页面 '+JSON.stringify({modalPause,current:modalState()}));
  expect(controller.learningActive&&T.Perf.get('capture')===false&&!keys.some(k=>T.Perf.get(k)!==false),'原生齿轮打开期间学习租约或临时偏好失效 '+JSON.stringify(modalState()));
  // 点击真实原生行，必须由捕获阶段可信事件及原生 Perf.set 触发恢复；不直接调用 Perf.set。
  const originalRecord=memory.size;
  await during(()=>trustedInput(target),true);
  for(let i=0;i<100&&(T.Perf.get('capture')!==true||controller.learningActive||memory.size!==0);i++){beat();await sleep(30);}
  expect(T.Perf.get('capture')===true&&T.Perf.ANIM.every(k=>k==='capture'||T.Perf.get(k)===before[k]),'实际可信单项修改未保留或其他动画未恢复 '+JSON.stringify(modalState()));
  expect(originalRecord===1&&!controller.learningActive&&memory.size===0&&replies.some(r=>r.override===true&&r.done===true&&r.before?.capture===true),'原生单项修改后速度任务或恢复记录未正常退出 '+JSON.stringify({current:modalState(),replies:replies.slice(-8)}));
  return {strict:true,restoredEnabledWithoutToggle,speedGainVerified,defaultLayouts,inputTrace,optionsBinding,modalTrace,optionPromises,modalPause,syntheticNoNewPopup:s.noNewPopup===true,measurements,switchTrace,learned,trustedPause:pausedProof,originalTargetK:K,
   finalK:s.wildN,prefsRestored:true,manualSingleKeyKept:'capture',storageTrace,actualGameLoop:true,fixture:'原生生成普通草格合成路线、真实原生循环和Chrome UI，未测玩家实机FPS',inits,initErrors};
 }finally{observe.disconnect();gear.onclick=open;check.checked=false;controller.restore({mode:'speed',cutoff:'opening',enabled:true,speedLearning:false});controller.stopLearning();a.paused=true;host.remove();}
}
module.exports={historicalPaddingSpeedScenario};
