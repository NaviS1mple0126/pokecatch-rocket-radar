"""用真实 Chrome 的 CacheStorage 和 HTTP 请求验证同页恢复；不连接游戏或使用真实玩家。"""
import argparse, hashlib, json, pathlib, re
from playwright.sync_api import sync_playwright

args=argparse.ArgumentParser()
args.add_argument("chrome");args.add_argument("bundle")
opt=args.parse_args()
root=pathlib.Path(__file__).resolve().parents[1]
source=pathlib.Path(opt.bundle).read_bytes();build=hashlib.sha256(source).hexdigest()[:10]
assert re.fullmatch(r"app\."+build+r"\.js", pathlib.Path(opt.bundle).name)
origin="https://pokecatch-online.app";asset=f"{origin}/bundle/app.{build}.js";boot="7f173c6f82"
# 页面仅提供一个只读入口；源文件只作为静态证据读取，不执行原包，不触发游戏动作。
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=opt.chrome,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-background-networking"])
    for scenario in ("cold","boot-stale","ordinary-refresh"):
        context=browser.new_context(service_workers="block");page=context.new_page()
        url=asset+("?r="+boot if scenario=="boot-stale" else "");calls=[]
        def serve(route):
            request=route.request
            if request.url==origin+"/":
                route.fulfill(status=200,content_type="text/html",body='<button id="check">兼容核验</button>')
            elif request.url==url:
                if request.resource_type!="fetch":raise AssertionError(request.resource_type)
                assert "cookie" not in request.all_headers() and "authorization" not in request.all_headers()
                calls.append(url)
                route.fulfill(status=200,content_type="application/javascript",body=source)
            else:
                route.abort()
        context.route("**/*",serve)
        page.goto(origin+"/")
        if scenario!="cold":
            # 使用真实 Response.url 将错误的 HTML 原样放入目标 URL 的缓存条目。
            page.route(url,lambda r:r.fulfill(content_type="text/html",body="<html>stale</html>"))
            page.evaluate("async u=>{const c=await caches.open('fixture');await c.put(u,await fetch(u,{cache:'no-store'}));}",url)
            page.unroute(url)
        if scenario=="ordinary-refresh":
            page.reload(wait_until="load")
        # Playwright 路由会停用浏览器 HTTP 缓存；冷启动场景明确返回浏览器相同的 504，
        # 其他情况由真实 CacheStorage.match 命中，匿名恢复走实际浏览器 fetch。
        page.evaluate("""([boot,url,cold])=>{window.BUILD=boot;window.assetUrl=url;
            if(cold){const native=window.fetch.bind(window);window.fetch=(u,o)=>o?.cache==='only-if-cached'?Promise.resolve(new Response(null,{status:504})):native(u,o);}}""",[boot,url,scenario=="cold"])
        # 与正式 MAIN 相同的规则实现；无需引入玩家凭据、存档或浏览器配置。
        for f in ["native-capabilities.js","native-prediction-contract.js","nursery-target-prediction.js"]:
            page.add_script_tag(content=(root/f).read_text())
        page.evaluate("""() => {const ns={};window.v=PCG_GAME_COMPAT.bind(assetUrl,ns);
            document.querySelector('button').onclick=()=>v('nature',ns);}""")
        page.locator("#check").click()
        page.wait_for_function("v.snapshot?.().phase==='complete'",timeout=30000)
        state=page.evaluate("()=>({source:v.snapshot().source,build:v.snapshot().build,profile:v.snapshot().capabilities.find(c=>c.capability==='nature').state})")
        assert len(calls)==1,(scenario,calls)
        assert state["build"]==build and state["source"]==("public" if scenario=="cold" else "revalidated"),(scenario,state,calls)
        assert state["profile"]!="verified","缺实际运行接口，不能放行性格培养"
        print(json.dumps(dict(browser=browser.version,scenario=scenario,result=state,assetRequests=len(calls)),ensure_ascii=False),flush=True)
        context.close()
    browser.close()
