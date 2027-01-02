"""实际 Chromium 渲染/交互回归；使用合成存档、项目 UI 与原生沙盒，不加载真实玩家账号。
参数：基线源码目录、原包路径、Chromium 可执行路径、截图目录。依赖 Playwright Python。
"""
import hashlib, http.server, json, pathlib, sys, threading
from playwright.sync_api import sync_playwright
before, native, chrome, output = (pathlib.Path(x).resolve() for x in sys.argv[1:5])
locked='--locked' in sys.argv
base=pathlib.Path(__file__).resolve().parents[1]
output.mkdir(parents=True,exist_ok=True)
sha=hashlib.sha256(native.read_bytes()).hexdigest()
assert sha=='95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336'
now=1798700400000
def mon(id,uid,level,rank=0):
 return dict(id=id,uid=uid,level=level,rank=rank,xp=0,reg='kanto',caughtAt=now-86400000)
s=dict(v=2,trainer=dict(id=42,since=1700000000,name='synthetic'),lastTick=now,team=[],road=[],items={},dex={},seen={},money=1000,stats={},mons=[dict(mon(385,'j',100,4),shiny=True),mon(385,'ordinary',100,5),mon(11,'q',10),mon(16,'q2',1)],adv=dict(badges=['Maître'],unlocked=100,chapter=0,node=0,nodes=[],gifts={'starter':True},paused=False,loops=[],layout=6),pension=dict(pts=50000,tick=now,eggs=[],prep={'wishes':27},mons=[dict(mon=mon(i,'train'+str(i),lv),candy=0) for i,lv in zip([1,4,7,25],[20,51,80,1])]+[dict(mon=mon(494,'v',100),sup=1,at=1,candy=0)]))
if locked:
 s['pension']['mons'][-1]['at']=now-30*60000
 s['pension']['mons'].insert(-1,dict(mon=mon(531,'held',100,4),sup=1,at=now-315*60000,candy=0))
