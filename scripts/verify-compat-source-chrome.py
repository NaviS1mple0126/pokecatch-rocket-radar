"""用真实 Chrome 的 CacheStorage 和 HTTP 请求验证同页恢复；不连接游戏或使用真实玩家。"""
import argparse, hashlib, json, pathlib, re
from playwright.sync_api import sync_playwright

args=argparse.ArgumentParser()
args.add_argument("chrome");args.add_argument("bundle");args.add_argument("--root",help="可选：以同一验收脚本加载基线源码")
opt=args.parse_args()
root=pathlib.Path(opt.root).resolve() if opt.root else pathlib.Path(__file__).resolve().parents[1]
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

# 同一已审查构建的镜像故障恢复：MAIN 来源证明与真实 fetch 使用一致的路径，
# 原包不在页面执行；只验证读取和身份，不模拟任何原生动作。
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=opt.chrome,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-background-networking"])
    for mirror,retry in (("https://pokecatch-online.netlify.app",True),("https://pokecatch-online.pages.dev",False)):
        context=browser.new_context(service_workers="block");page=context.new_page()
        url=asset+("?r="+boot if retry else "");fallback=mirror+url[len(origin):];calls=[]
        def serve_mirror(route):
            req=route.request
            if req.url==mirror+"/":
                route.fulfill(status=200,content_type="text/html",body="<button>仅读取</button>")
            elif req.url==url:
                # 不执行原包；保留 script 来源证据，并模拟 CORS 网络失败。
                if req.resource_type=="fetch":
                    assert "authorization" not in req.all_headers() and "cookie" not in req.all_headers()
                    calls.append(req.url)
                route.abort()
            elif req.url==fallback:
                assert req.resource_type=="fetch"
                assert "authorization" not in req.all_headers() and "cookie" not in req.all_headers()
                calls.append(req.url);route.fulfill(status=200,content_type="application/javascript",body=source)
            else: route.abort()
        context.route("**/*",serve_mirror)
        page.goto(mirror+"/")
        for f in ["native-capabilities.js","native-prediction-contract.js","nursery-target-prediction.js","raid-pool.js"]:
            page.add_script_tag(content=(root/f).read_text(encoding="utf-8"))
        page.evaluate("""async ([boot,url])=>{
            window.BUILD=boot;const tag=document.createElement('script');tag.type='module';tag.src=url;
            await new Promise(resolve=>{tag.onerror=resolve;document.head.append(tag);});
            const native=PCG_GAME_COMPAT.bind(url,{});
            window.PCG_NATIVE_NAVIGATION={gameSource:()=>native.gameSource?.()};
            window.v=native;
        }""",[boot,url])
        digest=hashlib.sha256(source).hexdigest()
        proof=page.evaluate("()=>v.gameSource?.()")
        assert proof=={"url":url,"sha":digest},proof
        # 两条读取共享单次传输；未执行游戏脚本，不能授予原生写入能力。
        identities=page.evaluate("()=>Promise.all([PCG_RAID_POOL.verify(),PCG_RAID_POOL.verify()])")
        assert identities==[asset+"|"+digest]*2,identities
        assert calls.count(url)==1 and calls.count(fallback)==1,(mirror,retry,calls)
        print(json.dumps(dict(browser=browser.version,scenario="mirror-cors-fallback",mirror=mirror,requests=calls,identities=identities,sourceProof="reviewed full SHA",nativeCalls=0),ensure_ascii=False),flush=True)
        context.close()
    browser.close()
