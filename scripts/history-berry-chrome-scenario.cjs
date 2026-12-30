// 隔离真实 Chrome、原生背包按钮及正式用果协调。合成账号/存储，不触及玩家库存或网络。
'use strict';
async function historicalBerryScenario({data,T,game,N,expect,sleep,inits,initErrors,trustedInput,seed,restore}){
 const B=PCG_BERRIES,A=PCG_BERRY_ACTIONS,O=window.__historyOperation,C=PCG_OPERATION_CLIENT;
 expect(O&&C&&A,'实际后台协调器未加载');
 const memory={},storage={async get(keys){return Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(k=>[k,structuredClone(memory[k])]));},async set(v){Object.assign(memory,structuredClone(v));}};
 const service=O.create({storage,validRecord:()=>false,records:{berry:O.recordDomain('berry',A.validRecord)},hash:PCG_ROAD_SHINY.hash});
 // 用与现有回归一致的独立双向 Port 传输，实际客户端/仲裁/账本代码不变。
 const runtime={connect(){const events=()=>{const rows=[];return {addListener(fn){rows.push(fn);},emit(x){for(const fn of rows)fn(x);}};};
  const a={name:O.PORT,onMessage:events(),onDisconnect:events()},b={name:O.PORT,onMessage:events(),onDisconnect:events()};let closed=false;
  const disconnect=()=>{if(closed)return;closed=true;queueMicrotask(()=>{a.onDisconnect.emit();b.onDisconnect.emit();});};
  for(const [x,y] of [[a,b],[b,a]]){x.disconnect=disconnect;x.postMessage=m=>{if(closed)throw Error('closed');const copy=structuredClone(m);queueMicrotask(()=>{if(!closed)y.onMessage.emit(copy);});};}
  service.connect(b);return a;}};
 const client=C.create(runtime,{module:'berry'}),coord=A.createCoordinator({coordinate:client,storage}),scope=N.liveScope(),k=game.S.wildN;
 const valid=()=>N.liveScope()===scope&&game.S.wildN===k&&T.App.current==='adventure';
 const readDisk=()=>PCG_SAVE.read(true),raw=()=>localStorage.getItem(T.CONFIG.SAVE_KEY);
 const cell=key=>document.querySelector('#bag-panel .bag-cell.berry[data-k="'+key+'"]');
 const consume=key=>A.eat(key,valid,{coordination:coord,reserve:1});
 game.save();T.App.refreshHeader();await sleep(100);
 const first='enigma-berry',second='razz-berry';expect(cell(first)&&cell(second),'真实原生背包按钮缺失');
 let firstClicks=0,secondClicks=0;cell(first).addEventListener('click',()=>firstClicks++);
 const before=B.proof(N.read(true),first),success=await consume(first),after=B.proof(N.read(true),first);
 expect(success?.clicked&&success.ok&&firstClicks===1&&before.amount===2&&after.amount===1&&B.verified(before,readDisk())&&await coord.peek()===null&&game.S.wildN===k,
   '真实原生背包消费或保存确认失败 '+JSON.stringify({success,firstClicks,before,after}));
 expect((await consume(first)).clicked===false&&firstClicks===1&&game.itemCount(first)===1,'真实保底库存被错误消费');
 const oldDisk=raw(),set=localStorage.setItem;cell(second).addEventListener('click',()=>secondClicks++);
 let failed;
 try{localStorage.setItem=(key,value)=>{if(key===T.CONFIG.SAVE_KEY)throw Error('synthetic quota failure');return set.call(localStorage,key,value);};failed=await consume(second);}
 finally{localStorage.setItem=set;}
 const record=await coord.peek(),disk=readDisk();
 expect(failed?.clicked&&failed.ok===false&&failed.pending&&secondClicks===1&&raw()===oldDisk&&disk.items[second]===2&&record?.proof?.key===second,'真实存储拒写却误报消费成功或丢失待核对记录 '+JSON.stringify({failed,secondClicks,record,saveFailed:game.saveFailed,disk:disk?.items?.[second]}));
 expect((await consume(second)).clicked===false&&secondClicks===1,'待核实原生用果错误重放');
 game.load();game.S.adv.paused=true;expect(game.itemCount(first)===1&&game.itemCount(second)===2&&game.S.wildN===k,'真实原生存档重载库存或K不一致');
 // 玩家开启普通续吃时使用与 content 相同的 bindUse + 自动队列入口；场景主动去指定页面，之后不得切页。
 expect(await coord.reset(record),'手动核对所示库存后仍不能清除旧合成测试记录');
 const quiet=[];let consumed=0;
 for(const screen of ['team','pokedex','map','adventure']){
  const key='enigma-berry';game.S.items[key]=2;game.S.buffs={};game.save();T.App.show(screen);expect(T.App.current===screen,'测试前置页没打开 '+screen);
  const page=document.querySelector('#screen-'+screen+'.active');expect(page,'真实原生当前页缺失');
  const field=screen==='pokedex'?document.querySelector('#dex-search'):screen==='team'?document.querySelector('#pc-search'):null;
  if(screen==='pokedex'||screen==='team')expect(field,'A1 前置条件未满足：真实搜索框缺失 '+screen);
  if(field){await trustedInput(field,'异色宝可梦');field.setSelectionRange(1,3);expect(document.hasFocus()&&document.activeElement===field,'A1 前置条件未满足：原生搜索框未获取真实焦点 '+screen);}
  else if(!document.hasFocus())await trustedInput();
  const focused=document.activeElement,view=page;
  const state=()=>[T.App.current,document.hasFocus()&&document.activeElement===focused,field?.value??null,field?.selectionStart??null,field?.selectionEnd??null,view.scrollTop,!!document.querySelector('#modal-root.open'),game.S.wildN,JSON.stringify(game.S.team)];
  const beforeView=state(),rows=[],observer=new MutationObserver(rs=>rows.push(...rs));
  for(const el of document.querySelectorAll('[id^="screen-"],#modal-root'))observer.observe(el,{attributes:true,attributeOldValue:true,attributeFilter:['class']});
  let bagClicks=0;const log=e=>{if(e.target.closest?.('#bag-panel .bag-cell.berry'))bagClicks++};document.addEventListener('click',log,true);
  const proof=B.proof(N.read(true),key),args={scope,revision:N.read(true).accountRevision,key,amount:proof.amount,until:proof.until,stack:false,reserve:1,duration:60};
  let pre=null;for(let i=0;i<150;i++){pre=N.berryCommand(false,args);if(pre?.ready)break;await sleep(50);}
  expect(pre?.ready,'后台续果契约/原生状态没有就绪 '+screen+' '+JSON.stringify(pre)+' '+JSON.stringify(N.compatStatus()?.capabilities?.berryRenew));
  const prefs={...storage,async get(k){if(k==='pcg.autoBerries.v1')return {[k]:{[B.scope(N.read(true))]:{selected:[key],prefs:{[key]:{reserve:1,duration:60}}}}};return storage.get(k);}};
  let directResult;const apply=A.bindUse(coord,{canRun:()=>true,cancel:()=>{},acquire:()=>({}),release:()=>{},allowed:()=>true});
  const auto=PCG_BERRY_AUTO.create({storage:prefs,read:()=>N.read(true),canRun:()=>true,peekPending:s=>coord.peek(s),use:async(...args)=>directResult=await apply(...args)});
  await auto.tick();await sleep(40);
  const finalView=state(),transitions=rows.filter(r=>((r.oldValue||'').split(/\s+/).includes('active')!==r.target.classList.contains('active'))||(r.target.id==='modal-root'&&(r.oldValue||'').split(/\s+/).includes('open')!==r.target.classList.contains('open')));
  observer.disconnect();document.removeEventListener('click',log,true);
  expect(directResult?.ok&&game.itemCount(key)===1&&B.verified(proof,readDisk())&&await coord.peek()===null,screen+' 后台实际消费/落盘失败 '+JSON.stringify({directResult,pre,g:game.itemCount(key)}));
  expect(beforeView[1]===true&&finalView[1]===true&&JSON.stringify(beforeView)===JSON.stringify(finalView)&&transitions.length===0&&bagClicks===0,'后台消费干扰游戏栏目或焦点 '+screen+' '+JSON.stringify({beforeView,finalView,transitions:transitions.length,bagClicks}));
  expect(N.berryCommand(true,{...args,grant:pre.grant})?.called===false&&game.itemCount(key)===1,'旧意图错误重放');
  consumed++;quiet.push({screen,unchangedFocus:finalView[1],scroll:finalView[5],sameTeam:true,bagClicks,transitions:transitions.length,receipt:true,inputApplicable:!!field,stock:[2,1],replayRefused:true});
 }
 // 在真实图鉴搜索框聚焦后，用实际游戏候选确认同一 K，仅消费一次，然后以正常原生桥原地进章。
 const fixture=structuredClone(seed);fixture.items={'enigma-berry':2};fixture.buffs={};fixture.adv.gifts={...fixture.adv.gifts,magikarp:true,fossil:true};
 fixture.dex=Object.fromEntries([1,4,7,10,13,16,19,21,25,27,29,32,35,39,41,43,46,48,50,52,54,56,58,60].map(id=>[id,{regs:{kanto:true}}]));
 restore(fixture);T.Adventure.setChapter(1);game.save();
 const P=PCG_TARGET_BERRIES,R=PCG_ROUTING,initial=structuredClone(game.S),now=game.now(),opts={now,etaFor:()=>[10000,20000],lead:5,selected:['enigma-berry'],includeNonBonusForms:'all',canSpend:(s,key)=>B.count(s,key)>1,mode:'dex'};
 const hits=PCG_ROAD_SHINY.scan(N.read(true),100).merged.filter(h=>h.tier===0);let targetRecord=null;
 for(const h of hits){
  const s={...initial,wildN:h.k-40};restore(s);game.save();const live=N.read(true),base=live.wildN,scan={...PCG_ROAD_SHINY.scan(live,20),merged:[{...h,gap:40}]},engine=PCG_ENCOUNTERS.create(live,now),odds=PCG_ACTUAL_ODDS.create(live,now),candidates=R.build(live,base,h.k,engine,ch=>odds.eligible(ch,h.tier));
  const found=P.discover(live,scan,opts),previews=P.createPreview()(live,scan.merged[0],candidates,{...opts,base}).proposals;
  for(const p of [...(found?[found]:[]),...previews])if(p.keys?.length===1&&p.keys[0]==='enigma-berry'&&p.track.probability===1){
   const rec={id:p.track.id,K:p.track.K,tier:p.track.tier,scope:B.scope(live),base,lastBase:base,keys:p.keys},plan=P.rebuildReservation(rec,live,opts);
   if(plan.ready&&Number.isSafeInteger(plan.track?.entryK)){
    const at=structuredClone(game.S);at.wildN=plan.track.entryK;restore(at);game.save();
    const exact=P.rebuildReservation(rec,N.read(true),opts);if(exact.ready&&exact.track?.entries?.includes(at.wildN)){targetRecord=rec;break;}
    restore(s);game.save();
   }
  }if(targetRecord)break;
 }
 expect(targetRecord,'B1 前置条件未满足：未找到可原地吃果进图的目标');
 T.App.show('pokedex');const search=document.querySelector('#dex-search');
 expect(search,'A1 前置条件未满足：真实图鉴搜索框缺失');await trustedInput(search,'异色宝可梦');search.setSelectionRange(1,3);
 expect(document.hasFocus()&&document.activeElement===search&&search.value==='异色宝可梦','A1 前置条件未满足：搜索框真实输入/焦点失败');
 const policy=document.createElement('select');policy.id='pc-page-mode';const opt=document.createElement('option');opt.value='strict';policy.append(opt);policy.value='strict';policy.hidden=true;document.body.append(policy);
 const scroll=document.scrollingElement,screen=document.querySelector('#screen-pokedex'),viewState=()=>[T.App.current,document.hasFocus(),document.activeElement===search,search.value,search.selectionStart,search.selectionEnd,screen.scrollTop,scroll?.scrollTop,scroll?.scrollLeft,window.scrollY];
 const initialView=viewState(),rows=[],obs=new MutationObserver(r=>rows.push(...r));
 for(const node of document.querySelectorAll('[id^="screen-"],#modal-root'))obs.observe(node,{attributes:true,attributeOldValue:true,attributeFilter:['class']});
 const plan=()=>P.rebuildReservation(targetRecord,N.read(true),opts),intent={id:targetRecord.id,K:targetRecord.K,tier:targetRecord.tier,key:'enigma-berry',count:1,round:'chrome:'+targetRecord.id+':'+targetRecord.K};
 const targetResult=await A.eat('enigma-berry',()=>plan().ready,{coordination:coord,reserve:1,stack:false,target:intent});
 expect(targetResult.ok&&game.itemCount('enigma-berry')===1,'B1 实际目标果回执异常 '+JSON.stringify(targetResult));
 const actual=plan();expect(actual.confirmed&&actual.row?.id===targetRecord.id&&actual.row.K===targetRecord.K,'B1 实际目标/果效不符');
 const row=actual.row,entry=game.S.wildN,track={...row,K:targetRecord.K,tier:targetRecord.tier,scope:targetRecord.scope};
 expect(row.entries?.includes(entry),'B3 实际当前入口不合法');
 const entered=N.commit(row.chId,f=>f.wildN===entry&&!!PCG_TRACKING.landing(track,f,entry,PCG_ENCOUNTERS.create(f,game.now())),(f,k)=>PCG_TRACKING.landed(track,f,k??f.wildN,PCG_ENCOUNTERS.create(f,game.now())));
 await sleep(20);obs.disconnect();
 const finalView=viewState(),transitions=rows.filter(r=>((r.oldValue||'').split(/\s+/).includes('active')!==r.target.classList.contains('active'))||(r.target.id==='modal-root'&&(r.oldValue||'').split(/\s+/).includes('open')!==r.target.classList.contains('open')));
 expect(entered.ok&&!entered.plan?.landingUnverified&&JSON.stringify(initialView)===JSON.stringify(finalView)&&transitions.length===0,'B3 原页进图待核实 '+JSON.stringify({entered,initialView,finalView,transitions:transitions.length}));
 expect(readDisk().items['enigma-berry']===1&&readDisk().adv.chapter===row.chId&&readDisk().wildN===entry,'B3 原生持久落点与果数量不符');
 expect((await A.eat('enigma-berry',()=>true,{coordination:coord,target:intent})).clicked===false,'B2 不得重复消耗同一目标');
 policy.remove();const targetQuiet={id:targetRecord.id,K:targetRecord.K,entry,stock:[2,1],focusBefore:true,focusAfter:finalView[2],selection:[finalView[4],finalView[5]],transitions:transitions.length,nativeReceipt:true};
 return {build:data.name,strict:true,targetQuiet,nativeBagClick:true,successAndReserve:true,quotaFailureKeptJournal:true,repeatRejected:true,actualReload:true,firstClicks,secondClicks,quiet,quietConsumptions:consumed,K:k,initializedScreens:inits,initErrors};
}
module.exports={historicalBerryScenario};
