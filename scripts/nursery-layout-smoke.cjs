'use strict';
const assert=require('node:assert/strict');
module.exports=async function checkNursery({call,game,controls,sourceSession,delay}){
  await game('document.getElementById("pc-tab-growth").click();document.getElementById("pc-growth-nursery").click();true');
  // Isolated synthetic inventory: real DOM events, focus and scroll, but no game actions.
  async function cards(width){
    const wrap=document.getElementById('pc-growth-nursery-body'),host=document.createElement('div'),children=[...wrap.children].map(node=>[node,node.style.display]);
    const scope='nursery-card-smoke-'+width,hash=String(PCG_ROAD_SHINY.hash(scope)),key='pcg.nursery.queue.v1.'+hash,
      keys=[key,'pcg.nursery.targets.v1.'+hash,'pcg.nursery.session.v2.'+hash];
    const mons=[{uid:'fixture-togepi',id:468,eggSpecies:175},{uid:'fixture-other',id:143,eggSpecies:143},{uid:'fixture-roselia',id:315,eggSpecies:406},...Array.from({length:72},(_,i)=>({uid:'fixture-extra-'+i,id:600,eggSpecies:599}))].map(m=>({...m,familyRemaining:2,level:80,shiny:true,ditto:false,location:'pc',eligible:true,breedingEligible:true,rarity:'rare',familyKey:'family'+m.eggSpecies,groupKnown:true,singleGroup:null}));
    let free=2,actions=0;
    function snapshot(uids=[],collect=false,feeding=false,opts={}){
      return {scope,sourceReady:true,activeTab:true,online:true,clockSure:true,foreground:true,modalIdle:true,settlementIdle:true,nativeActionIdle:true,snapshotComplete:true,observedAt:Date.now(),cap:4,eggCap:4,residents:[],candidates:mons,eggs:[],hatched:0,
        breeding:{known:true,eggIndex:10,eggs:[],ownedMatches:[],ownedMatchesKnown:true,watchedUids:opts.watchUids||[],opportunities:mons.filter(m=>uids.includes(m.uid)).map(m=>({uid:m.uid,eggId:m.eggSpecies,deterministic:true,classification:'ordinary',shiny:false,withBerry:false,capacity:{known:true,familyKey:m.familyKey,remaining:m.id===468?free:2,owned:2}}))}};
    }
    const fake={nurseryCycle:snapshot,liveScope:()=>scope,nurseryInventory:({uids=[]}={})=>{const rows=mons.filter(m=>!uids.length||uids.includes(m.uid)).map(m=>({...m,familyRemaining:m.id===468?free:2}));return {scope,complete:true,total:rows.length,offset:0,nextOffset:null,unlocked:true,rows};},nurseryArm:()=>{actions++;return {ok:false};},nurseryDisarm:()=>({ok:true})};
    const original=window.PCG_NATIVE_NAVIGATION;
    try{
      for(const [node] of children)node.style.display='none';
      host.style.display='contents';host.innerHTML=PCG_NURSERY_TASK_UI.markup();wrap.append(host);
      await chrome.storage.local.set({[key]:{queue:[{uid:mons[0].uid,id:mons[0].id,shiny:true,target:100}],parents:mons.slice(0,2).map(({uid,id,shiny})=>({uid,id,shiny,ditto:false})),mode:'auto',collectEggs:false,feed:{enabled:false,fullOnly:false,fruits:{},breeding:{trainingParents:false,targets:mons.slice(0,2).map(m=>({id:m.eggSpecies,quantity:2,parents:[m.uid],allowNormal:false,task:m.uid}))}}}});
      window.PCG_NATIVE_NAVIGATION=fake;
      const ui=PCG_NURSERY_TASK_UI.bind(id=>host.querySelector('#'+id)||document.getElementById(id),{visible:()=>true,guard:()=>({offlineIdle:true,trackingIdle:true,operationIdle:false}),lock:()=>false,unlock(){}});
      window.PCG_NATIVE_NAVIGATION=original;
      const get=id=>host.querySelector('#pc-nursery-task-'+id),step=async()=>{ui.tick();await new Promise(r=>setTimeout(r,560));};
      for(let i=0;i<5;i++)await step();
      const summaries=['standby','breeders'].map(key=>get(key)),images=summaries.map(node=>[...node.querySelectorAll('img')]);
      if(images[0].length!==1||images[1].length!==2)throw Error('未读到训练及繁育名单预览头像');
      // 使用真实 DOM 验证加载完成后的运行属性，不依赖游戏图片 CDN 或网络。
      for(const img of images.flat())img.setAttribute('data-pcg-mon-ready','');
      let writes=0;const observer=new MutationObserver(records=>{writes+=records.filter(r=>r.type==='childList').length;});summaries.forEach(node=>observer.observe(node,{childList:true}));
      await step();await step();await step();observer.disconnect();
      const previewsStable=writes===0&&summaries.every((node,i)=>[...node.querySelectorAll('img')].every((img,j)=>img===images[i][j]&&img.isConnected))&&images.flat().every(img=>img.hasAttribute('data-pcg-mon-ready'));
      get('manage-parent').click();const card=get('parents').querySelector('[data-goal-card="175"]'),other=get('parents').querySelector('[data-goal-card="143"]');
      if(!card||!other)throw Error('未读到模拟繁育家族');
      const cardImages=[...card.querySelectorAll('img'),...other.querySelectorAll('img')];
      const btn=card.querySelector('[data-goal="175"]');btn.click();const form=get('goal-editor'),input=get('goal-qty');
      const inline=card.contains(form)&&!get('parents').hidden&&!!get('parents').querySelector('[data-goal-card="143"]')&&!form.hidden,verified=get('goal-reload').hidden&&input.value==='2';
      const proof=card.querySelector('[data-family-proof]');const folded=!proof.open;proof.querySelector('summary').click();
      get('goal-one').click();const preset=input.value==='1'&&get('goal-needed').textContent==='还需产出 1 颗目标闪蛋';get('goal-max').click();get('goal-minus').click();
      input.focus({preventScroll:true});free=3;await step();await step();
      const retained=cardImages.every(img=>get('parents').contains(img))&&card.isConnected&&card===get('parents').querySelector('[data-goal-card="175"]')&&card.contains(form)&&document.activeElement===input&&input.value==='1'&&input.max==='3';
      const start=get('goal-save');start.scrollIntoView({block:'center',behavior:'instant'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const rect=start.getBoundingClientRect(),hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
      const proofOpen=card.querySelector('[data-family-proof]').open,clicked=hit===start||start.contains(hit);
      get('pick').click();get('parent-target').querySelector('input[value="fixture-roselia"]').click();
      const selectedProof=get('parent-qty').max==='2'&&get('parent-limit').textContent.includes('新增 1 个目标，需产闪蛋 2 颗')&&get('parent-count').textContent==='2';
      // The confirmation must be clickable before any outer scroll, and stay put while a long inventory scrolls.
      const verifyPicker=async(list,button,quantity)=>{
        const body=document.getElementById('pc-body');
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const choices=get(list),confirm=get(button),qty=get(quantity),before=confirm.getBoundingClientRect(),outer=body.scrollTop;
        const hit=node=>{const r=node.getBoundingClientRect(),b=body.getBoundingClientRect(),e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          return r.top>=b.top&&r.bottom<=b.bottom&&!!e&&(e===node||node.contains(e));};
        const initial=hit(confirm)&&hit(qty)&&choices.scrollHeight>choices.clientHeight;
        choices.scrollTop=choices.scrollHeight;await new Promise(r=>requestAnimationFrame(r));
        const result=initial&&choices.scrollTop>0&&body.scrollTop===outer&&Math.abs(confirm.getBoundingClientRect().top-before.top)<1&&hit(confirm)&&hit(qty);
        if(!result)throw Error('选择页底部操作不可见 '+JSON.stringify({list,initial,outer,after:body.scrollTop,scroll:choices.scrollTop,view:choices.clientHeight,body:body.clientHeight,rect:before.toJSON(),current:confirm.getBoundingClientRect().toJSON()}));
        return result;
      };
      const parentFooter=await verifyPicker('parent-target','parent-add','parent-qty');
      get('cancel').click();get('list-train').click();get('pick').click();
      const trainFooter=await verifyPicker('target','add','level');
      get('cancel').click();get('back').click();get('config').click();
      get('feed-enable').click();get('feed-berry-oran').click();get('belue-enable').click();
      const openSettings=get('feed-detail').open&&get('belue-detail').open&&wrap.scrollWidth<=wrap.clientWidth+1;
      const reserve=get('reserve-berry-oran');reserve.focus({preventScroll:true});const keyboard=document.activeElement===reserve&&reserve.getBoundingClientRect().width>0;
      get('close').click();get('config').click();const collapsedSettings=!get('feed-detail').open&&!get('belue-detail').open&&get('feed-enable').checked&&get('belue-enable').checked;
      return {previewsStable,inline,verified,retained,folded,preset,proofOpen,hit:clicked,selectedProof,parentFooter,trainFooter,openSettings,keyboard,collapsedSettings,fits:wrap.scrollWidth<=wrap.clientWidth+1,actions};
    }finally{
      window.PCG_NATIVE_NAVIGATION=original;host.remove();for(const [node,display] of children)node.style.display=display;await chrome.storage.local.remove(keys);
    }
  }
  for(const [width,height] of [[1280,900],[1280,720],[560,900],[360,900],[320,900]]){
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},sourceSession);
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
    assert.deepEqual(result,{home:true,row:1,manager:true,train:true,parent:true,settings:true,back:true},width+'x'+height+' '+JSON.stringify(result));
    const family=await controls('('+cards.toString()+')('+JSON.stringify(width+'x'+height)+')');
    assert.deepEqual(family,{previewsStable:true,inline:true,verified:true,retained:true,folded:true,preset:true,proofOpen:true,hit:true,selectedProof:true,parentFooter:true,trainFooter:true,openSettings:true,keyboard:true,collapsedSettings:true,fits:true,actions:0},width+'x'+height+' '+JSON.stringify(family));
  }
  console.log('培育看板、单行蛋位、双名单、批量选择长列表独立滚动、固定确认区和设置五种窗口尺寸通过');
};
