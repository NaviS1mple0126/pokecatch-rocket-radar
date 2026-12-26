'use strict';
// Only isolated browser fixtures; no native game operations.
const assert=require('node:assert/strict');
module.exports=async function({call,game,controls,sourceSession,delay}){
 await game('document.getElementById("pc-tab-growth").click();document.getElementById("pc-growth-nature").click();true');
 async function measure(){
  const body=document.getElementById('pc-growth-nature-body'),saved=[...body.childNodes];if(body.hidden)throw Error('性格页没有打开');
  body.innerHTML=PCG_NATURE_UI.markup();const get=id=>body.querySelector('#pc-nature-'+id),wrap=body.querySelector('.pc-nature-wrap');
  const scope='123:55|all',P=PCG_NATURE_PLANNER,mons=['self1','self2'].map(uid=>({uid,id:373,baseId:373,td:4,level:76,rank:3,shiny:true,eligible:true,location:'pc',taste:{h:'spe',up:{def:15},n:6,sw:{}},needsTopUp:true}));
  let starts=0;
  try{
   const snap=({uid,horizon})=>{const m=mons.find(x=>x.uid===uid);return {scope,observedAt:Date.now(),safe:true,sourceReady:true,mon:m,stock:Object.fromEntries(P.ITEMS.map(k=>[k,0])),forecast:P.forecast(m,(k,n)=>((k*3+n*5)%10)/10,horizon),
      shop:{bp:9000,prices:P.prices},recommendation:{output:{kind:'single',up:'spa',dn:'atk'},support:{up:'def',dn:'spe'}}};};
   const ui=PCG_NATURE_UI.bind(id=>body.querySelector('#'+id),{scopeRead:()=>scope,planner:P,visible:()=>true,session:{state:()=>({phase:'off'}),start:()=>starts++,stop(){}},
      inventoryRead:r=>({scope,filter:r.filter,shinyOnly:r.shinyOnly,complete:true,offset:0,total:2,rows:mons,nextOffset:null}),statusRead:snap});
   ui.pulse(true);const first=get('list').querySelector('button');first.querySelector('b').textContent='同名精灵・特别长的形态名称'.repeat(6);
   const listFits=wrap.scrollWidth<=wrap.clientWidth+1&&get('list').querySelectorAll('button').length===2;first.click();
   const option=[...get('choices').querySelectorAll('button')].find(b=>b.textContent.includes('改为目标'));if(!option)throw Error('找不到重抽对比路线');option.click();
   const closed=!get('more').open&&get('picker').hidden&&!get('selected').hidden,bill=get('plan').textContent;
   get('more').open=true;get('sequence').click();get('settings').open=true;
   const forecast=get('forecast').querySelectorAll('button').length,fits=wrap.scrollWidth<=wrap.clientWidth+1&&body.scrollWidth<=body.clientWidth+1;
   const start=get('start'),scroll=body.closest('.pc-body'),rect=e=>{if(!e)return null;const x=e.getBoundingClientRect();return {id:e.id,tag:e.tagName,className:String(e.className||''),x:x.x,y:x.y,width:x.width,height:x.height};};
   // scrollIntoView is not guaranteed instant if host game defines smooth scrolling.
   // Wait for the actual scrolling and sticky layout; verify real pointer hit, never JS click().
   start.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const r=start.getBoundingClientRect(),focus=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2),
      hit=focus===start||start.contains(focus);
   return {listFits,closed,fits,forecast,hit,action:!start.disabled&&/购买并重抽/.test(start.textContent),risk:bill.includes('清空')&&bill.includes('购买共')&&bill.includes('防御'),starts,
      ...(hit?{}:{diagnostic:{button:rect(start),hit:rect(focus),stack:document.elementsFromPoint(r.x+r.width/2,r.y+r.height/2).slice(0,6).map(rect),scroll:rect(scroll),offset:scroll?.scrollTop,scrollHeight:scroll?.scrollHeight,clientHeight:scroll?.clientHeight,
        footer:rect(start.closest('.pc-nature-footer')),footerPosition:getComputedStyle(start.closest('.pc-nature-footer')).position,tabs:rect(document.querySelector('#pc-growth-panel>.pc-growth-tabs')),viewport:[innerWidth,innerHeight]}})};
  }finally{body.replaceChildren(...saved);}
 }
 for(const [width,height] of [[320,640],[360,700],[390,720],[560,760],[1280,820],[560,400]]){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},sourceSession);await delay(150);
  const result=await controls('('+measure.toString()+')()');
  assert.deepEqual(result,{listFits:true,closed:true,fits:true,forecast:11,hit:true,action:true,risk:true,starts:0},width+'×'+height+' '+JSON.stringify(result));
 }
 console.log('性格名单与详情：五档宽度及矮屏、同名长名称、完整预测、购买与重抽确认区通过。');
};
