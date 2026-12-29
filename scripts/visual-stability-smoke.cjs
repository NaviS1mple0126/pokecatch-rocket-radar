'use strict';
// 隔离 Chrome 的真实 DOM 与真实 PNG 解码。不读取玩家账号或触发游戏动作。
const assert=require('node:assert/strict');
module.exports=async function({controls,call,session}){
  async function run(){
    const V=PCG_MON_VISUALS,UI=PCG_HUD_UI,host=document.getElementById('pc-hud'),fixture=document.createElement('div');
    fixture.style.cssText='position:fixed;left:10px;top:10px;width:450px;max-height:90vh;overflow:auto;background:#111;z-index:9999';
    host.append(fixture);
    const box=()=>{const node=document.createElement('section');fixture.append(node);return node;};
    const imgKey=i=>i.getAttribute('data-pcg-image-key');
    const loaded=async node=>{
      for(let n=0;n<100;n++){
        const images=[...node.querySelectorAll('img')];
        if(images.length&&images.every(i=>i.complete&&(i.naturalWidth>0&&i.hasAttribute(i.hasAttribute('data-pcg-game-icon')?'data-pcg-game-ready':'data-pcg-mon-ready')||i.dataset.pcgGameIcon==='enigma-berry'&&i.hidden)))return;
        await new Promise(r=>setTimeout(r,20));
      }
      throw Error('真实图标未完成加载：'+[...node.querySelectorAll('img')].map(i=>[i.getAttribute('src'),i.complete,i.naturalWidth,i.hidden]).join(';'));
    };
    const snapshot=node=>[...node.querySelectorAll('img')].map(i=>({i,src:i.getAttribute('src'),hidden:i.hidden,style:i.getAttribute('style'),ready:i.hasAttribute('data-pcg-mon-ready')||i.hasAttribute('data-pcg-game-ready')}));
    const same=(node,images)=>images.every(o=>node.contains(o.i)&&o.i.getAttribute('src')===o.src&&o.i.hidden===o.hidden&&o.i.getAttribute('style')===o.style&&(o.i.hasAttribute('data-pcg-mon-ready')||o.i.hasAttribute('data-pcg-game-ready'))===o.ready);
    function observe(node,images){
      const watched=new Set(images.map(x=>x.i)),mo=new MutationObserver(()=>{});
      mo.observe(node,{subtree:true,childList:true,attributes:true});
      return ()=>{const changed=mo.takeRecords().some(r=>watched.has(r.target)||[...r.addedNodes,...r.removedNodes].some(n=>[...watched].some(i=>n===i||n.contains?.(i))));mo.disconnect();return changed;};
    }
    try{
      const berries=box(),stop=document.createElement('button'),calls=[];
      const state={loaded:true,scope:'fixture',rows:[
        {key:'starf-berry',name:'星桃果',effect:'异色 ×2',amount:8,remaining:7200000,selected:true,automatic:true,status:'生效中',config:{duration:60,reserve:1}},
        {key:'golden-razz-berry',name:'金色蔓莓果',effect:'捕获',amount:9,remaining:3600000,selected:true,automatic:true,status:'生效中',config:{duration:60,reserve:0}},
        {key:'enigma-berry',name:'谜芝果',effect:'未收录',amount:1,selected:false,automatic:true,status:'等待',config:{duration:60,reserve:0}}
      ]};
      PCG_BERRY_UI.bind(id=>id==='pc-berry-list'?berries:stop,{select:(key,checked)=>{calls.push([key,checked]);return true;},configure:()=>true,clear(){}},()=>{});
      const renderBerry=()=>PCG_BERRY_UI.update(berries,state);
      renderBerry();await loaded(berries);
      const berriesBefore=snapshot(berries),berryObserver=observe(berries,berriesBefore),firstSwitch=berries.querySelector('input[data-berry="starf-berry"]');
      for(let i=0;i<8;i++){state.rows[0].remaining-=1000;state.rows[1].remaining-=1000;renderBerry();}
      state.rows[0].amount=7;state.rows[0].config.reserve=2;renderBerry();
      const berryStable=same(berries,berriesBefore)&&!berryObserver()&&berries.textContent.includes('1:59:52')&&berries.textContent.includes('×7')&&berries.querySelector('input[data-berry-reserve="starf-berry"]').value==='2'&&firstSwitch.checked===true;
      state.rows[0].selected=false;state.rows[2].blocked=true;state.rows.reverse();renderBerry();
      const berryReorder=same(berries,berriesBefore)&&berries.firstElementChild.textContent.includes('谜芝果')&&berries.querySelector('input[data-berry="starf-berry"]')===firstSwitch&&!firstSwitch.checked;
      firstSwitch.click();const berryClick=calls.length===1&&calls[0][0]==='starf-berry'&&calls[0][1]===true;
      const missing=berries.querySelector('img[data-pcg-game-icon="enigma-berry"]'),failedIcon=missing.hidden&&!missing.hasAttribute('data-pcg-game-ready');

      const road=box(),r1={id:25,name:'皮卡丘',probability:1,safe:true,entries:[100],shinyGain:1},r2={id:74,name:'小拳石',probability:1,safe:true,entries:[100],shinyGain:1};
      let need=40,groups=[{id:25,rows:[r1]},{id:74,rows:[r2]}];
      const renderRoad=()=>UI.renderCandidateGroups(road,groups,{sameTarget:()=>false,selectedHtml:'',enrich:x=>x,rowOptions:()=>({chapter:'合成路线',need,hasShiny:false,active:false}),viewKey:'fixture'});
      renderRoad();await loaded(road);const roadBefore=snapshot(road),roadObserver=observe(road,roadBefore),fallback=road.querySelector('img[data-pcg-image-key*="/74.png"]');
      for(let i=0;i<5;i++){need--;renderRoad();}
      const roadStable=same(road,roadBefore)&&!roadObserver()&&road.textContent.includes('再遇 35 场')&&fallback.getAttribute('src')==='/assets/pokemon/shiny/74.png?i=2012'&&!fallback.hasAttribute('data-pcg-mon-art');
      groups.reverse();renderRoad();
      const roadReorder=same(road,roadBefore)&&road.firstElementChild.querySelector('.pc-row')?.dataset.id==='74'&&road.firstElementChild.contains(fallback);
      groups=[{id:10,rows:[{...r1,id:10,name:'绿毛虫'}]},groups[0]];renderRoad();await loaded(road);
      const roadChanged=!road.contains(roadBefore[0].i)&&road.contains(fallback)&&road.querySelector('img[data-pcg-image-key*="/10.png"]');

      const nursery=box(),save={trainer:{id:987,since:123456}},native=PCG_NATIVE_NAVIGATION,read=native.read,oldStatus=native.nurseryStatus,oldSave=PCG_SAVE.read;
      const status={scope:'123456:987|all',observedAt:Date.now(),gameTime:600000,clockSure:true,lost:false,complete:true,unlocked:true,slots:3,incubator:2,
        residents:[{uid:'x',id:25,level:40,shiny:true,ditto:false,candyMs:60000},{uid:'d',id:132,level:10,ditto:true,candyMs:60000},{uid:'x2',id:25,level:42,shiny:true,ditto:false,candyMs:60000}],
        eggs:[{uid:'e',id:175,shinyState:'shiny',laidAt:0,hatchAt:1200000},{uid:'f',laidAt:0,hatchAt:900000}],eggGoalMs:14400000,eggMs:7200000,breedingActive:true,candyGoalMs:300000,eggWait:0};
      const monitor=PCG_NURSERY_MONITOR.bind(()=>nursery);
      const pulse=()=>{try{native.read=()=>save;PCG_SAVE.read=()=>save;native.nurseryStatus=()=>({...status,observedAt:Date.now()});monitor.pulse(true);}finally{native.read=read;native.nurseryStatus=oldStatus;PCG_SAVE.read=oldSave;}};
      pulse();await loaded(nursery);const nBefore=snapshot(nursery),nObserver=observe(nursery,nBefore);
      status.residents[0].level=41;status.gameTime+=61000;status.eggMs+=61000;pulse();
      const nurseryStable=same(nursery,nBefore)&&!nObserver()&&nursery.textContent.includes('Lv.41')&&nursery.textContent.includes('0:09');
      const egg=nursery.querySelector('[data-egg-slot="0"]');egg.click();const eggClick=egg.getAttribute('aria-expanded')==='true'&&nursery.querySelector('.pc-nursery-slot-detail')!==null;
      const residents=[...nursery.querySelectorAll('.training')],eggs=[...nursery.querySelectorAll('[data-egg-slot]')];
      status.residents.reverse();status.eggs.reverse();pulse();
      const nurseryDuplicates=same(nursery,nBefore)&&nursery.querySelector('.training')===residents[2]&&nursery.querySelector('[data-egg-slot="1"]')===eggs[0]&&egg.getAttribute('aria-expanded')==='true';
      const changed=eggs[1].querySelector('img');status.eggs[0].id=25;status.eggs[0].shinyState='ordinary';pulse();await loaded(nursery);
      const nurseryChange=nursery.querySelector('[data-egg-slot="0"]')===eggs[1]&&!nursery.contains(changed)&&eggs[1].querySelector('img').getAttribute('src').includes('/25.png');

      const trade=box();trade.innerHTML=PCG_TRADE_PLAN_UI.markup();
      let order={id:'world-fixture',give:25,want:74,shiny:true,phase:'pending',expires:Date.now()+60000};
      const plan=()=>({scope:'123456:987|all',complete:false,mode:'world',slots:1,offers:[order]});
      const mount=PCG_TRADE_AUTO_UI.mount;let tradeUI;
      try{PCG_TRADE_AUTO_UI.mount=()=>null;tradeUI=PCG_TRADE_PLAN_UI.bind(id=>trade.querySelector('#'+id),plan);}finally{PCG_TRADE_AUTO_UI.mount=mount;}
      tradeUI.pulse(true);const offers=trade.querySelector('#pc-trade-offers');offers.closest('details').open=true;await loaded(offers);
      const tBefore=snapshot(offers),tObserver=observe(offers,tBefore);
      order={...order,phase:'accepted',ready:Date.now()};tradeUI.pulse(true);
      const tradeStable=same(offers,tBefore)&&!tObserver()&&offers.textContent.includes('已匹配');

      const ranking=box();ranking.innerHTML=PCG_RANKING.markup();
      let rankSave={...save,mons:[]};const rankUI=PCG_RANKING.bind(id=>ranking.querySelector('#'+id),()=>rankSave);
      rankUI.pulse();const rankRows=ranking.querySelector('#pc-rank-rows'),rankId=Number(rankRows.querySelector('[data-rank-id]').dataset.rankId);
      ranking.querySelector('#pc-rank-search').value=String(rankId);rankUI.pulse();await loaded(rankRows);
      const rBefore=snapshot(rankRows),rObserver=observe(rankRows,rBefore),rankCard=rankRows.querySelector('[data-rank-id="'+rankId+'"]');rankCard.open=true;
      rankSave={...rankSave,mons:[{uid:'rank-fixture',id:rankId,shiny:false}]};rankUI.pulse();
      const rankingStable=same(rankRows,rBefore)&&!rObserver()&&rankCard.open&&rankCard.textContent.includes('持有');

      const dex=box(),dexPanel=document.getElementById('pc-dex-panel').cloneNode(true);dexPanel.hidden=false;dex.append(dexPanel);
      const dexGet=id=>dex.querySelector('#'+id);
      dexGet('pc-dex-mode').value='ordinary';dexGet('pc-dex-stock').value='all';dexGet('pc-dex-search').value='25';
      let dexSave={...save,dex:{},mons:[],team:[],adv:{unlocked:2}};
      const dexUI=PCG_DEX_OVERVIEW.connect(dexGet,()=>{},{}),pulseDex=()=>{try{native.read=()=>dexSave;PCG_SAVE.read=()=>dexSave;dexUI.pulse();}finally{native.read=read;PCG_SAVE.read=oldSave;}};
      pulseDex();const dexRows=dexGet('pc-dex-rows');await loaded(dexRows);const dBefore=snapshot(dexRows),dObserver=observe(dexRows,dBefore),dexCard=dexRows.querySelector('[data-pcg-key="dex:25"]');
      dexSave={...dexSave,dex:{25:{n:1}}};pulseDex();
      const dexStable=!!dexCard&&same(dexRows,dBefore)&&!dObserver()&&dexCard.textContent.includes('已登记');

      const generic=box(),markup=(value,selected,extra=false)=>'<details data-pcg-key="details"><summary>详情</summary><div data-pcg-key="a">'+V.thumb(25,true,true)+'<input type="checkbox" '+(selected?'checked':'')+'><input type="number" value="'+value+'">'+(extra?'<span>状态变化</span>':'')+'</div></details>';
      V.patchHTML(generic,markup(1,true));await loaded(generic);const details=generic.querySelector('details');details.open=true;const gBefore=snapshot(generic),gObserver=observe(generic,gBefore);
      V.patchHTML(generic,markup(2,false,true));
      const controlsStable=same(generic,gBefore)&&!gObserver()&&details===generic.querySelector('details')&&details.open&&generic.querySelector('[type=checkbox]').checked===false&&generic.querySelector('[type=number]').value==='2';
      const number=generic.querySelector('[type=number]');number.focus();number.value='9';
      V.patchHTML(generic,markup(3,true,true));
      const focusStable=document.activeElement===number&&number.value==='9'&&same(generic,gBefore);
      return {berryStable,berryReorder,berryClick,failedIcon,roadStable,roadReorder,roadChanged:!!roadChanged,nurseryStable,eggClick,nurseryDuplicates,nurseryChange,tradeStable,rankingStable,dexStable,controlsStable,focusStable};
    }finally{fixture.remove();}
  }
  const result=await controls('('+run.toString()+')()');
  console.log('VISUAL STABILITY',JSON.stringify(result));
  assert.deepEqual(result,{berryStable:true,berryReorder:true,berryClick:true,failedIcon:true,roadStable:true,roadReorder:true,roadChanged:true,nurseryStable:true,eggClick:true,nurseryDuplicates:true,nurseryChange:true,tradeStable:true,rankingStable:true,dexStable:true,controlsStable:true,focusStable:true});
  await call('Browser.close');
};
