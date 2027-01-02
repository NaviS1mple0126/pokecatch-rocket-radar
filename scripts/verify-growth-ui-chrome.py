"""真实 Chromium 测试：只加载本地正式性格面板与两个合成名册，不访问网络。"""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

args = argparse.ArgumentParser()
args.add_argument('--chrome', default='/usr/bin/chromium')
args.add_argument('--screenshot')
opt = args.parse_args()
root = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=opt.chrome, headless=True,
                                args=['--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking'])
    page = browser.new_page(viewport={'width': 520, 'height': 760})
    page.route('**/*', lambda route: route.abort())
    page.set_content('<main id="view"></main>')
    for file in ['nature-planner.js', 'nature-ui.js']:
        page.add_script_tag(path=str(root / file))
    page.add_style_tag(path=str(root / 'nature.css'))
    page.evaluate("""() => {
      const scope='1:2|all',m=uid=>({uid,id:1,rank:1,level:30,location:'pc',shiny:true,eligible:true});
      Object.assign(window,{roster:[m('old')],stamp:'a',full:0,signals:0});
      view.innerHTML=PCG_NATURE_UI.markup();
      window.testUI=PCG_NATURE_UI.bind(id=>document.getElementById(id),{
        scopeRead:()=>scope,planner:PCG_NATURE_PLANNER,visible:()=>true,
        session:{state:()=>({phase:'off'}),stop(){},start(){throw Error('读取不得发出消费');}},
        inventoryRead:req=>{
          if(req.signalOnly){signals++;return {scope,stamp};}
          full++;return {scope,stamp,scanPage:true,filter:req.filter,shinyOnly:req.shinyOnly,complete:true,offset:0,total:roster.length,rows:roster,nextOffset:null};
        }});
      testUI.pulse(true);window.change=()=>{stamp='b';roster=[m('new')];};
    }""")
    assert page.locator('[data-nature-uid="old"]').count() == 1
    page.evaluate('testUI.pulse(true)')
    assert page.evaluate('full === 1 && signals === 1')
    page.evaluate('change()')
    page.wait_for_timeout(2050)
    page.evaluate('testUI.pulse()')
    assert page.locator('[data-nature-uid="old"]').count() == 0
    assert page.locator('[data-nature-uid="new"]').count() == 1
    assert page.evaluate('performance.getEntriesByType("navigation").length===1')
    if opt.screenshot:
        page.screenshot(path=opt.screenshot)
    print('PASS Chromium：原面板一次热更新，未重载页面、未进行消费')
    browser.close()
