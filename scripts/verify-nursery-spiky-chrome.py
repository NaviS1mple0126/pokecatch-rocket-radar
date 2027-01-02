"""真实 Chromium 以原包刺耳验证数据回放生产UI，仅明确配置，不接入玩家账号。"""
import json, pathlib, sys
from playwright.sync_api import sync_playwright
base=pathlib.Path(__file__).resolve().parents[1]
native,chrome,out=map(pathlib.Path,sys.argv[1:4]);out.mkdir(parents=True,exist_ok=True)
forecast=json.loads(native.read_text())['row']['forecast']
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(chrome),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 results=[]
 for width in (320,390,560):
  p=b.new_page(viewport={'width':width,'height':860});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.route('**/*',lambda r:r.abort())
  p.set_content('<meta charset=utf-8><div id="pc-hud" style="position:relative;width:100%;inset:auto"><div id="parents"></div></div>')
  for f in ('hud.css','nursery.css'):p.add_style_tag(path=base/f)
  p.add_style_tag(content='html,body{margin:0;background:#141924;color:white}#pc-hud{font:14px system-ui;padding:6px}*{box-sizing:border-box}')
  p.add_script_tag(path=base/'nursery-wishlist-ui.js')
  p.evaluate("""f=>{const scope='42:123|all';window.policy=null;window.queries=0;window.writes=0;window.PCG_WISHLIST={scope:()=>scope,get:()=>({ready:true,items:[]})};window.PCG_MON_VISUALS={name:id=>({25:'皮卡丘',26:'雷丘'})[id]};window.PCG_SAVE={read:()=>({trainer:{since:42,id:123},dex:{}})};const parent=document.getElementById('parents');parent.innerHTML=PCG_NURSERY_WISHLIST_UI.markup();const $=k=>document.getElementById('pc-nursery-task-'+k),rows=[{uid:'pikachu',id:25,shiny:true,location:'pc'},{uid:'raichu',id:26,shiny:false,location:'team'}];window.ui=PCG_NURSERY_WISHLIST_UI.bind($,{scope:()=>scope,targets:()=>[],parents:()=>[],editable:()=>true,spiky:()=>policy,spikyCandidates:()=>rows,spikyPreview:()=>{queries++;return f;},setSpiky:v=>{policy=v;writes++;return true},breeding:()=>({spiky:[f]}),invalidate(){}});$('wishes').open=true;ui.render();}""",forecast)
  p.locator('#pc-nursery-task-spiky summary').click()
  p.locator('#pc-nursery-task-spiky-parent').select_option('pikachu')
  assert p.evaluate('queries')==0 and p.evaluate('writes')==0
  p.locator('#pc-nursery-task-spiky-preview').click();assert p.evaluate('queries')==1 and p.evaluate('writes')==0
  status=p.locator('#pc-nursery-task-spiky-status').inner_text();assert '普通刺耳' in status and '闪光刺耳' in status and '需果闪刺耳' in status
  p.locator('#pc-nursery-task-spiky').screenshot(path=out/f'spiky-preview-{width}.png')
  p.locator('#pc-nursery-task-spiky-type').select_option('shiny');p.locator('#pc-nursery-task-spiky-bridge').check();p.locator('#pc-nursery-task-spiky-toggle').click()
  assert p.evaluate('policy.uid==="pikachu"&&policy.shiny&&policy.bridge&&policy.enabled') and p.evaluate('writes')==1
  p.locator('#pc-nursery-task-spiky').screenshot(path=out/f'spiky-active-{width}.png')
  p.locator('#pc-nursery-task-spiky-toggle').click();assert p.evaluate('policy.enabled')==False and p.evaluate('writes')==2
  geom=p.locator('#pc-nursery-task-spiky').evaluate('(e)=>({scroll:e.scrollWidth,client:e.clientWidth})');assert geom['scroll']<=geom['client']+1 and not errors,(geom,errors)
  results.append({'width':width,'forecastQueries':1,'policyWrites':2,'activeAndCancel':True,**geom});p.close()
 b.close()
(out/'spiky-chrome.json').write_text(json.dumps(results));print(json.dumps(results))
