// 发布门槛的真实 Chrome 布局与交互采样，所有操作均限于合成游戏页。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
module.exports=async({controls,call,game,session,temp})=>{
  const save=await game('localStorage.getItem("gachamon-save-v1")'),views=[];
  for(const [width,height] of [[360,800],[800,360],[768,1024],[1366,768],[1920,1080]]){
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},session);
    await new Promise(r=>setTimeout(r,160));
    await game(`(()=>{const grip=document.getElementById('pc-panel-scale');grip.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
      if(innerWidth>=1000)for(let i=0;i<30;i++)grip.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));return true;})()`);
    await new Promise(r=>setTimeout(r,120));
    for(const tab of ['today','road','offline','growth','more']){
      await game('document.getElementById("pc-tab-'+tab+'").click();true');
      const v=await game(`(()=>{const p=document.getElementById('pc-panel'),b=document.getElementById('pc-body'),n=document.getElementById('pc-nav'),r=p.getBoundingClientRect();
        return {tab:${JSON.stringify(tab)},layout:p.dataset.layout,width:r.width,height:r.height,body:b.clientHeight,overflow:p.scrollWidth>p.clientWidth+1,
        nav:[...n.querySelectorAll('button')].every(el=>{const x=el.getBoundingClientRect();return x.width>=24&&x.height>=(p.dataset.layout==='narrow'?44:24)&&x.left>=r.left-1&&x.right<=r.right+1&&x.top>=r.top-1&&x.bottom<=r.bottom+1;})};})()`);
      assert.equal(v.overflow,false,JSON.stringify({width,height,...v}));assert.equal(v.nav,true,JSON.stringify(v));assert(v.body>=60,JSON.stringify(v));
      if(width>=1000)assert.equal(v.layout,'wide',JSON.stringify({viewport:[width,height],...v}));views.push({viewport:[width,height],...v});
    }
    const png=await call('Page.captureScreenshot',{format:'png'},session);fs.writeFileSync(path.join(temp,'release-'+width+'x'+height+'.png'),Buffer.from(png.data,'base64'));
  }
  await call('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false},session);
  await game('document.getElementById("pc-panel-scale").dispatchEvent(new MouseEvent("dblclick",{bubbles:true}));document.getElementById("pc-tab-road").click();true');
  const timings=await game(`(async()=>{const el=document.getElementById('pc-road-browse-search'),samples=[];if(!el)throw Error('缺少候选筛选入口');
    for(let i=0;i<50;i++){const at=performance.now();el.value=i%2?'皮':'';el.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));samples.push(performance.now()-at);}return samples;})()`);
  const sorted=[...timings].sort((a,b)=>a-b),p95=sorted[Math.ceil(sorted.length*.95)-1];assert(p95<=150,'筛选绘制 p95 超过150ms '+p95);
  const interactions=await game(`(async()=>{const result={navigation:[],growth:[],disclosure:[]},frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    for(let i=0;i<50;i++){let at=performance.now();document.getElementById('pc-tab-'+['today','road','offline','growth','more'][i%5]).click();await frame();result.navigation.push(performance.now()-at);}
    document.getElementById('pc-tab-growth').click();
    for(let i=0;i<50;i++){const at=performance.now();document.getElementById('pc-growth-'+['nursery','candy','nature','berry','ranking'][i%5]).click();await frame();result.growth.push(performance.now()-at);}
    document.getElementById('pc-tab-today').click();const details=document.getElementById('pc-today-sources');if(!details)throw Error('缺少实际今日详情入口');
    for(let i=0;i<50;i++){const at=performance.now();details.querySelector('summary').click();await frame();result.disclosure.push(performance.now()-at);}return result;})()`);
  const interactionP95={};for(const [name,samples] of Object.entries(interactions)){const values=[...samples].sort((a,b)=>a-b);interactionP95[name]=values[Math.ceil(values.length*.95)-1];assert(interactionP95[name]<=150,name+' p95 超过150ms '+interactionP95[name]);}
  // 公共状态组件使用真实DOM，显示和定位不能调用执行器。其他账号状态立即清除。
  const task=await controls(`(()=>{const box=document.createElement('div');box.innerHTML=PCG_TASK_STATUS.markup();document.getElementById('pc-panel').append(box);
    let model={scope:'release',nursery:{scope:'release',pending:true,reason:'等待孵化结果'},candy:{scope:'release',phase:'paused'}},opens=[];
    const get=id=>box.querySelector('#'+id),ui=PCG_TASK_STATUS.bind(get,{read:()=>model,open:id=>opens.push(id)});
    ui.pulse();const before=get('pc-tasks-summary').textContent;get('pc-tasks').open=true;get('pc-tasks-list').querySelector('[data-task-open=nursery]').click();
    const ok=before.includes('核验 1')&&before.includes('暂停 1')&&opens.join(',')==='nursery'&&!get('pc-tasks').open;
    model={scope:'other',nursery:{scope:'release',pending:true}};ui.pulse();const cleared=get('pc-tasks').hidden;box.remove();return {ok,cleared};})()`);
  assert.deepEqual(task,{ok:true,cleared:true});
  for(const id of ['candy','nature','ranking','dex']){
    const target=id==='dex'?'pc-tab-dex':'pc-growth-'+id;
    const selected=await game(`(()=>{const el=id=>document.getElementById(id);
      el('pc-tab-today').click();el('pc-today-tool-${id}').click();
      return '${id}'==='dex'?String(!el('pc-dex-panel').hidden):el('${target}').getAttribute('aria-selected');})()`);
    assert.equal(selected,'true','今日直达 '+id);
  }
  assert.equal(await game('localStorage.getItem("gachamon-save-v1")'),save,'浏览和筛选不得写入真实存档键');
  const result={views,timings,p95,interactions,interactionP95,task};fs.writeFileSync(path.join(temp,'release-ui.json'),JSON.stringify(result,null,2));
  console.log('RELEASE_UI',JSON.stringify({views:views.length,filterSamples:50,p95,interactionP95,task}));
};
