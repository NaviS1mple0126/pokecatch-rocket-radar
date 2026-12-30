// 真实 Chrome、原生详情与正式今日行动 DOM，合成拥有个体。未知只读不触发进化、購买或培养。
'use strict';
async function historicalEvolutionScenario({data,T,game,N,expect,sleep,inits,initErrors}){
 const hoenn=T.STORY.REGIONS.find(r=>r.key==='hoenn'),m=game.getMon('waterkip'),p=game.getMon('pikachu'),stone=game.getMon('stoneMon'),unknown=data.name==='app.ce02d6d06a.js';
 expect(hoenn&&m&&p&&stone,'原生进化夹具缺少自有个体');
 hoenn.open=true;game.S.adv.paused=true;
 expect(typeof T.App.__historyFreeze==='function','未定位官方冻结');T.App.__historyFreeze();
 expect([T.CONFIG,T.EVOLUTIONS,T.POKEDEX,game.DEX].every(Object.isFrozen),'官方规则未实际冻结');
 expect(game.levelEvolution(m)?.to===259&&game.itemEvolutions(p).some(x=>x.to===26&&x.item==='thunder-stone')&&game.itemEvolutions(stone).some(x=>x.to===31&&x.item==='moon-stone'),'真实原生正向进化条件不成立');
 let v,cap;for(let i=0;i<600;i++){
  v=N.evolutionSummary();cap=N.compatStatus();
  if(v?.entries?.some(x=>x.uid==='waterkip'&&x.to===259&&x.ready)&&v.entries.some(x=>x.uid==='stoneMon'&&x.to===31&&x.ready))break;
  await sleep(100);
 }
 expect(v&&v.entries.some(x=>x.uid==='waterkip'&&x.to===259&&x.ready)&&v.entries.some(x=>x.uid==='stoneMon'&&x.to===31&&x.ready),'真实 MAIN 进化读取未恢复 '+JSON.stringify({v,cap}));
 if(unknown)expect(v.partial===true&&!v.entries.some(x=>x.uid==='pikachu'),'未知仅普通条件不能冒充完整提示或把变形个体归作普通');
 const scope=v.scope,stock=game.itemCount('moon-stone'),ids=()=>JSON.stringify(game.S.mons.map(x=>({uid:x.uid,id:x.id,level:x.level})));
 const before=ids(),host=document.createElement('div');host.innerHTML='<section id="pc-today-panel"></section>';document.body.append(host);
 let clicked;const ui=PCG_TODAY_UI.bind(host,{openEvolution:x=>(clicked=N.openEvolution(x))}),model=ui.render(null,null,{evolution:v},scope),get=id=>document.querySelector('#pc-today-'+id);
 expect(model.evolution.entries.some(x=>x.uid==='waterkip'&&x.to===259)&&!get('evolution').hidden,'正式今日行动未接入原生提示');
 if(unknown)expect(get('evolution-proof').textContent.includes('其他条件待核实'),'未知提示未明确局部兼容范围');
 // 水跃鱼可能是第2项；使用正式下一种按钮选中实际 UID。
 const target=model.evolution.entries.findIndex(x=>x.uid==='waterkip');for(let i=0;i<target;i++)get('evolution-next').click();
 expect(get('evolution-text').textContent.includes('→'),'实际页面无目标演化路径');
 const diagnose=()=>({scope:N.liveScope(),focus:document.hasFocus(),hidden:document.hidden,online:navigator.onLine,lost:T.TabLock.lost,pending:!!game.S.adv.pending,reward:!!game.S.adv.reward,modals:[...document.querySelectorAll('#modal-root.open, dialog:modal, [aria-modal=true]')].map(x=>({id:x.id,hidden:x.hidden,display:getComputedStyle(x).display,text:x.textContent.slice(0,80),rects:x.getClientRects().length}))});
 // 模拟玩家定位原生可操作按钮，真实浏览器聚焦，不替换焦点或保护判断。
 get('evolution-first').focus({preventScroll:true});
 m.level=15;get('evolution-first').click();
 expect(clicked?.ok===false&&clicked.reason.includes('进化条件')&&T.App.current==='adventure'&&!document.querySelector('#modal-root.open'),'旧提示未真正检查条件 '+JSON.stringify({clicked,diagnose:diagnose()}));
 async function exactDetail(row){
  const rows=ui.render(null,null,{evolution:N.evolutionSummary()},scope).evolution.entries;
  const index=rows.findIndex(x=>x.uid===row.uid&&x.to===row.to&&x.kind===row.kind);
  expect(index>=0,'今日待办已无同一个体');
  if(rows.length>1){
   const mark=' · '+(index+1)+'/'+rows.length;
   for(let i=0;i<rows.length&&!get('evolution-text').textContent.includes(mark);i++)get('evolution-next').click();
   expect(get('evolution-text').textContent.includes(mark),'今日待办未选中预期个体');
  }
  get('evolution-first').focus({preventScroll:true});clicked=null;get('evolution-first').click();const opened=clicked;
  // 原生 UI.monDetail 的 Ea→wt 使用 Promise 串行模态队列，真实 DOM 在后续微任务提交。
  let card;for(let i=0;i<30;i++){
   card=document.querySelector('#modal-root.open .mon-modal .mon-card');
   if(card)break;await sleep(100);
  }
  expect(opened?.ok&&T.App.current==='team'&&document.querySelector('#screen-team.active')&&card&&Number(card.querySelector('.dc-sum b')?.textContent.trim())===row.id,'真实原生详情未打开确切个体 '+JSON.stringify({opened,screen:T.App.current,card:card?.querySelector('.dc-sum')?.textContent,diagnose:diagnose()}));
  return card;
 }
 m.level=5;expect(game.capFor(m)>=16&&game.shinyDexIds(hoenn).includes(259)&&!game.shinyGot(259),'真实水跃鱼培养上限或加成夹具不成立');
 const training=N.evolutionSummary(),trainingModel=ui.render(null,null,{evolution:training},scope);
 const trainingIndex=trainingModel.evolution.entries.findIndex(x=>x.uid==='waterkip'&&x.kind==='training'&&x.level===5&&x.required===16&&!x.ready&&x.bonus);
 expect(trainingIndex>=0,'今日行动缺少真实可培养提示 '+JSON.stringify({training,cap:game.capFor(m)}));
 for(let i=0;i<trainingIndex;i++)get('evolution-next').click();
 expect(get('evolution-text').textContent.includes('去培养'),'实际今日行动没有显示去培养');
 m.level=6;get('evolution-first').click();expect(clicked?.ok===false&&clicked.reason.includes('进化条件')&&T.App.current==='adventure','旧培养等级仍可打开');
 m.level=5;const trainingFresh=ui.render(null,null,{evolution:N.evolutionSummary()},scope).evolution.entries.find(x=>x.uid==='waterkip'&&x.kind==='training');
 const trainingCard=await exactDetail(trainingFresh);trainingCard.querySelector('.dc-x').click();await sleep(100);
 expect(!document.querySelector('#modal-root.open'),'原生详情未能关闭');const field=document.querySelector('#screen-team.active #pc-search');
 expect(field,'原生队伍缺少搜索输入');const oldValue=field.value;
 // 输入法尚未提交时，重绘会把输入框覆盖成 PC 当前已提交的检索词。
 field.value=oldValue+'test';const typed=field.value;
 const sameCard=await exactDetail(trainingFresh);
 expect(document.querySelector('#pc-search')===field&&field.value===typed,'主动详情重绘了队伍，丢失原生输入');
 sameCard.querySelector('.dc-x').click();await sleep(100);field.value=oldValue;
 T.App.show('adventure');game.S.adv.paused=true;
 m.level=20;const current=N.evolutionSummary(),fresh=ui.render(null,null,{evolution:current},scope);
 const index=fresh.evolution.entries.findIndex(x=>x.uid==='waterkip');expect(index>=0,'目标重新核实未恢复');
 await exactDetail(fresh.evolution.entries[index]);
 expect(before===ids()&&game.itemCount('moon-stone')===stock,'只读进化提示改变实际个体或进化石库存');
 return {build:data.name,strict:true,partial:!!v.partial,ordinaryCount:v.count,actualNativeDetail:true,actualTodayPanel:true,actualTrainingPrompt:true,samePageInputPreserved:true,actualTrainingDetail:true,staleTrainingDenied:true,staleDenied:true,unchanged:true,initializedScreens:inits,initErrors};
}
module.exports={historicalEvolutionScenario};
