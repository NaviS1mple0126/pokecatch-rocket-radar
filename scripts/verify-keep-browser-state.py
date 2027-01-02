"""真实 Chrome 的网络断开/恢复、同标签刷新与限流、后台可见性和音频调度。
仅本机 HTTP 合成游戏夹具；原生 Game/Cloud/TabLock 是替身，保活模块为正式代码。
Windows CI: python scripts/verify-keep-browser-state.py --chrome <chrome.exe> --headed --require-hidden --audio-seconds 30
Linux headless shell 可运行网络/刷新证据；必须标出实际 hidden 与音频能力不足。
"""
import argparse
import http.server
import json
import pathlib
import threading
import time
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--chrome',required=True)
parser.add_argument('--headed',action='store_true')
parser.add_argument('--require-hidden',action='store_true')
parser.add_argument('--audio-seconds',type=int,default=8)
parser.add_argument('--wall-reconnect',action='store_true')
parser.add_argument('--bfcache',action='store_true',help='尝试真实历史返回缓存，未获得则报告未验证')
args=parser.parse_args()
root=pathlib.Path(__file__).resolve().parents[1]
native=(root/'keep-alive-native.js').read_text()
client=(root/'keep-alive.js').read_text()
fixture=r"""
const save={trainer:{id:1,since:2},adv:{chapter:0,node:1},lastTick:10,wildN:1,bossN:2,stats:{throws:5},mons:[],items:{}};
window.synthetic={guard:true,cloud:'error',sleep:+(localStorage.fixtureSleep||120000),build:'a'.repeat(64)};
window.wallNow=Date.now.bind(Date);window.clock=+(sessionStorage.getItem('fixtureClock')||100000);Date.now=()=>clock;
window.log=(x)=>{const r=JSON.parse(sessionStorage.getItem('fixtureTrace')||'[]');r.push(x);sessionStorage.setItem('fixtureTrace',JSON.stringify(r))};
window.trace=()=>JSON.parse(sessionStorage.getItem('fixtureTrace')||'[]');
log({type:'load',clock});
const prefs={get:async k=>{if(window.bfcacheReadDelay&&k==='pcg.keepAlive.v1')await new Promise(r=>setTimeout(r,window.bfcacheReadDelay));const data=JSON.parse(localStorage.getItem('fixturePrefs')||'{}');return k===null?data:{[k]:data[k]}},set:async v=>{const data=JSON.parse(localStorage.getItem('fixturePrefs')||'{}');localStorage.setItem('fixturePrefs',JSON.stringify({...data,...v}))}};
window.prefs=prefs;
// 此夹具仅把同源真实 storage 事件转换为扩展API同形事件；实际MV3使用 chrome.storage.onChanged。
window.chrome=window.chrome||{};window.chrome.storage={onChanged:{addListener(fn){window.addEventListener('storage',e=>{if(e.key==='fixturePrefs'){
 const before=JSON.parse(e.oldValue||'{}')['pcg.keepAlive.v1'],after=JSON.parse(e.newValue||'{}')['pcg.keepAlive.v1'];
 if(JSON.stringify(before)!==JSON.stringify(after))fn({'pcg.keepAlive.v1':{oldValue:before,newValue:after}},'local');
 }});}}};

window.ns={Game:{S:save,time:()=>clock,save(){log({type:'save',clock});}},TabLock:{mine:()=>true,lost:false},
Cloud:{get saveState(){return synthetic.cloud;},pushNow(){log({type:'retry',clock,online:navigator.onLine});return Promise.resolve(true)}},
App:{current:'adventure',show(to){log({type:'show',clock,to,hidden:document.hidden});this.current=to}},
Perf:{SLEEPS:[120000,300000,0],get:()=>synthetic.sleep,set:(_,v)=>{synthetic.sleep=v;localStorage.fixtureSleep=String(v)}}};
window.PCG_NATIVE_EXECUTION_COMPAT={localReceipt:()=>true};
const n=PCG_KEEP_NATIVE.create({namespace:()=>ns,context:()=>ns.Game.S?{save:ns.Game.S}:null,scope:()=> 'A',ready:()=>true,busy:()=>!synthetic.guard,build:()=>synthetic.build});
window.PCG_NATIVE_NAVIGATION={keep:(command,fields)=>n.action({command,...fields})};
document.getElementById('settings').innerHTML=PCG_KEEP_ALIVE.markup();
window.keepRestoreReady=0;window.controller=PCG_KEEP_ALIVE.bind({get:id=>document.getElementById(id),onReady:()=>{keepRestoreReady++;},guard:()=>synthetic.guard,scope:()=>ns.Game.S?'A':null,storage:prefs});
window.step=async n=>{clock+=n;sessionStorage.setItem('fixtureClock',String(clock));await controller.tick();};
window.mark=type=>trace().filter(x=>x.type===type).length;
window.ticks=[];setInterval(()=>ticks.push(performance.now()),250);
window.visibility=[];document.addEventListener('visibilitychange',()=>visibility.push({hidden:document.hidden,now:performance.now()}));
"""
class Handler(http.server.BaseHTTPRequestHandler):
    heads=0
    def log_message(self,*_): pass
    def do_HEAD(self):
        Handler.heads+=1;self.send_response(200);self.end_headers()
    def do_GET(self):
        html='<html><meta charset=utf-8><div id="app"></div><div id="settings"></div><button id="touch">音频测试</button><script>'+native+'\n'+client+'\n'+fixture+'</script></html>'
        payload=html.encode();self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Content-Length',str(len(payload)));self.end_headers();self.wfile.write(payload)

