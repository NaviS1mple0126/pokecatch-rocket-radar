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
    const scroller=fixture.closest('.pc-body');
    function inClip(el){
      const r=el.getBoundingClientRect(),clip=scroller.getBoundingClientRect(),tabs=document.querySelector('#pc-growth-panel>.pc-growth-tabs'),tabRect=tabs.getBoundingClientRect();
      const top=Math.max(0,clip.top,tabRect.height?tabRect.bottom:0);
      return r.height>0&&r.width>0&&r.top>=top-1&&r.bottom<=Math.min(innerHeight,clip.bottom)+1&&r.left>=Math.max(0,clip.left)-1&&r.right<=Math.min(innerWidth,clip.right)+1;
    }
    function point(key='start'){const el=get(key),r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {x:r.x+r.width/2,y:r.y+r.height/2,clickable:!el.disabled&&inClip(el)&&r.height>=32&&(hit===el||el.contains(hit))};}
    function firstScreen(){return ['target','policy-open','budget','start'].every(k=>inClip(get(k)))&&scroller.scrollTop===0&&point().clickable;}
    async function stickyStop(){
      get('breakdown').open=true;
      scroller.scrollTop=scroller.scrollHeight;
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const p=point('stop'),scrolled=scroller.scrollTop>0,fits=scroller.scrollHeight<=scroller.clientHeight+1;
      return {...p,clickable:p.clickable&&(scrolled||fits)};
    }
    const events=[],sessionApi=window.PCG_CANDY_SESSION,originalCreate=sessionApi.create;let session,ui;
    for(const type of ['pointerdown','pointerup','click'])fixture.addEventListener(type,e=>{
      const start=get('start'),stop=get('stop');events.push({type,id:e.target.id||e.target.closest?.('[id]')?.id||'',trusted:e.isTrusted,x:e.clientX,y:e.clientY,startHidden:start.hidden,startDisabled:start.disabled,stopHidden:stop.hidden});if(events.length>12)events.shift();
    },true);
    sessionApi.create=(...args)=>(session=originalCreate(...args));
    try{window.PCG_NATIVE_NAVIGATION=fake;ui=PCG_CANDY_UI.mount(id=>fixture.querySelector('#'+id),{visible:()=>true,guard:()=>true,lock:()=>true,unlock(){}});}
    finally{window.PCG_NATIVE_NAVIGATION=native;sessionApi.create=originalCreate;}
    window.__pcgCandySmoke={async drive(n,ms){await drive(n,ms);return this.state();},state(){return {arms,actions:actions.slice(),level:mon.level,status:get('status').textContent,runStatus:get('run-status').textContent,waitButton:!get('stop').hidden,reads,
      phase:session?.state().phase,working:session?.state().working,startHidden:get('start').hidden,startDisabled:get('start').disabled,quote:get('budget').textContent,button:get('start').textContent,target:get('target').value,point:point(),events:events.slice()};},
      openGap(){safe=true;},closeGap(){safe=false;},point,stickyStop,async resetScreen(){get('breakdown').open=false;scroller.scrollTop=0;
        // Wait for the actual fixed/scrolling checkout geometry after collapse.
        // Keep the no-scroll hot-zone assertion and real pointer input.
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        return point();
      },
      async prepareChange(){
        safe=false;get('next-mon').click();await drive(4);get('list').querySelector('[data-uid="'+mon.uid+'"]').click();
        get('target').value='63';get('target').dispatchEvent(new Event('input',{bubbles:true}));
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return point();
      },
      changedInventory(){stock['rare-candy']++;safe=true;},
      async cleanup(){try{get('stop').click();await drive(2);await chrome.storage.local.remove(['pcg.candy.pending.v1:','pcg.candy.recent.v1:','pcg.candy.settings.v1:'].map(k=>k+encodeURIComponent(scope)));}finally{window.PCG_NATIVE_NAVIGATION=native;body.replaceChildren(...saved);delete window.__pcgCandySmoke;}}};
    ui.pulse();await drive(4);
    const initial=get('ranked').checked&&get('shiny').checked&&!get('legend').checked;
    const list=get('list'),multi=/125 只.*1 \/ 5/.test(get('page').textContent)&&list.scrollHeight>list.clientHeight;
    list.scrollTop=list.scrollHeight;get('next').click();const resetScroll=list.scrollTop===0&&/2 \/ 5/.test(get('page').textContent);get('prev').click();
    const row=list.querySelector('[data-uid="'+mon.uid+'"]');if(!row)throw Error('未读到已升阶异色未满级的模拟个体');
    row.click();const target=get('target');if(target.value!=='100')throw Error('目标应默认游戏当前上限');
    target.value='62';target.dispatchEvent(new Event('input',{bubbles:true}));
    const bill=/Lv.60 → Lv.62/.test(get('budget').textContent)&&get('breakdown-body').querySelectorAll('.pc-candy-table>*').length===24&&get('budget').textContent.includes('经验糖总数');
    get('breakdown').open=true;scroller.scrollTop=scroller.scrollHeight;
    get('settings').click();const settingsSeparate=!get('settings-view').hidden&&get('decision').hidden;const reserve=get('reserve-rare-candy');reserve.value='';reserve.dispatchEvent(new Event('input',{bubbles:true}));
    get('settings-back').click();const invalid=get('start').disabled;
    // An invalid quote shortens the breakdown, so verify the original scroll on a valid quote separately.
    get('settings').click();reserve.value='1';reserve.dispatchEvent(new Event('input',{bubbles:true}));get('settings-back').click();
    scroller.scrollTop=scroller.scrollHeight;const savedScroll=scroller.scrollTop;get('settings').click();get('settings-back').click();
    const settingsReturn=get('settings-view').hidden&&!get('decision').hidden&&target.value==='62'&&get('member').title==='个体编号 '+mon.uid&&Math.abs(scroller.scrollTop-savedScroll)<=1;
    get('breakdown').open=false;scroller.scrollTop=0;
    // Ordinary team battle is a stable, clickable quote but never opens a native grant.
    const waitingLabel=get('start').textContent.includes('等待战斗间隙');
    get('start').click();await drive(2);const syntheticSafe=arms===0&&actions.length===0;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const p=point(),initialHotZone=firstScreen();
    return {initial,bill,invalid,multi,resetScroll,waitingLabel,syntheticSafe,initialHotZone,settingsSeparate,settingsReturn,point:p,fits:wrap.scrollWidth<=wrap.clientWidth+1&&body.scrollWidth<=body.clientWidth+1};
  }
  const click=async p=>{assert.equal(p.clickable,true);for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1},sourceSession);};
  for(const [width,height] of [[1280,900],[560,850],[390,844],[320,640]]){
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},sourceSession);await delay(150);
    try{
      const {point,...checks}=await controls('('+setup.toString()+')('+JSON.stringify(width+'x'+height)+')');
      assert.deepEqual(checks,{initial:true,bill:true,invalid:true,multi:true,resetScroll:true,waitingLabel:true,syntheticSafe:true,initialHotZone:true,settingsSeparate:true,settingsReturn:true,fits:true},width+'×'+height+' '+JSON.stringify(checks));
      await click(point);let state=await controls('window.__pcgCandySmoke.drive(3)');
      assert.ok(state.waitButton&&state.arms===0&&state.actions.length===0,'战斗时可信点击只登记等待 '+JSON.stringify(state));
      const cancelPoint=await controls('window.__pcgCandySmoke.stickyStop()');assert.equal(cancelPoint.clickable,true,width+'×'+height+' 等待中暂停按钮应始终可点击');
      await click(cancelPoint);state=await controls('window.__pcgCandySmoke.drive(3)');
      assert.ok(!state.waitButton&&state.arms===0&&state.actions.length===0,'真实点击取消等待不使用糖果 '+JSON.stringify(state));
      const restartPoint=await controls('window.__pcgCandySmoke.resetScreen()');
      const pausedState=await controls('window.__pcgCandySmoke.state()');
      assert.ok(pausedState.phase==='paused'&&!pausedState.working&&!pausedState.startHidden&&!pausedState.startDisabled&&restartPoint.clickable,'取消后新报价必须可点击 '+JSON.stringify({restartPoint,pausedState}));
      await click(restartPoint);state=await controls('window.__pcgCandySmoke.drive(2)');
      assert.ok(state.waitButton&&state.arms===0&&state.phase==='waiting','再次真实点击应登记等待，不能直接授权 '+JSON.stringify({restartPoint,pausedState,state}));
      await controls('window.__pcgCandySmoke.openGap()');state=await controls('window.__pcgCandySmoke.drive(12)');
      assert.ok(state.level===62&&state.arms===1&&state.actions.length>0&&state.actions.every(a=>a.safe&&a.uid==='candy-layout-fixture'),'只在安全窗实际培养 '+JSON.stringify(state));
      const oldActions=state.actions.length,p=await controls('window.__pcgCandySmoke.prepareChange()');await click(p);
      state=await controls('window.__pcgCandySmoke.drive(3)');assert.ok(state.waitButton&&state.arms===1&&state.actions.length===oldActions);
      await controls('window.__pcgCandySmoke.changedInventory()');state=await controls('window.__pcgCandySmoke.drive(5)');
      assert.ok(!state.waitButton&&state.arms===1&&state.actions.length===oldActions&&/变化/.test(state.status),'变化取消原报价 '+JSON.stringify(state));
    }finally{await controls('window.__pcgCandySmoke?.cleanup()');}
  }
  console.log('糖果培养多页与独立滚动、原生上限、保留量、真实点击、首屏无需滚动确认、滚动时仍可暂停、战斗等待及时机核对（四种尺寸）通过');
};
