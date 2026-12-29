// 隔离 Chrome 内使用真实 MV3 后台和 Port，验证迟到客户端、跨标签互斥及账号恢复。
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
module.exports=async({controls,call,session,temp})=>{
  const source=fs.readFileSync(path.join(__dirname,'../offline-auto-v2.js'),'utf8');
  async function scenario(){
    const api=PCG_OPERATION_CLIENT,scope='17:42|all',storage=chrome.storage.local;
    await storage.set({'pcg.offlineAutoCfg.v1':{on:true},'pcg.offlineAutoJob.v2':null,'pcg.legendSweepQueue.v1':null});
    const a=api.create(undefined,{module:'offline'}),b=api.create(undefined,{module:'candy'});
    const hold=await a.hold(scope),blocked=await b.run(scope,()=>true);
    const exclusive=hold.acquired===true&&blocked.acquired===false;
    await hold.release();const available=(await b.run(scope,()=>true)).acquired===true;
    let now=100000,title=true,clicks=0,calls=0;
    const save={trainer:{id:42,since:17},lastTick:99000,adv:{event:{raid:true,id:132,reg:'kanto',date:'2026-12-22'}}};
    const job={id:132,name:'异色百变怪',owner:'[42,17]',at:now,phase:'away',target:{kind:'raid',id:132,reg:'kanto',date:'2026-12-22'},cutMs:600000,limit:4};
    await storage.set({'pcg.offlineAutoJob.v2':job});
    const go=document.createElement('button');go.textContent='继续';go.onclick=()=>{
      clicks++;title=false;save.lastTick=now;save.raids={done:{'kanto|2026-12-22':now},doneBoss:{'kanto|2026-12-22':132}};
    };document.body.append(go);
    const nativeTimer=window.setTimeout.bind(window);
    const fastTimer=(fn,ms)=>ms===8000?nativeTimer(fn,ms):nativeTimer(()=>{now+=ms;fn();},0);
    class Clock extends Date{static now(){return now;}}
    let nativeScope=scope;
    const offlineRoot={setInterval(){},clearInterval(){},setTimeout:fastTimer,clearTimeout:window.clearTimeout.bind(window),addEventListener(){},dispatchEvent(){},
      CustomEvent,location:{href:location.href,origin:location.origin,pathname:'/',reload(){throw Error('不应刷新');}},
      chrome:{runtime:chrome.runtime,storage:{local:storage}},
      localStorage:{getItem:()=>JSON.stringify(save)},
      navigator:{locks:{request:async(name,options,fn)=>fn({})}},
      PCG_NATIVE_NAVIGATION:{captureStatus:()=>({scope:nativeScope,lost:false,cloud:false,catchup:false,simulating:false})},
      PCG_RAID_POOL:{verify:async()=> 'fixture-build',identity:()=> 'fixture-build',pool:async()=>[{task:async()=>{calls++;return {ms:1000,span:3600000};}}],disposePool(){}},
      document:{hidden:false,documentElement:document.documentElement,createElement:tag=>document.createElement(tag),
        querySelectorAll:selector=>selector==='button.ti-go'&&title?[Object.assign(document.createElement('button'),{textContent:'继续',getClientRects:()=>[1],click:()=>go.click()})]:[],
        querySelector:selector=>!title&&selector.includes('button[data-screen]')?{}:null}};
    let ready;
    const initialized=new Promise(resolve=>{ready=resolve;});
    let resume;
    const continueTest=new Promise(resolve=>{resume=resolve;});
    const work=(async function(setTimeout,Date){
      __OFFLINE_SOURCE__
      await offlineRoot.PCG_OFFLINE_AUTO_V2_API.tick();ready();await continueTest;
      await offlineRoot.PCG_OFFLINE_AUTO_V2_API.tick();
    })(fastTimer,Clock);
    await initialized;
    const overlay=[...document.querySelectorAll('#pc-offline-auto-v2-overlay')].at(-1);
    const waiting=clicks===0&&calls===0&&/协调.*恢复/.test(overlay.shadowRoot.getElementById('status').textContent);
    window.__pcgCoordinationReady=true;
    await new Promise(resolve=>{window.__pcgCoordinationContinue=resolve;});
    // 后续脚本就绪后恢复绑定，先以相反账号验证不能越权。
    offlineRoot.PCG_OPERATION_CLIENT=api;nativeScope='17:99|all';
    await offlineRoot.PCG_OFFLINE_AUTO_V2_API.tick();
    const accountProtected=clicks===0&&calls===0&&/账号.*不一致/.test(overlay.shadowRoot.getElementById('status').textContent);
    nativeScope=scope;resume();await work;
    await offlineRoot.PCG_OFFLINE_AUTO_V2_API.tick();
    const cleared=(await storage.get('pcg.offlineAutoJob.v2'))['pcg.offlineAutoJob.v2']===null;
    const recovered=clicks===1&&calls===1&&cleared;
    await storage.set({'pcg.offlineAutoCfg.v1':{on:false},'pcg.offlineAutoJob.v2':null});
    overlay?.remove();go.remove();delete window.__pcgCoordinationReady;delete window.__pcgCoordinationContinue;
    return {exclusive,available,waiting,accountProtected,recovered,clicks,calls};
  }
  const prefs=fs.readFileSync(path.join(__dirname,'../offline-preferences.js'),'utf8').replace("})(typeof window!=='undefined'?window:globalThis);",'})(offlineRoot);');
  const actual=prefs+'\n'+source.replace("})(typeof window !== 'undefined' ? window : globalThis);",'})(offlineRoot);');
  const expression='('+scenario.toString().replace('__OFFLINE_SOURCE__',()=>actual)+')()';
  const work=controls(expression);
  // 截图保留的是合成场景，不包含玩家账号、存档或登录信息。
  for(let i=0;i<80&&!await controls('window.__pcgCoordinationReady===true');i++)await new Promise(resolve=>setTimeout(resolve,25));
  if(!await controls('window.__pcgCoordinationReady===true'))throw Error('离线协调恢复场景未就绪');
  const screenshot=await call('Page.captureScreenshot',{format:'png'},session);
  fs.writeFileSync(path.join(temp,'offline-coordination-wait.png'),Buffer.from(screenshot.data,'base64'));
  await controls('window.__pcgCoordinationContinue();true');
  const result=await work;
  assert.deepEqual(result,{exclusive:true,available:true,waiting:true,accountProtected:true,recovered:true,clicks:1,calls:1});
  console.log('COORDINATION',JSON.stringify(result));
};
