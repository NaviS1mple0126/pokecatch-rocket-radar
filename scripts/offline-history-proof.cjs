// 真实历史包只进入不透明扩展沙盒；临时 Chrome、合成存档、无联网/真实账号。
// 本工具不是生产运行文件，不把游戏原包或合成存档写入结果或仓库。
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),delay=ms=>new Promise(r=>setTimeout(r,ms));
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
function readAsset(file,kind){
  const bytes=fs.readFileSync(file),name=path.basename(file),sha=digest(bytes);
  assert.match(name,new RegExp('^'+kind+'\\.[a-f0-9]{10}\\.js$'));
  assert.equal(name.split('.')[1],sha.slice(0,10),'原包内容地址不一致');assert(bytes.length<12000000);
  new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  return {bytes,name,sha};
}
function browserHarness(){
  const expected='chrome-extension://'+location.host;
  const assert=(x,msg)=>{if(!x)throw Error(msg)},sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const anchor=Date.parse('2026-12-23T09:00:00Z'), duration=28800000;
  const mon=(id,index)=>({uid:'hist'+index,id,level:100,xp:0,rank:5,shiny:true,caughtAt:anchor-86400000});
  const team=[248,635,461,625,553,359].map(mon);
  const base={trainer:{id:42,since:1700000000,name:'synthetic-history'},lastTick:anchor,wildN:100,
    money:100000,items:{},dex:{},seen:{},buffs:{},stats:{battles:100,throws:0,caught:0},mons:team,team:team.map(m=>m.uid),road:team.map(m=>m.uid),
    adv:{chapter:0,unlocked:1,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,capture:{on:true,target:'new',shiny:true},loops:[],runs:0,kept:{},layout:6}};
  const ordinary={...base,adv:{...base.adv,zone:{id:150,foe:150,level:100,back:0},nodes:[{type:'static',id:150,level:100,zone:150,bg:'cave',ch:0,name:'Caverne Azurée'}]}};
  const challenge={...base,adv:{...base.adv,zone:{id:64602,foe:64602,elite:5,chroma:1,level:100,back:0},nodes:[{type:'static',id:64602,level:100,zone:64602,elite:5,chroma:1,shiny:true,bg:'cave',ch:0}]},elite:{64602:{t:5,cx:{}}}};
  const dayRaw=JSON.stringify({v:1,day:'2026-12-23',raids:{}});
  const publicRoot='https://pokecatch-online.app',target={kind:'zone',id:150,foe:150,normal:true};
  async function manual(bundle,save,fast=true){
    const token=crypto.randomUUID(),frame=document.createElement('iframe');frame.setAttribute('sandbox','allow-scripts');frame.src='sandbox/offline.html';
    let native=null;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>finish(Error('手动沙盒超时')),300000);
      function finish(error,value){clearTimeout(timer);removeEventListener('message',receive);frame.remove();error?reject(error):resolve(value)}
      function receive(e){if(e.source!==frame.contentWindow||e.origin!=='null'||e.data?.token!==token)return;
        const d=e.data;
        if(d.type==='pcg-history-native')native=d.save;
        else if(d.type==='pcg-sim-error')finish(Error(d.message));
        else if(d.type==='pcg-sim-result')finish(null,{result:d.result,native});
      }
      addEventListener('message',receive);
      frame.addEventListener('load',()=>frame.contentWindow.postMessage({type:'pcg-sim-start',token,bundle,save,anchor,duration,fast,dayRaw},'*'),{once:true});
      document.body.append(frame);
    });
  }
  async function raid(source,save,args){
    const frame=document.createElement('iframe');frame.setAttribute('sandbox','allow-scripts');frame.src='sandbox/raidlab.html';
    const token=crypto.randomUUID(),channel=new MessageChannel();let id=0;
    try{
      await new Promise((resolve,reject)=>{
        const t=setTimeout(()=>reject(Error('raidlab 沙盒连接超时')),15000);
        channel.port1.onmessage=e=>{if(e.data?.token===token&&e.data.ready){clearTimeout(t);resolve()}};
        frame.addEventListener('load',()=>frame.contentWindow.postMessage({type:'pcg-raid-connect',token},'*',[channel.port2]),{once:true});
        document.body.append(frame);
      });
      function task(name,props){
        const req=++id;
        return new Promise((resolve,reject)=>{
          const t=setTimeout(()=>reject(Error('raidlab '+name+' 超时')),300000);
          channel.port1.onmessage=e=>{const d=e.data;if(d?.token!==token||d.id!==req)return;clearTimeout(t);d.error?reject(Error(d.error)):resolve(d)};
          channel.port1.postMessage({name,id:req,token,...props});
        });
      }
      await task('init',{source,save:JSON.stringify(save),dayfile:dayRaw});
      return await task('away',{args,save:JSON.stringify(save)});
    }finally{channel.port1.close();frame.remove()}
  }
  const getActual=(save,id)=>save?.mons?.find(m=>m.id===id&&m.uid&&!team.some(t=>t.uid===m.uid));
  const receipt=(save,id)=>{const m=getActual(save,id);return {received:!!m,id:m?.id??null,uid:m?.uid??null,zoneAt:save?.zoneWins?.[id]?.at??null,caughtAt:m?.caughtAt??null,where:m?.where??null,tries:m?.tries??null,caught:save?.stats?.caught??null,legTries:save?.legTries?.[id]??null}};
  const nativeReceipt=r=>r.received&&r.caughtAt>anchor&&typeof r.where==='string'&&r.tries>0&&r.caught>0&&r.legTries==null;
  function cleanNative(s){return {...s,lastTick:anchor+duration}} // 合成标题回页传输时刻；捕获/UID/zoneWins完全来自原生副本。
  async function buildOne(name,sha,bootTemplate,vendorBytes,appBytes,bootSrc,vendorName) {
    const result={name,sha,anchor,fixture:'普通神兽150 Lv100、6只Rank5异色非传说、自建隔离存档；挑战阶段64602负例',boot:'当前公开模板+合成历史脚本地址，不是历史 boot 原件',vendor:'当前核验 vendor、不是历史 vendor 关联证明'};
    let bundle;
    const app=new TextDecoder('utf-8',{fatal:true}).decode(appBytes);
    const appUrl=publicRoot+'/bundle/'+name,vendorUrl=publicRoot+'/bundle/'+vendorName;
    const manifest=bootSrc.replace(/https:\/\/[^"'\s]+\/bundle\/app\.[a-f0-9]{10}\.js/g,appUrl)
      .replace(/https:\/\/[^"'\s]+\/bundle\/vendor-supabase\.[a-f0-9]{10}\.js/g,vendorUrl);
    const requests=[],fetcher=async(url,options)=>{
      assert(options.credentials==='omit'&&options.redirect==='error','匿名静态资源边界失效');
      requests.push(url);
      if(url===publicRoot+'/boot.js')return new Response(manifest);
      if(url===appUrl)return new Response(appBytes);
      if(url===vendorUrl)return new Response(vendorBytes);
      throw Error('意外资源地址 '+url);
    };
    async function checked(section,fn){try{result[section]={ok:true,...await fn()}}catch(error){result[section]={ok:false,error:String(error?.message||error)}}}
    let oracle=null,forecast=null;
    await checked('prepare',async()=>{
      bundle=await PCG_OFFLINE_ENGINE.prepare(publicRoot,fetcher,undefined,{app:appUrl,vendor:vendorUrl});
      assert(bundle.version===name&&bundle.html===bootTemplate,'来源构建或模板错误');
      const probe=await PCG_OFFLINE_ENGINE.probe(bundle);
      assert(probe.checked&&probe.version===name,'独立合成兼容自检未通过');
      let refused=false;
      try{await PCG_OFFLINE_ENGINE.prepare(publicRoot,fetcher,undefined,{app:publicRoot+'/bundle/app.1111111111.js',vendor:vendorUrl})}catch(e){refused=/构建/.test(e.message)}
      assert(refused,'未知构建被错误允许');
      return {version:bundle.version,protocol:bundle.compatibility.protocol,probe,requests};
    });
    await checked('manual',async()=>{
      assert(result.prepare.ok,'未核实手动准备入口');const first=await manual(bundle,ordinary),second=await manual(bundle,ordinary);
      const samples=[first,second].map(row=>({target:row.result.target,events:row.result.events.filter(e=>e.id===150),duration:row.result.duration,elapsed:row.result.elapsed,battles:row.result.battles,defeats:row.result.defeats,receipt:receipt(row.native,150)}));
      for(const row of samples)assert(row.target?.matches&&row.target.status==='captured'&&nativeReceipt(row.receipt)&&row.events.length===1&&row.battles>0,'普通神兽真实原生正向未证明 '+JSON.stringify(samples));
      oracle=first;return {samples};
    });
    await checked('negative',async()=>{
      assert(result.prepare.ok,'未核实手动准备入口');const row=await manual(bundle,challenge);const observation={target:row.result.target,events:row.result.events.filter(e=>e.id===64602),receipt:receipt(row.native,64602)};
      assert(observation.target?.matches&&!observation.receipt.received&&observation.events.length===0&&observation.target.status!=='captured','挑战不能假报捕获');
      let blocked=false,reason='';
      try{await raid(app,challenge,{id:64602,target:{kind:'zone',id:64602,foe:64602,chroma:true},cut:duration})}catch(e){blocked=true;reason=e.message}
      assert(blocked&&/捕获阶段/.test(reason),'非捕获阶段未被准确停止: '+reason);
      return {observation,reason};
    });
    await checked('autoNative',async()=>{
      const row=await raid(app,ordinary,{id:150,target,cut:7200000});forecast=row.result;
      assert(Number.isFinite(forecast.ms)&&forecast.ms>=0&&forecast.ms<=forecast.span&&forecast.ms<=7200000&&forecast.attempts>0,'实际自动沙盒没有捕获预测 '+JSON.stringify(forecast));
      const actual=receipt(row.native,150);
      assert(nativeReceipt(actual),'自动预测缺真实副本入包证据 '+JSON.stringify(actual));
      assert(oracle,'缺独立手动原生参考，不能核对倒计时');
      const event=oracle.result.events.find(e=>e.id===150);
      // 事件在原生推进步中发生，按真实观测区间与自动预测时刻对照。
      assert(forecast.ms>=event.from-1&&forecast.ms<=event.to+1,'自动时刻与手动原生捕获区间不一致 '+JSON.stringify({forecast,event}));
      return {forecast,receipt:actual,manualInterval:[event.from,event.to]};
    });
    await checked('controller',async()=>{
      assert(oracle&&forecast&&result.autoNative.ok,'正向真实捕获未证明，不使用伪造回执');
      return window.historyController(ordinary,cleanNative(oracle.native),forecast,target,sha);
    });
    return result;
  }
  window.runHistory=async config=>{
    const bootSrc=await (await fetch('history-data/boot.txt')).text(),vendorBytes=await (await fetch('history-data/'+config.vendor)).arrayBuffer();
    const templates=[...bootSrc.matchAll(/=\s*`((?:[^`\\]|\\.)*)`/g)].filter(m=>/<div\s+id="app"/.test(m[1]));
    assert(templates.length===1&&!templates[0][1].includes('${'),'公开模板无法核对');
    const html=templates[0][1].replace(/\\([`\\$])/g,'$1');
    const rows=[];
    for(const item of config.apps){
      const appBytes=await (await fetch('history-data/'+item.name)).arrayBuffer();
      try{rows.push(await buildOne(item.name,item.sha,html,vendorBytes,appBytes,bootSrc,config.vendor))}
      catch(e){rows.push({name:item.name,sha:item.sha,error:String(e?.message||e)})}
      window.historyProgress=rows.map(row=>({name:row.name,prepare:row.prepare?.ok,manual:row.manual?.ok,negative:row.negative?.ok,autoNative:row.autoNative?.ok,controller:row.controller?.ok,error:row.error}));
    }
    return rows;
  };
}
function controllerHarness(){
  const assert=(ok,message)=>{if(!ok)throw Error(message)};
  window.historyController=async (base,actual,forecast,target,sha)=>{
    const modes=['confirmed','unknown','wrongAccount','wrongTarget'], reports=[];
    for(const mode of modes){
      let now=base.lastTick+60000,title=true,clicks=0,reloads=0,save=structuredClone(base);
      const owner=JSON.stringify([save.trainer.id,save.trainer.since]),scope=save.trainer.since+':'+save.trainer.id+'|all',queueOwner=JSON.stringify([save.trainer.id,save.trainer.since,null]);
      const url='https://pokecatch-online.app/',JOB='pcg.offlineAutoJob.v2',Q='pcg.legendSweepQueue.v1',CFG='pcg.offlineAutoCfg.v1';
      const queue={v:1,phase:'waiting',owner:queueOwner,url,token:'history-sweep',index:0,done:0,skipped:0,list:[{id:target.id,foe:target.foe,normal:true,name:'history'}],bans:[]};
      let data={[CFG]:{v:2,on:true,authScope:scope,cutMs:7200000,limit:5},[JOB]:{id:target.id,foe:target.foe,normal:true,name:'history',at:now,owner,side:null,phase:'away',target,cutMs:7200000,limit:5,sweepToken:queue.token},[Q]:queue};
      const storage={get:async key=>Object.fromEntries([key].flat().map(k=>[k,structuredClone(data[k])])),set:async row=>Object.assign(data,structuredClone(row))};
      const go=document.createElement('button');go.className='ti-go';go.textContent='继续';document.body.append(go);
      go.onclick=()=>{clicks++;title=false;save=mode==='confirmed'?structuredClone(actual):{...structuredClone(base),lastTick:now};
        if(mode==='wrongAccount')save.trainer.id=77;
        if(mode==='wrongTarget')save.adv.zone={id:144,foe:144,level:100,back:0};
      };
      class Clock extends Date{static now(){return now}}
      const fastTimer=(fn,ms)=>ms===8000?setTimeout(fn,ms):setTimeout(()=>{now+=ms;fn()},0);
      const context={
        document:{hidden:false,documentElement:document.documentElement,createElement:tag=>document.createElement(tag),
          querySelectorAll:sel=>sel==='button.ti-go'&&title?[go]:[],querySelector:sel=>!title&&sel.includes('button[data-screen]')?{}:null},
        Date:Clock,location:{href:url,origin:'https://pokecatch-online.app',pathname:'/',reload(){reloads++}},
        localStorage:{getItem:()=>JSON.stringify(save)},chrome:{storage:{local:storage}},
        navigator:{locks:{request:async(n,o,run)=>run({})}},setInterval(){},clearInterval(){},setTimeout:fastTimer,clearTimeout:window.clearTimeout.bind(window),addEventListener(){},dispatchEvent(){},CustomEvent,
        PCG_SAVE:{read:()=>save,raw:()=>JSON.stringify(save)},PCG_NATIVE_NAVIGATION:{captureStatus:()=>({lost:false,cloud:false,catchup:false,simulating:false})},
        PCG_RAID_POOL:{verify:async()=>sha,identity:()=>sha,pool:async()=>[{task:async(name)=>{assert(name==='away','未知模拟调用');return forecast}}],disposePool(){}},
        PCG_UPDATE_UI:{riskAccepted:()=>true}
      };
      try{
        window.installHistoryController(context,fastTimer,Clock);
        await context.PCG_OFFLINE_AUTO_V2_API.tick();
        for(let i=0;i<4;i++){now+=1000;await context.PCG_OFFLINE_AUTO_V2_API.tick()}
        const q=data[Q],j=data[JOB];
        const panel=document.getElementById('pc-offline-auto-v2-overlay')?.shadowRoot;
        const diagnostic={mode,clicks,reloads,phase:j?.phase,error:j?.error||panel?.getElementById('error')?.textContent||null,
          status:panel?.getElementById('status')?.textContent||null,buttonVisible:!!go.getClientRects().length,
          auth:context.PCG_OFFLINE_AUTO_V2_API.cfg?.on,normalEvidence:!!j?.normalEvidence};
        assert(clicks===1&&reloads===0,'继续未发或重复刷新: '+JSON.stringify(diagnostic));
        if(mode==='confirmed')assert(!j&&q?.index===1&&q.lastCapture?.id===target.id,'真实原生回执未能推进扫荡 '+JSON.stringify({...diagnostic,queueIndex:q?.index}));
        else assert(j&&q?.index===0,'未知/错账号/错目标错误推进队列 '+JSON.stringify({...diagnostic,queueIndex:q?.index}));
        reports.push({mode,clicks,reloads,phase:j?.phase||null,index:q?.index,receipt:!!data['pcg.offlineAutoReceipt.v1']});
      }finally{go.remove();document.getElementById('pc-offline-auto-v2-overlay')?.remove()}
    }
    return {reports,scope:'真实自动版与扫荡队列代码，合成标题/存储传输，预测及确切入包来自相互独立的历史原生副本；不是历史游戏地图/好友编队实机'};
  };
}
async function main(){
  const [bootPath,vendorPath,...appPaths]=process.argv.slice(2);
  if(!bootPath||!vendorPath||!appPaths.length)throw Error('用法: node scripts/offline-history-proof.cjs <boot.js> <vendor> <app...>');
  const vendor=readAsset(vendorPath,'vendor-supabase'),apps=appPaths.map(file=>readAsset(file,'app')),boot=fs.readFileSync(bootPath);
  assert(boot.length<1000000);
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'pcg-history-')),extension=path.join(temp,'extension');
  for(const file of require('./package.cjs').files(root))fs.cpSync(path.join(root,file),path.join(extension,file));
  const file=(name)=>path.join(extension,name),manifest=JSON.parse(fs.readFileSync(file('manifest.json'),'utf8'));
  delete manifest.content_scripts;delete manifest.background;delete manifest.host_permissions;delete manifest.web_accessible_resources;delete manifest.permissions;delete manifest.optional_permissions;
  fs.writeFileSync(file('manifest.json'),JSON.stringify(manifest));fs.mkdirSync(file('history-data'));
  // 测试临时目录，绝不作为发布包。CSP 与两个原生沙盒入口保持正式配置。
  fs.writeFileSync(file('history-data/boot.txt'),boot);
  for(const input of [vendor,...apps])fs.writeFileSync(file('history-data/'+input.name),input.bytes);
  const instrument=(name,anchor,addition)=>{const orig=fs.readFileSync(file(name),'utf8');assert(orig.includes(anchor),'测试诊断锚点已变化 '+name);fs.writeFileSync(file(name),orig.replace(anchor,addition+anchor));};
  instrument('sandbox/offline-runtime.js',"send('pcg-sim-result',","send('pcg-history-native',{save:JSON.parse(JSON.stringify(game.S))}); ");
  const host=file('sandbox/raidlab-host.js'),h=fs.readFileSync(host,'utf8');
  assert(h.includes('port.postMessage({token,id:d.id,result});'));
  fs.writeFileSync(host,h.replace('port.postMessage({token,id:d.id,result});','port.postMessage({token,id:d.id,result,...(d.name==="away"?{native:JSON.parse(JSON.stringify(T.Game.S))}:{})});'));
  fs.writeFileSync(file('history.html'),'<!doctype html><meta charset="utf-8"><title>历史构建离线隔离验证</title><script src="offline-state.js"></script><script src="sandbox/offline-compat.js"></script><script src="offline-engine.js"></script><script src="history-controller.js"></script><script src="history-harness.js"></script>');
  const replaceRoot=src=>src.replace(/\}\)\(typeof window\s*!==\s*'undefined'\s*\?\s*window\s*:\s*globalThis\);\s*$/,'})(context);');
  const sources=['offline-preferences.js','legend-sweep.js','offline-auto-v2.js'].map(name=>{
    const source=fs.readFileSync(file(name),'utf8'),changed=replaceRoot(source);assert.notEqual(source,changed);return changed;
  });
  fs.writeFileSync(file('history-controller.js'),'window.installHistoryController=function(context,setTimeout,Date){\n'+sources.join('\n')+'\n};\n('+controllerHarness.toString()+')();');
  fs.writeFileSync(file('history-harness.js'),'('+browserHarness.toString()+')();');
  const executable=process.env.PCG_BROWSER_EXE||[path.join(process.env.LOCALAPPDATA||'','Google/Chrome/Application/chrome.exe'),'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(p=>fs.existsSync(p));
  if(!executable||/msedge/i.test(executable))throw Error('请设置 PCG_BROWSER_EXE (Chrome)');
  const browser=spawn(executable,['--headless=new','--enable-unsafe-extension-debugging','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+path.join(temp,'profile'),'--load-extension='+extension,'about:blank'],{windowsHide:true,stdio:'ignore'});
  let ws;
  try{
    const portFile=path.join(temp,'profile','DevToolsActivePort');
    for(let n=0;n<100&&!fs.existsSync(portFile);n++)await delay(100);
    assert(fs.existsSync(portFile),'Chrome 调试端口未启动');
    const [port,endpoint]=fs.readFileSync(portFile,'utf8').trim().split(/\r?\n/);
    ws=new WebSocket('ws://127.0.0.1:'+port+endpoint);
    await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
    const pending=new Map();let next=0;
    ws.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}};
    const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,sessionId}))});
    const ext=await call('Extensions.loadUnpacked',{path:extension});assert(ext.id,'临时扩展未加载');
    const {targetId}=await call('Target.createTarget',{url:'chrome-extension://'+ext.id+'/history.html'});
    const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
    const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},sessionId);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
    for(let i=0;i<100&&!await evaluate('typeof runHistory==="function"');i++)await delay(100);
    const execution=evaluate('runHistory('+JSON.stringify({vendor:vendor.name,apps:apps.map(({name,sha})=>({name,sha}))})+')');
    const timer=setInterval(async()=>{try{console.log('HISTORY_PROGRESS',JSON.stringify(await evaluate('window.historyProgress||[]')))}catch{}},30000);
    let rows;try{rows=await execution}finally{clearInterval(timer)}
    const report={fixture:'独立 Chrome 扩展不透明沙盒；无真实账号，历史原包不写入结果；控制器合成标题传输',bootSha:digest(boot),vendorSha:vendor.sha,rows};
    const output=process.env.PCG_HISTORY_REPORT||path.join(temp,'report.json');
    fs.writeFileSync(output,JSON.stringify(report,null,2));console.log('HISTORY_REPORT',output,JSON.stringify(report));
    assert(rows.every(row=>['prepare','manual','negative','autoNative','controller'].every(k=>row[k]?.ok)),'存在未通过的历史路径');
    await call('Browser.close');
  }finally{ws?.close();browser.kill();console.log('隔离测试目录：'+temp);}
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
