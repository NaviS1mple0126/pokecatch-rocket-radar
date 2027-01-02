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
    const get=k=>fixture.querySelector('#pc-candy-'+k),wrap=fixture.querySelector('.pc-candy'),P=PCG_CANDY_PLANNER,scope='123:'+size+'|all';
    const mon={uid:'candy-layout-fixture',id:150,legendary:true,shiny:true,rank:5,level:60,cap:100,xp:8,location:'team',teamSlot:2};
    const stock=Object.fromEntries(P.ITEMS.map(k=>[k,50])),values={'exp-candy-big':2000,'exp-candy-xl':500,'exp-candy-m':100,'exp-candy-s':10};
    const team=[1,3,4,5].map(i=>({uid:'team-fixture-'+i,id:i===5?208:150,legendary:i!==5,shiny:i!==4,rank:i===3?0:5,level:60,cap:100,xp:8,location:'team',teamSlot:i}));
    const full={uid:'team-full',id:150,legendary:true,shiny:true,rank:5,level:100,cap:100,xp:0,location:'team',teamSlot:6,unavailable:'已满级'};
    const candidates=[team[0],mon,...team.slice(1),full,...Array.from({length:119},(_,i)=>({uid:'fixture-'+i,id:i===1?150:208,shiny:i<2,legendary:i===1,rank:i===0?5:i===1?4:0,level:i===0?90:i===1?80:38,cap:100,xp:0,location:'pc'}))];
    let safe=false,arms=0,actions=[],remaining=null,reads=0,recipeCalls=0;
    const native=window.PCG_NATIVE_NAVIGATION;
    function snapshot(input={}){
      const gate={scope,build:'fixture',sourceReady:true,safe,waitable:!safe,reason:safe?'':'队伍成员正在战斗，等待结算',observedAt:Date.now()};
      if(input.gateOnly)return gate;
      const raw=input.uid?candidates.find(m=>m.uid===input.uid):mon;if(!raw||raw.unavailable)return null;
      const costs=Array.from({length:101},(_,i)=>i>=raw.level&&i<100?100:0),{teamSlot,...individual}=raw;
      return {...gate,mon:individual,stock:{...stock},values:{...values},costs,region:'kalos'};
    }
    const fake={liveScope:()=>scope,candyInventory:({offset=0,limit=100}={})=>{reads++;return {scope,complete:true,scanId:1,checked:1376,unreadable:0,teamCount:6,total:candidates.length,offset,nextOffset:offset+limit<candidates.length?offset+limit:null,rows:candidates.slice(offset,offset+limit).map(m=>({...m})),stock,values};},
      candyStatus:snapshot,candyArm(c){
        if(!safe||c.uid!==mon.uid||!P.same(c.snapshot,snapshot()))return {available:true,called:false,ok:false};
        arms++;remaining={...c.use};return {available:true,ok:true,grant:arms,expires:Date.now()+60000,maxBatch:P.BATCH_LIMIT,maxRecipe:c.wholeRecipe?P.RECIPE_LIMIT:0};
      },candyAct(i,g){
        const before=snapshot();if(!safe||i.uid!==mon.uid||g!==arms||!P.same(i.before,before))return {available:true,called:false,ok:false};
        if(i.recipe){
          const recipe=i.recipe,n=P.totalUse(recipe);if(!n||n>P.RECIPE_LIMIT||!P.eq(recipe,P.recipePrefix(remaining,n)))return {available:true,called:false,ok:false};
          recipeCalls++;for(const key of P.ITEMS)for(let n=0;n<recipe[key];n++){const after=P.next(snapshot(),key);Object.assign(mon,after);stock[key]--;remaining[key]--;actions.push({safe,uid:i.uid,key});}
          return {available:true,ok:true,called:true,after:snapshot(),verifiedUse:recipe,finished:!Object.values(remaining).some(n=>n>0)};
        }
        if(!remaining[i.key])return {available:true,called:false,ok:false};
        const count=i.count??1;
        if(!P.nat(count)||count<1||count>P.BATCH_LIMIT||count>remaining[i.key])return {available:true,called:false,ok:false};
        for(let n=0;n<count;n++){const after=P.next(snapshot(),i.key);Object.assign(mon,after);stock[i.key]--;remaining[i.key]--;actions.push({safe,uid:i.uid,key:i.key});}
        return {available:true,ok:true,called:true,after:snapshot(),verifiedCount:count,finished:!Object.values(remaining).some(n=>n>0)};
      },candyDisarm(){}};
    async function drive(n=6,ms=160){for(let i=0;i<n;i++){ui.tick();await new Promise(r=>setTimeout(r,ms));ui.pulse();}}
    const scroller=fixture.closest('.pc-body');
    function inClip(el){
      const r=el.getBoundingClientRect(),clip=scroller.getBoundingClientRect(),tabs=document.querySelector('#pc-growth-panel>.pc-growth-tabs'),tabRect=tabs.getBoundingClientRect();
      const top=Math.max(0,clip.top,tabRect.height?tabRect.bottom:0);
      return r.height>0&&r.width>0&&r.top>=top-1&&r.bottom<=Math.min(innerHeight,clip.bottom)+1&&r.left>=Math.max(0,clip.left)-1&&r.right<=Math.min(innerWidth,clip.right)+1;
    }
    function point(key='start',minHeight=32){const el=typeof key==='string'?get(key):key,r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {x:r.x+r.width/2,y:r.y+r.height/2,clickable:!el.disabled&&inClip(el)&&r.height>=minHeight&&(hit===el||el.contains(hit))};}
    function firstScreen(){return ['target','policy-open','budget','start'].every(k=>inClip(get(k)))&&scroller.scrollTop===0&&point().clickable;}
    function policyFlow(){
      get('policy-open').click();const panel=get('policy-panel'),r=panel.getBoundingClientRect(),q=get('budget').getBoundingClientRect();
      const ok=!panel.hidden&&getComputedStyle(panel).position==='static'&&r.bottom<=q.top+1&&panel.scrollWidth<=panel.clientWidth+1;
      get('policy-close').click();return ok;
    }
    async function stickyStop(){
      get('breakdown').open=true;
      scroller.scrollTop=scroller.scrollHeight;
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const p=point('stop'),scrolled=scroller.scrollTop>0,fits=scroller.scrollHeight<=scroller.clientHeight+1;
      return {...p,clickable:p.clickable&&(scrolled||fits)};
    }
    let watchedImages=[];const events=[],sessionApi=window.PCG_CANDY_SESSION,originalCreate=sessionApi.create;let session,ui;
    for(const type of ['pointerdown','pointerup','click'])fixture.addEventListener(type,e=>{
      const start=get('start'),stop=get('stop');events.push({type,id:e.target.id||e.target.closest?.('[id]')?.id||'',trusted:e.isTrusted,x:e.clientX,y:e.clientY,startHidden:start.hidden,startDisabled:start.disabled,stopHidden:stop.hidden});if(events.length>12)events.shift();
    },true);
    sessionApi.create=(...args)=>(session=originalCreate(...args));
    try{window.PCG_NATIVE_NAVIGATION=fake;ui=PCG_CANDY_UI.mount(id=>fixture.querySelector('#'+id),{visible:()=>true,guard:()=>true,lock:()=>true,unlock(){}});}
    finally{window.PCG_NATIVE_NAVIGATION=native;sessionApi.create=originalCreate;}
    window.__pcgCandySmoke={async drive(n,ms){await drive(n,ms);return this.state();},state(){return {arms,actions:actions.slice(),level:mon.level,status:get('status').textContent,runStatus:get('run-status').textContent,waitButton:!get('stop').hidden,reads,recipeCalls,
      phase:session?.state().phase,working:session?.state().working,startHidden:get('start').hidden,startDisabled:get('start').disabled,quote:get('budget').textContent,member:get('member').textContent,receipt:get('receipt').textContent,stockSummary:get('stock-summary').textContent,button:get('start').textContent,target:get('target').value,point:point(),events:events.slice()};},
      openGap(){watchedImages=[...get('member').querySelectorAll('img'),...get('stock').querySelectorAll('img')];safe=true;},
      imagesStable(){return watchedImages.length>=6&&watchedImages.every(i=>fixture.contains(i));},closeGap(){safe=false;},point,stickyStop,async resetScreen(){get('breakdown').open=false;scroller.scrollTop=0;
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
      async prepareOrdinary(){
        safe=true;get('back').click();await drive(4);get('list').querySelector('[data-uid="'+mon.uid+'"]').click();
        get('target').value='63';get('target').dispatchEvent(new Event('input',{bubbles:true}));
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {point:point(),waiting:get('start').textContent.includes('等待战斗间隙')};
      },
      async prepareMax(){
        safe=true;get('back').click();Object.assign(mon,{level:55,xp:0});
        for(const k of P.ITEMS)stock[k]=k==='exp-candy-s'?19:k==='rare-candy'?30:0;
        values['exp-candy-s']=80;get('refresh').click();await drive(5);
        get('list').querySelector('[data-uid="'+mon.uid+'"]').click();get('settings').click();get('reserve-rare-candy').value='0';get('reserve-rare-candy').dispatchEvent(new Event('input',{bubbles:true}));get('settings-back').click();get('target').value='100';get('target').dispatchEvent(new Event('input',{bubbles:true}));
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {point:point(),actions:actions.length,recipeCalls};
      },
      doneRoster(){const row=get('list').querySelector('[data-uid="'+mon.uid+'"]');return {row:row?.textContent,disabled:row?.disabled,stock:get('stock-summary').textContent};},
      async prepareFactory(){
        safe=true;Object.assign(mon,{id:716,level:5,xp:0,location:'team',teamSlot:2,legendary:true});
        for(const k of P.ITEMS)stock[k]=k==='exp-candy-s'?114:k==='rare-candy'?3:0;
        values['exp-candy-s']=81;get('refresh').click();await drive(5);
        get('list').querySelector('[data-uid="'+mon.uid+'"]').click();get('target').value='100';get('target').dispatchEvent(new Event('input',{bubbles:true}));
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {point:point(),actions:actions.length};
      },
      async cleanup(){try{get('stop').click();await drive(2);await chrome.storage.local.remove(['pcg.candy.pending.v1:','pcg.candy.recent.v1:','pcg.candy.settings.v1:','pcg.candy.filters.v1:'].map(k=>k+encodeURIComponent(scope)));}finally{window.PCG_NATIVE_NAVIGATION=native;body.replaceChildren(...saved);delete window.__pcgCandySmoke;}}};
    ui.pulse();await drive(5);
    const initial=!get('ranked').checked&&!get('shiny').checked&&!get('legend').checked;
    const list=get('list'),singleRoster=!get('list-team')&&!get('list-all')&&!get('sort')&&!get('filter-open');
    if(!(get('search').compareDocumentPosition(get('inventory-open'))&Node.DOCUMENT_POSITION_FOLLOWING)||!(get('inventory-open').compareDocumentPosition(get('list'))&Node.DOCUMENT_POSITION_FOLLOWING))throw Error('检索和筛选应先于库存摘要与名单');
    const hiddenStock=get('inventory-panel').hidden,summaryStock=inClip(get('stock-summary'))&&get('stock-summary').textContent==='经验糖 200 · 神奇 50';
    const rows=[...list.querySelectorAll('.pc-candy-row:not(:disabled)')];
    const firstIds=rows.slice(0,7).map(r=>r.dataset.uid).join(',')==='fixture-0,candy-layout-fixture,team-fixture-1,team-fixture-4,team-fixture-5,fixture-1,team-fixture-3';
    const fiveVisible=rows.length===30&&rows.slice(0,5).every(r=>point(r).clickable);
    const fullToggle=list.querySelector('[data-list-action="toggle-full"]');fullToggle.click();const disabled=list.querySelector('[data-uid="team-full"]'),gray=!!disabled?.disabled&&Number(getComputedStyle(disabled).opacity)<1&&Number(getComputedStyle(list.querySelector('.pc-candy-row:not(:disabled)')).opacity)===1;list.querySelector('[data-list-action="toggle-full"]').click();
    const multi=/1 \/ 5/.test(get('page').textContent)&&list.scrollHeight>list.clientHeight;list.scrollTop=list.scrollHeight;get('next').click();const resetScroll=list.scrollTop===0&&/2 \/ 5/.test(get('page').textContent);get('prev').click();list.scrollTop=0;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const second=list.querySelector('[data-uid="'+mon.uid+'"]');if(!second)throw Error('统一名单目标未显示');
    window.__pcgCandySmoke.stockPoint=()=>point(get('inventory-open'));
    window.__pcgCandySmoke.stockState=()=>({closed:get('inventory-panel').hidden,all:!get('inventory-panel').hidden&&[...get('stock').querySelectorAll('.pc-candy-stock-item>b')].length===5&&[...get('stock').querySelectorAll('.pc-candy-stock-item>b')].every(el=>el.textContent==='50'&&inClip(el)),arms,actions:actions.length});
    const controlsForRoster=k=>k==='filter-clear'?get(k):get(k).closest('label');
    window.__pcgCandySmoke.rosterPoint=k=>{
      const label=point(controlsForRoster(k),24);
      // Verify the full label hit area, then aim at the actual checkbox.
      const nativePoint=point(get(k),k==='filter-clear'?24:10);
      return {...nativePoint,clickable:label.clickable&&nativePoint.clickable,label};
    };
    window.__pcgCandySmoke.rosterState=async()=>{
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      return ({
      ids:[...list.querySelectorAll('.pc-candy-row:not(:disabled)')].map(el=>el.dataset.uid),
      checks:['ranked','shiny','legend'].map(k=>get(k).checked),
      stock:get('inventory-panel').hidden&&inClip(get('stock-summary'))&&get('stock-summary').textContent==='经验糖 200 · 神奇 50',
      arms,actions:actions.length,second:point(list.querySelector('[data-uid="'+mon.uid+'"]')),legendFlags:team.map(m=>({uid:m.uid,legendary:m.legendary})),events:events.slice()
    });};
    window.__pcgCandySmoke.prepareDetail=async function(){
      const target=get('target');if(target.value!=='100'||get('member-uid').textContent!==mon.uid)throw Error('真实第二只选择未绑定正确个体');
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
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const p=point(),initialHotZone=firstScreen();if(!policyFlow())throw Error('策略对比覆盖了报价或超出面板');
    return {bill,invalid,waitingLabel,syntheticSafe,initialHotZone,settingsSeparate,settingsReturn,point:p,fits:wrap.scrollWidth<=wrap.clientWidth+1&&body.scrollWidth<=body.clientWidth+1};};
    return {initial,singleRoster,hiddenStock,summaryStock,firstIds,fiveVisible,gray,multi,resetScroll,rowPoint:point(second)};

  }
  const click=async p=>{assert.equal(p.clickable,true);for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1},sourceSession);};
  for(const [width,height,dpr=1] of [[1280,900],[560,850],[390,844],[360,844],[320,640],[288,676,1.25]]){
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:dpr,mobile:false},sourceSession);await delay(150);
    try{
      const {rowPoint,...roster}=await controls('('+setup.toString()+')('+JSON.stringify(width+'x'+height+'@'+dpr)+')');
      assert.deepEqual(roster,{initial:true,singleRoster:true,hiddenStock:true,summaryStock:true,firstIds:true,fiveVisible:true,gray:true,multi:true,resetScroll:true},width+'×'+height+'@'+dpr+' roster '+JSON.stringify(roster));
      if(width===560||width===360||dpr===1.25){const image=await call('Page.captureScreenshot',{format:'png'},sourceSession);if(process.env.PCG_CANDY_SCREENSHOTS){require('node:fs').mkdirSync(process.env.PCG_CANDY_SCREENSHOTS,{recursive:true});require('node:fs').writeFileSync(require('node:path').join(process.env.PCG_CANDY_SCREENSHOTS,'candy-roster-'+width+'-scale-'+dpr+'.png'),Buffer.from(image.data,'base64'));}}
      assert.equal(rowPoint.clickable,true);
      await click(await controls('window.__pcgCandySmoke.stockPoint()'));assert.deepEqual(await controls('window.__pcgCandySmoke.stockState()'),{closed:false,all:true,arms:0,actions:0},'实际点击按需展开库存');
      await click(await controls('window.__pcgCandySmoke.stockPoint()'));assert.deepEqual(await controls('window.__pcgCandySmoke.stockState()'),{closed:true,all:false,arms:0,actions:0});
      const expected=[['fixture-0','candy-layout-fixture','team-fixture-1','team-fixture-4','team-fixture-5','fixture-1'],['fixture-0','candy-layout-fixture','team-fixture-1','team-fixture-5','fixture-1'],['candy-layout-fixture','team-fixture-1','fixture-1'],['fixture-0','candy-layout-fixture','team-fixture-1','team-fixture-4','team-fixture-5','fixture-1','team-fixture-3']];
      let rosterState;
      for(const [i,key] of ['ranked','shiny','legend','filter-clear'].entries()){
        const filterPoint=await controls('window.__pcgCandySmoke.rosterPoint('+JSON.stringify(key)+')');
        assert.equal(filterPoint.clickable,true,width+'×'+height+' 筛选热区 '+key+' '+JSON.stringify(filterPoint));
        await click(filterPoint);
        rosterState=await controls('window.__pcgCandySmoke.rosterState()');
        assert.deepEqual(rosterState.checks,[0,1,2].map(j=>i<3&&j<=i),width+'×'+height+' 真实复选 '+key+' '+JSON.stringify(rosterState));
        if(i===3){assert.equal(rosterState.ids.length,30);assert.deepEqual(rosterState.ids.slice(0,7),expected[i]);}else assert.deepEqual(rosterState.ids,expected[i],width+'×'+height+' 筛选 '+key+' '+JSON.stringify(rosterState));
        assert.ok(rosterState.stock&&rosterState.arms===0&&rosterState.actions===0,'库存摘要、筛选和重置不授权');
      }
      await click(rosterState.second);const {point,...checks}=await controls('window.__pcgCandySmoke.prepareDetail()');
      assert.deepEqual(checks,{bill:true,invalid:true,waitingLabel:true,syntheticSafe:true,initialHotZone:true,settingsSeparate:true,settingsReturn:true,fits:true},width+'×'+height+' '+JSON.stringify(checks));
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
      assert.equal(await controls('window.__pcgCandySmoke.imagesStable()'),true,'真实升级及库存改变时，成员和五种糖果图片不重建');
      const oldActions=state.actions.length,p=await controls('window.__pcgCandySmoke.prepareChange()');await click(p);
      state=await controls('window.__pcgCandySmoke.drive(3)');assert.ok(state.waitButton&&state.arms===1&&state.actions.length===oldActions);
      await controls('window.__pcgCandySmoke.changedInventory()');state=await controls('window.__pcgCandySmoke.drive(5)');
      assert.ok(!state.waitButton&&state.arms===1&&state.actions.length===oldActions&&/变化/.test(state.status),'变化取消原报价 '+JSON.stringify(state));
      const ordinary=await controls('window.__pcgCandySmoke.prepareOrdinary()');assert.equal(ordinary.waiting,false);
      await click(ordinary.point);state=await controls('window.__pcgCandySmoke.drive(10)');
      assert.ok(state.level===63&&state.arms===2&&state.actions.length>oldActions&&state.actions.every(a=>a.safe&&a.uid==='candy-layout-fixture'),'普通安全状态直接批量执行 '+JSON.stringify(state));
      const max=await controls('window.__pcgCandySmoke.prepareMax()');await click(max.point);
      // No UI drive/poll: the click's native verified result must update the
      // current detail, receipt, stock summary and roster immediately.
      for(let i=0;i<20;i++){state=await controls('window.__pcgCandySmoke.state()');if(state.phase==='done'&&!state.working)break;await delay(25);}
      assert.equal(state.level,100,'Max混合配方直接到确认等级');assert.equal(state.recipeCalls-max.recipeCalls,1,'整配方只发一次MAIN请求');assert.equal(state.actions.length-max.actions,49,'确认19经验+30神奇');
      assert.match(state.member,/Lv.100 \/ 100/);assert.match(state.receipt,/经验糖 19 颗.*神奇糖果 30 颗/);assert.equal(state.stockSummary,'经验糖 0 · 神奇 0');
      await click(await controls('window.__pcgCandySmoke.point("next-mon")'));
      const updatedRoster=await controls('window.__pcgCandySmoke.doneRoster()');assert.ok(updatedRoster.disabled&&/Lv.100/.test(updatedRoster.row),'无需刷新名单就显示满级');assert.equal(updatedRoster.stock,'经验糖 0 · 神奇 0');
      const factory=await controls('window.__pcgCandySmoke.prepareFactory()');await click(factory.point);
      for(let i=0;i<30;i++){state=await controls('window.__pcgCandySmoke.state()');if(state.phase==='done'&&!state.working)break;await delay(25);}
      assert.equal(state.level,100,'工厂战斗队伍原体Lv5→100');assert.equal(state.actions.length-factory.actions,117);assert.match(state.receipt,/经验糖 114 颗.*神奇糖果 3 颗/);assert.equal(state.stockSummary,'经验糖 0 · 神奇 0');
    }finally{await controls('window.__pcgCandySmoke?.cleanup()');}
  }
  console.log('糖果培养多页与独立滚动、原生上限、保留量、真实点击、首屏无需滚动确认、滚动时仍可暂停、战斗等待及时机核对（统一名单含电脑/队伍个体真实点击、360px及125%等效视窗）通过');
};
