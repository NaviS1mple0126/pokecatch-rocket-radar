// 真实历史 Screen + 生产 MAIN 桥及正式培育卡片渲染；仅合成存档，原生业务不替换。
'use strict';
async function historicalNurseryScenario({data,T,game,N,expect,sleep,advance,inits,initErrors}){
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
