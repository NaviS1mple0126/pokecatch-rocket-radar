"""真实 Chrome、原版火箭队 HUD/CSS、模拟显示状态；不读取真实账号或调用游戏写接口。"""
import json, pathlib, subprocess, sys
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parents[1]
out = pathlib.Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
# 候选行直接调用正式渲染函数，避免残缺的手写假行误报窄屏问题。
fixture = json.loads(subprocess.check_output(["node", "-e", """
const ui=require('./tests/helpers.cjs').load().PCG_HUD_UI;
const rows=Array.from({length:12},(_,i)=>ui.candidate({
  id:25+i,name:'候选精灵 '+(i+1),K:401+i,shinyGain:1,probability:1,denominator:512,
  routePlan:{safe:true,precise:true},captureOutcome:{state:'catch',label:'预计投球通过',reason:'合成测试条件'}
},{hasShiny:false,chapter:'12号道路',need:301+i,active:false,omitThumb:true}));
console.log(JSON.stringify({markup:ui.markup,rows}));
"""], cwd=root).decode())
html=fixture["markup"]
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=sys.argv[1])
    page = browser.new_page(viewport={"width": 1280, "height": 850})
    page.route("**/*", lambda route: route.abort())
    errors=[];page.on("pageerror",lambda error:errors.append(str(error)))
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
         // 与正式 HUD placePanel 的默认宽高/紧凑判定相同，不按整个桌面宽度猜测面板宽度。
         const width=Math.min(560,Math.max(1,innerWidth-24)),fit=Math.min(860,Math.max(1,innerHeight-24));
         panel.style.left='8px';panel.style.top='8px';panel.style.setProperty('--pc-fit-height',fit+'px');
         panel.style.width=width+'px';panel.dataset.customSize='false';
         Object.assign(panel.dataset,{panelNarrow:String(width<=500),layout:width>=760?'wide':width<480?'narrow':'compact',
          panelTight:String(width<=400),compact:String(fit<700||width<=500),roadShort:String(fit<550),roadPanelsInline:String(fit<560||width<=500)});
         g('pc-today-panel').hidden=true;g('pc-road-panel').hidden=false;
         window.measure=PCG_HUD_SHELL.bindCandidateSpace(document,panel);
         window.view=PCG_HUD_SHELL.bindRoadViews(document,panel,window.measure);
         const a=g('pc-road-task-actions');a.hidden=true;view.refreshSettings();
         window.stops=0;
         g('pc-road-task-stop').onclick=()=>{window.stops++;a.hidden=true;a.dataset.running='false';view.refreshSettings();measure();};
        }""")
        for id in ["pc-road-search","pc-road-auto-recommend","pc-road-browse-all"]:
            assert page.locator("#"+id).is_visible(),id
        shot("idle",width)
        # 展开未来K队列后，完整列表及退出按钮仍可访问。
        page.locator("#pc-road-queue-list").evaluate("""el=>{el.closest('details').open=true;for(const k of [200,400,500]){const row=document.createElement('li');row.textContent='皮卡丘 · K='+k;el.append(row);}}""")
        page.locator("#pc-road-queue-start").click(trial=True)
        page.locator("#pc-road-queue-pause").click(trial=True)
        shot("queue",width)
        page.locator("#pc-road-queue-list").evaluate("el=>el.closest('details').open=false")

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
        # 合成候选只用于布局，采用游戏插件相同的候选行结构；不模拟捕获或写入。
        page.evaluate('''(rows) => {
          const list=document.querySelector('#pc-list');
          list.innerHTML=rows.join('');
          list.querySelectorAll('.pc-row').forEach((el,i)=>el.dataset.fixtureRow=i);
          measure();
        }''',fixture["rows"])
        assert page.locator('#pc-list .pc-row-main').count()==12
        assert page.locator('#pc-list .pc-row-meta').count()==12
        # 浏览页点击必须真正命中；trial 不执行停止。
        page.locator("#pc-road-task-stop").click(trial=True)
        assert page.evaluate("window.stops") == 0
        first=page.locator('#pc-list [data-fixture-row="0"]')
        last=page.locator('#pc-list [data-fixture-row="11"]')
        first.scroll_into_view_if_needed()
        page.wait_for_function("""() => {let b=document.querySelector('#pc-body').getBoundingClientRect(),l=document.querySelector('#pc-list').getBoundingClientRect();return Math.min(l.bottom,b.bottom)-Math.max(l.top,b.top)>=40}""")
        layout=page.evaluate("""() => {const p=document.querySelector('#pc-panel'),b=document.querySelector('#pc-body'),l=document.querySelector('#pc-list'),r=b.getBoundingClientRect(),s=l.getBoundingClientRect();return {compact:p.dataset.compact,inline:p.dataset.candidateInline,bodyOverflow:getComputedStyle(b).overflowY,listOverflow:getComputedStyle(l).overflowY,usable:Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top),height:s.height}}""")
        assert layout["usable"]>=40 and layout["height"]>=40,layout
        shot("browse",width)
        last.scroll_into_view_if_needed()
        last.click(trial=True)
        shot("browse-end",width)
        assert page.locator("#pc-road-task-actions").get_attribute("data-task-key")=="fixture|25|400"
        assert page.locator("#pc-road-task-actions").get_attribute("data-running")=="true"
        print(json.dumps(dict(width=width,layout=layout,lastReachable=True),ensure_ascii=False))
        click("pc-road-browser-back")
        assert page.locator("#pc-road-search").is_visible()
        assert page.locator("#pc-road-task-actions").get_attribute("data-running")=="true"
        assert page.locator("#pc-road-task-actions").get_attribute("data-task-key")=="fixture|25|400"
        assert page.evaluate("window.stops") == 0
        click("pc-road-task-stop")
        assert not page.locator("#pc-road-task-actions").is_visible()
        assert page.evaluate("window.stops") == 1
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
    assert not errors,errors
    print("Chrome 目标优先路闪/神兽页面 1280/390/320 布局检查完成（夹具状态）")
    browser.close()
