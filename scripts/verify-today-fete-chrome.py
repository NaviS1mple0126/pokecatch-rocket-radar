"""以真实 Chromium 检查今日行动新活动卡；只使用本地生产 UI 和合成投影，不运行真实玩家账号。"""
import argparse
import json
import pathlib
import subprocess
from playwright.sync_api import sync_playwright

base = pathlib.Path(__file__).resolve().parents[1]
opts = argparse.ArgumentParser()
opts.add_argument('output', type=pathlib.Path)
opts.add_argument('--before')
opts.add_argument('--chrome', default='/usr/bin/chromium')
args = opts.parse_args()
out = args.output.resolve()
out.mkdir(parents=True, exist_ok=True)
before_ref = args.before
with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=args.chrome,
                                     args=['--disable-background-networking'])
    for width in (390, 560):
        for mode in (['before', 'after'] if before_ref else ['after']):
            page = browser.new_page(viewport={'width': width + 24, 'height': 850})
            errors=[];requests=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            def block(route):
                requests.append(route.request.method)
                route.abort()
            page.route('**/*', block)
            page.set_content('<div id="pc-hud"><div id="pc-panel" class="pc-widget"><div class="pc-body"><section id="pc-today-panel"></section></div></div></div>')
            for file in ['hud.css','dashboard.css','today-tasks.js','today-road-ledger.js','today-ui.js']:
                src = (base / file).read_text() if mode == 'after' else subprocess.check_output(
                    ['git','show',f'{before_ref}:{file}'],cwd=base).decode()
                if file.endswith('.css'):
                    page.add_style_tag(content=src)
                else:
                    page.add_script_tag(content=src)
            page.eval_on_selector('#pc-panel', '(x,w)=>Object.assign(x.style,{width:w+"px",maxWidth:w+"px",left:"0",top:"0",position:"relative"})',width)
            page.evaluate('''() => {
              const t=Date.parse('2027-01-03T12:00:00Z');
              window.destination=null;window.navigations=[];window.nativeActions=[];
              window.PCG_NATIVE_NAVIGATION=new Proxy({}, {get:(_,k)=>(...args)=>{window.nativeActions.push(String(k));throw Error('只读 UI 不应调用原生接口')}});
              const ui=PCG_TODAY_UI.bind(document,{navigate:id=>{window.destination=id;window.navigations.push(id);return true}});
              const snapshot={dayKey:PCG_TODAY_TASKS.dayKey(t),gameTime:t,generatedAt:t,tasks:[]};
              const data={kind:'fete200',phase:'eligible',ready:3,claimed:1,total:6,until:t+86400000};
              ui.render(snapshot,null,{legends:{events:[data]}},'synthetic');
              window.closeEvent=()=>ui.render({...snapshot,gameTime:data.until},null,{legends:{events:[data]}},'synthetic');
            }''')
            if mode == 'after':
                card = page.locator('#pc-today-event-fete200')
                assert card.is_visible()
                assert page.evaluate('window.navigations.length===0&&window.nativeActions.length===0')
                assert card.locator('button').count()==1
                assert card.locator('strong.pc-today-phase').inner_text() == '3 个地区可领奖'
                box = card.bounding_box()
                assert box['width'] > 200 and box['x'] >= 0 and box['x'] + box['width'] <= width + 24, box
                assert card.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
                page.locator('#pc-today-event-fete200-jump').click()
                assert page.evaluate('window.destination') == 'eventhub'
                assert page.evaluate('JSON.stringify(window.navigations)') == '["eventhub"]'
                assert page.evaluate('window.nativeActions.length') == 0
            file = out / f'today-{mode}-{width}.png'
            page.locator('#pc-panel').screenshot(path=str(file))
            if mode == 'after':
                page.evaluate('window.closeEvent()')
                assert not card.is_visible()
                assert page.evaluate('window.navigations.length===1&&window.nativeActions.length===0')
            assert not errors,errors
            assert all(method in ('GET','HEAD') for method in requests),requests
            print(json.dumps({'mode':mode,'width':width,'screenshot':file.name,'nativeCalls':page.evaluate('window.nativeActions'),'navigations':page.evaluate('window.navigations')}))
            page.close()
    browser.close()
