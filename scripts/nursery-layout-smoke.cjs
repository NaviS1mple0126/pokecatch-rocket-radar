'use strict';
const assert=require('node:assert/strict');
module.exports=async function checkNursery({call,game,controls,sourceSession,delay}){
  await game('document.getElementById("pc-tab-growth").click();document.getElementById("pc-growth-nursery").click();true');
  for(const width of [1280,560,360,320]){
    await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false},sourceSession);
    await delay(200);
    const result=await controls(`(()=>{
      const get=id=>document.getElementById('pc-nursery-task-'+id);
      const wrap=document.getElementById('pc-growth-nursery-body');
      const fits=id=>get(id).offsetHeight>0&&wrap.scrollWidth<=wrap.clientWidth+1;
      const residents=[25,131,132,143].map(id=>({id,level:67,trainingState:'estimate',trainingEtaMs:90000000,shiny:true}));
      const eggs=residents.map(()=>({remaining:13800000,progress:55,ready:false}));
      document.getElementById('pc-nursery-body').innerHTML=PCG_NURSERY_MONITOR.render({kind:'ready',slots:4,incubator:4,clock:true,residents,eggs});
      const home=fits('home')&&get('manager').hidden&&get('settings').hidden;
      const row=new Set([...wrap.querySelectorAll('.pc-nursery-eggs article')].map(e=>e.offsetTop)).size;
      get('manage-train').click();
      const manager=fits('manager')&&get('home').hidden;
      get('pick').click();
      const train=fits('pick-train');
      get('cancel').click();get('list-parent').click();get('pick').click();
      const parent=fits('pick-parent');
      get('cancel').click();get('back').click();get('config').click();
      const settings=fits('settings');
      get('close').click();
      return {home,row,manager,train,parent,settings,back:fits('home')};
    })()`);
    assert.deepEqual(result,{home:true,row:1,manager:true,train:true,parent:true,settings:true,back:true},width+'px '+JSON.stringify(result));
  }
  console.log('培育看板、单行蛋位、双名单、批量选择入口和设置四种宽度通过');
};
