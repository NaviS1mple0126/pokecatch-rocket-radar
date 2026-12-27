'use strict';
// Isolated real browser layout with synthetic native inventory; no actual game operations.
const assert=require('node:assert/strict');
module.exports=async function({call,game,controls,sourceSession,delay}){
  await game('document.getElementById("pc-tab-growth").click();document.getElementById("pc-growth-candy").click();true');
  async function check(size){
    const body=document.getElementById('pc-growth-candy-body');
    if(body.hidden)throw Error('糖果培养入口未打开');
    const saved=[...body.childNodes],shelf=document.createElement('div'),fixture=document.createElement('div');
    shelf.hidden=true;shelf.style.setProperty('display','none','important');fixture.style.display='contents';shelf.append(...saved);
    fixture.innerHTML=PCG_CANDY_UI.markup();body.append(shelf,fixture);
    const get=k=>fixture.querySelector('#pc-candy-'+k),wrap=fixture.querySelector('.pc-candy'),P=PCG_CANDY_PLANNER,scope='candy-layout-'+size;
    const mon={uid:'candy-layout-fixture',id:208,shiny:true,rank:2,level:60,cap:100,xp:8,location:'pc'};
    const stock=Object.fromEntries(P.ITEMS.map(k=>[k,50])),values={'exp-candy-big':810000,'exp-candy-xl':202500,'exp-candy-m':12150,'exp-candy-s':810},costs=Array.from({length:101},(_,i)=>i>=60&&i<100?50000:0);
    let actions=0;const native=window.PCG_NATIVE_NAVIGATION;
    const fake={liveScope:()=>scope,candyInventory:()=>({scope,complete:true,total:1,offset:0,nextOffset:null,rows:[mon],stock,values}),
      candyStatus:()=>({scope,mon,stock,values,costs,region:'kalos',sourceReady:true,safe:true,observedAt:Date.now()}),
      candyArm(){actions++;return {ok:false};},candyAct(){actions++;return {ok:false};},candyDisarm(){}};
    try{
      window.PCG_NATIVE_NAVIGATION=fake;
      const ui=PCG_CANDY_UI.mount(id=>fixture.querySelector('#'+id),{visible:()=>true,guard:()=>true,lock:()=>true,unlock(){}});
      window.PCG_NATIVE_NAVIGATION=native;
      ui.pulse(true);await new Promise(r=>setTimeout(r,550));ui.pulse(true);await new Promise(r=>setTimeout(r,80));ui.pulse(true);
      const list=get('list').querySelector('[data-uid="candy-layout-fixture"]');if(!list)throw Error('未读到已升阶异色未满级的模拟个体');
      const initial=get('ranked').checked&&get('shiny').checked&&!get('legend').checked;
      list.click();const target=get('target');if(target.value!=='100')throw Error('目标应默认游戏当前上限');
      target.value='62';target.dispatchEvent(new Event('input',{bubbles:true}));
      const bill=/Lv.60 → Lv.62/.test(get('budget').textContent)&&get('budget').querySelectorAll('.pc-candy-table>*').length===24;
      get('reserve').open=true;const reserve=get('reserve-rare-candy');reserve.value='';reserve.dispatchEvent(new Event('input',{bubbles:true}));
      const invalid=get('start').disabled;reserve.value='1';reserve.dispatchEvent(new Event('input',{bubbles:true}));get('reserve').open=false;
      const start=get('start');start.scrollIntoView({block:'center',behavior:'instant'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const rect=start.getBoundingClientRect(),hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
      const clickable=(!start.disabled&&rect.height>=32&&(hit===start||start.contains(hit)));
      // Synthetic clicks cannot authorize sugar consumption even with a current, valid quote.
      start.click();await new Promise(r=>setTimeout(r,50));
      return {initial,bill,invalid,clickable,fits:wrap.scrollWidth<=wrap.clientWidth+1&&body.scrollWidth<=body.clientWidth+1,actions};
    }finally{window.PCG_NATIVE_NAVIGATION=native;body.replaceChildren(...saved);}
  }
  for(const [width,height] of [[1280,900],[560,760],[360,700],[320,640]]){
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},sourceSession);await delay(150);
    const result=await controls('('+check.toString()+')('+JSON.stringify(width+'x'+height)+')');
    assert.deepEqual(result,{initial:true,bill:true,invalid:true,clickable:true,fits:true,actions:0},width+'×'+height+' '+JSON.stringify(result));
  }
  console.log('糖果培养默认筛选、原生上限、报价、保留数量与真实确认命中四种窗口尺寸通过');
};
