// 在隔离浏览器验证真实候选列表尺寸，不推进合成存档。
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
module.exports = async ({ call, game, controls, session, temp, delay }) => {
  await game('document.getElementById("pc-tab-offline").click();document.getElementById("pc-offline-tab-auto").click();true');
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
    window.PCG_OFFLINE_AUTO_V2_API={setOn:async value=>window.__autoCalls.push(value)};
    document.getElementById('pc-offline-auto-v2').closest('label').click();true`);
  await delay(100);
  assert.equal(await game('document.getElementById("pc-offline-auto-v2").checked'), true);
  assert.equal(await game('document.getElementById("pc-auto-state").textContent'), '已启用');
  assert.equal(await game('document.getElementById("pc-offline-auto-v2").nextElementSibling.textContent'), '停止自动抓取');
  assert.deepEqual(await controls('window.__autoCalls'), [true]);
  await game('document.getElementById("pc-offline-auto-v2").closest("label").click();true');
  await delay(100);
  assert.deepEqual(await controls('window.__autoCalls'), [true, false]);
  await controls(`window.PCG_OFFLINE_AUTO_V2_API=window.__originalAutoApi;
    delete window.__originalAutoApi;delete window.__autoCalls;
    document.getElementById('pc-offline-tab-manual').click();document.getElementById('pc-tab-road').click();true`);
  console.log('离线全自动复选框类型、尺寸、默认关闭及标签点击启停验证通过。');
  // 模拟已由原生规则判定的资格，验证目录不能补回未开放与未知项目。
  await controls(`window.__sweepOriginals={pool:window.PCG_RAID_POOL,engine:window.PCG_WASM_ENGINE};
    window.__sweepStates=[{id:1,foe:1,normal:true,chroma:false,state:'open'},
      {id:2,foe:2,normal:false,chroma:false,state:'closed'},
      {id:3,foe:3,normal:false,chroma:false,state:'wait'}];
    window.PCG_RAID_POOL={pool:async()=>[{task:async()=>window.__sweepStates}],disposePool(){}};
    window.PCG_WASM_ENGINE={call:async()=>[1,2,3,4].map(id=>({zoneId:id,foeId:id,name:'测试神兽'+id,region:'hoenn',hasChroma:true}))};
    document.getElementById('pc-tab-offline').click();document.getElementById('pc-offline-tab-auto').click();
    document.getElementById('pc-offline-list-refresh').click();true`);
  await delay(150);
  assert.deepEqual(await game('[...document.querySelectorAll(".pc-sweep-chip")].map(e=>e.textContent)'), ['测试神兽1普通']);
  for (const width of [560, 360, 320]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height: 850, deviceScaleFactor: 1, mobile: false }, session);
    await delay(150);
    const fits = await game(`(() => {
      const view=document.getElementById('pc-offline-auto-view');
      const fields=[...view.querySelectorAll('input[type=number]')];
      const buttons=[...view.querySelectorAll('.pc-offline-catchable-head button,.pc-winrate-btn,.pc-auto-action button')];
      return {fits:view.scrollWidth<=view.clientWidth+1,inputs:fields.every(e=>e.getBoundingClientRect().height>=38),
        taps:buttons.every(e=>e.getBoundingClientRect().height>=36)};
    })()`);
    assert.ok(fits.fits && fits.inputs && fits.taps, '自动版窄屏布局与触摸区域：' + JSON.stringify(fits));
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
  await controls(`window.PCG_RAID_POOL=window.__sweepOriginals.pool;window.PCG_WASM_ENGINE=window.__sweepOriginals.engine;
    delete window.__sweepOriginals;delete window.__sweepStates;
    document.getElementById('pc-offline-tab-manual').click();document.getElementById('pc-tab-road').click();true`);
  console.log('神兽列表排除未开放、等待轮换和未知资格，窗口关闭后移除旧勾选与数量验证通过。');
  assert.deepEqual(await game('[...document.getElementById("pc-road-rarity").options].map(option=>option.textContent)'),
    ['全部', '普通', '少见', '稀有'], '稀有度菜单只保留四项');
  for (const [width, height] of [[1280, 920], [1280, 820], [1280, 740], [360, 740], [320, 640], [768, 350]]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, session);
    await delay(150);
    const layout = await game(`(() => {
      const body=document.getElementById('pc-body'), road=document.getElementById('pc-road-panel');
      const list=document.getElementById('pc-list'), rows=[...list.querySelectorAll('.pc-row')];
      const r=list.getBoundingClientRect(), b=body.getBoundingClientRect();
      const first=rows[0]?.getBoundingClientRect();
      const padding=document.getElementById('pc-fast-padding'),pr=padding.closest('label').getBoundingClientRect();
      return {height:r.height, visible:Math.max(0,Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)),
        paddingVisible:pr.height>=32&&!padding.closest('#pc-road-settings'),
        commonVisible:['pc-road-sort','pc-road-rarity','pc-road-search','pc-road-filter-clear','pc-status-details'].every(id=>{const e=document.getElementById(id);return !e.closest('#pc-road-settings')&&e.getBoundingClientRect().height>0;}),
        row:first?.height, count:rows.length, overflow:road.scrollWidth>road.clientWidth,
        name:parseFloat(getComputedStyle(rows[0].querySelector('.pc-row-name')).fontSize),
        controls:[...road.querySelectorAll('.pc-label')].filter(e=>e.getBoundingClientRect().height>0).every(e=>e.getBoundingClientRect().height>=32),
        bodyScroll:body.scrollHeight>body.clientHeight+1,
        navRows:new Set([...document.querySelectorAll('#pc-nav button')].map(e=>e.offsetTop)).size};
    })()`);
    console.log('HUD空间', width, height, JSON.stringify(layout));
    assert.ok(layout.count > 3, '需要实际渲染多条候选');
    assert.equal(layout.overflow, false, '路闪页横向溢出');
    assert.equal(layout.paddingVisible, true, '自动垫步须在关闭设置时仍可操作');
    assert.equal(layout.commonVisible, true, '常用筛选与K加成概览须在设置外常驻');
    assert.ok(layout.name >= 17 && layout.controls, '字号和开关点击区域不能缩小');
    assert.equal(layout.navRows, width > 500 ? 1 : 2);
    if (width > 500 && height > 700) {
      assert.ok(layout.visible >= (height >= 820 ? 285 : 200), '桌面候选区域过小');
      assert.equal(layout.bodyScroll, false, '常规桌面只滚动候选');
    } else {
      assert.ok(layout.bodyScroll && layout.height >= 200, '矮屏应能滚动正文访问完整列表');
      await game('document.querySelector(".pc-candidates").scrollIntoView({block:"start"});true');
      const visible = await game(`(() => {const a=document.getElementById('pc-list').getBoundingClientRect(),
        b=document.getElementById('pc-body').getBoundingClientRect();return Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)})()`);
      assert.ok(visible > 90, '矮屏列表不可达');
    }
    await game('document.getElementById("pc-list").scrollTop=120;true');
    const scroll = await game('document.getElementById("pc-list").scrollTop');
    await delay(1200);
    assert.equal(await game('document.getElementById("pc-list").scrollTop'), scroll, '每秒重绘不能重置候选滚动');
    await game('document.getElementById("pc-list").scrollTop=0;document.getElementById("pc-body").scrollTop=0;true');
    const png = await call('Page.captureScreenshot', { format: 'png' }, session);
    fs.writeFileSync(path.join(temp, `hud-layout-${width}-${height}.png`), Buffer.from(png.data, 'base64'));
  }
  await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 820, deviceScaleFactor: 1, mobile: false }, session);
  await delay(180); // 等待可视区域resize的rAF完成，不能读到上一矮屏的中间布局。
  assert.equal(await game('document.getElementById("pc-padding-mode").value'), 'speed');
  assert.equal(await game('document.getElementById("pc-fast-padding").checked'), false);
  const listHeight = await game('document.getElementById("pc-list").clientHeight');
  await game('document.getElementById("pc-road-settings").open=true;document.querySelector("#pc-padding-options summary").click();true');
  await game(`(() => {const mode=document.getElementById('pc-padding-mode');mode.value='custom';
    mode.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  assert.equal(await game('document.getElementById("pc-padding-chapter-field").hidden'), false);
  const selectedChapter = await game(`(() => {const select=document.getElementById('pc-padding-chapter');
    const option=[...select.options].find(o=>Number(o.value)>=0&&!o.disabled);select.value=option.value;
    select.dispatchEvent(new Event('change',{bubbles:true}));return option.value})()`);
  await delay(1200);
  assert.equal(await game('document.getElementById("pc-padding-options").open'), true);
  assert.equal(await game('document.getElementById("pc-padding-chapter").value'), selectedChapter);
  assert.equal(await game('document.getElementById("pc-list").clientHeight'), listHeight);
  await game(`(() => {const mode=document.getElementById('pc-padding-mode');mode.value='speed';
    mode.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  assert.equal(await game('document.getElementById("pc-padding-cutoff").value'), 'opening');
  assert.deepEqual(await game('[...document.getElementById("pc-padding-cutoff").options].map(o=>o.value)'), ['opening', 'compare']);
  await game(`(() => {const cutoff=document.getElementById('pc-padding-cutoff');cutoff.value='compare';
    cutoff.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await delay(1200);
  assert.equal(await game('document.getElementById("pc-padding-cutoff").value'), 'compare');
  assert.match(await game('document.getElementById("pc-padding-tip").textContent'), /不强制停留进度地图/);
  for (const width of [320, 560]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height: 640, deviceScaleFactor: 1, mobile: false }, session);
    await delay(150);
    await game('document.getElementById("pc-padding-options").scrollIntoView({block:"center"});true');
    const fields = await game(`(() => {const fields=document.querySelector('.pc-padding-fields'),r=fields.getBoundingClientRect();
      return {width:r.width,left:r.left,right:r.right,viewport:innerWidth,scroll:fields.scrollWidth,client:fields.clientWidth}})()`);
    assert.ok(fields.width > 200 && fields.left >= 0 && fields.right <= fields.viewport && fields.scroll <= fields.client + 1,
      '策略弹层不应横向溢出：' + JSON.stringify(fields));
  }
  await game('document.querySelector("#pc-padding-options summary").click();document.getElementById("pc-body").scrollTop=0;true');
  await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 820, deviceScaleFactor: 1, mobile: false }, session);
  console.log('默认速度策略、关闭垫步授权、地图选择、刷新保留与策略弹层不挤压候选验证通过。');
  const selected = await game('document.querySelector("#pc-list .pc-row.active")?.dataset.id');
  const searchName = await game('document.querySelector("#pc-list .pc-row:not(.active) .pc-row-name").textContent');
  const searchIds = await game('(()=>{const rows=[...document.querySelectorAll("#pc-list .pc-row:not(.active)")];const name=rows[0].querySelector(".pc-row-name").textContent;return rows.filter(e=>e.querySelector(".pc-row-name").textContent.includes(name)).map(e=>e.dataset.id)})()');
  await game(`(() => {const input=document.getElementById('pc-road-search');input.focus();input.value=${JSON.stringify(searchName)};input.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
  assert.equal(await game('document.activeElement.id'), 'pc-road-search');
  assert.deepEqual(await game('[...document.querySelectorAll("#pc-list .pc-row:not(.active)")].map(e=>e.dataset.id)'), searchIds);
  await game(`(() => {const select=document.getElementById('pc-road-rarity');select.value='rare';select.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  assert.equal(await game('document.querySelectorAll("#pc-list .pc-row:not(.active)").length'), 0);
  assert.equal(await game('document.querySelector("#pc-list .pc-row.active")?.dataset.id'), selected);
  await delay(1200);
  assert.equal(await game('document.getElementById("pc-road-search").value'), searchName);
  await game('document.getElementById("pc-road-filter-clear").click();true');
  assert.equal(await game('document.getElementById("pc-road-search").value'), '');
  assert.equal(await game('document.getElementById("pc-road-rarity").value'), 'all');
  assert.ok(await game('document.querySelectorAll("#pc-list .pc-row").length > 3'));
  console.log('名称搜索、稀有度组合、定时刷新保留筛选、固定追踪及一键重置验证通过。');
  // 只改变合成 DOM 中的说明，确保长暂停原因可读且不会撑走候选列表。
  await game(`(() => {const p=document.querySelector('.pc-track-card p');p.textContent='暂停原因：路线条件已变化，请确认天气、时段和实际加成。'.repeat(20);
    p.scrollTop=p.scrollHeight;return true})()`);
  const paused = await game(`(() => {const p=document.querySelector('.pc-track-card p'), list=document.getElementById('pc-list');
    return {scroll:p.scrollTop>0,bounded:p.clientHeight<=68,list:list.clientHeight}})()`);
  assert.ok(paused.scroll && paused.bounded && paused.list > 230, '长暂停说明需可滚动且保留列表空间');
  console.log('候选扩容、字号、开关点击区域、重绘保留滚动与长暂停说明验证通过。');
  await game('document.getElementById("pc-road-journal").open=true;true');
  await delay(1200);
  const journal = await game('({count:document.querySelectorAll("#pc-road-journal li").length,export:!!document.querySelector("[data-journal=export]"),capture:document.getElementById("pc-target-capture").checked,shiny:document.getElementById("pc-target-shiny").checked})');
  assert.ok(journal.count > 0 && journal.export && !journal.capture && !journal.shiny, '日志记录与独立果子授权默认关闭');
  await game('document.getElementById("pc-road-journal").open=false;document.getElementById("pc-road-settings").open=false;true');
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
  assert.equal(await game('document.getElementById("pc-collection-tools")'), null, '移除收集任务入口');
  await require('./offline-auto-raid-smoke.cjs')(controls);
};
