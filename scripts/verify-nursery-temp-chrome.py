"""真实 Chromium 使用生产辅助及愿望控件。合成账号与配置回放；不连接真实玩家账号。"""
import json, pathlib, sys
from playwright.sync_api import sync_playwright
base=pathlib.Path(__file__).resolve().parents[1]
chrome,out=map(pathlib.Path,sys.argv[1:3]);out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(chrome),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 results=[]
 for width in (320,390,560):
  p=b.new_page(viewport={'width':width,'height':860});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.route('**/*',lambda r:r.abort())
  p.set_content('<meta charset=utf-8><div id="pc-hud" style="position:relative;width:100%;inset:auto"><div id="temp"></div><div id="parents"></div></div>')
  for f in ('hud.css','nursery.css'):p.add_style_tag(path=base/f)
  p.add_style_tag(content='html,body{margin:0;background:#141924;color:white}#pc-hud{font:14px system-ui;padding:6px}*{box-sizing:border-box}')
  for f in ('nursery-feed.js','nursery-support-ui.js','nursery-wishlist-ui.js'):p.add_script_tag(path=base/f)
  p.evaluate("""()=>{const scope='42:123|all',s={trainer:{since:42,id:123},mons:[{uid:'loan',id:494,rank:5,shiny:true}],team:[],pension:{mons:[{sup:1,mon:{id:531,uid:'home',rank:3}}]}};window.s=s;window.cfg={enabled:true,locked:[],eggAware:true};window.pair=null;window.autoParents=false;window.saved=0;window.PCG_SAVE={read:()=>s,raw:()=>JSON.stringify(s),parse:JSON.parse};window.PCG_NATIVE_NAVIGATION={nurseryStatus:()=>({scope,complete:true,lost:false,supportSlots:2,clockSure:true,gameTime:1})};window.PCG_MON_VISUALS={name:id=>({531:'差不多娃娃',494:'比克提尼',4:'小火龙',7:'杰尼龟'})[id]};window.PCG_WISHLIST={scope:()=>scope,get:()=>({ready:true,items:[]})};const temp=document.getElementById('temp'),parent=document.getElementById('parents');temp.innerHTML=PCG_NURSERY_SUPPORT_UI.markup();parent.innerHTML=PCG_NURSERY_WISHLIST_UI.markup();const $=id=>document.getElementById(id);window.ui=PCG_NURSERY_SUPPORT_UI.bind($,()=>[],{context:()=>({ready:true,mode:'breed',active:true,supportAuto:cfg}),setAuto:async(_,v)=>{cfg=v;saved++;return {ok:true}}});$('pc-support-preview').open=true;ui.pulse();const rows=[{uid:'a',id:4},{uid:'b',id:7}];window.w=PCG_NURSERY_WISHLIST_UI.bind(k=>$('pc-nursery-task-'+k),{scope:()=>scope,targets:()=>rows.map(r=>({id:r.id,parents:[r.uid]})),parents:()=>rows,editable:()=>true,parentPair:()=>pair,parentSeated:()=>false,parentPairAuto:()=>autoParents,setParentPairAuto:v=>(autoParents=v,true),setParentPair:v=>(pair=v,true),invalidate(){}});$('pc-nursery-task-wishes').open=true;w.render();}""")
  p.locator('#pc-support-temp-home').select_option('home');p.locator('#pc-support-temp-borrow').select_option('loan');p.locator('#pc-support-temp-toggle').click();p.wait_for_function('cfg.temporary?.enabled===true')
  assert p.evaluate('saved')==1
  p.evaluate("()=>{s.pension.mons[0].mon=s.mons[0];s.mons=[{id:531,uid:'home',rank:3}];}")
  p.wait_for_timeout(1050);p.evaluate('ui.pulse()')
  assert '借用中' in p.locator('#pc-support-temp-status').inner_text()
  p.locator('#pc-support-preview').screenshot(path=out/f'temp-support-active-{width}.png')
  p.locator('#pc-support-temp-toggle').click();p.wait_for_function('cfg.temporary?.enabled===false')
  assert p.evaluate('cfg.temporary.home')=='home' and p.locator('#pc-support-temp-clear').is_disabled()
  p.locator('#pc-nursery-task-parent-home').select_option('a');p.locator('#pc-nursery-task-parent-borrow').select_option('b');p.locator('#pc-nursery-task-parent-temp').click();assert p.evaluate('pair.enabled&&pair.home==="a"&&pair.borrow==="b"')
  p.locator('#pc-nursery-task-wishes').screenshot(path=out/f'temp-parent-active-{width}.png')
  p.locator('#pc-nursery-task-parent-temp').click();assert p.evaluate('pair.enabled')==False
  p.locator('#pc-nursery-task-parent-clear').click();assert p.evaluate('pair') is None
  p.locator('#pc-nursery-task-parent-auto').click();assert p.evaluate('autoParents')==True
  p.locator('#pc-nursery-task-wishes').screenshot(path=out/f'auto-parent-{width}.png')
  p.locator('#pc-nursery-task-parent-auto').click();assert p.evaluate('autoParents')==False
  p.evaluate("()=>{s.pension.mons[0].mon=s.mons[0];s.mons=[{id:494,uid:'loan',rank:5}];}")
  p.wait_for_timeout(1050);p.evaluate('ui.pulse()')
  p.locator('#pc-support-temp-clear').click();p.wait_for_function('!cfg.temporary')
  p.locator('#pc-support-temp-auto').click();p.wait_for_function('cfg.autoPair===true')
  p.locator('#pc-support-preview').screenshot(path=out/f'auto-support-{width}.png')
  p.locator('#pc-support-temp-auto').click();p.wait_for_function('!cfg.autoPair')
  geom=p.locator('#pc-support-preview').evaluate('(e)=>({scroll:e.scrollWidth,client:e.clientWidth})')
  assert geom['scroll']<=geom['client']+1 and not errors,(geom,errors)
  results.append({'width':width,'pairEnabled':True,'cancelRetained':True,'configSaves':p.evaluate('saved'),**geom});p.close()
 b.close()
(out/'temp-chrome.json').write_text(json.dumps(results));print(json.dumps(results))
