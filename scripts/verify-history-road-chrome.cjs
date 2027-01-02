// 真实 Chrome 隔离测试；不包含历史原包，不使用玩家账号或真实游戏存档。
// 用法：node --experimental-websocket scripts/verify-history-road-chrome.cjs <公开boot> <公开vendor> <历史app...>
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{historicalRoadSandbox}=require('./history-road-chrome-sandbox.cjs');
const {historicalNurseryScenario}=require('./history-nursery-chrome-scenario.cjs');
const {historicalGrowthScenario}=require('./history-growth-chrome-scenario.cjs');
const {historicalEvolutionScenario}=require('./history-evolution-chrome-scenario.cjs');
const {historicalEvolutionClockScenario}=require('./history-evolution-clock-chrome-scenario.cjs');
const {historicalBerryScenario}=require('./history-berry-chrome-scenario.cjs');
const {historicalCandyUiScenario}=require('./history-candy-ui-chrome-scenario.cjs');
const {historicalPaddingSpeedScenario}=require('./history-padding-speed-chrome-scenario.cjs');
const root=path.resolve(__dirname,'..'),delay=ms=>new Promise(r=>setTimeout(r,ms)),digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const hashes=new Set(['6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e','f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47',
 '443c0fff1a1908f1772dc05aaa6326f829a222e74a880a937e21078b7fc48682',
 'a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4',
 'a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f',
 'a8d6877e98abb0276c9a0520c0fdcd29f847709432fad74938eeda8596b06623',
 'ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171']);
