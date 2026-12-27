'use strict';
// Isolated real browser layout with synthetic native inventory/actions; no actual game operations.
const assert=require('node:assert/strict');
module.exports=async function({call,game,controls,sourceSession,delay}){
  await game('document.getElementById("pc-tab-growth").click();document.getElementById("pc-growth-candy").click();true');
  async function setup(size){
    const body=document.getElementById('pc-growth-candy-body');
    if(body.hidden)throw Error('糖果培养入口未打开');
    const saved=[...body.childNodes],shelf=document.createElement('div'),fixture=document.createElement('div');
    shelf.hidden=true;shelf.style.setProperty('display','none','important');fixture.style.display='contents';shelf.append(...saved);
    fixture.innerHTML=PCG_CANDY_UI.markup();body.append(shelf,fixture);
    const get=k=>fixture.querySelector('#pc-candy-'+k),wrap=fixture.querySelector('.pc-candy'),P=PCG_CANDY_PLANNER,scope='candy-layout-'+size;
    const mon={uid:'candy-layout-fixture',id:208,shiny:true,rank:5,level:60,cap:100,xp:8,location:'team'};
    const stock=Object.fromEntries(P.ITEMS.map(k=>[k,50])),values={'exp-candy-big':2000,'exp-candy-xl':500,'exp-candy-m':100,'exp-candy-s':10};
    const candidates=[mon,...Array.from({length:124},(_,i)=>({uid:'fixture-'+i,id:208,shiny:true,rank:2,level:38,cap:100,xp:0,location:'pc'}))];
    let safe=false,arms=0,actions=[],remaining=null,reads=0;
    const native=window.PCG_NATIVE_NAVIGATION;
    function snapshot(input={}){
      const gate={scope,build:'fixture',sourceReady:true,safe,waitable:!safe,reason:safe?'':'队伍成员正在战斗，等待结算',observedAt:Date.now()};
      if(input.gateOnly)return gate;
      const costs=Array.from({length:101},(_,i)=>i>=mon.level&&i<100?100:0);
      return {...gate,mon:{...mon},stock:{...stock},values:{...values},costs,region:'kalos'};
    }
    const fake={liveScope:()=>scope,candyInventory:({offset=0,limit=100}={})=>{reads++;return {scope,complete:true,scanId:1,checked:1376,unreadable:0,total:candidates.length,offset,nextOffset:offset+limit<candidates.length?offset+limit:null,rows:candidates.slice(offset,offset+limit).map(m=>({...m})),stock,values};},
      candyStatus:snapshot,candyArm(c){
        if(!safe||!P.same(c.snapshot,snapshot()))return {available:true,called:false,ok:false};
        arms++;remaining={...c.use};return {available:true,ok:true,grant:arms,expires:Date.now()+60000};
      },candyAct(i,g){
        const before=snapshot();if(!safe||g!==arms||!P.same(i.before,before)||!remaining[i.key])return {available:true,called:false,ok:false};
        const after=P.next(before,i.key);Object.assign(mon,after);stock[i.key]--;remaining[i.key]--;actions.push({safe,uid:i.uid,key:i.key});
        return {available:true,ok:true,called:true,after:snapshot(),finished:!Object.values(remaining).some(n=>n>0)};
      },candyDisarm(){}};
    async function drive(n=6,ms=160){for(let i=0;i<n;i++){ui.tick();await new Promise(r=>setTimeout(r,ms));ui.pulse();}}
    function point(){const start=get('start');start.scrollIntoView({block:'center',behavior:'instant'});const r=start.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {x:r.x+r.width/2,y:r.y+r.height/2,clickable:!start.disabled&&r.height>=32&&(hit===start||start.contains(hit))};}
    let ui;
    try{window.PCG_NATIVE_NAVIGATION=fake;ui=PCG_CANDY_UI.mount(id=>fixture.querySelector('#'+id),{visible:()=>true,guard:()=>true,lock:()=>true,unlock(){}});}
    finally{window.PCG_NATIVE_NAVIGATION=native;}
    window.__pcgCandySmoke={async drive(n,ms){await drive(n,ms);return this.state();},state(){return {arms,actions:actions.slice(),level:mon.level,status:get('status').textContent,waitButton:!get('stop').hidden,reads};},
      openGap(){safe=true;},closeGap(){safe=false;},point,
      async prepareChange(){
        safe=false;get('back').click();await drive(4);get('list').querySelector('[data-uid="'+mon.uid+'"]').click();
        get('target').value='63';get('target').dispatchEvent(new Event('input',{bubbles:true}));
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return point();
      },
      changedInventory(){stock['rare-candy']++;safe=true;},
      async cleanup(){try{get('stop').click();await drive(2);await chrome.storage.local.remove('pcg.candy.pending.v1:'+encodeURIComponent(scope));}finally{window.PCG_NATIVE_NAVIGATION=native;body.replaceChildren(...saved);delete window.__pcgCandySmoke;}}};
    ui.pulse();await drive(4);
    const initial=get('ranked').checked&&get('shiny').checked&&!get('legend').checked;
    const list=get('list'),multi=/125 只.*1 \/ 5/.test(get('page').textContent)&&list.scrollHeight>list.clientHeight;
    list.scrollTop=list.scrollHeight;get('next').click();const resetScroll=list.scrollTop===0&&/2 \/ 5/.test(get('page').textContent);get('prev').click();
    const row=list.querySelector('[data-uid="'+mon.uid+'"]');if(!row)throw Error('未读到已升阶异色未满级的模拟个体');
    row.click();const target=get('target');if(target.value!=='100')throw Error('目标应默认游戏当前上限');
    target.value='62';target.dispatchEvent(new Event('input',{bubbles:true}));
    const bill=/Lv.60 → Lv.62/.test(get('budget').textContent)&&get('budget').querySelectorAll('.pc-candy-table>*').length===24;
    get('reserve').open=true;const reserve=get('reserve-rare-candy');reserve.value='';reserve.dispatchEvent(new Event('input',{bubbles:true}));
    const invalid=get('start').disabled;reserve.value='1';reserve.dispatchEvent(new Event('input',{bubbles:true}));get('reserve').open=false;
    // Ordinary team battle is a stable, clickable quote but never opens a native grant.
    const waitingLabel=get('start').textContent.includes('等待战斗间隙');
    get('start').click();await drive(2);const syntheticSafe=arms===0&&actions.length===0;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const p=point();
    return {initial,bill,invalid,multi,resetScroll,waitingLabel,syntheticSafe,point:p,fits:wrap.scrollWidth<=wrap.clientWidth+1&&body.scrollWidth<=body.clientWidth+1};
  }
  const click=async p=>{assert.equal(p.clickable,true);for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1},sourceSession);};
  for(const [width,height] of [[1280,900],[560,760],[360,700],[320,640]]){
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},sourceSession);await delay(150);
    try{
      const {point,...checks}=await controls('('+setup.toString()+')('+JSON.stringify(width+'x'+height)+')');
      assert.deepEqual(checks,{initial:true,bill:true,invalid:true,multi:true,resetScroll:true,waitingLabel:true,syntheticSafe:true,fits:true},width+'×'+height+' '+JSON.stringify(checks));
      await click(point);let state=await controls('window.__pcgCandySmoke.drive(3)');
      assert.ok(state.waitButton&&state.arms===0&&state.actions.length===0,'战斗时可信点击只登记等待 '+JSON.stringify(state));
      await controls('window.__pcgCandySmoke.openGap()');state=await controls('window.__pcgCandySmoke.drive(12)');
      assert.ok(state.level===62&&state.arms===1&&state.actions.length>0&&state.actions.every(a=>a.safe&&a.uid==='candy-layout-fixture'),'只在安全窗实际培养 '+JSON.stringify(state));
      const oldActions=state.actions.length,p=await controls('window.__pcgCandySmoke.prepareChange()');await click(p);
      state=await controls('window.__pcgCandySmoke.drive(3)');assert.ok(state.waitButton&&state.arms===1&&state.actions.length===oldActions);
      await controls('window.__pcgCandySmoke.changedInventory()');state=await controls('window.__pcgCandySmoke.drive(5)');
      assert.ok(!state.waitButton&&state.arms===1&&state.actions.length===oldActions&&/变化/.test(state.status),'变化取消原报价 '+JSON.stringify(state));
    }finally{await controls('window.__pcgCandySmoke?.cleanup()');}
  }
  console.log('糖果培养多页与独立滚动、原生上限、保留量、真实点击、战斗等待及时机核对（四种尺寸）通过');
};
