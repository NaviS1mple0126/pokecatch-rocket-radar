// 真实 Chrome 公开原包/原生 UI、合成普通野战与生产 MAIN/隔离桥；只测本机内存，不触及真实账号。
'use strict';
async function historicalPaddingSpeedScenario({T,game,N,expect,sleep,trustedInput,captureUi,inits,initErrors}){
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
 let learningChanges=0;const inputTrace=[];
 const controller=PCG_PADDING_UI.bind({get:()=>null,name:()=>'',changed:()=>{},changedLearning:()=>{learningChanges++;},
  learningOptions:{bridge:N,storage,exclusive:fn=>fn(),origin:'https://pokecatch-online.netlify.app'}});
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
 const A=T.Adventure,s=game.S;expect(A.setChapter(1)===true,'实际原生普通章节初始化失败');
 // 合成路线：使用原生生成的普通草格数据重复，保证长时间观察不误进馆主/活动；原生战斗及计时函数未改。
 const a=s.adv,node=a.nodes.find(n=>n.type==='wild'&&!n.phenom&&!n.event&&!n.roam&&!n.roamer&&!n.way&&!n.megaRaid&&!n.static&&!n.special);
 expect(node,'真实章节没有可重复普通草格');a.nodes=Array.from({length:60},()=>JSON.parse(JSON.stringify(node)));
 a.node=0;a.battle=null;a.pending=null;a.paused=true;a.speed=Math.max(...T.CONFIG.SPEEDS);
 const window=()=>({scope,K,base:s.wildN,chapter:a.chapter,runs:a.runs,margin:60,allow:true});
 // 探测只启动实际源/运行兼容核验；在原生暂停期间不会关动画。
 for(let i=0;i<150;i++){
  N.paddingSpeed('paddingSpeedPrepare',{...window(),token:'chrome-source-check-001'});
  const status=N.compatStatus()?.capabilities||[];if(['paddingSpeed','padding'].every(k=>status.some(x=>x.capability===k&&x.state==='verified')))break;
  await sleep(100);
 }
 const status=N.compatStatus()?.capabilities||[];expect(status.some(x=>x.capability==='paddingSpeed'&&x.state==='verified'),'真实Chrome原生速度证据未核实 '+JSON.stringify(status.find(x=>x.capability==='paddingSpeed')));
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
  host.hidden=true;void T.Options.open('anim');let target;
  for(let i=0;i<100&&!target;i++){await sleep(60);target=document.querySelector('.opt-modal [data-sw="capture"]');}
  expect(target,'实际原生捕获动画开关未找到');await trustedInput(target);await sleep(0);
  for(let i=0;i<50&&T.Perf.get('capture')!==true;i++)await sleep(20);
  controller.learningPulse(window());controller.render(null);await sleep(200);
  expect(T.Perf.get('capture')===true&&T.Perf.ANIM.every(k=>k==='capture'||T.Perf.get(k)===before[k]),'实际可信单项修改未保留或其他动画未恢复');
  expect(!controller.learningActive&&memory.size===0,'原生单项修改后速度任务或恢复记录未正常退出');
  return {strict:true,speedGainVerified,defaultLayouts,inputTrace,measurements,switchTrace,learned,trustedPause:pausedProof,originalTargetK:K,
   finalK:s.wildN,prefsRestored:true,manualSingleKeyKept:'capture',storageTrace,actualGameLoop:true,fixture:'原生生成普通草格合成路线、真实原生循环和Chrome UI，未测玩家实机FPS',inits,initErrors};
 }finally{check.checked=false;controller.restore({mode:'speed',cutoff:'opening',enabled:true,speedLearning:false});controller.stopLearning();a.paused=true;host.remove();}
}
module.exports={historicalPaddingSpeedScenario};
