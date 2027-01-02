"""真实 Chromium 测试：本地性格名单默认筛选、全部及热更新，不访问网络或消费。"""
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
    try:
        page = browser.new_page(viewport={'width': 520, 'height': 760})
        page.route('**/*', lambda route: route.abort())
        page.set_content('<main id="pc-hud"><div id="view"></div></main>')
        for file in ['nature-planner.js', 'nature-ui.js']:
            page.add_script_tag(path=str(root / file))
        page.add_style_tag(path=str(root / 'nature.css'))
        page.evaluate("""() => {
          const scope='1:2|all',m=(uid,needsTopUp)=>({uid,id:1,rank:1,level:30,
            location:'pc',shiny:true,eligible:true,needsTopUp});
          Object.assign(window,{roster:[m('old-topup',true),m('old-other',false)],stamp:'a',
            full:0,signals:0,consumes:0,filters:[]});
          view.innerHTML=PCG_NATURE_UI.markup();
          window.testUI=PCG_NATURE_UI.bind(id=>document.getElementById(id),{
            scopeRead:()=>scope,planner:PCG_NATURE_PLANNER,visible:()=>true,
            session:{state:()=>({phase:'off'}),stop(){},start(){consumes++;throw Error('读取不得发出消费');}},
            inventoryRead:req=>{
              if(req.signalOnly){signals++;return {scope,stamp};}
              if(!['topup','all'].includes(req.filter))throw Error('未预期的分类');
              full++;filters.push(req.filter);
              // 原生 scanPage 允许扫描总数大于实际符合筛选的返回行数。
              const rows=req.filter==='topup'?roster.filter(x=>x.needsTopUp):roster.slice();
              return {scope,stamp,scanPage:true,filter:req.filter,shinyOnly:req.shinyOnly,
                complete:true,offset:0,total:roster.length,rows,nextOffset:null};
            }});
          testUI.pulse(true);
          window.change=()=>{stamp='b';roster=[m('new-topup',true),m('new-other',false)];};
        }""")
        selector = lambda uid: page.locator(f'[data-nature-uid="{uid}"]')
        filter_input = page.locator('#pc-nature-filter')
        assert filter_input.input_value() == 'topup'
        assert selector('old-topup').count() == 1
        assert selector('old-other').count() == 0
        page.evaluate('testUI.pulse(true)')
        assert page.evaluate('full === 1 && signals === 1')
        filter_input.select_option('all')
        assert selector('old-topup').count() == 1 and selector('old-other').count() == 1
        assert page.evaluate("full === 2 && filters.join(',') === 'topup,all'")
        page.evaluate('change()')
        # 等待真实 UI 的周期性来源信号与重新读取，不能以固定等待掩盖未发生的状态更新。
        page.wait_for_function("""() => {
          testUI.pulse();
          return document.querySelector('[data-nature-uid="new-topup"]') &&
            document.querySelector('[data-nature-uid="new-other"]') &&
            !document.querySelector('[data-nature-uid^="old-"]');
        }""", timeout=8000)
        assert filter_input.input_value() == 'all'
        assert page.evaluate("full === 3 && filters.join(',') === 'topup,all,all' && signals >= 2")
        filter_input.select_option('topup')
        assert selector('new-topup').count() == 1 and selector('new-other').count() == 0
        assert page.evaluate("full === 4 && filters.join(',') === 'topup,all,all,topup' && consumes === 0")
        assert page.evaluate('performance.getEntriesByType("navigation").length===1')
        if opt.screenshot:
            page.screenshot(path=opt.screenshot)
        print('PASS Chromium：默认待补全、全部和热更新；全读4次，消费0次，未重新加载页面。')
    finally:
        browser.close()
