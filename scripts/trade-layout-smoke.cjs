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
      toggle.click();
      const switches = [...panel.querySelectorAll('[role=switch]')].filter(el=>el.offsetWidth>0).length;
      return {compact,expanded,switches,timingVisible,options};
    })()`);
    assert.deepEqual(result,{compact:true,expanded:true,switches:3,timingVisible:true,options:['智能择时','立即挂单','活跃以上']},width+'px 交换页面 '+JSON.stringify(result));
  }
  // Real trusted click against an isolated bridge/plan fixture. No actual NPC trade or wallet action.
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:920,deviceScaleFactor:1,mobile:false},sourceSession);await delay(150);
  const prepared=await controls(`(() => {
    const panel=document.getElementById('pc-trade-panel'),host=document.createElement('div'),children=[...panel.children].map(e=>[e,e.style.display]);host.id='pcg-scan-smoke';
    for(const [e] of children)e.style.display='none';host.innerHTML=PCG_TRADE_AUTO_UI.markup();panel.append(host);
    const scope='fixture-scan',day='2026-12-25',at=Date.now(),get=k=>host.querySelector('#pc-trade-'+k),calls=[];
    const mon={uid:'a',id:10,shiny:true},step={offerId:'world-scan-a',uid:'a',give:10,want:1,receive:1,tier:0,fee:75000,level:10,walletKey:'all',region:'kanto',copyCount:2};
    let source={scope,day,resetAt:at+100000,complete:false,mode:'world',stock:{mons:[mon,{...mon,uid:'b'}],dex:{10:{shiny:1},11:{shiny:1},12:{shiny:1}}},targets:[],offers:[],wallets:{all:100000},quotas:[{tier:0,available:1}],slots:0};
    let status=null,state={scope:null,phase:'off'},refresh=0,spent=0;
    const session={state:()=>state,restore:async s=>{state={scope:s,phase:'off'};return true;},pulse:async()=>{},daily:()=>({net:0,loss:0,success:0,keys:[]}),start:async()=>{spent++;}};
    const ui=PCG_TRADE_AUTO_UI.bind(id=>host.querySelector('#'+id),{session,scopeRead:()=>scope,readPlan:()=>source,readStatus:()=>status,readFresh:()=>source,open:account=>{calls.push(account);return {called:true};},refresh:()=>{refresh++;},visible:()=>true});
    ui.render();get('once').open=true;const button=get('open-native');button.scrollIntoView({block:'center',behavior:'instant'});
    window.__scanSmoke={get,calls,finish:()=>{source.complete=true;status={scope,day,resetAt:source.resetAt,ready:true,boardReady:true,board:[step],wallets:source.wallets,quotas:source.quotas,offers:[],slots:0};ui.render();},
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
    await controls('window.__scanSmoke.finish();true');await delay(150);
    assert.deepEqual(await controls('window.__scanSmoke.report()'),{calls:['fixture-scan'],refresh:1,spent:0,start:true,scanHidden:true},'市场就绪后重读、显示匹配订单但不自动付费');
  }finally{await controls('window.__scanSmoke.cleanup();delete window.__scanSmoke;true');}
  console.log('真实鼠标扫描：暂缺市场数据仍调用原生入口，数据就绪刷新方案，不自动交换。');
  console.log('交换页五种宽度、常驻择时选项、开关与设置展开收起验证通过');
};
