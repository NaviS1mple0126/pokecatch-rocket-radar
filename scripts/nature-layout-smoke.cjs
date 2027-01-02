'use strict';
// Only isolated browser fixtures; no native game operations.
const assert=require('node:assert/strict');
module.exports=async function({call,game,controls,sourceSession,delay}){
 await game('document.getElementById("pc-tab-growth").click();document.getElementById("pc-growth-nature").click();true');
 async function measure(){
  const body=document.getElementById('pc-growth-nature-body'),saved=[...body.childNodes];if(body.hidden)throw Error('性格页没有打开');
  const widget=body.closest('.pc-widget'),originalWidth=widget?.style.width;if(innerWidth>=1200&&widget)widget.style.width='550px';
  // Keep the mounted real content controller's original IDs first in tree order.
  // Otherwise its heartbeat writes into the synthetic fixture between awaited animation frames.
  const shelf=document.createElement('div'),fixture=document.createElement('div');shelf.hidden=true;shelf.style.setProperty('display','none','important');fixture.style.display='contents';
  shelf.append(...saved);fixture.innerHTML=PCG_NATURE_UI.markup();body.append(shelf,fixture);
  const get=id=>fixture.querySelector('#pc-nature-'+id),wrap=fixture.querySelector('.pc-nature-wrap');
  if(document.getElementById('pc-nature-start')===get('start'))throw Error('真实控制器与合成性格测试未隔离');
  const scope='123:55|all',P=PCG_NATURE_PLANNER,mons=['self1','self2'].map(uid=>({uid,id:373,baseId:373,td:4,level:76,rank:3,shiny:true,eligible:true,location:'pc',taste:{h:'spe',up:{def:15},n:6,sw:{}},needsTopUp:true}));
  let starts=0,split=false,stockTick=0;
  try{
   const snap=({uid,horizon})=>{const m=mons.find(x=>x.uid===uid);return {scope,observedAt:Date.now(),safe:true,sourceReady:true,mon:m,stock:Object.fromEntries(P.ITEMS.map(k=>[k,k===P.ITEM.spa?stockTick:0])),forecast:P.forecast(m,(k,n)=>((k*3+n*5)%10)/10,horizon),
      shop:{bp:9000,prices:P.prices},recommendation:{output:split?{kind:'mixed'}:{kind:'single',up:'spa',dn:'atk'},support:{up:'def',dn:'spe'},detail:{...(split?{splitStab:true,moves:{atk:{name:'地震',category:'phys'},spa:{name:'流星群',category:'spec'}}}:{}),stats:{hp:400,atk:210,def:180,spa:260,spd:200,spe:180},stabMoves:[{type:'dragon',move:{key:'draco-meteor',name:'流星群',category:'spec',power:130,accuracy:83.6,stab:true,level:95,maxLevel:100}},{type:'flying',move:{key:split?'earthquake':'hurricane',name:split?'地震':'暴风',category:split?'phys':'spec',power:110,accuracy:80,stab:true,level:90,maxLevel:100}}]}}};};
   const ui=PCG_NATURE_UI.bind(id=>fixture.querySelector('#'+id),{scopeRead:()=>scope,planner:P,visible:()=>true,session:{state:()=>({phase:'off'}),start:()=>starts++,stop(){}},
      inventoryRead:r=>({scope,filter:r.filter,shinyOnly:r.shinyOnly,complete:true,offset:0,total:2,rows:mons,nextOffset:null}),statusRead:snap});
   ui.pulse(true);get('list').querySelector('[data-nature-uid="self2"]').click();const exactSecond=get('recipient').textContent.includes('self2');get('back').click();const first=get('list').querySelector('button');first.querySelector('b').textContent='同名精灵・特别长的形态名称'.repeat(6);
   const listFits=wrap.scrollWidth<=wrap.clientWidth+1&&get('list').querySelectorAll('button').length===2;first.click();
   const originalPortrait=get('current').querySelector('img'),originalStock=[...get('stock').querySelectorAll('img')];
   stockTick=1;ui.pulse(true);const iconsStable=get('stock').textContent.includes('特攻 1')&&originalPortrait===get('current').querySelector('img')&&originalStock.length===6&&originalStock.every(i=>get('stock').contains(i));stockTick=0;ui.pulse(true);
   if(!iconsStable)throw Error('性格库存变化重建了图片');
   const roleButtons=[...get('recommendation').querySelectorAll('[data-nature-role]')],rolesFit=roleButtons.length===3&&roleButtons.every(b=>b.getBoundingClientRect().height>=32);
   const basis=get('recommendation').querySelector('details');basis.open=true;const typedRows=[...basis.querySelectorAll('.pc-nature-type-move')];
   const twoTypes=typedRows.length===2&&typedRows.every(e=>e.getBoundingClientRect().height>0&&e.scrollWidth<=e.clientWidth+1&&e.textContent.includes('尚未达到学习等级'))&&/龙系.*流星群.*飞行系.*暴风/.test(basis.textContent);
   basis.open=false;
   split=true;get('back').click();get('list').querySelector('button').click();
   const mixed=get('mixed'),dualButtons=[...mixed.querySelectorAll('[data-nature-attack]')],dualInitial=dualButtons.length===4&&get('start').disabled&&dualButtons.every(b=>b.scrollWidth<=b.clientWidth+1);
   mixed.querySelector('[data-nature-attack="atk:spe"]').click();
   const dual=dualInitial&&/勇敢.*攻击.*速度/.test(get('target-label').textContent)&&mixed.querySelector('[data-nature-attack="atk:spe"]').getAttribute('aria-pressed')==='true';
   split=false;get('back').click();get('list').querySelector('button').click();get('recommendation').querySelector('[data-nature-role="custom"]').click();
   const select=(k,value)=>{get(k).value=value;get(k).dispatchEvent(new Event('change',{bubbles:true}));};
   select('name','spa:def');
   const byName=get('flavor').value==='spa'&&get('down').value==='def'&&get('target-label').textContent.includes('慢吞吞');
   select('down','atk');
   const custom=byName&&get('name').value==='spa:atk'&&get('target-label').textContent.includes('内敛')&&get('custom-note').textContent.includes('蓝色');
   ui.pulse(true);const option=[...get('choices').querySelectorAll('button')].find(b=>b.textContent.includes('改为目标'));if(!option)throw Error('找不到重抽对比路线');option.click();
   const actionReady=()=>!get('start').disabled&&!get('start').hidden&&/购买并重抽/.test(get('start').textContent),
     state=()=>({disabled:get('start').disabled,hidden:get('start').hidden,label:get('start').textContent,plan:get('plan').textContent,status:get('status').textContent,
       chosen:get('choices').querySelector('[aria-pressed="true"]')?.dataset.natureTd,originalControllerUsesOriginal:document.getElementById('pc-nature-start')!==get('start')});
   const beforeAction=state(),initialAction=actionReady();
   const footer=get('plan').closest('.pc-nature-footer'),box=e=>e.getBoundingClientRect(),
      intersects=(a,b)=>a.left<b.right-.5&&a.right>b.left+.5&&a.top<b.bottom-.5&&a.bottom>b.top+.5;
   const compareCards=[...get('choices').querySelectorAll('button')];
   const compare=compareCards.length===2&&compareCards.every(c=>c.scrollWidth<=c.clientWidth+1&&c.querySelector('.pc-nature-choice-head strong')?.getBoundingClientRect().width>0&&c.querySelector('.pc-nature-choice-result')?.getBoundingClientRect().height>0)&&/冷静.*－速度.*内敛.*－攻击/.test(get('choices').textContent)&&/价差待核实|购买费用相同|比保留[多少]花 \d+ 点/.test(get('choices').textContent)&&/重抽会清空原培养.*防御/.test(get('choices').textContent);
   const closed=!get('more').open&&get('picker').hidden&&!get('selected').hidden,bill=get('plan').textContent;
   const noCover=getComputedStyle(footer).position==='static'&&[get('custom'),get('choices'),get('target-label'),get('recommendation')].every(e=>!intersects(box(footer),box(e)));
   const quoteFits=get('plan').scrollWidth<=get('plan').clientWidth+1&&get('plan').scrollHeight<=get('plan').clientHeight+1;
   const visibleCost=get('plan').querySelector('.pc-nature-cost'),costVisible=!!visibleCost&&box(visibleCost).height>0&&!visibleCost.closest('details')&&/购买共|原地购买共/.test(visibleCost.textContent);
   if(!costVisible||!(get('start').compareDocumentPosition(get('settings'))&Node.DOCUMENT_POSITION_FOLLOWING)||fixture.querySelectorAll('#pc-nature-back').length!==1)throw Error('费用/确认应位于高级设置之前，且费用不折叠；返回栏唯一');
   const desktopWidth=innerWidth<1200||Math.abs(box(widget).width-550)<=2;
   ui.pulse(true);get('more').open=true;get('sequence').click();get('settings').open=true;
   const cards=[...get('forecast').querySelectorAll('button')];
   const cardRows=cards.every(card=>{const children=[...card.children],r=children.map(box);return children.length===3&&r.every(x=>x.width>0&&x.height>0)&&r.every((a,i)=>r.slice(i+1).every(b=>!intersects(a,b)))&&r[2].top>=Math.max(r[0].bottom,r[1].bottom)-.5;});
   const checkbox=get('sequence'),checkRect=box(checkbox),labelRect=box(checkbox.parentElement),text=document.createRange();text.selectNode(checkbox.nextSibling);
   const textRect=text.getBoundingClientRect(),checkAligned=Math.abs((checkRect.top+checkRect.bottom)/2-(textRect.top+textRect.bottom)/2)<=4&&checkRect.right<=textRect.left&&labelRect.height>=32;
   const advancedNotCovered=[get('more'),get('settings')].every(e=>!intersects(box(footer),box(e)));
   const forecast=cards.length,fits=wrap.scrollWidth<=wrap.clientWidth+1&&body.scrollWidth<=body.clientWidth+1;
   const start=get('start'),scroll=body.closest('.pc-body'),rect=e=>{if(!e)return null;const x=e.getBoundingClientRect();return {id:e.id,tag:e.tagName,className:String(e.className||''),x:x.x,y:x.y,width:x.width,height:x.height};};
   // scrollIntoView is not guaranteed instant if host game defines smooth scrolling.
   // Wait for the actual scrolling and sticky layout; verify real pointer hit, never JS click().
   start.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const r=start.getBoundingClientRect(),focus=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2),
      hit=focus===start||start.contains(focus);
   const who=get('recipient'),whoBox=box(who),sr=box(scroll),visibleTogether=exactSecond&&!who.hidden&&!!who.querySelector('.pc-mon-thumb')&&/Lv.76.*内敛/.test(who.textContent)&&who.textContent.includes('self1')&&!who.textContent.includes('self2')&&whoBox.top>=Math.max(0,sr.top)-1&&whoBox.bottom<=Math.min(innerHeight,sr.bottom)+1;

   const back=get('back'),br=box(back),backHit=document.elementFromPoint(br.left+br.width/2,br.top+br.height/2);
   const subnav=body.closest('#pc-growth-panel').querySelector(':scope > .pc-growth-tabs');
   const returnBar=widget.dataset.panelNarrow!=='true'
     ?getComputedStyle(subnav).display!=='none'
     :getComputedStyle(subnav).display==='none'&&getComputedStyle(back.parentElement).position==='sticky'&&(back===backHit||back.contains(backHit));
   const reserve=get('reserve-flavor');reserve.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const rr=reserve.getBoundingClientRect(),rh=document.elementFromPoint(rr.x+rr.width/2,rr.y+rr.height/2),settingsAccessible=rh===reserve||reserve.contains(rh);
   const preRefresh=state();
   // Emulate the normal UI heartbeat with a freshly read quote after layout settling.
   ui.pulse(true);const afterAction=state(),action=initialAction&&actionReady()&&afterAction.plan===bill&&afterAction.chosen===beforeAction.chosen&&afterAction.originalControllerUsesOriginal;
   return {listFits,closed,compare,fits,forecast,hit,rolesFit,twoTypes,dual,cardRows,checkAligned,noCover,advancedNotCovered,desktopWidth,settingsAccessible,quoteFits,custom:custom&&bill.includes('蓝色')&&who.textContent.includes('内敛'),visibleTogether,returnBar,action,risk:who.textContent.includes('清空')&&who.textContent.includes('购买')&&who.textContent.includes('防御'),starts,
      ...(hit&&action?{}:{diagnostic:{initialAction,beforeAction,preRefresh,afterAction,geometry:{button:rect(start),hit:rect(focus),stack:document.elementsFromPoint(r.x+r.width/2,r.y+r.height/2).slice(0,6).map(rect),scroll:rect(scroll),offset:scroll?.scrollTop,scrollHeight:scroll?.scrollHeight,clientHeight:scroll?.clientHeight,
        footer:rect(start.closest('.pc-nature-footer')),footerPosition:getComputedStyle(start.closest('.pc-nature-footer')).position,tabs:rect(document.querySelector('#pc-growth-panel>.pc-growth-tabs')),viewport:[innerWidth,innerHeight]}}})};
  }finally{body.replaceChildren(...saved);if(widget)widget.style.width=originalWidth||'';}
 }
 for(const [width,height] of [[320,640],[360,700],[390,720],[560,760],[1280,820],[1440,900],[560,400]]){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},sourceSession);await delay(150);
  const result=await controls('('+measure.toString()+')()');
  assert.deepEqual(result,{listFits:true,closed:true,compare:true,fits:true,forecast:11,hit:true,rolesFit:true,twoTypes:true,dual:true,cardRows:true,checkAligned:true,noCover:true,advancedNotCovered:true,desktopWidth:true,settingsAccessible:true,quoteFits:true,custom:true,visibleTogether:true,returnBar:true,action:true,risk:true,starts:0},width+'×'+height+' '+JSON.stringify(result));
 }
 // Real pointer hit verification of the native card bridge. The public game
 // uses a Promise-queued card with UID only on the source PC/team tile.
 await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false},sourceSession);
 await call('Network.enable',{},sourceSession);
 await call('Network.setBlockedURLs',{urls:['https://pokecatch-online.app/assets/pokemon/art/6.gif']},sourceSession);
 await controls(`(()=>{
   const origin='https://pokecatch-online.app',trainer={id:42,since:1700000000},scope='1700000000:42|all',nav=PCG_NATIVE_NAVIGATION,
     live={...PCG_SAVE.read(),trainer,mons:[{uid:'pc-a',id:6},{uid:'pc-b',id:6}]},hash=PCG_BERRIES.scope(live),original={},trace=[];
   for(const k of ['liveScope','read','natureForecast','natureInventory'])original[k]=nav[k];
   Object.assign(nav,{liveScope:()=>scope,read:()=>live,natureForecast:r=>{trace.push({nativeRead:'forecast',uid:r.uid,scope:r.scope});return {scope,complete:true,sourceReady:true,mon:live.mons.find(m=>m.uid===r.uid)};},
     natureInventory:()=>({scope,complete:true,sourceReady:true,rows:live.mons})});
   const panel=document.getElementById('pc-panel');if(!panel.hidden)document.getElementById('pc-launcher').click();
   const wrap=document.createElement('div');wrap.style='position:fixed;left:32px;top:40px;z-index:100;background:#202432;color:white;padding:8px';
   wrap.innerHTML='<div id="pc-grid"><button type="button" class="pc-cell" data-uid="pc-b" style="padding:18px">电脑个体 B</button></div>';
   document.body.append(wrap);
   const modal=document.createElement('div');modal.id='modal-root';modal.style='position:fixed;inset:0;z-index:2147483647;background:#0008;display:none';
   if(document.getElementById('modal-root'))throw Error('合成测试页面不应已存在原生弹窗');
   document.body.append(modal);
   let target=null,closed=0;
   wrap.querySelector('button').onclick=event=>{trace.push({sourceClick:event.isTrusted,button:event.button,uid:event.currentTarget.dataset.uid});return Promise.resolve().then(()=>{
     modal.className='open';modal.style.display='block';
     modal.innerHTML='<div class="modal dexcard-modal mon-modal" style="margin:90px 0 0 40px;background:#242836;color:white;padding:16px;width:480px"><div class="modal-body"><div class="dexcard v2 mon-card"><div class="dc-head"><div class="dc-sum"><button class="dc-x">关闭</button></div></div><div class="dc-top" style="display:flex;gap:8px"><div class="dc-hero"><div class="w"><img class="art" width="64" height="64" src="https://pokecatch-online.app/assets/pokemon/art/6.gif"></div></div><div class="dc-id"><div class="badges">火 / 飞行</div></div></div></div></div></div>';
     modal.querySelector('.dc-x').onclick=()=>{closed++;modal.className='';modal.innerHTML='';modal.style.display='none';};trace.push({cardMounted:true});
   });};
   const control=PCG_RANK_DETAIL.bind(()=>false,{doc:document,origin,scopeReader:()=>hash,openNature:t=>{
     target=t;if(panel.hidden)document.getElementById('pc-launcher').click();document.getElementById('pc-tab-growth').click();document.getElementById('pc-growth-nature').click();return true;
   }});
   window.__pcgNatureEntrySmoke={diagnosis:()=>({trace:trace.slice(),source:modal.querySelector('.pcg-rank-nature-chip')?.dataset.natureSource,card:!!modal.querySelector('.mon-card')}),result:()=>({target,closed,hide:modal.style.display==='none',panel:!panel.hidden,nature:!document.getElementById('pc-growth-nature-body').hidden}),
     cleanup(){control.dispose();wrap.remove();modal.remove();Object.assign(nav,original);delete window.__pcgNatureEntrySmoke;}};
   return true;
 })()`);
 async function clickReal(selector){
  const point=await controls(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)throw Error('missing '+${JSON.stringify(selector)});const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);return {x,y,hit:hit===el||el.contains(hit),width:r.width,height:r.height};})()`);
  assert.ok(point.hit&&point.width>0&&point.height>0,'native nature pointer target '+selector+' '+JSON.stringify(point));
  for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:point.x,y:point.y,button:'left',clickCount:1},sourceSession);
  await delay(100);
 }
 try{
   await clickReal('#pc-grid .pc-cell[data-uid="pc-b"]');
   const before=await controls('window.__pcgNatureEntrySmoke.diagnosis()');assert.equal(before.source,'uid','真实源点击须建立UID证据 '+JSON.stringify(before));
   await clickReal('.pcg-rank-nature-chip');
   const r=await controls('window.__pcgNatureEntrySmoke.result()');
   assert.deepEqual(r,{target:{scope:'1700000000:42|all',id:6,uid:'pc-b'},closed:1,hide:true,panel:true,nature:true},'真实鼠标点击原生个体性格入口，准确 UID 且原生卡释放遮挡 '+JSON.stringify(await controls('window.__pcgNatureEntrySmoke.diagnosis()')));
   const hit=await controls(`(()=>{const el=document.getElementById('pc-growth-nature'),r=el.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return h===el||el.contains(h);})()`);
   assert.equal(hit,true,'原生详情关闭后 HUD 性格入口可命中');
 }finally{await controls('window.__pcgNatureEntrySmoke?.cleanup()');await call('Network.setBlockedURLs',{urls:[]},sourceSession);}
 console.log('性格名单与详情：含实际550px插件宽度、窄屏、矮屏，三角色按键、自然选择联动、两行预测卡、同行选择框、无覆盖确认和设置全部通过。');
};
