'use strict';
// Only isolated browser fixtures; no native game operations.
const assert=require('node:assert/strict');
module.exports=async function({call,game,controls,sourceSession,delay}){
 await game('document.getElementById("pc-tab-growth").click();document.getElementById("pc-growth-nature").click();true');
 async function measure(){
  const body=document.getElementById('pc-growth-nature-body'),saved=[...body.childNodes];if(body.hidden)throw Error('性格页没有打开');
  const widget=body.closest('.pc-widget'),originalWidth=widget?.style.width;if(innerWidth>=1200&&widget)widget.style.width='550px';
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
   const roleButtons=[...get('recommendation').querySelectorAll('[data-nature-role]')],rolesFit=roleButtons.length===3&&roleButtons.every(b=>b.getBoundingClientRect().height>=32);
   roleButtons.find(b=>b.dataset.natureRole==='custom').click();
   const select=(k,value)=>{get(k).value=value;get(k).dispatchEvent(new Event('change',{bubbles:true}));};
   select('name','spa:def');
   const byName=get('flavor').value==='spa'&&get('down').value==='def'&&get('target-label').textContent.includes('慢吞吞');
   select('down','atk');
   const custom=byName&&get('name').value==='spa:atk'&&get('target-label').textContent.includes('内敛')&&get('custom-note').textContent.includes('蓝色');
   const option=[...get('choices').querySelectorAll('button')].find(b=>b.textContent.includes('改为目标'));if(!option)throw Error('找不到重抽对比路线');option.click();
   const footer=get('plan').closest('.pc-nature-footer'),box=e=>e.getBoundingClientRect(),
      intersects=(a,b)=>a.left<b.right-.5&&a.right>b.left+.5&&a.top<b.bottom-.5&&a.bottom>b.top+.5;
   const closed=!get('more').open&&get('picker').hidden&&!get('selected').hidden,bill=get('plan').textContent;
   const noCover=getComputedStyle(footer).position==='static'&&[get('custom'),get('choices'),get('target-label'),get('recommendation')].every(e=>!intersects(box(footer),box(e)));
   const quoteFits=get('plan').scrollWidth<=get('plan').clientWidth+1&&get('plan').scrollHeight<=get('plan').clientHeight+1;
   const desktopWidth=innerWidth<1200||Math.abs(box(widget).width-550)<=2;
   get('more').open=true;get('sequence').click();get('settings').open=true;
   const cards=[...get('forecast').querySelectorAll('button')];
   const cardRows=cards.every(card=>{const children=[...card.children],r=children.map(box);return children.length===3&&r.every(x=>x.width>0&&x.height>0)&&r.every((a,i)=>r.slice(i+1).every(b=>!intersects(a,b)))&&r[2].top>=Math.max(r[0].bottom,r[1].bottom)-.5;});
   const checkbox=get('sequence'),checkRect=box(checkbox),labelRect=box(checkbox.parentElement),text=document.createRange();text.selectNode(checkbox.nextSibling);
   const textRect=text.getBoundingClientRect(),checkAligned=Math.abs((checkRect.top+checkRect.bottom)/2-(textRect.top+textRect.bottom)/2)<=4&&checkRect.right<=textRect.left&&labelRect.height>=32;
   const advancedNotCovered=[get('more'),get('settings')].every(e=>!intersects(box(footer),box(e)));
   const forecast=cards.length,fits=wrap.scrollWidth<=wrap.clientWidth+1&&body.scrollWidth<=body.clientWidth+1;
   const start=get('start'),scroll=body.closest('.pc-body'),rect=e=>{if(!e)return null;const x=e.getBoundingClientRect();return {id:e.id,tag:e.tagName,className:String(e.className||''),x:x.x,y:x.y,width:x.width,height:x.height};};
   // scrollIntoView is not guaranteed instant if host game defines smooth scrolling.
   // Wait for the actual scrolling and sticky layout; verify real pointer hit, never JS click().
   start.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const r=start.getBoundingClientRect(),focus=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2),
      hit=focus===start||start.contains(focus);
   const reserve=get('reserve-flavor');reserve.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const rr=reserve.getBoundingClientRect(),rh=document.elementFromPoint(rr.x+rr.width/2,rr.y+rr.height/2),settingsAccessible=rh===reserve||reserve.contains(rh);
   return {listFits,closed,fits,forecast,hit,rolesFit,cardRows,checkAligned,noCover,advancedNotCovered,desktopWidth,settingsAccessible,quoteFits,custom:custom&&bill.includes('蓝色')&&bill.includes('内敛'),action:!start.disabled&&/购买并重抽/.test(start.textContent),risk:bill.includes('清空')&&bill.includes('购买共')&&bill.includes('防御'),starts,
      ...(hit?{}:{diagnostic:{button:rect(start),hit:rect(focus),stack:document.elementsFromPoint(r.x+r.width/2,r.y+r.height/2).slice(0,6).map(rect),scroll:rect(scroll),offset:scroll?.scrollTop,scrollHeight:scroll?.scrollHeight,clientHeight:scroll?.clientHeight,
        footer:rect(start.closest('.pc-nature-footer')),footerPosition:getComputedStyle(start.closest('.pc-nature-footer')).position,tabs:rect(document.querySelector('#pc-growth-panel>.pc-growth-tabs')),viewport:[innerWidth,innerHeight]}})};
  }finally{body.replaceChildren(...saved);if(widget)widget.style.width=originalWidth||'';}
 }
 for(const [width,height] of [[320,640],[360,700],[390,720],[560,760],[1280,820],[1440,900],[560,400]]){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},sourceSession);await delay(150);
  const result=await controls('('+measure.toString()+')()');
  assert.deepEqual(result,{listFits:true,closed:true,fits:true,forecast:11,hit:true,rolesFit:true,cardRows:true,checkAligned:true,noCover:true,advancedNotCovered:true,desktopWidth:true,settingsAccessible:true,quoteFits:true,custom:true,action:true,risk:true,starts:0},width+'×'+height+' '+JSON.stringify(result));
 }
 console.log('性格名单与详情：含实际550px插件宽度、窄屏、矮屏，三角色按键、自然选择联动、两行预测卡、同行选择框、无覆盖确认和设置全部通过。');
};
