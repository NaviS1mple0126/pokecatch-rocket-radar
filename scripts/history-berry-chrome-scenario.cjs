// 隔离真实 Chrome、原生背包按钮及正式用果协调。合成账号/存储，不触及玩家库存或网络。
'use strict';
async function historicalBerryScenario({data,T,game,N,expect,sleep,inits,initErrors}){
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
  const view=document.createElement('div'),field=document.createElement('input'),tall=document.createElement('div');
  view.style.cssText='height:60px;overflow:auto';tall.style.height='200px';field.value='保留输入';view.append(field,tall);page.append(view);field.focus();field.setSelectionRange(1,3);view.scrollTop=17;
  const state=()=>[T.App.current,document.activeElement===field,field.value,field.selectionStart,field.selectionEnd,view.scrollTop,!!document.querySelector('#modal-root.open'),game.S.wildN,JSON.stringify(game.S.team)];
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
  observer.disconnect();document.removeEventListener('click',log,true);view.remove();
  expect(directResult?.ok&&game.itemCount(key)===1&&B.verified(proof,readDisk())&&await coord.peek()===null,screen+' 后台实际消费/落盘失败 '+JSON.stringify({directResult,pre,g:game.itemCount(key)}));
  expect(JSON.stringify(beforeView)===JSON.stringify(finalView)&&transitions.length===0&&bagClicks===0,'后台消费干扰游戏栏目或焦点 '+screen+' '+JSON.stringify({beforeView,finalView,transitions:transitions.length,bagClicks}));
  expect(N.berryCommand(true,{...args,grant:pre.grant})?.called===false&&game.itemCount(key)===1,'旧意图错误重放');
  consumed++;quiet.push({screen,unchangedFocus:finalView[1],scroll:finalView[5],sameTeam:true,bagClicks,transitions:transitions.length,receipt:true,stock:[2,1],replayRefused:true});
 }
 return {build:data.name,strict:true,nativeBagClick:true,successAndReserve:true,quotaFailureKeptJournal:true,repeatRejected:true,actualReload:true,firstClicks,secondClicks,quiet,quietConsumptions:consumed,K:k,initializedScreens:inits,initErrors};
}
module.exports={historicalBerryScenario};
