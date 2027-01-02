// 真实原生单颗按钮、精确 UID 导航及持久回执的独立可行性实验。候选执行器/记录格式只用于测试。
'use strict';
async function historicalCandyUiScenario({data,T,game,N,expect,sleep,inits,initErrors,trustedClick}){
 const C=PCG_OPERATION_CLIENT,O=window.__historyOperation,key='rare-candy',scope=N.liveScope();
 const mroot=()=>document.querySelector('#modal-root.open'),raw=()=>localStorage.getItem(T.CONFIG.SAVE_KEY),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const scoped=s=>s.trainer.since+':'+s.trainer.id+'|'+(s.link?s.link.from+'>'+s.link.to+':'+s.link.side:'all');
 const itemKeys=[...Object.keys(T.CONFIG.EXP_CANDIES),key];
 const allStock=s=>Object.fromEntries(itemKeys.map(k=>[k,s.items?.[k]??0]));
 const shape=(s,uid)=>{const rows=s?.mons?.filter(m=>m.uid===uid);if(rows?.length!==1)return null;const m=rows[0];return {uid,id:m.id,shiny:m.shiny,level:m.level,xp:m.xp,stock:s.items?.[key]??0,stocks:allStock(s)};};
 const disk=()=>{const s=JSON.parse(raw());return s.fmt===2?T.SaveWire.unpack(s):s;};
 const live=uid=>shape(game.S,uid),stored=uid=>shape(disk(),uid);
 const front=()=>document.hasFocus()&&!document.hidden&&navigator.onLine&&T.TabLock.lost===false&&T.TabLock.mine()===true&&N.liveScope()===scope&&!game.inSandbox()&&!game.S.adv.pending&&!game.S.adv.reward;
 const receipt=uid=>PCG_NATIVE_EXECUTION_COMPAT.localReceipt(T,game.S,scoped,s=>shape(s,uid));
 expect(O&&C&&front(),'原生页面前台/协调未就绪');T.App.__historyFreeze();if(!(['app.f69a4c4cb9.js','app.6dc1e3bcd9.js'].includes(data.name)&&data.mode==='candy-ui-panel'))expect(Object.isFrozen(T.CONFIG)&&Object.isFrozen(game.DEX),'未执行原生官方冻结');
 const fn=Function.prototype.toString.call(T.UI.monDetail);
 if(!(['app.f69a4c4cb9.js','app.6dc1e3bcd9.js'].includes(data.name)&&data.mode==='candy-ui-panel'))expect(data.app.includes(fn)&&fn.includes('"rare-candy"].map(')&&fn.includes('class="dc-candy"')&&fn.includes('.dc-candies')&&fn.includes('.detail===0&&'),'真实原生详情源与单颗点击入口不符');
 const memory={},journalWrites=[],storage={async get(keys){return Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(k=>[k,structuredClone(memory[k])]));},async set(v){for(const x of Object.values(v))if(x?.v===3)journalWrites.push(structuredClone(x));Object.assign(memory,structuredClone(v));}};
 const validRecord=(r,s)=>r?.v===1&&r.scope===s&&typeof r.uid==='string'&&r.before?.uid===r.uid&&r.before?.stock>0||r?.v===2&&r.scope===s&&typeof r.uid==='string'&&r.before?.uid===r.uid&&r.quote?.target>r.before.level&&Object.values(r.quote.use??{}).some(n=>Number.isSafeInteger(n)&&n>0);
 // 只复用生产实际后台排他及事务读写；本最小记录格式是独立实验，不是生产 candy-session 的许可。
 const production=['candy-ui-production','candy-ui-panel'].includes(data.mode);
 const service=O.create({storage,validRecord:()=>false,records:{candy:O.recordDomain('candy',production?PCG_CANDY_SESSION.validRecord:validRecord)},hash:PCG_ROAD_SHINY.hash});
 const runtime={connect(){const events=()=>{const rows=[];return {addListener(fn){rows.push(fn);},emit(x){for(const fn of rows)fn(x);}};};
  const a={name:O.PORT,onMessage:events(),onDisconnect:events()},b={name:O.PORT,onMessage:events(),onDisconnect:events()};let closed=false;
  const disconnect=()=>{if(closed)return;closed=true;queueMicrotask(()=>{a.onDisconnect.emit();b.onDisconnect.emit();});};
  for(const [x,y] of [[a,b],[b,a]]){x.disconnect=disconnect;x.postMessage=m=>{if(closed)throw Error('closed');const copy=structuredClone(m);queueMicrotask(()=>{if(!closed)y.onMessage.emit(copy);});};}
  service.connect(b);return a;}};
 const client=C.create(runtime,{module:'candy'}),peek=async()=>{const result=await client.run(scope,()=>client.load(scope));expect(result.acquired,'候选账本读失败');return result.value;};
 if(['app.f69a4c4cb9.js','app.6dc1e3bcd9.js'].includes(data.name)&&data.mode==='candy-ui-panel'){
  // 隔离源无 Locks API；此没有离线任务的合成环境，仅模拟旧任务锁的空查询。正式互斥仍由生产协调器处理。
  Object.defineProperty(navigator,'locks',{configurable:true,value:{query:async()=>({held:[],pending:[]})}});
  const uid='bulb',mon=game.getMon(uid);mon.id=131;mon.rank=5;mon.level=20;mon.xp=3;game.S.team=[uid];game.S.items={'exp-candy-s':5000};game.save();T.App.show('pokedex');
  const chromeFixture={storage:{local:storage},runtime};try{Object.defineProperty(window,'chrome',{configurable:true,value:chromeFixture});}catch{Object.assign(window.chrome,chromeFixture);}
  const host=document.createElement('section');host.id='pc-hud';host.innerHTML=PCG_CANDY_UI.markup();Object.assign(host.style,{position:'fixed',top:'8px',right:'8px',width:'420px',height:'auto',maxHeight:'680px',overflow:'auto',background:'#111116',zIndex:'2147483647'});document.body.append(host);
  for(const css of data.styles||[]){const el=document.createElement('style');el.textContent=css;document.head.append(el);}
  const field=document.createElement('input');field.id='candy-interruption-input';field.style.cssText='position:fixed;left:8px;top:48px;z-index:2147483647';document.body.append(field);
  // 此夹具按真实点击触发测试员改页，记录与插件调用明显区分；不替换 native App.show。
  const button=document.createElement('button');button.textContent='测试员切换培育屋';button.id='candy-interruption-navigation';button.style.cssText='position:fixed;left:8px;top:8px;z-index:2147483647';document.body.append(button);
  const get=id=>document.getElementById('pc-candy-'+id),ui=PCG_CANDY_UI.mount(id=>document.getElementById(id),{visible:()=>true,guard:()=>true,lock:()=>({}),unlock(){}});
  const wait=async(predicate,why)=>{for(let i=0;i<200;i++){ui.pulse();ui.tick();const value=predicate();if(value)return value;await sleep(30);}throw Error(why+' '+JSON.stringify({status:get('status').textContent,availability:get('availability').textContent,run:get('run-status').textContent,list:get('list').textContent.slice(0,200),quote:get('budget').textContent.slice(0,200),stage:T.App.current,modal:mroot()?.textContent.slice(0,100)}));};
  const row=await wait(()=>get('list').querySelector('[data-uid="bulb"]:not([disabled])'),'原生面板候选缺失');
  await trustedClick(row);await wait(()=>!get('detail').hidden&&get('target').value,'面板无报价');
  get('target').value='32';get('target').dispatchEvent(new Event('input',{bubbles:true}));await wait(()=>!get('start').disabled&&get('start').textContent.includes('32'),'确认报价未开放');
  const planner=PCG_CANDY_PLANNER,options={target:32,reserve:Object.fromEntries(planner.ITEMS.map(k=>[k,0])),policy:'saveRare'},expected=planner.plan(N.candyStatus({scope,uid}),options)?.use['exp-candy-s'];expect(game.itemCount('exp-candy-s')===5000&&expected>500,'确认前库存/报价异常 '+expected);
  const nav=[],rx=[],longTasks=[];let saveWrites=0,injectFault=false,faultStock=null;const oldSet=localStorage.setItem,show=T.App.show;
  localStorage.setItem=function(k,v){if(k===T.CONFIG.SAVE_KEY){saveWrites++;if(injectFault&&game.itemCount('exp-candy-s')<faultStock)throw Error('synthetic save quota failure');}return oldSet.call(this,k,v)};
  let userNav=false;T.App.show=function(...args){nav.push({page:args[0],user:userNav,afterBatches:rx.length});return show.apply(this,args)};
  button.addEventListener('click',e=>{if(e.isTrusted){userNav=true;try{T.App.show('pension')}finally{userNav=false}};});
  const observer=new PerformanceObserver(l=>longTasks.push(...l.getEntries().map(e=>({at:e.startTime,duration:e.duration}))));observer.observe({entryTypes:['longtask']});
  document.addEventListener('pcg-native-navigation-reply-v1',e=>{try{const r=JSON.parse(e.detail).result;if(r?.verifiedUse?.['exp-candy-s']>0){rx.push({count:r.verifiedUse['exp-candy-s'],time:performance.now(),page:T.App.current,yielded:r.yielded,ok:r.ok});if(data.speedLayout==='fault'&&rx.length===1){faultStock=game.itemCount('exp-candy-s');injectFault=true;}}}catch{}});
  const start=performance.now();await trustedClick(get('start'));await wait(()=>rx.length>0,'未出现第一批回执');
  if(data.speedLayout==='fault'){await wait(()=>!get('recovery').hidden&&get('start').disabled,'写盘失败未锁定待复核');const storedAfter=stored(uid),actual=live(uid),count=game.itemCount('exp-candy-s'),at=rx.length,n=saveWrites;await sleep(250);expect(rx.length===at&&game.itemCount('exp-candy-s')===count&&saveWrites===n,'写盘失败后仍尝试消费或保存');const pending=await peek();expect(pending&&get('start').disabled&&T.App.current==='pokedex'&&nav.length===0,'不确定操作未保留核验记录');injectFault=false;observer.disconnect();return {strict:true,productionCandyUi:true,syntheticSaveFault:true,blocked:true,pending:!!pending,at,actual,storedAfter,saveWrites,nav,status:get('status').textContent};}
  // 真实可信点击, 可能由于宿主调度在最后一批之后到达；报告实际发生时刻而非假称批间。
  let pause=null; if(data.speedLayout==='pause'){await trustedClick(get('stop'));await wait(()=>!get('start').hidden&&!get('start').disabled,'暂停后未恢复报价');const count=game.itemCount('exp-candy-s');const at=rx.length;await sleep(100);expect(game.itemCount('exp-candy-s')===count&&rx.length===at,'暂停后仍消费');pause={stock:count,afterBatches:at};expect(count>5000-expected&&count<5000,'暂停未发生在执行中');await trustedClick(get('start'));await wait(()=>rx.length>at,'重新确认后未继续');}
  const clickAt=rx.length;await trustedClick(button);const inputAt=rx.length;let typedAt=null;const typed=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('未收到可信键盘输入')),2500);field.addEventListener('input',e=>{if(e.isTrusted){typedAt=rx.length;clearTimeout(timer);resolve();}},{once:true})});await trustedClick(field,'A');await typed;field.setSelectionRange(0,1);
  await wait(()=>!get('receipt').hidden&&get('receipt').textContent.includes('本次已核实完成'),'未显示完成回执');
  const ms=performance.now()-start,actual=live(uid),saved=stored(uid);expect(actual.level===32&&actual.stocks['exp-candy-s']===5000-expected&&eq(actual,saved),'落盘不符 '+JSON.stringify({actual,saved,expected,nav,rx,receipt:get('receipt').textContent,status:get('status').textContent}));
  expect(nav.length===1&&nav[0].user&&nav[0].page==='pension'&&T.App.current==='pension','插件主动切页 '+JSON.stringify(nav));
  expect(document.activeElement===field&&field.selectionStart===0&&field.selectionEnd===1,'输入焦点受扰');
  expect(rx.reduce((n,r)=>n+r.count,0)===expected,'批次回执不符');
  expect(await peek()===null,'持久记录未清理');observer.disconnect();
  return {strict:true,productionCandyUi:true,actualLocalReceipt:true,consumed:expected,level:actual.level,stock:actual.stocks['exp-candy-s'],saveWrites,nav,rx,ms,clickAt,inputAt,typedAt,longTasks,receipt:get('receipt').textContent,pause};
 }
 const unique=x=>x&&game.S.mons.filter(m=>m.id===x.id&&m.shiny===x.shiny).length===1&&game.getMon(x.uid)?.id===x.id;
 async function open(x){
  if(!front()||mroot()||!unique(x))return null;
  const view=N.read(true),revision=view?.accountRevision;
  const reply=N.openDexMon({scope:PCG_BERRIES.scope(view),uid:x.uid,id:x.id,shiny:x.shiny});if(!reply.ok)return null;
  for(let i=0;i<30;i++){
   const cards=[...document.querySelectorAll('#modal-root.open .modal.mon-modal .mon-card')];
   if(cards.length===1){const card=cards[0],title=card.querySelector('.dc-head h2')?.textContent.trim(),lvl=card.querySelector('.dc-facts .lvl')?.textContent.trim();
    // 本试验仅普通非异色形态，避免原生图鉴基形态编号/异色标记并未完全对齐时误点。
    if(!x.shiny&&card.querySelector('.dc-twait')==null&&title===game.DEX[x.id].name&&Number(card.querySelector('.dc-sum b')?.textContent.trim())===x.id&&lvl===T.I18n.t('Nv. {n}',{n:x.level})&&
       T.App.current==='team'&&document.querySelectorAll('#modal-root.open .modal').length===1&&N.read(true)?.accountRevision===revision&&front()&&eq(live(x.uid),x)&&unique(x))return card;
    return null;
   }
   await sleep(100);
  }
  return null;
 }
 function button(card,before){
  if(card?.isConnected!==true||document.querySelectorAll('#modal-root.open .modal').length!==1||document.querySelector('#modal-root.open .mon-modal .mon-card')!==card||!front()||!unique(before)||!eq(live(before.uid),before))return null;
  const rows=[...card.querySelectorAll('.dc-candies > button.dc-candy:not(.dc-candy-max)')],matches=rows.filter(b=>b.querySelector(':scope > img')?.getAttribute('src')==='assets/items/rare-candy.png');
  if(matches.length!==1)return null;
  const b=matches[0],click=Function.prototype.toString.call(b.onclick),pointer=Function.prototype.toString.call(b.onpointerdown);
  if(!/^([\w$]+)=>\{\1\.detail===0&&[\w$]+\(\)\}$/.test(click)||!fn.includes(click)||!fn.includes(pointer)||!pointer.includes('.disabled')||!pointer.includes('.preventDefault()')||
     b.tagName!=='BUTTON'||b.disabled||b.hidden||!b.getClientRects().length||b.title!==T.ITEM_NAMES[key]||b.querySelector(':scope > i')?.textContent.trim()!==String(before.stock)||b.querySelector(':scope > span')?.textContent.trim()!==T.I18n.t('+1 Nv.'))return null;
  return b;
 }
 let clickEvents=0;
 async function act(uid,confirmed){
  if(!confirmed)return {called:false};
  const result=await client.run(scope,async()=>{
   if(await client.load(scope))return {called:false,pending:true};
   const before=live(uid);if(!before||!unique(before)||!receipt(uid)||!eq(before,stored(uid)))return {called:false};
   const card=await open(before),b=button(card,before);if(!b)return {called:false};
   const journal={v:1,scope,uid,before};await client.save(scope,journal);
   const actual=await client.load(scope);
   if(!eq(actual,journal)||!client.alive(scope)||!receipt(uid)||button(card,before)!==b){return {called:false,pending:true};}
   let clickDetail=null;b.addEventListener('click',e=>{clickEvents++;clickDetail=e.detail;},{once:true});
   b.click(); // Native keyboard-equivalent branch; never dispatch pointerdown or call Game.useItem directly.
   const after=live(uid);const verified=receipt(uid)&&eq(after,stored(uid))&&after.id===before.id&&after.level===before.level+1&&after.xp===0&&after.stock===before.stock-1&&clickDetail===0;
   if(!verified)return {called:true,ok:false,pending:true,clickDetail,before,after};
   await client.save(scope,null);return {called:true,ok:true,clickDetail,before,after};
  });
  return result.acquired?result.value:{called:false};
 }
 async function closeCard(){const b=document.querySelector('#modal-root.open .mon-modal .dc-x');expect(b,'原生详情关闭入口');b.click();await sleep(100);expect(!mroot(),'原生详情未关闭');}
 // 正式 MAIN + 真实糖果会话（不是前面实验候选）端到端。独立测试确认回调模拟明确用户操作。
 async function productionMode(){
  expect(data.name==='app.ce02d6d06a.js','生产未知构建专项固定真实留出');
  const session=PCG_CANDY_SESSION.create({storage,coordinate:client,guard:()=>true,lock:()=>({}),unlock(){},planner:PCG_CANDY_PLANNER});
  game.save();expect(receipt('bulb'),'生产初始本地回执');
  let inv;for(let i=0;i<300;i++){inv=N.candyInventory({scope,limit:100});if(inv?.rows?.some(m=>m.uid==='bulb'&&m.nativeUi===true))break;await sleep(100);}
  expect(inv?.rows?.some(m=>m.uid==='bulb'&&m.nativeUi===true)&&inv.readOnly===true,'真实未知库存原生 UI 能力未恢复 '+JSON.stringify({rows:inv?.rows,compat:N.compatStatus()}));
  expect(inv.rows.filter(m=>['duplicateA','duplicateB'].includes(m.uid)).length===2&&!inv.rows.some(m=>['duplicateA','duplicateB'].includes(m.uid)&&m.nativeUi===true),'真实重复物种原生候选异常');
  const input=uid=>({scope,uid,policy:{bigFirst:false,rare:true},reserve:Object.fromEntries(itemKeys.map(k=>[k,0]))});
  let commits=0,approvals=0;
  const api=(phase,fields)=>{if(phase==='Commit')commits++;return N.candyUi(phase,fields);};
  expect(N.candyUi('Begin',{input:input('duplicateA')})?.called===false&&!mroot(),'生产真实双 UID 未拒绝');
  expect(N.candyArm({scope,uid:'bulb',use:{[key]:2}})?.ok!==true,'未知直接糖果写权限被错误恢复');
  // 当前页不得因未知原包回退而改变。之后由独立测试员主动进入队伍页验证仍保留的同页原生详情。
  const prior=T.App.current,priorStock=game.itemCount(key),rejected=N.candyUi('Begin',{input:input('bulb')});
  expect(prior!=='team'&&rejected?.called===false&&T.App.current===prior&&!mroot()&&game.itemCount(key)===priorStock,'未知构建回退越权导航或消费');
  T.App.show('team');expect(T.App.current==='team'&&document.querySelector('#screen-team.active'),'测试员未能进入原生队伍页');
  if(data.mode==='candy-ui-panel'){
   // 真正挂载生产糖果面板并用 Chrome Input 可信点击；仅扩展存储与Port transport 为隔离替身。
   const chromeFixture={storage:{local:storage},runtime};try{Object.defineProperty(window,'chrome',{configurable:true,value:chromeFixture});}catch{Object.assign(window.chrome,chromeFixture);}
   const host=document.createElement('section');host.id='pc-hud';host.innerHTML=PCG_CANDY_UI.markup();Object.assign(host.style,{position:'fixed',top:'8px',left:'8px',width:'420px',maxHeight:'540px',overflow:'auto',background:'#fff',zIndex:'2147483647'});document.body.append(host);
   const get=id=>document.getElementById('pc-candy-'+id),ui=PCG_CANDY_UI.mount(id=>document.getElementById(id),{visible:()=>true,guard:()=>true,lock:()=>({}),unlock(){}});
   const wait=async(predicate,why)=>{for(let i=0;i<100;i++){ui.pulse();ui.tick();const value=predicate();if(value)return value;await sleep(100);}throw Error(why+' '+JSON.stringify({status:get('status').textContent,availability:get('availability').textContent,run:get('run-status').textContent,list:get('list').textContent.slice(0,200),quote:get('budget').textContent.slice(0,200),stage:T.App.current,modal:mroot()?.textContent.slice(0,100)}));};
   const row=await wait(()=>get('list').querySelector('[data-uid="bulb"]:not([disabled])'),'未知实际面板未显示可核对原生候选');
   await trustedClick(row);const first=await wait(()=>!get('detail').hidden&&!get('start').disabled&&get('start').textContent.includes('核对原生')&&get('start'),'实际面板未开放原生报价按钮');await trustedClick(first);
   const confirm=await wait(()=>!get('start').disabled&&get('start').textContent.includes('确认实际培养')&&get('budget').textContent.includes('游戏原生最大配方')&&get('start'),'实际面板未显示真实精确报价');
   expect(journalWrites.length===0&&game.itemCount(key)===3,'未明确确认前已消耗或写入待核实意图');await trustedClick(confirm);
   await wait(()=>!get('receipt').hidden&&get('receipt').textContent.includes('本次已核实完成'),'实际面板未呈现已核实完成回执');
   const actual=live('bulb'),q=journalWrites[0]?.quote;expect(journalWrites.length===1&&q?.target===actual.level&&itemKeys.every(k=>q.before.stock[k]-actual.stocks[k]===q.use[k])&&game.S.candyRare===true&&!game.S.candyBig&&receipt('bulb')&&await peek()===null,'真实可信确认后生产MAX及v3回执错误 '+JSON.stringify({actual,q,journalWrites}));
   game.load();game.S.adv.paused=true;expect(eq(live('bulb'),actual),'面板真实培养保存重载不符');return {build:data.name,strict:true,productionCandyUi:true,trustedPickerClick:true,trustedPreviewClick:true,trustedConfirmationClick:true,actualLocalReceipt:true,actualReload:true,exactQuote:q,productionV3Journal:true,limits:'已挂载正式内容面板、可信Chrome点击、真实MAIN及原生UI；合成账号与Port传输、无真实联网或云确认。'};
  }

  const ok=await session.runNative(input('bulb'),api,q=>{approvals++;return q.target>q.before.mon.level&&q.policy.bigFirst===false&&q.policy.rare===true&&Object.values(q.use).reduce((a,b)=>a+b,0)>1;});
  const state=session.state(),record=await peek();expect(ok&&state.phase==='done'&&state.nativeQuote&&approvals===1&&commits===1&&record===null&&receipt('bulb')&&game.S.candyRare===true&&!game.S.candyBig,'生产实际未知原生MAX未确认 '+JSON.stringify({state,commits,approvals,record,live:live('bulb'),modal:mroot()?.textContent.slice(0,180)}));
  const beforeOk=live('bulb');await sleep(250);if(mroot())await closeCard();game.load();game.S.adv.paused=true;expect(eq(live('bulb'),beforeOk),'生产原生MAX保存重载失效');
  // 实际同一账号合成新库存后注入原生写盘失败；仍用正式界面桥和生产 v3 持久记录。
  for(const k of itemKeys)game.S.items[k]=k===key?3:k==='exp-candy-s'?2:0;game.save();const beforeFail=live('squirt'),old=raw(),set=localStorage.setItem;let failed;
  try{localStorage.setItem=(k,v)=>{if(k===T.CONFIG.SAVE_KEY)throw Error('synthetic quota');return set.call(localStorage,k,v);};failed=await session.runNative(input('squirt'),api,()=>true);}
  finally{localStorage.setItem=set;}
  const protectedRecord=await peek();expect(failed===false&&protectedRecord?.v===3&&protectedRecord.uid==='squirt'&&session.state().blocked&&raw()===old&&eq(stored('squirt'),beforeFail)&&commits===2,'生产保存故障回执/持久保护异常 '+JSON.stringify({state:session.state(),protectedRecord,commits,stored:stored('squirt')}));
  expect(!await session.runNative(input('squirt'),api,()=>true)&&commits===2,'生产未知原生MAX错误重放');
  return {build:data.name,strict:true,productionBridge:true,productionCandySession:true,actualNativeMax:true,unknownDirectWriteDenied:true,duplicateUidDenied:true,explicitQuoteApprovals:approvals,confirmedClicks:commits,actualLocalReload:true,quotaFailureV3Retained:true,repeatRejected:true,limits:'正式双世界桥、持久协调和糖果会话；真实原生 Chrome DOM；测试确认回调，不冒充实际面板可信用户点击。'};
 }
 if(production)return await productionMode();
 // MAX 可行性候选与单颗测试独立执行：原生配置键/图标/标签完整对应，消费数量必须精确，绝不反推缩写。
 async function maxMode(){
  expect(itemKeys.length===PCG_CANDY_PLANNER.ITEMS.length&&itemKeys.every(k=>PCG_CANDY_PLANNER.ITEMS.includes(k)),'实际糖果种类不符');
  const display=n=>n>=1e9?`${+(n/1e9).toFixed(1)}Md`:n>=1e6?`${+(n/1e6).toFixed(1)}M`:n>=1e3?`${+(n/1e3).toFixed(1)}k`:String(n);
  const maxBox=()=>document.querySelector('#modal-root.open .modal.cmax-modal');
  async function waitBox(find){for(let i=0;i<40;i++){const m=find();if(m)return m;await sleep(100);}return null;}
  async function preview(before){
   const card=await open(before),max=card?.querySelector('.dc-candies > button.dc-candy-max');
   if(!max||max.hidden||max.disabled||!max.getClientRects().length||card.querySelectorAll('.dc-candies > button.dc-candy-max').length!==1||!fn.includes(Function.prototype.toString.call(max.onclick)))return null;
   max.click();return await waitBox(maxBox);
  }
  function quote(box,before){
   if(!box?.isConnected||box!==maxBox()||document.querySelectorAll('#modal-root.open .modal').length!==1||!front()||!unique(before)||!eq(live(before.uid),before))return null;
   const head=box.querySelector('.dc-id .genus')?.textContent.trim(),from=box.querySelector('.cmax-facts .dc-fact b')?.firstChild?.textContent.trim(),target=Number(box.querySelector('.cmax-to')?.textContent.trim());
   if(head!==game.DEX[before.id].name||from!==String(before.level)||!Number.isSafeInteger(target)||target<=before.level||target>100)return null;
   const options=[...box.querySelectorAll('.cmax-seg > button[data-big]')],active=options.filter(x=>x.classList.contains('on'));
   if(options.length!==2||!options.some(x=>x.dataset.big==='0')||!options.some(x=>x.dataset.big==='1')||active.length!==1)return null;
   const rare=box.querySelector('.cmax-rare'),hasRare=before.stocks[key]>0;if(!!rare!==hasRare||rare&&!['true','false'].includes(rare.getAttribute('aria-checked')))return null;
   const keys=itemKeys.filter(k=>k!==key||hasRare),rows=[...box.querySelectorAll('.cmax-list > .dc-candy')];if(rows.length!==keys.length)return null;
   const use=Object.fromEntries(itemKeys.map(k=>[k,0])),seen=new Set();
   for(const row of rows){const src=row.querySelector(':scope > img')?.getAttribute('src'),k=keys.find(x=>src==='assets/items/'+x+'.png'),amount=row.querySelector(':scope > span')?.textContent.trim();
    if(!k||seen.has(k)||row.title!==T.ITEM_NAMES[k]||row.querySelector(':scope > i')?.textContent.trim()!==display(before.stocks[k])||!(amount==='—'||/^−[1-9][0-9]{0,2}$/.test(amount)))return null;
    seen.add(k);const n=amount==='—'?0:Number(amount.slice(1));if(n>before.stocks[k]||row.classList.contains('on')!==(n>0))return null;use[k]=n;
   }
   const go=box.querySelectorAll('button.btn.gold');if(go.length!==1||go[0].disabled||go[0].hidden||!go[0].getClientRects().length||go[0].textContent.trim()!==T.I18n.t('Donner les bonbons')||!Object.values(use).some(n=>n>0))return null;
   return {value:{target,use,bigFirst:active[0].dataset.big==='1',rare:rare?.getAttribute('aria-checked')==='true'},button:go[0]};
  }
  let maxConfirmClicks=0;
  async function executeMax(uid,policy,confirmed){
   if(!confirmed)return {called:false};
   const result=await client.run(scope,async()=>{
    if(await client.load(scope))return {called:false,pending:true};
    const before=live(uid);if(!before||!unique(before)||!receipt(uid)||!eq(stored(uid),before))return {called:false};
    const box=await preview(before);if(!box)return {called:false};
    // 策略为玩家明确同意的原生偏好，选项点击采用实际原生回调，不直接赋值。
    const size=box.querySelectorAll('.cmax-seg > button[data-big]'),want=[...size].filter(b=>b.dataset.big===(policy.bigFirst?'1':'0'));
    if(size.length!==2||want.length!==1||!fn.includes(Function.prototype.toString.call(want[0].onclick)))return {called:false};
    if(!want[0].classList.contains('on'))want[0].click();
    const toggle=box.querySelector('.cmax-rare');if(policy.rare&&!toggle||toggle&&!fn.includes(Function.prototype.toString.call(toggle.onclick)))return {called:false};
    // 原生 rare toggle handler 是同一闭包中的声明箭头，Function#toString 不含左值；仍须是实际详情源子串。
    if(toggle&&(toggle.getAttribute('aria-checked')==='true')!==policy.rare)toggle.click();
    const q=quote(box,before);if(!q||q.value.bigFirst!==policy.bigFirst||q.value.rare!==policy.rare||!!game.S.candyBig!==policy.bigFirst||!!game.S.candyRare!==policy.rare)return {called:false};
    // 此处 confirmed(q.value) 模拟玩家看到精确份数和策略后的明确确认；不代替生产 UI 确认。
    if(confirmed(q.value)!==true)return {called:false,quote:q.value};
    const journal={v:2,scope,uid,before,quote:q.value};await client.save(scope,journal);
    const final=quote(box,before),saved=await client.load(scope);
    if(!eq(saved,journal)||!client.alive(scope)||!receipt(uid)||final?.button!==q.button||!eq(final?.value,q.value)||!eq(quote(box,before)?.value,q.value))return {called:false,pending:true};
    q.button.addEventListener('click',()=>maxConfirmClicks++,{once:true});q.button.click();
    // MAX 需等待原生 modal Promise 恢复业务；不调用 Game.useItem，不关闭后续进化确认。
    let after;for(let i=0;i<30;i++){after=live(uid);if(!eq(before,after)||game.saveFailed)break;await sleep(100);}
    const exact=after&&after.id===before.id&&after.level===q.value.target&&itemKeys.every(k=>before.stocks[k]-after.stocks[k]===q.value.use[k]);
    if(!exact||!receipt(uid)||!eq(after,stored(uid))||!!disk().candyBig!==policy.bigFirst||!!disk().candyRare!==policy.rare)return {called:true,ok:false,pending:true,quote:q.value,before,after};
    await client.save(scope,null);return {called:true,ok:true,quote:q.value,before,after};
   });return result.acquired?result.value:{called:false};
  }
  async function closeReopened(){const card=await waitBox(()=>document.querySelector('#modal-root.open .mon-modal .mon-card'));expect(card,'原生 MAX 返回的详情缺失（不可猜测或关闭进化弹窗）');await closeCard();}
  game.save();expect(receipt('bulb'),'MAX 初始本地回执未就绪');
  const policy={bigFirst:false,rare:true};expect(game.S.candyBig===true&&!game.S.candyRare,'原生偏好切换夹具不符');
  const one=await executeMax('bulb',policy,q=>q.bigFirst===false&&q.rare===true&&Object.values(q.use).reduce((a,b)=>a+b,0)>1);
  expect(one.called&&one.ok&&maxConfirmClicks===1&&await peek()===null,'真实原生 MAX 正向消费/落盘失败 '+JSON.stringify({one,live:live('bulb'),modal:mroot()?.textContent.slice(0,160)}));
  await sleep(250);await closeReopened();game.load();game.S.adv.paused=true;expect(eq(live('bulb'),one.after),'真实 MAX 存档重载失效');
  // 第二夹具：实际大量小糖的 MAX 显示舍入。合法改变合成 Story 进度/库存；不作为生产调用。
  const m=game.getMon('squirt');m.level=1;m.xp=0;T.STORY.REGIONS.find(r=>r.key==='kanto').open=true;game.S.adv.unlocked=T.STORY.CHAPTERS.length;
  expect(game.capFor(m)>=100,'真实 MAX 高上限合成进度未达 Lv100 '+JSON.stringify({cap:game.capFor(m),unlocked:game.S.adv.unlocked}));
  for(const k of itemKeys)game.S.items[k]=k==='exp-candy-s'?5000:0;game.S.candyRare=false;game.S.candyBig=false;game.save();
  const large=live(m.uid),largeBox=await preview(large),beforeLarge=raw(),amounts=[...largeBox?.querySelectorAll('.cmax-list > .dc-candy > span')??[]].map(x=>x.textContent.trim());
  expect(amounts.some(x=>/^−[\d.]+(?:k|M|Md)$/.test(x))&&quote(largeBox,large)===null&&maxConfirmClicks===1&&eq(live(m.uid),large)&&raw()===beforeLarge,'实际缩写用量未形成明确拒绝 '+JSON.stringify({amounts,large,quote:quote(largeBox,large)}));
  // 此次纯测试模拟用户明确取消；候选自身不关闭不认识的弹窗。
  largeBox.querySelector('.dc-x').click();await closeReopened();
  // 第三夹具真正原生保存配额失败；仍保留已调用的实验意图。
  m.level=20;m.xp=3;for(const k of itemKeys)game.S.items[k]=k===key?3:k==='exp-candy-s'?2:0;game.S.candyRare=true;game.save();
  const beforeFailRaw=raw(),set=localStorage.setItem;let fail;
  try{localStorage.setItem=(k,v)=>{if(k===T.CONFIG.SAVE_KEY)throw Error('synthetic quota');return set.call(localStorage,k,v)};fail=await executeMax(m.uid,policy,()=>true);}
  finally{localStorage.setItem=set;}
  const unresolved=await peek();expect(fail.called&&fail.ok===false&&fail.pending&&maxConfirmClicks===2&&raw()===beforeFailRaw&&unresolved?.uid===m.uid,'MAX 保存失败却误报结果 '+JSON.stringify({fail,unresolved,clicks:maxConfirmClicks}));
  expect(!(await executeMax(m.uid,policy,()=>true)).called&&maxConfirmClicks===2,'未保存 MAX 重放');
  await closeReopened();game.load();game.S.adv.paused=true;expect(live(m.uid).level===20&&game.itemCount(key)===3,'失败 MAX 重载不符');
  return {build:data.name,strict:true,actualNativeMax:true,nativePreferenceSynced:true,exactQuote:one.quote,actualLocalReceipt:true,actualReload:true,abbreviatedQuoteRejected:amounts,quotaFailureKeptExperimentalJournal:true,repeatRejected:true,maxConfirmClicks,initializedScreens:inits,initErrors,
   limits:'隔离候选及实验账本，原生真实 MAX 按钮和确认；未验证登录云结果、玩家实际确认UI或全部特殊形态。'};
 }
 if(data.mode==='candy-max-ui')return await maxMode();
 const a=live('bulb'),b=live('squirt'),dup=live('duplicateA');expect(a?.id===128&&b?.id===115&&dup?.id===4,'原生夹具身份不符');
 game.save();expect(receipt(a.uid),'初始原生保存未核实');
 // 两只相同物种/等级/异色的真实个体：拒绝候选，不以图鉴编号、顺序或相同名称猜 UID。
 const duplicates=game.S.mons.filter(m=>m.id===dup.id&&m.shiny===dup.shiny).map(m=>({uid:m.uid,level:m.level,shiny:m.shiny}));expect(duplicates.length===2&&duplicates.every(m=>m.level===dup.level),'原生载入未保留真实重复个体 '+JSON.stringify(duplicates));
 const duplicateResult=await act(dup.uid,true);expect(!unique(dup)&&duplicateResult.called===false&&!mroot()&&clickEvents===0,'重复物种错误产生动作 '+JSON.stringify({duplicates,duplicateResult,clickEvents,modal:!!mroot()}));
 expect(!(await act(a.uid,false)).called&&!mroot()&&clickEvents===0,'无明确确认仍产生动作');
 const success=await act(a.uid,true);expect(success.called&&success.ok&&success.clickDetail===0&&clickEvents===1&&await peek()===null&&live(b.uid).level===b.level,'实际单颗原生按钮回执失败 '+JSON.stringify({success,clickEvents,live:live(a.uid),disk:stored(a.uid)}));
 await sleep(250);await closeCard();game.load();game.S.adv.paused=true;expect(live(a.uid).level===a.level+1&&live(b.uid).level===b.level&&game.itemCount(key)===1,'实际保存重载失效');
 const beforeFailRaw=raw(),set=localStorage.setItem;let failure;
 try{localStorage.setItem=(k,v)=>{if(k===T.CONFIG.SAVE_KEY)throw Error('synthetic quota');return set.call(localStorage,k,v)};failure=await act(b.uid,true);}
 finally{localStorage.setItem=set;}
 const unresolved=await peek();expect(failure.called&&failure.ok===false&&failure.pending&&clickEvents===2&&raw()===beforeFailRaw&&stored(b.uid).level===b.level&&unresolved?.uid===b.uid,'未落盘的真实按钮错误标成功 '+JSON.stringify({failure,unresolved,clickEvents,disk:stored(b.uid)}));
 expect(!(await act(b.uid,true)).called&&clickEvents===2,'待核实记录被重复调用');
 await sleep(250);await closeCard();game.load();game.S.adv.paused=true;
 expect(live(a.uid).level===a.level+1&&live(b.uid).level===b.level&&game.itemCount(key)===1,'失败后重载状态不符');
 return {build:data.name,strict:true,explicitSyntheticConfirmation:true,actualNativeDetail:true,duplicateSpeciesRejected:true,keyboardEquivalentClick:true,actualLocalReceipt:true,actualReload:true,quotaFailureKeptExperimentalJournal:true,repeatRejected:true,clickEvents,initializedScreens:inits,initErrors,
  limits:'候选路径测试脚本、正式原生详情桥与实际后台协调；实验记录格式与测试确认不等于生产入口。非异色普通形态，不测试签入云回执，不扩批次/自动进化权限。'};
}
module.exports={historicalCandyUiScenario};
