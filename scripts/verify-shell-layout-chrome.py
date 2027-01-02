"""真实 Chrome 静态壳视觉检查（合成数据、无真实游戏账户、无业务写入）。
用法 python scripts/verify-shell-layout-chrome.py <Chrome路径> <截图目录>。
此脚本未在受 IPC 限制的开发环境运行成功，不替代正式游戏全量验收。
"""
import pathlib, sys, subprocess, json
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
out=pathlib.Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
data=json.loads(subprocess.check_output(["node","-e","const c=require('./tests/helpers.cjs').load();console.log(JSON.stringify({hud:c.PCG_HUD_UI.markup,today:c.PCG_TODAY_UI.markup}));"],cwd=root))
style="\n".join((root/x).read_text(encoding="utf-8") for x in ["hud.css","dashboard.css","nursery.css","nature.css","candy.css"])
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=sys.argv[1],headless=True)
    for w,h in [(320,640),(390,844),(560,790),(900,880)]:
        page=browser.new_page(viewport={"width":w,"height":h})
        page.route("**/*",lambda r:r.abort())
        page.set_content('<meta charset=utf-8><style>'+style+'</style><div id="pc-hud">'+data["hud"]+'</div>')
        page.evaluate("""([w,h,today])=>{
            const p=document.querySelector('#pc-panel'),width=w-12;
            p.hidden=false;Object.assign(p.dataset,{panelNarrow:String(width<=500),panelTight:String(width<=400),layout:width>=760?'wide':width<480?'narrow':'compact',customSize:'true'});
            Object.assign(p.style,{width:width+'px',height:(h-12)+'px',top:'6px',left:'6px',right:'auto',bottom:'auto'});
            document.querySelector('#pc-today-panel').innerHTML=today;const t=document.querySelector('#pc-tasks');
            t.hidden=false;t.dataset.empty='false';t.dataset.state='verify';document.querySelector('#pc-tasks-summary').textContent='等待核验 1 · 共 4 项';
            document.querySelector('#pc-tasks-next').textContent='神兽垫刀 · 等待原生结算';
            document.querySelector('#pc-tasks-list').innerHTML='<button type=button><span><b>神兽垫刀</b><small>等待原生结算</small></span><strong>等待核验</strong></button>';
        }""",[w,h,data["today"]])
        boxes=page.locator("#pc-nav button").evaluate_all("(els)=>els.map(e=>{let r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})")
        assert len(boxes)==5 and all(0<=b[0]<b[2]<=w and 0<=b[1]<b[3]<=h for b in boxes),boxes
        if w<760: assert max(b[1] for b in boxes)-min(b[1] for b in boxes)<3,boxes
        for view in ["today","tasks","settings","diagnostics"]:
            page.evaluate("""view=>{document.querySelector('#pc-tasks').open=view==='tasks';document.querySelector('#pc-general-settings').hidden=!['settings','diagnostics'].includes(view);document.querySelector('#pc-compat-details').open=view==='diagnostics';}""",view)
            assert page.locator("#pc-body").evaluate("(b)=>b.scrollWidth<=b.clientWidth+1"),"正文横向溢出"
            page.screenshot(path=str(out/f"{view}-{w}x{h}.png"))
        page.close()
    browser.close()
