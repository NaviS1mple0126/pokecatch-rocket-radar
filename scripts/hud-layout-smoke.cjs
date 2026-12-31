// 在隔离浏览器验证真实候选列表尺寸，不推进合成存档。
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
module.exports = async ({ call, game, controls, session, temp, delay, todayOnly=false }) => {
  await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 920, deviceScaleFactor: 1, mobile: false }, session);
  await delay(160);
  // 使用模块真实渲染入口和合成证据，避免读取/操作真实游戏。
  const todayKey='2026-12-24', todayTime=Date.UTC(2026,11,24,12);
  const todayRows=[['candy','done',2,2,'used'],['bloc','todo',0,2,'completed'],
    ['under','in-progress',4,10,'used'],['raid','locked',null,null,'completed'],['trade','await-page',null,null,'completed'],['gifts','todo',null,null,'completed']].map(([id,state,value,limit,meaning])=>({
      id,state,progress:value===null?null:{value,limit,meaning},source:id==='trade'?'none':'live',
      sourceDay:id==='trade'?null:todayKey,observedAt:todayTime,freshness:id==='trade'?'unknown':'live',
      hint:id==='trade'?'打开游戏交换所同步':'',...(id==='gifts'?{details:{incoming:2,sendable:3}}:id==='under'?{details:{running:3,waitingRewards:12}}:{})}));
  const todayData={dayKey:todayKey,resetAt:Date.UTC(2026,11,24,23),resetZone:'Europe/Paris',generatedAt:todayTime,tasks:todayRows};
  const todayRoad={dayKey:todayKey,encounters:6,caught:4,coverageStart:todayTime-3600000,coverageEnd:todayTime,confidence:'partial',
    gaps:[{reason:'中间未持续观察',from:todayTime-1800000,to:todayTime-900000,excluded:true}],missedTargets:null};
  const todayRender=`window.PCG_TODAY_UI.bind(document.getElementById('pc-hud')).render(${JSON.stringify(todayData)},${JSON.stringify(todayRoad)})`;
  for(const [width,height] of [[320,640],[360,800],[390,844],[560,850],[1280,920]]) {
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},session);
    await delay(150);
    const check=await controls(`(() => {
      ${todayRender};
      const body=document.getElementById('pc-body'),panel=document.getElementById('pc-today-panel'),details=document.getElementById('pc-today-sources');
      details.open=false;
      const runtimeGrid=panel.querySelector('.pc-today-quick-grid').getBoundingClientRect(),bodyBounds=body.getBoundingClientRect();
      const primaryFits=runtimeGrid.bottom<=bodyBounds.bottom+2, fitsDefault=body.scrollHeight<=body.clientHeight+2;
      const metrics={body:[body.scrollHeight,body.clientHeight],panel:panel.getBoundingClientRect().height,
        sections:[...panel.children].filter(e=>!e.hidden).map(e=>[e.id||e.className,Math.round(e.getBoundingClientRect().height)]),
        rows:[...panel.querySelectorAll('.pc-today-card')].filter(e=>e.getClientRects().length).map(e=>[e.id,Math.round(e.getBoundingClientRect().height)])};
      const done=panel.querySelector('#pc-today-fold-done'),locked=panel.querySelector('#pc-today-fold-locked'),sync=panel.querySelector('#pc-today-fold-sync');
      const chips=['done','locked','sync'].map(id=>panel.querySelector('#pc-today-summary-'+id)),oneRow=new Set(chips.map(e=>Math.round(e.getBoundingClientRect().top))).size===1;
      const compact=done.hidden&&locked.hidden&&sync.hidden&&oneRow&&Boolean(panel.querySelector('.pc-today-leader')?.getBoundingClientRect().width);
      const remaining=panel.querySelector('#pc-today-bloc-value').textContent==='剩余 2 次'&&panel.querySelector('#pc-today-under-value').textContent==='待领 12 份'&&panel.querySelector('#pc-today-under-hint').textContent==='可派 6 次 · 探索中 3';
      chips[0].click();
      const candy=panel.querySelector('#pc-today-candy'),foldWorks=candy.parentElement===done.querySelector('ul')&&candy.getBoundingClientRect().height>0;
      const queued=panel.querySelector('#pc-today-gifts-jump');if(!queued.hidden)queued.focus({preventScroll:true});
      ${todayRender};
      const focusStable=queued.hidden||document.activeElement===queued;
      const folded=!done.hidden&&foldWorks;chips[0].click();
      const harvest=panel.querySelector('#pc-today-harvest-details');
      harvest.open=true;details.open=true;const before=details;
      body.scrollTop=body.scrollHeight;const footer=panel.querySelector('.pc-today-footnote').getBoundingClientRect(),view=body.getBoundingClientRect();
      ${todayRender};
      const nav=document.getElementById('pc-nav'),action=document.getElementById('pc-tab-today'),title=document.getElementById('pc-today-title');
      const avatar=document.getElementById('pc-today-leader');
      const avatarRect=avatar.getBoundingClientRect(),canvas=document.getElementById('pc-today-avatar-canvas'),placeholder=document.getElementById('pc-today-avatar-placeholder');
      const cards=[...panel.querySelectorAll('.pc-today-card')].filter(card=>card.getClientRects().length&&!card.closest('details:not([open])'));
      const sameSlot=cards.every(card=>{
        const icon=card.querySelector('.pc-today-task-icon').getBoundingClientRect(),chip=card.querySelector('.pc-today-state').getBoundingClientRect();
        const value=card.querySelector('.pc-today-task-value');
        const hidden=card.dataset.state==='todo'||panel.clientWidth<=470&&!card.querySelector('.pc-today-task-hint').hidden;
        return icon.width===36&&icon.height===36&&(hidden?chip.width===0:chip.width===48&&chip.height===21)&&
          value.scrollWidth<=value.clientWidth+1&&metrics.rows.every(row=>row[1]===metrics.rows[0][1]);
      });
      const coverage=cards.every(card=>{
        const button=card.querySelector('.pc-today-card-jump'),r=card.getBoundingClientRect(),hit=button?.getBoundingClientRect();
        return button && (button.hidden ? !button.getClientRects().length : hit.width>=r.width-2&&hit.height>=r.height-2);
      });
      const result={sameSlot,coverage,focusStable,folded,remaining,avatarSquare:Math.abs(avatarRect.width-avatarRect.height)<1,
        avatarLocal:canvas.width===80&&canvas.height===80&&!avatar.querySelector('img')&&canvas.hidden!==placeholder.hidden&&getComputedStyle(canvas).imageRendering==='pixelated',
        nav:new Set([...nav.querySelectorAll('button')].map(e=>e.offsetTop)).size,
        navFits:nav.scrollWidth<=nav.clientWidth+1 && [...nav.querySelectorAll('button')].every(e=>e.scrollWidth<=e.clientWidth+1),
        tabText:action.querySelector('.pc-nav-long').textContent.trim(),tabAria:action.getAttribute('aria-label'),heading:title.textContent.trim(),
        count:document.querySelectorAll('#pc-nav button').length,visible:!panel.hidden,bodyOverflow:getComputedStyle(body).overflowY,
        horizontal:body.scrollWidth<=body.clientWidth+1,rows:cards.length,
        actions:panel.querySelectorAll('button.pc-today-card-jump').length,quick:panel.querySelectorAll('.pc-today-quick').length,legend:panel.querySelectorAll('button.pc-today-legend-card').length,last:footer.bottom<=view.bottom+2&&footer.bottom>view.top,
        stable:details===before&&details.open,compact,primaryFits,fitsDefault,metrics,unknown:document.getElementById('pc-today-trade-value').textContent,
        headline:document.getElementById('pc-today-headline').textContent,giftValue:document.getElementById('pc-today-gifts-value').textContent,giftMeaning:document.getElementById('pc-today-gifts-hint').textContent};
      details.open=false;harvest.open=false;body.scrollTop=0;return result;
    })()`);
    if (width >= 560 && height >= 850) assert.ok(check.primaryFits,'默认桌面优先事项和运行入口应在首屏：'+JSON.stringify(check.metrics));
    const { primaryFits,fitsDefault,metrics,nav,...rest }=check;
    assert.equal(nav,1, "五入口在所有面板尺寸均为单行");
    assert.deepEqual(rest,{sameSlot:true,coverage:true,focusStable:true,folded:true,remaining:true,avatarSquare:true,avatarLocal:true,navFits:true,tabText:'今日行动',tabAria:'今日行动',heading:'今日行动',count:5,visible:true,bodyOverflow:'auto',horizontal:true,rows:3,actions:8,quick:4,legend:1,last:true,stable:true,compact:true,unknown:'—',headline:'1 / 6',giftValue:'待收 2',giftMeaning:'可送 3'},
      '今日五导航、统一卡片、未知进度与单正文滚动：'+width+'×'+height);
    const image=await call('Page.captureScreenshot',{format:'png'},session);
    fs.writeFileSync(path.join(temp,'today-'+width+'-'+height+'.png'),Buffer.from(image.data,'base64'));
  }
  // Real DOM interaction: expand/filter/page without calling the game or re-creating focused controls.
  const interaction=await controls(`(() => {
    const view=window.PCG_TODAY_UI.bind(document.getElementById('pc-hud')),get=k=>document.getElementById('pc-today-'+k);
    const fixture=${JSON.stringify(todayData)},at=${todayTime},extra={
      alerts:[{id:'route',target:'quick-road',text:'即将进图',priority:1},{id:'reward',target:'under',text:'有奖励待领',priority:4}],
      harvest:{day:${JSON.stringify(todayKey)},recorded:true,partial:true,total:14,dexNew:1,dexKnown:true,bySource:{road:1,trade:13},
        entries:Array.from({length:14},(_,i)=>({speciesId:i?25:7,at:at-i*1000,source:i?'trade':'road',newDex:i===0})),
        history:[{day:${JSON.stringify(todayKey)},total:14,dexNew:1,dexKnown:true,partial:true}]}};
    view.render(fixture,null,extra,'smoke');
    const live=get('alert-text').textContent.includes('即将进图')&&!get('alerts').hidden;
    const latest=!get('gain-0').hidden&&get('gain-0').dataset.latest==='true'&&get('gain-0').children.length>0&&!get('latest-name');
    get('harvest-details').open=true;get('harvest-details').ontoggle();
    const firstPage=get('harvest-entries').children.length===12;
    get('harvest-next').click();const lastPage=get('harvest-entries').children.length===2;
    const filter=get('harvest-source');filter.focus({preventScroll:true});filter.value='road';filter.dispatchEvent(new Event('change'));
    const filtered=get('harvest-entries').children.length===1&&get('harvest-entries').textContent.includes('新图鉴');
    view.render(fixture,null,extra,'smoke');
    const focus=document.activeElement===filter&&get('harvest-details').open;
    const tab=key=>get('harvest-details').querySelector('[data-report='+key+']');
    tab('history').click();const history=!get('history').hidden&&get('report-today').hidden&&get('road-log').hidden&&get('history-list').children.length===1;
    tab('road-log').click();const road=!get('road-log').hidden&&get('history').hidden&&get('report-today').hidden;
    tab('today').click();const restored=!get('report-today').hidden&&get('harvest-entries').children.length===1&&get('road-log').hidden;
    const topOnly=!get('alert-more')&&get('alerts').querySelectorAll('button').length===1;
    view.render(null,null,null,'other');
    const reset=get('alerts').hidden&&!get('harvest-entries').children.length&&get('harvest-total').textContent==='等待记录';
    get('harvest-details').open=false;return {live,latest,firstPage,lastPage,filtered,focus,reset,history,road,restored,topOnly};
  })()`);
  assert.deepEqual(interaction,{live:true,latest:true,firstPage:true,lastPage:true,filtered:true,focus:true,reset:true,history:true,road:true,restored:true,topOnly:true},'真实首页明细、提醒、筛选与账号切换');
  // 一行主/次导航：PC 保持完整标签，窄窗可横向滑动且程序直达的活动子页自动露出。
  for(const [width,height] of [[320,640],[390,844],[560,850],[1280,920]]) {
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},session);await delay(150);
    await game('document.getElementById("pc-tab-growth").click();document.getElementById("pc-growth-nursery").click();true');
    const snapshot=await game(`(() => {
      const main=document.getElementById('pc-nav'),tabs=document.querySelector('#pc-growth-panel>.pc-growth-tabs'),body=document.getElementById('pc-body');
      const count=new Set([...tabs.querySelectorAll('button')].map(b=>Math.round(b.getBoundingClientRect().top))).size;
      const height=tabs.getBoundingClientRect().height;
      return {mainRows:new Set([...main.querySelectorAll('button')].map(b=>b.offsetTop)).size,subRows:count,height,
        mainFits:main.scrollWidth<=main.clientWidth+1,bodyFits:body.scrollWidth<=body.clientWidth+1,
        active:tabs.querySelector('[aria-selected=true]').id,canScroll:tabs.scrollWidth>tabs.clientWidth};
    })()`);
    assert.equal(snapshot.mainRows,1);assert.equal(snapshot.subRows,1);
    assert.ok(snapshot.mainFits&&snapshot.bodyFits&&snapshot.height<=60&&snapshot.active==='pc-growth-nursery',JSON.stringify(snapshot));
    await game('document.getElementById("pc-growth-ranking").click();new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
    const reached=await game(`(() => {
      const tab=document.getElementById('pc-growth-ranking'),nav=tab.parentElement,a=tab.getBoundingClientRect(),n=nav.getBoundingClientRect();
      return {visible:a.left>=n.left-1&&a.right<=n.right+1,active:tab.getAttribute('aria-selected')==='true',ranking:!document.getElementById('pc-growth-ranking-body').hidden,
        hit:document.elementFromPoint(a.left+a.width/2,a.top+a.height/2)===tab||tab.contains(document.elementFromPoint(a.left+a.width/2,a.top+a.height/2))};
    })()`);
    assert.deepEqual(reached,{visible:true,active:true,ranking:true,hit:true},'窄窗程序直达也露出可点击实力榜 '+width);
    await game('document.getElementById("pc-growth-nursery").click();document.getElementById("pc-tab-dex").click();true');
    assert.equal(await game('document.getElementById("pc-dex-summary").getClientRects().length>0 && !document.querySelector("#pc-dex-summary").closest("details")'),true,'图鉴地区加成直接可见');
  }
  console.log('全局单行导航四种尺寸、横向活动项定位及真实点击热区通过。');
  await game('document.getElementById("pc-tab-road").click();true');
  assert.equal(await game('document.getElementById("pc-road-panel").hidden'),false,'切换路闪不受今日首页影响');
  const roadView = view => controls('window.PCG_ROAD_VIEW.show('+JSON.stringify(view)+');true');
  const hit = async id => {
    const observed=await game(`(() => {const e=document.getElementById(${JSON.stringify(id)});e.scrollIntoView({block:'center'});
      const rect=node=>node?.getBoundingClientRect().toJSON(),r=rect(e),label=e.type==='checkbox'?e.closest('label'):null,target=rect(label)||r,
        node=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2),actual=node?.closest('button,input,select'),body=document.getElementById('pc-body'),view=document.getElementById('pc-road-panel');
      return {ok:target.height>=32&&actual===e,disabled:e.disabled,rect:r,hitRect:target,actual:actual?.id||null,node:node?.id||node?.className?.baseVal||node?.className||null,tag:node?.tagName||null,
        labelHeight:label?getComputedStyle(label).minHeight:null,body:rect(body),scrollTop:body.scrollTop,scrollHeight:body.scrollHeight,page:view.dataset.view,actions:rect(document.getElementById('pc-road-task-actions'))};})()`);
    if(!observed.ok)console.log('路闪控件真实命中诊断',id,JSON.stringify(observed));
    return observed.ok;
  };
  const clickActual=async id=>{
    assert.ok(await hit(id),'真实控件点击区域 '+id);
    const r=await game('document.getElementById('+JSON.stringify(id)+').getBoundingClientRect().toJSON()');
    assert.equal(await game('document.getElementById('+JSON.stringify(id)+').disabled'),false,'不可点击禁用控件 '+id);
    for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:r.left+r.width/2,y:r.top+r.height/2,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1},session);
  };
  // 最近闪点文字本身是“看近点”入口。测试原生折叠必须点击独立的“详情”文字/图标。
  const setDisclosure=async (selector,open=true)=>{
    const current=await game('document.querySelector('+JSON.stringify(selector)+').open');
    if(current===open)return;
    const hit=await game(`(()=>{const d=document.querySelector(${JSON.stringify(selector)}),s=d.querySelector('summary'),h=s.querySelector('.pc-more,#pc-nearest-summary')||s;h.scrollIntoView({block:'center'});
      const rect=h.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2,e=document.elementFromPoint(x,y);
      return {x,y,ok:e?.closest('summary')===s&&!e.closest('button,#pc-status')&&(h===s||h.contains(e)),rect:rect.toJSON(),summary:s.getBoundingClientRect().toJSON(),node:e?.id||e?.className?.baseVal||e?.className||e?.tagName,tag:e?.tagName,open:d.open,page:document.getElementById('pc-road-panel').dataset.view};})()`);
    assert.ok(hit.ok,'真实详情摘要无冲突热点 '+selector+' '+JSON.stringify(hit));
    for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:hit.x,y:hit.y,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1},session);
    await delay(100);
    const observed=await game(`(()=>{const d=document.querySelector(${JSON.stringify(selector)}),e=document.elementFromPoint(${hit.x},${hit.y});return {open:d.open,page:document.getElementById('pc-road-panel').dataset.view,hit:e?.id||e?.className?.baseVal||e?.className||e?.tagName,focused:document.activeElement?.id||document.activeElement?.tagName,bodyScroll:document.getElementById('pc-body').scrollTop};})()`);
    console.log('原生运行详情点击',selector,JSON.stringify({before:hit,after:observed,expected:open}));
    assert.equal(observed.open,open,'原生详情真实展开/收起 '+selector+' '+JSON.stringify({before:hit,after:observed}));
  };
  const detailSnapshot=()=>game(`(()=>{const m=document.querySelector('.pc-metrics-details'),n=document.getElementById('pc-nearest-diagnostic'),p=document.getElementById('pc-road-detail'),r=document.getElementById('pc-road-panel'),s=m.querySelector('summary').getBoundingClientRect();
    return {metrics:m.open,nearest:n.open,detailVisible:!p.hidden&&!r.hidden,view:r.dataset.view,summary:s.toJSON(),sameMetrics:!window.__smokeMetrics||window.__smokeMetrics===m,sameNearest:!window.__smokeNearest||window.__smokeNearest===n};})()`);
  const startAutoDex=async()=>{await setDisclosure('#pc-road-auto-intent');await clickActual('pc-road-auto-recommend');};
  const prefOpen=group=>clickActual('pc-road-pref-'+group);const prefBack=()=>clickActual('pc-road-settings-close');
  const openTaskMenu=()=>clickActual('pc-road-task-more');
  // 首屏默认只有单搜索、当前任务及明确入口；全量列表与偏好各自独立。
  for(const [width,height] of [[1280,920],[560,850],[360,800],[320,640],[768,350]]) {
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},session);await delay(150);
    await roadView('home');
    const home=await game(`(()=>{const g=id=>document.getElementById(id),p=g('pc-road-home'),body=g('pc-body');
      return {search:!!p.querySelector('#pc-road-search'),count:p.querySelectorAll('input[type=search]').length,home:!p.hidden,all:g('pc-road-browser').hidden,settings:g('pc-road-settings-page').hidden,detail:g('pc-road-detail').hidden,conditional:['pc-road-query-random','pc-road-query-fruit','pc-road-query-save','pc-road-query-count-label'].every(id=>g(id).hidden),horizontal:body.scrollWidth<=body.clientWidth+1};})()`);
    assert.deepEqual(home,{search:true,count:1,home:true,all:true,settings:true,detail:true,conditional:true,horizontal:true},'路闪首页独立搜索 '+width);
    await setDisclosure('#pc-road-auto-intent');
    for(const id of ['pc-road-search','pc-road-find','pc-road-settings-open','pc-road-auto-recommend','pc-road-browse-all','pc-road-task-detail','pc-padding-mode'])assert.ok(await hit(id),'首页入口可达 '+id+' '+width);
    const taskShown=await game('!document.getElementById("pc-road-task-actions").hidden');
    if(taskShown){for(const id of ['pc-road-task-pause','pc-road-task-more','pc-road-task-change'])assert.ok(await hit(id),'运行任务操作可点击 '+id+' '+width);await openTaskMenu();assert.ok(await hit('pc-road-task-stop'),'直接取消的确认操作可点击');await clickActual('pc-road-task-keep');assert.equal(await game('document.getElementById("pc-road-task-menu").hidden'),true,'返回不执行取消');}
    await game('document.getElementById("pc-road-settings-open").click();true');
    for(const id of ['dex','route','fruit','interrupt','display','journal','help'])assert.ok(await hit('pc-road-pref-'+id),'偏好目录入口可达 '+id+' '+width);
    const menu=await game(`(()=>{const g=id=>document.getElementById(id),b=g('pc-road-settings-close'),body=g('pc-body');return {visible:!g('pc-road-settings-menu').hidden,trackHidden:g('pc-auto-track').getBoundingClientRect().height===0,returnLine:getComputedStyle(b).whiteSpace==='nowrap',fit:body.scrollWidth<=body.clientWidth+1};})()`);
    assert.deepEqual(menu,{visible:true,trackHidden:true,returnLine:true,fit:true},'独立设置目录不重复自动追踪开关且返回不折行');
    await prefOpen('dex');for(const id of ['pc-road-scope','pc-road-sort'])assert.ok(await hit(id),'真实下拉可达 '+id+' '+width);
    const sizes=await game(`(()=>{const a=document.getElementById('pc-road-scope').getBoundingClientRect(),b=document.getElementById('pc-road-sort').getBoundingClientRect();return {sameHeight:Math.abs(a.height-b.height)<1,sameTop:Math.abs(a.top-b.top)<1,height:a.height};})()`);
    assert.ok(sizes.sameHeight&&sizes.sameTop&&sizes.height>=36,'两个下拉同高 '+JSON.stringify(sizes));
    assert.deepEqual(await game('[...document.getElementById("pc-road-scope").options].map(o=>o.value)'),['bonus','missing','all']);
    await prefBack();assert.equal(await game('document.activeElement.id'),'pc-road-pref-dex','分类返回恢复焦点');await prefOpen('route');assert.ok(await hit('pc-padding-mode'));await prefBack();
    await game('document.getElementById("pc-body").scrollTop=0;true');const prefShot=await call('Page.captureScreenshot',{format:'png'},session);fs.writeFileSync(path.join(temp,'road-settings-'+width+'-'+height+'.png'),Buffer.from(prefShot.data,'base64'));
    await prefOpen('dex');
    await game('(()=>{const picker=document.getElementById("pc-road-group-switch");picker.value="route";picker.dispatchEvent(new Event("change"));return true;})()');
    assert.ok(await hit('pc-padding-mode'),'设置直接切换到赶路方式');
    await clickActual('pc-road-settings-done');
    assert.equal(await game('!document.getElementById("pc-road-home").hidden'),true,'完成直接回到原任务');
    await game('document.getElementById("pc-road-browse-all").click();true');
    for(const id of ['pc-road-browse-scope','pc-road-browse-sort','pc-road-rarity','pc-road-browse-search','pc-road-browse-find','pc-road-browse-clear','pc-road-prev','pc-road-next','pc-road-default'])assert.ok(await hit(id),'浏览入口可达 '+id+' '+width);
    const independent=await game(`(()=>{const g=id=>document.getElementById(id),s=g('pc-road-sort').value,q=g('pc-road-scope').value,t=g('pc-auto-track').checked;for(const [id,v] of [['pc-road-browse-sort','rarity'],['pc-road-browse-scope','all']]){g(id).value=v;g(id).dispatchEvent(new Event('change',{bubbles:true}));}return g('pc-road-sort').value===s&&g('pc-road-scope').value===q&&g('pc-auto-track').checked===t&&g('pc-road-browse-all').getAttribute('aria-selected')==='true';})()`);assert.equal(independent,true,'浏览偏好独立于自动追踪');
    await clickActual('pc-road-browser-back');await game('document.getElementById("pc-body").scrollTop=0;true');
    const shot=await call('Page.captureScreenshot',{format:'png'},session);fs.writeFileSync(path.join(temp,'road-home-'+width+'-'+height+'.png'),Buffer.from(shot.data,'base64'));
  }
  // 模拟125%桌面缩放后的CSS视口与设备像素密度，验证真实布局及点击。
  await call('Emulation.setDeviceMetricsOverride',{width:1024,height:736,deviceScaleFactor:1.25,mobile:false},session);await delay(150);
  await clickActual('pc-road-settings-open');await prefOpen('dex');
  assert.ok(await hit('pc-road-scope')&&await hit('pc-road-sort')&&await hit('pc-road-settings-close'),'125%等效视口下设置可操作');
  assert.equal(await game('document.getElementById("pc-body").scrollWidth<=document.getElementById("pc-body").clientWidth+1'),true);
  await prefBack();await prefBack();
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:920,deviceScaleFactor:1,mobile:false},session);await delay(150);
  await game('document.getElementById("pc-road-settings-open").click();true');await prefOpen('dex');await game('document.getElementById("pc-road-scope").focus();true');
  await call('Input.dispatchKeyEvent',{type:'keyDown',key:'End',code:'End',windowsVirtualKeyCode:35},session);
  await call('Input.dispatchKeyEvent',{type:'keyUp',key:'End',code:'End',windowsVirtualKeyCode:35},session);await delay(100);
  assert.equal(await game('document.getElementById("pc-road-scope").value'),'all','真实键盘选择全部闪光');assert.match(await game('document.getElementById("pc-road-pref-scope-explain").textContent'),/可重复追踪/);
  await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Home',code:'Home',windowsVirtualKeyCode:36},session);
  await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Home',code:'Home',windowsVirtualKeyCode:36},session);await delay(100);
  assert.equal(await game('document.getElementById("pc-road-scope").value'),'bonus','恢复默认候选范围');assert.match(await game('document.getElementById("pc-road-pref-scope-explain").textContent'),/补加成图鉴/);
  await prefBack();await prefBack();await game('document.getElementById("pc-road-browse-all").click();document.getElementById("pc-body").scrollTop=0;true');
  console.log('路闪目标首页、独立偏好与全部浏览入口、三档真实键盘操作通过。');
  const bounds = id => game(`document.getElementById("${id}").getBoundingClientRect().toJSON()`);
  const drag = async (id, dx, dy) => {
    const r = await bounds(id), x = r.left + r.width / 2, y = r.top + r.height / 2;
    for (const [type, a, b] of [['mousePressed', x, y], ['mouseMoved', x + dx, y + dy], ['mouseReleased', x + dx, y + dy]]) {
      await call('Input.dispatchMouseEvent', { type, x: a, y: b, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 }, session);
    }
    await delay(80);
    return bounds('pc-panel');
  };
  const original = await bounds('pc-panel'), dock = await bounds('pc-launcher');
  const font = await game('getComputedStyle(document.getElementById("pc-tab-road")).fontSize');
  const narrow = await drag('pc-panel-scale', 112, 0);
  assert.ok(Math.abs(narrow.width - (original.width - 112)) < 1 && Math.abs(narrow.height-original.height)<1 && Math.abs(narrow.right-original.right)<1);
  const small = await drag('pc-panel-scale', 0, -172);
  assert.ok(Math.abs(small.width - narrow.width)<1 && Math.abs(small.height - (narrow.height - 172))<1 && Math.abs(small.top-original.top)<1, JSON.stringify(small));
  assert.equal(await game('getComputedStyle(document.getElementById("pc-tab-road")).fontSize'),font);
  assert.equal(await game('document.getElementById("pc-panel").style.transform'),'');
  const moved = await drag('pc-panel-move', -230, 75);
  assert.ok(Math.abs(moved.left - small.left + 230) < 1 && Math.abs(moved.top - small.top - 75) < 1);
  assert.deepEqual(await bounds('pc-launcher'), dock);
  await game('document.getElementById("pc-close").click();document.getElementById("pc-launcher").click();true');
  assert.deepEqual(await bounds('pc-panel'), moved);
  const large = await drag('pc-panel-scale', -220, 100);
  assert.ok(large.width > small.width && large.bottom <= 920);
  await game('for(const id of ["pc-panel-scale","pc-panel-move"])document.getElementById(id).dispatchEvent(new MouseEvent("dblclick"));true');
  assert.deepEqual(await bounds('pc-panel'), original);
  const skyline=await controls(`(() => {
    const city=document.querySelector('#pc-header .pc-city'),header=document.getElementById('pc-header');
    const r=city.getBoundingClientRect(),hr=header.getBoundingClientRect(),style=getComputedStyle(city);
    const close=document.getElementById('pc-close'),cr=close.getBoundingClientRect();
    return {visible:r.width>0&&r.height>0&&style.display!=='none'&&Number(style.opacity)>=.8,
      static:style.pointerEvents==='none'&&getComputedStyle(city.querySelector('.pc-sweep')).animationName==='none',
      fits:r.left>=hr.left&&r.right<=hr.right&&r.bottom<=hr.bottom+1,
      hasSkyline:[...city.querySelectorAll('path')].some(p=>p.getAttribute('d').startsWith('M0 28V17h7v-5')),
      closeReachable:document.elementFromPoint(cr.left+cr.width/2,cr.top+cr.height/2)===close};
  })()`);
  assert.deepEqual(skyline,{visible:true,static:true,fits:true,hasSkyline:true,closeReachable:true},'桌面标题城市剪影可见且不挡操作');
  console.log('今日行动五种窗口尺寸：图标、标签、整卡入口与滚动验证通过；面板真实指针拖动、宽高独立拉伸、字号不变、重新展开与双击复位通过。');
  if(todayOnly)return;
  await game('document.getElementById("pc-tab-offline").click();document.getElementById("pc-boss-k-tab-offline")?.click();document.getElementById("pc-offline-tab-auto").click();true');
  const autoControl = await controls(`(() => {
    const box=document.getElementById('pc-offline-auto-v2'), label=box?.closest('label');
    const r=box?.getBoundingClientRect();
    return {type:box?.type, checked:box?.checked, bound:typeof box?.onchange==='function',
      styled:label?.classList.contains('pc-label'), width:r?.width, height:r?.height};
  })()`);
  assert.equal(autoControl.type, 'checkbox');
  assert.equal(autoControl.checked, false);
  assert.ok(autoControl.bound && autoControl.styled && autoControl.width > 0 && autoControl.width <= 32 && autoControl.height > 0,
    '全自动开关必须显示为已绑定事件的紧凑复选框：' + JSON.stringify(autoControl));
  // 只替换隔离副本的自动操作入口，验证标签点击与配置传递，不触发游戏操作。
  await controls(`window.__autoCalls=[];window.__originalAutoApi=window.PCG_OFFLINE_AUTO_V2_API;
    window.PCG_OFFLINE_AUTO_V2_API={setOn:async (value,prefs,scope)=>{window.__autoCalls.push(value);return {...prefs,on:value,scope};}};
    document.getElementById('pc-offline-auto-v2').closest('label').click();true`);
  await delay(100);
  assert.equal(await game('document.getElementById("pc-offline-auto-v2").checked'), true);
  assert.equal(await game('document.getElementById("pc-auto-state").textContent'), '已启用');
  assert.equal(await game('document.getElementById("pc-offline-auto-v2").nextElementSibling.textContent'), '停止自动抓取');
  assert.deepEqual(await controls('window.__autoCalls'), [true]);
  await delay(220);
  const onShot = await call('Page.captureScreenshot', { format:'png' }, session);
  fs.writeFileSync(path.join(temp, 'enabled.png'), Buffer.from(onShot.data, 'base64'));
  assert.equal(await game('document.querySelector("#pc-nav #pc-tab-offline").getAttribute("aria-selected")'), 'true');
  await game('document.getElementById("pc-offline-auto-v2").closest("label").click();true');
  await delay(100);
  assert.deepEqual(await controls('window.__autoCalls'), [true, false]);
  await controls(`window.PCG_OFFLINE_AUTO_V2_API=window.__originalAutoApi;
    delete window.__originalAutoApi;delete window.__autoCalls;
    document.getElementById('pc-offline-tab-manual').click();document.getElementById('pc-tab-road').click();true`);
  console.log('离线全自动复选框类型、尺寸、默认关闭及标签点击启停验证通过。');
  // 模拟已由原生规则判定的资格，验证目录不能补回未开放与未知项目。
  await controls(`window.__sweepOriginals={projection:window.PCG_NATIVE_NAVIGATION.legendProjection,engine:window.PCG_WASM_ENGINE};
    window.__sweepStates=[{id:1,foe:1,normal:true,chroma:false,state:'open'},
      {id:2,foe:2,normal:false,chroma:false,state:'closed'},
      {id:3,foe:3,normal:false,chroma:false,state:'wait'}];
    window.PCG_NATIVE_NAVIGATION.legendProjection=()=>({rows:window.__sweepStates,normal:window.__sweepStates.filter(x=>x.normal).length,chroma:0,normalUnknown:false,chromaUnknown:false});
    window.PCG_WASM_ENGINE={call:async()=>[1,2,3,4].map(id=>({zoneId:id,foeId:id,name:'测试神兽'+id,region:'hoenn',hasChroma:true}))};
    document.getElementById('pc-tab-offline').click();document.getElementById('pc-boss-k-tab-offline')?.click();document.getElementById('pc-offline-tab-auto').click();
    document.getElementById('pc-offline-parameters')?.querySelector('summary')?.click();document.getElementById('pc-offline-list-refresh').click();true`);
  await delay(150);
  assert.deepEqual(await game('[...document.querySelectorAll(".pc-sweep-chip")].map(e=>e.textContent)'), ['测试神兽1普通']);
  for (const width of [560, 360, 320]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height: 850, deviceScaleFactor: 1, mobile: false }, session);
    await delay(150);
    const fits = await game(`(() => {
      const view=document.getElementById('pc-offline-auto-view');
      const fields=[...view.querySelectorAll('input[type=number]')];
      const buttons=[...view.querySelectorAll('.pc-offline-catchable-head button,.pc-winrate-btn,.pc-auto-action button')];
      const list=document.getElementById('pc-offline-catchable-list'),action=document.getElementById('pc-offline-sweep');
      return {fits:view.scrollWidth<=view.clientWidth+1,inputs:fields.every(e=>e.getBoundingClientRect().height>=38&&e.getBoundingClientRect().width<=86),
        taps:buttons.every(e=>e.getBoundingClientRect().height>=36),
        priority:action.getBoundingClientRect().bottom<=list.getBoundingClientRect().top,
        listOverflow:getComputedStyle(list).overflowY};
    })()`);
    assert.ok(fits.fits && fits.inputs && fits.taps && fits.priority, '自动版紧凑输入、扫荡操作在列表前及触摸区域：' + JSON.stringify(fits));
    assert.equal(fits.listOverflow,width<=500?'visible':'auto','手机无嵌套扫荡列表滚动；PC长列表保留');
    await game('document.getElementById("pc-body").scrollTop=0;true');
    const screenshot = await call('Page.captureScreenshot', { format: 'png' }, session);
    fs.writeFileSync(path.join(temp, 'offline-redesign-' + width + '.png'), Buffer.from(screenshot.data, 'base64'));
  }
  await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 820, deviceScaleFactor: 1, mobile: false }, session);
  await game('document.getElementById("pc-offline-sweep-all").click();true');
  assert.match(await game('document.getElementById("pc-offline-sweep").textContent'), /已选 1/);
  await controls(`window.__sweepStates[0].normal=false;window.__sweepStates[0].state='closed';
    document.getElementById('pc-offline-list-refresh').click();true`);
  await delay(150);
  assert.equal(await game('document.querySelectorAll(".pc-sweep-chip").length'), 0);
  assert.equal(await game('document.getElementById("pc-offline-sweep").disabled'), true);
  await controls(`window.PCG_NATIVE_NAVIGATION.legendProjection=window.__sweepOriginals.projection;window.PCG_WASM_ENGINE=window.__sweepOriginals.engine;
    delete window.__sweepOriginals;delete window.__sweepStates;
    document.getElementById('pc-offline-tab-manual').click();document.getElementById('pc-tab-road').click();true`);
  console.log('神兽列表排除未开放、等待轮换和未知资格，窗口关闭后移除旧勾选与数量验证通过。');
  assert.deepEqual(await game('[...document.getElementById("pc-road-scope").options].map(option=>option.value)'), ['bonus','missing','all']);
  assert.deepEqual(await game('[...document.getElementById("pc-road-rarity").options].map(option=>option.textContent)'),
    ['全部', '常见', '少见', '稀有'], '稀有度菜单只保留四项');
  await roadView('browser');await game('document.getElementById("pc-body").scrollTop=0;document.getElementById("pc-list").scrollTop=0;true');
  for (const [width, height] of [[1280, 920], [560, 850], [1280, 820], [1280, 740], [360, 800], [390, 844], [320, 640], [768, 350]]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, session);
    await delay(150);
    const layout = await game(`(() => {
      const body=document.getElementById('pc-body'), road=document.getElementById('pc-road-panel');
      const list=document.getElementById('pc-list'), rows=[...list.querySelectorAll('.pc-candidate-peek>summary,.pc-row.active')].filter(e=>e.getClientRects().length);
      const r=list.getBoundingClientRect(), b=body.getBoundingClientRect();
      const first=rows[0]?.getBoundingClientRect();
      const roadDirect=!document.getElementById('pc-road-tabs')&&!road.hidden&&document.getElementById('pc-tab-road').getAttribute('aria-selected')==='true';
      const padding=document.getElementById('pc-padding-mode'),pr=padding.closest('label').getBoundingClientRect();
      return {height:r.height, visible:Math.max(0,Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)),
        roadDirect,paddingVisible:!!padding.closest('#pc-home-padding')&&!!pr.height&&document.querySelectorAll('#pc-padding-mode').length===1,
        ordered:['pc-road-current','pc-road-controls','pc-road-view-tabs','pc-road-browser','pc-road-auto-section'].map(id=>document.getElementById(id)).every((e,i,a)=>i===0||!!(a[i-1].compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING))&&document.querySelectorAll('#pc-track').length===1,commonVisible:['pc-road-rarity','pc-road-browse-search','pc-road-browse-find','pc-road-browse-clear','pc-road-prev','pc-road-next','pc-road-default'].every(id=>{const e=document.getElementById(id);return !e.closest('#pc-road-settings')&&e.getBoundingClientRect().height>0;}),
        row:first?.height, count:rows.length, overflow:road.scrollWidth>road.clientWidth,
        name:parseFloat(getComputedStyle(rows[0].querySelector('strong,.pc-row-name')).fontSize),
        controls:[...road.querySelectorAll('.pc-label')].filter(e=>e.getBoundingClientRect().height>0).every(e=>e.getBoundingClientRect().height>=32),
        bodyScroll:body.scrollHeight>body.clientHeight+1, listOverflow:getComputedStyle(list).overflowY,
        inline:document.getElementById('pc-panel').dataset.candidateInline==='true',
        tight:document.getElementById('pc-panel').clientWidth<=400,
        navRows:new Set([...document.querySelectorAll('#pc-nav button')].map(e=>e.offsetTop)).size};
    })()`);
    console.log('HUD空间', width, height, JSON.stringify(layout));
    if(width===560&&height>=820){const image=await call('Page.captureScreenshot',{format:'png'},session);fs.writeFileSync(path.join(temp,'road-six-sections-560.png'),Buffer.from(image.data,'base64'));}
    assert.ok(layout.count > 3, '需要实际渲染多条候选');
    assert.equal(layout.roadDirect,true,'路闪主标签直达追踪，不再出现重复二级标签');
    assert.equal(layout.overflow, false, '路闪页横向溢出');
    assert.equal(layout.paddingVisible, true, '自动垫步在浏览页共用唯一快捷控件');
    assert.equal(layout.commonVisible&&layout.ordered, true, '六区顺序、唯一目标、浏览筛选与前后闪点可操作');
    assert.ok(layout.name >= 17 && layout.controls, '字号和开关点击区域不能缩小');
    assert.equal(layout.navRows,1,'窄窗与常规面板均为五列单行');
    if (width > 500 && height > 700 && !layout.inline) {
      assert.ok(layout.visible >= 200, '桌面候选区域过小');
      assert.equal(layout.bodyScroll, false, '常规桌面只滚动候选');
    } else {
      assert.ok(layout.bodyScroll && layout.height >= 200 && layout.listOverflow === 'visible', '矮屏应能单正文滚动访问完整列表');
      await game('document.querySelector(".pc-candidates").scrollIntoView({block:"start"});true');
      const afterScroll = await game(`(() => {
        const box=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,height:r.height,width:r.width,display:s.display,flex:s.flex,overflowY:s.overflowY,paddingTop:s.paddingTop,paddingBottom:s.paddingBottom,gridTemplateColumns:s.gridTemplateColumns,gridRow:s.gridRow,scrollTop:e.scrollTop,scrollHeight:e.scrollHeight,clientHeight:e.clientHeight}};
        const list=box(document.getElementById('pc-list')),body=box(document.getElementById('pc-body'));
        return {visible:Math.min(list.bottom,body.bottom)-Math.max(list.top,body.top),body,list,candidate:box(document.querySelector('.pc-candidates')),overview:box(document.querySelector('.pc-road-overview')),title:box(document.querySelector('.pc-list-title')),notices:box(document.querySelector('.pc-candidate-notices')),header:box(document.getElementById('pc-header')),nav:box(document.getElementById('pc-nav')),navButton:box(document.querySelector('#pc-nav button'))};
      })()`);
      console.log('HUD矮屏滚动后',width,height,JSON.stringify(afterScroll));
      assert.ok(afterScroll.visible > 90, '矮屏列表不可达');
    }
    const scrollId = width <= 500 || height <= 700 || layout.inline ? 'pc-body' : 'pc-list';
    await game(`document.getElementById("${scrollId}").scrollTop=120;true`);
    const scroll = await game(`document.getElementById("${scrollId}").scrollTop`);
    await delay(1200);
    assert.equal(await game(`document.getElementById("${scrollId}").scrollTop`), scroll, '每秒重绘不能重置候选滚动');
    if (width <= 500) {
      const scrollers = await game(`(() => {
        const body=document.getElementById('pc-body'), list=document.getElementById('pc-list'), top=document.getElementById('pc-road-top');
        return {body:getComputedStyle(body).overflowY,list:getComputedStyle(list).overflowY,
          listInner:list.scrollHeight-list.clientHeight,bodyHorizontal:body.scrollWidth-body.clientWidth,
          button:getComputedStyle(top).display,hit:top.getBoundingClientRect().height};
      })()`);
      assert.ok(scrollers.body==='auto' && scrollers.list==='visible' && scrollers.listInner<=1 &&
        scrollers.bodyHorizontal<=1 && scrollers.button!=='none' && scrollers.hit>=40,
      '手机候选只滚正文，不抢手势或横向溢出：'+JSON.stringify(scrollers));
      await game('document.getElementById("pc-body").scrollTop=document.getElementById("pc-body").scrollHeight;true');
      const bottom = await game(`(() => {
        const body=document.getElementById('pc-body').getBoundingClientRect();
        const last=[...document.querySelectorAll('#pc-list .pc-candidate-peek>summary,#pc-list .pc-row.active')].filter(e=>e.getClientRects().length).at(-1).getBoundingClientRect();
        return {top:last.top,bottom:last.bottom,viewTop:body.top,viewBottom:body.bottom};
      })()`);
      assert.ok(bottom.bottom<=bottom.viewBottom+2 && bottom.bottom>bottom.viewTop && bottom.top<bottom.viewBottom,
        '手机正文可滑到真实候选末端：'+JSON.stringify(bottom));
      await game('document.getElementById("pc-road-top").click();true');
      assert.equal(await game('document.getElementById("pc-body").scrollTop'), 0, '回顶部按钮只滚正文');
      const groupId = await game(`document.querySelector('#pc-list details[data-form-group]')?.dataset.formGroup || ''`);
      if (groupId) {
        const selectedBefore = await game(`[...document.querySelectorAll('#pc-list .pc-row.active,#pc-pinned-target .pc-row.active')].map(e=>e.dataset.id)`);
        const group = await game(`(() => {const detail=[...document.querySelectorAll('#pc-list details[data-form-group]')].find(e=>e.dataset.formGroup===${JSON.stringify(groupId)});
          detail.open=false;detail.querySelector('summary').click();
          return {open:detail.open,summaryHeight:detail.querySelector('summary').getBoundingClientRect().height};
        })()`);
        assert.ok(group.open && group.summaryHeight>=40, '手机展开形态组必须提供独立、易触控入口');
        await delay(1200);
        const alternative = await game(`(() => {const detail=[...document.querySelectorAll('#pc-list details[data-form-group]')].find(e=>e.dataset.formGroup===${JSON.stringify(groupId)});
          const row=detail?.querySelector('.pc-candidate-peek>summary,.pc-row.active');if(!detail?.open||!row)return false;row.scrollIntoView({block:'center'});
          const r=row.getBoundingClientRect(),b=document.getElementById('pc-body').getBoundingClientRect();
          return r.height>0 && r.bottom>b.top && r.top<b.bottom;
        })()`);
        assert.ok(alternative, '展开其它实际形态后，须能在同一正文滚动到卡片');
        assert.deepEqual(await game(`[...document.querySelectorAll('#pc-list .pc-row.active,#pc-pinned-target .pc-row.active')].map(e=>e.dataset.id)`), selectedBefore, '打开形态组不可误选');
        await game(`[...document.querySelectorAll('#pc-list details[data-form-group]')].find(e=>e.dataset.formGroup===${JSON.stringify(groupId)}).open=false;
          document.getElementById('pc-body').scrollTop=0;true`);
      }
    } else {
      if (!layout.inline && height > 700) assert.equal(await game('getComputedStyle(document.getElementById("pc-road-top")).display'), 'none', '桌面候选独立滚动不显示回顶部按钮');
    }
    await game('document.getElementById("pc-list").scrollTop=0;document.getElementById("pc-body").scrollTop=0;true');
    const png = await call('Page.captureScreenshot', { format: 'png' }, session);
    fs.writeFileSync(path.join(temp, `hud-layout-${width}-${height}.png`), Buffer.from(png.data, 'base64'));
    if ((width === 1280 && height === 740) || width === 320) {
      await roadView('detail');
      // 用已打开的原生 details 建立几何与重绘回归初始状态；真实鼠标展开核对在后续独立运行详情。
      await game('document.querySelector(".pc-metrics-details").open=true;document.getElementById("pc-nearest-diagnostic").open=true;true');await delay(1200);
      const expanded=await game(`(()=>{const body=document.getElementById('pc-body'),d=document.getElementById('pc-nearest-details');d.scrollIntoView({block:'center'});const a=d.getBoundingClientRect(),b=body.getBoundingClientRect();return {both:document.querySelector('.pc-metrics-details').open&&document.getElementById('pc-nearest-diagnostic').open,bodyOverflow:getComputedStyle(body).overflowY,detailVisible:a.height>0&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top),detailOverflow:getComputedStyle(d).overflowY,detailInner:d.scrollHeight-d.clientHeight};})()`);
      assert.ok(expanded.both&&expanded.bodyOverflow==='auto'&&expanded.detailVisible,'独立运行详情完整可浏览 '+JSON.stringify(expanded));
      if(width<=500)assert.ok(expanded.detailOverflow==='visible'&&expanded.detailInner<=1,'手机诊断仍只用正文滚动');
      await game('document.getElementById("pc-road-detail-back").click();new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))));');
      await roadView('detail');const reopened=await detailSnapshot();
      assert.ok(reopened.detailVisible&&reopened.view==='detail'&&reopened.metrics&&reopened.nearest,'浏览返回运行详情保留用户两层展开 '+JSON.stringify(reopened));
      await game('document.getElementById("pc-road-detail-back").click();new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))));');
      await game('document.querySelector(".pc-candidates").scrollIntoView({block:"start"});true');
      const visibleExpanded=await game(`(()=>{const a=document.getElementById('pc-list').getBoundingClientRect(),b=document.getElementById('pc-body').getBoundingClientRect();return Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));})()`);
      assert.ok(visibleExpanded>90,'返回独立浏览后候选仍可完整滚动到达');
      if(width===1280&&!layout.inline)assert.equal(await game('getComputedStyle(document.getElementById("pc-body")).overflowY'),'hidden','返回浏览恢复独立候选滚动');
    }
  }
  // 从当前浏览列表选择一个已证明可执行的精确形态，只查询，不点击追踪。
  await call('Emulation.setDeviceMetricsOverride',{width:560,height:850,deviceScaleFactor:1,mobile:false},session);await delay(180);
  await roadView('browser');
  const exactTarget=await game(`(()=>{const rows=[...document.querySelectorAll('#pc-list .pc-row[data-outcome="catch"]:not([disabled]):not([data-fruit-plan]):not(.active)')];
    const r=rows.find(x=>!x.querySelector('.pc-row-family')&&![...x.querySelectorAll('.pc-probability')].some(e=>e.textContent.trim().startsWith('候选 ')));
    return r?{id:Number(r.dataset.id),name:r.querySelector('.pc-row-name-text').textContent}:null;})()`);
  assert.ok(exactTarget?.id&&exactTarget.name,'合成浏览夹具必须存在确定形态、非当前目标的可执行候选');
  const tracked=()=>game(`(()=>{const t=document.getElementById('pc-track');return {name:t.querySelector('.pc-track-heading strong')?.textContent||'',k:t.querySelector('.pc-mission-distance small')?.textContent||'',auto:document.getElementById('pc-auto-track').checked};})()`);
  const beforeExact=await tracked(),beforeNative=await game('localStorage.getItem("gachamon-save-v1")');
  await game(`(()=>{document.getElementById('pc-road-browser-back').click();const e=document.getElementById('pc-road-search');e.value='#'+${exactTarget.id};e.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('pc-road-find').click();return true;})()`);
  let exactReady=false;
  for(let i=0;i<40&&!exactReady;i++){await delay(250);exactReady=await game(`!!document.querySelector('#pc-road-target-results .pc-row[data-id="${exactTarget.id}"][data-outcome="catch"]:not([disabled]):not([data-fruit-plan]) .pc-row-start')`);}
  assert.ok(exactReady,'编号查询必须实际返回确定可执行方案：'+JSON.stringify(exactTarget)+'；'+await game('document.getElementById("pc-road-query-status").textContent'));
  await game(`document.querySelector('#pc-road-target-results .pc-quick-details>summary').click();true`);assert.deepEqual(await tracked(),beforeExact,'点行首只看详情，不应移交目标');await game(`document.querySelector('#pc-road-target-results .pc-quick-details>summary').click();true`);
  for(const [width,height] of [[560,850],[390,844],[320,640]]){
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},session);await delay(160);
    await game('document.getElementById("pc-body").scrollTop=0;true');await delay(80);
    const firstScreen=await game(`(()=>{const g=id=>document.getElementById(id),box=e=>e?.getBoundingClientRect().toJSON(),body=box(g('pc-body')),bar=g('pc-road-task-actions'),barBox=box(bar),row=document.querySelector('#pc-road-target-results .pc-row[data-id="${exactTarget.id}"][data-outcome="catch"]:not([disabled])'),
      visible=r=>r&&r.height>0&&r.top>=Math.max(body.top,bar.hidden?body.top:barBox.bottom)-2&&r.bottom<=body.bottom+2,
      card=row?.closest('.pc-quick-plan'),name=box(card?.querySelector('.pc-row-name-text')),cost=box(card?.querySelector('.pc-road-no-extra-fruit')),action=box(row?.querySelector('.pc-row-start')),qty=box(g('pc-road-query-count'));
      const hit=action&&document.elementFromPoint(action.left+action.width/2,action.top+action.height/2)?.closest('button')===row;
      return {atTop:g('pc-body').scrollTop===0,targetVisible:!!visible(name),costVisible:!!visible(cost),actionVisible:!!visible(action),actionHit:!!hit,quantityVisible:!!visible(qty),
        noOtherEntries:['pc-road-recent','pc-road-near-preview'].every(id=>getComputedStyle(g(id)).display==='none')&&getComputedStyle(document.querySelector('.pc-road-entry-grid')).display==='none',
        active:!g('pc-road-home').hidden&&g('pc-road-browser').hidden,body,bar:barBox,name,cost,action,qty};})()`);
    console.log('精确目标首屏',width,height,JSON.stringify(firstScreen));
    assert.deepEqual(await tracked(),beforeExact,'只查询和调整窗口不能更换当前目标');
    assert.equal(await game('localStorage.getItem("gachamon-save-v1")'),beforeNative,'只查询不可写入模拟原生游戏存档');
    const shot=await call('Page.captureScreenshot',{format:'png'},session);fs.writeFileSync(path.join(temp,'road-exact-first-'+width+'-'+height+'.png'),Buffer.from(shot.data,'base64'));
    for(const key of ['atTop','targetVisible','costVisible','actionVisible','actionHit','quantityVisible','noOtherEntries','active'])assert.equal(firstScreen[key],true,'首次查询无需滚动即可操作 '+key+' '+width+'×'+height+' '+JSON.stringify(firstScreen));
  }
  await clickActual('pc-road-browse-all');await clickActual('pc-road-browser-back');assert.equal(await game('document.getElementById("pc-road-search").value'),exactTarget.name);assert.ok(await game(`!!document.querySelector('#pc-road-target-results .pc-row[data-id="${exactTarget.id}"]')`),'同级预览保留查询方案');assert.deepEqual(await tracked(),beforeExact);assert.equal(await game('localStorage.getItem("gachamon-save-v1")'),beforeNative);
  await clickActual('pc-road-filter-clear');
  assert.equal(await game('document.getElementById("pc-road-recent").hidden'),true);
  await clickActual('pc-road-search');
  assert.equal(await game('document.querySelector("#pc-road-recent button").offsetHeight>0'),true,'点击空搜索框显示最近搜索');
  await game(`(()=>{const mode=document.getElementById('pc-padding-mode');mode.focus();mode.value='custom';mode.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
  await delay(150);
  const quick=await game(`(()=>{const g=id=>document.getElementById(id),m=g('pc-padding-mode'),c=g('pc-padding-cutoff'),box=g('pc-home-padding');
    return {hidden:g('pc-road-recent').hidden,unique:document.querySelectorAll('#pc-padding-mode').length,home:box.contains(m),
      inline:Math.abs(m.getBoundingClientRect().top-c.getBoundingClientRect().top)<1,chapter:g('pc-padding-chapter').offsetHeight>0,fit:box.scrollWidth<=box.clientWidth+1};})()`);
  const quickShot=await call('Page.captureScreenshot',{format:'png'},session);
  fs.writeFileSync(path.join(temp,'road-home-padding.png'),Buffer.from(quickShot.data,'base64'));
  assert.deepEqual(quick,{hidden:true,unique:1,home:true,inline:true,chapter:true,fit:true},'首页指定地图与刷法');
  await game(`(()=>{const m=document.getElementById('pc-padding-mode');m.value='off';m.dispatchEvent(new Event('change',{bubbles:true}));document.getElementById('pc-road-browse-all').click();return true;})()`);
  assert.deepEqual(await tracked(),beforeExact,'清空查询并返回全部闪点不改变原目标');
  assert.equal(await game('localStorage.getItem("gachamon-save-v1")'),beforeNative,'查询结束模拟原生存档不变');

  await require('./road-track-render-smoke.cjs')({ controls });

  // 用户反馈场景：560px面板，授权、风险、跨点浏览与果效说明同时存在。
  for (const [width,height] of [[1280,920],[560,850],[1280,560],[390,700]]) {
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},session);
    await delay(150);
    const stressed = await controls(`(() => {
      const get=id=>document.getElementById(id), body=get('pc-body'), list=get('pc-list');
      const old=[get('pc-extra-fruit').hidden,get('pc-arrival-risk').textContent,get('pc-road-browse-status').textContent,get('pc-preview').innerHTML,get('pc-track').innerHTML,get('pc-status').innerHTML,get('pc-nearest-summary').textContent];
      window.PCG_ROAD_VIEW.show('browser');get('pc-track').innerHTML=window.PCG_HUD_UI.tracking({name:'花蓓蓓（黄花）',state:'deferred',remaining:651,K:143340,message:'目标暂存，临近时复核天气与路线。'});
      get('pc-status').innerHTML=window.PCG_HUD_UI.status({base:142689,gap:651,targetK:143340,phase:'day',nearestGap:651});
      get('pc-nearest-summary').textContent='最近闪点诊断 · 存在可捕获候选';
      get('pc-extra-fruit').hidden=false;
      get('pc-arrival-risk').textContent='天气或时段可能变化，临近目标重新复核';
      get('pc-road-browse-status').textContent='查看 K 123456 · 剩余 1700 场（仅查看） · 可用 35 点 · 扫描至 K 234567';
      get('pc-preview').innerHTML=window.PCG_HUD_UI.berryPreview([],false);
      window.PCG_ROAD_VIEW.show('browser');body.scrollTop=0;list.scrollTop=0;
      const b=body.getBoundingClientRect(), r=list.getBoundingClientRect(), desktop=${width}>500&&${height}>=850;
      const complete=[...list.querySelectorAll('.pc-candidate-peek>summary,.pc-row.active')].filter(e=>e.getClientRects().length).filter(e=>{const a=e.getBoundingClientRect();return a.top>=Math.max(b.top,r.top)-1&&a.bottom<=Math.min(b.bottom,r.bottom)+1}).length;
      const browserControls=['pc-road-rarity','pc-road-browse-search','pc-road-browse-find','pc-road-browse-clear','pc-road-prev','pc-road-next','pc-road-default'].every(id=>get(id).getBoundingClientRect().height>0),scroll=getComputedStyle(body).overflowY,listScroll=getComputedStyle(list).overflowY;
      const horizontal=body.scrollWidth<=body.clientWidth+1;
      window.PCG_ROAD_VIEW.show('home');get('pc-track').innerHTML=window.PCG_HUD_UI.tracking({name:'花蓓蓓（黄花）',state:'deferred',remaining:651,K:143340,message:'目标暂存，临近时复核天气与路线。'});
      const box=s=>document.querySelector(s).getBoundingClientRect(), name=box('.pc-track-heading strong'), state=box('.pc-track-state'),counter=box('.pc-mission-count'),k=box('.pc-mission-distance small');
      const stacked=state.top>=name.bottom-1&&k.height===0&&counter.left>=name.right-1,background=getComputedStyle(document.querySelector('.pc-track-heading')).backgroundColor==='rgba(0, 0, 0, 0)'&&getComputedStyle(document.querySelector('.pc-track-heading')).backgroundImage==='none';
      window.PCG_ROAD_VIEW.show('detail');
      const nearestLabel=box('.pc-next > span:first-child'),nearestValue=box('.pc-next strong'),nearestOneLine=Math.abs((nearestLabel.top+nearestLabel.bottom)/2-(nearestValue.top+nearestValue.bottom)/2)<8;
      window.PCG_ROAD_VIEW.show('home');window.PCG_ROAD_VIEW.show('settings');
      // 设置改为真实分类子页：仍逐一验证原控件可见，不再错误要求四项同屏。
      const settingBoxes={};for(const [group,ids] of [['dex',['pc-road-scope','pc-road-sort']],['fruit',['pc-target-capture','pc-target-shiny']]]){
        get('pc-road-pref-'+group).click();for(const id of ids){const e=get(id),r=e.getBoundingClientRect();settingBoxes[id]={visible:r.height>0&&r.width>0,rect:r.toJSON(),groupVisible:!get('pc-road-pref-'+group+'-page').hidden};}
        get('pc-road-settings-close').click();
      }
      const settingsControls=Object.values(settingBoxes).every(x=>x.visible&&x.groupVisible);
      window.PCG_ROAD_VIEW.show('browser');
      const result={stacked,nearestOneLine,background,complete,visible:Math.max(0,Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top)),scroll,listScroll,controls:browserControls&&settingsControls,browserControls,settingBoxes,horizontal,desktop};
      get('pc-extra-fruit').hidden=old[0];get('pc-arrival-risk').textContent=old[1];get('pc-road-browse-status').textContent=old[2];get('pc-preview').innerHTML=old[3];get('pc-track').innerHTML=old[4];get('pc-status').innerHTML=old[5];get('pc-nearest-summary').textContent=old[6];
      return result;
    })()`);
    assert.ok(stressed.controls&&stressed.horizontal&&stressed.stacked&&stressed.background,'追踪/闪点分层，诊断收起且筛选与授权可用：'+JSON.stringify(stressed));
    if(stressed.desktop) assert.ok(stressed.nearestOneLine,'常规桌面最近闪点完整同一行：'+JSON.stringify(stressed));
    if(stressed.desktop) assert.ok(stressed.complete>=2&&stressed.visible>=200,'桌面候选至少两张完整可见：'+JSON.stringify(stressed));
    else assert.ok(stressed.scroll==='auto'&&stressed.listScroll==='visible','矮窗仅正文滚动：'+JSON.stringify(stressed));
  }
  // 实际触摸事件：从非选中卡片开始滑动，浏览器自然取消按钮点击且正文滚动。
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false }, session);
  await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 }, session);
  try {
    await delay(180);
    const start = await game(`(() => {
      const body=document.getElementById('pc-body');
      const row=[...document.querySelectorAll('#pc-list .pc-candidate-peek>summary')].find(e=>e.getClientRects().length);
      row.scrollIntoView({block:'center'});
      const b=body.getBoundingClientRect(), r=row.getBoundingClientRect();
      const header=document.querySelector('.pc-list-title').getBoundingClientRect();
      let y=(Math.max(b.top,header.bottom,r.top)+Math.min(b.bottom,r.bottom))/2;
      const max=body.scrollHeight-body.clientHeight, down=max-body.scrollTop;
      let delta=down>=90&&y-b.top>=110?-90:90;
      if(delta>0&&!(body.scrollTop>=90&&b.bottom-y>=110)) delta=-Math.min(90,down,y-b.top-10);
      return {x:r.left+r.width/2,y,delta,scroll:body.scrollTop,
        id:[...document.querySelectorAll('#pc-list .pc-row.active,#pc-pinned-target .pc-row.active')].map(e=>e.dataset.id)};
    })()`);
    assert.ok(Math.abs(start.delta)>=50, '需要足够的正文滑动空间：'+JSON.stringify(start));
    const point = y => [{ x: Math.round(start.x), y: Math.round(y), id: 1 }];
    await call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(start.y) }, session);
    for (let step=1;step<=5;step++) {
      await delay(35);
      await call('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(start.y+start.delta*step/5) }, session);
    }
    await call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, session);
    await delay(400);
    const after = await game(`(() => ({scroll:document.getElementById('pc-body').scrollTop,
      id:[...document.querySelectorAll('#pc-list .pc-row.active,#pc-pinned-target .pc-row.active')].map(e=>e.dataset.id)}))()`);
    assert.ok(Math.abs(after.scroll-start.scroll)>=20, '真实触摸滑动必须移动正文');
    assert.deepEqual(after.id,start.id,'滑动不能误选候选精灵');
    await game('document.getElementById("pc-body").scrollTop=0;true');
  } finally {
    await call('Emulation.setTouchEmulationEnabled', { enabled: false }, session);
  }
  await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 820, deviceScaleFactor: 1, mobile: false }, session);
  await delay(180); // 等待可视区域resize的rAF完成，不能读到上一矮屏的中间布局。
  await roadView('browser');
  assert.equal(await game('document.getElementById("pc-padding-mode").value'),'off');
  assert.equal(await game('document.getElementById("pc-padding-fields").hidden'),true);
  // 新版不再展示旧总开关。通过实际运行页继续，若未有目标则明确启动自动补图鉴。
  if(!await game('document.getElementById("pc-auto-track").checked')){
    if(await game('!document.getElementById("pc-road-task-actions").hidden&&!document.getElementById("pc-road-task-pause").disabled'))await clickActual('pc-road-task-pause');
    else {await roadView('home');await startAutoDex();await roadView('browser');}
  }
  assert.equal(await game('document.getElementById("pc-auto-track").checked'),true,'由实际运行入口启动测试任务');
  const listHeight=await game('document.getElementById("pc-list").clientHeight');
  const scrollBefore=await game('document.getElementById("pc-list").scrollTop=110;document.getElementById("pc-list").scrollTop');
  assert.equal(await game('document.querySelector(".pc-brand-caption").textContent'),'作者 清明上河笑');
  await game('document.getElementById("pc-body").scrollTop=0;document.getElementById("pc-road-browser-settings").click();true');
  await prefOpen('fruit');await clickActual('pc-track-berry');await clickActual('pc-target-capture');await clickActual('pc-target-shiny');
  assert.equal(await game('document.getElementById("pc-extra-fruit").hidden'),false);
  await clickActual('pc-track-berry');
  assert.equal(await game('document.getElementById("pc-extra-fruit").hidden&&!document.getElementById("pc-target-capture").checked&&!document.getElementById("pc-target-shiny").checked'),true);
  await prefBack();await prefOpen('route');
  const modeChange=mode=>game(`(()=>{const el=document.getElementById('pc-padding-mode');el.value='${mode}';el.dispatchEvent(new Event('change'));return true})()`);
  await modeChange('custom');
  assert.equal(await game('document.getElementById("pc-padding-chapter-field").hidden'),false);
  const selectedChapter=await game(`(()=>{const s=document.getElementById('pc-padding-chapter'),o=[...s.options].find(o=>Number(o.value)>=0&&!o.disabled);s.value=o.value;s.dispatchEvent(new Event('change',{bubbles:true}));return o.value})()`);
  await delay(1200);
  assert.equal(await game('document.getElementById("pc-padding-fields").hidden'),false);
  assert.equal(await game('document.getElementById("pc-padding-chapter").value'),selectedChapter);
  for(const width of [320,560]){
    await call('Emulation.setDeviceMetricsOverride',{width,height:640,deviceScaleFactor:1,mobile:false},session);await delay(150);
    assert.ok(await hit('pc-padding-chapter'),'指定地图在窄屏可点击');
    const fields=await game(`(()=>{const f=document.querySelector('.pc-padding-fields'),r=f.getBoundingClientRect();return {width:r.width,left:r.left,right:r.right,viewport:innerWidth,scroll:f.scrollWidth,client:f.clientWidth}})()`);
    assert.ok(fields.width>200&&fields.left>=0&&fields.right<=fields.viewport&&fields.scroll<=fields.client+1,'指定地图不横向溢出');
  }
  await modeChange('giant');await modeChange('custom');
  assert.equal(await game('document.getElementById("pc-padding-chapter").value'),selectedChapter,'巨人模式不覆盖指定地图');
  await modeChange('speed');
  assert.equal(await game('document.getElementById("pc-padding-fields").hidden'),false);
  assert.match(await game('document.getElementById("pc-padding-tip").textContent'),/实测比较/);
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:820,deviceScaleFactor:1,mobile:false},session);await delay(150);
  await prefBack();await prefBack();
  assert.ok(await game('document.getElementById("pc-list").clientHeight')>=listHeight-65,'独立设置返回后不挤占候选');
  const restoredOffset=await game(`(()=>{const list=document.getElementById('pc-list');
    return getComputedStyle(list).overflowY==='visible'?document.getElementById('pc-body').scrollTop:list.scrollTop;})()`);
  assert.equal(restoredOffset,scrollBefore,'返回偏好保留候选滚动位置，包括切换为正文滚动');
  for(const [width,height] of [[1280,720],[1280,900],[320,640],[390,844],[560,540],[1280,480]]) {
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},session);await delay(150);
    await game('document.getElementById("pc-road-browser-settings").click();true');
    await prefOpen('interrupt');assert.ok(await hit('pc-auto-reselect'),'独立中断设置操作命中 '+width);
    if(width===1280&&height===720){
      const before=await game('document.getElementById("pc-auto-reselect").checked');
      await clickActual('pc-auto-reselect');assert.equal(await game('document.getElementById("pc-auto-reselect").checked'),!before,'真实鼠标启停中断自动重选');
      await clickActual('pc-auto-reselect');assert.equal(await game('document.getElementById("pc-auto-reselect").checked'),before,'真实反切恢复原设置');
    }
    await prefBack();await prefOpen('display');for(const id of ['pc-show-all','pc-show-details'])assert.ok(await hit(id),'独立显示控件 '+id+' '+width);await prefBack();await prefOpen('route');
    for(const id of ['pc-padding-mode','pc-padding-cutoff'])assert.ok(await hit(id),'独立赶路控件 '+id+' '+width);await prefBack();await prefOpen('fruit');
    assert.ok(await hit('pc-track-berry'),'独立用果 '+width);
    const settingsFit=await game(`(()=>{const c=document.querySelector('.pc-settings-body'),body=document.getElementById('pc-body');return {position:getComputedStyle(c).position,overflow:getComputedStyle(c).overflowY,body:getComputedStyle(body).overflowY,fit:c.scrollWidth<=c.clientWidth+1}})()`);
    assert.deepEqual(settingsFit,{position:'static',overflow:'visible',body:'auto',fit:true},'全尺寸独立偏好只正文滚动');
    await clickActual('pc-track-berry');for(const id of ['pc-target-capture','pc-target-shiny'])assert.ok(await hit(id),'额外授权可点 '+id);
    await clickActual('pc-track-berry');await prefBack();await prefOpen('help');
    await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27},session);
    await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27},session);
    assert.equal(await game('!document.getElementById("pc-road-settings-page").hidden&&!document.querySelector(".pc-help").open'),true,'Esc返回当前设置');
    await game('document.getElementById("pc-road-settings-close").click();true');
    assert.equal(await game('document.activeElement.id'),'pc-road-browser-settings','返回恢复原入口焦点');
    await roadView('home');await game('document.getElementById("pc-road-task-detail").click();true');await delay(100);
    for(const id of ['pc-speed-test','pc-speed-clear'])assert.ok(await hit(id),'运行详情测速按钮可达 '+id);
    const runFit=await game(`(()=>{const c=document.querySelector('.pc-run-info'),body=document.getElementById('pc-body');return {position:getComputedStyle(c).position,overflow:getComputedStyle(c).overflowY,body:getComputedStyle(body).overflowY,fit:c.scrollWidth<=c.clientWidth+1,order:document.getElementById('pc-speed-test').getBoundingClientRect().top<document.getElementById('pc-padding-status').getBoundingClientRect().top};})()`);
    assert.deepEqual(runFit,{position:'static',overflow:'visible',body:'auto',fit:true,order:true},'全尺寸运行详情正文单滚且测速先于诊断');
    await clickActual('pc-road-run-close');
    assert.deepEqual(await game('({home:document.getElementById("pc-road-panel").dataset.view==="home"&&document.getElementById("pc-road-detail").hidden,open:document.getElementById("pc-padding-options").open,focus:document.activeElement.id})'),{home:true,open:false,focus:'pc-road-task-detail'},'关闭运行详情一次返回首页并恢复焦点');
    await game('document.getElementById("pc-road-browse-all").click();true');
  }
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false},session);await delay(150);
  await roadView('home');await game('document.getElementById("pc-road-task-detail").click();document.querySelector(".pc-run-diagnostic").open=true;true');
  const frames='new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))';
  await game(frames);
  await game('document.getElementById("pc-padding-diagnostic").textContent="合成诊断：节点草段与交接原因。".repeat(150);'+frames);
  const longRun=await game(`(()=>{const body=document.getElementById('pc-body'),c=document.querySelector('.pc-run-info'),d=document.getElementById('pc-padding-diagnostic');d.scrollIntoView({block:'end'});const b=body.getBoundingClientRect(),r=d.getBoundingClientRect();return {overflow:getComputedStyle(c).overflowY,body:getComputedStyle(body).overflowY,last:r.bottom<=b.bottom+2&&r.bottom>b.top,scroll:body.scrollHeight>body.clientHeight};})()`);
  assert.deepEqual(longRun,{overflow:'visible',body:'auto',last:true,scroll:true},'长诊断正文可阅读至末尾');
  await game('document.getElementById("pc-road-detail-back").click();document.getElementById("pc-road-browse-all").click();true');
  await clickActual('pc-road-browser-settings');await prefOpen('route');await modeChange('off');
  assert.equal(await game('document.getElementById("pc-padding-options").hidden'),true);
  assert.equal(await game('document.getElementById("pc-padding-cutoff-field").getBoundingClientRect().height'),0,'关闭后隐藏刷法');
  assert.equal(await game('document.getElementById("pc-padding-chapter-field").getBoundingClientRect().height'),0,'关闭后隐藏地图');
  await prefBack();await prefBack();if(await game('document.getElementById("pc-auto-track").checked'))await clickActual('pc-road-task-pause');
  assert.equal(await game('document.getElementById("pc-auto-track").checked'),false,'实际暂停保留测试目标');await game('document.getElementById("pc-body").scrollTop=0;true');
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:820,deviceScaleFactor:1,mobile:false},session);
  console.log('独立偏好、真实测速入口、窄屏和长诊断、垫步实际行为验证通过。');
  const selected = await game('document.querySelector("#pc-list .pc-row.active")?.dataset.id');
  const searchName = await game('document.querySelector("#pc-list .pc-row:not(.active) .pc-row-name").textContent');
  const searchIds = await game('(()=>{const rows=[...document.querySelectorAll("#pc-list .pc-row:not(.active)")];const name=rows[0].querySelector(".pc-row-name").textContent;return rows.filter(e=>e.querySelector(".pc-row-name").textContent.includes(name)).map(e=>e.dataset.id)})()');
  await game(`(() => {const input=document.getElementById('pc-road-browse-search');input.focus();input.value=${JSON.stringify(searchName)};input.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
  assert.equal(await game('document.activeElement.id'), 'pc-road-browse-search');
  assert.deepEqual(await game('[...document.querySelectorAll("#pc-list .pc-row:not(.active)")].map(e=>e.dataset.id)'), searchIds);
  await game(`(() => {const select=document.getElementById('pc-road-rarity');select.value='rare';select.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  assert.equal(await game('document.querySelectorAll("#pc-list .pc-row:not(.active)").length'), 0);
  assert.equal(await game('document.querySelector("#pc-list .pc-row.active")?.dataset.id'), selected);
  await delay(1200);
  assert.equal(await game('document.getElementById("pc-road-browse-search").value'), searchName);
  await game('document.getElementById("pc-road-browse-clear").click();true');
  assert.equal(await game('document.getElementById("pc-road-browse-search").value'), '');
  assert.equal(await game('document.getElementById("pc-road-rarity").value'), 'all');
  assert.ok(await game('document.querySelectorAll("#pc-list .pc-row").length > 3'));
  console.log('名称搜索、稀有度组合、定时刷新保留筛选、固定追踪及一键重置验证通过。');
  // 只改变合成 DOM 中的说明，确保长暂停原因可读且独立候选仍然可达。
  await roadView('home');
  await game(`(() => {const p=document.querySelector('.pc-track-card p');p.textContent='暂停原因：路线条件已变化，请确认天气、时段和实际加成。'.repeat(20);
    p.scrollTop=p.scrollHeight;return true})()`);
  const paused = await controls(`(() => {const p=document.querySelector('.pc-track-card p'), list=document.getElementById('pc-list');
    const result={scroll:p.scrollTop>0,bounded:p.clientHeight<=68};window.PCG_ROAD_VIEW.show('browser');return {...result,list:list.clientHeight}})()`);
  assert.ok(paused.scroll && paused.bounded && paused.list > 230, '长暂停说明需可滚动且保留列表空间');
  console.log('候选扩容、字号、开关点击区域、重绘保留滚动与长暂停说明验证通过。');
  await roadView('settings');await prefOpen('interrupt');
  const delayHeight = () => game('document.querySelector(".pc-reselect-delay").offsetHeight');
  assert.equal(await delayHeight(), 0);
  await clickActual('pc-auto-reselect');
  assert.ok(await delayHeight() > 0);
  await clickActual('pc-auto-reselect');
  const settingsShot = await call('Page.captureScreenshot', { format:'png' }, session);
  fs.writeFileSync(path.join(temp, 'mode-settings.png'), Buffer.from(settingsShot.data,'base64'));
  await prefBack();await prefOpen('journal');
  await delay(1200);
  const journal = await game('({count:document.querySelectorAll("#pc-road-journal li").length,export:!!document.querySelector("[data-journal=export]"),capture:document.getElementById("pc-target-capture").checked,shiny:document.getElementById("pc-target-shiny").checked})');
  assert.ok(journal.count > 0 && journal.export && !journal.capture && !journal.shiny, '日志记录与独立果子授权默认关闭');
  await prefBack();await prefBack();
  await controls(`(() => {
    window.__viewportDescriptor=Object.getOwnPropertyDescriptor(window,'visualViewport');
    const listeners={};window.__testViewport={width:240,height:310,offsetLeft:30,offsetTop:180,addEventListener:(event,fn)=>listeners[event]=fn};
    Object.defineProperty(window,'visualViewport',{configurable:true,value:window.__testViewport});
    window.dispatchEvent(new Event('resize'));return true;
  })()`);
  await delay(120);
  const mobileView = await game(`(() => {const p=document.getElementById('pc-panel').getBoundingClientRect();
    return {left:p.left,top:p.top,right:p.right,bottom:p.bottom,short:document.getElementById('pc-hud').dataset.shortViewport};})()`);
  assert.ok(mobileView.left>=30 && mobileView.top>=180 && mobileView.right<=271 && mobileView.bottom<=491, '可视区域偏移与软键盘：'+JSON.stringify(mobileView));
  assert.equal(mobileView.short,'true');
  await controls(`if(window.__viewportDescriptor)Object.defineProperty(window,'visualViewport',window.__viewportDescriptor);else delete window.visualViewport;
    delete window.__testViewport;delete window.__viewportDescriptor;window.dispatchEvent(new Event('resize'));true`);
  console.log('本地追踪记录、独立树果授权及软键盘/缩放偏移可视区域验证通过。');
  // 三页统一主题需在真实级联中核对前景/背景，不能只校验颜色常量。
  const appearance = async () => game(`(() => {
    const rgb = s => (s.match(/[\\d.]+/g)||[]).map(Number);
    const luminance = c => c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
    const background = e => {
      const layers=[];for(let p=e;p;p=p.parentElement)layers.push(rgb(getComputedStyle(p).backgroundColor));
      return layers.reverse().reduce((base,c)=>base.map((v,i)=>c[i]*(c[3]??1)+v*(1-(c[3]??1))),[255,255,255]);
    };
    const failures=[];
    for(const e of document.querySelectorAll('#pc-panel *')) {
      if(!e.getClientRects().length||e.closest('svg')||e.closest('button:disabled')||!Array.from(e.childNodes).some(n=>n.nodeType===3&&n.textContent.trim()))continue;
      const style=getComputedStyle(e);if(style.visibility==='hidden')continue;
      const fg=rgb(style.color), bg=background(e), a=luminance(fg), b=luminance(bg);
      const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      if(ratio<4.5)failures.push({element:e.id||e.className,text:e.textContent.trim().slice(0,32),ratio:Math.round(ratio*100)/100,fg:style.color,bg});
    }
    const panel=document.getElementById('pc-panel');
    return {failures,overflow:panel.scrollWidth>panel.clientWidth+1};
  })()`);
  // 只补充隔离页面中的合成库存，最后恢复原始夹具，不触发续吃。
  await game(`window.__terminalRaw=localStorage.getItem('gachamon-save-v1');
    (()=>{const save=JSON.parse(window.__terminalRaw);save.items={'starf-berry':3,'golden-razz-berry':5,'pinap-berry':2};
    save.buffs={shiny:{key:'starf-berry',until:Date.now()+3600000}};
    localStorage.setItem('gachamon-save-v1',JSON.stringify(save));})();true`);
  await delay(1200);
  for (const width of [560, 320]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height: 850, deviceScaleFactor: 1, mobile: false }, session);
    await delay(150);
    for (const tab of ['road', 'berry', 'offline']) {
      const pathIds=tab==='berry'?['pc-tab-growth','pc-growth-berry']:['pc-tab-'+tab];
      await game(pathIds.map(id=>'document.getElementById("'+id+'").click();').join('')+'document.getElementById("pc-body").scrollTop=0;true');
      await delay(100);
      if (tab === 'offline') await game('document.getElementById("pc-boss-k-tab-offline")?.click();document.getElementById("pc-offline-tab-auto").click();true');
      if(tab==='berry'){
        const nav=await game(`(()=>{const road=document.getElementById('pc-road-panel'),berry=document.getElementById('pc-berry-panel'),growth=document.getElementById('pc-growth-panel'),main=document.getElementById('pc-tab-growth'),open=document.getElementById('pc-growth-berry'),back=document.getElementById('pc-tab-road'),control=document.getElementById('pc-auto-track'),before=control.checked;
          const tabs=growth.querySelector('.pc-growth-tabs'),buttons=[...tabs.querySelectorAll('button')],selected=()=>open.getAttribute('aria-selected')==='true';
          const order=buttons.map(b=>b.id).join(',')==='pc-growth-nursery,pc-growth-candy,pc-growth-nature,pc-growth-berry,pc-growth-ranking',oneRow=new Set(buttons.map(b=>b.offsetTop)).size===1;
          const first=road.hidden&&!berry.hidden&&!growth.hidden&&selected()&&main.getAttribute('aria-selected')==='true';back.click();
          const returned=!road.hidden&&growth.hidden&&control.checked===before;main.click();open.click();return {first,returned,restored:road.hidden&&!berry.hidden&&!growth.hidden&&selected()&&control.checked===before,order,oneRow};})()`);
        assert.deepEqual(nav,{first:true,returned:true,restored:true,order:true,oneRow:true},'果子在实力榜前、返回与路闪开关保持，子导航单行');
      }
      const look = await appearance();
      if (tab === 'berry' && width <= 500) {
        const touchLayout = await game(`(() => {
          const body=document.getElementById('pc-body'),list=document.getElementById('pc-berry-list'),footer=document.querySelector('.pc-berry-footer');
          body.scrollTop=body.scrollHeight;
          const f=footer.getBoundingClientRect(),b=body.getBoundingClientRect(),pause=document.getElementById('pc-berry-stop'),p=pause.getBoundingClientRect();
          const within=f.bottom<=b.bottom+2&&f.top>=b.top-2;
          return {body:getComputedStyle(body).overflowY,list:getComputedStyle(list).overflowY,within,
            clickable:document.elementFromPoint(p.left+p.width/2,p.top+p.height/2)===pause};
        })()`);
        assert.deepEqual(touchLayout,{body:'auto',list:'visible',within:true,clickable:true},'手机果子单正文滚动，列表顶端暂停操作常驻可达');
      }
      assert.equal(look.overflow, false, tab + '页面不应横向溢出');
      assert.deepEqual(look.failures, [], tab + '正文对比度须达到4.5:1：' + JSON.stringify(look.failures));
      const png = await call('Page.captureScreenshot', { format: 'png' }, session);
      fs.writeFileSync(path.join(temp, 'terminal-' + tab + '-' + width + '.png'), Buffer.from(png.data, 'base64'));
    }
  }
  // 超矮窗口：真实点击命中二级导航及果子暂停按钮，正文滚动时养成页签仍固定，不占列表内部高度。
  await call('Emulation.setDeviceMetricsOverride',{width:768,height:350,deviceScaleFactor:1,mobile:false},session);
  await game('document.getElementById("pc-tab-growth").click();document.getElementById("pc-growth-berry").click();true');
  await delay(120);
  const shortFruit=await game(`(()=>{const tabs=document.querySelector('#pc-growth-panel>.pc-growth-tabs'),body=document.getElementById('pc-body'),button=document.getElementById('pc-growth-berry'),r=tabs.getBoundingClientRect();
    body.scrollTop=body.scrollHeight;
    const after=tabs.getBoundingClientRect(),s=button.getBoundingClientRect(),pause=document.getElementById('pc-berry-stop'),p=pause.getBoundingClientRect(),b=body.getBoundingClientRect();
    return {visible:!tabs.hidden&&r.height>=36&&Math.abs(r.top-after.top)<1,reachable:document.elementFromPoint(s.left+s.width/2,s.top+s.height/2)?.closest('button')===button,
      scroll:body.scrollHeight>body.clientHeight,pause:p.top>=b.top-2&&p.bottom<=b.bottom+2&&document.elementFromPoint(p.left+p.width/2,p.top+p.height/2)?.closest('button')===pause};})()`);
  assert.deepEqual(shortFruit,{visible:true,reachable:true,scroll:true,pause:true},'超矮果子页固定二级导航与暂停常驻');
  await call('Emulation.setDeviceMetricsOverride',{width:320,height:850,deviceScaleFactor:1,mobile:false},session);await delay(120);
  // 样式应依赖稳定页签和用户控件，而非每秒更新的候选/计时器。
  await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]},session);
  await game('document.getElementById("pc-tab-today").click();true');
  const quiet=await game(`(() => {
    const read=s=>getComputedStyle(document.querySelector(s));
    const tab=read('#pc-tab-today'),panel=read('#pc-today-panel'),beacon=read('.pc-beacon'),sweep=read('.pc-sweep');
    return {tab:tab.transitionDuration,panel:panel.animationName,beacon:beacon.animationName,sweep:sweep.animationName};
  })()`);
  assert.deepEqual(quiet,{tab:'0s',panel:'none',beacon:'none',sweep:'none'},'减少动态效果偏好禁用动画');
  await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]},session);
  await game('document.getElementById("pc-tab-road").click();true');
  await delay(200);
  assert.equal(await game('getComputedStyle(document.querySelector("#pc-list .pc-row")).animationName'),'none','候选刷新不触发入场动画');
  assert.equal(await game('getComputedStyle(document.querySelector(".pc-beacon")).animationName'),'none','页头不循环闪动');
  await game('localStorage.setItem("gachamon-save-v1",window.__terminalRaw);delete window.__terminalRaw;document.getElementById("pc-offline-tab-manual").click();true');
  await delay(1200);
  await game('document.getElementById("pc-tab-road").click();true');await roadView('home');await game('document.getElementById("pc-road-task-detail").click();true');
  const priorDetail=await detailSnapshot();assert.ok(priorDetail.detailVisible&&priorDetail.view==='detail'&&await game('document.getElementById("pc-road-task-detail").getAttribute("aria-expanded")==="true"&&document.getElementById("pc-road-current").getClientRects().length>0'),'真实入口原地展开运行详情 '+JSON.stringify(priorDetail));
  // 此前已打开的详情不再点击将它关闭；此前未打开的仍从原生摘要实际打开。
  await setDisclosure('.pc-metrics-details');
  await game('window.__smokeMetrics=document.querySelector(".pc-metrics-details");window.__smokeNearest=document.getElementById("pc-nearest-diagnostic");true');
  const beforeDetail=await detailSnapshot();await delay(1200);const afterDetail=await detailSnapshot();
  console.log('路闪运行详情保留诊断',JSON.stringify({prior:priorDetail,before:beforeDetail,after:afterDetail}));
  assert.equal(afterDetail.metrics,true,'秒级更新保留详情展开');
  assert.ok(afterDetail.detailVisible&&afterDetail.sameMetrics,'运行详情未因重绘替换或离开');
  await setDisclosure('#pc-nearest-diagnostic');
  await delay(1200);const afterNearest=await detailSnapshot();
  assert.equal(afterNearest.nearest,true,'秒级刷新保留最近闪点内的诊断展开');
  assert.ok(afterNearest.metrics&&afterNearest.sameMetrics&&afterNearest.sameNearest&&afterNearest.detailVisible,'两层详情稳定保留 '+JSON.stringify(afterNearest));
  assert.match(await game('document.getElementById("pc-nearest-summary").textContent'), /最近闪点诊断/);
  assert.match(await game('document.getElementById("pc-status-details").textContent'), /当前 k/);
  await setDisclosure('.pc-metrics-details',false);await game('delete window.__smokeMetrics;delete window.__smokeNearest;true');
  await delay(100);
  assert.equal(await game('document.getElementById("pc-nearest-diagnostic").open'), false, '关闭最近闪点详情同步收起诊断');
  await setDisclosure('.pc-metrics-details',true);await setDisclosure('.pc-metrics-details',false);
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:820,deviceScaleFactor:1,mobile:false},session);await delay(150);
  await game('document.getElementById("pc-tab-offline").click();document.getElementById("pc-boss-k-tab-offline")?.click();document.getElementById("pc-offline-tab-manual").click();true');await delay(100);
  const shortManual=await game('document.getElementById("pc-panel").clientHeight');
  await game('document.getElementById("pc-offline-guide-open").click();true');await delay(150);
  const guideLayout=await game(`(() => {const card=document.querySelector('.pc-guide-card'),panel=document.getElementById('pc-panel');
    return {height:panel.clientHeight,guideHeight:card.clientHeight,scroll:getComputedStyle(document.querySelector('.pc-guide-scroll')).overflowY};})()`);
  assert.ok(guideLayout.height>shortManual&&guideLayout.guideHeight>400&&guideLayout.scroll==='auto','短手动页打开手册充分利用视口');
  assert.deepEqual((await appearance()).failures, [], '使用手册正文对比度');
  await game('document.getElementById("pc-offline-guide-close").click();document.getElementById("pc-update-open").click();true');await delay(150);
  const updateLayout=await game(`(() => {
    const panel=document.getElementById('pc-panel'),scroll=document.querySelector('.pc-update-scroll'),controls=document.getElementById('pc-update-controls'),check=document.getElementById('pc-update-check');
    scroll.scrollTop=scroll.scrollHeight;const r=check.getBoundingClientRect();
    return {height:panel.clientHeight,controlsVisible:!controls.hidden,clickable:document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===check,
      before:controls.getBoundingClientRect().bottom<=scroll.getBoundingClientRect().top};
  })()`);
  assert.ok(updateLayout.height>shortManual&&updateLayout.controlsVisible&&updateLayout.clickable&&updateLayout.before,'更新操作与长日志分离，始终可达');
  assert.deepEqual((await appearance()).failures, [], '更新弹层正文对比度');
  await call('Emulation.setDeviceMetricsOverride',{width:320,height:400,deviceScaleFactor:1,mobile:false},session);await delay(150);
  const shortUpdate=await game(`(() => {const card=document.querySelector('.pc-update-card'),scroll=document.querySelector('.pc-update-scroll'),btn=document.getElementById('pc-update-check');
    return {outer:getComputedStyle(card).overflowY,inner:getComputedStyle(scroll).overflowY,visible:btn.getBoundingClientRect().height>0,
      horizontal:card.scrollWidth<=card.clientWidth+1};})()`);
  assert.deepEqual(shortUpdate,{outer:'auto',inner:'visible',visible:true,horizontal:true},'极矮更新弹窗单层阅读，可达原操作');
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:820,deviceScaleFactor:1,mobile:false},session);await delay(150);
  await game('document.getElementById("pc-release-close").click();document.getElementById("pc-tab-road").click();true');
  console.log('三页签夜间主题、手机布局、正文对比度、说明与更新弹层、详情刷新保留验证通过。');
  await roadView('browser');
  assert.equal(await game('document.getElementById("pc-collection-tools")'), null, '移除收集任务入口');
  // 真实内容脚本以合成来源重置验证整条重选链，不操作游戏接口。
  await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 820, deviceScaleFactor: 1, mobile: false }, session);
  const reselectBefore=await game(`({auto:document.getElementById('pc-auto-track').checked,reselect:document.getElementById('pc-auto-reselect').checked,seconds:document.getElementById('pc-reselect-seconds').value})`);
  assert.equal(reselectBefore.reselect,false);
  await roadView('home');
  if(await game('!document.getElementById("pc-road-task-actions").hidden')){await openTaskMenu();await clickActual('pc-road-task-stop');}
  await delay(150);
  assert.equal(await game('document.getElementById("pc-road-task-actions").hidden'),true,'清除旧暂停/追踪目标后建立测试任务');
  assert.equal(await game('document.getElementById("pc-auto-track").checked'),false);
  await game(`window.__reselectRaw=localStorage.getItem('gachamon-save-v1');
    (()=>{const save=JSON.parse(window.__reselectRaw);save.wildN=110;save.adv.node=36;save.adv.runs=5889;save.adv.nodes=Array(40).fill({});
    localStorage.setItem('gachamon-save-v1',JSON.stringify(save));})();true`);
  await delay(1200);
  // 新账号默认不执行追踪。由用户入口明确启动自动补图鉴，再验证原来的筛选与中断重选链。
  await roadView('home');await startAutoDex();await delay(200);
  assert.equal(await game('document.getElementById("pc-auto-track").checked'),true,'明确启动推荐后才允许中断自动重选');
  await clickActual('pc-road-task-change');await clickActual('pc-road-browse-all');await delay(300);
  const freshReselect=await game(`(()=>{const t=document.getElementById('pc-track');return {auto:document.getElementById('pc-auto-track').checked,name:t.querySelector('.pc-track-heading strong')?.textContent||'',state:t.textContent,active:!!document.querySelector('#pc-list .pc-row.active'),base:JSON.parse(localStorage.getItem('gachamon-save-v1')).wildN}})()`);
  console.log('中断重选新任务启动',JSON.stringify(freshReselect));
  assert.ok(freshReselect.auto&&freshReselect.name&&freshReselect.active&&freshReselect.base===110,'合成节点上已有实际活动目标');
  assert.doesNotMatch(freshReselect.state,/已暂停|中断重选/,'新任务不沿用旧暂停目标');
  const name = await game(`[...document.querySelectorAll('#pc-list .pc-row:not(.active)')].find(e=>e.textContent.includes('多落点'))?.querySelector('.pc-row-name').textContent`);
  assert.ok(name, '需要具有安全路线的合成候选');
  await clickActual('pc-road-browser-settings');await prefOpen('interrupt');await clickActual('pc-auto-reselect');
  await game(`(()=>{const seconds=document.getElementById('pc-reselect-seconds');seconds.value=5;seconds.dispatchEvent(new Event('change',{bubbles:true}));})();true`);
  await prefBack();await prefBack();
  await game(`(()=>{const auto=document.getElementById('pc-road-auto-name');auto.value=`+JSON.stringify(name)+`;auto.dispatchEvent(new Event('input',{bubbles:true}));const input=document.getElementById('pc-road-browse-search');input.value=` + JSON.stringify(name) + `;input.dispatchEvent(new Event('input',{bubbles:true}));
    const save=JSON.parse(localStorage.getItem('gachamon-save-v1'));save.wildN=120;save.adv.node=5;
    localStorage.setItem('gachamon-save-v1',JSON.stringify(save));})();true`);
  await delay(1200);
  assert.match(await game('document.getElementById("pc-track").textContent'), /中断重选/);
  await delay(6000);
  assert.equal(await game('document.querySelector("#pc-list .pc-row.active .pc-row-name").textContent'), name);
  assert.match(await game('document.getElementById("pc-track").textContent'), /中断后已重新探测/);
  assert.equal(await game('JSON.parse(localStorage.getItem("gachamon-save-v1")).wildN'), 120);
  await game(`const auto=document.getElementById('pc-road-auto-name');auto.value='';auto.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById("pc-road-browse-clear").click();
    (()=>{const save=JSON.parse(localStorage.getItem('gachamon-save-v1'));save.adv.node=1;save.wildN=121;
    localStorage.setItem('gachamon-save-v1',JSON.stringify(save));})();true`);
  await delay(1200);
  assert.match(await game('document.getElementById("pc-track").textContent'), /中断重选/);
  const chosen = await game(`(()=>{const row=[...document.querySelectorAll('#pc-list .pc-row:not(.active)')].find(e=>e.textContent.includes('多落点'));
    const save=JSON.parse(localStorage.getItem('gachamon-save-v1'));save.wildN++;
    localStorage.setItem('gachamon-save-v1',JSON.stringify(save));row.click();return row.dataset.id;})()`);
  assert.equal(await game('document.querySelector("#pc-list .pc-row.active").dataset.id'), chosen);
  assert.doesNotMatch(await game('document.getElementById("pc-track").textContent'), /中断重选|已暂停/);
  // 实际锁定目标：四页共用单一动作栏；短屏滚到底仍能停止，更换目标只打开搜索。
  const taskBarHit=()=>game(`(()=>{const g=id=>document.getElementById(id),body=g('pc-body');body.scrollTop=body.scrollHeight;g('pc-list').scrollTop=g('pc-list').scrollHeight;
    const bar=g('pc-road-task-actions'),b=body.getBoundingClientRect(),r=bar.getBoundingClientRect();
    const settings=!g('pc-road-settings-page').hidden,ids=settings?['pc-road-task-pause']:['pc-road-task-pause','pc-road-task-more','pc-road-task-change'];
    const controls=ids.every(id=>{const e=g(id),q=e.getBoundingClientRect();return !e.disabled&&q.height>=32&&document.elementFromPoint(q.left+q.width/2,q.top+q.height/2)?.closest('button')===e;})&&(!settings||['pc-road-task-more','pc-road-task-change','pc-road-task-stop'].every(id=>g(id).getBoundingClientRect().height===0));
    return {visible:!bar.hidden&&r.top>=b.top-2&&r.bottom<=b.bottom+2,unique:document.querySelectorAll('#pc-road-task-actions').length===1,controls};})()`);
  for(const [width,height] of [[1280,820],[390,844],[768,350]]){
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},session);await delay(120);
    await roadView('home');
    for(const page of ['home','settings','detail','browser']){
      await roadView(page);
      const actionHit=await taskBarHit();if(!actionHit.controls)console.log('任务动作命中诊断',await game(`(()=>['pc-road-task-pause','pc-road-task-more','pc-road-task-change'].map(id=>{const e=document.getElementById(id),r=e.getBoundingClientRect(),node=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {id,disabled:e.disabled,rect:r.toJSON(),hit:node?.id||node?.className,view:document.getElementById('pc-road-panel').dataset.view};}))()`));assert.deepEqual(actionHit,{visible:true,unique:true,controls:true},'运行控制在各页滚动后可命中 '+width+'×'+height+' '+page);
    }
    const beforeName=await game('document.querySelector("#pc-track .pc-track-heading strong")?.textContent');
    await game('document.getElementById("pc-road-task-change").click();true');
    assert.equal(await game('!document.getElementById("pc-road-home").hidden&&document.activeElement.id==="pc-road-search"'),true,'跨页更换只聚焦搜索');
    assert.equal(await game('document.querySelector("#pc-track .pc-track-heading strong")?.textContent'),beforeName,'更换入口不隐式换目标');
  }
  // 设置页只允许紧急暂停，返回和查看详情不会自行恢复；运行页显式继续后再验证取消。
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:820,deviceScaleFactor:1,mobile:false},session);await delay(120);
  await roadView('settings');const pauseBefore=await tracked(),pauseRaw=await game('localStorage.getItem("gachamon-save-v1")');
  assert.match(await game('document.getElementById("pc-road-task-pause").textContent'),/紧急暂停/);await clickActual('pc-road-task-pause');await delay(120);
  assert.equal(await game('document.getElementById("pc-road-task-pause").getBoundingClientRect().height'),0,'暂停后的设置页不能继续');
  await prefOpen('dex');await prefBack();await roadView('detail');await roadView('home');await delay(1200);
  assert.deepEqual(await tracked(),{...pauseBefore,auto:false},'暂停保留目标、切页不启动');
  // 原目标已暂停时，再次搜索同一精灵不能误恢复，也不能让操作栏遮住搜索框。
  await call('Emulation.setDeviceMetricsOverride',{width:560,height:850,deviceScaleFactor:1,mobile:false},session);
  await game(`(()=>{const e=document.getElementById('pc-road-search');e.value=${JSON.stringify(pauseBefore.name)};
    e.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('pc-road-find').click();return true;})()`);
  await delay(450);
  const pausedSearch=await game(`(()=>{const g=id=>document.getElementById(id);
    const compact=g('pc-road-task-summary').offsetHeight>0,full=!!g('pc-track').querySelector('.pc-track-heading strong')?.getBoundingClientRect().height;return {summary:compact?g('pc-road-task-summary').innerText:g('pc-track').innerText,visible:compact!==full,
      eta:g('pc-road-task-eta').offsetHeight,clear:g('pc-road-search').getBoundingClientRect().top>=g('pc-road-task-actions').getBoundingClientRect().bottom-1};})()`);
  assert.ok(pausedSearch.visible&&pausedSearch.clear&&!pausedSearch.eta&&pausedSearch.summary.includes('已暂停'),JSON.stringify(pausedSearch));
  assert.deepEqual(await tracked(),{...pauseBefore,auto:false},'暂停后再次查询仅预览');
  const previewShot=await call('Page.captureScreenshot',{format:'png'},session);
  fs.writeFileSync(path.join(temp,'road-paused-preview.png'),Buffer.from(previewShot.data,'base64'));
  await clickActual('pc-road-filter-clear');
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:820,deviceScaleFactor:1,mobile:false},session);await delay(120);
  assert.equal(await game('localStorage.getItem("gachamon-save-v1")'),pauseRaw,'暂停与切页不消费或写入游戏');
  await clickActual('pc-road-task-pause');await delay(120);assert.equal(await game('document.getElementById("pc-auto-track").checked'),true,'运行页明确继续原目标');
  // 最后在运行详情真实点击停止，不改变原生模拟存档；空闲不显示动作。
  await roadView('detail');
  const beforeStop=await game('localStorage.getItem("gachamon-save-v1")');
  await openTaskMenu();assert.ok(await hit('pc-road-task-stop'),'运行详情更多内停止按钮可达');
  await clickActual('pc-road-task-stop');await delay(120);
  assert.equal(await game('document.getElementById("pc-auto-track").checked'),false,'停止后不再自动追踪');
  assert.equal(await game('document.getElementById("pc-road-task-actions").hidden'),true,'停止后空闲任务栏不占位置');
  assert.equal(await game('localStorage.getItem("gachamon-save-v1")'),beforeStop,'停止不写原生游戏存档');
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:820,deviceScaleFactor:1,mobile:false},session);await delay(120);
  await roadView('home');
  // 只恢复测试开始前的授权状态，不把本次重选验证变成持续自动追踪。
  if(reselectBefore.auto)await startAutoDex();
  await clickActual('pc-road-browse-all');
  await clickActual('pc-road-browser-settings');await prefOpen('interrupt');
  // 先复原等待秒数（此时开关开启且输入可见），再复原开关。
  await game(`(()=>{const seconds=document.getElementById('pc-reselect-seconds');seconds.value=${JSON.stringify(reselectBefore.seconds)};seconds.dispatchEvent(new Event('change',{bubbles:true}));})();true`);
  if(await game('document.getElementById("pc-auto-reselect").checked')!==reselectBefore.reselect)await clickActual('pc-auto-reselect');
  await prefBack();await prefBack();await game(`localStorage.setItem('gachamon-save-v1',window.__reselectRaw);delete window.__reselectRaw;document.getElementById('pc-road-browse-clear').click();true`);
  assert.equal(await game('document.getElementById("pc-auto-track").checked'),reselectBefore.auto,'恢复原自动追踪授权');
  console.log('Chrome默认关闭、实际计时、节点重置后按筛选重新探测及游戏计数不变验证通过。');
  // 独立合成背包只授权预演，投影行不能作为真实可捕获行或触发消耗。
  await game(`window.__beforeFruit=localStorage.getItem('gachamon-save-v1');
    (()=>{const s=JSON.parse(window.__beforeFruit);s.trainer={id:98,since:1700000000};s.wildN=100;
    s.adv={chapter:0,unlocked:101,gifts:{},badges:[],capture:{on:true}};s.dex={};s.buffs={};
    s.items={'nanab-berry':3,'enigma-berry':2,'bluk-berry':2,'cheri-berry':2};
    window.__fruitRaw=JSON.stringify(s);localStorage.setItem('gachamon-save-v1',window.__fruitRaw);})();true`);
  await delay(1800);
  if(await game('document.getElementById("pc-track-berry").getAttribute("aria-pressed")')==='true'){await clickActual('pc-road-browser-settings');await prefOpen('fruit');await clickActual('pc-track-berry');await prefBack();await prefBack();}
  assert.equal(await game('document.getElementById("pc-track-berry").getAttribute("aria-pressed")'), 'false');
  await game(`(()=>{const rarity=document.getElementById('pc-road-rarity');rarity.value='rare';
    rarity.dispatchEvent(new Event('change',{bubbles:true}));
    document.querySelector('#pc-list .pc-row:not(.active)')?.scrollIntoView({block:'nearest'});})();true`);
  assert.ok(await game('document.querySelectorAll("#pc-list [data-fruit-plan][data-outcome=fruit]").length>0'), '预演须展示新增物种但不自动消费');
  await game('document.querySelector("#pc-list [data-fruit-plan]")?.scrollIntoView({block:"nearest"});true');
  await delay(1200);
  assert.equal(await game('document.getElementById("pc-preview").hidden'), true);
  assert.equal(await game('localStorage.getItem("gachamon-save-v1")===window.__fruitRaw'), true);
  for (const width of [560,320]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height: 850, deviceScaleFactor: 1, mobile: false }, session);
    await delay(250);
    assert.equal((await appearance()).overflow, false);
    const shot = await call('Page.captureScreenshot', { format:'png' }, session);
    fs.writeFileSync(path.join(temp, 'preview-' + width + '.png'), Buffer.from(shot.data, 'base64'));
  }
  await game('localStorage.setItem("gachamon-save-v1",window.__beforeFruit);document.getElementById("pc-road-browse-clear").click();delete window.__beforeFruit;delete window.__fruitRaw;true');
  await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 820, deviceScaleFactor: 1, mobile: false }, session);await delay(1200);
  console.log('树果预演独立授权、展开保留、窄屏及库存不变通过。');
  await require('./offline-auto-raid-smoke.cjs')(controls);
  await roadView('browser');await clickActual('pc-road-browser-settings');await prefOpen('route');await modeChange('giant');await prefBack();await prefOpen('fruit');
  if(await game('document.getElementById("pc-track-berry").getAttribute("aria-pressed")')!=='true')await clickActual('pc-track-berry');
  for(const id of ['pc-target-shiny','pc-target-capture'])if(!await game('document.getElementById('+JSON.stringify(id)+').checked'))await clickActual(id);
  await prefBack();await prefOpen('display');for(const id of ['pc-show-all','pc-show-details'])if(!await game('document.getElementById('+JSON.stringify(id)+').checked'))await clickActual(id);
  await prefBack();await prefBack();
  await delay(400);
  await call('Page.reload', {}, session);
  await delay(2200);
  assert.deepEqual(await game(`({
    mode:document.getElementById('pc-padding-mode').value,
    berry:document.getElementById('pc-track-berry').getAttribute('aria-pressed'),
    capture:document.getElementById('pc-target-capture').checked,
    shiny:document.getElementById('pc-target-shiny').checked,
    all:document.getElementById('pc-show-all').checked,
    details:document.getElementById('pc-show-details').checked
  })`),{mode:'giant',berry:'true',capture:true,shiny:true,all:true,details:true});
  console.log('Chrome刷新后垫步、智能树果、额外授权和候选设置恢复通过。');
  await game('document.getElementById("pc-launcher").click();true');
};

// 合成页面无游戏贴图，只对本地已知图片路径模拟缺图，其余请求仍按白名单检查。
module.exports.isHudImage = req => req.method==='GET' && req.headers['sec-fetch-dest']==='image' &&
  /^\/assets\/(?:(?:ui|items)\/[\w-]+\.(?:png|svg)|pokemon\/(?:art\/)?(?:shiny\/)?(?:still\/)?\d+\.png(?:\?i=2012)?)$/.test(req.url);
