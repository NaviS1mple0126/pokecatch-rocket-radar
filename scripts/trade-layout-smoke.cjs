'use strict';
const assert = require('node:assert/strict');
module.exports = async function checkTradeLayout({call,game,controls,sourceSession,delay}) {
  await game('document.getElementById("pc-tab-dex").click();document.getElementById("pc-subtab-trade").click();true');
  for(const width of [1280,560,390,360,320]){
    await call('Emulation.setDeviceMetricsOverride',{width,height:820,deviceScaleFactor:1,mobile:false},sourceSession);await delay(200);
    const result=await game(`(()=>{
      const get=id=>document.getElementById('pc-trade-'+id),panel=get('panel'),budget=get('budget'),settings=budget.closest('details'),start=get('start');
      const fits=()=>panel.clientWidth>0&&panel.scrollWidth<=panel.clientWidth+1;
      const compact=!settings.open&&get('pause').hidden&&fits()&&panel.querySelectorAll('[role=switch]').length===0;
      settings.open=true;budget.scrollIntoView({block:'center',behavior:'instant'});
      const br=budget.getBoundingClientRect(),label=budget.closest('label').getBoundingClientRect();
      const old=budget.value,disabled=budget.disabled;budget.disabled=false;budget.value='0';const valid=budget.validity.valid;budget.value='-1';const invalid=budget.validity.rangeUnderflow;budget.value='1.5';const fraction=budget.validity.stepMismatch;budget.value=old;budget.disabled=disabled;
      const expanded=fits()&&br.width>0&&br.height>=24&&br.right<=label.right+1&&valid&&invalid&&fraction;
      settings.open=false;start.scrollIntoView({block:'center',behavior:'instant'});const r=start.getBoundingClientRect();
      return {compact,expanded,apply:r.width>0&&r.height>=36};
    })()`);
    assert.deepEqual(result,{compact:true,expanded:true,apply:true},width+'px 交换推荐 '+JSON.stringify(result));
  }
  // 独立合成市场。真实可信点击只调用测试会话，无真实游戏资源消耗。
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:920,deviceScaleFactor:1,mobile:false},sourceSession);await delay(150);
  await controls(`(async()=>{
    const panel=document.getElementById('pc-trade-panel'),host=document.createElement('div'),children=[...panel.children].map(e=>[e,e.style.display]);host.id='pcg-scan-smoke';
    for(const [e] of children)e.style.display='none';host.innerHTML=PCG_TRADE_AUTO_UI.markup();panel.append(host);
    const scope='100:200|all',day='2026-12-25',at=Date.now(),get=k=>host.querySelector('#pc-trade-'+k),calls=[];
    const mon={uid:'a',id:10,shiny:true},step={offerId:'world-scan-a',uid:'a',give:10,want:1,receive:1,tier:0,fee:75000,level:10,walletKey:'all',region:'kanto',copyCount:2};
    const source={scope,day,resetAt:at+100000,complete:false,mode:'world',stock:{mons:[mon,{...mon,uid:'b'}],dex:{10:{shiny:1},11:{shiny:1},12:{shiny:1}}},targets:[],offers:[],wallets:{all:100000},quotas:[{tier:0,available:1}],slots:0};
    let status=null,state={scope:null,phase:'off'},refresh=0,spent=0,elapsed=0,approved=null;
    const session={state:()=>state,restore:async s=>{state={scope:s,phase:'off'};return true;},pulse:async()=>{},daily:()=>({net:0,loss:0,success:0,keys:[]}),start:async p=>{spent++;approved=p;state={scope,active:true,jobs:p.jobs};return true;}};
    const ui=PCG_TRADE_AUTO_UI.bind(id=>host.querySelector('#'+id),{session,scopeRead:()=>scope,readPlan:()=>source,readStatus:()=>status,readFresh:()=>source,open:account=>{calls.push(account);return {called:true,phase:'opened'};},refresh:()=>{refresh++;},clock:()=>at+elapsed,visible:()=>true});
    ui.render();await new Promise(r=>setTimeout(r,20));get('open-native').scrollIntoView({block:'center',behavior:'instant'});
    window.__scanSmoke={calls,timeout:()=>{elapsed=10001;ui.render();return get('notice').textContent;},finish:()=>{source.complete=true;status={scope,day,resetAt:source.resetAt,ready:true,boardReady:true,board:[step],wallets:source.wallets,quotas:source.quotas,offers:[],slots:0};ui.render();},
      report:()=>({calls:[...calls],refresh,spent,start:!get('start').disabled,approved:approved&&{count:approved.jobs.length,cost:approved.maxCost,attempts:approved.maxAttempts,cancel:approved.allowCancel}}),
      cleanup:()=>{host.remove();for(const [e,d] of children)e.style.display=d;}};
    return true;
  })()`);
  async function click(id){
    const p=await game(`(()=>{const e=document.querySelector('#pcg-scan-smoke #pc-trade-${id}');e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,hit:document.elementFromPoint(x,y)===e,enabled:!e.disabled};})()`);
    assert.ok(p.hit&&p.enabled);
    for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1},sourceSession);
  }
  try{
    await click('open-native');await delay(40);
    assert.deepEqual(await controls('window.__scanSmoke.calls'),['100:200|all']);
    assert.match(await controls('window.__scanSmoke.timeout()'),/扫描超时/);
    await click('open-native');await controls('window.__scanSmoke.finish();true');await delay(100);
    const before=await controls('window.__scanSmoke.report()');assert.equal(before.spent,0);assert.equal(before.start,true);
    await click('start');await delay(100);
    const after=await controls('window.__scanSmoke.report()');assert.equal(after.spent,1);assert.deepEqual(after.approved,{count:1,cost:75000,attempts:1,cancel:false});
  }finally{await controls('window.__scanSmoke.cleanup();delete window.__scanSmoke;true');}
  console.log('真实鼠标扫描与一键应用：无自动下单，单次确切费用，未获得授权不执行。');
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
