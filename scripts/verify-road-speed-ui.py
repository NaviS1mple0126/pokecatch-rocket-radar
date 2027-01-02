"""实 Chromium、正式路闪界面和控制器；合成普通战斗、偏好与存储，不访问玩家存档。"""
import json, pathlib, sys
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parents[1]
entry = "http://localhost/road-speed-fixture"
modules = ["encounter-data.js", "road-shiny.js", "berries.js", "hud-ui.js", "hud-shell.js", "road-preferences.js", "padding-strategy.js",
           "padding-speed-native.js", "padding-speed-learning.js", "padding-ui.js"]
setup = """async () => {
 const host=document.createElement('div');host.id='pc-hud';host.innerHTML=PCG_HUD_UI.markup;document.body.append(host);
 const $=id=>document.getElementById(id),check=$('pc-padding-speed-learning');
 for(const id of ['pc-panel','pc-road-panel'])$(id).hidden=false;$('pc-today-panel').hidden=true;
 PCG_HUD_SHELL.bindRoadViews(document,$('pc-panel'),()=>{});
 const keys=['atk','capture','evo','intro','reward','weather','glint','alive','banner','bg'];
 const values=Object.fromEntries(keys.map(k=>[k,true])), phases=[], trace=[],targetK=500,s={trainer:{since:1,id:42},wildN:100,lastTick:10000,
  adv:{chapter:0,runs:0,node:0,nodes:[{type:'wild'}],speed:1}};
 const ns={Game:{S:s,saveFailed:false,inSandbox:()=>false},Perf:{ANIM:keys,get:k=>values[k],set:(k,v)=>{values[k]=v;}},
  CONFIG:{SPEEDS:[1,4]},App:{current:'map',show(p){this.current=p;}},TabLock:{mine:()=>true,lost:false}};
 const scope=PCG_BERRIES.scope(s),storage={get:async k=>({[k]:JSON.parse(localStorage.getItem(k))}),
  set:async o=>Object.entries(o).forEach(([k,v])=>localStorage.setItem(k,JSON.stringify(v))),remove:async k=>localStorage.removeItem(k)};
 const api=PCG_PADDING_SPEED_NATIVE.create({getNamespace:()=>ns,scopeOf:()=>scope,verify:()=>true,sourceReady:()=>true,
  authorized:()=>check.checked&&$('pc-padding-mode').value!=='off',canShow:()=>true,hasModal:()=>false});
 let prefs;const bridge={paddingSpeed:(command,fields)=>{const r=api.handle({command,...fields},{save:s,adv:s.adv});if(r.active)phases.push(r.phase);trace.push({command,K:fields.K??null,prepared:r.prepared===true,active:r.active===true,phase:r.phase??null});return r;}};
 const ctl=PCG_PADDING_UI.bind({get:()=>null,name:()=>'',changed:()=>prefs.remember(),changedLearning:()=>prefs.remember(),learningOptions:{bridge,storage}});
 prefs=PCG_ROAD_PREFERENCES.create({read:()=>({padding:ctl.settings()}),apply:v=>ctl.restore(v.padding),changed:()=>ctl.render(null),storage});
 await prefs.sync(s);await ctl.learningReady;ctl.render(null);
 const win=()=>({scope,K:targetK,base:s.wildN,chapter:0,runs:0,margin:60,allow:true});
 setInterval(()=>{ctl.learningPulse(win());ctl.render(null);},200);
 window.readRoad=()=>({on:check.checked,active:ctl.learningActive,wildN:s.wildN,speed:s.adv.speed,targetK,phases:phases.slice(),trace:trace.slice(),
  held:values.atk===false,note:$('pc-padding-speed-status').textContent,restored:keys.every(k=>values[k]===true),saved:prefs.persisted});
}"""
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=sys.argv[1] if len(sys.argv)>1 else "/usr/bin/chromium")
    page=browser.new_page(viewport={"width":1366,"height":800})
    errors=[];page.on("pageerror",lambda error:errors.append(str(error)))
    page.route("**/*", lambda route: route.fulfill(content_type="text/html",body="<!doctype html><meta charset=utf-8><title>路闪夹具</title>") if route.request.url==entry else route.abort())
    def mount():
        for style in ('hud.css', 'dashboard.css'):
            page.add_style_tag(path=str(root/style))
        for module in modules:
            page.add_script_tag(path=str(root/module))
        page.evaluate(setup)
    page.goto(entry);mount()
    page.locator("#pc-road-settings-open").click()
    page.locator("#pc-road-pref-route").click()
    page.locator("#pc-padding-mode").select_option("giant")
    page.locator("#pc-padding-speed-learning").check()
    page.wait_for_function("readRoad().saved && readRoad().on")
    page.reload();mount()
    # 读取原生偏好/落盘尚不是学习；需等真实 begin 回执与 UI 完成同一状态刷新。
    page.wait_for_function("""() => {const r=readRoad();return r.on&&r.trace.some(x=>x.command==='paddingSpeedPrepare'&&x.prepared)}""",timeout=18000)
    page.wait_for_function("""() => {const r=readRoad();return r.active&&r.held&&r.trace.some(x=>x.command==='paddingSpeedBegin'&&x.active&&['warming','learning'].includes(x.phase))&&r.note.includes('沿用当前速度档')}""",timeout=18000)
    after=page.evaluate("readRoad()")
    assert after["on"] and after["speed"]==1 and after["wildN"]==100 and after["targetK"]==500 and "沿用当前速度档" in after["note"],after
    prepared=next(i for i,x in enumerate(after["trace"]) if x["prepared"])
    began=next(i for i,x in enumerate(after["trace"]) if x["command"]=="paddingSpeedBegin" and x["active"])
    assert prepared<began and all(x["K"]==500 for x in after["trace"] if x["K"] is not None),after
    page.locator("#pc-road-settings-open").click();page.locator("#pc-road-pref-route").click()
    page.locator("#pc-padding-speed-learning").uncheck()
    page.wait_for_function("!readRoad().active && readRoad().restored && readRoad().saved")
    off=page.evaluate("readRoad()")
    assert not off["on"] and off["restored"] and off["targetK"]==500 and off["speed"]==1 and off["wildN"]==100,off
    assert not errors,errors
    print(json.dumps(dict(chromium=browser.version,ordinaryReload=True,withoutRetoggle=after,off=off),ensure_ascii=False))
    browser.close()