server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(server.server_port)+'/'
def ready(page): page.wait_for_function("window.controller && !document.querySelector('#pc-keep-reconnect').disabled")
def toggle(page,key,on=True):
    page.locator('#pc-keep-'+key).set_checked(on)
    page.wait_for_function("(x)=>JSON.parse(localStorage.fixturePrefs)['pcg.keepAlive.v1'][x.key]===x.on",arg={'key':key,'on':on})
def step(page,ms=0): page.evaluate("(ms)=>step(ms)",ms)
def mark(page,name):return page.evaluate("(n)=>mark(n)",name)
def reload_after(page,ms):
    with page.expect_navigation(timeout=8000,wait_until='load'):
        try: step(page,ms)
        except Exception as e:
            if 'Execution context was destroyed' not in str(e): raise
    ready(page)
def metrics(cdp):
    return {m['name']:m['value'] for m in cdp.send('Performance.getMetrics')['metrics']}
def intervals(rows):
    d=sorted([b-a for a,b in zip(rows,rows[1:])]);return {'ticks':len(rows),'p50Ms':round(d[len(d)//2],2) if d else None,'p95Ms':round(d[min(len(d)-1,int(len(d)*.95))],2) if d else None}
try:
 with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=args.chrome,headless=not args.headed,ignore_default_args=['--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--mute-audio','--disable-back-forward-cache'],args=['--no-sandbox'])
    bfcache=None
    if args.bfcache:
        # 关闭 resume 影响下一次页面加载，而不是无条件撤销当前页已经许可的任务。
        # 先保存偏好，再加载待缓存页面；真实返回时仍必须保持从启动即暂停的授权。
        bc=browser.new_context();bp=bc.new_page();bp.goto(url+'?setup=1');ready(bp);toggle(bp,'resume',False);toggle(bp,'reconnect',True)
        bp.goto(url+'?bfcache=1');ready(bp)
        before=bp.evaluate("({allowed:PCG_KEEP_ALIVE.taskAllowed(),reconnect:document.getElementById('pc-keep-reconnect').checked,prefs:JSON.parse(localStorage.fixturePrefs)['pcg.keepAlive.v1']})")
        assert before['allowed'] is False and before['reconnect'] is True, before
        bp.evaluate("""window.bfcacheEvents=[];window.bfcacheReadDelay=200;
            const observed=(name,e)=>bfcacheEvents.push({name,persisted:e.persisted,allowed:PCG_KEEP_ALIVE.taskAllowed(),disabled:document.getElementById('pc-keep-reconnect').disabled,ready:keepRestoreReady});
            addEventListener('pagehide',e=>observed('hide',e));addEventListener('pageshow',e=>observed('show',e));""")
        bp.goto(url+'?bfcache=2');ready(bp);toggle(bp,'reconnect',False)
        changed=bp.evaluate("JSON.parse(localStorage.fixturePrefs)['pcg.keepAlive.v1']")
        bp.go_back(wait_until='commit')
        bp.wait_for_url(url+'?bfcache=1');bp.wait_for_function("window.controller && (!Array.isArray(window.bfcacheEvents)||bfcacheEvents.some(e=>e.name==='show'))")
        restored=bp.evaluate("Array.isArray(window.bfcacheEvents) && bfcacheEvents.some(e=>e.name==='show' && e.persisted)")
        if restored:bp.wait_for_function("keepRestoreReady>0")
        ready(bp);bp.wait_for_timeout(300)
        bfcache={'before':before,'changed':changed,'events':bp.evaluate('window.bfcacheEvents||[]'),'pageSameObject':bp.evaluate('Array.isArray(window.bfcacheEvents)'),'resumeTaskAllowed':bp.evaluate('PCG_KEEP_ALIVE.taskAllowed()'),'reconnectChecked':bp.locator('#pc-keep-reconnect').is_checked(),'stored':bp.evaluate("JSON.parse(localStorage.fixturePrefs)['pcg.keepAlive.v1']"),'readComplete':bp.evaluate('keepRestoreReady'),'actualRestored':restored}
        print(json.dumps({'bfcacheObservation':bfcache},ensure_ascii=False),flush=True)
        assert bfcache['resumeTaskAllowed'] is False and bfcache['reconnectChecked'] is False, bfcache
        if restored:
            assert all(e['allowed'] is False and e['disabled'] is True and e['ready']==0 for e in bfcache['events'] if e['persisted']), bfcache
            assert bfcache['stored']['resume'] is False and bfcache['stored']['reconnect'] is False, bfcache
        bc.close()
    wall_reconnect=None
    if args.wall_reconnect:
        wc=browser.new_context();wp=wc.new_page();wp.goto(url);ready(wp);wp.evaluate("Date.now=wallNow");toggle(wp,'reconnect')
        wc.set_offline(True);wp.evaluate("controller.tick()");t0=time.monotonic();time.sleep(1);wc.set_offline(False)
        time.sleep(4);assert mark(wp,'retry')==0, '原生重连早于15秒'
        wp.wait_for_function("mark('retry')===1",timeout=16000)
        elapsed=time.monotonic()-t0
        assert elapsed>=14, '墙钟重连退避早于合理范围'
        wall_reconnect={'firstRetrySeconds':round(elapsed,2),'noRetryAtFiveSeconds':True}
        wc.close()
    c=browser.new_context()
    p=c.new_page();p.goto(url);ready(p)
    toggle(p,'reconnect');toggle(p,'reload')
    other=c.new_page();other.goto(url);ready(other)
    toggle(other,'reconnect',False)
    p.wait_for_function("!document.getElementById('pc-keep-reconnect').checked")
    step(p);step(p,16000);assert mark(p,'retry')==0
    toggle(p,'reconnect');other.wait_for_function("document.getElementById('pc-keep-reconnect').checked");other.close()
    c.set_offline(True)
    assert p.evaluate('navigator.onLine') is False
    before=Handler.heads
    step(p);step(p,181000)
    assert mark(p,'retry')==0 and mark(p,'save')==0 and Handler.heads==before
    c.set_offline(False)
    assert p.evaluate('navigator.onLine') is True
    # Native guard rejects factory/league/active battle, plugin unknown receipt separately blocks reload.
    p.evaluate('ns.Game.S.candy={run:true}')
    step(p,1000)
    assert mark(p,'save')==0 and Handler.heads==before
    p.evaluate("delete ns.Game.S.candy;ns.Game.S.adv.league=true")
    step(p,1000)
    assert mark(p,'save')==0 and Handler.heads==before
    p.evaluate("delete ns.Game.S.adv.league;ns.Game.S.adv.battle={kind:'wild'}")
    step(p,16000)
    assert mark(p,'save')==0 and Handler.heads==before
    p.evaluate("delete ns.Game.S.adv.battle;synthetic.guard=false")
    step(p,1000)
    assert mark(p,'save')==0
    p.evaluate("synthetic.guard=true;prefs.set({'pcg.candy.pending.v1:A':{phase:'sent'}})")
    step(p,1000)
    assert mark(p,'save')==0 and Handler.heads==before
    p.evaluate("prefs.set({'pcg.candy.pending.v1:A':null})")
    reload_after(p,16000)
    assert mark(p,'load')==2 and mark(p,'save')==1 and Handler.heads>before
    # Real same-tab reloads with deterministic 181s intervals, global 30min budget across causes.
    for i in range(2):
        step(p,0);reload_after(p,181000)
        assert mark(p,'load')==3+i and mark(p,'save')==2+i
    step(p,0);heads_before_cap=Handler.heads;step(p,181000)
    assert mark(p,'load')==4 and mark(p,'save')==3 and Handler.heads==heads_before_cap, '限流后仍发原生保存或HTTP探测'
    ledger=p.evaluate("JSON.parse(sessionStorage.getItem('pcg.keepReloads.v1'))")
    assert len(ledger)==3 and all(r[1]=='net' for r in ledger)
    # Window expires with a deterministic clock, not a 30 minute wall-clock claim.
    reload_after(p,31*60000)
    assert mark(p,'load')==5
    # Loading failure is real DOM with unavailable game bridge, use fresh browser tab/ledger.
    b=c.new_page();b.goto(url);ready(b);toggle(b,'retry');toggle(b,'reload',False);toggle(b,'reconnect',False)
    b.evaluate("document.getElementById('app').remove();const x=document.createElement('div');x.id='boot-fail';document.body.appendChild(x);ns.Game.S=null")
    step(b,0);step(b,5000);assert mark(b,'load')==1
    reload_after(b,2000)
    assert mark(b,'load')==2 and b.evaluate("JSON.parse(sessionStorage.getItem('pcg.keepReloads.v1'))[0][1]")== 'boot'
    # Existing native setting is persisted in synthetic native preference (not save).
    # The production extension records ownership separately and restores after actual reload.
    sc=browser.new_context();sp=sc.new_page();sp.goto(url);ready(sp)
    toggle(sp,'active');sp.wait_for_function('synthetic.sleep===0')
    sp.wait_for_function("Object.entries(JSON.parse(localStorage.fixturePrefs)).some(([k,v])=>k.startsWith('pcg.keepNativeSleep.v1:')&&v?.phase==='applied')")
    sp.reload();ready(sp);assert sp.evaluate('synthetic.sleep')==0
    toggle(sp,'active',False);sp.wait_for_function('synthetic.sleep===120000')
    sp.wait_for_function("!Object.entries(JSON.parse(localStorage.fixturePrefs)).some(([k,v])=>k.startsWith('pcg.keepNativeSleep.v1:')&&v!==null)")
    toggle(sp,'active');sp.wait_for_function('synthetic.sleep===0')
    sp.evaluate("ns.Perf.set('sleep',300000)");step(sp,11000)
    sp.wait_for_function("!Object.entries(JSON.parse(localStorage.fixturePrefs)).some(([k,v])=>k.startsWith('pcg.keepNativeSleep.v1:')&&v!==null)")
    toggle(sp,'active',False);assert sp.evaluate('synthetic.sleep')==300000
    toggle(sp,'active');sp.wait_for_function('synthetic.sleep===0')
    sp.evaluate("synthetic.build='b'.repeat(64)")
    toggle(sp,'active',False);sp.wait_for_timeout(300);assert sp.evaluate('synthetic.sleep')==0
    sc.close()
    # Actual browser tab activation: do not alter document.hidden or send synthetic user input.
    v=c.new_page();v.goto(url);ready(v);toggle(v,'retry',False);toggle(v,'visible')
    v.bring_to_front();v.wait_for_timeout(250)
    foreground=v.evaluate("({hidden:document.hidden,focus:document.hasFocus()})")
    w=c.new_page();w.goto(url);ready(w);w.bring_to_front();v.wait_for_timeout(300)
    background=v.evaluate("({hidden:document.hidden,focus:document.hasFocus()})")
    if not background['hidden']:
        step(v);assert v.evaluate('ns.App.current')=='adventure', '仅失焦但真实可见时不应切页'
    if background['hidden']:
        step(v)
        assert v.evaluate('ns.App.current')=='map'
        v.bring_to_front();v.wait_for_function('!document.hidden');step(v)
        assert v.evaluate('ns.App.current')=='adventure'
    # 真正调用浏览器窗口管理接口，仍以浏览器本身的 document.hidden 为证据。
    mini=None
    try:
        v.bring_to_front();cdpwin=c.new_cdp_session(v);win=cdpwin.send('Browser.getWindowForTarget')
        cdpwin.send('Browser.setWindowBounds',{'windowId':win['windowId'],'bounds':{'windowState':'minimized'}})
        v.wait_for_timeout(300);mini=v.evaluate("({hidden:document.hidden,focus:document.hasFocus()})")
        if mini['hidden']:
            step(v);assert v.evaluate('ns.App.current')=='map'
        cdpwin.send('Browser.setWindowBounds',{'windowId':win['windowId'],'bounds':{'windowState':'normal'}})
        v.bring_to_front();v.wait_for_timeout(300)
        if mini['hidden']:
            step(v);assert v.evaluate('ns.App.current')=='adventure'
    except AssertionError:
        raise
    except Exception as e:
        mini={'unsupported':str(e)}
    # Actual WebAudio native context subclass for observation, not a fake audio API.
    v.bring_to_front()
    v.evaluate("""()=>{window.audioStates=[];const Real=window.AudioContext;
      window.AudioContext=class extends Real {constructor(...a){super(...a);audioStates.push(this);}}}""")
    cdp=c.new_cdp_session(v);cdp.send('Performance.enable')
    samples={}
    for on in [False,True]:
        toggle(v,'audio',on);v.locator('#touch').click()
        if on:v.wait_for_function("audioStates.some(a=>a.state==='running')",timeout=8000)
        w.bring_to_front();v.wait_for_timeout(300)
        hidden=v.evaluate('document.hidden')
        v.evaluate('ticks.length=0')
        m0=metrics(cdp);time.sleep(args.audio_seconds);m1=metrics(cdp)
        row=v.evaluate("({ticks:[...ticks],audio:audioStates.map(x=>x.state),visibility:document.visibilityState})")
        samples[str(on)]=dict(intervals(row['ticks']),hidden=hidden,audio=row['audio'],taskDurationSeconds=round(m1.get('TaskDuration',0)-m0.get('TaskDuration',0),5),scriptDurationSeconds=round(m1.get('ScriptDuration',0)-m0.get('ScriptDuration',0),5))
        v.bring_to_front();v.wait_for_timeout(200)
    toggle(w,'audio',False)
    v.wait_for_function("audioStates.every(a=>a.state==='closed')")
    result={'chrome':browser.version,'actualBrowserOffline':True,'actualBrowserOnline':True,'crossTabSettingsSynced':True,'sleepRestoreAfterRealReload':True,'sleepPlayerChangePreserved':True,'sleepOtherBuildRejected':True,'wallReconnect':wall_reconnect,'bfcache':bfcache,'actualHttpHeads':Handler.heads,'sameTabReloads':mark(p,'load')-1,'thirtyMinuteCap':ledger,'clock':'deterministic Date.now for 3/30min, actual browser navigation/HTTP/offline','actualVisibility':{'foreground':foreground,'background':background,'minimized':mini,'changes':v.evaluate('visibility')},'audio':samples,'audioWallSecondsPerSample':args.audio_seconds,'audioClosed':True,'realWindowsMV3':False,'fixture':'local synthetic Game/Cloud with actual production native/client keep modules'}
    result['visibilityChecks']={
        'foregroundVisible':foreground['hidden'] is False,
        'backgroundTabHidden':background['hidden'] is True,
        'minimizedWindowHidden':mini.get('hidden') is True,
        'audioOffHidden':samples['False']['hidden'] is True,
        'audioOnHidden':samples['True']['hidden'] is True,
    }
    result['strictVisibilityPassed']=all(result['visibilityChecks'].values())
    print(json.dumps(result,ensure_ascii=False),flush=True)
    browser.close()
    if args.require_hidden and args.bfcache and not bfcache['actualRestored']:
        raise AssertionError('真实历史缓存恢复未发生，保活与接续验收未通过')
    if args.require_hidden and not result['strictVisibilityPassed']:
        raise AssertionError('真实可见性验收未通过：'+str(result['visibilityChecks']))
finally:
 server.shutdown()
