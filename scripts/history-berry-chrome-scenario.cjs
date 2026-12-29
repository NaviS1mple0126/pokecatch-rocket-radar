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
 return {build:data.name,strict:true,nativeBagClick:true,successAndReserve:true,quotaFailureKeptJournal:true,repeatRejected:true,actualReload:true,firstClicks,secondClicks,K:k,initializedScreens:inits,initErrors};
}
module.exports={historicalBerryScenario};
