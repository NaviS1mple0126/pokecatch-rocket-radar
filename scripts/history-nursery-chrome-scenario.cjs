// 真实历史 Screen + 生产 MAIN 桥及正式培育卡片渲染；仅合成存档，原生业务不替换。
'use strict';
async function historicalNurseryScenario({data,T,game,N,seed,restore,expect,sleep,advance,inits,initErrors}){
 async function backgroundDirect(){
  const saved=()=>{const data=JSON.parse(localStorage.getItem(T.CONFIG.SAVE_KEY));return T.SaveWire?.unpack(data)??data;};
  const current=()=>game.S.pension,raw=()=>localStorage.getItem(T.CONFIG.SAVE_KEY);
  const app=()=>T.App.current==='adventure'&&document.querySelector('#screen-adventure.active');
  const C=PCG_NURSERY_CYCLE,F=PCG_NURSERY_FEED;
  expect(app()&&typeof T.App.__historyFreeze==='function','实际原生后台页面或冻结入口缺失');
  T.App.__historyFreeze();expect(Object.isFrozen(T.CONFIG.PENSION)&&Object.isFrozen(game.DEX),'官方规则未实际冻结');
  let status;
  const fresh=JSON.parse(JSON.stringify(seed));fresh.pension.open.slots=1;
  restore(fresh);game.S.adv.paused=true;T.App.refresh();
  const scope=N.nurseryCycle([],true).scope;
  // 原生重载会改变存档对象/授权世代；上次静态证明早批发布并不代表本次源已获得写权限。
  // 与生产执行器一样先等实际 executionReady，再申请同一当前源的独立授权。
  const currentProof=async()=>{
   for(let i=0;i<850;i++){
    const v=N.nurseryCycle([],true);status=N.compatStatus();
    if(v?.scope===scope&&v.executionReady===true&&status?.capabilities?.some(r=>r.capability==='nurseryExecute'&&r.state==='verified'))return v;
    await sleep(35);
   }
   throw Error('当前原生培育重新核验未就绪 '+JSON.stringify({status,gameFrozen:Object.isFrozen(game),configFrozen:Object.isFrozen(T.CONFIG),pensionFrozen:Object.isFrozen(T.CONFIG.PENSION),dexFrozen:Object.isFrozen(game.DEX),sameApp:!!app(),sandbox:game.inSandbox(),lock:T.TabLock.mine(),clock:T.Clock.sure,scope:N.nurseryCycle([],true)?.scope}));
  };
  let q=[{uid:'bulb',target:100},{uid:'squirt',target:100}],parents=[],mode='train',feed=F.normalize();
  const plan=()=>{const v=N.nurseryCycle([...q,...parents].map(x=>x.uid),true,true);return C.plan({scope,queue:q,parents,mode,feed,collectEggs:true,enabled:true},{...v,userIdle:true,operationIdle:true,trackingIdle:true,offlineIdle:true},v.observedAt);};
  const authorize=async()=>{await currentProof();const g=N.nurseryArm(scope,q,true,parents,mode,feed);expect(g?.ok&&!g.readOnly,'无真实后台写凭证 '+JSON.stringify({grant:g,status:N.compatStatus(),executionReady:N.nurseryCycle([],true)?.executionReady,gameFrozen:Object.isFrozen(game),pensionFrozen:Object.isFrozen(T.CONFIG.PENSION),dexFrozen:Object.isFrozen(game.DEX)}));return g.grant;};
  const egg=game.giftEgg(490);expect(egg?.uid,'真实固定赠蛋 oracle 缺失');advance(egg.hatchAt+1000);
  let grant=await authorize(),i=plan(),old=game.S.stats.hatched;
  expect(i.kind==='collect'&&i.uid===egg.uid,'后台精确收蛋未计划 '+JSON.stringify(i));
  let result=N.nurseryEggAction(i,grant);
  expect(result?.ok&&result.called&&saved().stats.hatched===old+1&&saved().mons.some(m=>m.uid===egg.uid&&m.id===490)&&app(),'后台真实收蛋持久回执失败 '+JSON.stringify(result));
  expect(N.nurseryEggAction(i,grant)?.called===false,'后台同蛋重复调用');
  i=plan();expect(i.kind==='add'&&i.uid==='bulb','后台训练首选缺失');
  result=N.nurseryAdd(i,grant);expect(result?.called&&result.ok&&saved().pension.mons[0].mon.uid==='bulb'&&app(),'后台原生入驻失败');
  q=[{uid:'bulb',target:35},{uid:'squirt',target:100}];grant=await authorize();i=plan();
  expect(i.kind==='remove'&&i.uid==='bulb','后台达标取回未规划 '+JSON.stringify(i));
  result=N.nurseryReturn(i,35,grant);expect(result?.called&&result.ok&&saved().mons.some(m=>m.uid==='bulb')&&app(),'后台原生取回回执失败');
  i=plan();expect(i.kind==='add'&&i.uid==='squirt','后台候补未规划');
  result=N.nurseryAdd(i,grant);expect(result?.ok&&result.called&&saved().pension.mons[0].mon.uid==='squirt'&&app(),'后台真实候补回执失败');
  N.nurseryDisarm(grant);
  const breed=JSON.parse(JSON.stringify(seed));breed.pension.open.slots=2;breed.lastTick=game.time();breed.pension.tick=breed.lastTick;restore(breed);game.S.adv.paused=true;T.App.refresh();
  q=[];parents=[{uid:'ditto'},{uid:'squirt'}];mode='breed';feed=F.normalize({enabled:true,fruits:{'berry-oran':8}});
  grant=await authorize();for(const uid of ['squirt','ditto']){i=plan();expect(i.kind==='add'&&i.uid===uid,'后台亲代顺序错误');result=N.nurseryAdd(i,grant);expect(result?.ok&&result.called&&saved().pension.mons.some(r=>r.mon.uid===uid),'后台亲代入驻未真实保存');}
  i=plan();expect(i.kind==='feed'&&i.berry==='berry-oran','后台催蛋未计划 '+JSON.stringify(i));
  result=N.nurseryFeed(i,grant);const p=current().eggs[0];expect(result?.ok&&result.called&&p?.pa?.uid==='squirt'&&saved().pension.eggs[0].uid===p.uid&&saved().items['berry-oran']===8&&app(),'后台亲代精准喂果回执失败');
  expect(plan().kind==='wait','达到果子保底仍想重复');N.nurseryDisarm(grant);game.load();game.S.adv.paused=true;
  expect(current().eggs[0].uid===p.uid&&game.itemCount('berry-oran')===8&&app(),'后台真正重载丢失蛋位或库存');
  // 独立真实 quota 负例: 业务调用确实发生，旧本地保存不能被误清账。
  fresh.lastTick=game.time();fresh.pension.tick=fresh.lastTick;restore(fresh);game.S.adv.paused=true;T.App.refresh();q=[{uid:'bulb',target:100}];parents=[];mode='train';feed=F.normalize();grant=await authorize();i=plan();
  expect(i.kind==='add'&&i.uid==='bulb','负例目标不符');const diskBefore=raw(),set=localStorage.setItem;
  try{localStorage.setItem=(key,value)=>{if(key===T.CONFIG.SAVE_KEY)throw Error('synthetic quota');return set.call(localStorage,key,value)};result=N.nurseryAdd(i,grant);}
  finally{localStorage.setItem=set;}
  expect(result?.called&&result.ok===false&&raw()===diskBefore&&game.saveFailed===true&&current().mons.some(x=>x.mon.uid==='bulb')&&app(),'后台原生配额拒写误报成功');
  expect(N.nurseryAdd(i,grant)?.called===false,'失败旧凭证重复执行');game.load();game.S.adv.paused=true;expect(saved().mons.some(x=>x.uid==='bulb')&&game.S.mons.some(x=>x.uid==='bulb')&&app(),'失败重载回执错误');
  return {build:data.name,strict:true,nativeBackground:true,productionAuthorization:true,collect:true,rotation:true,parentBeforeDitto:true,feed:true,persistedReload:true,quotaFailureUnknownNoReplay:true,neverOpenedNursery:true,limits:'真实原生 Game 和生产 MAIN，在合成隔离账号的实际 adventure 界面；不宣称云同步或未确认远程蛋已授权。'};
 }
 if(data.mode==='nursery-direct')return backgroundDirect();
 async function nativeUi(){
  const panel=()=>document.querySelector('#screen-pension.active'),raw=()=>localStorage.getItem(T.CONFIG.SAVE_KEY);
  const persisted=()=>{const v=JSON.parse(raw());return T.SaveWire?.unpack(v)??v;};
  const disk=()=>persisted().pension,live=()=>game.S.pension;
  const ids=p=>p.mons.map(r=>r.mon.uid),owned=s=>s.mons.map(m=>m.uid);
  const same=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
  const compare=()=>same(ids(live()),ids(disk()))&&same(owned(game.S),owned(persisted()))&&
    same(live().eggs.map(e=>e.uid),disk().eggs.map(e=>e.uid))&&game.S.stats.hatched===persisted().stats.hatched&&game.saveFailed===false;
  const waitFor=async(fn,name)=>{for(let i=0;i<320;i++){const v=fn();if(v)return v;await sleep(35);}throw Error('等待原生 '+name+' 超时');};
  const exact=(selector,attr,value)=>{const found=[...panel().querySelectorAll(selector)].filter(el=>el.getAttribute(attr)===value);
    return found.length===1&&found[0].isConnected?found[0]:null};
  const pc=uid=>exact('#pen-grid .pc-cell[data-uid]','data-uid',uid),resident=uid=>exact('#pen-res button.pen-res[data-uid]','data-uid',uid),
    egg=uid=>exact('#pen-eggs button.pen-egg[data-egg]','data-egg',uid);
  const shown=el=>!!el&&el.isConnected&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden';
  const view=async el=>{expect(shown(el),'原生控件未布局/被隐藏');el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});await sleep(70);};
  const selectTab=key=>{
   const target=panel().querySelector(key==='res'?'#pen-res':'#pen-eggs');
   if(shown(target))return; // 原生桌面双栏，不点击隐藏的移动端 Tab。
   const tab=exact('#pen-tabs button[data-pen-tab]','data-pen-tab',key)??exact('#pen-tabs [data-pen-tab]','data-pen-tab',key);
   expect(shown(tab)&&!tab.disabled,'原生子页入口缺失 '+key);tab.click();expect(shown(target),'原生子页未实际激活 '+key);
  };
  const nativePc=()=>T.Screens.team.sorted('pension',['team','ug','trade']);
  const showPc=async wanted=>{
   const rows=nativePc(),grid=panel().querySelector('#pen-grid');
   expect(rows?.list&&wanted.every(uid=>rows.list.filter(m=>m.uid===uid).length===1&&!rows.busy.has(uid)),
    '原生 PC 实际名单未包含/禁止指定 UID '+JSON.stringify({wanted,list:rows?.list?.map(m=>m.uid),busy:[...(rows?.busy?.keys?.()||[])],filtering:T.Screens.team.filtering?.(),owned:game.S.mons.map(m=>m.uid),resident:ids(live())}));
   await view(grid);
   const cols=getComputedStyle(grid).gridTemplateColumns;
   expect(grid.clientWidth>0&&cols.split(' ').every(x=>parseFloat(x)>0),'原生 VGrid 未获得实际 CSS 列布局 '+JSON.stringify({width:grid.clientWidth,cols}));
   try{await waitFor(()=>wanted.every(uid=>pc(uid)),'PC UID '+wanted.join(','));}catch(error){
    throw Error(error.message+' '+JSON.stringify({width:grid.clientWidth,cols,rendered:[...grid.querySelectorAll('.pc-cell[data-uid]')].map(el=>el.dataset.uid),nativeList:rows.list.map(m=>m.uid),gridTop:grid.getBoundingClientRect().top,viewport:innerHeight}));
   }
  };
  const clean=()=>!document.querySelector('#modal-root.open,.mon-sorting,#screen-pension.active #pen-grid .pc-cell.picked,#screen-pension.active #pen-res .pen-res.swap,#screen-pension.active #pen-eggs .hatching');
  const active=()=>T.App.current==='pension'&&panel()&&document.hidden===false&&document.hasFocus()===true;
  const fixture=JSON.parse(JSON.stringify(seed));fixture.pension.open.slots=2;
  fixture.mons.find(m=>m.uid==='bulb').level=100;
  const spare={...fixture.mons.find(m=>m.uid==='squirt'),id:4,level:20,shiny:true};
  fixture.mons.push({...spare,uid:'same-name-a'},{...spare,uid:'same-name-b'});
  restore(fixture);game.S.adv.paused=true;T.App.show('pension');T.App.refresh();selectTab('res');
  expect(active()&&clean()&&game.penOpen('slots')===2,'原生居民页面无法独占');
  const add=async uid=>{
    await showPc([uid]);const before=ids(live()),source=pc(uid),mon=game.S.mons.filter(x=>x.uid===uid);
    expect(active()&&clean()&&mon.length===1&&source.dataset.out===undefined&&!source.classList.contains('away')&&!source.classList.contains('ug-out')&&!source.classList.contains('picked')&&
      !panel().querySelector('#pen-grid').classList.contains('pen-full')&&before.length<game.penOpen('slots'),'原生空槽入驻前提不符 '+uid);
    source.click();
    await waitFor(()=>ids(live()).includes(uid)&&compare(),'真实 PC 入驻保存');
    expect(same(ids(live()),[...before,uid])&&!owned(game.S).includes(uid),'原生空槽意外换出其他成员');
  };
  await add('bulb');await add('squirt');
  expect(game.S.pension.mons.find(x=>x.mon.uid==='bulb')?.mon.level===100,'合成满级亲代未保留');
  await showPc(['same-name-a','same-name-b']);
  expect(pc('same-name-a')&&pc('same-name-b')&&panel().querySelector('#pen-grid').classList.contains('pen-full'),'真实满槽同名候补未渲染');
  const previous=raw(),members=JSON.stringify(game.S.pension.mons),count=game.S.mons.length,
    candidate=pc('same-name-a'),untouched=pc('same-name-b');
  expect(clean()&&candidate!==untouched&&candidate.dataset.uid!==untouched.dataset.uid,'两个同名候补身份不独立');
  candidate.click();
  expect(pc('same-name-a')?.classList.contains('picked'),'原生满槽第一击没有立即选择精确 UID');
  expect(raw()===previous&&JSON.stringify(game.S.pension.mons)===members&&
    panel().querySelectorAll('#pen-grid .pc-cell.picked').length===1&&!pc('same-name-b').classList.contains('picked')&&
    resident('bulb').classList.contains('swap')&&resident('squirt').classList.contains('swap')&&!document.querySelector('#modal-root.open'),
    '满槽第一击不应执行存档或选择同名个体');
  await view(resident('bulb'));expect(resident('bulb')?.classList.contains('swap'),'滚动后原生居民换位状态已变');resident('bulb').click();
  await waitFor(()=>same(ids(live()),['same-name-a','squirt'])&&compare(),'原生满槽双 UID 轮换保存');
  expect(game.S.mons.length===count&&owned(game.S).includes('bulb')&&owned(game.S).includes('same-name-b')&&!owned(game.S).includes('same-name-a')&&clean(),
   '原生满槽轮换误换同名或其它成员');
  const old=JSON.stringify(game.S),oldRaw=raw();
  await view(resident('same-name-a'));resident('same-name-a').click();
  const dialog=await waitFor(()=>document.querySelector('#modal-root.open .modal'),'原生单独取回确认');
  const actions=[...dialog.querySelectorAll('.modal-actions > button')],cancel=actions.find(b=>b.classList.contains('ghost'));
  expect(actions.length===2&&cancel&&actions.every(b=>!b.disabled)&&!dialog.querySelector('[data-uid],[data-mon],[data-egg]')&&
    JSON.stringify(game.S)===old&&raw()===oldRaw,'原生单独取回是否有独立 UID 确认或未确认写入待核实');
  // 此处只有测试员取消；不尝试猜测、点击不含 UID 的通用确认按钮。
  cancel.click();await waitFor(()=>!document.querySelector('#modal-root.open'),'取消原生取回提示');
  expect(ids(live()).includes('same-name-a')&&raw()===oldRaw&&compare(),'取消单独取回仍改变库存');
  const breed=JSON.parse(JSON.stringify(seed));breed.pension.open.slots=2;
  restore(breed);game.S.adv.paused=true;T.App.refresh();selectTab('res');expect(clean(),'新合成繁育名单仍残留原生选择状态');
  await add('squirt');await add('ditto');expect(live().mons.some(r=>r.mon.uid==='squirt')&&live().mons.some(r=>r.mon.uid==='ditto'),'实际亲代未就位');
  const forecast=await waitFor(()=>{const f=N.nurseryFuture(['squirt'],2);return f?.known&&f;},'生产未来蛋预报');expect(forecast?.known&&forecast.rows[0].opportunities.some(o=>o.uid==='squirt'),'名单条件预测缺失');
  const stock=game.itemCount('berry-oran'),laid=live().laid,fruit=exact('#pen-berries button[data-berry]','data-berry','berry-oran');
  expect(fruit&&!fruit.disabled&&active()&&clean()&&stock===9,'真实原生单次喂果按钮未就绪');
  // 使用原生 detail=0 的正常按钮点击入口，不合成长按 pointerdown。
  await view(fruit);const currentFruit=exact('#pen-berries button[data-berry]','data-berry','berry-oran');expect(currentFruit&&!currentFruit.disabled,'滚动后原生果子按钮已变');currentFruit.click();await waitFor(()=>game.itemCount('berry-oran')===stock-1&&live().laid===laid+1&&disk().laid===live().laid&&persisted().items['berry-oran']===stock-1,'原生单次催蛋保存');
  const produced=live().eggs[0];expect(produced?.pa?.uid==='squirt'&&compare()&&produced.k===forecast.rows[0].eggIndex,'催蛋真收据或亲代不同');
  // 原生动画结束后不抢其它界面；没有模拟或隐藏真实原生结果动画。
  await waitFor(()=>egg(produced.uid)&&!document.querySelector('.lk-fx,.hatch-fx')&&game.itemCount('berry-oran')===8,'原生喂果动画和实际蛋位更新');
  const gifted=game.giftEgg(490);expect(gifted?.uid&&gifted.uid!==produced.uid,'原生赠蛋 oracle 未构造');
  const hatched=game.S.stats.hatched;T.App.refresh();selectTab('egg');
  // 原生赠蛋可能即时可收；未到时负例必须使用实际自然产出的未来蛋，而不是假设赠蛋一定等待。
  const notReady=egg(produced.uid);expect(game.eggReady(produced)===false&&notReady?.disabled&&!notReady.classList.contains('ready'),'真实自然蛋未到时原生领取状态不符 '+JSON.stringify({producedReady:game.eggReady(produced),producedHatchAt:produced.hatchAt,giftReady:game.eggReady(gifted),giftHatchAt:gifted.hatchAt,time:game.time(),button:!!notReady,disabled:notReady?.disabled}));
  advance(Math.max(Date.now()+1000,gifted.hatchAt+1000));T.App.refresh();
  const ready=await waitFor(()=>{const e=egg(gifted.uid);return e&&!e.disabled&&e.classList.contains('ready')&&!e.classList.contains('hatching')&&e;},'原生已就绪唯一蛋按钮');
  const eggsBefore=live().eggs.map(e=>e.uid),monIds=owned(game.S);
  expect(active()&&!document.querySelector('#modal-root.open')&&game.eggReady(gifted),'原生就绪状态已变化');
  await view(ready);const currentEgg=egg(gifted.uid);expect(currentEgg&&currentEgg.classList.contains('ready')&&!currentEgg.disabled&&!currentEgg.classList.contains('hatching'),'滚动后原生蛋未就绪');currentEgg.click();
  await waitFor(()=>!live().eggs.some(e=>e.uid===gifted.uid)&&game.S.stats.hatched===hatched+1&&compare(),'原生同 UID 孵化及持久回执');
  expect(!disk().eggs.some(e=>e.uid===gifted.uid)&&eggsBefore.filter(u=>u!==gifted.uid).every(u=>live().eggs.some(e=>e.uid===u))&&
    !monIds.includes(gifted.uid)&&game.S.mons.filter(m=>m.uid===gifted.uid&&m.id===490).length===1&&persisted().mons.filter(m=>m.uid===gifted.uid&&m.id===490).length===1,'精确原生收蛋旧UID/新成员不同');
  const arm=N.nurseryArm(N.nurseryStatus().scope,[],true);
  if(data.name==='app.ce02d6d06a.js')expect(arm?.readOnly===true,'未知构建意外取得托管写授权');
  N.nurseryDisarm(arm?.grant);
  return {build:data.name,strict:true,activeNativeScreen:true,exactUidAdd:true,fullSwapTwoDistinctSameNameCandidates:true,firstSelectionReadOnly:true,
   takebackConfirmationHasUid:false,takebackCancelledUnchanged:true,parentBeforeDitto:true,singleBerryClick:true,nativeParentEgg:true,
   disabledBeforeReady:true,exactOrdinaryGiftUiHatch:true,persistedUid:true,productionGrantReadOnly:arm?.readOnly===true,
   limits:'真实原生 DOM 单次操作 oracle；未授予未知插件写权限，单独取回通用异步确认不含 UID，未点击确认；未知服务器未决蛋不计；合成存档和公开公用 boot。'};
 }
 if(data.mode==='nursery-ui')return nativeUi();
 const panel=()=>document.getElementById('screen-pension'),M=PCG_NURSERY_MONITOR;
 const fresh=()=>N.nurseryStatus();
 const snapshot=()=>JSON.stringify(game.S);
 expect(game.pensionUnlocked()&&inits.includes('pension'),'实际培育屋未初始化');
 T.App.show('pension');expect(T.App.current==='pension'&&panel()?.classList.contains('active'),'原生培育屋未激活');
 const parents=['ditto','squirt','bulb'];for(const uid of parents)expect(game.toPension(uid)?.mon?.uid===uid,'原生亲代入驻失败 '+uid);
 T.App.refresh();
 expect(game.S.pension.mons.length===3&&panel().querySelector('#pen-res')?.children.length>0,'真实原生培育列表缺失');
 let table,cap;
 for(let i=0;i<150;i++){
  table=N.nurseryFuture(['squirt','bulb'],12);cap=N.compatStatus();
  if(table?.known&&table.rows.length===12&&cap?.phase==='complete')break;
  await sleep(100);
 }
 expect(table?.known&&table.conditional&&table.rows.length===12,'实际生产未来蛋预测缺失 '+JSON.stringify({table,cap}));
 const before=snapshot(),row=N.nurseryFuture(['squirt','bulb'],12);
 expect(JSON.stringify(row)===JSON.stringify(table)&&snapshot()===before,'只读预测改变存档或结果');
 const scope=table.scope,stock=game.itemCount('berry-oran'),produced=game.usePensionBerry('berry-oran');
 expect(produced?.eggs?.length===1&&game.itemCount('berry-oran')===stock-1,'原生催蛋未实际消费或产蛋');
 const egg=game.S.pension.eggs[0],wanted=table.rows[0].opportunities.find(x=>x.uid===egg?.pa?.uid);
 expect(egg&&wanted?.deterministic&&wanted.eggId===egg.id&&table.eggIndex===egg.k,'未来预测与真实原生蛋种/随机序列不符');
 T.App.refresh();
 const nativeEggs=panel().querySelector('#pen-eggs')||panel().querySelector('#pen-egg');
 const status=fresh(),cycle=N.nurseryCycle(['squirt','bulb'],false,false,{preview:true});
 expect(status?.complete&&status.residents.length===3&&status.eggs.length===1,'生产培育桥缺实际状态 '+JSON.stringify(status));
 const model=M.project(status,scope,Date.now(),null,()=>({snapshot:cycle?.breeding,targets:[]}));
 expect(model.kind==='ready'&&model.eggs[0]?.uid===egg.uid,'实际卡片模型缺蛋');
 const host=document.createElement('section');host.id='history-rocket-nursery';host.innerHTML=M.render(model);document.body.append(host);
 const card=host.querySelector('[data-egg-slot="0"]');
 expect(card&&host.querySelectorAll('.pc-nursery-slot.training').length===3,'正式插件卡片未显示实际三亲代和蛋位');
 expect(nativeEggs?.children.length>0,'实际原生孵化器DOM没有蛋');
 const oldIds=new Set(game.S.mons.map(m=>m.uid)),hatchAt=egg.hatchAt;advance(hatchAt+1000);
 expect(game.time()>=hatchAt&&game.eggReady(egg),'合成时钟未走原生就绪边界 '+JSON.stringify({time:game.time(),hatchAt,sure:T.Clock?.sure,wall:Date.now(),steady:performance.now()}));
 const result=game.hatchEgg(egg.uid);
 expect(result?.mon&&result.mon.id===wanted.eggId&&result.mon.shiny===wanted.shiny&&!game.S.pension.eggs.some(x=>x.uid===egg.uid),'真实原生孵化与预测不同 '+JSON.stringify({wanted,result}));
 expect(game.S.stats.hatched===1,'原生孵化计数错误');
 if(!result.duplicate)expect(!oldIds.has(result.mon.uid)&&game.S.mons.some(x=>x.uid===result.mon.uid),'真实原生新个体无入库回执');
 expect(game.hatchEgg(egg.uid)===null&&game.S.stats.hatched===1,'原生重复收蛋未拦截');
 const liveEggs=game.S.pension.eggs.map(x=>x.uid),sameEggs=rows=>Array.isArray(rows)&&JSON.stringify(rows.map(x=>x.uid))===JSON.stringify(liveEggs)&&!rows.some(x=>x.uid===egg.uid);
 const raw=JSON.parse(localStorage.getItem(T.CONFIG.SAVE_KEY)),saved=T.SaveWire?.unpack(raw)??raw;
 // 原生 hatch 先推进 pensionTick，期间可能又产出新蛋。核对原 UID 已收取与新蛋位一致。
 expect(saved?.stats?.hatched===1&&sameEggs(saved.pension?.eggs)&&game.saveFailed===false,
  '原生保存回执缺失 '+JSON.stringify({rawKeys:Object.keys(raw||{}).slice(0,24),savedHatched:saved?.stats?.hatched,savedEggs:saved?.pension?.eggs?.length,saveFailed:game.saveFailed,savedAt:game.savedAt,lock:T.TabLock?.mine(),time:game.time()}));
 game.load();game.S.adv.paused=true;expect(game.S.stats.hatched===1&&sameEggs(game.S.pension.eggs),'原生保存重载未保留孵化结果');
 T.App.refresh();
 const next=fresh();expect(next?.complete&&sameEggs(next.eggs),'生产桥未刷新真实蛋位');
 const afterModel=M.project(next,scope,Date.now());host.innerHTML=M.render(afterModel);
 expect(afterModel.kind==='ready'&&sameEggs(afterModel.eggs)&&host.querySelectorAll('[data-egg-slot]').length===liveEggs.length,'插件卡片保留旧蛋位或遗漏新蛋');
 const unchecked=data.name==='app.ce02d6d06a.js',write=cap?.capabilities?.find(r=>r.capability==='nurseryExecute')?.state??null;
 if(unchecked)expect(write==='paused','未知构建意外恢复未核实写权限');
 return {build:data.name,strict:true,actualScreen:T.App.current,initializedScreens:inits,initErrors,verifiedFutureRows:table.rows.length,
  nativeEgg:{species:result.mon.id,shiny:result.mon.shiny,serial:wanted.eggIndex??table.eggIndex,duplicate:!!result.duplicate,saved:true},nativeScreen:true,productionCard:true,refresh:true,newEggsDuringHatch:liveEggs.length,readOnlyUnchanged:true,
  nativeRepeatRejected:true,writeCapability:write,clockSure:T.Clock?.sure===true,scopeUnchanged:next.scope===scope,
  limits:'原生合成时钟和受控直接原生动作仅生成结果 oracle，不把直接调用当作插件写授权或真实玩家操作。'};
}
module.exports={historicalNurseryScenario};
