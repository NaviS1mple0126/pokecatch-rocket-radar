'use strict';
const assert = require('node:assert/strict');
module.exports = async function checkTradeLayout({call,game,sourceSession,delay}) {
  await game('document.getElementById("pc-tab-dex").click();document.getElementById("pc-subtab-trade").click();true');
  for (const width of [1280, 560, 360]) {
    await call('Emulation.setDeviceMetricsOverride', {width,height:820,deviceScaleFactor:1,mobile:false}, sourceSession);
    await delay(200);
    const result = await game(`(() => {
      const get = id => document.getElementById('pc-trade-'+id);
      const panel = get('panel'), settings = get('settings'), toggle = get('config');
      const fits = () => panel.clientWidth>0 && panel.scrollWidth<=panel.clientWidth+1;
      const compact = settings.hidden && !get('once').open && get('pause').hidden && fits();
      toggle.click();
      const expanded = settings.offsetHeight>0 && fits();
      toggle.click();
      const switches = [...panel.querySelectorAll('[role=switch]')].filter(el=>el.offsetWidth>0).length;
      return {compact,expanded,switches};
    })()`);
    assert.deepEqual(result,{compact:true,expanded:true,switches:3},width+'px 交换页面 '+JSON.stringify(result));
  }
  console.log('交换页三种宽度、开关、设置展开与收起验证通过');
};
