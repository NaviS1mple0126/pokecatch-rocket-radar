// 仅使用独立浏览器配置与合成存档；不连接真实账号，不安装测试框架。
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const rootOption = process.argv.find(arg => arg.startsWith('--root='));
const root = rootOption ? path.resolve(rootOption.slice(7))
  : process.env.PCG_EXTENSION_ROOT ? path.resolve(process.env.PCG_EXTENSION_ROOT) : path.resolve(__dirname, '..');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function main() {
  if (typeof WebSocket !== 'function') throw new Error('请使用 node --experimental-websocket scripts/browser-smoke.cjs');
  const flag = name => process.argv.includes('--' + name);
  const continueOnly = flag('title-continue'), berriesOnly = flag('berries'), updatesOnly = flag('updates');
  const updateZip = Buffer.from([80, 75, 3, 4, 1, 2, 3, 4]);
  const navigationOnly = flag('navigation'), eliteOnly = flag('elite'), todayOnly = flag('today-layout'), visualsOnly = flag('visuals');
  const coordinationOnly=flag('coordination'),bossRecoveryOnly=flag('boss-recovery'),bossOptionalOnly=flag('boss-optional'),soakOnly=flag('release-soak'),releaseUI=flag('release-ui'),startupOnly=flag('release-startup'),upgradeOnly=flag('release-upgrade');
  const pageTest = ['nursery','nature','candy'].find(flag), hudOnly = !!pageTest || todayOnly || visualsOnly || coordinationOnly || bossRecoveryOnly || bossOptionalOnly || soakOnly || releaseUI || startupOnly || upgradeOnly || flag('ui-proof') || flag('hud');
  const targetScenario = process.argv.find(arg => arg.startsWith('--offline-target='))?.split('=')[1];
  if (targetScenario && !['challenge', 'capture'].includes(targetScenario)) throw Error('未知离线目标测试场景');
  const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pcg-offline-smoke-'))), extension = path.join(temp, 'extension');
  // 只装载正式运行清单，排除工作目录的临时脚本和代理文件。
  for (const file of require(path.join(root,'scripts/package.cjs')).files(root))
    fs.cpSync(path.join(root, file),path.join(extension, file));
  const publicOrigin = 'https://pokecatch-online.app', resources = new Map(), requests = [];
  const boot = continueOnly || berriesOnly || updatesOnly || navigationOnly || hudOnly || eliteOnly ? '' : await (await fetch(publicOrigin + '/boot.js', { credentials: 'omit', redirect: 'error' })).text();
  for (const m of boot.matchAll(/https:\/\/[^"'\s]+\/bundle\/(?:app|vendor-supabase)\.[a-f0-9]+\.js/g)) {
    if (!resources.has(new URL(m[0]).pathname)) resources.set(new URL(m[0]).pathname,
      await (await fetch(m[0], { credentials: 'omit', redirect: 'error' })).text());
  }
  const fixture = JSON.stringify({ trainer: { id: 42, since: 1700000000, name: '测试' }, lastTick: Date.now() - 60000, wildN: 100,
    money: 100, items: {}, dex: {}, seen: {}, buffs: {}, stats: { battles: 100 },
    mons: [{ uid: 'test0001', id: 6, level: 100, xp: 0, shiny: false, reg: 'kanto',
      iv: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, hp: 999 }], team: ['test0001'], road: ['test0001'],
    adv: { chapter: 0, unlocked: hudOnly ? 2 : 0, node: 0, nodes: [], gifts: { starter: true }, badges: [], speed: 1, paused: false,
      capture: { on: true, target: 'new', shiny: true }, loops: [], runs: 0, kept: {}, layout: 6,
      ...(targetScenario ? { zone: { id: 64602, foe: 64602, elite: 5, chroma: targetScenario === 'capture' ? 2 : 1,
        level: 100, back: 0 }, nodes: [{ type: 'static', id: 64602, level: 100, zone: 64602, elite: 5,
        chroma: targetScenario === 'capture' ? 2 : 1, shiny: true, bg: 'cave', ch: 0, name: 'Grotte Cyclopéenne' }] } : {}) },
    ...(targetScenario ? { elite: { 64602: { t: 5, cx: { won: 1699999999000 } } } } : {}) });
  const dayParts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(JSON.parse(fixture).lastTick).map(p => [p.type, p.value]));
  const dayFixture = JSON.stringify({ v: 1, day: `${dayParts.year}-${dayParts.month}-${dayParts.day}`, raids: {} });
  const berryFixture = { ...JSON.parse(fixture), items: { 'starf-berry': 2 }, buffs: { shiny: { key: 'starf-berry', until: Date.now() + 3600000 } } };
  let returningFromOffline = false, sourceHudImages = true;
  const startupMark=startupOnly?'<script>window.__pcgPageReady=performance.now();const startupObserver=new MutationObserver(()=>{if(document.getElementById("pc-hud")){window.__pcgHudReady=performance.now()-window.__pcgPageReady;startupObserver.disconnect();}});startupObserver.observe(document.body,{childList:true});</script>':'';
  const berryPage = '<!doctype html><html><body><h1>树果合成库存验证</h1>' +
    '<section id="screen-adventure" class="active"><div id="bag-panel"><button class="bag-cell berry" data-k="starf-berry" id="native-berry">模拟原树果按钮</button></div></section>' +
    '<div id="native-modal" class="modal" hidden style="position:fixed;inset:0;z-index:2147483647;background:#0008">模拟游戏弹窗</div>' +
    '<script>localStorage.setItem("gachamon-save-v1",' + JSON.stringify(JSON.stringify(berryFixture)) + ');window.__berryClicks=0;' +
    'document.getElementById("native-berry").onclick=()=>{const s=JSON.parse(localStorage.getItem("gachamon-save-v1"));' +
    'if(s.items["starf-berry"]<=0||s.buffs.shiny?.until>Date.now())return;s.items["starf-berry"]--;' +
    's.buffs.shiny={key:"starf-berry",until:Date.now()+3600000};localStorage.setItem("gachamon-save-v1",JSON.stringify(s));window.__berryClicks++};</script><script src="/bundle/app.9cd34683c1.js"></script></body></html>';
  const server = http.createServer((req, res) => {
    if(visualsOnly && require('./hud-layout-smoke.cjs').isHudImage(req)){
      if(req.url.includes('/art/shiny/still/74.png')||req.url.includes('/enigma-berry.png'))return res.writeHead(404).end();
      return res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'public,max-age=3600'}).end(fs.readFileSync(path.join(root,'icons/rocket-32.png')));
    }
    if (sourceHudImages && require('./hud-layout-smoke.cjs').isHudImage(req)) return res.writeHead(404).end();
    requests.push(req.url);
    res.setHeader('Content-Type', req.url.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8');
    if (continueOnly && req.url === '/') {
      res.end('<!doctype html><body><aside role="dialog" style="position:fixed;inset:0">历史详情</aside><div class="cu-veil cu-launch" style="position:fixed;inset:0;z-index:940"></div><div class="title-fx" style="position:fixed;inset:0;background:#12141c;z-index:950"><div class="ti-main"><div class="ti-menu"><div><button class="btn primary lg ti-go">继续</button></div></div></div></div><script>localStorage.setItem("gachamon-save-v1",'+JSON.stringify(fixture)+');window.clicks=0;document.querySelector(".ti-go").onclick=()=>window.clicks++;</script></body>'); return;
    }
    if (navigationOnly && req.url === '/') {
      res.end('<!doctype html><html><body><h1>原生进章合成验证</h1><div id="modal-root"></div><script>' +
        'localStorage.setItem("gachamon-save-v1",' + JSON.stringify(fixture) + ')</script>' +
        '<script src="/bundle/app.9cd34683c1.js"></script></body></html>');
      return;
    }
    if (navigationOnly && req.url === '/bundle/app.9cd34683c1.js') {
      res.end('window.__navigationTest={calls:[],save:' + fixture + '};' +
        'const fixture=window.__navigationTest;fixture.save.adv.unlocked=2;fixture.save.adv.chapter=1;fixture.save.adv.node=8;' +
        'const screen={goChapter(ch){fixture.calls.push(["go",ch]);fixture.save.adv.chapter=ch;fixture.save.adv.node=0;fixture.save.adv.battle=null},' +
        'restartChapter(ch){fixture.calls.push(["restart",ch]);fixture.save.adv.chapter=ch;fixture.save.adv.node=0;fixture.save.adv.battle=null}};' +
        'const source={Game:{get S(){return fixture.save}},STORY:{CHAPTERS:[{},{},{}],regionOf:()=>({open:true})},' +
        'Screens:{adventure:screen},TabLock:{lost:false},Cloud:{checking:false},Adventure:{simulating:false},CatchUp:{held:false,busy:false,pending:false,launching:false}};' +
        'fixture.allowPaddingCompat=on=>{source.__pcgPaddingSmoke=on===true;};new Proxy(Object.create(null),{get:(_,k)=>source[k],set:()=>true,has:()=>true,deleteProperty:()=>true});' + '(' + require('./capture-padding-smoke.cjs').growthFixture.toString() + ')(source,fixture);');
      return;
    }
    if (berriesOnly && req.url === '/bundle/app.9cd34683c1.js') {
      // 真实 MAIN 桥读取合成游戏对象，与本地按钮保存使用同一实时存档；不伪造原生账号凭证。
      res.end('const src={Game:{get S(){return JSON.parse(localStorage.getItem("gachamon-save-v1"))}},Screens:{adventure:{goChapter(){throw Error("树果测试不得切图")},restartChapter(){throw Error("树果测试不得切图")}}},TabLock:{lost:false},Cloud:{checking:false},Adventure:{simulating:false},CatchUp:{held:false,busy:false,pending:false,launching:false}};new Proxy(Object.create(null),{get:(_,k)=>src[k],set:()=>true,has:()=>true,deleteProperty:()=>true});');return;
    }
    if (berriesOnly && req.url === '/') {
      // 离线返回时快照已经过期，模拟先结算、再挂载背包按钮。
      const lateBag = '<script>const m=document.getElementById("native-modal"),button=document.getElementById("native-berry");' +
        'm.hidden=false;button.remove();setTimeout(()=>m.hidden=true,1300);' +
        'setTimeout(()=>document.getElementById("bag-panel").appendChild(button),3400);</script>';
      res.end(returningFromOffline ? berryPage.replace(JSON.stringify(JSON.stringify(berryFixture)),
        JSON.stringify(JSON.stringify({ ...berryFixture, buffs: { shiny: null } }))).replace('</body>', lateBag + '</body>') : berryPage);
      return;
    }
    if (req.url === '/') res.end('<!doctype html><html><body><h1>合成存档验证</h1>'+startupMark+'<script>localStorage.setItem("gachamon-save-v1",' + JSON.stringify(fixture) + ');localStorage.setItem("pokecatch.dayfile",' + JSON.stringify(dayFixture) + ')</script></body></html>');
    else if (req.url === '/boot.js') res.end(boot.replaceAll(publicOrigin, origin));
    else if (resources.has(req.url)) res.end(resources.get(req.url));
    else { res.statusCode = 404; res.end(''); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const manifestPath = path.join(extension, 'manifest.json'), manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  for (const entry of manifest.content_scripts) entry.matches.push(origin + '/*');
  manifest.host_permissions.push(origin + '/*'); manifest.web_accessible_resources[0].matches.push(origin + '/*');
  if (!updatesOnly) manifest.background = { service_worker: 'smoke-background.js' };
  const fallback = process.argv.includes('--edge-fallback');
  // 仅在临时扩展中模拟 Edge 对空白页和 Blob 都未执行自动注入。
  if (fallback) manifest.content_scripts = manifest.content_scripts.filter(entry => !entry.js.includes('offline-observer.js'));
  fs.writeFileSync(manifestPath, JSON.stringify(manifest), 'utf8');
  if (navigationOnly || berriesOnly) {
    const nativePath = path.join(extension, 'navigation-main.js');
    fs.writeFileSync(nativePath, fs.readFileSync(nativePath, 'utf8').replace('const origins = [', 'const origins = [' + JSON.stringify(origin) + ', ') // 仅本地合成已核实构建桩；真实 bundle 签名由 game-compat 专项验证。
      .replace('const verified=cap=>compat?.(cap,namespace)', 'const verified=cap=>([\'candy\',\'candyUse\',\'growth\',\'nature\'].includes(cap)&&namespace?.__pcgGrowthSmoke===true||cap===\'padding\'&&namespace?.__pcgPaddingSmoke===true)&&root.location.origin==='+JSON.stringify(origin)+'&&namespaceBuild===\'9cd34683c1\'?namespaceBuild:compat?.(cap,namespace)'), 'utf8');
  }
  const hostBackground=path.join(extension,'raidlab-background.js');
  // 临时浏览器端到端验证只授权本地合成游戏页；正式代码仍仅接受游戏官方域名。
  fs.writeFileSync(hostBackground,fs.readFileSync(hostBackground,'utf8').replace("game.test(sender.url||'')","(game.test(sender.url||'')||sender.url?.startsWith("+JSON.stringify(origin+'/')+"))"));
  const operationBackground=path.join(extension,'operation-coordinator.js');
  if(fs.existsSync(operationBackground)){
    fs.writeFileSync(operationBackground,fs.readFileSync(operationBackground,'utf8').replace("const origins=new Set([","const origins=new Set(["+JSON.stringify(origin)+","));
    const imports=['offline-window-background.js','raidlab-background.js','trade-session.js','candy-planner.js','candy-session.js','nature-session.js','road-shiny.js','nursery-targets.js','nursery-feed.js','nursery-resume.js','berry-actions.js','map-actions.js','title-continue.js','operation-coordinator.js'];
    fs.writeFileSync(path.join(extension,'smoke-background.js'),'importScripts('+imports.map(x=>JSON.stringify(x)).join(',')+');','utf8');
  }else fs.writeFileSync(path.join(extension,'smoke-background.js'),"importScripts('offline-window-background.js','raidlab-background.js');\n",'utf8');
  if (updatesOnly) {
    const workerPath = path.join(extension, 'update-background.js');
    const releaseName = 'rocket-team-9.0.0.zip';
    const fakeRelease = { body: '<img src=x> 新版本日志', tag_name: 'v9.0.0', html_url: 'https://github.com/NaviS1mple0126/pokecatch-rocket-radar/releases/tag/v9.0.0',
      assets: [{ name: releaseName, label: '火箭队-9.0.0.zip', digest: 'sha256:' + require('node:crypto').createHash('sha256').update(updateZip).digest('hex'),
        size: updateZip.length, browser_download_url: 'https://github.com/NaviS1mple0126/pokecatch-rocket-radar/releases/download/v9.0.0/' + encodeURIComponent(releaseName) }] };
    const bundleName = 'rocket-team-9.0.0.json';
    fakeRelease.assets.push({ name: bundleName, size: 100, digest: 'sha256:' + 'a'.repeat(64),
      label: '火箭队-9.0.0.json',
      browser_download_url: fakeRelease.assets[0].browser_download_url.replace('.zip', '.json') });
    fs.writeFileSync(workerPath, 'const nativeFetch=globalThis.fetch;globalThis.fetch=async url=>url.startsWith("chrome-extension:")?nativeFetch(url):url===PCG_UPDATE_POLICY.SOURCES[0]?new Response(null,{status:429}):url===PCG_UPDATE_POLICY.SOURCES[1]?new Response(' + JSON.stringify(JSON.stringify(fakeRelease)) + ',{status:200}):Promise.reject(Error("意外的更新地址"));\n' + fs.readFileSync(workerPath, 'utf8'), 'utf8');
  }
  const statePath = path.join(extension, 'offline-state.js');
  fs.writeFileSync(statePath, fs.readFileSync(statePath, 'utf8').replace('const ORIGINS = [', 'const ORIGINS = [' + JSON.stringify(origin) + ', '), 'utf8');
  // 合成来源页不运行游戏代码；用本次测试真实公开资源清单模拟来源已加载的构建地址。
  if (resources.size) {
    const paths = Array.from(resources.keys());
    const build = { app: origin + paths.find(p=>p.startsWith('/bundle/app.')), vendor: origin + paths.find(p=>p.startsWith('/bundle/vendor-supabase.')) };
    fs.appendFileSync(statePath, '\nwindow.PCG_OFFLINE_STATE.sourceBuild = () => (' + JSON.stringify(build) + ');\n');
  }
  if (process.argv.includes('--fast-start')) fs.writeFileSync(statePath, fs.readFileSync(statePath, 'utf8').replace('>= 15000', '>= 100'), 'utf8');
  const enginePath = path.join(extension, 'offline-engine.js');
  fs.writeFileSync(enginePath, fs.readFileSync(enginePath, 'utf8').replace('https:\\/\\/', 'https?:\\/\\/'), 'utf8');
  const runtimePath = path.join(extension, 'sandbox/offline-runtime.js');
  fs.writeFileSync(runtimePath, fs.readFileSync(runtimePath, 'utf8').replace("send('pcg-sim-result',", "send('pcg-smoke-diagnostic', { diagnostic: { steps: simulation.sum.steps, adv: JSON.stringify(game.S.adv).slice(0, 3000), team: game.teamMons().slice(0, 1), keys: Object.keys(game).filter(k => /stat|hp|mon|make/i.test(k)) } }); send('pcg-sim-result',"), 'utf8');
  const executable = process.env.PCG_BROWSER_EXE || [
    path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'),
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
  ].find(file => fs.existsSync(file));
  if (!executable || /msedge/i.test(executable)) throw Error('浏览器回归仅允许 Chrome，请设置 PCG_BROWSER_EXE');
  const browser = spawn(executable, ['--headless=new', '--enable-unsafe-extension-debugging', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--disable-popup-blocking', '--remote-debugging-port=0', '--user-data-dir=' + path.join(temp, 'profile'),
    '--load-extension=' + extension, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  let socket;
  try {
    const portFile = path.join(temp, 'profile', 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await delay(100);
    assert.ok(fs.existsSync(portFile), '浏览器调试端口未启动');
    const [port, endpoint] = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
    socket = new WebSocket('ws://127.0.0.1:' + port + endpoint);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    let serial = 0;
    const pending = new Map(), errors = [], contexts = [], temporaryHosts = [],exceptions=[];
    socket.onmessage = event => {
      const message = JSON.parse(event.data), task = pending.get(message.id);
      if (task) { pending.delete(message.id); message.error ? task.reject(new Error(message.error.message)) : task.resolve(message.result); }
      if (/^Target.target(?:Created|InfoChanged)$/.test(message.method||'')&&/\/raidlab-page\.html#/.test(message.params?.targetInfo?.url||'')) temporaryHosts.push(message.params.targetInfo.url);
      if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      if (message.method === 'Log.entryAdded') errors.push(message.params.entry.source + ':' + message.params.entry.text);
      if (message.method === 'Runtime.executionContextCreated') contexts.push({ sessionId: message.sessionId, ...message.params.context });
      if(message.method==='Runtime.exceptionThrown')exceptions.push(message.params.exceptionDetails);
    };
    const call = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const id = ++serial; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
    const attach = async targetId => (await call('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    const evaluate = async (session, expression) => {
      const r = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, session);
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    if (updatesOnly || upgradeOnly) {
      // 临时 Chrome 首次调试加载能成功，但重载本地扩展仍需在该临时配置中开启开发者模式。
      const { targetId } = await call('Target.createTarget', { url: 'chrome://extensions/' });
      const manager = await attach(targetId);
      const toggle = 'document.querySelector("extensions-manager")?.shadowRoot?.querySelector("extensions-toolbar")?.shadowRoot?.querySelector("#devMode")';
      for (let i = 0; i < 50 && !await evaluate(manager, '!!' + toggle); i++) await delay(100);
      assert.ok(await evaluate(manager, '!!' + toggle), '临时 Chrome 未加载开发者模式开关');
      await evaluate(manager, 'if (!' + toggle + '.checked) ' + toggle + '.click()');
      for (let i = 0; i < 50 && !await evaluate(manager, toggle + '.checked'); i++) await delay(100);
      assert.equal(await evaluate(manager, toggle + '.checked'), true, '临时 Chrome 未开启开发者模式');
      await call('Target.closeTarget', { targetId });
    }
    // 新版 Chrome 不再支持普通发行版的 --load-extension，使用显式测试调试入口。
    const targetsBefore = (await call('Target.getTargets')).targetInfos;
    if (!targetsBefore.some(t => t.type === 'service_worker' && /\/(smoke-background|update-background)\.js$/.test(t.url))) {
      await call('Extensions.loadUnpacked', { path: extension });
    }
    const source = (await call('Target.createTarget', { url: origin + '/' })).targetId, sourceSession = await attach(source);
    await call('Runtime.enable', {}, sourceSession); await delay(1500);
    for (let i = 0; i < 50 && !await evaluate(sourceSession, '!!document.getElementById("pc-hud")'); i++) await delay(100);
    if (!(await evaluate(sourceSession, '!!document.getElementById("pc-hud")'))) {
      throw Error('扩展面板未装载：' + JSON.stringify({ errors, contexts: contexts.map(c=>[c.name,c.auxData]),
        targets: (await call('Target.getTargets')).targetInfos.map(t=>[t.type,t.url]),
        page: await evaluate(sourceSession, 'document.body.innerHTML.slice(0,300)') }));
    }
    // A fresh temporary profile must see the actual new-version risk dialog first.
    await call('Target.activateTarget', { targetId: source });
    const waitRisk = async expression => {
      for (let i=0;i<80;i++) { if(await evaluate(sourceSession,expression))return;await delay(100); }
      throw Error('版本风险确认浏览器验证超时：'+expression);
    };
    await waitRisk('!document.getElementById("pc-panel").hidden&&!document.getElementById("pc-release").hidden&&document.getElementById("pc-release").dataset.mode==="risk"');
    assert.equal(await evaluate(sourceSession,'document.getElementById("pc-update-next").disabled'),true);
    const trustedClick = async id => {
      const point=await evaluate(sourceSession,`(()=>{const el=document.getElementById(${JSON.stringify(id)});el.scrollIntoView({block:"nearest"});const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
      for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{...point,type,button:'left',clickCount:1},sourceSession);
    };
    await trustedClick('pc-risk-ack');
    await waitRisk('!document.getElementById("pc-update-next").disabled');
    await trustedClick('pc-update-next');
    await waitRisk('document.getElementById("pc-release").hidden||document.getElementById("pc-release").dataset.mode!=="risk"');
    if(!updatesOnly){
      await evaluate(sourceSession,'if(!document.getElementById("pc-release").hidden)document.getElementById("pc-release-close").click();if(!document.getElementById("pc-panel").hidden)document.getElementById("pc-close").click();true');
    }
    if (continueOnly) {
      await evaluate(sourceSession,'document.getElementById("pc-general-open").click()');
      await waitRisk('!document.getElementById("pc-title-continue").disabled');
      assert.equal(await evaluate(sourceSession,'document.getElementById("pc-title-continue").checked'),false);
      await evaluate(sourceSession,'document.getElementById("pc-title-continue").click()');
      await waitRisk('!document.getElementById("pc-title-continue").disabled&&document.getElementById("pc-title-continue").checked');
      await waitRisk('window.clicks===1');
      await call('Page.reload',{},sourceSession); await delay(900);
      await delay(1800);assert.equal(await evaluate(sourceSession,'window.clicks'),0,'同次存档刷新不得重复自动继续');await evaluate(sourceSession,'document.querySelector(".title-fx").remove();window.clicks=0;const save=JSON.parse(localStorage.getItem("gachamon-save-v1"));save.lastTick++;localStorage.setItem("gachamon-save-v1",JSON.stringify(save));true');await delay(250);
      await evaluate(sourceSession,`(()=>{const page=document.createElement('div');page.className='title-fx';page.style.cssText='position:fixed;inset:0;background:#12141c;z-index:950';const b=document.createElement('button');b.className='btn primary lg ti-go';b.textContent='继续';b.disabled=true;page.appendChild(b);document.body.appendChild(page);b.onclick=()=>{window.clicks++;window.titleAutoDelay=performance.now()-window.titleReadyAt;};setTimeout(()=>{window.titleReadyAt=performance.now();b.disabled=false},50);return true})()`);
      await waitRisk('window.clicks===1');const titleDelay=await evaluate(sourceSession,'window.titleAutoDelay');assert.ok(titleDelay<1400,'标题继续等待 '+titleDelay+'ms'); await delay(1700);assert.equal(await evaluate(sourceSession,'window.clicks'),1);console.log('真实扩展 UI：合成账号刷新/标题延迟挂载仅点一次，按钮可用后 '+Math.round(titleDelay)+'ms。'); return;
    }
    if (eliteOnly) {
      await call('Target.setDiscoverTargets',{discover:true});
      const context = contexts.find(c => c.sessionId === sourceSession && c.auxData?.isDefault === false);
      assert.ok(context, '需要扩展内容脚本环境验证配队');
      const simulate = async () => {
        const engine = window.PCG_WASM_ENGINE;
        const run = (op, options) => Promise.race([engine.call(op, options),
          new Promise((_, reject) => setTimeout(() => reject(Error((options?.mode || op) + ' 超时')), 30000))]);
        const fights = await run('list');
        const boss = fights.find(f => f.zoneId === 145).key;
        const mons = [6, 9, 25, 65, 94, 149].map(id => ({ id, level: 100, rank: 1, shiny: false }));
        const results = [];
        for (const mode of ['legend_capture', 'legend_elite']) {
          const result = await run('run', { mode, boss, mons, runs: 10 });
          results.push({ mode: result.mode, winRate: result.winRate, team: result.team.map(m => m.id) });
        }
        const bossKey = fights.find(f => f.zoneId === 250).key;
        const hooh = (last, bonus, autoBan, friendBonus) => run('run', {
          mode: 'legend_elite', boss: bossKey, legendEliteTier: 6, runs: 300, autoBan, friendBonus,
          bonus: Object.fromEntries(['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos'].map(key => [key, bonus])),
          mons: [248, 464, 142, 76, 306, last].map(id => ({ id, level: 100, rank: 5, shiny: true }))
        });
        const without = await hooh(409, 0, false), withBonus = await hooh(409, 0.2, true);
        const original = await hooh(131, 0.2, false), improved = await hooh(131, 0.2, true);
        const friend = await hooh(131, 0.2, true, 0.1);
        const forms = [];
        const roster = [6, 38, 59, 78, 126, 157, 257, 392, 467, 609, 146, 244, 250, 383, 485, 494, 643, 721, 493, 150];
        for (const id of [64901, 64902, 64903, 64904, 73821]) {
          const selected = await run('run', { mode: 'legend_elite', boss: id + ':' + id, runs: 300,
            mons: roster.map(id => ({ id, level: 100, rank: 5, shiny: true })) });
          forms.push({ id, title: selected.title, legends: selected.team.filter(m => roster.indexOf(m.id) >= 10).length });
        }
        return { count: fights.length, zones: new Set(fights.map(f => f.zoneId)).size, forms, results,
          without, withBonus, original, improved, friend };
      };
      const result = await call('Runtime.evaluate', { contextId: context.id, awaitPromise: true, returnByValue: true,
        expression: '(' + simulate + ')()' }, sourceSession);
      if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      assert.deepEqual(temporaryHosts,[],'支持 Offscreen 的 Chrome 不应创建模拟标签');
      const { count, results, without, withBonus, original, improved, friend } = result.result.value;
      assert.ok(without.winRate < 0.75 && withBonus.winRate >= 0.75);
      assert.equal(original.winRate, improved.baseRate);
      assert.ok(improved.winRate > original.winRate);
      assert.ok(improved.team.some(m => m.id === 131 && m.extraBan.includes('confuse-ray')));
      assert.equal(friend.team.find(m => m.id === 131).extraBan.length, 0);
      assert.notEqual(friend.baseRate, original.winRate);
      console.log('凤王第六阶 300 场', [without.winRate, withBonus.winRate, original.winRate, improved.winRate, friend.baseRate]);
      assert.equal(count, 75);
      assert.equal(result.result.value.zones, 72);
      for (const form of result.result.value.forms) {
        assert.ok(form.legends <= 1, '异色阵容超出传说上限 ' + form.id);
        assert.match(form.title, /精英 ✦/);
      }
      // 在隔离页模拟原生编队与招式按钮，不访问玩家账号。
      const teamFlow = async () => {
        const api = window.PCG_LEGEND_TEAM_API;
        const save = { mons: [{ uid: 'a', id: 131, ban: ['existing'] }], eventTeams: { 'zone:64901': [] },
          fl: { copies: { 'f:x:b': { id: 409 } } }, adv: {} };
        const read = PCG_SAVE.read;
        PCG_SAVE.read = () => save;
        const el = document.createElement('div');
        document.body.prepend(el);
        el.innerHTML = '<div id="screen-team" class="active"></div><div id="pc-grid"><button class="pc-cell" data-uid="a">队员</button></div>' +
          '<div id="modal-root"></div><div id="map-root"><button class="sel" data-ch="Z64901">水流卡带</button>' +
          '<button class="lz-mons" data-lz-team="64901" data-lz-tier="5" data-lz-chroma="1">配置</button>' +
          '<button class="mp-go" data-zone="64901">普通</button><button class="mp-go" data-zone="64901" data-tier="6">异色</button></div>' +
          '<div id="screen-raid" class="active"><button data-raid-drawer="mega">超级团战</button></div>' +
          '<div id="evt-pick"><button data-evt-close>关闭</button><div id="evt-team"></div><input id="evt-search">' +
          '<div id="evt-seg"><button data-tab="pc" class="on">PC</button><button data-tab="lend">助战</button></div>' +
          '<div id="evt-pc"><button class="pc-cell" data-uid="other">同名</button><button class="pc-cell" data-uid="a">队员</button></div>' +
          '<div id="evt-lend" hidden><button class="pc-cell" data-uid="f:x:b">助战</button></div></div>';
        const get = sel => el.querySelector(sel);
        const modal = get('#modal-root');
        get('#pc-grid button').onclick = () => {
          modal.className = 'open';
          modal.innerHTML = '<div class="modal"><button class="dc-move tap">招式</button><button class="dc-x">关闭</button></div>';
          get('.dc-x').onclick = () => { modal.innerHTML = ''; modal.className = ''; };
          get('.dc-move').onclick = () => {
            const drawer = document.createElement('div'), ban = save.mons[0].ban;
            drawer.className = 'mvd-root';
            drawer.innerHTML = '<div class="mvd own"><button class="dc-x">关闭</button><div class="mvd-row done fx" data-k="confuse-ray"><button class="mvd-mv">奇异之光</button></div></div>';
            el.appendChild(drawer);
            get('.mvd-row').classList.toggle('ban', ban.includes('confuse-ray'));
            get('.mvd-mv').onclick = () => ban.includes('confuse-ray') ? ban.pop() : ban.push('confuse-ray');
            get('.mvd .dc-x').onclick = () => drawer.remove();
          };
        };
        get('.lz-mons').onclick = () => get('#evt-pick').classList.add('open');
        get('[data-evt-close]').onclick = () => get('#evt-pick').classList.remove('open');
        for (const tab of el.querySelectorAll('[data-tab]')) tab.onclick = () => {
          for (const t of el.querySelectorAll('[data-tab]')) {
            t.classList.toggle('on', t === tab);
            get('#evt-' + t.dataset.tab).hidden = t !== tab;
          }
        };
        for (const tile of el.querySelectorAll('#evt-pick .pc-cell')) tile.onclick = () => {
          save.eventTeams['zone:64901'].push(tile.dataset.uid);
          const slot = tile.cloneNode(true);
          slot.className = 'slot filled';
          get('#evt-team').appendChild(slot);
        };
        const sent = [];
        get('[data-tier]').onclick = () => {
          sent.push(64901);
          setTimeout(() => { save.adv.zone = { id: 64901, foe: 64901, elite: 5, chroma: 2 }; }, 900);
        };
        get('[data-raid-drawer]').onclick = () => {
          get('#screen-raid').innerHTML = '<button data-mr-team="73821" data-mr-tier="6">配置</button>' +
            '<button class="mp-go" data-mr-go="73821" data-mr-tier="6">出发</button>';
          get('[data-mr-team]').onclick = get('.lz-mons').onclick;
          get('[data-mr-go]').onclick = () => { sent.push(73821); save.adv.zone = { id: 73821, foe: 73821, chroma: 2 }; };
        };
        const changes = [{ uid: 'a', id: 131, keys: ['confuse-ray'] }];
        try {
          await api.syncMoves(changes, false, () => true);
          const applied = save.mons[0].ban.slice();
          const team = [{ uid: 'a', id: 131 }, { uid: 'f:x:b', id: 409, borrowed: true }];
          for (const id of [64901, 73821]) {
            if (id === 73821) save.eventTeams['zone:73821'] = ['a', 'f:x:b'];
            const enter = await api.applyAndEnter(id, team, ['a', 'f:x:b'], { chroma: true, megaZone: id === 73821, foe: id });
            if (!enter.ok) throw Error(enter.reason);
          }
          await api.syncMoves(changes, true, () => true);
          return { applied, sent, team: save.eventTeams['zone:64901'], restored: save.mons[0].ban };
        } finally { PCG_SAVE.read = read; el.remove(); }
      };
      const flow = await call('Runtime.evaluate', { contextId: context.id, awaitPromise: true, returnByValue: true,
        expression: '(' + teamFlow + ')()' }, sourceSession);
      if (flow.exceptionDetails) throw Error(flow.exceptionDetails.exception?.description || flow.exceptionDetails.text);
      assert.deepEqual(flow.result.value, { applied: ['existing', 'confuse-ray'], sent: [64901, 73821], team: ['a', 'f:x:b'], restored: ['existing'] });
      assert.deepEqual(results.map(r => r.mode), ['legend_capture', 'legend_elite']);
      for (const r of results) {
        assert.ok(r.team.length > 0 && r.team.every(id => [6, 9, 25, 65, 94, 149].includes(id)));
        assert.ok(Number.isFinite(r.winRate) && r.winRate >= 0 && r.winRate <= 1);
      }
      await call('Browser.close');
      console.log('Chrome 配队验证通过', { count, results });
      return;
    }
    if (hudOnly) {
      const game = expression => evaluate(sourceSession, expression);
      const outside = 'document.body.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}));true';
      const open = async () => {
        await game('document.getElementById("pc-launcher").click();document.getElementById("pc-release-close").click();true');
      };
      const launcher = await game(`(() => { const r=document.getElementById('pc-launcher').getBoundingClientRect();
        return {x:r.x-5,y:r.y-5,width:r.width+10,height:r.height+10,scale:3}; })()`);
      const badge = await call('Page.captureScreenshot', { format: 'png', clip: launcher }, sourceSession);
      fs.writeFileSync(path.join(temp, 'rocket-badge.png'), Buffer.from(badge.data, 'base64'));
      await open();
      assert.equal(await game('document.getElementById("pc-panel-lock").getAttribute("aria-pressed")'), 'true');
      await game(outside);
      assert.equal(await game('document.getElementById("pc-panel").hidden'), false);
      await game('document.getElementById("pc-panel-lock").click();true');
      await game(outside);
      assert.equal(await game('document.getElementById("pc-panel").hidden'), true);
      await open();
      await game('document.getElementById("pc-panel-lock").click();true');
      const hudContext = contexts.find(c => c.sessionId === sourceSession && c.auxData?.isDefault === false);
      assert.ok(hudContext, '需要扩展内容脚本环境验证开关事件');
      const controls = async expression => {
        const current=contexts.findLast(c=>c.sessionId===sourceSession&&c.auxData?.isDefault===false)||hudContext;
        const result = await call('Runtime.evaluate', { contextId: current.id, expression, returnByValue: true, awaitPromise: true }, sourceSession);
        if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        return result.result.value;
      };
      if(flag('ui-proof')){await require('./ui-page-proof.cjs')({controls,call,game,session:sourceSession,temp});await call('Browser.close');return;}
      if(visualsOnly)return await require('./visual-stability-smoke.cjs')({controls,call,session:sourceSession});
      if(bossOptionalOnly){await require('./boss-optional-browser-smoke.cjs')({controls,call,session:sourceSession,temp,source,origin,attach,contexts,delay,evaluate});await call('Browser.close');return;}
      if(bossRecoveryOnly){await require('./boss-recovery-browser-smoke.cjs')({controls,call,session:sourceSession,temp,source,origin,attach,contexts,delay,evaluate});await call('Browser.close');return;}
      if(coordinationOnly){
        const extensionId=await controls('chrome.runtime.id');
        // 新标签使用真正的扩展隔离世界及独立 Port，而不是同页伪造端口。
        const openPeer=async()=>{
          const {targetId}=await call('Target.createTarget',{url:origin+'/'});
          const peer=await attach(targetId);await call('Runtime.enable',{},peer);
          let ctx;
          for(let i=0;i<200&&!ctx;i++){
            for(const candidate of contexts.filter(c=>c.sessionId===peer&&c.auxData?.isDefault===false)){
              const r=await call('Runtime.evaluate',{contextId:candidate.id,expression:'typeof PCG_OPERATION_CLIENT!=="undefined"&&chrome.runtime.id',returnByValue:true},peer).catch(()=>null);
              if(r?.result?.value===extensionId){ctx=candidate;break;}
            }
            if(!ctx)await delay(50);
          }
          assert.ok(ctx,'第二个游戏标签未加载扩展操作客户端');
          return {targetId,controls:async expression=>{
            const r=await call('Runtime.evaluate',{contextId:ctx.id,expression,returnByValue:true,awaitPromise:true},peer);
            if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
            return r.result.value;
          },close:()=>call('Target.closeTarget',{targetId})};
        };
        const workerTarget=async()=>{
          const targets=(await call('Target.getTargets')).targetInfos;
          return targets.find(t=>t.type==='service_worker'&&t.url==='chrome-extension://'+extensionId+'/smoke-background.js')?.targetId||null;
        };
        const stopWorker=async()=>{
          const id=await workerTarget();assert.ok(id,'需要真实 MV3 后台目标');
          const stopped=await call('Target.closeTarget',{targetId:id});assert.equal(stopped.success,true,'后台目标未关闭');
          for(let i=0;i<100;i++){if(await workerTarget()!==id)return id;await delay(50);}
          throw Error('旧后台目标未退出');
        };
        await require('./operation-browser-smoke.cjs')({controls,call,session:sourceSession,temp,openPeer,workerTarget,stopWorker,delay});
        await call('Browser.close');return;
      }
      if(soakOnly){await require('./release-soak-smoke.cjs')({controls,call,game,session:sourceSession,temp,root,exceptions,extensionId:await controls('chrome.runtime.id')});await call('Browser.close');return;}
      if(releaseUI){await require('./release-ui-smoke.cjs')({controls,call,game,session:sourceSession,temp});await call('Browser.close');return;}
      if(upgradeOnly){await require('./release-upgrade-smoke.cjs')({controls,call,game,session:sourceSession,temp,root,extension,origin,attach,evaluate});await call('Browser.close');return;}
      if(startupOnly){const cold=await game('window.__pcgHudReady'),warm=[];assert(Number.isFinite(cold));const count=Number(process.argv.find(a=>a.startsWith('--startup-warm='))?.split('=')[1]||0);for(let i=0;i<count;i++){await call('Page.reload',{},sourceSession);let value;for(let k=0;k<100;k++){await delay(25);value=await game('window.__pcgHudReady');if(Number.isFinite(value))break;}assert(Number.isFinite(value));warm.push(value);}console.log('STARTUP',JSON.stringify({cold,warm}));await call('Browser.close');return;}
      if (pageTest) return await require('./'+pageTest+'-layout-smoke.cjs')({call,game,controls,sourceSession,delay,temp});
      assert.equal(await game('document.getElementById("pc-tab-today").getAttribute("aria-selected")'), 'true', '首次打开默认今日');
      await game('document.getElementById("pc-tab-today").focus();true');
      for(const [key,id] of [['ArrowLeft','more'],['ArrowRight','today'],['ArrowRight','road'],['ArrowRight','offline'],['ArrowRight','growth'],['End','more'],['Home','today']]){
        for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key,code:key},sourceSession);
        assert.equal(await game('document.activeElement.id'), 'pc-tab-'+id);
        assert.equal(await game('document.querySelector("#pc-nav [aria-selected=true]").id'), 'pc-tab-'+id);
        assert.equal(await game('[...document.querySelectorAll("#pc-nav button")].filter(b=>b.tabIndex===0).length'),1);
      }
      await require('./hud-layout-smoke.cjs')({ call, game, controls, session: sourceSession, temp, delay, todayOnly });if(todayOnly)return;
      for (const [width, height] of [[1280, 820], [360, 540], [320, 640], [768, 350]]) {
        await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sourceSession);
        await delay(120);
        const fits = await game(`(() => {
          const panel=document.getElementById('pc-panel'), header=document.getElementById('pc-header');
          const buttons=[...header.querySelectorAll('button')];
          const r=panel.getBoundingClientRect();
          return {viewport:r.left>=0 && r.top>=0 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1,
            header:header.scrollWidth<=header.clientWidth,
            buttons:buttons.every(b=>{const a=b.getBoundingClientRect();return a.width>=30 && a.left>=r.left && a.right<=r.right;})};
        })()`);
        assert.deepEqual(fits, { viewport: true, header: true, buttons: true }, '页头与锁定按钮溢出 ' + width);
        if (width === 360) {
          const png = await call('Page.captureScreenshot', { format: 'png' }, sourceSession);
          fs.writeFileSync(path.join(temp, 'hud-narrow.png'), Buffer.from(png.data, 'base64'));
        }
      }
      await call('Emulation.clearDeviceMetricsOverride', {}, sourceSession);
      await call('Page.reload', { ignoreCache: true }, sourceSession); await delay(800);
      await open();
      assert.equal(await game('document.getElementById("pc-panel-lock").getAttribute("aria-pressed")'), 'true');
      await game(outside); assert.equal(await game('document.getElementById("pc-panel").hidden'), false);
      await game('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}));true');
      assert.equal(await game('document.getElementById("pc-panel").hidden'), true);
      await open();
      await game('document.getElementById("pc-tab-offline").click();document.getElementById("pc-offline-guide-open").focus();document.getElementById("pc-offline-guide-open").click();true');
      assert.equal(await game('document.activeElement.id'), 'pc-offline-guide-close');
      assert.equal(await game('document.getElementById("pc-offline-guide").hidden'), false);
      assert.equal(await game('document.getElementById("pc-body").inert && document.getElementById("pc-nav").inert'), true);
      assert.match(await game('document.getElementById("pc-offline-guide").textContent'), /不需要禁用网络/);
      await game('document.getElementById("pc-offline-guide-done").focus();document.dispatchEvent(new KeyboardEvent("keydown",{key:"Tab",bubbles:true,cancelable:true}));true');
      assert.equal(await game('document.activeElement.id'), 'pc-offline-guide-close');
      await game('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Tab",shiftKey:true,bubbles:true,cancelable:true}));true');
      assert.equal(await game('document.activeElement.id'), 'pc-offline-guide-done');
      for (const [width, height] of [[1280, 820], [360, 540], [320, 640], [768, 350]]) {
        await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sourceSession);
        await delay(120);
        const layout = await game(`(() => {
          const panel=document.getElementById('pc-panel').getBoundingClientRect();
          const card=document.querySelector('.pc-guide-card'), rect=card.getBoundingClientRect();
          const scroll=document.getElementById('pc-offline-guide-scroll');
          if (getComputedStyle(card).overflowY==='auto') card.scrollTop=card.scrollHeight;
          const done=document.getElementById('pc-offline-guide-done').getBoundingClientRect();
          return {contained:rect.left>=panel.left && rect.right<=panel.right && rect.top>=panel.top && rect.bottom<=panel.bottom,
            noOverflow:card.scrollWidth<=card.clientWidth && scroll.scrollWidth<=scroll.clientWidth,
            readable:scroll.clientHeight>40 && parseFloat(getComputedStyle(scroll).fontSize)>=14,
            closeVisible:done.bottom<=rect.bottom && done.top>=rect.top};
        })()`);
        assert.deepEqual(layout, { contained: true, noOverflow: true, readable: true, closeVisible: true }, '手册溢出 ' + width);
        if (width === 1280 || width === 360) {
          const png = await call('Page.captureScreenshot', { format: 'png' }, sourceSession);
          fs.writeFileSync(path.join(temp, 'offline-guide-' + width + '.png'), Buffer.from(png.data, 'base64'));
        }
      }
      await game('document.getElementById("pc-offline-guide-done").click();true');
      assert.equal(await game('document.activeElement.id'), 'pc-offline-guide-open');
      assert.equal(await game('document.getElementById("pc-body").inert'), false);
      await game('document.getElementById("pc-offline-guide-open").click();document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}));true');
      assert.equal(await game('document.getElementById("pc-offline-guide").hidden'), true);
      assert.equal(await game('document.getElementById("pc-panel").hidden'), false);
      assert.equal((await call('Target.getTargets')).targetInfos.some(target => target.openerId === source), false,
        '阅读手册不能打开预测窗');
      assert.equal(await game('localStorage.getItem("gachamon-save-v1")'), fixture);
      assert.deepEqual(requests.filter(r => !['/', '/favicon.ico'].includes(r)), []);
      await game('document.getElementById("pc-auto-reselect").click();true');
      await delay(500);
      await call('Page.reload', {}, sourceSession);
      await delay(2200);
      assert.equal(await game('document.getElementById("pc-auto-reselect").checked'), true, '重载后保留中断重选');
      await call('Browser.close'); console.log('默认锁定、手册开关与焦点、偏好恢复、窄屏/矮屏滚动及存档不变浏览器验证通过。'); return;
    }
    if (navigationOnly) {
      const isolated = contexts.find(c => c.sessionId === sourceSession && c.auxData?.isDefault === false);
      assert.ok(isolated, '扩展隔离世界未装载');
      const inspect = async expression => {
        const result = await call('Runtime.evaluate', { expression, contextId: isolated.id, returnByValue: true, awaitPromise: true }, sourceSession);
        if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        return result.result.value;
      };
      await inspect('document.getElementById("pc-auto-track").checked=false;document.getElementById("pc-auto-track").dispatchEvent(new Event("change"));true');
      assert.equal(await inspect('PCG_NATIVE_NAVIGATION.available()'), true);
      await evaluate(sourceSession, '__navigationTest.save.wildN=102;true');
      assert.equal(await inspect('PCG_NATIVE_NAVIGATION.read().wildN'), 102);
      assert.equal(await evaluate(sourceSession, 'JSON.parse(localStorage.getItem("gachamon-save-v1")).wildN'), 100);
      const enter = 'PCG_NATIVE_NAVIGATION.commit(0,s=>s.wildN===102,s=>({entryK:s.wildN}))';
      await evaluate(sourceSession, '__navigationTest.save.adv.battle={kind:"wild",wk:101};true');
      assert.equal((await inspect(enter)).clicked, false);
      await evaluate(sourceSession, '__navigationTest.save.adv.battle=null;true');
      assert.equal((await inspect(enter)).ok, true);
      assert.equal((await inspect(enter)).ok, true);
      assert.deepEqual(await evaluate(sourceSession, '__navigationTest.calls'), [['go', 0], ['restart', 0]]);
      await evaluate(sourceSession, '__navigationTest.save.mons.push({uid:"proof-only",id:636,wk:124122,shiny:true});__navigationTest.save.adv.battle={kind:"wild",wk:124122,enemies:[{id:636,wk:124122,shiny:true,uid:"hidden",hp:99}]};true');
      const evidence = await inspect('(()=>{const s=PCG_NATIVE_NAVIGATION.read(true),t={id:636,K:124122,scope:PCG_BERRIES.scope(s)};return {enemy:s.adv.battle.enemies[0],proof:PCG_NATIVE_NAVIGATION.evidence(t)}})()');
      assert.equal(evidence.enemy.id,636);assert.equal(evidence.enemy.uid,undefined);
      assert.equal(evidence.proof.caught[0].uid,'proof-only');
      await evaluate(sourceSession, '__navigationTest.save.mons.pop();__navigationTest.save.adv.battle=null;true');
      console.log('实时目标物种与K的有限入包证据、敌方白名单Chrome双世界验证通过。');
      // 模拟其他插件保留的隐藏对话框，以及普通非模态 dialog；主世界不能误拦截。
      for (const scene of ['hidden', 'display-none', 'ancestor-hidden', 'offscreen', 'nonmodal']) {
        await evaluate(sourceSession, `(() => {
          const host=document.createElement('section');host.id='foreign-overlay';
          const item=document.createElement(${JSON.stringify(scene === 'nonmodal' ? 'dialog' : 'aside')});
          item.textContent='模拟其他插件浮窗';
          if (${JSON.stringify(scene)}!=='nonmodal') item.setAttribute('aria-modal','true');
          if (${JSON.stringify(scene)}==='hidden') item.hidden=true;
          if (${JSON.stringify(scene)}==='display-none') item.style.display='none';
          if (${JSON.stringify(scene)}==='ancestor-hidden') host.style.display='none';
          if (${JSON.stringify(scene)}==='offscreen') item.style.cssText='position:fixed;left:-500px;top:0;width:100px;height:100px';
          host.append(item);document.body.append(host);
          if (${JSON.stringify(scene)}==='nonmodal') item.show();
          return true;
        })()`);
        assert.equal((await inspect(enter)).ok, true, '隐藏/非模态浮窗误拦截 ' + scene);
        await evaluate(sourceSession, 'document.getElementById("foreign-overlay").remove();true');
      }
      await evaluate(sourceSession, `(() => {
        const dialog=document.createElement('dialog');dialog.id='real-confirm';dialog.textContent='真实模态框';
        document.body.append(dialog);dialog.showModal();return true;
      })()`);
      assert.equal((await inspect(enter)).clicked, false);
      await evaluate(sourceSession, 'document.getElementById("real-confirm").remove();true');
      const unlocked = await inspect(`(async () => {
        const original=PCG_MAP_ACTIONS.prepare,pending=[],locks=[];
        const s=PCG_NATIVE_NAVIGATION.read(),base=s.wildN;
        const target={id:25,K:base+10,chId:0,entryK:base,entries:[base,base+1],safe:true,
          scope:PCG_BERRIES.scope(s),lastBase:base,tier:0};
        const evaluate=PCG_TRACKING.evaluate;
        PCG_TRACKING.evaluate=()=>({state:'ready'});
        PCG_MAP_ACTIONS.prepare=(id,valid)=>new Promise(resolve=>pending.push({resolve,valid}));
        let clock=0;
        const runner=PCG_TRACKING_RUNNER.create({getTrack:()=>target,enabled:()=>true,
          busy:()=>locks.at(-1),lock:v=>locks.push(v),clock:()=>clock});
        try {
          runner.pulse();clock=6000;runner.pulse();
          const timedOut=!runner.busy&&!locks.at(-1)&&runner.message.includes('超时')&&!pending[0].valid();
          clock=7500;runner.pulse();pending[0].resolve({chId:0});
          await Promise.resolve();await Promise.resolve();
          const oldIgnored=runner.busy&&locks.at(-1)&&pending.length===2;
          runner.cancel();pending[1].resolve({chId:0});await Promise.resolve();
          return timedOut&&oldIgnored&&!runner.busy&&!locks.at(-1);
        } finally {runner.cancel();PCG_MAP_ACTIONS.prepare=original;PCG_TRACKING.evaluate=evaluate;}
      })()`);
      assert.equal(unlocked, true, 'Edge 取消/超时后操作锁未正确释放');
      const fallbackResult = await inspect(`(async () => {
        const read=PCG_SAVE.read,available=PCG_NATIVE_NAVIGATION.available,prepare=PCG_MAP_ACTIONS.prepare;
        const evaluate=PCG_TRACKING.evaluate,landing=PCG_TRACKING.landing,landed=PCG_TRACKING.landed;
        const saved=PCG_NATIVE_NAVIGATION.read(true),base=saved.wildN;
        const map=document.createElement('section');map.id='screen-map';map.className='active';
        map.innerHTML='<div class="mp-row sel" data-ch="0">目标章节</div><div style="height:1600px"></div><button class="mp-restart" data-restart="0">重新开始</button>';
        document.body.append(map);
        let prepared=0,clicks=0;
        const row=map.querySelector('.mp-row'),button=map.querySelector('button');
        row.onclick=()=>row.classList.add('sel');button.onclick=()=>clicks++;
        const target={id:25,K:base+10,chId:0,entryK:base,entries:[base,base+1],safe:true,
          scope:PCG_BERRIES.scope(saved),lastBase:base,tier:0};
        const runner=PCG_TRACKING_RUNNER.create({getTrack:()=>target,enabled:()=>true,busy:()=>false,lock(){}});
        try {
          PCG_SAVE.read=()=>saved;PCG_NATIVE_NAVIGATION.available=()=>false;
          PCG_TRACKING.evaluate=()=>({state:'ready'});PCG_TRACKING.landed=PCG_TRACKING.landing=()=>({entryK:base});
          PCG_MAP_ACTIONS.prepare=async (...args)=>{const result=await prepare(...args);if(++prepared===1)row.classList.remove('sel');return result;};
          runner.pulse();await new Promise(r=>setTimeout(r,20));runner.pulse();await new Promise(r=>setTimeout(r,20));
          return {prepared,clicks,restarted:!!target.restarted};
        } finally {
          runner.cancel();map.remove();PCG_SAVE.read=read;PCG_NATIVE_NAVIGATION.available=available;
          PCG_MAP_ACTIONS.prepare=prepare;PCG_TRACKING.evaluate=evaluate;PCG_TRACKING.landing=landing;PCG_TRACKING.landed=landed;
        }
      })()`);
      assert.deepEqual(fallbackResult, { prepared: 2, clicks: 1, restarted: true }, '前台重绘/屏外按钮未正确恢复');
      const recovered = await require('./tracking-recovery-smoke.cjs')(inspect);
      for (const result of recovered) {
        const expected = {same:['572',[1]],fallback:['10',[2]],single:['25',[1]],none:['572',[]],off:['572',[]]}[result.scenario];
        assert.deepEqual([result.selected, result.clicks], expected, '临近路线恢复 ' + result.scenario);
        if (result.scenario === 'same') { assert.match(result.text, /重新规划泡沫栗鼠/); assert.match(result.list, /30.0%/); }
        if (result.scenario === 'fallback') assert.match(result.text, /补图鉴收益自动改追绿毛虫/);
      }
      console.log('RECOVERY 同物种换图、收益回退、无安全路线等待、手动停止与列表实际概率通过。');
      const padded = await require('./capture-padding-smoke.cjs')(inspect, expression => evaluate(sourceSession, expression));
      assert.equal(padded.created.capture, 'flee');
      assert.deepEqual(padded.created.nodes, ['wild', 'wild', 'trainer', 'gym']);
      assert.deepEqual(padded.first, [['go', 1], 100, 1]);
      assert.equal(padded.during, 8);
      assert.deepEqual(padded.second, [['restart', 1], 102, 9]);
      assert.equal(padded.handed, false);
      console.log('PADDING 原生只读路线投影、跨章垫步、战斗保护、草段重开与临近交接通过。');
      assert.equal(await evaluate(sourceSession, '__navigationTest.calls.length'), 9);
      await require('./capture-padding-smoke.cjs').verifySwitch(inspect, expression => evaluate(sourceSession, expression));
      console.log('PADDING 策略中途变更、战斗等待、结算后重开采样和再切指定地图通过。');
      await require('./capture-padding-smoke.cjs').verifyOpening(inspect, expression => evaluate(sourceSession, expression));
      console.log('PADDING 开头连续草段逐帧结算重开、跳过中段训练家、不强制进度页且K不回退通过。');
      await require('./capture-padding-smoke.cjs').verifyFreshness(inspect, expression => evaluate(sourceSession, expression));
      console.log('PADDING 草段重开后提前交接、快照暂缺不误判回退、恢复后单次精准进图通过。'); await require('./capture-padding-smoke.cjs').verifyGrowth(inspect, expression => evaluate(sourceSession, expression)); console.log('GROWTH 糖果工厂、对战塔真实双世界原体喂糖与性格、复制体隔离通过。');
      assert.equal(await evaluate(sourceSession, 'localStorage.getItem("gachamon-save-v1")'), fixture);
      assert.deepEqual(await evaluate(sourceSession, '__navigationTest.save.team'), JSON.parse(fixture).team);
      assert.deepEqual(requests.filter(r => !['/', '/favicon.ico', '/bundle/app.9cd34683c1.js'].includes(r)), []);
      assert.deepEqual(errors, []);
      await call('Browser.close'); console.log('Chrome 原生进章、隐藏/真实模态框、准备超时、取消与迟到回调隔离及存档不变验证通过。'); return;
    }
    if (updatesOnly) {
      let worker;
      for (let i = 0; i < 100; i++) {
        worker = (await call('Target.getTargets')).targetInfos.find(t => t.url.endsWith('/update-background.js'));
        if (worker) break; await delay(100);
      }
      assert.ok(worker, '更新后台未装载');
      const session = await attach(worker.targetId);
      // 手机分支使用真实 Blob 下载到临时目录，不请求实际 GitHub 资源或触碰已安装目录。
      const mobile = await call('Target.createTarget', { url: 'about:blank' });
      const mobileSession = await attach(mobile.targetId);
      await call('Page.enable', {}, mobileSession);
      await call('Page.addScriptToEvaluateOnNewDocument', { source: `
        Object.defineProperty(window, 'showDirectoryPicker', {value:undefined});
        indexedDB.open = () => { throw Error('手机路径不应读取目录句柄'); };
        chrome.permissions.request = async () => true;
        globalThis.fetch = async url => {
          if (url !== 'https://github.com/NaviS1mple0126/pokecatch-rocket-radar/releases/download/v9.0.0/rocket-team-9.0.0.zip')
            throw Error('意外的资源地址');
          const response = new Response(new Uint8Array(${JSON.stringify([...updateZip])}));
          Object.defineProperty(response, 'url', {value:url});
          return response;
        };
      ` }, mobileSession);
      const downloadPath = path.join(temp, 'downloads');
      fs.mkdirSync(downloadPath);
      await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath });
      await call('Page.navigate', { url: new URL('installer.html', worker.url).href }, mobileSession);
      for (let i = 0; i < 100; i++) {
        if (await evaluate(mobileSession, 'document.getElementById("download-zip")?.disabled===false')) break;
        await delay(100);
      }
      assert.equal(await evaluate(mobileSession, 'document.getElementById("download-zip").disabled'), false);
      assert.equal(await evaluate(mobileSession, 'document.getElementById("directory-update").hidden && document.getElementById("apply").hidden'), true);
      for (const width of [320, 360, 768]) {
        await call('Emulation.setDeviceMetricsOverride', { width, height: 740, deviceScaleFactor: 1, mobile: true }, mobileSession);
        const layout = await evaluate(mobileSession, `(() => {
          const buttons = [...document.querySelectorAll('.mobile-actions button')];
          return {fits:document.documentElement.scrollWidth<=innerWidth,
            buttons:buttons.every(b=>{const r=b.getBoundingClientRect();return r.height>=44 && r.left>=0 && r.right<=innerWidth;})};
        })()`);
        assert.deepEqual(layout, { fits: true, buttons: true }, '手机更新页按钮溢出 ' + width);
      }
      await evaluate(mobileSession, 'document.getElementById("download-zip").click();true');
      const saved = path.join(downloadPath, '火箭队-9.0.0.zip');
      for (let i = 0; i < 100 && !fs.existsSync(saved); i++) await delay(100);
      assert.deepEqual(fs.readFileSync(saved), updateZip);
      assert.deepEqual(await evaluate(mobileSession, '[document.getElementById("progress").value,document.getElementById("stage").textContent]'), [100, '安装包已校验']);
      assert.match(await evaluate(mobileSession, 'document.getElementById("status").textContent'), /手动导入/);
      assert.equal(await evaluate(mobileSession, 'chrome.storage.local.get("pcg.reload.v1").then(s=>!!s["pcg.reload.v1"])'), false);
      await call('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 1, mobile: true }, mobileSession);
      const mobileShot = await call('Page.captureScreenshot', { format: 'png' }, mobileSession);
      fs.writeFileSync(path.join(temp, 'mobile-update.png'), Buffer.from(mobileShot.data, 'base64'));
      await call('Target.closeTarget', { targetId: mobile.targetId });
      const installer = await call('Target.createTarget', { url: new URL('installer.html', worker.url).href });
      const installerSession = await attach(installer.targetId);
      await delay(600);
      assert.equal(await evaluate(installerSession, 'document.getElementById("heading").textContent.includes("9.0.0")'), true);
      const trial = await evaluate(installerSession, `(async () => {
        const dir = await navigator.storage.getDirectory();
        const handle = await dir.getFileHandle('manifest.json', { create: true });
        const writer = await handle.createWritable();
        const manifest = chrome.runtime.getManifest();
        await writer.write(JSON.stringify(manifest));
        await writer.close();
        const bytes = data => new TextEncoder().encode(data);
        const data = new Map([['manifest.json', bytes(JSON.stringify({ ...manifest, version: '9.0.0' }))],
          ['icons/rocket-16.png', bytes('sample')]]);
        const backup = await PCG_FOLDER.install(dir, data, manifest.version);
        const original = await dir.getDirectoryHandle(backup);
        await PCG_FOLDER.verify(original, manifest.version);
        await PCG_FOLDER.verify(dir, '9.0.0');
        return true;
      })()`);
      assert.equal(trial, true);
      await call('Target.closeTarget', { targetId: installer.targetId });
      const game = expression => evaluate(sourceSession, expression);
      const click = id => game('document.getElementById("pc-' + id + '").click();true');
      assert.equal(await evaluate(session, 'chrome.alarms.get("pcg-release-check").then(a=>a.periodInMinutes)'), 5);
      await waitRisk('!document.getElementById("pc-release").hidden&&document.getElementById("pc-release").dataset.mode==="log"');
      assert.equal(await game('document.querySelector("#pc-release-title").textContent.startsWith("更新日志")'), true);
      assert.equal(await game('document.querySelector("dialog:modal") === null'), true);
      await click('update-next'); await delay(250);
      assert.equal(await game('document.querySelector("#pc-release-title").textContent'), '插件有新版本');
      await click('update-later'); await delay(100);
      await click('close'); await delay(100);
      await click('launcher'); await delay(200);
      assert.equal(await game('document.querySelector("#pc-release").hidden'), true);
      await click('update-open'); await click('update-check');
      assert.equal(await game('document.querySelector("#pc-update-check").textContent'), '检查中…');
      await delay(550);
      assert.equal(await game('document.querySelector("#pc-update-check").textContent'), '已检查 ✓');
      assert.match(await game('document.querySelector("#pc-update-status").textContent'), /^检查完成/);
      assert.match(await game('document.querySelector(".pc-free-notice").textContent'), /完全免费.*清明上河笑/);
      assert.equal(await game('!document.querySelector("#pc-release img") && document.querySelector("#pc-release-text").textContent.includes("<img")'), true);
      assert.equal(await game('document.querySelector("#pc-release-go").disabled'), false);
      for (const [width, height] of [[1280, 820], [360, 540], [768, 350]]) {
        await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sourceSession);
        await delay(150);
        const layout = await game(`(() => {
          const rect = s => document.querySelector(s).getBoundingClientRect();
          const p = rect('#pc-panel'), d = rect('.pc-update-card');
          return { width: p.width, contained: d.left >= p.left && d.right <= p.right && d.top >= p.top && d.bottom <= p.bottom,
            fits: p.left >= 0 && p.right <= innerWidth && p.top >= 0 && p.bottom <= innerHeight &&
              [...document.querySelectorAll('.pc-update-card,.pc-update-scroll,.pc-update-head')].every(el=>el.clientWidth >= el.scrollWidth) };
        })()`);
        assert.deepEqual(layout, { width: Math.min(560, width - 24), contained: true, fits: true });
      }
      await game('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}));true');
      assert.equal(await game('document.querySelector("#pc-release").hidden && !document.querySelector("#pc-panel").hidden'), true);
      await click('update-open');
      let status = '';
      for (let i = 0; i < 100; i++) { status = await evaluate(sourceSession, 'document.getElementById("pc-update-status").textContent'); if (status.includes('9.0.0')) break; await delay(100); }
      assert.match(status, /发现新版 9.0.0/);
      assert.equal(await evaluate(sourceSession, 'document.getElementById("pc-update-download").href'), 'https://github.com/NaviS1mple0126/pokecatch-rocket-radar/releases/tag/v9.0.0');
      assert.equal(await evaluate(sourceSession, 'localStorage.getItem("gachamon-save-v1")'), fixture);
      assert.deepEqual(requests.filter(r => !['/', '/favicon.ico'].includes(r)), []);
      // 通过真实点击传递来源标签。只在浏览器临时目录内替换测试版本。
      await call('Emulation.clearDeviceMetricsOverride', {}, sourceSession);
      await call('Target.activateTarget', { targetId: source });
      await delay(350);
      const point = await game(`(() => {
        const button = document.getElementById('pc-release-go');
        button.scrollIntoView({ block: 'center' });
        const r = button.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      })()`);
      for (const type of ['mousePressed', 'mouseReleased']) {
        await call('Input.dispatchMouseEvent', { ...point, type, button: 'left', clickCount: 1 }, sourceSession);
      }
      await delay(900);
      const installPage = (await call('Target.getTargets')).targetInfos.find(t => t.url.endsWith('/installer.html'));
      assert.ok(installPage, '未从更新面板进入安装页');
      const page = await attach(installPage.targetId);
      const setup = await evaluate(page, `(async () => {
        const directory = await navigator.storage.getDirectory();
        const writer = await (await directory.getFileHandle('manifest.json')).createWritable();
        await writer.write(JSON.stringify(chrome.runtime.getManifest()));
        await writer.close();
        selected(directory);
        folder.download = async (release, version, report) => {
          report('download', 50, 100);
          return new Map([['manifest.json', new TextEncoder().encode(JSON.stringify({
            ...chrome.runtime.getManifest(), version: release.version
          }))]]);
        };
        return [source?.version, location.hash];
      })()`);
      assert.deepEqual(setup, ['9.0.0', '']);
      const loads = requests.filter(url => url === '/').length;
      fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, version: '9.0.0' }), 'utf8');
      await evaluate(page, 'void install(false)');
      await delay(350);
      assert.deepEqual(await evaluate(page, '[byId("progress").value,byId("stage").textContent]'), [100, '安装完成']);
      for (let i = 0; i < 100 && requests.filter(url => url === '/').length === loads; i++) await delay(100);
      await delay(800);
      assert.equal(requests.filter(url => url === '/').length, loads + 1, '更新后应只刷新一次游戏页');
      assert.equal(await game('performance.getEntriesByType("navigation")[0].type'), 'reload');
      assert.equal(await game('!!document.getElementById("pc-launcher")'), true);
      assert.equal(await game('localStorage.getItem("gachamon-save-v1")'), fixture);
      await call('Browser.close'); console.log('手机 ZIP 实际下载、窄屏、更新提醒、目录安装、扩展重载与游戏页单次刷新验证通过。'); return;
    }
    if (berriesOnly) {
      await require('./berry-browser-smoke.cjs')({call,evaluate,sourceSession,source,extension,origin,requests,delay,
        setReturningFromOffline:()=>{returningFromOffline=true;}});
      return;
    }
    assert.equal(await evaluate(sourceSession, 'localStorage.getItem("gachamon-save-v1")'), fixture);
    await evaluate(sourceSession, 'document.getElementById("pc-offline-open").click();true');
    let uiTarget, popupTarget;
    for (let i = 0; i < 100; i++) {
      const targets = (await call('Target.getTargets')).targetInfos;
      uiTarget = targets.find(t => /chrome-extension:.*\/offline.html$/.test(t.url));
      popupTarget = targets.find(t => t.type === 'page' && t.openerId === source && (t.url === 'about:blank' || t.url.startsWith('blob:')));
      if (uiTarget) break;
      await delay(100);
    }
    if (!uiTarget) { console.log('TARGETS', (await call('Target.getTargets')).targetInfos.map(t => ({ type: t.type, url: t.url }))); throw new Error('独立观察窗或扩展界面未装载'); }
    assert.ok(popupTarget, '观察窗必须独立于游戏页');
    if (fallback) assert.ok(popupTarget.url.startsWith('blob:' + origin + '/'), '应切换到同源备用文档');
    const ui = await attach(uiTarget.targetId); await call('Runtime.enable', {}, ui); await call('Log.enable', {}, ui);
    await evaluate(ui, 'window.__probe=[];addEventListener("message",e=>__probe.push({type:e.data?.type,origin:e.origin,detail:e.data?.detail,diagnostic:e.data?.diagnostic,result:e.data?.result}));true');
    let status = '';
    for (let i = 0; i < 120; i++) {
      status = await evaluate(ui, 'document.getElementById("status")?.textContent');
      if (/规则已准备/.test(status)) break;
      if (/失败|已变化|拒绝/.test(status)) throw new Error(status);
      await delay(100);
    }
    console.log('PREPARED', status); assert.match(status, /规则已准备/);
    const windowNote = await evaluate(ui, 'document.getElementById("window-note").textContent');
    assert.match(windowNote, /自动恢复并前置一次/);
    const windowRecord = await evaluate(ui, 'chrome.storage.session.get(null).then(data=>Object.entries(data).find(([key])=>key.startsWith("pcg.offlineWindow.v1."))?.[1])');
    assert.ok(windowRecord, '必须登记浏览器提供的观察窗与来源关系');
    if (targetScenario) {
      assert.match(await evaluate(ui, 'document.getElementById("target").textContent'), /焰白酋雷姆/);
      assert.match(await evaluate(ui, 'document.getElementById("target").textContent'), targetScenario === 'capture' ? /异色捕获阶段/ : /异色挑战阶段/);
    }
    const observed = await attach(popupTarget.targetId);
    await evaluate(sourceSession, 'document.getElementById("pc-offline-open").click();true');
    assert.equal((await call('Target.getTargets')).targetInfos.filter(t => t.type === 'page' && t.openerId === source).length, 1);
    assert.equal(await evaluate(observed, 'document.querySelectorAll("#pcg-offline-frame").length'), 1);
    assert.equal(await evaluate(observed, 'document.querySelector("#pcg-offline-frame")?.getBoundingClientRect().height > 0'), true);
    assert.equal(await evaluate(sourceSession, 'localStorage.getItem("gachamon-save-v1")'), fixture);
    await evaluate(ui, 'chrome.windows.update(' + windowRecord.windowId + ',{state:"minimized"})');
    await call('Target.activateTarget', { targetId: source });
    // 离线估算前的游戏HUD可请求已知视觉资源；关掉来源后模拟器仍必须遵循原请求白名单。
    sourceHudImages = false; await call('Target.closeTarget', { targetId: source });
    let restored;
    for (let i = 0; i < 50; i++) {
      restored = await evaluate(ui, 'chrome.windows.get(' + windowRecord.windowId + ')');
      if (restored.state === 'normal' && restored.focused) break;
      await delay(100);
    }
    assert.equal(restored.state, 'normal', '来源关闭后应恢复最小化预测窗');
    assert.equal(restored.focused, true, '来源关闭后应前置预测窗');
    assert.equal(await evaluate(ui, 'chrome.storage.session.get(null).then(data=>Object.entries(data).some(([key,entry])=>key.startsWith("pcg.offlineWindow.v1.")&&entry.windowId==='+windowRecord.windowId+'&&entry.sourceId===null))'), true, '预测窗仍存活时保留互斥登记，但不再关联已关闭来源');
    await evaluate(ui, 'chrome.windows.update(' + windowRecord.windowId + ',{state:"minimized"})');
    await delay(1200);
    assert.equal(await evaluate(ui, 'chrome.windows.get(' + windowRecord.windowId + ').then(win=>win.state)'), 'minimized', '恢复一次后用户主动最小化不应被抢回');
    await evaluate(ui, 'chrome.windows.update(' + windowRecord.windowId + ',{state:"normal",focused:true})');
    console.log('WINDOW 最小化后关来源恢复、前置一次及主动最小化保留通过。');
    let parallel = false;
    for (let i = 0; i < 1800; i++) {
      status = await evaluate(ui, 'document.getElementById("status")?.textContent');
      parallel ||= await evaluate(ui, 'document.querySelectorAll("#sandbox-host iframe").length === 2');
      if (/完成|已停止|超时/.test(status)) break;
      if (i % 100 === 0) console.log('PROGRESS', status);
      await delay(100);
    }
    console.log('RESULT', status, await evaluate(ui, 'document.getElementById("meta").textContent'));
    if (!/估算完成/.test(status)) console.log('DIAGNOSTIC', await evaluate(ui, '__probe.find(p=>p.type==="pcg-smoke-diagnostic")?.diagnostic'));
    if (!/估算完成/.test(status)) {
      console.log('PROBE', await evaluate(ui, '__probe.slice(-5)'));
      console.log('HOST', await evaluate(ui, 'document.getElementById("sandbox-host").innerHTML'));
      const tree = await call('Page.getFrameTree', {}, ui); console.log('TREE', JSON.stringify(tree));
      for (const child of tree.frameTree.childFrames || []) {
        const world = await call('Page.createIsolatedWorld', { frameId: child.frame.id, worldName: 'smoke-read' }, ui);
        console.log('LOCALFRAME', await call('Runtime.evaluate', { contextId: world.executionContextId,
          expression: '[location.href,document.readyState,document.body.innerHTML.slice(0,200),performance.getEntriesByType("resource").map(e=>e.name)]', returnByValue: true }, ui));
      }
      const targets = (await call('Target.getTargets')).targetInfos;
      console.log('CHILDREN', targets.map(t => ({ id: t.targetId, type: t.type, url: t.url })));
      for (const target of targets.filter(t => /sandbox\/offline.html/.test(t.url))) {
        const session = await attach(target.targetId); await call('Log.enable', {}, session); await call('Runtime.enable', {}, session);
        console.log('SANDBOX', await evaluate(session, '[location.href,document.readyState,typeof chrome,document.body.innerHTML.slice(0,200),performance.getEntriesByType("resource").map(e=>e.name)]'));
      }
    }
    if (popupTarget) { const popup = await attach(popupTarget.targetId); assert.equal(await evaluate(popup, 'localStorage.getItem("gachamon-save-v1")'), fixture); }
    console.log('ERRORS', errors.slice(0, 8)); console.log('REQUESTS', requests.filter(r => r !== '/favicon.ico'));
    assert.match(status, /估算完成/);
    if (!process.argv.includes('--allow-sequential')) assert.equal(parallel, true, '两份离线样本应同时运行');
    assert.match(await evaluate(ui, 'document.getElementById("meta").textContent'), targetScenario
      ? /· \d+～\d+ 场胜利/ : /· [1-9]\d*～[1-9]\d* 场战斗/);
    const first = await evaluate(ui, '__probe.findLast(p=>p.type==="pcg-sim-result")?.result');
    assert.ok(first.steps > 0 && (first.battles > 0 || first.defeats > 0 || targetScenario === 'capture'));
    if (targetScenario) {
      const samples = await evaluate(ui, '__probe.filter(p=>p.type==="pcg-sim-result").map(p=>p.result)');
      assert.equal(samples.length, 2);
      for (const sample of samples) {
        assert.equal(sample.target.target.id, 64602);
        assert.equal(sample.target.matches, true);
        assert.ok(targetScenario === 'challenge' ? ['left', 'stageChanged'].includes(sample.target.status)
          : ['active', 'captured'].includes(sample.target.status), JSON.stringify(sample.target));
      }
      assert.equal(await evaluate(ui, 'document.querySelectorAll("#target li").length'), 2);
      const targetText = await evaluate(ui, 'document.getElementById("target").textContent');
      assert.match(targetText, targetScenario === 'challenge' ? /退出挑战区域|目标阶段已变化/ : /仍在目标区域|目标捕获成功/);
      if (targetScenario === 'challenge') assert.equal(await evaluate(ui,
        'document.getElementById("results").textContent.includes("之后手动重进")'), false);
      await call('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 1, mobile: false }, observed);
      assert.equal(await evaluate(ui, 'document.documentElement.scrollWidth<=innerWidth'), true);
      const image = await call('Page.captureScreenshot', { format: 'png' }, observed);
      fs.writeFileSync(path.join(temp, 'target-' + targetScenario + '.png'), Buffer.from(image.data, 'base64'));
      assert.deepEqual(requests.filter(r => !['/', '/boot.js', '/favicon.ico'].includes(r) && !resources.has(r)), []);
      await call('Browser.close');
      console.log('异色焰白原生离线阶段与目标状态验证通过：' + targetScenario); return;
    }
    const beforeRetry = await evaluate(ui, '__probe.filter(p=>p.type==="pcg-sim-result").length');
    await evaluate(ui, 'document.getElementById("fast").checked=false;document.getElementById("retry").click();true');
    for (let i = 0; i < 1800; i++) {
      if (await evaluate(ui, '__probe.filter(p=>p.type==="pcg-sim-result").length') >= beforeRetry + 2) break;
      await delay(100);
    }
    const second = await evaluate(ui, '__probe.findLast(p=>p.type==="pcg-sim-result")?.result');
    assert.ok(second.done);
    const allSamples = await evaluate(ui, '__probe.filter(p=>p.type==="pcg-sim-result").map(p=>p.result)');
    assert.equal(allSamples.length, beforeRetry + 2);
    assert.ok(allSamples.every(s => s.steps > 0 && s.battles > 0 && s.elapsed > 0 && s.elapsed <= s.duration));
    console.log('SAMPLES', allSamples.map(s => ({ steps: s.steps, battles: s.battles, captures: s.captures })));
    if (popupTarget) {
      const popup = await attach(popupTarget.targetId);
      for (const [width, height] of [[520, 760], [360, 640], [520, 400]]) {
        await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, popup);
        await delay(80);
        assert.equal(await evaluate(ui, 'document.documentElement.scrollWidth<=innerWidth'), true, '独立窗横向溢出');
        const accessible = await evaluate(ui, `(() => {
          const extra = document.createElement('div');
          extra.style.height = '1500px'; document.querySelector('main').appendChild(extra);
          try {
            const visible = () => ['retry', 'stop'].every(id => {
              const button = document.getElementById(id), r = button.getBoundingClientRect();
              const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
              return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth &&
                (hit === button || button.contains(hit));
            });
            scrollTo(0, 0); const atTop = visible();
            scrollTo(0, document.documentElement.scrollHeight); const atBottom = visible();
            return { atTop, atBottom, pageScroll: scrollY > 0 };
          } finally { extra.remove(); scrollTo(0, 0); }
        })()`);
        assert.deepEqual(accessible, { atTop: true, atBottom: true, pageScroll: true }, '独立窗操作栏在矮屏和长结果中可触达 ' + width + 'x' + height);
        const theme = await evaluate(ui, `(() => {
          const style = getComputedStyle(document.documentElement);
          return { scheme: style.colorScheme, bg: style.backgroundColor,
            primary: getComputedStyle(document.getElementById('retry')).color,
            gradient: getComputedStyle(document.getElementById('retry')).backgroundImage.includes('gradient'),
            focus: style.getPropertyValue('--pc-focus').trim() };
        })()`);
        assert.deepEqual(theme, { scheme: 'dark', bg: 'rgb(17, 17, 22)', primary: 'rgb(255, 255, 255)',
          gradient: true, focus: '#ffb0bc' }, '独立窗黑红主题 ' + width + 'x' + height);
      }
      const png = await call('Page.captureScreenshot', { format: 'png' }, popup);
      fs.writeFileSync(path.join(temp, 'offline-short.png'), Buffer.from(png.data, 'base64'));
      assert.equal(await evaluate(popup, 'localStorage.getItem("gachamon-save-v1")'), fixture);
    }
    assert.deepEqual(requests.filter(r => r !== '/' && r !== '/boot.js' && r !== '/favicon.ico' && !resources.has(r)), [], '模拟器发出了额外请求');
    await call('Browser.close');
    console.log('独立窗关原标签后存活、真实键不变与沙盒模拟冒烟通过。');
  } finally { socket?.close(); browser.kill(); server.close(); console.log('隔离测试目录：' + temp); }
}
main().catch(error => { console.error(error.stack); process.exitCode = 1; });