function readAsset(file,kind){
 const bytes=fs.readFileSync(file),name=path.basename(file),sha=digest(bytes);
 assert.match(name,new RegExp('^'+kind+'\\.[a-f0-9]{10}\\.js$'));assert.equal(name.split('.')[1],sha.slice(0,10));assert(bytes.length<12000000);
 const source=new TextDecoder('utf-8',{fatal:true}).decode(bytes);if(kind==='app')assert(hashes.has(sha),'仅拒绝执行未经审查历史包');
 return {name,sha,source};
}
function parentHarness(){
 window.runHistory=async function(config){
  const read=async name=>{const r=await fetch('history-data/'+name);if(!r.ok)throw Error('测试文件 '+name+' 无法读取');return await r.text();};
  const [html,vendor,modules,main,style,styles]=await Promise.all([read('template.txt'),read(config.vendor),Promise.all(config.modules.map(read)),Promise.all(config.main.map(read)),config.style?read(config.style):null,Promise.all((config.styles||[]).map(read))]);
  const rows=[];
  for(const item of config.apps){
   const frame=document.createElement('iframe'),token=crypto.randomUUID(),app=await read(item.name);
   frame.setAttribute('sandbox','allow-scripts');frame.src='history-sandbox.html';frame.width=config.mode==='padding-speed'?'1408':'1280';frame.height=config.mode==='padding-speed'?'868':'800';
   const row=await new Promise(resolve=>{
    const finish=value=>{clearTimeout(timer);removeEventListener('message',receive);frame.remove();resolve({...item,...value});};
    const timer=setTimeout(()=>finish({error:'不透明沙盒超时'}),config.mode==='padding-speed'?240000:120000);
    const receive=e=>{if(e.source!==frame.contentWindow||e.origin!=='null'||e.data?.token!==token)return;
     if(config.mode==='padding-speed'&&['default-off','enabled','learning'].includes(e.data.screenshotProbe?.label)){
      window.historyScreenshotRequest={token,label:e.data.screenshotProbe.label,build:item.name.split('.')[1]};
      window.historyScreenshotDone=t=>{if(t===token)frame.contentWindow.postMessage({type:'history-screenshot-done',token},'*');};return;
     }
     if(['road','berry','evolution','evolution-clock','nursery-ui','nursery-direct','nature-local','nature-purchase','candy-ui','candy-max-ui','candy-ui-production','candy-ui-panel','padding-speed'].includes(config.mode)&&e.data.focusProbe){const r=frame.getBoundingClientRect(),q=e.data.focusProbe;
      if(Number.isFinite(q.x)&&Number.isFinite(q.y)&&q.x>=0&&q.y>=0&&q.x<frame.clientWidth&&q.y<frame.clientHeight)
       window.historyFocusRequest={token,x:r.left+frame.clientLeft+q.x,y:r.top+frame.clientTop+q.y,...(typeof q.text==='string'&&q.text.length<=80?{text:q.text}:{})};
      return;
     }
     finish(e.data.result?{result:e.data.result}:{error:e.data.error,stack:e.data.stack});
    };
    addEventListener('message',receive);
    frame.addEventListener('load',()=>frame.contentWindow.postMessage({type:'history-road',token,html,vendor,app,name:item.name,modules,main,style,styles,mode:config.mode,speedLayout:config.speedLayout,cacheMiss:config.cacheMiss,freeze:item.freeze},'*'),{once:true});
    document.body.append(frame);
   });
   rows.push(row);window.historyProgress=rows;
  }
  return rows;
 };
}
function prepare(temp,bootPath,vendorPath,appPaths,mode='road'){
 assert(['road','nursery','nursery-ui','nursery-direct','growth','nature-local','nature-purchase','evolution','evolution-clock','berry','candy-ui','candy-max-ui','candy-ui-production','candy-ui-panel','padding-speed'].includes(mode));
 const vendor=readAsset(vendorPath,'vendor-supabase'),apps=appPaths.map(f=>readAsset(f,'app')),boot=fs.readFileSync(bootPath);
 assert(boot.length<1000000);const bootText=new TextDecoder('utf-8',{fatal:true}).decode(boot);
 const templates=[...bootText.matchAll(/=\s*`((?:[^`\\]|\\.)*)`/g)].filter(m=>/<div\s+id="app"/.test(m[1]));
 assert(templates.length===1&&!templates[0][1].includes('${'),'无法核验公开 DOM 模板');
 const html=templates[0][1].replace(/\\([`\\$])/g,'$1');
 const extension=path.join(temp,'extension'),p=name=>path.join(extension,name);
 fs.mkdirSync(p('history-data'),{recursive:true});
 const manifest={manifest_version:3,name:'Rocket isolated road history proof',version:'1.0.0',
  sandbox:{pages:['history-sandbox.html']},
  content_security_policy:require('../manifest.json').content_security_policy};
 fs.writeFileSync(p('manifest.json'),JSON.stringify(manifest));
 fs.writeFileSync(p('history-data/template.txt'),html);
 // #pen-grid 的原生 VGrid 依赖浏览器 computed gridTemplateColumns，HTML-only 沙盒无法产生原生 PC 节点。
 // 只给真实 UI 专项加载所用公开 boot 声明的、内容寻址校验过的 CSS；不造点击控件或改业务逻辑。
 let style=null;
 if(mode==='nursery-ui'){
  const matches=[...bootText.matchAll(/\bcss:"https:\/\/[^"]+\/bundle\/(app\.([a-f0-9]{10})\.css)"/g)];
  assert.equal(matches.length,1,'公开 boot 的原生样式声明缺失或冲突');
  const [,name,short]=matches[0],file=process.env.PCG_HISTORY_CSS||path.join(path.dirname(bootPath),name);
  assert(fs.existsSync(file),'请将公开 boot 指向的原生 CSS 放于 '+file+' 或指定 PCG_HISTORY_CSS，不用空布局代替原生 PC');
  const bytes=fs.readFileSync(file),sha=digest(bytes);
  // 该公开 boot 本身已用于历史原包的页面夹具；此 CSS 只对应该份公开模板，不宣称历史样式关联。
  const verifiedStyle={'app.a4daefb992.css':'a4daefb99246d540b9894a181414241d09c61bb68f8595a503ea3e4cf731f87e'};
  assert(sha.startsWith(short)&&verifiedStyle[name]===sha&&bytes.length<2000000,'原生 CSS 完整内容摘要或大小不符');
  style={name,sha};fs.writeFileSync(p('history-data/'+name),bytes);
 }
 for(const a of [vendor,...apps])fs.writeFileSync(p('history-data/'+a.name),a.source);
 const main=require('../manifest.json').content_scripts.find(c=>c.world==='MAIN').js;
 const modules=['sandbox/offline-compat.js','data.js','catch-data.js','prevoLevel.js','habitats.js','encounter-data.js','save-store.js','road-shiny.js','encounters.js','routing.js','berries.js','actual-odds.js','shiny-bonus.js','shiny-inventory.js','capture-outcome.js','tracking-controller.js','tracking-recovery.js','tracking.js','tracking-runner.js','map-actions.js','hud-ui.js','road-display-plan.js','road-reservation.js','target-berries.js','padding-strategy.js','navigation-bridge.js'];
 if(mode==='nursery'||mode==='nursery-ui'||mode==='nursery-direct')modules.push('form-display.js','nursery-monitor.js');
 if(mode==='padding-speed')modules.push('road-preferences.js','padding-speed-learning.js','padding-ui.js','hud-shell.js');
 if(mode==='evolution')modules.push('form-display.js','today-tasks.js','today-road-ledger.js','today-ui.js');
 if(['berry','candy-ui','candy-max-ui','candy-ui-production','candy-ui-panel'].includes(mode))modules.push('operation-client.js','berry-actions.js','operation-coordinator.js');
 if(['candy-ui-production','candy-ui-panel'].includes(mode))modules.push('candy-planner.js','candy-session.js');
 if(mode==='berry')modules.push('berry-auto.js');
 if(mode==='candy-ui-panel')modules.push('candy-ui.js');
 const copy=(list)=>list.map((name,i)=>{
  let source=fs.readFileSync(path.join(root,name),'utf8');
  if(mode==='nature-local'&&name==='native-evolution-proof-data.js'){
   const marker='Object.freeze(',a=source.indexOf(marker)+marker.length,b=source.lastIndexOf(');})(globalThis)');
   assert(a>=marker.length&&b>a,'独立购买证据留出锚点缺失');
   const d=JSON.parse(source.slice(a,b));delete d.tower;source=source.slice(0,a)+JSON.stringify(d)+source.slice(b);
  }

  // 唯一测试改动：给同源/顶页 transport 的生产根对象绑定隔离页面代理。生产权限谓词与业务字节不变。
  if(name==='navigation-main.js'){const anchor='})(window);';assert.equal(source.split(anchor).length,2);source=source.replace(anchor,'})(window.roadTestRoot);');}
  if(name==='nursery-target-prediction.js'){const anchor="})(typeof globalThis==='undefined'?this:globalThis);";assert.equal(source.split(anchor).length,3);source=source.replace(anchor,'})(window.roadTestRoot);');}
  if(name==='operation-coordinator.js')source='(function(module){'+source+';window.__historyOperation=module.exports;})({exports:{}});';
  const dest=(list===main?'main-':'module-')+i+'.txt';fs.writeFileSync(p('history-data/'+dest),source);return dest;
 });
 fs.writeFileSync(p('history-sandbox.html'),'<!doctype html><meta charset="utf-8"><title>隔离历史路闪</title><script src="history-sandbox.js"></script>');
 fs.writeFileSync(p('history-sandbox.js'),'('+historicalRoadSandbox.toString()+')('+historicalNurseryScenario.toString()+','+historicalGrowthScenario.toString()+','+historicalEvolutionScenario.toString()+','+historicalBerryScenario.toString()+','+historicalCandyUiScenario.toString()+','+historicalEvolutionClockScenario.toString()+','+historicalPaddingSpeedScenario.toString()+');');
 fs.writeFileSync(p('history.html'),'<!doctype html><meta charset="utf-8"><title>历史路闪原生回执</title><script src="history-parent.js"></script>');
 fs.writeFileSync(p('history-parent.js'),'('+parentHarness.toString()+')();');
 const styles=(mode==='padding-speed'?['hud.css','dashboard.css']:mode==='candy-ui-panel'&&apps.some(x=>['app.f69a4c4cb9.js','app.6dc1e3bcd9.js'].includes(x.name))?['hud.css','dashboard.css','candy.css']:[]).map((name,i)=>{const dest='style-'+i+'.txt';fs.writeFileSync(p('history-data/'+dest),fs.readFileSync(path.join(root,name)));return dest;});
 const appConfigs=apps.map(({name,sha,source})=>{
  if(!['evolution','evolution-clock','nursery-ui','nursery-direct','nature-local','nature-purchase','candy-ui','candy-max-ui','candy-ui-production','candy-ui-panel','padding-speed'].includes(mode))return {name,sha};
  const C=require('../native-execution-compat.js'),f=C.evolutionFragments(source),owner=sha==='6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e'?source.slice(0,source.indexOf('.FORMS=function(){')).match(/([\w$]+)$/)?.[1]:null,freeze=C.evolutionFreezeAnchor(source,f?.game.aliases[0]??owner);
  assert(freeze,'真实原生官方冻结步骤未定位');return {name,sha,freeze};
 });
 return {extension,bootSha:digest(boot),vendorSha:vendor.sha,styleSha:style?.sha??null,config:{mode,speedLayout:process.env.PCG_HISTORY_SPEED_LAYOUT||'',cacheMiss:mode==='padding-speed'&&process.env.PCG_HISTORY_CACHE_MISS==='1',vendor:vendor.name,style:style?.name??null,apps:appConfigs,modules:copy(modules),main:copy(main),styles}};
}
async function main(){
 const [bootPath,vendorPath,...apps]=process.argv.slice(2);assert(bootPath&&vendorPath&&apps.length,'需要公开 boot、vendor 和至少一个历史 app');
 const mode=process.env.PCG_HISTORY_MODE||'road';
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'pcg-history-'+mode+'-')),prepared=prepare(temp,bootPath,vendorPath,apps,mode);
 const {extension,config}=prepared;
 if(process.env.PCG_HISTORY_PREPARE_ONLY==='1'){
  console.log('HISTORY_ROAD_PREPARED',JSON.stringify({directory:temp,config,bootSha:prepared.bootSha,vendorSha:prepared.vendorSha,styleSha:prepared.styleSha}));return;
 }
 const executable=process.env.PCG_BROWSER_EXE||[path.join(process.env.LOCALAPPDATA||'','Google/Chrome/Application/chrome.exe'),'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(p=>fs.existsSync(p));
 if(!executable||/msedge/i.test(executable))throw Error('请设置 PCG_BROWSER_EXE (Chrome for Testing)');
 const browser=spawn(executable,['--headless=new','--enable-unsafe-extension-debugging','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+path.join(temp,'profile'),'--load-extension='+extension,'about:blank'],{windowsHide:true,stdio:'ignore'});
 let ws;
 try{
  const portFile=path.join(temp,'profile','DevToolsActivePort');
  for(let n=0;n<100&&!fs.existsSync(portFile);n++)await delay(100);
  assert(fs.existsSync(portFile),'Chrome 调试端口未启动');
  const [port,endpoint]=fs.readFileSync(portFile,'utf8').trim().split(/\r?\n/);ws=new WebSocket('ws://127.0.0.1:'+port+endpoint);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});const pending=new Map();let next=0;
  ws.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}};
  const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,sessionId}))});
  const ext=await call('Extensions.loadUnpacked',{path:extension});assert(ext.id,'临时扩展未加载');
  const {targetId}=await call('Target.createTarget',{url:'chrome-extension://'+ext.id+'/history.html',background:false}),{sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  // Chrome 真实前台，不改 document.hidden；避免刚创建的标签页在背景导致正常安全拦截。
  await call('Target.activateTarget',{targetId});await call('Page.bringToFront',{},sessionId);
  if(['padding-speed','candy-ui-panel'].includes(mode))await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false},sessionId);
  const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},sessionId);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
  for(let i=0;i<100&&!await evaluate('typeof runHistory==="function"');i++)await delay(100);
  const desktopViewport=['padding-speed','candy-ui-panel'].includes(mode)?async()=>{
   const v=await evaluate(`(()=>{const d=document.documentElement,f=document.querySelector('iframe'),r=f?.getBoundingClientRect();return {width:innerWidth,height:innerHeight,clientWidth:d.clientWidth,clientHeight:d.clientHeight,scrollWidth:d.scrollWidth,scrollHeight:d.scrollHeight,dpr:devicePixelRatio,frame:r?.toJSON()||null}})()`);
   assert(v.width===1440&&v.height===900&&v.dpr===1&&v.scrollWidth<=v.clientWidth&&v.scrollHeight<=v.clientHeight&&v.frame?.left>=0&&v.frame?.top>=0&&v.frame?.right<=v.clientWidth&&v.frame?.bottom<=v.clientHeight,'桌面截图不能裁切实际测试页 '+JSON.stringify(v));return v;
  }:null;
  const pendingRows=evaluate('runHistory('+JSON.stringify(config)+')');
  let rows;const screenshots=[];
  if(['road','berry','evolution','evolution-clock','nursery-ui','nursery-direct','nature-local','nature-purchase','candy-ui','candy-max-ui','candy-ui-production','candy-ui-panel','padding-speed'].includes(mode)){
   // 不替换 document.hasFocus：真实 Chrome Input 命中隔离页自带的中立焦点探针。
   for(;;){const result=await Promise.race([pendingRows,delay(mode==='candy-ui-panel'?5:100).then(()=>null)]);if(result){rows=result;break;}
    if(mode==='padding-speed'){
     const shot=await evaluate('window.historyScreenshotRequest||null');
     if(shot){await evaluate('window.historyScreenshotRequest=null');const viewport=await desktopViewport(),image=await call('Page.captureScreenshot',{format:'png'},sessionId),
       file=path.join(path.dirname(process.env.PCG_HISTORY_ROAD_REPORT||path.join(temp,'road-report.json')),'padding-speed-'+shot.build+'-'+shot.label+'.png');
      const png=Buffer.from(image.data,'base64');assert(png.readUInt32BE(16)===viewport.width&&png.readUInt32BE(20)===viewport.height,'实际截图像素尺寸与桌面视口不一致');
      fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,png);screenshots.push({label:shot.label,build:shot.build,file,viewport});
      await evaluate('window.historyScreenshotDone('+JSON.stringify(shot.token)+')');}
    }
    const q=await evaluate('window.historyFocusRequest||null');if(!q)continue;
    await evaluate('window.historyFocusRequest=null');
    if(desktopViewport){const v=await desktopViewport();assert(q.x>=v.frame.left&&q.x<v.frame.right&&q.y>=v.frame.top&&q.y<v.frame.bottom&&q.x<v.clientWidth&&q.y<v.clientHeight,'可信点击超出实际可见桌面视口 '+JSON.stringify({q,viewport:v}));}
    await call('Input.dispatchMouseEvent',{type:'mousePressed',x:q.x,y:q.y,button:'left',clickCount:1},sessionId);
    await call('Input.dispatchMouseEvent',{type:'mouseReleased',x:q.x,y:q.y,button:'left',clickCount:1},sessionId);if(typeof q.text==='string')await call('Input.insertText',{text:q.text},sessionId);
   }
  }else rows=await pendingRows;
  const report={cacheMiss:config.cacheMiss,fixture:'真实 Chrome 不透明扩展沙盒；无真实账号/网络，公开 DOM 模板而非历史 boot；原生 Screen 及生产桥回执',mode,bootSha:prepared.bootSha,vendorSha:prepared.vendorSha,styleSha:prepared.styleSha,rows,screenshots};
  const file=process.env.PCG_HISTORY_ROAD_REPORT||path.join(temp,'road-report.json');fs.writeFileSync(file,JSON.stringify(report,null,2));
  console.log('HISTORY_ROAD_REPORT',file,JSON.stringify(report));await call('Browser.close');assert(rows.every(r=>r.result?.strict===true),'尚无完整历史正向证据');
 }finally{ws?.close();browser.kill();console.log('隔离测试目录：'+temp);}
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
module.exports={prepare};
