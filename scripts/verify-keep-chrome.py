"""实际 Chromium 的保活配置/真实DOM按钮、禁止消费确认和故障退避；合成账号/原生桥替身，无游戏网络。"""
import json,pathlib,sys
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=sys.argv[1] if len(sys.argv)>1 else '/usr/bin/chromium',headless=True,args=['--no-sandbox'])
    page=browser.new_page()
    page.goto('about:blank')
    page.set_content('<div id="app"></div><div id="settings"></div><div id="modal-root" class="open"></div>')
    page.add_script_tag(path=str(root/'keep-alive.js'))
    page.evaluate("""()=>{
      window.data={};window.trace=[];window.st={ready:true,owner:true,scope:'A',cloud:'off',page:'map',risky:false};window.clk=100000;
      Date.now=()=>clk;window.fetch=async()=>({ok:true});window.PCG_NATIVE_NAVIGATION={keep(cmd,opt){if(cmd==='keepStatus')return st;trace.push(cmd);return {ok:true};}};
      document.querySelector('#settings').innerHTML=PCG_KEEP_ALIVE.markup();
      window.controller=PCG_KEEP_ALIVE.bind({get:id=>document.getElementById(id),guard:()=>true,scope:()=>st.scope,storage:{get:async k=>k===null?{...data}:{[k]:data[k]},set:async v=>Object.assign(data,v)}});
      window.modal=(cls,label,extra='')=>{document.querySelector('#modal-root').innerHTML='<div class="dexcard-modal '+cls+'">'+extra+'<div class="modal-actions"><button class="gold">'+label+'</button></div></div>';document.querySelector('#modal-root button').onclick=()=>trace.push('click:'+cls);};
    }""")
    page.wait_for_function("!document.querySelector('#pc-keep-results').disabled")
    page.locator('#pc-keep-results').check()
    page.wait_for_function("data['pcg.keepAlive.v1'].results===true")
    page.evaluate("modal('gf-modal','太棒了！')")
    page.evaluate("controller.tick()")
    page.evaluate("clk+=2000;controller.tick()")
    page.wait_for_function("trace.filter(x=>x==='click:gf-modal').length===1")
    page.evaluate("clk+=2000;controller.tick()")
    assert page.evaluate("trace.filter(x=>x==='click:gf-modal').length")==1
    page.evaluate("modal('shop-modal','确定','<input>');clk+=2000;controller.tick()")
    page.evaluate("clk+=2000;controller.tick()")
    assert page.evaluate("trace.filter(x=>x.startsWith('click:')).length")==1
    page.evaluate("modal('gf-modal','太棒了！');data['pcg.candy.pending.v1:A']={phase:'sent'};clk+=2000;controller.tick()")
    page.evaluate("clk+=2000;controller.tick()")
    assert page.evaluate("trace.filter(x=>x==='click:gf-modal').length")==1
    page.evaluate("delete data['pcg.candy.pending.v1:A'];document.querySelector('#modal-root').innerHTML=''")
    page.locator('#pc-keep-reconnect').check()
    page.wait_for_function("data['pcg.keepAlive.v1'].reconnect")
    page.evaluate("st.cloud='error';controller.tick()")
    page.evaluate("clk+=16000;controller.tick()")
    page.wait_for_function("trace.includes('keepRetry')")
    page.evaluate("clk+=500;controller.tick()")
    assert page.evaluate("trace.filter(x=>x==='keepRetry').length")==1
    print(json.dumps({'chrome':browser.version,'checks':'实际设置点击、单一结算、消费和未知回执拒绝、断线退避','trace':page.evaluate('trace'),'scope':'synthetic native bridge; no network'},ensure_ascii=False))
    browser.close()
