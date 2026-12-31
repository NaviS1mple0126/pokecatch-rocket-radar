// 同一驱动可对 7.1.1 基线与候选重复运行。只操作隔离游戏页的浏览入口，不模拟消费。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
module.exports=async({call,game,session,temp})=>{
  const folder=process.env.PCG_UI_EVIDENCE||path.join(temp,'ui-evidence');
  fs.mkdirSync(folder,{recursive:true});
  const initial=await game('localStorage.getItem("gachamon-save-v1")');
  const modern=await game('!!document.getElementById("pc-tab-more")');
  const visible=async id=>game(`(()=>{const e=document.getElementById(${JSON.stringify(id)});return !!(e&&!e.disabled&&e.getClientRects().length&&!e.closest('[hidden],[inert]'));})()`);
  const click=async id=>{
    assert(await visible(id),'玩家不可见或不能点击：'+id);
    const p=await game(`(async()=>{const e=document.getElementById(${JSON.stringify(id)});e.scrollIntoView({block:'nearest',behavior:'instant'});
      let prev=null,stable=0;
      for(let frame=0;frame<60;frame++){
        await new Promise(r=>requestAnimationFrame(r));
        const b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
        stable=prev&&prev.x===x&&prev.y===y?stable+1:0;
        if(stable>=2)return {x,y,hit:e.contains(document.elementFromPoint(x,y))};
        prev={x,y};
      }
      throw Error('按钮位置未稳定 '+e.id);})()`);
    assert(p.hit,'玩家点击位置被遮挡：'+id);
    await call('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1},session);
    await call('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1},session);
  };
  const bossTabs=await game('!!document.getElementById("pc-boss-k-tab-target")');
  const settlement=['pc-tab-offline',...(bossTabs?['pc-boss-k-tab-offline']:[])];
  const routes={today:['pc-tab-today'],road:['pc-tab-road'],candidates:['pc-tab-road','pc-road-browse-all'],
    dex:[...(modern?['pc-tab-more']:[]),'pc-tab-dex'],
    ...(bossTabs?{target:['pc-tab-offline','pc-boss-k-tab-target'],pad:['pc-tab-offline','pc-boss-k-tab-pad']}:{}),
    offline:[...settlement,'pc-offline-tab-auto'],offlineManual:[...settlement,'pc-offline-tab-manual'],
    ...Object.fromEntries(['nursery','berry','candy','nature','ranking'].map(k=>[k,['pc-tab-growth','pc-growth-'+k]])),
    settings:['pc-general-open'],...(modern?{more:['pc-tab-more']}: {})};
  if(await game('!!document.getElementById("pc-offline-parameters")'))routes.offlineParameters=[...settlement,'pc-offline-tab-auto','pc-offline-param-summary'];
  assert(await game('!document.querySelector("#pc-trade-panel,#pc-tab-trade,#pc-subtab-trade,#pc-today-tool-trade")'),'交换方案入口仍然存在');
  const rows=[],failures=[];
  // 同尺寸、同合成存档、同浏览器、相同面板默认大小。证据覆盖各业务首屏。
  for(const [w,h] of [[1366,768],[360,800],[800,360],[768,1024],[1920,1080]]){
    await call('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false},session);
    await game(`document.getElementById('pc-panel-scale').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));true`);
    for(const [name,ids] of Object.entries(routes)){
      try{
        if(await visible('pc-general-close'))await click('pc-general-close');

        // 每个状态在相同起点取证；高级设置默认收起，摘要也是键盘可用的入口。
        if(name==='offlineParameters')await game('document.getElementById("pc-offline-parameters").open=false;true');
        const actualRoute=[];
        for(const id of ids){
          await click(id);actualRoute.push(id);
          // 返回路闪时页面会保留高级列表状态，首次使用取证必须先回到首页。
          if(id==='pc-tab-road'&&await visible('pc-road-browser')&&name==='road'){await click('pc-road-browser-back');actualRoute.push('pc-road-browser-back');}
          if(id.startsWith('pc-boss-k-tab-'))assert(await game(`document.getElementById("${id}").ariaSelected==="true"`),'子页未选中 '+id);
        }
        await game('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
        if(name==='offline'||ids.includes('pc-offline-tab-auto'))assert(await game('document.getElementById("pc-offline-tab-auto").ariaSelected==="true"&&!document.getElementById("pc-offline-auto-view").hidden'),'自动抓取未选中');
        if(name==='offlineParameters')assert(await game('document.getElementById("pc-offline-parameters").open'),'重抽设置未展开');
        const v=await game(`(()=>{const p=document.getElementById('pc-panel'),r=p.getBoundingClientRect(),b=document.getElementById('pc-body');return {panel:[r.x,r.y,r.width,r.height].map(Math.round),layout:p.dataset.layout,overflow:p.scrollWidth-p.clientWidth,bodyOverflow:b.scrollWidth-b.clientWidth,selected:[...p.querySelectorAll('#pc-nav button[aria-selected=true]')].map(e=>e.id)};})()`);
        assert.equal(v.selected.length,1,'主导航选择不唯一');assert(v.overflow<=1&&v.bodyOverflow<=2,'面板或正文横向溢出 '+JSON.stringify(v));
        if(name==='road'){
          const pick=await game(`(()=>{const card=document.querySelector('#pc-road-pick-card .pc-quick-plan');
            if(!card)return null;
            const btn=card.querySelector('.pc-quick-start'),b=btn.getBoundingClientRect(),title=card.querySelector('summary');
            return {layout:getComputedStyle(card).display,title:getComputedStyle(title).display,overflow:card.scrollWidth-card.clientWidth,hit:btn.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))};
          })()`);
          assert(pick&&pick.layout==='grid'&&pick.title==='flex'&&pick.overflow<=1,'推荐卡布局异常 '+JSON.stringify(pick));
          if(h>=768)assert(pick.hit,'推荐追踪按钮被遮挡');
        }
        const filename=w+'x'+h+'-'+name+'.png';const png=await call('Page.captureScreenshot',{format:'png'},session);fs.writeFileSync(path.join(folder,filename),Buffer.from(png.data,'base64'));
        rows.push({viewport:[w,h],name,route:actualRoute,clicks:actualRoute.length,...v,filename});
      }catch(e){failures.push({viewport:[w,h],name,error:String(e)});}
    }
  }
  const saveUnchanged=await game('localStorage.getItem("gachamon-save-v1")')===initial;
  fs.writeFileSync(path.join(folder,'report.json'),JSON.stringify({modern,fixture:'isolated synthetic save, no live player',rows,failures,saveUnchanged},null,2));
  assert(saveUnchanged,'浏览修改了游戏存档');assert.equal(failures.length,0,JSON.stringify(failures));console.log('UI_PROOF',folder,rows.length);
};