page_script=r"""
const FIXTURE_SHA=SHA_LITERAL;const s=SAVE, gameTime=s.lastTick;window.readerCount=0;window.taskCount=0;window.testSave=s;window.liveTraining=s.pension.mons.filter(r=>!r.sup).map(r=>({...r.mon}));
window.PCG_SAVE={raw:()=>JSON.stringify(s),read:()=>s,parse:JSON.parse};
const names={1:'妙蛙种子',4:'小火龙',7:'杰尼龟',25:'皮卡丘',385:'基拉祈',494:'比克提尼',11:'铁甲蛹'};
// 使用真实插件精灵命名与原生缩略图组件。
window.PCG_NATIVE_NAVIGATION={nurseryStatus:()=>({scope:'1700000000:42|all',complete:true,lost:false,clockSure:true,gameTime,nurseryRuleBuild:FIXTURE_SHA,supportSlots:2,supportCount:s.pension.mons.filter(r=>r.sup).length,residents:window.liveTraining})};
window.PCG_RAID_POOL={identity:()=>'/bundle/app.'+FIXTURE_SHA.slice(0,10)+'.js|'+FIXTURE_SHA,openReader(raw){
 window.readerCount++;const iframe=document.createElement('iframe');iframe.hidden=true;iframe.src=location.pathname+'/sandbox/raidlab.html';document.body.append(iframe);
 const ch=new MessageChannel(),id=crypto.randomUUID(),pending=new Map();let ix=0;
 const req=(name,args,more={})=>new Promise((resolve,reject)=>{const i=++ix;pending.set(i,{resolve,reject});ch.port1.postMessage({token:id,id:i,name,args,...more});});
 const ready=new Promise((resolve,reject)=>{ch.port1.onmessage=async({data})=>{
  try{if(data.ready){const source=await(await fetch('/app.js')).text();await req('init',{}, {source,save:raw});resolve([{task:(name,args,save)=>{taskCount++;return req(name,args,{save});}}]);}
  else{const p=pending.get(data.id);if(p){pending.delete(data.id);if(data.result?.variants)window.lastModel=data.result;data.error?p.reject(Error(data.error)):p.resolve(data.result);}}}catch(e){reject(e);}};
  iframe.onload=()=>iframe.contentWindow.postMessage({type:'pcg-raid-connect',token:id},location.origin,[ch.port2]);});
 return {ready,close(){iframe.remove();ch.port1.close();}};
}};
document.getElementById('pc-growth-nursery-body').innerHTML=PCG_NURSERY_MONITOR.markup();
const $=id=>document.getElementById(id);const vis=PCG_NURSERY_MONITOR.render({kind:'ready',residents:s.pension.mons.filter(r=>!r.sup).map(r=>r.mon),eggs:[],incubator:4,slots:4,supportCount:1,supportSlots:2,clock:true});$('pc-nursery-body').innerHTML=vis;
for(const id of ['pc-nursery-task-list','pc-nursery-task-edit'])if($(id))$(id).hidden=true;
window.execCalls=[];window.autoCalls=[];window.strategyContext={ready:true,idle:true,active:false,mode:'auto',supportAuto:{enabled:false,locked:[]},trainingTargets:[{uid:'train7',target:100},{uid:'train25',target:100},{uid:'q',target:100},{uid:'q2',target:100}],parentUids:['train4']};
window.testBinding=window.PCG_NURSERY_SUPPORT_UI?.bind($,()=>strategyContext.trainingTargets.map(q=>q.uid),{context:()=>strategyContext,setAuto:async(account,next)=>{if(account!=='1700000000:42|all')throw Error('账号不符');autoCalls.push(structuredClone(next));strategyContext.supportAuto=structuredClone(next);return {ok:true,reason:'配置已保存'};},executor:{inspect:async()=>null,reconcile:async()=>null,arrange:async payload=>{execCalls.push(payload);return {ok:true,completed:[]};}}});
window.taskUI=PCG_NURSERY_TASK_UI.bind($,{guard:()=>({offlineIdle:true,trackingIdle:true,operationIdle:false}),lock:()=>false,unlock(){}});
""".replace('SAVE',json.dumps(s,ensure_ascii=False),1).replace('SHA_LITERAL',json.dumps(sha),1)
class Handler(http.server.BaseHTTPRequestHandler):
 def do_GET(self):
  p=self.path.split('?')[0]
  if p in ('/before','/after'):
   stage=p[1:];root=before if stage=='before' else base
   # 使用每一版自己的依赖顺序，不能让基线使用候选策略计算模块。
   manifest=json.loads((root/'manifest.json').read_text(encoding='utf-8'))
   order=next(c['js'] for c in manifest['content_scripts'] if 'nursery-monitor.js' in c.get('js',[]))
   needed={'data.js','encounter-data.js','form-display.js','wishlist.js','nursery-targets.js','nursery-feed.js','nursery-cycle.js','nursery-resume.js','nursery-executor.js','nursery-wishlist-ui.js','nursery-task-ui.js','nursery-strategy-session.js','nursery-strategy-plan.js','nursery-strategy-executor.js','nursery-support-ui.js','nursery-monitor.js'}
   scripts=[f for f in order if f in needed]
   assert {'nursery-task-ui.js','nursery-support-ui.js','nursery-monitor.js','nursery-targets.js','nursery-feed.js'}.issubset(scripts),scripts
   assert all((root/f).is_file() for f in scripts),scripts
   styles=''.join('<link rel="stylesheet" href="/'+stage+'/'+x+'">' for x in ['hud.css','nursery.css'])
   code=''.join('<script src="/'+stage+'/'+x+'"></script>' for x in scripts)
   data=f'''<!doctype html><html lang="zh-CN"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">{styles}<style>html,body{{margin:0;background:#11151d}}#pc-hud{{position:relative;inset:auto;width:100%;height:auto;background:#171c27;color:#eee;font:14px system-ui;box-sizing:border-box;padding:8px}}#pc-hud header{{font-size:16px;padding:8px;border-bottom:2px solid #b02348;margin-bottom:8px}}#pc-hud header small{{display:block;font-size:11px;color:#aaa}}*{{box-sizing:border-box}}</style><div id="pc-hud"><header>火箭队　养成基地 › 培育屋<small>合成存档 · 原包隔离验证</small></header><div id="pc-growth-nursery-body"></div></div>{code}<script>{page_script}</script></html>'''.encode()
   kind='text/html; charset=utf-8'
  elif p=='/app.js':data=native.read_bytes();kind='text/javascript'
  elif p.startswith('/assets/'):
   # 截图用已下载的公开游戏素材；缺图走插件自带精灵球后备。
   asset=output.parent/'assets'/p.removeprefix('/assets/')
   if not asset.is_file():self.send_error(404);return
   data=asset.read_bytes();kind='image/png'
  elif any(p.startswith(k) for k in ['/before/','/after/']):
   stage,tail=p.strip('/').split('/',1);root=before if stage=='before' else base;f=(root/tail).resolve()
   if root not in f.parents or not f.is_file():self.send_error(404);return
   data=f.read_bytes();kind={'.css':'text/css','.html':'text/html','.js':'text/javascript'}.get(f.suffix,'application/octet-stream')
  else:self.send_error(404);return
  self.send_response(200);self.send_header('Content-Type',kind);self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
 def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 browser=pw.chromium.launch(headless=True,executable_path=str(chrome),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-zygote'])
 evidence=[]
 for w in [390,560]:
  for stage in ['before','after']:
   page=browser.new_page(viewport={'width':w,'height':820});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(f'http://127.0.0.1:{server.server_port}/{stage}');page.locator('#pc-nursery-task-start').wait_for(timeout=20000)
   assert page.evaluate("PCG_RAID_POOL.identity().split('|').pop()===PCG_NATIVE_NAVIGATION.nurseryStatus().nurseryRuleBuild")
   assert page.evaluate('PCG_NATIVE_NAVIGATION.nurseryStatus().nurseryRuleBuild')==sha
   page.screenshot(path=str(output/f'{stage}-home-{w}.png'),full_page=True)
   entry=page.locator('#pc-nursery-task-support-open');dedicated=entry.count()>0
   (entry if dedicated else page.locator('#pc-support-preview > summary')).click()
   if dedicated:assert page.locator('#pc-nursery-task-home').is_hidden()
   assert page.evaluate('readerCount===0 && taskCount===0 && execCalls.length===0')
   page.wait_for_function("document.querySelector('#pc-support-candidate').value==='j'")
   strategy=page.locator('#pc-support-strategy-tab');forecast=page.locator('#pc-support-forecast-tab')
   strategy_present=strategy.count()>0
   if stage=='after':assert strategy_present
   if strategy_present:
    strategy.click()
    assert strategy.get_attribute('aria-selected')=='true'
    toggle=page.locator('#pc-support-auto-toggle')
    if stage=='after':assert toggle.count()>0
    if toggle.count():
     assert toggle.get_attribute('aria-checked')=='false'
     toggle.click()
     page.wait_for_function("document.querySelector('#pc-support-auto-toggle').getAttribute('aria-checked')==='true'&&autoCalls.length===1")
     lock=page.locator('#pc-support-auto-locks [data-auto-lock="v"]')
     lock.click();page.wait_for_function("strategyContext.supportAuto.locked.includes('v')&&autoCalls.length===2")
     assert lock.get_attribute('aria-pressed')=='true'
     aware=page.locator('#pc-support-egg-aware');expected=2
     if aware.count():
      assert aware.get_attribute('aria-checked')=='false'
      aware.click()
      page.wait_for_function("strategyContext.supportAuto.eggAware===true&&document.querySelector('#pc-support-egg-aware').getAttribute('aria-checked')==='true'")
      assert page.evaluate('autoCalls.length===3')
      expected+=1
     page.screenshot(path=str(output/f'{stage}-auto-enabled-{w}.png'),full_page=True)
     toggle.click()
     page.wait_for_function("document.querySelector('#pc-support-auto-toggle').getAttribute('aria-checked')==='false'&&autoCalls.length==="+str(expected+1))
     assert page.evaluate('readerCount===0 && taskCount===0 && execCalls.length===0')
     # 同页外部配置刷新到 UI，只重绘已保存授权；等待实际状态变化而非固定等待。
     page.evaluate("strategyContext.supportAuto={enabled:true,locked:[]}")
     page.wait_for_function("""()=>{testBinding.pulse();return document.querySelector('#pc-support-auto-toggle').getAttribute('aria-checked')==='true'}""")
     assert lock.get_attribute('aria-pressed')=='false'
     page.evaluate("strategyContext.supportAuto={enabled:false,locked:[]}")
     page.wait_for_function("""()=>{testBinding.pulse();return document.querySelector('#pc-support-auto-toggle').getAttribute('aria-checked')==='false'}""")
     assert page.evaluate('autoCalls.length')==expected+1
   page.locator('#pc-support-refresh').click()
   if strategy_present:
    page.locator('.pc-support-next-prize').wait_for(timeout=60000)
    assert page.evaluate('readerCount===1 && taskCount===1 && execCalls.length===0')
    assert strategy.get_attribute('aria-selected')=='true'
    assert page.locator('.pc-support-plan-rows').count()==1
    assert '保留' in page.locator('.pc-support-plan-rows').inner_text()
    if locked:
     assert page.get_by_text('需等待原生留置结束',exact=True).count()==1
     assert page.locator('[data-support-action="prepare"]').count()==0
     page.screenshot(path=str(output/f'{stage}-locked-{w}.png'),full_page=True)
    else:
     page.get_by_role('button',name='最大等级收益').click()
     page.screenshot(path=str(output/f'{stage}-strategy-{w}.png'),full_page=True)
     assert page.evaluate('readerCount===1 && taskCount===1 && execCalls.length===0')
     assert '安排入驻' in page.locator('.pc-support-plan-rows').inner_text()
     focus=page.evaluate("""()=>{const e=document.querySelector('#pc-support-search');e.value='385';e.focus();e.setSelectionRange(1,2);
      return [document.activeElement.id,e.value,e.selectionStart,e.selectionEnd]}""")
     page.evaluate('liveTraining[0].level=40')
     page.wait_for_function("""()=>{testBinding.pulse();return document.querySelector('.pc-support-plan-rows').innerText.includes('Lv.40')}""")
     assert page.evaluate("""()=>{const e=document.querySelector('#pc-support-search');return [document.activeElement.id,e.value,e.selectionStart,e.selectionEnd]}""")==focus
     assert page.evaluate('readerCount===1 && taskCount===1 && execCalls.length===0')
     # 核对是预览，不是执行；切换标签必须取消旧确认，并复用原查询。
     page.get_by_role('button',name='核对并安排').click()
     page.get_by_role('button',name='确认安排').wait_for()
     assert page.evaluate('execCalls.length===0')
    forecast.click()
    assert page.locator('#pc-support-horizon').is_visible()
    if toggle.count():assert page.locator('#pc-support-auto-box').is_hidden()
   else:
    # 旧版确实没有策略页时，仍执行对应的完整预测回归；显式记录能力不存在，不伪称策略已验。
    page.get_by_text('下次祈愿后，当前训练位全部达到 Lv.100').first.wait_for(timeout=60000)
    if locked:assert '45 分钟' in page.locator('#pc-support-result').inner_text()
   page.get_by_text('查看全部 20 次奖励',exact=True).first.click()
   assert page.locator('.pc-support-calendar-list').first.locator(':scope > div').count()==20
   assert page.evaluate('readerCount===1 && taskCount===1 && execCalls.length===0')
   page.screenshot(path=str(output/f'{stage}-forecast-{w}.png'),full_page=True)
   if strategy_present:
    strategy.click()
    assert page.evaluate('readerCount===1 && taskCount===1 && execCalls.length===0')
    assert page.locator('[data-support-action="confirm"]').count()==0
    if locked:
     assert page.get_by_text('需等待原生留置结束',exact=True).count()==1
     assert page.locator('[data-support-action="prepare"]').count()==0
    else:
     page.get_by_role('button',name='核对并安排').click()
     assert page.evaluate('execCalls.length===0')
     page.get_by_role('button',name='确认安排').wait_for()
     page.locator('[data-support-action="cancel"]').click()
     assert page.evaluate('execCalls.length===0')
     page.get_by_role('button',name='核对并安排').click()
     page.get_by_role('button',name='确认安排').wait_for()
     page.screenshot(path=str(output/f'{stage}-confirm-{w}.png'),full_page=True)
     page.get_by_role('button',name='确认安排').click()
     page.get_by_text('安排已核实完成。',exact=False).wait_for()
     assert page.evaluate('execCalls.length===1 && execCalls[0].supports.includes("j") && execCalls[0].guests.includes("train1") && execCalls[0].guests.includes("train4")')
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
   if dedicated:
    page.locator('#pc-nursery-task-support-back').click()
    assert page.locator('#pc-nursery-task-home').is_visible()
    assert page.locator('#pc-nursery-task-support').is_hidden()
   else:
    page.locator('#pc-support-preview > summary').click()
    assert page.locator('#pc-support-preview').evaluate('(el)=>!el.open')
   assert page.evaluate('readerCount===1 && taskCount===1')
   assert not errors,errors
   evidence.append({'stage':stage,'width':w,'locked':locked,'strategyAvailable':strategy_present,'forecastRows':20,'queries':1,'nativeExecutionStubCalls':page.evaluate('execCalls.length'),'tabSwitchRequery':False})
   page.close()
 print(json.dumps({'browser':browser.version,'sha':sha,'baseline':str(before),'cases':evidence,'realAccount':False,'strategySource':'各版本自己的原生只读沙盒','execution':'UI明确确认调用桩；原生执行由独立脚本验证'},ensure_ascii=False))
 browser.close()
server.shutdown()
