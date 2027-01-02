"""真实Chromium 使用生产护士选择控件，合成账号配置回放；不接触真实账户。"""
import pathlib,sys,json
from playwright.sync_api import sync_playwright
base=pathlib.Path(__file__).resolve().parents[1]
chrome,out=map(pathlib.Path,sys.argv[1:3]);out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(chrome),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 results=[]
 for width in [320,390,560]:
  p=b.new_page(viewport={'width':width,'height':860});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.route('**/*',lambda r:r.abort())
  p.set_content('<meta charset=utf-8><div id="pc-hud" style="position:relative;width:100%;inset:auto"><div id="task"></div></div>')
  for f in ('hud.css','nursery.css'):p.add_style_tag(path=base/f)
  p.add_style_tag(content='html,body{margin:0;background:#141924;color:white}#pc-hud{font:14px system-ui;padding:6px}*{box-sizing:border-box}')
  for f in ('nursery-feed.js','nursery-wishlist-ui.js'):p.add_script_tag(path=base/f)
  p.evaluate("""()=>{window.account='42:123|all';window.f=PCG_NURSERY_FEED.normalize(null);window.frame={opened:true,variants:[{shiny:false,n:4,need:25,found:false},{shiny:true,n:24,need:25,found:false}]};window.count=0;const rows=[{uid:'normal',id:531,shiny:false},{uid:'shiny',id:531,shiny:true}];window.PCG_WISHLIST={scope:()=>account,get:()=>({ready:true,items:[]})};document.querySelector('#task').innerHTML=PCG_NURSERY_WISHLIST_UI.markup();const $=k=>document.getElementById('pc-nursery-task-'+k);window.w=PCG_NURSERY_WISHLIST_UI.bind($,{scope:()=>account,targets:()=>[],parents:()=>[],editable:()=>true,nurse:()=>f.nurse,nurseFrame:()=>frame,nurseCandidates:()=>{count++;return rows;},setNurse:nurse=>(f=PCG_NURSERY_FEED.normalize({...f,nurse}),true)});$('wishes').open=true;w.render();}""")
  assert p.evaluate('count')==0 and p.evaluate('f.nurse===undefined')
  p.locator('#pc-nursery-task-nurse summary').click();p.wait_for_function('count===1')
  assert '普通 4/25' in p.locator('#pc-nursery-task-nurse-status').inner_text()
  p.locator('#pc-nursery-task-nurse-uid').select_option('shiny')
  p.locator('#pc-nursery-task-nurse-toggle').click();assert p.evaluate('f.nurse.enabled&&f.nurse.shiny&&f.nurse.uid==="shiny"')
  p.evaluate("""()=>{f=PCG_NURSERY_FEED.normalize({...f,nurse:{...f.nurse,loan:{home:'training',index:1,guests:['parent','training'],layers:['parent'],k:13,phase:'borrowed'}}});w.render();}""")
  assert p.locator('#pc-nursery-task-nurse-uid').is_disabled()
  p.locator('#pc-nursery-task-nurse').screenshot(path=out/f'nurse-active-{width}.png')
  p.locator('#pc-nursery-task-nurse-toggle').click()
  assert p.evaluate('!f.nurse.enabled&&f.nurse.loan.home==="training"')
  assert p.locator('#pc-nursery-task-nurse-toggle').is_disabled()
  assert '临时驻留' in p.locator('#pc-nursery-task-nurse-status').inner_text()
  p.locator('#pc-nursery-task-nurse').screenshot(path=out/f'nurse-return-{width}.png')
  geom=p.locator('#pc-nursery-task-nurse').evaluate('(e)=>({scroll:e.scrollWidth,client:e.clientWidth})');assert geom['scroll']<=geom['client']+1 and not errors,(geom,errors)
  results.append({'width':width,'defaultOff':True,'lazyQuery':True,'shinySelection':True,'cancelRetained':True,**geom});p.close()
 b.close()
(out/'nurse-chrome.json').write_text(json.dumps(results,ensure_ascii=False));print(json.dumps(results,ensure_ascii=False))
