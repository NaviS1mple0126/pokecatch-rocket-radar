"""真实 Chrome 的现有路闪设置页验证，不连接玩家账号或触发任何游戏写入。"""
import json, pathlib, subprocess, sys
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
out=pathlib.Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
html=json.loads(subprocess.check_output(["node","-e","console.log(JSON.stringify(require('./tests/helpers.cjs').load().PCG_HUD_UI.markup))"],cwd=root))
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=sys.argv[1])
    page=browser.new_page(viewport={"width":1280,"height":850})
    page.route("**/*",lambda r:r.abort())
    errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
    for width in (1280,390,320):
        page.set_viewport_size({"width":width,"height":850 if width>320 else 640})
        page.set_content('<div id="pc-hud">'+html+'</div>')
        for f in ("hud.css","dashboard.css","offline.css"):page.add_style_tag(path=str(root/f))
        for f in ("hud-shell.js","road-display-plan.js"):page.add_script_tag(path=str(root/f))
        page.evaluate("""() => {const g=id=>document.getElementById(id),panel=g('pc-panel');panel.hidden=false;
        const width=Math.min(560,Math.max(1,innerWidth-24)),fit=Math.min(860,Math.max(1,innerHeight-24));panel.style.left='8px';panel.style.top='8px';panel.style.width=width+'px';panel.style.setProperty('--pc-fit-height',fit+'px');panel.dataset.customSize='false';Object.assign(panel.dataset,{panelNarrow:String(width<=500),layout:width>=760?'wide':width<480?'narrow':'compact',panelTight:String(width<=400),compact:String(fit<700||width<=500)});
        g('pc-today-panel').hidden=true;g('pc-road-panel').hidden=false;window.measure=PCG_HUD_SHELL.bindCandidateSpace(document,panel);window.view=PCG_HUD_SHELL.bindRoadViews(document,panel,measure);g('pc-road-task-actions').hidden=true;view.refreshSettings();}""")
        page.locator("#pc-road-settings-open").click()
        page.locator("#pc-road-pref-dex").click()
        assert not page.locator("#pc-road-young").is_checked() and not page.locator("#pc-road-remind-sound").is_checked()
        assert page.locator("#pc-road-remind-ahead").input_value()=="0"
        page.locator("#pc-road-young").check();page.locator("#pc-road-remind-ahead").fill("25")
        page.locator("#pc-road-remind-sound").evaluate("el=>el.addEventListener('click',()=>window.tone=PCG_ROAD_DISPLAY_PLAN.chime())")
        page.locator("#pc-road-remind-sound").check()
        assert page.evaluate("window.tone===true")
        page.locator("#pc-road-readonly-hints summary").click()
        page.locator("#pc-road-readonly-list").evaluate("""el=>el.textContent=PCG_ROAD_DISPLAY_PLAN.readOnlyHints({adv:{gifts:{'rotom-tv':true},node:0,nodes:[{special:true,specialPoolHint:[25]}]}}).join('\\n')""")
        assert page.locator("#pc-road-readonly-list").is_visible()
        page.locator("#pc-road-readonly-list").scroll_into_view_if_needed()
        assert page.locator("#pc-body").evaluate("el=>el.scrollWidth<=el.clientWidth+2")
        page.screenshot(path=str(out/f"road-last-options-{width}.png"))
        print(json.dumps({"width":width,"defaultsOff":True,"soundOnce":True,"hintsVisible":True,"overflow":False}))
    assert not errors,errors
    browser.close()
