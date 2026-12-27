'use strict';
const assert = require('node:assert/strict');
module.exports = async function checkTradeLayout({call,game,controls,sourceSession,delay}) {
  await game('document.getElementById("pc-tab-dex").click();document.getElementById("pc-subtab-trade").click();true');
  for (const width of [1280, 560, 390, 360, 320]) {
    await call('Emulation.setDeviceMetricsOverride', {width,height:820,deviceScaleFactor:1,mobile:false}, sourceSession);
    await delay(200);
    const result = await game(`(() => {
      const get = id => document.getElementById('pc-trade-'+id);
      const panel = get('panel'), settings = get('settings'), toggle = get('config');
      const fits = () => panel.clientWidth>0 && panel.scrollWidth<=panel.clientWidth+1;
      const timing=get('timing'),row=timing.closest('label'),r=timing.getBoundingClientRect(),a=row.getBoundingClientRect();
      row.scrollIntoView({block:'center',behavior:'instant'});
      const t=timing.getBoundingClientRect(),hit=document.elementFromPoint(t.left+t.width/2,t.top+t.height/2);
      const timingVisible=!timing.closest('#pc-trade-settings')&&r.width>0&&r.height>=30&&r.right<=a.right+1&&(hit===timing||timing.contains(hit));
      const options=[...timing.options].map(o=>o.textContent);
      const compact = settings.hidden && !get('once').open && get('pause').hidden && fits();
      toggle.click();
      const expanded = settings.offsetHeight>0 && fits();
      const attempts=get('attempts');attempts.scrollIntoView({block:'center',behavior:'instant'});
      const ar=attempts.getBoundingClientRect(),label=attempts.closest('label').getBoundingClientRect(),target=document.elementFromPoint(ar.left+ar.width/2,ar.top+ar.height/2);
      const old=attempts.value,disabled=attempts.disabled;attempts.disabled=false;attempts.value='20';const valid20=attempts.validity.valid;attempts.value='21';const invalid21=attempts.validity.rangeOverflow;attempts.value='1.5';const invalidFraction=attempts.validity.stepMismatch;attempts.value=old;attempts.disabled=disabled;
      const attemptsVisible=ar.width>0&&ar.height>=24&&ar.right<=label.right+1&&(target===attempts||attempts.contains(target))&&attempts.type==='number'&&attempts.min==='1'&&attempts.max==='20'&&valid20&&invalid21&&invalidFraction;
      toggle.click();
      const switches = [...panel.querySelectorAll('[role=switch]')].filter(el=>el.offsetWidth>0).length;
      return {compact,expanded,switches,timingVisible,attemptsVisible,options};
    })()`);
    assert.deepEqual(result,{compact:true,expanded:true,switches:3,timingVisible:true,attemptsVisible:true,options:['智能择时','立即挂单','活跃以上']},width+'px 交换页面 '+JSON.stringify(result));
  }
  // Real trusted click against an isolated bridge/plan fixture. No actual NPC trade or wallet action.
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:920,deviceScaleFactor:1,mobile:false},sourceSession);await delay(150);
  const prepared=await controls(`(() => {
    const panel=document.getElementById('pc-trade-panel'),host=document.createElement('div'),children=[...panel.children].map(e=>[e,e.style.display]);host.id='pcg-scan-smoke';
    for(const [e] of children)e.style.display='none';host.innerHTML=PCG_TRADE_AUTO_UI.markup();panel.append(host);
    const scope='fixture-scan',day='2026-12-25',at=Date.now(),get=k=>host.querySelector('#pc-trade-'+k),calls=[];
    const mon={uid:'a',id:10,shiny:true},step={offerId:'world-scan-a',uid:'a',give:10,want:1,receive:1,tier:0,fee:75000,level:10,walletKey:'all',region:'kanto',copyCount:2};
    let source={scope,day,resetAt:at+100000,complete:false,mode:'world',stock:{mons:[mon,{...mon,uid:'b'}],dex:{10:{shiny:1},11:{shiny:1},12:{shiny:1}}},targets:[],offers:[],wallets:{all:100000},quotas:[{tier:0,available:1}],slots:0};
    let status=null,state={scope:null,phase:'off'},refresh=0,spent=0,elapsed=0;
    const session={state:()=>state,restore:async s=>{state={scope:s,phase:'off'};return true;},pulse:async()=>{},daily:()=>({net:0,loss:0,success:0,keys:[]}),start:async()=>{spent++;}};
    const ui=PCG_TRADE_AUTO_UI.bind(id=>host.querySelector('#'+id),{session,scopeRead:()=>scope,readPlan:()=>source,readStatus:()=>status,readFresh:()=>source,open:account=>{calls.push(account);return {called:true,phase:'opened'};},refresh:()=>{refresh++;},clock:()=>at+elapsed,visible:()=>true});
    ui.render();get('once').open=true;const button=get('open-native');button.scrollIntoView({block:'center',behavior:'instant'});
    window.__scanSmoke={get,calls,timeout:()=>{elapsed=10001;ui.render();return get('auto-summary').textContent;},finish:()=>{source.complete=true;status={scope,day,resetAt:source.resetAt,ready:true,boardReady:true,board:[step],wallets:source.wallets,quotas:source.quotas,offers:[],slots:0};ui.render();},
      report:()=>({calls:[...calls],refresh,spent,start:!get('start').disabled&&!get('start').hidden,scanHidden:get('open-native').hidden}),cleanup:()=>{host.remove();for(const [e,d] of children)e.style.display=d;}};
    const r=button.getBoundingClientRect();return {enabled:!button.disabled,visible:r.height>0};
  })()`);
  assert.deepEqual(prepared,{enabled:true,visible:true},'暂未读到市场状态，扫描入口仍可操作');
  try{
    await delay(100);
    const p=await game(`(()=>{const e=document.querySelector('#pcg-scan-smoke #pc-trade-open-native'),r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2,hit:document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===e}})()`);
    assert.equal(p.hit,true);
    for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1},sourceSession);
    assert.deepEqual(await controls('window.__scanSmoke.calls'),['fixture-scan'],'真实点击须调用正确账号的扫描入口');
    assert.match(await controls('window.__scanSmoke.timeout()'),/扫描超时.*游戏交换数据未返回/);
    assert.deepEqual(await controls('window.__scanSmoke.calls'),['fixture-scan']);
    for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1},sourceSession);
    await controls('window.__scanSmoke.finish();true');await delay(150);
    assert.deepEqual(await controls('window.__scanSmoke.report()'),{calls:['fixture-scan','fixture-scan'],refresh:1,spent:0,start:true,scanHidden:true},'市场就绪后重读、显示匹配订单但不自动付费');
  }finally{await controls('window.__scanSmoke.cleanup();delete window.__scanSmoke;true');}
  console.log('真实鼠标扫描：暂缺市场数据仍调用原生入口，数据就绪刷新方案，不自动交换。');
  await controls(`(async()=>{const panel=document.getElementById('pc-trade-panel'),host=document.createElement('div'),children=[...panel.children].map(e=>[e,e.style.display]);
    for(const [e] of children)e.style.display='none';host.id='pcg-trade-resume-smoke';host.innerHTML=PCG_TRADE_AUTO_UI.markup();panel.append(host);
    const scope='fixture-paused',day='2026-12-27',at=Date.now(),get=id=>host.querySelector('#pc-trade-'+id);
    const native={scope,day,resetAt:at+100000,ready:true,boardReady:true,board:[],offers:[],wallets:{all:10000000},quotas:[{tier:0,available:3},{tier:1,available:2},{tier:2,available:0}],slots:3,withdrawSupported:true};
    const st={scope,day,resumeAvailable:true,active:false,jobs:[{kind:'post',state:'queued',uid:'old',tries:[]}]};let resumed=0,spent=0;
    const sess={state:()=>st,restore:async()=>true,pulse:async()=>{},daily:()=>({success:150000,loss:2475000,net:2625000,keys:[]}),dispatch:async()=>{spent++;},resume:async()=>{resumed++;st.active=true;st.resumeAvailable=false;return true;}};
    const ui=PCG_TRADE_AUTO_UI.bind(id=>host.querySelector('#'+id),{session:sess,prefs:{read:async()=>({v:1,accept:true,post:true,speed:true,attempts:5,budget:null,loss:5000000,timing:'now'}),use(){}},scopeRead:()=>scope,readPlan:()=>null,readStatus:()=>native,readFresh:()=>null,clock:()=>at,visible:()=>true});
    ui.render();await new Promise(r=>setTimeout(r,50));ui.tick();await new Promise(r=>setTimeout(r,50));ui.render();
    window.__tradeResume={report:()=>({resumed,spent,hidden:get('resume-once').hidden,disabled:get('resume-once').disabled,accept:get('mode-accept-state').textContent,post:get('mode-post-state').textContent}),cleanup:()=>{host.remove();for(const [e,d] of children)e.style.display=d;}};return true;})()`);
  try{
    const before=await controls('window.__tradeResume.report()');assert.equal(before.hidden,false);assert.equal(before.disabled,false);assert.match(before.accept,/原单次任务已暂停/);assert.match(before.post,/原单次任务已暂停/);assert.equal(before.resumed+before.spent,0);
    for(const width of [560,320]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:false},sourceSession);await delay(120);
      const b=await game(`(()=>{const e=document.querySelector('#pcg-trade-resume-smoke #pc-trade-resume-once');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,hit:document.elementFromPoint(x,y)===e,height:r.height};})()`);assert.ok(b.hit&&b.height>=36,'暂停单次任务可就地继续 '+width);
      if(width===320){for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:b.x,y:b.y,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1},sourceSession);await delay(100);}
    }
    const after=await controls('window.__tradeResume.report()');assert.equal(after.resumed,1);assert.equal(after.spent,0);assert.equal(after.hidden,true);
  }finally{await controls('window.__tradeResume.cleanup();delete window.__tradeResume;true');}
  console.log('真实点击：双托管等待暂停单次任务，可直接继续原任务，无新挂单或重复消费。');

  await game('document.getElementById("pc-subtab-dex").click();true');
  await controls(`(() => {
    const panel=document.getElementById('pc-dex-panel'),host=document.createElement('div'),children=[...panel.children].map(e=>[e,e.style.display]);
    for(const [e] of children)e.style.display='none';
    host.id='pcg-pancham-smoke';
    host.innerHTML='<input id="pc-dex-search" value="流氓熊猫"><input id="pc-dex-mode" value="forms"><input id="pc-dex-region" value="all"><input id="pc-dex-stock" value="evolve"><div id="pc-dex-summary" hidden></div><div id="pc-dex-status"></div><span id="pc-dex-page"></span><button id="pc-dex-prev"></button><button id="pc-dex-next"></button><div id="pc-dex-rows"></div>';
    panel.append(host);
    const get=id=>host.querySelector('#'+id),base=PCG_SAVE.read(),snapshot={...base,dex:{674:{shiny:true,n:1}},mons:[{uid:'fixture-pancham',id:674,shiny:true,level:22}],pension:{mons:[]},under:{slots:[]}};
    const saved=PCG_SAVE.read,live=PCG_NATIVE_NAVIGATION.read;
    try{PCG_SAVE.read=()=>snapshot;PCG_NATIVE_NAVIGATION.read=()=>snapshot;PCG_DEX_OVERVIEW.connect(get,()=>{},null).pulse();}
    finally{PCG_SAVE.read=saved;PCG_NATIVE_NAVIGATION.read=live;}
    window.__panchamSmoke={cleanup:()=>{host.remove();for(const [e,d] of children)e.style.display=d;}};
    return true;
  })()`);
  try{
    for(const width of [1280,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:820,deviceScaleFactor:1,mobile:false},sourceSession);await delay(150);
      const row=await game(`(()=>{const host=document.getElementById('pcg-pancham-smoke'),r=host.querySelector('.pc-dex-row');return {text:r?.textContent||'',fits:!!r&&r.scrollWidth<=r.clientWidth+1,action:r?.querySelector('[data-dex-evolve="675"]')?.textContent};})()`);
      assert.match(row.text,/霸道熊猫.*库存待培养.*Lv.22 → Lv.32 · 夜间/);assert.equal(row.action,'去培养');assert.equal(row.fits,true,width+'px 图鉴一行不溢出');
    }
  }finally{await controls('window.__panchamSmoke.cleanup();delete window.__panchamSmoke;true');}
  console.log('交换页五种宽度、十秒扫描超时、图鉴等级昼夜条件和旧称搜索验证通过');
};
