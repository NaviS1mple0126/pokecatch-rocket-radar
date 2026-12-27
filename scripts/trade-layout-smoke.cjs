'use strict';
const assert = require('node:assert/strict');
module.exports = async function checkTradeLayout({call,game,sourceSession,delay}) {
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
  console.log('交换页五种宽度、常驻择时选项、开关与设置展开收起验证通过');
};
