"""真实 Chrome、原版火箭队 HUD/CSS、模拟显示状态；不读取真实账号或调用游戏写接口。"""
import pathlib, subprocess, sys
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parents[1]
out = pathlib.Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
html = subprocess.check_output(["node", "-e", "process.stdout.write(require('./tests/helpers.cjs').load().PCG_HUD_UI.markup)"], cwd=root).decode()
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=sys.argv[1])
    page = browser.new_page(viewport={"width": 1280, "height": 850})
    page.route("**/*", lambda route: route.abort())
    def click(id):
        page.locator("#"+id).click()
    def fit():
        assert page.locator("#pc-body").evaluate("el=>el.scrollWidth<=el.clientWidth+2")
    def shot(label,width):
        fit()
        page.screenshot(path=str(out/f"{label}-{width}.png"))
    for width in [1280, 390, 320]:
        page.set_viewport_size({"width":width,"height":850 if width>320 else 640})
        page.set_content('<div id="pc-hud">'+html+'</div>')
        for f in ["hud.css","dashboard.css","offline.css"]:
            page.add_style_tag(path=str(root/f))
        page.add_script_tag(path=str(root/"hud-shell.js"))
        page.evaluate("""() => {
         const g=id=>document.getElementById(id),panel=g('pc-panel'); panel.hidden=false;
         panel.style.left='8px';panel.style.top='8px';panel.style.width='min(560px,calc(100vw - 16px))';
         panel.dataset.panelNarrow=innerWidth<450?'true':'false';panel.dataset.panelTight=innerWidth<350?'true':'false';
         g('pc-today-panel').hidden=true;g('pc-road-panel').hidden=false;
         window.view=PCG_HUD_SHELL.bindRoadViews(document,panel,()=>{});
         const a=g('pc-road-task-actions');a.hidden=true;view.refreshSettings();
         g('pc-road-task-stop').onclick=()=>{a.hidden=true;a.dataset.running='false';view.refreshSettings();};
        }""")
        for id in ["pc-road-search","pc-road-auto-recommend","pc-road-browse-all"]:
            assert page.locator("#"+id).is_visible(),id
        shot("idle",width)
        page.evaluate("""() => {
         const g=id=>document.getElementById(id),a=g('pc-road-task-actions');
         Object.assign(a.dataset,{taskKey:'fixture|25|400',running:'true',targetName:'皮卡丘'});
         a.hidden=false;g('pc-track').innerHTML='<div class="pc-track-card"><div class="pc-track-heading"><strong>皮卡丘</strong><span class="pc-track-state">追踪中</span></div><div class="pc-mission-distance"><span>距目标 <strong>300</strong> 场</span><small>目标 K 400</small></div><p>按已核实路线赶路</p></div>';view.refreshSettings();
        }""")
        assert page.locator("#pc-road-task-stop").is_visible()
        assert page.locator("#pc-road-browse-all").is_visible()
        shot("tracking",width)
        click("pc-road-browse-all")
        assert page.locator("#pc-road-browser").is_visible() and page.locator("#pc-road-task-stop").is_visible()
        click("pc-road-browser-back")
        assert page.locator("#pc-road-search").is_visible()
        assert page.locator("#pc-road-task-actions").get_attribute("data-running")=="true"
        click("pc-road-task-stop")
        assert not page.locator("#pc-road-task-actions").is_visible()
        page.evaluate("""()=>{const g=id=>document.getElementById(id);g('pc-road-panel').hidden=true;g('pc-offline-panel').hidden=false;
         g('pc-boss-k-target').innerHTML='<option>超梦 · 普通神兽</option>';g('pc-boss-k-current').textContent='当前 K 38';g('pc-boss-k-plan').hidden=false;
         g('pc-boss-k-plan-name').textContent='超梦';g('pc-boss-k-plan-k').textContent='K 98';g('pc-boss-k-gap').textContent='59 次';g('pc-boss-k-plan-source').textContent='每日团闪';
         g('pc-boss-k-source-row').hidden=false;g('pc-boss-k-source').innerHTML='<option>自动推荐 · 每日团闪</option><option>洛托姆</option>';
         g('pc-boss-k-auto-stop').hidden=false;g('pc-boss-k-readonly').hidden=false;
        }""")
        assert not page.locator("#pc-boss-k-advanced").evaluate("el=>el.open")
        for id in ["pc-boss-k-source","pc-boss-k-auto-stop"]:
            assert page.locator("#"+id).is_visible(),id
        shot("boss-target",width)
    print("Chrome 目标优先路闪/神兽页面 1280/390/320 布局检查完成（夹具状态）")
    browser.close()
